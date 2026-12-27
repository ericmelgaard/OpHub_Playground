import React, { useState, useCallback, ReactNode, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  Trash2,
  Clock,
  Plus,
  AlertTriangle,
  Search,
  ArrowLeftRight,
  CalendarOff,
  Undo2, Sparkles } from 'lucide-react';
import { Device, MenuItem, DevicePage as DevicePageType, Substitution, SubstitutionKey, SubstitutionContext, ResolvedItem } from '../types';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DAY_NAMES, isItemActiveForDaypart, DAY_ABBR } from '../lib/availability';
import { resolveItemsForDay, hasSubstitutionOnAnyDay, shortDate, substituteDate, thisWeek, type SubstituteWeek, type SubstitutionPlace, type SubstitutionSpot } from '../lib/substitutions';
import { QuickAddModal } from './QuickAddModal';
import { ItemActionSheet } from './ItemActionSheet';
import { SubstitutionFlow } from './SubstitutionFlow';
import { PageActionBar } from './PageActionBar';
import { PinLock } from './Tablet';
import { useTablet, withPin } from '../lib/tablet';
import { AddImage, IMAGE_TYPES, PageImageCard } from './AddImage';
import { imageDays, imageOn, type PageImages } from '../lib/pageImages';
import type { DisplayToggle } from './DayToggle';
import { ThreeStageToggle, SomeDaysTag } from './DayToggle';
import { AllDaypartsEditor } from './AllDaypartsEditor';
import { AutoFillStation, LastTimeTag, type StationList } from './AutoFillStation';
import type { AutoFillView } from '../workflows/useAutoFillPage';
import { LabelAnchor } from './LabelAnchor';
import { ProductDayStrip } from './ProductDays';
import { getShownItems, isBaseOffered, isOfferedOnDay, isOfferedEveryDay, isCustomItem, offeredDays, toggleFor, labelName, labelPrice, labelPortion, followsSource, customOfferedOn, followsLabel, localDaypartSource, LabelDayOverrides, ItemDayOverrides } from '../lib/labelDisplay';
import { daypartColor } from '../lib/daypartColors';
import { inStations, itemStations, servesDaypart, stationKey, stationOptions } from '../lib/stations';
import { STATION } from '../lib/fieldNames';
import { StationFilter, DaypartFilter, type DaypartOption } from './StationPicker';
import { itemDayparts } from '../lib/productValues';
import { productDayparts } from '../lib/stations';
import { formatWeekRange, formatEditingDay, sortDayparts, WEEK_ORDER } from '../lib/weekSchedule';
import { plainText } from '../lib/richText';
import { LabelName } from './RichText';
import { useOpenDays } from '../lib/siteSettings';
import { VariantChooser } from './VariantChooser';
import { choiceHint, customAddDaypart, pickVariant, placedVariantOf, sizeOf, variantLabel, variantStatus, variantValues, variantsIn } from '../lib/variants';
import type { PlacedVariant } from '../types';

interface DeviceSettingsModalProps {
  showDeviceSettingsModal: boolean;
  selectedDeviceSettings: Device | null;
  setShowDeviceSettingsModal: (show: boolean) => void;
  setSelectedDeviceSettings: (device: Device | null) => void;
  removeItemFromDevice: (itemId: number, deviceId: string, pageId: string) => void;
  reorderItems: (deviceId: string, pageId: string, startIndex: number, endIndex: number) => void;
  header?: ReactNode;
  setNotifications: (count: number) => void;
  selectedDaypart?: string | null;
  onSelectedDaypartChange?: (daypart: string | null) => void;
  menuItems?: MenuItem[];
  onInlineAddItems?: (device: Device, items: MenuItem[], pageId: string, note?: string) => void;
  onInlineRemoveItems?: (device: Device, itemIds: number[], pageId: string) => void;
  // On / Off / Auto for one day of the week, or every day at once
  onToggleItemDisplay?: (device: Device, pageId: string, itemId: number, day: number | 'every-day', toggle: DisplayToggle) => void;
  // Sets an item's whole week on a page (Off / On per day; missing days are Auto)
  onSetItemDays?: (device: Device, pageId: string, itemId: number, days: ItemDayOverrides, summary: string, queue?: boolean) => void;
  // Products → product sheet → Add to label: Available Items starts filtered to that variant's
  // station and daypart (visible, clearable filters; adding uses them like any filter)
  // Opened from a product's sheet: the daypart to browse, and the serving location picked there,
  // used for that product only. The Station filter itself always opens on All stations.
  initialFilters?: { mrn: string; station: string; daypart: string; section?: string } | null;
  // Sets which variant (meal station + daypart, portion) an item on a page stands for
  onSetItemVariant?: (device: Device, pageId: string, itemId: number, variant: PlacedVariant, followsDaypart: string | null) => void;
  recentlyAddedItemIds?: Set<number>;
  itemDisplayToggles?: LabelDayOverrides;
  // Why day On / Off can't be used here (Core Menu); toggles show but are disabled
  dayOverridesLocked?: string;
  onCreateMenuItem?: (item: { name: string; price: string; mealPeriod: string; mealStation: string }) => Promise<MenuItem | null>;
  substitutionMap?: Map<SubstitutionKey, Substitution>;
  // The week a substitute's date is in
  substituteWeek?: SubstituteWeek;
  // Other label pages with the product that day
  placesFor?: (spot: SubstitutionSpot) => SubstitutionPlace[];
  // Null ends it
  onSubstitute?: (original: MenuItem, spots: SubstitutionSpot[], item: MenuItem | null) => void;
  // Runs several adds made with one tap, so one Undo takes them all back. onUndoAdd is there while
  // that's still possible (nothing else changed since)
  onAddTogether?: (add: () => void) => void;
  onUndoAdd?: () => void;
  // Auto Fill's stations on this label; without it the button adds what's listed one by one
  autoFill?: AutoFillView;
  // Pictures that cover a page; without it there's no Add image
  pageImages?: PageImages;
  // Starting text for the Available Items search
  initialItemSearch?: string;
  // First day (Sunday, YYYY-MM-DD) of the week being edited, for the day strip's dates
  weekStart?: string | null;
  // How often the dated week being edited repeats on a label, in weeks; null when it doesn't
  repeatsEvery?: (deviceId: string) => number | null;
  // Day to start on (defaults to today); changes are reported back
  initialDay?: number | 'every-day';
  onSelectedDayChange?: (day: number | 'every-day') => void;
  // Off when stepping label to label, so the page doesn't slide in every time
  animateIn?: boolean;
}

const getDaypartColor = (daypart: string) => daypartColor(daypart).text;

const getDaypartBg = (daypart: string) => daypartColor(daypart).softBg;

const getDisplayedItems = (page: DevicePageType): MenuItem[] => {
  return page.itemOrder
    .map((id) => page.assignedItems.find((item) => item.id === id))
    .filter((item): item is MenuItem => {
      if (!item) return false;
      if (item.isActive === false) return false;
      return isItemActiveForDaypart(item, page.daypart);
    })
    .slice(0, page.displayCapacity);
};

const hasWarning = (page: DevicePageType) => getDisplayedItems(page).length === 0 && imageDays(page).length === 0;

