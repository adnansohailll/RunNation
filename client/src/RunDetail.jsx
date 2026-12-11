import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "./home.css";
import "./club-detail.css";
import "./run-detail.css";
import {
  IconArrowLeft, IconArrowRight, IconCheckCircle, IconMapPin, IconRoute, IconTerrain, IconUsers,
} from "./icons.jsx";
import { errorMessage, formatTime12h, googleMapsUrl, haversineMiles } from "./utils.jsx";
import { accentFor } from "./clubUtils.js";
import { ANSWER_LABELS, nextRun, runWhere, timeParts, whenLabel } from "./runUtils.js";
import { dateOnly, nextOccurrences, toISODate } from "./runOccurrences.js";
import { useAttendance } from "./useAttendance.js";
import { useAuth } from "./auth/useAuth.js";
import { useToast } from "./toast/useToast.js";
import { ClubAvatar } from "./ClubCard.jsx";
import RunComments from "./RunComments.jsx";
import RunDates, { AnswerNote } from "./RunDates.jsx";
import RunMap from "./RunMap.jsx";
import RunRow from "./RunRow.jsx";

const UPCOMING_DATES = 2;
const OTHER_RUNS = 3;
const NEARBY_MILES = 25;

const FACTS = [
  { key: "average_distance", label: "Distance", icon: <IconRoute />,   acc: "blue" },
  { key: "terrain",          label: "Terrain",  icon: <IconTerrain />, acc: "mint" },
  { key: "pace_groups",      label: "Pace",     icon: <IconUsers />,   acc: "violet" },
];

const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/* A run only stores its weekday. From that: the next run, and every run day
   from when it was listed up to the next couple of weeks, oldest first. */
const runDays = (run, now) => {
  const next = nextRun([run], now);
  if (!next) return { next: null, dates: [], bucketISO: null };
  const today = dateOnly(now);
  // Once today's run has started, "next" means next week, but today still counts
  const startedToday = next.daysAway === 7;
  const upcoming = nextOccurrences(run.weekday, today, addDays(today, 31), UPCOMING_DATES + (startedToday ? 1 : 0));
  const listed = dateOnly(new Date(run.created_at));
  const past = [];
  for (let d = addDays(upcoming[0], -7); d >= listed; d = addDays(d, -7)) past.unshift(d);
  // The server files a new comment under the first run day that isn't past
  return { next, dates: [...past, ...upcoming], bucketISO: toISODate(upcoming[0]) };
};

/* Other runs to try: the same club's, or failing that the closest ones */
const otherRuns = (run, runs) => {
  const others = runs.filter((r) => r.id !== run.id);
  const sameClub = others.filter((r) => run.club_id && r.club_id === run.club_id);
  if (sameClub.length > 0) {
    return { title: `More with ${run.club_name}`, items: sameClub.slice(0, OTHER_RUNS).map((r) => ({ run: r })) };
  }
  if (run.latitude == null || run.longitude == null) return null;
  const items = others
    .filter((r) => r.latitude != null && r.longitude != null)
    .map((r) => ({
      run: r,
      miles: haversineMiles(Number(run.latitude), Number(run.longitude), Number(r.latitude), Number(r.longitude)),
    }))
    .filter((r) => r.miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, OTHER_RUNS);
  return items.length > 0 ? { title: "Runs nearby", items } : null;
};

