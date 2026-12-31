-- Password reset: adds the reset link columns to users.
--
-- Run once in production, BEFORE deploying the code that uses it: Supabase
-- dashboard → SQL Editor → paste this whole file → Run. Safe to run again: a
-- second run changes nothing. Until it has been run, logins work but "Forgot
-- password" doesn't. The columns are also in server/schema.sql for fresh
-- databases.

BEGIN;

ALTER TABLE users
  -- sha256 of the emailed token, never the raw value. Cleared once used.
  ADD COLUMN IF NOT EXISTS password_reset_token TEXT,
  ADD COLUMN IF NOT EXISTS password_reset_token_expires_at TIMESTAMPTZ,
  -- Set by a password reset. Logins from before this moment stop working.
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_password_reset_token ON users (password_reset_token);

COMMIT;
