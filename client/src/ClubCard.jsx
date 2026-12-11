import { Link } from "react-router-dom";
import "./home.css";
import { DAYS, accentFor, plural } from "./clubUtils.js";

/* Styled by home.css, so these must render inside a .home element. */

const initials = (name) =>
  (String(name || "").match(/[\p{L}\p{N}][^\s]*/gu) || ["?"])
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export function ClubAvatar({ id, name, logo, size = "md" }) {
  if (logo) {
    return <img className={`h-avatar h-avatar-${size}`} src={logo} alt="" loading="lazy" />;
  }
  return (
    <span className={`h-avatar h-avatar-${size} acc-${accentFor(id)}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/* `highlight` (optional Set of weekday names) picks out the days being
   filtered on. */
export function WeekDots({ days, highlight }) {
  const active = DAYS.filter((d) => days.has(d.full)).map((d) => d.full);
  const dotClass = (d) =>
    !days.has(d.full) ? "" : highlight?.has(d.full) ? "on hit" : "on";
  return (
    <div className="h-dots">
      <span className="h-sr">
        {active.length ? `Runs on ${active.join(", ")}` : "No weekly runs listed"}
      </span>
      {DAYS.map((d) => (
        <span key={d.full} aria-hidden="true" className={dotClass(d)}>
          {d.letter}
        </span>
      ))}
    </div>
  );
}

/* Takes a club from enrichClubs(). */
export default function ClubCard({ club, highlightDays }) {
  return (
    <Link to={`/club/${club.id}`} className={`h-fresh-card acc-${accentFor(club.id)}`}>
      <div className="h-preview-id">
        <ClubAvatar id={club.id} name={club.name} logo={club.logo_url} size="lg" />
        <div>
          <strong>{club.name}</strong>
          <span>{[club.place.city, club.place.state].filter(Boolean).join(", ")}</span>
        </div>
      </div>
      {club.description && <p>{club.description}</p>}
      <div className="h-preview-foot">
        <WeekDots days={club.days} highlight={highlightDays} />
        <span className="h-mono h-distance">
          {club.runCount ? plural(club.runCount, "run") + " / wk" : "Schedule TBA"}
        </span>
      </div>
    </Link>
  );
}
