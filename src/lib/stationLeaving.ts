import { useSyncExternalStore } from 'react';
import type { Device, DeviceWeekSchedule } from '../types';
import type { AutoFillData, AutoFillEntry } from './autoFill';
import { deviceName } from './deviceName';
import { showSaveNotice } from './pendingChanges';
import { ARCHIVE_DAYS, PURGE_DAYS, shortDay } from './retention';
import { addDays, localDate } from './weekSchedule';

// A station on Auto Fill that leaves the menu (ophub_beta docs/auto-fill.md, step 2). It has left when no
// active or upcoming menu serves anything there; being off for some weeks isn't leaving. It follows the
// products' clock: a notice up to 7 days before its last menu ends, Archiving soon for 7 days after, then
// Auto Fill for it is removed (with Restore), and deleted 30 days later with its past choices.
//
// The menu's end isn't in the stored data, so these are samples (sampleStations), in the browser only. A
// real station only ever gets the notice; the ones that have left are made up, and what's done to them
// lasts until a refresh of the page. Sample entries carry `sample` and are never saved (autoFillStore).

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

// ---- Samples --------------------------------------------------------------------------------------

const DEMO_STATIONS = true;
const LEAVING_IN = 5;
const SAMPLES = [
  { key: 'harvest soup bar', name: 'harvest soup bar', endedDaysAgo: 3, labels: 2 },
  { key: 'autumn salad table', name: 'autumn salad table', endedDaysAgo: 8, labels: 3 },
];
const SAMPLE_DAYS = [1, 2, 3, 4, 5];

interface Made {
  kept: ReadonlyMap<string, string>;
  removed: ReadonlyMap<string, string>;
  renamed: ReadonlyMap<string, { key: string; name: string }>;
  // Taken off a label's page and day there: "device|daypart|day|station"
  taken: ReadonlySet<string>;
}
let made: Made = { kept: new Map(), removed: new Map(), renamed: new Map(), taken: new Set() };
const listeners = new Set<() => void>();
const change = (next: Partial<Made>) => { made = { ...made, ...next }; listeners.forEach(l => l()); };
export const useStationChoices = () => useSyncExternalStore(
  l => { listeners.add(l); return () => { listeners.delete(l); }; },
  () => made,
);

const today = () => localDate(new Date());
const without = <V,>(map: ReadonlyMap<string, V>, key: string) => new Map([...map].filter(([k]) => k !== key));
const labelCount = (n: number) => `${n} ${n === 1 ? 'label' : 'labels'}`;

// The day a station kept today would be removed
export const stationKeptUntil = () => addDays(today(), ARCHIVE_DAYS);

export function keepStation(s: LeavingStation) {
  change({ kept: new Map([...made.kept, [s.key, today()]]), removed: without(made.removed, s.key) });
  showSaveNotice(s.state === 'removed' ? `Auto Fill for ${s.name} is back on ${labelCount(s.labels.length)}`
    : `Kept ${s.name} until ${shortDay(stationKeptUntil())}`);
}

export function removeStation(s: LeavingStation) {
  change({ removed: new Map([...made.removed, [s.key, today()]]) });
  showSaveNotice(`Removed Auto Fill for ${s.name} from ${labelCount(s.labels.length)}`);
}

export function nameStation(s: LeavingStation, to: { key: string; name: string }) {
  change({ renamed: new Map([...made.renamed, [s.key, to]]) });
  showSaveNotice(`${s.name} is now ${to.name}`);
}

// Sample entries saved off a label page stay off
export function takeSamplesOff(deviceId: string, before: AutoFillEntry[], after: { daypart: string; dayOfWeek: number; stationKey: string }[]) {
  const gone = before.filter(e => e.sample
    && !after.some(a => a.daypart === e.daypart && a.dayOfWeek === e.dayOfWeek && a.stationKey === e.stationKey));
  if (gone.length) change({ taken: new Set([...made.taken, ...gone.map(e => `${deviceId}|${e.daypart}|${e.dayOfWeek}|${e.sample}`)]) });
}

