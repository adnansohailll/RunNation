import { useState, useEffect } from "react";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { useToast } from "../toast/useToast.js";
import { IconSearch, IconUserPlus } from "../icons.jsx";
import { clubAddress } from "../utils.jsx";
import Modal from "./Modal.jsx";

export default function UserClubs({ user, onClose, onChange }) {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [clubs, setClubs] = useState(user.clubs);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(null);
  const [removing, setRemoving] = useState(null);

  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setResults([]);
      return;
    }
    setSearching(true);
    const id = setTimeout(() => {
      fetch(`/api/clubs?search=${encodeURIComponent(query)}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to search clubs"))))
        .then((data) => setResults(data.clubs))
        .catch((err) => setError(err.message))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(id);
  }, [search]);

  const clubIds = new Set(clubs.map((c) => c.id));
  const candidates = results.filter((c) => !clubIds.has(c.id));

  const addClub = async (club) => {
    setError(null);
    setAdding(club.id);
    try {
      await authFetch(`/api/clubs/${club.id}/admins`, token, {
        method: "POST",
        body: JSON.stringify({ userId: user.id }),
      });
      setClubs((cs) => [...cs, { id: club.id, name: club.name }]);
      setSearch("");
      setResults([]);
      showToast(`${user.name || user.email} added as admin of "${club.name}"`);
      onChange?.();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setAdding(null);
    }
  };

  const removeClub = async (clubId, clubName) => {
    setError(null);
    setRemoving(clubId);
    try {
      await authFetch(`/api/clubs/${clubId}/admins/${user.id}`, token, { method: "DELETE" });
      setClubs((cs) => cs.filter((c) => c.id !== clubId));
      showToast(`${user.name || user.email} removed as admin of "${clubName}"`);
      onChange?.();
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setRemoving(null);
    }
  };

  return (
    <Modal title={`Clubs run by ${user.name || user.email}`} onClose={onClose}>
      {error && <div className="h-error adm-error" role="alert">{error}</div>}

      <div className="adm-field">
        <label className="adm-label" htmlFor="club-search">Assign a club</label>
        <div className="adm-input">
          <IconSearch />
          <input
            type="text"
            id="club-search"
            placeholder="Search clubs by name or location…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {search.trim() && (
          <div className="adm-results">
            {searching ? (
              <p className="adm-results-empty">Searching…</p>
            ) : candidates.length === 0 ? (
              <p className="adm-results-empty">No matching clubs.</p>
            ) : (
              candidates.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  className="adm-result"
                  onClick={() => addClub(c)}
                  disabled={adding === c.id}
                >
                  <span>
                    <strong>{c.name}</strong>
                    <span>{clubAddress(c)}</span>
                  </span>
                  <IconUserPlus />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="adm-field">
        <span className="adm-label">Current clubs</span>
        {clubs.length === 0 ? (
          <p className="adm-hint">Not assigned to any club yet.</p>
        ) : (
          <ul className="adm-list">
            {clubs.map((c) => (
              <li key={c.id} className="adm-list-item">
                <span><strong>{c.name}</strong></span>
                <button
                  type="button"
                  className="adm-btn is-danger"
                  onClick={() => removeClub(c.id, c.name)}
                  disabled={removing === c.id}
                  aria-label={`Remove ${c.name}`}
                >Remove</button>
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
