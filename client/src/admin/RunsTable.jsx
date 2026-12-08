import { useState } from "react";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { useToast } from "../toast/useToast.js";
import { IconEdit, IconTrash } from "../icons.jsx";
import { cellValue, formatTime12h } from "../utils.jsx";
import RunForm from "./RunForm.jsx";
import "./admin.css";

// A club's runs with edit and delete actions. `onChanged` is called after
// either one succeeds so the parent can reload.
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
    if (!confirm(`Delete the ${run.weekday} run "${run.run_name || run.meetup_location}"? This cannot be undone.`)) return;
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
        <p className="status-text">No runs added yet.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Run Name</th>
                <th>Day</th>
                <th>Time</th>
                <th>Location</th>
                <th>Distance</th>
                <th>Terrain</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td>{cellValue(r.run_name)}</td>
                  <td>{cellValue(r.weekday)}</td>
                  <td>{cellValue(formatTime12h(r.start_times))}</td>
                  <td>{cellValue(r.meetup_location)}</td>
                  <td>{cellValue(r.average_distance)}</td>
                  <td>{cellValue(r.terrain)}</td>
                  <td className="admin-table-actions">
                    <button type="button" className="admin-icon-btn" onClick={() => setEditingRun(r)} aria-label="Edit run">
                      <IconEdit />
                    </button>
                    <button type="button" className="admin-icon-btn danger" onClick={() => handleDeleteRun(r)} aria-label="Delete run">
                      <IconTrash />
                    </button>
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
