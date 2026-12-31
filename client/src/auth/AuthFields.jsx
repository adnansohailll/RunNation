import { useCallback, useState } from "react";
import { useAuth } from "./useAuth.js";
import { IconAlertCircle, IconCheckCircle, IconEye, IconEyeOff, IconLock } from "../icons.jsx";
import Captcha from "./Captcha.jsx";
import { CAPTCHA_SITE_KEY } from "./turnstile.js";

/* Styled by auth-pages.css, so these must render inside <AuthLayout>. */

export function AuthField({ id, label, optional, icon, action, children, ...inputProps }) {
  return (
    <div className="a-field">
      <label htmlFor={id}>
        {label}
        {optional && <em>Optional</em>}
      </label>
      <div className="a-input">
        {icon}
        <input id={id} {...inputProps} />
        {action}
      </div>
      {children}
    </div>
  );
}

export function PasswordField(props) {
  const [visible, setVisible] = useState(false);
  return (
    <AuthField
      {...props}
      type={visible ? "text" : "password"}
      icon={<IconLock />}
      action={
        <button
          type="button"
          className="a-reveal"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <IconEyeOff /> : <IconEye />}
        </button>
      }
    />
  );
}

/* Shown as a live checklist. Together these match the field's `pattern`
   below and the server's check in routes/auth.js. */
const PASSWORD_RULES = [
  { label: "8+ characters",     test: (p) => p.length >= 8 },
  { label: "Uppercase letter",  test: (p) => /[A-Z]/.test(p) },
  { label: "Number",            test: (p) => /\d/.test(p) },
  { label: "Special character", test: (p) => /[^A-Za-z0-9]/.test(p) },
];

/* Password and confirmation, for signup and password reset. The form still has
   to check that the two match when it's submitted. */
export function NewPasswordFields({
  idPrefix, label, password, onPasswordChange, confirmPassword, onConfirmPasswordChange,
}) {
  const mismatch = confirmPassword !== "" && confirmPassword !== password;
  const rulesId = `${idPrefix}-password-rules`;
  const mismatchId = `${idPrefix}-mismatch`;
  return (
    <>
      <PasswordField
        id={`${idPrefix}-password`}
        label={label}
        value={password}
        onChange={onPasswordChange}
        required
        minLength={8}
        pattern="(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}"
        title="At least 8 characters, including one uppercase letter, one number, and one special character"
        autoComplete="new-password"
        aria-describedby={rulesId}
      >
        <ul className="a-rules" id={rulesId}>
          {PASSWORD_RULES.map((r) => {
            const met = r.test(password);
            return (
              <li key={r.label} className={met ? "met" : ""}>
                <IconCheckCircle /> {r.label}
                {met && <span className="h-sr"> (done)</span>}
              </li>
            );
          })}
        </ul>
      </PasswordField>

      <PasswordField
        id={`${idPrefix}-confirm-password`}
        label="Confirm password"
        value={confirmPassword}
        onChange={onConfirmPasswordChange}
        required
        autoComplete="new-password"
        aria-invalid={mismatch}
        aria-describedby={mismatch ? mismatchId : undefined}
      >
        {mismatch && <p className="a-hint" id={mismatchId}>Passwords don’t match yet.</p>}
      </PasswordField>
    </>
  );
}

export function AuthError({ children }) {
  return (
    <div className="a-error" role="alert">
      <IconAlertCircle />
      <div>{children}</div>
    </div>
  );
}

/* Re-sends the activation email. Give it key={email} so that a different
   address starts over. The captcha only appears once the button is clicked,
   and the email goes out as soon as it passes. Don't put this inside a <p>:
   the captcha is a block element. */
export function ResendActivation({ email, label }) {
  const { resendActivation } = useAuth();
  const [status, setStatus] = useState("idle"); // idle | checking | sending | sent | failed

  const send = useCallback(async (captchaToken) => {
    setStatus("sending");
    try {
      await resendActivation(email, captchaToken);
      setStatus("sent");
    } catch {
      setStatus("failed");
    }
  }, [email, resendActivation]);

  const handleToken = useCallback((token) => {
    if (token) send(token);
  }, [send]);

  if (status === "sent") return <span role="status">Sent again — check your inbox.</span>;
  const busy = status === "checking" || status === "sending";
  return (
    <>
      {status === "failed" && <span role="alert">That didn’t send. </span>}
      <button
        type="button"
        className="a-link"
        onClick={() => (CAPTCHA_SITE_KEY ? setStatus("checking") : send())}
        disabled={busy}
      >
        {status === "checking" ? "Checking…" : status === "sending" ? "Sending…" : status === "failed" ? "Try again" : label}
      </button>
      {status === "checking" && <Captcha onToken={handleToken} />}
    </>
  );
}
