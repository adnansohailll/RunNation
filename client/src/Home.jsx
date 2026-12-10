import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./home.css";
import {
  IconSearch, IconMapPin, IconArrowRight, IconCheckCircle, IconPlus, IconRoute, IconUsers, IconMap,
} from "./icons.jsx";
import { errorMessage, formatTime12h, timePeriod, loadGoogleMaps, WEEKDAYS } from "./utils.jsx";
import { useAuth } from "./auth/useAuth.js";

/* ================================================================
   Constants & small helpers
   ================================================================ */

/* Monday-first week, the way runners plan it (Sunday long run last). */
const DAYS = [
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
const ACCENTS = ["flame", "blue", "pink", "mint", "violet"];
const DAY_ACCENTS = ["flame", "blue", "pink", "mint", "violet", "flame", "blue"];

const accentFor = (id) => ACCENTS[Math.abs(Number(id) || 0) % ACCENTS.length];

const RUN_LIST_LIMIT = 8;
const TOP_CITY_TILES = 8;

/* US Census regions, for the "more cities" columns. State values can be
   messy ("DC/VA"), so only the first 2-letter code is used. */
const REGIONS = [
  { name: "Northeast", states: "CT ME MA NH RI VT NJ NY PA" },
  { name: "South",     states: "DE DC FL GA MD NC SC VA WV AL KY MS TN AR LA OK TX" },
  { name: "Midwest",   states: "IL IN MI OH WI IA KS MN MO NE ND SD" },
  { name: "West",      states: "AZ CO ID MT NV NM UT WY AK CA HI OR WA" },
].map((r) => ({ ...r, states: new Set(r.states.split(" ")) }));

const regionFor = (state) => {
  const code = String(state || "").toUpperCase().match(/[A-Z]{2}/)?.[0];
  return REGIONS.find((r) => code && r.states.has(code))?.name ?? "More places";
};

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

const initials = (name) =>
  String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/* "HH:MM" → minutes since midnight, for sorting; unknown times sort last. */
const minutesOf = (t) => {
  const m = String(t ?? "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : Infinity;
};

/* "18:30" → ["6:30", "PM"]; anything unparseable → [raw or "TBA", ""]. */
const timeParts = (t) => {
  const formatted = formatTime12h(t);
  const m = String(formatted ?? "").match(/^(\d{1,2}:\d{2}) (AM|PM)$/);
  return m ? [m[1], m[2]] : [formatted || "TBA", ""];
};

const shortPace = (pace) => {
  const p = String(pace || "").trim();
  if (!p || /all levels/i.test(p)) return "All levels";
  return p.length > 18 ? `${p.slice(0, 17)}…` : p;
};

/* Meetup spot + address on one line, skipping the address when it just
   repeats the meetup spot. */
const runWhere = (run) => {
  const spot = String(run.meetup_location || "").trim();
  const addr = String(run.address_intersection || "").trim();
  if (!addr || spot.toLowerCase().includes(addr.toLowerCase())) return spot;
  if (!spot || addr.toLowerCase().includes(spot.toLowerCase())) return addr;
  return `${spot} · ${addr}`;
};

const escapeHtml = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/* ================================================================
   Shared bits
   ================================================================ */

function ClubAvatar({ id, name, logo, size = "md" }) {
  if (logo) {
    return <img className={`h-avatar h-avatar-${size}`} src={logo} alt="" loading="lazy" />;
  }
  return (
    <span className={`h-avatar h-avatar-${size} acc-${accentFor(id)}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

function WeekDots({ days }) {
  const active = DAYS.filter((d) => days.has(d.full)).map((d) => d.full);
  return (
    <div className="h-dots">
      <span className="h-sr">
        {active.length ? `Runs on ${active.join(", ")}` : "No weekly runs listed"}
      </span>
      {DAYS.map((d) => (
        <span key={d.full} aria-hidden="true" className={days.has(d.full) ? "on" : ""}>
          {d.letter}
        </span>
      ))}
    </div>
  );
}

function SectionHead({ eyebrow, title, link }) {
  return (
    <div className="h-section-head">
      <div>
        {eyebrow && <p className="h-eyebrow">{eyebrow}</p>}
        <h2 className="h-h2">{title}</h2>
      </div>
      {link && (
        <Link to={link.to} className="h-textlink">
          {link.label} <IconArrowRight />
        </Link>
      )}
    </div>
  );
}

/* ================================================================
   HERO
   ================================================================ */

function ClubPreviewCard({ club, featured }) {
  return (
    <Link to={`/club/${club.id}`} className={`h-preview${featured ? " is-featured" : ""}`}>
      <span className={`h-chip acc-${accentFor(club.id)}`}>{shortPace(club.pace)}</span>
      <div className="h-preview-id">
        <ClubAvatar id={club.id} name={club.name} logo={club.logo_url} />
        <div>
          <strong>{club.name}</strong>
          <span>{[club.place.city, club.place.state].filter(Boolean).join(", ")}</span>
        </div>
      </div>
      <div className="h-preview-foot">
        <WeekDots days={club.days} />
        {club.distance && <span className="h-mono h-distance">{club.distance}</span>}
      </div>
    </Link>
  );
}

function Hero({ loading, stats, topCities, previewClubs }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/clubs?search=${encodeURIComponent(q)}` : "/clubs");
  };

  const num = (n) => (loading ? "—" : n.toLocaleString());

  return (
    <section className="h-hero">
      <div className="h-wrap h-hero-grid">
        <div className="h-hero-copy">
          <p className="h-eyebrow h-eyebrow-live">
            <span className="h-pulse" aria-hidden="true" />
            Clubs in USA
          </p>
          <h1 className="h-h1">
            Find your pace.
            <br />
            <span className="h-grad">Find your people.</span>
          </h1>
          <p className="h-lede">
            {loading ? (
              "Local run clubs and weekly group runs across the country."
            ) : (
              <>
                {plural(stats.clubs, "run club")} and {plural(stats.runs, "weekly run")} across{" "}
                {plural(stats.cities, "city", "cities")}.
              </>
            )}{" "}
            See where they meet, when they go, and what to expect — then just show up.
          </p>

          <form className="h-search" onSubmit={handleSubmit} role="search">
            <IconSearch />
            <label htmlFor="h-search-input" className="h-sr">Search clubs by city, state, or name</label>
            <input
              id="h-search-input"
              type="search"
              placeholder="City, state, or club name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit">Search</button>
          </form>

          {topCities.length > 0 && (
            <div className="h-popular">
              <span>Popular</span>
              {topCities.slice(0, 4).map((c) => (
                <Link key={c.key} to={`/clubs?search=${encodeURIComponent(c.city)}`} className="h-pill">
                  {c.city} <em>{c.clubs}</em>
                </Link>
              ))}
            </div>
          )}

          <dl className="h-stats">
            <div>
              <dt>run clubs</dt>
              <dd>{num(stats.clubs)}</dd>
            </div>
            <div>
              <dt>weekly runs</dt>
              <dd>{num(stats.runs)}</dd>
            </div>
            <div>
              <dt>cities</dt>
              <dd>{num(stats.cities)}</dd>
            </div>
          </dl>
        </div>

        <div className="h-hero-cards" aria-label="Featured clubs">
          {loading
            ? [0, 1, 2, 3].map((i) => <div key={i} className="h-preview h-skel" />)
            : previewClubs.map((club, i) => (
                <ClubPreviewCard key={club.id} club={club} featured={i === 0} />
              ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   THIS WEEK — day picker, run list, map
   ================================================================ */

const LIGHT_MAP = [
  { elementType: "geometry", stylers: [{ color: "#f2f1ee" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#6a6784" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f7f6f3" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#cdc9d9" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "simplified" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#d3e2fb" }] },
];

const DARK_MAP = [
  { elementType: "geometry", stylers: [{ color: "#1b1838" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9a96b8" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#15122e" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#3a3566" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2a2650" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "simplified" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0f0d24" }] },
];

const isDark = () => document.documentElement.getAttribute("data-theme") === "dark";

const pinIcon = (maps, active) => {
  const fill = active ? "#15122E" : "#FF5A1F";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36"><path d="M14 1C7 1 1.5 6.6 1.5 13.6 1.5 23 14 35 14 35s12.5-12 12.5-21.4C26.5 6.6 21 1 14 1z" fill="${fill}" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13.5" r="4.5" fill="#fff"/></svg>`;
  const w = active ? 36 : 28;
  const h = active ? 46 : 36;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(w, h),
    anchor: new maps.Point(w / 2, h),
  };
};

function WeekMap({ runs, activeId }) {
  const elRef      = useRef(null);
  const mapRef     = useRef(null);
  const infoRef    = useRef(null);
  const markersRef = useRef(new Map());
  const [ready, setReady]   = useState(false);
  const [failed, setFailed] = useState(false);

  /* Create the map once the Maps script is loaded */
  useEffect(() => {
    let cancelled = false;
    loadGoogleMaps()
      .then((maps) => {
        if (cancelled || !elRef.current || mapRef.current) return;
        mapRef.current = new maps.Map(elRef.current, {
          center: { lat: 39.5, lng: -98.35 },
          zoom: 4,
          styles: isDark() ? DARK_MAP : LIGHT_MAP,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: "cooperative",
        });
        infoRef.current = new maps.InfoWindow();
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => { cancelled = true; };
  }, []);

  /* Follow the site's light/dark toggle */
  useEffect(() => {
    if (!ready) return;
    const observer = new MutationObserver(() =>
      mapRef.current.setOptions({ styles: isDark() ? DARK_MAP : LIGHT_MAP })
    );
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [ready]);

  /* Redraw pins whenever the selected day / time filter changes */
  useEffect(() => {
    if (!ready) return;
    const maps = window.google.maps;
    const map = mapRef.current;

    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = new Map();
    infoRef.current.close();

    const bounds = new maps.LatLngBounds();
    let count = 0;

    runs.forEach((run) => {
      if (run.latitude == null || run.longitude == null) return;
      const position = { lat: Number(run.latitude), lng: Number(run.longitude) };
      const marker = new maps.Marker({
        map,
        position,
        title: run.run_name || run.meetup_location,
        icon: pinIcon(maps, false),
      });
      marker.addListener("click", () => {
        infoRef.current.setContent(`
          <div class="map-info-window">
            <strong>${escapeHtml(run.run_name || run.meetup_location)}</strong>
            ${run.club_name ? `<div>${escapeHtml(run.club_name)}</div>` : ""}
            <div>${escapeHtml(run.weekday)} · ${escapeHtml(formatTime12h(run.start_times) || "Time TBA")}</div>
            <div>${escapeHtml(runWhere(run))}</div>
            <a href="/run/${encodeURIComponent(run.id)}">View run →</a>
          </div>
        `);
        infoRef.current.open({ map, anchor: marker });
      });
      markersRef.current.set(run.id, marker);
      bounds.extend(position);
      count++;
    });

    if (count === 1) {
      map.setCenter(bounds.getCenter());
      map.setZoom(12);
    } else if (count > 1) {
      map.fitBounds(bounds, 56);
    }
  }, [ready, runs]);

  /* Highlight the pin for the row being hovered in the list */
  useEffect(() => {
    if (!ready) return;
    const maps = window.google.maps;
    markersRef.current.forEach((marker, id) => {
      const on = id === activeId;
      marker.setIcon(pinIcon(maps, on));
      marker.setZIndex(on ? 1000 : null);
    });
  }, [ready, activeId, runs]);

  return (
    <div className="h-map">
      <div ref={elRef} className="h-map-canvas" />
      {failed && (
        <div className="h-map-fallback">
          <IconMap />
          <p>The map couldn’t load right now.</p>
          <Link to="/runs" className="h-textlink">Browse runs as a list <IconArrowRight /></Link>
        </div>
      )}
    </div>
  );
}

function RunRow({ run, onHover }) {
  const [time, period] = timeParts(run.start_times);
  return (
    <li>
      <Link
        to={`/run/${run.id}`}
        className="h-run"
        onMouseEnter={() => onHover(run.id)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(run.id)}
        onBlur={() => onHover(null)}
      >
        <span className="h-run-time">
          <strong>{time}</strong>
          {period && <small>{period}</small>}
        </span>
        <ClubAvatar id={run.club_id} name={run.club_name || run.run_name} logo={run.club_logo_url} />
        <span className="h-run-body">
          <strong>{run.run_name || run.meetup_location}</strong>
          <span className="h-run-meta">
            {run.club_name && <span>{run.club_name}</span>}
            {run.terrain && <span className="h-chip acc-mint">{run.terrain}</span>}
            {run.average_distance && <span className="h-chip acc-blue">{run.average_distance}</span>}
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

const PERIODS = [
  { key: "all", label: "All runs" },
  { key: "AM",  label: "Morning" },
  { key: "PM",  label: "Evening" },
];

function WeekSection({ loading, error, runs }) {
  const todayFull = WEEKDAYS[new Date().getDay()].full;
  const [period, setPeriod] = useState("all");
  const [pickedDay, setPickedDay] = useState(null);
  const [activeId, setActiveId] = useState(null);

  const periodRuns = useMemo(
    () => (period === "all" ? runs : runs.filter((r) => timePeriod(r.start_times) === period)),
    [runs, period]
  );

  const periodCounts = useMemo(() => {
    const counts = { all: runs.length, AM: 0, PM: 0 };
    runs.forEach((r) => {
      const p = timePeriod(r.start_times);
      if (p) counts[p]++;
    });
    return counts;
  }, [runs]);

  const dayCounts = useMemo(() => {
    const counts = Object.fromEntries(DAYS.map((d) => [d.full, 0]));
    periodRuns.forEach((r) => {
      if (r.weekday in counts) counts[r.weekday]++;
    });
    return counts;
  }, [periodRuns]);

  /* Default to today, or the next day that actually has runs */
  const defaultDay = useMemo(() => {
    const start = DAYS.findIndex((d) => d.full === todayFull);
    for (let i = 0; i < 7; i++) {
      const d = DAYS[(start + i) % 7].full;
      if (dayCounts[d] > 0) return d;
    }
    return todayFull;
  }, [dayCounts, todayFull]);

  const day = pickedDay ?? defaultDay;

  const dayRuns = useMemo(
    () =>
      periodRuns
        .filter((r) => r.weekday === day)
        .sort((a, b) => minutesOf(a.start_times) - minutesOf(b.start_times)),
    [periodRuns, day]
  );

  const seeAllParams = new URLSearchParams({ day });
  if (period !== "all") seeAllParams.set("time", period);

  return (
    <section className="h-section h-week">
      <div className="h-wrap">
        <SectionHead eyebrow="This week" title="Find a run this week" />

        <div className="h-tabs" role="group" aria-label="Time of day">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={period === p.key ? "active" : ""}
              aria-pressed={period === p.key}
              onClick={() => setPeriod(p.key)}
            >
              {p.label} <em>{loading ? "–" : periodCounts[p.key]}</em>
            </button>
          ))}
        </div>

        <div className="h-days" role="group" aria-label="Day of week">
          {DAYS.map((d, i) => (
            <button
              key={d.full}
              type="button"
              className={`h-day acc-${DAY_ACCENTS[i]}${d.full === day ? " active" : ""}${
                !loading && dayCounts[d.full] === 0 ? " empty" : ""
              }`}
              aria-pressed={d.full === day}
              onClick={() => setPickedDay(d.full)}
            >
              <span className="h-day-name">
                {d.short}
                {d.full === todayFull && <i>Today</i>}
              </span>
              <span className="h-mono">{loading ? "…" : plural(dayCounts[d.full], "run")}</span>
            </button>
          ))}
        </div>

        {error ? (
          <div className="h-error">{error}</div>
        ) : (
          <div className="h-week-grid">
            <div className="h-week-list">
              <div className="h-week-list-head">
                <strong>
                  {day} · {loading ? "…" : plural(dayRuns.length, "run")}
                </strong>
                <span>Earliest first</span>
              </div>

              {loading ? (
                <ul className="h-runs">
                  {[0, 1, 2, 3, 4].map((i) => <li key={i} className="h-run h-skel" />)}
                </ul>
              ) : dayRuns.length === 0 ? (
                <div className="h-empty">
                  <IconRoute />
                  <p>No {period === "all" ? "" : `${PERIODS.find((p) => p.key === period).label.toLowerCase()} `}
                    runs on {day} yet. Try another day.</p>
                </div>
              ) : (
                <ul className="h-runs">
                  {dayRuns.slice(0, RUN_LIST_LIMIT).map((run) => (
                    <RunRow key={run.id} run={run} onHover={setActiveId} />
                  ))}
                </ul>
              )}

              {!loading && dayRuns.length > 0 && (
                <Link to={`/runs?${seeAllParams}`} className="h-textlink h-see-all">
                  See all {dayRuns.length} {day} runs <IconArrowRight />
                </Link>
              )}
            </div>

            <WeekMap runs={dayRuns} activeId={activeId} />
          </div>
        )}
      </div>
    </section>
  );
}

/* ================================================================
   BY CITY
   ================================================================ */

function CitySection({ loading, cities }) {
  const tiles = cities.slice(0, TOP_CITY_TILES);
  const rest = cities.slice(TOP_CITY_TILES);

  const regions = useMemo(() => {
    const groups = new Map();
    rest.forEach((c) => {
      const r = regionFor(c.state);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(c);
    });
    const order = [...REGIONS.map((r) => r.name), "More places"];
    return order.filter((n) => groups.has(n)).map((n) => ({ name: n, cities: groups.get(n) }));
  }, [rest]);

  if (!loading && cities.length === 0) return null;

  return (
    <section className="h-section h-soft">
      <div className="h-wrap">
        <SectionHead
          eyebrow="Browse"
          title="Run clubs by city"
          link={{ to: "/clubs", label: loading ? "All cities" : `All ${plural(cities.length, "city", "cities")}` }}
        />

        <div className="h-cities">
          {loading
            ? [0, 1, 2, 3].map((i) => <div key={i} className="h-city h-skel" />)
            : tiles.map((c, i) => (
                <Link
                  key={c.key}
                  to={`/clubs?search=${encodeURIComponent(c.city)}`}
                  className={`h-city acc-${ACCENTS[i % ACCENTS.length]}`}
                >
                  <span className="h-city-state">{c.state || "—"}</span>
                  <span className="h-city-num">
                    {c.clubs}
                    <small>{c.clubs === 1 ? "club" : "clubs"}</small>
                  </span>
                  <span className="h-city-foot">
                    <strong>{c.city}</strong>
                    <span className="h-mono">{plural(c.runs, "weekly run")}</span>
                  </span>
                </Link>
              ))}
        </div>

        {regions.length > 0 && (
          <div className="h-regions">
            {regions.map((r) => (
              <div key={r.name} className="h-region">
                <p className="h-eyebrow">{r.name}</p>
                <ul>
                  {r.cities.map((c) => (
                    <li key={c.key}>
                      <Link to={`/clubs?search=${encodeURIComponent(c.city)}`}>
                        <span>{c.city}{c.state && <em>, {c.state}</em>}</span>
                        <span className="h-mono">{plural(c.clubs, "club")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ================================================================
   FRESH CLUBS
   ================================================================ */

function FreshClubs({ loading, clubs }) {
  if (!loading && clubs.length === 0) return null;
  return (
    <section className="h-section">
      <div className="h-wrap">
        <SectionHead
          eyebrow="Just added"
          title="Fresh on the start line"
          link={{ to: "/clubs", label: "Browse all clubs" }}
        />
        <div className="h-fresh">
          {loading
            ? [0, 1, 2].map((i) => <div key={i} className="h-fresh-card h-skel" />)
            : clubs.map((club) => (
                <Link key={club.id} to={`/club/${club.id}`} className={`h-fresh-card acc-${accentFor(club.id)}`}>
                  <div className="h-preview-id">
                    <ClubAvatar id={club.id} name={club.name} logo={club.logo_url} size="lg" />
                    <div>
                      <strong>{club.name}</strong>
                      <span>{[club.place.city, club.place.state].filter(Boolean).join(", ")}</span>
                    </div>
                  </div>
                  {club.description && <p>{club.description}</p>}
                  <div className="h-preview-foot">
                    <WeekDots days={club.days} />
                    <span className="h-mono h-distance">
                      {club.runCount ? plural(club.runCount, "run") + " / wk" : "Schedule TBA"}
                    </span>
                  </div>
                </Link>
              ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   ORGANIZER CTA
   ================================================================ */

function OrganizerCta() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";

  return (
    <section className="h-section h-section-tight">
      <div className="h-wrap">
        <div className="h-cta">
          <div className="h-cta-copy">
            <p className="h-eyebrow">For organizers</p>
            <h2 className="h-h2">Run a club? Put it on the map.</h2>
            <p>
              Tell runners where you meet, when you go, and what to expect. Your club page keeps every
              weekly run in one place — and keeps your crew in the loop.
            </p>
            <div className="h-cta-actions">
              {isAdmin ? (
                <Link to="/admin" className="h-btn h-btn-primary">Go to your dashboard</Link>
              ) : (
                <Link to={user ? "/clubs" : "/signup"} className="h-btn h-btn-primary">
                  {user ? "Find your club" : "Get started free"}
                </Link>
              )}
              <Link to="/runs" className="h-btn h-btn-ghost">See runs on the map</Link>
            </div>
          </div>
          <ul className="h-cta-list">
            <li><IconCheckCircle /> Weekly runs on the map and calendar</li>
            <li><IconCheckCircle /> RSVPs, comments, photos, and voice notes</li>
            <li><IconCheckCircle /> Meetup-spot weather forecast for every run</li>
            <li><IconCheckCircle /> Approve join requests and manage members</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   FAQ
   ================================================================ */

const FAQS = [
  {
    q: "Are run clubs free to join?",
    a: "Most are. The majority of weekly group runs are free to show up to. Some clubs offer optional paid memberships, coached sessions, or race entries — the club page will say so.",
  },
  {
    q: "Do I need to be fast to join a group run?",
    a: "Not at all. Most runs welcome every pace, and many split into pace groups or run out-and-back routes so nobody gets left behind. Look for “All levels welcome” on the run.",
  },
  {
    q: "What should I bring to my first run?",
    a: "Comfortable shoes, water for anything longer than an hour, and your phone or ID. For early-morning or evening runs, wear something bright or bring a light. Arrive 10 minutes early and say hi.",
  },
  {
    q: "How do I know a run is still happening?",
    a: "Every run page shows the forecast for the meetup spot, and members can RSVP and post updates in the comments. If the weather looks rough, check the latest comments before you head out.",
  },
  {
    q: "Can I join more than one club?",
    a: "Absolutely. Plenty of runners do a weekday crew near work and a weekend long run near home. Send a join request from any club’s page.",
  },
];

function Faq() {
  return (
    <section className="h-section h-soft">
      <div className="h-wrap h-faq">
        <div>
          <p className="h-eyebrow">FAQ</p>
          <h2 className="h-h2">Before your first run</h2>
          <p className="h-faq-note">
            Still unsure? <Link to="/runs">Pick a run</Link> and just go — everyone was new once.
          </p>
        </div>
        <div className="h-faq-list">
          {FAQS.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <IconPlus />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   EXPLORE
   ================================================================ */

function Explore() {
  const items = [
    { to: "/clubs", title: "All run clubs", text: "Every club, with where and when they meet.", icon: <IconUsers />, acc: "flame" },
    { to: "/runs", title: "Weekly runs", text: "Filter by day, time, and distance from you.", icon: <IconMap />, acc: "blue" },
    { to: "/races", title: "Races & events", text: "Find your next start line.", icon: <IconRoute />, acc: "pink" },
  ];
  return (
    <section className="h-section">
      <div className="h-wrap">
        <SectionHead title="Keep exploring" />
        <div className="h-explore">
          {items.map((it) => (
            <Link key={it.to} to={it.to} className={`h-explore-card acc-${it.acc}`}>
              <span className="h-explore-icon">{it.icon}</span>
              <span>
                <strong>{it.title}</strong>
                <span>{it.text}</span>
              </span>
              <IconArrowRight />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   PAGE
   ================================================================ */

export default function Home() {
  const [clubs, setClubs]     = useState([]);
  const [runs, setRuns]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  useEffect(() => {
    const getJson = (url) =>
      fetch(url).then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e.error));
        return res.json();
      });

    Promise.all([getJson("/api/clubs"), getJson("/api/runs")])
      .then(([clubData, runData]) => {
        setClubs(clubData.clubs || []);
        setRuns(runData.rows || []);
      })
      .catch((err) => setError(errorMessage(err, "Failed to load runs.")))
      .finally(() => setLoading(false));
  }, []);

  /* Clubs enriched with their place, weekly run days, and a typical distance */
  const richClubs = useMemo(() => {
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
        runCount: clubRuns.length,
        days: new Set(clubRuns.map((r) => r.weekday)),
        distance: clubRuns.find((r) => r.average_distance)?.average_distance || null,
        pace: clubRuns.find((r) => r.pace_groups)?.pace_groups || null,
      };
    });
  }, [clubs, runs]);

  /* Cities ranked by club count, then weekly runs */
  const cities = useMemo(() => {
    const map = new Map();
    const clubCity = new Map();
    richClubs.forEach((c) => {
      if (!c.place.city) return;
      const key = `${c.place.city}|${c.place.state}`.toLowerCase();
      clubCity.set(c.id, key);
      if (!map.has(key)) map.set(key, { key, city: c.place.city, state: c.place.state, clubs: 0, runs: 0 });
      map.get(key).clubs++;
    });
    runs.forEach((r) => {
      const key = clubCity.get(r.club_id);
      if (key) map.get(key).runs++;
    });
    return [...map.values()].sort(
      (a, b) => b.clubs - a.clubs || b.runs - a.runs || a.city.localeCompare(b.city)
    );
  }, [richClubs, runs]);

  /* Hero: the busiest clubs, preferring one per city for variety */
  const previewClubs = useMemo(() => {
    const ranked = [...richClubs].sort((a, b) => b.runCount - a.runCount || a.name.localeCompare(b.name));
    const picked = [];
    const seen = new Set();
    ranked.forEach((c) => {
      if (picked.length < 4 && !seen.has(c.place.city)) {
        picked.push(c);
        seen.add(c.place.city);
      }
    });
    ranked.forEach((c) => {
      if (picked.length < 4 && !picked.includes(c)) picked.push(c);
    });
    return picked;
  }, [richClubs]);

  /* "Just added": newest first, one per city, skipping the hero's clubs */
  const freshClubs = useMemo(() => {
    const featured = new Set(previewClubs.map((c) => c.id));
    const newest = [...richClubs].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id
    );
    const pool = newest.filter((c) => !featured.has(c.id));
    const picked = [];
    const seen = new Set();
    pool.forEach((c) => {
      if (picked.length < 3 && !seen.has(c.place.city)) {
        picked.push(c);
        seen.add(c.place.city);
      }
    });
    [...pool, ...newest].forEach((c) => {
      if (picked.length < 3 && !picked.includes(c)) picked.push(c);
    });
    return picked;
  }, [richClubs, previewClubs]);

  const stats = { clubs: clubs.length, runs: runs.length, cities: cities.length };

  return (
    <main className="home">
      <Hero loading={loading} stats={stats} topCities={cities} previewClubs={previewClubs} />
      <WeekSection loading={loading} error={error} runs={runs} />
      {!error && <CitySection loading={loading} cities={cities} />}
      {!error && <FreshClubs loading={loading} clubs={freshClubs} />}
      <OrganizerCta />
      <Faq />
      <Explore />
    </main>
  );
}
