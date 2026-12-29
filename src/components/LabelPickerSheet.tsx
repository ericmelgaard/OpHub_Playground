import { useEffect, useMemo, useState } from 'react';
import { X, Tag, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Device, DeviceWeekSchedule, FilterConfig, MenuItem, Placement } from '../types';
import { orderedDayparts } from './DaypartSelector';
import { DayPicker, DaypartPicker } from './WeekScheduleBar';
import { formatWeekRange, getWeekStartString } from '../lib/weekSchedule';
import { SmartLabelGrid } from './SmartLabelGrid';
import { SmartLabelList } from './SmartLabelList';
import { SmartLabelFilters } from './SmartLabelFilters';
import { MenuFilters } from './MenuFilters';
import { productDayparts } from '../lib/stations';
import { matchesDevice } from '../lib/deviceName';
import { ShownOnDay } from '../lib/scheduleCoverage';
import { filterLabels } from '../lib/labelFilter';
import { deviceName } from '../lib/deviceName';
import { DAY_NAMES } from '../lib/availability';
import { showSaveNotice, usePendingStore } from '../lib/pendingChanges';
import { findVariant } from '../lib/variants';
import { BatchFit, BatchPlacement, StationLeftovers, batchFit, canTake, stationsToAsk } from '../lib/batchAdd';
import { BatchConfirmPanel, BatchLabelList, BatchResult, BatchResultPanel, BatchSelectBar } from './BatchAdd';

interface LabelPickerSheetProps {
  item: MenuItem | null;
  devices: Device[];
  placements: Placement[];
  loading: boolean;
  error: string | null;
  initialDaypart: string;
  // The week Products shows (its Sunday, and "This Week" / "Next Week" / "Week of Nov 30")
  weekStart: string;
  weekLabel: string;
  // Day being edited, shared with Smart Labels for the session
  day: number | 'every-day';
  onDayChange: (day: number | 'every-day') => void;
  onPick: (device: Device, daypart: string) => void;
  onClose: () => void;
  // NFC: scanning a label's tag picks it
  nfcScanning?: boolean;
  onNfcStart?: () => void;
  onNfcStop?: () => void;
  scannedTag?: string | null;
  onScanHandled?: () => void;
  // Every label's schedule for the week (list view)
  weekSchedules: DeviceWeekSchedule[];
  // Grid or list, shared with Smart Labels
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  // The label last opened from here (sky ring, like Smart Labels)
  lastOpenedId?: string | null;
  // Whether an item shows on a day (list view's week strip)
  shownOnDay?: ShownOnDay;
  // Select several: saves the product to the chosen labels in one go (see BatchAdd.tsx)
  onSaveToLabels?: (labels: Device[], fits: Map<string, BatchFit>, daypart: string, placement: BatchPlacement, station: string | null) => Promise<BatchResult>;
  // What a page's stations keep adding when it's cleared first
  staysOnClear?: (device: Device, daypart: string, days: number[]) => StationLeftovers['stays'];
}

