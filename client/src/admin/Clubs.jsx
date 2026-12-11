import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { useToast } from "../toast/useToast.js";
import { IconPlus, IconSearch } from "../icons.jsx";
import { ClubAvatar } from "../ClubCard.jsx";
import { plural } from "../clubUtils.js";
import { clubAddress } from "../utils.jsx";
import ClubForm from "./ClubForm.jsx";
import ClubAdmins from "./ClubAdmins.jsx";

export default function Clubs() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true); // first load only; later ones keep the list up
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingClub, setEditingClub] = useState(null);
  const [adminsClub, setAdminsClub] = useState(null);

  // Only the latest request may update the list, so a slow early search
  // can't overwrite a newer one.
  const latest = useRef(0);
  const loadClubs = useCallback(async (query) => {
    const request = ++latest.current;
    const qs = query ? `?search=${encodeURIComponent(query)}` : "";
    try {
      const data = await authFetch(`/api/clubs${qs}`, token);
      if (request !== latest.current) return;
      setClubs(data.clubs);
      setError(null);
    } catch (err) {
      if (request === latest.current) setError(err.message);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const id = setTimeout(() => loadClubs(search.trim()), search ? 250 : 0);
    return () => clearTimeout(id);
  }, [search, loadClubs]);

  const reload = () => loadClubs(search.trim());

  const openForm = (club) => {
    setEditingClub(club);
    setFormOpen(true);
  };

  const handleSave = async (fields) => {
    await authFetch(editingClub ? `/api/clubs/${editingClub.id}` : "/api/clubs", token, {
      method: editingClub ? "PUT" : "POST",
      body: JSON.stringify(fields),
    });
    showToast(`"${fields.name}" ${editingClub ? "updated" : "added"}`);
    setFormOpen(false);
    reload();
  };

  const handleDelete = async (club) => {
    if (club.run_count > 0) {
      showToast(`"${club.name}" still has ${plural(club.run_count, "run")}. Open Manage and delete those first.`, "error");
      return;
    }
    if (!confirm(`Delete "${club.name}"? Its admins, members, and join requests go with it. This cannot be undone.`)) return;
    try {
      await authFetch(`/api/clubs/${club.id}`, token, { method: "DELETE" });
      showToast(`"${club.name}" deleted`);
      reload();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <>
      <div className="adm-toolbar">
        <div className="adm-input adm-search">
          <IconSearch />
          <input
            type="text"
            placeholder="Search clubs…"
            aria-label="Search clubs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button type="button" className="adm-btn is-primary" onClick={() => openForm(null)}>
          <IconPlus /> Add club
        </button>
      </div>

      {error && <div className="h-error adm-error" role="alert">{error}</div>}
      {loading ? (
        <p className="adm-note" role="status">Loading clubs…</p>
      ) : clubs.length === 0 ? (
        !error && <p className="adm-note">No clubs found.</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Club</th>
                <th>Contact</th>
                <th>Admins</th>
                <th><span className="h-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((club) => (
                <tr key={club.id}>
                  <td className="adm-cell-main">
                    <div className="adm-id">
                      <ClubAvatar id={club.id} name={club.name} logo={club.logo_url} />
                      <div>
                        <strong>{club.name}</strong>
                        <span>{clubAddress(club)}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Contact">{club.contact_email || "—"}</td>
                  <td data-label="Admins">
                    {club.admins?.length > 0
                      ? club.admins.map((a) => a.name || a.email).join(", ")
                      : <span className="h-chip acc-flame">No admin</span>}
                  </td>
                  <td className="adm-cell-actions">
                    <div className="adm-actions">
                      {club.pending_count > 0 && (
                        <Link to={`/admin/clubs/${club.id}/runs?tab=requests`} className="adm-btn is-hot">
                          {plural(club.pending_count, "request")}
                        </Link>
                      )}
                      <Link to={`/admin/clubs/${club.id}/runs`} className="adm-btn">
                        Manage <em>{plural(club.run_count ?? 0, "run")}</em>
                      </Link>
                      <button type="button" className="adm-btn" onClick={() => setAdminsClub(club)}>Admins</button>
                      <button type="button" className="adm-btn" onClick={() => openForm(club)}>Edit</button>
                      <button type="button" className="adm-btn is-danger" onClick={() => handleDelete(club)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {formOpen && <ClubForm club={editingClub} onSave={handleSave} onClose={() => setFormOpen(false)} />}
      {adminsClub && (
        <ClubAdmins
          club={adminsClub}
          onClose={() => {
            setAdminsClub(null);
            reload();
          }}
        />
      )}
    </>
  );
}