export function DeviceSettingsModal({
  showDeviceSettingsModal,
  selectedDeviceSettings,
  removeItemFromDevice,
  reorderItems,
  header,
  setNotifications,
  selectedDaypart = null,
  onSelectedDaypartChange,
  initialItemSearch = '',
  weekStart = null,
  repeatsEvery,
  initialDay,
  onSelectedDayChange,
  animateIn = true,
  menuItems = [],
  onInlineAddItems,
  onInlineRemoveItems,
  onToggleItemDisplay,
  onSetItemDays,
  onSetItemVariant,
  initialFilters,
  recentlyAddedItemIds,
  itemDisplayToggles = {},
  dayOverridesLocked,
  onCreateMenuItem,
  substitutionMap = new Map(),
  substituteWeek = thisWeek(),
  placesFor,
  onSubstitute,
  onAddTogether,
  onUndoAdd,
  autoFill,
  pageImages,
}: DeviceSettingsModalProps) {
  const [internalDaypart, setInternalDaypart] = useState<string | null>(selectedDaypart);
  const [selectedDay, setSelectedDayState] = useState<number | 'every-day'>(() => initialDay ?? new Date().getDay());
  // A day the site is closed (Site settings → Business days): no empty-page warnings
  const openDays = useOpenDays();
  const dayClosed = selectedDay !== 'every-day' && !openDays.includes(selectedDay);
  const setSelectedDay = useCallback((day: number | 'every-day') => {
    setSelectedDayState(day);
    onSelectedDayChange?.(day);
  }, [onSelectedDayChange]);
  // What a tablet's level lets staff change here; everything anywhere else. In Every day and in the Core
  // Menu each change reaches the whole week, and so do the order and removing on any day.
  const { can } = useTablet();
  const wholeWeek = selectedDay === 'every-day' || weekStart === null;
  const canEdit = wholeWeek ? can.weeks : can.days;
  const canSwitch = wholeWeek ? can.weeks : can.toggle;
  const [searchValue, setSearchValue] = useState(initialItemSearch);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  // A picture picked from the device, being made to fit
  const [imageFile, setImageFile] = useState<File | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  // The last Auto Fill, for its Undo
  const [addedTogether, setAddedTogether] = useState<{ count: number; station: string; pageId: string; day: number | 'every-day' } | null>(null);
  const [recentlyAddedIds, setRecentlyAddedIds] = useState<Set<number>>(new Set());
  // Items waiting for a station / portion choice (adding, or fixing one on the page), one at a time
  const [choosing, setChoosing] = useState<{
    target: Device; product: MenuItem; pageId: string; daypart: string; pageDaypart: string;
    mode: 'add' | 'fix'; current?: PlacedVariant | null;
    // All pages: one choice for several pages (each keeps its own daypart for the follow link)
    group?: { pageId: string; pageDaypart: string }[];
  }[]>([]);

  useEffect(() => { setInternalDaypart(selectedDaypart); }, [selectedDaypart]);

  // A label with one page has no All pages: it's always on that page
  const onlyDaypart = selectedDeviceSettings?.pages.length === 1 ? selectedDeviceSettings.pages[0].daypart : null;
  const activeDaypart = onlyDaypart ?? internalDaypart ?? selectedDaypart;

  useEffect(() => {
    if (selectedDeviceSettings) {
      const warnings = selectedDeviceSettings.pages.filter(p => hasWarning(p));
      setNotifications(warnings.length);
    }
  }, [selectedDeviceSettings, setNotifications]);

  const mealPeriods = useMemo(
    () => Array.from(new Set(menuItems.map(i => i.mealPeriod).filter(Boolean))),
    [menuItems]
  );
  // Every station name once (for Quick Add and substitutions)
  const stations = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const i of menuItems) if (i.mealStation && !byKey.has(stationKey(i.mealStation))) byKey.set(stationKey(i.mealStation), i.mealStation.trim());
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }, [menuItems]);

  // Station key, or null for all stations. Always opens on all: only the person narrows it, since
  // picking a station hides custom products (they have none)
  const [stationFilter, setStationFilter] = useState<string | null>(null);
  // Source daypart Available Items lists; null = the page's default (see browseDp)
  const [browseDaypart, setBrowseDaypart] = useState<string | null>(null);
  // Opens on the starting daypart (from a product's sheet) once; after that each page starts on its own
  const initialDaypartUsed = useRef(false);
  useEffect(() => {
    if (!initialDaypartUsed.current && initialFilters?.daypart) {
      initialDaypartUsed.current = true;
      setBrowseDaypart(initialFilters.daypart === activeDaypart ? null : initialFilters.daypart);
      return;
    }
    setBrowseDaypart(null);
  }, [activeDaypart]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every daypart in the product data (the source may use ones labels don't, like Brunch)
  const dataDayparts = useMemo(() => {
    const seen = new Set<string>();
    menuItems.forEach(i => productDayparts(i).forEach(p => seen.add(p)));
    return sortDayparts(seen);
  }, [menuItems]);
  // Open when arriving with a search, so a product not offered today still shows
  const [showNotAvailable, setShowNotAvailable] = useState(!!initialItemSearch);
  const [showNotAvailableAssigned, setShowNotAvailableAssigned] = useState(false);
  // Items turned Off while looking at this day stay in the list (struck through) so it can be
  // undone; anything else that's Off for the day goes under Not available
  const [justTurnedOff, setJustTurnedOff] = useState<Set<string>>(new Set());
  // The item ids in each page list as drawn (items not available that day aren't in it), so a
  // drop position in the list can be placed in the page's full item order
  const shownOrderRef = useRef<Record<string, number[]>>({});
  const [confirmClearPage, setConfirmClearPage] = useState(false);
  const [actionSheetState, setActionSheetState] = useState<{
    isOpen: boolean;
    resolvedItem: ResolvedItem | null;
    anchorRect: DOMRect | null;
  }>({ isOpen: false, resolvedItem: null, anchorRect: null });
  const [substitutionContext, setSubstitutionContext] = useState<SubstitutionContext | null>(null);

  const handleClearPage = () => {
    if (!currentPage || !device) return;
    const allIds = currentPage.assignedItems.map(i => i.id);
    if (autoFill) autoFill.clearPage(currentPage.id);
    else if (allIds.length === 0) return;
    else if (onInlineRemoveItems) {
      onInlineRemoveItems(device, allIds, currentPage.id);
    } else {
      allIds.forEach(id => removeItemFromDevice(id, device.id, currentPage.id));
    }
    setConfirmClearPage(false);
  };

  const handleItemTap = (resolved: ResolvedItem, e: React.MouseEvent) => {
    if (!can.weeks && !can.substitute) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setActionSheetState({ isOpen: true, resolvedItem: resolved, anchorRect: rect });
  };

  const handleStartSubstitution = () => {
    const on = substituteDate(substituteWeek, selectedDay);
    if (!actionSheetState.resolvedItem || !currentPage || !device || !('date' in on)) return;
    setSubstitutionContext({
      originalItem: actionSheetState.resolvedItem.originalItem || actionSheetState.resolvedItem.item,
      deviceId: device.id,
      daypart: currentPage.daypart,
      date: on.date,
    });
    setActionSheetState({ isOpen: false, resolvedItem: null, anchorRect: null });
  };

  const handleEndSubstitution = () => {
    const { originalItem, substitution } = actionSheetState.resolvedItem ?? {};
    if (!originalItem || !substitution || !currentPage || !device) return;
    onSubstitute?.(originalItem, [{ deviceId: device.id, daypart: currentPage.daypart, mrn: originalItem.mrn, date: substitution.date }], null);
    setActionSheetState({ isOpen: false, resolvedItem: null, anchorRect: null });
  };

  const handleSubstitutionComplete = (substituteItem: MenuItem, also: SubstitutionPlace[]) => {
    if (!substitutionContext) return;
    const { originalItem, deviceId, daypart, date } = substitutionContext;
    onSubstitute?.(originalItem, [{ deviceId, daypart }, ...also]
      .map(p => ({ deviceId: p.deviceId, daypart: p.daypart, mrn: originalItem.mrn, date })), substituteItem);
    setSubstitutionContext(null);
  };

  // The page's own copy of the item in the action menu (it carries the variant it stands for)
  const actionPageItem = () => actionSheetState.resolvedItem && currentPage
    ? currentPage.assignedItems.find(i => i.id === actionSheetState.resolvedItem!.originalItemId)
    : undefined;
  // Which meal station it stands for, offered when it's served at more than one
  const actionStation = () => {
    const item = actionPageItem();
    // One its station adds stands for that station
    if (item && currentPage && autoFill?.stationOf(currentPage.id, item.id)) return null;
    // A custom product: only when another of its sections is offered in this daypart
    const choices = item && currentPage && item.servedAt ? variantsIn(item, placedVariantOf(item)?.daypart ?? currentPage.daypart).length : item?.variants?.length ?? 0;
    return item && currentPage && onSetItemVariant && can.weeks && choices > 1
      ? variantStatus(item, currentPage.daypart)
      : null;
  };
  const handleActionStation = () => {
    const item = actionPageItem();
    if (!item || !currentPage || !device) return;
    setChoosing(q => [...q, {
      target: device, product: item, pageId: currentPage.id,
      daypart: item.followsDaypart || currentPage.daypart, pageDaypart: currentPage.daypart,
      mode: 'fix', current: item.variant,
    }]);
    setActionSheetState({ isOpen: false, resolvedItem: null, anchorRect: null });
  };

  const handleActionRemove = () => {
    if (!actionSheetState.resolvedItem || !currentPage || !device) return;
    const itemId = actionSheetState.resolvedItem.originalItemId;
    if (onInlineRemoveItems) onInlineRemoveItems(device, [itemId], currentPage.id);
    else removeItemFromDevice(itemId, device.id, currentPage.id);
    setActionSheetState({ isOpen: false, resolvedItem: null, anchorRect: null });
  };

  // One add path. Each item on a label has its own week (Off / Auto / On per day):
  // - Added in Every day: every day, following the product's days (Auto).
  // - Added on one day: that day only; the other six are Off. To follow the source all week,
  //   add it in Every day (or turn the other days back to Auto).
  // Added from another source daypart (the daypart picked in Available Items), the item follows
  // that daypart's days: a Brunch item on the Breakfast page is Auto on Brunch's days.
  // Custom products have no days to follow, so they're On, not Auto, for the days they're added
  // to (or Auto would leave them hidden).
  // All pages adds to every page, like Every day adds to every day; a page whose daypart doesn't
  // serve the product gets it following the product's own daypart, as adding it there would.
  // The Core Menu can't hold day settings, so there it always follows the product.
  // Turn a day back on for an item already on the page: Auto when its source offers that day, else On
  const dayBackState = (item: MenuItem, daypart: string, day: number): DisplayToggle =>
    !isCustomItem(item) && isBaseOffered(item, daypart, day) ? 'auto' : 'on';

  // Adding a source product names its variant first: chosen by logic when only one fits the
  // daypart (its own, or the one it follows), otherwise the person picks
  const addToPage = (target: Device, product: MenuItem, pageId: string, fromDaypart?: string) => {
    if (!onInlineAddItems) return;
    const page = target.pages.find(p => p.id === pageId);
    if (!page) return;
    if (page.assignedItems.some(i => i.id === product.id)) {
      commitAdd(target, product, pageId, fromDaypart);
      return;
    }
    // The station filter narrows it: one serving location left is picked, no question
    const daypart = isCustomItem(product) ? customAddDaypart(product, page.daypart, fromDaypart) : fromDaypart || page.daypart;
    const pick = pickVariant(product, daypart, stationKeysFor(product, daypart));
    if (pick.kind === 'none') commitAdd(target, product, pageId, fromDaypart);
    else if (pick.kind === 'inferred') commitAdd(target, { ...product, variant: pick.variant }, pageId, fromDaypart);
    else setChoosing(q => [...q, { target, product, pageId, daypart, pageDaypart: page.daypart, mode: 'add' }]);
  };

  // All pages: one add across several pages. The daypart each page takes it from is already
  // settled (its own, or the pageless one picked), so the station is asked at most once per
  // daypart, never once per page.
  const addToPages = (target: Device, product: MenuItem, adds: { pageId: string; follows?: string }[]) => {
    if (!onInlineAddItems) return;
    const groups = new Map<string, { pageId: string; pageDaypart: string; follows?: string }[]>();
    for (const a of adds) {
      const page = target.pages.find(p => p.id === a.pageId);
      if (!page) continue;
      // Already on the page: nothing to choose
      if (page.assignedItems.some(i => i.id === product.id)) {
        commitAdd(target, product, a.pageId, a.follows);
        continue;
      }
      const dp = isCustomItem(product) ? customAddDaypart(product, page.daypart, a.follows) : a.follows || page.daypart;
      groups.set(dp, [...(groups.get(dp) ?? []), { pageId: a.pageId, pageDaypart: page.daypart, follows: a.follows }]);
    }
    for (const [dp, list] of groups) {
      const pick = pickVariant(product, dp);
      if (pick.kind === 'choose') {
        setChoosing(q => [...q, {
          target, product, pageId: list[0].pageId, daypart: dp, pageDaypart: list[0].pageDaypart, mode: 'add',
          group: list.map(({ pageId, pageDaypart }) => ({ pageId, pageDaypart })),
        }]);
        continue;
      }
      const item = pick.kind === 'inferred' ? { ...product, variant: pick.variant } : product;
      list.forEach(a => commitAdd(target, item, a.pageId, a.follows));
    }
  };

  const commitAdd = (target: Device, product: MenuItem, pageId: string, fromDaypart?: string) => {
    if (!onInlineAddItems) return;
    const page = target.pages.find(p => p.id === pageId);
    // Already on the page (not showing this day): adding it here turns this day on
    const onPage = page?.assignedItems.find(i => i.id === product.id);
    if (page && onPage) {
      if (selectedDay === 'every-day' || dayOverridesLocked || !onToggleItemDisplay) return;
      onToggleItemDisplay(target, pageId, product.id, selectedDay, dayBackState(onPage, page.daypart, selectedDay));
      return;
    }
    const pageDaypart = page?.daypart ?? '';
    const item: MenuItem = fromDaypart && !isCustomItem(product) && fromDaypart !== pageDaypart
      ? { ...product, followsDaypart: fromDaypart }
      : product;
    if (dayOverridesLocked) { onInlineAddItems(target, [item], pageId); return; }
    const noDaysHere = (isCustomItem(item) && !(item.activeDays?.length)) || !followsSource(item, pageDaypart);
    const days: ItemDayOverrides = {};
    for (const d of [0, 1, 2, 3, 4, 5, 6]) {
      // A custom product added in Every day starts on the days it's offered
      const added = selectedDay === 'every-day' ? !isCustomItem(item) || customOfferedOn(item, d, pageDaypart) : d === selectedDay;
      if (!added) days[d] = 'off';
      else if (noDaysHere) days[d] = 'on';
      // Added on a day its source doesn't offer ("Add anyway"): On, or Auto would hide it
      else if (selectedDay !== 'every-day' && !isBaseOffered(item, pageDaypart, d)) days[d] = 'on';
    }
    // One change: "Added Pancakes · Tue only". Its days go in the working copy first (no change of
    // their own); the add writes them when applied.
    const note = selectedDay === 'every-day'
      ? (isCustomItem(item) && WEEK_ORDER.some(d => !customOfferedOn(item, d, pageDaypart)) ? WEEK_ORDER.filter(d => customOfferedOn(item, d, pageDaypart)).map(d => DAY_ABBR[d]).join(', ') : undefined)
      : `${DAY_ABBR[selectedDay]} only`;
    if (Object.keys(days).length > 0) {
      if (onSetItemDays) onSetItemDays(target, pageId, item.id, days, '', false);
      else if (onToggleItemDisplay) {
        for (const [d, state] of Object.entries(days)) onToggleItemDisplay(target, pageId, item.id, Number(d), state as DisplayToggle);
      }
    }
    onInlineAddItems(target, [item], pageId, note);
  };

  // Move an item to a place in the list as shown, by dragging or with Move up / Move down
  const moveShown = useCallback((pageId: string, movedId: number, toIndex: number) => {
    const page = selectedDeviceSettings?.pages.find(p => p.id === pageId);
    const shown = shownOrderRef.current[pageId];
    const from = page ? page.itemOrder.indexOf(movedId) : -1;
    if (!selectedDeviceSettings || !page || !shown || from < 0) return;
    // The list can skip items (not available that day), so its indexes aren't the page order's:
    // place the item just before the shown item it was dropped above, or after the last shown one
    const rest = page.itemOrder.filter(id => id !== movedId);
    const shownRest = shown.filter(id => id !== movedId);
    const before = shownRest[toIndex];
    const to = before !== undefined
      ? rest.indexOf(before)
      : shownRest.length > 0 ? rest.indexOf(shownRest[shownRest.length - 1]) + 1 : rest.length;
    if (to < 0 || to === from) return;
    reorderItems(selectedDeviceSettings.id, pageId, from, to);
  }, [selectedDeviceSettings, reorderItems]);

  const handleDragEnd = useCallback((result: DropResult) => {
    if (!result.destination || !selectedDeviceSettings) return;
    const { source, destination } = result;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    if (destination.droppableId === 'trash-zone') {
      if (source.droppableId.startsWith('avail-')) return;
      const pageId = source.droppableId.split('|')[1] || source.droppableId;
      const itemId = parseInt(result.draggableId, 10);
      if (onInlineRemoveItems && itemId) {
        onInlineRemoveItems(selectedDeviceSettings, [itemId], pageId);
      } else {
        removeItemFromDevice(itemId, selectedDeviceSettings.id, pageId);
      }
      return;
    }

    if (source.droppableId === 'available-items' && destination.droppableId.startsWith('page|')) {
      const pageId = destination.droppableId.split('|')[1];
      const itemId = parseInt(result.draggableId.replace('avail-', ''), 10);
      const item = menuItems.find(i => i.id === itemId);
      if (item && onInlineAddItems) {
        addToPage(selectedDeviceSettings, item, pageId, browseFollow);
        setRecentlyAddedIds(new Set([itemId]));
        setTimeout(() => setRecentlyAddedIds(new Set()), 2000);
      }
      return;
    }

    if (source.droppableId.startsWith('page|') && destination.droppableId === 'available-items') {
      const pageId = source.droppableId.split('|')[1];
      const itemId = parseInt(result.draggableId, 10);
      if (onInlineRemoveItems) {
        onInlineRemoveItems(selectedDeviceSettings, [itemId], pageId);
      } else {
        removeItemFromDevice(itemId, selectedDeviceSettings.id, pageId);
      }
      return;
    }

    if (source.droppableId === destination.droppableId && source.droppableId.startsWith('page|')) {
      moveShown(source.droppableId.split('|')[1], parseInt(result.draggableId, 10), destination.index);
      return;
    }

    reorderItems(selectedDeviceSettings.id, source.droppableId, source.index, destination.index);
  }, [selectedDeviceSettings, reorderItems, moveShown, menuItems, onInlineAddItems, onInlineRemoveItems, removeItemFromDevice, addToPage]);

  // The station list (new, left off) that's open
  const [stationList, setStationList] = useState<{ id: string; list: StationList } | null>(null);

  if (!showDeviceSettingsModal || !selectedDeviceSettings) return null;

  const device = selectedDeviceSettings;
  const dayNum = selectedDay === 'every-day' ? null : selectedDay;
  useEffect(() => { setJustTurnedOff(new Set()); }, [selectedDay, activeDaypart, selectedDeviceSettings?.id]);
  const currentPage = activeDaypart ? device.pages.find(p => p.daypart === activeDaypart) : null;

  // Available items computation
  const assignedIds = new Set(currentPage?.assignedItems.map(i => i.id) ?? []);
  // On the page on the day being edited. Each day is its own row (spec v2.7 §4.8): an item Off that
  // day has no row, so it isn't on the page then and Available Items lists it like any product
  // (adding it turns that day on). One just turned Off here stays, struck through, until you move on.
  const onPageIds = new Set([...assignedIds].filter(id =>
    dayNum === null || !currentPage
    || itemDisplayToggles[currentPage.id]?.[id]?.[dayNum] !== 'off'
    || justTurnedOff.has(`${currentPage.id}|${id}`)));
  const onPageKey = [...onPageIds].join(',');
  // Available Items' day strip: a product on this page on ANY day shows the days it's on (filled),
  // even when it isn't on the day picked; others show only the source's days
  const availableDays = (item: MenuItem) => currentPage && assignedIds.has(item.id)
    ? <DayPills item={currentPage.assignedItems.find(i => i.id === item.id) ?? item} daypart={currentPage.daypart} overrides={itemDisplayToggles[currentPage.id]?.[item.id]} />
    : <DayPills item={browseAs(item)} daypart={browseDp ?? ""} onLabel={false} />;
  // Station filtering is off while the station picked doesn't serve the daypart browsed (switching to one it doesn't serve shows every station, and
  // the chip says so; it comes back when you switch to a daypart it serves)
  const stationServesBrowsed = (dp: string | null) => !stationFilter || !dp
    || menuItems.some(i => itemStations(i, dp).some(n => stationKey(n) === stationFilter));

  // The dayparts Available Items can list: the source's (and custom products' own), plus the
  // page's daypart while custom products are offered there (a Dinner page with no Dinner source)
  const browseDayparts = useMemo(() => {
    const page = activeDaypart ?? '';
    const customHere = !!page && menuItems.some(i => isCustomItem(i) && servesDaypart(i, page));
    return customHere && !dataDayparts.includes(page) ? sortDayparts(new Set([...dataDayparts, page])) : dataDayparts;
  }, [dataDayparts, menuItems, activeDaypart]);
  // Available Items always lists one daypart, and what's added follows that daypart's days.
  // It opens on the page's daypart when there is one to list; otherwise nothing is picked.
  const pageBrowseDp = activeDaypart && browseDayparts.includes(activeDaypart) ? activeDaypart : null;
  const browseDp: string | null = browseDaypart ?? pageBrowseDp;
  const effectiveStationFilter = !stationServesBrowsed(browseDp) ? null : stationFilter;
  const filterStationKeys = new Set(effectiveStationFilter ? [effectiveStationFilter] : []);
  // What narrows a product's serving location: the Station filter, else the one picked in its sheet
  const stationKeysFor = (item: MenuItem, dp: string) =>
    !effectiveStationFilter && initialFilters?.mrn === item.mrn && (initialFilters.section !== undefined || initialFilters.daypart === dp)
      ? new Set([initialFilters.section ?? stationKey(initialFilters.station)])
      : filterStationKeys;
  // Adding from another daypart links the item to it (follows its days)
  const browseFollow = browseDp && browseDp !== activeDaypart ? browseDp : undefined;
  // With the Station filter on, a product is browsed as what it is at that station in the daypart
  // browsed (its variant there): that station's days, name and price, not the product's across
  // every station. The same pick adding makes (pickVariant), so what's listed is what's added.
  const browseAs = (item: MenuItem): MenuItem => {
    if (!browseDp) return item;
    const keys = stationKeysFor(item, browseDp);
    // A custom product is always its section there: Any section's when none is picked
    if (keys.size === 0 && !item.servedAt) return item;
    const pick = pickVariant(item, browseDp, keys);
    return pick.kind === 'inferred' ? { ...item, variant: pick.variant } : item;
  };
  // Station and price shown in Available Items: the browsed station's when the filter settles it
  const browseShown = (item: MenuItem) => {
    const v = placedVariantOf(browseAs(item));
    return v
      ? { station: v.section === '' ? '' : v.station, price: variantValues(item, v).price.value }
      : { station: item.mealStation, price: item.price };
  };
  // Product offered on the selected day (any day this week in Every day) in a daypart ('' = any).
  // Custom products: the dayparts and days set on the product, every one unless narrowed (D128)
  // A source daypart is browsed by its own days, as if the item followed it (All Day here means
  // products the source tags All Day, not "any daypart")
  const offeredIn = (item: MenuItem, dp: string): boolean => {
    if (isCustomItem(item)) {
      return inDaypart(item, dp) && (dayNum === null || customOfferedOn(dp === browseDp ? browseAs(item) : item, dayNum, dp));
    }
    if ((dp === 'All Day' || dp === 'Custom') && !itemDayparts(item).includes(dp)) return false;
    const base = dp && dp === browseDp ? browseAs(item) : item;
    const asFollowed = dp ? { ...base, followsDaypart: dp } : base;
    return dayNum === null ? offeredDays(asFollowed, dp).length > 0 : isBaseOffered(asFollowed, dp, dayNum);
  };
  const offeredHere = (item: MenuItem) => !!browseDp && offeredIn(item, browseDp);
  // Belongs to a daypart, on any day: its Not available list holds the days it isn't offered
  const inDaypart = (item: MenuItem, dp: string) => {
    const dps = itemDayparts(item);
    return dps.length === 0 || dps.includes(dp);
  };
  const daypartFilterOptions: DaypartOption[] = currentPage
    ? [
        ...browseDayparts.map(dp => ({
          value: dp, label: dp, count: menuItems.filter(i => !onPageIds.has(i.id) && offeredIn(i, dp)).length,
        })),
      ]
    : [];

  // A search that finds more in other dayparts says so ("2 more in Breakfast"); tap to switch
  const moreInOtherDayparts = currentPage && searchValue.trim()
    ? daypartFilterOptions
        .filter(o => o.value !== browseDp)
        .map(o => {
          const q = searchValue.toLowerCase();
          const count = menuItems.filter(i => !onPageIds.has(i.id) && offeredIn(i, o.value)
            && (i.name.toLowerCase().includes(q) || plainText(i.description).toLowerCase().includes(q))).length;
          return { daypart: o.value, count };
        })
        .filter(o => o.count > 0)
    : [];

  const stationFilterOptions = currentPage
    ? stationOptions(menuItems, i => !onPageIds.has(i.id) && offeredHere(i), stationFilter ? [stationFilter] : [], browseDp)
    : [];
  const unfilteredAvailableCount = currentPage
    ? menuItems.filter(i => !onPageIds.has(i.id) && offeredHere(i)).length
    : 0;

  const { availableItems, notAvailableItems } = useMemo(() => {
    if (!currentPage) return { availableItems: [], notAvailableItems: [] };
    const stationKeys = new Set(effectiveStationFilter ? [effectiveStationFilter] : []);
    const pageOverrides = itemDisplayToggles[currentPage.id];
    // On the page but not showing on this day: add it again to turn the day on
    const onPageOtherDays = (item: MenuItem) => {
      const copy = currentPage.assignedItems.find(i => i.id === item.id) ?? item;
      return dayNum !== null && !isOfferedOnDay(copy, currentPage.daypart, dayNum, pageOverrides?.[item.id]);
    };
    const filtered = menuItems.filter(item => {
      if (onPageIds.has(item.id) && !onPageOtherDays(item)) return false;
      if (searchValue.trim()) {
        const q = searchValue.toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !plainText(item.description).toLowerCase().includes(q)) return false;
      }
      // Only products served at the station in the daypart being browsed
      if (effectiveStationFilter && !inStations(item, stationKeys, browseDp)) return false;
      return true;
    });
    // Items on this page that day but not showing (not offered that day) go under Not available,
    // where adding one turns the day on. Items Off that day aren't on the page then: listed by source. Other products: up top or Not available is
    // decided by the source (its days and dayparts), or for an item without a source by its
    // dayparts alone (a blank slate), judged by the daypart picked. Not available holds that
    // daypart's items on days it isn't offered, not every product.
    const avail: MenuItem[] = [];
    const notAvail: MenuItem[] = [];
    for (const item of filtered) {
      if (onPageIds.has(item.id)) notAvail.push(item);
      else if (offeredHere(item)) avail.push(item);
      else if (browseDp && inDaypart(item, browseDp)) notAvail.push(item);
    }
    avail.sort((a, b) => a.name.localeCompare(b.name));
    notAvail.sort((a, b) => a.name.localeCompare(b.name));
    return { availableItems: avail, notAvailableItems: notAvail };
  }, [menuItems, assignedIds, onPageKey, searchValue, effectiveStationFilter, dayNum, activeDaypart, currentPage, browseDp, itemDisplayToggles]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto Fill this station: what's listed for the daypart and station picked, as tapping + on each would. Ones that
  // ask which station or portion stay in the list to add one at a time.
  const addable = currentPage && browseDp && effectiveStationFilter && onInlineAddItems && onAddTogether
    ? availableItems.filter(i => {
        if (assignedIds.has(i.id)) return true;
        const dp = isCustomItem(i) ? customAddDaypart(i, currentPage.daypart, browseFollow) : browseDp;
        return pickVariant(i, dp, stationKeysFor(i, dp)).kind !== 'choose';
      })
    : [];
  // What Auto Fill will do, said before it's tapped. These products stay for as long
  // as the week does (Core Menu and recurring weeks repeat); it never looks for new ones by itself.
  const autoFillScope = !currentPage ? '' : (() => {
    const what = `Adds ${addable.length === 1 ? 'this 1 product' : `these ${addable.length} products`} to ${currentPage.daypart}`;
    const left = availableItems.length - addable.length;
    const rest = left > 0 ? ` ${left} more ${left === 1 ? 'needs' : 'need'} a choice, so add ${left === 1 ? 'it' : 'them'} with +.` : '';
    const allDays = selectedDay === 'every-day' || !!dayOverridesLocked;
    const offered = allDays ? ", on the days they're offered" : '';
    const every = weekStart ? repeatsEvery?.(device.id) ?? null : 1;
    if (!every) return `${what} for ${allDays ? formatWeekRange(weekStart!) : formatEditingDay(selectedDay, weekStart)} only${offered}.${rest}`;
    const from = weekStart ? `, starting ${allDays ? formatWeekRange(weekStart) : formatEditingDay(selectedDay, weekStart)}` : '';
    const when = every === 1 ? `every ${allDays ? 'week' : DAY_NAMES[selectedDay as number]}` : `every ${every} weeks${allDays ? '' : ` on ${DAY_NAMES[selectedDay as number]}`}`;
    return `${what} ${when}${from}${offered}.${rest}`;
  })();
  const addAll = () => {
    if (!currentPage || !onAddTogether) return;
    onAddTogether(() => addable.forEach(i => addToPage(device, i, currentPage.id, browseFollow)));
    setAddedTogether({
      count: addable.length, pageId: currentPage.id, day: selectedDay,
      station: stationFilterOptions.find(o => o.key === effectiveStationFilter)?.name ?? '',
    });
  };
  const stationCard = (s: (typeof pageStations)[number]) => {
    const id = `${s.pageId}|${s.key}|${selectedDay}`;
    return (
      <AutoFillStation
        key={`station-${s.key}`}
        station={s}
        view={autoFill!}
        canEdit={canEdit}
        open={stationList?.id === id ? stationList.list : null}
        setOpen={list => setStationList(list && { id, list })}
      />
    );
  };
  // Auto Fill puts the station itself on the page, unless it's there already for the days being edited
  const stationName = stationFilterOptions.find(o => o.key === effectiveStationFilter)?.name ?? '';
  const pageStations = currentPage && autoFill ? autoFill.stations.filter(s => s.pageId === currentPage.id) : [];
  const stationHere = pageStations.find(s => s.key === effectiveStationFilter);
  const stationThere = !!stationHere && stationHere.days.length === (dayNum === null ? 7 : 1);
  const stationPreview = autoFill && currentPage && browseDp && effectiveStationFilter && !stationThere && !searchValue.trim()
    ? autoFill.preview(currentPage.id, browseDp, effectiveStationFilter) : null;
  const canAddStation = !!stationPreview && (stationPreview.total > 0 || availableItems.length > 0);
  const stationScope = !stationPreview || !currentPage ? '' : (() => {
    const { total, first, shown, off, fresh } = stationPreview;
    const when = autoFill!.when();
    const where = `Puts ${stationName} on ${currentPage.daypart} ${when.startsWith('every') ? when : `for ${when}`}`;
    if (total === 0) return `${where}. It serves nothing ${dayNum === null ? 'this week' : 'that day'} yet.`;
    if (first) return `${where}, starting with the ${total === 1 ? 'product' : `${total} products`} it serves ${dayNum === null || !weekStart ? 'this week' : 'that day'}. New ones after that wait for you to choose.`;
    return `${where}: ${[shown && `${shown} from last time`, off && `${off} left off`, fresh && `${fresh} new to choose`].filter(Boolean).join(', ')}.`;
  })();
  const addStation = () => {
    if (!autoFill || !currentPage || !browseDp || !effectiveStationFilter) return;
    autoFill.add(currentPage.id, browseDp, effectiveStationFilter, stationName);
    setAddedTogether({ count: 0, pageId: currentPage.id, day: selectedDay, station: stationName });
  };
  // Why a product its station serves isn't on the label
  const stationSays = (id: number) => pageStations.some(s => s.fresh.some(p => p.item.id === id)) ? 'New'
    : pageStations.some(s => s.off.some(p => p.item.id === id)) ? 'Left off' : null;
  const addedHere = onUndoAdd && currentPage && addedTogether?.pageId === currentPage.id && addedTogether.day === selectedDay ? addedTogether : null;

  const handleQuickAdd = async (data: { name: string; price: string; mealPeriod: string; mealStation: string; activeDays?: number[] }) => {
    if (!onCreateMenuItem) return;
    try {
      const { activeDays: labelDays, ...product } = data;
      const item = await onCreateMenuItem(product);
      if (item && currentPage && onInlineAddItems) {
        onInlineAddItems(device, [item], currentPage.id);
        // A new product has no days of its own; the days picked turn it on for this week
        if (!dayOverridesLocked && onToggleItemDisplay) {
          for (const d of labelDays ?? []) onToggleItemDisplay(device, currentPage.id, item.id, d, 'on');
        }
        setRecentlyAddedIds(new Set([item.id]));
        setTimeout(() => setRecentlyAddedIds(new Set()), 2000);
      }
    } catch (err) {
      console.error('Error creating item:', err);
    }
  };

  // Same rule the label preview uses, so the list, counts and preview agree
  const shownIds = new Set(
    currentPage
      ? getShownItems(currentPage, dayNum, itemDisplayToggles[currentPage.id], substitutionMap).map(r => r.originalItemId)
      : [],
  );
  // A picture covers the page that day, so none of its products show
  const cover = currentPage ? imageOn(currentPage, dayNum) : null;
  const coverDays = currentPage ? imageDays(currentPage) : [];
  if (cover) shownIds.clear();
  const showingCount = shownIds.size;

  return (
    <div className={`absolute inset-0 z-50 flex flex-col bg-white dark:bg-gray-900 ${animateIn ? 'animate-in fade-in slide-in-from-bottom-4 duration-300' : ''}`}>
      {/* Header */}
      <div className="flex-shrink-0 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        {header}
      </div>

      {/* Main content area: the label as an anchor, then the page and products */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row">
        <LabelAnchor
          device={device}
          activeDaypart={activeDaypart}
          onSelectDaypart={(d) => { setInternalDaypart(d); onSelectedDaypartChange?.(d); }}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
          toggles={itemDisplayToggles}
          substitutionMap={substitutionMap}
          imageOf={pageImages?.get}
          weekStart={weekStart}
          highlightItemId={actionSheetState.isOpen ? actionSheetState.resolvedItem?.originalItemId : null}
          onItemTap={handleItemTap}
        />
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
        {wholeWeek && !can.weeks && can.toggle && (
          <p role="status" className="mx-4 sm:mx-6 mt-4 flex-shrink-0 rounded-lg bg-gray-100 dark:bg-gray-800 px-3 py-2 text-sm text-gray-700 dark:text-gray-200">
            {weekStart === null ? 'Changing the Core Menu needs a manager on this tablet.' : 'Changing every day at once needs a manager on this tablet. Pick a day to change just that one.'}
          </p>
        )}
        <div className="flex-1 min-h-0">
        {currentPage ? (
          <DragDropContext onDragEnd={handleDragEnd}>
            <div className={`grid grid-cols-1 ${canEdit ? 'lg:grid-cols-2' : ''} gap-4 h-full p-4 sm:px-6`}>
              {/* Left: Assigned items */}
              <div className="flex flex-col min-h-0">
                <div className={`px-4 py-3 rounded-t-lg border-b dark:border-gray-700 ${getDaypartBg(currentPage.daypart)} flex-shrink-0`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Clock className={`h-4 w-4 flex-shrink-0 ${getDaypartColor(currentPage.daypart)}`} />
                    <h4 className={`text-base font-semibold ${getDaypartColor(currentPage.daypart)}`}>{currentPage.daypart}</h4>
                    <span className="text-sm text-gray-600 dark:text-gray-300">
                      Page {currentPage.name.split(' ')[1]}
                      {currentPage.schedule && <> · {currentPage.schedule.startTime} – {currentPage.schedule.endTime}</>}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 pl-6 text-xs">
                    <span className="font-medium text-sky-700 dark:text-sky-300">
                      {cover ? 'Image showing' : `${showingCount} of ${currentPage.displayCapacity} showing`}
                    </span>
                    <span className="text-gray-500 dark:text-gray-400">{currentPage.assignedItems.length} assigned</span>
                    {(() => {
                      const need = currentPage.assignedItems.filter(i => variantStatus(i, currentPage.daypart).action).length;
                      return need > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300" title="Items that need a station or portion picked">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {need} need a choice
                        </span>
                      ) : null;
                    })()}
                  </div>
                  {dayClosed && (
                    <div className="mt-2 flex items-center gap-2 text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 px-3 py-2 rounded-md">
                      <CalendarOff className="h-4 w-4 flex-shrink-0" />
                      <span className="text-xs">Closed {DAY_ABBR[selectedDay as number]} (Site settings). Nothing needs to show{canEdit ? ', but you can still add items' : ''}.</span>
                    </div>
                  )}
                  {dayNum === null && !cover && coverDays.length > 0 && (
                    <p className="mt-1 pl-6 text-xs text-gray-600 dark:text-gray-300">
                      An image covers this page {coverDays.length === 7 ? 'every day, not always the same one' : `on ${coverDays.map(d => DAY_ABBR[d]).join(', ')}`}. Pick a day to see it.
                    </p>
                  )}
                  {showingCount === 0 && !(dayNum === null ? coverDays.length : cover) && !dayClosed && (
                    <div className="mt-2 flex items-center gap-2 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 rounded-md">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                      <span className="text-xs">
                        {currentPage.assignedItems.length === 0 ? 'No items assigned' : 'Nothing showing on the label'}
                      </span>
                    </div>
                  )}
                </div>

                {(() => {
                  const isFilteringByDay = selectedDay !== 'every-day';
                  const pageOverrides = itemDisplayToggles[currentPage.id];
                  const activeOrderIds: number[] = [];
                  const inactiveAssignedItems: MenuItem[] = [];
                  for (const itemId of currentPage.itemOrder) {
                    const item = currentPage.assignedItems.find(i => i.id === itemId);
                    if (!item) continue;
                    // Off that day: no row, so not on the page that day (unless just turned off here)
                    if (isFilteringByDay && !onPageIds.has(itemId)) continue;
                    // On the page that day but not offered goes under Not available
                    if (!isFilteringByDay
                      || isOfferedOnDay(item, currentPage.daypart, selectedDay, pageOverrides?.[itemId])
                      || (pageOverrides?.[itemId]?.[selectedDay] === 'off' && justTurnedOff.has(`${currentPage.id}|${itemId}`))) {
                      activeOrderIds.push(itemId);
                    } else {
                      inactiveAssignedItems.push(item);
                    }
                  }
                  const canToggle = !!onToggleItemDisplay && !dayOverridesLocked && canSwitch;
                  const setDay = (itemId: number, state: DisplayToggle) => {
                    if (state === 'off' && isFilteringByDay && !autoFill?.stationOf(currentPage.id, itemId)) {
                      setJustTurnedOff(prev => new Set(prev).add(`${currentPage.id}|${itemId}`));
                    }
                    onToggleItemDisplay?.(device, currentPage.id, itemId, selectedDay, state);
                  };

                  const resolvedItems = resolveItemsForDay(
                    activeOrderIds,
                    currentPage.assignedItems,
                    currentPage.id,
                    selectedDay === 'every-day' ? null : selectedDay,
                    substitutionMap,
                  );

                  shownOrderRef.current[currentPage.id] = resolvedItems.map(r => r.originalItemId);

                  return (
                    <div className="flex flex-col min-h-0 flex-1 bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-b-lg overflow-hidden">
                      <Droppable droppableId={`page|${currentPage.id}`}>
                        {(provided, snapshot) => (
                          <CardContent
                            ref={provided.innerRef}
                            {...provided.droppableProps}
                            className={`flex-1 overflow-y-auto scrollbar-thin p-3 min-h-0 transition-colors duration-200 ${
                              snapshot.isDraggingOver ? 'bg-sky-50 dark:bg-sky-900/30 ring-2 ring-sky-500 dark:ring-sky-400 ring-inset' : ''
                            }`}
                          >
                            {cover && pageImages && (
                              <PageImageCard
                                image={pageImages.get(cover)}
                                when={dayNum === null ? 'every day' : `on ${DAY_ABBR[dayNum]}`}
                                behind={resolvedItems.length}
                                onReplace={pageImages.size && canEdit && can.image ? withPin(() => imageInput.current?.click()) : undefined}
                                onRemove={canEdit && can.image ? withPin(() => pageImages.set(currentPage.id, selectedDay, null)) : undefined}
                              />
                            )}
                            <div className={`space-y-2 ${cover ? 'opacity-60' : ''}`}>
                              {resolvedItems.map((resolved, index) => {
                                const byStation = autoFill?.stationOf(currentPage.id, resolved.originalItemId);
                                const station = byStation ? pageStations.find(s => s.key === byStation) : undefined;
                                const filledProduct = station?.shown.find(p => p.item.id === resolved.originalItemId);
                                // Its station goes above the first product it adds
                                const heads = station && !resolvedItems.slice(0, index).some(r => autoFill!.stationOf(currentPage.id, r.originalItemId) === byStation);
                                const originalId = resolved.originalItemId;
                                const item = resolved.item;
                                const isDisplayed = shownIds.has(originalId);
                                const isTapped = actionSheetState.isOpen && actionSheetState.resolvedItem?.originalItemId === originalId;
                                const isRecentlyAdded = recentlyAddedIds?.has(originalId) || recentlyAddedItemIds?.has(originalId);
                                const itemOverrides = pageOverrides?.[originalId];
                                const baseItem = currentPage.assignedItems.find(i => i.id === originalId) ?? item;
                                // No days to follow on this page (not linked to a source, or from another
                                // daypart without a link): Off / On only
                                const linked = followsSource(baseItem, currentPage.daypart);
                                const toggleState = toggleFor(itemOverrides, dayNum, linked);
                                // In Every day, items on some days only aren't in the everyday preview
                                const someDays = dayNum === null && toggleState !== 'off'
                                  && !isOfferedEveryDay(baseItem, currentPage.daypart, itemOverrides);
                                const hasSub = !resolved.isSubstituted && selectedDay === 'every-day' && hasSubstitutionOnAnyDay(currentPage.id, originalId, substitutionMap);

                                return (
                                  <React.Fragment key={`slot-${originalId}`}>
                                  {heads && stationCard(station)}
                                  <Draggable draggableId={`${originalId}`} index={index} isDragDisabled={!can.weeks}>
                                    {(prov, snap) => (
                                      <div
                                        ref={prov.innerRef}
                                        {...prov.draggableProps}
                                        onClick={(e) => handleItemTap(resolved, e)}
                                        className={`relative select-none transition-all duration-200 cursor-pointer rounded-md ${
                                          snap.isDragging ? 'shadow-lg z-10' : ''
                                        } ${isTapped ? 'ring-2 ring-sky-500' : ''} ${isRecentlyAdded ? 'animate-in fade-in slide-in-from-right-4 duration-300' : ''}`}
                                      >
                                        {resolved.isSubstituted ? (
                                          <Card className={`flex items-center justify-between p-3 rounded-md border-l-4 border-l-amber-400 dark:border-l-amber-500 bg-amber-50/50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 group ${
                                            snap.isDragging ? 'ring-2 ring-amber-500 shadow-xl' : ''
                                          }`}>
                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                              <div {...prov.dragHandleProps} hidden={!can.weeks} className="touch-none p-1 rounded transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/30 flex-shrink-0 cursor-grab active:cursor-grabbing">
                                                <GripVertical className="h-4 w-4 text-amber-400 dark:text-amber-500 cursor-move" />
                                              </div>
                                              <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                  <span className="text-sm font-medium truncate text-gray-900 dark:text-white"><LabelName item={item} /></span>
                                                  <span className="inline-flex items-center gap-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9px] font-semibold px-1.5 py-0.5 rounded flex-shrink-0">
                                                    <ArrowLeftRight className="h-2.5 w-2.5" />
                                                    Sub
                                                  </span>
                                                </div>
                                                <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                                                  ${labelPrice(item)}
                                                  <RowStatus covered={!!cover} toggle={toggleState} showing={isDisplayed} day={dayNum} />
                                                </div>
                                                <p className="text-xs text-amber-700 dark:text-amber-400">Replaces {resolved.originalItem && labelName(resolved.originalItem)} · {shortDate(resolved.substitution!.date)} only</p>
                                              </div>
                                            </div>
                                            {onToggleItemDisplay && canSwitch && (
                                              <ThreeStageToggle
                                                state={toggleState}
                                                allowAuto={linked}
                                                disabledReason={dayOverridesLocked}
                                                onChange={(newState) => setDay(originalId, newState)}
                                              />
                                            )}
                                          </Card>
                                        ) : (
                                          <Card className={`flex items-center justify-between p-3 border dark:border-gray-700 rounded-md bg-white dark:bg-gray-800 group ${
                                            snap.isDragging ? 'ring-2 ring-sky-500 dark:ring-sky-400 shadow-xl' : ''
                                          } ${
                                            isRecentlyAdded ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20'
                                            // On is a setting (the toggle shows it); the row says whether it's showing
                                            : toggleState === 'off' ? 'border-gray-200 dark:border-gray-700 opacity-60'
                                            : isDisplayed ? 'border-sky-300 dark:border-sky-500 bg-sky-50 dark:bg-sky-900/30'
                                            : ''
                                          } ${station ? 'border-l-4 border-l-teal-400 dark:border-l-teal-600' : ''}`}>
                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                              <div {...prov.dragHandleProps} hidden={!can.weeks} className="touch-none p-1 rounded transition-colors hover:bg-gray-100 dark:hover:bg-gray-700 flex-shrink-0 cursor-grab active:cursor-grabbing">
                                                <GripVertical className="h-4 w-4 text-gray-400 dark:text-gray-500 cursor-move" />
                                              </div>
                                              <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                  <span className={`text-sm font-medium truncate ${
                                                    toggleState === 'off' ? 'text-gray-400 dark:text-gray-500 line-through' : 'text-gray-900 dark:text-white'
                                                  }`}><LabelName item={item} />{sizeOf(item) && <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">· {sizeOf(item)}</span>}</span>
                                                  {hasSub && <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" title="Has substitution on another day" />}
                                                  {filledProduct && <LastTimeTag product={filledProduct} />}
                                                  {someDays && <SomeDaysTag />}
                                                  {followsLabel(baseItem, currentPage.daypart) && (
                                                    <span
                                                      title={`Shows on the days its source offers it at ${followsLabel(baseItem, currentPage.daypart)}`}
                                                      className="inline-flex items-center bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 text-[9px] font-semibold px-1.5 py-0.5 rounded flex-shrink-0"
                                                    >
                                                      Follows {followsLabel(baseItem, currentPage.daypart)}
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2 min-w-0">
                                                  ${labelPrice(item)}
                                                  {labelPortion(item) && <span className="truncate">{labelPortion(item)}</span>}
                                                  {isRecentlyAdded && <span className="text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">New</span>}
                                                  <RowStatus covered={!!cover} toggle={toggleState} showing={isDisplayed} day={dayNum} someDays={someDays} />
                                                </div>
                                                {(() => {
                                                  const vs = variantStatus(baseItem, currentPage.daypart);
                                                  if (vs.action && onSetItemVariant && can.weeks) {
                                                    return (
                                                      <button
                                                        type="button"
                                                        onClick={() => setChoosing(q => [...q, {
                                                          target: device, product: baseItem, pageId: currentPage.id,
                                                          daypart: baseItem.followsDaypart || currentPage.daypart, pageDaypart: currentPage.daypart,
                                                          mode: 'fix', current: baseItem.variant,
                                                        }])}
                                                        className="mt-1 inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-semibold bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                                                      >
                                                        <AlertTriangle className="h-3 w-3" />
                                                        Choose {STATION.one}
                                                      </button>
                                                    );
                                                  }
                                                  // Any section is only worth saying when it could be another
                                                  // Under its station's heading there's no need to repeat it
                                                  if (!vs.variant || station || (vs.variant.section === '' && variantsIn(baseItem, vs.variant.daypart).length < 2)) return null;
                                                  // Shown only; it's changed from the item's menu (Change meal station)
                                                  return (
                                                    <span
                                                      title={`The ${STATION.one} this item stands for. Tap the item to change it.`}
                                                      className="mt-0.5 block max-w-full text-[11px] text-gray-500 dark:text-gray-400 truncate"
                                                    >
                                                      {variantLabel(vs.variant, false)}
                                                    </span>
                                                  );
                                                })()}
                                                <div className="mt-1">
                                                  <DayPills item={baseItem} daypart={currentPage.daypart} overrides={itemOverrides} />
                                                </div>
                                              </div>
                                            </div>
                                            {onToggleItemDisplay && canSwitch && (!station || station.usePast) && (
                                              <ThreeStageToggle
                                                // From its station: on the label, or left off
                                                state={station ? 'on' : toggleState}
                                                allowAuto={linked && !station}
                                                note={station && `Off leaves it off when ${station.name} serves it again`}
                                                disabledReason={dayOverridesLocked}
                                                onChange={(newState) => setDay(item.id, newState)}
                                              />
                                            )}
                                          </Card>
                                        )}
                                      </div>
                                    )}
                                  </Draggable>
                                  </React.Fragment>
                                );
                              })}
                              {/* Stations with nothing on the label that day */}
                              {pageStations.filter(s => !resolvedItems.some(r => autoFill!.stationOf(currentPage.id, r.originalItemId) === s.key)).map(stationCard)}
                            </div>
                            {provided.placeholder}
                            {currentPage.assignedItems.length === 0 && pageStations.length === 0 && !cover && (
                              <div className="flex flex-col items-center justify-center h-[200px] border-2 border-dashed dark:border-gray-700 rounded-lg gap-1">
                                <p className="text-sm text-gray-500 dark:text-gray-400">No items assigned yet</p>
                                {canEdit && <p className="text-xs text-gray-400">Drag items from the right panel</p>}
                              </div>
                            )}
                            {activeOrderIds.length === 0 && currentPage.assignedItems.length > 0 && inactiveAssignedItems.length > 0 && !dayClosed && (
                              <div className="flex flex-col items-center justify-center h-[120px] border-2 border-dashed border-amber-300 dark:border-amber-700 rounded-lg gap-1 bg-amber-50/50 dark:bg-amber-900/10">
                                <AlertTriangle className="h-5 w-5 text-amber-500 dark:text-amber-400" />
                                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">No items available for this day</p>
                                <p className="text-[10px] text-gray-400">All {inactiveAssignedItems.length} assigned items are hidden below</p>
                              </div>
                            )}
                          </CardContent>
                        )}
                      </Droppable>

                      {isFilteringByDay && inactiveAssignedItems.length > 0 && (
                        <div className="border-t border-gray-200 dark:border-gray-700 flex-shrink-0">
                          <button
                            onClick={() => setShowNotAvailableAssigned(!showNotAvailableAssigned)}
                            className="w-full flex items-center justify-between px-3 py-2.5 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                          >
                            <div className="flex items-center gap-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                              {showNotAvailableAssigned ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                              Not available {DAY_ABBR[selectedDay as number]}
                              <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 text-[10px] font-semibold text-white rounded-full bg-gray-400 dark:bg-gray-600">
                                {inactiveAssignedItems.length}
                              </span>
                            </div>
                          </button>
                          {showNotAvailableAssigned && (
                            <div className="max-h-[200px] overflow-y-auto scrollbar-thin divide-y divide-gray-100 dark:divide-gray-700/50 bg-gray-50/50 dark:bg-gray-900/20">
                              {inactiveAssignedItems.map(item => (
                                <div key={`inactive-assigned-${item.id}`} className="flex items-center gap-2 px-3 py-2.5 opacity-60">
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-medium truncate text-gray-600 dark:text-gray-400">{item.name}</p>
                                    <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mb-0.5">
                                      <span className="flex-shrink-0">${item.price}</span>
                                      <span className="flex-shrink-0">{item.mealStation}</span>
                                    </div>
                                    <DayPills item={item} daypart={currentPage.daypart} overrides={pageOverrides?.[item.id]} />
                                  </div>
                                  {canToggle && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setDay(item.id, 'on')}
                                      title={`Show ${item.name} on ${DAY_ABBR[selectedDay as number]} this week`}
                                      className="h-8 px-2.5 text-xs border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 flex-shrink-0"
                                    >
                                      On {DAY_ABBR[selectedDay as number]}
                                    </Button>
                                  )}
                                  {can.weeks && <button
                                    onClick={() => {
                                      if (onInlineRemoveItems) onInlineRemoveItems(device, [item.id], currentPage.id);
                                      else removeItemFromDevice(item.id, device.id, currentPage.id);
                                    }}
                                    className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex-shrink-0"
                                    title="Remove from page"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <PageActionBar
                        onQuickAdd={() => setShowQuickAdd(true)}
                        onAddImage={canEdit && can.image && pageImages?.size && !cover ? () => imageInput.current?.click() : undefined}
                        onClearPage={can.weeks ? () => setConfirmClearPage(true) : undefined}
                        hasItems={currentPage.assignedItems.length > 0 || pageStations.length > 0}
                        canQuickAdd={!!onCreateMenuItem && canEdit}
                      />
                    </div>
                  );
                })()}
              </div>

              {/* Right: Available items */}
              {canEdit && <div className="flex flex-col min-h-0">
                <div className="flex flex-col bg-gray-50 dark:bg-gray-900/30 rounded-lg border border-gray-200 dark:border-gray-700 h-full overflow-hidden">
                  {/* Header with search + quick add */}
                  <div className="px-3 py-2.5 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 rounded-t-lg flex-shrink-0">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                        <Plus className="h-4 w-4 text-sky-500" />Available Items
                      </h4>
                      <span className="text-xs text-gray-400">{availableItems.length}</span>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                      <input
                        type="text"
                        value={searchValue}
                        onChange={(e) => setSearchValue(e.target.value)}
                        placeholder="Search products..."
                        aria-label="Search products"
                        className="w-full h-12 pl-8 pr-3 text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-sky-600"
                      />
                    </div>
                    {/* Filters already applied from the page and day you're on */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {selectedDay !== 'every-day' && (
                        <span className={filterChipClass(true)} title="Only products offered on the selected day">
                          Offered {DAY_ABBR[selectedDay]}
                        </span>
                      )}
                      <DaypartFilter
                        options={daypartFilterOptions}
                        value={browseDp}
                        pageDaypart={currentPage.daypart}
                        onChange={v => setBrowseDaypart(v)}
                        triggerClassName={filterChipClass(true)}
                      />
                      <StationFilter
                        options={stationFilterOptions}
                        value={effectiveStationFilter}
                        onChange={setStationFilter}
                        totalCount={unfilteredAvailableCount}
                        triggerClassName={filterChipClass(!!effectiveStationFilter)}
                      />
                    </div>
                    {/* A daypart and station picked: everything listed, in one tap. Undo is right there after */}
                    {addedHere && (
                      <div role="status" className="mt-2 flex items-center gap-2 h-12 pl-3 pr-1 rounded-lg bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800/50 text-sm text-sky-700 dark:text-sky-300">
                        <span className="flex-1 min-w-0 truncate">{addedHere.count ? `Added ${addedHere.count} from ${addedHere.station}` : `${addedHere.station} is on Auto Fill`}</span>
                        <Button type="button" variant="ghost" onClick={onUndoAdd} className="h-10 px-3 gap-1.5"><Undo2 className="h-4 w-4" /> Undo</Button>
                      </div>
                    )}
                    {canAddStation && can.autoFill && (
                      <div className="mt-2">
                        <Button data-guide="add-all" type="button" variant="open" onClick={withPin(addStation)} aria-describedby="auto-fill-scope" className="w-full gap-1.5">
                          <Sparkles className="h-4 w-4" /> Auto Fill this station <PinLock />
                        </Button>
                        <p id="auto-fill-scope" className="mt-1.5 text-xs text-gray-600 dark:text-gray-400">{stationScope}</p>
                      </div>
                    )}
                    {!autoFill && can.autoFill && addable.length > 0 && (
                      <div className="mt-2">
                        <Button data-guide="add-all" type="button" variant="outline" onClick={withPin(addAll)} aria-describedby="auto-fill-scope" className="w-full gap-1.5">
                          <Sparkles className="h-4 w-4" /> Auto Fill this station <PinLock />
                        </Button>
                        <p id="auto-fill-scope" className="mt-1.5 text-xs text-gray-600 dark:text-gray-400">{autoFillScope}</p>
                      </div>
                    )}
                  </div>

                  {/* Available items list */}
                  <Droppable droppableId="available-items">
                    {(prov, snap) => (
                      <div
                        ref={prov.innerRef}
                        {...prov.droppableProps}
                        className={`flex-1 overflow-y-auto scrollbar-thin min-h-0 transition-colors ${
                          snap.isDraggingOver ? 'bg-red-50 dark:bg-red-900/20 ring-1 ring-red-400 ring-inset' : ''
                        }`}
                      >
                        {!browseDp && (
                          // Nothing to list by default (no source daypart for this page): pick one
                          <div className="px-3 py-4 flex flex-col items-center gap-2 text-center">
                            <p className="text-xs font-medium text-gray-700 dark:text-gray-300">Pick a daypart to add from</p>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400">Items you add follow that daypart's days.</p>
                            <div className="flex flex-wrap justify-center gap-1.5">
                              {daypartFilterOptions.map(o => (
                                <Button key={o.value} variant="outline" size="sm" onClick={() => setBrowseDaypart(o.value)} className="h-8 gap-1.5">
                                  <span className={`h-2 w-2 rounded-full ${daypartColor(o.value).solid}`} />
                                  {o.label}
                                  <span className="text-[10px] text-gray-400 tabular-nums">{o.count}</span>
                                </Button>
                              ))}
                            </div>
                          </div>
                        )}
                        {availableItems.length === 0 ? (
                          browseDp ? (
                            <div className="flex flex-col items-center justify-center h-20 text-xs text-gray-400 gap-1">
                              <span>No items available</span>
                              {assignedIds.size > 0 && <span className="text-[10px]">Drag assigned items here to unassign</span>}
                            </div>
                          ) : null
                        ) : (
                          <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
                            {availableItems.map((item, idx) => (
                              <Draggable key={`avail-${item.id}`} draggableId={`avail-${item.id}`} index={idx}>
                                {(p, s) => (
                                  <div
                                    ref={p.innerRef}
                                    {...p.draggableProps}
                                    {...p.dragHandleProps}
                                    className={`flex items-center gap-2 px-3 py-2.5 transition-colors cursor-grab active:cursor-grabbing ${
                                      s.isDragging ? 'shadow-lg ring-2 ring-sky-500 bg-white dark:bg-gray-800 z-50' : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                                    }`}
                                  >
                                    <div className="flex-1 min-w-0">
                                      <p className="text-xs font-medium truncate text-gray-900 dark:text-white">{item.name}{sizeOf(item) && <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">· {sizeOf(item)}</span>}</p>
                                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mb-0.5">
                                        {stationSays(item.id) && <span className="flex-shrink-0 font-semibold text-teal-700 dark:text-teal-300">{stationSays(item.id)}</span>}
                                        <span className="flex-shrink-0">{browseShown(item).station}</span>
                                        {browseDp && !assignedIds.has(item.id) && choiceHint(item, browseDp, stationKeysFor(item, browseDp)) && (
                                          <span className="flex-shrink-0 text-gray-500 dark:text-gray-400">· {choiceHint(item, browseDp, stationKeysFor(item, browseDp))}</span>
                                        )}
                                        {browseDp && localDaypartSource(item, browseDp) && (
                                          <span className="flex-shrink-0" title={`${browseDp} was added here; it uses the source's days`}>
                                            · follows {localDaypartSource(item, browseDp)!.join(', ')}
                                          </span>
                                        )}
                                      </div>
                                      {onPageIds.has(item.id) && (
                                        <p className="text-[10px] text-sky-700 dark:text-sky-400 mb-0.5">On this page · add to show it {dayNum !== null ? DAY_ABBR[dayNum] : ''}</p>
                                      )}
                                      {availableDays(item)}
                                    </div>
                                    <span className="text-xs font-semibold flex-shrink-0 text-gray-700 dark:text-gray-300 ml-2">${browseShown(item).price}</span>
                                    {onInlineAddItems && (
                                      // Tap to add, for touch; dragging still works
                                      <button
                                        onClick={() => {
                                          addToPage(device, item, currentPage.id, browseFollow);
                                          setRecentlyAddedIds(new Set([item.id]));
                                          setTimeout(() => setRecentlyAddedIds(new Set()), 2000);
                                        }}
                                        aria-label={`Add ${item.name} to ${currentPage.daypart}`}
                                        title={browseDp && !assignedIds.has(item.id) && choiceHint(item, browseDp, stationKeysFor(item, browseDp)) ? 'You' + "'" + 'll pick the serving location first' : undefined}
                                        className="flex-shrink-0 w-12 h-12 flex items-center justify-center gap-0.5 rounded-lg border border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-900/30 transition-colors"
                                      >
                                        <Plus className="h-5 w-5" />
                                        {browseDp && !assignedIds.has(item.id) && choiceHint(item, browseDp, stationKeysFor(item, browseDp)) && <ChevronDown className="h-3 w-3 -ml-1" />}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </Draggable>
                            ))}
                          </div>
                        )}
                        {moreInOtherDayparts.length > 0 && (
                          <div className="px-3 py-2 flex flex-wrap gap-x-3 gap-y-1 border-t border-gray-100 dark:border-gray-700/50">
                            {moreInOtherDayparts.map(o => (
                              <button
                                key={o.daypart}
                                type="button"
                                onClick={() => setBrowseDaypart(o.daypart)}
                                className="text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline"
                              >
                                {o.count} more in {o.daypart}
                              </button>
                            ))}
                          </div>
                        )}
                        {prov.placeholder}
                      </div>
                    )}
                  </Droppable>

                  {/* Not available items */}
                  {selectedDay !== 'every-day' && notAvailableItems.length > 0 && (
                    <div className="border-t border-gray-200 dark:border-gray-700 flex-shrink-0">
                      <button
                        onClick={() => setShowNotAvailable(!showNotAvailable)}
                        className="w-full flex items-center justify-between px-3 py-2 bg-gray-100 dark:bg-gray-800/50 hover:bg-gray-150 dark:hover:bg-gray-800 transition-colors"
                      >
                        <div className="flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-400">
                          {showNotAvailable ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          Not available {DAY_ABBR[selectedDay]}
                          <span className="inline-flex items-center justify-center h-4 min-w-[16px] px-1 text-[10px] font-semibold text-white rounded-full bg-gray-400">
                            {notAvailableItems.length}
                          </span>
                        </div>
                      </button>
                      {showNotAvailable && (
                        <div className="max-h-[200px] overflow-y-auto scrollbar-thin divide-y divide-gray-100 dark:divide-gray-700/50">
                          {notAvailableItems.map(item => (
                            <div key={`not-avail-${item.id}`} className="flex items-center gap-2 px-3 py-2 opacity-60 hover:opacity-100 transition-opacity">
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-medium truncate text-gray-700 dark:text-gray-300">{item.name}</p>
                                <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mb-0.5">
                                  <span className="flex-shrink-0">{onPageIds.has(item.id) ? item.mealStation : browseShown(item).station}</span>
                                  {onPageIds.has(item.id) && <span className="flex-shrink-0 text-sky-700 dark:text-sky-400">On this page</span>}
                                </div>
                                {availableDays(item)}
                              </div>
                              <button
                                onClick={() => {
                                  if (currentPage && onInlineAddItems) {
                                    addToPage(device, item, currentPage.id, browseFollow);
                                    setRecentlyAddedIds(new Set([item.id]));
                                    setTimeout(() => setRecentlyAddedIds(new Set()), 2000);
                                  }
                                }}
                                className="text-[10px] font-semibold text-sky-700 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 px-2 py-1 rounded transition-colors"
                              >{onPageIds.has(item.id) && dayNum !== null ? `On ${DAY_ABBR[dayNum]}` : 'Add anyway'}</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Trash zone */}
                  {can.weeks && <Droppable droppableId="trash-zone">
                    {(prov, snap) => (
                      <div
                        ref={prov.innerRef}
                        {...prov.droppableProps}
                        className={`flex items-center justify-center gap-2 py-3 border-t flex-shrink-0 transition-all duration-200 ${
                          snap.isDraggingOver ? 'bg-red-50 dark:bg-red-900/30 border-t-2 border-red-500' : 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700'
                        }`}
                      >
                        <Trash2 className={`h-4 w-4 transition-colors ${snap.isDraggingOver ? 'text-red-500' : 'text-gray-400 dark:text-gray-500'}`} />
                        <span className={`text-xs font-medium transition-colors ${snap.isDraggingOver ? 'text-red-600 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}>
                          {snap.isDraggingOver ? 'Drop to remove' : 'Drag here to remove'}
                        </span>
                        {prov.placeholder}
                      </div>
                    )}
                  </Droppable>}
                </div>
              </div>}
            </div>
          </DragDropContext>
        ) : (
          /* All pages: every item on the label for the day in scope; changes apply to each page it's on */
          <AllDaypartsEditor
            device={device}
            selectedDay={selectedDay}
            menuItems={menuItems}
            toggles={itemDisplayToggles}
            substitutionMap={substitutionMap}
            dayOverridesLocked={dayOverridesLocked}
            initialSearch={initialItemSearch}
            onAdd={onInlineAddItems && canEdit ? (item, pageId, follows) => addToPage(device, item, pageId, follows) : undefined}
            onAddToPages={onInlineAddItems && canEdit ? (item, adds) => addToPages(device, item, adds) : undefined}
            onRemove={can.weeks ? (itemId, pageId) => {
              if (onInlineRemoveItems) onInlineRemoveItems(device, [itemId], pageId);
              else removeItemFromDevice(itemId, device.id, pageId);
            } : undefined}
            onToggle={onToggleItemDisplay && canSwitch
              ? (pageId, itemId, toggle) => onToggleItemDisplay(device, pageId, itemId, selectedDay, toggle)
              : undefined}
            onEditDaypart={d => { setInternalDaypart(d); onSelectedDaypartChange?.(d); }}
          />
        )}
        </div>
        </div>
      </div>

      {/* Clear Page confirmation modal */}
      {confirmClearPage && currentPage && (
        <div
          className="absolute inset-0 z-[60] flex items-center justify-center bg-black/50 animate-in fade-in duration-200"
          onClick={() => setConfirmClearPage(false)}
        >
          <div
            className="mx-4 w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 shadow-2xl animate-in zoom-in-95 fade-in duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center p-6 text-center">
              <div className="flex items-center justify-center w-14 h-14 rounded-full bg-red-100 dark:bg-red-900/30 mb-4">
                <Trash2 className="h-7 w-7 text-red-500 dark:text-red-400" />
              </div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-1">Clear this page?</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                This will remove all {currentPage.assignedItems.length} item{currentPage.assignedItems.length !== 1 ? 's' : ''}{pageStations.length > 0 ? ' and Auto Fill' : ''} from {currentPage.daypart}. You can re-add them anytime.
              </p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setConfirmClearPage(false)}
                  className="flex-1 py-3 text-sm font-semibold text-gray-700 dark:text-gray-300 rounded-xl border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700/50 active:scale-[0.98] transition-all min-h-[48px]"
                >
                  Cancel
                </button>
                <button
                  onClick={handleClearPage}
                  className="flex-1 py-3 text-sm font-semibold text-white rounded-xl bg-red-600 hover:bg-red-700 active:scale-[0.98] transition-all min-h-[48px]"
                >
                  Clear Page
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dialogs go to the top level (document.body): this page sits under the header bar, and
          anything inside it would too */}
      {/* Quick Add modal */}
      {createPortal(<QuickAddModal
        show={showQuickAdd}
        onClose={() => setShowQuickAdd(false)}
        onSave={handleQuickAdd}
        defaultMealPeriod={activeDaypart || ''}
        defaultMealStation={stationFilterOptions.find(o => o.key === effectiveStationFilter)?.name ?? ''}
        availableMealPeriods={mealPeriods}
        availableStations={stations}
        selectedDay={selectedDay}
        menuItems={menuItems}
      />, document.body)}

      {/* Add image: the device's own picker first, then making it fit */}
      <input
        ref={imageInput} type="file" accept={IMAGE_TYPES} className="hidden" aria-label="Pick a picture"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setImageFile(f); }}
      />
      {imageFile && currentPage && pageImages?.size && createPortal(
        <AddImage
          file={imageFile}
          size={pageImages.size}
          where={`${currentPage.daypart} · ${dayNum === null ? 'Every day' : DAY_NAMES[dayNum]}`}
          onUse={async image => pageImages.set(currentPage.id, selectedDay, await pageImages.add(image))}
          onClose={() => setImageFile(null)}
        />,
        document.body,
      )}

      {/* Item Action Sheet */}
      {actionSheetState.isOpen && actionSheetState.resolvedItem && createPortal(
        <ItemActionSheet
          resolvedItem={actionSheetState.resolvedItem}
          anchorRect={actionSheetState.anchorRect}
          isOpen={actionSheetState.isOpen}
          onClose={() => setActionSheetState({ isOpen: false, resolvedItem: null, anchorRect: null })}
          onSubstitute={can.substitute ? handleStartSubstitution : undefined}
          onEndSubstitution={handleEndSubstitution}
          onRemove={can.weeks ? handleActionRemove : undefined}
          position={(() => {
            const shown = (currentPage && shownOrderRef.current[currentPage.id]) || [];
            const index = shown.indexOf(actionSheetState.resolvedItem.originalItemId);
            return index < 0 ? null : { index, total: shown.length };
          })()}
          onMove={can.weeks ? to => currentPage && moveShown(currentPage.id, actionSheetState.resolvedItem!.originalItemId, to) : undefined}
          station={(() => {
            const st = actionStation();
            return st ? { label: st.variant ? variantLabel(st.variant) : null, needsChoice: st.action === 'station' } : null;
          })()}
          onChangeStation={handleActionStation}
          substituteOn={substituteDate(substituteWeek, selectedDay)}
        />,
        document.body,
      )}

      {/* Substitution Flow */}
      {substitutionContext && createPortal(
        <SubstitutionFlow
          isOpen={!!substitutionContext}
          context={substitutionContext}
          menuItems={menuItems}
          assignedItemIds={assignedIds}
          places={placesFor?.({ deviceId: substitutionContext.deviceId, daypart: substitutionContext.daypart, mrn: substitutionContext.originalItem.mrn, date: substitutionContext.date }) ?? []}
          onComplete={handleSubstitutionComplete}
          onClose={() => setSubstitutionContext(null)}
        />,
        document.body,
      )}

      {/* Station / portion choice when adding, or fixing an item on the page */}
      {choosing[0] && createPortal(
        <VariantChooser
          key={`${choosing[0].pageId}|${choosing[0].product.id}|${choosing[0].mode}`}
          item={choosing[0].product}
          daypart={choosing[0].daypart}
          pageDaypart={choosing[0].pageDaypart}
          mode={choosing[0].mode}
          current={choosing[0].current}
          onPick={(variant, daypart) => {
            const c = choosing[0];
            // Custom products never follow a daypart
            const follows = daypart !== c.pageDaypart && !isCustomItem(c.product) ? daypart : null;
            if (c.group) c.group.forEach(g =>
              commitAdd(c.target, { ...c.product, variant }, g.pageId, daypart !== g.pageDaypart ? daypart : undefined));
            else if (c.mode === 'add') commitAdd(c.target, { ...c.product, variant }, c.pageId, follows ?? undefined);
            else onSetItemVariant?.(c.target, c.pageId, c.product.id, variant, follows);
            setChoosing(q => q.slice(1));
          }}
          onClose={() => setChoosing(q => q.slice(1))}
        />,
        document.body,
      )}
    </div>
  );
}

// A product's days on this page, drawn like the Products day strip (ProductDays.tsx): the outline
// is the source serving it that day (this page's daypart, or the item's variant / followed daypart);
// the fill is the item showing on this label that day (Auto on a served day, or On). A day it isn't
// on (no row) has no fill; there's no separate Off look. Products not on the page have no fill.
function DayPills({ item, daypart, overrides, onLabel = true }: {
  item: MenuItem;
  daypart: string;
  overrides?: ItemDayOverrides;
  onLabel?: boolean;
}) {
  const days = [0, 1, 2, 3, 4, 5, 6];
  // In Available Items a custom product's outline is the days set on it
  const menuDays = days.filter(d => isCustomItem(item) ? !onLabel && customOfferedOn(item, d, daypart) : isBaseOffered(item, daypart, d));
  const labelDays = onLabel ? new Set(days.filter(d => isOfferedOnDay(item, daypart, d, overrides))) : undefined;
  return <ProductDayStrip menuDays={menuDays} labelDays={labelDays} />;
}

// Whether a page item is on the label, and why not when it isn't
function RowStatus({ toggle, showing, day, someDays, covered }: { toggle: DisplayToggle | 'mixed'; showing: boolean; day: number | null; someDays?: boolean; covered?: boolean }) {
  const when = day === null ? 'every day' : DAY_ABBR[day];
  if (toggle === 'off') return <span className="text-[11px] text-gray-400 dark:text-gray-500">Off {when}</span>;
  if (covered) return <span className="text-[11px] text-gray-500 dark:text-gray-400">Behind the image</span>;
  // Shown on its days; pick one to see it on the label
  if (someDays) return <span className="text-[11px] text-gray-500 dark:text-gray-400">Pick a day to see it</span>;
  if (toggle === 'mixed') {
    return <span className="text-[11px] text-amber-600 dark:text-amber-300">Some days changed</span>;
  }
  if (showing) {
    return <span className="text-[11px] text-sky-700 dark:text-sky-300">{toggle === 'on' ? `On ${when} · showing` : 'Showing on label'}</span>;
  }
  return <span className="text-[11px] text-amber-600 dark:text-amber-300">Waiting · label is full</span>;
}

const filterChipClass = (active: boolean) =>
  `tap inline-flex items-center h-8 px-3 rounded-full border text-xs ${
    active
      ? 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-200'
      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
  }`;

