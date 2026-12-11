import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { IconSearch } from "../icons.jsx";
import UserClubs from "./UserClubs.jsx";

const ROLES = {
  super_admin: { label: "Super admin", accent: "violet" },
  admin: { label: "Club admin", accent: "blue" },
};

export default function Users() {
  const { token } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true); // first load only; later ones keep the list up
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [managingUser, setManagingUser] = useState(null);

  // Only the latest request may update the list, so a slow early search
  // can't overwrite a newer one.
  const latest = useRef(0);
  const loadUsers = useCallback(async (query) => {
    const request = ++latest.current;
    const qs = query ? `?search=${encodeURIComponent(query)}` : "";
    try {
      const data = await authFetch(`/api/users${qs}`, token);
      if (request !== latest.current) return;
      setUsers(data.users);
      setError(null);
    } catch (err) {
      if (request === latest.current) setError(err.message);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const id = setTimeout(() => loadUsers(search.trim()), search ? 250 : 0);
    return () => clearTimeout(id);
  }, [search, loadUsers]);

  return (
    <>
      <div className="adm-toolbar">
        <div className="adm-input adm-search">
          <IconSearch />
          <input
            type="text"
            placeholder="Search by name, email, or phone…"
            aria-label="Search users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && <div className="h-error adm-error" role="alert">{error}</div>}
      {loading ? (
        <p className="adm-note" role="status">Loading users…</p>
      ) : users.length === 0 ? (
        !error && <p className="adm-note">No users found.</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Clubs they run</th>
                <th><span className="h-sr">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const role = ROLES[u.role];
                return (
                  <tr key={u.id}>
                    <td className="adm-cell-main">
                      <div className="adm-id">
                        <div>
                          <strong>{u.name || u.email}</strong>
                          {u.name && <span>{u.email}</span>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Phone">{u.phone || "—"}</td>
                    <td data-label="Role">
                      {role ? <span className={`h-chip acc-${role.accent}`}>{role.label}</span> : "Runner"}
                    </td>
                    <td data-label="Clubs they run">{u.clubs.map((c) => c.name).join(", ") || "—"}</td>
                    <td className="adm-cell-actions">
                      {u.role !== "super_admin" && (
                        <div className="adm-actions">
                          <button type="button" className="adm-btn" onClick={() => setManagingUser(u)}>Assign clubs</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {managingUser && (
        <UserClubs
          user={managingUser}
          onClose={() => setManagingUser(null)}
          onChange={() => loadUsers(search.trim())}
        />
      )}
    </>
  );
}
