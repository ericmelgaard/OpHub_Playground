import { useMemo } from 'react';
import type { SubstituteOf } from '../lib/substitutions';
import { Device, LabelSize, DeviceWeekSchedule, MenuItem } from '../types';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Wifi, WifiOff, ChevronRight, Tag } from 'lucide-react';
import { SyncStatus, PendingPill } from './SyncStatus';
import { daypartColor } from '../lib/daypartColors';
import { filterLabels } from '../lib/labelFilter';
import { DayStrip, PageItems, type DayState } from './LabelRowCells';
import { ReviewedTag } from './ReviewedTag';
import { ToChooseTag } from './AutoFillStation';
import { toChooseCount } from '../lib/autoFill';
import { labelName, labelPrice } from '../lib/labelDisplay';
import { summarizePages } from '../lib/labelSummary';
import { deviceName } from '../lib/deviceName';
import { useOpenDays } from '../lib/siteSettings';
import { ShownOnDay } from '../lib/scheduleCoverage';
import { batteryOf } from '../lib/battery';

interface SmartLabelListProps {
  loading: boolean;
  error: string | null;
  devices: Device[];
  onDeviceSelect: (device: Device, daypart: string) => void;
  searchValue: string;
  selectedDaypart: string;
  selectedPlacements: string[];
  selectedWeekStart: string | null;
  weekSchedules: DeviceWeekSchedule[];
  // Whether an item shows on a day (the label page's rule), so Off items don't fill a day
  shownOnDay?: ShownOnDay;
  // When given, days whose items differ from the Core Menu are marked as overrides.
  defaultSchedules?: DeviceWeekSchedule[];
  // Day the schedule is editing; ringed in each row's week strip
  selectedDay?: number | 'every-day';
  // Labels opened this session (for the selected week, day and daypart)
  reviewedIds?: Set<string>;
  // The label you last opened, so you can find your place on return
  lastOpenedId?: string | null;
  // The product behind a scheduled item (by MRN), for the name the label shows
  productOf?: (mrn: string) => MenuItem | undefined;
  substituteOf?: SubstituteOf;
}

const labelSizeLabels: Record<LabelSize, string> = {
  '2-inch': '2"', '3-inch': '3"', '4-inch': '4"', '7-inch': '7"', '11-inch': '11"',
};



const getWifiColor = (strength: number) => {
  if (strength >= 3) return 'text-emerald-500';
  if (strength > 0) return 'text-amber-500';
  return 'text-red-500';
};

