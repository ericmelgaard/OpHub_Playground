import { useEffect, useMemo, useRef, useState } from 'react';
import type { Device, DevicePage, MenuItem } from '../types';
import { customOfferedOn, isBaseOffered, isCustomItem, isOfferedOnDay, WEEK_DAYS, type LabelDayOverrides } from './labelDisplay';
import { itemDayparts } from './productValues';
import { plainText } from './richText';
import { inStations, itemStations, productDayparts, servesDaypart, stationKey, stationOptions } from './stations';
import { choiceHint, findVariant, pickVariant, variantsIn, variantValues } from './variants';
import { sortDayparts } from './weekSchedule';

// Available Items on a label page: one list, with one set of rules, for a single page and for All
// pages (approved 2026-12-28). They differ only in which pages an add goes to.

// The daypart choice "All available dayparts"
export const ANY_DAYPART = '*';
export const ANY_DAYPART_LABEL = 'All available dayparts';

// A page an add goes to, the daypart it takes the product from there, and `follows` when that
// isn't the page's own ("Follows Breakfast")
export interface Target {
  page: DevicePage;
  daypart: string;
  follows?: string;
}

interface TakeFrom {
  browse?: string;
  // Only where the station picked serves it
  stations?: Set<string>;
  // All pages: the dayparts that have a page on this label
  labelDayparts?: Set<string>;
}

// Which daypart a page takes a product from; null when it can't go there.
// 1. One page with a daypart picked: that daypart, always (the daypart picked is the link)
// 2. The page's own daypart, when it serves the product
// 3. Else the product's own: the one picked, else (All pages) one with no page on this label
//    (All Day, Salad Bar), else its first
// On All pages a custom product goes on its own dayparts' pages only (it has no days to follow), or
// on every page when the label has none of them, like one with only half-hour pages.
export function targetOn(item: MenuItem, page: DevicePage, { browse = ANY_DAYPART, stations, labelDayparts }: TakeFrom = {}): Target | null {
  const follow = (daypart: string): Target => ({ page, daypart, follows: daypart === page.daypart ? undefined : daypart });
  if (browse !== ANY_DAYPART && !labelDayparts) return follow(browse);
  const served = (dp: string) => !stations?.size || inStations(item, stations, dp === 'All Day' || dp === 'Custom' ? null : dp);
  if (servesDaypart(item, page.daypart) && served(page.daypart)) return { page, daypart: page.daypart };
  if (labelDayparts && isCustomItem(item) && [...labelDayparts].some(d => servesDaypart(item, d))) return null;
  const own = sortDayparts(itemDayparts(item)).filter(served);
  const from = own.includes(browse) ? browse : own.find(d => labelDayparts && !labelDayparts.has(d)) ?? own[0];
  return from ? follow(from) : null;
}

// The dayparts a station has products in, in serving order
export const stationDayparts = (items: MenuItem[], key: string): string[] =>
  sortDayparts(new Set(items.flatMap(i => itemDayparts(i).filter(d => d !== 'Custom' && inStations(i, new Set([key]), d)))));

// Which daypart Auto Fill takes a station from while all dayparts are listed: the page's own, or the only
// one. Else null: a person picks.
export const autoFillFrom = (pageDaypart: string, dayparts: string[]): string | null =>
  dayparts.includes(pageDaypart) ? pageDaypart : dayparts.length === 1 ? dayparts[0] : null;

export interface AvailableItem {
  item: MenuItem;
  // Offered in scope; otherwise it's under Not available
  offered: boolean;
  // Where adding puts it, or turns the day back on (`held`)
  targets: (Target & { held: boolean })[];
  // Pages it's on but not offered on that day: adding turns the day on there
  waiting: DevicePage[];
}

