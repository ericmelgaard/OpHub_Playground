import { useSyncExternalStore } from 'react';
import type { Device, DeviceWeekSchedule } from '../types';
import type { AutoFillData, AutoFillEntry } from './autoFill';
import { shortDay } from './archiveDays';
import { deviceName } from './deviceName';
import { showSaveNotice } from './pendingChanges';
import { labelCount, renameStation, stationKeptUntil, stationState, type LeavingStation } from './stationLeaving';
import { addDays, localDate } from './weekSchedule';

// Samples of stations leaving the menu (the rules are in stationLeaving.ts). A menu's end isn't in the stored
// data, so these are in the browser only. A real station only ever gets the notice; the ones that have left are
// made up, and what's done to them lasts until a refresh of the page. Sample entries carry `sample` and are
// never saved (autoFillStore).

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
      sample: true, key: real.stationKey, name: real.stationName, state: 'leaving', ends: addDays(now, LEAVING_IN),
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
      sample: true, key: sample.key, name: sample.name, ends, ...state,
      labels: labels.map(p => label(p.device.id)), dayparts: [...new Set(labels.map(p => p.daypart))],
    });
  }
  return { data: out, leaving };
}
