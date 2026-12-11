import { useState } from "react";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { useToast } from "../toast/useToast.js";
import { DAYS } from "../clubUtils.js";
import { minutesOf } from "../runUtils.js";
import { cellValue, formatTime12h } from "../utils.jsx";
import RunForm from "./RunForm.jsx";

const dayIndex = (run) => DAYS.findIndex((d) => d.full === run.weekday);

const byWeek = (a, b) => dayIndex(a) - dayIndex(b) || minutesOf(a.start_times) - minutesOf(b.start_times);

// A club's runs, in week order, with edit and delete actions. `onChanged` is
// called after either one succeeds so the parent can reload.
export default function RunsTable({ clubId, runs, onChanged }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [editingRun, setEditingRun] = useState(null);

  const handleEditRun = async (fields) => {
    await authFetch(`/api/clubs/${clubId}/runs/${editingRun.id}`, token, {
      method: "PUT",
      body: JSON.stringify(fields),
    });
    showToast("Run updated");
    setEditingRun(null);
    onChanged();
  };

  const handleDeleteRun = async (run) => {
    if (!confirm(`Delete the ${run.weekday} run "${run.run_name || run.meetup_location}"? Its RSVPs and comments go with it. This cannot be undone.`)) return;
    try {
      await authFetch(`/api/clubs/${clubId}/runs/${run.id}`, token, { method: "DELETE" });
      showToast("Run deleted");
      onChanged();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <>
      {runs.length === 0 ? (
        <p className="adm-note">No runs added yet.</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Run</th>
                <th>Day</th>
                <th>Time</th>
                <th>Location</th>
                <th>Distance</th>
                <th>Terrain</th>
                <th><span className="h-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {[...runs].sort(byWeek).map((r) => (
                <tr key={r.id}>
                  <td className="adm-cell-main"><strong>{cellValue(r.run_name)}</strong></td>
                  <td data-label="Day">{cellValue(r.weekday)}</td>
                  <td data-label="Time" className="adm-nowrap">{cellValue(formatTime12h(r.start_times))}</td>
                  <td data-label="Location">{cellValue(r.meetup_location)}</td>
                  <td data-label="Distance">{cellValue(r.average_distance)}</td>
                  <td data-label="Terrain">{cellValue(r.terrain)}</td>
                  <td className="adm-cell-actions">
                    <div className="adm-actions">
                      <button type="button" className="adm-btn" onClick={() => setEditingRun(r)}>Edit</button>
                      <button type="button" className="adm-btn is-danger" onClick={() => handleDeleteRun(r)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingRun && <RunForm run={editingRun} onSave={handleEditRun} onClose={() => setEditingRun(null)} />}
    </>
  );
}
