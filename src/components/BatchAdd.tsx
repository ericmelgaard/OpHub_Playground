import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Clock, RotateCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SaveButton } from './SaveButton';
import { sendNow, useLabelSyncStates } from '../lib/labelSync';
import { Device, MenuItem, ProductVariant } from '../types';
import { deviceName } from '../lib/deviceName';
import { daypartColor } from '../lib/daypartColors';
import { SyncStatus } from './SyncStatus';
import { BatchFit, BatchPlacement, StationLeftovers, canTake, fitText } from '../lib/batchAdd';
import { STATION } from '../lib/fieldNames';
import { variantValues } from '../lib/variants';
import { money } from './ProductVariants';

// Select several labels in the label picker (Products → Choose a label → Select several), then
// check and save. See "Adding to several labels" in CLAUDE.md.

const COLUMNS = 'lg:grid-cols-[44px_2fr_2fr_160px]';

export function BatchLabelList({ labels, fits, selected, onToggle, daypart }: {
  labels: Device[];
  fits: Map<string, BatchFit>;
  selected: Set<string>;
  onToggle: (id: string) => void;
  daypart: string;
}) {
  if (labels.length === 0) {
    return <p className="text-sm text-gray-500 dark:text-gray-400 py-10 text-center">No labels match your search and filters.</p>;
  }
  return (
    <div>
      <div className={`hidden lg:grid ${COLUMNS} gap-3 px-4 pb-2 mb-2 border-b border-gray-200 dark:border-gray-700 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400`}>
        <span />
        <span>Label</span>
        <span>{daypart} page</span>
        <span>Status</span>
      </div>
      <div className="space-y-1">
        {labels.map(label => {
          const fit = fits.get(label.id) ?? { kind: 'no-page' as const };
          const ok = canTake(fit);
          const on = selected.has(label.id);
          const warn = ok && fit.full;
          return (
            <button
              key={label.id}
              type="button"
              data-label-id={label.id}
              aria-pressed={on}
              disabled={!ok}
              onClick={() => onToggle(label.id)}
              className={`w-full grid grid-cols-[44px_1fr] ${COLUMNS} gap-3 items-center px-4 min-h-[52px] py-2 rounded-lg border text-left transition-colors ${
                !ok
                  ? 'border-dashed border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800/40 cursor-not-allowed'
                  : on
                    ? 'border-sky-400 dark:border-sky-600 bg-sky-50 dark:bg-sky-900/30'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-sky-300 dark:hover:border-sky-700'
              }`}
            >
              <span className={`h-6 w-6 rounded-full flex items-center justify-center border-2 ${
                !ok ? 'border-dashed border-gray-300 dark:border-gray-600'
                  : on ? 'bg-brand-action border-brand-action' : 'border-gray-300 dark:border-gray-500'
              }`}>
                {on && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-medium truncate ${ok ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>{deviceName(label)}</span>
                <span className={`lg:hidden block text-xs truncate ${warn ? 'text-amber-700 dark:text-amber-300' : 'text-gray-500 dark:text-gray-400'}`}>{fitText(fit, daypart)}</span>
              </span>
              <span className={`hidden lg:block text-sm truncate ${
                warn ? 'text-amber-700 dark:text-amber-300' : ok ? 'text-gray-700 dark:text-gray-300' : 'text-gray-500 dark:text-gray-400'
              }`}>{fitText(fit, daypart)}</span>
              <span className="hidden lg:block"><SyncStatus deviceId={label.id} compact /></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// The top bar while selecting: count, what's being added, Select all / Clear, and the next step
export function BatchSelectBar({ count, selectable, blocked, summary, daypart, onSelectAll, onClear, onLeave, onNext }: {
  count: number;
  selectable: number;
  blocked: number;
  summary: string;
  daypart: string;
  onSelectAll: () => void;
  onClear: () => void;
  onLeave: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 sm:px-6 py-3 border-b border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 flex-wrap">
      <button
        onClick={onLeave}
        aria-label="Stop selecting"
        className="h-12 w-12 -ml-2 flex items-center justify-center rounded-full text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50"
      >
        <X className="h-5 w-5" />
      </button>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-sky-900 dark:text-sky-100">{count} selected</h2>
        <p className="flex items-center gap-1.5 text-sm text-sky-700 dark:text-sky-300 truncate">
          <span className={`h-2 w-2 rounded-full ${daypartColor(daypart).solid}`} />
          {summary}
        </p>
      </div>
      <div className="hidden sm:block w-px h-8 bg-sky-200 dark:bg-sky-800 mx-1" />
      <Button variant="outline" size="sm" className="h-12" onClick={onSelectAll} disabled={selectable === 0}>
        Select all {selectable}
      </Button>
      <Button variant="ghost" size="sm" className="h-12 text-sky-700 dark:text-sky-300" onClick={onClear} disabled={count === 0}>
        Clear
      </Button>
      {blocked > 0 && <span className="text-sm text-gray-500 dark:text-gray-400">{blocked} can't take it</span>}
      <div className="flex-1" />
      <Button className="h-12 px-5" onClick={onNext} disabled={count === 0}>
        Add to {count} {count === 1 ? 'label' : 'labels'}
      </Button>
    </div>
  );
}

const PLACEMENTS: { value: BatchPlacement; title: string; note: string }[] = [
  { value: 'end', title: 'At the end', note: "After what's there, like any add" },
  { value: 'top', title: 'At the top', note: 'Shows first; on full pages the last item waits' },
  { value: 'clear', title: 'Clear the page first', note: '' },
];

// The right-side panel both steps use: header (title, daypart · scope, actions, close) and a body.
// Tapping off it or Esc closes it, like the product sheet; there's no Back.
function BatchPanel({ label, title, daypart, scope, actions, busy, onClose, children }: {
  label: string;
  title: string;
  daypart: string;
  scope: string;
  actions?: ReactNode;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  // To the top level: the label picker sits under the header bar, and anything inside it would too
  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 bg-black/40" onClick={busy ? undefined : onClose} />
      <div className="relative w-full md:w-[520px] h-full bg-white dark:bg-gray-900 shadow-xl flex flex-col product-sheet-in">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200 dark:border-gray-700 safe-area-top">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white truncate">{title}</h2>
            <p className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
              <span className={`h-2 w-2 rounded-full ${daypartColor(daypart).solid}`} />
              {daypart} · {scope}
            </p>
          </div>
          {actions}
          <button
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="h-12 w-12 -mr-2 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Check before adding: what happens on each label, where it goes on the page, then Save
export function BatchConfirmPanel({ item, stations, station, onStation, stays, daypart, scope, chosen, fits, notAdded, otherPending, placement, onPlacement, saving, error, onClose, onDiscard, onSave }: {
  item: MenuItem;
  // Served at several: one is picked for every label before saving
  stations: { key: string; variant: ProductVariant }[];
  station: string | null;
  onStation: (key: string) => void;
  // What stations that add everything keep on the pages when they're cleared first
  stays: StationLeftovers['stays'];
  daypart: string;
  // "Every day · this week"
  scope: string;
  chosen: Device[];
  fits: Map<string, BatchFit>;
  // Labels shown but left out because they can't take it
  notAdded: { noPage: number; already: number };
  // Chosen labels that have other edits not saved yet (they stay pending)
  otherPending: string[];
  placement: BatchPlacement;
  onPlacement: (p: BatchPlacement) => void;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  // Discard changes: clears the selection
  onDiscard: () => void;
  onSave: () => void;
}) {
  const productName = item.name;
  const asks = stations.length > 0 && station === null;
  const fitsOf = chosen.map(d => fits.get(d.id)).filter((f): f is Extract<BatchFit, { kind: 'page' | 'only-page' }> => !!f && canTake(f));
  const onPage = fitsOf.filter(f => f.kind === 'page').length;
  const onlyPage = fitsOf.filter(f => f.kind === 'only-page');
  const onlyDayparts = [...new Set(onlyPage.map(f => f.daypart))].join(', ');
  const waiting = placement === 'clear' ? [] : chosen.filter(d => {
    const f = fits.get(d.id);
    return f && canTake(f) && f.full;
  });
  const removed = fitsOf.reduce((n, f) => n + f.count, 0) - stays.length;
  const stayAt = [...new Set(stays.map(s => s.stationName))];
  const pages = fitsOf.length;
  const leftOut = notAdded.noPage + notAdded.already;
  const n = chosen.length;

  return (
    <BatchPanel
      label={`Add ${productName} to ${n} labels`}
      title={`Add ${productName} to ${n} ${n === 1 ? 'label' : 'labels'}?`}
      daypart={daypart}
      scope={scope}
      busy={saving}
      onClose={onClose}
      actions={<SaveButton count={n} noun="label" saving={saving} waiting={asks ? `Pick the ${STATION.one} first` : undefined} onSave={onSave} onDiscard={onDiscard} />}
    >
          {error && (
            <div role="alert" className="px-3 py-2 rounded-lg border text-sm bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800">{error}</div>
          )}

          <div className="space-y-1">
            {onPage > 0 && (
              <SummaryRow tone="done" label={`On their ${daypart} page`} count={onPage} />
            )}
            {onlyPage.length > 0 && (
              <SummaryRow tone="neutral" label={`On their only page (${onlyDayparts})`} count={onlyPage.length} />
            )}
            {waiting.length > 0 && placement === 'end' && (
              <SummaryRow
                tone="wait"
                label={`Will wait: the page is full on ${waiting.length === 1 ? deviceName(waiting[0]) : `${waiting.length} labels`}`}
                count={waiting.length}
              />
            )}
            {waiting.length > 0 && placement === 'top' && (
              <SummaryRow
                tone="wait"
                label={`Shows first; the last item waits on ${waiting.length === 1 ? deviceName(waiting[0]) : `${waiting.length} labels`}`}
                count={waiting.length}
              />
            )}
            {leftOut > 0 && (
              <div className="mt-2 px-3 py-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
                <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">Not added to {leftOut} shown</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  {[
                    notAdded.noPage > 0 && `${notAdded.noPage} ${notAdded.noPage === 1 ? 'has' : 'have'} no ${daypart} page`,
                    notAdded.already > 0 && `${notAdded.already} already ${notAdded.already === 1 ? 'has' : 'have'} ${productName}`,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
            )}
          </div>

          {stations.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-gray-900 dark:text-white mb-2">
                Which {STATION.one} it's served at
                {asks && <span className="ml-2 text-xs font-medium text-amber-700 dark:text-amber-300">Pick one to save</span>}
              </legend>
              {stations.map(({ key, variant }) => {
                const { name, price } = variantValues(item, variant);
                return (
                  <OptionRow
                    key={key}
                    name="batch-station"
                    on={station === key}
                    onPick={() => onStation(key)}
                    title={variant.station}
                    note={name.from !== 'product' ? `As “${name.value}”` : undefined}
                    end={parseFloat(price.value) > 0 ? money(price.value) : undefined}
                  />
                );
              })}
            </fieldset>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-900 dark:text-white mb-2">Where it goes on each page</legend>
            {PLACEMENTS.map(p => {
              const note = p.value === 'clear'
                ? `Removes ${removed} ${removed === 1 ? 'item' : 'items'} from ${pages} ${pages === 1 ? 'page' : 'pages'}`
                  + (stays.length ? `. ${stays.length} ${stays.length === 1 ? 'stays' : 'stay'}: Auto Fill adds everything from ${stayAt.join(', ')}` : '')
                : p.note;
              return (
                <OptionRow
                  key={p.value}
                  name="batch-placement"
                  on={placement === p.value}
                  onPick={() => onPlacement(p.value)}
                  title={p.title}
                  note={note}
                  danger={p.value === 'clear'}
                />
              );
            })}
          </fieldset>

          {otherPending.length > 0 && (
            <div className="px-3 py-2.5 rounded-lg border text-sm bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800">
              {otherPending.length === 1 ? `${otherPending[0]} has` : `${otherPending.length} of these labels have`} other changes not saved yet.
              Save here saves {productName} only; those stay pending.
            </div>
          )}
    </BatchPanel>
  );
}

function OptionRow({ name, on, onPick, title, note, end, danger = false }: {
  name: string;
  on: boolean;
  onPick: () => void;
  title: string;
  note?: string;
  // At the right, like a price
  end?: string;
  danger?: boolean;
}) {
  return (
    <label
      className={`flex items-center gap-3 min-h-[56px] px-3.5 rounded-lg border cursor-pointer transition-colors ${
        on ? 'border-2 border-sky-500 bg-sky-50 dark:bg-sky-950/60' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
      }`}
    >
      <input type="radio" name={name} checked={on} onChange={onPick} className="h-4 w-4 text-sky-600 focus:ring-sky-600" />
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-medium text-gray-900 dark:text-white">{title}</span>
        {note && <span className={`block text-xs ${danger ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}>{note}</span>}
      </span>
      {end && <span className="text-sm tabular-nums text-gray-700 dark:text-gray-200">{end}</span>}
    </label>
  );
}

export interface BatchResult {
  // The labels it was saved to, and the ones it couldn't be saved to
  saved: Device[];
  failed: Device[];
  // Saved for this week, so the labels sync now and their sync status is shown. A later week
  // has nothing to send yet: each label just reads Saved.
  live: boolean;
}

// After Save the same panel shows how each label is doing. Close it any time; syncing carries on.
export function BatchResultPanel({ productName, daypart, scope, result, retrying, onRetrySave, onClose }: {
  productName: string;
  daypart: string;
  scope: string;
  result: BatchResult;
  retrying: boolean;
  // Save again to the labels it couldn't be saved to
  onRetrySave: () => void;
  onClose: () => void;
}) {
  const { saved, failed, live } = result;
  const states = useLabelSyncStates(saved.map(d => d.id));
  const synced = states.filter(s => s === 'synced').length;
  const syncing = states.filter(s => s === 'syncing').length;
  const syncFailed = states.filter(s => s === 'failed').length;
  const n = saved.length;
  // Sync failures first, then the ones still syncing
  const rank = (i: number) => (states[i] === 'failed' ? 0 : states[i] === 'syncing' ? 1 : 2);
  const rows = live
    ? saved.map((d, i) => ({ d, i })).sort((a, b) => rank(a.i) - rank(b.i)).map(r => r.d)
    : saved;

  return (
    <BatchPanel
      label={`${productName} on ${n} labels`}
      title={`${productName} on ${n} ${n === 1 ? 'label' : 'labels'}`}
      daypart={daypart}
      scope={scope}
      busy={retrying}
      onClose={onClose}
    >
      {failed.length > 0 && (
        <div role="alert" className="flex items-center gap-3 px-3 py-2.5 rounded-lg border text-sm bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          <span className="flex-1 min-w-0">
            Not saved to {failed.length === 1 ? deviceName(failed[0]) : `${failed.length} labels`}
            {failed.length > 1 && <span className="block text-xs truncate">{failed.map(deviceName).join(', ')}</span>}
          </span>
          <Button variant="outline" size="sm" className="h-9 gap-1.5 flex-shrink-0" onClick={onRetrySave} disabled={retrying}>
            <RotateCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
            Try again
          </Button>
        </div>
      )}

      {n > 0 && (live ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap min-h-[32px]">
            {synced > 0 && <SyncCount tone="synced" label={`${synced} synced`} />}
            {syncing > 0 && <SyncCount tone="syncing" label={`${syncing} syncing`} />}
            {syncFailed > 0 && <SyncCount tone="failed" label={`${syncFailed} sync failed`} />}
            {syncFailed > 0 && (
              <Button
                variant="destructive"
                size="sm"
                className="h-8 ml-auto gap-1.5"
                onClick={() => saved.forEach((d, i) => { if (states[i] === 'failed') sendNow(d.id); })}
              >
                <RotateCw className="h-4 w-4" />
                Retry failed
              </Button>
            )}
          </div>
          <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden" aria-hidden>
            <div className="h-full bg-sky-500 transition-all duration-300" style={{ width: `${(synced / n) * 100}%` }} />
          </div>
        </div>
      ) : (
        <SummaryRow tone="done" label={`Saved to ${n} ${n === 1 ? 'label' : 'labels'}`} count={n} />
      ))}

      <div className="space-y-1">
        {rows.map(d => (
          <div key={d.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gray-100 dark:border-gray-700/50">
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-gray-900 dark:text-white truncate">{deviceName(d)}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{d.location}</span>
            </span>
            {live ? (
              <SyncStatus deviceId={d.id} compact showActions />
            ) : (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                Saved
              </span>
            )}
          </div>
        ))}
      </div>
    </BatchPanel>
  );
}

function SyncCount({ tone, label }: { tone: 'synced' | 'syncing' | 'failed'; label: string }) {
  const styles = {
    synced: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    syncing: 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    failed: 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  }[tone];
  return <span className={`px-2.5 py-1 rounded-full border text-xs font-medium tabular-nums ${styles}`}>{label}</span>;
}

function SummaryRow({ tone, label, count }: { tone: 'done' | 'neutral' | 'wait'; label: string; count: number }) {
  const styles = {
    done: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
    neutral: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300',
    wait: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
  }[tone];
  const Icon = tone === 'wait' ? Clock : Check;
  return (
    <div className="flex items-center gap-3 min-h-[44px]">
      <span className={`h-7 w-7 rounded-full flex items-center justify-center flex-shrink-0 ${styles}`}>
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 text-sm text-gray-700 dark:text-gray-200">{label}</span>
      <span className="text-sm font-semibold text-gray-900 dark:text-white">{count}</span>
    </div>
  );
}
