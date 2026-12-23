import type { ReactNode } from 'react';
import { AlertTriangle, Archive, CalendarDays, ChevronRight, List } from 'lucide-react';
import { Button } from './ui/button';
import { daypartColor } from '../lib/daypartColors';
import { DAY_NAMES } from '../lib/availability';
import {
  ARCHIVE_DAYS, OFF_MENU_DAYS,
  type RetentionSummary, type WeekSummary,
} from '../lib/productsWeek';
import { FilterConfig, FilterType } from '../types';

// What Products opens on (docs/PRODUCT_DATA_DELIVERY.md §10.1): the week's products as counts in
// one compact card instead of a list. Each count is a chip that applies its filter (and becomes
// that filter's chip in the Filters panel). An amber alert on top for products on labels today
// that today's menu isn't serving; the retention policy at the bottom.

const TOP_STATIONS = 8;

interface ProductsWeekSummaryProps {
  summary: WeekSummary;
  retention: RetentionSummary;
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
  retention,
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

      {/* Retention policy (menu platform spec §10.5), always shown so people know what happens */}
      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs text-gray-500 dark:text-gray-400">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          <Archive className="h-4 w-4 flex-shrink-0 text-gray-400 dark:text-gray-500" />
          <p>
            Products the menu hasn't served for {OFF_MENU_DAYS} days are listed as not on the menu, and archived
            after {ARCHIVE_DAYS} days. Archived products keep their edits and come back if the menu serves them
            again; after a year in the archive they're deleted. Products on labels are never archived.
          </p>
        </div>
        {retention.offMenu > 0 && (
          <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
            {retention.archiveSoon > 0 && (
              <button
                onClick={() => applyFilter('menu_status', 'archive_soon')}
                className="tap h-9 px-2 inline-flex items-center gap-1 rounded-lg text-sm font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/30"
                data-guide="products-archiving-soon"
              >
                Archiving soon ({retention.archiveSoon})
                <span className="text-xs font-normal">· Review</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            <CountChip
              label="Not on the menu"
              count={retention.offMenu}
              onClick={() => applyFilter('menu_status', 'off_menu')}
            />
          </div>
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
