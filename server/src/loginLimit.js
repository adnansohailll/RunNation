import pool from './db.js';

// Pauses logins for an email after too many wrong passwords. Kept in the
// database because Vercel's instances don't share memory.
const WINDOW_MINUTES = 15;
// From one connection. Low, since this is the normal guessing case.
const MAX_PER_EMAIL_AND_IP = 5;
// From all connections together, for guessing spread over many addresses.
// Higher, so that a stranger can't easily lock someone out of their account.
const MAX_PER_EMAIL = 20;

function clientIp(req) {
  // Vercel sets this header itself, so visitors can't fake it there
  return String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'unknown';
}

// Call before checking the password. Counts this attempt up front, so that
// many requests sent at once can't all slip under the limit. Returns
// { blocked: true, minutes } or { blocked: false, clear }; call clear() when
// the password turns out to be right.
export async function startLoginAttempt(req, email) {
  const ip = clientIp(req);
  try {
    await pool.query(`DELETE FROM login_attempts WHERE created_at < now() - make_interval(mins => $1)`, [WINDOW_MINUTES]);
    const { rows: [attempt] } = await pool.query(
      'INSERT INTO login_attempts (email, ip) VALUES ($1, $2) RETURNING id',
      [email, ip]
    );
    // Earlier attempts, newest first, with the minutes until each one expires
    const { rows: earlier } = await pool.query(
      `SELECT ip, CEIL(EXTRACT(EPOCH FROM created_at + make_interval(mins => $3) - now()) / 60)::int AS minutes
       FROM login_attempts
       WHERE email = $1 AND id < $2 AND created_at >= now() - make_interval(mins => $3)
       ORDER BY id DESC`,
      [email, attempt.id, WINDOW_MINUTES]
    );

    // At the limit, the wait ends when the oldest attempt that counts expires
    const limiting = [
      earlier.filter((a) => a.ip === ip)[MAX_PER_EMAIL_AND_IP - 1],
      earlier[MAX_PER_EMAIL - 1],
    ].filter(Boolean);
    if (limiting.length > 0) {
      // Blocked tries don't count, or retrying would keep extending the wait
      await pool.query('DELETE FROM login_attempts WHERE id = $1', [attempt.id]);
      return { blocked: true, minutes: Math.max(1, ...limiting.map((a) => a.minutes)) };
    }
  } catch (err) {
    // A problem here (e.g. migration 002 not run yet) must not stop all logins
    console.error('Login limit is not working:', err.message);
    return { blocked: false, clear: async () => {} };
  }

  return {
    blocked: false,
    clear: () =>
      pool
        .query('DELETE FROM login_attempts WHERE email = $1 AND ip = $2', [email, ip])
        .catch((err) => console.error('Could not clear login attempts:', err.message)),
  };
}

// Forgets every failed login for an email, e.g. once its password is reset.
export async function clearLoginAttempts(email) {
  await pool
    .query('DELETE FROM login_attempts WHERE email = $1', [email])
    .catch((err) => console.error('Could not clear login attempts:', err.message));
}
