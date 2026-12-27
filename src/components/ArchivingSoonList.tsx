import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ChevronLeft, Clock, Plus, X } from 'lucide-react';
import { Button } from './ui/button';
import type { MenuItem } from '../types';
import { linkedSourceId, wandId } from '../lib/labelDisplay';
import {
  ARCHIVE_DAYS, PURGE_DAYS, PURGE_DAYS_EDITED, archiveNow, hasEdits, keepLonger, keptUntil, shortDay,
} from '../lib/retention';
import { CheckButton } from './CheckButton';
import { AddsToLabels, PinLock } from './Tablet';
import { withPin } from '../lib/tablet';

// Products archiving soon (menu platform spec §10.5): when each one goes and why, and what to do about
// it. Opened from the Products summary. The first to go is first.

export function ArchivingSoonBadge({ on }: { on: string }) {
  return (
    <span
      title={`Archives ${shortDay(on)}`}
      className="flex-shrink-0 rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300"
    >
      Archiving soon
    </span>
  );
}

export function ArchivingSoonList({ items, total, stations, hasStations, archived, lastOpenedMrn, onOpen, onAddToLabel, onShowArchived, onBack }: {
  items: MenuItem[];
  // Without the search and other filters
  total: number;
  // Stations on Auto Fill that are leaving the menu, above the products
  stations?: ReactNode;
  hasStations?: boolean;
  // How many are archived already
  archived: number;
  lastOpenedMrn?: string | null;
  onOpen?: (item: MenuItem) => void;
  onAddToLabel: (item: MenuItem) => void;
  onShowArchived: () => void;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<MenuItem[] | null>(null);
  // Only ones still in the list
  const selected = items.filter(i => picked.has(i.mrn));
  const allPicked = items.length > 0 && selected.length === items.length;
  const toggle = (mrn: string) => setPicked(prev => {
    const next = new Set(prev);
    if (!next.delete(mrn)) next.add(mrn);
    return next;
  });
  // Kept today already
  const canKeep = (i: MenuItem) => i.archiveOn! < keptUntil();

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-2">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 min-w-0 text-lg font-semibold text-gray-900 dark:text-white">
            Archiving soon {!hasStations && <span className="text-sm font-normal text-gray-500 dark:text-gray-400">{total}</span>}
          </h2>
          {archived > 0 && (
            <Button variant="open" onClick={onShowArchived} className="flex-shrink-0">Archived ({archived})</Button>
          )}
          <Button variant="ghost" onClick={onBack} className="gap-1 flex-shrink-0">
            <ChevronLeft className="h-4 w-4" />
            All products
          </Button>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Use a product or keep it longer to stop it being archived. Archived products come back if a new menu has
          them, or when you restore them. They're deleted after {PURGE_DAYS} days, or {PURGE_DAYS_EDITED} if you've edited them.
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          These dates are samples, and so are the stations that have left. What you do here lasts until you refresh the page.
        </p>
      </div>

      {stations}
      {hasStations && <h3 className="pl-1 pt-2 text-sm font-semibold text-gray-900 dark:text-white">Products <span className="font-normal text-gray-500 dark:text-gray-400">{total}</span></h3>}

      {items.length === 0 ? (
        <p className="py-12 text-center text-gray-600 dark:text-gray-400">
          {total === 0 ? 'No products are archiving soon.' : 'No products archiving soon match your search or filters.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 min-h-12 pl-1">
            <CheckButton
              checked={allPicked}
              label="Select all"
              onClick={() => setPicked(allPicked ? new Set() : new Set(items.map(i => i.mrn)))}
            />
            <span className="flex-1 min-w-[6rem] text-sm text-gray-600 dark:text-gray-300">
              {selected.length > 0 ? `${selected.length} selected` : 'Select all'}
            </span>
            {selected.length > 0 && (
              <>
                <Button variant="outline" disabled={!selected.some(canKeep)} onClick={withPin(() => { keepLonger(selected.filter(canKeep)); setPicked(new Set()); })} className="gap-2">
                  <Clock className="h-4 w-4" /> Keep longer <PinLock />
                </Button>
                <Button variant="outline" onClick={withPin(() => setConfirming(selected))} className="gap-2">
                  <Archive className="h-4 w-4" /> Archive now <PinLock />
                </Button>
              </>
            )}
          </div>

          <ul className="space-y-2">
            {items.map(item => (
              <li
                key={item.mrn}
                data-product-id={item.id}
                className={`flex flex-wrap items-center gap-x-2 gap-y-1 p-1 pr-3 rounded-lg border bg-white dark:bg-gray-800 ${
                  picked.has(item.mrn) ? 'border-sky-500' : 'border-gray-200 dark:border-gray-700'
                } ${lastOpenedMrn === item.mrn ? 'ring-2 ring-sky-400 dark:ring-sky-500' : ''}`}
              >
                <CheckButton checked={picked.has(item.mrn)} label={`Select ${item.name.trim()}`} onClick={() => toggle(item.mrn)} />
                <button type="button" onClick={() => onOpen?.(item)} className="flex-1 min-w-[14rem] min-h-[64px] py-2 text-left">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-gray-900 dark:text-white">{item.name.trim()}</span>
                    {hasEdits(item) && (
                      <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">Edited</span>
                    )}
                  </span>
                  <span className="block text-sm">
                    <span className="font-medium text-amber-700 dark:text-amber-300">Archives {shortDay(item.archiveOn!)}</span>
                    <span className="text-gray-500 dark:text-gray-400"> · Menu ended {shortDay(item.menuEnded!)}</span>
                  </span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    ID {wandId(item)}{linkedSourceId(item) && ` · Source ID ${linkedSourceId(item)}`}
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <AddsToLabels><Button variant="open" onClick={() => onAddToLabel(item)} className="gap-2"><Plus className="h-4 w-4" /> Add to label</Button></AddsToLabels>
                  <Button variant="outline" disabled={!canKeep(item)} title={canKeep(item) ? undefined : 'Kept today'} onClick={withPin(() => keepLonger([item]))} className="gap-2">
                    <Clock className="h-4 w-4" /> Keep longer <PinLock />
                  </Button>
                  <Button variant="outline" onClick={withPin(() => setConfirming([item]))} className="gap-2">
                    <Archive className="h-4 w-4" /> Archive now <PinLock />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {confirming && (
        <ArchiveConfirm
          items={confirming}
          onClose={() => setConfirming(null)}
          onConfirm={() => { archiveNow(confirming); setConfirming(null); setPicked(new Set()); }}
        />
      )}
    </div>
  );
}

// On the product's own page
export function ArchivingSoonNotice({ item, onArchived }: { item: MenuItem; onArchived: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30 p-3 space-y-3">
      <div className="text-sm">
        <p className="font-medium text-amber-800 dark:text-amber-200">Archiving soon · Archives {shortDay(item.archiveOn!)}</p>
        <p className="text-amber-700 dark:text-amber-300">
          Its menu ended {shortDay(item.menuEnded!)} and it isn't in use. Its details haven't been updated since.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={item.archiveOn! >= keptUntil()} onClick={withPin(() => keepLonger([item]))} className="gap-2">
          <Clock className="h-4 w-4" /> Keep longer <PinLock />
        </Button>
        <Button variant="outline" onClick={withPin(() => setConfirming(true))} className="gap-2">
          <Archive className="h-4 w-4" /> Archive now <PinLock />
        </Button>
      </div>
      {confirming && (
        <ArchiveConfirm items={[item]} onClose={() => setConfirming(false)} onConfirm={() => { archiveNow([item]); onArchived(); }} />
      )}
    </div>
  );
}

function ArchiveConfirm({ items, onClose, onConfirm }: { items: MenuItem[]; onClose: () => void; onConfirm: () => void }) {
  // Escape closes this, not the page behind it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const one = items.length === 1;
  const edited = items.filter(hasEdits).length;
  const title = one ? `Archive ${items[0].name.trim()}?` : `Archive ${items.length} products?`;
  const days = edited === items.length ? `${PURGE_DAYS_EDITED} days`
    : edited > 0 ? `${PURGE_DAYS} days, or ${PURGE_DAYS_EDITED} for the ${edited} with edits` : `${PURGE_DAYS} days`;
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="alertdialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl">
        <div className="flex items-center gap-2 pl-4 pr-2 py-2">
          <h3 className="flex-1 min-w-0 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></Button>
        </div>
        <p className="px-4 pb-4 text-sm text-gray-600 dark:text-gray-300">
          {one ? 'It leaves' : 'They leave'} Products now instead of after the {ARCHIVE_DAYS} days, and can't be added to labels.{' '}
          {one ? 'It comes' : 'They come'} back if a new menu has {one ? 'it' : 'them'}, or when you restore {one ? 'it' : 'them'}. Otherwise {one ? "it's" : "they're"} deleted after {days}.
        </p>
        <div className="flex justify-end gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={onConfirm}>Archive</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
