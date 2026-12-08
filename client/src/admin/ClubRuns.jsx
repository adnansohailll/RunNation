import { useState, useEffect, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { IconArrowLeft } from "../icons.jsx";
import RunsTable from "./RunsTable.jsx";
import "../auth/auth.css";
import "./admin.css";

// /admin/clubs/:id/runs — one club's runs, for super admins.
export default function ClubRuns() {
  const { id } = useParams();
  const { token } = useAuth();
  const [club, setClub] = useState(null);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    Promise.all([
      authFetch(`/api/clubs/${id}`, token),
      authFetch(`/api/clubs/${id}/runs`, token),
    ])
      .then(([clubData, runsData]) => {
        setClub(clubData.club);
        setRuns(runsData.runs);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, token]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <Link to="/admin/clubs" className="admin-back-link">
        <IconArrowLeft /> All clubs
      </Link>

      {error && <div className="error-box" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <p className="status-text loading">Loading runs…</p>
      ) : club && (
        <>
          <div className="admin-toolbar">
            <h2 className="section-title" style={{ fontSize: "1.05rem" }}>{club.name} runs</h2>
            <span className="badge">{runs.length} run{runs.length === 1 ? "" : "s"}</span>
          </div>
          <RunsTable clubId={club.id} runs={runs} onChanged={load} />
        </>
      )}
    </div>
  );
}
