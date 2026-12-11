import { useState, useEffect, useCallback } from "react";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { useToast } from "../toast/useToast.js";
import { IconSearch, IconUserPlus } from "../icons.jsx";
import Modal from "./Modal.jsx";

export default function ClubAdmins({ club, onClose }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(null);

  const loadAdmins = useCallback(() => {
    setLoading(true);
    authFetch(`/api/clubs/${club.id}/admins`, token)
      .then((data) => setAdmins(data.admins))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [club.id, token]);

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setResults([]);
      return;
    }
    setSearching(true);
    const id = setTimeout(() => {
      authFetch(`/api/users?search=${encodeURIComponent(query)}`, token)
        .then((data) => setResults(data.users))
        .catch((err) => setError(err.message))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(id);
  }, [search, token]);

  const adminIds = new Set(admins.map((a) => a.id));
  const candidates = results.filter((u) => u.role !== "super_admin" && !adminIds.has(u.id));

  const addAdmin = async (userId, userLabel) => {
    setError(null);
    setAdding(userId);
    try {
      const data = await authFetch(`/api/clubs/${club.id}/admins`, token, {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
      setAdmins(data.admins);
      setSearch("");
      setResults([]);
      showToast(`${userLabel} added as admin of "${club.name}"`);
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setAdding(null);
    }
  };

  const removeAdmin = async (userId, userLabel) => {
    setError(null);
    try {
      const data = await authFetch(`/api/clubs/${club.id}/admins/${userId}`, token, { method: "DELETE" });
      setAdmins(data.admins);
      showToast(`${userLabel} removed as admin of "${club.name}"`);
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    }
  };

  return (
    <Modal title={`Admins of ${club.name}`} onClose={onClose}>
      {error && <div className="h-error adm-error" role="alert">{error}</div>}

      <div className="adm-field">
        <label className="adm-label" htmlFor="admin-search">Add an admin</label>
        <div className="adm-input">
          <IconSearch />
          <input
            type="text"
            id="admin-search"
            placeholder="Search users by name, email, or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {search.trim() && (
          <div className="adm-results">
            {searching ? (
              <p className="adm-results-empty">Searching…</p>
            ) : candidates.length === 0 ? (
              <p className="adm-results-empty">No matching users.</p>
            ) : (
              candidates.map((u) => (
                <button
                  type="button"
                  key={u.id}
                  className="adm-result"
                  onClick={() => addAdmin(u.id, u.name || u.email)}
                  disabled={adding === u.id}
                >
                  <span>
                    <strong>{u.name || u.email}</strong>
                    {u.name && <span>{u.email}</span>}
                  </span>
                  <IconUserPlus />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="adm-field">
        <span className="adm-label">Current admins</span>
        {loading ? (
          <p className="adm-hint">Loading admins…</p>
        ) : admins.length === 0 ? (
          <p className="adm-hint">No admins assigned yet.</p>
        ) : (
          <ul className="adm-list">
            {admins.map((a) => (
              <li key={a.id} className="adm-list-item">
                <span>
                  <strong>{a.name || a.email}</strong>
                  {a.name && <span>{a.email}</span>}
                </span>
                <button type="button" className="adm-btn is-danger" onClick={() => removeAdmin(a.id, a.name || a.email)} aria-label={`Remove ${a.name || a.email}`}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="adm-modal-actions">
        <button type="button" className="adm-btn" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}
