import { Link } from "react-router-dom";
import "./home.css";
import { IconArrowRight, IconMapPin } from "./icons.jsx";
import { formatMiles, runWhere, shortPace, timeParts } from "./runUtils.js";
import { ClubAvatar } from "./ClubCard.jsx";

/* Styled by home.css, so this must render inside a .home element. */

/* Reports the hovered/focused run id through `onHover`, for highlighting its
   map pin. `hideClub` drops the club's avatar and name, for pages that are
   already about one club, and shows the pace instead. `showDay` adds the
   weekday, for lists that aren't grouped by day. `miles` is how far away the
   run is, when the visitor has told us where they are. */
export default function RunRow({ run, onHover = () => {}, hideClub = false, showDay = false, miles = null }) {
  const [time, period] = timeParts(run.start_times);
  return (
    <li>
      <Link
        to={`/run/${run.id}`}
        className={`h-run${hideClub ? " no-club" : ""}`}
        onMouseEnter={() => onHover(run.id)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(run.id)}
        onBlur={() => onHover(null)}
      >
        <span className="h-run-time">
          {showDay && <em>{run.weekday?.slice(0, 3)}</em>}
          <strong>{time}</strong>
          {period && <small>{period}</small>}
        </span>
        {!hideClub && (
          <ClubAvatar id={run.club_id} name={run.club_name || run.run_name} logo={run.club_logo_url} />
        )}
        <span className="h-run-body">
          <strong>{run.run_name || run.meetup_location}</strong>
          <span className="h-run-meta">
            {!hideClub && run.club_name && <span>{run.club_name}</span>}
            {miles != null && <span className="h-chip acc-flame">{formatMiles(miles)} away</span>}
            {run.terrain && <span className="h-chip acc-mint">{run.terrain}</span>}
            {run.average_distance && <span className="h-chip acc-blue">{run.average_distance}</span>}
            {hideClub && <span className="h-chip acc-violet">{shortPace(run.pace_groups)}</span>}
          </span>
          <span className="h-run-where">
            <IconMapPin />
            {runWhere(run)}
          </span>
        </span>
        <span className="h-run-go" aria-hidden="true"><IconArrowRight /></span>
      </Link>
    </li>
  );
}
