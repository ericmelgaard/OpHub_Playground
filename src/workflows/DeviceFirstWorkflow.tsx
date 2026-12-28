import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Calendar, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { daypartColor } from '../lib/daypartColors';
import { pageToOpen } from '../lib/labelSummary';
import { Device, LabelSize, MenuItem, DeviceGroup, Brand, PlacedVariant } from '../types';
import { buildSubstitutionMap, shortDate, withEdits, type DatedSubstitution, type SubstituteWeek, type SubstitutionEdit, type SubstitutionPlace, type SubstitutionSpot } from '../lib/substitutions';
import { formatWeekRange, formatEditingDay } from '../lib/weekSchedule';
import { DeviceSettingsModal } from '../components/DeviceSettingsModal';
import { DeviceHeader } from '../components/DeviceHeader';
import { DeviceConfigPage } from '../components/DeviceConfigPage';
import type { DisplayToggle } from '../components/DayToggle';
import { useModalHistory } from '../hooks/useModalHistory';
import { api } from '../services/api';
import { LocalChange, PendingChange, getDraft, getAppliedLocalState, pendingChangesFor, restorePendingChanges, saveDraft, useHasDraft, usePendingStore } from '../lib/pendingChanges';
import { DAY_ABBR } from '../lib/availability';
import { useTablet } from '../lib/tablet';
import { useAutoFillPage, type LabelAutoFill } from './useAutoFillPage';
import { imageOn, withImage, type PageImages } from '../lib/pageImages';
import { addImage, getImage } from '../services/pageImageStore';
import { NO_DRAFT, type AutoFillDraft } from '../lib/autoFill';
import { LabelDayOverrides, WEEK_DAYS, type ItemDayOverrides } from '../lib/labelDisplay';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

interface DeviceFirstWorkflowProps {
  devices: Device[];
  menuItems: MenuItem[];
  preSelectedDevice: Device;
  preSelectedDaypart?: string | null;
  // Prefills the Available Items search, e.g. with a product chosen on Products
  initialItemSearch?: string;
  // First day (Sunday, YYYY-MM-DD) of the week being edited, if any
  weekStart?: string | null;
  // How often the dated week being edited repeats on a label, in weeks; null when it doesn't
  repeatsEvery?: (deviceId: string) => number | null;
  weekContextLabel?: string;
  // Shown after the week banner, e.g. when edits there don't push to the label yet
  weekContextNote?: string;
  // Only when the label has its own schedule that week, and the week isn't over
  onResetWeek?: () => void;
  // Label + week being edited; pending edits are kept under it until applied or discarded
  draftKey: string;
  // Substitutions: the saved ones, the week they're made in, and where else a product is that day
  substitutions: DatedSubstitution[];
  substituteWeek: SubstituteWeek;
  placesFor: (spot: SubstitutionSpot) => SubstitutionPlace[];
  onSubstitute: (edit: SubstitutionEdit, summary: string) => void;
  // Edits kept on this page only (day On / Off) that still change the label
  onLocalChange?: (deviceId: string, change: LocalChange) => void;
  // An item's day settings changed on a page (stored with the week when applied)
  onItemDaysChange?: (deviceId: string, pageId: string, itemId: number, change: LocalChange) => void;
  // Day settings stored for this label and week (none for a label opened outside a week)
  storedToggles?: LabelDayOverrides;
  // Auto Fill for this label and week (none until its database script has run)
  autoFill?: LabelAutoFill;
  // A page's stations changed, or the choices for one of them
  onAutoFillChange?: (deviceId: string, pageId: string, stationKey: string, stations: boolean, change: LocalChange) => void;
  // Set when day On / Off can't be used here (the Core Menu), with the reason
  dayOverridesLocked?: string;
  onAddItems: (device: Device, items: MenuItem[], pageId: string, note?: string) => void;
  // Sets which variant an item on a page stands for (a pending change)
  onSetItemVariant?: (device: Device, pageId: string, item: MenuItem, variant: PlacedVariant, followsDaypart: string | null) => void;
  // Opened from a product's sheet: Available Items starts filtered to its station and daypart
  initialFilters?: { mrn: string; station: string; daypart: string; section?: string } | null;
  onRemoveItem: (itemId: number, deviceId: string, pageId: string) => void;
  onReorderItems: (deviceId: string, pageId: string, itemOrder: number[]) => void;
  onClose: () => void;
  // Saves the label's name (device settings)
  // A page's pictures changed; what's saved is the label's working copy
  onImagesChange?: (deviceId: string, change: LocalChange) => void;
  onRenameDevice?: (deviceId: string, name: string) => Promise<void>;
  setNotifications: (count: number) => void;
  onCreateMenuItem?: (item: { name: string; price: string; mealPeriod: string; mealStation: string }) => Promise<MenuItem | null>;
  // Shared day and daypart: the label opens on them and changes here carry to the next label
  initialDay?: number | 'every-day';
  onDayChange?: (day: number | 'every-day') => void;
  onDaypartChange?: (daypart: string | null) => void;
  // Step through the labels on Smart Labels without going back to the list
  labelNav?: LabelNav;
  animateIn?: boolean;
}