export function SmartLabelList({
  loading,
  error,
  devices,
  onDeviceSelect,
  searchValue,
  selectedDaypart,
  selectedPlacements,
  selectedWeekStart,
  weekSchedules,
  defaultSchedules,
  selectedDay,
  reviewedIds,
  lastOpenedId,
  shownOnDay,
  productOf,
  substituteOf,
}: SmartLabelListProps) {
  const filteredDevices = useMemo(
    () => filterLabels(devices, searchValue, selectedPlacements),
    [devices, searchValue, selectedPlacements],
  );

  const scheduleByDevice = useMemo(() => {
    const map = new Map<string, DeviceWeekSchedule>();
    weekSchedules.forEach(s => map.set(s.deviceId, s));
    return map;
  }, [weekSchedules]);

  const defaultByDevice = useMemo(() => {
    const map = new Map<string, DeviceWeekSchedule>();
    defaultSchedules?.forEach(s => map.set(s.deviceId, s));
    return map;
  }, [defaultSchedules]);

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-500 mx-auto" />
        <p className="mt-4 text-gray-600 dark:text-gray-400">Loading labels...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="h-12 w-12 text-red-500 mx-auto" />
        <p className="mt-4 text-red-600 dark:text-red-400">{error}</p>
      </div>
    );
  }

  if (filteredDevices.length === 0) {
    return (
      <div className="text-center py-12">
        <AlertTriangle className="h-12 w-12 text-gray-400 mx-auto" />
        <p className="mt-4 text-gray-600 dark:text-gray-400">
          {searchValue || selectedPlacements.length > 0 ? 'No labels match your filters' : 'No labels available'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {/* Header row */}
      <div className="hidden lg:grid grid-cols-[2fr_1fr_180px_2fr_200px_40px] gap-3 px-4 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider border-b border-gray-200 dark:border-gray-700">
        <span>Label</span>
        <span>Location</span>
        <span>Status</span>
        <span>{selectedDaypart} Items</span>
        <span>Week Schedule</span>
        <span />
      </div>

      {filteredDevices.map(device => (
        <LabelRow
          key={device.id}
          device={device}
          daypart={selectedDaypart}
          onClick={() => onDeviceSelect(device, selectedDaypart)}
          schedule={scheduleByDevice.get(device.id)}
          defaultSchedule={defaultSchedules ? defaultByDevice.get(device.id) : undefined}
          compareToDefault={!!defaultSchedules}
          selectedWeekStart={selectedWeekStart}
          selectedDay={selectedDay}
          reviewed={reviewedIds?.has(device.id) ?? false}
          lastOpened={device.id === lastOpenedId}
          shownOnDay={shownOnDay}
          productOf={productOf}
          substituteOf={substituteOf}
        />
      ))}
    </div>
  );
}

interface LabelRowProps {
  device: Device;
  daypart: string;
  onClick: () => void;
  schedule?: DeviceWeekSchedule;
  defaultSchedule?: DeviceWeekSchedule;
  compareToDefault: boolean;
  selectedWeekStart: string | null;
  selectedDay?: number | 'every-day';
  reviewed: boolean;
  lastOpened: boolean;
  shownOnDay?: ShownOnDay;
  productOf?: (mrn: string) => MenuItem | undefined;
  substituteOf?: SubstituteOf;
}

// The items that show on that page and day, as one comparable string
function mrnsFor(schedule: DeviceWeekSchedule | undefined, daypart: string, dow: number, shownOnDay?: ShownOnDay): string {
  return (schedule?.items ?? [])
    .filter(i => i.daypart === daypart && i.dayOfWeek === dow)
    .filter(i => !shownOnDay || shownOnDay(schedule!, daypart, i.menuItemMrn, dow))
    .map(i => i.menuItemMrn)
    .sort()
    .join(',');
}

function LabelRow({ device, daypart, onClick, schedule, defaultSchedule, compareToDefault, selectedWeekStart, selectedDay, reviewed, lastOpened, shownOnDay, productOf, substituteOf }: LabelRowProps) {
  const battery = batteryOf(device);
  const BattIcon = battery.icon;
  const dpColor = daypartColor(daypart).solid;
  const openDays = useOpenDays();
  // What the page shows on the picked day (or every day), from the week's schedule
  const day = selectedDay ?? new Date().getDay();
  const summary = useMemo(
    () => summarizePages(device, schedule, day, openDays, shownOnDay, productOf, substituteOf).find(s => s.page.daypart === daypart),
    [device, schedule, day, openDays, shownOnDay, productOf, substituteOf, daypart],
  );
  const toChoose = toChooseCount(schedule, day, daypart);

  const dayStates = useMemo(() => {
    const states = new Map<number, DayState>();
    for (let dow = 0; dow < 7; dow++) {
      const mrns = mrnsFor(schedule, daypart, dow, shownOnDay);
      if (!mrns) states.set(dow, openDays.includes(dow) ? 'missing' : 'closed');
      else if (compareToDefault && mrns !== mrnsFor(defaultSchedule, daypart, dow, shownOnDay)) states.set(dow, 'override');
      else states.set(dow, 'default');
    }
    return states;
  }, [schedule, defaultSchedule, compareToDefault, daypart, openDays, shownOnDay]);

  const isFutureWeek = selectedWeekStart !== null;

  return (
    <div
      onClick={onClick}
      data-label-id={device.id}
      className={`group grid grid-cols-1 lg:grid-cols-[2fr_1fr_180px_2fr_200px_40px] gap-3 items-center px-4 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/50 rounded-lg hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-sm transition-all cursor-pointer ${
        lastOpened ? 'ring-2 ring-sky-400 dark:ring-sky-500' : ''
      }`}
    >
      {/* Label name + size */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Always the daypart color; "No items assigned" says it's empty */}
        <div className={`w-1 h-8 rounded-full flex-shrink-0 ${dpColor}`} />
        <Tag className="h-4 w-4 text-gray-400 flex-shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-900 dark:text-white truncate">{deviceName(device)}</span>
            <Badge variant="outline" className="text-[10px] py-0 px-1.5 flex-shrink-0">{labelSizeLabels[device.labelSize]}</Badge>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate lg:hidden">{device.location}</p>
          {(reviewed || toChoose > 0) && <div className="mt-1 flex flex-wrap gap-1"><ToChooseTag count={toChoose} />{reviewed && <ReviewedTag />}</div>}
        </div>
      </div>

      {/* Location (desktop) */}
      <span className="hidden lg:block text-sm text-gray-600 dark:text-gray-400 truncate">{device.location}</span>

      {/* Status indicators */}
      <div className="hidden lg:flex flex-col items-start gap-1">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {device.status.wifiStrength > 0 ? (
              <Wifi className={`h-3.5 w-3.5 ${getWifiColor(device.status.wifiStrength)}`} />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-red-500" />
            )}
            <span className="text-xs text-gray-500">{device.status.wifiStrength > 0 ? 'Online' : 'Offline'}</span>
          </div>
          <div className="flex items-center gap-1">
            <BattIcon className={`h-3.5 w-3.5 ${battery.color}`} />
            <span className="text-xs text-gray-500">{battery.label}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <SyncStatus deviceId={device.id} compact />
          <PendingPill deviceId={device.id} />
        </div>
      </div>

      {/* Current daypart items */}
      <div className="min-w-0">
        <PageItems
          daypart={daypart}
          day={day}
          page={summary ? {
            items: summary.items.map(i => ({ key: i.mrn, name: i.item ? labelName(i.item) : i.name.trim(), price: i.item ? labelPrice(i.item) : i.price })),
            capacity: summary.capacity,
            closed: summary.closed,
          } : null}
        />
      </div>

      {/* Week schedule day strip */}
      <div className="hidden lg:block">
        {summary && (
          <DayStrip
            dayStates={dayStates}
            isFutureWeek={isFutureWeek}
            hasSchedule={!!schedule}
            selectedDay={selectedDay}
          />
        )}
      </div>

      {/* Chevron */}
      <div className="hidden lg:flex justify-end">
        <ChevronRight className="h-4 w-4 text-gray-300 dark:text-gray-600 group-hover:text-sky-500 transition-colors" />
      </div>
    </div>
  );
}
