import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { sendExchangeOfferEmail, sendExchangeOfferAcceptedEmail } from '../email.js';

// The Exchange: runners list gear they want to swap, and others make offers
// on it. See exchange_listings / exchange_offers in server/schema.sql.
const router = Router();

const CATEGORIES = new Set(['shoes', 'bib', 'apparel', 'tech', 'gear', 'other']);
const CONDITIONS = new Set(['new', 'like_new', 'good', 'fair']);
const MAX_PHOTOS = 6;
const LIMITS = { title: 80, description: 2000, wants: 200, size: 30, city: 80, state: 80, offer_text: 300, message: 1000 };

// What a listing card needs: the listing plus its owner's display name and
// how many offers are waiting on it. Contact details are never in here.
const LISTING_COLUMNS = `
  l.id, l.user_id, l.title, l.description, l.category, l.condition, l.size, l.photo_urls,
  l.wants, l.city, l.state, l.status, l.created_at, l.updated_at,
  u.name AS user_name,
  (SELECT COUNT(*)::int FROM exchange_offers o WHERE o.listing_id = l.id AND o.status = 'pending') AS offer_count
`;
const LISTING_JOIN = 'FROM exchange_listings l JOIN users u ON u.id = l.user_id';

// A short summary of a listing, for the item side of an offer.
const listingSummary = (alias) => `
  CASE WHEN ${alias}.id IS NULL THEN NULL ELSE json_build_object(
    'id', ${alias}.id, 'title', ${alias}.title, 'category', ${alias}.category,
    'condition', ${alias}.condition, 'photo', ${alias}.photo_urls[1], 'status', ${alias}.status
  ) END`;

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const text = (value) => String(value ?? '').trim();

const tooLong = (values) => {
  const field = Object.keys(values).find((k) => LIMITS[k] && values[k] && values[k].length > LIMITS[k]);
  return field ? `${field.replace('_', ' ')} can be at most ${LIMITS[field]} characters` : null;
};

const dbError = (res, err) => {
  console.error('Database error:', err.message);
  res.status(500).json({ error: err.message });
};

// Checks a create/edit body. Returns { error } or { values } ready to save.
function validateListing(body) {
  const values = {
    title: text(body.title),
    description: text(body.description),
    category: text(body.category),
    condition: text(body.condition),
    size: text(body.size) || null,
    wants: text(body.wants) || null,
    city: text(body.city),
    state: text(body.state) || null,
  };
  const photoUrls = Array.isArray(body.photo_urls) ? body.photo_urls : [];

  if (!values.title) return { error: 'Give your listing a title' };
  if (!values.city) return { error: 'Add the city you’re in, so runners nearby can find it' };
  if (!CATEGORIES.has(values.category)) return { error: 'Pick a category' };
  if (!CONDITIONS.has(values.condition)) return { error: 'Pick a condition' };
  const longField = tooLong(values);
  if (longField) return { error: longField };
  if (photoUrls.length === 0) return { error: 'Add at least one photo' };
  if (photoUrls.length > MAX_PHOTOS) return { error: `A listing can have at most ${MAX_PHOTOS} photos` };
  if (!photoUrls.every((url) => typeof url === 'string' && url.startsWith('https://res.cloudinary.com/'))) {
    return { error: 'Invalid photo URL' };
  }
  return { values: { ...values, photo_urls: photoUrls } };
}

async function contactFor(userId) {
  const { rows } = await pool.query('SELECT name, email, phone FROM users WHERE id = $1', [userId]);
  return rows[0] ?? null;
}

// GET /api/exchange/listings — every listing still up for trade, newest
// first, plus how many swaps have been made. Public.
router.get('/listings', async (_req, res) => {
  try {
    const [{ rows: listings }, { rows: counts }] = await Promise.all([
      pool.query(`SELECT ${LISTING_COLUMNS} ${LISTING_JOIN} WHERE l.status = 'active' ORDER BY l.created_at DESC, l.id DESC`),
      pool.query(`SELECT COUNT(*)::int AS traded FROM exchange_offers WHERE status = 'accepted'`),
    ]);
    res.json({ listings, tradedCount: counts[0].traded });
  } catch (err) {
    dbError(res, err);
  }
});

