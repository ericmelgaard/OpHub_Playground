import { useSyncExternalStore } from 'react';
import type { DeviceWeekSchedule, MenuItem } from '../types';
import { ARCHIVE_DAYS, PURGE_DAYS, shortDay } from './archiveDays';
import { showSaveNotice } from './pendingChanges';
import { addDays, dayIndexInWeek, getWeekStartString, localDate } from './weekSchedule';

// Archiving (menu platform spec §10.5, D67, D161–D167). A source product whose last menu ended, and
// that isn't in use, is Archiving soon for 7 days, then archived, then deleted 30 days later (366 if it
// has edits). Using it or a new menu stops that; Keep longer starts the 7 days again. Custom products
// waiting for approval follow the same 7 days; approval is Studio's, so it isn't shown here.
//
// The menu's end isn't in the stored data, so the products are samples (applyDemoRetention) and what's
// done here (Keep longer, Archive now, Restore) lasts until a refresh of the page.
export { ARCHIVE_DAYS, PURGE_DAYS, shortDay };
export const PURGE_DAYS_EDITED = 366;

type Choice = { kept: string } | { archived: string };
let choices: ReadonlyMap<string, Choice> = new Map();
const listeners = new Set<() => void>();
function choose(items: MenuItem[], choice: Choice) {
  choices = new Map([...choices, ...items.map(i => [i.mrn, choice] as const)]);
  listeners.forEach(l => l());
}
export const useRetentionChoices = () => useSyncExternalStore(
  l => { listeners.add(l); return () => { listeners.delete(l); }; },
  () => choices,
);

const today = () => localDate(new Date());
const named = (items: MenuItem[]) => (items.length === 1 ? items[0].name.trim() : `${items.length} products`);

// The day a product kept today would be archived
export const keptUntil = () => addDays(today(), ARCHIVE_DAYS);

export function keepLonger(items: MenuItem[]) {
  choose(items, { kept: today() });
  showSaveNotice(`Kept ${named(items)} until ${shortDay(keptUntil())}`);
}

export function archiveNow(items: MenuItem[]) {
  choose(items, { archived: today() });
  showSaveNotice(`Archived ${named(items)}`);
}

// Back with 7 new days, as if it was kept today
export function restoreProducts(items: MenuItem[]) {
  choose(items, { kept: today() });
  showSaveNotice(`Restored ${named(items)}. Archives ${shortDay(keptUntil())} unless ${items.length === 1 ? "it's" : "they're"} used`);
}

// Changed here: its own values, what labels show, or a station's values. Archived ones are kept longer
export const hasEdits = (item: MenuItem) =>
  (item.localFields?.length ?? 0) > 0 || !!item.displayName?.trim()
  || !!item.variants?.some(v => Object.keys(v.local ?? {}).length > 0);

// Products in use (D160): in the Core Menu, a repeating week, or a week from today on
export function productsInUse(schedules: DeviceWeekSchedule[]): Set<string> {
  const thisWeek = getWeekStartString(0);
  const from = dayIndexInWeek(new Date().getDay());
  const used = new Set<string>();
  for (const s of schedules) {
    const dated = !s.isDefault && !s.isRecurring;
    if (dated && (s.weekStart ?? '') < thisWeek) continue;
    const now = dated && s.weekStart === thisWeek;
    for (const i of s.items ?? []) {
      if (!now || dayIndexInWeek(i.dayOfWeek) >= from) used.add(i.menuItemMrn);
    }
  }
  return used;
}

// The products as the site has them, and the archived ones apart. Ones archiving soon carry their day
// (archiveOn), archived ones the day and who did it. inUse: null until it's known; nothing goes before that.
export function withRetention(items: MenuItem[], made: ReadonlyMap<string, Choice>, inUse: Set<string> | null) {
  const active: MenuItem[] = [];
  const archived: MenuItem[] = [];
  for (const item of items) {
    const choice = made.get(item.mrn);
    if (choice && 'archived' in choice) {
      archived.push({ ...item, archivedAt: choice.archived, archivedBy: 'you' });
      continue;
    }
    if (!item.menuEnded || !inUse || inUse.has(item.mrn)) {
      active.push(item);
      continue;
    }
    const archiveOn = addDays(choice ? choice.kept : item.menuEnded, ARCHIVE_DAYS);
    if (archiveOn <= today()) archived.push({ ...item, archivedAt: archiveOn });
    else active.push({ ...item, archiveOn });
  }
  return { active, archived };
}

export const deletesOn = (item: MenuItem) =>
  addDays(item.archivedAt!, hasEdits(item) ? PURGE_DAYS_EDITED : PURGE_DAYS);
