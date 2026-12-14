// Demo data: a week schedule for every smart label that shows each state the label screens
// can draw (Smart Labels grid and list, the label page), built from whatever the source serves
// right now. Products are picked by the days the source serves them, not by name, so it can be
// rebuilt after the product data refreshes.
//
// Run it in the browser console while `npm run dev` is up (dev builds only):
//   await seedShowcaseWeek()             // this week
//   await seedShowcaseWeek('2026-12-20') // another week (its Sunday)
// It replaces that week's schedule for every smart label. Once saved, Smart Labels → Schedule →
// Copy week / Paste week reuses it like any other week.
//
// States it covers (site open Mon–Fri, so Sat / Sun read Closed):
// - Auto on days the source serves (shows), and on days it doesn't (Not available {day})
// - On: shows anyway on a day the source skips ("Add anyway"), and every day on a page with no
//   source of its own (Late Night)
// - Off on one day (no row that day), and Auto Fill's hidden rows
// - Added on one day only ("on Tue only")
// - Follows another daypart (Dinner items follow Lunch)
// - Items on some days only next to items every day (Every day shows the everyday menu)
// - Full pages, part-full pages ("2 of 4"), over-full pages (the rest wait) and empty pages (gaps)
// - Served at more than one station: picked by the user, or Auto Fill's "Choose station"
import { Device, DeviceScheduleItem, DeviceWeekSchedule, MenuItem, PlacedVariant, ScheduledState } from '../types';

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

const daysOf = (item: MenuItem, daypart: string) => item.daysByDaypart?.[daypart] ?? [];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((d, i) => d === b[i]);

// How one item is placed on one page
interface Placement {
  item: MenuItem;
  // Days it has a row; default every day (added in Every day)
  days?: number[];
  // Days whose row is On / hidden instead of Auto
  on?: number[];
  hidden?: number[];
  followsDaypart?: string;
  variant?: PlacedVariant;
}

type Pages = Record<string, Placement[]>;

// Picks products by the days the source serves them, cycling so labels don't all look the same
class Picker {
  private next = new Map<string, number>();
  constructor(private items: MenuItem[]) {
    // Once per product, by name
    const byMrn = new Map(items.map(i => [i.mrn, i]));
    this.items = [...byMrn.values()].sort((a, b) => a.name.trim().localeCompare(b.name.trim()));
  }

  // Priced products first, so labels show dishes rather than $0.00 toppings
  private pool(test: (i: MenuItem) => boolean): MenuItem[] {
    const all = this.items.filter(test);
    const priced = all.filter(i => parseFloat(i.price) > 0);
    return priced.length > 0 ? priced : all;
  }

  pick(key: string, test: (i: MenuItem) => boolean, fallback?: (i: MenuItem) => boolean): MenuItem {
    let pool = this.pool(test);
    if (pool.length === 0 && fallback) pool = this.pool(fallback);
    if (pool.length === 0) throw new Error(`No product for "${key}" in the current product data`);
    const n = this.next.get(key) ?? 0;
    this.next.set(key, n + 1);
    return pool[n % pool.length];
  }

  // Served in a daypart on exactly these days
  served(daypart: string, days: number[]) {
    return this.pick(`${daypart}:${days.join('')}`,
      i => same(daysOf(i, daypart), days),
      i => daysOf(i, daypart).length > 0);
  }

  // Served on these days and maybe more (a weekday list when nothing matches exactly)
  servedOn(daypart: string, day: number) {
    return this.pick(`${daypart}:only${day}`,
      i => same(daysOf(i, daypart), [day]),
      i => daysOf(i, daypart).includes(day));
  }

  // Served at more than one station in a daypart (so adding it needs a station)
  multiStation(daypart: string) {
    return this.pick(`${daypart}:multi`,
      i => (i.variants ?? []).filter(v => v.daypart === daypart).length > 1,
      i => daysOf(i, daypart).length > 0);
  }
}

