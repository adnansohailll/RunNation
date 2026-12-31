import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "./useAuth.js";
import { IconAlertCircle, IconCheckCircle } from "../icons.jsx";
import AuthLayout from "./AuthLayout.jsx";
import RaceBib from "../RaceBib.jsx";
import { AuthError, NewPasswordFields } from "./AuthFields.jsx";

/* Opened from the link in the password reset email. */
export default function ResetPassword() {
  const { resetPassword } = useAuth();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(token ? "form" : "badLink"); // form | submitting | done | badLink

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setStatus("submitting");
    try {
      await resetPassword(token, password);
      setStatus("done");
    } catch (err) {
      if (err.code === "INVALID_RESET_LINK") {
        setStatus("badLink");
      } else {
        setError(err.message);
        setStatus("form");
      }
    }
  };

  return (
    <AuthLayout
      eyebrow="Password reset"
      title="Fresh laces."
      highlight="New password."
      bib={<RaceBib note="Back on course" />}
    >
      {status === "done" && (
        <div role="status">
          <span className="a-badge acc-mint"><IconCheckCircle /></span>
          <h2 className="a-title">Password changed</h2>
          <p className="a-subtitle">
            Log in with your new password. For your security, we’ve logged you out everywhere else.
          </p>
          <Link to="/login" className="h-btn h-btn-primary a-submit">Log in</Link>
        </div>
      )}

      {status === "badLink" && (
        <div role="alert">
          <span className="a-badge acc-flame"><IconAlertCircle /></span>
          <h2 className="a-title">This link doesn’t work</h2>
          <p className="a-subtitle">
            It may have expired, been used already, or been replaced by a newer one. You can ask for a
            new link.
          </p>
          <Link to="/forgot-password" className="h-btn h-btn-primary a-submit">Get a new link</Link>
        </div>
      )}

      {(status === "form" || status === "submitting") && (
        <>
          <h2 className="a-title">Choose a new password</h2>
          <p className="a-subtitle">You’ll use it the next time you log in.</p>

          <form onSubmit={handleSubmit}>
            <NewPasswordFields
              idPrefix="reset"
              label="New password"
              password={password}
              onPasswordChange={(e) => setPassword(e.target.value)}
              confirmPassword={confirmPassword}
              onConfirmPasswordChange={(e) => setConfirmPassword(e.target.value)}
            />

            {error && <AuthError>{error}</AuthError>}

            <button type="submit" className="h-btn h-btn-primary a-submit" disabled={status === "submitting"}>
              {status === "submitting" ? "Saving…" : "Save new password"}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
