import { AddsToLabels } from './Tablet';
import React, { useState, useMemo } from 'react';
import { MapPin, MoreVertical, Plus, ChevronRight, Calendar, Eye, Link2, Layers } from 'lucide-react';
import { MenuItem as MenuItemType, Device } from '../types';
import {
  Card,
  CardHeader,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { StationsModal } from './StationsModal';
import { daypartColor } from '../lib/daypartColors';
import { levelIconColor } from '@/lib/levelColors';
import { plainText } from '../lib/richText';
import { menuDaysInWeek, sortDayparts, type LabelUse } from '../lib/weekSchedule';
import { productDayparts, ALL_DAYPARTS } from '../lib/stations';
import { ProductDayStrip } from './ProductDays';
import { labelName, isCustomItem, wandId, linkedSourceId } from '../lib/labelDisplay';
import { CopyButton } from './CopyButton';
import { cardPrice, sizeOf } from '../lib/variants';
import { servedCount } from '../lib/servedAt';
import { ArchivingSoonBadge } from './ArchivingSoonList';

interface MenuItemProps {
  item: MenuItemType;
  setSelectedItem: (item: MenuItemType) => void;
  setShowDeviceModal: (show: boolean) => void;
  setWorkflowType: (type: 'manage' | 'assign' | null) => void;
  viewMode: 'grid' | 'list';
  devices: Device[];
  onEdit?: (item: MenuItemType) => void;
  // Opens the product sheet (card / row click, and View product in the menu)
  onOpen?: (item: MenuItemType) => void;
  // Opened last: sky ring, same as labels
  lastOpened?: boolean;
  // Days this product is on labels in the selected week
  labelDays?: Set<number>;
  // Where it's on labels; a custom product's dayparts and stations come only from here
  labelUse?: LabelUse;
  // Days picked in the Day filter: underlined in the day strip
  markDays?: number[];
  selectedCycleWeek?: number;
  refreshTag?: 'new' | 'updated';
}

// Columns shared by the product list header (MenuItems) and each row
export const PRODUCT_ROW_COLS = 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_150px_70px_80px_84px]';