function variantFor(item: MenuItem, daypart: string, choice: PlacedVariant['choice']): PlacedVariant | undefined {
  const v = (item.variants ?? []).find(x => x.daypart === daypart);
  return v ? { stationId: v.stationId, mealPeriodId: v.mealPeriodId, choice } : undefined;
}

// What each label shows, keyed by device id. Labels not listed get a plain weekday menu.
function plan(devices: Device[], p: Picker): Map<string, Pages> {
  const wk = (dp: string) => p.served(dp, WEEKDAYS);
  const plans = new Map<string, Pages>();
  const smart = devices.filter(d => d.labelType !== 'retail');
  const oneSlot = smart.filter(d => d.pages.some(pg => pg.daypart === 'Breakfast') && d.pages[0]?.displayCapacity === 1);
  const fourSlot = smart.filter(d => d.pages.some(pg => pg.daypart === 'Breakfast') && (d.pages[0]?.displayCapacity ?? 0) > 1);
  const allDay = smart.filter(d => d.pages.some(pg => pg.daypart === 'All Day'));

  // One-item labels: one state per label, so each card reads differently
  const oneSlotPlans: Pages[] = [
    // Weekday menu; Tue has a second Lunch item that waits (label full); no Late Night (gap)
    { Breakfast: [{ item: wk('Breakfast') }],
      Lunch: [{ item: wk('Lunch') }, { item: p.servedOn('Lunch', 2), days: [2] }],
      Dinner: [{ item: wk('Lunch'), followsDaypart: 'Lunch' }] },
    // Breakfast served every day (shows on closed days too); Lunch Off on Wed; Late Night On
    { Breakfast: [{ item: p.served('Breakfast', ALL) }],
      Lunch: [{ item: wk('Lunch'), days: [0, 1, 2, 4, 5, 6] }],
      'Late Night': [{ item: wk('Lunch'), on: ALL }] },
    // Breakfast On for Saturday ("Add anyway"); Lunch served Mon only, so Tue–Fri are Not available
    { Breakfast: [{ item: wk('Breakfast'), on: [6] }],
      Lunch: [{ item: p.servedOn('Lunch', 1) }],
      Dinner: [{ item: wk('Lunch'), followsDaypart: 'Lunch' }] },
    // Breakfast added on Tue only; Dinner and Late Night empty (gaps)
    { Breakfast: [{ item: p.servedOn('Breakfast', 2), days: [2] }],
      Lunch: [{ item: wk('Lunch') }] },
    // Served at several stations: Breakfast left for a look (Choose station), Lunch picked
    { Breakfast: [(() => { const item = p.multiStation('Breakfast'); return { item, variant: variantFor(item, 'Breakfast', 'review') }; })()],
      Lunch: [(() => { const item = p.multiStation('Lunch'); return { item, variant: variantFor(item, 'Lunch', 'user') }; })()],
      Dinner: [{ item: wk('Lunch'), followsDaypart: 'Lunch' }],
      'Late Night': [{ item: wk('Lunch'), on: ALL }] },
    // Every daypart filled every day it's open
    { Breakfast: [{ item: wk('Breakfast') }],
      Lunch: [{ item: wk('Lunch') }],
      Dinner: [{ item: wk('Lunch'), followsDaypart: 'Lunch' }],
      'Late Night': [{ item: wk('Lunch'), on: ALL }] },
    // Lunch On for Saturday; Breakfast empty
    { Lunch: [{ item: wk('Lunch'), on: [6] }],
      Dinner: [{ item: wk('Lunch'), followsDaypart: 'Lunch' }] },
    // Breakfast all week; Lunch on Wed only
    { Breakfast: [{ item: wk('Breakfast') }],
      Lunch: [{ item: p.servedOn('Lunch', 3), days: [3] }] },
  ];

  // Four-item labels: full / part-full / over-full pages, some-days items, Auto Fill hidden rows
  const fourSlotPlans: Pages[] = [
    // Breakfast full; Lunch 6 items (2 wait); Dinner 2 of 4; no Late Night
    { Breakfast: [1, 2, 3, 4].map(() => ({ item: wk('Breakfast') })),
      Lunch: [1, 2, 3, 4, 5, 6].map(() => ({ item: wk('Lunch') })),
      Dinner: [1, 2].map(() => ({ item: wk('Lunch'), followsDaypart: 'Lunch' })) },
    // Lunch changes by day: one item served each weekday next to one served all week
    { Breakfast: [1, 2].map(() => ({ item: wk('Breakfast') })),
      Lunch: [{ item: wk('Lunch') }, ...WEEKDAYS.map(d => ({ item: p.servedOn('Lunch', d) }))],
      Dinner: [1, 2, 3, 4].map(() => ({ item: wk('Lunch'), followsDaypart: 'Lunch' })),
      'Late Night': [{ item: wk('Lunch'), on: ALL }] },
    // Auto Fill look: two Breakfast items hidden on Mon; Late Night full, On every day
    { Breakfast: [1, 2, 3, 4].map(n => ({ item: wk('Breakfast'), hidden: n > 2 ? [1] : [] })),
      Lunch: [1, 2, 3].map(() => ({ item: wk('Lunch') })),
      'Late Night': [1, 2, 3, 4].map(() => ({ item: wk('Lunch'), on: ALL })) },
  ];

  // All Day labels: one over-full (2 wait), one part-full with an item Off on Fri
  const allDayPlans: Pages[] = [
    { 'All Day': Array.from({ length: 10 }, () => ({ item: p.served('All Day', WEEKDAYS) })) },
    { 'All Day': [{ item: p.served('All Day', WEEKDAYS), days: [0, 1, 2, 3, 4, 6] },
      { item: p.served('All Day', WEEKDAYS) }, { item: p.served('All Day', WEEKDAYS) }] },
  ];

  oneSlot.forEach((d, i) => plans.set(d.id, oneSlotPlans[i % oneSlotPlans.length]));
  fourSlot.forEach((d, i) => plans.set(d.id, fourSlotPlans[i % fourSlotPlans.length]));
  allDay.forEach((d, i) => plans.set(d.id, allDayPlans[i % allDayPlans.length]));
  return plans;
}

