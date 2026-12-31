import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import "./home.css";
import "./clubs.css";
import "./runs.css";
import { IconList, IconLocate, IconMap, IconMapPin, IconRoute, IconX } from "./icons.jsx";
import { errorMessage, haversineMiles, loadGoogleMaps, timePeriod, WEEKDAYS } from "./utils.jsx";
import { DAYS, plural, weekFrom } from "./clubUtils.js";
import { formatMiles, listOr, minutesOf, PERIODS } from "./runUtils.js";
import { WEEKDAY_INDEX } from "./runOccurrences.js";
import RunMap from "./RunMap.jsx";
import RunRow from "./RunRow.jsx";

const PAGE_SIZE = 24;
const RADIUS_OPTIONS = [1, 2, 5, 10, 25, 50, 100];
const DEFAULT_RADIUS = 10;
const GEOCODE_TIMEOUT_MS = 8000;

/* Only offered once there's a place to measure from */
const SORTS = [
  { key: "near", label: "Nearest first" },
  { key: "far",  label: "Farthest first" },
  { key: "day",  label: "Day and time" },
];

const runsWhen = (run, days, period) =>
  (days.size === 0 || days.has(run.weekday)) &&
  (period === "all" || timePeriod(run.start_times) === period);

/* Days from today until a run's next weekday; unknown days sort last. */
const daysUntil = (run, today) => {
  const dow = WEEKDAY_INDEX[run.weekday];
  return dow === undefined ? 7 : (dow - today + 7) % 7;
};

const geocode = async (address) => {
  const maps = await loadGoogleMaps().catch(() => {
    throw new Error("Location search isn’t available right now. Please try again later.");
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("That search timed out. Check your connection and try again.")),
      GEOCODE_TIMEOUT_MS
    );
    new maps.Geocoder().geocode({ address }, (results, status) => {
      clearTimeout(timer);
      if (status !== "OK" || !results[0]) {
        reject(new Error(`We couldn’t find “${address}”. Try a city, a ZIP code, or a full address.`));
        return;
      }
      const spot = results[0].geometry.location;
      resolve({ lat: spot.lat(), lng: spot.lng() });
    });
  });
};

const locate = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Your browser can’t share your location. Type a place instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => reject(new Error("We couldn’t get your location. Type a place instead.")),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

/* Runs under a heading per day, starting with today */
function DayGroups({ items, today, totals, onHover }) {
  const groups = [];
  items.forEach((item) => {
    const away = daysUntil(item.run, today);
    if (groups.at(-1)?.away !== away) groups.push({ away, day: item.run.weekday, items: [] });
    groups.at(-1).items.push(item);
  });
  return groups.map((g) => (
    <div key={g.away} className="r-group">
      <div className="h-week-list-head">
        <strong>
          {g.day || "Day to be announced"}
          {g.away < 2 && <i>{g.away === 0 ? "Today" : "Tomorrow"}</i>}
        </strong>
        <span>{plural(totals.get(g.away), "run")}</span>
      </div>
      <ul className="h-runs">
        {g.items.map(({ run, miles }) => <RunRow key={run.id} run={run} miles={miles} onHover={onHover} />)}
      </ul>
    </div>
  ));
}

