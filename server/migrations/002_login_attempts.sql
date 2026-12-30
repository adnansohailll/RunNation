-- Login limit: creates login_attempts.
--
-- Run once in production: Supabase dashboard → SQL Editor → paste this whole
-- file → Run. Safe to run again: a second run changes nothing. Until it has
-- been run, logins work but wrong passwords aren't limited. The table is also
-- in server/schema.sql for fresh databases.

BEGIN;

-- Recent failed logins, used to pause guessing (server/src/loginLimit.js).
-- Rows are deleted on a successful login and once they're too old to count.
CREATE TABLE IF NOT EXISTS login_attempts (
  id         BIGSERIAL PRIMARY KEY,
  email      TEXT NOT NULL, -- as typed; may not belong to any account
  ip         TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email_created ON login_attempts (email, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_created ON login_attempts (created_at);
-- Keeps Supabase's public Data API out; the server connects as the owner.
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;

COMMIT;
