import React, { useMemo, useState } from 'react';
import { X, ChevronDown, ChevronRight, Filter, Layers, RefreshCw, Package, Wifi, BatteryFull, Ruler } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Device, FilterConfig, FilterType } from '../types';
import {
  FIXED_OPTIONS, NO_GROUP, RetailFilterType, RetailLabelFacts, SIZE_LABELS, retailLabelValues,
} from '../lib/retailLabelFilter';

// Filters panel for Retail Labels: same pattern as the Products panel (FilterSidebar)

interface RetailLabelFiltersProps {
  isOpen: boolean;
  onClose: () => void;
  activeFilters: FilterConfig[];
  onFiltersChange: (filters: FilterConfig[]) => void;
  labels: Device[];
  facts: Map<string, RetailLabelFacts>;
  groups: { id: string; name: string }[];
  filteredCount: number;
}

interface Option { value: string; label: string; count: number }

const SECTIONS: { type: RetailFilterType; title: string; icon: React.ElementType; open: boolean; plural: string }[] = [
  { type: 'group', title: 'Group', icon: Layers, open: true, plural: 'groups' },
  { type: 'sync', title: 'Sync status', icon: RefreshCw, open: true, plural: 'sync states' },
  { type: 'product', title: 'Product', icon: Package, open: true, plural: 'product choices' },
  { type: 'connection', title: 'Connection', icon: Wifi, open: false, plural: 'connections' },
  { type: 'battery', title: 'Battery', icon: BatteryFull, open: false, plural: 'battery states' },
  { type: 'label_size', title: 'Label size', icon: Ruler, open: false, plural: 'sizes' },
];

