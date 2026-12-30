import { Router } from 'express';
import { sendContactEmail } from '../email.js';
import { requireCaptcha } from '../captcha.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Must match TOPICS in client/src/Contact.jsx. Anything else is filed
// under the first one.
const TOPICS = [
  'General question',
  'Add or update a run club',
  'Remove a listing',
  'Privacy request',
  'Something else',
];

const MAX_NAME = 100;
const MAX_MESSAGE = 5000;

// A light brake on repeat sends: 5 messages per address per 15 minutes.
// In memory, so it resets on restart and is per instance on Vercel; it
// slows a careless script down rather than stopping a determined one.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map(); // ip -> timestamps

function tooMany(ip) {
  const now = Date.now();
  const hits = (recent.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) {
    recent.set(ip, hits);
    return true;
  }
  hits.push(now);
  recent.set(ip, hits);
  if (recent.size > 5000) {
    for (const [key, times] of recent) {
      if (times.every((t) => now - t >= WINDOW_MS)) recent.delete(key);
    }
  }
  return false;
}

// POST /api/contact — { name, email, topic, message, website }
// `website` is a hidden field people never see; bots that fill every
// field fill it too, and get a quiet "sent" without anything being sent.
router.post('/', requireCaptcha, async (req, res) => {
  const name = String(req.body?.name ?? '').trim().replace(/\s+/g, ' ');
  const email = String(req.body?.email ?? '').trim();
  const topicIn = String(req.body?.topic ?? '').trim();
  const message = String(req.body?.message ?? '').trim();
  const honeypot = String(req.body?.website ?? '').trim();

  if (!name) return res.status(400).json({ error: 'Please enter your name' });
  if (name.length > MAX_NAME) return res.status(400).json({ error: `Name must be ${MAX_NAME} characters or fewer` });
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'Please enter a valid email address' });
  }
  if (!message) return res.status(400).json({ error: 'Please enter a message' });
  if (message.length > MAX_MESSAGE) {
    return res.status(400).json({ error: `Message must be ${MAX_MESSAGE} characters or fewer` });
  }

  if (honeypot) return res.json({ sent: true });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip;
  if (tooMany(ip)) {
    return res.status(429).json({ error: 'You’ve sent a few messages already. Please try again in a little while.' });
  }

  const topic = TOPICS.includes(topicIn) ? topicIn : TOPICS[0];
  const { sent } = await sendContactEmail({ name, email, topic, message });
  if (!sent) {
    return res.status(502).json({ error: 'Your message couldn’t be sent right now. Please try again in a few minutes.' });
  }
  res.json({ sent: true });
});

export default router;
