/*
# Served at for custom products (menu platform spec 2.16, D129-D135)
1. New Tables
   - `custom_served_at`
     - `mrn` (text, primary key) - the custom product (CUSTOM- products)
     - `sections` (jsonb) - its sections in order, each with its own values and its dayparts:
       [{"key": "outdoor", "name": "Outdoor", "local": {"price": "4.25"}, "removed": "saved",
         "entries": [{"daypart": "Lunch", "on": true, "days": [1,2], "local": {"price": "4.00"}}]}]
       key '' is Any section. `local` holds only what differs from the product (or the section).
       Removed sections and dayparts stay, so their values come back when they're added again.
     - `updated_at` (timestamptz)
   No row = one section (Any section) with no values of its own, on the dayparts and days in
   product_dayparts and product_availability. Those two are still written: they hold every
   daypart and day used by any section.
   A label item's section is kept in `device_schedule_items.variant` (no change there).
2. Security
   - RLS on; anon can read and write (single-tenant demo app with no sign-in, same approach as
     product_dayparts).
*/

CREATE TABLE IF NOT EXISTS custom_served_at (
  mrn text PRIMARY KEY CHECK (mrn LIKE 'CUSTOM-%'),
  sections jsonb NOT NULL CHECK (jsonb_typeof(sections) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE custom_served_at ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_read_custom_served_at" ON custom_served_at;
CREATE POLICY "anon_read_custom_served_at"
ON custom_served_at FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "anon_insert_custom_served_at" ON custom_served_at;
CREATE POLICY "anon_insert_custom_served_at"
ON custom_served_at FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_custom_served_at" ON custom_served_at;
CREATE POLICY "anon_update_custom_served_at"
ON custom_served_at FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_custom_served_at" ON custom_served_at;
CREATE POLICY "anon_delete_custom_served_at"
ON custom_served_at FOR DELETE
TO anon, authenticated
USING (true);