export function MenuItem({
  item,
  setSelectedItem,
  setShowDeviceModal,
  setWorkflowType,
  viewMode,
  onEdit,
  onOpen,
  lastOpened,
  labelDays,
  labelUse,
  markDays,
  selectedCycleWeek,
  refreshTag,
}: MenuItemProps) {
  // Dayparts are the product's own (none = all dayparts). Stations: from the source for imported
  // products, from the labels it's on for custom ones
  const placement = useMemo(() => ({
    periods: sortDayparts(productDayparts(item)),
    stations: isCustomItem(item)
      ? [...(labelUse?.stations ?? [])].sort()
      : item.mealStations || (item.mealStation ? [item.mealStation] : []),
  }), [item, labelUse]);

  const menuDays = useMemo(
    () => menuDaysInWeek(item, selectedCycleWeek ?? 0),
    [item, selectedCycleWeek],
  );
  const [showStationsModal, setShowStationsModal] = useState(false);

  const isActive = item.isActive !== false;

  const handleOptionClick = (action: 'manage' | 'edit' | 'assign') => {

    switch (action) {
      case 'manage':
        setSelectedItem(item);
        setWorkflowType('manage');
        setShowDeviceModal(true);
        break;
      case 'edit':
        onEdit?.(item);
        break;
      case 'assign':
        setSelectedItem(item);
        setWorkflowType('assign');
        setShowDeviceModal(true);
        break;
    }
  };

  const handleAssignClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    handleOptionClick('assign');
  };

  const getDaypartColor = (daypart: string) => daypartColor(daypart).chip;

  const renderDaypartsAndStations = () => {
    // Normalize data - handle both grouped (arrays) and single (string) values
    const { periods, stations } = placement;
    const activeDays = menuDays;

    return (
      <div className="flex flex-col gap-2 w-full min-w-0">
        {/* Days: Webtrition menu, on labels, or both */}
        {(activeDays.length > 0 || (labelDays?.size ?? 0) > 0) && (
          <div className="flex items-center gap-2 w-full">
            <Calendar className="h-3.5 w-3.5 text-gray-500 dark:text-gray-400 flex-shrink-0" />
            <ProductDayStrip menuDays={activeDays} labelDays={labelDays} markDays={markDays} />
          </div>
        )}

        {/* Dayparts - color coded, no icon; none means all of them */}
        <div className="flex flex-wrap gap-1.5 w-full">
          {(periods.length > 0 ? periods : [ALL_DAYPARTS]).map((period, idx) => (
            <Badge
              key={idx}
              variant="outline"
              className={`text-xs border ${getDaypartColor(period)}`}
            >
              {period}
            </Badge>
          ))}
        </div>

        {/* Stations - show first one with expand button */}
        {stations.length > 0 && (
          <div className="w-full min-w-0">
            <div className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">Stations</div>
            <div className="flex items-start gap-2 w-full min-w-0">
              <div className="text-xs text-gray-700 dark:text-gray-300 truncate min-w-0" style={{ flexBasis: 0, flexGrow: 1 }}>
                {stations[0]}
              </div>
              {stations.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowStationsModal(true);
                  }}
                  className="flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap flex-shrink-0"
                >
                  +{stations.length - 1} more
                  <ChevronRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderOptionsMenu = () => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => e.stopPropagation()}
          className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          aria-label="More options"
        >
          <MoreVertical className="h-5 w-5 text-gray-400 dark:text-gray-500" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
        {onOpen && (
          <DropdownMenuItem onSelect={() => onOpen(item)}>
            <Eye />
            View product
          </DropdownMenuItem>
        )}
        <AddsToLabels><DropdownMenuItem onSelect={() => handleOptionClick('assign')}>
          <Plus />
          Add to label
        </DropdownMenuItem></AddsToLabels>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Quick add to a label
  const renderAddButton = () => (
    <AddsToLabels><Button
      variant="outline"
      size="sm"
      onClick={handleAssignClick}
      aria-label="Add to label"
      title="Add to label"
      className="h-9 w-9 p-0 text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-900/30"
    >
      <Plus className="h-4 w-4" />
    </Button></AddsToLabels>
  );

  if (viewMode === 'list') {
    const { periods, stations } = placement;
    const opensProduct = !!onOpen;

    return (
      <>
        <StationsModal
          isOpen={showStationsModal}
          onClose={() => setShowStationsModal(false)}
          stations={stations}
          itemName={item.name}
        />
        <div
          onClick={opensProduct ? () => onOpen!(item) : undefined}
          data-product-id={item.id}
          className={`group grid grid-cols-[minmax(0,1fr)_auto_auto] ${PRODUCT_ROW_COLS} gap-3 items-center px-4 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/50 rounded-lg transition-all ${
            opensProduct ? 'hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-sm cursor-pointer' : ''
          } ${!isActive ? 'opacity-50' : ''} ${lastOpened ? 'ring-2 ring-sky-400 dark:ring-sky-500' : ''}`}
        >
          {/* Product name + MRN (dayparts and stations fold in under lg) */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.name}{sizeOf(item) && <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">· {sizeOf(item)}</span>}</span>
                {refreshTag && <RefreshTagBadge tag={refreshTag} />}
                {item.archiveOn && <ArchivingSoonBadge on={item.archiveOn} />}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                <ItemIds item={item} />
                {item.displayName?.trim() && <> · Shows as “{labelName(item)}”</>}
                <span className="lg:hidden">
                  {` · ${periods.length > 0 ? periods.join(', ') : ALL_DAYPARTS}`}
                  {stations.length > 0 && ` · ${stations.length} ${stations.length === 1 ? 'station' : 'stations'}`}
                </span>
              </p>
            </div>
          </div>

          {/* Dayparts */}
          <div className="hidden lg:flex items-center gap-1 min-w-0" title={periods.length ? periods.join(', ') : ALL_DAYPARTS}>
            {(periods.length > 0 ? periods : [ALL_DAYPARTS]).slice(0, 2).map(period => (
              <Badge key={period} variant="outline" className={`text-xs border flex-shrink-0 ${getDaypartColor(period)}`}>
                {period}
              </Badge>
            ))}
            {periods.length > 2 && (
              <span className="text-xs text-gray-500 dark:text-gray-400 flex-shrink-0">+{periods.length - 2}</span>
            )}
          </div>

          {/* Stations */}
          <div className="hidden lg:flex items-center gap-1.5 min-w-0">
            {stations.length > 0 ? (
              <>
                <MapPin className={`h-3.5 w-3.5 flex-shrink-0 ${levelIconColor('placement')}`} />
                <span className="text-sm text-gray-600 dark:text-gray-400 truncate" title={stations.join('\n')}>
                  {stations[0]}
                </span>
                {stations.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowStationsModal(true);
                    }}
                    className="text-xs text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap flex-shrink-0"
                  >
                    +{stations.length - 1}
                  </button>
                )}
              </>
            ) : (
              <span className="text-xs text-gray-400 dark:text-gray-500">No stations</span>
            )}
          </div>

          {/* Days: Webtrition menu, on labels, or both */}
          <div className="hidden lg:flex items-center min-w-0">
            <ProductDayStrip menuDays={menuDays} labelDays={labelDays} markDays={markDays} />
          </div>

          <span className="hidden lg:block text-xs text-gray-500 dark:text-gray-400 tabular-nums">{item.calories} cal</span>
          <span className="text-sm font-medium text-sky-700 dark:text-sky-400 tabular-nums">${cardPrice(item)}</span>

          <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
            {renderAddButton()}
            {renderOptionsMenu()}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <StationsModal
        isOpen={showStationsModal}
        onClose={() => setShowStationsModal(false)}
        stations={placement.stations}
        itemName={item.name}
      />
      <Card
        onClick={onOpen ? () => onOpen(item) : undefined}
        data-product-id={item.id}
        className={`bg-white dark:bg-gray-800 shadow-sm hover:shadow-md transition-shadow p-6 group flex flex-col min-h-[280px] ${onOpen ? 'cursor-pointer' : ''} ${!isActive ? 'opacity-50' : ''} ${lastOpened ? 'ring-2 ring-sky-400 dark:ring-sky-500' : ''} relative overflow-hidden`}
      >
      {/* Top row with MRN and the quick add */}
      <CardHeader className="p-0 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
              <ItemIds item={item} />
            </span>
            {refreshTag && <RefreshTagBadge tag={refreshTag} />}
            {item.archiveOn && <ArchivingSoonBadge on={item.archiveOn} />}
          </div>
          <div className="flex items-center gap-2 relative z-10" onClick={e => e.stopPropagation()}>
            {renderAddButton()}
          </div>
        </div>
      </CardHeader>

      {/* Content area - flex-1 to push the bottom content down */}
      <CardContent className="flex-1 p-0 min-w-0">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {item.name}
          {sizeOf(item) && <span className="ml-1.5 text-sm font-normal text-gray-500 dark:text-gray-400">· {sizeOf(item)}</span>}
        </h3>
        {(item.description || item.enticingDescription) && (
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-3">
            {plainText(item.enticingDescription || item.description)}
          </p>
        )}
      </CardContent>

      {/* Bottom content - always at the bottom */}
      <CardFooter className="flex-col space-y-4 p-0 mt-4 min-w-0">
        {/* Daypart and Station info */}
        {renderDaypartsAndStations()}

        {/* Price and options */}
        <div className="flex items-center justify-between pt-4 border-t dark:border-gray-700 w-full">
          <div className="flex items-center gap-4 text-sm">
            <span className="text-gray-500 dark:text-gray-400">
              {item.calories} cal
            </span>
            <span className="font-medium text-sky-700 dark:text-sky-400">
              ${cardPrice(item)}
            </span>
          </div>
          {renderOptionsMenu()}
        </div>
      </CardFooter>
    </Card>
    </>
  );
}

