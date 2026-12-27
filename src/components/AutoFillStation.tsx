import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, MoreVertical, Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { FilledProduct, StationOnPage } from '../lib/autoFill';
import type { AutoFillView } from '../workflows/useAutoFillPage';
import { DAY_ABBR } from '../lib/availability';
import { labelName } from '../lib/labelDisplay';
import { leavingText, stationKeptUntil } from '../lib/stationLeaving';
import { NowCalled } from './LeavingStations';
import { PinLock } from './Tablet';
import { useTablet, withPin } from '../lib/tablet';

// "Last time": on the label because someone chose it before, in an earlier week or on another day
export function LastTimeTag({ product }: { product: FilledProduct }) {
  if (!product.lastTime) return null;
  return (
    <span className="flex-shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300">
      Last time{product.fromDay !== undefined ? `, ${DAY_ABBR[product.fromDay]}` : ''}
    </span>
  );
}

// A station on a label page (Auto Fill): how long it lasts, what waits for a choice, and its menu. The
// products it adds are the rows under it.
// `open` is kept by the page: the card moves when its first product is added, and the list must stay open.
export type StationList = 'fresh' | 'off' | null;
export function AutoFillStation({ station, view, open, setOpen, canEdit }: {
  // Off: it only says what it does (a tablet's level)
  canEdit: boolean;
  station: StationOnPage; view: AutoFillView; open: StationList; setOpen: (list: StationList) => void;
}) {
  const { can } = useTablet();
  const [clearing, setClearing] = useState(false);
  const { shown, off, fresh } = station;
  const list = open === 'fresh' ? fresh : open === 'off' ? off : [];
  const up = view.move(station, -1);
  const down = view.move(station, 1);
  const gone = view.leaving(station);
  const [naming, setNaming] = useState(false);
  const nothing = shown.length + off.length + fresh.length === 0;

  return (
    <section aria-label={`Auto Fill ${station.name}`} className="rounded-md border border-teal-300 dark:border-teal-700 bg-teal-50/60 dark:bg-teal-900/20">
      <div className="flex items-center gap-2 pl-3">
        <Sparkles className="h-4 w-4 flex-shrink-0 text-teal-700 dark:text-teal-300" />
        <div className="flex-1 min-w-0 py-2">
          <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{station.name}</p>
          <p className="text-xs text-teal-700 dark:text-teal-300">Auto Fill · {view.lasts(station)}</p>
        </div>
        {canEdit && can.autoFill && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={`Auto Fill ${station.name} options`} className="h-12 w-12 flex items-center justify-center rounded-md text-gray-600 dark:text-gray-300 hover:bg-teal-100 dark:hover:bg-teal-900/40">
              <MoreVertical className="h-5 w-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuItem role="menuitemcheckbox" aria-checked={station.usePast} className="min-h-12" onSelect={withPin(() => view.setUsePast(station, !station.usePast))}>
              <span className="flex-1">Use past choices</span>
              <PinLock />
              {station.usePast ? <Check className="text-teal-700 dark:text-teal-300" /> : <span className="text-xs text-gray-500 dark:text-gray-400">Off</span>}
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-12" onSelect={withPin(() => setClearing(true))}>Clear past choices <PinLock /></DropdownMenuItem>
            {gone?.state === 'left' && can.stations && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="min-h-12" onSelect={withPin(() => setNaming(true))}>It's now called… <PinLock /></DropdownMenuItem>
                <DropdownMenuItem className="min-h-12" disabled={gone.removeOn! >= stationKeptUntil()} onSelect={withPin(() => view.keep(gone))}>Keep longer <PinLock /></DropdownMenuItem>
              </>
            )}
            {(up || down) && <DropdownMenuSeparator />}
            {up && <DropdownMenuItem className="min-h-12" onSelect={withPin(up)}>Move up <PinLock /></DropdownMenuItem>}
            {down && <DropdownMenuItem className="min-h-12" onSelect={withPin(down)}>Move down <PinLock /></DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="min-h-12 text-red-600 dark:text-red-400" onSelect={withPin(() => view.remove(station))}>Remove Auto Fill <PinLock /></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>

      {clearing ? (
        <div role="alertdialog" aria-label="Clear past choices" className="px-3 pb-3 text-sm text-gray-700 dark:text-gray-200">
          <p>Everything from {station.name} is new again on this page, every day, until someone chooses.</p>
          <div className="mt-2 flex gap-2">
            <Button variant="outline" onClick={() => setClearing(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { view.clearPast(station); setClearing(false); }}>Clear past choices</Button>
          </div>
        </div>
      ) : (
        <div className="px-3 pb-2 text-xs text-gray-600 dark:text-gray-300">
          {gone && <p className="pb-1 font-medium text-amber-700 dark:text-amber-300">{leavingText(gone)}{gone.sample && <span className="font-normal"> (sample date)</span>}</p>}
          {nothing ? gone?.state !== 'left' && <p className="pb-1">Serves nothing {station.days.length === 1 ? 'this day' : 'this week'}, so nothing is added.</p>
            : !station.usePast ? <p className="pb-1">Adds everything it serves. Past choices are off.</p>
            : shown.length === 0 && <p className="pb-1">{fresh.length ? 'Nothing chosen before is served, so nothing shows yet.' : 'Everything it serves is left off.'}</p>}
          {canEdit && (fresh.length > 0 || off.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {fresh.length > 0 && <Toggle open={open === 'fresh'} strong onClick={() => setOpen(open === 'fresh' ? null : 'fresh')}>{fresh.length} new: choose</Toggle>}
              {off.length > 0 && <Toggle open={open === 'off'} onClick={() => setOpen(open === 'off' ? null : 'off')}>{off.length} left off</Toggle>}
            </div>
          )}
        </div>
      )}

      {naming && gone && (
        <NowCalled station={gone} menuItems={view.menuItems} onClose={() => setNaming(false)} onPick={to => { setNaming(false); view.rename(gone, to); }} />
      )}

      {canEdit && open && list.length > 0 && !clearing && (
        <ul className="border-t border-teal-200 dark:border-teal-800 divide-y divide-teal-100 dark:divide-teal-900 bg-white dark:bg-gray-800 rounded-b-md">
          {list.map(p => (
            <li key={p.item.id} className="flex items-center gap-2 pl-3 pr-1 py-1">
              <span className="flex-1 min-w-0 text-sm text-gray-900 dark:text-white truncate">{labelName(p.item)}</span>
              {open === 'off' && <LastTimeTag product={p} />}
              {open === 'fresh' && (
                <Button variant="ghost" className="h-12" aria-label={`Leave ${labelName(p.item)} off`} onClick={() => view.choose(station, [p.item], false)}>Leave off</Button>
              )}
              <Button variant="open" className="h-12 gap-1" aria-label={`Add ${labelName(p.item)}`} onClick={() => view.choose(station, [p.item], true)}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </li>
          ))}
          {open === 'fresh' && list.length > 1 && (
            <li className="p-1"><Button variant="ghost" className="w-full h-12" onClick={() => view.choose(station, list.map(p => p.item), false)}>Leave all off</Button></li>
          )}
        </ul>
      )}
    </section>
  );
}

function Toggle({ open, strong, onClick, children }: { open: boolean; strong?: boolean; onClick: () => void; children: React.ReactNode }) {
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className={`h-12 px-3 inline-flex items-center gap-1 rounded-md border text-sm font-semibold bg-white dark:bg-gray-800 ${
        strong ? 'border-teal-500 text-teal-700 dark:text-teal-300' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'
      }`}
    >
      {children} <Icon className="h-4 w-4" />
    </button>
  );
}

// On Smart Labels: products waiting for someone to add or leave off
export function ToChooseTag({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span
      title={`Auto Fill found ${count} ${count === 1 ? 'product' : 'products'} nobody has chosen yet`}
      className="inline-flex items-center gap-1 flex-shrink-0 px-1.5 py-0.5 text-[10px] font-semibold rounded-full border bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-700"
    >
      <Sparkles className="h-3 w-3" />
      {count} new
    </span>
  );
}
