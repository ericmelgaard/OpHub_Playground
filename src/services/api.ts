import { nutritionFrom, storedNutrition } from '../lib/nutrition';
import { addDays } from '../lib/weekSchedule';
import { MenuItem, Device, Concept, Company, Store, Brand, DeviceGroup, DeviceWeekSchedule, ScheduledState, DaySetting, ProductValues, PlacedVariant, ProductVariant, VariantField } from '../types';
import { ServedStation, daypartChoices, sectionVariants, sectionsToStore, withDayparts } from '../lib/servedAt';
import { applyLocalValues } from '../lib/productValues';
import { mockDevices, mockPlacements } from './mockData';
import { supabase } from '../lib/supabase';
import { SiteSettings, withDefaults } from '../lib/siteSettings';
import { applyDemoRetention } from './demoMenuData';
import { daySettingsFromRows, type PageEntry, type PastChoice } from '../lib/autoFill';
import { clearChoices, loadAutoFill, replaceEntries, saveChoices } from './autoFillStore';

export class NoContentError extends Error {
  constructor(message: string = 'No content available') {
    super(message);
    this.name = 'NoContentError';
  }
}

// Helper function to simulate API delay
const mockDelay = (ms: number = 800) => new Promise(resolve => setTimeout(resolve, ms));

// Helper function to deep clone objects
const clone = <T>(obj: T): T => JSON.parse(JSON.stringify(obj));


// Mock rules storage

// Maps a raw device_week_schedules row (with nested items) to DeviceWeekSchedule
const mapScheduleRow = (s: any): DeviceWeekSchedule => ({
  id: s.id,
  deviceId: s.device_id,
  weekStart: s.week_start,
  isDefault: s.is_default ?? false,
  status: s.status,
  sourceType: s.source_type,
  sourceWeekStart: s.source_week_start,
  isRecurring: s.is_recurring,
  recurrenceWeeks: s.recurrence_weeks,
  repeatUntil: s.repeat_until ?? null,
  notes: s.notes,
  createdAt: s.created_at,
  updatedAt: s.updated_at,
  items: (s.device_schedule_items || []).map((i: any) => ({
    id: i.id,
    scheduleId: i.schedule_id,
    daypart: i.daypart,
    dayOfWeek: i.day_of_week,
    menuItemMrn: i.menu_item_mrn,
    menuItemName: i.menu_item_name,
    menuItemPrice: i.menu_item_price,
    sortOrder: i.sort_order,
    createdAt: i.created_at,
    followsDaypart: i.follows_daypart ?? null,
    variant: i.variant ?? null,
    state: i.state ?? 'auto',
  })),
});

// Identifies which schedule row to write to: the device's default or a specific week override.
type ScheduleTarget = { isDefault: boolean; weekStart: string | null };

type ScheduleItemInput = {
  daypart: string;
  dayOfWeek: number;
  menuItemMrn: string;
  menuItemName: string;
  menuItemPrice: string;
  sortOrder: number;
  followsDaypart?: string | null;
  variant?: PlacedVariant | null;
  state?: ScheduledState;
};

// Inserts schedule item rows. Columns added by later migrations (follows_daypart, variant) may
// be missing; then the rows go in without them.
async function insertScheduleRows(rows: Record<string, unknown>[]): Promise<void> {
  if (rows.length === 0) return;
  let pending = rows;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await supabase.from('device_schedule_items').insert(pending);
    if (!error) return;
    const column = ['follows_daypart', 'variant', 'state'].find(c => error.message.includes(c));
    if (!column) throw new Error(error.message);
    pending = pending.map(({ [column]: _drop, ...r }) => r);
  }
  throw new Error('Could not save the label items');
}

// Optional columns on a schedule item row
// Names people gave their labels, laid over the devices (missing table = no names yet)
async function loadDeviceNames(): Promise<void> {
  const { data, error } = await supabase.from('device_names').select('device_id, name');
  if (error) console.warn('Label names not loaded:', error.message);
  const names = new Map((data ?? []).map((r: { device_id: string; name: string }) => [r.device_id, r.name]));
  mockDevices.forEach(d => { d.displayName = names.get(d.id) ?? null; });
}

// Every row sends every optional column: a batch whose rows have different keys is inserted with
// nulls for the missing ones, and a null state fails the insert (then the retry drops state from
// every row, so On and hidden rows came back as Auto).
const optionalColumns = (i: { followsDaypart?: string | null; variant?: PlacedVariant | null; state?: ScheduledState }) => ({
  follows_daypart: i.followsDaypart ?? null,
  variant: i.variant ?? null,
  state: i.state ?? 'auto',
});

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const isCustomMrn = (mrn: string) => mrn.startsWith('CUSTOM-');

// Returns the id of the device's default/override row, creating it if missing.
async function ensureScheduleRow(deviceId: string, target: ScheduleTarget): Promise<string | null> {
  let query = supabase.from('device_week_schedules').select('id').eq('device_id', deviceId);
  query = target.isDefault
    ? query.eq('is_default', true)
    : query.eq('is_default', false).eq('week_start', target.weekStart as string);
  const { data: existing } = await query.maybeSingle();
  if (existing) return existing.id;

  const insertRow = target.isDefault
    ? { device_id: deviceId, week_start: null, is_default: true, status: 'active', source_type: 'manual' }
    : { device_id: deviceId, week_start: target.weekStart, is_default: false, status: 'draft', source_type: 'manual' };
  const { data: created, error } = await supabase
    .from('device_week_schedules')
    .insert(insertRow)
    .select('id')
    .maybeSingle();
  if (error) { console.error('ensureScheduleRow error:', error); return null; }
  return created?.id ?? null;
}

// Each row is the item on one day (spec v2.7, D66). The label page still works in Off / Auto / On
// per day, so those are worked out from the rows (daySettingsFromRows in src/lib/autoFill.ts).
async function attachDaySettings(schedules: DeviceWeekSchedule[]): Promise<DeviceWeekSchedule[]> {
  return schedules.map(s => ({ ...s, daySettings: daySettingsFromRows(s.items ?? []) }));
}

// Applies Off / On day settings to an item list: Off drops that day's row, On sets (or adds) it
function applyDaySettings(items: ScheduleItemInput[], settings: DaySetting[]): ScheduleItemInput[] {
  if (settings.length === 0) return items;
  const key = (daypart: string, mrn: string, day: number) => `${daypart}|${mrn}|${day}`;
  const byKey = new Map(settings.map(s => [key(s.daypart, s.menuItemMrn, s.dayOfWeek), s.state]));
  const out = items
    .filter(i => byKey.get(key(i.daypart, i.menuItemMrn, i.dayOfWeek)) !== 'off')
    .map(i => byKey.get(key(i.daypart, i.menuItemMrn, i.dayOfWeek)) === 'on' ? { ...i, state: 'on' as const } : i);
  // On for a day the item has no row yet: add one like its other days
  for (const st of settings) {
    if (st.state !== 'on') continue;
    if (out.some(i => i.daypart === st.daypart && i.menuItemMrn === st.menuItemMrn && i.dayOfWeek === st.dayOfWeek)) continue;
    const like = items.find(i => i.daypart === st.daypart && i.menuItemMrn === st.menuItemMrn);
    if (like) out.push({ ...like, dayOfWeek: st.dayOfWeek, state: 'on' });
  }
  return out;
}

