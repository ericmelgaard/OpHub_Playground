import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Clock, Plus, Trash2 } from 'lucide-react';
import { Device, DevicePage, MenuItem, SubstitutionKey, Substitution } from '../types';
import { Button } from '@/components/ui/button';
import { DAY_ABBR } from '../lib/availability';
import { daypartColor } from '../lib/daypartColors';
import {
  getShownItems, isItemOfferedOn, isOfferedEveryDay, isOfferedOnDay, offeredDays, toggleFor, labelName, followsSource,
  type LabelDayOverrides,
} from '../lib/labelDisplay';
import { AvailableItemsPanel } from './AvailableItemsPanel';
import { targetOn, type AvailableItem, type AvailableItems } from '../lib/availableItems';
import { LabelName } from './RichText';
import { ThreeStageToggle, SomeDaysTag } from './DayToggle';
import type { DisplayToggle } from './DayToggle';
import { STATION } from '../lib/fieldNames';
import { imageOn } from '../lib/pageImages';

interface AllDaypartsEditorProps {
  device: Device;
  // Day being edited, or 'every-day' for the whole week
  selectedDay: number | 'every-day';
  // The label's Available Items, the same list a page has
  available: AvailableItems;
  toggles: LabelDayOverrides;
  substitutionMap: Map<SubstitutionKey, Substitution>;
  // Why day On / Off can't be used here (Core Menu)
  dayOverridesLocked?: string;
  openNotAvailable?: boolean;
  // Adds from Available Items to every page its row names
  onAdd?: (entry: AvailableItem) => void;
  // One item to one more page (the dashed chips); `follows` links it to the daypart it takes there
  onAddToPages?: (item: MenuItem, adds: { pageId: string; follows?: string }[]) => void;
  onRemove?: (itemId: number, pageId: string) => void;
  onToggle?: (pageId: string, itemId: number, toggle: DisplayToggle) => void;
  onEditDaypart: (daypart: string) => void;
}

interface Row {
  item: MenuItem;
  // Pages it's on and offered in scope (the day, or any day of the week), in daypart order
  pages: DevicePage[];
  // Pages it's on but not offered in scope: listed under Not available
  naPages: DevicePage[];
  // Every page it's on (removing takes it off all of them)
  allPages: DevicePage[];
}

