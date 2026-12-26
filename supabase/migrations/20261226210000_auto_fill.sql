/*
# Auto Fill on the schedule, and past choices (ophub_beta docs/auto-fill-schedule.md, step 2)
1. New Tables
   - `auto_fill_entries` - a station on one page and day of a schedule. Its products aren't stored: they're
     looked up for the week being shown.
     - `schedule_id` (uuid) - the schedule it's on; deleted with it
     - `daypart` (text), `day_of_week` (0-6, Sunday first) - the page and day
     - `station_key` (text) - the station's name in lower case, which is how stations are matched
     - `station_name` (text) - its name as shown
     - `source_daypart` (text) - the daypart its products come from
     - `sort_order` (number) - its place among the page's products (device_schedule_items.sort_order);
       a half is between two of them
     - `use_past` (boolean) - use past choices; off adds everything the station serves
   - `auto_fill_choices` - what someone chose for a product on a label, page, day and station
     - `week_start` (date) - it counts from this week on, never before it
     - `shown` (boolean) - on the label, or left off
     - `sort_order` (integer) - its place among the station's products
2. Security
   - RLS on; anon can read and write (single-tenant demo app with no sign-in, same approach as
     device_schedule_items).
3. Nothing that exists is changed. Without this script the Auto Fill button adds products one by one,
   as before.
*/

CREATE TABLE IF NOT EXISTS auto_fill_entries (
  schedule_id uuid NOT NULL REFERENCES device_week_schedules(id) ON DELETE CASCADE,
  daypart text NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  station_key text NOT NULL CHECK (station_key <> ''),
  station_name text NOT NULL,
  source_daypart text NOT NULL,
  sort_order double precision NOT NULL DEFAULT 0,
  use_past boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (schedule_id, daypart, day_of_week, station_key)
);

CREATE TABLE IF NOT EXISTS auto_fill_choices (
  device_id text NOT NULL,
  daypart text NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  station_key text NOT NULL CHECK (station_key <> ''),
  mrn text NOT NULL,
  week_start date NOT NULL,
  shown boolean NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, daypart, day_of_week, station_key, mrn, week_start)
);

ALTER TABLE auto_fill_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE auto_fill_choices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_auto_fill_entries" ON auto_fill_entries;
CREATE POLICY "anon_read_auto_fill_entries" ON auto_fill_entries FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_auto_fill_entries" ON auto_fill_entries;
CREATE POLICY "anon_insert_auto_fill_entries" ON auto_fill_entries FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_auto_fill_entries" ON auto_fill_entries;
CREATE POLICY "anon_update_auto_fill_entries" ON auto_fill_entries FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_auto_fill_entries" ON auto_fill_entries;
CREATE POLICY "anon_delete_auto_fill_entries" ON auto_fill_entries FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_read_auto_fill_choices" ON auto_fill_choices;
CREATE POLICY "anon_read_auto_fill_choices" ON auto_fill_choices FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_auto_fill_choices" ON auto_fill_choices;
CREATE POLICY "anon_insert_auto_fill_choices" ON auto_fill_choices FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_auto_fill_choices" ON auto_fill_choices;
CREATE POLICY "anon_update_auto_fill_choices" ON auto_fill_choices FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_auto_fill_choices" ON auto_fill_choices;
CREATE POLICY "anon_delete_auto_fill_choices" ON auto_fill_choices FOR DELETE TO anon, authenticated USING (true);
