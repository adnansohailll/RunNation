/* ---- Date math for a run's recurring weekly occurrences.
   Runs only store a weekday (e.g. "Tuesday"), not calendar dates; these
   helpers work out which dates those are. ---- */

export const WEEKDAY_INDEX = {
  Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6,
};

/* Local YYYY-MM-DD (unlike toISOString(), this doesn't shift by timezone) */
export const toISODate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const dateOnly = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/* The next `count` weekly occurrences on/after `fromDate`, capped at maxDate. */
export const nextOccurrences = (weekday, fromDate, maxDate, count) => {
  const dow = WEEKDAY_INDEX[weekday];
  const diff = (dow - fromDate.getDay() + 7) % 7;
  let cursor = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate() + diff);

  const dates = [];
  while (dates.length < count && cursor <= maxDate) {
    dates.push(cursor);
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7);
  }
  return dates;
};