// All pages on a label page: every item on the label for the day (or week) in scope, once,
// with actions that apply to every page it's on. Order, substitutions and Auto Fill belong
// to one page's list, so those stay inside a single page.
export function AllDaypartsEditor({
  device, selectedDay, available, toggles, substitutionMap, dayOverridesLocked, openNotAvailable,
  onAdd, onAddToPages, onRemove, onToggle, onEditDaypart,
}: AllDaypartsEditorProps) {
  const dayNum = selectedDay === 'every-day' ? null : selectedDay;
  useEffect(() => { setJustTurnedOff(new Set()); }, [dayNum, device.id]);
  const when = dayNum === null ? 'every day' : DAY_ABBR[dayNum];
  const [showNotAvailable, setShowNotAvailable] = useState(false);
  // Items turned Off while looking at this day stay in the list so it can be undone
  const [justTurnedOff, setJustTurnedOff] = useState<Set<number>>(new Set());
  const [confirmRemove, setConfirmRemove] = useState<Row | null>(null);

  const { pages } = available;

  // What each page shows, by the same rule the label preview uses
  const shownByPage = useMemo(() => new Map(pages.map(p => [
    p.id, new Set(imageOn(p, dayNum) ? [] : getShownItems(p, dayNum, toggles[p.id], substitutionMap).map(r => r.originalItemId)),
  ])), [pages, dayNum, toggles, substitutionMap]);

  // The item as it is on a page: each page's copy knows the daypart it follows there
  const onPage = (p: DevicePage, item: MenuItem) => p.assignedItems.find(i => i.id === item.id) ?? item;

  // One row per item, in daypart order then each item's place in its first daypart. Like a day
  // in Every day, a page can hold an item it doesn't offer: on one day, not offered that day
  // (or just turned off here, so it can be undone); in Every day, offered on no day of the week
  // (a page whose daypart doesn't serve it). Those pages list it under Not available.
  const { rows, notAvailable } = useMemo(() => {
    const byId = new Map<number, Row>();
    for (const page of pages) {
      for (const id of page.itemOrder) {
        const item = page.assignedItems.find(i => i.id === id);
        if (!item) continue;
        const row = byId.get(id) ?? { item, pages: [], naPages: [], allPages: [] };
        row.allPages.push(page);
        byId.set(id, row);
      }
    }
    const offered = (p: DevicePage, item: MenuItem) => {
      const o = toggles[p.id]?.[item.id];
      return dayNum === null
        ? offeredDays(onPage(p, item), p.daypart, o).length > 0
        : isOfferedOnDay(onPage(p, item), p.daypart, dayNum, o) || (o?.[dayNum] === 'off' && justTurnedOff.has(item.id));
    };
    const all = [...byId.values()].map(r => ({
      ...r,
      pages: r.allPages.filter(p => offered(p, r.item)),
      naPages: r.allPages.filter(p => !offered(p, r.item)),
    }));
    return { rows: all.filter(r => r.pages.length > 0), notAvailable: all.filter(r => r.naPages.length > 0) };
  }, [pages, dayNum, toggles, justTurnedOff]);

  const assignedIds = useMemo(() => new Set(pages.flatMap(p => p.assignedItems.map(i => i.id))), [pages]);

  // More pages an item can go on, each taking it the way adding on that page would
  const labelDayparts = useMemo(() => new Set(pages.map(p => p.daypart)), [pages]);
  const targetsFor = (item: MenuItem) => pages
    .filter(p => !p.assignedItems.some(i => i.id === item.id))
    .flatMap(p => targetOn(item, p, { labelDayparts }) ?? []);

  const rowState = (r: Row) => {
    // Days to follow on a page: linked to a source and offered in that daypart
    const follows = (p: DevicePage) => followsSource(onPage(p, r.item), p.daypart);
    // Auto is there while any page it's on can follow the source (the toggle reaches every page,
    // Not available ones included); only an item no page can follow has Off / On alone
    const linked = r.allPages.some(follows);
    const states = new Set(r.pages.map(p => toggleFor(toggles[p.id]?.[r.item.id], dayNum, follows(p))));
    const toggle: DisplayToggle | 'mixed' = states.size === 1 ? [...states][0] : 'mixed';
    const showingIn = r.pages.filter(p => shownByPage.get(p.id)?.has(r.item.id));
    const behindIn = r.pages.filter(p => imageOn(p, dayNum));
    const waitingIn = r.pages.filter(p =>
      !behindIn.includes(p) && !shownByPage.get(p.id)?.has(r.item.id) && isItemOfferedOn(onPage(p, r.item), p.daypart, dayNum, toggles[p.id]?.[r.item.id]));
    // In Every day: on some days only in every daypart it's on, so not in any everyday preview
    const someDays = dayNum === null && toggle !== 'off'
      && !r.pages.some(p => isOfferedEveryDay(onPage(p, r.item), p.daypart, toggles[p.id]?.[r.item.id]));
    return { linked, toggle, showingIn, waitingIn, behindIn, someDays };
  };

  const canToggle = !!onToggle && !dayOverridesLocked;

  return (
    <div className={`grid grid-cols-1 ${onAdd ? 'lg:grid-cols-2' : ''} gap-4 h-full p-4 sm:px-6 overflow-y-auto lg:overflow-hidden`}>
      {/* Left: everything on the label in scope */}
      <div className="flex flex-col min-h-0 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-gray-500 dark:text-gray-400" />
            <h4 className="text-base font-semibold text-gray-900 dark:text-white">All pages</h4>
            <span className="text-sm text-gray-500 dark:text-gray-400">· {when}</span>
          </div>
          {/* Each daypart's capacity; tap one to edit just that daypart */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {pages.map(p => {
              const shown = shownByPage.get(p.id)?.size ?? 0;
              const open = Math.max(0, p.displayCapacity - shown);
              const c = daypartColor(p.daypart);
              const covered = !!imageOn(p, dayNum);
              const empty = shown === 0 && !covered;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onEditDaypart(p.daypart)}
                  title={`Edit ${p.daypart}`}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors hover:shadow-sm ${
                    empty
                      ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                      : `${c.border} ${c.softBg} ${c.text}`
                  }`}
                >
                  {empty && <AlertTriangle className="h-3.5 w-3.5" />}
                  {p.daypart}
                  <span className="tabular-nums font-normal">
                    {covered ? 'Image' : `${shown} of ${p.displayCapacity}${open > 0 && shown > 0 ? ` · ${open} open` : ''}`}
                  </span>
                </button>
              );
            })}
          </div>
          {onAdd && onRemove && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Changes here apply to every page an item is on. Pick a page to reorder, substitute or add a whole {STATION.one}.
          </p>}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin p-3 space-y-1.5">
          {rows.length === 0 && (
            <div className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg gap-1">
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {assignedIds.size === 0 ? 'No items on this label yet' : `Nothing on this label ${when}`}
              </p>
              {onAdd && <p className="text-xs text-gray-400">Add items from the right panel</p>}
            </div>
          )}
          {rows.map(r => {
            const { linked, toggle, showingIn, waitingIn, behindIn, someDays } = rowState(r);
            const status =
              toggle === 'off' ? { text: `Off ${when}`, cls: 'text-gray-400 dark:text-gray-500' }
              : someDays ? { text: 'Pick a day to see it', cls: 'text-gray-500 dark:text-gray-400' }
              : toggle === 'mixed' ? { text: 'Differs by daypart or day', cls: 'text-amber-600 dark:text-amber-300' }
              : waitingIn.length > 0 ? { text: `Waiting · ${waitingIn.map(p => p.daypart).join(', ')} full`, cls: 'text-amber-600 dark:text-amber-300' }
              : showingIn.length === r.pages.length ? { text: 'Showing', cls: 'text-sky-700 dark:text-sky-300' }
              : showingIn.length > 0 ? { text: `Showing in ${showingIn.map(p => p.daypart).join(', ')}`, cls: 'text-sky-700 dark:text-sky-300' }
              : behindIn.length > 0 ? { text: 'Behind an image', cls: 'text-gray-500 dark:text-gray-400' }
              : { text: 'Not showing', cls: 'text-gray-400 dark:text-gray-500' };
            const missing = targetsFor(r.item);
            return (
              <div
                key={r.item.id}
                className={`flex items-center gap-3 p-3 rounded-lg border ${
                  toggle === 'off' ? 'border-gray-200 dark:border-gray-700 opacity-60' : 'border-gray-100 dark:border-gray-700/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium truncate ${toggle === 'off' ? 'line-through text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white'}`}>
                    <LabelName item={r.item} />
                    {someDays && <span className="ml-1.5 align-middle"><SomeDaysTag /></span>}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                    ${r.item.price}
                    <span className={`text-[11px] ${status.cls}`}>{status.text}</span>
                  </p>
                  {/* Where it is: filled = on that daypart (tap to edit it); dashed = can be added */}
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {r.pages.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onEditDaypart(p.daypart)}
                        title={`Edit ${p.daypart}`}
                        className={`h-6 px-2 rounded-full border text-[11px] font-medium ${daypartColor(p.daypart).chip}`}
                      >
                        {p.daypart}
                      </button>
                    ))}
                    {/* On these pages too, but not offered there in scope: muted, so the add shows */}
                    {r.naPages.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onEditDaypart(p.daypart)}
                        title={`On ${p.daypart}, not available ${when}: listed under Not available`}
                        className="h-6 px-2 rounded-full border text-[11px] font-medium border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-500 dark:text-gray-400"
                      >
                        {p.daypart} · Not available
                      </button>
                    ))}
                    {onAddToPages && missing.map(t => (
                      <button
                        key={t.page.id}
                        type="button"
                        onClick={() => onAddToPages(r.item, [{ pageId: t.page.id, follows: t.follows }])}
                        title={t.follows ? `Add to ${t.page.daypart} · follows ${t.follows}` : `Add to ${t.page.daypart}`}
                        className="inline-flex items-center gap-0.5 h-6 px-2 rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-[11px] text-gray-500 dark:text-gray-400 hover:border-sky-400 hover:text-sky-700 dark:hover:text-sky-300"
                      >
                        <Plus className="h-3 w-3" />{t.page.daypart}
                      </button>
                    ))}
                  </div>
                </div>
                {onToggle && (
                  <ThreeStageToggle
                    state={toggle}
                    allowAuto={linked}
                    disabledReason={dayOverridesLocked}
                    onChange={state => {
                      if (!canToggle) return;
                      if (state === 'off' && dayNum !== null) setJustTurnedOff(prev => new Set(prev).add(r.item.id));
                      // Every page it's on, Not available ones too: On shows it on all of them,
                      // Auto puts each back on its own daypart's days
                      r.allPages.forEach(p => onToggle(p.id, r.item.id, state));
                    }}
                  />
                )}
                {onRemove && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(r)}
                    title={r.allPages.length > 1 ? `Remove from ${r.allPages.length} pages` : `Remove from ${r.allPages[0].daypart}`}
                    aria-label={`Remove ${labelName(r.item)}`}
                    className="h-9 w-9 flex items-center justify-center rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex-shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Items on a page that doesn't offer them in scope: that day, or (Every day) on any
            day, as on a page whose daypart doesn't serve it. On shows them there anyway. */}
        {notAvailable.length > 0 && (
          <div className="border-t border-gray-200 dark:border-gray-700 flex-shrink-0">
            <button
              onClick={() => setShowNotAvailable(!showNotAvailable)}
              className="w-full flex items-center gap-2 px-3 py-2.5 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 text-xs font-medium text-gray-500 dark:text-gray-400 transition-colors"
            >
              {showNotAvailable ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Not available
              <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 text-[10px] font-semibold text-white rounded-full bg-gray-400 dark:bg-gray-600">
                {notAvailable.length}
              </span>
            </button>
            {showNotAvailable && (
              <div className="max-h-[200px] overflow-y-auto scrollbar-thin divide-y divide-gray-100 dark:divide-gray-700/50">
                {notAvailable.map(r => (
                  <div key={r.item.id} className="flex items-center gap-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1 opacity-70">
                      <p className="text-xs font-medium truncate text-gray-700 dark:text-gray-300"><LabelName item={r.item} /></p>
                      <p className="text-[10px] text-gray-400">
                        {r.naPages.map(p => p.daypart).join(', ')}{dayNum !== null ? ` · ${DAY_ABBR[dayNum]}` : ''}
                      </p>
                    </div>
                    {canToggle && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => r.naPages.forEach(p => onToggle!(p.id, r.item.id, 'on'))}
                        title={`Show it on ${r.naPages.map(p => p.daypart).join(', ')} ${dayNum !== null ? DAY_ABBR[dayNum] : 'every day'} anyway`}
                        className="h-8 px-2.5 text-xs border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 flex-shrink-0"
                      >
                        On
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: products that can still go on one or more pages */}
      {onAdd && <AvailableItemsPanel list={available} onAdd={onAdd} openNotAvailable={openNotAvailable} />}

      {/* Removing from several dayparts is a batch, so it asks first */}
      {confirmRemove && (
        <div
          className="absolute inset-0 z-[60] flex items-center justify-center bg-black/50 animate-in fade-in duration-200"
          onClick={() => setConfirmRemove(null)}
        >
          <div
            className="mx-4 w-full max-w-sm rounded-xl bg-white dark:bg-gray-800 shadow-2xl animate-in zoom-in-95 fade-in duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex flex-col items-center p-6 text-center">
              <div className="flex items-center justify-center w-14 h-14 rounded-full bg-red-100 dark:bg-red-900/30 mb-4">
                <Trash2 className="h-7 w-7 text-red-500 dark:text-red-400" />
              </div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">
                Remove {labelName(confirmRemove.item)}?
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                It comes off {confirmRemove.allPages.map(p => p.daypart).join(', ')} for the whole week.
              </p>
              <div className="flex gap-3 w-full">
                <Button variant="outline" className="flex-1 h-12" onClick={() => setConfirmRemove(null)}>Cancel</Button>
                <Button
                  variant="destructive"
                  className="flex-1 h-12"
                  onClick={() => {
                    confirmRemove.allPages.forEach(p => onRemove?.(confirmRemove.item.id, p.id));
                    setConfirmRemove(null);
                  }}
                >
                  {confirmRemove.allPages.length > 1 ? `Remove from ${confirmRemove.allPages.length}` : 'Remove'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
