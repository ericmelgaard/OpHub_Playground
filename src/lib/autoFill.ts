import type { Device, DeviceScheduleItem, DeviceWeekSchedule, DaySetting, MenuItem } from '../types';
import { customOfferedOn, isBaseOffered, isCustomItem, isOfferedOnDay, WEEK_DAYS, type ItemDayOverrides, type LabelDayOverrides } from './labelDisplay';
import { itemDayparts } from './productValues';
import { inStations } from './stations';
import { customAddDaypart, pickVariant, placedVariantOf, variantDays } from './variants';
import { getWeekStartString } from './weekSchedule';

// Auto Fill on the schedule (ophub_beta docs/auto-fill-schedule.md). A page and day of a schedule can
// hold stations; what each one serves is looked up for the week being shown, and what people chose
// before (past choices) decides which of those go on the label. The products are never saved as
// schedule rows: they're worked out when a week is loaded, by the same rules everywhere.

// One station on one page and day of a schedule
export interface AutoFillEntry {
  scheduleId?: string;
  // The page it's on
  daypart: string;
  dayOfWeek: number;
  stationKey: string;
  stationName: string;
  // The source daypart its products come from (the page's own, or the one browsed)
  sourceDaypart: string;
  // Its place among the page's own products, in their sort order (between two of them)
  sortOrder: number;
  usePast: boolean;
  // Made up for the demo (src/lib/stationSamples.ts): the sample's own key. Never saved
  sample?: string;
}

// What someone chose for a product on a label, page, station and day; it counts from its week on
export interface PastChoice {
  deviceId: string;
  daypart: string;
  dayOfWeek: number;
  stationKey: string;
  mrn: string;
  weekStart: string;
  shown: boolean;
  sortOrder: number;
}

export interface AutoFillData {
  // False until the auto_fill script has run: the button then adds products one by one, as before
  ready: boolean;
  entries: AutoFillEntry[];
  choices: PastChoice[];
}
export const NO_AUTO_FILL: AutoFillData = { ready: false, entries: [], choices: [] };

// The week whose menu and choices the Core Menu shows
export const autoFillWeek = (weekStart: string | null | undefined) => weekStart ?? getWeekStartString(0);

// ---- What a station serves ------------------------------------------------------------------------

export interface MenuCatalog {
  // Products a station serves on a day of a week, as they'd be on that page (station and daypart set)
  serves: (pageDaypart: string, sourceDaypart: string, stationKey: string, day: number, week: string) => MenuItem[];
  // Whether the product belongs to that station and daypart, on any day
  atStation: (item: MenuItem, pageDaypart: string, sourceDaypart: string, stationKey: string) => boolean;
}

// The product as adding it from that station would put it on the page. Null when it isn't served there,
// or when adding it asks something first (served there twice).
function placeAt(item: MenuItem, pageDaypart: string, source: string, stationKey: string): MenuItem | null {
  const keys = new Set([stationKey]);
  if (item.isActive === false || !inStations(item, keys, source)) return null;
  const custom = isCustomItem(item);
  const dayparts = itemDayparts(item);
  if (custom ? dayparts.length > 0 && !dayparts.includes(source)
    : (source === 'All Day' || source === 'Custom') && !dayparts.includes(source)) return null;
  const pick = pickVariant(item, custom ? customAddDaypart(item, pageDaypart, source === pageDaypart ? undefined : source) : source, keys);
  if (pick.kind === 'choose') return null;
  const placed = pick.kind === 'inferred' ? { ...item, variant: pick.variant } : item;
  return !custom && source !== pageDaypart ? { ...placed, followsDaypart: source } : placed;
}