export function useAvailableItems({ device, page, menuItems, day, toggles, staysOnPage, initialSearch, initialFilters }: {
  device: Device | null;
  // The page being edited; null = All pages
  page: DevicePage | null;
  menuItems: MenuItem[];
  // null = Every day
  day: number | null;
  toggles: LabelDayOverrides;
  // Just turned Off on this page: it stays in the page's list, so it isn't listed here
  staysOnPage: (pageId: string, itemId: number) => boolean;
  initialSearch: string;
  // From a product's sheet: the daypart to start on, and the serving location for that product
  initialFilters?: { mrn: string; station: string; daypart: string; section?: string } | null;
}) {
  const [search, setSearch] = useState(initialSearch);
  // Always opens on all stations: only the person narrows it
  const [stationPicked, setStation] = useState<string | null>(null);
  // null = where the list opens
  const [browsePicked, setBrowse] = useState<string | null>(null);
  const where = page?.daypart ?? null;
  // Opens on the starting daypart (from a product's sheet) once; after that each page starts on its own
  const started = useRef(false);
  useEffect(() => {
    const start = started.current ? undefined : initialFilters?.daypart;
    if (start) started.current = true;
    setBrowse(start && start !== where ? start : null);
  }, [where]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = !page;
  const pages = useMemo(() => {
    if (page) return [page];
    const order = sortDayparts(device?.pages.map(p => p.daypart) ?? []);
    return [...(device?.pages ?? [])].sort((a, b) => order.indexOf(a.daypart) - order.indexOf(b.daypart));
  }, [device, page]);
  const labelDayparts = useMemo(() => (all ? new Set(pages.map(p => p.daypart)) : undefined), [all, pages]);

  // The dayparts to pick from: every one in the product data (the source may use ones labels don't,
  // like Brunch), plus these pages' own while custom products are offered there
  const dayparts = useMemo(() => sortDayparts(new Set([
    ...menuItems.flatMap(productDayparts),
    ...pages.map(p => p.daypart).filter(d => menuItems.some(i => isCustomItem(i) && servesDaypart(i, d))),
  ])), [menuItems, pages]);
  // One page opens on its own daypart when there's one to list; All pages, and a page with nothing
  // of its own, on every daypart
  const browse = browsePicked ?? (where && dayparts.includes(where) ? where : ANY_DAYPART);
  // One daypart picked, or null for all of them
  const daypart = browse === ANY_DAYPART ? null : browse;
  // The station filter rests while the station doesn't serve the daypart picked; it comes back with one it serves
  const station = stationPicked && menuItems.some(i => itemStations(i, daypart).some(n => stationKey(n) === stationPicked))
    ? stationPicked : null;

  // Where the station could be taken from while no daypart is picked
  const stationIn = useMemo(() => (station && !daypart ? stationDayparts(menuItems, station) : []), [menuItems, station, daypart]);

  // What narrows a product's serving location: the Station filter, else the one picked in its sheet
  const stationKeysFor = (item: MenuItem, dp: string, picked = station): Set<string> =>
    picked ? new Set([picked])
      : initialFilters?.mrn === item.mrn && (initialFilters.section !== undefined || initialFilters.daypart === dp)
        ? new Set([initialFilters.section ?? stationKey(initialFilters.station)])
        : new Set();
  // The product as what it is where the filter settles it: that station's days, name and price.
  // The same pick adding makes (pickVariant), so what's listed is what's added.
  const asServed = (item: MenuItem, dp: string, keys: Set<string>): MenuItem => {
    // A custom product is always its section there: Any section's when none is picked
    if (keys.size === 0 && !item.servedAt) return item;
    const pick = pickVariant(item, dp, keys);
    return pick.kind === 'inferred' ? { ...item, variant: pick.variant } : item;
  };

  // The days a product is offered where it would be added. With a daypart picked it's judged by
  // that daypart's days (All Day then means products the source tags All Day, not "any daypart")
  const daysOn = (item: MenuItem, t: Target, b: string, keys: Set<string>, among = WEEK_DAYS): number[] => {
    const dp = b === ANY_DAYPART ? t.daypart : b;
    const as = asServed(item, dp, keys);
    if (isCustomItem(item)) return among.filter(d => customOfferedOn(as, d, dp));
    const follows = b === ANY_DAYPART ? t.follows : b;
    const placed = follows ? { ...as, followsDaypart: follows } : as;
    return among.filter(d => isBaseOffered(placed, b === ANY_DAYPART ? t.page.daypart : b, d));
  };
  const belongs = (item: MenuItem, b: string) => {
    if (b === ANY_DAYPART) return true;
    const own = itemDayparts(item);
    // One with no dayparts goes with any, except All Day and Custom, which the source has to tag
    return own.includes(b) || (own.length === 0 && (isCustomItem(item) || (b !== 'All Day' && b !== 'Custom')));
  };

  const onPageThatDay = (p: DevicePage, id: number) => p.assignedItems.some(i => i.id === id)
    && (day === null || toggles[p.id]?.[id]?.[day] !== 'off' || staysOnPage(p.id, id));

  // `countOnly`: stops once it's known to be offered, without the rest of its pages
  const entryFor = (item: MenuItem, b: string, station: string | null, countOnly = false): AvailableItem | null => {
    const picked = new Set(station ? [station] : []);
    if (station && !inStations(item, picked, b === ANY_DAYPART ? null : b)) return null;
    const waiting: DevicePage[] = [];
    const targets: AvailableItem['targets'] = [];
    let offered = false;
    // Pages taking it from the same daypart have the same days: a store can have thousands of products
    const checked = new Set<string>();
    for (const p of pages) {
      if (offered && countOnly) break;
      const copy = p.assignedItems.find(i => i.id === item.id);
      if (copy && onPageThatDay(p, item.id)) {
        if (day !== null && !isOfferedOnDay(copy, p.daypart, day, toggles[p.id]?.[item.id])) waiting.push(p);
        continue;
      }
      const t = belongs(item, b) ? targetOn(item, p, { browse: b, stations: picked, labelDayparts }) : null;
      if (!t) continue;
      targets.push({ ...t, held: !!copy });
      if (offered || checked.has(t.daypart)) continue;
      checked.add(t.daypart);
      offered = daysOn(item, t, b, stationKeysFor(item, t.daypart, station), day === null ? WEEK_DAYS : [day]).length > 0;
    }
    return targets.length + waiting.length > 0 ? { item, offered, targets, waiting } : null;
  };

  const lists = useMemo(() => {
    const q = search.trim().toLowerCase();
    const found = (i: MenuItem) => !q || i.name.toLowerCase().includes(q) || plainText(i.description).toLowerCase().includes(q);
    const entries = menuItems.map(i => entryFor(i, browse, station)).filter((e): e is AvailableItem => !!e && found(e.item))
      .sort((a, b) => a.item.name.localeCompare(b.item.name));
    // Counts are before the search and the station
    const listed = new Map([ANY_DAYPART, ...dayparts].map(b => [b, menuItems.filter(i => entryFor(i, b, null, true)?.offered)]));
    const here = new Set(listed.get(browse));
    return {
      available: entries.filter(e => e.offered),
      notAvailable: day === null ? [] : entries.filter(e => !e.offered),
      daypartOptions: [ANY_DAYPART, ...dayparts].map(b => ({ value: b, label: b === ANY_DAYPART ? ANY_DAYPART_LABEL : b, count: listed.get(b)!.length })),
      stationOptions: stationOptions(menuItems, i => here.has(i), stationPicked ? [stationPicked] : [], daypart),
      total: here.size,
      // A search that finds more in other dayparts says so ("2 more in Breakfast"); tap to switch
      more: q && daypart
        ? dayparts.filter(b => b !== daypart).map(b => ({ daypart: b, count: listed.get(b)!.filter(found).length })).filter(o => o.count > 0)
        : [],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuItems, pages, day, toggles, staysOnPage, browse, station, stationPicked, search, dayparts, initialFilters]);

  // What a row says: station, price, days, and where it goes
  const describe = ({ item, targets, waiting }: AvailableItem) => {
    const added = targets.filter(t => !t.held);
    const dp = daypart ?? targets[0]?.daypart;
    // The station named is the one adding picks; while a choice comes first, the product's own if it's one of them.
    // The price is that station's
    const pick = dp && !waiting.length ? pickVariant(item, dp, stationKeysFor(item, dp)) : null;
    const options = pick?.kind === 'choose' ? variantsIn(item, dp!) : [];
    const v = pick?.kind === 'inferred' ? findVariant(item, pick.variant)
      : options.find(o => o.station === item.mealStation) ?? options[0];
    const holds = pages.filter(p => p.assignedItems.some(i => i.id === item.id));
    const copy = (p: DevicePage) => p.assignedItems.find(i => i.id === item.id)!;
    const menu = new Set([
      ...(isCustomItem(item) ? [] : holds.flatMap(p => WEEK_DAYS.filter(d => isBaseOffered(copy(p), p.daypart, d)))),
      ...added.flatMap(t => daysOn(item, t, browse, stationKeysFor(item, t.daypart))),
    ]);
    return {
      station: v ? (v.section === '' ? '' : v.station) : item.mealStation,
      price: v ? variantValues(item, v).price.value : item.price,
      // A station question comes first ("2 stations")
      hint: added.map(t => choiceHint(item, t.daypart, stationKeysFor(item, t.daypart))).find(Boolean) ?? null,
      // Said when it isn't already picked in the filter
      follows: isCustomItem(item) || (daypart && !all) ? null : targets.find(t => t.follows)?.follows ?? null,
      menuDays: WEEK_DAYS.filter(d => menu.has(d)),
      // Any page it's on shows the days it's on
      labelDays: holds.length
        ? new Set(WEEK_DAYS.filter(d => holds.some(p => isOfferedOnDay(copy(p), p.daypart, d, toggles[p.id]?.[item.id]))))
        : undefined,
    };
  };

  return {
    ...lists, pages, all, day, search, setSearch, browse, setBrowse, daypart, station, setStation, stationIn,
    stationKeysFor, onPageThatDay, describe,
  };
}

export type AvailableItems = ReturnType<typeof useAvailableItems>;
