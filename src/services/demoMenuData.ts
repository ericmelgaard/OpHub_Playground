import { supabase } from '../lib/supabase';
import { getWeekStartDate, getWeekEndDate, localDate } from '../lib/weekSchedule';

// Demo cases for products served in several sizes and at several stations (the "Products and
// variants" rules in CLAUDE.md, menu platform spec §6 / §15.6). Webtrition sends some real ones
// (bowls in 3/4 and 1 sizes), but these make every case easy to find in a demo:
// - Grilled chicken breast: also at a second Lunch station, with its own name and price → adding it
//   to a Lunch page asks for the station.
// - Smoked beef brisket: a second, bigger size at the same station → two products, linked as sizes.
// - Buttermilk pancakes: a bigger size at the same station and at a second Breakfast station.
// - Fried tater tots: its own name at one of its Breakfast stations.
//
// The source rows are copied (or renamed) only on the dates the source really serves them, for this
// week and next, and written through populate-menu-data's direct-insert (it writes source data;
// the app's own key can't). It runs after every load, so the cases come back each week after the
// cleanup removes past days. Demo copies use ids from 2100000000 up (one id per case; rows are keyed
// by id + date) and can be removed with `DELETE FROM menu_items WHERE id >= 2100000000;`.
// Needs the populate-menu-data version that stores `portion` (2026-11-27 or later).

const EDGE_FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/populate-menu-data`;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

const LUNCH = 200827099;
const BREAKFAST_GRILL_SIDES = 200827178;
const FLAME_BREAKFAST_FEATURES = 200827402;
const BREAKFAST_FLAME = 200827331; // the Breakfast meal period flame breakfast is served in

interface DemoCase {
  mrn: string;
  // Only the source rows at this station
  fromStation?: number;
  // A copy with its own id; without it, the source rows themselves are changed
  copyId?: number;
  changes: Record<string, unknown>;
}

const CASES: DemoCase[] = [
  {
    mrn: '18020.3', fromStation: 200827162, copyId: 2100000100,
    changes: { name: 'flame grilled chicken breast', price: '10.49', stationId: 200827167, mealPeriodId: LUNCH },
  },
  { mrn: '87538.0', copyId: 2100000200, changes: { portion: '8 ounce', price: '19.99' } },
  {
    mrn: '616.12', fromStation: BREAKFAST_GRILL_SIDES, copyId: 2100000300,
    changes: { portion: '3 each', price: '5.99' },
  },
  {
    mrn: '616.12', fromStation: BREAKFAST_GRILL_SIDES, copyId: 2100000400,
    changes: { portion: '3 each', price: '5.99', stationId: FLAME_BREAKFAST_FEATURES, mealPeriodId: BREAKFAST_FLAME },
  },
  { mrn: '181001.0', fromStation: BREAKFAST_GRILL_SIDES, changes: { name: 'crispy breakfast tots' } },
];

// A stored row as the item shape populate-menu-data takes
const asSourceItem = (r: any) => ({
  id: r.id,
  stringId: r.string_id,
  date: r.date,
  name: r.name,
  description: r.description,
  enticingDescription: r.enticing_description,
  ingredients: r.ingredients,
  price: r.price,
  mrn: r.mrn,
  portion: r.portion,
  calories: r.calories,
  allergens: r.allergens,
  nutrition: r.nutrition,
  icons: r.icons,
  mealPeriodId: r.meal_period_id,
  stationId: r.station_id,
  menuCollectionId: r.menu_collection_id,
  menuName: r.menu_name,
  sourceName: r.source_name,
  sortOrder: r.sort_order,
});

let seeded = false;

// Writes the demo cases for this week and next. Once per page load; failures only log.
export async function ensureDemoMenuData(): Promise<void> {
  if (seeded) return;
  seeded = true;
  try {
    const from = localDate(getWeekStartDate(0));
    const to = localDate(getWeekEndDate(getWeekStartDate(1)));
    const { data, error } = await supabase
      .from('menu_items')
      .select('*')
      .in('mrn', [...new Set(CASES.map(c => c.mrn))])
      .gte('date', from)
      .lte('date', to)
      .lt('id', 2100000000);
    if (error) throw error;

    const items = CASES.flatMap(c => (data ?? [])
      .filter(r => r.mrn === c.mrn && (c.fromStation === undefined || r.station_id === c.fromStation))
      .map(r => ({
        ...asSourceItem(r),
        ...(c.copyId ? { id: c.copyId, stringId: `demo-${c.copyId}` } : {}),
        ...c.changes,
      })));
    if (items.length === 0) return;

    const res = await fetch(EDGE_FN_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'direct-insert', menuItems: items }),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  } catch (e) {
    console.warn('Demo menu data not written:', e);
  }
}
