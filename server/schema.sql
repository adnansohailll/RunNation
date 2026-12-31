-- RunNation database schema: the tables the app uses, as they are in production.
--
-- Nothing runs this file automatically. Use it to create a new, empty
-- database (psql -d run_nation -f server/schema.sql, or paste it into the
-- Supabase SQL Editor). When you change the database by hand, update this
-- file in the same commit so it keeps matching production.

-- Accounts. role is 'user', 'admin' (administers at least one club) or
-- 'super_admin'.
CREATE TABLE users (
  id                          SERIAL PRIMARY KEY,
  email                       TEXT UNIQUE NOT NULL,
  password_hash               TEXT NOT NULL,
  name                        TEXT,
  phone                       TEXT,
  role                        TEXT NOT NULL DEFAULT 'user',
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Login is blocked until the signup activation email is clicked. Signup
  -- inserts false explicitly.
  email_verified              BOOLEAN NOT NULL DEFAULT true,
  -- sha256 of the emailed token, never the raw value. Cleared once used.
  activation_token            TEXT,
  activation_token_expires_at TIMESTAMPTZ,
  -- Same idea, for the "forgot password" link.
  password_reset_token            TEXT,
  password_reset_token_expires_at TIMESTAMPTZ,
  -- Set by a password reset. Logins from before this moment stop working.
  password_changed_at             TIMESTAMPTZ
);
CREATE INDEX idx_users_activation_token ON users (activation_token);
CREATE INDEX idx_users_password_reset_token ON users (password_reset_token);

CREATE TABLE clubs (
  id             SERIAL PRIMARY KEY,
  name           TEXT NOT NULL,
  description    TEXT NOT NULL,
  country        TEXT,
  state          TEXT,
  city           TEXT NOT NULL,
  contact_email  TEXT,
  contact_phone  TEXT,
  website        TEXT,
  logo_url       TEXT,
  created_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Which users administer which clubs.
CREATE TABLE club_admins (
  club_id    INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (club_id, user_id)
);

-- A user's request to join a club, approved or rejected by a club admin.
-- One row per user and club: a rejected request is reopened, not re-inserted.
-- An approved request is the user's club membership.
CREATE TABLE club_join_requests (
  id           SERIAL PRIMARY KEY,
  club_id      INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  responded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (club_id, user_id)
);
CREATE INDEX idx_club_join_requests_club_status ON club_join_requests (club_id, status);

-- A club's weekly group run.
CREATE TABLE run_metadata (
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
  -- Set from the address by the Google Geocoding API when the run is saved.
  latitude             DOUBLE PRECISION,
  longitude            DOUBLE PRECISION,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Discussion on a run. Each comment belongs to one run occurrence (date).
CREATE TABLE run_comments (
  id                  SERIAL PRIMARY KEY,
  run_id              INTEGER NOT NULL REFERENCES run_metadata(id) ON DELETE CASCADE,
  user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body                TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  occurrence_date     DATE,
  -- Cloudinary URLs, uploaded from the browser. Empty = text-only comment.
  photo_urls          TEXT[] NOT NULL DEFAULT '{}',
  voice_note_url      TEXT,
  voice_note_duration INTEGER,
  -- "X joined/left" lines posted automatically when someone changes their RSVP.
  is_system           BOOLEAN NOT NULL DEFAULT false,
  -- NULL = top-level comment; otherwise the comment this replies to.
  parent_comment_id   INTEGER REFERENCES run_comments(id) ON DELETE CASCADE
);
CREATE INDEX idx_run_comments_run_occurrence ON run_comments (run_id, occurrence_date);
CREATE INDEX idx_run_comments_parent ON run_comments (parent_comment_id);

-- One emoji reaction per user per comment.
CREATE TABLE run_comment_reactions (
  id         SERIAL PRIMARY KEY,
  comment_id INTEGER NOT NULL REFERENCES run_comments(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (comment_id, user_id)
);
CREATE INDEX idx_run_comment_reactions_comment ON run_comment_reactions (comment_id);

-- RSVPs: one row per user who picked a status for a run occurrence.
CREATE TABLE run_attendance (
  id              SERIAL PRIMARY KEY,
  run_id          INTEGER NOT NULL REFERENCES run_metadata(id) ON DELETE CASCADE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  status          TEXT NOT NULL DEFAULT 'in'
                  CONSTRAINT run_attendance_status_check CHECK (status IN ('in', 'cant', 'interested')),
  UNIQUE (run_id, user_id, occurrence_date)
);
CREATE INDEX idx_run_attendance_run_occurrence ON run_attendance (run_id, occurrence_date);

-- Hourly weather for a run occurrence. The first time anyone views a forecast
-- the live weather API can still provide, it is saved here, so a run keeps
-- its weather after the date leaves the API's forecast window.
CREATE TABLE run_weather_snapshots (
  run_id          INTEGER NOT NULL REFERENCES run_metadata(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  hourly          JSONB NOT NULL,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, occurrence_date)
);

-- Exchange: running gear (shoes, race bibs, apparel, ...) a user puts up to
-- swap. `wants` is what the owner would like in return; NULL means open to
-- any offer. A listing becomes 'traded' when the owner accepts an offer.
CREATE TABLE exchange_listings (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL CHECK (category IN ('shoes', 'bib', 'apparel', 'tech', 'gear', 'other')),
  condition   TEXT NOT NULL CHECK (condition IN ('new', 'like_new', 'good', 'fair')),
  size        TEXT,
  -- Cloudinary URLs, uploaded from the browser. At least one.
  photo_urls  TEXT[] NOT NULL DEFAULT '{}',
  wants       TEXT,
  city        TEXT NOT NULL,
  state       TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'traded')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_exchange_listings_status_created ON exchange_listings (status, created_at DESC);
CREATE INDEX idx_exchange_listings_user ON exchange_listings (user_id);

-- An offer on someone else's listing: one of the offerer's own listings
-- (offered_listing_id), a description of what they'll give (offer_text), or
-- both. Accepting one marks both listings traded and declines the other
-- pending offers on them. A withdrawn offer is deleted.
CREATE TABLE exchange_offers (
  id                 SERIAL PRIMARY KEY,
  listing_id         INTEGER NOT NULL REFERENCES exchange_listings(id) ON DELETE CASCADE,
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offered_listing_id INTEGER REFERENCES exchange_listings(id) ON DELETE SET NULL,
  offer_text         TEXT NOT NULL DEFAULT '',
  message            TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at       TIMESTAMPTZ
);
CREATE INDEX idx_exchange_offers_listing ON exchange_offers (listing_id, status);
CREATE INDEX idx_exchange_offers_user ON exchange_offers (user_id);
-- One open offer per person per listing.
CREATE UNIQUE INDEX uq_exchange_offers_pending ON exchange_offers (listing_id, user_id) WHERE status = 'pending';

-- Recent failed logins, used to pause guessing (server/src/loginLimit.js).
-- Rows are deleted on a successful login and once they're too old to count.
CREATE TABLE login_attempts (
  id         BIGSERIAL PRIMARY KEY,
  email      TEXT NOT NULL, -- as typed; may not belong to any account
  ip         TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_login_attempts_email_created ON login_attempts (email, created_at);
CREATE INDEX idx_login_attempts_created ON login_attempts (created_at);
-- Keeps Supabase's public Data API out; the server connects as the owner.
ALTER TABLE login_attempts ENABLE ROW LEVEL SECURITY;
