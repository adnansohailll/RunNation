-- Adds run_metadata.run_name, moves club_id and run_name to the 2nd and 3rd
-- columns, and fills in run names for the 52 known runs. No other values change.
--
-- Works in psql and in the Supabase SQL editor. It is a single DO block, so it
-- either applies completely or changes nothing. Running it twice is harmless.
--
-- Postgres cannot reorder columns, so the table is rebuilt. Ids, the id
-- sequence, foreign keys (both directions), grants and row level security are
-- carried over, so comments, RSVPs and weather stay attached to their runs.
--
-- A run is identified by club name, day, start time and address. Runs not
-- listed below are left with an empty run_name.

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
  named      bigint;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'run_metadata' AND column_name = 'run_name'
  ) THEN
    RAISE NOTICE 'run_metadata already has run_name: already migrated, nothing to do.';
    RETURN;
  END IF;

  LOCK TABLE public.run_metadata IN ACCESS EXCLUSIVE MODE;

  -- Refuse to rebuild a table that has anything this script would not recreate.
  IF (SELECT string_agg(column_name::text, ',' ORDER BY column_name::text COLLATE "C")
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'run_metadata')
     <> 'address_intersection,average_distance,club_id,created_at,id,latitude,longitude,meetup_location,pace_groups,start_times,terrain,weekday'
  THEN
    RAISE EXCEPTION 'run_metadata does not have the expected columns; nothing changed.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = 'public.run_metadata'::regclass)
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.run_metadata'::regclass AND NOT tgisinternal)
     OR EXISTS (SELECT 1 FROM pg_index WHERE indrelid = 'public.run_metadata'::regclass AND NOT indisprimary)
     OR EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.run_metadata'::regclass AND contype IN ('c', 'u', 'x'))
  THEN
    RAISE EXCEPTION 'run_metadata has policies, triggers, extra indexes or constraints; nothing changed.';
  END IF;

  CREATE TEMP TABLE run_data (club text, weekday text, start_time text, run_name text, address text) ON COMMIT DROP;
  INSERT INTO run_data VALUES
    ('Jersey Shore Running Club',       'Tuesday',   '18:00', 'Northernmost Boardwalk',     'Ocean Ave & Brighton Ave, Long Branch'),
    ('Jersey Shore Running Club',       'Wednesday', '18:00', 'Humpday Runday',             'Ocean Ave & Main St boardwalk, Ocean Grove'),
    ('Jersey Shore Running Club',       'Thursday',  '06:00', 'Rise n Shine',               'Ocean Ave & 16th Ave boardwalk, Belmar'),
    ('Jersey Shore Running Club',       'Thursday',  '18:00', 'Thursday Evening',           'Asbury Park Convention Hall / Spring Lake North End Pavilion'),
    ('Jersey Shore Running Club',       'Sunday',    '08:00', 'Sunday Runday',              'Ocean Ave & Main St boardwalk, Ocean Grove'),
    ('North Brooklyn Runners',          'Monday',    '06:45', 'Monday Morning Easy',        'Tom Stofka Garden, Brooklyn'),
    ('North Brooklyn Runners',          'Monday',    '19:30', 'Monday Night Easy',          'Tom Stofka Garden, Brooklyn'),
    ('North Brooklyn Runners',          'Wednesday', '19:00', 'Wednesday Beginner Run',     'Tom Stofka Garden, Brooklyn'),
    ('North Brooklyn Runners',          'Saturday',  '09:00', 'Bridge Run & Coffee',        'Williamsburg Bridge, Brooklyn'),
    ('Notch Run Club',                  'Wednesday', '18:30', 'Meters for Liters Salem',    '283R Derby St, Salem'),
    ('Notch Run Club',                  'Thursday',  '19:00', 'Meters for Liters Boston',   '525 Western Ave, Boston'),
    ('Notch Run Club',                  'Saturday',  '12:15', 'Meters for Liters Boston',   '525 Western Ave, Boston'),
    ('Notch Run Club',                  'Sunday',    '12:15', 'Meters for Liters Salem',    '283R Derby St, Salem'),
    ('Fishtown Beer Runners',           'Thursday',  '19:00', 'Fishtown Start',             'Palmer Park, Frankford & Palmer St, Philadelphia'),
    ('Fishtown Beer Runners',           'Thursday',  '19:00', 'South Philly Start',         '7th & Bainbridge St, Philadelphia'),
    ('Fishtown Beer Runners',           'Thursday',  '19:00', 'Center City Start',          'City Hall courtyard, Philadelphia'),
    ('DC Road Runners',                 'Monday',    '18:30', 'Monday Evening Run',         'Dukes Grocery, Foggy Bottom, Washington DC'),
    ('DC Road Runners',                 'Wednesday', '19:00', 'Wednesday Track',            'Washington-Liberty High School, Arlington'),
    ('DC Road Runners',                 'Thursday',  '06:00', 'Morning Run',                'Yorktown High School, Arlington'),
    ('DC Road Runners',                 'Saturday',  '08:00', 'Long Run (cold months)',     'North Meade Street Park, Rosslyn'),
    ('3RUN2',                           'Tuesday',   '18:30', 'University Village Run',     'Curtis Granderson Stadium, Halsted & Maxwell, Chicago'),
    ('3RUN2',                           'Thursday',  '18:30', 'Logan Square Run',           '2511 N Kedzie Ave, Chicago'),
    ('3RUN2',                           'Saturday',  '',      'Community Saturday',         'Lakefront Foster & N Simonds or Bang Bang Pie'),
    ('CARA Run Crews',                  'Tuesday',   '06:00', 'Lakeview Crew',              'Lakeview neighborhood, Chicago'),
    ('CARA Run Crews',                  'Tuesday',   '18:30', 'River Park Crew',            'River Park, Chicago'),
    ('CARA Run Crews',                  'Tuesday',   '17:00', 'Marquette Park Crew',        'Marquette Park, Chicago'),
    ('CARA Run Crews',                  'Tuesday',   '18:30', 'Lake Shore Track Crew',      'Lake Shore Park Track, Chicago'),
    ('CARA Run Crews',                  'Thursday',  '06:00', 'West Loop Crew',             'West Loop, Chicago'),
    ('CARA Run Crews',                  'Thursday',  '06:00', 'Edgewater Crew',             'Edgewater, Chicago'),
    ('Seattle Running Club',            'Wednesday', '18:30', 'Wednesday Workout',          'Rotating central Seattle locations'),
    ('Seattle Running Club',            'Thursday',  '18:00', 'Thursday Social Run',        'Garfield Community Center, Seattle'),
    ('Seattle Running Club',            'Sunday',    '08:00', 'Sunday Trail Long Run',      'Rotating Issaquah trails'),
    ('San Francisco Road Runners Club', 'Thursday',  '19:00', 'Thursday Tempo',             'Ferry Building, San Francisco'),
    ('San Francisco Road Runners Club', 'Saturday',  '08:00', 'Saturday Long Run',          'Rotating San Francisco start'),
    ('6RUN5',                           'Tuesday',   '18:00', 'Weekly Community Run',       'The Exchange Collection, 966 Woodland St, Nashville'),
    ('Running Rats',                    'Tuesday',   '18:15', 'Downtown Tuesday Group Run', 'Eaton Centre, Compass Rose, Level 2, Toronto'),
    ('WoRun (West Ottawa Run Club)',    'Wednesday', '18:30', 'Wednesday Social Run',       'Whiprsnapr Brewery, 14 Bexley Place, Nepean'),
    ('WoRun (West Ottawa Run Club)',    'Sunday',    '10:00', 'Sunday Long Run',            'Whiprsnapr Brewery, 14 Bexley Place, Nepean'),
    ('The 25th Hour',                   'Thursday',  '19:00', 'Thursday Night Run',         'Sporting Life Lansdowne, 125 Marche Way, Ottawa'),
    ('Griffintown Run Club',            'Monday',    '18:00', 'Monday Social Run',          'Conflicting directory addresses, Rue de la Montagne, Montréal'),
    ('Griffintown Run Club',            'Wednesday', '18:00', 'Wednesday Social Run',       'Conflicting directory addresses, Rue de la Montagne, Montréal'),
    ('Griffintown Run Club',            'Saturday',  '09:00', 'Saturday Social Run',        'Conflicting directory addresses, Rue de la Montagne, Montréal'),
    ('East Van Run Crew',               'Monday',    '18:30', 'East Van Run',               'Rotating Vancouver meetup'),
    ('Striderz Run Club',               'Tuesday',   '18:00', 'Tuesday Run',                'Vancouver (confirm exact point)'),
    ('Striderz Run Club',               'Sunday',    '08:00', 'Sunday Run',                 'Vancouver (confirm exact point)'),
    ('Out Running Social Club',         'Saturday',  '',      'Saturday Social Run',        'Mexico City (see Instagram/Fourvenues)'),
    ('Bellakos Training Club',          'Tuesday',   '07:00', 'Tuesday Social Run',         'Rotating Mexico City meetup'),
    ('Bellakos Training Club',          'Thursday',  '07:00', 'Thursday Social Run',        'Rotating Mexico City meetup'),
    ('Dash Running Squad',              'Wednesday', '05:45', 'Wednesday Group Run',        'Torre Virreyes, Mexico City'),
    ('Dash Running Squad',              'Thursday',  '06:00', 'Thursday Group Run',         'Pista Villa Olimpica, Mexico City'),
    ('Running Mafia',                   'Wednesday', '19:00', 'Wednesday Group Run',        'TELMEX, Mexico City'),
    ('Running Mafia',                   'Sunday',    '07:00', 'Sunday Group Run',           'TELMEX, Mexico City');

  CREATE TEMP TABLE run_matches ON COMMIT DROP AS
  SELECT d.club, d.weekday, d.start_time, d.run_name, d.address, r.id AS run_id
  FROM run_data d
  LEFT JOIN (public.run_metadata r JOIN public.clubs c ON c.id = r.club_id)
    ON lower(btrim(c.name)) = lower(d.club)
   AND r.weekday = d.weekday
   AND COALESCE(btrim(r.start_times), '') = d.start_time
   AND lower(d.address) IN (lower(btrim(r.meetup_location)), lower(btrim(r.address_intersection)));

  -- Every listed run must match exactly one existing run.
  SELECT string_agg(format('%s, %s %s, %s (%s matches)', m.club, m.weekday, m.start_time, m.run_name, m.matches), '; ')
    INTO problems
  FROM (
    SELECT club, weekday, start_time, run_name, count(run_id) AS matches
    FROM run_matches
    GROUP BY club, weekday, start_time, run_name, address
  ) m
  WHERE m.matches <> 1;
  IF problems IS NOT NULL THEN
    RAISE EXCEPTION 'Runs did not match one to one; nothing changed: %', problems;
  END IF;

  -- Remember what hangs off the old table.
  SELECT s.oid::regclass::text INTO seq
  FROM pg_attrdef ad
  JOIN pg_attribute att ON att.attrelid = ad.adrelid AND att.attnum = ad.adnum AND att.attname = 'id'
  JOIN pg_depend d ON d.classid = 'pg_attrdef'::regclass AND d.objid = ad.oid AND d.refclassid = 'pg_class'::regclass
  JOIN pg_class s ON s.oid = d.refobjid AND s.relkind = 'S'
  WHERE ad.adrelid = 'public.run_metadata'::regclass;
  IF seq IS NULL THEN
    RAISE EXCEPTION 'Could not find the id sequence for run_metadata; nothing changed.';
  END IF;
  SELECT relrowsecurity INTO rls FROM pg_class WHERE oid = 'public.run_metadata'::regclass;
  SELECT array_agg(format('ALTER TABLE %s ADD CONSTRAINT %I %s', conrelid::regclass, conname, pg_get_constraintdef(oid))),
         array_agg(format('ALTER TABLE %s DROP CONSTRAINT %I', conrelid::regclass, conname))
    INTO fk_adds, fk_drops
  FROM pg_constraint
  WHERE contype = 'f'
    AND (conrelid = 'public.run_metadata'::regclass OR confrelid = 'public.run_metadata'::regclass);
  SELECT array_agg(format('GRANT %s ON public.run_metadata TO %s%s',
           a.privilege_type,
           CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END,
           CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END))
    INTO old_grants
  FROM pg_class c, aclexplode(c.relacl) a
  WHERE c.oid = 'public.run_metadata'::regclass AND a.grantee <> c.relowner;

  CREATE TABLE public.run_metadata_new (
    id                   INTEGER NOT NULL,
    club_id              INTEGER,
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

  INSERT INTO public.run_metadata_new
  SELECT r.id, r.club_id, m.run_name, r.weekday, r.start_times, r.meetup_location, r.address_intersection,
         r.average_distance, r.terrain, r.pace_groups, r.latitude, r.longitude, r.created_at
  FROM public.run_metadata r
  LEFT JOIN run_matches m ON m.run_id = r.id
  ORDER BY r.id;

  SELECT count(*) INTO old_count FROM public.run_metadata;
  SELECT count(*), count(run_name) INTO new_count, named FROM public.run_metadata_new;
  IF old_count <> new_count OR named <> (SELECT count(*) FROM run_data) THEN
    RAISE EXCEPTION 'Counts are wrong (% runs became %, % named); nothing changed.', old_count, new_count, named;
  END IF;

  -- Swap the tables. No CASCADE: an unexpected dependency aborts everything.
  FOREACH stmt IN ARRAY COALESCE(fk_drops, '{}') LOOP EXECUTE stmt; END LOOP;
  EXECUTE format('ALTER SEQUENCE %s OWNED BY NONE', seq);
  DROP TABLE public.run_metadata;
  ALTER TABLE public.run_metadata_new RENAME TO run_metadata;

  EXECUTE format('ALTER TABLE public.run_metadata ALTER COLUMN id SET DEFAULT nextval(%L::regclass)', seq);
  EXECUTE format('ALTER SEQUENCE %s OWNED BY public.run_metadata.id', seq);
  ALTER TABLE public.run_metadata ADD CONSTRAINT run_metadata_pkey PRIMARY KEY (id);
  FOREACH stmt IN ARRAY COALESCE(fk_adds, '{}') LOOP EXECUTE stmt; END LOOP;

  IF rls THEN
    ALTER TABLE public.run_metadata ENABLE ROW LEVEL SECURITY;
  END IF;

  -- Replace whatever default privileges the new table picked up with the old ones.
  FOR stmt IN
    SELECT DISTINCT format('REVOKE ALL ON public.run_metadata FROM %s',
             CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END)
    FROM pg_class c, aclexplode(c.relacl) a
    WHERE c.oid = 'public.run_metadata'::regclass AND a.grantee <> c.relowner
  LOOP EXECUTE stmt; END LOOP;
  FOREACH stmt IN ARRAY COALESCE(old_grants, '{}') LOOP EXECUTE stmt; END LOOP;

  RAISE NOTICE 'run_metadata migrated: % runs, % named.', new_count, named;
END
$migration$;
