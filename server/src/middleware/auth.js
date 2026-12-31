import jwt from 'jsonwebtoken';
import pool from '../db.js';

// Read lazily (not at module load) since dotenv.config() in index.js runs
// after this module's static imports are evaluated under ESM ordering.
function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set — add it to server/.env');
  return secret;
}

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    getSecret(),
    { expiresIn: '7d' }
  );
}

// False if the password was reset after this token was issued, or the account
// is gone. Tokens record their issue time (iat) in whole seconds.
async function isSessionCurrent({ id, iat }) {
  try {
    const { rows } = await pool.query('SELECT password_changed_at FROM users WHERE id = $1', [id]);
    if (rows.length === 0) return false;
    const changedAt = rows[0].password_changed_at;
    return !changedAt || iat >= Math.floor(changedAt.getTime() / 1000);
  } catch (err) {
    // Column missing: migration 003 not run yet, so no password was ever reset
    if (err.code === '42703') return true;
    throw err;
  }
}

// Verifies the Bearer token and attaches the payload to req.user.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  let payload;
  try {
    payload = jwt.verify(token, getSecret());
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  try {
    if (!(await isSessionCurrent(payload))) {
      return res.status(401).json({ error: 'Your session has ended. Please log in again.' });
    }
  } catch (err) {
    console.error('Session check error:', err.message);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
  req.user = payload;
  next();
}

// Like requireAuth, but never blocks — attaches req.user when a valid
// Bearer token is present, otherwise leaves it unset. For routes that are
// public but behave differently when the caller happens to be logged in.
export async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, getSecret());
      if (await isSessionCurrent(payload)) req.user = payload;
    } catch {
      // Invalid/expired token (or a failed session check) on an optional route — treat as anonymous.
    }
  }
  next();
}

// Must run after requireAuth. Usage: requireRole('super_admin')
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}
