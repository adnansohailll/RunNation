import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "./home.css";
import "./club-detail.css";
import {
  IconArrowLeft, IconArrowRight, IconCalendar, IconCheckCircle, IconMail, IconMapPin,
  IconPhone, IconRoute, IconUserPlus, IconX,
} from "./icons.jsx";
import { errorMessage, clubAddress, haversineMiles, WEEKDAYS } from "./utils.jsx";
import { accentFor, DAYS, DAY_ACCENTS, enrichClubs, plural } from "./clubUtils.js";
import { minutesOf, nextRun, runWhere, timeParts, whenLabel } from "./runUtils.js";
import ClubCard, { ClubAvatar } from "./ClubCard.jsx";
import RunMap from "./RunMap.jsx";
import RunRow from "./RunRow.jsx";
import { useAuth, authFetch } from "./auth/useAuth.js";
import { useToast } from "./toast/useToast.js";

const CLOSEST_LIMIT = 3;

const getJson = (url, options) =>
  fetch(url, options).then((res) => {
    if (!res.ok) return res.json().then((e) => Promise.reject(e.error));
    return res.json();
  });

/* Websites are free text ("jsrc.com"), which as an href would be a path on
   this site. Anything that isn't already http(s) gets https://. */
const websiteUrl = (website) => {
  const w = String(website || "").trim();
  if (!w) return null;
  return /^https?:\/\//i.test(w) ? w : `https://${w}`;
};