const displayToggleSummary = (toggle: DisplayToggle, name: string) =>
  toggle === 'on' ? `Turned on ${name}` : toggle === 'off' ? `Turned off ${name}` : `Set ${name} to auto`;

// A label's own dots, in the shape its preview is drawn (LabelAnchor)
const IMAGE_SIZE: Record<LabelSize, { width: number; height: number }> = {
  '2-inch': { width: 384, height: 256 },
  '3-inch': { width: 480, height: 360 },
  '4-inch': { width: 600, height: 400 },
  '7-inch': { width: 800, height: 600 },
  '11-inch': { width: 960, height: 576 },
};

export interface LabelNav {
  index: number;
  total: number;
  prevName?: string;
  nextName?: string;
  onPrev?: () => void;
  onNext?: () => void;
}

export function DeviceFirstWorkflow({
  devices,
  menuItems,
  preSelectedDevice,
  preSelectedDaypart = null,
  initialItemSearch = '',
  weekStart = null,
  repeatsEvery,
  weekContextLabel,
  weekContextNote,
  onResetWeek,
  draftKey,
  substitutions,
  substituteWeek,
  placesFor,
  onSubstitute,
  onLocalChange,
  onItemDaysChange,
  storedToggles,
  autoFill,
  onAutoFillChange,
  onImagesChange,
  dayOverridesLocked,
  onAddItems,
  onSetItemVariant,
  initialFilters,
  onRemoveItem,
  onReorderItems,
  onClose,
  onRenameDevice,
  setNotifications,
  onCreateMenuItem,
  initialDay,
  onDayChange,
  onDaypartChange,
  labelNav,
  animateIn = true,
}: DeviceFirstWorkflowProps) {
  const { can } = useTablet();
  const [showDeviceSettingsModal, setShowDeviceSettingsModal] = useState(true);
  const [showConfigPage, setShowConfigPage] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(preSelectedDevice || null);
  // Reopening a label with pending changes shows them again
  const [optimisticDevice, setOptimisticDevice] = useState<Device | null>(
    () => {
      const d = clone(getDraft(draftKey)?.device ?? preSelectedDevice);
      // A saved draft keeps its items, but the name is always the current one
      return d && preSelectedDevice ? { ...d, displayName: preSelectedDevice.displayName } : d;
    }
  );
  // The latest label, for edits that come in back to back before a re-render (All pages adds
  // to every page in one tap): each builds on the one before instead of the last render's copy
  const optimisticRef = useRef(optimisticDevice);
  optimisticRef.current = optimisticDevice;
  // Null = All pages, which has to be picked: the next label opens on a page again
  const [pickedDaypart, setSelectedDaypartState] = useState<string | null>(preSelectedDaypart);
  // A label without the picked daypart opens on one of its own pages. Kept while it's open: the time moves on.
  const selectedDaypart = useMemo(
    () => (pickedDaypart && pageToOpen(preSelectedDevice.pages, pickedDaypart)?.daypart) || null,
    [preSelectedDevice.id, pickedDaypart], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const setSelectedDaypart = useCallback((daypart: string | null) => {
    setSelectedDaypartState(daypart);
    onDaypartChange?.(daypart);
  }, [onDaypartChange]);
  const [editingDay, setEditingDay] = useState<number | 'every-day'>(() => initialDay ?? new Date().getDay());
  const handleDayChange = useCallback((day: number | 'every-day') => {
    setEditingDay(day);
    onDayChange?.(day);
  }, [onDayChange]);
  const [recentlyAddedItemIds, setRecentlyAddedItemIds] = useState<Set<number>>(new Set());
  // Day settings: pending ones, else what's stored for the week, else applied this session
  const togglesFor = (key: string) => getDraft(key)?.toggles ?? storedToggles ?? getAppliedLocalState(key)?.toggles ?? {};
  const [itemDisplayToggles, setItemDisplayToggles] = useState<LabelDayOverrides>(() => togglesFor(draftKey));
  const storedAutoFill = useMemo((): AutoFillDraft => ({ ...NO_DRAFT, entries: autoFill?.entries ?? [] }), [autoFill]);
  const [autoFillDraft, setAutoFillDraft] = useState<AutoFillDraft>(() => getDraft(draftKey)?.autoFill ?? storedAutoFill);
  const [deviceGroups, setDeviceGroups] = useState<DeviceGroup[]>([]);
  const [allBrands, setAllBrands] = useState<Brand[]>([]);

  // Stepping to another label (previous / next) swaps the label in place, so the
  // page stays open and Back still closes it in one press.
  const shownDraftKey = useRef(draftKey);
  useEffect(() => {
    if (shownDraftKey.current === draftKey) return;
    shownDraftKey.current = draftKey;
    const draft = getDraft(draftKey);
    setSelectedDevice(clone(preSelectedDevice));
    setOptimisticDevice(clone(draft?.device ?? preSelectedDevice));
    setShowConfigPage(false);
    setShowDeviceSettingsModal(true);
    setSelectedDaypartState(picked => picked ?? preSelectedDaypart);
    setRecentlyAddedItemIds(new Set());
    setItemDisplayToggles(togglesFor(draftKey));
    setAutoFillDraft(draft?.autoFill ?? storedAutoFill);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, preSelectedDevice]);

  // Keep the working copy with the pending changes, so it comes back after
  // stepping to another label or returning to the grid
  const hasDraft = useHasDraft(draftKey);
  useEffect(() => {
    // Right after stepping, state still holds the previous label until the reset lands
    if (!optimisticDevice || !hasDraft || !draftKey.startsWith(`${optimisticDevice.id}|`)) return;
    saveDraft(draftKey, {
      device: optimisticDevice,
      toggles: itemDisplayToggles,
      autoFill: autoFillDraft,
    });
  }, [draftKey, hasDraft, optimisticDevice, itemDisplayToggles, autoFillDraft]);

  // With nothing pending (none yet, applied, or discarded) the page shows the label as stored
  useEffect(() => {
    if (hasDraft || shownDraftKey.current !== draftKey) return;
    const local = getAppliedLocalState(draftKey);
    setSelectedDevice(clone(preSelectedDevice));
    setOptimisticDevice(clone(preSelectedDevice));
    setItemDisplayToggles(storedToggles ?? local?.toggles ?? {});
    setAutoFillDraft(storedAutoFill);
  }, [hasDraft, draftKey, preSelectedDevice, storedToggles, storedAutoFill]);

  useEffect(() => {
    Promise.all([api.getDeviceGroups(), api.getBrands()]).then(([g, b]) => {
      setDeviceGroups(g);
      setAllBrands(b);
    });
  }, []);

  const deviceGroup = useMemo(() => {
    if (!optimisticDevice) return null;
    return deviceGroups.find(g => g.members?.some(m => m.deviceId === optimisticDevice.id)) || null;
  }, [optimisticDevice, deviceGroups]);

  const groupBrands = useMemo(() => {
    if (!deviceGroup) return [];
    const brandIds = new Set(deviceGroup.brands?.map(b => b.brandId) || []);
    return allBrands.filter(b => brandIds.has(b.id));
  }, [deviceGroup, allBrands]);

  // Saved substitutions with the ones waiting for Save, whichever week they were made from
  const { changes: waiting } = usePendingStore();
  const substitutionMap = useMemo(
    () => buildSubstitutionMap(withEdits(substitutions, waiting.flatMap(c => c.substitution ?? [])), optimisticDevice, substituteWeek),
    [substitutions, waiting, optimisticDevice, substituteWeek],
  );

  const itemName = useCallback(
    (id: number) => menuItems.find(i => i.id === id)?.name ?? 'item',
    [menuItems],
  );
  const pageDaypart = useCallback(
    (pageId: string) => optimisticDevice?.pages.find(p => p.id === pageId)?.daypart,
    [optimisticDevice],
  );

  const handleSubstitute = useCallback((original: MenuItem, spots: SubstitutionSpot[], item: MenuItem | null) => {
    spots.forEach(spot => onSubstitute({ ...spot, item }, item
      ? `Substituted ${item.name.trim()} for ${original.name.trim()} · ${shortDate(spot.date)}`
      : `Ended the substitute for ${original.name.trim()} · ${shortDate(spot.date)}`));
  }, [onSubstitute]);

  const handleCloseModals = () => {
    setShowDeviceSettingsModal(false);
    setShowConfigPage(false);
    setSelectedDevice(null);
    setOptimisticDevice(null);
    onClose();
  };

  const handleInlineAddItems = async (_device: Device, items: MenuItem[], pageId: string, note?: string) => {
    if (!optimisticDevice || items.length === 0) return;

    const updatedDevice: Device = JSON.parse(JSON.stringify(optimisticRef.current));
    const page = updatedDevice.pages.find(p => p.id === pageId);
    if (!page) return;

    const newItems = items.filter(item =>
      !page.assignedItems.some(existing => existing.id === item.id)
    );

    newItems.forEach(item => {
      page.assignedItems.push(item);
      page.itemOrder.push(item.id);
      if (!updatedDevice.assignedItems.some(i => i.id === item.id)) {
        updatedDevice.assignedItems.push(item);
      }
    });

    optimisticRef.current = updatedDevice;
    setOptimisticDevice(updatedDevice);
    setRecentlyAddedItemIds(prev => new Set([...prev, ...newItems.map(i => i.id)]));

    try {
      if (newItems.length > 0) await onAddItems(selectedDevice!, newItems, pageId, note);
      setSelectedDevice(updatedDevice);
    } catch (err) {
      console.error('Error adding items inline:', err);
      const currentDevice = devices.find(d => d.id === selectedDevice!.id);
      if (currentDevice) {
        const clone = JSON.parse(JSON.stringify(currentDevice));
        setOptimisticDevice(clone);
        setSelectedDevice(clone);
      }
    } finally {
      setTimeout(() => setRecentlyAddedItemIds(new Set()), 2000);
    }
  };

  const handleInlineRemoveItems = async (device: Device, itemIds: number[], pageId: string) => {
    if (!optimisticDevice || itemIds.length === 0) return;

    const updatedDevice: Device = JSON.parse(JSON.stringify(optimisticRef.current));
    const page = updatedDevice.pages.find(p => p.id === pageId);
    if (!page) return;

    itemIds.forEach(itemId => {
      page.assignedItems = page.assignedItems.filter((i: MenuItem) => i.id !== itemId);
      page.itemOrder = page.itemOrder.filter((id: number) => id !== itemId);
    });

    const isItemUsedInOtherPages = (itemId: number) =>
      updatedDevice.pages.some(p => p.id !== pageId && p.assignedItems.some((i: MenuItem) => i.id === itemId));

    itemIds.forEach(itemId => {
      if (!isItemUsedInOtherPages(itemId)) {
        updatedDevice.assignedItems = updatedDevice.assignedItems.filter((i: MenuItem) => i.id !== itemId);
      }
    });

    optimisticRef.current = updatedDevice;
    setOptimisticDevice(updatedDevice);

    try {
      for (const itemId of itemIds) {
        await onRemoveItem(itemId, device.id, pageId);
      }
      setSelectedDevice(updatedDevice);
    } catch (err) {
      console.error('Error removing items inline:', err);
      const currentDevice = devices.find(d => d.id === device.id);
      if (currentDevice) {
        const clone = JSON.parse(JSON.stringify(currentDevice));
        setOptimisticDevice(clone);
        setSelectedDevice(clone);
      }
    }
  };

  // Several items added in one tap can be undone in one tap, until anything else changes on the
  // label or it's saved: the label and its pending changes go back exactly as they were
  const [undoAdd, setUndoAdd] = useState<{
    draftKey: string; changes: PendingChange[]; device: Device; toggles: LabelDayOverrides; autoFill: AutoFillDraft; after: string;
  } | null>(null);
  usePendingStore(); // re-renders when pending changes do
  const changeIds = pendingChangesFor(draftKey).map(c => c.id).join();
  const canUndoAdd = undoAdd?.draftKey === draftKey && undoAdd.after === changeIds;
  const handleAddTogether = (add: () => void) => {
    if (!optimisticRef.current) return;
    const before = { draftKey, changes: pendingChangesFor(draftKey), device: clone(optimisticRef.current), toggles: clone(itemDisplayToggles), autoFill: autoFillDraft };
    add();
    setUndoAdd({ ...before, after: pendingChangesFor(draftKey).map(c => c.id).join() });
  };
  const handleUndoAdd = () => {
    if (!undoAdd || !canUndoAdd) return;
    restorePendingChanges(draftKey, undoAdd.changes);
    optimisticRef.current = undoAdd.device;
    setOptimisticDevice(undoAdd.device);
    setSelectedDevice(undoAdd.device);
    setItemDisplayToggles(undoAdd.toggles);
    setAutoFillDraft(undoAdd.autoFill);
    setRecentlyAddedItemIds(new Set());
    setUndoAdd(null);
  };

  // Day settings are stored with the week when there is one; otherwise kept like other page-only edits
  const queueItemDays = (deviceId: string, pageId: string, itemId: number, change: LocalChange) => {
    if (onItemDaysChange) onItemDaysChange(deviceId, pageId, itemId, change);
    else onLocalChange?.(deviceId, change);
  };

  // On / Off / Auto for one day of the week being edited, or every day at once
  const handleToggleItemDisplay = (device: Device, pageId: string, itemId: number, day: number | 'every-day', toggle: DisplayToggle) => {
    setItemDisplayToggles(prev => {
      const pageOverrides = { ...(prev[pageId] || {}) };
      const itemOverrides = { ...(pageOverrides[itemId] || {}) };
      for (const d of day === 'every-day' ? WEEK_DAYS : [day]) {
        if (toggle === 'auto') delete itemOverrides[d];
        else itemOverrides[d] = toggle;
      }
      if (Object.keys(itemOverrides).length === 0) delete pageOverrides[itemId];
      else pageOverrides[itemId] = itemOverrides;
      return { ...prev, [pageId]: pageOverrides };
    });
    queueItemDays(device.id, pageId, itemId, {
      summary: `${displayToggleSummary(toggle, itemName(itemId))} · ${day === 'every-day' ? 'every day' : DAY_ABBR[day]}`,
      mergeKey: `day|${pageId}|${itemId}|${day}`,
      mode: 'replace',
      daypart: pageDaypart(pageId),
      day: day === 'every-day' ? undefined : day,
    });
  };

  // Names the variant (station + daypart, portion) an item on a page stands for
  const handleSetItemVariant = (device: Device, pageId: string, itemId: number, variant: PlacedVariant, followsDaypart: string | null) => {
    if (!optimisticDevice || !onSetItemVariant) return;
    const updated: Device = JSON.parse(JSON.stringify(optimisticRef.current));
    const page = updated.pages.find(p => p.id === pageId);
    const item = page?.assignedItems.find(i => i.id === itemId);
    if (!page || !item) return;
    item.variant = variant;
    item.followsDaypart = followsDaypart;
    optimisticRef.current = updated;
    setOptimisticDevice(updated);
    onSetItemVariant(device, pageId, item, variant, followsDaypart);
  };

  // Sets an item's whole week on a page at once (used when it's added for one day). With
  // `queue` false it only sets the working copy: the add itself carries the days.
  const handleSetItemDays = (device: Device, pageId: string, itemId: number, days: ItemDayOverrides, summary: string, queue = true) => {
    setItemDisplayToggles(prev => {
      const pageOverrides = { ...(prev[pageId] || {}) };
      if (Object.keys(days).length === 0) delete pageOverrides[itemId];
      else pageOverrides[itemId] = { ...days };
      return { ...prev, [pageId]: pageOverrides };
    });
    if (!queue) return;
    queueItemDays(device.id, pageId, itemId, {
      summary,
      mergeKey: `days|${pageId}|${itemId}`,
      mode: 'replace',
      daypart: pageDaypart(pageId),
    });
  };

  const handleReorderItems = async (deviceId: string, pageId: string, startIndex: number, endIndex: number) => {
    if (!optimisticDevice || startIndex === endIndex) return;

    const updatedDevice: Device = JSON.parse(JSON.stringify(optimisticRef.current));
    const page = updatedDevice.pages.find(p => p.id === pageId);
    if (!page) return;

    const [removed] = page.itemOrder.splice(startIndex, 1);
    page.itemOrder.splice(endIndex, 0, removed);

    optimisticRef.current = updatedDevice;
    setOptimisticDevice(updatedDevice);

    try {
      await onReorderItems(deviceId, pageId, [...page.itemOrder]);
      setSelectedDevice(updatedDevice);
    } catch (err) {
      console.error('Error reordering items:', err);
      const currentDevice = devices.find(d => d.id === deviceId);
      if (currentDevice) {
        const currentDeviceClone = JSON.parse(JSON.stringify(currentDevice));
        setOptimisticDevice(currentDeviceClone);
        setSelectedDevice(currentDeviceClone);
      }
    }
  };

  // What the page shows: the label's own products with what its stations add. Edits go to whichever of
  // the two they're about.
  const page = useAutoFillPage({
    autoFill, draftKey, day: editingDay, weekStart,
    repeatWeeks: optimisticDevice && weekStart ? repeatsEvery?.(optimisticDevice.id) ?? null : null,
    device: optimisticDevice, deviceRef: optimisticRef, toggles: itemDisplayToggles,
    draft: autoFillDraft, setDraft: setAutoFillDraft, onChange: onAutoFillChange,
    addTogether: handleAddTogether,
    own: {
      add: handleInlineAddItems, remove: handleInlineRemoveItems, toggle: handleToggleItemDisplay,
      setDays: handleSetItemDays, reorder: handleReorderItems,
    },
  });

  // Pictures covering a page (Add image): on the working copy like any edit
  const pageImages: PageImages | undefined = optimisticDevice && onImagesChange ? {
    size: IMAGE_SIZE[optimisticDevice.labelSize],
    get: getImage,
    add: addImage,
    set: (pageId, day, id) => {
      const updated = clone(optimisticRef.current!);
      const target = updated.pages.find(p => p.id === pageId);
      if (!target) return;
      const had = imageOn(target, day === 'every-day' ? null : day);
      target.images = withImage(target.images, day, id);
      optimisticRef.current = updated;
      setOptimisticDevice(updated);
      onImagesChange(updated.id, {
        summary: `${!id ? 'Removed the image' : had ? 'Replaced the image' : 'Added an image'} · ${day === 'every-day' ? 'every day' : DAY_ABBR[day]}`,
        mergeKey: `image|${pageId}|${day}`,
        mode: 'replace',
        daypart: target.daypart,
        day: day === 'every-day' ? undefined : day,
      });
    },
  } : undefined;

  const handleOpenConfig = () => {
    setShowConfigPage(true);
  };

  const handleCloseConfig = () => {
    setShowConfigPage(false);
  };

  const settingsModalState = { id: 'device-settings', isOpen: showDeviceSettingsModal };
  const configPageState = { id: 'device-config', isOpen: showConfigPage };

  // The device page is the entry point (labels are picked on the Smart Labels
  // grid or the label picker), so Back closes it.
  useModalHistory(settingsModalState, handleCloseModals, true);
  useModalHistory(configPageState, handleCloseConfig);

  return (
    <>
      <DeviceSettingsModal
        key={preSelectedDevice.id}
        showDeviceSettingsModal={showDeviceSettingsModal}
        initialItemSearch={initialItemSearch}
        weekStart={weekStart}
        repeatsEvery={repeatsEvery}
        initialDay={editingDay}
        onSelectedDayChange={handleDayChange}
        animateIn={animateIn}
        selectedDeviceSettings={page.device}
        setShowDeviceSettingsModal={setShowDeviceSettingsModal}
        setSelectedDeviceSettings={setOptimisticDevice}
        removeItemFromDevice={onRemoveItem}
        reorderItems={page.reorder}
        autoFill={page.view}
        pageImages={pageImages}
        header={optimisticDevice && (
          <>
            {weekContextLabel && (
              <div className="flex items-center gap-2 px-4 py-2 bg-sky-50 dark:bg-sky-900/20 border-b border-sky-100 dark:border-sky-800/50 text-sky-700 dark:text-sky-300 text-sm">
                <Calendar className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1 min-w-0">
                  {can.toggle || can.substitute ? 'Editing' : 'Showing'} <span className="font-semibold">{weekContextLabel}</span>
                  {weekStart && <span className="font-medium"> · {formatWeekRange(weekStart)}</span>}
                  {' '}— items come from this week’s schedule
                  {weekContextNote && <span className="text-sky-700/80 dark:text-sky-400/80"> · {weekContextNote}</span>}
                  <span className="inline-flex items-center gap-1.5 ml-1.5 align-middle">
                    · <span className="font-semibold">{formatEditingDay(editingDay, weekStart)}</span>
                    {selectedDaypart && (
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${daypartColor(selectedDaypart).chip}`}>
                        {selectedDaypart}
                      </span>
                    )}
                  </span>
                </span>
                {onResetWeek && (
                  <button
                    onClick={onResetWeek}
                    className="tap h-7 px-2.5 flex items-center gap-1.5 flex-shrink-0 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-gray-800 text-xs font-semibold whitespace-nowrap hover:bg-sky-100 dark:hover:bg-sky-900/40 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset this week
                  </button>
                )}
                {labelNav && (
                  <span className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      onClick={labelNav.onPrev}
                      disabled={!labelNav.onPrev}
                      aria-label="Previous label"
                      className="tap h-7 w-7 flex items-center justify-center rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-gray-800 hover:bg-sky-100 dark:hover:bg-sky-900/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="font-semibold tabular-nums whitespace-nowrap">{labelNav.index + 1} of {labelNav.total}</span>
                    <button
                      onClick={labelNav.onNext}
                      disabled={!labelNav.onNext}
                      aria-label="Next label"
                      className="tap h-7 w-7 flex items-center justify-center rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-gray-800 hover:bg-sky-100 dark:hover:bg-sky-900/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </span>
                )}
              </div>
            )}
            <DeviceHeader
              device={optimisticDevice}
              onClose={handleCloseModals}
              onOpenConfig={handleOpenConfig}
            />
          </>
        )}
        setNotifications={setNotifications}
        selectedDaypart={selectedDaypart}
        onSelectedDaypartChange={setSelectedDaypart}
        menuItems={menuItems}
        onInlineAddItems={page.add}
        onInlineRemoveItems={page.remove}
        onToggleItemDisplay={page.toggle}
        onSetItemDays={page.setDays}
        onSetItemVariant={onSetItemVariant ? handleSetItemVariant : undefined}
        initialFilters={initialFilters}
        dayOverridesLocked={dayOverridesLocked}
        itemDisplayToggles={page.toggles}
        recentlyAddedItemIds={recentlyAddedItemIds}
        onCreateMenuItem={onCreateMenuItem}
        substitutionMap={substitutionMap}
        substituteWeek={substituteWeek}
        placesFor={placesFor}
        onSubstitute={handleSubstitute}
        onAddTogether={handleAddTogether}
        onUndoAdd={canUndoAdd ? handleUndoAdd : undefined}
      />

      {optimisticDevice && (
        <DeviceConfigPage
          device={optimisticDevice}
          isOpen={showConfigPage}
          onClose={handleCloseConfig}
          deviceGroup={deviceGroup}
          groupBrands={groupBrands}
          onRename={onRenameDevice && (async (name) => {
            await onRenameDevice(optimisticDevice.id, name);
            setOptimisticDevice(d => d && { ...d, displayName: name || null });
          })}
        />
      )}

    </>
  );
}
