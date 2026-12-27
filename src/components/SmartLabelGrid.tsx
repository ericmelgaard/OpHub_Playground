import { useMemo, type ReactNode } from 'react';
import type { SubstituteOf } from '../lib/substitutions';
import { Device, DeviceWeekSchedule, LabelSize, MenuItem } from '../types';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Wifi, WifiOff } from 'lucide-react';
import { ReviewedTag } from './ReviewedTag';
import { ToChooseTag } from './AutoFillStation';
import { toChooseCount } from '../lib/autoFill';
import { filterLabels } from '../lib/labelFilter';
import { SyncStatus, PendingPill } from './SyncStatus';
import { getDeviceGaps, ShownOnDay, SlotGap, WEEK_DAYS } from '../lib/scheduleCoverage';
import { DAY_ABBR } from '../lib/availability';
import { daypartColor } from '../lib/daypartColors';
import { labelName } from '../lib/labelDisplay';
import { deviceName, hasOwnName } from '../lib/deviceName';
import { useOpenDays } from '../lib/siteSettings';
import { batteryOf } from '../lib/battery';
import { isPageLive, PageSummary, summarizePages } from '../lib/labelSummary';

interface SmartLabelGridProps {
  loading: boolean;
  error: string | null;
  devices: Device[];
  onDeviceSelect: (device: Device, daypart: string) => void;
  searchValue: string;
  // A daypart picked outside the grid (the label picker): its row is filled and a card tap opens
  // it. Smart Labels' grid has none: a tap opens the live daypart (today) or the first.
  selectedDaypart?: string;
  selectedPlacements: string[];
  // The week's schedules; each card summarizes every daypart from them for the picked day
  weekSchedules?: DeviceWeekSchedule[];
  // Flag the day/daypart slots that have nothing scheduled that week (Schedule open)
  showGaps?: boolean;
  // The picked day (or Every day)
  selectedDay?: number | 'every-day';
  // The week shown holds today, so the daypart on now is marked Live
  isThisWeek?: boolean;
  // Whether an item shows on a day (the label page's rule), so Off items don't fill a slot
  shownOnDay?: ShownOnDay;
  // The product behind a scheduled item (by MRN), for the name the label shows
  productOf?: (mrn: string) => MenuItem | undefined;
  substituteOf?: SubstituteOf;
  // Labels opened this session (for the selected week, day and daypart)
  reviewedIds?: Set<string>;
  // The label you last opened, so you can find your place on return
  lastOpenedId?: string | null;
}

const labelSizeLabels: Record<LabelSize, string> = {
  '2-inch': '2"', '3-inch': '3"', '4-inch': '4"', '7-inch': '7"', '11-inch': '11"',
};

const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const getWifiColor = (strength: number) => {
  if (strength >= 3) return 'text-emerald-500 dark:text-emerald-400';
  if (strength > 0) return 'text-amber-500 dark:text-amber-400';
  return 'text-red-500 dark:text-red-400';
};

