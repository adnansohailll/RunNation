// Cloudflare Turnstile check for the public forms (login, signup, resend
// activation, forgot password, contact). The browser widget
// (client/src/auth/Captcha.jsx) produces a single-use token that is worthless
// until it's verified here with the secret key.
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const VERIFY_TIMEOUT_MS = 8000;
const MAX_TOKEN_LENGTH = 2048;

let warnedMissingSecret = false;

// Express middleware: rejects the request unless body.captchaToken is valid.
// Like SMTP, it's skipped when unconfigured, so local dev needs no keys.
export async function requireCaptcha(req, res, next) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (!warnedMissingSecret) {
      warnedMissingSecret = true;
      console.warn('TURNSTILE_SECRET_KEY is not set — login, signup, resend-activation, forgot-password and contact are NOT protected by a captcha.');
    }
    return next();
  }

  const token = req.body?.captchaToken;
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN_LENGTH) {
    return res.status(400).json({ error: 'Please complete the security check', code: 'CAPTCHA_FAILED' });
  }

  let result;
  try {
    const verifyRes = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    result = await verifyRes.json();
  } catch (err) {
    console.error('Captcha verification error:', err.message);
    return res.status(503).json({
      error: 'We couldn’t run the security check. Please try again in a moment.',
      code: 'CAPTCHA_UNAVAILABLE',
    });
  }

  if (!result.success) {
    // Logged because a wrong secret key also lands here, not just bots
    console.warn('Captcha rejected:', (result['error-codes'] || []).join(', '));
    return res.status(400).json({
      error: 'The security check failed or expired. Please try again.',
      code: 'CAPTCHA_FAILED',
    });
  }
  next();
}
