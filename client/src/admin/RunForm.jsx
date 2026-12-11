import { useState } from "react";
import { WEEKDAYS, timePeriod } from "../utils.jsx";
import TimeSelect from "./TimeSelect.jsx";
import Modal from "./Modal.jsx";

const FIELDS = [
  { key: "run_name", label: "Run name", required: true },
  { key: "meetup_location", label: "Meetup location", required: true },
  { key: "address_intersection", label: "Address / intersection" },
  { key: "start_times", label: "Start time", type: "time", defaultValue: "07:00" },
  { key: "average_distance", label: "Distance", placeholder: "3 to 5 miles" },
  { key: "terrain", label: "Terrain", placeholder: "Road, Trail, Track" },
  { key: "pace_groups", label: "Pace groups", defaultValue: "All levels welcome" },
];

// Pass `run` to edit an existing run; omit it to add a new one.
export default function RunForm({ run, onSave, onClose }) {
  const [initial] = useState(() => ({
    weekday: run?.weekday ?? "",
    ...Object.fromEntries(FIELDS.map((f) => [f.key, (run ? run[f.key] : f.defaultValue) ?? ""])),
  }));
  const [form, setForm] = useState(initial);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const dirty = Object.keys(initial).some((key) => form[key] !== initial[key]);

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
    <Modal title={run ? "Edit run" : "Add run"} dirty={dirty} onClose={onClose}>
      {(requestClose) => (
        <form onSubmit={handleSubmit}>
          <div className="adm-field">
            <label className="adm-label" htmlFor="run-weekday">Day *</label>
            <div className="adm-input">
              <select id="run-weekday" value={form.weekday} onChange={update("weekday")} required>
                <option value="">Choose a day…</option>
                {WEEKDAYS.map((d) => (
                  <option key={d.full} value={d.full}>{d.full}</option>
                ))}
              </select>
            </div>
            {run && form.weekday !== run.weekday && (
              <p className="adm-hint">
                Existing RSVPs and comments stay on their original {run.weekday} dates.
              </p>
            )}
          </div>

          {FIELDS.map((f) => (
            <div className="adm-field" key={f.key}>
              <label className="adm-label" id={`run-${f.key}-label`} htmlFor={`run-${f.key}`}>
                {f.label}{f.required && " *"}
              </label>
              {f.type === "time" ? (
                <TimeSelect
                  id={`run-${f.key}`}
                  value={form[f.key]}
                  onChange={(val) => setForm((prev) => ({ ...prev, [f.key]: val }))}
                  required={f.required}
                />
              ) : (
                <div className="adm-input">
                  <input
                    id={`run-${f.key}`}
                    type="text"
                    value={form[f.key]}
                    onChange={update(f.key)}
                    required={f.required}
                    placeholder={f.placeholder}
                  />
                </div>
              )}
              {f.type === "time" && run && !timePeriod(form[f.key]) && (
                <p className="adm-hint">
                  {form[f.key] ? `Saved as "${form[f.key]}".` : "No start time saved."} Choose a time to set one.
                </p>
              )}
            </div>
          ))}

          {error && <div className="h-error adm-error" role="alert">{error}</div>}

          <div className="adm-modal-actions">
            <button type="button" className="adm-btn" onClick={requestClose}>Cancel</button>
            <button type="submit" className="adm-btn is-primary" disabled={submitting}>
              {submitting ? "Saving…" : "Save run"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
