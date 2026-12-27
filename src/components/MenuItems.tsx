import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { MenuItem as MenuItemComponent, PRODUCT_ROW_COLS } from './MenuItem';
import { ProductsWeekSummary } from './ProductsWeekSummary';
import { MenuItem as MenuItemType, Device, FilterConfig } from '../types';
import { plainText } from '../lib/richText';
import { isCustomItem, matchesItemId } from '../lib/labelDisplay';
import { productDayparts } from '../lib/stations';
import { menuDaysInWeek, type LabelUse } from '../lib/weekSchedule';
import { onLabelsNotServed, weekSummary } from '../lib/productsWeek';
import { ArchivedList } from './ArchivedList';
import { Button } from './ui/button';
import { deletesOn } from '../lib/retention';
import { ArchivingSoonList } from './ArchivingSoonList';
import { LeavingStations } from './LeavingStations';
import type { LeavingStation } from '../lib/stationLeaving';

// Rows drawn at first, and added each time the end of the list scrolls into view
// (docs/PRODUCT_DATA_DELIVERY.md §10)
const PAGE = 100;
const NONE: MenuItemType[] = [];

interface MenuItemsProps {
  loading: boolean;
  error: string | null;
  // Every product (search reaches all of them)
  menuItems: MenuItemType[];
  // Archived ones, which are nowhere else
  archivedItems?: MenuItemType[];
  // The products in the Products week (lib/productsWeek.ts): what the summary, filters and Show all use
  weekItems: MenuItemType[];
  viewMode: 'grid' | 'list';
  setSelectedItem: (item: MenuItemType) => void;
  setShowDeviceModal: (show: boolean) => void;
  setWorkflowType: (type: 'manage' | 'assign' | null) => void;
  devices: Device[];
  onEdit?: (item: MenuItemType) => void;
  onOpen?: (item: MenuItemType) => void;
  // The product opened last (sky ring)
  lastOpenedMrn?: string | null;
  // Days each product (by MRN) is on labels in the selected week
  labelDaysByMrn?: Map<string, Set<number>>;
  // Dayparts and stations each product is on labels (custom products take theirs from here)
  labelUseByMrn?: Map<string, LabelUse>;
  searchValue?: string;
  activeFilters?: FilterConfig[];
  onFiltersChange?: (filters: FilterConfig[]) => void;
  onOpenFilters?: () => void;
  onFilteredCountChange?: (count: number) => void;
  selectedCycleWeek?: number;
  // e.g. "Nov 30 – Dec 6"
  weekLabel?: string;
  // Products added or changed by the last refresh, shown with a badge
  refreshTags?: Map<number, 'new' | 'updated'>;
  // Stations on Auto Fill that are leaving the menu, in Archiving soon
  leavingStations?: LeavingStation[];
  onKeepStation: (station: LeavingStation) => void;
  onRemoveStation: (station: LeavingStation) => void;
  onNameStation: (station: LeavingStation, to: { key: string; name: string }) => void;
}

