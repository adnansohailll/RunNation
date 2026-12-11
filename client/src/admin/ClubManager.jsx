import { useState, useEffect, useCallback } from "react";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { useToast } from "../toast/useToast.js";
import { IconPlus } from "../icons.jsx";
import { cellValue } from "../utils.jsx";
import RunForm from "./RunForm.jsx";
import RunsTable from "./RunsTable.jsx";

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : "—";

/* One club's runs, members, and join requests. Used by club admins (on their
   dashboard) and super admins (from the clubs list). Render it with
   key={club.id}, so that switching clubs starts fresh. */
export default function ClubManager({ club, initialTab = "runs" }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [runs, setRuns] = useState([]);
  const [joinRequests, setJoinRequests] = useState([]);
  const [loading, setLoading] = useState(true); // first load only; later ones keep the page up
  const [error, setError] = useState(null);
  const [tab, setTab] = useState(initialTab);
  const [formOpen, setFormOpen] = useState(false);
  const [busyId, setBusyId] = useState(null); // join-request row being acted on

  const load = useCallback(async () => {
    try {
      const [runsData, requestsData] = await Promise.all([
        authFetch(`/api/clubs/${club.id}/runs`, token),
        authFetch(`/api/clubs/${club.id}/join-requests`, token),
      ]);
      setRuns(runsData.runs);
      setJoinRequests(requestsData.requests);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [club.id, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load only sets state after its requests finish
    load();
  }, [load]);

  const pending = joinRequests.filter((r) => r.status === "pending");
  const members = joinRequests.filter((r) => r.status === "approved");

  const act = async (row, request, message) => {
    setBusyId(row.id);
    try {
      await request();
      showToast(message);
      await load();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const respond = (r, status) =>
    act(
      r,
      () =>
        authFetch(`/api/clubs/${club.id}/join-requests/${r.id}/respond`, token, {
          method: "POST",
          body: JSON.stringify({ status }),
        }),
      status === "approved" ? "Request approved" : "Request rejected"
    );

  const removeMember = (m) => {
    if (!confirm(`Remove ${m.user_name || m.user_email} from ${club.name}?`)) return;
    act(
      m,
      () => authFetch(`/api/clubs/${club.id}/members/${m.user_id}`, token, { method: "DELETE" }),
      "Member removed"
    );
  };

  const handleAddRun = async (fields) => {
    await authFetch(`/api/clubs/${club.id}/runs`, token, { method: "POST", body: JSON.stringify(fields) });
    showToast("Run added");
    setFormOpen(false);
    load();
  };

  if (loading) return <p className="adm-note" role="status">Loading club…</p>;

  const tabs = [
    { key: "runs", label: "Runs", count: runs.length },
    { key: "members", label: "Members", count: members.length },
    { key: "requests", label: "Requests", count: pending.length, hot: pending.length > 0 },
  ];

  return (
    <>
      {error && <div className="h-error adm-error" role="alert">{error}</div>}

      <div className="adm-toolbar">
        <div className="h-tabs adm-tabs" role="group" aria-label={`${club.name} sections`}>
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`${tab === t.key ? "active" : ""}${t.hot ? " hot" : ""}`}
              aria-pressed={tab === t.key}
              onClick={() => setTab(t.key)}
            >
              {t.label} <em>{t.count}</em>
            </button>
          ))}
        </div>
        {tab === "runs" && (
          <button type="button" className="adm-btn is-primary" onClick={() => setFormOpen(true)}>
            <IconPlus /> Add run
          </button>
        )}
      </div>

      {tab === "runs" && <RunsTable clubId={club.id} runs={runs} onChanged={load} />}

      {tab === "members" && (
        members.length === 0 ? (
          <p className="adm-note">No members yet. People show up here once their join request is approved.</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Member since</th>
                  <th><span className="h-sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="adm-cell-main"><strong>{cellValue(m.user_name)}</strong></td>
                    <td data-label="Email">{cellValue(m.user_email)}</td>
                    <td data-label="Member since">{formatDate(m.responded_at)}</td>
                    <td className="adm-cell-actions">
                      <div className="adm-actions">
                        <button
                          type="button"
                          className="adm-btn is-danger"
                          onClick={() => removeMember(m)}
                          disabled={busyId === m.id}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === "requests" && (
        pending.length === 0 ? (
          <p className="adm-note">No one is waiting to join right now.</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Requested</th>
                  <th><span className="h-sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {pending.map((r) => (
                  <tr key={r.id}>
                    <td className="adm-cell-main"><strong>{cellValue(r.user_name)}</strong></td>
                    <td data-label="Email">{cellValue(r.user_email)}</td>
                    <td data-label="Requested">{formatDate(r.created_at)}</td>
                    <td className="adm-cell-actions">
                      <div className="adm-actions">
                        <button
                          type="button"
                          className="adm-btn is-approve"
                          onClick={() => respond(r, "approved")}
                          disabled={busyId === r.id}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="adm-btn is-danger"
                          onClick={() => respond(r, "rejected")}
                          disabled={busyId === r.id}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {formOpen && <RunForm onSave={handleAddRun} onClose={() => setFormOpen(false)} />}
    </>
  );
}