/* ---- Hero: the next run, with the quickest way to say "I'm in" ---- */
function NextRunBib({ run, next, attendance, onCommentPosted }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [noteOpen, setNoteOpen] = useState(false);
  const iso = toISODate(next.date);
  const [time, period] = timeParts(run.start_times);
  const { in: going, interested } = attendance.peopleOn(iso);
  const status = attendance.myStatusOn(iso);

  const answer = async (value) => {
    setNoteOpen(false);
    try {
      setNoteOpen(Boolean(await attendance.answer(iso, value)));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="d-next rd-bib">
      <span className="h-eyebrow h-eyebrow-live">
        <span className="h-pulse" aria-hidden="true" />
        Next run
      </span>
      <span className="d-next-when">
        <strong>{whenLabel(next)}</strong>
        <span className="h-mono">
          {next.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
        </span>
      </span>
      <span className="d-next-time">
        {time}
        {period && <small>{period}</small>}
      </span>

      <div className="rd-bib-foot">
        <p className="rd-bib-going">
          {going.length > 0 && (
            <span className="rd-faces" aria-hidden="true">
              {going.slice(0, 4).map((p) => <ClubAvatar key={p.id} id={p.id} name={p.name} size="sm" />)}
            </span>
          )}
          <span>
            {going.length > 0 ? <><strong>{going.length}</strong> going</> : "Be the first to say you’re in"}
            {interested.length > 0 && ` · ${interested.length} interested`}
          </span>
        </p>

        {!token ? (
          <Link to="/login" state={{ from: `/run/${run.id}` }} className="h-btn h-btn-primary">Log in to RSVP</Link>
        ) : status ? (
          <div className="rd-bib-status">
            <span className={`d-status acc-${status === "in" ? "mint" : "violet"}`}>
              {status === "in" && <IconCheckCircle />} {ANSWER_LABELS[status]}
            </span>
            <button type="button" className="rd-textbtn" disabled={attendance.busy} onClick={() => answer(status)}>
              Undo
            </button>
          </div>
        ) : (
          <button type="button" className="h-btn h-btn-primary" disabled={attendance.busy} onClick={() => answer("in")}>
            I’m in
          </button>
        )}

        {noteOpen && status && (
          <AnswerNote
            runId={run.id}
            iso={iso}
            status={status}
            onPosted={onCommentPosted}
            onClose={() => setNoteOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

function RunHero({ run, next, attendance, onCommentPosted }) {
  const title = run.run_name || run.meetup_location;
  // Without a name the title is already the meetup spot
  const where = run.run_name ? runWhere(run) : run.address_intersection;
  const facts = FACTS.filter((f) => run[f.key]);
  const time = formatTime12h(run.start_times);

  return (
    <div className={`d-hero-grid${next ? "" : " is-solo"}`}>
      <div className="d-hero-copy">
        <p className="h-eyebrow">{[run.weekday && `Every ${run.weekday}`, time].filter(Boolean).join(" · ")}</p>
        <h1 className="h-h1">{title}</h1>
        {where && <p className="d-place"><IconMapPin /> {where}</p>}

        {run.club_name && (
          <Link to={`/club/${run.club_id}`} className="rd-club">
            <ClubAvatar id={run.club_id} name={run.club_name} logo={run.club_logo_url} />
            <span><small>Hosted by</small>{run.club_name}</span>
            <IconArrowRight />
          </Link>
        )}

        {facts.length > 0 && (
          <dl className="rd-facts">
            {facts.map((f) => (
              <div key={f.key} className={`acc-${f.acc}`}>
                {f.icon}
                <dt>{f.label}</dt>
                <dd>{run[f.key]}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {next && <NextRunBib run={run} next={next} attendance={attendance} onCommentPosted={onCommentPosted} />}
    </div>
  );
}

/* ---- The page for one loaded run. Render with key={run.id}. ---- */
function RunPage({ run, runs }) {
  const [now] = useState(() => new Date());
  const todayISO = toISODate(now);
  const { next, dates, bucketISO } = useMemo(() => runDays(run, now), [run, now]);
  const nextISO = next && toISODate(next.date);

  const [selected, setSelected] = useState(nextISO);
  const [onlySelected, setOnlySelected] = useState(false); // narrow the comments to that day
  const [offset, setOffset] = useState(0); // how many dates back the strip is
  const [commentsVersion, setCommentsVersion] = useState(0);

  const end = dates.length - offset;
  const months = [...new Set([...dates.slice(Math.max(0, end - 7), end).map(toISODate), selected, nextISO]
    .filter(Boolean)
    .map((iso) => iso.slice(0, 7)))].sort();
  const attendance = useAttendance(run.id, months);

  const noteCommentPosted = () => setCommentsVersion((v) => v + 1);

  const mapRuns = useMemo(() => [run], [run]);
  const others = useMemo(() => otherRuns(run, runs), [run, runs]);
  const hasSpot = run.latitude != null && run.longitude != null;

  return (
    <>
      <section className={`h-hero d-hero acc-${accentFor(run.club_id)}`}>
        <div className="h-wrap">
          <Link to="/runs" className="d-back"><IconArrowLeft /> All runs</Link>
          <RunHero run={run} next={next} attendance={attendance} onCommentPosted={noteCommentPosted} />
        </div>
      </section>

      {next && (
        <RunDates
          runId={run.id}
          dates={dates}
          offset={offset}
          onOffset={setOffset}
          selected={selected}
          onSelect={(iso) => { setSelected(iso); setOnlySelected(true); }}
          todayISO={todayISO}
          nextISO={nextISO}
          attendance={attendance}
          onCommentPosted={noteCommentPosted}
        />
      )}

      <section className="h-section h-soft rd-talk">
        <div className="h-wrap rd-talk-grid">
          <RunComments
            runId={run.id}
            date={selected}
            onlyDate={onlySelected}
            onScope={setOnlySelected}
            postDate={onlySelected && selected > bucketISO ? selected : null}
            nextDate={bucketISO}
            onPosted={(iso) => { if (iso !== selected) setOnlySelected(false); }}
            refreshKey={commentsVersion}
          />

          <aside className="rd-side">
            <div className="rd-spot">
              <h2 className="rd-side-title">Where to meet</h2>
              {hasSpot && <RunMap runs={mapRuns} singleZoom={14} />}
              <p>{runWhere(run)}</p>
              <a className="h-btn h-btn-line" href={googleMapsUrl(run)} target="_blank" rel="noopener noreferrer">
                <IconMapPin /> Get directions
              </a>
            </div>
            {others && (
              <div className="rd-others">
                <h2 className="rd-side-title">{others.title}</h2>
                <ul className="h-runs">
                  {others.items.map((o) => (
                    <RunRow key={o.run.id} run={o.run} miles={o.miles} showDay hideClub={o.miles == null} />
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </section>
    </>
  );
}

export default function RunDetail() {
  const { id } = useParams();
  const [run, setRun]         = useState(null);
  const [runs, setRuns]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);

  /* Reset when navigating to a different run. Adjusting state during render
     (rather than in an effect) avoids an extra re-render. */
  const [prevId, setPrevId] = useState(id);
  if (id !== prevId) {
    setPrevId(id);
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    let cancelled = false;
    window.scrollTo({ top: 0, behavior: "instant" });
    fetch(`/api/runs/${id}`)
      .then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e.error));
        return res.json();
      })
      .then((data) => !cancelled && setRun(data.row))
      .catch((err) => !cancelled && setError(errorMessage(err, "Failed to load run.")))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [id]);

  /* Only feeds the "more runs" list, so a failure just leaves that out */
  useEffect(() => {
    fetch("/api/runs")
      .then((res) => (res.ok ? res.json() : { rows: [] }))
      .then((data) => setRuns(data.rows))
      .catch(() => {});
  }, []);

  if (!loading && !error && run) {
    return <main className="home"><RunPage key={run.id} run={run} runs={runs} /></main>;
  }

  return (
    <main className="home">
      <section className="h-hero d-hero">
        <div className="h-wrap">
          <Link to="/runs" className="d-back"><IconArrowLeft /> All runs</Link>
          {error ? (
            <div className="d-error">
              <IconRoute />
              <h1 className="h-h2">We couldn’t open this run</h1>
              <p role="alert">{error}</p>
              <Link to="/runs" className="h-btn h-btn-primary">Browse all runs</Link>
            </div>
          ) : (
            <div className="d-hero-grid" role="status">
              <span className="h-sr">Loading run details…</span>
              <div className="h-preview h-skel d-skel" />
              <div className="h-preview h-skel d-skel" />
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
