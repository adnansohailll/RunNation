import { useState, useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { IconArrowLeft, IconClock, IconMapPin, IconUsers } from "./icons.jsx";
import { cellValue, errorMessage, formatTime12h, googleMapsUrl } from "./utils.jsx";
import RunComments from "./RunComments.jsx";
import RunCalendar from "./RunCalendar.jsx";
import RunWeather from "./RunWeather.jsx";

const STATS = [
  { key: "average_distance", label: "Distance" },
  { key: "terrain",          label: "Terrain" },
  { key: "pace_groups",      label: "Pace Groups" },
];

export default function RunDetail() {
  const { id }               = useParams();
  const [run, setRun]        = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]    = useState(null);

  /* Which occurrence's comments are shown — null means every comment on this
     single discussion page. Purely local; posting is always auto-bucketed to
     the next occurrence regardless of this filter. */
  const [filterDate, setFilterDate] = useState(null);

  /* Bumped whenever the calendar's post-selection comment prompt posts a
     comment, so the (separately fetched) comments list below picks it up. */
  const [commentsVersion, setCommentsVersion] = useState(0);

  /* Reset loading/error/filter state when navigating to a different run. Adjusting
     state during render (rather than in an effect) avoids an extra re-render. */
  const [prevId, setPrevId] = useState(id);
  if (id !== prevId) {
    setPrevId(id);
    setLoading(true);
    setError(null);
    setFilterDate(null);
  }

  useEffect(() => {
    fetch(`/api/runs/${id}`)
      .then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e.error));
        return res.json();
      })
      .then((data) => setRun(data.row))
      .catch((err) => setError(errorMessage(err, "Failed to load run.")))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <main className="main">
      <div className="container detail-container">
        <Link to="/runs" className="detail-back-link">
          <IconArrowLeft />
          Back to all runs
        </Link>

        {loading && (
          <p className="status-text loading">Loading run details…</p>
        )}

        {error && (
          <div className="error-box">
            <strong>Error:</strong> {error}
          </div>
        )}

        {!loading && !error && run && (
          <>
            <div className="detail-hero">
              <div className="detail-hero-badge">
                <span className="detail-hero-day">{cellValue(run.weekday)}</span>
                <span className="detail-hero-time">
                  <IconClock />
                  {cellValue(formatTime12h(run.start_times))}
                </span>
              </div>

              <div className="detail-hero-body">
                {run.run_name ? (
                  <>
                    <h1 className="detail-hero-title">{run.run_name}</h1>
                    <h2 className="detail-hero-meetup">{cellValue(run.meetup_location)}</h2>
                  </>
                ) : (
                  <h1 className="detail-hero-title">{cellValue(run.meetup_location)}</h1>
                )}
                {(run.club_name || run.address_intersection) && (
                  <div className="detail-hero-subline">
                    {run.club_name && (
                      <Link to={`/club/${run.club_id}`} className="card-subtitle card-map-link">
                        {run.club_logo_url ? (
                          <img className="card-subtitle-club-logo" src={run.club_logo_url} alt="" />
                        ) : (
                          <IconUsers />
                        )}
                        <span>{run.club_name}</span>
                      </Link>
                    )}
                    {run.address_intersection && (
                      <p className="detail-hero-address">
                        <IconMapPin />
                        <span>{run.address_intersection}</span>
                      </p>
                    )}
                  </div>
                )}

                {run.address_intersection && (
                  <a
                    className="detail-directions-btn"
                    href={googleMapsUrl(run)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <IconMapPin />
                    Get Directions
                  </a>
                )}
              </div>

              <div className="detail-hero-meta">
                {STATS.map(({ key, label }) => (
                  <div key={key} className="detail-hero-meta-item">
                    <span className="detail-hero-meta-label">{label}</span>
                    <span className="detail-hero-meta-value">{cellValue(run[key])}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="detail-calendar-row">
              <RunCalendar
                runId={run.id}
                weekday={run.weekday}
                earliest={run.created_at}
                selectedDate={filterDate}
                onSelectDate={(iso) => setFilterDate((current) => (current === iso ? null : iso))}
                onCommentPosted={() => setCommentsVersion((v) => v + 1)}
              />
              <RunWeather runId={run.id} date={filterDate} />
            </div>

            {filterDate && (
              <div className="comment-scope-banner">
                Viewing comments for{" "}
                {new Date(`${filterDate}T00:00:00`).toLocaleDateString(undefined, {
                  weekday: "long", month: "short", day: "numeric", year: "numeric",
                })}
                <button type="button" onClick={() => setFilterDate(null)}>
                  ← Show all comments
                </button>
              </div>
            )}

            <RunComments
              runId={run.id}
              occurrenceDate={filterDate}
              onPosted={() => setFilterDate(null)}
              refreshKey={commentsVersion}
            />
          </>
        )}
      </div>
    </main>
  );
}
