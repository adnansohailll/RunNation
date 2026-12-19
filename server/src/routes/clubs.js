import { Router } from 'express';
import pool from '../db.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import {
  sendClubAdminAssignedEmail, sendClubJoinRequestEmail, sendClubJoinResponseEmail, sendClubMembershipRemovedEmail,
} from '../email.js';
import { geocodeAddress } from '../geocode.js';

const router = Router();

const REQUIRED_FIELDS = ['name', 'description', 'country', 'state', 'city'];
const OPTIONAL_FIELDS = ['short_name', 'contact_email', 'contact_phone', 'website', 'meetup_day', 'meetup_time', 'logo_url'];
const ALL_FIELDS = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

function validateClubFields(body) {
  const missing = REQUIRED_FIELDS.filter((f) => !String(body[f] ?? '').trim());
  if (missing.length > 0) {
    return `Missing required field(s): ${missing.join(', ')}`;
  }
  return null;
}

const ADMIN_SELECT = `
  SELECT u.id, u.email, u.name, u.phone
  FROM club_admins ca
  JOIN users u ON u.id = ca.user_id
  WHERE ca.club_id = $1
  ORDER BY u.name ASC
`;

const RUN_REQUIRED_FIELDS = ['run_name', 'weekday', 'meetup_location'];
const RUN_OPTIONAL_FIELDS = ['start_times', 'address_intersection', 'average_distance', 'terrain', 'pace_groups'];
const RUN_ALL_FIELDS = [...RUN_REQUIRED_FIELDS, ...RUN_OPTIONAL_FIELDS];
const RUN_FIELD_DEFAULTS = { pace_groups: 'All levels welcome' };
const TIME_24H_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Allows super admins through unconditionally; anyone else only if they
// administer the :id club. That's decided by club_admins alone, not by the
// token's role: a token issued before the user was made an admin still says
// 'user' until they next log in. Must run after requireAuth.
async function requireClubAccess(req, res, next) {
  const clubId = Number(req.params.id);
  if (!Number.isInteger(clubId)) return res.status(400).json({ error: 'Invalid club id' });
  if (req.user.role === 'super_admin') return next();

  try {
    const { rows } = await pool.query(
      'SELECT 1 FROM club_admins WHERE club_id = $1 AND user_id = $2',
      [clubId, req.user.id]
    );
    if (rows.length === 0) return res.status(403).json({ error: 'You are not an admin of this club' });
    next();
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
}

const CLUB_ADMINS_COLUMN = `
  (SELECT COALESCE(json_agg(json_build_object('id', u.id, 'name', u.name, 'email', u.email) ORDER BY u.name), '[]')
   FROM club_admins ca
   JOIN users u ON u.id = ca.user_id
   WHERE ca.club_id = clubs.id) AS admins
`;

const CLUB_RUN_COUNT_COLUMN = `
  (SELECT COUNT(*)::int FROM run_metadata r WHERE r.club_id = clubs.id) AS run_count
`;

const CLUB_PENDING_COUNT_COLUMN = `
  (SELECT COUNT(*)::int FROM club_join_requests cjr
   WHERE cjr.club_id = clubs.id AND cjr.status = 'pending') AS pending_count
`;

// GET /api/clubs — list clubs, optionally filtered by ?search= (name, short name, city, state, country, description).
// This route is public, so each club's admins, run count, and pending
// join-request count are included only for super admins.
router.get('/', optionalAuth, async (req, res) => {
  try {
    const search = (req.query.search || '').trim();
    const params = [];
    const columns = req.user?.role === 'super_admin'
      ? `*, ${CLUB_ADMINS_COLUMN}, ${CLUB_RUN_COUNT_COLUMN}, ${CLUB_PENDING_COUNT_COLUMN}`
      : '*';
    let sql = `SELECT ${columns} FROM clubs`;
    if (search) {
      params.push(`%${search}%`);
      sql += ` WHERE concat_ws(' ', short_name, name, description) ILIKE $1
        OR concat_ws(', ', city, state, country) ILIKE $1`;
    }
    sql += ' ORDER BY name ASC';
    const result = await pool.query(sql, params);
    res.json({ clubs: result.rows });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/clubs/:id — includes the caller's own join-request status
// (myRequestStatus: 'pending' | 'approved' | 'rejected' | null) and whether
// they administer this club (isMyClubAdmin) when logged in, so the client
// can render the right "Join"/"Pending"/"Member"/(nothing, they run it)
// state without a second round-trip. Anonymous callers just get null/false.
router.get('/:id', optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid club id' });
  try {
    const { rows } = await pool.query('SELECT * FROM clubs WHERE id = $1', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Club not found' });

    let myRequestStatus = null;
    let isMyClubAdmin = false;
    if (req.user) {
      if (req.user.role === 'super_admin') {
        isMyClubAdmin = true;
      } else {
        const { rows: adminRows } = await pool.query(
          'SELECT 1 FROM club_admins WHERE club_id = $1 AND user_id = $2',
          [id, req.user.id]
        );
        isMyClubAdmin = adminRows.length > 0;
      }

      const { rows: mine } = await pool.query(
        'SELECT status FROM club_join_requests WHERE club_id = $1 AND user_id = $2',
        [id, req.user.id]
      );
      myRequestStatus = mine[0]?.status ?? null;
    }

    res.json({ club: { ...rows[0], myRequestStatus, isMyClubAdmin } });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/clubs — super admin only
router.post('/', requireAuth, requireRole('super_admin'), async (req, res) => {
  const error = validateClubFields(req.body || {});
  if (error) return res.status(400).json({ error });

  const values = ALL_FIELDS.map((f) => req.body[f] ?? null);
  try {
    const { rows } = await pool.query(
      `INSERT INTO clubs (${ALL_FIELDS.join(', ')}, created_by)
       VALUES (${ALL_FIELDS.map((_, i) => `$${i + 1}`).join(', ')}, $${ALL_FIELDS.length + 1})
       RETURNING *`,
      [...values, req.user.id]
    );
    res.status(201).json({ club: rows[0] });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/clubs/:id — super admin only
router.put('/:id', requireAuth, requireRole('super_admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid club id' });

  const error = validateClubFields(req.body || {});
  if (error) return res.status(400).json({ error });

  const values = ALL_FIELDS.map((f) => req.body[f] ?? null);
  try {
    const setClause = ALL_FIELDS.map((f, i) => `${f} = $${i + 1}`).join(', ');
    const { rows } = await pool.query(
      `UPDATE clubs SET ${setClause}, updated_at = now() WHERE id = $${ALL_FIELDS.length + 1} RETURNING *`,
      [...values, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Club not found' });
    res.json({ club: rows[0] });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/clubs/:id — super admin only
router.delete('/:id', requireAuth, requireRole('super_admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid club id' });
  try {
    // run_metadata.club_id has no ON DELETE action, so the database refuses to
    // delete a club that still has runs. Say so in plain words instead.
    const { rows: runRows } = await pool.query(
      'SELECT COUNT(*)::int AS count FROM run_metadata WHERE club_id = $1',
      [id]
    );
    const runCount = runRows[0].count;
    if (runCount > 0) {
      return res.status(409).json({
        error: `This club still has ${runCount} run${runCount === 1 ? '' : 's'}. Delete ${runCount === 1 ? 'it' : 'them'} first.`,
      });
    }

    const { rows } = await pool.query('DELETE FROM clubs WHERE id = $1 RETURNING id', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Club not found' });
    res.status(204).end();
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/clubs/:id/admins — list a club's admins
router.get('/:id/admins', requireAuth, requireRole('super_admin'), async (req, res) => {
  const clubId = Number(req.params.id);
  if (!Number.isInteger(clubId)) return res.status(400).json({ error: 'Invalid club id' });
  try {
    const { rows } = await pool.query(ADMIN_SELECT, [clubId]);
    res.json({ admins: rows });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/clubs/:id/admins { userId } — super admin only. Assigns an
// existing user as an admin of this club (many-to-many). Flips the
// user's role from 'user' to 'admin' if this is their first club assignment.
router.post('/:id/admins', requireAuth, requireRole('super_admin'), async (req, res) => {
  const clubId = Number(req.params.id);
  const userId = Number(req.body?.userId);
  if (!Number.isInteger(clubId)) return res.status(400).json({ error: 'Invalid club id' });
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'A valid userId is required' });

  try {
    const { rows: clubRows } = await pool.query('SELECT * FROM clubs WHERE id = $1', [clubId]);
    if (clubRows.length === 0) return res.status(404).json({ error: 'Club not found' });

    const { rows: userRows } = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    const user = userRows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.role === 'super_admin') {
      return res.status(400).json({ error: 'A super admin cannot be assigned as a club admin' });
    }

    await pool.query(
      'INSERT INTO club_admins (club_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [clubId, userId]
    );

    if (user.role === 'user') {
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', ['admin', userId]);
    }

    if (user.email) {
      sendClubAdminAssignedEmail({ to: user.email, name: user.name, clubName: clubRows[0].name }).catch(() => {});
    }

    const { rows: admins } = await pool.query(ADMIN_SELECT, [clubId]);
    res.status(201).json({ admins });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/clubs/:id/admins/:userId — super admin only. Unassigns
// the user from this club; if they have no other club assignments
// left, their role reverts to 'user'.
router.delete('/:id/admins/:userId', requireAuth, requireRole('super_admin'), async (req, res) => {
  const clubId = Number(req.params.id);
  const userId = Number(req.params.userId);
  if (!Number.isInteger(clubId)) return res.status(400).json({ error: 'Invalid club id' });
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

  try {
    const { rows } = await pool.query(
      'DELETE FROM club_admins WHERE club_id = $1 AND user_id = $2 RETURNING *',
      [clubId, userId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'This user is not an admin of this club' });

    const { rows: remaining } = await pool.query(
      'SELECT 1 FROM club_admins WHERE user_id = $1 LIMIT 1',
      [userId]
    );
    if (remaining.length === 0) {
      await pool.query("UPDATE users SET role = 'user' WHERE id = $1 AND role = 'admin'", [userId]);
    }

    const { rows: admins } = await pool.query(ADMIN_SELECT, [clubId]);
    res.json({ admins });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

const JOIN_REQUEST_SELECT = `
  SELECT cjr.id, cjr.club_id, cjr.user_id, cjr.status, cjr.created_at, cjr.responded_at,
         u.name AS user_name, u.email AS user_email
  FROM club_join_requests cjr
  JOIN users u ON u.id = cjr.user_id
  WHERE cjr.club_id = $1
  ORDER BY cjr.created_at DESC
`;

// POST /api/clubs/:id/join-requests — any logged-in user requests to join a
// club. A previously rejected request is reopened to 'pending' rather than
// inserting a second row (club_id, user_id is unique); a pending or already-
// approved request is rejected outright since there's nothing new to do.
router.post('/:id/join-requests', requireAuth, async (req, res) => {
  const clubId = Number(req.params.id);
  if (!Number.isInteger(clubId)) return res.status(400).json({ error: 'Invalid club id' });

  try {
    const { rows: clubRows } = await pool.query('SELECT id, name FROM clubs WHERE id = $1', [clubId]);
    if (clubRows.length === 0) return res.status(404).json({ error: 'Club not found' });

    if (req.user.role === 'super_admin') {
      return res.status(400).json({ error: "You already administer this club — no need to request to join" });
    }
    const { rows: adminRows } = await pool.query(
      'SELECT 1 FROM club_admins WHERE club_id = $1 AND user_id = $2',
      [clubId, req.user.id]
    );
    if (adminRows.length > 0) {
      return res.status(400).json({ error: "You already administer this club — no need to request to join" });
    }

    // The JWT payload only carries id/email/role — fetch the name fresh for
    // the notification email below.
    const { rows: requesterRows } = await pool.query('SELECT name, email FROM users WHERE id = $1', [req.user.id]);
    const requester = requesterRows[0];

    const { rows: existing } = await pool.query(
      'SELECT id, status FROM club_join_requests WHERE club_id = $1 AND user_id = $2',
      [clubId, req.user.id]
    );

    let request;
    if (existing.length === 0) {
      const { rows } = await pool.query(
        `INSERT INTO club_join_requests (club_id, user_id) VALUES ($1, $2) RETURNING *`,
        [clubId, req.user.id]
      );
      request = rows[0];
    } else if (existing[0].status === 'pending') {
      return res.status(409).json({ error: 'You already have a pending request for this club' });
    } else if (existing[0].status === 'approved') {
      return res.status(409).json({ error: "You're already a member of this club" });
    } else {
      const { rows } = await pool.query(
        `UPDATE club_join_requests
         SET status = 'pending', created_at = now(), responded_at = NULL, responded_by = NULL
         WHERE id = $1
         RETURNING *`,
        [existing[0].id]
      );
      request = rows[0];
    }

    const { rows: admins } = await pool.query(ADMIN_SELECT, [clubId]);
    for (const admin of admins) {
      if (!admin.email) continue;
      sendClubJoinRequestEmail({
        to: admin.email,
        adminName: admin.name,
        userName: requester.name || requester.email,
        userEmail: requester.email,
        clubName: clubRows[0].name,
      }).catch(() => {});
    }

    res.status(201).json({ request });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/clubs/:id/join-requests/mine — the logged-in user withdraws
// their own request while it's still pending. The row is deleted (as when a
// member is removed), so asking again later starts a fresh request. Approved
// or rejected requests are left alone.
router.delete('/:id/join-requests/mine', requireAuth, async (req, res) => {
  const clubId = Number(req.params.id);
  if (!Number.isInteger(clubId)) return res.status(400).json({ error: 'Invalid club id' });

  try {
    const { rows } = await pool.query(
      `DELETE FROM club_join_requests WHERE club_id = $1 AND user_id = $2 AND status = 'pending' RETURNING id`,
      [clubId, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(409).json({ error: 'You don’t have a pending request for this club' });
    }
    res.status(204).end();
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/clubs/:id/join-requests — super admin, or an admin of this club
router.get('/:id/join-requests', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  try {
    const { rows } = await pool.query(JOIN_REQUEST_SELECT, [clubId]);
    res.json({ requests: rows });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/clubs/:id/join-requests/:requestId/respond { status } — super
// admin, or an admin of this club. Only acts on a still-pending request (the
// WHERE status = 'pending' guards against double-processing the same row).
router.post('/:id/join-requests/:requestId/respond', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  const requestId = Number(req.params.requestId);
  if (!Number.isInteger(requestId)) return res.status(400).json({ error: 'Invalid request id' });

  const status = String(req.body?.status ?? '');
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: "status must be 'approved' or 'rejected'" });
  }

  try {
    const { rows } = await pool.query(
      `UPDATE club_join_requests
       SET status = $1, responded_at = now(), responded_by = $2
       WHERE id = $3 AND club_id = $4 AND status = 'pending'
       RETURNING *`,
      [status, req.user.id, requestId, clubId]
    );
    if (rows.length === 0) {
      return res.status(409).json({ error: 'This request is no longer pending' });
    }

    const [{ rows: userRows }, { rows: clubRows }] = await Promise.all([
      pool.query('SELECT email, name FROM users WHERE id = $1', [rows[0].user_id]),
      pool.query('SELECT name FROM clubs WHERE id = $1', [clubId]),
    ]);
    if (userRows[0]?.email) {
      sendClubJoinResponseEmail({
        to: userRows[0].email,
        name: userRows[0].name,
        clubName: clubRows[0]?.name ?? 'the club',
        status,
      }).catch(() => {});
    }

    res.json({ request: rows[0] });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/clubs/:id/members/:userId — super admin, or an admin of this
// club. Cancels an approved member's membership at any time by deleting
// their join-request row outright (rather than flipping it to 'rejected'),
// so a re-request later starts clean as a brand-new pending request instead
// of looking like a reopened rejection.
router.delete('/:id/members/:userId', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId)) return res.status(400).json({ error: 'Invalid user id' });

  try {
    const { rows } = await pool.query(
      `DELETE FROM club_join_requests WHERE club_id = $1 AND user_id = $2 AND status = 'approved' RETURNING *`,
      [clubId, userId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'This user is not a member of this club' });
    }

    const [{ rows: userRows }, { rows: clubRows }] = await Promise.all([
      pool.query('SELECT email, name FROM users WHERE id = $1', [userId]),
      pool.query('SELECT name FROM clubs WHERE id = $1', [clubId]),
    ]);
    if (userRows[0]?.email) {
      sendClubMembershipRemovedEmail({
        to: userRows[0].email,
        name: userRows[0].name,
        clubName: clubRows[0]?.name ?? 'the club',
      }).catch(() => {});
    }

    res.status(204).end();
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/clubs/:id/runs — super admin, or an admin of this club
router.get('/:id/runs', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  try {
    const { rows } = await pool.query(
      'SELECT * FROM run_metadata WHERE club_id = $1 ORDER BY id DESC',
      [clubId]
    );
    res.json({ runs: rows });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// Shared by create and update. `currentStartTime` lets an edit keep a legacy
// free-text start time it didn't touch, instead of blocking the whole save.
function validateRunFields(body, currentStartTime) {
  const missing = RUN_REQUIRED_FIELDS.filter((f) => !String(body[f] ?? '').trim());
  if (missing.length > 0) return `Missing required field(s): ${missing.join(', ')}`;

  const startTimes = String(body.start_times ?? '').trim();
  const unchanged = startTimes === String(currentStartTime ?? '').trim();
  if (startTimes && !unchanged && !TIME_24H_RE.test(startTimes)) {
    return 'start_times must be in 24-hour HH:MM format';
  }
  return null;
}

// Values in RUN_ALL_FIELDS order, trimmed, with blanks defaulted or nulled.
const runValues = (body) => RUN_ALL_FIELDS.map((f) => {
  const raw = String(body[f] ?? '').trim();
  return raw || RUN_FIELD_DEFAULTS[f] || null;
});

const runAddress = (run) => [run.meetup_location, run.address_intersection]
  .map((part) => String(part ?? '').trim())
  .filter(Boolean)
  .join(', ');

// POST /api/clubs/:id/runs — super admin, or an admin of this club
router.post('/:id/runs', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  const error = validateRunFields(req.body || {});
  if (error) return res.status(400).json({ error });

  const values = runValues(req.body);
  const coords = await geocodeAddress(runAddress(req.body));

  try {
    const columns = [...RUN_ALL_FIELDS, 'club_id', 'latitude', 'longitude'];
    const { rows } = await pool.query(
      `INSERT INTO run_metadata (${columns.join(', ')})
       VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})
       RETURNING *`,
      [...values, clubId, coords?.lat ?? null, coords?.lng ?? null]
    );
    res.status(201).json({ run: rows[0] });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/clubs/:id/runs/:runId — super admin, or an admin of this club.
// Updates the run in place, so its comments and attendance are kept.
router.put('/:id/runs/:runId', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  const runId = Number(req.params.runId);
  if (!Number.isInteger(runId)) return res.status(400).json({ error: 'Invalid run id' });

  try {
    const { rows: existing } = await pool.query(
      'SELECT * FROM run_metadata WHERE id = $1 AND club_id = $2',
      [runId, clubId]
    );
    const current = existing[0];
    if (!current) return res.status(404).json({ error: 'Run not found' });

    const error = validateRunFields(req.body || {}, current.start_times);
    if (error) return res.status(400).json({ error });

    // Keep the saved coordinates unless the address changed or there are none.
    // A changed address that fails to geocode clears them rather than leaving
    // the run pinned to its old location.
    let coords = { lat: current.latitude, lng: current.longitude };
    const address = runAddress(req.body);
    if (address !== runAddress(current) || coords.lat === null || coords.lng === null) {
      coords = await geocodeAddress(address);
    }

    const columns = [...RUN_ALL_FIELDS, 'latitude', 'longitude'];
    const { rows } = await pool.query(
      `UPDATE run_metadata SET ${columns.map((c, i) => `${c} = $${i + 1}`).join(', ')}
       WHERE id = $${columns.length + 1} AND club_id = $${columns.length + 2}
       RETURNING *`,
      [...runValues(req.body), coords?.lat ?? null, coords?.lng ?? null, runId, clubId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Run not found' });
    res.json({ run: rows[0] });
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/clubs/:id/runs/:runId — super admin, or an admin of this club.
// Cascades to that run's comments, attendance, and weather snapshots (see
// the ON DELETE CASCADE (server/migrations/0001_baseline.sql) on those tables' run_id).
router.delete('/:id/runs/:runId', requireAuth, requireClubAccess, async (req, res) => {
  const clubId = Number(req.params.id);
  const runId = Number(req.params.runId);
  if (!Number.isInteger(runId)) return res.status(400).json({ error: 'Invalid run id' });

  try {
    const { rows } = await pool.query(
      'DELETE FROM run_metadata WHERE id = $1 AND club_id = $2 RETURNING id',
      [runId, clubId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Run not found' });
    res.status(204).end();
  } catch (err) {
    console.error('Database error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
