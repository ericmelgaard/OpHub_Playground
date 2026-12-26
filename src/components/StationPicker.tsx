import { useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { StationOption } from '../lib/stations';
import { STATION } from '../lib/fieldNames';

interface StationListProps {
  options: StationOption[];
  selected: Set<string>;
  onPick: (key: string) => void;
  countLabel: string;
  // Single-select "All stations" row
  allRow?: { label: string; selected: boolean; count?: number; onPick: () => void };
}

// Searchable station list with item counts, sized for touch
function StationList({ options, selected, onPick, countLabel, allRow }: StationListProps) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(o => o.name.toLowerCase().includes(q)) : options;
  }, [options, query]);

  return (
    <>
      <div className="relative p-2 border-b border-gray-200 dark:border-gray-700">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={`Search ${STATION.many}...`}
          aria-label={`Search ${STATION.many}`}
          className="pl-8 h-12"
        />
      </div>
      <div role="listbox" className="max-h-72 overflow-y-auto scrollbar-thin p-1">
        {allRow && !query && (
          <StationRow
            label={allRow.label}
            count={allRow.count}
            selected={allRow.selected}
            onClick={allRow.onPick}
          />
        )}
        {shown.map(o => (
          <StationRow
            key={o.key}
            label={o.name}
            count={o.count}
            selected={selected.has(o.key)}
            onClick={() => onPick(o.key)}
          />
        ))}
        {shown.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
            {query ? `No ${STATION.many} match` : `No ${STATION.many} have items here`}
          </p>
        )}
      </div>
      <p className="px-3 py-1.5 border-t border-gray-200 dark:border-gray-700 text-[11px] text-gray-500 dark:text-gray-400">
        {countLabel}
      </p>
    </>
  );
}

function StationRow({ label, count, selected, onClick }: {
  label: string; count?: number; selected: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-md text-left text-sm transition-colors ${
        selected
          ? 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300'
          : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
      }`}
    >
      <Check className={`h-4 w-4 flex-shrink-0 ${selected ? 'opacity-100' : 'opacity-0'}`} />
      <span className="flex-1 min-w-0 truncate">{label}</span>
      {count !== undefined && (
        <span className="text-xs tabular-nums text-gray-400 dark:text-gray-500 flex-shrink-0">{count}</span>
      )}
    </button>
  );
}

interface StationFilterProps {
  options: StationOption[];
  value: string | null;          // station key, or null for all
  onChange: (key: string | null) => void;
  totalCount: number;
  triggerClassName: string;
}

// Narrows Available Items to one station
export function StationFilter({ options, value, onChange, totalCount, triggerClassName }: StationFilterProps) {
  const [open, setOpen] = useState(false);
  const current = value ? options.find(o => o.key === value) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={current?.name}
          className={`${triggerClassName} inline-flex items-center gap-1 max-w-[11rem]`}
        >
          <span className="truncate">{current ? current.name : `${STATION.title}: All`}</span>
          <ChevronDown className="h-3 w-3 flex-shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <StationList
          options={options}
          selected={new Set(value ? [value] : [])}
          onPick={key => { onChange(key); setOpen(false); }}
          countLabel="Items available for this day and daypart"
          allRow={{ label: `All ${STATION.many}`, selected: !value, count: totalCount, onPick: () => { onChange(null); setOpen(false); } }}
        />
      </PopoverContent>
    </Popover>
  );
}

export interface DaypartOption {
  // '' = all dayparts
  value: string;
  label: string;
  count: number;
}

// Which daypart's products Available Items lists. Starts on the page's daypart; another one
// (the source's "Brunch" while working on Lunch) is a deliberate choice
export function DaypartFilter({ options, value, pageDaypart, pageLabel, note, onChange, triggerClassName }: {
  options: DaypartOption[];
  // The daypart listed; null = none picked yet
  value: string | null;
  pageDaypart: string;
  // Shown for the page's own choice instead of its daypart (All pages: "Dayparts on this label")
  pageLabel?: string;
  // Footer line under the choices
  note?: string;
  onChange: (value: string) => void;
  triggerClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find(o => o.value === value);
  const label = value === null ? 'Pick a daypart'
    : value === pageDaypart ? (pageLabel ?? pageDaypart)
    : `From ${current?.value ?? value}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          data-guide="add-daypart"
          type="button"
          title="Products offered in this daypart"
          className={`${triggerClassName} inline-flex items-center gap-1 max-w-[11rem]`}
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="h-3 w-3 flex-shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <div role="listbox" className="max-h-72 overflow-y-auto scrollbar-thin p-1">
          {options.map(o => (
            <StationRow
              key={o.value || 'all'}
              label={o.value === pageDaypart && !pageLabel ? `${o.label} (this page)` : o.label}
              count={o.count}
              selected={o.value === value}
              onClick={() => { onChange(o.value); setOpen(false); }}
            />
          ))}
        </div>
        <p className="px-3 py-1.5 border-t border-gray-200 dark:border-gray-700 text-[11px] text-gray-500 dark:text-gray-400">
          {note ?? 'Items added from another daypart follow its days'}
        </p>
      </PopoverContent>
    </Popover>
  );
}
