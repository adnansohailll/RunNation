import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "./useAuth.js";
import { IconMail } from "../icons.jsx";
import AuthLayout from "./AuthLayout.jsx";
import RaceBib from "../RaceBib.jsx";
import { AuthError, AuthField } from "./AuthFields.jsx";
import Captcha from "./Captcha.jsx";
import { CAPTCHA_SITE_KEY } from "./turnstile.js";

export default function ForgotPassword() {
  const { forgotPassword } = useAuth();
  const location = useLocation();
  // Carried over from the login form, if anything was typed there
  const [email, setEmail] = useState(location.state?.email ?? "");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState(null);
  const [captchaToken, setCaptchaToken] = useState(null);
  // Bumped after a failed submit: the token is spent, so remount for a new one
  const [captchaKey, setCaptchaKey] = useState(0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (CAPTCHA_SITE_KEY && !captchaToken) {
      setError("Please complete the security check, then try again.");
      return;
    }
    setSubmitting(true);
    try {
      await forgotPassword(email, captchaToken);
      setSentTo(email);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (err) {
      setError(err.message);
      setCaptchaKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Password reset"
      title="Lost your stride?"
      highlight="Let’s get you back."
      lede="We’ll email you a link to choose a new password."
      bib={<RaceBib note="Back on course soon" />}
    >
      {sentTo ? (
        <>
          <span className="a-badge acc-blue"><IconMail /></span>
          <h2 className="a-title">Check your email</h2>
          <p className="a-subtitle" role="status">
            If there’s an account for <strong>{sentTo}</strong>, we’ve sent it a link to choose a new
            password. The link works for 1 hour.
          </p>
          <Link to="/login" state={location.state} className="h-btn h-btn-primary a-submit">Back to log in</Link>
          <p className="a-switch">
            Nothing after a minute or two? Check your spam folder, or{" "}
            <button type="button" className="a-link" onClick={() => setSentTo(null)}>try again</button>.
          </p>
        </>
      ) : (
        <>
          <h2 className="a-title">Forgot your password?</h2>
          <p className="a-subtitle">Enter the email you signed up with and we’ll send you a reset link.</p>

          {error && <AuthError>{error}</AuthError>}

          <form onSubmit={handleSubmit}>
            <AuthField
              id="forgot-email"
              label="Email"
              icon={<IconMail />}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
            <Captcha key={captchaKey} onToken={setCaptchaToken} />

            <button type="submit" className="h-btn h-btn-primary a-submit" disabled={submitting}>
              {submitting ? "Sending…" : "Send reset link"}
            </button>
          </form>

          <p className="a-switch">
            Remembered it? <Link to="/login" state={location.state}>Log in</Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