// Replaces all items on a schedule row, and its day settings with them.
async function replaceScheduleItems(scheduleId: string, items: ScheduleItemInput[], settings: DaySetting[] = []): Promise<void> {
  await supabase.from('device_schedule_items').delete().eq('schedule_id', scheduleId);
  await insertScheduleRows(applyDaySettings(items, settings).map(i => ({
    schedule_id: scheduleId,
    daypart: i.daypart,
    day_of_week: i.dayOfWeek,
    menu_item_mrn: i.menuItemMrn,
    menu_item_name: i.menuItemName,
    menu_item_price: i.menuItemPrice,
    sort_order: i.sortOrder,
    ...optionalColumns(i),
  })));
}

// How far back an imported weekday still counts as available
const AVAILABILITY_RECENT_WEEKS = 8;

// What the product sheet saves for a custom product
export interface ProductInput {
  name: string;
  price?: string;
  mealPeriod?: string;
  mealStation?: string;
  description?: string | null;
  enticingDescription?: string | null;
  calories?: string;
  allergens?: string;
  nutrition?: MenuItem['nutrition'];
  icons?: { name: string; url: string; rank?: number }[];
  // What labels show instead of the name; blank uses the name
  displayName?: string | null;
  // Comma-separated, like Webtrition's
  ingredients?: string;
  // Dayparts it may be offered at; empty = all dayparts
  dayparts?: string[];
  // Weekdays the product is offered (0 = Sunday); empty = every day, omit to leave as they are
  activeDays?: number[];
  // A custom product's sections; dayparts and activeDays above hold every one used by any of them
  servedAt?: ServedStation[];
}

async function findLookupId(table: 'meal_periods' | 'stations', name?: string) {
  if (!name?.trim()) return null;
  const { data: row } = await supabase.from(table).select('id').ilike('name', name.trim()).limit(1).maybeSingle();
  return row?.id ?? null;
}

// Same shape Webtrition sends, so custom and imported icons render the same way
function toIconRows(icons?: ProductInput['icons']) {
  return (icons ?? []).map(i => ({ url: i.url, name: i.name, rank: i.rank ?? 0, fileName: i.url.split('/').pop() ?? '' }));
}

async function saveDisplayName(mrn: string, displayName: string | null | undefined) {
  const value = displayName?.trim();
  const { error } = value
    ? await supabase.from('product_display_names').upsert({ mrn, display_name: value, updated_at: new Date().toISOString() })
    : await supabase.from('product_display_names').delete().eq('mrn', mrn);
  if (error) throw new Error(`Saved, but the display name didn't save: ${error.message}`);
}

// Empty clears the row, which means all dayparts
async function saveDayparts(mrn: string, dayparts: string[]) {
  const { error } = dayparts.length
    ? await supabase.from('product_dayparts').upsert({ mrn, dayparts, updated_at: new Date().toISOString() })
    : await supabase.from('product_dayparts').delete().eq('mrn', mrn);
  if (error) throw new Error(`Saved, but the dayparts didn't save: ${error.message}`);
}

// No row = only the plain Any section
async function saveSections(mrn: string, sections: ServedStation[]) {
  const store = sectionsToStore(sections);
  const { error } = store
    ? await supabase.from('custom_served_at').upsert({ mrn, sections: store, updated_at: new Date().toISOString() })
    : await supabase.from('custom_served_at').delete().eq('mrn', mrn);
  if (!error) return;
  const missing = /relation|does not exist|schema cache/i.test(error.message);
  // Nothing to clear when the table isn't there yet
  if (missing && !store) return;
  throw new Error(`Saved, but where it's served didn't save: ${missing ? 'apply the "custom served at" migration in Supabase.' : error.message}`);
}

async function setCustomDays(mrn: string, days: number[]) {
  const { error } = await supabase.rpc('set_custom_product_days', { p_mrn: mrn, p_days: days });
  if (error) throw new Error(`Saved, but the days didn't save: ${error.message}`);
}

// Variant rows (one per product + station + meal period) grouped into each product's variants, in
// meal period then station order. The database already splits products by portion (product_key).
// A variant is station + daypart: two meal periods with the same name (the source sends two
// "Lunch") at one station are one variant, with their dates merged and the latest name and price.
function buildVariants(
  rows: any[],
  mpMap: Map<any, any>,
  stMap: Map<any, any>,
  localByKey: Map<string, Partial<Record<VariantField, string>>>,
): Map<string, ProductVariant[]> {
  const out = new Map<string, ProductVariant[]>();
  const latest = new Map<ProductVariant, string>();
  for (const r of rows) {
    const list = out.get(r.product_key) ?? [];
    out.set(r.product_key, list);
    const daypart = mpMap.get(r.meal_period_id) || 'All Day';
    const dates: string[] = r.dates || [];
    const last = dates[dates.length - 1] ?? '';
    const same = list.find(v => v.stationId === r.station_id && v.daypart === daypart);
    if (same) {
      same.mealPeriodIds.push(r.meal_period_id);
      // Keyed by the lowest meal period id, so it's the same on every load
      if (r.meal_period_id < same.mealPeriodId) {
        same.mealPeriodId = r.meal_period_id;
        same.key = `${r.station_id}|${r.meal_period_id}`;
      }
      same.dates = [...new Set([...same.dates, ...dates])].sort();
      if (last > (latest.get(same) ?? '')) {
        same.name = (r.name || '').trim();
        same.price = r.price || '0.00';
        latest.set(same, last);
      }
      continue;
    }
    const v: ProductVariant = {
      key: `${r.station_id}|${r.meal_period_id}`,
      stationId: r.station_id,
      station: stMap.get(r.station_id) || 'Station',
      mealPeriodId: r.meal_period_id,
      mealPeriodIds: [r.meal_period_id],
      daypart,
      name: (r.name || '').trim(),
      price: r.price || '0.00',
      dates,
    };
    latest.set(v, last);
    list.push(v);
  }
  out.forEach((list, productKey) => {
    list.sort((a, b) => a.daypart.localeCompare(b.daypart) || a.station.localeCompare(b.station));
    for (const v of list) {
      // Local values are saved under its key (lowest meal period id)
      const local = localByKey.get(`${productKey}|${v.stationId}|${v.mealPeriodId}`);
      if (local && Object.keys(local).length) v.local = local;
    }
  });
  return out;
}

