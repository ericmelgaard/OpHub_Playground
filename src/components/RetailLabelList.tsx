import { useMemo } from 'react';
import { Device, LabelSize } from '../types';
import { Badge } from '@/components/ui/badge';
import { Tag, Wifi, WifiOff, Package } from 'lucide-react';
import { SyncStatus } from './SyncStatus';
import { deviceName } from '../lib/deviceName';
import { batteryOf } from '../lib/battery';

// Retail labels: each label and the product it shows. No pages, dayparts or weeks; a label that
// needs scheduling is a Smart Label (the label's type). How many products a label holds comes from
// its label template in AIMS, which isn't connected yet, so for now labels have no products.

interface RetailLabelListProps {
  loading: boolean;
  error: string | null;
  labels: Device[];
  searchValue: string;
}

const labelSizeLabels: Record<LabelSize, string> = {
  '2-inch': '2"', '3-inch': '3"', '4-inch': '4"', '7-inch': '7"', '11-inch': '11"',
};

// One shared column template for the header and rows
const COLUMNS = 'lg:grid-cols-[2fr_2fr_200px_2fr]';

const getWifiColor = (strength: number) => {
  if (strength >= 3) return 'text-emerald-500';
  if (strength > 0) return 'text-amber-500';
  return 'text-red-500';
};

function matches(label: Device, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return deviceName(label).toLowerCase().includes(q)
    || label.name.toLowerCase().includes(q)
    || label.location.toLowerCase().includes(q)
    || label.assignedItems.some(i => i.name.toLowerCase().includes(q));
}

export function RetailLabelList({ loading, error, labels, searchValue }: RetailLabelListProps) {
  const shown = useMemo(
    () => labels.filter(l => matches(l, searchValue)).sort((a, b) => deviceName(a).localeCompare(deviceName(b))),
    [labels, searchValue],
  );

  if (loading) {
    return <p className="text-sm text-gray-500 dark:text-gray-400 py-10 text-center">Loading labels…</p>;
  }
  if (error) {
    return <p className="text-sm text-red-600 dark:text-red-400 py-10 text-center">{error}</p>;
  }

  return (
    <div className="space-y-3" data-guide="retail-labels">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {shown.length === labels.length ? `${labels.length} labels` : `Showing ${shown.length} of ${labels.length} labels`}
      </p>

      {shown.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-10 text-center">
          {labels.length === 0 ? 'No retail labels at this location.' : 'No labels match your search.'}
        </p>
      ) : (
        <div>
          <div className={`hidden lg:grid ${COLUMNS} gap-3 px-4 pb-2 mb-2 border-b border-gray-200 dark:border-gray-700 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400`}>
            <span>Label</span>
            <span>Location</span>
            <span>Status</span>
            <span>Product</span>
          </div>
          <div className="space-y-1">
            {shown.map(label => <RetailLabelRow key={label.id} label={label} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function RetailLabelRow({ label }: { label: Device }) {
  const battery = batteryOf(label);
  const BattIcon = battery.icon;
  const product = label.assignedItems[0];
  const more = label.assignedItems.length - 1;

  return (
    <div
      data-label-id={label.id}
      className={`grid grid-cols-1 ${COLUMNS} gap-3 items-center px-4 py-3 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700/50 rounded-lg`}
    >
      {/* Label name + size */}
      <div className="flex items-center gap-3 min-w-0">
        <Tag className="h-4 w-4 text-gray-400 flex-shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-900 dark:text-white truncate" title={label.name}>{deviceName(label)}</span>
            <Badge variant="outline" className="text-[10px] py-0 px-1.5 flex-shrink-0">{labelSizeLabels[label.labelSize]}</Badge>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate lg:hidden">{label.location}</p>
          <div className="mt-1 lg:hidden"><SyncStatus deviceId={label.id} compact /></div>
        </div>
      </div>

      {/* Location (desktop) */}
      <span className="hidden lg:block text-sm text-gray-600 dark:text-gray-400 truncate">{label.location}</span>

      {/* Status */}
      <div className="hidden lg:flex flex-col items-start gap-1">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {label.status.wifiStrength > 0 ? (
              <Wifi className={`h-3.5 w-3.5 ${getWifiColor(label.status.wifiStrength)}`} />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-red-500" />
            )}
            <span className="text-xs text-gray-500">{label.status.wifiStrength > 0 ? 'Online' : 'Offline'}</span>
          </div>
          <div className="flex items-center gap-1">
            <BattIcon className={`h-3.5 w-3.5 ${battery.color}`} />
            <span className="text-xs text-gray-500">{battery.label}</span>
          </div>
        </div>
        <SyncStatus deviceId={label.id} compact />
      </div>

      {/* Product */}
      <div className="min-w-0">
        {product ? (
          <div className="flex items-center gap-2 text-sm min-w-0">
            <Package className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
            <span className="text-gray-900 dark:text-gray-100 truncate">{product.name}</span>
            <span className="text-xs text-gray-400 flex-shrink-0">${parseFloat(product.price).toFixed(2)}</span>
            {more > 0 && <span className="text-xs text-gray-400 flex-shrink-0">+{more}</span>}
          </div>
        ) : (
          <span className="text-sm text-gray-400 dark:text-gray-500">No product</span>
        )}
      </div>
    </div>
  );
}