export function RetailLabelFilters({
  isOpen, onClose, activeFilters, onFiltersChange, labels, facts, groups, filteredCount,
}: RetailLabelFiltersProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    () => Object.fromEntries(SECTIONS.map(s => [s.type, s.open])));
  const [groupSearch, setGroupSearch] = useState('');

  // Choices with counts, built from the labels (groups and sizes come from the data)
  const options = useMemo(() => {
    const counts = new Map<string, number>();
    for (const label of labels) {
      const values = retailLabelValues(label, facts.get(label.id) ?? { groupIds: [] });
      for (const [type, vs] of Object.entries(values)) {
        for (const v of vs) counts.set(`${type}|${v}`, (counts.get(`${type}|${v}`) ?? 0) + 1);
      }
    }
    const count = (type: RetailFilterType, value: string) => counts.get(`${type}|${value}`) ?? 0;
    const out = {} as Record<RetailFilterType, Option[]>;
    const groupNames = new Map(groups.map(g => [g.id, g.name]));
    const usedGroups = [...new Set(labels.flatMap(l => facts.get(l.id)?.groupIds ?? []))]
      .filter(id => groupNames.has(id))
      .sort((a, b) => groupNames.get(a)!.localeCompare(groupNames.get(b)!));
    out.group = [
      ...usedGroups.map(id => ({ value: id, label: groupNames.get(id)!, count: count('group', id) })),
      ...(count('group', NO_GROUP) ? [{ value: NO_GROUP, label: 'No group', count: count('group', NO_GROUP) }] : []),
    ];
    const sizes = [...new Set(labels.map(l => l.labelSize))].sort((a, b) => parseInt(a) - parseInt(b));
    out.label_size = sizes.map(s => ({ value: s, label: SIZE_LABELS[s], count: count('label_size', s) }));
    for (const type of ['sync', 'product', 'connection', 'battery'] as const) {
      out[type] = FIXED_OPTIONS[type]!.map(o => ({ ...o, count: count(type, o.value) }));
    }
    return out;
  }, [labels, facts, groups]);

  const picked = (type: RetailFilterType) => activeFilters.find(f => f.type === type)?.selectedValues ?? [];

  const setValues = (type: RetailFilterType, values: string[]) => {
    const existing = activeFilters.find(f => f.type === type);
    if (values.length === 0) { onFiltersChange(activeFilters.filter(f => f.type !== type)); return; }
    const updated: FilterConfig = { id: existing?.id ?? `filter-${type}-${Date.now()}`, type: type as FilterType, selectedValues: values };
    onFiltersChange(existing ? activeFilters.map(f => f.type === type ? updated : f) : [...activeFilters, updated]);
  };
  const toggle = (type: RetailFilterType, value: string, on: boolean) => {
    const now = picked(type);
    setValues(type, on ? [...now, value] : now.filter(v => v !== value));
  };

  const chipLabel = (f: FilterConfig): string => {
    const section = SECTIONS.find(s => s.type === f.type);
    const opts = options[f.type as RetailFilterType] ?? [];
    const name = (v: string) => opts.find(o => o.value === v)?.label ?? v;
    if (f.selectedValues.length === 1) return name(f.selectedValues[0]);
    if (f.type === 'group' || f.type === 'label_size') return `${f.selectedValues.length} ${section?.plural ?? ''}`;
    return f.selectedValues.map(name).join(' or ');
  };

  const activeCount = activeFilters.length;
  const total = labels.length;

  return (
    <>
      {isOpen && <div className="fixed inset-0 bg-black/40 z-40 md:hidden" onClick={onClose} />}

      <div
        className={`
          fixed md:relative top-app bottom-0 md:top-0 md:bottom-auto left-0 md:h-auto z-50 md:z-0
          bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-700
          transition-all duration-300 ease-in-out
          ${isOpen ? 'w-full sm:w-80 md:w-72 lg:w-80' : 'w-0 md:w-0'}
          overflow-hidden flex-shrink-0
        `}
      >
        <div className="w-full sm:w-80 md:w-72 lg:w-80 h-full flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-4 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-600 dark:text-gray-300" />
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">Filters</h3>
              {activeCount > 0 && (
                <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-xs font-medium text-white rounded-full bg-brand-action">
                  {activeCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {activeCount > 0 && (
                <button
                  onClick={() => onFiltersChange([])}
                  className="text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 underline"
                >
                  Clear all
                </button>
              )}
              <Button variant="ghost" size="icon" onClick={onClose} className="h-8 w-8 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Results count */}
          <div className="px-4 py-2.5 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gray-500 dark:text-gray-400">Showing</span>
              <span className="font-medium text-gray-700 dark:text-gray-300">
                {filteredCount} of {total} {total === 1 ? 'label' : 'labels'}
              </span>
            </div>
            {filteredCount < total && (
              <div className="mt-1.5 h-1 w-full rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-500 transition-all duration-300"
                  style={{ width: `${total > 0 ? (filteredCount / total) * 100 : 0}%` }}
                />
              </div>
            )}
          </div>

          {/* Active filter chips */}
          {activeCount > 0 && (
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
              <div className="flex flex-wrap gap-1.5">
                {activeFilters.map(f => (
                  <span
                    key={f.id}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                  >
                    {chipLabel(f)}
                    <button onClick={() => setValues(f.type as RetailFilterType, [])} className="ml-0.5 hover:text-sky-900 dark:hover:text-sky-100">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Sections */}
          <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1">
            {SECTIONS.map(section => {
              const all = options[section.type];
              if (all.length === 0) return null;
              const long = all.length > 8;
              const shown = section.type === 'group' && groupSearch.trim()
                ? all.filter(o => o.label.toLowerCase().includes(groupSearch.trim().toLowerCase()))
                : all;
              const sel = picked(section.type);
              const Icon = section.icon;
              return (
                <div key={section.type} className="border-b border-gray-100 dark:border-gray-800">
                  <button
                    onClick={() => setExpanded(e => ({ ...e, [section.type]: !e[section.type] }))}
                    className="w-full flex items-center justify-between py-3 px-1 text-left group"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">{section.title}</span>
                      {sel.length > 0 && <span className="w-2 h-2 rounded-full bg-sky-500" />}
                    </div>
                    {expanded[section.type]
                      ? <ChevronDown className="h-4 w-4 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 transition-colors" />
                      : <ChevronRight className="h-4 w-4 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 transition-colors" />}
                  </button>
                  {expanded[section.type] && (
                    <div className="pb-3 px-1 space-y-1">
                      {long && section.type === 'group' && (
                        <>
                          <Input
                            value={groupSearch}
                            onChange={e => setGroupSearch(e.target.value)}
                            placeholder="Search groups..."
                            className="text-sm mb-1"
                          />
                          <button
                            onClick={() => setValues('group', all.map(o => o.value))}
                            className="tap text-xs text-sky-700 dark:text-sky-400 hover:underline px-2"
                          >
                            Select all
                          </button>
                        </>
                      )}
                      <div className={long ? 'max-h-48 overflow-y-auto space-y-1' : 'space-y-1'}>
                        {shown.map(o => (
                          <label
                            key={o.value}
                            className="min-h-12 flex items-center gap-2.5 py-1.5 px-2 rounded hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={sel.includes(o.value)}
                              onChange={e => toggle(section.type, o.value, e.target.checked)}
                              className="rounded border-gray-300 dark:border-gray-600 text-sky-600 focus:ring-sky-600 h-3.5 w-3.5"
                            />
                            <span className={`flex-1 text-sm truncate ${o.value === NO_GROUP ? 'text-gray-500 dark:text-gray-400' : 'text-gray-700 dark:text-gray-300'}`}>{o.label}</span>
                            <span className="text-xs tabular-nums text-gray-400 dark:text-gray-500">{o.count}</span>
                          </label>
                        ))}
                        {shown.length === 0 && <p className="text-xs text-gray-400 py-2 px-2">No groups found</p>}
                      </div>
                      {sel.length > 0 && (
                        <button
                          onClick={() => setValues(section.type, [])}
                          className="text-xs text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 mt-1 px-2"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Under md: a sticky button back to the list */}
          {isOpen && (
            <div className="md:hidden p-4 border-t border-gray-200 dark:border-gray-700 safe-area-bottom flex-shrink-0">
              <Button className="w-full h-12" onClick={onClose}>
                Show results
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
