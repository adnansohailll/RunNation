-- Baseline: the schema as it stood before migrations were tracked.
--
-- Production already has all of this, so every statement is written to be a
-- no-op on an existing database (IF NOT EXISTS / IF EXISTS). On an empty
-- database it creates everything from scratch. Replaces the old
-- server/scripts/init-schema.js.

CREATE TABLE IF NOT EXISTS users (
  id                          SERIAL PRIMARY KEY,
  email                       TEXT UNIQUE NOT NULL,
  password_hash               TEXT NOT NULL,
  name                        TEXT,
  phone                       TEXT,
  role                        TEXT NOT NULL DEFAULT 'user',
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Gates login until the signup activation email is clicked. Defaults to
  -- true so accounts created before this existed aren't locked out; signup
  -- explicitly inserts false.
  email_verified              BOOLEAN NOT NULL DEFAULT true,
  -- sha256 of the emailed token, never the raw value. Cleared once used.
  activation_token            TEXT,
  activation_token_expires_at TIMESTAMPTZ
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS activation_token TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS activation_token_expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_activation_token ON users (activation_token);

CREATE TABLE IF NOT EXISTS clubs (
  id             SERIAL PRIMARY KEY,
  short_name     TEXT,
  name           TEXT NOT NULL,
  description    TEXT NOT NULL,
  country        TEXT,
  state          TEXT,
  city           TEXT NOT NULL,
  contact_email  TEXT,
  contact_phone  TEXT,
  website        TEXT,
  meetup_day     TEXT,
  meetup_time    TEXT,
  logo_url       TEXT,
  created_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS club_admins (
  club_id    INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (club_id, user_id)
);

-- A user's request to join a club, actioned by one of that club's admins.
-- One row per user/club pair: a rejected request is reopened, not re-inserted.
CREATE TABLE IF NOT EXISTS club_join_requests (
  id           SERIAL PRIMARY KEY,
  club_id      INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  responded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (club_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_club_join_requests_club_status ON club_join_requests (club_id, status);

CREATE TABLE IF NOT EXISTS run_metadata (
  id                   SERIAL PRIMARY KEY,
  club_id              INTEGER REFERENCES clubs(id),
  run_name             TEXT,
  weekday              TEXT NOT NULL,
  start_times          TEXT,
  meetup_location      TEXT NOT NULL,
  address_intersection TEXT,
  average_distance     TEXT,
  terrain              TEXT,
  pace_groups          TEXT DEFAULT 'All levels welcome',
  latitude             DOUBLE PRECISION,
  longitude            DOUBLE PRECISION,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE run_metadata ADD COLUMN IF NOT EXISTS run_name TEXT;
ALTER TABLE run_metadata ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE run_metadata ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE run_metadata ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE run_metadata ALTER COLUMN pace_groups SET DEFAULT 'All levels welcome';

CREATE TABLE IF NOT EXISTS run_comments (
  id                  SERIAL PRIMARY KEY,
  run_id              INTEGER NOT NULL REFERENCES run_metadata(id) ON DELETE CASCADE,
  user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body                TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Which run occurrence the comment belongs to; set at post time.
  occurrence_date     DATE,
  -- Cloudinary URLs, uploaded client-side. Empty = text-only comment.
  photo_urls          TEXT[] NOT NULL DEFAULT '{}',
  voice_note_url      TEXT,
  voice_note_duration INTEGER,
  -- "X joined/left" info lines posted automatically on RSVP changes.
  is_system           BOOLEAN NOT NULL DEFAULT false,
  -- NULL = top-level comment; otherwise the comment this replies to.
  parent_comment_id   INTEGER REFERENCES run_comments(id) ON DELETE CASCADE
);
ALTER TABLE run_comments ADD COLUMN IF NOT EXISTS occurrence_date DATE;
ALTER TABLE run_comments ADD COLUMN IF NOT EXISTS photo_urls TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE run_comments ADD COLUMN IF NOT EXISTS voice_note_url TEXT;
ALTER TABLE run_comments ADD COLUMN IF NOT EXISTS voice_note_duration INTEGER;
ALTER TABLE run_comments ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE run_comments ADD COLUMN IF NOT EXISTS parent_comment_id INTEGER REFERENCES run_comments(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_run_comments_run_occurrence ON run_comments (run_id, occurrence_date);
CREATE INDEX IF NOT EXISTS idx_run_comments_parent ON run_comments (parent_comment_id);

-- One emoji reaction per user per comment (top-level or reply).
CREATE TABLE IF NOT EXISTS run_comment_reactions (
  id         SERIAL PRIMARY KEY,
  comment_id INTEGER NOT NULL REFERENCES run_comments(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (comment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_run_comment_reactions_comment ON run_comment_reactions (comment_id);

-- One row per user who picked an RSVP status for a run occurrence.
CREATE TABLE IF NOT EXISTS run_attendance (
  id              SERIAL PRIMARY KEY,
  run_id          INTEGER NOT NULL REFERENCES run_metadata(id) ON DELETE CASCADE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  status          TEXT NOT NULL DEFAULT 'in',
  UNIQUE (run_id, user_id, occurrence_date)
);
ALTER TABLE run_attendance ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in';
ALTER TABLE run_attendance DROP CONSTRAINT IF EXISTS run_attendance_status_check;
ALTER TABLE run_attendance
  ADD CONSTRAINT run_attendance_status_check CHECK (status IN ('in', 'cant', 'interested'));
CREATE INDEX IF NOT EXISTS idx_run_attendance_run_occurrence ON run_attendance (run_id, occurrence_date);

-- Write-through cache of hourly weather per run occurrence, so past runs
-- keep their weather after the live forecast window moves on.
CREATE TABLE IF NOT EXISTS run_weather_snapshots (
  run_id          INTEGER NOT NULL REFERENCES run_metadata(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  hourly          JSONB NOT NULL,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, occurrence_date)
);
