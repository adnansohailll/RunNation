import { NavLink, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import ClubDashboard from "./ClubDashboard.jsx";
import "../home.css";
import "./admin.css";

// /admin's index route: super admins land on the Clubs tab; club
// admins don't have sub-routes, so there's nowhere to redirect them to.
export function AdminIndex() {
  const { user } = useAuth();
  if (user?.role === "super_admin") return <Navigate to="clubs" replace />;
  return null;
}

export default function AdminLayout() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";

  return (
    <main className="home adm">
      <div className="h-wrap">
        <header className="adm-head">
          <div>
            <p className="h-eyebrow">{isSuperAdmin ? "Super admin" : "Club admin"}</p>
            <h1 className="h-h2">{isSuperAdmin ? "Admin" : "My club"}</h1>
          </div>
          {isSuperAdmin && (
            <nav className="adm-nav" aria-label="Admin sections">
              <NavLink to="clubs">Clubs</NavLink>
              <NavLink to="users">Users</NavLink>
            </nav>
          )}
        </header>

        {isSuperAdmin ? <Outlet /> : <ClubDashboard />}
      </div>
    </main>
  );
}
