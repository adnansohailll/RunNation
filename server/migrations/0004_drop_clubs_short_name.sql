-- Clubs no longer have a short name (e.g. "NBR" for North Brooklyn Runners).
-- The app stopped reading and writing it in the same change.
ALTER TABLE clubs DROP COLUMN IF EXISTS short_name;