function RefreshTagBadge({ tag }: { tag: 'new' | 'updated' }) {
  return tag === 'new' ? (
    <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-white">New</span>
  ) : (
    <span className="rounded-full bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">Updated</span>
  );
}

// The WAND ID first; a linked item also shows the source item it's linked to
function ItemIds({ item }: { item: MenuItemType }) {
  const source = linkedSourceId(item);
  return (
    <>
      <span className="inline-flex items-center gap-0.5" data-guide="product-id">
        ID {wandId(item)}
        <CopyButton value={wandId(item)} size="xs" />
      </span>
      {servedCount(item) > 1 && (
        <span className="inline-flex items-center gap-1 ml-2 font-normal text-gray-400 dark:text-gray-500" title={item.variants!.filter(v => v.section === undefined || v.daypart !== 'All Day').map(v => `${v.station} · ${v.daypart}`).join('\n')}>
          <Layers className="h-3 w-3 flex-shrink-0" />
          Served at {servedCount(item)}
        </span>
      )}
      {source && (
        <span className="inline-flex items-center gap-1 ml-2 font-normal text-gray-400 dark:text-gray-500" title={`Linked to source item ${source}`}>
          <Link2 className="h-3 w-3 flex-shrink-0" />
          {source}
          <CopyButton value={source} label="source ID" size="xs" />
        </span>
      )}
    </>
  );
}
