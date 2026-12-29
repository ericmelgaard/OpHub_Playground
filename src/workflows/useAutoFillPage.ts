import { useMemo, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { Device, MenuItem } from '../types';
import type { DisplayToggle } from '../components/DayToggle';
import {
  choiceFor, draftChoices, fillDay, fillLabel, ownOnDay, stationChoices,
  type AutoFillDraft, type MenuCatalog, type PageEntry, type PastChoice, type StationOnPage,
} from '../lib/autoFill';
import { WEEK_DAYS, type ItemDayOverrides, type LabelDayOverrides } from '../lib/labelDisplay';
import { DAY_ABBR, DAY_NAMES } from '../lib/availability';
import { pendingChangesFor, restorePendingChanges, showSaveNotice, type LocalChange } from '../lib/pendingChanges';
import type { LeavingStation } from '../lib/stationLeaving';
import { formatEditingDay, formatWeekRange, WEEK_ORDER } from '../lib/weekSchedule';

// Auto Fill for the label being edited: its stations and the label's saved choices as loaded
export interface LabelAutoFill {
  entries: PageEntry[];
  choices: PastChoice[];
  // The week whose menu and choices are shown (this week's, for the Core Menu)
  week: string;
  catalog: MenuCatalog;
  // Stations leaving the menu, and the products to pick a new name from
  leaving?: LeavingStation[];
  onKeepStation?: (station: LeavingStation) => void;
  onNameStation?: (station: LeavingStation, to: { key: string; name: string }) => void;
  menuItems?: MenuItem[];
  // The week has no schedule of its own: it shows the Core Menu (null), or one that repeats every so
  // many weeks. Its first change to the schedule makes it a copy; past choices don't.
  follows?: { repeatWeeks: number | null };
}

type Day = number | 'every-day';

// What Auto Fill this station would do, said before it's tapped
export interface StationPreview {
  total: number;
  // Nothing was chosen before, so everything it serves goes on
  first: boolean;
  shown: number;
  off: number;
  fresh: number;
}

export interface AutoFillView {
  // The stations on the label for the day being edited
  stations: StationOnPage[];
  stationOf: (pageId: string, itemId: number) => string | undefined;
  // The station it's listed with: also one turned On, which keeps its place there
  groupOf: (pageId: string, itemId: number) => string | undefined;
  // A station here serves it on a day being edited, so Auto can follow the station
  canFollow: (pageId: string, itemId: number) => boolean;
  // "every Monday", "Mon, Dec 28 only": how long adding a station now lasts
  when: () => string;
  // How long one on the page lasts, which is longer while the week follows another schedule
  lasts: (station: StationOnPage) => string;
  preview: (pageId: string, source: string, key: string) => StationPreview;
  add: (pageId: string, source: string, key: string, name: string) => void;
  choose: (station: StationOnPage, items: MenuItem[], shown: boolean) => void;
  setUsePast: (station: StationOnPage, on: boolean) => void;
  clearPast: (station: StationOnPage) => void;
  remove: (station: StationOnPage) => void;
  // Null at the top or bottom
  move: (station: StationOnPage, dir: -1 | 1) => (() => void) | null;
  clearPage: (pageId: string) => void;
  // Set when the station is leaving the menu, or has left
  leaving: (station: StationOnPage) => LeavingStation | undefined;
  keep: (station: LeavingStation) => void;
  // It's now called: on every label, not just this one
  rename: (station: LeavingStation, to: { key: string; name: string }) => void;
  menuItems: MenuItem[];
}

interface Options {
  autoFill?: LabelAutoFill;
  draftKey: string;
  day: Day;
  weekStart: string | null;
  repeatWeeks: number | null;
  device: Device | null;
  // The latest copy, for edits that come back to back before a re-render
  deviceRef: MutableRefObject<Device | null>;
  toggles: LabelDayOverrides;
  draft: AutoFillDraft;
  setDraft: Dispatch<SetStateAction<AutoFillDraft>>;
  onChange?: (deviceId: string, pageId: string, stationKey: string, stations: boolean, change: LocalChange) => void;
  addTogether: (add: () => void) => void;
  // The label's own products, as they're edited without Auto Fill
  own: {
    add: (device: Device, items: MenuItem[], pageId: string, note?: string) => void;
    remove: (device: Device, itemIds: number[], pageId: string) => void;
    toggle: (device: Device, pageId: string, itemId: number, day: Day, toggle: DisplayToggle) => void;
    setDays: (device: Device, pageId: string, itemId: number, days: ItemDayOverrides, summary: string, queue?: boolean) => void;
    reorder: (deviceId: string, pageId: string, startIndex: number, endIndex: number) => void;
  };
}

// The label page with Auto Fill. It shows the label's own products and what its stations add as one
// page; each edit goes to the own product or to the station's choices, whichever put it there that day.
export function useAutoFillPage({
  autoFill, draftKey, day, weekStart, repeatWeeks, device, deviceRef, toggles, draft, setDraft, onChange, addTogether, own,
}: Options) {
  const togglesRef = useRef(toggles);
  togglesRef.current = toggles;
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const choices = useMemo(() => draftChoices(autoFill?.choices ?? [], draft), [autoFill, draft]);
  const filled = useMemo(
    () => (device && autoFill ? fillLabel(device, toggles, draft.entries, choices, autoFill.week, day, autoFill.catalog) : null),
    [device, autoFill, toggles, draft.entries, choices, day],
  );
  // Days of a product about to be added (the page sets them just before adding it)
  const addDays = useRef(new Map<string, ItemDayOverrides>());

  if (!device || !autoFill || !filled || !onChange) {
    return { device, toggles, view: undefined, ...own };
  }

  const { week, catalog } = autoFill;
  const scope = day === 'every-day' ? WEEK_DAYS : [day];
  const daypartOf = (pageId: string) => device.pages.find(p => p.id === pageId)?.daypart ?? '';
  const update = (change: (d: AutoFillDraft) => AutoFillDraft) => {
    draftRef.current = change(draftRef.current);
    setDraft(draftRef.current);
  };
  const latestChoices = () => draftChoices(autoFill.choices, draftRef.current);
  const entriesOn = (pageId: string, d: number) =>
    draftRef.current.entries.filter(e => e.daypart === daypartOf(pageId) && e.dayOfWeek === d);
  const served = (e: PageEntry, d = e.dayOfWeek) => catalog.serves(e.daypart, e.sourceDaypart, e.stationKey, d, week);
  // The station serving the product on that page that day, if one is there
  const servedBy = (pageId: string, itemId: number, d: number) =>
    entriesOn(pageId, d).find(e => served(e).some(p => p.id === itemId));
  const isOwn = (pageId: string, itemId: number, d: number) => ownOnDay(deviceRef.current ?? device, togglesRef.current, pageId, itemId, d);
  const daysText = (days: number[]) =>
    days.length === 7 ? 'every day' : WEEK_ORDER.filter(d => days.includes(d)).map(d => DAY_ABBR[d]).join(', ');

  const when = (days: number[] = scope, week1 = weekStart, repeat = repeatWeeks): string => {
    const all = days.length === 7;
    const names = WEEK_ORDER.filter(d => days.includes(d)).map(d => (days.length === 1 ? DAY_NAMES[d] : DAY_ABBR[d])).join(', ');
    if (!week1) return all ? 'every day' : `every ${names}`;
    if (repeat) return `every ${repeat === 1 ? 'week' : `${repeat} weeks`}${all ? '' : ` on ${names}`}`;
    return all ? `${formatWeekRange(week1)} only`
      : days.length === 1 ? `${formatEditingDay(days[0], week1)} only` : `${names}, ${formatWeekRange(week1)} only`;
  };

  const { follows } = autoFill;
  // Still following: nothing waiting to be saved would give the week its own schedule
  const following = follows && pendingChangesFor(draftKey).every(c => /^af[cox]\|/.test(c.mergeKey ?? ''));
  const lasts = (s: StationOnPage) => (!following ? when(s.days)
    : follows.repeatWeeks ? when(s.days, weekStart, follows.repeatWeeks) : `${when(s.days, null)}, from the Core Menu`);

  // ---- Choices ----

  const sameChoice = (a: PastChoice, b: PastChoice) =>
    a.daypart === b.daypart && a.dayOfWeek === b.dayOfWeek && a.stationKey === b.stationKey && a.mrn === b.mrn && a.weekStart === b.weekStart;
  // Records choices from this week on. One that only repeats what's saved isn't recorded again.
  const record = (rows: PastChoice[]): boolean => {
    const saved = draftChoices(autoFill.choices, { choices: [], cleared: draftRef.current.cleared });
    const news = rows.filter(r => {
      const last = choiceFor(stationChoices(saved, r.daypart, r.stationKey), r.mrn, r.dayOfWeek, week);
      return !last || last.dayOfWeek !== r.dayOfWeek || last.shown !== r.shown || last.sortOrder !== r.sortOrder;
    });
    update(d => ({ ...d, choices: [...d.choices.filter(c => !rows.some(r => sameChoice(r, c))), ...news] }));
    return news.length > 0;
  };
  const row = (e: PageEntry, mrn: string, shown: boolean, sortOrder: number): PastChoice => ({
    deviceId: device.id, daypart: e.daypart, dayOfWeek: e.dayOfWeek, stationKey: e.stationKey, mrn, weekStart: week, shown, sortOrder,
  });
  // Pending changes for a station that no longer change anything come off the list
  const dropPending = (match: (mergeKey: string) => boolean) =>
    restorePendingChanges(draftKey, pendingChangesFor(draftKey).filter(c => !c.mergeKey || !match(c.mergeKey)));

  // Puts a product on, or leaves it off, on the days given that its station serves it
  const chooseOn = (pageId: string, key: string, item: MenuItem, days: number[], shown: boolean) => {
    const rows: PastChoice[] = [];
    const past = latestChoices();
    for (const e of days.flatMap(d => entriesOn(pageId, d).filter(x => x.stationKey === key))) {
      const list = served(e);
      if (!list.some(p => p.id === item.id)) continue;
      const here = stationChoices(past, e.daypart, key);
      const last = choiceFor(here, item.mrn, e.dayOfWeek, week);
      // A product never chosen goes last
      const next = 1 + Math.max(-1, ...list.map(p => choiceFor(here, p.mrn, e.dayOfWeek, week)?.sortOrder ?? -1));
      rows.push(row(e, item.mrn, shown, last?.sortOrder ?? next));
    }
    if (rows.length === 0) return;
    const mergeKey = `afc|${pageId}|${key}|${item.id}`;
    if (!record(rows)) { dropPending(k => k === mergeKey); return; }
    onChange(device.id, pageId, key, false, {
      summary: `${shown ? 'Added' : 'Left off'} ${item.name.trim()} · ${daysText(rows.map(r => r.dayOfWeek))}`,
      mergeKey,
      mode: 'replace',
      daypart: daypartOf(pageId),
      day: rows.length === 1 ? rows[0].dayOfWeek : undefined,
    });
  };
  const addsEverything = (e: PageEntry) => {
    if (e.usePast) return false;
    showSaveNotice(`Auto Fill adds everything from ${e.stationName}. Turn on Use past choices to leave products off.`);
    return true;
  };

  // ---- Stations ----

  const changeStations = (pageId: string, key: string, summary: string, days: number[], entries: PageEntry[], kind = 'af') => {
    update(d => ({ ...d, entries }));
    onChange(device.id, pageId, key, true, {
      summary, mergeKey: `${kind}|${pageId}|${key}`, mode: 'replace', daypart: daypartOf(pageId), day: days.length === 1 ? days[0] : undefined,
    });
  };
  const isStation = (pageId: string, key: string, days: number[]) => (e: PageEntry) =>
    e.daypart === daypartOf(pageId) && e.stationKey === key && days.includes(e.dayOfWeek);

  // What the station would add on the days it isn't there yet
  const incoming = (pageId: string, source: string, key: string) => {
    const daypart = daypartOf(pageId);
    const past = stationChoices(latestChoices(), daypart, key);
    const days = scope.filter(d => !entriesOn(pageId, d).some(e => e.stationKey === key)).map(d => {
      const list = catalog.serves(daypart, source, key, d, week).filter(p => !isOwn(pageId, p.id, d));
      return { d, list, filled: fillDay(list, past, d, week, true) };
    });
    return { days, first: !past.some(c => c.weekStart <= week) };
  };

  const view: AutoFillView = {
    stations: filled.stations,
    stationOf: (pageId, itemId) => (day === 'every-day'
      ? isOwnAnywhere(pageId, itemId) ? undefined : WEEK_DAYS.map(d => filled.stationOf(pageId, itemId, d)).find(Boolean)
      : filled.stationOf(pageId, itemId, day)),
    groupOf: (pageId, itemId) => scope.map(d => filled.groupOf(pageId, itemId, d)).find(Boolean),
    canFollow: (pageId, itemId) => scope.some(d => servedBy(pageId, itemId, d)),
    when: () => when(),
    lasts,
    preview: (pageId, source, key) => {
      const { days, first } = incoming(pageId, source, key);
      const count = (pick: (x: typeof days[number]) => { id: number }[]) => new Set(days.flatMap(x => pick(x).map(p => p.id)));
      const shown = count(x => x.filled.shown.map(p => p.item));
      const fresh = count(x => x.filled.fresh.map(p => p.item));
      const off = count(x => x.filled.off.map(p => p.item));
      return {
        total: count(x => x.list).size, first, shown: shown.size,
        fresh: [...fresh].filter(id => !shown.has(id)).length,
        off: [...off].filter(id => !shown.has(id) && !fresh.has(id)).length,
      };
    },
    add: (pageId, source, key, name) => addTogether(() => {
      const { days, first } = incoming(pageId, source, key);
      const daypart = daypartOf(pageId);
      const others = draftRef.current.entries.filter(e => e.daypart === daypart);
      const same = others.find(e => e.stationKey === key);
      const ownCount = (deviceRef.current ?? device).pages.find(p => p.id === pageId)?.itemOrder.length ?? 0;
      const added = days.map(({ d }): PageEntry => ({
        daypart, dayOfWeek: d, stationKey: key, stationName: name, sourceDaypart: source,
        place: ownCount, rank: 1 + Math.max(-1, ...others.map(e => e.rank)), usePast: same?.usePast ?? true,
      }));
      // The first time, everything it serves goes on, as listed. After that, past choices decide
      if (first) record(days.flatMap(({ list }, n) => list.map((p, i) => row(added[n], p.mrn, true, i))));
      changeStations(pageId, key, `Auto Fill ${name} · ${when(added.map(e => e.dayOfWeek))}`, added.map(e => e.dayOfWeek), [...draftRef.current.entries, ...added]);
    }),
    choose: (station, items, shown) => items.forEach(item => chooseOn(station.pageId, station.key, item, station.days, shown)),
    setUsePast: (s, on) => {
      const entries = draftRef.current.entries.map(e => (isStation(s.pageId, s.key, s.days)(e) ? { ...e, usePast: on } : e));
      const mine = isStation(s.pageId, s.key, WEEK_DAYS);
      const same = entries.filter(mine).every(e => autoFill.entries.some(o => mine(o) && o.dayOfWeek === e.dayOfWeek && o.usePast === e.usePast));
      if (same) {
        // Back as it was saved
        update(d => ({ ...d, entries }));
        dropPending(k => k === `afu|${s.pageId}|${s.key}`);
        return;
      }
      changeStations(s.pageId, s.key, `${s.name}: ${on ? 'use past choices' : 'add everything it serves'} · ${daysText(s.days)}`, s.days, entries, 'afu');
    },
    clearPast: s => {
      const daypart = daypartOf(s.pageId);
      update(d => ({
        ...d,
        cleared: [...new Set([...d.cleared, `${daypart}|${s.key}`])],
        choices: d.choices.filter(c => c.daypart !== daypart || c.stationKey !== s.key),
      }));
      dropPending(k => k.startsWith(`afc|${s.pageId}|${s.key}|`));
      onChange(device.id, s.pageId, s.key, false, {
        summary: `Cleared past choices for ${s.name}`, mergeKey: `afx|${s.pageId}|${s.key}`, mode: 'replace', daypart,
      });
    },
    remove: s => {
      const mine = isStation(s.pageId, s.key, s.days);
      const left = draftRef.current.entries.filter(e => !mine(e));
      const wasSaved = autoFill.entries.some(isStation(s.pageId, s.key, WEEK_DAYS));
      if (!wasSaved && !left.some(isStation(s.pageId, s.key, WEEK_DAYS))) {
        // Never saved: nothing to change, and what was chosen for it goes too
        const daypart = daypartOf(s.pageId);
        update(d => ({ ...d, entries: left, choices: d.choices.filter(c => c.daypart !== daypart || c.stationKey !== s.key) }));
        dropPending(k => /^af[a-z]?\|/.test(k) && k.split('|')[1] === s.pageId && k.split('|')[2] === s.key);
        return;
      }
      changeStations(s.pageId, s.key, `Removed Auto Fill ${s.name} · ${daysText(s.days)}`, s.days, left);
    },
    move: (s, dir) => {
      const mine = isStation(s.pageId, s.key, s.days);
      const page = device.pages.find(p => p.id === s.pageId);
      const first = draft.entries.find(mine);
      if (!page || !first) return null;
      const near = draft.entries.filter(e => e.daypart === first.daypart && e.dayOfWeek === first.dayOfWeek && e.stationKey !== s.key);
      const from = Math.min(first.place, page.itemOrder.length);
      const at = (place: number) => near.filter(e => Math.min(e.place, page.itemOrder.length) === place).sort((a, b) => a.rank - b.rank);
      const beside = dir < 0 ? at(from).filter(e => e.rank < first.rank).pop() : at(from).find(e => e.rank > first.rank);
      let place = from;
      let swap: PageEntry | undefined = beside;
      if (!beside) {
        // Past the next own product that's on the page that day
        const seen = (i: number) => scope.some(d => isOwn(s.pageId, page.itemOrder[i], d));
        do { place += dir; } while (place > 0 && place < page.itemOrder.length && !seen(dir < 0 ? place : place - 1));
        if (place < 0 || place > page.itemOrder.length) return null;
        swap = undefined;
      }
      const ranks = at(place).map(e => e.rank);
      const rank = swap ? swap.rank : dir < 0 ? 1 + Math.max(-1, ...ranks) : Math.min(1, ...ranks) - 1;
      return () => changeStations(s.pageId, s.key, `Moved Auto Fill ${s.name}`, s.days, draftRef.current.entries.map(e =>
        mine(e) ? { ...e, place, rank }
          : swap && e.daypart === swap.daypart && e.stationKey === swap.stationKey && s.days.includes(e.dayOfWeek) ? { ...e, rank: first.rank } : e), 'afm');
    },
    leaving: s => autoFill.leaving?.find(l => l.key === s.key),
    menuItems: autoFill.menuItems ?? [],
    keep: s => autoFill.onKeepStation?.(s),
    rename: (s, to) => {
      // The page's copy follows; it's already so for every label, so there's nothing to save
      update(d => ({ ...d, entries: d.entries.flatMap(e => (e.stationKey !== s.key ? [e]
        : d.entries.some(o => o.stationKey === to.key && o.daypart === e.daypart && o.dayOfWeek === e.dayOfWeek) ? []
          : [{ ...e, stationKey: to.key, stationName: to.name }])) }));
      autoFill.onNameStation?.(s, to);
    },
    clearPage: pageId => {
      const daypart = daypartOf(pageId);
      const saved = new Map(autoFill.entries.filter(e => e.daypart === daypart).map(e => [e.stationKey, e.stationName]));
      update(d => ({ ...d, entries: d.entries.filter(e => e.daypart !== daypart), choices: d.choices.filter(c => c.daypart !== daypart) }));
      dropPending(k => /^af[a-z]?\|/.test(k) && k.split('|')[1] === pageId);
      saved.forEach((name, key) => changeStations(pageId, key, `Removed Auto Fill ${name}`, WEEK_DAYS, draftRef.current.entries));
      const page = (deviceRef.current ?? device).pages.find(p => p.id === pageId);
      if (page?.itemOrder.length) own.remove(device, [...page.itemOrder], pageId);
    },
  };

  function isOwnAnywhere(pageId: string, itemId: number) {
    return WEEK_DAYS.some(d => isOwn(pageId, itemId, d));
  }

  // ---- Edits to a product, sent to what put it there ----

  const toggle: typeof own.toggle = (target, pageId, itemId, on, state) => {
    const days = on === 'every-day' ? WEEK_DAYS : [on];
    if (!days.some(d => servedBy(pageId, itemId, d))) { own.toggle(target, pageId, itemId, on, state); return; }
    const item = filled.device.pages.find(p => p.id === pageId)?.assignedItems.find(i => i.id === itemId);
    if (!item) return;
    const onPage = !!(deviceRef.current ?? device).pages.find(p => p.id === pageId)?.assignedItems.some(i => i.id === itemId);
    const byStation = new Map<string, number[]>();
    const ownDays: number[] = [];
    // Back to following its station
    const handBack: number[] = [];
    for (const d of days) {
      const e = servedBy(pageId, itemId, d);
      const mine = isOwn(pageId, itemId, d);
      if (state === 'on') {
        // On is the person's own: it stays on when the station doesn't serve it
        ownDays.push(d);
        continue;
      }
      if (state === 'auto') {
        if (e) {
          if (mine) handBack.push(d);
          if (e.usePast) byStation.set(e.stationKey, [...(byStation.get(e.stationKey) ?? []), d]);
        } else if (mine) ownDays.push(d);
        continue;
      }
      if (mine) ownDays.push(d);
      // Turned off is left off by its station too, or that would put it straight back
      if (e) {
        if (!mine && addsEverything(e)) return;
        byStation.set(e.stationKey, [...(byStation.get(e.stationKey) ?? []), d]);
      }
    }
    if (ownDays.length && onPage) ownDays.forEach(d => own.toggle(target, pageId, itemId, d, state));
    else if (ownDays.length) {
      const only: ItemDayOverrides = {};
      for (const d of WEEK_DAYS) {
        if (!ownDays.includes(d)) only[d] = 'off';
        else if (state !== 'auto') only[d] = state;
      }
      own.setDays(target, pageId, itemId, only, '', false);
      own.add(target, [item], pageId, daysText(ownDays));
    }
    if (handBack.length) {
      const left: ItemDayOverrides = { ...(togglesRef.current[pageId]?.[itemId] ?? {}) };
      for (const d of WEEK_DAYS) {
        if (handBack.includes(d)) left[d] = 'off';
        else if (ownDays.includes(d)) delete left[d];
      }
      own.setDays(target, pageId, itemId, left, `${item.name.trim()}: Auto · ${daysText(handBack)}`);
    }
    byStation.forEach((on2, key) => chooseOn(pageId, key, item, on2, state !== 'off'));
  };

  const setDays: typeof own.setDays = (target, pageId, itemId, days, summary, queue = true) => {
    if (queue) own.setDays(target, pageId, itemId, days, summary, queue);
    else addDays.current.set(`${pageId}|${itemId}`, days);
  };

  const add: typeof own.add = (target, items, pageId, note) => items.forEach(item => {
    const key = `${pageId}|${item.id}`;
    const days = addDays.current.get(key) ?? {};
    addDays.current.delete(key);
    const byStation = new Map<string, number[]>();
    const rest: number[] = [];
    let skipped = false;
    for (const d of WEEK_DAYS.filter(x => days[x] !== 'off')) {
      const e = servedBy(pageId, item.id, d);
      if (e) byStation.set(e.stationKey, [...(byStation.get(e.stationKey) ?? []), d]);
      // Its station is there but doesn't serve it that day: nothing to add, unless it's added anyway
      else if (days[d] !== 'on' && entriesOn(pageId, d).some(x => catalog.atStation(item, x.daypart, x.sourceDaypart, x.stationKey))) skipped = true;
      else rest.push(d);
    }
    byStation.forEach((on, station) => chooseOn(pageId, station, item, on, true));
    if (rest.length === 0) return;
    const partly = byStation.size > 0 || skipped;
    const ownDays: ItemDayOverrides = partly
      ? Object.fromEntries(WEEK_DAYS.flatMap(d => (!rest.includes(d) ? [[d, 'off' as const]] : days[d] ? [[d, days[d]!]] : [])))
      : days;
    if (Object.keys(ownDays).length) own.setDays(target, pageId, item.id, ownDays, '', false);
    own.add(target, [item], pageId, partly ? daysText(rest) : note);
  });

  const remove: typeof own.remove = (target, itemIds, pageId) => {
    const shownItems = filled.device.pages.find(p => p.id === pageId)?.assignedItems ?? [];
    const ownIds = itemIds.filter(id => (deviceRef.current ?? device).pages.find(p => p.id === pageId)?.assignedItems.some(i => i.id === id));
    for (const id of itemIds) {
      const item = shownItems.find(i => i.id === id);
      const byStation = new Map<string, number[]>();
      for (const d of WEEK_DAYS) {
        const e = servedBy(pageId, id, d);
        if (e?.usePast) byStation.set(e.stationKey, [...(byStation.get(e.stationKey) ?? []), d]);
        else if (e && !ownIds.includes(id) && addsEverything(e)) return;
      }
      if (item) byStation.forEach((on, key) => chooseOn(pageId, key, item, on, false));
    }
    if (ownIds.length === 0) return;
    // Stations keep their place among the products that are left
    const order = (deviceRef.current ?? device).pages.find(p => p.id === pageId)!.itemOrder;
    const daypart = daypartOf(pageId);
    update(d => ({ ...d, entries: d.entries.map(e => (e.daypart === daypart
      ? { ...e, place: e.place - order.slice(0, e.place).filter(id => ownIds.includes(id)).length } : e)) }));
    own.remove(target, ownIds, pageId);
  };

  const reorder: typeof own.reorder = (deviceId, pageId, startIndex, endIndex) => {
    const page = filled.device.pages.find(p => p.id === pageId);
    const ownOrder = (deviceRef.current ?? device).pages.find(p => p.id === pageId)?.itemOrder;
    if (!page || !ownOrder) return;
    const seq = [...page.itemOrder];
    const [moved] = seq.splice(startIndex, 1);
    seq.splice(endIndex, 0, moved);
    const station = view.groupOf(pageId, moved);
    if (station) {
      // Within its station: the order it's remembered in
      const past = stationChoices(latestChoices(), page.daypart, station);
      const members = seq.filter(id => view.groupOf(pageId, id) === station)
        .map(id => page.assignedItems.find(i => i.id === id)).filter((i): i is MenuItem => !!i);
      const name = filled.stations.find(s => s.pageId === pageId && s.key === station)?.name ?? '';
      const rows = scope.flatMap(d => entriesOn(pageId, d).filter(e => e.stationKey === station)).flatMap(e =>
        members.filter(m => served(e).some(p => p.id === m.id))
          .map(m => ({ m, last: choiceFor(past, m.mrn, e.dayOfWeek, week) }))
          // One left off some days stays off there
          .map(({ m, last }) => row(e, m.mrn, last?.shown ?? true, members.indexOf(m))));
      const mergeKey = `afo|${pageId}|${station}`;
      if (!record(rows)) dropPending(k => k === mergeKey);
      else onChange(deviceId, pageId, station, false, {
        summary: `Changed the order of ${name}`, mergeKey, mode: 'replace', daypart: page.daypart, day: day === 'every-day' ? undefined : day,
      });
      return;
    }
    const own1 = seq.filter(id => ownOrder.includes(id) && !view.groupOf(pageId, id));
    const next = own1[own1.indexOf(moved) + 1];
    const from = ownOrder.indexOf(moved);
    const without = ownOrder.filter(id => id !== moved);
    const to = next === undefined ? without.length : without.indexOf(next);
    const after = [...without.slice(0, to), moved, ...without.slice(to)];
    // Each station stays between the same products, with the moved one on the side it was dropped
    const places = new Map<string, number>();
    for (const s of filled.stations.filter(x => x.pageId === pageId)) {
      const at = seq.findIndex(id => view.groupOf(pageId, id) === s.key);
      if (at < 0) continue;
      const above = seq.slice(0, at).filter(id => own1.includes(id)).pop();
      places.set(s.key, above === undefined ? 0 : after.indexOf(above) + 1);
    }
    update(d => ({ ...d, entries: d.entries.map(e => (e.daypart === page.daypart && scope.includes(e.dayOfWeek) && places.has(e.stationKey)
      ? { ...e, place: places.get(e.stationKey)! } : e)) }));
    if (from !== to) own.reorder(deviceId, pageId, from, to);
    else {
      const crossed = filled.stations.find(s => s.pageId === pageId && places.has(s.key)
        && draft.entries.some(e => isStation(pageId, s.key, s.days)(e) && e.place !== places.get(s.key)));
      if (crossed) changeStations(pageId, crossed.key, `Moved Auto Fill ${crossed.name}`, crossed.days, draftRef.current.entries, 'afm');
    }
  };

  return { device: filled.device, toggles: filled.toggles, view, add, remove, toggle, setDays, reorder };
}
