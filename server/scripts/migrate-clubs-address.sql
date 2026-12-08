-- Adds clubs.short_name / country / state, renames location to city, puts the
-- columns in that order, and fills in the data for the 20 known clubs.
--
-- Works in psql and in the Supabase SQL editor. It is a single DO block, so it
-- either applies completely or changes nothing. Running it twice is harmless.
--
-- Postgres cannot reorder columns, so the table is rebuilt. Ids, the id
-- sequence, foreign keys, grants and row level security are carried over.
--
-- Clubs not listed below keep their old location text as the city, with
-- short_name, country and state left empty.

DO $migration$
DECLARE
  seq        text;
  rls        boolean;
  problems   text;
  fk_adds    text[];
  fk_drops   text[];
  old_grants text[];
  stmt       text;
  old_count  bigint;
  new_count  bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'clubs' AND column_name = 'location'
  ) THEN
    RAISE NOTICE 'clubs has no location column: already migrated, nothing to do.';
    RETURN;
  END IF;

  LOCK TABLE public.clubs IN ACCESS EXCLUSIVE MODE;

  -- Refuse to rebuild a table that has anything this script would not recreate.
  IF (SELECT string_agg(column_name::text, ',' ORDER BY column_name::text COLLATE "C")
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'clubs')
     <> 'contact_email,contact_phone,created_at,created_by,description,id,location,logo_url,meetup_day,meetup_time,name,updated_at,website'
  THEN
    RAISE EXCEPTION 'clubs does not have the expected columns; nothing changed.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.clubs'::regclass)
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.clubs'::regclass AND NOT tgisinternal)
     OR EXISTS (SELECT 1 FROM pg_index WHERE indrelid = 'public.clubs'::regclass AND NOT indisprimary)
  THEN
    RAISE EXCEPTION 'clubs has policies, triggers or extra indexes; nothing changed.';
  END IF;

  CREATE TEMP TABLE club_data (short_name text, name text, country text, state text, city text) ON COMMIT DROP;
  INSERT INTO club_data VALUES
    ('JSRC',     'Jersey Shore Running Club',       'US', 'NJ',    'Jersey Shore'),
    ('NBR',      'North Brooklyn Runners',          'US', 'NY',    'Brooklyn'),
    ('NOTCH',    'Notch Run Club',                  'US', 'MA',    'Salem / Boston'),
    ('FBR',      'Fishtown Beer Runners',           'US', 'PA',    'Philadelphia'),
    ('DCRR',     'DC Road Runners',                 'US', 'DC/VA', 'Washington / Arlington'),
    ('3RUN2',    '3RUN2',                           'US', 'IL',    'Chicago'),
    ('CARA',     'CARA Run Crews',                  'US', 'IL',    'Chicago'),
    ('SEA',      'Seattle Running Club',            'US', 'WA',    'Seattle'),
    ('SFRRC',    'San Francisco Road Runners Club', 'US', 'CA',    'San Francisco'),
    ('6RUN5',    '6RUN5',                           'US', 'TN',    'Nashville'),
    ('RATS',     'Running Rats',                    'CA', 'ON',    'Toronto'),
    ('WORUN',    'WoRun (West Ottawa Run Club)',    'CA', 'ON',    'Ottawa'),
    ('25H',      'The 25th Hour',                   'CA', 'ON',    'Ottawa'),
    ('GRIFF',    'Griffintown Run Club',            'CA', 'QC',    'Montréal'),
    ('EASTVAN',  'East Van Run Crew',               'CA', 'BC',    'Vancouver'),
    ('STRIDERZ', 'Striderz Run Club',               'CA', 'BC',    'Vancouver'),
    ('OUTRUN',   'Out Running Social Club',         'MX', 'CDMX',  'Mexico City'),
    ('BELLA',    'Bellakos Training Club',          'MX', 'CDMX',  'Mexico City'),
    ('DASH',     'Dash Running Squad',              'MX', 'CDMX',  'Mexico City'),
    ('MAFIA',    'Running Mafia',                   'MX', 'CDMX',  'Mexico City');

  -- Every listed club must match exactly one existing club by name.
  SELECT string_agg(format('"%s" (%s matches)', m.name, m.matches), ', ') INTO problems
  FROM (
    SELECT d.name, count(c.id) AS matches
    FROM club_data d
    LEFT JOIN public.clubs c ON lower(btrim(c.name)) = lower(d.name)
    GROUP BY d.name
  ) m
  WHERE m.matches <> 1;
  IF problems IS NOT NULL THEN
    RAISE EXCEPTION 'Club names did not match one to one; nothing changed: %', problems;
  END IF;

  -- Remember what hangs off the old table.
  -- Found through the column default, because the sequence is not necessarily
  -- "owned" by the column (pg_get_serial_sequence would return null then).
  SELECT s.oid::regclass::text INTO seq
  FROM pg_attrdef ad
  JOIN pg_attribute att ON att.attrelid = ad.adrelid AND att.attnum = ad.adnum AND att.attname = 'id'
  JOIN pg_depend d ON d.classid = 'pg_attrdef'::regclass AND d.objid = ad.oid AND d.refclassid = 'pg_class'::regclass
  JOIN pg_class s ON s.oid = d.refobjid AND s.relkind = 'S'
  WHERE ad.adrelid = 'public.clubs'::regclass;
  IF seq IS NULL THEN
    RAISE EXCEPTION 'Could not find the id sequence for clubs; nothing changed.';
  END IF;
  SELECT relrowsecurity INTO rls FROM pg_class WHERE oid = 'public.clubs'::regclass;
  SELECT array_agg(format('ALTER TABLE %s ADD CONSTRAINT %I %s', conrelid::regclass, conname, pg_get_constraintdef(oid))),
         array_agg(format('ALTER TABLE %s DROP CONSTRAINT %I', conrelid::regclass, conname))
    INTO fk_adds, fk_drops
  FROM pg_constraint
  WHERE confrelid = 'public.clubs'::regclass AND contype = 'f';
  SELECT array_agg(format('GRANT %s ON public.clubs TO %s%s',
           a.privilege_type,
           CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END,
           CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END))
    INTO old_grants
  FROM pg_class c, aclexplode(c.relacl) a
  WHERE c.oid = 'public.clubs'::regclass AND a.grantee <> c.relowner;

  CREATE TABLE public.clubs_new (
    id             INTEGER NOT NULL,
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
    created_by     INTEGER,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
  );

  INSERT INTO public.clubs_new
  SELECT c.id, d.short_name, c.name, c.description, d.country, d.state, COALESCE(d.city, c.location),
         c.contact_email, c.contact_phone, c.website, c.meetup_day, c.meetup_time, c.logo_url,
         c.created_by, c.created_at, c.updated_at
  FROM public.clubs c
  LEFT JOIN club_data d ON lower(btrim(c.name)) = lower(d.name)
  ORDER BY c.id;

  SELECT count(*) INTO old_count FROM public.clubs;
  SELECT count(*) INTO new_count FROM public.clubs_new;
  IF old_count <> new_count THEN
    RAISE EXCEPTION 'Row count changed (% to %); nothing changed.', old_count, new_count;
  END IF;

  -- Swap the tables. No CASCADE: an unexpected dependency aborts everything.
  FOREACH stmt IN ARRAY COALESCE(fk_drops, '{}') LOOP EXECUTE stmt; END LOOP;
  EXECUTE format('ALTER SEQUENCE %s OWNED BY NONE', seq);
  DROP TABLE public.clubs;
  ALTER TABLE public.clubs_new RENAME TO clubs;

  EXECUTE format('ALTER TABLE public.clubs ALTER COLUMN id SET DEFAULT nextval(%L::regclass)', seq);
  EXECUTE format('ALTER SEQUENCE %s OWNED BY public.clubs.id', seq);
  ALTER TABLE public.clubs ADD CONSTRAINT clubs_pkey PRIMARY KEY (id);
  ALTER TABLE public.clubs ADD CONSTRAINT clubs_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;
  FOREACH stmt IN ARRAY COALESCE(fk_adds, '{}') LOOP EXECUTE stmt; END LOOP;

  IF rls THEN
    ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
  END IF;

  -- Replace whatever default privileges the new table picked up with the old ones.
  FOR stmt IN
    SELECT DISTINCT format('REVOKE ALL ON public.clubs FROM %s',
             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END)
    FROM pg_class c, aclexplode(c.relacl) a
    WHERE c.oid = 'public.clubs'::regclass AND a.grantee <> c.relowner
  LOOP EXECUTE stmt; END LOOP;
  FOREACH stmt IN ARRAY COALESCE(old_grants, '{}') LOOP EXECUTE stmt; END LOOP;

  RAISE NOTICE 'clubs migrated: % rows.', new_count;
END
$migration$;
