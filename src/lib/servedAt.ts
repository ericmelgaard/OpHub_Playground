import type { MenuItem, ProductVariant } from '../types';
import { STATION } from './fieldNames';
import { productDayparts, stationKey } from './stations';
import { WEEK_ORDER, sortDayparts } from './weekSchedule';

// A custom product's Served at: one per section with its dayparts inside (menu platform spec 2.16,
// D129–D135). Stored in custom_served_at. Labels read it as variants (sectionVariants), so a section
// is picked, named and priced on a label the same way as a source product's meal station.

export type ServedField = 'name' | 'price' | 'description';
export type ServedValues = Partial<Record<ServedField, string>>;

// A removed section or daypart's labels: take the product off them, or keep it there
export type OnLabels = 'remove' | 'keep';

export interface ServedEntry {
  daypart: string;
  // Off = removed; its days and values are kept for when it's ticked again
  on: boolean;
  days: number[];
  // Only what differs from the section (or the product)
  local: ServedValues;
  // Until Save: what happens to the labels using it, picked when it was unticked
  onLabels?: OnLabels;
}

export interface ServedStation {
  // stationKey(name), or '' for Any section
  key: string;
  name: string;
  // The section's own values, for all its dayparts
  local: ServedValues;
  entries: ServedEntry[];
  // Removed: shown until Save, then kept out of sight for when it's added again
  removed?: 'pending' | 'saved';
  // Until Save: what happens to the labels using it (removed), and the key it had before it was
  // changed to another section
  onLabels?: OnLabels;
  was?: string;
}

// People see the site's own word for it (lib/fieldNames.ts). The name of Any section isn't read from
// what's stored, so changing the word changes it everywhere.
const nameOf = (s: ServedStation) => (s.key ? s.name : STATION.any);

export const newStation = (name: string | null, dayparts: string[], on: (d: string) => boolean = () => true, days: number[] = WEEK_ORDER): ServedStation => ({
  key: name ? stationKey(name) : '',
  name: name ?? STATION.any,
  local: {},
  entries: dayparts.map(d => ({ daypart: d, on: on(d), days: [...days], local: {} })),
});

export const activeSections = (sections: ServedStation[]) => sections.filter(s => !s.removed);
export const activeEntries = (sections: ServedStation[]) => activeSections(sections).flatMap(s => s.entries.filter(e => e.on));

// Dayparts a custom product can be offered at: WAND's dayparts plus any the data uses (the source
// may send ones labels don't, like Brunch). All Day isn't a choice: an All Day page takes any product.
const WAND_DAYPARTS = ['Breakfast', 'Lunch', 'Dinner', 'Late Night'];
export function daypartChoices(menuItems: MenuItem[], item?: MenuItem | null): string[] {
  const seen = new Set<string>([...WAND_DAYPARTS, ...(item ? productDayparts(item) : [])]);
  menuItems.forEach(i => productDayparts(i).forEach(p => seen.add(p)));
  seen.delete('All Day');
  return sortDayparts(seen);
}

// The stored sections with any daypart added to the store since: ticked by itself on Any section
// until someone unticks one there, off on the others
export function withDayparts(sections: ServedStation[], dayparts: string[]): ServedStation[] {
  return sections.map(s => {
    const all = !s.key && s.entries.every(e => e.on);
    const missing = dayparts.filter(d => !s.entries.some(e => e.daypart === d));
    if (missing.length === 0) return { ...s, name: nameOf(s) };
    const entries = [...s.entries, ...missing.map(d => ({ daypart: d, on: all, days: [...WEEK_ORDER], local: {} }))];
    const order = sortDayparts(new Set(entries.map(e => e.daypart)));
    return { ...s, name: nameOf(s), entries: order.map(d => entries.find(e => e.daypart === d)!) };
  });
}

// A custom product's sections; one that's never been changed has Any section, on its own dayparts and days
export function customServedAt(menuItems: MenuItem[], item?: MenuItem | null): ServedStation[] {
  const dayparts = daypartChoices(menuItems, item);
  if (item?.servedAt) return withDayparts(item.servedAt, dayparts);
  const own = item ? productDayparts(item) : [];
  return [newStation(null, dayparts, d => own.length === 0 || own.includes(d), item?.offeredOn ?? WEEK_ORDER)];
}

const daysKey = (days: number[]) => [...days].sort().join();

// What's stored; null when it's only Any section with nothing of its own (its dayparts and days are
// kept on the product)
export function sectionsToStore(sections: ServedStation[]): ServedStation[] | null {
  const [only] = sections;
  const plain = sections.length === 1 && !only.key && !only.removed
    && Object.keys(only.local).length === 0
    && only.entries.every(e => Object.keys(e.local).length === 0 && daysKey(e.days) === daysKey(only.entries[0].days));
  return plain ? null : sections.map(({ onLabels: _l, was: _w, ...s }) => ({
    ...s,
    removed: s.removed ? 'saved' as const : undefined,
    entries: s.entries.map(({ onLabels: _e, ...e }) => e),
  }));
}

// The sections as variants, one per section + daypart. Each section also has one for All Day pages,
// with the section's own values, on every day it's offered.
export function sectionVariants(product: { name: string; price: string }, sections: ServedStation[]): ProductVariant[] {
  return activeSections(sections).flatMap(s => {
    const on = s.entries.filter(e => e.on);
    const variant = (daypart: string, offered: number[], local: ServedValues): ProductVariant => ({
      key: `${s.key}|${daypart}`,
      stationId: 0,
      mealPeriodId: 0,
      mealPeriodIds: [],
      section: s.key,
      station: nameOf(s),
      daypart,
      name: product.name,
      price: product.price,
      dates: [],
      offered,
      local,
    });
    return [
      ...on.map(e => variant(e.daypart, e.days, { ...s.local, ...e.local })),
      variant('All Day', WEEK_ORDER.filter(d => on.some(e => e.days.includes(d))), s.local),
    ];
  });
}

// How many places it's served at, for "Served at 3"
export const servedCount = (item: MenuItem): number =>
  item.servedAt ? activeSections(item.servedAt).length : item.variants?.length ?? 0;