// GET /api/exchange/mine — the logged-in user's own listings (any status)
// and the offers they've made, newest first. An accepted offer carries the
// listing owner's contact details.
router.get('/mine', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const [{ rows: listings }, { rows: offers }] = await Promise.all([
      pool.query(`SELECT ${LISTING_COLUMNS} ${LISTING_JOIN} WHERE l.user_id = $1 ORDER BY l.created_at DESC, l.id DESC`, [req.user.id]),
      pool.query(
        `SELECT o.id, o.status, o.offer_text, o.message, o.created_at, o.responded_at,
                ${listingSummary('l')} AS listing,
                ${listingSummary('ol')} AS offered_listing,
                u.name AS owner_name, l.city AS listing_city,
                CASE WHEN o.status = 'accepted' THEN json_build_object('name', u.name, 'email', u.email, 'phone', u.phone) END AS contact
         FROM exchange_offers o
         JOIN exchange_listings l ON l.id = o.listing_id
         JOIN users u ON u.id = l.user_id
         LEFT JOIN exchange_listings ol ON ol.id = o.offered_listing_id
         WHERE o.user_id = $1
         ORDER BY o.created_at DESC`,
        [req.user.id]
      ),
    ]);
    res.json({ listings, offers });
  } catch (err) {
    dbError(res, err);
  }
});