// Product-first entry into the Smart Labels flow: pick a label from the same
// preview grid, then continue on that label's device page.
export function LabelPickerSheet({
  item, devices, placements, loading, error, initialDaypart, weekStart, weekLabel, day, onDayChange, onPick, onClose,
  nfcScanning = false, onNfcStart, onNfcStop, scannedTag, onScanHandled, weekSchedules, viewMode, onViewModeChange, lastOpenedId, shownOnDay,
  onSaveToLabels, staysOnClear,
}: LabelPickerSheetProps) {
  const dayparts = orderedDayparts(devices);
  // Start on the product's first daypart that labels have; products for all dayparts keep the current one
  // A variant picked in the product sheet decides the daypart; else the product's first one labels have
  const variantDaypart = item?.variant ? findVariant(item, item.variant)?.daypart : undefined;
  const startDaypart = (variantDaypart && dayparts.includes(variantDaypart) ? variantDaypart : undefined)
    || (item && productDayparts(item).find(p => dayparts.includes(p)))
    || (dayparts.includes(initialDaypart) ? initialDaypart : dayparts[0] ?? initialDaypart);
  const [daypart, setDaypart] = useState(startDaypart);
  const [search, setSearch] = useState('');
  // Same Filters panel as Smart Labels, kept for this picker only (Products has its own filters)
  const [filters, setFilters] = useState<FilterConfig[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const placementIds = useMemo(() => filters.find(f => f.type === 'placement')?.selectedValues ?? [], [filters]);
  // A scanned tag that matched no label
  const [unknownTag, setUnknownTag] = useState<string | null>(null);

  // Select several: pick labels, check, then save the product to all of them
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [placement, setPlacement] = useState<BatchPlacement>('end');
  // Which station it stands for on every label, when a label would have to ask
  const [stationPicked, setStation] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // After Save: the labels it went to (kept as they were chosen; they no longer "fit" once it's on them)
  const [result, setResult] = useState<BatchResult | null>(null);
  // The daypart and fits it was saved with, for Try again
  const [savedWith, setSavedWith] = useState<{ daypart: string; fits: Map<string, BatchFit>; station: string | null } | null>(null);
  const days = day === 'every-day' ? [0, 1, 2, 3, 4, 5, 6] : [day];
  const shownLabels = useMemo(() => filterLabels(devices, search, placementIds), [devices, search, placementIds]);
  // Each label checked against the picked daypart and days before anyone selects it
  const fits = useMemo(() => {
    const out = new Map<string, BatchFit>();
    if (!item) return out;
    for (const d of devices) out.set(d.id, batchFit(d, weekSchedules.find(s => s.deviceId === d.id), daypart, item.mrn, days));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, weekSchedules, daypart, item?.mrn, day]);
  const fitsLabel = (id: string) => { const f = fits.get(id); return !!f && canTake(f); };
  // A label that stops fitting (another daypart or day picked) drops out of the selection
  const chosen = devices.filter(d => selected.has(d.id) && fitsLabel(d.id));
  const stations = useMemo(() => (item && confirming ? stationsToAsk(item, chosen, fits, daypart) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item, confirming, fits, selected, daypart]);
  const station = stations.some(s => s.key === stationPicked) ? stationPicked : null;
  const stays = useMemo(() => (confirming && staysOnClear ? chosen.flatMap(d => {
    const fit = fits.get(d.id);
    return fit && canTake(fit) ? staysOnClear(d, fit.daypart, days) : [];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }) : []), [confirming, fits, selected, staysOnClear]);
  const selectable = shownLabels.filter(d => fitsLabel(d.id));
  const blocked = shownLabels.length - selectable.length;
  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const { changes: pendingChanges } = usePendingStore();
  const otherPending = chosen.filter(d => pendingChanges.some(c => c.deviceId === d.id)).map(deviceName);
  const notAdded = {
    noPage: shownLabels.filter(d => fits.get(d.id)?.kind === 'no-page').length,
    already: shownLabels.filter(d => fits.get(d.id)?.kind === 'already').length,
  };
  const dayText = day === 'every-day' ? 'Every day' : DAY_NAMES[day];
  const weekText = weekLabel === 'This Week' ? 'this week' : weekLabel === 'Next Week' ? 'next week' : weekLabel;
  const leaveSelecting = () => { setSelecting(false); setSelected(new Set()); setConfirming(false); setStation(null); setSaveError(null); setResult(null); setSavedWith(null); };
  // On a tablet, Every day can be a manager's only
  const canSeveral = !!onSaveToLabels;
  useEffect(() => { if (!canSeveral) leaveSelecting(); }, [canSeveral]);
  const saveBatch = async () => {
    if (!onSaveToLabels || chosen.length === 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      const r = await onSaveToLabels(chosen, fits, daypart, placement, station);
      setSavedWith({ daypart, fits, station });
      setResult(r);
      setConfirming(false);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Some labels didn\'t save. Try again.');
    } finally {
      setSaving(false);
    }
  };
  // Try again: only the labels it couldn't be saved to
  const retrySave = async () => {
    if (!onSaveToLabels || !result || !savedWith || result.failed.length === 0) return;
    setSaving(true);
    try {
      const r = await onSaveToLabels(result.failed, savedWith.fits, savedWith.daypart, placement, savedWith.station);
      setResult({ saved: [...result.saved, ...r.saved], failed: r.failed, live: result.live });
    } finally {
      setSaving(false);
    }
  };
  // Closing the results: back to Products, with the usual notice
  const closeResult = () => {
    if (result && result.saved.length > 0) {
      const n = result.saved.length;
      showSaveNotice(`Saved ${item?.name ?? ''} to ${n} ${n === 1 ? 'label' : 'labels'}`
        + (result.failed.length ? ` · ${result.failed.length} could not be saved` : ''));
    }
    leaveSelecting();
    setPlacement('end');
    onClose();
  };

  // A tag (scanned, or typed + Enter) picks its label, on the daypart chosen here
  const pickByTag = (raw: string): boolean => {
    const device = devices.find(d => matchesDevice(d, raw));
    if (device) {
      setUnknownTag(null);
      if (selecting) { if (fitsLabel(device.id)) toggle(device.id); }
      else onPick(device, daypart);
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (!scannedTag) return;
    if (!pickByTag(scannedTag)) setUnknownTag(scannedTag.trim());
    onScanHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scannedTag]);

  useEffect(() => {
    if (item) {
      setDaypart(startDaypart);
      setSearch('');
      setUnknownTag(null);
      leaveSelecting();
      setPlacement('end');
    }
    // Reset only when a different product opens the picker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  if (!item) return null;

  return (
    <div className="fixed inset-x-0 top-app bottom-0 z-40 flex flex-col bg-gray-50 dark:bg-gray-900 refresh-sheet-in" role="dialog" aria-modal="true" aria-label="Choose a label">
      {selecting ? (
        <BatchSelectBar
          count={chosen.length}
          selectable={selectable.length}
          blocked={blocked}
          summary={`${item.name} · ${daypart} · ${dayText}`}
          daypart={daypart}
          onSelectAll={() => setSelected(prev => new Set([...prev, ...selectable.map(d => d.id)]))}
          onClear={() => setSelected(new Set())}
          onLeave={leaveSelecting}
          onNext={() => setConfirming(true)}
        />
      ) : (
      <div className="flex items-center gap-3 px-4 sm:px-6 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
        <button
          onClick={onClose}
          aria-label="Close"
          className="h-12 w-12 -ml-2 flex items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white truncate">Choose a label</h2>
          <p className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 truncate">
            <Tag className="h-3.5 w-3.5 flex-shrink-0" />
            for <span className="font-medium text-gray-700 dark:text-gray-200 truncate">{item.name}</span>
            <span className="flex-shrink-0">· ${parseFloat(item.price).toFixed(2)}</span>
            <span className="flex-shrink-0">· {weekLabel === 'This Week' ? 'This week' : weekLabel}, {formatWeekRange(weekStart)}</span>
          </p>
        </div>
        {onSaveToLabels && (
          <Button variant="outline" className="h-12 gap-2" onClick={() => setSelecting(true)} data-guide="select-several">
            <CheckCircle2 className="h-5 w-5" />
            <span className="hidden sm:inline">Select several</span>
          </Button>
        )}
      </div>
      )}

      {/* Same toolbar, Filters panel and grid / list as Smart Labels (no Schedule: the week is Products') */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <MenuFilters
          viewMode={viewMode}
          setViewMode={onViewModeChange}
          searchValue={search}
          setSearchValue={setSearch}
          selectedQuickAction="smart-labels"
          activeFilters={filters}
          onToggleFilterSidebar={() => setFiltersOpen(o => !o)}
          isFilterSidebarOpen={filtersOpen}
          menuItems={[]}
          onScanLookup={pickByTag}
          nfcSupported={!!onNfcStart}
          nfcScanning={nfcScanning}
          onNfcStart={() => { setUnknownTag(null); onNfcStart?.(); }}
          onNfcStop={onNfcStop}
        />
        <div className="flex gap-6 min-h-[calc(100vh-280px)]">
          <SmartLabelFilters
            isOpen={filtersOpen}
            onClose={() => setFiltersOpen(false)}
            activeFilters={filters}
            onFiltersChange={setFilters}
            placements={placements}
          />
          <div className="flex-1 min-w-0 space-y-4">
            {unknownTag && (
              <div role="status" className="flex items-center gap-2 px-3 py-2 rounded-lg border text-sm bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800">
                <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1 min-w-0">No label here has tag <span className="font-mono">{unknownTag}</span>. Scan again or pick one below.</span>
              </div>
            )}
            {/* Same day + daypart pickers as Smart Labels */}
            <div className="flex items-center gap-2 flex-wrap">
              <DayPicker value={day} onChange={onDayChange} weekStart={weekStart} />
              <DaypartPicker value={daypart} onChange={setDaypart} dayparts={dayparts} />
            </div>
            {selecting ? (
              <BatchLabelList
                labels={shownLabels}
                fits={fits}
                selected={selected}
                onToggle={toggle}
                daypart={daypart}
              />
            ) : viewMode === 'list' ? (
              <SmartLabelList
                loading={loading}
                error={error}
                devices={devices}
                onDeviceSelect={onPick}
                searchValue={search}
                selectedDaypart={daypart}
                selectedPlacements={placementIds}
                selectedWeekStart={weekStart}
                weekSchedules={weekSchedules}
                selectedDay={day}
                lastOpenedId={lastOpenedId}
                shownOnDay={shownOnDay}
              />
            ) : (
              <SmartLabelGrid
                loading={loading}
                error={error}
                devices={devices}
                onDeviceSelect={onPick}
                searchValue={search}
                selectedDaypart={daypart}
                selectedPlacements={placementIds}
                weekSchedules={weekSchedules}
                selectedDay={day}
                isThisWeek={weekStart === getWeekStartString(0)}
                lastOpenedId={lastOpenedId}
                shownOnDay={shownOnDay}
              />
            )}
          </div>
        </div>
      </div>
      {confirming && (
        <BatchConfirmPanel
          item={item}
          stations={stations}
          station={station}
          onStation={setStation}
          stays={stays}
          daypart={daypart}
          scope={`${dayText} · ${weekText}`}
          chosen={chosen}
          fits={fits}
          notAdded={notAdded}
          otherPending={otherPending}
          placement={placement}
          onPlacement={setPlacement}
          saving={saving}
          error={saveError}
          onClose={() => setConfirming(false)}
          onDiscard={() => { setSelected(new Set()); setConfirming(false); }}
          onSave={saveBatch}
        />
      )}
      {result && savedWith && (
        <BatchResultPanel
          productName={item.name}
          daypart={savedWith.daypart}
          scope={`${dayText} · ${weekText}`}
          result={result}
          retrying={saving}
          onRetrySave={retrySave}
          onClose={closeResult}
        />
      )}
    </div>
  );
}
