import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import { ClubAvatar } from "../ClubCard.jsx";
import { IconArrowRight } from "../icons.jsx";
import ClubManager from "./ClubManager.jsx";

// A club admin's home: the club(s) they run, one at a time.
export default function ClubDashboard() {
  const { user } = useAuth();
  const clubs = user?.clubs || [];
  const [activeClubId, setActiveClubId] = useState(clubs[0]?.id ?? null);
  const club = clubs.find((c) => c.id === activeClubId);

  if (!club) {
    return <p className="adm-note">You’re not an admin of any club yet.</p>;
  }

  return (
    <>
      {clubs.length > 1 && (
        <div className="adm-nav adm-club-switch" role="group" aria-label="Your clubs">
          {clubs.map((c) => (
            <button
              key={c.id}
              type="button"
              className={c.id === activeClubId ? "active" : ""}
              aria-pressed={c.id === activeClubId}
              onClick={() => setActiveClubId(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <div className="adm-club">
        <ClubAvatar id={club.id} name={club.name} size="lg" />
        <h2>{club.name}</h2>
        <Link to={`/club/${club.id}`} className="h-textlink">View public page <IconArrowRight /></Link>
      </div>

      <ClubManager key={club.id} club={club} />
    </>
  );
}
