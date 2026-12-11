import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "./useAuth.js";
import { IconAlertCircle, IconCheckCircle } from "../icons.jsx";
import AuthLayout from "./AuthLayout.jsx";
import RaceBib from "../RaceBib.jsx";

const COPY = {
  pending: { eyebrow: "One moment", title: "Pinning on", highlight: "your bib…", note: "Almost there" },
  success: { eyebrow: "Welcome to RunNation", title: "You’re in.", highlight: "Let’s run.", note: "Ready for the first run" },
  error:   { eyebrow: "Activation", title: "That link", highlight: "didn’t work.", note: "We’ll get you there" },
};

export default function Activate() {
  const { activate, user } = useAuth();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState(token ? "pending" : "missing");
  const [error, setError] = useState(null);
  // StrictMode/effect re-runs would otherwise consume the (single-use)
  // token twice, turning the second call into a false "invalid link" error.
  const attempted = useRef(false);

  useEffect(() => {
    if (!token || attempted.current) return;
    attempted.current = true;
    activate(token)
      .then(() => setStatus("success"))
      .catch((err) => {
        setError(err.message);
        setStatus("error");
      });
  }, [token, activate]);

  const { note, ...copy } = COPY[status] ?? COPY.error;

  return (
    <AuthLayout {...copy} bib={<RaceBib name={status === "success" ? user?.name : ""} note={note} />}>
      {status === "pending" && (
        <div role="status">
          <h2 className="a-title">Activating your account…</h2>
          <p className="a-subtitle a-last">Hang tight, this only takes a second.</p>
        </div>
      )}

      {status === "success" && (
        <>
          <span className="a-badge acc-mint"><IconCheckCircle /></span>
          <h2 className="a-title">You’re all set!</h2>
          <p className="a-subtitle">Your account is activated and you’re logged in.</p>
          <Link to="/clubs" className="h-btn h-btn-primary a-submit">Find your club</Link>
          <p className="a-switch"><Link to="/">Go to the home page</Link></p>
        </>
      )}

      {(status === "error" || status === "missing") && (
        <>
          <span className="a-badge acc-flame"><IconAlertCircle /></span>
          <h2 className="a-title">Activation link problem</h2>
          <p className="a-subtitle" role="alert">
            {status === "missing" ? "This link is missing its activation token." : `${error}.`} Log in with
            your email and password, and we’ll offer to send you a new one.
          </p>
          <Link to="/login" className="h-btn h-btn-primary a-submit">Log in</Link>
          <p className="a-switch">No account yet? <Link to="/signup">Sign up</Link></p>
        </>
      )}
    </AuthLayout>
  );
}
