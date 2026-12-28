import { AlertTriangle, Calendar } from 'lucide-react';
import { DAY_ABBR, DAY_NAMES } from '../lib/availability';
import { WEEK_ORDER } from '../lib/weekSchedule';

// The two columns of a label's row that are about the daypart picked above the list

export type Day = number | 'every-day';

// closed: no items on a day the site is closed (Site settings → Business days); not a warning
export type DayState = 'default' | 'override' | 'missing' | 'closed';

export interface RowItem {
  key: string;
  name: string;
  price: string;
}

// What the picked daypart's page shows on the picked day. Null = the label has no such page.
export function PageItems({ daypart, day, page }: {
  daypart: string;
  day: Day;
  page: { items: RowItem[]; capacity: number; closed: boolean; image?: boolean } | null;
}) {
  const dayName = day === 'every-day' ? 'every day' : DAY_NAMES[day];
  if (!page) return <span className="text-sm text-gray-500 dark:text-gray-400">No {daypart} page</span>;
  const { items, capacity } = page;
  if (page.image) return <span className="text-sm text-gray-900 dark:text-gray-100">Image</span>;
  if (items.length === 0 && page.closed) return <span className="text-sm text-gray-500 dark:text-gray-400">Closed {dayName}</span>;
  if (items.length === 0) {
    return (
      <div className="flex items-center gap-1.5">
        <AlertTriangle className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
        <span className="text-sm text-amber-600 dark:text-amber-400">No items {dayName}</span>
      </div>
    );
  }
  const rest = items.slice(3).map(i => i.name).join(', ');
  return (
    <div className="space-y-0.5">
      {items.slice(0, 3).map(item => (
        <div key={item.key} className="flex items-center gap-2 text-sm">
          <span className="text-gray-900 dark:text-gray-100 truncate">{item.name}</span>
          <span className="text-xs text-gray-400 flex-shrink-0">${(parseFloat(item.price) || 0).toFixed(2)}</span>
        </div>
      ))}
      {(items.length > 3 || items.length > capacity) && (
        <span className="text-xs text-gray-400" title={rest || undefined}>
          {rest && <span className="sr-only">{rest}. </span>}
          {[items.length > 3 && `+${items.length - 3} more`, items.length > capacity && `${items.length - capacity} waiting`].filter(Boolean).join(' · ')}
        </span>
      )}
    </div>
  );
}

const dayStateStyles: Record<DayState, { className: string; title: string }> = {
  default: {
    className: 'bg-gray-100 dark:bg-gray-700/70 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600',
    title: 'Scheduled',
  },
  override: {
    className: 'bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border border-teal-300 dark:border-teal-700',
    title: 'Differs from Core Menu',
  },
  missing: {
    className: 'bg-transparent text-amber-600 dark:text-amber-400 border border-dashed border-amber-400 dark:border-amber-600',
    title: 'No items',
  },
  closed: {
    className: 'bg-transparent text-gray-400 dark:text-gray-500 border border-dashed border-gray-300 dark:border-gray-600',
    title: 'Closed',
  },
};

export function DayStrip({ dayStates, isFutureWeek, hasSchedule, selectedDay }: {
  dayStates: Map<number, DayState>;
  isFutureWeek: boolean;
  hasSchedule: boolean;
  selectedDay?: Day;
}) {
  const today = new Date().getDay();
  // The day being edited when one is picked; otherwise today, in the current week only
  const highlighted = selectedDay === 'every-day' ? null
    : selectedDay !== undefined ? selectedDay
    : isFutureWeek ? null : today;

  if (!isFutureWeek && !hasSchedule) {
    return (
      <div className="flex items-center gap-1">
        <Calendar className="h-3.5 w-3.5 text-gray-300 dark:text-gray-600 mr-1" />
        <span className="text-xs text-gray-400 dark:text-gray-500">No schedule</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-0.5">
      {WEEK_ORDER.map(dow => {
        const style = dayStateStyles[dayStates.get(dow) ?? 'missing'];
        return (
          <div
            key={dow}
            className={`
              w-6 h-6 rounded flex items-center justify-center text-[10px] font-semibold transition-colors
              ${dow === highlighted ? 'ring-2 ring-sky-400 ring-offset-1 ring-offset-white dark:ring-offset-gray-800' : ''}
              ${style.className}
            `}
            title={`${DAY_ABBR[dow]} - ${style.title}`}
          >
            {'SMTWTFS'[dow]}
          </div>
        );
      })}
    </div>
  );
}
