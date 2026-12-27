import { useState } from 'react';
import { ChevronLeft, RotateCcw } from 'lucide-react';
import { Button } from './ui/button';
import type { MenuItem } from '../types';
import { linkedSourceId, wandId } from '../lib/labelDisplay';
import { ARCHIVE_DAYS, PURGE_DAYS, PURGE_DAYS_EDITED, deletesOn, hasEdits, restoreProducts, shortDay } from '../lib/retention';
import { CheckButton } from './CheckButton';
import { PinLock } from './Tablet';
import { withPin } from '../lib/tablet';

// Archived products (menu platform spec §10.5): when each one is deleted, and Restore. Opened from the
// Products summary, Archiving soon or a search. The first to be deleted is first.
export function ArchivedList({ items, total, onBack }: {
  items: MenuItem[];
  // Without the search and other filters
  total: number;
  onBack: () => void;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Only ones still in the list
  const selected = items.filter(i => picked.has(i.mrn));
  const allPicked = items.length > 0 && selected.length === items.length;
  const toggle = (mrn: string) => setPicked(prev => {
    const next = new Set(prev);
    if (!next.delete(mrn)) next.add(mrn);
    return next;
  });

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-2">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 min-w-0 text-lg font-semibold text-gray-900 dark:text-white">
            Archived <span className="text-sm font-normal text-gray-500 dark:text-gray-400">{total}</span>
          </h2>
          <Button variant="ghost" onClick={onBack} className="gap-1 flex-shrink-0">
            <ChevronLeft className="h-4 w-4" />
            All products
          </Button>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Archived products can't be added to labels. They're deleted after {PURGE_DAYS} days, or {PURGE_DAYS_EDITED} if
          you've edited them. Restore one to use it again: it's back in Products for {ARCHIVE_DAYS} days, and stays
          while it's on a label.
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          These dates are samples. What you do here lasts until you refresh the page.
        </p>
      </div>

      {items.length === 0 ? (
        <p className="py-12 text-center text-gray-600 dark:text-gray-400">
          {total === 0 ? 'No archived products.' : 'No archived products match your search or filters.'}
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
              <Button variant="outline" onClick={withPin(() => { restoreProducts(selected); setPicked(new Set()); })} className="gap-2">
                <RotateCcw className="h-4 w-4" /> Restore <PinLock />
              </Button>
            )}
          </div>

          <ul className="space-y-2">
            {items.map(item => (
              <li
                key={item.mrn}
                className={`flex flex-wrap items-center gap-x-2 gap-y-1 p-1 pr-3 rounded-lg border bg-white dark:bg-gray-800 ${
                  picked.has(item.mrn) ? 'border-sky-500' : 'border-gray-200 dark:border-gray-700'}`}
              >
                <CheckButton checked={picked.has(item.mrn)} label={`Select ${item.name.trim()}`} onClick={() => toggle(item.mrn)} />
                <div className="flex-1 min-w-[14rem] min-h-[64px] py-2">
                  <p className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-gray-900 dark:text-white">{item.name.trim()}</span>
                    {hasEdits(item) && (
                      <span className="flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">Edited</span>
                    )}
                  </p>
                  <p className="text-sm">
                    <span className="font-medium text-gray-700 dark:text-gray-300">Deletes {shortDay(deletesOn(item))}</span>
                    <span className="text-gray-500 dark:text-gray-400">
                      {' '}· Archived {shortDay(item.archivedAt!)}{item.archivedBy && ` by ${item.archivedBy}`}
                    </span>
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    ID {wandId(item)}{linkedSourceId(item) && ` · Source ID ${linkedSourceId(item)}`}
                  </p>
                </div>
                <Button variant="outline" onClick={withPin(() => restoreProducts([item]))} className="gap-2 ml-auto">
                  <RotateCcw className="h-4 w-4" /> Restore <PinLock />
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
