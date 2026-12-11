import { useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAuth, authFetch } from "../auth/useAuth.js";
import { IconArrowLeft, IconArrowRight } from "../icons.jsx";
import { ClubAvatar } from "../ClubCard.jsx";
import ClubManager from "./ClubManager.jsx";

// /admin/clubs/:id/runs — manage one club, for super admins. ?tab=requests
// opens on its join requests.
export default function ClubRuns() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { token } = useAuth();
  const [club, setClub] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    authFetch(`/api/clubs/${id}`, token)
      .then((data) => {
        if (cancelled) return;
        setClub(data.club);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => { cancelled = true; };
  }, [id, token]);

  return (
    <>
      <Link to="/admin/clubs" className="adm-back">
        <IconArrowLeft /> All clubs
      </Link>

      {error && <div className="h-error adm-error" role="alert">{error}</div>}
      {!club && !error && <p className="adm-note" role="status">Loading club…</p>}

      {club && (
        <>
          <div className="adm-club">
            <ClubAvatar id={club.id} name={club.name} logo={club.logo_url} size="lg" />
            <h2>{club.name}</h2>
            <Link to={`/club/${club.id}`} className="h-textlink">View public page <IconArrowRight /></Link>
          </div>
          <ClubManager
            key={club.id}
            club={club}
            initialTab={searchParams.get("tab") === "requests" ? "requests" : "runs"}
          />
        </>
      )}
    </>
  );
}
