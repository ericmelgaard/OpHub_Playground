import React, { useState, useCallback, ReactNode, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronRight,
  GripVertical,
  Trash2,
  Clock,
  AlertTriangle,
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
import { AvailableItemsPanel } from './AvailableItemsPanel';
import { autoFillFrom, useAvailableItems, type AvailableItem } from '../lib/availableItems';
import { AutoFillStation, LastTimeTag, type StationList } from './AutoFillStation';
import type { AutoFillView } from '../workflows/useAutoFillPage';
import { LabelAnchor } from './LabelAnchor';
import { ProductDayStrip } from './ProductDays';
import { getShownItems, isBaseOffered, isOfferedOnDay, isOfferedEveryDay, isCustomItem, toggleFor, labelName, labelPrice, labelPortion, followsSource, customOfferedOn, followsLabel, LabelDayOverrides, ItemDayOverrides } from '../lib/labelDisplay';
import { daypartColor } from '../lib/daypartColors';
import { stationKey } from '../lib/stations';
import { STATION } from '../lib/fieldNames';
import { formatWeekRange, formatEditingDay, WEEK_ORDER } from '../lib/weekSchedule';
import { LabelName } from './RichText';
import { useOpenDays } from '../lib/siteSettings';
import { VariantChooser } from './VariantChooser';
import { customAddDaypart, pickVariant, placedVariantOf, sizeOf, variantLabel, variantStatus, variantsIn } from '../lib/variants';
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
  // daypart (its own, or the one it follows), otherwise the person picks.
  // Each page's daypart to take it from is already settled, so the station is asked at most once per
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
      // The station filter narrows it: one serving location left is picked, no question
      const pick = pickVariant(product, dp, available.stationKeysFor(product, dp));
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
  // From Available Items: everywhere its row says it goes
  const addAvailable = ({ item, targets, waiting }: AvailableItem) => {
    if (!selectedDeviceSettings) return;
    addToPages(selectedDeviceSettings, item, [...waiting.map(p => ({ pageId: p.id })), ...targets.map(t => ({ pageId: t.page.id, follows: t.follows }))]);
    setRecentlyAddedIds(new Set([item.id]));
    setTimeout(() => setRecentlyAddedIds(new Set()), 2000);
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
      const itemId = parseInt(result.draggableId.replace('avail-', ''), 10);
      const entry = available.available.find(e => e.item.id === itemId);
      if (entry) addAvailable(entry);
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
  }, [selectedDeviceSettings, reorderItems, moveShown, onInlineRemoveItems, removeItemFromDevice, addAvailable]);

  // The station list (new, left off) that's open
  const [stationList, setStationList] = useState<{ id: string; list: StationList } | null>(null);

  // Available Items: the page's, or on All pages the whole label's
  const available = useAvailableItems({
    device: selectedDeviceSettings,
    page: (activeDaypart && selectedDeviceSettings?.pages.find(p => p.daypart === activeDaypart)) || null,
    menuItems,
    day: selectedDay === 'every-day' ? null : selectedDay,
    toggles: itemDisplayToggles,
    staysOnPage: useCallback((pageId: string, itemId: number) => justTurnedOff.has(`${pageId}|${itemId}`), [justTurnedOff]),
    initialSearch: initialItemSearch,
    initialFilters,
  });

  // The same empty set when there's nothing to clear, so the lists aren't worked out again
  useEffect(() => { setJustTurnedOff(prev => (prev.size ? new Set() : prev)); }, [selectedDay, activeDaypart, selectedDeviceSettings?.id]);

  if (!showDeviceSettingsModal || !selectedDeviceSettings) return null;

  const device = selectedDeviceSettings;
  const dayNum = selectedDay === 'every-day' ? null : selectedDay;
  const currentPage = activeDaypart ? device.pages.find(p => p.daypart === activeDaypart) : null;

  const assignedIds = new Set(currentPage?.assignedItems.map(i => i.id) ?? []);
  // On the page on the day being edited. Each day is its own row (spec v2.7 §4.8): an item Off that
  // day has no row, so it isn't on the page then and Available Items lists it like any product
  // (adding it turns that day on). One just turned Off here stays, struck through, until you move on.
  const onPageIds = new Set([...assignedIds].filter(id => currentPage && available.onPageThatDay(currentPage, id)));

  // Auto Fill needs one daypart and one station picked, so it isn't there on All available dayparts
  const browseDp = available.daypart;
  const stationPicked = available.station;
  // Auto Fill this station: what's listed for the daypart and station picked, as tapping + on each would. Ones that
  // ask which station or portion stay in the list to add one at a time.
  const addable = currentPage && browseDp && stationPicked && onInlineAddItems && onAddTogether
    ? available.available.filter(({ item, targets: [t] }) => t.held
        || pickVariant(item, isCustomItem(item) ? customAddDaypart(item, currentPage.daypart, t.follows) : browseDp, available.stationKeysFor(item, browseDp)).kind !== 'choose')
    : [];
  // What Auto Fill will do, said before it's tapped. These products stay for as long
  // as the week does (Core Menu and recurring weeks repeat); it never looks for new ones by itself.
  const autoFillScope = !currentPage ? '' : (() => {
    const what = `Adds ${addable.length === 1 ? 'this 1 product' : `these ${addable.length} products`} to ${currentPage.daypart}`;
    const left = available.available.length - addable.length;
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
    onAddTogether(() => addable.forEach(addAvailable));
    setAddedTogether({
      count: addable.length, pageId: currentPage.id, day: selectedDay,
      station: stationName,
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
  const stationName = available.stationOptions.find(o => o.key === stationPicked)?.name ?? '';
  const pageStations = currentPage && autoFill ? autoFill.stations.filter(s => s.pageId === currentPage.id) : [];
  const stationHere = pageStations.find(s => s.key === stationPicked);
  const stationThere = !!stationHere && stationHere.days.length === (dayNum === null ? 7 : 1);
  const canOffer = !!autoFill && !!currentPage && !!stationPicked && !stationThere && !available.search.trim();
  const previewFrom = (daypart: string) => autoFill!.preview(currentPage!.id, daypart, stationPicked!);
  // All available dayparts: those the station serves on the days being edited. Several ask for one.
  const servedIn = canOffer && !browseDp ? available.stationIn.filter(d => previewFrom(d).total > 0) : [];
  const fillFrom = canOffer ? browseDp ?? autoFillFrom(currentPage!.daypart, servedIn) : null;
  const pickFrom = fillFrom ? [] : servedIn;
  const stationPreview = fillFrom ? previewFrom(fillFrom) : null;
  const canAddStation = !!stationPreview && (stationPreview.total > 0 || available.available.length > 0);
  const stationScope = !stationPreview || !currentPage ? '' : (() => {
    const { total, first, shown, off, fresh } = stationPreview;
    const when = autoFill!.when();
    // From where, when no daypart is picked above to say so
    const from = !browseDp && fillFrom !== currentPage.daypart ? ` from ${fillFrom}` : '';
    const where = `Puts ${stationName}${from} on ${currentPage.daypart} ${when.startsWith('every') ? when : `for ${when}`}`;
    if (total === 0) return `${where}. It serves nothing ${dayNum === null ? 'this week' : 'that day'} yet.`;
    if (first) return `${where}, starting with the ${total === 1 ? 'product' : `${total} products`} it serves ${dayNum === null || !weekStart ? 'this week' : 'that day'}. New ones after that wait for you to choose.`;
    return `${where}: ${[shown && `${shown} from last time`, off && `${off} left off`, fresh && `${fresh} new to choose`].filter(Boolean).join(', ')}.`;
  })();
  const addStation = () => {
    if (!autoFill || !currentPage || !fillFrom || !stationPicked) return;
    autoFill.add(currentPage.id, fillFrom, stationPicked, stationName);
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
                                const group = autoFill?.groupOf(currentPage.id, resolved.originalItemId);
                                const groupStation = group ? pageStations.find(s => s.key === group) : undefined;
                                const station = byStation ? pageStations.find(s => s.key === byStation) : undefined;
                                const filledProduct = station?.shown.find(p => p.item.id === resolved.originalItemId);
                                // Its station goes above the first of its products
                                const heads = groupStation && !resolvedItems.slice(0, index).some(r => autoFill!.groupOf(currentPage.id, r.originalItemId) === group);
                                const originalId = resolved.originalItemId;
                                const item = resolved.item;
                                const isDisplayed = shownIds.has(originalId);
                                const isTapped = actionSheetState.isOpen && actionSheetState.resolvedItem?.originalItemId === originalId;
                                // Turned On in its station: it was here already
                                const isRecentlyAdded = !(group && !station) && (recentlyAddedIds?.has(originalId) || recentlyAddedItemIds?.has(originalId));
                                const itemOverrides = pageOverrides?.[originalId];
                                const baseItem = currentPage.assignedItems.find(i => i.id === originalId) ?? item;
                                // No days to follow on this page (not linked to a source, or from another
                                // daypart without a link): Off / On only
                                const linked = followsSource(baseItem, currentPage.daypart);
                                // One its station adds follows the station, like Auto
                                const toggleState = station ? 'auto' : toggleFor(itemOverrides, dayNum, linked);
                                const canAuto = linked || !!autoFill?.canFollow(currentPage.id, originalId);
                                // In Every day, items on some days only aren't in the everyday preview
                                const someDays = dayNum === null && toggleState !== 'off'
                                  && !isOfferedEveryDay(baseItem, currentPage.daypart, itemOverrides);
                                const hasSub = !resolved.isSubstituted && selectedDay === 'every-day' && hasSubstitutionOnAnyDay(currentPage.id, originalId, substitutionMap);

                                return (
                                  <React.Fragment key={`slot-${originalId}`}>
                                  {heads && stationCard(groupStation)}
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
                                          <Card className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-md border-l-4 border-l-amber-400 dark:border-l-amber-500 bg-amber-50/50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 group ${
                                            snap.isDragging ? 'ring-2 ring-amber-500 shadow-xl' : ''
                                          }`}>
                                            <div className="flex items-center gap-2 min-w-0 grow shrink basis-48">
                                              <div {...prov.dragHandleProps} hidden={!can.weeks} className="touch-none p-1 rounded transition-colors hover:bg-amber-100 dark:hover:bg-amber-900/30 flex-shrink-0 cursor-grab active:cursor-grabbing">
                                                <GripVertical className="h-4 w-4 text-amber-400 dark:text-amber-500 cursor-move" />
                                              </div>
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-x-1.5">
                                                  <span className="max-w-full text-sm font-medium truncate text-gray-900 dark:text-white"><LabelName item={item} /></span>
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
                                              <div className="ml-auto flex-shrink-0">
                                                <ThreeStageToggle
                                                  state={toggleState}
                                                  allowAuto={canAuto}
                                                  disabledReason={dayOverridesLocked}
                                                  onChange={(newState) => setDay(originalId, newState)}
                                                />
                                              </div>
                                            )}
                                          </Card>
                                        ) : (
                                          <Card className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 border dark:border-gray-700 rounded-md bg-white dark:bg-gray-800 group ${
                                            snap.isDragging ? 'ring-2 ring-sky-500 dark:ring-sky-400 shadow-xl' : ''
                                          } ${
                                            isRecentlyAdded ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20'
                                            // On is a setting (the toggle shows it); the row says whether it's showing
                                            : toggleState === 'off' ? 'border-gray-200 dark:border-gray-700 opacity-60'
                                            : isDisplayed ? 'border-sky-300 dark:border-sky-500 bg-sky-50 dark:bg-sky-900/30'
                                            : ''
                                          } ${station ? 'border-l-4 border-l-teal-400 dark:border-l-teal-600' : ''}`}>
                                            <div className="flex items-center gap-2 min-w-0 grow shrink basis-48">
                                              <div {...prov.dragHandleProps} hidden={!can.weeks} className="touch-none p-1 rounded transition-colors hover:bg-gray-100 dark:hover:bg-gray-700 flex-shrink-0 cursor-grab active:cursor-grabbing">
                                                <GripVertical className="h-4 w-4 text-gray-400 dark:text-gray-500 cursor-move" />
                                              </div>
                                              <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-x-1.5">
                                                  <span className={`max-w-full text-sm font-medium truncate ${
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
                                                  if (!vs.variant || groupStation || (vs.variant.section === '' && variantsIn(baseItem, vs.variant.daypart).length < 2)) return null;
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
                                            {onToggleItemDisplay && canSwitch && (
                                              <div className="ml-auto flex-shrink-0">
                                                <ThreeStageToggle
                                                  state={toggleState}
                                                  allowAuto={canAuto}
                                                  note={station && `Auto shows it when ${station.name} serves it. On shows it anyway. Off leaves it off next time too.`}
                                                  disabledReason={dayOverridesLocked}
                                                  onChange={(newState) => setDay(item.id, newState)}
                                                />
                                              </div>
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
                              {pageStations.filter(s => !resolvedItems.some(r => autoFill!.groupOf(currentPage.id, r.originalItemId) === s.key)).map(stationCard)}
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
              {canEdit && (
                <AvailableItemsPanel
                  list={available}
                  onAdd={onInlineAddItems ? addAvailable : undefined}
                  drag
                  openNotAvailable={!!initialItemSearch}
                  note={stationSays}
                  footer={can.weeks && (
                  <Droppable droppableId="trash-zone">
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
                  </Droppable>
                  )}
                >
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
                  {pickFrom.length > 0 && can.autoFill && (
                    <div role="group" aria-labelledby="auto-fill-from" className="mt-2">
                      <p id="auto-fill-from" className="text-xs text-gray-600 dark:text-gray-400">Pick a daypart to Auto Fill this station</p>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {pickFrom.map(d => <Button key={d} type="button" variant="outline" className="h-12" onClick={() => available.setBrowse(d)}>{d}</Button>)}
                      </div>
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
                </AvailableItemsPanel>
              )}
            </div>
          </DragDropContext>
        ) : (
          /* All pages: every item on the label for the day in scope; changes apply to each page it's on */
          <AllDaypartsEditor
            device={device}
            selectedDay={selectedDay}
            available={available}
            toggles={itemDisplayToggles}
            substitutionMap={substitutionMap}
            dayOverridesLocked={dayOverridesLocked}
            openNotAvailable={!!initialItemSearch}
            autoFill={autoFill}
            onAdd={onInlineAddItems && canEdit ? addAvailable : undefined}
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
        defaultMealStation={available.stationOptions.find(o => o.key === stationPicked)?.name ?? ''}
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
function DayPills({ item, daypart, overrides }: { item: MenuItem; daypart: string; overrides?: ItemDayOverrides }) {
  const days = [0, 1, 2, 3, 4, 5, 6];
  const menuDays = days.filter(d => !isCustomItem(item) && isBaseOffered(item, daypart, d));
  return <ProductDayStrip menuDays={menuDays} labelDays={new Set(days.filter(d => isOfferedOnDay(item, daypart, d, overrides)))} />;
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