export default function Dashboard() {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    fetch("/api/runs")
      .then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e.error));
        return res.json();
      })
      .then((data) => setRows(data.rows || []))
      .catch((err) => setError(errorMessage(err, "Failed to load runs.")))
      .finally(() => setLoading(false));
  }, []);

  /* Day, time, and sort live in the URL, so a filtered list can be shared. The
     searched place ({ label, lat, lng, radius }) rides in the history entry
     instead: it survives going to a run and back, but a visitor's own location
     never ends up in a link. */
  const [searchParams, setSearchParams] = useSearchParams();
  const { key: locationKey, state: historyState } = useLocation();
  const near = historyState?.near ?? null;

  const days = useMemo(
    () => new Set(searchParams.getAll("day").filter((d) => DAYS.some((w) => w.full === d))),
    [searchParams]
  );
  const times  = searchParams.getAll("time");
  const period = times.length === 1 ? PERIODS.find((p) => p.key === times[0])?.key ?? "all" : "all";
  const sort   = near ? SORTS.find((s) => s.key === searchParams.get("sort"))?.key ?? "near" : "day";

  /* The place box keeps its own text. Our own updates are always REPLACE;
     anything else (back button, nav link) came from outside, so the box takes
     on whatever that entry was searching near. */
  const [place, setPlace] = useState(near?.label ?? "");
  const [placeError, setPlaceError] = useState(null);
  const [finding, setFinding] = useState(null); // null | "address" | "device"
  const navigationType = useNavigationType();
  const [prevKey, setPrevKey] = useState(locationKey);
  if (locationKey !== prevKey) {
    setPrevKey(locationKey);
    if (navigationType !== "REPLACE") {
      setPlace(near?.label ?? "");
      setPlaceError(null);
    }
  }

  const apply = (params, nextNear = near) =>
    setSearchParams(params, {
      replace: true,
      preventScrollReset: true,
      state: nextNear ? { near: nextNear } : null,
    });

  /* Starts from the live URL, not this render's copy, so two quick clicks
     don't undo each other. */
  const updateParam = (name, values) => {
    const next = new URLSearchParams(window.location.search);
    next.delete(name);
    values.forEach((v) => next.append(name, v));
    apply(next);
  };

  const toggleDay = (day) => {
    const picked = new URLSearchParams(window.location.search).getAll("day");
    updateParam("day", DAYS.map((d) => d.full).filter((d) => (d === day) !== picked.includes(d)));
  };

  const clearPlace = () => {
    setPlace("");
    setPlaceError(null);
    const next = new URLSearchParams(searchParams);
    next.delete("sort");
    apply(next, null);
  };

  const clearFilters = () => {
    setPlace("");
    setPlaceError(null);
    apply({}, null);
  };

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const listRef = useRef(null);

  const searchNear = async (kind, label, find) => {
    setPlaceError(null);
    setFinding(kind);
    try {
      const spot = await find();
      if (!mountedRef.current) return;
      setPlace(label);
      // Read the URL afresh: a filter may have changed while we were waiting
      apply(new URLSearchParams(window.location.search), { label, ...spot, radius: near?.radius ?? DEFAULT_RADIUS });
      listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      if (mountedRef.current) setPlaceError(err.message);
    } finally {
      if (mountedRef.current) setFinding(null);
    }
  };

  const submitPlace = (e) => {
    e.preventDefault();
    const label = place.trim();
    if (!label) clearPlace();
    else if (label !== near?.label) searchNear("address", label, () => geocode(label));
  };

  /* Every run with its distance from the searched place, if there is one */
  const measured = useMemo(
    () =>
      rows.map((run) => ({
        run,
        miles:
          near && run.latitude != null && run.longitude != null
            ? haversineMiles(near.lat, near.lng, Number(run.latitude), Number(run.longitude))
            : null,
      })),
    [rows, near]
  );

  const inRange = useMemo(
    () => (near ? measured.filter((m) => m.miles !== null && m.miles <= near.radius) : measured),
    [measured, near]
  );

  const today = new Date().getDay();
  const results = useMemo(() => {
    const byDay = (a, b) =>
      daysUntil(a.run, today) - daysUntil(b.run, today) ||
      minutesOf(a.run.start_times) - minutesOf(b.run.start_times) ||
      a.run.id - b.run.id;
    const compare =
      sort === "near" ? (a, b) => a.miles - b.miles || byDay(a, b)
      : sort === "far" ? (a, b) => b.miles - a.miles || byDay(a, b)
      : byDay;
    return inRange.filter((m) => runsWhen(m.run, days, period)).sort(compare);
  }, [inRange, days, period, sort, today]);

  const mapRuns = useMemo(() => results.map((m) => m.run), [results]);

  const dayTotals = useMemo(() => {
    const totals = new Map();
    results.forEach((m) => {
      const away = daysUntil(m.run, today);
      totals.set(away, (totals.get(away) || 0) + 1);
    });
    return totals;
  }, [results, today]);

  /* Each control's counts reflect the other filters */
  const countWhen = (d, p) => inRange.filter((m) => runsWhen(m.run, d, p)).length;

  /* When nothing is close enough, the closest run that fits the day and time */
  const closest = useMemo(() => {
    if (!near || results.length > 0) return null;
    return measured
      .filter((m) => m.miles !== null && runsWhen(m.run, days, period))
      .reduce((best, m) => (!best || m.miles < best.miles ? m : best), null);
  }, [near, results, measured, days, period]);
  const widerRadius = closest && RADIUS_OPTIONS.find((r) => r >= closest.miles);

  /* Start from the top of the list again whenever the filters change */
  const filterKey = `${searchParams}|${near?.lat},${near?.lng},${near?.radius}`;
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setLimit(PAGE_SIZE);
  }
  const visible = results.slice(0, limit);

  const [activeId, setActiveId] = useState(null);
  const [view, setView] = useState("list"); // small screens show one at a time

  const clubTotal = useMemo(() => new Set(rows.map((r) => r.club_id).filter(Boolean)).size, [rows]);
  const todayFull = WEEKDAYS[today].full;
  const stat = (n) => (loading || error ? "—" : n);

  const filtered = Boolean(near) || days.size > 0 || period !== "all";
  const summary = [
    near && `within ${near.radius} mi of ${near.mine ? "you" : near.label}`,
    days.size > 0 && `on ${listOr(DAYS.filter((d) => days.has(d.full)).map((d) => (days.size > 2 ? d.short : d.full)))}`,
    period !== "all" && `in the ${PERIODS.find((p) => p.key === period).label.toLowerCase()}`,
  ].filter(Boolean).join(" ");

  return (
    <main className="home">
      <section className="h-hero c-hero">
        <div className="h-wrap c-hero-inner">
          <div>
            <p className="h-eyebrow">Weekly runs</p>
            <h1 className="h-h1">
              Find a run
              <br />
              <span className="h-grad">around the corner.</span>
            </h1>

            <form className="h-search" role="search" onSubmit={submitPlace}>
              <IconMapPin />
              <label htmlFor="r-place-input" className="h-sr">Find runs near a place</label>
              <input
                id="r-place-input"
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="City, ZIP, or address"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
              />
              {(place || near) && (
                <button type="button" className="c-search-clear" aria-label="Clear location" onClick={clearPlace}>
                  <IconX />
                </button>
              )}
              <button type="submit" disabled={finding !== null}>
                {finding === "address" ? "Finding…" : "Find runs"}
              </button>
            </form>

            <div className="h-popular">
              <button
                type="button"
                className={`h-pill c-pill r-locate${near?.mine ? " active" : ""}`}
                disabled={finding !== null}
                onClick={() =>
                  searchNear("device", "My location", async () => ({ ...(await locate()), mine: true }))
                }
              >
                <IconLocate /> {finding === "device" ? "Finding you…" : "Use my location"}
              </button>
            </div>
            {placeError && <p className="r-place-error" role="alert">{placeError}</p>}
          </div>

          <dl className="h-stats c-stats">
            <div><dt>weekly runs</dt><dd>{stat(rows.length)}</dd></div>
            <div><dt>run clubs</dt><dd>{stat(clubTotal)}</dd></div>
            <div><dt>today</dt><dd>{stat(rows.filter((r) => r.weekday === todayFull).length)}</dd></div>
          </dl>
        </div>
      </section>

      <section ref={listRef} className="h-section c-directory r-directory">
        <div className="h-wrap">
          {error ? (
            <div className="h-error" role="alert">{error}</div>
          ) : (
            <>
              <div className="c-filter-head">
                <h2 className="c-filter-title">When can you run?</h2>
                <div className="h-tabs" role="group" aria-label="Time of day">
                  {PERIODS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={period === p.key ? "active" : ""}
                      aria-pressed={period === p.key}
                      onClick={() => updateParam("time", p.key === "all" ? [] : [p.key])}
                    >
                      {p.label} <em>{loading ? "–" : countWhen(days, p.key)}</em>
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-days" role="group" aria-label="Days of the week (pick any)">
                {weekFrom(todayFull).map((d) => {
                  const count = countWhen(new Set([d.full]), period);
                  const on = days.has(d.full);
                  return (
                    <button
                      key={d.full}
                      type="button"
                      className={`h-day acc-${d.accent}${on ? " active" : ""}${!loading && count === 0 ? " empty" : ""}`}
                      aria-pressed={on}
                      onClick={() => toggleDay(d.full)}
                    >
                      <span className="h-day-name">
                        {d.short}
                        {d.full === todayFull && <i>Today</i>}
                      </span>
                      <span className="h-mono">{loading ? "…" : plural(count, "run")}</span>
                    </button>
                  );
                })}
              </div>

              <div className="c-results-head">
                <p className="c-results-count" role="status">
                  <strong>{loading ? "Loading runs…" : plural(results.length, "run")}</strong>
                  {!loading && summary && <span> {summary}</span>}
                </p>
                <div className="c-results-tools">
                  {filtered && (
                    <button type="button" className="c-clear" onClick={clearFilters}>
                      <IconX /> Clear filters
                    </button>
                  )}
                  {near && (
                    <>
                      <label className="c-sort">
                        <span>Within</span>
                        <select
                          value={near.radius}
                          onChange={(e) => apply(searchParams, { ...near, radius: Number(e.target.value) })}
                        >
                          {RADIUS_OPTIONS.map((mi) => <option key={mi} value={mi}>{mi} mi</option>)}
                        </select>
                      </label>
                      <label className="c-sort">
                        <span>Sort</span>
                        <select
                          value={sort}
                          onChange={(e) => updateParam("sort", e.target.value === "near" ? [] : [e.target.value])}
                        >
                          {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                        </select>
                      </label>
                    </>
                  )}
                </div>
              </div>

              <div className="h-tabs r-view" role="group" aria-label="Show runs as">
                <button type="button" className={view === "list" ? "active" : ""} aria-pressed={view === "list"} onClick={() => setView("list")}>
                  <IconList /> List
                </button>
                <button type="button" className={view === "map" ? "active" : ""} aria-pressed={view === "map"} onClick={() => setView("map")}>
                  <IconMap /> Map
                </button>
              </div>

              <div className={`h-week-grid r-results is-${view}`}>
                <div className="r-list">
                  {loading ? (
                    <ul className="h-runs">
                      {[0, 1, 2, 3, 4, 5].map((i) => <li key={i} className="h-run h-skel" />)}
                    </ul>
                  ) : results.length === 0 ? (
                    <div className="h-empty c-empty">
                      <IconRoute />
                      {closest ? (
                        <>
                          <p>Nothing that close. The nearest run that fits is {formatMiles(closest.miles)} away.</p>
                          {widerRadius && (
                            <button type="button" className="h-btn h-btn-line r-btn" onClick={() => apply(searchParams, { ...near, radius: widerRadius })}>
                              Look within {widerRadius} mi
                            </button>
                          )}
                        </>
                      ) : (
                        <p>{filtered ? "No runs match those filters. Try another day or time." : "No runs to show yet."}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      {sort === "day" ? (
                        <DayGroups items={visible} today={today} totals={dayTotals} onHover={setActiveId} />
                      ) : (
                        <ul className="h-runs r-flat">
                          {visible.map(({ run, miles }) => (
                            <RunRow key={run.id} run={run} miles={miles} showDay onHover={setActiveId} />
                          ))}
                        </ul>
                      )}
                      {results.length > limit && (
                        <button type="button" className="h-btn h-btn-line r-btn r-more" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
                          Show {plural(Math.min(PAGE_SIZE, results.length - limit), "more run", "more runs")}
                        </button>
                      )}
                    </>
                  )}
                </div>
                <RunMap runs={mapRuns} activeId={activeId} center={near} radiusMiles={near?.radius} />
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
