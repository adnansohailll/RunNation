-- 1. Drop tables that duplicate others and are no longer used by the app:
--      run_groups              -> replaced by clubs
--      run_group_admins        -> replaced by club_admins
--      run_groups_data_entry   -> old staging copy of clubs
--      run_metadata_data_entry -> old staging copy of run_metadata
--    Children are dropped before parents. No CASCADE: if anything unexpected
--    still depends on one of them, this fails and nothing changes.
DROP TABLE IF EXISTS run_metadata_data_entry;
DROP TABLE IF EXISTS run_groups_data_entry;
DROP TABLE IF EXISTS run_group_admins;
DROP TABLE IF EXISTS run_groups;

-- 2. Empty every table except users, and restart their id counters at 1.
--    No CASCADE: every table referencing these is listed, so users is never
--    touched.
TRUNCATE TABLE
  run_comment_reactions,
  run_comments,
  run_attendance,
  run_weather_snapshots,
  run_metadata,
  club_join_requests,
  club_admins,
  clubs
RESTART IDENTITY;

-- 3. With club_admins empty, nobody administers a club any more. Club admins
--    go back to a plain user, the same thing the app does when an admin's
--    last club is removed. Super admins are unchanged.
UPDATE users SET role = 'user' WHERE role = 'admin';
