import { Device, DeviceWeekSchedule, MenuItem, ProductVariant } from '../types';
import { choiceFor, stationChoices, withAutoFill, type AutoFillContext, type PastChoice } from './autoFill';
import { targetOn } from './availableItems';
import { customOfferedOn, isCustomItem } from './labelDisplay';
import { servesDaypart } from './stations';
import { customAddDaypart, filterKey, findVariant, pickVariant, variantsIn } from './variants';

// Adding one product to several labels at once (Products → Choose a label → Select several).
// Each label is checked against the daypart and days picked in the label picker before anyone
// selects it, so nothing is skipped silently.

export type BatchPlacement = 'end' | 'top' | 'clear';

export type BatchFit =
  // The label has a page for the picked daypart
  | { kind: 'page'; daypart: string; count: number; capacity: number; full: boolean }
  // The label has one page only (of another daypart, like All Day): it goes there
  | { kind: 'only-page'; daypart: string; count: number; capacity: number; full: boolean }
  // Several pages and none for the picked daypart
  | { kind: 'no-page' }
  // The product is already on that page on the days being added
  | { kind: 'already'; daypart: string };

export const canTake = (fit: BatchFit): fit is Extract<BatchFit, { kind: 'page' | 'only-page' }> =>
  fit.kind === 'page' || fit.kind === 'only-page';

// The distinct products on a page (daypart) on any of these days, in page order
export function pageMrns(schedule: DeviceWeekSchedule | undefined, daypart: string, days: number[]): string[] {
  const rows = (schedule?.items ?? [])
    .filter(i => i.daypart === daypart && days.includes(i.dayOfWeek))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  return [...new Set(rows.map(r => r.menuItemMrn))];
}

export function batchFit(
  device: Device,
  schedule: DeviceWeekSchedule | undefined,
  daypart: string,
  mrn: string,
  days: number[],
): BatchFit {
  const page = device.pages.find(p => p.daypart === daypart)
    ?? (device.pages.length === 1 ? device.pages[0] : undefined);
  if (!page) return { kind: 'no-page' };
  const mrns = pageMrns(schedule, page.daypart, days);
  if (mrns.includes(mrn)) return { kind: 'already', daypart: page.daypart };
  const capacity = page.displayCapacity;
  const count = mrns.length;
  return {
    kind: page.daypart === daypart ? 'page' : 'only-page',
    daypart: page.daypart,
    count,
    capacity,
    full: count >= capacity,
  };
}

// The daypart a page takes the product from: the station picked in its sheet, else the one picked in the
// label picker when the product is served then, else as on the label page (a page named by its times
// follows the product's own)
function sourceOn(item: MenuItem, device: Device, pageDaypart: string, picked: string): string {
  if (isCustomItem(item)) return customAddDaypart(item, pageDaypart, picked);
  const variant = item.variant && findVariant(item, item.variant);
  if (variant) return variant.daypart;
  const page = device.pages.find(p => p.daypart === pageDaypart)!;
  if (pageDaypart !== picked && servesDaypart(item, picked)) return picked;
  return targetOn(item, page)?.daypart ?? pageDaypart;
}

const pageOf = (fit: BatchFit | undefined) => (fit && canTake(fit) ? fit.daypart : null);
const keysOf = (item: MenuItem, station: string | null) =>
  new Set(station !== null ? [station] : item.variant?.section !== undefined ? [item.variant.section] : []);

// The stations to pick one from before saving, when a label would otherwise have to ask. One answer
// goes for every label.
export function stationsToAsk(item: MenuItem, labels: Device[], fits: Map<string, BatchFit>, picked: string): { key: string; variant: ProductVariant }[] {
  if (item.variant && item.variant.section === undefined) return [];
  const out = new Map<string, ProductVariant>();
  const sources = new Set(labels.flatMap(d => {
    const page = pageOf(fits.get(d.id));
    return page ? [sourceOn(item, d, page, picked)] : [];
  }));
  for (const source of sources) {
    if (pickVariant(item, source, keysOf(item, null)).kind !== 'choose') continue;
    for (const v of variantsIn(item, source)) if (!out.has(filterKey(v))) out.set(filterKey(v), v);
  }
  return [...out].map(([key, variant]) => ({ key, variant })).sort((a, b) => a.variant.station.localeCompare(b.variant.station));
}