const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay();
const weekOf = (date: string) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function menuCatalog(products: MenuItem[]): MenuCatalog {
  // Weeks the source's menu is loaded for. In another week, the weekdays it's usually served are used
  const loadedWeeks = new Set(products.flatMap(p => p.dates ?? []).map(weekOf));
  const offered = (placed: MenuItem, source: string, day: number, week: string): boolean => {
    if (isCustomItem(placed)) return customOfferedOn(placed, day, source);
    if (placed.menuEnded) return false;
    if (!loadedWeeks.has(week)) return isBaseOffered({ ...placed, followsDaypart: source }, source, day);
    const variant = placedVariantOf(placed);
    if (variant) return variantDays(variant, week).includes(day);
    return (placed.dates ?? []).some(d => weekOf(d) === week && weekday(d) === day);
  };
  const placedAt = new Map<string, MenuItem[]>();
  const listed = new Map<string, MenuItem[]>();
  return {
    serves(pageDaypart, source, stationKey, day, week) {
      const key = `${pageDaypart}|${source}|${stationKey}`;
      const dayKey = `${key}|${day}|${week}`;
      let out = listed.get(dayKey);
      if (!out) {
        let placed = placedAt.get(key);
        if (!placed) {
          placed = products.map(p => placeAt(p, pageDaypart, source, stationKey)).filter((p): p is MenuItem => !!p)
            .sort((a, b) => a.name.localeCompare(b.name));
          placedAt.set(key, placed);
        }
        out = placed.filter(p => offered(p, source, day, week));
        listed.set(dayKey, out);
      }
      return out;
    },
    atStation: (item, pageDaypart, source, stationKey) => !!placeAt(item, pageDaypart, source, stationKey),
  };
}

// ---- Which choice counts --------------------------------------------------------------------------

export interface FilledProduct {
  item: MenuItem;
  // Chosen in an earlier week, or on another day (that day's number)
  lastTime?: true;
  fromDay?: number;
}
export interface FilledDay {
  shown: FilledProduct[];
  off: FilledProduct[];
  // Never chosen: waits for a person
  fresh: FilledProduct[];
}

export const stationChoices = (choices: PastChoice[], daypart: string, stationKey: string) =>
  choices.filter(c => c.daypart === daypart && c.stationKey === stationKey);

// The product's latest choice for that day, else on another day, up to the week shown. A choice made
// for a later week never changes an earlier one.
export function choiceFor(choices: PastChoice[], mrn: string, day: number, week: string): PastChoice | undefined {
  let same: PastChoice | undefined;
  let other: PastChoice | undefined;
  for (const c of choices) {
    if (c.mrn !== mrn || c.weekStart > week) continue;
    if (c.dayOfWeek === day) { if (!same || c.weekStart > same.weekStart) same = c; }
    else if (!other || c.weekStart > other.weekStart || (c.weekStart === other.weekStart && c.dayOfWeek < other.dayOfWeek)) other = c;
  }
  return same ?? other;
}

// `choices` are the ones for that page and station
export function fillDay(served: MenuItem[], choices: PastChoice[], day: number, week: string, usePast: boolean): FilledDay {
  const out: FilledDay = { shown: [], off: [], fresh: [] };
  const place = new Map<FilledProduct, number>();
  for (const item of served) {
    const choice = choiceFor(choices, item.mrn, day, week);
    const product: FilledProduct = { item };
    place.set(product, choice?.sortOrder ?? Number.MAX_SAFE_INTEGER);
    if (choice && usePast) {
      if (choice.dayOfWeek !== day) product.fromDay = choice.dayOfWeek;
      if (choice.dayOfWeek !== day || choice.weekStart < week) product.lastTime = true;
    }
    if (!usePast || choice?.shown) out.shown.push(product);
    else (choice ? out.off : out.fresh).push(product);
  }
  // `served` is by name, so products with no place of their own stay in that order, last
  out.shown.sort((a, b) => place.get(a)! - place.get(b)!);
  return out;
}

const byPlace = (a: AutoFillEntry, b: AutoFillEntry) => a.sortOrder - b.sortOrder || a.stationKey.localeCompare(b.stationKey);

// ---- A whole schedule -----------------------------------------------------------------------------

