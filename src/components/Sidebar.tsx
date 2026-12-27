import { useMemo } from 'react';
import {
  X,
  Settings,
  TabletSmartphone,
  EyeOff,
  ChevronRight,
  Building2,
  Building,
  Store as StoreIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { levelIconColor } from '@/lib/levelColors';
import { startMockup, useTablet } from '@/lib/tablet';
import { QuickActionConfig, QuickActionType } from './QuickActionBar';

export type NavLevel = 'wand' | 'concept' | 'company' | 'store';

const LEVEL_LABEL: Record<NavLevel, string> = {
  wand: 'All locations',
  concept: 'Concept',
  company: 'Company',
  store: 'Store',
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  quickActionConfigs: QuickActionConfig[];
  selectedQuickAction: QuickActionType;
  onActionSelect: (action: QuickActionType) => void;
  // Current location card: opens the full location selector
  locationName: string;
  locationLevel: NavLevel;
  onChangeLocation: () => void;
}

/**
 * Side panel, same layout as Studio's NavDrawer: logo + app name, current location card,
 * grouped links (sky when selected), footer.
 */
export function Sidebar({
  isOpen,
  onClose,
  onOpenSettings,
  quickActionConfigs,
  selectedQuickAction,
  onActionSelect,
  locationName,
  locationLevel,
  onChangeLocation,
}: SidebarProps) {
  const tablet = useTablet();
  const allActions = useMemo(
    () => [...quickActionConfigs].sort((a, b) => a.order - b.order),
    [quickActionConfigs],
  );

  const handleActionClick = (actionId: QuickActionType) => {
    onActionSelect(actionId);
    onClose();
  };

  const LevelIcon =
    locationLevel === 'concept' ? Building2 : locationLevel === 'company' ? Building : StoreIcon;

  return (
    <>
      <div
        className={`fixed inset-y-0 left-0 z-[47] flex transform transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="safe-area-top safe-area-bottom w-80 max-w-[85vw] flex flex-col bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 shadow-xl">
          {/* Header row: logo + app name + close */}
          <div className="flex h-16 flex-shrink-0 items-center justify-between border-b border-gray-200 px-4 dark:border-gray-700">
            <div className="flex items-center gap-2">
              <img src="/wand-level.webp" alt="WAND Digital" className="h-7 w-7 object-contain" />
              <span className="text-base font-semibold text-brand-navy dark:text-white">
                Operator Hub
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close navigation"
              className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-3">
            {/* Current location card */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onChangeLocation();
              }}
              className="flex w-full items-center gap-3 rounded-lg border border-gray-200 p-3 text-left transition-colors hover:border-sky-500 dark:border-gray-700"
            >
              <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700">
                {locationLevel === 'wand' ? (
                  <img src="/wand-level.webp" alt="" className="h-4 w-4 object-contain" />
                ) : (
                  <LevelIcon className={`h-4 w-4 ${levelIconColor(locationLevel)}`} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-gray-900 dark:text-white">
                  {locationName}
                </span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">
                  {LEVEL_LABEL[locationLevel]} · change location
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-gray-400" />
            </button>

            {/* All actions, including ones hidden from the card row */}
            <div className="space-y-1">
              <p className="px-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                All pages
              </p>
              {allActions.map((action) => {
                const Icon = action.icon;
                const isActive = selectedQuickAction === action.id;
                return (
                  <button
                    key={action.id}
                    onClick={() => handleActionClick(action.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                      isActive
                        ? 'bg-sky-50 font-medium text-sky-700 dark:bg-sky-900/30 dark:text-sky-300'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <Icon className="h-5 w-5 flex-shrink-0" />
                    <span className="flex-1 text-left">{action.name}</span>
                    {!action.visible && (
                      <EyeOff className="h-3.5 w-3.5 text-gray-400 dark:text-gray-500 flex-shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer: site settings + version */}
          <div className="flex-shrink-0 space-y-1 border-t border-gray-200 p-3 dark:border-gray-700">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              <Settings className="h-5 w-5" />
              Site settings
            </button>
            {!tablet.on && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  startMockup();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <TabletSmartphone className="h-5 w-5" />
                Try as a tablet
              </button>
            )}
            <p className="px-3 text-right text-[11px] font-medium tracking-wide text-gray-400 dark:text-gray-500">
              v0.0.0
            </p>
          </div>
        </div>
      </div>

      {/* Backdrop */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/40 z-[46]" onClick={onClose} />
      )}
    </>
  );
}