// The product as it goes on one label's page
export function placeOn(item: MenuItem, device: Device, pageDaypart: string, picked: string, station: string | null): MenuItem {
  const source = sourceOn(item, device, pageDaypart, picked);
  if (isCustomItem(item)) {
    const pick = pickVariant(item, source, keysOf(item, station));
    return {
      ...item,
      followsDaypart: pageDaypart !== picked ? picked : item.followsDaypart,
      ...(item.servedAt ? { variant: pick.kind === 'inferred' ? pick.variant : null } : {}),
    };
  }
  const followsDaypart = source !== pageDaypart ? source : undefined;
  if (item.variant) return { ...item, followsDaypart };
  const pick = pickVariant(item, source, keysOf(item, station));
  return { ...item, followsDaypart, variant: pick.kind === 'inferred' ? pick.variant : null };
}

// A custom product added for Every day starts on the days it's offered
export const daysToAdd = (placed: MenuItem, pageDaypart: string, days: number[], everyDay: boolean) =>
  isCustomItem(placed) && everyDay ? days.filter(d => customOfferedOn(placed, d, pageDaypart)) : days;

export interface StationLeftovers {
  // Turns what the page's stations would add again Off
  choices: PastChoice[];
  // Products that stay, by station: one that adds everything leaves nothing off
  stays: { mrn: string; stationName: string }[];
}

// Clear the page first, on a page with Auto Fill: taking its products off isn't enough, as the stations
// would add them again
export function clearStations(shown: DeviceWeekSchedule | undefined, daypart: string, days: number[], week: string, context: AutoFillContext): StationLeftovers {
  const out: StationLeftovers = { choices: [], stays: [] };
  if (!shown?.autoFill?.length) return out;
  const here = (i: { daypart: string; dayOfWeek: number }) => i.daypart === daypart && days.includes(i.dayOfWeek);
  const saved = shown.stored ?? shown;
  const added = withAutoFill({ ...saved, items: (saved.items ?? []).filter(i => !here(i)) }, week, context).items ?? [];
  const again = new Set(added.filter(here).map(i => `${i.dayOfWeek}|${i.menuItemMrn}`));
  const past = context.data.choices.filter(c => c.deviceId === shown.deviceId);
  for (const e of shown.autoFill.filter(here)) {
    const own = stationChoices(past, daypart, e.stationKey);
    context.catalog.serves(daypart, e.sourceDaypart, e.stationKey, e.dayOfWeek, week).forEach((p, n) => {
      if (!again.has(`${e.dayOfWeek}|${p.mrn}`)) return;
      // A sample station (lib/stationSamples.ts) isn't saved, and neither is what's chosen for it
      if (e.sample) return;
      if (!e.usePast) {
        if (!out.stays.some(s => s.mrn === p.mrn)) out.stays.push({ mrn: p.mrn, stationName: e.stationName });
        return;
      }
      out.choices.push({
        deviceId: shown.deviceId, daypart, dayOfWeek: e.dayOfWeek, stationKey: e.stationKey, mrn: p.mrn,
        weekStart: week, shown: false, sortOrder: choiceFor(own, p.mrn, e.dayOfWeek, week)?.sortOrder ?? n,
      });
    });
  }
  return out;
}

// One line on what happens on this label, for its row
export function fitText(fit: BatchFit, daypart: string): string {
  switch (fit.kind) {
    case 'page': return fit.full ? `${daypart} is full · it will wait` : `${daypart} · ${fit.count} of ${fit.capacity}`;
    case 'only-page': return `Its only page, ${fit.daypart}${fit.full ? ' · full, it will wait' : ''}`;
    case 'no-page': return `No ${daypart} page`;
    case 'already': return `Already on ${fit.daypart}`;
  }
}
