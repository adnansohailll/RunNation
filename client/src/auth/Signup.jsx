import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "./useAuth.js";
import { IconMail, IconPhone, IconUser } from "../icons.jsx";
import AuthLayout from "./AuthLayout.jsx";
import RaceBib from "../RaceBib.jsx";
import { AuthError, AuthField, NewPasswordFields, ResendActivation } from "./AuthFields.jsx";
import Captcha from "./Captcha.jsx";
import { CAPTCHA_SITE_KEY } from "./turnstile.js";

export default function Signup() {
  const { signup } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", confirmPassword: "" });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaToken, setCaptchaToken] = useState(null);
  // Bumped after a failed submit: the token is spent, so remount for a new one
  const [captchaKey, setCaptchaKey] = useState(0);
  // Set to the signed-up email once signup succeeds — swaps the form out
  // for a "check your email" confirmation instead of navigating away,
  // since the account isn't usable until the activation link is clicked.
  const [confirmedEmail, setConfirmedEmail] = useState(null);

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (CAPTCHA_SITE_KEY && !captchaToken) {
      setError("Please complete the security check, then try again.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await signup(form, captchaToken);
      setConfirmedEmail(data.email);
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (err) {
      setError(err.message);
      setCaptchaKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedEmail) {
    return (
      <AuthLayout
        eyebrow="One last step"
        title="Almost at"
        highlight="the start line."
        bib={<RaceBib name={form.name} note="Waiting for activation" />}
      >
        <span className="a-badge acc-blue"><IconMail /></span>
        <h2 className="a-title">Check your email</h2>
        <p className="a-subtitle">
          We sent an activation link to <strong>{confirmedEmail}</strong>. Click it to activate your
          account and you’re in. The link works for 24 hours.
        </p>
        <Link to="/login" state={location.state} className="h-btn h-btn-primary a-submit">Back to log in</Link>
        <div className="a-switch">
          Didn’t get it? <ResendActivation email={confirmedEmail} label="Resend the email" />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      eyebrow="Join RunNation"
      title="Grab your bib."
      highlight="Meet your crew."
      lede="One free account to join clubs, RSVP for runs, and share photos and voice notes."
      bib={<RaceBib name={form.name} fallback="YOU" note="Ready for the first run" />}
    >
      <h2 className="a-title">Create an account</h2>
      <p className="a-subtitle">
        Already have one? <Link to="/login" state={location.state}>Log in</Link>
      </p>

      <form onSubmit={handleSubmit}>
        <div className="a-row">
          <AuthField
            id="signup-name"
            label="Name"
            icon={<IconUser />}
            type="text"
            value={form.name}
            onChange={update("name")}
            required
            autoComplete="name"
          />
          <AuthField
            id="signup-phone"
            label="Phone"
            optional
            icon={<IconPhone />}
            type="tel"
            value={form.phone}
            onChange={update("phone")}
            autoComplete="tel"
          />
        </div>

        <AuthField
          id="signup-email"
          label="Email"
          icon={<IconMail />}
          type="email"
          value={form.email}
          onChange={update("email")}
          required
          autoComplete="email"
        />

        <NewPasswordFields
          idPrefix="signup"
          label="Password"
          password={form.password}
          onPasswordChange={update("password")}
          confirmPassword={form.confirmPassword}
          onConfirmPasswordChange={update("confirmPassword")}
        />

        {error && <AuthError>{error}</AuthError>}

        <Captcha key={captchaKey} onToken={setCaptchaToken} />

        <button type="submit" className="h-btn h-btn-primary a-submit" disabled={submitting}>
          {submitting ? "Signing up…" : "Sign up"}
        </button>
      </form>
    </AuthLayout>
  );
}
