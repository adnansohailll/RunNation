/* Club helpers shared by the home page and the clubs directory. */

/* Monday-first week, the way runners plan it (Sunday long run last). */
export const DAYS = [
  { full: "Monday",    short: "Mon", letter: "M" },
  { full: "Tuesday",   short: "Tue", letter: "T" },
  { full: "Wednesday", short: "Wed", letter: "W" },
  { full: "Thursday",  short: "Thu", letter: "T" },
  { full: "Friday",    short: "Fri", letter: "F" },
  { full: "Saturday",  short: "Sat", letter: "S" },
  { full: "Sunday",    short: "Sun", letter: "S" },
];

/* The "energy" accents. Each maps to an .acc-* class in home.css, which sets
   --acc / --acc-ink / --acc-tint for whatever it's applied to. */
export const ACCENTS = ["flame", "blue", "pink", "mint", "violet"];
export const DAY_ACCENTS = ["flame", "blue", "pink", "mint", "violet", "flame", "blue"];

/* The 7 days from `todayFull` on, for day pickers. Each day carries its usual
   accent, so its color doesn't depend on where it lands. */
export const weekFrom = (todayFull) => {
  const days = DAYS.map((d, i) => ({ ...d, accent: DAY_ACCENTS[i] }));
  const start = days.findIndex((d) => d.full === todayFull);
  return [...days.slice(start), ...days.slice(0, start)];
};

export const accentFor = (id) => ACCENTS[Math.abs(Number(id) || 0) % ACCENTS.length];

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/* A club's city + state. Some rows carry the state inside the city
   ("Shrewsbury, NJ") with an empty state column — split those. */
const clubPlace = (club) => {
  let city = String(club.city || "").trim();
  let state = String(club.state || "").trim();
  const m = !state && city.match(/^(.*?),\s*([A-Za-z]{2})$/);
  if (m) {
    city = m[1].trim();
    state = m[2].toUpperCase();
  }
  return { city, state };
};

/* Clubs enriched with their place, weekly runs, run days, and a typical
   distance and pace. */
export const enrichClubs = (clubs, runs) => {
  const byClub = new Map();
  runs.forEach((r) => {
    if (!byClub.has(r.club_id)) byClub.set(r.club_id, []);
    byClub.get(r.club_id).push(r);
  });
  return clubs.map((club) => {
    const clubRuns = byClub.get(club.id) || [];
    return {
      ...club,
      place: clubPlace(club),
      runs: clubRuns,
      runCount: clubRuns.length,
      days: new Set(clubRuns.map((r) => r.weekday)),
      distance: clubRuns.find((r) => r.average_distance)?.average_distance || null,
      pace: clubRuns.find((r) => r.pace_groups)?.pace_groups || null,
    };
  });
};

/* Cities of enriched clubs, ranked by club count, then weekly runs. */
export const rankCities = (clubs) => {
  const map = new Map();
  clubs.forEach((c) => {
    if (!c.place.city) return;
    const key = `${c.place.city}|${c.place.state}`.toLowerCase();
    if (!map.has(key)) map.set(key, { key, city: c.place.city, state: c.place.state, clubs: 0, runs: 0 });
    map.get(key).clubs++;
    map.get(key).runs += c.runCount;
  });
  return [...map.values()].sort(
    (a, b) => b.clubs - a.clubs || b.runs - a.runs || a.city.localeCompare(b.city)
  );
};
