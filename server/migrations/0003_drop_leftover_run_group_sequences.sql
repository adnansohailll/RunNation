-- Removes the id sequences left behind by the old run_group tables dropped in
-- 0002. They weren't owned by their tables, so DROP TABLE didn't take them.
-- A sequence is only dropped if no column still uses it as its default, so
-- this can never break a live table.
DO $$
DECLARE
  seq text;
BEGIN
  FOREACH seq IN ARRAY ARRAY['run_groups_id_seq', 'run_groups_data_entry_id_seq', 'run_metadata_data_entry_id_seq'] LOOP
    IF to_regclass('public.' || seq) IS NULL THEN
      CONTINUE;
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_depend
      WHERE refobjid = to_regclass('public.' || seq) AND classid = 'pg_attrdef'::regclass
    ) THEN
      RAISE NOTICE 'Kept %: a column default still uses it.', seq;
      CONTINUE;
    END IF;
    EXECUTE format('DROP SEQUENCE public.%I', seq);
  END LOOP;
END $$;