export function SmartLabelGrid({
  loading,
  error,
  devices,
  onDeviceSelect,
  searchValue,
  selectedDaypart,
  selectedPlacements,
  weekSchedules,
  showGaps = false,
  selectedDay = new Date().getDay(),
  isThisWeek = true,
  reviewedIds,
  lastOpenedId,
  shownOnDay,
  productOf,
  substituteOf,
}: SmartLabelGridProps) {
  const openDays = useOpenDays();
  const filteredDevices = useMemo(
    () => filterLabels(devices, searchValue, selectedPlacements),
    [devices, searchValue, selectedPlacements],
  );

  const scheduleByDevice = useMemo(
    () => (weekSchedules ? new Map(weekSchedules.map(s => [s.deviceId, s])) : null),
    [weekSchedules],
  );

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-500 mx-auto"></div>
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
        <AlertTriangle className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto" />
        <p className="mt-4 text-gray-600 dark:text-gray-400">
          {searchValue || selectedPlacements.length > 0 ? 'No labels match your filters' : 'No labels available'}
        </p>
      </div>
    );
  }

  // Live only means something on today, in the week that holds today
  const showLive = isThisWeek && selectedDay === new Date().getDay();

  return (
    <div className="space-y-4">
      {/* Label grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start">
        {filteredDevices.map(device => {
          const schedule = scheduleByDevice?.get(device.id);
          return (
            <LabelCard
              key={device.id}
              device={device}
              daypart={selectedDaypart}
              onOpen={daypart => onDeviceSelect(device, daypart)}
              highlight={searchValue.trim() !== ''}
              summaries={summarizePages(device, schedule, selectedDay, openDays, shownOnDay, productOf, substituteOf)}
              day={selectedDay}
              showLive={showLive}
              gaps={showGaps && scheduleByDevice ? getDeviceGaps(device, schedule, openDays, shownOnDay) : undefined}
              openDayCount={openDays.length}
              reviewed={reviewedIds?.has(device.id) ?? false}
              toChoose={toChooseCount(schedule, selectedDay)}
              lastOpened={device.id === lastOpenedId}
            />
          );
        })}
      </div>
    </div>
  );
}

interface LabelCardProps {
  device: Device;
  daypart?: string;
  onOpen: (daypart: string) => void;
  highlight: boolean;
  summaries: PageSummary[];
  day: number | 'every-day';
  showLive: boolean;
  gaps?: SlotGap[];
  // How many days the site is open, so a gap on all of them reads "every day"
  openDayCount?: number;
  reviewed: boolean;
  toChoose: number;
  lastOpened: boolean;
}

function LabelCard({ device, daypart, onOpen, highlight, summaries, day, showLive, gaps, openDayCount = WEEK_DAYS.length, reviewed, toChoose, lastOpened }: LabelCardProps) {
  const battery = batteryOf(device);
  const BatteryIcon = battery.icon;
  // A card tap opens the picked daypart; with none, the one on now (today), else the first page
  const openPicked = () => {
    const page = device.pages.find(p => p.daypart === daypart)
      ?? (showLive ? device.pages.find(p => isPageLive(p)) : undefined)
      ?? device.pages[0];
    if (page) onOpen(page.daypart);
  };

  return (
    <div
      onClick={openPicked}
      data-label-id={device.id}
      className={`group bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-md transition-all duration-200 cursor-pointer overflow-hidden ${
        lastOpened ? 'ring-2 ring-sky-400 dark:ring-sky-500' : highlight ? 'ring-1 ring-sky-200 dark:ring-sky-800' : ''
      }`}
    >
      {/* Header strip */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2 min-w-0">
          {hasOwnName(device) ? (
            <span className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate" title={device.name}>{deviceName(device)}</span>
          ) : (
            <span className="text-xs font-mono font-medium text-gray-700 dark:text-gray-300 truncate">{device.name}</span>
          )}
          <Badge variant="outline" className="text-[10px] py-0 px-1.5 flex-shrink-0">{labelSizeLabels[device.labelSize]}</Badge>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {device.status.wifiStrength > 0 ? (
            <Wifi className={`h-3.5 w-3.5 ${getWifiColor(device.status.wifiStrength)}`} />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-red-500" />
          )}
          <span title={`Battery ${battery.label.toLowerCase()}`}><BatteryIcon className={`h-3.5 w-3.5 ${battery.color}`} /></span>
        </div>
      </div>

      {/* Every daypart on the label: what it shows on the picked day */}
      {summaries.length === 0 ? (
        <p className="px-3 py-3 text-xs text-gray-500 dark:text-gray-400">No pages</p>
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-gray-700" data-guide="label-card-dayparts">
          {summaries.map(s => (
            <DaypartRow
              key={s.page.id}
              summary={s}
              day={day}
              picked={s.page.daypart === daypart && summaries.length > 1}
              live={showLive && isPageLive(s.page)}
              onOpen={() => onOpen(s.page.daypart)}
            />
          ))}
        </div>
      )}

      {/* Footer */}
      <div className="px-3 py-2 space-y-1.5 border-t border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <p className="flex-1 min-w-0 text-xs text-gray-500 dark:text-gray-400 truncate">{device.location}</p>
          <ToChooseTag count={toChoose} />
          {reviewed && <ReviewedTag />}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <SyncStatus deviceId={device.id} size="md" showActions compact />
          <PendingPill deviceId={device.id} size="md" />
        </div>
      </div>

      {gaps && gaps.length > 0 && <GapNotice gaps={gaps} openDayCount={openDayCount} />}
    </div>
  );
}

