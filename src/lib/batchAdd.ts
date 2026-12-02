import { Device, DeviceWeekSchedule } from '../types';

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

// One line on what happens on this label, for its row
export function fitText(fit: BatchFit, daypart: string): string {
  switch (fit.kind) {
    case 'page': return fit.full ? `${daypart} is full · it will wait` : `${daypart} · ${fit.count} of ${fit.capacity}`;
    case 'only-page': return `Its only page, ${fit.daypart}${fit.full ? ' · full, it will wait' : ''}`;
    case 'no-page': return `No ${daypart} page`;
    case 'already': return `Already on ${fit.daypart}`;
  }
}