export function MenuItems({
  loading,
  error,
  menuItems,
  archivedItems = NONE,
  weekItems,
  viewMode,
  setSelectedItem,
  setShowDeviceModal,
  setWorkflowType,
  devices,
  onEdit,
  onOpen,
  lastOpenedMrn,
  labelDaysByMrn,
  labelUseByMrn,
  searchValue = '',
  activeFilters = [],
  onFiltersChange,
  onOpenFilters,
  onFilteredCountChange,
  selectedCycleWeek = 0,
  weekLabel,
  refreshTags,
  leavingStations = [],
  onKeepStation,
  onRemoveStation,
  onNameStation,
}: MenuItemsProps) {
  // Days picked in the Day filter, underlined in each product's day strip
  const markDays = activeFilters.find(f => f.type === 'date')?.selectedValues.map(Number);
  const pickedDays = markDays?.length ? markDays : undefined;
  // Archiving soon reaches past the week (they aren't in it)
  const reviewing = activeFilters.find(f => f.type === 'menu_status')?.selectedValues[0];
  const reviewingArchive = reviewing === 'archive_soon';
  const reviewingArchived = reviewing === 'archived';
  const review = (status: 'archive_soon' | 'archived' | null) => onFiltersChange?.([
    ...activeFilters.filter(f => f.type !== 'menu_status'),
    ...(status ? [{ id: 'filter-menu_status', type: 'menu_status' as const, selectedValues: [status] }] : []),
  ]);
  const query = searchValue.trim().toLowerCase();
  const hasQuery = query !== '' || activeFilters.length > 0;

  // "Show all" from the summary. Searching or filtering resets it, so clearing them returns to
  // the summary rather than to the full list.
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { if (hasQuery) setShowAll(false); }, [hasQuery]);

  const applyFilters = (item: MenuItemType): boolean => {
    if (activeFilters.length === 0) return true;

    return activeFilters.every(filter => {
      switch (filter.type) {
        case 'daypart': {
          // The product's own dayparts; none means it's offered at all of them
          const dayparts = productDayparts(item);
          return dayparts.length === 0 || filter.selectedValues.some(value => dayparts.includes(value));
        }
        case 'station':
          if (isCustomItem(item)) {
            return filter.selectedValues.some(value => labelUseByMrn?.get(item.mrn)?.stations.has(value));
          }
          if (item.isGrouped && item.mealStations) {
            return filter.selectedValues.some(value => item.mealStations!.includes(value));
          }
          return filter.selectedValues.includes(item.mealStation);
        case 'usage': {
          // Same week as the day strips. "Not on the menu" is per day: the Day filter's days
          // when it's set (today, from the summary), otherwise any day of the week.
          const labelDays = labelDaysByMrn?.get(item.mrn);
          const onLabels = (labelDays?.size ?? 0) > 0;
          return filter.selectedValues.some(v =>
            v === 'labels' ? onLabels
              : v === 'not_served' ? onLabelsNotServed(item, selectedCycleWeek, labelDays, pickedDays)
              : !onLabels);
        }
        case 'menu_status':
          return filter.selectedValues[0] === 'archived' ? !!item.archivedAt : !!item.archiveOn;
        case 'refresh': {
          const tag = refreshTags?.get(item.id);
          return !!tag && filter.selectedValues.includes(tag);
        }
        case 'menu_item_name':
          return filter.selectedValues.some(value =>
            item.name.toLowerCase().includes(value.toLowerCase())
          );
        case 'menu_item_mrn':
          return filter.selectedValues.some(value => matchesItemId(item, value));
        case 'date': {
          // Days in the Products week (0–6): the source serves it that day or a label uses
          // it that day — the same two things the day strip shows
          const days = new Set(menuDaysInWeek(item, selectedCycleWeek));
          labelDaysByMrn?.get(item.mrn)?.forEach(d => days.add(d));
          return filter.selectedValues.some(v => days.has(Number(v)));
        }
        case 'week':
          return true;
        default:
          return true;
      }
    });
  };

  // Search: name, display name and IDs (not descriptions; docs/PRODUCT_DATA_DELIVERY.md §12 Q2)
  const matchesSearch = (item: MenuItemType) =>
    query === '' ||
    item.name.toLowerCase().includes(query) ||
    plainText(item.displayName).toLowerCase().includes(query) ||
    matchesItemId(item, query);

  const byName = (a: MenuItemType, b: MenuItemType) => a.name.localeCompare(b.name);

  // The week's matches, then (only when searching) products not on this week's menu, marked
  const { inWeek, notInWeek } = useMemo(() => {
    const scope = reviewingArchive ? menuItems : weekItems;
    const weekIds = new Set(scope.map(i => i.id));
    const inWeek = scope.filter(i => matchesSearch(i) && applyFilters(i))
      .sort((a, b) => (reviewingArchive ? a.archiveOn!.localeCompare(b.archiveOn!) : 0) || byName(a, b));
    const notInWeek = query === '' || reviewingArchive
      ? []
      : menuItems.filter(i => !weekIds.has(i.id) && matchesSearch(i) && applyFilters(i)).sort(byName);
    return { inWeek, notInWeek };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuItems, weekItems, query, activeFilters, labelDaysByMrn, labelUseByMrn, selectedCycleWeek, reviewingArchive, refreshTags]);

  // Archived matches: the list itself, and how many a search leaves out
  const archived = useMemo(
    () => (reviewingArchived || query !== ''
      ? archivedItems.filter(i => matchesSearch(i) && applyFilters(i))
        .sort((a, b) => deletesOn(a).localeCompare(deletesOn(b)) || byName(a, b))
      : NONE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [archivedItems, query, activeFilters, labelDaysByMrn, labelUseByMrn, selectedCycleWeek, reviewingArchived],
  );

  // This week's alert is about today; another week's is about any day in it
  const todayDow = new Date().getDay();
  const summary = useMemo(
    () => weekSummary(weekItems, selectedCycleWeek, labelDaysByMrn, selectedCycleWeek === 0 ? [todayDow] : undefined),
    [weekItems, selectedCycleWeek, labelDaysByMrn, todayDow],
  );
  // The last refresh's tags, counted in the week
  const refreshCounts = useMemo(() => {
    const counts = { new: 0, updated: 0 };
    for (const i of weekItems) {
      const tag = refreshTags?.get(i.id);
      if (tag) counts[tag]++;
    }
    return counts;
  }, [weekItems, refreshTags]);
  const archivingSoon = useMemo(() => menuItems.filter(i => i.archiveOn).length, [menuItems]);

  const showSummary = !hasQuery && !showAll;

  // "Showing X of Y" counts the week's products; matches outside the week are a group of their own
  useEffect(() => {
    onFilteredCountChange?.(showSummary ? weekItems.length : reviewingArchived ? archived.length : inWeek.length);
  }, [showSummary, reviewingArchived, archived.length, inWeek.length, weekItems.length, onFilteredCountChange]);

  // Progressive rendering: PAGE rows, then PAGE more as the end comes into view. Starts over
  // when the results change; always reaches the last opened product so coming back finds it.
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [query, activeFilters, showAll, selectedCycleWeek, viewMode]);
  const ordered = useMemo(() => [...inWeek, ...notInWeek], [inWeek, notInWeek]);
  const lastOpenedIndex = lastOpenedMrn ? ordered.findIndex(i => i.mrn === lastOpenedMrn) : -1;
  const shownLimit = Math.max(limit, lastOpenedIndex + 1);

  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || shownLimit >= ordered.length) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setLimit(l => l + PAGE);
    }, { rootMargin: '600px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, [shownLimit, ordered.length, showSummary]);

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-600 dark:border-sky-400 mx-auto"></div>
        <p className="mt-4 text-gray-600 dark:text-gray-400">Loading menu items...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="h-12 w-12 text-red-500 mx-auto" />
        <p className="mt-4 text-red-600 dark:text-red-400">{error}</p>
      </div>
    );
  }

  if (showSummary) {
    return (
      <ProductsWeekSummary
        summary={summary}
        archivingSoon={archivingSoon}
        archived={archivedItems.length}
        stationsLeaving={leavingStations.length}
        refreshCounts={refreshCounts}
        weekLabel={weekLabel}
        isThisWeek={selectedCycleWeek === 0}
        todayDow={todayDow}
        activeFilters={activeFilters}
        onFiltersChange={onFiltersChange}
        onOpenFilters={onOpenFilters}
        onShowAll={() => setShowAll(true)}
      />
    );
  }

  if (reviewingArchived) {
    return <ArchivedList items={archived} total={archivedItems.length} onBack={() => review(null)} />;
  }

  // A search doesn't list archived products, so it says when some match
  const archivedNote = archived.length > 0 && !reviewingArchive && (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm text-gray-600 dark:text-gray-400">
      {archived.length === 1 ? '1 archived product matches.' : `${archived.length} archived products match.`}
      <Button variant="open" onClick={() => review('archived')}>Show archived</Button>
    </div>
  );

  if (reviewingArchive) {
    const matchingStations = leavingStations.filter(s => s.name.toLowerCase().includes(query));
    return (
      <ArchivingSoonList
        items={inWeek}
        total={archivingSoon}
        archived={archivedItems.length}
        onShowArchived={() => review('archived')}
        hasStations={matchingStations.length > 0}
        stations={<LeavingStations stations={matchingStations} menuItems={menuItems} onKeep={onKeepStation} onRemove={onRemoveStation} onName={onNameStation} />}
        lastOpenedMrn={lastOpenedMrn}
        onOpen={onOpen}
        onAddToLabel={item => {
          setSelectedItem(item);
          setWorkflowType('assign');
          setShowDeviceModal(true);
        }}
        onBack={() => review(null)}
      />
    );
  }

  if (ordered.length === 0) {
    return (
      <div className="text-center py-12">
        <AlertCircle className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto" />
        <p className="mt-4 text-gray-600 dark:text-gray-400">
          {hasQuery ? 'No items match your search criteria' : 'No menu items available at this time'}
        </p>
        {archivedNote}
      </div>
    );
  }

  const weekName = selectedCycleWeek === 0 ? "this week's" : "next week's";
  const shownWeek = inWeek.slice(0, shownLimit);
  const shownOther = notInWeek.slice(0, Math.max(0, shownLimit - inWeek.length));

  const renderItem = (item: MenuItemType) => (
    <MenuItemComponent
      key={`${viewMode}-${item.id}`}
      item={item}
      setSelectedItem={setSelectedItem}
      setShowDeviceModal={setShowDeviceModal}
      setWorkflowType={setWorkflowType}
      viewMode={viewMode}
      devices={devices}
      onEdit={onEdit}
      onOpen={onOpen}
      lastOpened={!!lastOpenedMrn && item.mrn === lastOpenedMrn}
      labelDays={labelDaysByMrn?.get(item.mrn)}
      markDays={markDays}
      labelUse={labelUseByMrn?.get(item.mrn)}
      selectedCycleWeek={selectedCycleWeek}
      refreshTag={refreshTags?.get(item.id)}
    />
  );

  const otherHeading = shownOther.length > 0 && (
    <div className="pt-4 pb-1 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
      Not on {weekName} menu <span className="font-normal normal-case tracking-normal">· {notInWeek.length}</span>
    </div>
  );

  const more = shownLimit < ordered.length && (
    <div ref={sentinelRef} className="py-4 text-center text-xs text-gray-500 dark:text-gray-400">
      Showing {Math.min(shownLimit, ordered.length).toLocaleString()} of {ordered.length.toLocaleString()} · scroll for more, or use Filters to narrow
    </div>
  );

  if (viewMode === 'grid') {
    const columns = (n: number) => n <= 3
      ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
      : n <= 6
      ? 'grid-cols-1 md:grid-cols-3 lg:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-3 lg:grid-cols-4';

    return (
      <div>
        {shownWeek.length > 0 && (
          <div className={`grid ${columns(shownWeek.length)} gap-6`}>{shownWeek.map(renderItem)}</div>
        )}
        {otherHeading}
        {shownOther.length > 0 && (
          <div className={`grid ${columns(shownOther.length)} gap-6`}>{shownOther.map(renderItem)}</div>
        )}
        {more}
        {archivedNote}
      </div>
    );
  }

  // One flat list; daypart and station are filters, so they don't split it up
  return (
    <div className="space-y-1">
      {/* Header row */}
      <div className={`hidden lg:grid ${PRODUCT_ROW_COLS} gap-3 px-4 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider border-b border-gray-200 dark:border-gray-700`}>
        <span>Product</span>
        <span>Dayparts</span>
        <span>Stations</span>
        <span>Days</span>
        <span>Calories</span>
        <span>Price</span>
        <span />
      </div>

      {shownWeek.map(renderItem)}
      {otherHeading}
      {shownOther.map(renderItem)}
      {more}
      {archivedNote}
    </div>
  );
}