// The saved stations with the samples over them, and what to say about each station that's leaving or left
export function withLeavingStations(
  data: AutoFillData, schedules: DeviceWeekSchedule[] | null, devices: Device[], made: Made,
): { data: AutoFillData; leaving: LeavingStation[] } {
  if (!DEMO_STATIONS || !data.ready || !schedules) return { data, leaving: [] };
  const now = today();
  const byId = new Map(devices.map(d => [d.id, d]));
  const label = (id: string) => ({ id, name: byId.has(id) ? deviceName(byId.get(id)!) : id });
  const deviceOf = new Map(schedules.map(s => [s.id, s.deviceId]));
  const leaving: LeavingStation[] = [];

  // A real one, with the notice only: the first by name of those on Auto Fill
  const real = [...data.entries].filter(e => deviceOf.has(e.scheduleId ?? '')).sort((a, b) => a.stationKey.localeCompare(b.stationKey))[0];
  if (real) {
    const mine = data.entries.filter(e => e.stationKey === real.stationKey && deviceOf.has(e.scheduleId ?? ''));
    leaving.push({
      key: real.stationKey, name: real.stationName, state: 'leaving', ends: addDays(now, LEAVING_IN),
      labels: [...new Set(mine.map(e => deviceOf.get(e.scheduleId!)!))].map(label),
      dayparts: [...new Set(mine.map(e => e.sourceDaypart))],
    });
  }

  // Made-up ones that have left, on every schedule of the first labels so any week shows them
  const places = devices.flatMap(d => {
    const daypart = (d.pages.find(p => p.daypart === 'Lunch') ?? d.pages[0])?.daypart;
    const ids = schedules.filter(s => s.deviceId === d.id).map(s => s.id);
    return daypart && ids.length ? [{ device: d, daypart, ids }] : [];
  });
  let out = data;
  for (const sample of SAMPLES) {
    const on = places.slice(0, sample.labels);
    if (on.length === 0) continue;
    const entries = on.flatMap(({ device, daypart, ids }) => SAMPLE_DAYS
      .filter(day => !made.taken.has(`${device.id}|${daypart}|${day}|${sample.key}`))
      .flatMap(dayOfWeek => ids.map((scheduleId): AutoFillEntry => ({
        scheduleId, daypart, dayOfWeek, stationKey: sample.key, stationName: sample.name,
        sourceDaypart: daypart, sortOrder: 1e6, usePast: true, sample: sample.key,
      }))));
    const labels = on.filter(p => entries.some(e => p.ids.includes(e.scheduleId!)));
    if (labels.length === 0) continue;
    const added = { ...out, entries: [...out.entries, ...entries] };
    const to = made.renamed.get(sample.key);
    if (to) { out = renameStation(added, sample.key, to); continue; }
    const ends = addDays(now, -sample.endedDaysAgo);
    const state = stationState({ key: sample.key, name: sample.name, ends, kept: made.kept.get(sample.key), removed: made.removed.get(sample.key) }, now);
    if (!state) continue;
    if (state.state === 'left') out = added;
    leaving.push({
      key: sample.key, name: sample.name, ends, ...state,
      labels: labels.map(p => label(p.device.id)), dayparts: [...new Set(labels.map(p => p.daypart))],
    });
  }
  return { data: out, leaving };
}

// "Leaves the menu Fri, Jan 2"
export function leavingText(s: LeavingStation): string {
  if (s.state === 'leaving') return `Leaves the menu ${shortDay(s.ends)}`;
  if (s.state === 'left') return `Left the menu ${shortDay(s.ends)}. Auto Fill is removed ${shortDay(s.removeOn!)}`;
  return `Auto Fill was removed from ${labelCount(s.labels.length)} ${shortDay(s.removeOn!)}`;
}

// The last day a removed one can be restored
export const restoreUntil = (s: LeavingStation) => addDays(s.removeOn!, PURGE_DAYS);
