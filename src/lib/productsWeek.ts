import { MenuItem } from '../types';
import { isCustomItem } from './labelDisplay';
import { itemStations, productDayparts } from './stations';
import { localDate, menuDaysInWeek, sortDayparts } from './weekSchedule';

// Products is scoped to one week (This week / Next week, docs/PRODUCT_DATA_DELIVERY.md §10.1).
// A product belongs to the week when its source serves it that week, a label uses it that week,
// or it's a custom product (no source days, so it's always offered).

export const servedInWeek = (item: MenuItem, weekOffset: number) =>
  menuDaysInWeek(item, weekOffset).length > 0;

export function inProductsWeek(item: MenuItem, weekOffset: number, labelDays?: Set<number>): boolean {
  return isCustomItem(item) || servedInWeek(item, weekOffset) || (labelDays?.size ?? 0) > 0;
}

// On a label on a day the source isn't serving it that day (spec §4.3 `missing`). With `days`,
// only those days count (the Day filter, or today); otherwise any day of the week.
export function onLabelsNotServed(
  item: MenuItem,
  weekOffset: number,
  labelDays?: Set<number>,
  days?: number[],
): boolean {
  if (isCustomItem(item) || !labelDays?.size) return false;
  const served = new Set(menuDaysInWeek(item, weekOffset));
  return (days ?? [...labelDays]).some(d => labelDays.has(d) && !served.has(d));
}

// ---- Retention (menu platform spec §10.5, D67) ------------------------------------------------
// Source products: Not on the menu 28 days after the source last served them, archived after
// 90, deleted 366 days after archiving. Never while on a label. Custom and retail products go by
// use instead (not tracked here yet). Archiving itself isn't built yet (design doc §13 step 4).
export const OFF_MENU_DAYS = 28;
export const ARCHIVE_DAYS = 90;
export const PURGE_DAYS = 366;
// "Archives soon" looks this far ahead
const SOON_DAYS = 14;

const addDays = (date: string, days: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return localDate(d);
};

// Not served for OFF_MENU_DAYS or more, and not on a label this week
export function isOffMenu(item: MenuItem, today: string, labelDays?: Set<number>): boolean {
  if (isCustomItem(item) || !item.lastSeen || (labelDays?.size ?? 0) > 0) return false;
  return item.lastSeen <= addDays(today, -OFF_MENU_DAYS);
}

export const archiveDate = (item: MenuItem) => (item.lastSeen ? addDays(item.lastSeen, ARCHIVE_DAYS) : null);

// Not on the menu and archived within the next SOON_DAYS ("Archiving soon")
export function isArchivingSoon(item: MenuItem, today: string, labelDays?: Set<number>): boolean {
  if (!isOffMenu(item, today, labelDays)) return false;
  const on = archiveDate(item);
  return !!on && on <= addDays(today, SOON_DAYS);
}

export interface RetentionSummary {
  offMenu: number;
  // Off-menu products reaching ARCHIVE_DAYS in the next SOON_DAYS
  archiveSoon: number;
}

export function retentionSummary(
  items: MenuItem[],
  labelDaysByMrn?: Map<string, Set<number>>,
  today = localDate(new Date()),
): RetentionSummary {
  let offMenu = 0;
  let archiveSoon = 0;
  for (const item of items) {
    const labelDays = labelDaysByMrn?.get(item.mrn);
    if (!isOffMenu(item, today, labelDays)) continue;
    offMenu++;
    if (isArchivingSoon(item, today, labelDays)) archiveSoon++;
  }
  return { offMenu, archiveSoon };
}

// ---- The summary Products opens on ------------------------------------------------------------

export interface CountOption {
  name: string;
  count: number;
}

export interface WeekSummary {
  total: number;
  dayparts: CountOption[];   // serving order
  stations: CountOption[];   // most products first
  onLabels: number;
  unused: number;
  // On labels on a day the source isn't serving it: today (this week) or any day (another week)
  notServed: number;
}

// Counts for the Products summary, from the week's products. Daypart and station names are the
// same values the Filters panel uses, so a chip can apply its filter as is.
export function weekSummary(
  items: MenuItem[],
  weekOffset: number,
  labelDaysByMrn?: Map<string, Set<number>>,
  notServedDays?: number[],
): WeekSummary {
  const dayparts = new Map<string, number>();
  const stations = new Map<string, number>();
  let onLabels = 0;
  let notServed = 0;
  for (const item of items) {
    const labelDays = labelDaysByMrn?.get(item.mrn);
    if ((labelDays?.size ?? 0) > 0) onLabels++;
    if (onLabelsNotServed(item, weekOffset, labelDays, notServedDays)) notServed++;
    for (const d of new Set(productDayparts(item))) dayparts.set(d, (dayparts.get(d) ?? 0) + 1);
    if (!isCustomItem(item)) {
      for (const s of new Set(itemStations(item).filter(Boolean))) stations.set(s, (stations.get(s) ?? 0) + 1);
    }
  }
  return {
    total: items.length,
    dayparts: sortDayparts(dayparts.keys()).map(name => ({ name, count: dayparts.get(name)! })),
    stations: [...stations]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    onLabels,
    unused: items.length - onLabels,
    notServed,
  };
}
