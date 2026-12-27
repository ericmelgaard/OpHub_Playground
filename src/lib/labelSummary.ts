import { Device, DevicePage, DeviceWeekSchedule, MenuItem } from '../types';
import { onPageAs } from './variants';
import { ShownOnDay, WEEK_DAYS } from './scheduleCoverage';
import type { SubstituteOf } from './substitutions';
import { addDays, dayIndexInWeek } from './weekSchedule';

// What one page (daypart) of a label shows on the picked day, worked out from the week's
// schedule rows with the label page's rule (shownOnDay), so Off / On per day, items that follow
// another daypart and week overrides all count. The grid card summarizes every daypart with
// this instead of drawing the label, which can't be previewed reliably for advanced schedules.
export interface PageSummary {
  page: DevicePage;
  // Items showing, in page order (an item on Every day must show on all 7 days)
  items: { mrn: string; name: string; price: string; item?: MenuItem }[];
  // How many fit on the page (the rest wait)
  shown: number;
  capacity: number;
  // The picked day is one the site is closed (Site settings → Business days)
  closed: boolean;
}

export function summarizePages(
  device: Device,
  schedule: DeviceWeekSchedule | undefined,
  day: number | 'every-day',
  openDays: number[],
  shownOnDay?: ShownOnDay,
  // The product behind a scheduled item, so the label's own name (display name, variant) shows
  productOf?: (mrn: string) => MenuItem | undefined,
  // What replaces it on the picked day; the Core Menu has no dates, so none there
  substituteOf?: SubstituteOf,
): PageSummary[] {
  const date = schedule?.weekStart && day !== 'every-day' ? addDays(schedule.weekStart, dayIndexInWeek(day)) : null;
  return device.pages.map(page => {
    const byMrn = new Map(page.assignedItems.map(i => [i.mrn, i]));
    const product = (mrn: string) => productOf?.(mrn) ?? byMrn.get(mrn);
    let items: PageSummary['items'];
    if (!schedule) {
      // No schedule loaded for this label: what's assigned to the page
      items = page.assignedItems.map(i => ({ mrn: i.mrn, name: i.name, price: i.price, item: i }));
    } else {
      const rows = (schedule.items ?? [])
        .filter(r => r.daypart === page.daypart)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const showsOn = (mrn: string, d: number) =>
        rows.some(r => r.menuItemMrn === mrn && r.dayOfWeek === d) &&
        (!shownOnDay || shownOnDay(schedule, page.daypart, mrn, d));
      const seen = new Set<string>();
      items = [];
      for (const r of rows) {
        if (seen.has(r.menuItemMrn)) continue;
        seen.add(r.menuItemMrn);
        const shows = day === 'every-day'
          ? WEEK_DAYS.every(d => showsOn(r.menuItemMrn, d))
          : showsOn(r.menuItemMrn, day);
        const item = product(r.menuItemMrn);
        const substitute = shows && date ? substituteOf?.({ deviceId: device.id, daypart: page.daypart, mrn: r.menuItemMrn, date }) : undefined;
        if (substitute) {
          items.push({ mrn: r.menuItemMrn, name: substitute.name, price: substitute.price, item: substitute });
        } else if (shows) {
          // As it is on this page: its station's or section's name and price
          items.push({ mrn: r.menuItemMrn, name: r.menuItemName, price: r.menuItemPrice, item: item && onPageAs(item, page.daypart, r.variant) });
        }
      }
    }
    const capacity = page.displayCapacity;
    return {
      page,
      items,
      shown: Math.min(items.length, capacity),
      capacity,
      closed: day !== 'every-day' && !openDays.includes(day),
    };
  });
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

// Whether the page's hours hold this moment; hours may run past midnight (20:00 – 02:00)
export function isPageLive(page: DevicePage, now = new Date()): boolean {
  if (!page.schedule) return false;
  const mins = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(page.schedule.startTime);
  const end = toMinutes(page.schedule.endTime);
  return start <= end ? mins >= start && mins < end : mins >= start || mins < end;
}
