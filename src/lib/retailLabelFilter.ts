import { Device, FilterConfig, LabelSize } from '../types';
import { LabelSyncState } from './labelSync';
import { batteryState } from './battery';
import { deviceName } from './deviceName';

// Retail Labels filters. Each filter is a plain list of picked values per dimension, so the same
// choices can go to a server query later when a view needs paging (company scope): today a store's
// labels are all loaded and filtered here.

export type RetailFilterType = 'group' | 'sync' | 'product' | 'connection' | 'battery' | 'label_size';

export const RETAIL_FILTER_TYPES: RetailFilterType[] = ['group', 'sync', 'product', 'connection', 'battery', 'label_size'];

// Groups have ids; a label in no group matches this value
export const NO_GROUP = '__no-group';

// What's known about a label beyond the device itself
export interface RetailLabelFacts {
  groupIds: string[];
  sync?: LabelSyncState;
}

export const SIZE_LABELS: Record<LabelSize, string> = {
  '2-inch': '2"', '3-inch': '3"', '4-inch': '4"', '7-inch': '7"', '11-inch': '11"',
};

// Fixed choices (groups and sizes come from the data)
export const FIXED_OPTIONS: Partial<Record<RetailFilterType, { value: string; label: string }[]>> = {
  sync: [
    { value: 'synced', label: 'Synced' },
    { value: 'syncing', label: 'Syncing' },
    { value: 'failed', label: 'Sync failed' },
  ],
  product: [
    { value: 'has', label: 'Has a product' },
    { value: 'none', label: 'No product' },
  ],
  connection: [
    { value: 'online', label: 'Online' },
    { value: 'offline', label: 'Offline' },
  ],
  battery: [
    { value: 'good', label: 'Good' },
    { value: 'weak', label: 'Weak' },
    { value: 'dead', label: 'Dead' },
  ],
};

// The values a label has for each filter
export function retailLabelValues(label: Device, facts: RetailLabelFacts): Record<RetailFilterType, string[]> {
  return {
    group: facts.groupIds.length ? facts.groupIds : [NO_GROUP],
    sync: facts.sync ? [facts.sync] : [],
    product: [label.assignedItems.length ? 'has' : 'none'],
    connection: [label.status.wifiStrength > 0 ? 'online' : 'offline'],
    battery: [batteryState(label)],
    label_size: [label.labelSize],
  };
}

const isRetailFilter = (f: FilterConfig): f is FilterConfig & { type: RetailFilterType } =>
  (RETAIL_FILTER_TYPES as string[]).includes(f.type);

// Every active filter must match (within one filter, any picked value matches)
export function matchesRetailFilters(label: Device, facts: RetailLabelFacts, filters: FilterConfig[]): boolean {
  const values = retailLabelValues(label, facts);
  return filters.filter(isRetailFilter).every(f =>
    f.selectedValues.length === 0 || f.selectedValues.some(v => values[f.type].includes(v)));
}

// Free text: label name, device ID, location or product name
export function matchesRetailSearch(label: Device, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return deviceName(label).toLowerCase().includes(q)
    || label.name.toLowerCase().includes(q)
    || label.location.toLowerCase().includes(q)
    || label.assignedItems.some(i => i.name.toLowerCase().includes(q));
}
