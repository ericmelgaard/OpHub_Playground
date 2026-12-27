import { Device, MenuItem, Substitution, SubstitutionKey, ResolvedItem } from '../types';
import { nutritionFrom } from './nutrition';
import { addDays, dayIndexInWeek, getWeekStartString, localDate } from './weekSchedule';

// A substitution replaces one product on one label page, on one date. It's kept beside the schedule,
// never in it: the original stays on the label, so the next week shows it again, and copying or
// repeating a week can't bring the substitute along.

export interface SubstitutionSpot {
  deviceId: string;
  daypart: string;
  // The product it replaces
  mrn: string;
  // YYYY-MM-DD
  date: string;
}
export interface DatedSubstitution extends SubstitutionSpot {
  item: MenuItem;
}
// One waiting for Save; null ends it
export interface SubstitutionEdit extends SubstitutionSpot {
  item: MenuItem | null;
}

// What replaces a product there, if anything does
export type SubstituteOf = (spot: SubstitutionSpot) => MenuItem | undefined;

// Another label page with the same product that day
export interface SubstitutionPlace {
  deviceId: string;
  label: string;
  daypart: string;
}

export const spotKey = (s: SubstitutionSpot) => `${s.deviceId}|${s.daypart}|${s.mrn}|${s.date}`;

export const dayOfDate = (date: string) => new Date(date + 'T00:00:00').getDay();

// Saved ones with the edits waiting on top, the latest last
export function withEdits(saved: DatedSubstitution[], edits: SubstitutionEdit[]): DatedSubstitution[] {
  const spots = new Map<string, SubstitutionEdit>(saved.map(s => [spotKey(s), s]));
  edits.forEach(e => spots.set(spotKey(e), e));
  return [...spots.values()].filter((s): s is DatedSubstitution => s.item !== null);
}

// Where people can substitute while a label is open. The Core Menu has no dates of its own: there it's
// this week's, as long as this week uses the Core Menu on that label.
export interface SubstituteWeek {
  weekStart: string | null;
  // Why not, when weekStart is null
  reason?: string;
}

export function substituteDate(week: SubstituteWeek, day: number | 'every-day'): { date: string } | { reason: string } {
  if (day === 'every-day') return { reason: 'Select a specific day first' };
  if (!week.weekStart) return { reason: week.reason ?? 'Open this week first' };
  const date = addDays(week.weekStart, dayIndexInWeek(day));
  return date < localDate(new Date()) ? { reason: 'That day has passed' } : { date };
}

export const thisWeek = (): SubstituteWeek => ({ weekStart: getWeekStartString(0) });

// "Mon, Dec 28"
export const shortDate = (date: string) =>
  new Date(date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

// A substitute made by changing a copy. It belongs to one day on a label, so it has no stations or days
// of its own. Nutrition isn't asked for, and the original's may not fit: it's not known.
export const substituteCopy = (from: MenuItem | null, base: MenuItem, values: Pick<MenuItem, 'name' | 'price' | 'calories' | 'ingredients' | 'allergens' | 'iconImages'>): MenuItem => {
  const now = Date.now();
  const calories = values.calories || '0';
  return {
    ...placedAsIs(from ?? base),
    ...values,
    id: -now,
    mrn: `SUB-${now}`,
    displayName: null,
    description: null,
    enticingDescription: null,
    icons: [],
    nutrition: { calories: { value: calories, dailyValue: null, displayValue: calories }, ...nutritionFrom({}) } as MenuItem['nutrition'],
    source: undefined,
    localFields: undefined,
    variants: [],
    servedAt: undefined,
    portion: from ? from.portion : '',
  };
};

// A custom product as it is. Without this it would keep a section's own name or price
export const placedAsIs = (item: MenuItem): MenuItem => ({ ...item, variant: null, followsDaypart: null });

// The week's substitutions on a label, by page, product and day
export function buildSubstitutionMap(substitutions: DatedSubstitution[], device: Device | null, week: SubstituteWeek): Map<SubstitutionKey, Substitution> {
  const map = new Map<SubstitutionKey, Substitution>();
  if (!device || !week.weekStart) return map;
  const end = addDays(week.weekStart, 7);
  for (const s of substitutions) {
    if (s.deviceId !== device.id || s.date < week.weekStart || s.date >= end) continue;
    const page = device.pages.find(p => p.daypart === s.daypart);
    const original = page?.assignedItems.find(i => i.mrn === s.mrn);
    if (page && original) map.set(`${page.id}:${original.id}:${dayOfDate(s.date)}`, { substituteItem: s.item, date: s.date });
  }
  return map;
}

export function resolveItemsForDay(
  itemOrder: number[],
  assignedItems: MenuItem[],
  pageId: string,
  dayOfWeek: number | null,
  substitutionMap: Map<SubstitutionKey, Substitution>,
): ResolvedItem[] {
  return itemOrder
    .map((itemId): ResolvedItem | null => {
      const originalItem = assignedItems.find(i => i.id === itemId);
      if (!originalItem) return null;

      if (dayOfWeek !== null) {
        const key: SubstitutionKey = `${pageId}:${itemId}:${dayOfWeek}`;
        const sub = substitutionMap.get(key);
        if (sub) {
          return {
            item: sub.substituteItem,
            isSubstituted: true,
            substitution: sub,
            originalItem,
            originalItemId: itemId,
          };
        }
      }

      return {
        item: originalItem,
        isSubstituted: false,
        originalItemId: itemId,
      };
    })
    .filter((r): r is ResolvedItem => r !== null);
}

export function hasSubstitutionOnAnyDay(
  pageId: string,
  itemId: number,
  substitutionMap: Map<SubstitutionKey, Substitution>,
): boolean {
  for (let d = 0; d < 7; d++) {
    const key: SubstitutionKey = `${pageId}:${itemId}:${d}`;
    if (substitutionMap.has(key)) return true;
  }
  return false;
}
