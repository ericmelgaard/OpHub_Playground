import type { ReactNode } from 'react';
import { AlertTriangle, Archive, CalendarDays, ChevronRight, List } from 'lucide-react';
import { Button } from './ui/button';
import { daypartColor } from '../lib/daypartColors';
import { DAY_NAMES } from '../lib/availability';
import { ARCHIVE_DAYS } from '../lib/retention';
import type { WeekSummary } from '../lib/productsWeek';
import { FilterConfig, FilterType } from '../types';

// What Products opens on (docs/PRODUCT_DATA_DELIVERY.md §10.1): the week's products as counts in
// one compact card instead of a list. Each count is a chip that applies its filter (and becomes
// that filter's chip in the Filters panel). An amber alert on top for products on labels today
// that today's menu isn't serving; what's archiving soon at the bottom.

const TOP_STATIONS = 8;

interface ProductsWeekSummaryProps {
  summary: WeekSummary;
  // Products archiving soon
  archivingSoon: number;
  archived: number;
  // Stations on Auto Fill that are leaving the menu, or have
  stationsLeaving: number;
  // The last refresh's New / Updated tags in the week; the row shows while there are any
  refreshCounts: { new: number; updated: number };
  weekLabel?: string;
  isThisWeek: boolean;
  todayDow: number;
  activeFilters: FilterConfig[];
  onFiltersChange?: (filters: FilterConfig[]) => void;
  onOpenFilters?: () => void;
  onShowAll: () => void;
}