function rowsFor(deviceId: string, pages: Pages): Partial<DeviceScheduleItem>[] {
  const rows: Partial<DeviceScheduleItem>[] = [];
  for (const [daypart, placements] of Object.entries(pages)) {
    const seen = new Set<string>();
    placements.forEach((pl, order) => {
      // A product is on a page once
      if (seen.has(pl.item.mrn)) return;
      seen.add(pl.item.mrn);
      for (const day of pl.days ?? ALL) {
        const state: ScheduledState = pl.on?.includes(day) ? 'on' : pl.hidden?.includes(day) ? 'hidden' : 'auto';
        rows.push({
          scheduleId: deviceId,
          daypart,
          dayOfWeek: day,
          menuItemMrn: pl.item.mrn,
          menuItemName: pl.item.name.trim(),
          menuItemPrice: pl.item.price,
          sortOrder: order,
          followsDaypart: pl.followsDaypart ?? null,
          variant: pl.variant ?? null,
          state,
        });
      }
    });
  }
  return rows;
}

// The showcase week for every smart label, ready for api.pasteWeekSchedule()
export function buildShowcaseWeek(devices: Device[], items: MenuItem[], weekStart: string): DeviceWeekSchedule[] {
  const plans = plan(devices, new Picker(items));
  const now = new Date().toISOString();
  return devices
    .filter(d => plans.has(d.id))
    .map(d => ({
      id: `showcase-${d.id}`,
      deviceId: d.id,
      weekStart,
      isDefault: false,
      status: 'draft' as const,
      sourceType: 'manual' as const,
      sourceWeekStart: null,
      isRecurring: false,
      recurrenceWeeks: null,
      notes: 'Showcase week (src/lib/showcaseWeek.ts)',
      createdAt: now,
      updatedAt: now,
      items: rowsFor(d.id, plans.get(d.id)!) as DeviceScheduleItem[],
      daySettings: [],
    }));
}
