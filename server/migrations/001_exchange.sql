-- Exchange feature: creates exchange_listings and exchange_offers.
--
-- Run once in production: Supabase dashboard → SQL Editor → paste this whole
-- file → Run. Safe to run again: every statement uses IF NOT EXISTS, so a
-- second run changes nothing. The tables are also in server/schema.sql for
-- fresh databases.

BEGIN;

-- Running gear (shoes, race bibs, apparel, ...) a user puts up to swap.
-- `wants` is what the owner would like in return; NULL means open to any
-- offer. A listing becomes 'traded' when the owner accepts an offer.
CREATE TABLE IF NOT EXISTS exchange_listings (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL CHECK (category IN ('shoes', 'bib', 'apparel', 'tech', 'gear', 'other')),
  condition   TEXT NOT NULL CHECK (condition IN ('new', 'like_new', 'good', 'fair')),
  size        TEXT,
  photo_urls  TEXT[] NOT NULL DEFAULT '{}',
  wants       TEXT,
  city        TEXT NOT NULL,
  state       TEXT,
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'traded')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exchange_listings_status_created ON exchange_listings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_listings_user ON exchange_listings (user_id);

-- An offer on someone else's listing: one of the offerer's own listings
-- (offered_listing_id), a description of what they'll give (offer_text), or
-- both.
CREATE TABLE IF NOT EXISTS exchange_offers (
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
CREATE INDEX IF NOT EXISTS idx_exchange_offers_listing ON exchange_offers (listing_id, status);
CREATE INDEX IF NOT EXISTS idx_exchange_offers_user ON exchange_offers (user_id);
-- One open offer per person per listing.
CREATE UNIQUE INDEX IF NOT EXISTS uq_exchange_offers_pending ON exchange_offers (listing_id, user_id) WHERE status = 'pending';

COMMIT;
