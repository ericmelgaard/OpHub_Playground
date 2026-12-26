import { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { MenuItem } from '../types';
import { DAY_ABBR } from '../lib/availability';
import { daypartColor } from '../lib/daypartColors';
import { stationKey } from '../lib/stations';
import { keptValues, placementsOf, type LabelPlacement } from '../lib/sectionLabels';
import { STATION } from '../lib/fieldNames';
import { newStation, type OnLabels, type ServedEntry, type ServedField, type ServedStation, type ServedValues } from '../lib/servedAt';
import { WEEK_ORDER } from '../lib/weekSchedule';
import { DayLetters, FromTag, VariantList, money, type ServedRow } from './ProductVariants';
import { RichText } from './RichText';
import { RichTextEditor } from './RichTextEditor';

// A custom product's Served at, one per section with its dayparts inside (menu platform spec 2.16,
// D129–D135; the data and its rules are in lib/servedAt.ts). The list looks like a source product's;
// changes are made in its window. Removing a section or daypart that labels use asks what happens there
// (D131); labels change when the product is saved (lib/sectionLabels.ts).

type Values = ServedValues;

// source: whose meal station it is; none = Any section, or one made here
export interface StationChoice { key: string; name: string; dayparts: string[]; source?: string }
// The store's sections: the source's stations with the dayparts each serves, then those made here for
// other products, by name
export function stationChoices(menuItems: MenuItem[], source: string): StationChoice[] {
  const byKey = new Map<string, StationChoice>();
  const made = new Map<string, StationChoice>();
  for (const s of menuItems.flatMap(i => i.servedAt ?? [])) {
    if (s.key && !s.removed) made.set(s.key, { key: s.key, name: s.name, dayparts: [] });
  }
  for (const v of menuItems.flatMap(i => i.variants ?? [])) {
    if (v.section !== undefined) continue;
    const key = stationKey(v.station);
    if (!key) continue;
    const c = byKey.get(key) ?? { key, name: v.station.trim(), dayparts: [], source };
    if (!c.dayparts.includes(v.daypart)) c.dayparts.push(v.daypart);
    byKey.set(key, c);
  }
  const byName = (a: StationChoice, b: StationChoice) => a.name.localeCompare(b.name);
  return [...[...made.values()].filter(c => !byKey.has(c.key)).sort(byName), ...[...byKey.values()].sort(byName)];
}

const plural = (n: number) => `${n} ${n === 1 ? 'label' : 'labels'}`;
const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every(d => b.includes(d));
const panel = 'rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800';

// ---------- The list, the same as a source product's ----------

// Its stations as rows; the ones being removed are left out
export function servedRows(stations: ServedStation[], product: { price: string }): ServedRow[] {
  return stations.filter(s => !s.removed).map(s => {
    const on = s.entries.filter(e => e.on);
    const base = s.local.price ?? product.price;
    const other = on.filter(e => e.local.price && money(e.local.price) !== money(base));
    const same = on.every(e => money(e.local.price ?? base) === money(on[0].local.price ?? base));
    return {
      key: s.key,
      station: s.name,
      dayparts: on.map(e => e.daypart),
      all: on.length === s.entries.length,
      days: on.length > 0 && on.every(e => sameDays(e.days, on[0].days)) ? on[0].days : null,
      own: s.local.name ? `“${s.local.name}”` : undefined,
      price: same && on.length ? on[0].local.price ?? base : base,
      ownPrice: on.some(e => money(e.local.price ?? base) !== money(product.price)),
      extra: same || other.length === 0 ? undefined
        : other.length === 1 ? `${other[0].daypart} ${money(other[0].local.price!)}` : `${other.length} other prices`,
    };
  });
}

// What one station shows, for the product's sheet
export function ServedAtDetails({ station, product }: { station: ServedStation; product: Record<ServedField, string> }) {
  const on = station.entries.filter(e => e.on);
  const own = on.filter(e => e.days.length < 7 || Object.keys(e.local).length > 0);
  const from = (f: ServedField) => <FromTag from={station.local[f] !== undefined ? 'variant' : 'product'} />;
  const description = station.local.description ?? product.description;
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-gray-500 dark:text-gray-400">Name</dt>
        <dd className="text-gray-900 dark:text-white min-w-0 flex items-center"><span className="truncate">{station.local.name ?? product.name}</span>{from('name')}</dd>
        <dt className="text-gray-500 dark:text-gray-400">{STATION.title}</dt>
        <dd className="text-gray-900 dark:text-white min-w-0 truncate">{station.name}</dd>
        {own.map(e => (
          <div key={e.daypart} className="contents">
            <dt className="text-gray-500 dark:text-gray-400">{e.daypart}</dt>
            <dd className="text-gray-900 dark:text-white min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
              {e.local.name && <span className="truncate">“{e.local.name}”</span>}
              {e.local.price && <span className="tabular-nums">{money(e.local.price)}</span>}
              <DayLetters days={e.days} />
            </dd>
          </div>
        ))}
      </dl>
      {description && <RichText value={description} className="text-sm text-gray-600 dark:text-gray-300 leading-6 space-y-2" />}
    </div>
  );
}

