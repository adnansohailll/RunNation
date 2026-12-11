import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { IconArrowLeft, IconArrowRight, IconCheckCircle, IconX } from "./icons.jsx";
import { useAuth, authFetch } from "./auth/useAuth.js";
import { useToast } from "./toast/useToast.js";
import { ClubAvatar } from "./ClubCard.jsx";
import { ANSWER_LABELS, longDate, shortDate } from "./runUtils.js";
import { toISODate } from "./runOccurrences.js";
import RunWeather from "./RunWeather.jsx";

/* The pieces of the run page that deal with particular dates: RSVPs, who's
   coming, and the weather. Styled by run-detail.css, inside .home. */

const ANSWERS = [
  { value: "in",         label: "I’m in" },
  { value: "interested", label: "Interested" },
  { value: "cant",       label: "Can’t make it" },
];

/* Starting point for the note offered after answering; it can be edited */
const STARTER_NOTES = {
  in: "I’m coming!",
  interested: "I’m interested, might join.",
  cant: "I can’t make it this time.",
};

/* ---- The offer to leave a comment, right after answering. Skipping it
   leaves the answer as it is. ---- */
export function AnswerNote({ runId, iso, status, onPosted, onClose }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [text, setText] = useState(STARTER_NOTES[status] || "");
  const [posting, setPosting] = useState(false);

  const post = async (e) => {
    e.preventDefault();
    setPosting(true);
    try {
      await authFetch(`/api/runs/${runId}/comments`, token, {
        method: "POST",
        body: JSON.stringify({ body: text, occurrence_date: iso }),
      });
      showToast("Comment posted");
      onPosted(iso);
      onClose();
    } catch (err) {
      showToast(err.message, "error");
      setPosting(false);
    }
  };

  return (
    <form className="rd-note" onSubmit={post}>
      <label htmlFor={`rd-note-${iso}`}>Saved. Want to tell the group?</label>
      <textarea
        id={`rd-note-${iso}`}
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div>
        <button type="button" className="rd-textbtn" onClick={onClose} disabled={posting}>No thanks</button>
        <button type="submit" className="h-btn h-btn-primary rd-btn-sm" disabled={posting || !text.trim()}>
          {posting ? "Posting…" : "Post comment"}
        </button>
      </div>
    </form>
  );
}

