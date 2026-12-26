/*
# An end for repeating weeks (ophub_beta docs/dated-weeks.md, step 2)
1. Changes
   - `device_week_schedules.repeat_until` (date) - the last day a repeating week may start on. Empty: it
     repeats until someone stops it. Stopping a repeat sets it to the day before the week it's stopped from,
     so earlier weeks stay as they were.
2. Nothing that exists is changed: every repeating week keeps repeating.
*/

ALTER TABLE device_week_schedules ADD COLUMN IF NOT EXISTS repeat_until date;

-- So the app sees the new column right away
NOTIFY pgrst, 'reload schema';