// GET /api/exchange/listings/:id — one listing. The owner also gets every
// offer on it (with the offerer's contact once accepted); anyone else who's
// logged in gets their own latest offer on it, if any.
router.get('/listings/:id', optionalAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid listing id' });

  try {
    const { rows } = await pool.query(`SELECT ${LISTING_COLUMNS} ${LISTING_JOIN} WHERE l.id = $1`, [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Listing not found' });
    const listing = rows[0];
    const viewerId = req.user?.id;
    const isOwner = viewerId === listing.user_id;

    const result = { listing, isOwner, canRemove: isOwner || req.user?.role === 'super_admin' };

    if (isOwner) {
      const { rows: offers } = await pool.query(
        `SELECT o.id, o.status, o.offer_text, o.message, o.created_at, o.responded_at,
                u.id AS user_id, u.name AS user_name,
                ${listingSummary('ol')} AS offered_listing,
                CASE WHEN o.status = 'accepted' THEN json_build_object('name', u.name, 'email', u.email, 'phone', u.phone) END AS contact
         FROM exchange_offers o
         JOIN users u ON u.id = o.user_id
         LEFT JOIN exchange_listings ol ON ol.id = o.offered_listing_id
         WHERE o.listing_id = $1
         ORDER BY (o.status = 'pending') DESC, o.created_at DESC`,
        [id]
      );
      result.offers = offers;

      // Traded as the item side of someone else's accepted offer: point at
      // that trade, since there's no accepted offer on this listing itself.
      if (listing.status === 'traded' && !offers.some((o) => o.status === 'accepted')) {
        const { rows: via } = await pool.query(
          `SELECT l.id, l.title FROM exchange_offers o JOIN exchange_listings l ON l.id = o.listing_id
           WHERE o.offered_listing_id = $1 AND o.status = 'accepted' LIMIT 1`,
          [id]
        );
        result.tradedFor = via[0] ?? null;
      }
    } else if (viewerId) {
      const { rows: mine } = await pool.query(
        `SELECT o.id, o.status, o.offer_text, o.message, o.created_at, o.responded_at,
                ${listingSummary('ol')} AS offered_listing
         FROM exchange_offers o
         LEFT JOIN exchange_listings ol ON ol.id = o.offered_listing_id
         WHERE o.listing_id = $1 AND o.user_id = $2
         ORDER BY o.created_at DESC LIMIT 1`,
        [id, viewerId]
      );
      result.myOffer = mine[0] ?? null;
      if (result.myOffer?.status === 'accepted') result.myOffer.contact = await contactFor(listing.user_id);
    }

    res.json(result);
  } catch (err) {
    dbError(res, err);
  }
});

// POST /api/exchange/listings — any logged-in user lists an item.
router.post('/listings', requireAuth, async (req, res) => {
  const { error, values } = validateListing(req.body ?? {});
  if (error) return res.status(400).json({ error });

  try {
    const { rows } = await pool.query(
      `INSERT INTO exchange_listings (user_id, title, description, category, condition, size, photo_urls, wants, city, state)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [req.user.id, values.title, values.description, values.category, values.condition, values.size,
        values.photo_urls, values.wants, values.city, values.state]
    );
    res.status(201).json({ id: rows[0].id });
  } catch (err) {
    dbError(res, err);
  }
});

// PUT /api/exchange/listings/:id — the owner edits a listing that's still up.
router.put('/listings/:id', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid listing id' });
  const { error, values } = validateListing(req.body ?? {});
  if (error) return res.status(400).json({ error });

  try {
    const { rows } = await pool.query('SELECT user_id, status FROM exchange_listings WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Listing not found' });
    if (rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'You can only edit your own listings' });
    if (rows[0].status !== 'active') return res.status(409).json({ error: 'This item has already been traded' });

    await pool.query(
      `UPDATE exchange_listings
       SET title = $2, description = $3, category = $4, condition = $5, size = $6, photo_urls = $7,
           wants = $8, city = $9, state = $10, updated_at = now()
       WHERE id = $1`,
      [id, values.title, values.description, values.category, values.condition, values.size,
        values.photo_urls, values.wants, values.city, values.state]
    );
    res.json({ id });
  } catch (err) {
    dbError(res, err);
  }
});

// DELETE /api/exchange/listings/:id — the owner, or a super admin. Offers on
// it go with it; open offers that put it up as the item to swap are
// withdrawn, since it's no longer there to give.
router.delete('/listings/:id', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid listing id' });

  const client = await pool.connect();
  try {
    const { rows } = await client.query('SELECT user_id FROM exchange_listings WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Listing not found' });
    if (rows[0].user_id !== req.user.id && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'You can only remove your own listings' });
    }
    await client.query('BEGIN');
    await client.query(`DELETE FROM exchange_offers WHERE offered_listing_id = $1 AND status = 'pending'`, [id]);
    await client.query('DELETE FROM exchange_listings WHERE id = $1', [id]);
    await client.query('COMMIT');
    res.status(204).end();
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    dbError(res, err);
  } finally {
    client.release();
  }
});

// POST /api/exchange/listings/:id/offers — make an offer on someone else's
// listing: one of your own active listings (offered_listing_id), a
// description of what you'll give (offer_text), or both. One open offer per
// person per listing.
router.post('/listings/:id/offers', requireAuth, async (req, res) => {
  const listingId = parseId(req.params.id);
  if (!listingId) return res.status(400).json({ error: 'Invalid listing id' });

  const offerText = text(req.body?.offer_text);
  const message = text(req.body?.message);
  const rawOffered = req.body?.offered_listing_id;
  const offeredId = rawOffered == null || rawOffered === '' ? null : parseId(rawOffered);
  if (rawOffered != null && rawOffered !== '' && !offeredId) return res.status(400).json({ error: 'Invalid offered listing' });
  if (!offerText && !offeredId) return res.status(400).json({ error: 'Pick one of your items or describe what you’ll give' });
  const longField = tooLong({ offer_text: offerText, message });
  if (longField) return res.status(400).json({ error: longField });

  try {
    const { rows } = await pool.query(
      `SELECT l.id, l.title, l.user_id, l.status, u.name, u.email FROM exchange_listings l JOIN users u ON u.id = l.user_id WHERE l.id = $1`,
      [listingId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Listing not found' });
    const listing = rows[0];
    if (listing.user_id === req.user.id) return res.status(400).json({ error: 'You can’t make an offer on your own listing' });
    if (listing.status !== 'active') return res.status(409).json({ error: 'This item has already been traded' });

    let offeredTitle = null;
    if (offeredId) {
      const { rows: offered } = await pool.query('SELECT user_id, status, title FROM exchange_listings WHERE id = $1', [offeredId]);
      if (offered.length === 0 || offered[0].user_id !== req.user.id) {
        return res.status(400).json({ error: 'You can only offer your own listings' });
      }
      if (offered[0].status !== 'active') return res.status(409).json({ error: 'That item of yours has already been traded' });
      offeredTitle = offered[0].title;
    }

    const { rows: inserted } = await pool.query(
      `INSERT INTO exchange_offers (listing_id, user_id, offered_listing_id, offer_text, message)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [listingId, req.user.id, offeredId, offerText, message]
    );

    const { rows: offerer } = await pool.query('SELECT name, email FROM users WHERE id = $1', [req.user.id]);
    sendExchangeOfferEmail({
      to: listing.email,
      ownerName: listing.name,
      offererName: offerer[0]?.name || 'A runner',
      listingTitle: listing.title,
      listingId,
      offer: [offeredTitle, offerText].filter(Boolean).join(' + '),
      message,
    }).catch(() => {});

    res.status(201).json({ id: inserted[0].id });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'You already have an open offer on this listing' });
    dbError(res, err);
  }
});