function People({ title, people, accent }) {
  if (people.length === 0) return null;
  return (
    <div className="rd-people">
      <p>{title} <em>{people.length}</em></p>
      <ul>
        {people.map((p) => (
          <li key={p.id} className={`acc-${accent}`}>
            <ClubAvatar id={p.id} name={p.name} size="sm" /> {p.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---- A row of run days, seven at a time, oldest first ---- */
function DateStrip({ dates, offset, onOffset, selected, onSelect, todayISO, nextISO, attendance }) {
  const stripRef = useRef(null);
  const total = dates.length;
  const end = total - offset;
  const shown = dates.slice(Math.max(0, end - 7), end);

  /* On phones the strip scrolls sideways; start at the newest dates */
  useEffect(() => {
    const el = stripRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [offset]);

  return (
    <>
      <div className="h-section-head rd-dates-head">
        <div>
          <p className="h-eyebrow">Week by week</p>
          <h2 className="h-h2">Pick a run day</h2>
        </div>
        {total > 7 && (
          <div className="rd-pager">
            <button type="button" aria-label="Earlier dates" disabled={end <= 7} onClick={() => onOffset(Math.min(offset + 7, total - 7))}>
              <IconArrowLeft />
            </button>
            <button type="button" aria-label="Later dates" disabled={offset === 0} onClick={() => onOffset(Math.max(offset - 7, 0))}>
              <IconArrowRight />
            </button>
          </div>
        )}
      </div>

      <div ref={stripRef} className="h-days rd-dates" role="group" aria-label="Run days">
        {shown.map((date) => {
          const iso = toISODate(date);
          const past = iso < todayISO;
          const going = attendance.peopleOn(iso).in.length;
          const status = attendance.myStatusOn(iso);
          return (
            <button
              key={iso}
              type="button"
              className={`h-day${past ? " is-past" : ""}${iso === selected ? " active" : ""}`}
              aria-pressed={iso === selected}
              aria-label={`${longDate(iso)}, ${going} ${past ? "in" : "going"}${status ? `, ${ANSWER_LABELS[status]}` : ""}`}
              onClick={() => onSelect(iso)}
            >
              <span className="h-day-name">
                {shortDate(iso)}
                {iso === nextISO ? <i>Next</i> : iso === todayISO ? <i>Today</i> : null}
              </span>
              <span className="h-mono">
                {status === "in" && <IconCheckCircle />}
                {going > 0 ? `${going} ${past ? "in" : "going"}` : past ? "—" : "No one yet"}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/* ---- Who's coming on one date, with the visitor's own answer ---- */
function DayPanel({ runId, iso, isPast, attendance, onCommentPosted }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [noteFor, setNoteFor] = useState(null); // the answer just given
  const people = attendance.peopleOn(iso);
  const status = attendance.myStatusOn(iso);
  const nobody = people.in.length + people.interested.length === 0;

  const choose = async (value) => {
    setNoteFor(null);
    try {
      setNoteFor(await attendance.answer(iso, value));
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="rd-panel">
      <h3>{isPast ? "Who signed up" : "Who’s coming"}</h3>

      {!isPast && (token ? (
        <div className="rd-answers" role="group" aria-label="Are you coming?">
          {ANSWERS.map((a) => (
            <button
              key={a.value}
              type="button"
              className={`is-${a.value}${status === a.value ? " active" : ""}`}
              aria-pressed={status === a.value}
              disabled={attendance.busy}
              onClick={() => choose(a.value)}
            >
              {status === a.value && (a.value === "cant" ? <IconX /> : <IconCheckCircle />)}
              {a.label}
            </button>
          ))}
        </div>
      ) : (
        <p className="rd-quiet">
          <Link to="/login" state={{ from: `/run/${runId}` }}>Log in</Link> to say if you’re coming.
        </p>
      ))}

      {noteFor && (
        <AnswerNote
          key={`${iso}-${noteFor}`}
          runId={runId}
          iso={iso}
          status={noteFor}
          onPosted={onCommentPosted}
          onClose={() => setNoteFor(null)}
        />
      )}

      {nobody ? (
        <p className="rd-quiet">{isPast ? "No one RSVP’d for this one." : "No one has answered yet. Be the first."}</p>
      ) : (
        <>
          <People title={isPast ? "In" : "Going"} people={people.in} accent="mint" />
          <People title="Interested" people={people.interested} accent="violet" />
        </>
      )}
    </div>
  );
}

export default function RunDates({
  runId, dates, offset, onOffset, selected, onSelect, todayISO, nextISO, attendance, onCommentPosted,
}) {
  const isPast = selected < todayISO;
  return (
    <section className="h-section rd-dates-section">
      <div className="h-wrap">
        <DateStrip
          dates={dates}
          offset={offset}
          onOffset={onOffset}
          selected={selected}
          onSelect={onSelect}
          todayISO={todayISO}
          nextISO={nextISO}
          attendance={attendance}
        />

        <p className="rd-day-title" role="status">{longDate(selected)}</p>
        <div className="rd-day">
          <DayPanel
            key={selected}
            runId={runId}
            iso={selected}
            isPast={isPast}
            attendance={attendance}
            onCommentPosted={onCommentPosted}
          />
          <div className="rd-panel">
            <h3>{isPast ? "How the weather was" : "Weather at the start"}</h3>
            <RunWeather key={selected} runId={runId} date={selected} />
          </div>
        </div>
      </div>
    </section>
  );
}
