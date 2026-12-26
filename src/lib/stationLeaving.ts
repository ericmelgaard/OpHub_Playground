import type { AutoFillData, AutoFillEntry } from './autoFill';
import { ARCHIVE_DAYS, PURGE_DAYS, shortDay } from './archiveDays';
import { addDays, localDate } from './weekSchedule';

// A station on Auto Fill that leaves the menu (ophub_beta docs/auto-fill.md, step 2). It has left when no
// active or upcoming menu serves anything there; being off for some weeks isn't leaving. It follows the
// products' clock: a notice up to 7 days before its last menu ends, Archiving soon for 7 days after, then
// Auto Fill for it is removed (with Restore), and deleted 30 days later with its past choices.
//
// Only the rules are here: Operator Hub copies this file. The playground's made-up stations, and what a tap on
// Keep longer does to them, are in stationSamples.ts.

export interface StationMenu {
  key: string;
  name: string;
  // The last day a menu serves anything there
  ends: string;
  // Keep 7 more days or Restore, on that day
  kept?: string;
  // Removed by a person, on that day
  removed?: string;
}

export interface LeavingStation {
  key: string;
  name: string;
  state: 'leaving' | 'left' | 'removed';
  ends: string;
  // leaving: unset. left: the day Auto Fill for it is removed. removed: the day it was
  removeOn?: string;
  // Labels it's on, or was
  labels: { id: string; name: string }[];
  // The dayparts it's filled from
  dayparts: string[];
  // Its dates are made up
  sample?: boolean;
}

// Where a station is on that clock; null when there's nothing to say yet, or it's been deleted
export function stationState(m: StationMenu, today: string): Pick<LeavingStation, 'state' | 'removeOn'> | null {
  if (m.ends >= today) return m.ends <= addDays(today, ARCHIVE_DAYS) ? { state: 'leaving' } : null;
  const removeOn = m.removed ?? addDays(m.kept ?? m.ends, ARCHIVE_DAYS);
  if (removeOn > today) return { state: 'left', removeOn };
  return addDays(removeOn, PURGE_DAYS) > today ? { state: 'removed', removeOn } : null;
}

// "It's now called...": the station's entries and past choices carry on under its new name. Where the new
// name is already on a page that day, or already has a choice, that one stays.
export function renameStation(data: AutoFillData, from: string, to: { key: string; name: string }): AutoFillData {
  const entryAt = (e: AutoFillEntry) => `${e.scheduleId}|${e.daypart}|${e.dayOfWeek}`;
  const there = new Set(data.entries.filter(e => e.stationKey === to.key).map(entryAt));
  const choiceAt = (c: AutoFillData['choices'][number]) => `${c.deviceId}|${c.daypart}|${c.dayOfWeek}|${c.mrn}|${c.weekStart}`;
  const chosen = new Set(data.choices.filter(c => c.stationKey === to.key).map(choiceAt));
  return {
    ...data,
    entries: data.entries.flatMap(e => (e.stationKey !== from ? [e]
      : there.has(entryAt(e)) ? [] : [{ ...e, stationKey: to.key, stationName: to.name }])),
    choices: data.choices.flatMap(c => (c.stationKey !== from ? [c]
      : chosen.has(choiceAt(c)) ? [] : [{ ...c, stationKey: to.key }])),
  };
}

// The day a station kept today would be removed
export const stationKeptUntil = () => addDays(localDate(new Date()), ARCHIVE_DAYS);

export const labelCount = (n: number) => `${n} ${n === 1 ? 'label' : 'labels'}`;

// "Leaves the menu Fri, Jan 2"
export function leavingText(s: LeavingStation): string {
  if (s.state === 'leaving') return `Leaves the menu ${shortDay(s.ends)}`;
  if (s.state === 'left') return `Left the menu ${shortDay(s.ends)}. Auto Fill is removed ${shortDay(s.removeOn!)}`;
  return `Auto Fill was removed from ${labelCount(s.labels.length)} ${shortDay(s.removeOn!)}`;
}

// The last day a removed one can be restored
export const restoreUntil = (s: LeavingStation) => addDays(s.removeOn!, PURGE_DAYS);
