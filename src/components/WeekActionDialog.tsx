import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Loader2, Repeat, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { addDays, shortWeekDate } from '../lib/weekSchedule';

// Schedule actions change every label at once, so each one asks first and says how many labels it
// changes. The window stays open until the change is saved, and says so when it isn't.

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const labelCountText = (n: number) => plural(n, 'label');

function Shell({ title, busy, onClose, children }: { title: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (!busy) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={busy ? undefined : onClose}>
      <div role="alertdialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} className="w-full max-w-md max-h-full overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl">
        <div className="flex items-center gap-2 pl-4 pr-2 py-2">
          <h3 className="flex-1 min-w-0 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <Button variant="ghost" size="icon" className="h-12 w-12" onClick={onClose} disabled={busy} aria-label="Close"><X className="h-5 w-5" /></Button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function useSaving(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (save: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await save();
      onClose();
    } catch (err) {
      console.error('Schedule action failed:', err);
      setFailed(true);
      setBusy(false);
    }
  };
  return { busy, failed, run };
}

function Failed() {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
      <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
      That didn’t finish, and part of it may not have changed. Try again.
    </p>
  );
}

export interface WeekAction {
  title: string;
  text: string;
  // The button that does it; none when something has to be done first
  confirm?: string;
  danger?: boolean;
  // The button that closes this and changes nothing (Cancel unless given)
  cancel?: string;
  run?: () => Promise<void>;
}

export function WeekActionDialog({ action, onClose }: { action: WeekAction; onClose: () => void }) {
  const { busy, failed, run } = useSaving(onClose);
  return (
    <Shell title={action.title} busy={busy} onClose={onClose}>
      <div className="px-4 pb-4 space-y-4">
        <p className="text-sm text-gray-600 dark:text-gray-300">{action.text}</p>
        {failed && <Failed />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" className="h-12" onClick={onClose} disabled={busy}>{action.confirm ? action.cancel ?? 'Cancel' : 'OK'}</Button>
          {action.confirm && action.run && (
            <Button variant={action.danger ? 'destructive' : 'default'} className="h-12 gap-1.5" disabled={busy} onClick={() => run(action.run!)}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {action.confirm}
            </Button>
          )}
        </div>
      </div>
    </Shell>
  );
}

const MAX_WEEKS = 12;

export interface RepeatSettings {
  every: number;
  until: string | null;
}

export function RepeatWeekDialog({ weekName, weekStart, labelCount, current, onRepeat, onStop, onClose }: {
  // "next week"
  weekName: string;
  weekStart: string;
  labelCount: number;
  // How this week repeats now, when it's the first week of a repeat
  current: RepeatSettings | null;
  onRepeat: (settings: RepeatSettings) => Promise<void>;
  // Only when a repeat reaches this week
  onStop?: () => void;
  onClose: () => void;
}) {
  const { busy, failed, run } = useSaving(onClose);
  const [every, setEvery] = useState(current?.every ?? 2);
  const [ends, setEnds] = useState(!!current?.until);
  const first = addDays(weekStart, every * 7);
  const [until, setUntil] = useState(current?.until ?? '');
  const tooEarly = ends && !!until && until < first;
  const valid = !ends || (!!until && !tooEarly);
  const coming = [1, 2, 3, 4].map(n => addDays(weekStart, n * every * 7)).filter(d => !ends || !until || d <= until);
  const next = coming.slice(0, 3);
  const field = 'h-12 px-3 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 dark:[color-scheme:dark]';

  return (
    <Shell title={`Repeat ${weekName} on ${labelCountText(labelCount)}?`} busy={busy} onClose={onClose}>
      <div className="px-4 pb-4 space-y-4">
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
          Every
          <select value={every} onChange={e => setEvery(Number(e.target.value))} aria-label="Weeks between repeats" className={field}>
            {Array.from({ length: MAX_WEEKS }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n === 1 ? 'week' : `${n} weeks`}</option>)}
          </select>
        </label>
        <fieldset className="text-sm text-gray-700 dark:text-gray-200">
          <legend className="sr-only">When it ends</legend>
          <label className="flex items-center gap-2 h-12">
            <input type="radio" name="repeat-ends" checked={!ends} onChange={() => setEnds(false)} className="h-5 w-5" />
            Until someone stops it
          </label>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 h-12">
              <input type="radio" name="repeat-ends" checked={ends} onChange={() => setEnds(true)} className="h-5 w-5" />
              Until
            </label>
            <input
              type="date"
              aria-label="Last day it repeats"
              min={first}
              value={until}
              onChange={e => { setUntil(e.target.value); setEnds(true); }}
              className={field}
            />
          </div>
        </fieldset>
        {tooEarly ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">The first repeat is {shortWeekDate(first)}. Pick that day or later.</p>
        ) : (
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {next.length > 0 && `Used again in the ${next.length > 1 ? 'weeks' : 'week'} of ${next.map(shortWeekDate).join(', ')}${coming.length > next.length ? ' and so on' : ''}. `}
            A week with its own schedule keeps it.
          </p>
        )}
        {failed && <Failed />}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {onStop && <Button variant="outline" className="h-12 mr-auto" onClick={onStop} disabled={busy}>Stop repeating…</Button>}
          <Button variant="outline" className="h-12" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button className="h-12 gap-1.5" disabled={busy || !valid} onClick={() => run(() => onRepeat({ every, until: ends ? until : null }))}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Repeat className="h-4 w-4" />}
            Repeat
          </Button>
        </div>
      </div>
    </Shell>
  );
}
