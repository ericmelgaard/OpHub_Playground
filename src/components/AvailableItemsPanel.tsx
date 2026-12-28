import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import { Draggable, Droppable } from '@hello-pangea/dnd';
import { DAY_ABBR } from '../lib/availability';
import type { AvailableItem, AvailableItems } from '../lib/availableItems';
import { localDaypartSource } from '../lib/labelDisplay';
import { sizeOf } from '../lib/variants';
import { ProductDayStrip } from './ProductDays';
import { DaypartFilter, StationFilter } from './StationPicker';

// Available Items on a label page, the same for one page and All pages: the same filters, rows and
// Not available. One page can also drag from it, and gets Auto Fill (`children`) under the filters.
export function AvailableItemsPanel({ list, onAdd, drag = false, openNotAvailable = false, note, footer, children }: {
  list: AvailableItems;
  onAdd?: (entry: AvailableItem) => void;
  drag?: boolean;
  // Arriving with a search, so a product not offered today still shows
  openNotAvailable?: boolean;
  // Why a product its station serves isn't on the label ("New", "Left off")
  note?: (itemId: number) => string | null;
  footer?: ReactNode;
  children?: ReactNode;
}) {
  const [showNotAvailable, setShowNotAvailable] = useState(openNotAvailable);
  const { day, all, daypart, available, notAvailable } = list;

  // Three pages or more as a count: some labels have a page per half hour
  const whereTo = ({ item, targets, waiting }: AvailableItem) => {
    const to = list.pages.filter(p => waiting.includes(p) || targets.some(t => t.page === p));
    if (to.length === list.pages.length) return `Adds to all ${to.length} pages`;
    if (to.length < 3) return `Adds to ${to.map(p => p.daypart).join(', ')}`;
    const onRest = list.pages.every(p => to.includes(p) || p.assignedItems.some(i => i.id === item.id));
    return onRest ? `Adds to the other ${to.length} pages` : `Adds to ${to.length} pages`;
  };

  const row = (e: AvailableItem) => {
    const { item, targets } = e;
    const d = list.describe(e);
    const says = note?.(item.id);
    const local = daypart ? localDaypartSource(item, daypart) : null;
    return (
      <>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium truncate text-gray-900 dark:text-white">{item.name}{sizeOf(item) && <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">· {sizeOf(item)}</span>}</p>
          <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mb-0.5">
            {says && <span className="flex-shrink-0 font-semibold text-teal-700 dark:text-teal-300">{says}</span>}
            <span className="truncate">{d.station}</span>
            {d.hint && <span className="flex-shrink-0 text-gray-500 dark:text-gray-400">· {d.hint}</span>}
            {local && (
              <span className="flex-shrink-0" title={`${daypart} was added here; it uses the source's days`}>
                · follows {local.join(', ')}
              </span>
            )}
          </div>
          {/* Where adding puts it, in words, and the daypart whose days it follows there */}
          {(all || d.follows) && (
            <p className="text-[10px] text-gray-500 dark:text-gray-400 mb-0.5">
              {[all && whereTo(e), d.follows && `${all ? 'follows' : 'Follows'} ${d.follows}`].filter(Boolean).join(' · ')}
            </p>
          )}
          {targets.some(t => t.held) && all && (
            <p className="text-[10px] text-sky-700 dark:text-sky-400 mb-0.5">On this label · add to show it {day !== null ? DAY_ABBR[day] : ''}</p>
          )}
          <ProductDayStrip menuDays={d.menuDays} labelDays={d.labelDays} />
        </div>
        <span className="text-xs font-semibold flex-shrink-0 text-gray-700 dark:text-gray-300 ml-2">${d.price}</span>
        {onAdd && (
          // Tap to add, for touch; dragging still works
          <button
            onClick={() => onAdd(e)}
            aria-label={`Add ${item.name} to ${targets.map(t => t.page.daypart).join(', ')}`}
            title={d.hint ? "You'll pick the serving location first" : undefined}
            className="flex-shrink-0 w-12 h-12 flex items-center justify-center gap-0.5 rounded-lg border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-900/30 transition-colors"
          >
            <Plus className="h-5 w-5" />
            {d.hint && <ChevronDown className="h-3 w-3 -ml-1" />}
          </button>
        )}
      </>
    );
  };

  const more = list.more.length > 0 && (
    <div className="px-3 py-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-gray-100 dark:border-gray-700/50">
      {list.more.map(o => (
        <button
          key={o.daypart}
          type="button"
          onClick={() => list.setBrowse(o.daypart)}
          className="text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline"
        >
          {o.count} more in {o.daypart}
        </button>
      ))}
    </div>
  );
  const nothing = available.length === 0 && (
    <div className="flex flex-col items-center justify-center h-20 text-xs text-gray-400 gap-1">
      <span>No items available</span>
      {drag && list.pages.some(p => p.assignedItems.length > 0) && <span className="text-[10px]">Drag assigned items here to unassign</span>}
    </div>
  );
  const rowClass = 'flex items-center gap-2 px-3 py-2.5 transition-colors';

  return (
    <div className="flex flex-col min-h-0">
      <div className="flex flex-col bg-gray-50 dark:bg-gray-900/30 rounded-lg border border-gray-200 dark:border-gray-700 h-full overflow-hidden">
        <div className="px-3 py-2.5 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-t-lg flex-shrink-0">
          <div className="flex items-center gap-2 mb-2">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-sky-500" />Available Items
            </h4>
            <span className="text-xs text-gray-400">{available.length}</span>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
            <input
              type="text"
              value={list.search}
              onChange={e => list.setSearch(e.target.value)}
              placeholder="Search products..."
              aria-label="Search products"
              className="w-full h-12 pl-8 pr-3 text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-sky-600"
            />
          </div>
          {/* Filters already applied from the page and day you're on */}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {day !== null && (
              <span className={filterChipClass(true)} title="Only products offered on the selected day">
                Offered {DAY_ABBR[day]}
              </span>
            )}
            <DaypartFilter
              options={list.daypartOptions}
              value={list.browse}
              pageDaypart={all ? null : list.pages[0].daypart}
              onChange={list.setBrowse}
              triggerClassName={filterChipClass(true)}
            />
            <StationFilter
              options={list.stationOptions}
              value={list.station}
              onChange={list.setStation}
              totalCount={list.total}
              triggerClassName={filterChipClass(!!list.station)}
            />
          </div>
          {children}
        </div>

        {drag ? (
          <Droppable droppableId="available-items">
            {(prov, snap) => (
              <div
                ref={prov.innerRef}
                {...prov.droppableProps}
                className={`flex-1 overflow-y-auto scrollbar-thin min-h-0 transition-colors ${
                  snap.isDraggingOver ? 'bg-red-50 dark:bg-red-900/20 ring-1 ring-red-400 ring-inset' : ''
                }`}
              >
                {nothing}
                <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
                  {available.map((e, idx) => (
                    <Draggable key={`avail-${e.item.id}`} draggableId={`avail-${e.item.id}`} index={idx}>
                      {(p, s) => (
                        <div
                          ref={p.innerRef}
                          {...p.draggableProps}
                          {...p.dragHandleProps}
                          className={`${rowClass} cursor-grab active:cursor-grabbing ${
                            s.isDragging ? 'shadow-lg ring-2 ring-sky-500 bg-white dark:bg-gray-800 z-50' : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                          }`}
                        >
                          {row(e)}
                        </div>
                      )}
                    </Draggable>
                  ))}
                </div>
                {more}
                {prov.placeholder}
              </div>
            )}
          </Droppable>
        ) : (
          <div className="flex-1 overflow-y-auto scrollbar-thin min-h-0">
            {nothing}
            <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
              {available.map(e => <div key={e.item.id} className={`${rowClass} hover:bg-gray-50 dark:hover:bg-gray-800/50`}>{row(e)}</div>)}
            </div>
            {more}
          </div>
        )}

        {day !== null && notAvailable.length > 0 && (
          <div className="border-t border-gray-200 dark:border-gray-700 flex-shrink-0">
            <button
              onClick={() => setShowNotAvailable(!showNotAvailable)}
              className="w-full flex items-center justify-between px-3 py-2 bg-gray-100 dark:bg-gray-800/50 hover:bg-gray-150 dark:hover:bg-gray-800 transition-colors"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-400">
                {showNotAvailable ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                Not available {DAY_ABBR[day]}
                <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 text-[10px] font-semibold text-white rounded-full bg-gray-400">
                  {notAvailable.length}
                </span>
              </div>
            </button>
            {showNotAvailable && (
              <div className="max-h-[200px] overflow-y-auto scrollbar-thin divide-y divide-gray-100 dark:divide-gray-700/50">
                {notAvailable.map(e => {
                  const d = list.describe(e);
                  return (
                    <div key={`not-avail-${e.item.id}`} className="flex items-center gap-2 px-3 py-2 opacity-60 hover:opacity-100 transition-opacity">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate text-gray-700 dark:text-gray-300">{e.item.name}</p>
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mb-0.5">
                          <span className="truncate">{d.station}</span>
                          {e.waiting.length > 0 && (
                            <span className="flex-shrink-0 text-sky-700 dark:text-sky-400">{all ? `On ${e.waiting.map(p => p.daypart).join(', ')}` : 'On this page'}</span>
                          )}
                        </div>
                        <ProductDayStrip menuDays={d.menuDays} labelDays={d.labelDays} />
                      </div>
                      {onAdd && (
                        <button
                          onClick={() => onAdd(e)}
                          title={all ? whereTo(e) : undefined}
                          className="text-[10px] font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 px-2 py-1 rounded transition-colors"
                        >{e.targets.length === 0 ? `On ${DAY_ABBR[day]}` : 'Add anyway'}</button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {footer}
      </div>
    </div>
  );
}

const filterChipClass = (active: boolean) =>
  `tap inline-flex items-center h-8 px-3 rounded-full border text-xs ${
    active
      ? 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200'
      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
  }`;
