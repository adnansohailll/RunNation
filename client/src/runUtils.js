/* Run helpers shared by the home, clubs, club, and run pages. */
import { formatTime12h } from "./utils.jsx";
import { dateOnly, WEEKDAY_INDEX } from "./runOccurrences.js";

/* "HH:MM" → minutes since midnight, for sorting; unknown times sort last. */
export const minutesOf = (t) => {
  const m = String(t ?? "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : Infinity;
};

/* "18:30" → ["6:30", "PM"]; anything unparseable → [raw or "TBA", ""]. */
export const timeParts = (t) => {
  const formatted = formatTime12h(t);
  const m = String(formatted ?? "").match(/^(\d{1,2}:\d{2}) (AM|PM)$/);
  return m ? [m[1], m[2]] : [formatted || "TBA", ""];
};

export const shortPace = (pace) => {
  const p = String(pace || "").trim();
  if (!p || /all levels/i.test(p)) return "All levels";
  return p.length > 18 ? `${p.slice(0, 17)}…` : p;
};

/* Meetup spot + address on one line, skipping the address when it just
   repeats the meetup spot. */
export const runWhere = (run) => {
  const spot = String(run.meetup_location || "").trim();
  const addr = String(run.address_intersection || "").trim();
  if (!addr || spot.toLowerCase().includes(addr.toLowerCase())) return spot;
  if (!spot || addr.toLowerCase().includes(spot.toLowerCase())) return addr;
  return `${spot} · ${addr}`;
};

/* The soonest weekly run as { run, date, daysAway }, or null. Today's runs count
   as today's all day: start times are local to the run, so the visitor's clock
   can't tell whether one has started. It's only used to pick between several
   runs today, preferring those still to come. */
export const nextRun = (runs, now = new Date()) => {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let best = null;
  runs.forEach((run) => {
    const dow = WEEKDAY_INDEX[run.weekday];
    if (dow === undefined) return;
    const minutes = minutesOf(run.start_times);
    const daysAway = (dow - now.getDay() + 7) % 7;
    const started = daysAway === 0 && minutes < nowMinutes ? 1 : 0;
    const sooner = best && (daysAway - best.daysAway || started - best.started);
    if (!best || sooner < 0 || (sooner === 0 && minutes < best.minutes)) {
      best = { run, daysAway, started, minutes };
    }
  });
  if (!best) return null;
  const date = dateOnly(now);
  date.setDate(date.getDate() + best.daysAway);
  return { run: best.run, daysAway: best.daysAway, date };
};

/* A nextRun() result as "Today", "Tomorrow", or "Thursday". */
export const whenLabel = ({ daysAway, run }) =>
  daysAway === 0 ? "Today" : daysAway === 1 ? "Tomorrow" : run.weekday;

/* Time-of-day filter, shared by the clubs and runs lists. */
export const PERIODS = [
  { key: "all", label: "Any time" },
  { key: "AM",  label: "Morning" },
  { key: "PM",  label: "Evening" },
];

export const listOr = (items) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;

/* 0.6 → "0.6 mi", 23.4 → "23 mi" */
export const formatMiles = (miles) => `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;

/* "2026-12-13" → "Dec 13" / "Sunday, December 13", with the year added when
   it isn't this one. */
const formatISO = (iso, options) => {
  const date = new Date(`${iso}T00:00:00`);
  const year = date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" };
  return date.toLocaleDateString("en-US", { ...options, ...year });
};
export const shortDate = (iso) => formatISO(iso, { month: "short", day: "numeric" });
export const longDate  = (iso) => formatISO(iso, { weekday: "long", month: "long", day: "numeric" });

/* A visitor's own answer for a run day */
export const ANSWER_LABELS = { in: "You’re in", interested: "You’re interested", cant: "You can’t make it" };