// ---------- Changing a custom product's: everything is in the edit window ----------

export function ServedAtEditor({ stations, onChange, product, item, opened, labels, choices, dayparts, highlight }: {
  stations: ServedStation[];
  onChange: (next: ServedStation[]) => void;
  product: Record<ServedField, string>;
  // Label pages the product is on
  // The product as saved, with its sections then, and the label pages it's on; null = not known (yet)
  item: MenuItem | null;
  opened: ServedStation[];
  labels: LabelPlacement[] | null;
  // The source's stations
  choices: StationChoice[];
  // Every daypart it can be offered at
  dayparts: string[];
  // The one the page was opened for (its key)
  highlight?: string | null;
}) {
  // The station being edited (its key), a new one, or picking one to add
  const [editing, setEditing] = useState<{ station: ServedStation; isNew?: boolean } | 'pick' | null>(null);
  const active = stations.filter(s => !s.removed);
  const pending = stations.filter(s => s.removed === 'pending');

  const labelsOf = (s: ServedStation, daypart?: string) => (item && labels ? placementsOf(item, opened, labels, s, daypart) : []);
  const patch = (key: string, p: Partial<ServedStation>) => onChange(stations.map(s => (s.key === key ? { ...s, ...p } : s)));

  // Stations not in use yet: Any section, its own that aren't the source's, then the source's
  const free = [
    { key: '', name: STATION.any, dayparts: [] },
    ...stations.filter(s => s.key && !choices.some(c => c.key === s.key)).map(s => ({ key: s.key, name: s.name, dayparts: [] })),
    ...choices,
  ].filter(c => !active.some(s => s.key === c.key));
  const startNew = (c: StationChoice) => {
    // Removed before: its days and prices come back
    const before = stations.find(s => s.key === c.key);
    const known = c.dayparts.some(d => dayparts.includes(d));
    setEditing({
      station: before ? { ...before, removed: undefined, onLabels: undefined } : newStation(c.key ? c.name : null, dayparts, d => !known || c.dayparts.includes(d)),
      isNew: true,
    });
  };
  const finish = (was: ServedStation, edited: ServedStation, isNew?: boolean) => {
    // Changed to another section: its labels go along
    const origin = was.was ?? was.key;
    const next = isNew ? edited : { ...edited, was: origin === edited.key ? undefined : origin };
    // A removed station with the same name gives way to this one
    const rest = stations.filter(s => s.key !== next.key || (!isNew && s.key === was.key));
    onChange(isNew ? [...rest, next] : rest.map(s => (s.key === was.key ? next : s)));
    setEditing(null);
  };

  return (
    <>
      <VariantList
        rows={servedRows(stations, product)}
        value={highlight}
        onEdit={key => setEditing({ station: stations.find(s => s.key === key && !s.removed)! })}
      />
      {pending.map(s => {
        const n = countLabels(labelsOf(s));
        return (
          <div key={s.key} className="flex items-center gap-3 pl-3 pr-1 min-h-[52px] rounded-lg border border-dashed border-gray-200 dark:border-gray-700">
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-gray-500 dark:text-gray-400 truncate">{s.name}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">Removed{labelNote(s.onLabels, n)}</span>
            </span>
            <Button type="button" variant="ghost" className="h-12 px-4" onClick={() => patch(s.key, { removed: undefined, onLabels: undefined })}>Undo</Button>
          </div>
        );
      })}
      <Button type="button" variant="open" className="h-12 px-4 gap-2" onClick={() => setEditing('pick')}>
        <Plus className="h-4 w-4" /> Add {STATION.one}
      </Button>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Where it's offered when you add items to a label. Putting it on a label is what schedules it.
      </p>

      {editing === 'pick' && (
        <Modal title={`Add ${STATION.one}`} onClose={() => setEditing(null)}>
          <StationPicker choices={free} taken={active.map(s => s.key)} onPick={startNew} />
        </Modal>
      )}
      {editing && editing !== 'pick' && (
        <StationWindow
          key={`${editing.isNew}|${editing.station.key}`}
          station={editing.station}
          isNew={editing.isNew}
          product={product}
          choices={free.filter(c => c.key !== editing.station.key)}
          taken={active.map(s => s.key)}
          removable={active.some(s => s.key !== editing.station.key)}
          labelsAt={labelsOf}
          keptAs={(next, at) => item ? keptValues(item, stations.map(s => (s.key === editing.station.key ? next : s)), at, product) : []}
          onCancel={() => setEditing(null)}
          onDone={next => finish(editing.station, next, editing.isNew)}
          onRemove={next => {
            onChange(stations.map(s => (s.key === editing.station.key ? { ...s, ...next, removed: 'pending' } : s)));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

const countLabels = (at: LabelPlacement[]) => new Set(at.map(p => p.deviceId)).size;
const labelNote = (choice: OnLabels | undefined, n: number) =>
  !choice || !n ? '' : choice === 'remove' ? ` · comes off ${plural(n)} when you save` : ` · stays on ${plural(n)}`;

const FIELDS = ['name', 'price', 'description'] as const;
const norm = (f: ServedField, v: string) => f === 'price' ? (v.trim() ? (parseFloat(v) || 0).toFixed(2) : '') : v.trim();
type Inherited = (f: ServedField) => { value: string; from: string };
const fill = (local: Values, inherited: Inherited) =>
  Object.fromEntries(FIELDS.map(f => [f, local[f] ?? norm(f, inherited(f).value)])) as Record<ServedField, string>;
// Only what differs from what it inherits; blank = inherited
const localOf = (values: Record<ServedField, string>, inherited: Inherited): Values =>
  Object.fromEntries(FIELDS.filter(f => norm(f, values[f]) !== '' && norm(f, values[f]) !== norm(f, inherited(f).value)).map(f => [f, norm(f, values[f])]));

// One station: which one it is, its values, and its dayparts. A daypart's own days and values, and
// choosing the station, each take the window's place and come back to it.
function StationWindow({ station, isNew, product, choices, taken, removable, labelsAt, keptAs, onCancel, onDone, onRemove }: {
  station: ServedStation;
  isNew?: boolean;
  product: Record<ServedField, string>;
  choices: StationChoice[];
  taken: string[];
  // Another station is left without this one
  removable: boolean;
  // The label pages using it (one daypart, or all), and what they'd show once it's gone
  labelsAt: (station: ServedStation, daypart?: string) => LabelPlacement[];
  keptAs: (next: ServedStation, at: LabelPlacement[]) => string[];
  onCancel: () => void;
  onDone: (next: ServedStation) => void;
  onRemove: (next: Partial<ServedStation>) => void;
}) {
  const fromProduct: Inherited = f => ({ value: product[f], from: 'the product' });
  const [which, setWhich] = useState({ key: station.key, name: station.name });
  const [values, setValues] = useState(() => fill(station.local, fromProduct));
  const [entries, setEntries] = useState(station.entries);
  const [view, setView] = useState<'station' | 'pick' | { edit: string } | { remove: string | null }>('station');
  const local = localOf(values, fromProduct);
  const fromStation: Inherited = f => local[f] !== undefined ? { value: local[f]!, from: which.name } : fromProduct(f);
  const patchEntry = (daypart: string, p: Partial<ServedEntry>) => setEntries(prev => prev.map(e => (e.daypart === daypart ? { ...e, ...p } : e)));
  const back = () => setView('station');
  const onCount = entries.filter(e => e.on).length;

  const pick = (c: StationChoice) => {
    setWhich({ key: c.key, name: c.name });
    back();
  };

  if (view === 'pick') {
    return (
      <Modal title={`Change ${STATION.one}`} onClose={back}>
        <StationPicker choices={choices.filter(c => c.key !== which.key)} taken={taken} onPick={pick} />
      </Modal>
    );
  }
  if (typeof view === 'object' && 'remove' in view) {
    // One daypart, or the whole section
    const daypart = view.remove;
    const at = labelsAt({ ...station, entries }, daypart ?? undefined);
    const next: ServedStation = daypart
      ? { ...station, entries: entries.map(e => (e.daypart === daypart ? { ...e, on: false } : e)) }
      : { ...station, entries, removed: 'pending' };
    return (
      <RemovePrompt
        title={daypart ? `Remove ${daypart} from ${which.name}?` : `Remove ${which.name}?`}
        at={at}
        kept={keptAs(next, at)}
        onCancel={back}
        onPick={onLabels => {
          if (!daypart) { onRemove({ entries, onLabels }); return; }
          patchEntry(daypart, { on: false, onLabels });
          back();
        }}
      />
    );
  }
  if (typeof view === 'object') {
    const entry = entries.find(e => e.daypart === view.edit)!;
    return (
      <DaypartView
        title={`${which.name} · ${entry.daypart}`}
        entry={entry}
        inherited={fromStation}
        onBack={back}
        onDone={(days, own) => { patchEntry(entry.daypart, { days, local: own }); back(); }}
      />
    );
  }
  const base = fromStation('price').value;
  return (
    <Modal title={isNew ? `Add ${which.name}` : `Edit for ${which.name}`} onClose={onCancel}>
      <div className="p-4 space-y-5 overflow-y-auto min-h-0">
        <div className="space-y-1.5">
          <Label>{STATION.title}</Label>
          <button type="button" onClick={() => setView('pick')} className={`${panel} w-full h-12 px-3 flex items-center gap-2 text-left hover:border-sky-300 dark:hover:border-sky-700`}>
            <span className="flex-1 min-w-0 truncate text-sm text-gray-900 dark:text-white">{which.name}</span>
            <span className="text-sm text-sky-700 dark:text-sky-400">Change</span>
          </button>
        </div>
        <ValueFields values={values} onChange={setValues} inherited={fromProduct} />
        <div className="space-y-1.5">
          <Label>Dayparts</Label>
          <ul className={`${panel} divide-y divide-gray-100 dark:divide-gray-700/50`}>
            {entries.map(e => {
              const last = e.on && onCount === 1;
              const n = countLabels(labelsAt(station, e.daypart));
              return (
                <li key={e.daypart} className="flex items-center gap-1 pr-1">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={e.on}
                    aria-label={e.daypart}
                    disabled={last}
                    title={last ? `At least one stays. To stop serving it here, remove the ${STATION.one}.` : undefined}
                    onClick={() => {
                      if (e.on && n) setView({ remove: e.daypart });
                      else patchEntry(e.daypart, { on: !e.on, onLabels: undefined });
                    }}
                    className="flex-1 min-w-0 min-h-[60px] pl-3 pr-2 py-2 flex items-center gap-3 text-left disabled:cursor-not-allowed"
                  >
                    <span className={`h-6 w-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${
                      e.on ? 'bg-brand-action border-brand-action text-white' : 'border-gray-300 dark:border-gray-600'} ${last ? 'opacity-50' : ''}`}>
                      {e.on && <Check className="h-4 w-4" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`flex items-center gap-2 text-sm font-medium ${e.on ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>
                        <span className={`h-2 w-2 rounded-full flex-shrink-0 ${daypartColor(e.daypart).solid}`} />
                        {e.daypart}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                        {e.on ? (
                          <>
                            <DayLetters days={e.days} />
                            {e.local.name && <span className="truncate">“{e.local.name}”</span>}
                            {n > 0 && <span>On {plural(n)}</span>}
                          </>
                        ) : `Not served${labelNote(e.onLabels, n)}`}
                      </span>
                    </span>
                  </button>
                  {e.on && (
                    <>
                      <span className="text-right flex-shrink-0">
                        <span className="block text-sm tabular-nums text-gray-700 dark:text-gray-200">{money(e.local.price ?? base)}</span>
                        {e.local.price && <span className="block text-[11px] text-gray-500 dark:text-gray-400">Own price</span>}
                      </span>
                      <Button type="button" variant="ghost" size="icon" onClick={() => setView({ edit: e.daypart })} aria-label={`Edit ${e.daypart}`} title={`Edit ${e.daypart}`} className="h-12 w-12 flex-shrink-0">
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="flex items-center gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
        {!isNew && (
          <Button
            type="button"
            variant="ghost"
            disabled={!removable}
            title={removable ? undefined : `At least one ${STATION.one} stays. Change it, or add another first.`}
            onClick={() => (labelsAt({ ...station, entries }).length ? setView({ remove: null }) : onRemove({ entries }))}
            className="h-12 px-4 gap-2"
          >
            <Trash2 className="h-4 w-4" /> Remove
          </Button>
        )}
        <span className="flex-1" />
        <Button type="button" variant="outline" onClick={onCancel} className="h-12 px-5">Cancel</Button>
        <Button type="button" onClick={() => onDone({ ...station, ...which, local, entries })} className="h-12 px-6">{isNew ? 'Add' : 'Done'}</Button>
      </div>
    </Modal>
  );
}

// Removing something labels use (D131): which ones and when, and what either answer does there.
// Nothing changes until the product is saved.
function RemovePrompt({ title, at, kept, onCancel, onPick }: {
  title: string;
  at: LabelPlacement[];
  kept: string[];
  onCancel: () => void;
  onPick: (choice: OnLabels) => void;
}) {
  const byLabel = new Map<string, { label: string; when: Set<string> }>();
  for (const p of at) {
    const l = byLabel.get(p.deviceId) ?? { label: p.label, when: new Set<string>() };
    l.when.add(p.when);
    byLabel.set(p.deviceId, l);
  }
  const pages = (leaves: LabelPlacement['leaves']) => new Set(at.filter(p => p.leaves === leaves).map(p => `${p.deviceId}|${p.page}`)).size;
  const pageCount = (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`;
  const [empty, gaps] = [pages('empty'), pages('empty days')];
  const choice = 'w-full h-auto min-h-[64px] px-4 py-3 flex-col items-start gap-0.5 whitespace-normal text-left';
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="p-4 space-y-4 overflow-y-auto min-h-0">
        <div className="space-y-1.5">
          <p className="text-sm text-gray-700 dark:text-gray-200">It's on {plural(byLabel.size)}:</p>
          <ul className={`${panel} max-h-48 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-700/50`}>
            {[...byLabel].map(([id, l]) => (
              <li key={id} className="px-3 py-2 text-sm text-gray-900 dark:text-white">
                {l.label}
                <span className="block text-xs text-gray-500 dark:text-gray-400">{[...l.when].join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-2">
          <Button type="button" variant="outline" className={choice} onClick={() => onPick('remove')}>
            <span className="text-sm font-medium">Remove it there too</span>
            <span className="text-xs font-normal text-gray-500 dark:text-gray-400">
              From this week on, when you save.
              {empty > 0 && ` ${pageCount(empty)} will be left empty.`}
              {gaps > 0 && ` ${pageCount(gaps)} will be empty on some days.`}
            </span>
          </Button>
          <Button type="button" variant="outline" className={choice} onClick={() => onPick('keep')}>
            <span className="text-sm font-medium">Keep it on labels</span>
            <span className="text-xs font-normal text-gray-500 dark:text-gray-400">
              {byLabel.size === 1 ? 'It shows' : 'They show'} {kept.join(' or ')}.
            </span>
          </Button>
        </div>
      </div>
      <div className="flex justify-end gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
        <Button type="button" variant="outline" onClick={onCancel} className="h-12 px-5">Cancel</Button>
      </div>
    </Modal>
  );
}

// One daypart's days and values
function DaypartView({ title, entry, inherited, onBack, onDone }: {
  title: string;
  entry: ServedEntry;
  inherited: Inherited;
  onBack: () => void;
  onDone: (days: number[], local: Values) => void;
}) {
  const [days, setDays] = useState(new Set(entry.days));
  const [values, setValues] = useState(() => fill(entry.local, inherited));
  const allDays = days.size === 7;
  const chip = (on: boolean) => `h-12 min-w-12 px-3 rounded-full border text-sm font-medium transition-colors ${
    on ? 'bg-sky-50 dark:bg-sky-900/30 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`;
  return (
    <Modal title={title} onClose={onBack}>
      <div className="p-4 space-y-4 overflow-y-auto min-h-0">
        <div className="space-y-2">
          <Label>Days</Label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Days">
            <button type="button" aria-pressed={allDays} onClick={() => setDays(new Set(allDays ? [] : WEEK_ORDER))} className={chip(allDays)}>All</button>
            {WEEK_ORDER.map(d => (
              <button
                key={d}
                type="button"
                aria-pressed={days.has(d)}
                onClick={() => setDays(prev => { const n = new Set(prev); if (n.has(d)) n.delete(d); else n.add(d); return n; })}
                className={chip(days.has(d))}
              >
                {DAY_ABBR[d]}
              </button>
            ))}
          </div>
          {days.size === 0 && <p className="text-xs text-red-600 dark:text-red-400">Pick at least one day</p>}
        </div>
        <ValueFields values={values} onChange={setValues} inherited={inherited} />
      </div>
      <div className="flex justify-end gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
        <Button type="button" variant="outline" onClick={onBack} className="h-12 px-5">Back</Button>
        <Button type="button" onClick={() => onDone(WEEK_ORDER.filter(d => days.has(d)), localOf(values, inherited))} disabled={days.size === 0} className="h-12 px-6">Done</Button>
      </div>
    </Modal>
  );
}

// Name, price and description, each saying where it comes from
function ValueFields({ values, onChange, inherited }: {
  values: Record<ServedField, string>;
  onChange: (next: Record<ServedField, string>) => void;
  inherited: Inherited;
}) {
  const set = (f: ServedField, v: string) => onChange({ ...values, [f]: v });
  const base = (f: ServedField) => norm(f, inherited(f).value);
  const local = localOf(values, inherited);
  const mark = (f: ServedField) => local[f] !== undefined && (
    <span className="inline-flex items-center gap-1.5 ml-2 text-xs font-normal">
      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">Local</span>
      <button type="button" onClick={() => set(f, base(f))} className="text-sky-700 dark:text-sky-400 hover:underline">
        Use {inherited(f).from === 'the product' ? 'product' : inherited(f).from}
      </button>
    </span>
  );
  const hint = (f: ServedField) => (
    <p className="text-xs text-gray-500 dark:text-gray-400">
      From {inherited(f).from}{local[f] !== undefined && f !== 'description' ? `: ${f === 'price' ? money(base(f)) : base(f) || 'none'}` : ''}
    </p>
  );
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="served-name">Name{mark('name')}</Label>
        <Input id="served-name" value={values.name} onChange={e => set('name', e.target.value)} className="h-12" />
        {hint('name')}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="served-price">Price{mark('price')}</Label>
        <Input id="served-price" value={values.price} onChange={e => set('price', e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" className="h-12 tabular-nums" />
        {hint('price')}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="served-description">Description{mark('description')}</Label>
        <RichTextEditor id="served-description" value={values.description} onChange={v => set('description', v)} placeholder="None" ariaLabel="Description" />
        {hint('description')}
      </div>
    </>
  );
}

function StationPicker({ choices, taken, onPick }: {
  choices: StationChoice[];
  // Stations it's already at
  taken: string[];
  onPick: (c: StationChoice) => void;
}) {
  const [query, setQuery] = useState('');
  const key = stationKey(query);
  const matches = choices.filter(c => stationKey(c.name).includes(key));
  const exact = taken.includes(key) || choices.some(c => stationKey(c.name) === key);
  const rowClass = 'w-full min-h-[52px] px-4 py-2 flex items-center gap-3 text-left hover:bg-gray-50 dark:hover:bg-gray-700/40';
  return (
    <>
      <div className="p-4 pb-3 relative">
        <Search className="absolute left-7 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder={`Search or type a new ${STATION.one}`} aria-label={STATION.title} className="h-12 pl-10" />
      </div>
      <ul className="overflow-y-auto min-h-0 border-t border-gray-100 dark:border-gray-700/50 divide-y divide-gray-100 dark:divide-gray-700/50">
        {key && !exact && (
          <li>
            <button type="button" className={rowClass} onClick={() => onPick({ key, name: query.trim(), dayparts: [] })}>
              <Plus className="h-4 w-4 text-sky-700 dark:text-sky-400 flex-shrink-0" />
              <span className="text-sm font-medium text-gray-900 dark:text-white">Add “{query.trim()}” as a new {STATION.one}</span>
            </button>
          </li>
        )}
        {key && taken.includes(key) && <li className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">It's already at {query.trim()}</li>}
        {[...new Set(matches.map(c => c.source))].map(source => (
          <li key={source ?? ''}>
            {source && (
              <p className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-600 dark:text-gray-300">{source} meal stations</p>
            )}
            <ul className="divide-y divide-gray-100 dark:divide-gray-700/50">
              {matches.filter(c => c.source === source).map(c => (
                <li key={c.key}>
                  <button type="button" className={rowClass} onClick={() => onPick(c)}>
                    <span className="flex-1 min-w-0 text-sm text-gray-900 dark:text-white truncate">{c.name}</span>
                    {c.dayparts.map(d => (
                      <span key={d} className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 flex-shrink-0">
                        <span className={`h-2 w-2 rounded-full ${daypartColor(d).solid}`} />{d}
                      </span>
                    ))}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  // Escape closes this, not the page behind it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 pl-4 pr-2 py-2 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="h-12 w-12"><X className="h-5 w-5" /></Button>
        </div>
        {children}
      </div>
    </div>
  );
}