// What a page shows each day: no row that day = Off, 'on' = On, 'auto' = Auto (nothing stored)
export function daySettingsFromRows(items: DeviceScheduleItem[]): DaySetting[] {
  const groups = new Map<string, DeviceScheduleItem[]>();
  for (const i of items) {
    const key = `${i.daypart}|${i.menuItemMrn}`;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  const out: DaySetting[] = [];
  for (const rows of groups.values()) {
    const { daypart, menuItemMrn } = rows[0];
    for (const d of WEEK_DAYS) {
      const row = rows.find(r => r.dayOfWeek === d);
      if (!row || row.state === 'hidden') out.push({ daypart, menuItemMrn, dayOfWeek: d, state: 'off' });
      else if (row.state === 'on') out.push({ daypart, menuItemMrn, dayOfWeek: d, state: 'on' });
    }
  }
  return out;
}

export interface AutoFillContext {
  data: AutoFillData;
  catalog: MenuCatalog;
}

// The schedule with what its stations add that week, so labels, counts, gaps and Products all see the
// same list. `stored` keeps it as saved, for copying. A product someone added that day stays theirs.
export function withAutoFill(schedule: DeviceWeekSchedule, week: string, { data, catalog }: AutoFillContext): DeviceWeekSchedule {
  const entries = data.entries.filter(e => e.scheduleId === schedule.id).sort(byPlace);
  if (entries.length === 0) return schedule;
  const choices = data.choices.filter(c => c.deviceId === schedule.deviceId);
  const items = [...(schedule.items ?? [])];
  const taken = new Map(items.map((i, at) => [`${i.daypart}|${i.dayOfWeek}|${i.menuItemMrn}`, at]));
  const toChoose: { daypart: string; dayOfWeek: number; mrn: string }[] = [];
  for (const e of entries) {
    const served = catalog.serves(e.daypart, e.sourceDaypart, e.stationKey, e.dayOfWeek, week);
    const past = stationChoices(choices, e.daypart, e.stationKey);
    const day = fillDay(served, past, e.dayOfWeek, week, e.usePast);
    const free = (p: FilledProduct) => !taken.has(`${e.daypart}|${e.dayOfWeek}|${p.item.mrn}`);
    day.fresh.filter(free).forEach(p => toChoose.push({ daypart: e.daypart, dayOfWeek: e.dayOfWeek, mrn: p.item.mrn }));
    day.shown.forEach((p, n) => {
      const key = `${e.daypart}|${e.dayOfWeek}|${p.item.mrn}`;
      const own = taken.get(key);
      if (own !== undefined) {
        // Turned On there: it keeps its place in the station
        if (items[own].scheduleId === schedule.id && !items[own].id.startsWith('auto-') && choiceFor(past, p.item.mrn, e.dayOfWeek, week)?.shown) {
          items[own] = { ...items[own], sortOrder: e.sortOrder + n / 1e6 };
        }
        return;
      }
      taken.set(key, items.length);
      items.push({
        id: `auto-${schedule.id}-${e.daypart}-${e.dayOfWeek}-${p.item.mrn}`,
        scheduleId: schedule.id,
        daypart: e.daypart,
        dayOfWeek: e.dayOfWeek,
        menuItemMrn: p.item.mrn,
        menuItemName: p.item.name,
        menuItemPrice: p.item.price,
        sortOrder: e.sortOrder + n / 1e6,
        createdAt: '',
        followsDaypart: p.item.followsDaypart ?? null,
        variant: p.item.variant ?? null,
        state: autoState(p.item, e.daypart, e.dayOfWeek),
      });
    });
  }
  return { ...schedule, stored: schedule, autoFill: entries, toChoose, items, daySettings: daySettingsFromRows(items) };
}

// Auto when the label page's own rule shows it that day, else On, so it always shows
const autoState = (item: MenuItem, daypart: string, day: number): 'auto' | 'on' =>
  !isCustomItem(item) && isBaseOffered(item, daypart, day) ? 'auto' : 'on';

// How many products wait for someone to choose, on a day (or any day) and page (or any page)
export function toChooseCount(schedule: DeviceWeekSchedule | undefined, day: number | 'every-day', daypart?: string): number {
  return new Set((schedule?.toChoose ?? [])
    .filter(c => (day === 'every-day' || c.dayOfWeek === day) && (!daypart || c.daypart === daypart))
    .map(c => `${c.daypart}|${c.mrn}`)).size;
}

// ---- The label page's working copy ----------------------------------------------------------------

// On the label page an entry's place is counted in the page's own products above it, since those move
// about before anything is saved. `rank` orders entries in the same place.
export interface PageEntry extends Omit<AutoFillEntry, 'sortOrder' | 'scheduleId'> {
  place: number;
  rank: number;
}

export interface AutoFillDraft {
  entries: PageEntry[];
  // Not saved yet; they win over the saved ones
  choices: PastChoice[];
  // Pages' stations whose past choices are being cleared ("Lunch|pizza")
  cleared: string[];
}

export const NO_DRAFT: AutoFillDraft = { entries: [], choices: [], cleared: [] };

export function pageEntries(schedule: DeviceWeekSchedule | undefined): PageEntry[] {
  const own = schedule?.stored ?? schedule;
  return [...(schedule?.autoFill ?? [])].sort(byPlace).map((e, rank) => ({
    daypart: e.daypart,
    dayOfWeek: e.dayOfWeek,
    stationKey: e.stationKey,
    stationName: e.stationName,
    sourceDaypart: e.sourceDaypart,
    usePast: e.usePast,
    ...(e.sample ? { sample: e.sample } : {}),
    place: new Set((own?.items ?? []).filter(i => i.daypart === e.daypart && i.sortOrder < e.sortOrder).map(i => i.menuItemMrn)).size,
    rank,
  }));
}

const choiceId = (c: PastChoice) => [c.daypart, c.dayOfWeek, c.stationKey, c.mrn, c.weekStart].join('|');

// The label's saved choices with the ones waiting to be saved over them
export function draftChoices(saved: PastChoice[], draft: Pick<AutoFillDraft, 'choices' | 'cleared'>): PastChoice[] {
  const pending = new Set(draft.choices.map(choiceId));
  return [
    ...saved.filter(c => !pending.has(choiceId(c)) && !draft.cleared.includes(`${c.daypart}|${c.stationKey}`)),
    ...draft.choices,
  ];
}

// A station on a page as the label page shows it: each product on the days it's on, left off or new
export interface StationOnPage {
  pageId: string;
  key: string;
  name: string;
  sourceDaypart: string;
  days: number[];
  usePast: boolean;
  shown: FilledProduct[];
  off: FilledProduct[];
  fresh: FilledProduct[];
}

export interface FilledLabel {
  device: Device;
  toggles: LabelDayOverrides;
  stations: StationOnPage[];
  // Which station puts a product on a page that day; undefined when a person did, or nothing does
  stationOf: (pageId: string, itemId: number, day: number) => string | undefined;
  // The station it's listed with: the same, and one turned On there, which keeps its place
  groupOf: (pageId: string, itemId: number, day: number) => string | undefined;
}

// On the page that day because someone put it there
export const ownOnDay = (device: Device, toggles: LabelDayOverrides, pageId: string, itemId: number, day: number) =>
  !!device.pages.find(p => p.id === pageId)?.assignedItems.some(i => i.id === itemId)
  && toggles[pageId]?.[itemId]?.[day] !== 'off';

// The label with what its stations add, for the day (or every day) being edited
export function fillLabel(
  device: Device,
  toggles: LabelDayOverrides,
  entries: PageEntry[],
  choices: PastChoice[],
  week: string,
  day: number | 'every-day',
  catalog: MenuCatalog,
): FilledLabel {
  if (entries.length === 0) return { device, toggles, stations: [], stationOf: () => undefined, groupOf: () => undefined };
  const filledBy = new Map<string, string>();
  const turnedOn = new Map<string, string>();
  const stations: StationOnPage[] = [];
  const outToggles: LabelDayOverrides = { ...toggles };

  const pages = device.pages.map(page => {
    // The day being edited first, so its order wins where days differ
    const here = entries.filter(e => e.daypart === page.daypart)
      .sort((a, b) => Number(b.dayOfWeek === day) - Number(a.dayOfWeek === day) || a.place - b.place || a.rank - b.rank || a.dayOfWeek - b.dayOfWeek);
    if (here.length === 0) return page;
    const own = new Map(page.assignedItems.map(i => [i.id, i]));
    const added = new Map<number, MenuItem>();
    const autoDays = new Map<number, Map<number, MenuItem>>();
    interface Station { entry: PageEntry; days: number[]; filled: Map<number, FilledDay>; ids: number[] }
    const byStation = new Map<string, Station>();
    for (const e of here) {
      const past = stationChoices(choices, e.daypart, e.stationKey);
      const isOwn = (p: FilledProduct) => ownOnDay(device, toggles, page.id, p.item.id, e.dayOfWeek);
      const all = fillDay(catalog.serves(e.daypart, e.sourceDaypart, e.stationKey, e.dayOfWeek, week), past, e.dayOfWeek, week, e.usePast);
      const listed = all.shown.filter(p => !filledBy.has(`${page.id}|${p.item.id}|${e.dayOfWeek}`));
      const filled: FilledDay = {
        shown: listed.filter(p => !isOwn(p)), off: all.off.filter(p => !isOwn(p)), fresh: all.fresh.filter(p => !isOwn(p)),
      };
      const station: Station = byStation.get(e.stationKey) ?? { entry: e, days: [], filled: new Map(), ids: [] };
      station.days.push(e.dayOfWeek);
      station.filled.set(e.dayOfWeek, filled);
      byStation.set(e.stationKey, station);
      for (const p of listed) {
        const { item } = p;
        if (isOwn(p)) {
          if (!choiceFor(past, item.mrn, e.dayOfWeek, week)?.shown) continue;
          turnedOn.set(`${page.id}|${item.id}|${e.dayOfWeek}`, e.stationKey);
          if (!station.ids.includes(item.id)) station.ids.push(item.id);
          continue;
        }
        filledBy.set(`${page.id}|${item.id}|${e.dayOfWeek}`, e.stationKey);
        const days = autoDays.get(item.id) ?? new Map<number, MenuItem>();
        days.set(e.dayOfWeek, item);
        autoDays.set(item.id, days);
        if (!own.has(item.id) && !added.has(item.id)) added.set(item.id, item);
        if (!station.ids.includes(item.id)) station.ids.push(item.id);
      }
    }

    const pageToggles = { ...(toggles[page.id] ?? {}) };
    for (const [id, days] of autoDays) {
      const item = own.get(id) ?? added.get(id)!;
      const overrides: ItemDayOverrides = own.has(id) ? { ...(pageToggles[id] ?? {}) } : {};
      for (const d of WEEK_DAYS) {
        if (days.has(d)) {
          delete overrides[d];
          if (!isOfferedOnDay(item, page.daypart, d)) overrides[d] = 'on';
        } else if (!own.has(id)) overrides[d] = 'off';
      }
      pageToggles[id] = overrides;
    }
    outToggles[page.id] = pageToggles;

    // The page's order: its own products, with each station's together at its place
    const order: number[] = [];
    const push = (id: number) => { if (!order.includes(id)) order.push(id); };
    const placed = [...byStation.values()].sort((a, b) => a.entry.place - b.entry.place || a.entry.rank - b.entry.rank);
    const ownOrder = page.itemOrder;
    // A product of the person's own on other days goes with the station on a day the station adds it
    const withStation = new Set<number>(day === 'every-day' ? [] : [...autoDays].filter(([, days]) => days.has(day)).map(([id]) => id));
    for (const id of own.keys()) {
      if ((day === 'every-day' ? WEEK_DAYS : [day]).some(d => turnedOn.has(`${page.id}|${id}|${d}`))) withStation.add(id);
    }
    for (let i = 0; i <= ownOrder.length; i++) {
      for (const s of placed) {
        if (Math.min(s.entry.place, ownOrder.length) !== i) continue;
        s.ids.filter(id => !own.has(id) || withStation.has(id)).forEach(push);
      }
      if (i < ownOrder.length && !withStation.has(ownOrder[i])) push(ownOrder[i]);
    }

    for (const s of placed) {
      const inView = day === 'every-day' ? s.days : s.days.filter(d => d === day);
      if (inView.length === 0) continue;
      const groups: FilledDay = { shown: [], off: [], fresh: [] };
      const seen = new Set<number>();
      // Every day: on the label any day, else new any day, else left off
      for (const kind of ['shown', 'fresh', 'off'] as const) {
        for (const d of inView) {
          for (const p of s.filled.get(d)![kind]) {
            if (!seen.has(p.item.id)) { seen.add(p.item.id); groups[kind].push(p); }
          }
        }
      }
      stations.push({
        pageId: page.id, key: s.entry.stationKey, name: s.entry.stationName, sourceDaypart: s.entry.sourceDaypart,
        days: [...inView].sort(), usePast: s.entry.usePast, ...groups,
      });
    }
    return { ...page, assignedItems: [...page.assignedItems, ...added.values()], itemOrder: order };
  });

  return {
    device: { ...device, pages },
    toggles: outToggles,
    stations,
    stationOf: (pageId, itemId, d) => filledBy.get(`${pageId}|${itemId}|${d}`),
    groupOf: (pageId, itemId, d) => filledBy.get(`${pageId}|${itemId}|${d}`) ?? turnedOn.get(`${pageId}|${itemId}|${d}`),
  };
}
