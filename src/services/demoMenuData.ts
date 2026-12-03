import { supabase } from '../lib/supabase';
import { getWeekStartDate, getWeekEndDate, localDate } from '../lib/weekSchedule';
import type { MenuItem } from '../types';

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

// ---- Demo: products no longer on the menu (retention, src/lib/productsWeek.ts) ---------------
// The stored copy only keeps this week and next (cleanup drops past days, and direct-insert takes
// dates a week back at most), so no product is ever 28+ days unseen here. In the browser only, a
// few products the source serves next week but not this week are shown as last served 30–85 days
// ago: they drop out of the weeks and show under "Not on the menu" in the Products summary, three
// of them due to archive within 14 days. Nothing is written. Remove this when products keep their
// last-seen date in storage (docs/PRODUCT_DATA_DELIVERY.md §13 step 4).
const DEMO_RETENTION = true;
const DEMO_DAYS_AGO = [30, 45, 60, 78, 82, 85];

export function applyDemoRetention(items: MenuItem[]): MenuItem[] {
  if (!DEMO_RETENTION) return items;
  const thisWeek = { from: localDate(getWeekStartDate(0)), to: localDate(getWeekEndDate(getWeekStartDate(0))) };
  const picks = items
    .filter(i => !i.mrn.startsWith('CUSTOM-') && i.dates?.length
      && !i.dates.some(d => d >= thisWeek.from && d <= thisWeek.to))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, DEMO_DAYS_AGO.length);
  const daysAgo = new Map(picks.map((p, n) => [p.id, DEMO_DAYS_AGO[n]]));
  return items.map(i => {
    const ago = daysAgo.get(i.id);
    if (ago === undefined) return i;
    const seen = new Date();
    seen.setDate(seen.getDate() - ago);
    return { ...i, dates: [], activeDays: [], availabilityData: [], daysByDaypart: {}, lastSeen: localDate(seen) };
  });
}

// ---- Demo: the last refresh's New / Updated tags ------------------------------------------------
// Tags only come from tapping Refresh products (simulated, in memory), so on a fresh load there are
// none. In the browser only, a few of the week's products are tagged New and Updated, as if a
// refresh just ran, so the summary and the Last refresh filter have something to show. Replaced
// by a real refresh. Remove this when products carry their first-seen and updated dates
// (docs/PRODUCT_DATA_DELIVERY.md §3).
const DEMO_REFRESH = true;
const DEMO_NEW = 3;
const DEMO_UPDATED = 12;

export function demoRefreshTags(weekItems: MenuItem[]): Map<number, 'new' | 'updated'> {
  if (!DEMO_REFRESH) return new Map();
  // Spread through the list by name so it isn't one letter of the alphabet
  const source = weekItems.filter(i => !i.mrn.startsWith('CUSTOM-')).sort((a, b) => a.name.localeCompare(b.name));
  const want = DEMO_NEW + DEMO_UPDATED;
  if (source.length < want) return new Map();
  const step = Math.floor(source.length / want);
  // Every 5th pick (from the 3rd) is New: 3 of 15
  return new Map(Array.from({ length: want }, (_, n) =>
    [source[n * step].id, n % 5 === 2 && n < DEMO_NEW * 5 ? 'new' : 'updated'] as const));
}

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
