import { useEffect } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Device } from '../types';
import { deviceName } from '../lib/deviceName';
import { daypartColor } from '../lib/daypartColors';
import { SyncStatus } from './SyncStatus';
import { BatchFit, BatchPlacement, canTake, fitText } from '../lib/batchAdd';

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
                  : on ? 'bg-sky-500 border-sky-500' : 'border-gray-300 dark:border-gray-500'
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
        className="h-11 w-11 -ml-2 flex items-center justify-center rounded-full text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50"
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
      <Button variant="outline" size="sm" className="h-10" onClick={onSelectAll} disabled={selectable === 0}>
        Select all {selectable}
      </Button>
      <Button variant="ghost" size="sm" className="h-10 text-sky-700 dark:text-sky-300" onClick={onClear} disabled={count === 0}>
        Clear
      </Button>
      {blocked > 0 && <span className="text-sm text-gray-500 dark:text-gray-400">{blocked} can't take it</span>}
      <div className="flex-1" />
      <Button className="h-11 px-5" onClick={onNext} disabled={count === 0}>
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

// Check before adding: what happens on each label, where it goes on the page, then Save
export function BatchConfirmPanel({ productName, daypart, scope, chosen, fits, notAdded, otherPending, placement, onPlacement, saving, error, onBack, onSave }: {
  productName: string;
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
  onBack: () => void;
  onSave: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onBack(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, saving]);

  const fitsOf = chosen.map(d => fits.get(d.id)).filter((f): f is Extract<BatchFit, { kind: 'page' | 'only-page' }> => !!f && canTake(f));
  const onPage = fitsOf.filter(f => f.kind === 'page').length;
  const onlyPage = fitsOf.filter(f => f.kind === 'only-page');
  const onlyDayparts = [...new Set(onlyPage.map(f => f.daypart))].join(', ');
  const waiting = placement === 'clear' ? [] : chosen.filter(d => {
    const f = fits.get(d.id);
    return f && canTake(f) && f.full;
  });
  const removed = fitsOf.reduce((n, f) => n + f.count, 0);
  const pages = fitsOf.length;
  const leftOut = notAdded.noPage + notAdded.already;
  const n = chosen.length;

  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label={`Add ${productName} to ${n} labels`}>
      <div className="absolute inset-0 bg-black/40" onClick={saving ? undefined : onBack} />
      <div className="relative w-full md:w-[520px] h-full bg-white dark:bg-gray-900 shadow-xl flex flex-col product-sheet-in">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-200 dark:border-gray-700 safe-area-top">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white truncate">Add {productName} to {n} {n === 1 ? 'label' : 'labels'}?</h2>
            <p className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400">
              <span className={`h-2 w-2 rounded-full ${daypartColor(daypart).solid}`} />
              {daypart} · {scope}
            </p>
          </div>
          <Button variant="outline" className="h-11" onClick={onBack} disabled={saving}>Back</Button>
          <Button className="h-11 px-4 gap-2" onClick={onSave} disabled={saving || n === 0}>
            {saving ? 'Saving…' : 'Save'}
            {!saving && <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-white/25 text-xs font-semibold">{n}</span>}
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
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

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-gray-900 dark:text-white mb-2">Where it goes on each page</legend>
            {PLACEMENTS.map(p => {
              const on = placement === p.value;
              const note = p.value === 'clear'
                ? `Removes ${removed} ${removed === 1 ? 'item' : 'items'} from ${pages} ${pages === 1 ? 'page' : 'pages'}`
                : p.note;
              return (
                <label
                  key={p.value}
                  className={`flex items-center gap-3 min-h-[56px] px-3.5 rounded-lg border cursor-pointer transition-colors ${
                    on ? 'border-2 border-sky-500 bg-sky-50 dark:bg-sky-950/60' : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
                  }`}
                >
                  <input
                    type="radio"
                    name="batch-placement"
                    checked={on}
                    onChange={() => onPlacement(p.value)}
                    className="h-4 w-4 text-sky-500 focus:ring-sky-500"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-gray-900 dark:text-white">{p.title}</span>
                    <span className={`block text-xs ${p.value === 'clear' ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}>{note}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          {otherPending.length > 0 && (
            <div className="px-3 py-2.5 rounded-lg border text-sm bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800">
              {otherPending.length === 1 ? `${otherPending[0]} has` : `${otherPending.length} of these labels have`} other changes not saved yet.
              Save here saves {productName} only; those stay pending.
            </div>
          )}
        </div>
      </div>
    </div>
  );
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
