import { useState } from "react";
import { Link } from "react-router-dom";
import "./contact.css";
import { IconCheckCircle, IconMail, IconUser } from "./icons.jsx";
import { useAuth } from "./auth/useAuth.js";
import AuthLayout from "./auth/AuthLayout.jsx";
import { AuthError, AuthField } from "./auth/AuthFields.jsx";
import Captcha from "./auth/Captcha.jsx";
import { CAPTCHA_SITE_KEY } from "./auth/turnstile.js";
import RaceBib from "./RaceBib.jsx";

// Must match TOPICS in server/src/routes/contact.js
const TOPICS = [
  "General question",
  "Add or update a run club",
  "Remove a listing",
  "Privacy request",
  "Something else",
];
const MAX_MESSAGE = 5000;

/* Contact form. The server emails the message to the RunNation team with
   the sender as Reply-To. Shares the login/signup page frame. */
export default function Contact() {
  const { user } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [topic, setTopic] = useState(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // hidden spam trap
  const [status, setStatus] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState(null);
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
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, topic, message, website, captchaToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Your message couldn’t be sent. Please try again.");
      setStatus("sent");
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "Couldn’t reach the server. Check your connection and try again." : err.message);
      setCaptchaKey((k) => k + 1);
      setStatus("idle");
    }
  };

  const sendAnother = () => {
    setTopic(TOPICS[0]);
    setMessage("");
    setStatus("idle");
  };

  return (
    <AuthLayout
      eyebrow="Contact us"
      title="Questions?"
      highlight="We’re all ears."
      lede="Add or update a run club, ask for a listing to be removed, make a privacy request, or just say hi. We read every message and reply by email."
      bib={<RaceBib fallback="HELLO" note="Say hi to the team" icon={<IconMail />} />}
    >
      {status === "sent" ? (
        <>
          <span className="a-badge acc-mint"><IconCheckCircle /></span>
          <h2 className="a-title">Message sent!</h2>
          <p className="a-subtitle">
            Thanks, {name.split(" ")[0]}. We’ll get back to you at <strong>{email}</strong>.
          </p>
          <Link to="/clubs" className="h-btn h-btn-primary a-submit">Find a run club</Link>
          <p className="a-switch">
            <button type="button" className="a-link" onClick={sendAnother}>Send another message</button>
          </p>
        </>
      ) : (
        <>
          <h2 className="a-title">Send us a message</h2>
          <p className="a-subtitle">All fields are required.</p>

          {error && <AuthError>{error}</AuthError>}

          <form onSubmit={handleSubmit}>
            <div className="a-row">
              <AuthField
                id="contact-name"
                label="Name"
                icon={<IconUser />}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
                autoComplete="name"
              />
              <AuthField
                id="contact-email"
                label="Email"
                icon={<IconMail />}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="a-field">
              <label htmlFor="contact-topic">Topic</label>
              <div className="a-input">
                <select id="contact-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
                  {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="a-field">
              <label htmlFor="contact-message">
                Message
                {message.length > MAX_MESSAGE * 0.8 && <em>{message.length} / {MAX_MESSAGE}</em>}
              </label>
              <div className="a-input">
                <textarea
                  id="contact-message"
                  rows={6}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  maxLength={MAX_MESSAGE}
                  placeholder={topic === "Add or update a run club"
                    ? "Club name, city, meeting spot, and weekly run days and times"
                    : "How can we help?"}
                />
              </div>
            </div>

            {/* Spam trap: hidden from people and screen readers */}
            <div className="ct-trap" aria-hidden="true">
              <label htmlFor="contact-website">Website</label>
              <input
                id="contact-website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <Captcha key={captchaKey} onToken={setCaptchaToken} />

            <button type="submit" className="h-btn h-btn-primary a-submit" disabled={status === "sending"}>
              {status === "sending" ? "Sending…" : "Send message"}
            </button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
