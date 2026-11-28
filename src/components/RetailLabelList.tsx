import { useMemo } from 'react';
import { Device } from '../types';
import { Badge } from '@/components/ui/badge';
import { Tag, Wifi, WifiOff, Package, Layers } from 'lucide-react';
import { SyncStatus } from './SyncStatus';
import { deviceName } from '../lib/deviceName';
import { batteryOf } from '../lib/battery';
import { SIZE_LABELS } from '../lib/retailLabelFilter';

// Retail labels: each label and the product it shows. No pages, dayparts or weeks; a label that
// needs scheduling is a Smart Label (the label's type). How many products a label holds comes from
// its label template in AIMS, which isn't connected yet, so for now labels have no products.

interface RetailLabelListProps {
  loading: boolean;
  error: string | null;
  // Every retail label here, and the ones left after search and filters
  total: number;
  labels: Device[];
  // Group names for each label (groups are where a label is)
  groupNames: (label: Device) => string[];
  filtered: boolean;
}

// One shared column template for the header and rows
const COLUMNS = 'lg:grid-cols-[2fr_2fr_200px_2fr]';

const getWifiColor = (strength: number) => {
  if (strength >= 3) return 'text-emerald-500';
  if (strength > 0) return 'text-amber-500';
  return 'text-red-500';
};

export function RetailLabelList({ loading, error, total, labels, groupNames, filtered }: RetailLabelListProps) {
  const shown = useMemo(
    () => [...labels].sort((a, b) => deviceName(a).localeCompare(deviceName(b))),
    [labels],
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
        {shown.length === total ? `${total} ${total === 1 ? 'label' : 'labels'}` : `Showing ${shown.length} of ${total} labels`}
      </p>

      {shown.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-10 text-center">
          {total === 0 ? 'No retail labels at this location.' : filtered ? 'No labels match your search and filters.' : 'No labels match your search.'}
        </p>
      ) : (
        <div>
          <div className={`hidden lg:grid ${COLUMNS} gap-3 px-4 pb-2 mb-2 border-b border-gray-200 dark:border-gray-700 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400`}>
            <span>Label</span>
            <span>Group</span>
            <span>Status</span>
            <span>Product</span>
          </div>
          <div className="space-y-1">
            {shown.map(label => <RetailLabelRow key={label.id} label={label} groups={groupNames(label)} />)}
          </div>
        </div>
      )}
    </div>
  );
}

const groupText = (groups: string[]) => groups.length > 1 ? `${groups[0]} +${groups.length - 1}` : groups[0];

function RetailLabelRow({ label, groups }: { label: Device; groups: string[] }) {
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
            <Badge variant="outline" className="text-[10px] py-0 px-1.5 flex-shrink-0">{SIZE_LABELS[label.labelSize]}</Badge>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate lg:hidden">{groups.length ? groupText(groups) : 'No group'}</p>
          <div className="mt-1 lg:hidden"><SyncStatus deviceId={label.id} compact /></div>
        </div>
      </div>

      {/* Group (desktop) */}
      {groups.length ? (
        <span className="hidden lg:flex items-center gap-1.5 min-w-0 text-sm text-gray-600 dark:text-gray-400">
          <Layers className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
          <span className="truncate">{groups[0]}</span>
          {groups.length > 1 && <span className="text-xs text-gray-400 flex-shrink-0">+{groups.length - 1}</span>}
        </span>
      ) : (
        <span className="hidden lg:block text-sm text-gray-400 dark:text-gray-500">No group</span>
      )}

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
