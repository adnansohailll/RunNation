import { useState } from "react";
import { IconX } from "../icons.jsx";
import { WEEKDAYS, timePeriod } from "../utils.jsx";
import TimeSelect from "./TimeSelect.jsx";
import "../auth/auth.css";
import "./admin.css";

const FIELDS = [
  { key: "run_name", label: "Run name", required: true },
  { key: "meetup_location", label: "Meetup location", required: true },
  { key: "address_intersection", label: "Address / intersection" },
  { key: "start_times", label: "Start time", type: "time", defaultValue: "07:00" },
  { key: "average_distance", label: "Distance (e.g. 3 to 5 Miles)" },
  { key: "terrain", label: "Terrain (e.g. Road, Trail)" },
  { key: "pace_groups", label: "Pace groups", defaultValue: "All levels welcome" },
];

// Pass `run` to edit an existing run; omit it to add a new one.
export default function RunForm({ run, onSave, onClose }) {
  const [form, setForm] = useState(() => ({
    weekday: run?.weekday ?? "",
    ...Object.fromEntries(FIELDS.map((f) => [f.key, (run ? run[f.key] : f.defaultValue) ?? ""])),
  }));
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSave(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" onClick={onClose}>
      <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="admin-modal-header">
          <h2>{run ? "Edit run" : "Add run"}</h2>
          <button type="button" className="admin-modal-close" onClick={onClose} aria-label="Close">
            <IconX />
          </button>
        </div>

        {error && <div className="error-box" style={{ marginBottom: 16 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label className="auth-label" htmlFor="run-weekday">Day *</label>
            <select
              id="run-weekday"
              className="auth-input"
              style={{ paddingLeft: 12 }}
              value={form.weekday}
              onChange={update("weekday")}
              required
            >
              <option value="">Choose a day…</option>
              {WEEKDAYS.map((d) => (
                <option key={d.full} value={d.full}>{d.full}</option>
              ))}
            </select>
            {run && form.weekday !== run.weekday && (
              <p className="status-text">
                Existing RSVPs and comments stay on their original {run.weekday} dates.
              </p>
            )}
          </div>

          {FIELDS.map((f) => (
            <div className="auth-field" key={f.key}>
              <label className="auth-label" id={`run-${f.key}-label`} htmlFor={`run-${f.key}`}>
                {f.label}{f.required ? " *" : ""}
              </label>
              {f.type === "time" ? (
                <TimeSelect
                  id={`run-${f.key}`}
                  value={form[f.key]}
                  onChange={(val) => setForm((prev) => ({ ...prev, [f.key]: val }))}
                  required={f.required}
                />
              ) : (
                <input
                  id={`run-${f.key}`}
                  type="text"
                  className="auth-input"
                  style={{ paddingLeft: 12 }}
                  value={form[f.key]}
                  onChange={update(f.key)}
                  required={f.required}
                />
              )}
              {f.type === "time" && run && !timePeriod(form[f.key]) && (
                <p className="status-text">
                  {form[f.key] ? `Saved as "${form[f.key]}".` : "No start time saved."} Choose a time to set one.
                </p>
              )}
            </div>
          ))}

          <div className="admin-modal-actions">
            <button type="button" className="admin-btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="auth-submit" style={{ width: "auto", padding: "10px 22px" }} disabled={submitting}>
              {submitting ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
