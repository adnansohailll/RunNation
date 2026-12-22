import { Link } from "react-router-dom";
import { ClubAvatar } from "./ClubCard.jsx";
import { plural } from "./clubUtils.js";
import { categoryFor, conditionLabel, firstName, timeAgo } from "./exchangeUtils.js";

/* One listing in the Exchange grid. Styled by exchange.css, inside .home. */
export default function ExchangeCard({ listing }) {
  const cat = categoryFor(listing.category);
  const CatIcon = cat.icon;
  const traded = listing.status === "traded";
  const photo = listing.photo_urls?.[0];

  return (
    <Link to={`/exchange/${listing.id}`} className={`x-card acc-${cat.accent}${traded ? " is-traded" : ""}`}>
      <span className="x-card-photo">
        {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="x-card-nophoto"><CatIcon /></span>}
        <span className="x-card-tags">
          <span className="x-tag x-tag-cat"><CatIcon /> {cat.short}</span>
          <span className="x-tag">{conditionLabel(listing.condition)}</span>
        </span>
        {traded ? (
          <span className="x-card-flag is-traded">Traded</span>
        ) : listing.offer_count > 0 ? (
          <span className="x-card-flag">{plural(listing.offer_count, "offer")}</span>
        ) : null}
      </span>

      <span className="x-card-body">
        <strong className="x-card-title">{listing.title}</strong>
        <span className="x-card-wants">
          {listing.wants ? <>Wants <b>{listing.wants}</b></> : <b>Open to offers</b>}
        </span>
        <span className="x-card-meta">
          <ClubAvatar id={listing.user_id} name={listing.user_name} size="sm" />
          <span className="x-card-who">{firstName(listing.user_name)} <i aria-hidden="true">·</i></span>
          <span className="x-card-city">{listing.city}</span>
          <i aria-hidden="true">·</i>
          <span>{timeAgo(listing.created_at)}</span>
        </span>
      </span>
    </Link>
  );
}
