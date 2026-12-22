import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import "./home.css";
import "./comments.css";
import "./admin/admin.css";
import "./exchange.css";
import {
  IconAlertCircle, IconArrowLeft, IconCheckCircle, IconEdit, IconMail, IconMapPin, IconPhone, IconSwap, IconTrash,
} from "./icons.jsx";
import { authFetch, useAuth } from "./auth/useAuth.js";
import { useToast } from "./toast/useToast.js";
import { errorMessage } from "./utils.jsx";
import { plural } from "./clubUtils.js";
import { ClubAvatar } from "./ClubCard.jsx";
import PhotoLightbox from "./PhotoLightbox.jsx";
import ExchangeForm from "./ExchangeForm.jsx";
import {
  categoryFor, conditionLabel, displayName, firstName, getJson, placeLabel, timeAgo,
} from "./exchangeUtils.js";

const STATUS = {
  pending:  { label: "Waiting", acc: "blue" },
  accepted: { label: "Accepted", acc: "mint" },
  declined: { label: "Declined", acc: "flame" },
};

export function OfferStatus({ status }) {
  const s = STATUS[status] ?? STATUS.pending;
  return <span className={`h-chip x-status acc-${s.acc}`}>{s.label}</span>;
}

/* An offered listing, small: thumbnail, title, condition. */
function MiniListing({ item }) {
  const cat = categoryFor(item.category);
  return (
    <Link to={`/exchange/${item.id}`} className={`x-mini acc-${cat.accent}`}>
      <span className="x-mini-thumb">{item.photo ? <img src={item.photo} alt="" loading="lazy" /> : <cat.icon />}</span>
      <span>
        <strong>{item.title}</strong>
        <span>{cat.short} · {conditionLabel(item.condition)}{item.status === "traded" && " · traded"}</span>
      </span>
    </Link>
  );
}

function OfferGives({ offer }) {
  return (
    <div className="x-gives">
      {offer.offered_listing && <MiniListing item={offer.offered_listing} />}
      {offer.offered_listing && offer.offer_text && <span className="x-gives-plus">+</span>}
      {offer.offer_text && <p className="x-gives-text">{offer.offer_text}</p>}
    </div>
  );
}

function ContactCard({ contact, intro }) {
  return (
    <div className="x-contact">
      <p><IconCheckCircle /> {intro}</p>
      <ul>
        <li><IconMail /> <a href={`mailto:${contact.email}`}>{contact.email}</a></li>
        {contact.phone && <li><IconPhone /> <a href={`tel:${contact.phone}`}>{contact.phone}</a></li>}
      </ul>
    </div>
  );
}

