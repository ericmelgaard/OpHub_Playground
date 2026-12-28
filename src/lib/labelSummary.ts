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

type PageHours = Pick<DevicePage, 'daypart' | 'schedule'>;
const holds = ({ startTime, endTime }: { startTime: string; endTime: string }, now: Date) => {
  const mins = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  return start <= end ? mins >= start && mins < end : mins >= start || mins < end;
};

// Whether the page's hours hold this moment; hours may run past midnight (20:00 – 02:00)
export const isPageLive = (page: PageHours, now = new Date()): boolean => !!page.schedule && holds(page.schedule, now);

// For pages with no hours of their own
const USUAL_HOURS: Record<string, NonNullable<DevicePage['schedule']>> = {
  Breakfast: { startTime: '05:00', endTime: '10:00' },
  Lunch: { startTime: '10:00', endTime: '15:00' },
  Dinner: { startTime: '15:00', endTime: '20:00' },
  'Late Night': { startTime: '20:00', endTime: '05:00' },
};

// The daypart Smart Labels opens on: one that's on now, else the next today, else All Day, else the first.
// `dayparts` are the labels' own, in serving order.
export function startingDaypart(pages: PageHours[], dayparts: string[], now = new Date()): string | null {
  // All Day is always on, so it would always win
  const timed = pages.filter(p => p.daypart !== 'All Day').flatMap(p => {
    const hours = p.schedule ?? USUAL_HOURS[p.daypart];
    return hours ? [{ daypart: p.daypart, hours }] : [];
  });
  const inOrder = (found: { daypart: string }[]) => dayparts.find(d => found.some(p => p.daypart === d));
  const on = inOrder(timed.filter(p => holds(p.hours, now)));
  if (on) return on;
  const mins = now.getHours() * 60 + now.getMinutes();
  const next = timed.filter(p => toMinutes(p.hours.startTime) > mins)
    .sort((a, b) => toMinutes(a.hours.startTime) - toMinutes(b.hours.startTime))[0];
  return next?.daypart ?? dayparts.find(d => d === 'All Day') ?? dayparts[0] ?? null;
}

// The page a label opens on: the daypart picked, else (it has no such page) the one that's on now, else its
// first. Never All pages, which is only ever picked.
export const pageToOpen = <P extends PageHours>(pages: P[], daypart: string | null, now = new Date()): P | undefined =>
  pages.find(p => p.daypart === daypart) ?? pages.find(p => isPageLive(p, now)) ?? pages[0];
