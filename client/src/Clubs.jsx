import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import "./home.css";
import "./clubs.css";
import { IconArrowLeft, IconArrowRight, IconSearch, IconUsers, IconX } from "./icons.jsx";
import { errorMessage, timePeriod, WEEKDAYS } from "./utils.jsx";
import { DAYS, DAY_ACCENTS, enrichClubs, plural, rankCities } from "./clubUtils.js";
import { listOr, PERIODS } from "./runUtils.js";
import ClubCard from "./ClubCard.jsx";

const byName = (a, b) => a.name.localeCompare(b.name);

const SORTS = [
  { key: "name",   label: "Name (A–Z)",     compare: byName },
  { key: "runs",   label: "Most runs",      compare: (a, b) => b.runCount - a.runCount || byName(a, b) },
  { key: "newest", label: "Newest",         compare: (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id },
];

const CITY_PILLS = 6;
const PAGE_SIZE = 15;

/* Page numbers to show: the first, the last, and the current one with its
   neighbours; null marks a gap. 1 … 4 5 6 … 12 */
const pageList = (page, count) => {
  const keep = [...new Set([1, page - 1, page, page + 1, count])]
    .filter((n) => n >= 1 && n <= count)
    .sort((a, b) => a - b);
  return keep.flatMap((n, i) => {
    const prev = keep[i - 1];
    if (prev === undefined || n === prev + 1) return [n];
    return n === prev + 2 ? [prev + 1, n] : [null, n];
  });
};

/* Lowercase and strip accents, so "montreal" finds "Montréal" */
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const clubText = (c) =>
  fold([c.short_name, c.name, c.description, [c.city, c.state, c.country].filter(Boolean).join(", ")].join(" "));

/* Does the club have a run on one of these days, at this time of day?
   The same run has to satisfy both. */
const runsWhen = (club, days, period) =>
  (days.size === 0 && period === "all") ||
  club.runs.some(
    (r) =>
      (days.size === 0 || days.has(r.weekday)) &&
      (period === "all" || timePeriod(r.start_times) === period)
  );

export default function Clubs() {
  const [clubs, setClubs]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    const getJson = (url) =>
      fetch(url).then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e.error));
        return res.json();
      });

    Promise.all([getJson("/api/clubs"), getJson("/api/runs")])
      .then(([clubData, runData]) => setClubs(enrichClubs(clubData.clubs || [], runData.rows || [])))
      .catch((err) => setError(errorMessage(err, "Failed to load clubs.")))
      .finally(() => setLoading(false));
  }, []);

  /* Filters live in the URL, so a filtered list can be shared and survives
     going to a club and back. `day` and `time` match the /runs page's params. */
  const [searchParams, setSearchParams] = useSearchParams();
  const days = useMemo(
    () => new Set(searchParams.getAll("day").filter((d) => DAYS.some((w) => w.full === d))),
    [searchParams]
  );
  const period = PERIODS.find((p) => p.key === searchParams.get("time"))?.key ?? "all";
  const sort = SORTS.find((s) => s.key === searchParams.get("sort")) ?? SORTS[0];

  /* The search box keeps its own state so typing never waits on the router.
     Our own URL updates are always REPLACE; anything else (back button, nav
     link) came from outside, so the box takes the URL's value. */
  const [query, setQuery] = useState(() => searchParams.get("search") || "");
  const { key: locationKey } = useLocation();
  const navigationType = useNavigationType();
  const [prevKey, setPrevKey] = useState(locationKey);
  if (locationKey !== prevKey) {
    setPrevKey(locationKey);
    if (navigationType !== "REPLACE") setQuery(searchParams.get("search") || "");
  }
  const search = query.trim();

  /* Starts from the live URL, not this render's copy, so two quick clicks
     don't undo each other. Any filter or sort change goes back to page 1. */
  const updateParam = (name, values) => {
    const next = new URLSearchParams(window.location.search);
    next.delete(name);
    next.delete("page");
    values.forEach((v) => next.append(name, v));
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const changeSearch = (value) => {
    setQuery(value);
    updateParam("search", value.trim() ? [value.trim()] : []);
  };

  const toggleDay = (day) => {
    const picked = new URLSearchParams(window.location.search).getAll("day");
    updateParam("day", DAYS.map((d) => d.full).filter((d) => (d === day) !== picked.includes(d)));
  };

  const clearFilters = () => {
    setQuery("");
    setSearchParams(sort === SORTS[0] ? {} : { sort: sort.key }, { replace: true, preventScrollReset: true });
  };

  const cities = useMemo(() => rankCities(clubs), [clubs]);
  const runTotal = useMemo(() => clubs.reduce((n, c) => n + c.runCount, 0), [clubs]);

  const searched = useMemo(() => {
    const q = fold(search);
    return q ? clubs.filter((c) => clubText(c).includes(q)) : clubs;
  }, [clubs, search]);

  /* Each control's counts reflect the other filters: a day's count is for that
     day alone, at the chosen time and within the current search. */
  const countWhen = (d, p) => searched.filter((c) => runsWhen(c, d, p)).length;

  const results = useMemo(
    () => searched.filter((c) => runsWhen(c, days, period)).sort(sort.compare),
    [searched, days, period, sort]
  );

  /* Pages: the page lives in the URL (?page=2) so the back button and a
     shared link land on the same page. Out-of-range values are clamped. */
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, parseInt(searchParams.get("page"), 10) || 1));
  const pageStart = (page - 1) * PAGE_SIZE;
  const shown = results.slice(pageStart, pageStart + PAGE_SIZE);
  const resultsRef = useRef(null);

  const goToPage = (n) => {
    const next = new URLSearchParams(window.location.search);
    if (n === 1) next.delete("page");
    else next.set("page", String(n));
    setSearchParams(next, { preventScrollReset: true });
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const todayFull = WEEKDAYS[new Date().getDay()].full;
  const filtered = Boolean(search) || days.size > 0 || period !== "all";
  const summary = [
    search && `matching “${search}”`,
    days.size > 0 && `on ${listOr(DAYS.filter((d) => days.has(d.full)).map((d) => (days.size > 2 ? d.short : d.full)))}`,
    period !== "all" && `in the ${PERIODS.find((p) => p.key === period).label.toLowerCase()}`,
  ].filter(Boolean).join(" ");

  return (
    <main className="home">
      <section className="h-hero c-hero">
        <div className="h-wrap c-hero-inner">
          <div>
            <p className="h-eyebrow">Club directory</p>
            <h1 className="h-h1">
              Find a club that
              <br />
              <span className="h-grad">runs when you do.</span>
            </h1>

            <form className="h-search" role="search" onSubmit={(e) => e.preventDefault()}>
              <IconSearch />
              <label htmlFor="c-search-input" className="h-sr">Search clubs by city, state, or name</label>
              <input
                id="c-search-input"
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="City, state, or club name"
                value={query}
                onChange={(e) => changeSearch(e.target.value)}
              />
              {query && (
                <button type="button" className="c-search-clear" aria-label="Clear search" onClick={() => changeSearch("")}>
                  <IconX />
                </button>
              )}
            </form>

            {cities.length > 0 && (
              <div className="h-popular">
                <span>Popular</span>
                {cities.slice(0, CITY_PILLS).map((c) => {
                  const on = fold(search) === fold(c.city);
                  return (
                    <button
                      key={c.key}
                      type="button"
                      className={`h-pill c-pill${on ? " active" : ""}`}
                      aria-pressed={on}
                      onClick={() => changeSearch(on ? "" : c.city)}
                    >
                      {c.city} <em>{c.clubs}</em>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <dl className="h-stats c-stats">
            <div><dt>run clubs</dt><dd>{loading || error ? "—" : clubs.length}</dd></div>
            <div><dt>weekly runs</dt><dd>{loading || error ? "—" : runTotal}</dd></div>
            <div><dt>cities</dt><dd>{loading || error ? "—" : cities.length}</dd></div>
          </dl>
        </div>
      </section>

      <section className="h-section c-directory">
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
                {DAYS.map((d, i) => {
                  const count = countWhen(new Set([d.full]), period);
                  const on = days.has(d.full);
                  return (
                    <button
                      key={d.full}
                      type="button"
                      className={`h-day acc-${DAY_ACCENTS[i]}${on ? " active" : ""}${!loading && count === 0 ? " empty" : ""}`}
                      aria-pressed={on}
                      onClick={() => toggleDay(d.full)}
                    >
                      <span className="h-day-name">
                        {d.short}
                        {d.full === todayFull && <i>Today</i>}
                      </span>
                      <span className="h-mono">{loading ? "…" : plural(count, "club")}</span>
                    </button>
                  );
                })}
              </div>

              <div className="c-results-head" ref={resultsRef}>
                <p className="c-results-count" role="status">
                  <strong>{loading ? "Loading clubs…" : plural(results.length, "club")}</strong>
                  {!loading && summary && <span> {summary}</span>}
                </p>
                <div className="c-results-tools">
                  {filtered && (
                    <button type="button" className="c-clear" onClick={clearFilters}>
                      <IconX /> Clear filters
                    </button>
                  )}
                  <label className="c-sort">
                    <span>Sort</span>
                    <select
                      value={sort.key}
                      onChange={(e) => updateParam("sort", e.target.value === SORTS[0].key ? [] : [e.target.value])}
                    >
                      {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </label>
                </div>
              </div>

              {loading ? (
                <div className="c-grid">
                  {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-fresh-card h-skel" />)}
                </div>
              ) : results.length === 0 ? (
                <div className="h-empty c-empty">
                  <IconUsers />
                  <p>
                    {filtered
                      ? "No clubs match those filters. Try another day, or search a nearby city."
                      : "No clubs to show yet."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="c-grid">
                    {shown.map((club) => <ClubCard key={club.id} club={club} highlightDays={days} />)}
                  </div>

                  {pageCount > 1 && (
                    <nav className="c-pager" aria-label="Club pages">
                      <p className="c-pager-range">
                        Showing <strong>{pageStart + 1}–{pageStart + shown.length}</strong> of {results.length}
                      </p>
                      <div className="c-pager-controls">
                        <button
                          type="button"
                          className="c-pager-step"
                          disabled={page === 1}
                          onClick={() => goToPage(page - 1)}
                        >
                          <IconArrowLeft /> <span>Prev</span>
                        </button>
                        <ol>
                          {pageList(page, pageCount).map((n, i) =>
                            n === null ? (
                              <li key={`gap-${i}`} className="c-pager-gap" aria-hidden="true">…</li>
                            ) : (
                              <li key={n}>
                                <button
                                  type="button"
                                  className={n === page ? "active" : ""}
                                  aria-current={n === page ? "page" : undefined}
                                  aria-label={`Page ${n}`}
                                  onClick={() => goToPage(n)}
                                >
                                  {n}
                                </button>
                              </li>
                            )
                          )}
                        </ol>
                        <button
                          type="button"
                          className="c-pager-step"
                          disabled={page === pageCount}
                          onClick={() => goToPage(page + 1)}
                        >
                          <span>Next</span> <IconArrowRight />
                        </button>
                      </div>
                    </nav>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
