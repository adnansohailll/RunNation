import { IconClock } from "./icons.jsx";
import { cellValue, formatTime12h } from "./utils.jsx";

/* The coloured strip on a run card. With a run name: the name on the first
   row, then day and time. Without one: just day and time on a single line. */
export default function RunCardHeader({ run }) {
  return (
    <div className="card-day-col">
      {run.run_name && <span className="badge-run-name">{run.run_name}</span>}
      <div className="card-when">
        <span className={run.run_name ? "card-when-day" : "badge-day"}>{cellValue(run.weekday)}</span>
        <span className="badge-time">
          <IconClock />
          {cellValue(formatTime12h(run.start_times))}
        </span>
      </div>
    </div>
  );
}