// One page of the label: daypart, hours, how full it is that day, and its first items
function DaypartRow({ summary, day, picked, live, onOpen }: {
  summary: PageSummary;
  day: number | 'every-day';
  picked: boolean;
  live: boolean;
  onOpen: () => void;
}) {
  const { page, items, shown, capacity, closed } = summary;
  const c = daypartColor(page.daypart);
  const isEmpty = items.length === 0;
  const names = items.map(i => (i.item ? labelName(i.item) : i.name));
  const dayName = day === 'every-day' ? 'every day' : DAY_LONG[day];

  let detail: ReactNode;
  if (!isEmpty) {
    const first = names.slice(0, 2).join(', ');
    // The line shows the first two; screen readers get every name
    detail = (
      <>
        <span aria-hidden="true" className="text-gray-600 dark:text-gray-400">{first}{names.length > 2 ? ` +${names.length - 2}` : ''}</span>
        <span className="sr-only">{names.join(', ')}</span>
      </>
    );
  } else if (closed) {
    detail = <span className="text-gray-500 dark:text-gray-400">Closed {dayName}</span>;
  } else {
    detail = <span className="text-amber-700 dark:text-amber-400">No items {dayName}</span>;
  }

  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); onOpen(); }}
      title={isEmpty ? undefined : names.join(', ')}
      className={`w-full flex items-stretch gap-2.5 px-3 py-2 text-left transition-colors ${
        picked ? 'bg-sky-50 dark:bg-sky-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
      }`}
    >
      {/* Always the daypart color; the text says when it's empty */}
      <span className={`w-1 rounded-full flex-shrink-0 ${c.solid}`} />
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">{page.daypart}</span>
          {live ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300 flex-shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />Live
            </span>
          ) : page.schedule && (
            <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
              {page.schedule.startTime}–{page.schedule.endTime}
            </span>
          )}
          <span className={`ml-auto text-xs whitespace-nowrap flex-shrink-0 ${
            isEmpty && !closed ? 'text-amber-700 dark:text-amber-400' : 'text-gray-500 dark:text-gray-400'
          }`}>
            {shown} of {capacity}
          </span>
        </span>
        <span className="block text-xs truncate">{detail}</span>
      </span>
    </button>
  );
}

// "Breakfast every day · Dinner Thu, Sun"
function describeGaps(gaps: SlotGap[], openDayCount: number): string {
  const daysByDaypart = new Map<string, number[]>();
  for (const g of gaps) daysByDaypart.set(g.daypart, [...(daysByDaypart.get(g.daypart) ?? []), g.dayOfWeek]);
  return [...daysByDaypart]
    .map(([daypart, days]) =>
      `${daypart} ${days.length === openDayCount ? 'every day' : days.map(d => DAY_ABBR[d]).join(', ')}`)
    .join(' · ');
}

function GapNotice({ gaps, openDayCount }: { gaps: SlotGap[]; openDayCount: number }) {
  const detail = describeGaps(gaps, openDayCount);
  return (
    <div
      title={`Nothing scheduled: ${detail}`}
      className="flex items-center gap-1.5 px-3 py-1.5 border-t border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-700 dark:text-amber-300"
    >
      <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
      <span className="font-semibold whitespace-nowrap">{gaps.length} {gaps.length === 1 ? 'gap' : 'gaps'}</span>
      <span className="truncate text-amber-600 dark:text-amber-400">{detail}</span>
    </div>
  );
}
