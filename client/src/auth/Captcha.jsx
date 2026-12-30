import { useEffect, useRef, useState } from "react";
import { CAPTCHA_SITE_KEY, loadTurnstile } from "./turnstile.js";

const MIN_FLEXIBLE_WIDTH = 300; // Turnstile's full-width layout needs this much

/* Cloudflare Turnstile widget. Calls onToken with a token once the visitor
   passes, and with null when that token expires. Tokens are single-use, so
   change this component's `key` after each submit to get a new one. Renders
   nothing when no site key is configured. `onToken` must be stable (a state
   setter is). */
export default function Captcha({ onToken }) {
  const boxRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!CAPTCHA_SITE_KEY) return;
    let cancelled = false;
    let widgetId;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled) return;
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        widgetId = turnstile.render(boxRef.current, {
          sitekey: CAPTCHA_SITE_KEY,
          theme: dark ? "dark" : "light",
          size: boxRef.current.clientWidth < MIN_FLEXIBLE_WIDTH ? "compact" : "flexible",
          callback: (token) => {
            setFailed(false);
            onToken(token);
          },
          "expired-callback": () => onToken(null),
          "error-callback": () => {
            onToken(null);
            setFailed(true);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      onToken(null);
      if (widgetId) window.turnstile.remove(widgetId);
    };
  }, [onToken]);

  if (!CAPTCHA_SITE_KEY) return null;
  return (
    <div className="a-captcha">
      <div ref={boxRef} />
      {failed && (
        <p className="a-hint" role="alert">
          The security check didn’t load. Turn off any ad blocker for this page and refresh.
        </p>
      )}
    </div>
  );
}
