import type { DeviceWeekSchedule, MenuItem, PlacedVariant } from '../types';
import { labelPrice } from './labelDisplay';
import { sectionVariants, type ServedStation } from './servedAt';
import { onPageAs, placed, placedVariantOf } from './variants';
import { formatWeekRange, getWeekStartString, resolveWeekSchedules } from './weekSchedule';

// What a custom product's section changes do to the labels it's on (menu platform spec D131, §15.3):
// removing a section or daypart asks whether to take it off them too, and changing which section it is
// takes its labels along.

// The product on one label page in one stored schedule. Days that name another section are another one.
export interface LabelPlacement {
  scheduleId: string;
  deviceId: string;
  label: string;
  page: string;
  days: number[];
  variant: PlacedVariant | null;
  // "this week", "Default Week"
  when: string;
  // The schedule its label runs this week
  current: boolean;
  // Without it the page has nothing left at all, or nothing on some of its days
  leaves: 'empty' | 'empty days' | null;
}

export interface LabelChanges {
  remove: LabelPlacement[];
  move: { placement: LabelPlacement; variant: PlacedVariant }[];
}

const whenOf = (s: DeviceWeekSchedule): { text: string; order: string } => {
  if (s.isDefault) return { text: 'Default Week', order: '3' };
  const week = s.weekStart!;
  if (s.isRecurring) return { text: `repeating from ${formatWeekRange(week)}`, order: `2${week}` };
  if (week === getWeekStartString(0)) return { text: 'this week', order: '0' };
  if (week === getWeekStartString(1)) return { text: 'next week', order: '1' };
  return { text: formatWeekRange(week), order: `1${week}` };
};

// Every page the product is on from this week on, given every schedule still in use
export function labelPlacements(mrn: string, schedules: DeviceWeekSchedule[], names: Map<string, string>): LabelPlacement[] {
  const thisWeek = getWeekStartString(0);
  const running = new Set(resolveWeekSchedules(
    thisWeek,
    schedules.filter(s => !s.isDefault && s.weekStart === thisWeek),
    schedules.filter(s => s.isDefault),
    schedules.filter(s => s.isRecurring),
    [...names.keys()],
  ).map(s => s.id));
  const out: { order: string; p: LabelPlacement }[] = [];
  for (const s of schedules) {
    const label = names.get(s.deviceId);
    // Weeks gone by stay as they were (a repeating one is still in use)
    const past = !s.isDefault && !s.isRecurring && s.weekStart! < thisWeek;
    if (!label || past) continue;
    const items = s.items ?? [];
    const when = whenOf(s);
    const groups = new Map<string, typeof items>();
    for (const i of items) {
      if (i.menuItemMrn !== mrn) continue;
      const key = `${i.daypart}|${i.variant?.section ?? '-'}|${i.variant?.daypart ?? '-'}`;
      groups.set(key, [...(groups.get(key) ?? []), i]);
    }
    for (const rows of groups.values()) {
      const others = items.filter(i => i.daypart === rows[0].daypart && !rows.includes(i) && i.state !== 'hidden');
      const gap = rows.some(r => !others.some(o => o.dayOfWeek === r.dayOfWeek));
      out.push({
        order: when.order,
        p: {
          scheduleId: s.id,
          deviceId: s.deviceId,
          label,
          page: rows[0].daypart,
          days: rows.map(r => r.dayOfWeek),
          variant: rows[0].variant ?? null,
          when: when.text,
          current: running.has(s.id),
          leaves: others.length === 0 ? 'empty' : gap ? 'empty days' : null,
        },
      });
    }
  }
  return out.sort((a, b) => a.p.label.localeCompare(b.p.label) || a.order.localeCompare(b.order)).map(o => o.p);
}

// The product as it would be with these sections
const withSections = (item: MenuItem, sections: ServedStation[], product: { name: string; price: string }): MenuItem => {
  const next = { ...item, name: product.name, price: product.price, servedAt: sections };
  return { ...next, variants: sectionVariants(next, sections) };
};
const usedBy = (item: MenuItem, p: LabelPlacement) => placedVariantOf(onPageAs(item, p.page, p.variant));

// The key a section had when the page was opened
export const originOf = (s: ServedStation) => s.was ?? s.key;

// The pages that used a section (one daypart of it, or all) when the page was opened. For the whole
// section, ones whose daypart was already removed on its own are left out. Each names its section, so
// keeping it there never means another section's values.
export function placementsOf(item: MenuItem, opened: ServedStation[], placements: LabelPlacement[], section: ServedStation, daypart?: string): LabelPlacement[] {
  const before = withSections(item, opened, item);
  return placements.flatMap(p => {
    const v = usedBy(before, p);
    if (!v || v.section !== originOf(section)) return [];
    const uses = daypart ? v.daypart === daypart : !section.entries.some(e => e.daypart === v.daypart && !e.on);
    return uses ? [{ ...p, variant: p.variant ?? placed(v, 'inferred') }] : [];
  });
}

// What the pages would show if they keep the product: "$3.33 from Any section"
export function keptValues(item: MenuItem, sections: ServedStation[], placements: LabelPlacement[], product: { name: string; price: string }): string[] {
  const after = withSections(item, sections, product);
  return [...new Set(placements.map(p => {
    const on = onPageAs(after, p.page, p.variant);
    const price = (parseFloat(labelPrice(on)) || 0).toFixed(2);
    return `$${price} from ${placedVariantOf(on)?.station ?? 'the product'}`;
  }))];
}

// What saving changes on labels: off the ones someone said to, and along with a section that became
// another one. Pages that use a section without naming it keep using it too.
export function labelChanges(item: MenuItem, opened: ServedStation[], sections: ServedStation[], placements: LabelPlacement[]): LabelChanges {
  const before = withSections(item, opened, item);
  const after = withSections(item, sections, item);
  const out: LabelChanges = { remove: [], move: [] };
  for (const p of placements) {
    const was = usedBy(before, p);
    if (!was) continue;
    const now = sections.find(s => originOf(s) === was.section) ?? sections.find(s => s.key === was.section);
    if (!now) continue;
    const entry = now.entries.find(e => e.daypart === was.daypart);
    const off = entry !== undefined && !entry.on;
    if (off || now.removed) {
      if ((off ? entry.onLabels : now.onLabels) === 'remove') out.remove.push(p);
      else if (!p.variant) out.move.push({ placement: p, variant: placed(was, 'inferred') });
      continue;
    }
    // Still the same one, by name or because it's the clear choice
    const same = now.key === was.section ? p.variant !== null || usedBy(after, p)?.section === now.key : p.variant?.section === now.key;
    if (same) continue;
    const variant = after.variants?.find(v => v.section === now.key && v.daypart === was.daypart);
    if (variant) out.move.push({ placement: p, variant: placed(variant, p.variant?.choice ?? 'inferred') });
  }
  return out;
}
