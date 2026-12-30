// Public by design, so it's safe in the code. Never put the matching secret key
// here or anywhere in the repo: it's TURNSTILE_SECRET_KEY on the server.
const LIVE_SITE_KEY = "0x4AAAAAAHKLWFm86q8CCuGD";

// Builds use the live key, which only works on the domains listed in Cloudflare.
// Local dev uses the test key from .env.local, or no captcha if there isn't one.
export const CAPTCHA_SITE_KEY =
  import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.PROD ? LIVE_SITE_KEY : undefined);

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading = null;

// Loads Cloudflare's script once, and only on pages that show the widget.
export function loadTurnstile() {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile unavailable")));
      script.onerror = () => {
        script.remove();
        loading = null; // let the next visit to the page try again
        reject(new Error("Turnstile failed to load"));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}