export const api = {
  // Menu Items - from condensed Supabase view (pre-grouped by MRN + name)
  // Site settings (missing table or row = defaults)
  getSiteSettings: async (siteId: string): Promise<SiteSettings> => {
    const { data, error } = await supabase.from('site_settings').select('settings').eq('site_id', siteId).maybeSingle();
    if (error) console.warn('Site settings not loaded:', error.message);
    return withDefaults(data?.settings);
  },

  saveSiteSettings: async (siteId: string, settings: SiteSettings): Promise<void> => {
    const { error } = await supabase
      .from('site_settings')
      .upsert({ site_id: siteId, settings, updated_at: new Date().toISOString() });
    if (error) throw new Error(`Settings didn't save: ${error.message}`);
  },

  getMenuItems: async (): Promise<MenuItem[]> => {
    const pageSize = 1000;
    let allData: any[] = [];
    let from = 0;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('menu_items_condensed')
        .select('*')
        .order('name')
        .range(from, from + pageSize - 1);

      if (error) {
        console.error('Error fetching menu items:', error);
        return [];
      }

      allData = allData.concat(data || []);
      hasMore = (data?.length || 0) === pageSize;
      from += pageSize;
    }

    // Fetch meal periods and stations in parallel for name lookups
    const [mpResult, stResult, avResult, dnResult, dpResult, lvResult, variantRows, vlvResult, csResult] = await Promise.all([
      supabase.from('meal_periods').select('id, name'),
      supabase.from('stations').select('id, name'),
      (async () => {
        let all: any[] = [];
        let f = 0;
        let more = true;
        while (more) {
          const { data: avPage } = await supabase
            .from('product_availability')
            .select('mrn, day_of_week, meal_period_id, last_seen_date, meal_period:meal_periods(name)')
            .range(f, f + pageSize - 1);
          all = all.concat(avPage || []);
          more = (avPage?.length || 0) === pageSize;
          f += pageSize;
        }
        return all;
      })(),
      supabase.from('product_display_names').select('mrn, display_name'),
      supabase.from('product_dayparts').select('mrn, dayparts'),
      supabase.from('product_local_values').select('mrn, local_values'),
      // Recipes' variants (station + meal period, per portion); missing until its migration runs
      (async () => {
        let all: any[] = [];
        for (let f = 0; ; f += pageSize) {
          const { data: page, error } = await supabase
            .from('menu_item_variants')
            .select('product_key, station_id, meal_period_id, name, price, dates')
            .range(f, f + pageSize - 1);
          if (error) return [];
          all = all.concat(page || []);
          if ((page?.length || 0) < pageSize) return all;
        }
      })(),
      // Variants' local values; missing until its migration runs
      supabase.from('variant_local_values').select('product_key, station_id, meal_period_id, local_values'),
      // Custom products' sections; missing until its migration runs
      supabase.from('custom_served_at').select('mrn, sections'),
    ]);
    const variantLocal = new Map<string, Partial<Record<VariantField, string>>>(
      (vlvResult.data || []).map((d: any) => [`${d.product_key}|${d.station_id}|${d.meal_period_id}`, d.local_values || {}]));
    // Local values on linked products; missing until its migration runs
    const localValues = new Map<string, Partial<ProductValues>>((lvResult.data || []).map((d: any) => [d.mrn, d.local_values || {}]));

    const mpMap = new Map((mpResult.data || []).map((mp: any) => [mp.id, mp.name]));
    const stMap = new Map((stResult.data || []).map((st: any) => [st.id, st.name]));
    const variantsByMrn = buildVariants(variantRows, mpMap, stMap, variantLocal);
    // Sizes of one MRN (each its own product), for linking them on product cards
    const sizesByMrn = new Map<string, { mrn: string; size: string; id: number }[]>();
    for (const r of allData) {
      if (!r.source_mrn || (r.family_size ?? 1) <= 1) continue;
      const list = sizesByMrn.get(r.source_mrn) ?? [];
      list.push({ mrn: r.mrn, size: r.portion || 'Regular', id: r.id });
      sizesByMrn.set(r.source_mrn, list);
    }
    // Missing until the display names migration runs; products then just have none
    const displayNames = new Map<string, string>((dnResult.data || []).map((d: any) => [d.mrn, d.display_name]));
    // Custom products' dayparts (no row = all dayparts); missing until its migration runs
    const customDayparts = new Map<string, string[]>((dpResult.data || []).map((d: any) => [d.mrn, d.dayparts || []]));

    // A weekday counts only if the product was seen on it recently; one odd day long
    // ago shouldn't make it available that day forever
    const cutoff = new Date(Date.now() - AVAILABILITY_RECENT_WEEKS * 7 * 86_400_000).toISOString().slice(0, 10);
    const hasAnyAvailability = new Set<string>(avResult.map((av: any) => av.mrn));
    // The last date the source served each source MRN (any day or meal period), for retention
    // (src/lib/productsWeek.ts); all rows, not just recent ones
    const lastSeenByMrn = new Map<string, string>();
    avResult.forEach((av: any) => {
      if (av.last_seen_date && av.last_seen_date > (lastSeenByMrn.get(av.mrn) ?? '')) lastSeenByMrn.set(av.mrn, av.last_seen_date);
    });
    const availabilityByMrn = new Map<string, any[]>();
    avResult.forEach((av: any) => {
      if (av.last_seen_date && av.last_seen_date < cutoff && !String(av.mrn).startsWith('CUSTOM-')) return;
      if (!availabilityByMrn.has(av.mrn)) {
        availabilityByMrn.set(av.mrn, []);
      }
      availabilityByMrn.get(av.mrn)!.push(av);
    });

    const items: MenuItem[] = allData.map((item: any) => {
      // Custom products have dayparts and days of their own: where they're offered, all of them
      // unless narrowed (spec D128). Stations come from the labels they're on (see labelUseByMrn).
      const custom = String(item.mrn || '').startsWith('CUSTOM-');
      const mealPeriodIds: number[] = custom ? [] : item.meal_period_ids || [];
      const stationIds: number[] = custom ? [] : item.station_ids || [];

      // Where a source product is served comes from its schedule; a custom product carries its own
      // dayparts (no row = every daypart).
      // By name, once each: the source has two meal periods named Breakfast (and two Lunch)
      const mealPeriodNames: string[] = custom ? customDayparts.get(item.mrn) ?? [] : [...new Set(mealPeriodIds.map(id => mpMap.get(id) || 'All Day'))];
      const stationNames: string[] = [...new Set(stationIds.map(id => stMap.get(id) || 'Uncategorized'))];

      // Availability is tracked per source MRN (every size of it)
      const sourceMrn: string = item.source_mrn || item.mrn;
      const availability = custom ? [] : availabilityByMrn.get(sourceMrn) || [];
      const activeDays = [...new Set(availability.map((av: any) => av.day_of_week))].sort();
      const ownDays: number[] = custom
        ? [...new Set<number>((availabilityByMrn.get(sourceMrn) || []).map((av: any) => av.day_of_week))].sort()
        : [];
      const activeMealPeriods = custom
        ? mealPeriodNames
        : [...new Set(availability.map((av: any) => av.meal_period?.name).filter(Boolean))];
      // Days per meal period, so an item can follow one daypart's days (see followsDaypart)
      const daysByDaypart: Record<string, number[]> = {};
      for (const av of availability) {
        const mp = av.meal_period?.name;
        if (!mp) continue;
        const list = daysByDaypart[mp] ?? (daysByDaypart[mp] = []);
        if (!list.includes(av.day_of_week)) list.push(av.day_of_week);
      }
      Object.values(daysByDaypart).forEach(l => l.sort());
      const availabilityDataFormatted = availability.map((av: any) => ({
        dayOfWeek: av.day_of_week,
        mealPeriod: av.meal_period?.name || '',
        lastSeen: av.last_seen_date,
      }));

      const isGrouped = (item.occurrence_count || 1) > 1;

      return {
        id: item.id,
        date: (item.dates && item.dates[0]) || new Date().toISOString().split('T')[0],
        name: item.name,
        displayName: displayNames.get(item.mrn) ?? null,
        description: item.description || null,
        enticingDescription: item.enticing_description || null,
        ingredients: item.ingredients || '',
        price: item.price || '0.00',
        mrn: item.mrn || '',
        nutrition: {
          calories: {
            value: item.nutrition?.calories?.value || item.calories || '0',
            dailyValue: item.nutrition?.calories?.dailyValue || null,
            displayValue: item.nutrition?.calories?.displayValue || item.calories || '0'
          },
          // Blank when the source didn't send it: not known isn't 0
          ...nutritionFrom(storedNutrition(item)),
        },
        allergens: item.allergens || '',
        portion: item.portion || item.nutrition?.portion || '',
        icons: item.icons ? (Array.isArray(item.icons) ? item.icons.map((i: any) => i.name || i) : []) : [],
        iconImages: Array.isArray(item.icons)
          ? item.icons
              .filter((i: any) => i?.url && i?.name)
              .sort((a: any, b: any) => (b.rank ?? 0) - (a.rank ?? 0))
              .map((i: any) => ({ name: i.name, url: i.url, rank: i.rank ?? 0 }))
          : [],
        calories: item.calories || '0',
        mealPeriodId: mealPeriodIds[0] || 0,
        mealStation: custom ? '' : stationNames[0] || 'Uncategorized',
        // No daypart means offered at all of them (shown as "All dayparts"), not the All Day daypart
        mealPeriod: mealPeriodNames[0] || '',
        sortOrder: item.sort_order || 0,
        isActive: true,
        activeDays,
        offeredOn: ownDays.length > 0 && ownDays.length < 7 ? ownDays : undefined,
        hasAvailability: !custom && hasAnyAvailability.has(sourceMrn),
        daysByDaypart,
        activeMealPeriods,
        availabilityData: availabilityDataFormatted,
        isGrouped,
        variants: custom ? [] : variantsByMrn.get(item.mrn) ?? [],
        sourceMrn,
        size: item.portion || undefined,
        sizes: (item.family_size ?? 1) > 1 ? sizesByMrn.get(sourceMrn) : undefined,
        dates: item.dates || [],
        lastSeen: custom ? undefined : [lastSeenByMrn.get(sourceMrn) ?? '', ...(item.dates || [])]
          .reduce((a: string, b: string) => (b > a ? b : a), '') || undefined,
        mealPeriods: isGrouped || custom ? mealPeriodNames : undefined,
        mealStations: isGrouped ? stationNames : undefined,
        occurrenceCount: item.occurrence_count || 1,
      };
    });
    // Custom products' sections, as the variants labels use
    const sections = new Map<string, ServedStation[]>((csResult.data || []).map((d: any) => [d.mrn, d.sections || []]));
    if (sections.size > 0) {
      const dayparts = daypartChoices(items);
      for (const item of items) {
        const stored = sections.get(item.mrn);
        if (!stored?.length) continue;
        item.servedAt = withDayparts(stored, dayparts);
        item.variants = sectionVariants(item, item.servedAt);
      }
    }
    // Linked products: local values over the source's (custom products are edited in place)
    const products = items.map(i => (String(i.mrn).startsWith('CUSTOM-') ? i : applyLocalValues(i, localValues.get(i.mrn))));
    // Demo only: a few products made "no longer on the menu" (src/services/demoMenuData.ts)
    return applyDemoRetention(products);
  },

  // Saves the local values of a product linked to a source: only the fields that differ from
  // the source. Nothing changed means none (it follows the source). Throws on failure.
  setLocalValues: async (mrn: string, local: Partial<ProductValues>): Promise<void> => {
    const { error } = Object.keys(local).length
      ? await supabase.from('product_local_values').upsert({ mrn, local_values: local, updated_at: new Date().toISOString() })
      : await supabase.from('product_local_values').delete().eq('mrn', mrn);
    if (error) {
      throw new Error(/relation|does not exist|schema cache/i.test(error.message)
        ? 'Apply the "product local values" migration in Supabase.'
        : error.message);
    }
  },

  // Saves a product created in the app. It's tagged 'converge-custom' (the only rows the app
  // may insert) and gets a negative id and a CUSTOM- MRN so it never collides with Webtrition
  // data. Returns the new id; reload with getMenuItems() to get the full item. Throws on failure.
  createMenuItem: async (data: ProductInput): Promise<number> => {
    const [mealPeriodId, stationId] = await Promise.all([
      findLookupId('meal_periods', data.mealPeriod),
      findLookupId('stations', data.mealStation),
    ]);

    const id = -(Math.floor(Math.random() * 2_000_000_000) + 1);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const { error } = await supabase.from('menu_items').insert({
      id,
      date: today,
      name: data.name.trim(),
      description: data.description || null,
      enticing_description: data.enticingDescription || null,
      ingredients: data.ingredients || '',
      price: data.price || '0.00',
      mrn: `CUSTOM-${-id}`,
      calories: data.calories || '0',
      allergens: data.allergens || '',
      nutrition: data.nutrition ?? null,
      icons: toIconRows(data.icons),
      meal_period_id: mealPeriodId,
      station_id: stationId,
      source_name: 'converge-custom',
    });
    if (error) throw new Error(error.message);
    if (data.activeDays) await setCustomDays(`CUSTOM-${-id}`, data.activeDays);
    if (data.displayName?.trim()) await saveDisplayName(`CUSTOM-${-id}`, data.displayName);
    if (data.dayparts?.length) await saveDayparts(`CUSTOM-${-id}`, data.dayparts);
    if (data.servedAt) await saveSections(`CUSTOM-${-id}`, data.servedAt);
    return id;
  },

  // Sets what labels show for a product (any product); blank clears it. Throws on failure.
  setDisplayName: (mrn: string, displayName: string | null | undefined): Promise<void> => saveDisplayName(mrn, displayName),

  // Saves changes to a custom product (only custom rows may be updated). Throws on failure.
  updateCustomProduct: async (mrn: string, data: ProductInput): Promise<void> => {
    const [mealPeriodId, stationId] = await Promise.all([
      findLookupId('meal_periods', data.mealPeriod),
      findLookupId('stations', data.mealStation),
    ]);
    const { data: rows, error } = await supabase
      .from('menu_items')
      .update({
        name: data.name.trim(),
        description: data.description || null,
        enticing_description: data.enticingDescription || null,
        ingredients: data.ingredients || '',
        price: data.price || '0.00',
        calories: data.calories || '0',
        allergens: data.allergens || '',
        nutrition: data.nutrition ?? null,
        icons: toIconRows(data.icons),
        meal_period_id: mealPeriodId,
        station_id: stationId,
        updated_at: new Date().toISOString(),
      })
      .eq('mrn', mrn)
      .eq('source_name', 'converge-custom')
      .select('id');
    if (error) throw new Error(error.message);
    if (!rows || rows.length === 0) {
      throw new Error('The database didn\'t accept the change. Apply the "edit custom products" migration in Supabase.');
    }
    if (data.activeDays) await setCustomDays(mrn, data.activeDays);
    if (data.displayName !== undefined) await saveDisplayName(mrn, data.displayName);
    if (data.dayparts !== undefined) await saveDayparts(mrn, data.dayparts);
    if (data.servedAt) await saveSections(mrn, data.servedAt);
  },

  // Devices
  // Smart labels (pages, dayparts, weeks)
  getDevices: async (): Promise<Device[]> => {
    await mockDelay();
    await loadDeviceNames();
    return clone(mockDevices.filter(d => d.labelType !== 'retail'));
  },

  // Retail labels (each shows its product; no schedule)
  getRetailLabels: async (): Promise<Device[]> => {
    await mockDelay();
    await loadDeviceNames();
    return clone(mockDevices.filter(d => d.labelType === 'retail'));
  },

  // Blank clears the name, so the label goes back to showing its device ID
  setDeviceName: async (deviceId: string, name: string): Promise<void> => {
    const value = name.trim();
    const { error } = value
      ? await supabase.from('device_names').upsert({ device_id: deviceId, name: value, updated_at: new Date().toISOString() })
      : await supabase.from('device_names').delete().eq('device_id', deviceId);
    if (error) throw new Error(`The name didn't save: ${error.message}`);
    const device = mockDevices.find(d => d.id === deviceId);
    if (device) device.displayName = value || null;
  },

  // Location hierarchy — fetched from Supabase
  getConcepts: async (): Promise<Concept[]> => {
    const { data, error } = await supabase
      .from('concepts')
      .select('id, name')
      .order('name');
    if (error) {
      console.error('Error fetching concepts:', error);
      return [];
    }
    return (data || []).map((c: any) => ({
      id: String(c.id),
      name: c.name,
      children: [],
    }));
  },

  getCompanies: async (): Promise<Company[]> => {
    const all: any[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await supabase
        .from('companies')
        .select('id, name, concept_id')
        .order('name')
        .range(from, from + pageSize - 1);
      if (error) {
        console.error('Error fetching companies:', error);
        break;
      }
      if (!data || data.length === 0) break;
      all.push(...data);
      if (data.length < pageSize) break;
      from += pageSize;
    }
    return all.map((c: any) => ({
      id: String(c.id),
      name: c.name,
      conceptId: String(c.concept_id),
    }));
  },

  getStores: async (): Promise<Store[]> => {
    const all: any[] = [];
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await supabase
        .from('stores')
        .select('id, name, company_id')
        .order('name')
        .range(from, from + pageSize - 1);
      if (error) {
        console.error('Error fetching stores:', error);
        break;
      }
      if (!data || data.length === 0) break;
      all.push(...data);
      if (data.length < pageSize) break;
      from += pageSize;
    }
    return all
      .filter((s: any) => s.company_id !== null)
      .map((s: any) => ({
        id: String(s.id),
        name: s.name,
        companyId: String(s.company_id),
      }));
  },

  // Placements
  getPlacements: async () => {
    await mockDelay();
    return clone(mockPlacements);
  },

  // Device page operations
  assignItemToPage: async (itemId: number, deviceId: string, pageId: string): Promise<void> => {
    await mockDelay();

    // Find the device and make a copy to work with
    const deviceIndex = mockDevices.findIndex(d => d.id === deviceId);
    if (deviceIndex === -1) throw new Error('Device not found');

    const device = clone(mockDevices[deviceIndex]);

    // Find the page in the device
    const page = device.pages.find(p => p.id === pageId);
    if (!page) throw new Error('Page not found');

    // Fetch the item from Supabase
    const allItems = await api.getMenuItems();
    const item = allItems.find(i => i.id === itemId);
    if (!item) throw new Error('Item not found');

    // Add the item to the page if not already present
    if (!page.assignedItems.some(i => i.id === itemId)) {
      page.assignedItems.push(clone(item));
      page.itemOrder.push(itemId);
    }

    // Update the device's assigned items if needed
    if (!device.assignedItems.some(i => i.id === itemId)) {
      device.assignedItems.push(clone(item));
    }

    // Update the device in the mock data
    mockDevices[deviceIndex] = device;
  },

  removeItemFromPage: async (itemId: number, deviceId: string, pageId: string): Promise<void> => {
    await mockDelay();
    
    const deviceIndex = mockDevices.findIndex(d => d.id === deviceId);
    if (deviceIndex === -1) throw new Error('Device not found');
    
    const device = clone(mockDevices[deviceIndex]);
    const page = device.pages.find(p => p.id === pageId);
    if (!page) throw new Error('Page not found');
    
    // Remove item from page
    page.assignedItems = page.assignedItems.filter(item => item.id !== itemId);
    page.itemOrder = page.itemOrder.filter(id => id !== itemId);
    
    // Check if item is used in any other pages
    const isItemUsedInOtherPages = device.pages.some(p => 
      p.id !== pageId && p.assignedItems.some(item => item.id === itemId)
    );
    
    // If not used in other pages, remove from device's assignedItems
    if (!isItemUsedInOtherPages) {
      device.assignedItems = device.assignedItems.filter(item => item.id !== itemId);
    }
    
    // Update the device in the mock data
    mockDevices[deviceIndex] = device;
  },

  reorderPageItems: async (deviceId: string, pageId: string, itemOrder: number[]): Promise<void> => {
    await mockDelay();
    
    const deviceIndex = mockDevices.findIndex(d => d.id === deviceId);
    if (deviceIndex === -1) throw new Error('Device not found');
    
    const device = clone(mockDevices[deviceIndex]);
    const page = device.pages.find(p => p.id === pageId);
    if (!page) throw new Error('Page not found');
    
    // Update the page's itemOrder
    page.itemOrder = [...itemOrder];
    
    // Update the device in the mock data
    mockDevices[deviceIndex] = device;
  },

  // Device status operations
  // Brands
  getBrands: async (): Promise<Brand[]> => {
    const { data, error } = await supabase
      .from('brands')
      .select('*')
      .order('display_name');
    if (error) { console.error('Error fetching brands:', error); return []; }
    return (data || []).map((b: any) => ({
      id: b.id,
      key: b.key,
      displayName: b.display_name,
      logoFilename: b.logo_filename,
      logoBaseUrl: b.logo_base_url,
    }));
  },

  // Brand Station Patterns
  getBrandStationPatterns: async (): Promise<Record<number, string[]>> => {
    const { data, error } = await supabase
      .from('brand_station_patterns')
      .select('brand_id, station_pattern')
      .order('sort_order');
    if (error) { console.error('Error fetching brand station patterns:', error); return {}; }
    const map: Record<number, string[]> = {};
    for (const row of data || []) {
      if (!map[row.brand_id]) map[row.brand_id] = [];
      map[row.brand_id].push(row.station_pattern);
    }
    return map;
  },

  addBrandStationPattern: async (brandId: number, stationPattern: string): Promise<boolean> => {
    const { error } = await supabase
      .from('brand_station_patterns')
      .insert({ brand_id: brandId, station_pattern: stationPattern.toLowerCase() });
    return !error;
  },

  removeBrandStationPattern: async (brandId: number, stationPattern: string): Promise<boolean> => {
    const { error } = await supabase
      .from('brand_station_patterns')
      .delete()
      .eq('brand_id', brandId)
      .eq('station_pattern', stationPattern);
    return !error;
  },

  // Device Groups
  getDeviceGroups: async (): Promise<DeviceGroup[]> => {
    const { data, error } = await supabase
      .from('device_groups')
      .select(`
        *,
        device_group_members(id, group_id, device_id),
        device_group_brands(
          id, group_id, brand_id,
          brands(id, key, display_name, logo_filename, logo_base_url)
        )
      `)
      .order('name');
    if (error) { console.error('Error fetching device groups:', error); return []; }
    return (data || []).map((g: any) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      createdAt: g.created_at,
      updatedAt: g.updated_at,
      members: (g.device_group_members || []).map((m: any) => ({
        id: m.id, groupId: m.group_id, deviceId: m.device_id,
      })),
      brands: (g.device_group_brands || []).map((gb: any) => ({
        id: gb.id, groupId: gb.group_id, brandId: gb.brand_id,
        brand: gb.brands ? {
          id: gb.brands.id, key: gb.brands.key,
          displayName: gb.brands.display_name,
          logoFilename: gb.brands.logo_filename,
          logoBaseUrl: gb.brands.logo_base_url,
        } : undefined,
      })),
    }));
  },

  createDeviceGroup: async (name: string, description?: string): Promise<DeviceGroup | null> => {
    const { data, error } = await supabase
      .from('device_groups')
      .insert({ name, description: description || null })
      .select()
      .maybeSingle();
    if (error) { console.error('Error creating group:', error); return null; }
    if (!data) return null;
    return { id: data.id, name: data.name, description: data.description, createdAt: data.created_at, updatedAt: data.updated_at, members: [], brands: [] };
  },

  updateDeviceGroup: async (id: string, updates: { name?: string; description?: string }): Promise<boolean> => {
    const { error } = await supabase
      .from('device_groups')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id);
    return !error;
  },

  deleteDeviceGroup: async (id: string): Promise<boolean> => {
    const { error } = await supabase.from('device_groups').delete().eq('id', id);
    return !error;
  },

  addDeviceToGroup: async (groupId: string, deviceId: string): Promise<boolean> => {
    const { error } = await supabase
      .from('device_group_members')
      .upsert({ group_id: groupId, device_id: deviceId }, { onConflict: 'group_id,device_id' });
    return !error;
  },

  removeDeviceFromGroup: async (groupId: string, deviceId: string): Promise<boolean> => {
    const { error } = await supabase
      .from('device_group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('device_id', deviceId);
    return !error;
  },

  addBrandToGroup: async (groupId: string, brandId: number): Promise<boolean> => {
    const { error } = await supabase
      .from('device_group_brands')
      .upsert({ group_id: groupId, brand_id: brandId }, { onConflict: 'group_id,brand_id' });
    return !error;
  },

  removeBrandFromGroup: async (groupId: string, brandId: number): Promise<boolean> => {
    const { error } = await supabase
      .from('device_group_brands')
      .delete()
      .eq('group_id', groupId)
      .eq('brand_id', brandId);
    return !error;
  },

  updateDeviceStatus: async (deviceId: string, updates: Partial<Device['status']>): Promise<Device> => {
    await mockDelay();
    
    const deviceIndex = mockDevices.findIndex(d => d.id === deviceId);
    if (deviceIndex === -1) throw new Error('Device not found');
    
    const device = clone(mockDevices[deviceIndex]);
    device.status = {
      ...device.status,
      ...updates,
      lastUpdated: new Date().toISOString()
    };
    
    // If forcing a page, update current page
    if (updates.forcedPage !== undefined) {
      device.status.currentPage = updates.forcedPage || device.status.currentPage;
    }
    
    mockDevices[deviceIndex] = device;
    return clone(device);
  },

  // Week Schedules
  getWeekSchedules: async (weekStart: string): Promise<DeviceWeekSchedule[]> => {
    const { data, error } = await supabase
      .from('device_week_schedules')
      .select(`
        *,
        device_schedule_items(*)
      `)
      .eq('week_start', weekStart)
      .eq('is_default', false);
    if (error) { console.error('Error fetching week schedules:', error); return []; }
    return attachDaySettings((data || []).map(mapScheduleRow));
  },

  // Persistent per-device Core Menu (week_start IS NULL, is_default = true)
  getDefaultSchedules: async (): Promise<DeviceWeekSchedule[]> => {
    const { data, error } = await supabase
      .from('device_week_schedules')
      .select(`
        *,
        device_schedule_items(*)
      `)
      .eq('is_default', true);
    if (error) { console.error('Error fetching default schedules:', error); return []; }
    return attachDaySettings((data || []).map(mapScheduleRow));
  },

  // Every schedule still in use from a week on: later weeks, repeating ones and the Core Menus.
  // Throws on failure, unlike the ones above: what's on labels must not look like nothing is.
  getSchedulesInUse: async (fromWeekStart: string): Promise<DeviceWeekSchedule[]> => {
    const { data, error } = await supabase
      .from('device_week_schedules')
      .select(`
        *,
        device_schedule_items(*)
      `)
      .or(`is_default.eq.true,is_recurring.eq.true,week_start.gte.${fromWeekStart}`);
    if (error) throw new Error(error.message);
    // A repeat that has ended isn't in use, unless its own week is still to come
    return (data || []).map(mapScheduleRow)
      .filter(s => !s.isRecurring || !s.repeatUntil || s.repeatUntil >= fromWeekStart || s.weekStart! >= fromWeekStart);
  },

  // Takes a product off some days of one page of a stored schedule
  removePlacement: async (scheduleId: string, daypart: string, mrn: string, days: number[]): Promise<void> => {
    const { error } = await supabase
      .from('device_schedule_items')
      .delete()
      .eq('schedule_id', scheduleId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn)
      .in('day_of_week', days);
    if (error) throw new Error(error.message);
  },

  // Changes the section it stands for there
  setPlacementVariant: async (scheduleId: string, daypart: string, mrn: string, days: number[], variant: PlacedVariant): Promise<void> => {
    const { error } = await supabase
      .from('device_schedule_items')
      .update({ variant })
      .eq('schedule_id', scheduleId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn)
      .in('day_of_week', days);
    if (error) throw new Error(error.message);
  },

  // All recurring override weeks, used to resolve which weeks a pattern repeats into
  getRecurringSchedules: async (): Promise<DeviceWeekSchedule[]> => {
    const { data, error } = await supabase
      .from('device_week_schedules')
      .select(`
        *,
        device_schedule_items(*)
      `)
      .eq('is_recurring', true)
      .eq('is_default', false);
    if (error) { console.error('Error fetching recurring schedules:', error); return []; }
    return attachDaySettings((data || []).map(mapScheduleRow));
  },

  // Distinct week_start values that have an explicit (non-default) override row.
  getOverrideWeekStarts: async (): Promise<string[]> => {
    const { data, error } = await supabase
      .from('device_week_schedules')
      .select('week_start')
      .eq('is_default', false);
    if (error) { console.error('Error fetching override weeks:', error); return []; }
    return Array.from(new Set((data || []).map((r: any) => r.week_start).filter(Boolean)));
  },

  // Writes a set of schedules (device + items) into a target week as overrides.
  // Used by copy/paste from any source week or from the Core Menu.
  pasteWeekSchedule: async (
    targetWeekStart: string,
    sourceSchedules: DeviceWeekSchedule[],
    sourceWeekStart: string | null = null,
  ): Promise<boolean> => {
    if (sourceSchedules.length === 0) return false;

    for (const shown of sourceSchedules) {
      // As saved: what its stations add is looked up again in the week it's copied to
      const schedule = { ...(shown.stored ?? shown), deviceId: shown.deviceId };
      const rowId = await ensureScheduleRow(schedule.deviceId, { isDefault: false, weekStart: targetWeekStart });
      if (!rowId) throw new Error("Couldn't save this week's schedule");
      await supabase
        .from('device_week_schedules')
        .update({ source_type: 'copied', source_week_start: sourceWeekStart })
        .eq('id', rowId);
      await replaceScheduleItems(rowId, (schedule.items ?? []).map(i => ({
        daypart: i.daypart,
        dayOfWeek: i.dayOfWeek,
        menuItemMrn: i.menuItemMrn,
        menuItemName: i.menuItemName,
        menuItemPrice: i.menuItemPrice,
        sortOrder: i.sortOrder,
        followsDaypart: i.followsDaypart ?? null,
        variant: i.variant ?? null,
        state: i.state ?? 'auto',
      })), schedule.daySettings ?? []);
      await replaceEntries(rowId, shown.autoFill ?? []);
    }
    return true;
  },

  copyWeekSchedule: async (sourceWeekStart: string, targetWeekStart: string): Promise<boolean> => {
    const sourceSchedules = await api.getWeekSchedules(sourceWeekStart);
    return api.pasteWeekSchedule(targetWeekStart, sourceSchedules, sourceWeekStart);
  },

  // Persists the Core Menu for a set of devices (used to edit the canvas).
  saveDefaultSchedules: async (schedules: DeviceWeekSchedule[]): Promise<boolean> => {
    for (const schedule of schedules) {
      const rowId = await ensureScheduleRow(schedule.deviceId, { isDefault: true, weekStart: null });
      if (!rowId) continue;
      await replaceScheduleItems(rowId, (schedule.items ?? []).map(i => ({
        daypart: i.daypart,
        dayOfWeek: i.dayOfWeek,
        menuItemMrn: i.menuItemMrn,
        menuItemName: i.menuItemName,
        menuItemPrice: i.menuItemPrice,
        sortOrder: i.sortOrder,
        followsDaypart: i.followsDaypart ?? null,
        variant: i.variant ?? null,
        state: i.state ?? 'auto',
      })), schedule.daySettings ?? []);
    }
    return true;
  },

  // Adds menu items to a device's schedule (default or a specific week override), creating the
  // row if needed. Each item gets a row per day it's added for, Auto (spec §4.8): one day, or all
  // seven from Every day. Its day settings then set any day On.
  addScheduleItems: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    items: MenuItem[],
    onlyDays: number[] = ALL_DAYS,
    // Days added as On (shows anyway: custom products, or "Add anyway" on a day the source skips)
    onDays: number[] = [],
  ): Promise<boolean> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) return false;

    const { data: existing } = await supabase
      .from('device_schedule_items')
      .select('*')
      .eq('schedule_id', rowId);
    const rows = existing || [];
    let maxSort = rows.reduce((m: number, r: any) => Math.max(m, r.sort_order ?? 0), 0);

    const toInsert: any[] = [];
    for (const item of items) {
      const days = onlyDays;
      maxSort += 1;
      const sort = maxSort;
      for (const d of days) {
        const dup = rows.some((r: any) => r.daypart === daypart && r.day_of_week === d && r.menu_item_mrn === item.mrn);
        if (dup) continue;
        toInsert.push({
          schedule_id: rowId,
          daypart,
          day_of_week: d,
          menu_item_mrn: item.mrn,
          menu_item_name: item.name,
          menu_item_price: item.price,
          sort_order: sort,
          ...optionalColumns({ ...item, state: onDays.includes(d) ? 'on' as const : undefined }),
        });
      }
    }
    await insertScheduleRows(toInsert);
    return true;
  },

  // Puts an item above everything on its page, what its stations add included. The rest keeps its order.
  moveScheduleItemFirst: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    mrn: string,
    // The lowest place on the page now
    first: number,
  ): Promise<void> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) throw new Error("Couldn't find this label's schedule");
    const { error } = await supabase
      .from('device_schedule_items')
      .update({ sort_order: Math.ceil(first) - 1 })
      .eq('schedule_id', rowId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn);
    if (error) throw new Error(error.message);
  },

  // Saves the item order of one daypart on a device's schedule (default or a specific week):
  // sort_order follows the given MRNs, across every day the item is on.
  reorderScheduleItems: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    mrns: string[],
  ): Promise<void> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) throw new Error("Couldn't find this label's schedule");
    const results = await Promise.all(mrns.map((mrn, i) => supabase
      .from('device_schedule_items')
      .update({ sort_order: i + 1 })
      .eq('schedule_id', rowId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn)));
    const failed = results.find(r => r.error);
    if (failed?.error) throw new Error(failed.error.message);
  },

  // Removes a menu item (by MRN) from a device's schedule for a daypart.
  removeScheduleItem: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    mrn: string,
  ): Promise<boolean> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) return false;
    await supabase
      .from('device_schedule_items')
      .delete()
      .eq('schedule_id', rowId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn);
    return true;
  },

  // Takes an item off a page on some days only (its rows for those days); other days stay as they are
  removeScheduleItemOnDays: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    mrn: string,
    days: number[],
  ): Promise<void> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) throw new Error("Couldn't find this label's schedule");
    const { error } = await supabase
      .from('device_schedule_items')
      .delete()
      .eq('schedule_id', rowId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn)
      .in('day_of_week', days);
    if (error) throw new Error(error.message);
  },

  // Auto Fill: every schedule's stations, and what people chose before
  getAutoFill: loadAutoFill,

  // Saves the stations on one page of a schedule. Each goes just above the page's own product named by
  // `before`, or last.
  saveAutoFill: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    entries: (PageEntry & { before?: string })[],
  ): Promise<void> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) throw new Error("Couldn't find this label's schedule");
    const { data, error } = await supabase
      .from('device_schedule_items')
      .select('menu_item_mrn, sort_order')
      .eq('schedule_id', rowId)
      .eq('daypart', daypart);
    if (error) throw new Error(error.message);
    const sortOf = new Map((data ?? []).map((r: any) => [r.menu_item_mrn, r.sort_order as number]));
    const last = Math.max(0, ...sortOf.values());
    await replaceEntries(rowId, entries.map(({ place: _place, rank, before, ...e }) => ({
      ...e,
      sortOrder: (before !== undefined && sortOf.has(before) ? sortOf.get(before)! - 0.5 : last + 0.5) + rank / 1000,
    })), daypart);
  },
  savePastChoices: (choices: PastChoice[]) => saveChoices(choices),
  clearPastChoices: clearChoices,

  // Before the first edit to a week that has no schedule of its own (it shows the Core Menu or
  // a recurring one), copy what it shows into it, so the edit doesn't leave the week empty.
  ensureWeekCopy: async (weekStart: string, deviceId: string, shown: DeviceWeekSchedule | undefined): Promise<void> => {
    if (!shown) return;
    const { data } = await supabase
      .from('device_week_schedules')
      .select('id')
      .eq('device_id', deviceId)
      .eq('is_default', false)
      .eq('week_start', weekStart)
      .maybeSingle();
    if (data) return;
    await api.pasteWeekSchedule(weekStart, [{ ...shown, deviceId }], null);
  },

  // Names the variant an item on a label page stands for (and the daypart whose days it follows)
  setItemVariant: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    mrn: string,
    variant: PlacedVariant,
    followsDaypart: string | null,
  ): Promise<void> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) throw new Error('Could not find the schedule to save the station to');
    const { error } = await supabase
      .from('device_schedule_items')
      .update({ variant, follows_daypart: followsDaypart })
      .eq('schedule_id', rowId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn);
    if (error) throw new Error(`The station didn't save (has the recipe variants migration run?): ${error.message}`);
  },

  // Saves one variant's local values (only fields that differ from the product). None left = row removed.
  setVariantLocalValues: async (
    productKey: string,
    stationId: number,
    mealPeriodId: number,
    local: Partial<Record<VariantField, string>>,
  ): Promise<void> => {
    const keys = { product_key: productKey, station_id: stationId, meal_period_id: mealPeriodId };
    const { error } = Object.keys(local).length
      ? await supabase.from('variant_local_values').upsert({ ...keys, local_values: local, updated_at: new Date().toISOString() })
      : await supabase.from('variant_local_values').delete().match(keys);
    if (error) throw new Error(`The station's values didn't save (has the variant local values migration run?): ${error.message}`);
  },

  // Sets one item's week on a label page from its Off / On per day (missing days are Auto).
  // Each day is a row (spec v2.7): Off = no row, On = state 'on', Auto = state 'auto'. Custom
  // products have no source days, so a day that isn't On has no row.
  setItemDaySettings: async (
    target: ScheduleTarget,
    deviceId: string,
    daypart: string,
    mrn: string,
    days: Partial<Record<number, 'on' | 'off'>>,
  ): Promise<void> => {
    const rowId = await ensureScheduleRow(deviceId, target);
    if (!rowId) throw new Error('Could not find the schedule to save day settings to');
    const { data: rows, error } = await supabase
      .from('device_schedule_items')
      .select('*')
      .eq('schedule_id', rowId)
      .eq('daypart', daypart)
      .eq('menu_item_mrn', mrn);
    if (error) throw new Error(`Day settings didn't save: ${error.message}`);
    const like = (rows || [])[0];
    const want = (d: number): ScheduledState | null =>
      days[d] === 'off' ? null
        : days[d] === 'on' ? 'on'
        : isCustomMrn(mrn) ? null : 'auto';
    const drop = (rows || []).filter((r: any) => want(r.day_of_week) === null).map((r: any) => r.id);
    if (drop.length) {
      const { error: delError } = await supabase.from('device_schedule_items').delete().in('id', drop);
      if (delError) throw new Error(`Day settings didn't save: ${delError.message}`);
    }
    for (const r of rows || []) {
      const st = want(r.day_of_week);
      if (st && (r.state ?? 'auto') !== st) {
        const { error: upError } = await supabase.from('device_schedule_items').update({ state: st }).eq('id', r.id);
        if (upError) throw new Error(`Day settings didn't save (has the per-day migration run?): ${upError.message}`);
      }
    }
    // Days it isn't on yet: a row like its others
    const missing = ALL_DAYS.filter(d => want(d) && !(rows || []).some((r: any) => r.day_of_week === d));
    if (missing.length && !like) throw new Error('This item is no longer on the page; add it again');
    await insertScheduleRows(missing.map(d => ({
      schedule_id: rowId,
      daypart,
      day_of_week: d,
      menu_item_mrn: mrn,
      menu_item_name: like.menu_item_name,
      menu_item_price: like.menu_item_price,
      sort_order: like.sort_order,
      ...(like.follows_daypart ? { follows_daypart: like.follows_daypart } : {}),
      ...(like.variant ? { variant: like.variant } : {}),
      ...(want(d) === 'on' ? { state: 'on' } : {}),
    })));
  },

  // Repeats a week every N weeks, until a date or until it's stopped. Labels that only inherit the
  // week get a copy of what it shows first, so the pattern exists.
  setWeekRecurring: async (
    weekStart: string,
    recurrenceWeeks: number,
    repeatUntil: string | null,
    inherited: DeviceWeekSchedule[],
  ): Promise<void> => {
    await api.pasteWeekSchedule(weekStart, inherited, weekStart);
    const { error } = await supabase
      .from('device_week_schedules')
      .update({ is_recurring: true, recurrence_weeks: recurrenceWeeks, repeat_until: repeatUntil, source_type: 'recurring' })
      .eq('week_start', weekStart)
      .eq('is_default', false);
    if (error) throw new Error(error.message);
  },

  // Ends the given repeats from a week on. Earlier weeks stay as they were. One that never got to
  // repeat (stopped in its first week, or before its first repeat) is just that week's schedule.
  stopRepeats: async (fromWeekStart: string, repeats: DeviceWeekSchedule[]): Promise<void> => {
    const never = repeats.filter(s => addDays(s.weekStart!, s.recurrenceWeeks! * 7) >= fromWeekStart);
    const ran = repeats.filter(s => !never.includes(s));
    const update = async (rows: DeviceWeekSchedule[], values: Record<string, unknown>) => {
      if (rows.length === 0) return;
      const { error } = await supabase.from('device_week_schedules').update(values).in('id', rows.map(s => s.id));
      if (error) throw new Error(error.message);
    };
    await update(never, { is_recurring: false, recurrence_weeks: null, repeat_until: null });
    await update(ran, { repeat_until: addDays(fromWeekStart, -1) });
  },

  // "Empty week": creates explicit override rows with no items so the week
  // shows empty instead of inheriting the default.
  emptyWeekSchedule: async (weekStart: string, deviceIds: string[]): Promise<boolean> => {
    for (const deviceId of deviceIds) {
      const rowId = await ensureScheduleRow(deviceId, { isDefault: false, weekStart });
      if (!rowId) throw new Error("Couldn't save this week's schedule");
      await replaceScheduleItems(rowId, []);
      await replaceEntries(rowId, []);
    }
    return true;
  },

  // Removes a week's own schedules, on one label or all of them, so the week shows its repeating
  // week or the Core Menu again.
  resetWeek: async (weekStart: string, deviceId?: string): Promise<void> => {
    let query = supabase
      .from('device_week_schedules')
      .select('id')
      .eq('week_start', weekStart)
      .eq('is_default', false);
    if (deviceId) query = query.eq('device_id', deviceId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((s: { id: string }) => s.id);
    if (ids.length === 0) return;
    // Its products and stations go with it
    const { error: failed } = await supabase.from('device_week_schedules').delete().in('id', ids);
    if (failed) throw new Error(failed.message);
  },
};