export function ProductsWeekSummary({
  summary,
  archivingSoon,
  archived,
  stationsLeaving,
  refreshCounts,
  weekLabel,
  isThisWeek,
  todayDow,
  activeFilters,
  onFiltersChange,
  onOpenFilters,
  onShowAll,
}: ProductsWeekSummaryProps) {
  const applyFilters = (set: { type: FilterType; values: string[] }[]) => {
    const types = new Set(set.map(f => f.type));
    onFiltersChange?.([
      ...activeFilters.filter(f => !types.has(f.type)),
      ...set.map(f => ({ id: `filter-${f.type}-${Date.now()}`, type: f.type, selectedValues: f.values })),
    ]);
  };
  const applyFilter = (type: FilterType, value: string) => applyFilters([{ type, values: [value] }]);

  const topStations = summary.stations.slice(0, TOP_STATIONS);
  const moreStations = summary.stations.length - topStations.length;

  return (
    <div
      className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700/50"
      data-guide="products-summary"
    >
      {/* The week */}
      <div className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <CalendarDays className="h-5 w-5 text-sky-700 dark:text-sky-400 flex-shrink-0" />
          <p className="text-lg font-semibold text-gray-900 dark:text-white">
            {summary.total.toLocaleString()} {summary.total === 1 ? 'product' : 'products'} {isThisWeek ? 'this week' : 'next week'}
            {weekLabel && <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">{weekLabel}</span>}
          </p>
        </div>
        <Button variant="outline" onClick={onShowAll} className="h-12 gap-2 flex-shrink-0">
          <List className="h-4 w-4" />
          Show all {summary.total.toLocaleString()}
        </Button>
      </div>

      {/* On labels, not on the menu: today on this week, any day on another week */}
      {summary.notServed > 0 && (
        <div className="px-4 py-3">
          <button
            onClick={() => applyFilters(isThisWeek
              ? [{ type: 'usage', values: ['not_served'] }, { type: 'date', values: [String(todayDow)] }]
              : [{ type: 'usage', values: ['not_served'] }])}
            className="w-full min-h-12 flex items-center gap-3 px-3 py-2 rounded-lg border text-left text-sm bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors"
          >
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
            <span className="flex-1">
              {summary.notServed} {summary.notServed === 1 ? 'product' : 'products'} on labels{' '}
              {isThisWeek ? `today (${DAY_NAMES[todayDow]}) ${summary.notServed === 1 ? "isn't" : "aren't"} on today's menu` : `${summary.notServed === 1 ? "isn't" : "aren't"} on the menu that day`}
            </span>
            <span className="font-medium whitespace-nowrap">Review</span>
            <ChevronRight className="h-4 w-4 flex-shrink-0" />
          </button>
        </div>
      )}

      {/* Counts: each chip applies its filter */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-[5rem_minmax(0,1fr)] gap-x-3 gap-y-2 items-start">
        <RowLabel>Usage</RowLabel>
        <ChipRow>
          <CountChip label="On labels" count={summary.onLabels} onClick={() => applyFilter('usage', 'labels')} />
          <CountChip label="Not in use" count={summary.unused} onClick={() => applyFilter('usage', 'unused')} />
        </ChipRow>

        {refreshCounts.new + refreshCounts.updated > 0 && (
          <>
            <RowLabel>Last refresh</RowLabel>
            <ChipRow>
              {refreshCounts.new > 0 && (
                <CountChip label="New" count={refreshCounts.new} onClick={() => applyFilter('refresh', 'new')} />
              )}
              {refreshCounts.updated > 0 && (
                <CountChip label="Updated" count={refreshCounts.updated} onClick={() => applyFilter('refresh', 'updated')} />
              )}
            </ChipRow>
          </>
        )}

        <RowLabel>Daypart</RowLabel>
        <ChipRow>
          {summary.dayparts.length === 0 && <span className="text-sm text-gray-500 dark:text-gray-400 py-1.5">None this week</span>}
          {summary.dayparts.map(d => (
            <CountChip
              key={d.name}
              label={d.name}
              count={d.count}
              onClick={() => applyFilter('daypart', d.name)}
              lead={<span className={`h-2 w-2 rounded-full flex-shrink-0 ${daypartColor(d.name).solid}`} />}
            />
          ))}
        </ChipRow>

        <RowLabel>Station</RowLabel>
        <ChipRow>
          {topStations.length === 0 && <span className="text-sm text-gray-500 dark:text-gray-400 py-1.5">None this week</span>}
          {topStations.map(s => (
            <CountChip key={s.name} label={s.name} count={s.count} onClick={() => applyFilter('station', s.name)} />
          ))}
          {moreStations > 0 && onOpenFilters && (
            <button
              onClick={onOpenFilters}
              className="tap h-9 px-2 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
            >
              +{moreStations} more in Filters
            </button>
          )}
        </ChipRow>
      </div>

      {/* Archiving (menu platform spec §10.5): what needs a look, else the rule in one line */}
      <div className="px-4 py-2 min-h-12 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
        <Archive className={`h-4 w-4 flex-shrink-0 ${archivingSoon + stationsLeaving > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-gray-400 dark:text-gray-500'}`} />
        {archivingSoon + stationsLeaving > 0 ? (
          <>
            <p className="flex-1 min-w-[14rem]">
              {archivingSoon > 0 && (
                <>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {archivingSoon.toLocaleString()} {archivingSoon === 1 ? 'product is' : 'products are'} archiving soon.
                  </span>{' '}
                  {archivingSoon === 1 ? "Its menu has ended and it isn't in use." : "Their menu has ended and they aren't in use."}{' '}
                </>
              )}
              {stationsLeaving > 0 && (
                <span className="font-medium text-gray-900 dark:text-white">
                  {stationsLeaving} {stationsLeaving === 1 ? 'station' : 'stations'} on Auto Fill {stationsLeaving === 1 ? 'has left the menu or is' : 'have left the menu or are'} leaving.
                </span>
              )}
            </p>
            <Button
              variant="open"
              onClick={() => applyFilter('menu_status', 'archive_soon')}
              className="gap-1 flex-shrink-0"
              data-guide="products-archiving-soon"
            >
              Review
              <ChevronRight className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <p className="flex-1 min-w-[14rem]">Products are archived {ARCHIVE_DAYS} days after their menu ends, unless they're in use.</p>
        )}
        {archived > 0 && (
          <Button variant="open" onClick={() => applyFilter('menu_status', 'archived')} className="flex-shrink-0" data-guide="products-archived">
            Archived ({archived.toLocaleString()})
          </Button>
        )}
      </div>
    </div>
  );
}

function RowLabel({ children }: { children: ReactNode }) {
  return <span className="text-sm text-gray-500 dark:text-gray-400 sm:py-2">{children}</span>;
}

function ChipRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5">{children}</div>;
}

// A count that applies a filter: same soft sky look as the Filters panel's active filter chips
function CountChip({ label, count, onClick, lead }: {
  label: string;
  count: number;
  onClick: () => void;
  lead?: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="tap h-9 inline-flex items-center gap-1.5 px-2.5 rounded-md border text-xs font-medium max-w-full bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:border-sky-400 dark:hover:border-sky-600 transition-colors"
    >
      {lead}
      <span className="truncate">{label}</span>
      <span className="tabular-nums text-sky-700/80 dark:text-sky-400/80">{count.toLocaleString()}</span>
    </button>
  );
}
