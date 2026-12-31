import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "./useAuth.js";
import { IconMail } from "../icons.jsx";
import AuthLayout from "./AuthLayout.jsx";
import RaceBib from "../RaceBib.jsx";
import { AuthError, AuthField, PasswordField, ResendActivation } from "./AuthFields.jsx";
import Captcha from "./Captcha.jsx";
import { CAPTCHA_SITE_KEY } from "./turnstile.js";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  // The address that was refused for not being activated yet, if any
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState(null);
  // Bumped after a failed submit: the token is spent, so remount for a new one
  const [captchaKey, setCaptchaKey] = useState(0);
  const joiningClub = location.state?.from?.startsWith("/club/");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setUnverifiedEmail(null);
    if (CAPTCHA_SITE_KEY && !captchaToken) {
      setError("Please complete the security check, then try again.");
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(email, password, captchaToken);
      // Admins land on their dashboard, unless they came here to join a club
      const isAdmin = user.role === "super_admin" || user.role === "admin";
      const redirectTo = location.state?.from || (isAdmin ? "/admin" : "/");
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message);
      setCaptchaKey((k) => k + 1);
      if (err.code === "EMAIL_NOT_VERIFIED") setUnverifiedEmail(email);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Lace up."
      highlight="Your crew’s waiting."
      lede="Log in to RSVP for runs, join clubs, and catch up on the comments."
      bib={<RaceBib note="See you at the start line" />}
    >
      <h2 className="a-title">Log in</h2>
      <p className="a-subtitle">
        {joiningClub
          ? "Log in to join the club — we’ll take you right back to it."
          : <>New to RunNation? <Link to="/signup" state={location.state}>Create an account</Link></>}
      </p>

      {error && (
        <AuthError>
          {error}
          {unverifiedEmail && (
            <> <ResendActivation key={unverifiedEmail} email={unverifiedEmail} label="Resend activation email" /></>
          )}
        </AuthError>
      )}

      <form onSubmit={handleSubmit}>
        <AuthField
          id="login-email"
          label="Email"
          icon={<IconMail />}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        >
          <p className="a-forgot">
            <Link to="/forgot-password" state={{ ...location.state, email }}>Forgot password?</Link>
          </p>
        </PasswordField>
        <Captcha key={captchaKey} onToken={setCaptchaToken} />

        <button type="submit" className="h-btn h-btn-primary a-submit" disabled={submitting}>
          {submitting ? "Logging in…" : "Log in"}
        </button>
      </form>

      {joiningClub && (
        <p className="a-switch">
          New to RunNation? <Link to="/signup" state={location.state}>Create an account</Link>
        </p>
      )}
    </AuthLayout>
  );
}
