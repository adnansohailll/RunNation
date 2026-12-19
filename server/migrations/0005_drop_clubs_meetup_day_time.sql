-- Clubs no longer have their own meetup day and time: no page showed them and
-- no form set them. Each run already has its own weekday and start times.
ALTER TABLE clubs DROP COLUMN IF EXISTS meetup_day;
ALTER TABLE clubs DROP COLUMN IF EXISTS meetup_time;
