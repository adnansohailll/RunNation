import { useState } from "react";
import { useAuth } from "./useAuth.js";
import { IconAlertCircle, IconEye, IconEyeOff, IconLock } from "../icons.jsx";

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

export function AuthError({ children }) {
  return (
    <div className="a-error" role="alert">
      <IconAlertCircle />
      <div>{children}</div>
    </div>
  );
}

/* Re-sends the activation email. Give it key={email} so that a different
   address starts over. */
export function ResendActivation({ email, label }) {
  const { resendActivation } = useAuth();
  const [status, setStatus] = useState("idle"); // idle | sending | sent | failed

  const handleResend = async () => {
    setStatus("sending");
    try {
      await resendActivation(email);
      setStatus("sent");
    } catch {
      setStatus("failed");
    }
  };

  if (status === "sent") return <span role="status">Sent again — check your inbox.</span>;
  return (
    <>
      {status === "failed" && <span role="alert">That didn’t send. </span>}
      <button type="button" className="a-link" onClick={handleResend} disabled={status === "sending"}>
        {status === "sending" ? "Sending…" : status === "failed" ? "Try again" : label}
      </button>
    </>
  );
}