// DELETE /api/exchange/offers/:id — the offerer withdraws an open offer.
router.delete('/offers/:id', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid offer id' });
  try {
    const { rows } = await pool.query(
      `DELETE FROM exchange_offers WHERE id = $1 AND user_id = $2 AND status = 'pending' RETURNING id`,
      [id, req.user.id]
    );
    if (rows.length === 0) return res.status(409).json({ error: 'There’s no open offer of yours to withdraw' });
    res.status(204).end();
  } catch (err) {
    dbError(res, err);
  }
});

// Loads an offer with its listing, for the listing owner's accept/decline.
async function ownedOffer(client, req, res) {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid offer id' });
    return null;
  }
  const { rows } = await client.query(
    `SELECT o.id, o.status, o.user_id, o.listing_id, o.offered_listing_id, l.user_id AS owner_id, l.title, l.status AS listing_status
     FROM exchange_offers o JOIN exchange_listings l ON l.id = o.listing_id
     WHERE o.id = $1
     FOR UPDATE OF o, l`,
    [id]
  );
  const offer = rows[0];
  if (!offer) {
    res.status(404).json({ error: 'Offer not found' });
    return null;
  }
  if (offer.owner_id !== req.user.id) {
    res.status(403).json({ error: 'Only the listing’s owner can answer its offers' });
    return null;
  }
  if (offer.status !== 'pending') {
    res.status(409).json({ error: 'This offer has already been answered or withdrawn' });
    return null;
  }
  return offer;
}

// POST /api/exchange/offers/:id/accept — the listing owner accepts. Both
// items are marked traded, the other open offers on them are declined, and
// open offers elsewhere that put the offered item up are withdrawn. Each side
// then sees the other's contact details to arrange the swap.
router.post('/offers/:id/accept', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const offer = await ownedOffer(client, req, res);
    if (!offer) {
      await client.query('ROLLBACK');
      return;
    }
    if (offer.listing_status !== 'active') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This item has already been traded' });
    }

    const traded = [offer.listing_id];
    if (offer.offered_listing_id) {
      const { rows } = await client.query(
        'SELECT status FROM exchange_listings WHERE id = $1 FOR UPDATE',
        [offer.offered_listing_id]
      );
      if (rows[0]?.status !== 'active') {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'The item offered has already been traded elsewhere' });
      }
      traded.push(offer.offered_listing_id);
    }

    await client.query(`UPDATE exchange_offers SET status = 'accepted', responded_at = now() WHERE id = $1`, [offer.id]);
    await client.query(`UPDATE exchange_listings SET status = 'traded', updated_at = now() WHERE id = ANY($1)`, [traded]);
    await client.query(
      `UPDATE exchange_offers SET status = 'declined', responded_at = now()
       WHERE status = 'pending' AND listing_id = ANY($1)`,
      [traded]
    );
    await client.query(
      `DELETE FROM exchange_offers WHERE status = 'pending' AND offered_listing_id = ANY($1)`,
      [traded]
    );
    await client.query('COMMIT');

    const [owner, offerer] = await Promise.all([contactFor(req.user.id), contactFor(offer.user_id)]);
    sendExchangeOfferAcceptedEmail({
      to: offerer.email,
      name: offerer.name,
      owner,
      listingTitle: offer.title,
      listingId: offer.listing_id,
    }).catch(() => {});

    res.json({ id: offer.id, status: 'accepted', contact: offerer });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    dbError(res, err);
  } finally {
    client.release();
  }
});

// POST /api/exchange/offers/:id/decline — the listing owner declines.
router.post('/offers/:id/decline', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const offer = await ownedOffer(client, req, res);
    if (!offer) {
      await client.query('ROLLBACK');
      return;
    }
    await client.query(`UPDATE exchange_offers SET status = 'declined', responded_at = now() WHERE id = $1`, [offer.id]);
    await client.query('COMMIT');
    res.json({ id: offer.id, status: 'declined' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    dbError(res, err);
  } finally {
    client.release();
  }
});

export default router;