/* ---- Photos: a big one plus thumbnails, opening the lightbox ---- */
function Gallery({ photos, title, accent, icon: Icon }) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(null);
  if (photos.length === 0) {
    return <div className={`x-gallery-main x-gallery-empty acc-${accent}`}><Icon /></div>;
  }
  return (
    <div className="x-gallery">
      <button type="button" className="x-gallery-main" onClick={() => setLightbox(active)} aria-label="Open photo full screen">
        <img src={photos[active]} alt={title} />
      </button>
      {photos.length > 1 && (
        <div className="x-gallery-thumbs">
          {photos.map((url, i) => (
            <button
              key={url}
              type="button"
              className={i === active ? "active" : ""}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === active}
              onClick={() => setActive(i)}
            >
              <img src={url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {lightbox !== null && <PhotoLightbox photos={photos} startIndex={lightbox} onClose={() => setLightbox(null)} />}
    </div>
  );
}

/* ---- Make an offer: one of your own listings, and/or a description ---- */
function OfferForm({ listing, token, onSent }) {
  const [myItems, setMyItems] = useState(null);
  const [offeredId, setOfferedId] = useState(null);
  const [offerText, setOfferText] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    authFetch("/api/exchange/mine", token)
      .then((data) => setMyItems(data.listings.filter((l) => l.status === "active")))
      .catch(() => setMyItems([]));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!offeredId && !offerText.trim()) {
      setError("Pick one of your items, or describe what you’ll give.");
      return;
    }
    setSending(true);
    try {
      await authFetch(`/api/exchange/listings/${listing.id}/offers`, token, {
        method: "POST",
        body: JSON.stringify({ offered_listing_id: offeredId, offer_text: offerText, message }),
      });
      onSent();
    } catch (err) {
      setError(errorMessage(err, "Couldn’t send your offer."));
      setSending(false);
    }
  };

  return (
    <form className="x-offer-form" onSubmit={submit}>
      <h2 className="x-panel-title"><IconSwap /> Make an offer</h2>

      <div className="adm-field">
        <span className="adm-label">Swap one of your items</span>
        {myItems === null ? (
          <div className="x-pick-row"><span className="x-pick h-skel" /><span className="x-pick h-skel" /></div>
        ) : myItems.length === 0 ? (
          <p className="adm-hint x-hint-box">
            You don’t have anything listed. <Link to="/exchange?tab=listings">List an item</Link> to offer it in a swap, or describe what you’ll give below.
          </p>
        ) : (
          <div className="x-pick-row" role="radiogroup" aria-label="Your items">
            {myItems.map((item) => {
              const on = offeredId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`x-pick${on ? " active" : ""}`}
                  onClick={() => setOfferedId(on ? null : item.id)}
                  title={item.title}
                >
                  <img src={item.photo_urls[0]} alt="" loading="lazy" />
                  <span>{item.title}</span>
                  {on && <i><IconCheckCircle /></i>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="adm-field">
        <label className="adm-label" htmlFor="x-offer-text">
          {offeredId ? "Anything to add?" : "Or describe what you’ll give"} <em className="x-optional">{offeredId ? "optional" : ""}</em>
        </label>
        <div className="adm-input">
          <input
            id="x-offer-text"
            maxLength={300}
            value={offerText}
            onChange={(e) => setOfferText(e.target.value)}
            placeholder={listing.wants ? `They’d like: ${listing.wants}` : "e.g. Size 10 trail shoes, barely used"}
          />
        </div>
      </div>

      <div className="adm-field">
        <label className="adm-label" htmlFor="x-offer-message">
          Message to {firstName(listing.user_name)} <em className="x-optional">optional</em>
        </label>
        <div className="adm-input">
          <textarea
            id="x-offer-message"
            rows={2}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Where you could meet, sizing questions…"
          />
        </div>
      </div>

      {error && <div className="h-error adm-error" role="alert">{error}</div>}

      <button type="submit" className="h-btn h-btn-primary x-offer-submit" disabled={sending}>
        {sending ? "Sending…" : "Send offer"}
      </button>
      <p className="x-fineprint">{firstName(listing.user_name)} gets an email. If they accept, you’ll both see each other’s contact details.</p>
    </form>
  );
}

/* ---- What a logged-in visitor sees next to someone else's listing ---- */
function VisitorPanel({ data, token, onChange }) {
  const { listing, myOffer } = data;
  const { showToast } = useToast();
  const [withdrawing, setWithdrawing] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const withdraw = async () => {
    if (!confirm("Withdraw your offer?")) return;
    setWithdrawing(true);
    try {
      await authFetch(`/api/exchange/offers/${myOffer.id}`, token, { method: "DELETE" });
      showToast("Offer withdrawn.");
      onChange();
    } catch (err) {
      showToast(errorMessage(err, "Couldn’t withdraw the offer."), "error");
      setWithdrawing(false);
    }
  };

  if (myOffer?.status === "accepted") {
    return (
      <div className="x-panel">
        <h2 className="x-panel-title">It’s a swap! <OfferStatus status="accepted" /></h2>
        <OfferGives offer={myOffer} />
        <ContactCard contact={myOffer.contact} intro={`${firstName(myOffer.contact.name)} accepted your offer. Get in touch to arrange the swap:`} />
      </div>
    );
  }

  if (listing.status === "traded") {
    return (
      <div className="x-panel x-panel-muted">
        <p className="x-panel-note"><IconAlertCircle /> This item has already been swapped.</p>
        <Link to="/exchange" className="h-btn h-btn-line">Find something else</Link>
      </div>
    );
  }

  if (myOffer?.status === "pending") {
    return (
      <div className="x-panel">
        <h2 className="x-panel-title">Your offer <OfferStatus status="pending" /></h2>
        <OfferGives offer={myOffer} />
        {myOffer.message && <blockquote className="x-quote">{myOffer.message}</blockquote>}
        <p className="x-fineprint">Sent {timeAgo(myOffer.created_at)}. We’ll email you when {firstName(listing.user_name)} answers.</p>
        <button type="button" className="adm-btn" onClick={withdraw} disabled={withdrawing}>
          {withdrawing ? "Withdrawing…" : "Withdraw offer"}
        </button>
      </div>
    );
  }

  if (myOffer?.status === "declined" && !retrying) {
    return (
      <div className="x-panel">
        <h2 className="x-panel-title">Your offer <OfferStatus status="declined" /></h2>
        <OfferGives offer={myOffer} />
        <p className="x-fineprint">{firstName(listing.user_name)} passed on this one. You can try a different offer.</p>
        <button type="button" className="h-btn h-btn-line" onClick={() => setRetrying(true)}>Make a new offer</button>
      </div>
    );
  }

  return (
    <div className="x-panel">
      <OfferForm
        listing={listing}
        token={token}
        onSent={() => {
          showToast("Offer sent!");
          setRetrying(false);
          onChange();
        }}
      />
    </div>
  );
}

/* ---- The owner's view: edit/remove, and the offers to answer ---- */
function OwnerOffers({ data, token, onChange }) {
  const { listing, offers, tradedFor } = data;
  const { showToast } = useToast();
  const [busy, setBusy] = useState(null);

  const answer = async (offer, action) => {
    if (action === "accept" && !confirm(
      `Accept ${firstName(offer.user_name)}’s offer? Your listing${offer.offered_listing ? " and theirs" : ""} will be marked as swapped, and any other offers declined.`
    )) return;
    setBusy(offer.id);
    try {
      await authFetch(`/api/exchange/offers/${offer.id}/${action}`, token, { method: "POST" });
      showToast(action === "accept" ? "Offer accepted. Time to arrange the swap!" : "Offer declined.");
      onChange();
    } catch (err) {
      showToast(errorMessage(err, "Something went wrong."), "error");
    } finally {
      setBusy(null);
    }
  };

  const pending = offers.filter((o) => o.status === "pending").length;

  return (
    <section className="x-offers">
      <div className="x-offers-head">
        <h2 className="h-h2">Offers</h2>
        <span className="h-mono">
          {offers.length === 0 ? "none yet" : `${plural(offers.length, "offer")}${pending ? ` · ${pending} waiting` : ""}`}
        </span>
      </div>

      {tradedFor && (
        <p className="x-notice acc-mint">
          <IconCheckCircle /> You swapped this for <Link to={`/exchange/${tradedFor.id}`}><strong>{tradedFor.title}</strong></Link>.
        </p>
      )}

      {offers.length === 0 ? (
        <div className="h-empty c-empty">
          <IconSwap />
          <p>
            {listing.status === "active"
              ? "No offers yet. We’ll email you as soon as someone makes one."
              : "No offers were made on this listing."}
          </p>
        </div>
      ) : (
        <ul className="x-offer-cards">
          {offers.map((o) => (
            <li key={o.id} className={`x-offer-card${o.status !== "pending" ? ` is-${o.status}` : ""}`}>
              <div className="x-offer-card-head">
                <ClubAvatar id={o.user_id} name={o.user_name} />
                <span>
                  <strong>{displayName(o.user_name)}</strong>
                  <span className="h-mono">{timeAgo(o.created_at)}</span>
                </span>
                <OfferStatus status={o.status} />
              </div>
              <p className="x-offer-card-label">Their offer</p>
              <OfferGives offer={o} />
              {o.message && <blockquote className="x-quote">{o.message}</blockquote>}
              {o.status === "pending" && (
                <div className="x-offer-card-actions">
                  <button type="button" className="adm-btn is-approve" onClick={() => answer(o, "accept")} disabled={busy !== null}>
                    <IconCheckCircle /> {busy === o.id ? "Working…" : "Accept swap"}
                  </button>
                  <button type="button" className="adm-btn" onClick={() => answer(o, "decline")} disabled={busy !== null}>
                    Decline
                  </button>
                </div>
              )}
              {o.status === "accepted" && o.contact && (
                <ContactCard contact={o.contact} intro={`You accepted. Get in touch with ${firstName(o.contact.name)} to arrange the swap:`} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ExchangeListing() {
  const { id } = useParams();
  const { token } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(() => {
    getJson(`/api/exchange/listings/${id}`, token)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err, "Couldn’t load this listing.")));
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async () => {
    if (!confirm("Remove this listing? Any offers on it will be removed too.")) return;
    setRemoving(true);
    try {
      await authFetch(`/api/exchange/listings/${id}`, token, { method: "DELETE" });
      showToast("Listing removed.");
      navigate(data.isOwner ? "/exchange?tab=listings" : "/exchange");
    } catch (err) {
      showToast(errorMessage(err, "Couldn’t remove the listing."), "error");
      setRemoving(false);
    }
  };

  if (error) {
    return (
      <main className="home x-page">
        <section className="h-section">
          <div className="h-wrap">
            <Link to="/exchange" className="x-back"><IconArrowLeft /> Back to the Exchange</Link>
            <div className="h-error" role="alert">{error}</div>
          </div>
        </section>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="home x-page">
        <section className="h-section x-detail-section">
          <div className="h-wrap x-detail">
            <div className="x-gallery-main h-skel" />
            <div className="x-skel-lines">
              <span className="h-skel" /><span className="h-skel" /><span className="h-skel" />
            </div>
          </div>
        </section>
      </main>
    );
  }

  const { listing, isOwner, canRemove } = data;
  const cat = categoryFor(listing.category);
  const CatIcon = cat.icon;
  const traded = listing.status === "traded";

  return (
    <main className="home x-page">
      <section className="h-section x-detail-section">
        <div className="h-wrap">
          <Link to="/exchange" className="x-back"><IconArrowLeft /> Back to the Exchange</Link>

          <div className="x-detail">
            <Gallery key={listing.updated_at} photos={listing.photo_urls} title={listing.title} accent={cat.accent} icon={CatIcon} />

            <div className={`x-info acc-${cat.accent}`}>
              <div className="x-info-tags">
                <span className="h-chip"><CatIcon /> {cat.label}</span>
                <span className="x-tag-line">{conditionLabel(listing.condition)}</span>
                {listing.size && <span className="x-tag-line">Size {listing.size}</span>}
                {traded && <span className="h-chip x-status acc-mint">Swapped</span>}
              </div>

              <h1 className="h-h2 x-title">{listing.title}</h1>
              <p className="x-info-meta">
                <IconMapPin /> {placeLabel(listing)} <i aria-hidden="true">·</i> Listed {timeAgo(listing.created_at)}
              </p>

              <div className="x-wants-box">
                <span className="h-eyebrow">In exchange for</span>
                <strong>{listing.wants || "Open to offers"}</strong>
                {!listing.wants && <span>Suggest anything that seems like a fair swap.</span>}
              </div>

              {listing.description && <p className="x-description">{listing.description}</p>}

              <div className="x-owner">
                <ClubAvatar id={listing.user_id} name={listing.user_name} />
                <span>
                  <span className="h-mono">{isOwner ? "Your listing" : "Listed by"}</span>
                  <strong>{displayName(listing.user_name)}</strong>
                </span>
                {(isOwner || canRemove) && (
                  <span className="x-owner-actions">
                    {isOwner && !traded && (
                      <button type="button" className="adm-btn" onClick={() => setEditing(true)}><IconEdit /> Edit</button>
                    )}
                    {canRemove && (
                      <button type="button" className="adm-btn is-danger" onClick={remove} disabled={removing}>
                        <IconTrash /> {removing ? "Removing…" : "Remove"}
                      </button>
                    )}
                  </span>
                )}
              </div>

              {!isOwner && (
                token ? (
                  <VisitorPanel data={data} token={token} onChange={load} />
                ) : (
                  <div className="x-panel">
                    <h2 className="x-panel-title"><IconSwap /> Want this?</h2>
                    <p className="x-fineprint">Log in to offer one of your own items, or say what you’d give for it.</p>
                    <Link to="/login" state={{ from: `/exchange/${listing.id}` }} className="h-btn h-btn-primary">
                      Log in to make an offer
                    </Link>
                  </div>
                )
              )}
            </div>
          </div>

          {isOwner && <OwnerOffers data={data} token={token} onChange={load} />}
        </div>
      </section>

      {editing && (
        <ExchangeForm
          listing={listing}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            showToast("Listing updated.");
            load();
          }}
        />
      )}
    </main>
  );
}