const websiteLabel = (url) => url.replace(/^https?:\/\/(www\.)?/i, "").split(/[/?#]/)[0];

const cityKey = (club) => `${club.place.city}|${club.place.state}`.toLowerCase();

/* Where a club is, going by where its runs meet. A club with no mapped runs
   borrows the spot of another club in its city; null if there isn't one. */
const clubSpot = (club, clubs) => {
  const mapped = (c) => c.runs.find((r) => r.latitude != null && r.longitude != null);
  const run =
    mapped(club) ??
    (club.place.city ? clubs.filter((c) => cityKey(c) === cityKey(club)).map(mapped).find(Boolean) : null);
  return run ? { lat: Number(run.latitude), lng: Number(run.longitude) } : null;
};

/* Straight-line miles between two clubs; same-city clubs count as 0 apart. */
const milesBetween = (a, b, clubs) => {
  if (a.place.city && cityKey(a) === cityKey(b)) return 0;
  const [p, q] = [clubSpot(a, clubs), clubSpot(b, clubs)];
  return p && q ? haversineMiles(p.lat, p.lng, q.lat, q.lng) : Infinity;
};

/* ================================================================
   HERO
   ================================================================ */

function JoinAction({ club, token, joining, onJoin, onCancel }) {
  if (club.isMyClubAdmin) return null;
  if (!token) {
    return (
      <Link to="/login" state={{ from: `/club/${club.id}` }} className="h-btn h-btn-primary">
        <IconUserPlus /> Log in to join
      </Link>
    );
  }
  if (club.myRequestStatus === "approved") {
    return <span className="d-status acc-mint"><IconCheckCircle /> You’re a member</span>;
  }
  /* Like a friend request: while it's waiting on an admin, the same button
     offers to take it back. */
  if (club.myRequestStatus === "pending") {
    return (
      <button type="button" className="h-btn h-btn-line" onClick={onCancel} disabled={joining}>
        <IconX /> {joining ? "Cancelling…" : "Cancel request"}
      </button>
    );
  }
  return (
    <button type="button" className="h-btn h-btn-primary" onClick={onJoin} disabled={joining}>
      <IconUserPlus /> {joining ? "Requesting…" : "Request to join"}
    </button>
  );
}

function NextRunCard({ next }) {
  const { run, date } = next;
  const [time, period] = timeParts(run.start_times);
  return (
    <Link to={`/run/${run.id}`} className="d-next">
      <span className="h-eyebrow h-eyebrow-live">
        <span className="h-pulse" aria-hidden="true" />
        Next run
      </span>
      <span className="d-next-when">
        <strong>{whenLabel(next)}</strong>
        <span className="h-mono">
          {date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
        </span>
      </span>
      <span className="d-next-time">
        {time}
        {period && <small>{period}</small>}
      </span>
      <span className="d-next-body">
        <strong>{run.run_name || run.meetup_location}</strong>
        <span><IconMapPin /> {runWhere(run)}</span>
      </span>
      <span className="d-next-go">See run details <IconArrowRight /></span>
    </Link>
  );
}

function ClubHero({ club, token, joining, onJoin, onCancel }) {
  const next = useMemo(() => nextRun(club.runs), [club.runs]);
  const website = websiteUrl(club.website);
  const spots = new Set(club.runs.map((r) => runWhere(r).toLowerCase()).filter(Boolean)).size;
  const showShort = club.short_name && club.short_name.toLowerCase() !== club.name.toLowerCase();

  return (
    <div className={`d-hero-grid${next ? "" : " is-solo"}`}>
      <div className="d-hero-copy">
        <div className="d-id">
          <ClubAvatar id={club.id} name={club.name} logo={club.logo_url} size="xl" />
          <div>
            <p className="h-eyebrow">Run club{showShort && ` · ${club.short_name}`}</p>
            <h1 className="h-h1">{club.name}</h1>
            {clubAddress(club) && <p className="d-place"><IconMapPin /> {clubAddress(club)}</p>}
          </div>
        </div>

        {club.description && <p className="h-lede d-lede">{club.description}</p>}

        <div className="d-actions">
          <JoinAction club={club} token={token} joining={joining} onJoin={onJoin} onCancel={onCancel} />
          {website && (
            <a className="h-btn h-btn-line" href={website} target="_blank" rel="noopener noreferrer">
              {websiteLabel(website)} <IconArrowRight />
            </a>
          )}
        </div>

        {(club.contact_email || club.contact_phone) && (
          <div className="d-contact">
            {club.contact_email && <a href={`mailto:${club.contact_email}`}><IconMail /> {club.contact_email}</a>}
            {club.contact_phone && <a href={`tel:${club.contact_phone}`}><IconPhone /> {club.contact_phone}</a>}
          </div>
        )}

        {club.runCount > 0 && (
          <dl className="h-stats d-stats">
            <div><dt>{club.runCount === 1 ? "weekly run" : "weekly runs"}</dt><dd>{club.runCount}</dd></div>
            <div><dt>{club.days.size === 1 ? "day a week" : "days a week"}</dt><dd>{club.days.size}</dd></div>
            <div><dt>{spots === 1 ? "meetup spot" : "meetup spots"}</dt><dd>{spots}</dd></div>
          </dl>
        )}
      </div>

      {next && <NextRunCard next={next} />}
    </div>
  );
}

/* ================================================================
   SCHEDULE — week strip, runs by day, map
   ================================================================ */

function Schedule({ runs }) {
  const todayFull = WEEKDAYS[new Date().getDay()].full;
  const [day, setDay] = useState(null); // null = the whole week
  const [activeId, setActiveId] = useState(null);

  const byDay = useMemo(
    () =>
      DAYS.map((d) => ({
        ...d,
        runs: runs
          .filter((r) => r.weekday === d.full)
          .sort((a, b) => minutesOf(a.start_times) - minutesOf(b.start_times)),
      })),
    [runs]
  );
  const shownRuns = useMemo(() => (day ? runs.filter((r) => r.weekday === day) : runs), [runs, day]);
  const shownDays = byDay.filter((d) => d.runs.length > 0 && (!day || d.full === day));

  return (
    <section className="h-section d-schedule">
      <div className="h-wrap">
        <div className="h-section-head">
          <div>
            <p className="h-eyebrow">Schedule</p>
            <h2 className="h-h2">A week with the club</h2>
          </div>
          {day && (
            <button type="button" className="h-textlink d-textbtn" onClick={() => setDay(null)}>
              Show the whole week
            </button>
          )}
        </div>

        {runs.length === 0 ? (
          <div className="h-empty d-empty">
            <IconCalendar />
            <p>No weekly runs listed yet. Reach out to the club to find out when they meet.</p>
          </div>
        ) : (
          <>
            <div className="h-days" role="group" aria-label="Filter by day">
              {byDay.map((d, i) => {
                const [time, period] = timeParts(d.runs[0]?.start_times);
                return (
                  <button
                    key={d.full}
                    type="button"
                    disabled={d.runs.length === 0}
                    className={`h-day acc-${DAY_ACCENTS[i]}${day === d.full ? " active" : ""}${d.runs.length ? "" : " empty"}`}
                    aria-pressed={day === d.full}
                    onClick={() => setDay(day === d.full ? null : d.full)}
                  >
                    <span className="h-day-name">
                      {d.short}
                      {d.full === todayFull && <i>Today</i>}
                    </span>
                    <span className="h-mono">
                      {d.runs.length === 0
                        ? "No runs"
                        : d.runs.length === 1 ? `${time} ${period}`.trim() : plural(d.runs.length, "run")}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="h-week-grid">
              <div>
                {shownDays.map((d) => (
                  <div key={d.full} className="d-day">
                    <div className="h-week-list-head">
                      <strong>{d.full}</strong>
                      <span>{plural(d.runs.length, "run")}</span>
                    </div>
                    <ul className="h-runs">
                      {d.runs.map((run) => <RunRow key={run.id} run={run} onHover={setActiveId} hideClub />)}
                    </ul>
                  </div>
                ))}
              </div>
              <RunMap runs={shownRuns} activeId={activeId} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* ================================================================
   OTHER CLUBS
   ================================================================ */

function OtherClubs({ club, clubs }) {
  const picks = useMemo(
    () =>
      clubs
        .filter((c) => c.id !== club.id)
        .map((c) => ({ club: c, miles: milesBetween(club, c, clubs) }))
        .sort((a, b) => (a.miles === b.miles ? b.club.runCount - a.club.runCount : a.miles - b.miles))
        .slice(0, CLOSEST_LIMIT),
    [club, clubs]
  );

  if (picks.length === 0) return null;
  return (
    <section className="h-section h-soft">
      <div className="h-wrap">
        <div className="h-section-head">
          <div>
            <p className="h-eyebrow">Keep exploring</p>
            <h2 className="h-h2">{picks.every((r) => r.miles < Infinity) ? "Closest clubs" : "More clubs"}</h2>
          </div>
          <Link to="/clubs" className="h-textlink">Browse all clubs <IconArrowRight /></Link>
        </div>
        <div className="h-fresh">
          {picks.map((r) => <ClubCard key={r.club.id} club={r.club} />)}
        </div>
      </div>
    </section>
  );
}

/* ================================================================
   PAGE
   ================================================================ */

export default function ClubDetail() {
  const { id }                = useParams();
  const { token }             = useAuth();
  const { showToast }         = useToast();
  const [club, setClub]       = useState(null);
  const [allClubs, setAllClubs] = useState([]);
  const [runs, setRuns]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [joining, setJoining] = useState(false);

  /* Reset loading/error state when navigating to a different club. Adjusting
     state during render (rather than in an effect) avoids an extra re-render. */
  const [prevId, setPrevId] = useState(id);
  if (id !== prevId) {
    setPrevId(id);
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    let cancelled = false;
    window.scrollTo({ top: 0, behavior: "instant" });
    Promise.all([
      getJson(`/api/clubs/${id}`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined),
      getJson("/api/runs"),
      getJson("/api/clubs").catch(() => ({ clubs: [] })), // only feeds the "more clubs" section
    ])
      .then(([clubData, runsData, clubsData]) => {
        if (cancelled) return;
        setClub(clubData.club);
        setRuns(runsData.rows);
        setAllClubs(clubsData.clubs);
      })
      .catch((err) => !cancelled && setError(errorMessage(err, "Failed to load club.")))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [id, token]);

  const richClub = useMemo(() => (club ? enrichClubs([club], runs)[0] : null), [club, runs]);
  const richClubs = useMemo(() => enrichClubs(allClubs, runs), [allClubs, runs]);

  const handleJoinRequest = async () => {
    setJoining(true);
    try {
      await authFetch(`/api/clubs/${id}/join-requests`, token, { method: "POST" });
      setClub((c) => ({ ...c, myRequestStatus: "pending" }));
      showToast("Join request sent");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setJoining(false);
    }
  };

  const handleCancelRequest = async () => {
    setJoining(true);
    try {
      await authFetch(`/api/clubs/${id}/join-requests/mine`, token, { method: "DELETE" });
      setClub((c) => ({ ...c, myRequestStatus: null }));
      showToast("Join request cancelled");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setJoining(false);
    }
  };

  const ready = !loading && !error && richClub;

  return (
    <main className="home">
      <section className={`h-hero d-hero${ready ? ` acc-${accentFor(richClub.id)}` : ""}`}>
        <div className="h-wrap">
          <Link to="/clubs" className="d-back"><IconArrowLeft /> All clubs</Link>
          {loading && (
            <div className="d-hero-grid" role="status">
              <span className="h-sr">Loading club details…</span>
              <div className="h-preview h-skel d-skel" />
              <div className="h-preview h-skel d-skel" />
            </div>
          )}
          {error && (
            <div className="d-error">
              <IconRoute />
              <h1 className="h-h2">We couldn’t open this club</h1>
              <p role="alert">{error}</p>
              <Link to="/clubs" className="h-btn h-btn-primary">Browse all clubs</Link>
            </div>
          )}
          {ready && <ClubHero club={richClub} token={token} joining={joining} onJoin={handleJoinRequest} onCancel={handleCancelRequest} />}
        </div>
      </section>

      {ready && (
        <>
          <Schedule key={richClub.id} runs={richClub.runs} />
          <OtherClubs club={richClub} clubs={richClubs} />
        </>
      )}
    </main>
  );
}
