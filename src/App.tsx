import { useState, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Tag, Tv, Database, Package, Layers, Tags, Activity, Plus } from 'lucide-react';
import { Navigation } from './components/Navigation';
import { MenuFilters } from './components/MenuFilters';
import { RetailLabelList } from './components/RetailLabelList';
import { RetailLabelFilters } from './components/RetailLabelFilters';
import { RetailLabelFacts, matchesRetailFilters, matchesRetailSearch } from './lib/retailLabelFilter';
import { useLabelSyncStates } from './lib/labelSync';
import { ensureCurrentAndNextWeek, ensureRequestedWeek } from './services/menuDataLoader';
import { onSourceMenuChange } from './services/sourceMenu';
import { ProductWeekPicker, ProductWeek } from './components/ProductWeekPicker';
import { MenuItems } from './components/MenuItems';
import { SmartLabelGrid } from './components/SmartLabelGrid';
import { SmartLabelList } from './components/SmartLabelList';
import { WeekScheduleBar, DayPicker, DaypartPicker, getWeekStartString } from './components/WeekScheduleBar';
import { WeekActionDialog, RepeatWeekDialog, labelCountText, type RepeatSettings, type WeekAction } from './components/WeekActionDialog';
import { resolveWeekSchedules, getScheduleSource, ScheduleSource, formatWeekRange, formatEditingDay, labelUseByMrn, getWeekState, findRecurringMatch, repeatsReaching, weekInText } from './lib/weekSchedule';
import { inProductsWeek } from './lib/productsWeek';

// Products offers this week and next week (both loaded from the source at startup)
const PRODUCT_WEEKS = 2;
import { filterLabels } from './lib/labelFilter';
import { NO_AUTO_FILL, autoFillWeek, menuCatalog, pageEntries, withAutoFill } from './lib/autoFill';
import { saveSubstitution, snapshot as substitutionsSnapshot, subscribe as subscribeSubstitutions } from './services/substitutionStore';
import { dayOfDate, spotKey, thisWeek, withEdits, type SubstituteWeek, type SubstitutionEdit, type SubstitutionSpot } from './lib/substitutions';
import { saveImages, snapshot as imagesSnapshot, subscribe as subscribeImages, withSavedImages } from './services/pageImageStore';
import { projectScheduleOntoDevice, scheduleDayToggles } from './lib/deviceWeekProjection';
import { getWeekCoverage, countLabelsDifferingFromDefault } from './lib/scheduleCoverage';
import { productsInUse, useRetentionChoices, withRetention } from './lib/retention';
import { keepStation, nameStation, removeStation, takeSamplesOff, useStationChoices, withLeavingStations } from './lib/stationSamples';
import { initLabelSync, recordLabelChange, sendNow } from './lib/labelSync';
import { BatchFit, BatchPlacement, canTake, pageMrns } from './lib/batchAdd';
import type { BatchResult } from './components/BatchAdd';
import { useProductRefresh, ProductRefreshButton, ProductRefreshSheet, RefreshAge } from './components/ProductRefresh';
import { orderedDayparts } from './components/DaypartSelector';
import { startingDaypart } from './lib/labelSummary';
import { SmartLabelFilters } from './components/SmartLabelFilters';
import { Sidebar, type NavLevel } from './components/Sidebar';
import { FilterSidebar } from './components/FilterSidebar';
import { DeviceFirstWorkflow, LabelNav } from './workflows/DeviceFirstWorkflow';
import { addPendingChange, forgetDraft, getDraft, hasPendingChanges, setAfterApply, usePendingStore, usePendingSummary, PendingChange, showSaveNotice, type LocalChange } from './lib/pendingChanges';
import { isOfferedOnDay, isCustomItem, customOfferedOn, WEEK_DAYS, type ItemDayOverrides } from './lib/labelDisplay';
import { valuesOf, localDiff } from './lib/productValues';
import { PendingChangesBar, PendingChangesSheet } from './components/PendingChanges';
import { LabelPickerSheet } from './components/LabelPickerSheet';
import { ProductSheet } from './components/ProductSheet';
import type { ProductScheduleRow } from './components/ProductEditPage';
import { labelPlacements, type LabelChanges, type LabelPlacement } from './lib/sectionLabels';
import { sourceSystem } from './lib/sources';
import { QuickActionBar, QuickActionType, QuickActionConfig } from './components/QuickActionBar';
import { CustomizeQuickActionsModal } from './components/CustomizeQuickActionsModal';
import { GroupsPage } from './components/GroupsPage';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import { LocationChangeOverlay } from './components/LocationChangeOverlay';
import { Theme, MenuItem, Device, FilterConfig, DeviceWeekSchedule, ProductValues, PlacedVariant, ProductVariant, VariantField, DeviceGroup } from './types';
import { api, type ProductInput } from './services/api';
import { demoRefreshTags } from './services/demoMenuData';
import { demoSecondaryDomains } from './services/mockData';
import { useNfc } from './hooks/useNfc';
import { deviceName, matchesDevice } from './lib/deviceName';
import { DEFAULT_SITE_SETTINGS, SITE_ID, SiteSettings, SiteSettingsContext } from './lib/siteSettings';
import { SiteSettingsPage } from './components/SiteSettingsPage';
import { TabletScreens, TabletStrip, TabletTop } from './components/Tablet';
import { useTablet } from './lib/tablet';
import { GuideSpotlight, showGuideSpot } from './components/GuideSpotlight';
import type { GuideShowMe } from './lib/userGuide';
import { customAddDaypart, findVariant, pickVariant } from './lib/variants';

// Each label item replaced by the current product with the same id (or MRN), when there is one
function withCurrentProducts(devices: Device[], menuItems: MenuItem[]): Device[] {
  if (menuItems.length === 0) return devices;
  const byId = new Map(menuItems.map(i => [i.id, i]));
  const byMrn = new Map(menuItems.map(i => [i.mrn, i]));
  const current = (item: MenuItem) => byId.get(item.id) ?? byMrn.get(item.mrn) ?? item;
  return devices.map(device => ({
    ...device,
    assignedItems: device.assignedItems.map(current),
    pages: device.pages.map(page => ({ ...page, assignedItems: page.assignedItems.map(current) })),
  }));
}

function App() {
  // Theme state
  const [theme, setTheme] = useState<Theme>('system');

  // Add this effect to handle system theme detection
  useEffect(() => {
    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = (e: MediaQueryListEvent | MediaQueryList) => {
        document.documentElement.classList.toggle('dark', e.matches);
      };

      // Set initial value
      handleChange(mediaQuery);

      // Listen for changes
      mediaQuery.addEventListener('change', handleChange);

      return () => mediaQuery.removeEventListener('change', handleChange);
    } else {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
  }, [theme]);

  // Navigation state
  const [notifications, setNotifications] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Full location selector: header map button and the side panel's location card
  const [showLocationModal, setShowLocationModal] = useState(false);
  // Site settings (side panel → Site settings)
  const [showSiteSettings, setShowSiteSettings] = useState(false);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  useEffect(() => {
    api.getSiteSettings(SITE_ID).then(setSiteSettings);
  }, []);


  // Menu items state
  const [loadedItems, setMenuItems] = useState<MenuItem[]>([]);
  // Products on labels from today on; null until known. Archived products are gone from everywhere,
  // and ones archiving soon carry their day (src/lib/retention.ts)
  // Every schedule from this week on, for which products are in use; null when it couldn't be read
  const [schedulesInUse, setSchedulesInUse] = useState<DeviceWeekSchedule[] | null>(null);
  const [savedAutoFill, setAutoFillData] = useState(NO_AUTO_FILL);
  // A product a station adds is in use only in the weeks it's added. Worked out from the products as
  // loaded, since what's archived depends on this.
  const inUse = useMemo(() => {
    if (!schedulesInUse) return null;
    const loadedCatalog = menuCatalog(loadedItems);
    return productsInUse(schedulesInUse.map(s =>
      withAutoFill(s, autoFillWeek(s.isRecurring ? null : s.weekStart), { data: savedAutoFill, catalog: loadedCatalog })));
  }, [schedulesInUse, savedAutoFill, loadedItems]);
  const retentionChoices = useRetentionChoices();
  const { active: menuItems, archived: archivedItems } = useMemo(() => withRetention(loadedItems, retentionChoices, inUse), [loadedItems, retentionChoices, inUse]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchValue, setSearchValue] = useState('');
  const [selectedQuickAction, setSelectedQuickAction] = useState<QuickActionType>(() => {
    const saved = localStorage.getItem('selectedQuickAction');
    // Webview Kiosks became Retail Labels
    if (saved === 'webview') return 'retail-labels';
    return (saved as QuickActionType) || 'products';
  });

  // Filter state
  const [activeFilters, setActiveFilters] = useState<FilterConfig[]>([]);

  // Products shows this week (0). It can also show a future week that already has a
  // schedule (its own or recurring); new weeks are planned only in Smart Labels → Schedule.
  const [selectedCycleWeek, setSelectedCycleWeek] = useState(0);

  // Filter sidebar state
  const [isFilterSidebarOpen, setIsFilterSidebarOpen] = useState(() => {
    const saved = localStorage.getItem('filterSidebarOpen');
    return saved ? JSON.parse(saved) : false;
  });

  // Filtered item count (for sidebar display)
  const [filteredItemCount, setFilteredItemCount] = useState(0);

  useEffect(() => {
    localStorage.setItem('filterSidebarOpen', JSON.stringify(isFilterSidebarOpen));
  }, [isFilterSidebarOpen]);

  // Device state. Labels keep a copy of each product from when it was added; `devices`
  // swaps in the current product so renames and display names show on every label.
  const [storedDevices, setDevices] = useState<Device[]>([]);
  const [retailLabels, setRetailLabels] = useState<Device[]>([]);
  const devices = useMemo(() => withCurrentProducts(storedDevices, menuItems), [storedDevices, menuItems]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [showDeviceWorkflow, setShowDeviceWorkflow] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [selectedDaypart, setSelectedDaypart] = useState<string>('Breakfast');
  const [workflowDaypart, setWorkflowDaypart] = useState<string | null>(null);

  // Smart label view & week scheduling
  // Labels open as a list the first time; after that, whatever you last picked
  const [labelViewMode, setLabelViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem('labelViewMode') === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('labelViewMode', labelViewMode);
    } catch {
      // Storage blocked: it opens as a list next time
    }
  }, [labelViewMode]);
  const [labelWeekOffset, setLabelWeekOffset] = useState(0);
  const [isDefaultWeekSelected, setIsDefaultWeekSelected] = useState(false);
  const [weekSchedules, setWeekSchedules] = useState<DeviceWeekSchedule[]>([]);
  const [defaultSchedules, setDefaultSchedules] = useState<DeviceWeekSchedule[]>([]);
  const [recurringSchedules, setRecurringSchedules] = useState<DeviceWeekSchedule[]>([]);
  // Auto Fill: the stations on every schedule and what people chose before (src/lib/autoFill.ts).
  // Schedules are kept as saved; what the stations add is worked out for the week being shown.
  // With the stations that are leaving the menu (src/lib/stationSamples.ts)
  const stationChoices = useStationChoices();
  const { data: autoFillData, leaving: leavingStations } = useMemo(
    () => withLeavingStations(savedAutoFill, schedulesInUse, storedDevices, stationChoices),
    [savedAutoFill, schedulesInUse, storedDevices, stationChoices],
  );
  const catalog = useMemo(() => menuCatalog(menuItems), [menuItems]);
  const fill = useCallback(
    (schedule: DeviceWeekSchedule, week: string) => withAutoFill(schedule, week, { data: autoFillData, catalog }),
    [autoFillData, catalog],
  );
  const [overrideWeekStarts, setOverrideWeekStarts] = useState<string[]>([]);
  const [weekClipboard, setWeekClipboard] = useState<{ name: string; schedules: DeviceWeekSchedule[] } | null>(null);
  const [deviceWeekContext, setDeviceWeekContext] = useState<{ isDefault: boolean; weekStart: string | null; label: string } | null>(null);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  // Day being edited. Shared by every label you open (from Smart Labels or Products) and kept
  // for the browser session, so Every day stays picked until you pick a day.
  const [labelDay, setLabelDayState] = useState<number | 'every-day'>(() => {
    try {
      const saved = sessionStorage.getItem('labelDay');
      if (saved === 'every-day') return 'every-day';
      if (saved !== null && /^[0-6]$/.test(saved)) return Number(saved);
    } catch { /* storage unavailable */ }
    return new Date().getDay();
  });
  const setLabelDay = useCallback((day: number | 'every-day') => {
    setLabelDayState(day);
    try { sessionStorage.setItem('labelDay', String(day)); } catch { /* storage unavailable */ }
  }, []);
  // Labels opened this session, keyed by what was being edited, plus the last one opened
  const [reviewedLabels, setReviewedLabels] = useState<Set<string>>(new Set());
  const [lastOpenedLabelId, setLastOpenedLabelId] = useState<string | null>(null);
  // The label last opened from Products' label picker (sky ring there, until you leave Products)
  const [lastPickedLabelId, setLastPickedLabelId] = useState<string | null>(null);
  // True while stepping label to label, so the page doesn't slide in each time
  const [steppingLabels, setSteppingLabels] = useState(false);

  // Starts on what's on now, by the labels' own hours, once they're read
  const daypartStarted = useRef(false);
  useEffect(() => {
    if (daypartStarted.current || storedDevices.length === 0) return;
    daypartStarted.current = true;
    const start = startingDaypart(storedDevices.flatMap(d => d.pages), orderedDayparts(storedDevices));
    if (start) setSelectedDaypart(start);
  }, [storedDevices]);

  // Modal state
  // The product sheet's form for a new custom product
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  // Product-first placement: pick a label, then open its device page with the
  // product's name in the Available Items search (same pattern as "Show")
  const [showLabelPicker, setShowLabelPicker] = useState(false);
  const [deviceItemSearch, setDeviceItemSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  // Closing a label opened from the picker goes back to the picker (wrong label → pick again)
  const [labelFromPicker, setLabelFromPicker] = useState(false);
  // Product details sheet, opened by clicking a product card or row
  const [productSheetItem, setProductSheetItem] = useState<MenuItem | null>(null);
  // The product you opened last keeps a sky ring in the list (like labels) until you leave Products
  const [lastOpenedProductMrn, setLastOpenedProductMrn] = useState<string | null>(null);
  useEffect(() => {
    if (productSheetItem) setLastOpenedProductMrn(productSheetItem.mrn);
  }, [productSheetItem]);

  // Quick Action Configuration
  const getDefaultQuickActionConfigs = (): QuickActionConfig[] => [
    {
      id: 'groups',
      name: 'Groups',
      description: 'Placement groups count',
      icon: Layers,
      bgColor: 'rgb(6, 182, 212)',
      iconColor: 'text-cyan-500',
      visible: true,
      order: 0
    },
    {
      id: 'signage',
      name: 'Signage',
      description: 'Signage players count',
      icon: Tv,
      bgColor: 'rgb(59, 130, 246)',
      iconColor: 'text-blue-500',
      visible: true,
      order: 1
    },
    {
      id: 'products',
      name: 'Products',
      description: 'Product count and status',
      icon: Package,
      bgColor: 'rgb(16, 185, 129)',
      iconColor: 'text-emerald-500',
      visible: true,
      order: 2
    },
    {
      id: 'retail-labels',
      name: 'Retail Labels',
      description: 'Labels that show a product, with no schedule',
      icon: Tags,
      bgColor: 'rgb(139, 92, 246)',
      iconColor: 'text-violet-500',
      visible: true,
      order: 3
    },
    {
      id: 'smart-labels',
      name: 'Smart Labels',
      description: 'Manage smart label devices',
      icon: Tag,
      bgColor: 'rgb(245, 158, 11)',
      iconColor: 'text-amber-500',
      visible: true,
      order: 4
    },
    {
      id: 'activity',
      name: 'Activity',
      description: 'Recent actions and updates',
      icon: Activity,
      bgColor: 'rgb(139, 92, 246)',
      iconColor: 'text-violet-500',
      visible: true,
      order: 5
    }
  ];

  const [quickActionConfigs, setQuickActionConfigs] = useState<QuickActionConfig[]>(() => {
    const saved = localStorage.getItem('quickActionConfigs');
    if (saved) {
      try {
        // Webview Kiosks became Retail Labels (same place in the bar)
        const parsed = JSON.parse(saved).map((p: any) => p.id === 'webview' ? { ...p, id: 'retail-labels' } : p);
        const defaults = getDefaultQuickActionConfigs();
        return defaults.map(def => {
          const savedConfig = parsed.find((p: any) => p.id === def.id);
          return savedConfig ? { ...def, visible: savedConfig.visible, order: savedConfig.order } : def;
        });
      } catch {
        return getDefaultQuickActionConfigs();
      }
    }
    return getDefaultQuickActionConfigs();
  });

  // Location state
  const [selectedConcept, setSelectedConcept] = useState<string | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [selectedStore, setSelectedStore] = useState<string | null>(null);
  const [expandedConcept, setExpandedConcept] = useState<string | null>(null);
  const [expandedCompany, setExpandedCompany] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  // Current location for the side panel's location card (same rules as the header)
  const navLevel: NavLevel = selectedStore ? 'store' : selectedCompany ? 'company' : selectedConcept ? 'concept' : 'wand';
  const navName =
    (navLevel === 'store' && stores.find((s) => s.id === selectedStore)?.name) ||
    (navLevel === 'company' && companies.find((c) => c.id === selectedCompany)?.name) ||
    (navLevel === 'concept' && concepts.find((c) => c.id === selectedConcept)?.name) ||
    'WAND';
  const [placements, setPlacements] = useState<any[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [locationChangeTrigger, setLocationChangeTrigger] = useState(0);
  const [locationChangeInfo, setLocationChangeInfo] = useState<{ label: string; path: string[] }>({ label: 'WAND', path: [] });

  // Multi-domain users: off until it comes from the APIs (the demo toggle was in Manage Demo)
  const isMultiDomainUser = false;
  const selectedSecondaryDomain = demoSecondaryDomains[0] ?? null;

  // Load menu items + ensure current/next week data exists
  useEffect(() => {
    const loadMenuItems = async () => {
      setLoading(true);
      setError(null);
      try {
        // Ensure current & next week data exist, then load
        await ensureCurrentAndNextWeek();
        const items = await api.getMenuItems();
        setMenuItems(items);
      } catch (err) {
        console.error('Error loading menu items:', err);
        setError('Failed to load menu items');
      } finally {
        setLoading(false);
      }
    };

    loadMenuItems();
  }, []);

  // The source menu changed in a background refresh: reload products quietly (no spinner; the
  // open page, sheet, filters and pending changes stay as they are)
  useEffect(() => onSourceMenuChange(() => {
    api.getMenuItems().then(setMenuItems).catch(err => console.warn('Quiet product reload failed', err));
  }), []);

  // Weeks after next are fetched when someone opens them (Products week, Smart Labels week)
  useEffect(() => {
    for (const offset of new Set([selectedCycleWeek, labelWeekOffset])) {
      ensureRequestedWeek(offset)
        .then(changed => { if (changed) return api.getMenuItems().then(setMenuItems); })
        .catch(err => console.warn('Could not load that week', err));
    }
  }, [selectedCycleWeek, labelWeekOffset]);

  // Load devices
  useEffect(() => {
    const loadDevices = async () => {
      setLoadingDevices(true);
      setDeviceError(null);
      try {
        const [deviceData, retailData] = await Promise.all([api.getDevices(), api.getRetailLabels()]);
        setDevices(deviceData);
        setRetailLabels(retailData);
      } catch (err) {
        console.error('Error loading devices:', err);
        setDeviceError('Failed to load devices');
      } finally {
        setLoadingDevices(false);
      }
    };

    loadDevices();
  }, []);

  // Load explicit overrides for the selected week
  useEffect(() => {
    if (selectedQuickAction !== 'smart-labels') return;
    const weekStart = getWeekStartString(labelWeekOffset);
    setLoadingSchedules(true);
    api.getWeekSchedules(weekStart)
      .then(setWeekSchedules)
      .catch(() => setWeekSchedules([]))
      .finally(() => setLoadingSchedules(false));
  }, [labelWeekOffset, selectedQuickAction]);

  // Load Core Menu, recurring patterns and the set of overridden weeks
  const refreshScheduleMeta = useCallback(async () => {
    const [defs, recs, overs, auto] = await Promise.all([
      api.getDefaultSchedules(),
      api.getRecurringSchedules(),
      api.getOverrideWeekStarts(),
      api.getAutoFill().catch(err => { console.warn('Auto Fill not loaded', err); return null; }),
    ]);
    if (auto) setAutoFillData(auto);
    setDefaultSchedules(defs);
    setRecurringSchedules(recs);
    setOverrideWeekStarts(overs);
  }, []);

  useEffect(() => {
    if (selectedQuickAction !== 'smart-labels') return;
    refreshScheduleMeta().catch(() => {});
  }, [selectedQuickAction, refreshScheduleMeta]);

  // Products: which days each product is on labels, for the week picked in the Products week selector
  const [productWeekOverrides, setProductWeekOverrides] = useState<DeviceWeekSchedule[]>([]);
  // Bumped after label changes are applied, so Products reloads what's on labels
  const [labelsVersion, setLabelsVersion] = useState(0);
  useEffect(() => {
    if (selectedQuickAction !== 'products') return;
    refreshScheduleMeta().catch(() => {});
    api.getWeekSchedules(getWeekStartString(selectedCycleWeek))
      .then(setProductWeekOverrides)
      .catch(() => setProductWeekOverrides([]));
  }, [selectedQuickAction, selectedCycleWeek, refreshScheduleMeta, labelsVersion]);
  // Which products and stations are in use, on Products and Smart Labels
  useEffect(() => {
    if (selectedQuickAction !== 'products' && selectedQuickAction !== 'smart-labels') return;
    api.getSchedulesInUse(getWeekStartString(0))
      .then(schedules => setSchedulesInUse(schedules))
      .catch(err => { console.warn('Could not check which products are in use', err); setSchedulesInUse(null); });
  }, [selectedQuickAction, labelsVersion]);

  const deviceIds = useMemo(() => devices.map(d => d.id), [devices]);

  // A label's station is its placement (the same thing today), else its location text
  const stationOfDevice = useMemo(() => {
    const placementNames = new Map<string, string>();
    const walk = (nodes: any[]) => nodes.forEach(n => { placementNames.set(n.id, n.name); walk(n.children ?? []); });
    walk(placements);
    const byDevice = new Map(devices.map(d => [d.id, (d.placementId && placementNames.get(d.placementId)) || d.location || undefined]));
    return (deviceId: string) => byDevice.get(deviceId);
  }, [placements, devices]);

  // Days, dayparts and stations each product is on labels, for the Products week selector's week.
  // A day counts only when the label shows the item that day (its stored day settings applied).
  // The days a product shows on one label page (its stored day settings applied)
  const shownDaysOnPage = useMemo(() => {
    const byMrn = new Map(menuItems.map(i => [i.mrn, i]));
    return (schedule: DeviceWeekSchedule, daypart: string, mrn: string, rowDays: number[]) => {
      const product = byMrn.get(mrn);
      if (!product) return rowDays;
      // The daypart it follows on that page, when not the page's own
      const followsDaypart = schedule.items?.find(si => si.daypart === daypart && si.menuItemMrn === mrn && si.followsDaypart)?.followsDaypart;
      const item = followsDaypart ? { ...product, followsDaypart } : product;
      const overrides: ItemDayOverrides = {};
      for (const s of schedule.daySettings ?? []) {
        if (s.daypart === daypart && s.menuItemMrn === mrn) overrides[s.dayOfWeek] = s.state;
      }
      return WEEK_DAYS.filter(d => isOfferedOnDay(item, daypart, d, overrides));
    };
  }, [menuItems]);

  // Whether a scheduled item shows on that page and day: the label page's rule, used by gap
  // counts and the list's week strip so they agree with the label page
  const shownOnDay = useCallback(
    (schedule: DeviceWeekSchedule, daypart: string, mrn: string, day: number) =>
      shownDaysOnPage(schedule, daypart, mrn, [day]).includes(day),
    [shownDaysOnPage],
  );

  // Every label's schedule for the week Products shows (also the label picker's list view)
  const productWeekSchedules = useMemo(
    () => {
      const week = getWeekStartString(selectedCycleWeek);
      return resolveWeekSchedules(week, productWeekOverrides, defaultSchedules, recurringSchedules, deviceIds).map(s => fill(s, week));
    },
    [selectedCycleWeek, productWeekOverrides, defaultSchedules, recurringSchedules, deviceIds, fill],
  );
  const productLabelUse = useMemo(() => {
    return labelUseByMrn(
      productWeekSchedules,
      stationOfDevice,
      shownDaysOnPage,
    );
  }, [productWeekSchedules, stationOfDevice, shownDaysOnPage]);

  // Product edit page → Schedule: where one product is on labels in a week (null = the Core Menu)
  const loadProductSchedule = useCallback(async (mrn: string, weekOffset: number | null): Promise<ProductScheduleRow[]> => {
    let schedules = defaultSchedules;
    const week = getWeekStartString(weekOffset ?? 0);
    if (weekOffset !== null) {
      const weekStart = getWeekStartString(weekOffset);
      const overrides = await api.getWeekSchedules(weekStart);
      schedules = resolveWeekSchedules(weekStart, overrides, defaultSchedules, recurringSchedules, deviceIds);
    }
    const names = new Map(devices.map(d => [d.id, deviceName(d)]));
    const rows: ProductScheduleRow[] = [];
    for (const s of schedules.map(x => fill(x, week))) {
      const byDaypart = new Map<string, number[]>();
      for (const i of s.items ?? []) {
        if (i.menuItemMrn === mrn) byDaypart.set(i.daypart, [...(byDaypart.get(i.daypart) ?? []), i.dayOfWeek]);
      }
      for (const [daypart, rowDays] of byDaypart) {
        rows.push({
          daypart,
          deviceId: s.deviceId,
          label: names.get(s.deviceId) ?? s.deviceId,
          station: stationOfDevice(s.deviceId),
          days: shownDaysOnPage(s, daypart, mrn, rowDays),
        });
      }
    }
    return rows;
  }, [defaultSchedules, recurringSchedules, deviceIds, devices, stationOfDevice, shownDaysOnPage, fill]);
  // Product edit page → Served at: every label page a custom product is on, from this week on
  const loadPlacements = useCallback(async (mrn: string) =>
    labelPlacements(mrn, await api.getSchedulesInUse(getWeekStartString(0)), new Map(devices.map(d => [d.id, deviceName(d)]))),
  [devices]);
  // The open product with its day as it is now (Keep longer, or used since)
  const openProduct = useMemo(() => {
    if (!productSheetItem) return null;
    const archiveOn = menuItems.find(i => i.mrn === productSheetItem.mrn)?.archiveOn;
    return archiveOn === productSheetItem.archiveOn ? productSheetItem : { ...productSheetItem, archiveOn };
  }, [productSheetItem, menuItems]);
  const productLabelDays = useMemo(
    () => new Map([...productLabelUse].map(([mrn, use]) => [mrn, use.days])),
    [productLabelUse],
  );
  // Products is scoped to the picked week: what the source serves that week, what labels use that
  // week, and custom products (src/lib/productsWeek.ts). Search still reaches every product.
  const productWeekItems = useMemo(
    () => menuItems.filter(i => inProductsWeek(i, selectedCycleWeek, productLabelDays.get(i.mrn))),
    [menuItems, selectedCycleWeek, productLabelDays],
  );

  // The schedules actually shown for the current selection (override -> recurring -> default)
  const effectiveSchedules = useMemo(() => {
    const weekStart = getWeekStartString(isDefaultWeekSelected ? 0 : labelWeekOffset);
    if (isDefaultWeekSelected) return defaultSchedules.map(s => fill(s, weekStart));
    return resolveWeekSchedules(weekStart, weekSchedules, defaultSchedules, recurringSchedules, deviceIds).map(s => fill(s, weekStart));
  }, [isDefaultWeekSelected, defaultSchedules, labelWeekOffset, weekSchedules, recurringSchedules, deviceIds, fill]);
  // The Core Menus as they'd be in the week shown, to compare it with
  const defaultsThatWeek = useMemo(
    () => defaultSchedules.map(s => fill(s, getWeekStartString(isDefaultWeekSelected ? 0 : labelWeekOffset))),
    [defaultSchedules, isDefaultWeekSelected, labelWeekOffset, fill],
  );

  const overrideWeekStartSet = useMemo(() => new Set(overrideWeekStarts), [overrideWeekStarts]);
  const productWeekStateOf = useCallback(
    (offset: number) => getWeekState(getWeekStartString(offset), overrideWeekStartSet, recurringSchedules),
    [overrideWeekStartSet, recurringSchedules],
  );

  // Weeks Products can show ("schedule lite"): this week and next week. A week that follows
  // the Core Menu gets its own schedule on its first change, as on Smart Labels.
  // Later weeks are planned in Smart Labels → Schedule.
  const productWeeks = useMemo((): ProductWeek[] =>
    Array.from({ length: PRODUCT_WEEKS }, (_, offset) => {
      const weekStart = getWeekStartString(offset);
      return { offset, weekStart, state: getWeekState(weekStart, overrideWeekStartSet, recurringSchedules) };
    }),
  [overrideWeekStartSet, recurringSchedules]);

  const refreshCurrentWeek = useCallback(async () => {
    await refreshScheduleMeta();
    const weekStart = getWeekStartString(labelWeekOffset);
    const overrides = await api.getWeekSchedules(weekStart);
    setWeekSchedules(overrides);
  }, [refreshScheduleMeta, labelWeekOffset]);

  const handleLabelWeekChange = useCallback((offset: number) => {
    setLabelWeekOffset(offset);
    setIsDefaultWeekSelected(false);
  }, []);

  const handleSelectDefaultWeek = useCallback(() => {
    setIsDefaultWeekSelected(true);
  }, []);

  // Per-day fill status for the selected week; drives the day selector and the Schedule badge
  const weekCoverage = useMemo(
    () => getWeekCoverage(devices, effectiveSchedules, siteSettings.openDays, shownOnDay),
    [devices, effectiveSchedules, siteSettings.openDays, shownOnDay],
  );
  const weekGapCount = useMemo(
    () => weekCoverage.reduce((sum, c) => sum + c.gaps, 0),
    [weekCoverage],
  );

  const differingLabelCount = useMemo(
    () => countLabelsDifferingFromDefault(effectiveSchedules, defaultsThatWeek),
    [effectiveSchedules, defaultsThatWeek],
  );

  const resetLabelSession = useCallback(() => {
    setLabelDay(new Date().getDay());
    setReviewedLabels(new Set());
    setLastOpenedLabelId(null);
  }, []);

  const closeSchedule = useCallback(() => {
    setScheduleOpen(false);
    setLabelWeekOffset(0);
    setIsDefaultWeekSelected(false);
    resetLabelSession();
  }, [resetLabelSession]);

  const handleToggleSchedule = useCallback(() => {
    if (scheduleOpen) {
      closeSchedule();
    } else {
      setScheduleOpen(true);
    }
  }, [scheduleOpen, closeSchedule]);

  // Schedule actions change every label, so they ask first (WeekActionDialog)
  const [weekAction, setWeekAction] = useState<WeekAction | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const closeWeekAction = useCallback(() => setWeekAction(null), []);
  const closeRepeat = useCallback(() => setRepeatOpen(false), []);
  const actionWeek = getWeekStartString(labelWeekOffset);
  const ownWeekSchedules = useMemo(() => weekSchedules.filter(s => s.weekStart === actionWeek), [weekSchedules, actionWeek]);
  const { changes: pendingChanges } = usePendingStore();

  // Changes still waiting on that week would land on top of what replaces it
  const askWeekAction = useCallback((open: () => void) => {
    const waiting = pendingChanges.filter(c => c.draftKey.endsWith(`|${actionWeek}`)).length;
    if (waiting === 0) return open();
    setWeekAction({
      title: 'Save or discard your changes first',
      text: `${waiting === 1 ? '1 change is' : `${waiting} changes are`} still pending on ${weekInText(actionWeek)}. Use the bar at the bottom to save or discard ${waiting === 1 ? 'it' : 'them'}, then try again.`,
    });
  }, [pendingChanges, actionWeek]);

  // What a week shows once its own schedule is gone
  const comesBack = useCallback((weekStart: string, ids: string[]) => {
    const repeating = new Set(findRecurringMatch(weekStart, recurringSchedules).map(s => s.deviceId));
    const count = ids.filter(id => repeating.has(id)).length;
    return count === 0 ? 'the Core Menu' : count === ids.length ? 'the repeating week' : 'the repeating week, or the Core Menu where nothing repeats';
  }, [recurringSchedules]);

  const handleCopyWeek = useCallback(() => {
    setWeekClipboard({
      name: isDefaultWeekSelected ? 'the Core Menu' : weekInText(getWeekStartString(labelWeekOffset)),
      schedules: effectiveSchedules.map(s => ({ ...s })),
    });
  }, [effectiveSchedules, isDefaultWeekSelected, labelWeekOffset]);

  // Labels whose own schedule that week is the start of a repeat: later weeks follow what changes here
  const laterWeeksToo = useCallback((what: string) =>
    (ownWeekSchedules.some(s => s.isRecurring) ? ` A repeat starts there, so the weeks it repeats in ${what} too.` : ''),
  [ownWeekSchedules]);

  const handlePasteWeek = useCallback(() => askWeekAction(() => {
    if (!weekClipboard || isDefaultWeekSelected) return;
    const labels = labelCountText(weekClipboard.schedules.length);
    const without = deviceIds.length - weekClipboard.schedules.length;
    setWeekAction({
      title: `Replace ${weekInText(actionWeek)} on ${labels}?`,
      text: `It gets the products, days and Auto Fill stations of ${weekClipboard.name}. What's on it now is replaced.${without ? ` ${labelCountText(without)} had nothing to copy and ${without === 1 ? 'stays' : 'stay'} as ${without === 1 ? 'it is' : 'they are'}.` : ''}${laterWeeksToo('change')}`,
      confirm: 'Replace',
      run: async () => {
        try {
          await api.pasteWeekSchedule(actionWeek, weekClipboard.schedules, null);
        } finally { await refreshCurrentWeek(); setLabelsVersion(v => v + 1); }
        showSaveNotice(`Replaced ${weekInText(actionWeek)} on ${labels}`);
      },
    });
  }), [askWeekAction, weekClipboard, isDefaultWeekSelected, actionWeek, deviceIds, laterWeeksToo, refreshCurrentWeek]);

  const handleEmptyWeek = useCallback(() => askWeekAction(() => {
    const labels = labelCountText(deviceIds.length);
    setWeekAction({
      title: `Empty ${weekInText(actionWeek)} on ${labels}?`,
      text: `Every product and Auto Fill station comes off that week.${laterWeeksToo('are emptied')} To bring back the Core Menu instead, use Reset week.`,
      confirm: 'Empty week',
      danger: true,
      run: async () => {
        try {
          await api.emptyWeekSchedule(actionWeek, deviceIds);
        } finally { await refreshCurrentWeek(); setLabelsVersion(v => v + 1); }
        showSaveNotice(`Emptied ${weekInText(actionWeek)} on ${labels}`);
      },
    });
  }), [askWeekAction, actionWeek, deviceIds, laterWeeksToo, refreshCurrentWeek]);

  const handleResetWeek = useCallback(() => askWeekAction(() => {
    const labels = labelCountText(ownWeekSchedules.length);
    const back = comesBack(actionWeek, ownWeekSchedules.map(s => s.deviceId));
    setWeekAction({
      title: `Reset ${weekInText(actionWeek)} on ${labels}?`,
      text: `The week's own schedule is removed, and it shows ${back} again.${ownWeekSchedules.some(s => s.isRecurring) ? ' The repeat that starts there is removed too.' : ''}`,
      confirm: 'Reset week',
      danger: true,
      run: async () => {
        try {
          await api.resetWeek(actionWeek);
        } finally { await refreshCurrentWeek(); setLabelsVersion(v => v + 1); }
        showSaveNotice(`Reset ${weekInText(actionWeek)} on ${labels}`);
      },
    });
  }), [askWeekAction, actionWeek, ownWeekSchedules, comesBack, refreshCurrentWeek]);

  const handleRepeatWeek = useCallback(async ({ every, until }: RepeatSettings) => {
    const own = new Set(ownWeekSchedules.map(s => s.deviceId));
    try {
      await api.setWeekRecurring(actionWeek, every, until, effectiveSchedules.filter(s => !own.has(s.deviceId)));
    } finally { await refreshCurrentWeek(); setLabelsVersion(v => v + 1); }
    showSaveNotice(`Repeating ${weekInText(actionWeek)} on ${labelCountText(effectiveSchedules.length)}`);
  }, [actionWeek, ownWeekSchedules, effectiveSchedules, refreshCurrentWeek]);

  const weekRepeats = useMemo(() => repeatsReaching(actionWeek, recurringSchedules), [actionWeek, recurringSchedules]);
  const startsHere = ownWeekSchedules.find(s => s.isRecurring);
  const handleStopRepeat = () => {
    const labels = labelCountText(new Set(weekRepeats.map(s => s.deviceId)).size);
    const own = new Set(ownWeekSchedules.map(s => s.deviceId));
    const week = weekInText(actionWeek);
    setRepeatOpen(false);
    setWeekAction({
      title: `Stop repeating on ${labels}?`,
      text: weekRepeats.every(s => own.has(s.deviceId))
        ? `${week[0].toUpperCase()}${week.slice(1)} stays as it is. Later weeks without their own schedule show the Core Menu.`
        : `From ${week} on, weeks without their own schedule show the Core Menu. Earlier weeks stay as they were.`,
      confirm: 'Stop repeating',
      run: async () => {
        try {
          await api.stopRepeats(actionWeek, weekRepeats);
        } finally { await refreshCurrentWeek(); setLabelsVersion(v => v + 1); }
        showSaveNotice(`Stopped repeating from ${weekInText(actionWeek)} on`);
      },
    });
  };

  // The labels' own schedules in the week the open label is edited for. Products and Smart Labels can
  // each be on another week.
  const contextWeekSchedules = useMemo(
    () => (selectedQuickAction === 'products' ? productWeekOverrides : weekSchedules).filter(s => s.weekStart === deviceWeekContext?.weekStart),
    [selectedQuickAction, productWeekOverrides, weekSchedules, deviceWeekContext],
  );

  // The schedule the open label shows for the week being edited (override -> recurring -> default)
  const workflowSchedule = useMemo((): DeviceWeekSchedule | undefined => {
    if (!selectedDevice || !deviceWeekContext) return undefined;
    const own = deviceWeekContext.isDefault
      ? defaultSchedules.find(s => s.deviceId === selectedDevice.id)
      : resolveWeekSchedules(
          deviceWeekContext.weekStart as string,
          contextWeekSchedules, defaultSchedules, recurringSchedules, [selectedDevice.id],
        )[0];
    return own && fill(own, autoFillWeek(deviceWeekContext.weekStart));
  }, [selectedDevice, deviceWeekContext, defaultSchedules, contextWeekSchedules, recurringSchedules, fill]);

  // The label page lays its stations over the label's own products itself, with changes not saved yet
  const workflowAutoFill = useMemo(() => (selectedDevice && deviceWeekContext && autoFillData.ready ? {
    entries: pageEntries(workflowSchedule),
    choices: autoFillData.choices.filter(c => c.deviceId === selectedDevice.id),
    week: autoFillWeek(deviceWeekContext.weekStart),
    catalog,
    leaving: leavingStations,
    onKeepStation: keepStation,
    onNameStation: nameStation,
    menuItems,
    follows: deviceWeekContext.isDefault || !workflowSchedule || contextWeekSchedules.some(s => s.deviceId === selectedDevice.id)
      ? undefined : { repeatWeeks: workflowSchedule.isRecurring ? workflowSchedule.recurrenceWeeks : null },
  } : undefined), [selectedDevice, deviceWeekContext, workflowSchedule, contextWeekSchedules, autoFillData, catalog, leavingStations, menuItems]);

  const savedImages = useSyncExternalStore(subscribeImages, imagesSnapshot);
  // Device opened for a week shows that week's resolved items
  const projectedWorkflowDevice = useMemo(() => {
    if (!selectedDevice) return null;
    if (!deviceWeekContext) return selectedDevice;
    return withSavedImages(
      projectScheduleOntoDevice(selectedDevice, workflowSchedule?.stored ?? workflowSchedule, menuItems),
      deviceWeekContext.isDefault ? 'default' : deviceWeekContext.weekStart!,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDevice, deviceWeekContext, workflowSchedule, menuItems, savedImages]);

  // Its stored day settings (Off / On per item and day); the Core Menu's are each item's base
  const storedDayToggles = useMemo(
    () => (deviceWeekContext && projectedWorkflowDevice ? scheduleDayToggles(projectedWorkflowDevice, workflowSchedule?.stored ?? workflowSchedule) : undefined),
    [deviceWeekContext, projectedWorkflowDevice, workflowSchedule],
  );

  // What the open label runs this week. Only needed when editing its Core Menu,
  // which reaches the label only if this week has no override or recurring schedule.
  const [currentWeekSource, setCurrentWeekSource] = useState<ScheduleSource | null>(null);
  const [currentWeekOverrides, setCurrentWeekOverrides] = useState<DeviceWeekSchedule[]>([]);
  const editingDeviceId = showDeviceWorkflow ? selectedDevice?.id : undefined;
  useEffect(() => {
    setCurrentWeekSource(null);
    if (!editingDeviceId || !deviceWeekContext?.isDefault) return;
    let cancelled = false;
    const thisWeek = getWeekStartString(0);
    api.getWeekSchedules(thisWeek).then(overrides => {
      if (cancelled) return;
      setCurrentWeekSource(getScheduleSource(thisWeek, editingDeviceId, overrides, recurringSchedules));
      setCurrentWeekOverrides(overrides);
    });
    return () => { cancelled = true; };
  }, [editingDeviceId, deviceWeekContext, recurringSchedules]);

  // Only edits to what the label shows now get pushed; everything else is
  // schedule-only and reaches the label when that week (or schedule) is in effect.
  const editsReachLabel = !deviceWeekContext
    || (deviceWeekContext.isDefault
      ? currentWeekSource === 'default'
      : deviceWeekContext.weekStart === getWeekStartString(0));

  // The open label's own schedule in that week, and whether a repeat is what it shows without one
  const openLabelOwnWeek = contextWeekSchedules.find(s => s.deviceId === selectedDevice?.id);
  const repeatNote = !deviceWeekContext || deviceWeekContext.isDefault ? undefined
    : openLabelOwnWeek ? (openLabelOwnWeek.isRecurring ? 'it repeats, so later repeats change too' : undefined)
    : workflowSchedule?.isRecurring ? 'it’s a repeat, and changes are for this week only' : undefined;

  const weekContextNote =
    !deviceWeekContext ? undefined :
    !deviceWeekContext.isDefault ? ([repeatNote, editsReachLabel ? undefined : 'changes reach the label when that week starts'].filter(Boolean).join(' · ') || undefined) :
    currentWeekSource === 'default' ? 'this week uses the Core Menu, so changes go to the label' :
    currentWeekSource === 'override' ? 'this week has its own schedule, so changes don’t reach the label this week' :
    currentWeekSource === 'recurring' ? 'a recurring schedule runs this week, so changes don’t reach the label this week' :
    undefined;

  useEffect(() => {
    initLabelSync([...devices, ...retailLabels]);
  }, [devices, retailLabels]);

  // Label page edits wait as pending changes (per label and week being edited) and are
  // written when applied. Changes that reach today's label are sent right away;
  // the rest are saved for the nightly update.
  const draftContext = deviceWeekContext
    ? (deviceWeekContext.isDefault ? 'default' : deviceWeekContext.weekStart)
    : 'live';

  const queueChange = useCallback((
    deviceId: string,
    change: Pick<PendingChange, 'summary' | 'daypart' | 'mergeKey' | 'mode' | 'substitution' | 'pin' | 'commit'> & { day?: number },
  ) => {
    const { day, ...rest } = change;
    addPendingChange({
      ...rest,
      deviceId,
      draftKey: `${deviceId}|${draftContext}`,
      context: deviceWeekContext?.label,
      live: editsReachLabel && (day === undefined || day === new Date().getDay()),
    });
  }, [draftContext, deviceWeekContext, editsReachLabel]);

  // A week without its own schedule gets a copy of what it shows before its first edit
  const prepareWeek = useCallback((target: { isDefault: boolean; weekStart: string | null }, deviceId: string) => {
    const shown = workflowSchedule;
    return target.isDefault || !target.weekStart
      ? Promise.resolve()
      : api.ensureWeekCopy(target.weekStart, deviceId, shown);
  }, [workflowSchedule]);

  // `note` names the days when it isn't every day ("Thu only"); the days themselves are the label's
  // working copy, read when applied, so adding on a day is one change, not an add plus a day change
  const queueAddItems = useCallback((device: Device, items: MenuItem[], pageId: string, note?: string) => {
    const target = deviceWeekContext && { isDefault: deviceWeekContext.isDefault, weekStart: deviceWeekContext.weekStart };
    const daypart = device.pages.find(p => p.id === pageId)?.daypart;
    const prepare = () => (target ? prepareWeek(target, device.id) : Promise.resolve());
    const key = `${device.id}|${draftContext}`;
    for (const item of items) {
      queueChange(device.id, {
        summary: `Added ${item.name}${note ? ` · ${note}` : ''}`,
        daypart,
        mergeKey: `item|${pageId}|${item.id}`,
        mode: 'toggle',
        commit: target
          ? async () => {
              if (!daypart) return;
              await prepare();
              // Only the days it's added for (spec v2.7 §4.8): added on Tuesday writes Tuesday's row;
              // in Every day, all seven. Read from the label's working copy when applied.
              const toggles = getDraft(key)?.toggles[pageId]?.[item.id] ?? {};
              const days = [0, 1, 2, 3, 4, 5, 6].filter(d => toggles[d] !== 'off');
              const onDays = days.filter(d => toggles[d] === 'on');
              if (days.length) await api.addScheduleItems(target, device.id, daypart, [item], days, onDays);
            }
          : () => api.assignItemToPage(item.id, device.id, pageId),
      });
    }
  }, [deviceWeekContext, queueChange, prepareWeek, draftContext]);

  // Which variant (station + daypart, portion) an item on a page stands for
  const queueSetVariant = useCallback((device: Device, pageId: string, item: MenuItem, variant: PlacedVariant, followsDaypart: string | null) => {
    const target = deviceWeekContext && { isDefault: deviceWeekContext.isDefault, weekStart: deviceWeekContext.weekStart };
    const daypart = device.pages.find(p => p.id === pageId)?.daypart;
    if (!target || !daypart) return;
    const station = findVariant(item, variant)?.station;
    queueChange(device.id, {
      summary: `${item.name.trim()}: ${station ?? 'station picked'}`,
      daypart,
      mergeKey: `variant|${pageId}|${item.id}`,
      mode: 'replace',
      commit: async () => {
        await prepareWeek(target, device.id);
        await api.setItemVariant(target, device.id, daypart, item.mrn, variant, followsDaypart);
      },
    });
  }, [deviceWeekContext, queueChange, prepareWeek]);

  const queueRemoveItem = useCallback((itemId: number, deviceId: string, pageId: string) => {
    const target = deviceWeekContext && { isDefault: deviceWeekContext.isDefault, weekStart: deviceWeekContext.weekStart };
    const item = menuItems.find(i => i.id === itemId);
    const daypart = projectedWorkflowDevice?.pages.find(p => p.id === pageId)?.daypart;
    queueChange(deviceId, {
      summary: `Removed ${item?.name ?? 'item'}`,
      daypart,
      mergeKey: `item|${pageId}|${itemId}`,
      mode: 'toggle',
      commit: target
        ? async () => {
            if (!item?.mrn || !daypart) return;
            await prepareWeek(target, deviceId);
            await api.removeScheduleItem(target, deviceId, daypart, item.mrn);
          }
        : () => api.removeItemFromPage(itemId, deviceId, pageId),
    });
  }, [deviceWeekContext, menuItems, projectedWorkflowDevice, queueChange, prepareWeek]);

  // A page's stations as the label's working copy has them, each above the product it sits above there
  const saveStations = useCallback(async (target: { isDefault: boolean; weekStart: string | null }, deviceId: string, pageId: string) => {
    const draft = getDraft(`${deviceId}|${draftContext}`);
    const page = draft?.device.pages.find(p => p.id === pageId);
    if (!draft?.autoFill || !page) return;
    const mrnOf = new Map(page.assignedItems.map(i => [i.id, i.mrn]));
    await api.saveAutoFill(target, deviceId, page.daypart, draft.autoFill.entries
      .filter(e => e.daypart === page.daypart)
      .map(e => ({ ...e, before: mrnOf.get(page.itemOrder[e.place]) })));
    takeSamplesOff(deviceId, (workflowSchedule?.autoFill ?? []).filter(e => e.daypart === page.daypart), draft.autoFill.entries);
  }, [draftContext, workflowSchedule]);

  const queueReorder = useCallback((deviceId: string, pageId: string, itemOrder: number[]) => {
    const target = deviceWeekContext && { isDefault: deviceWeekContext.isDefault, weekStart: deviceWeekContext.weekStart };
    const daypart = projectedWorkflowDevice?.pages.find(p => p.id === pageId)?.daypart;
    // The schedule stores order by MRN (sort_order on the page's daypart)
    const mrnById = new Map(menuItems.map(i => [i.id, i.mrn]));
    const mrns = itemOrder.map(id => mrnById.get(id)).filter((m): m is string => !!m);
    queueChange(deviceId, {
      summary: 'Changed item order',
      daypart,
      mergeKey: `order|${pageId}`,
      mode: 'replace',
      commit: target
        ? async () => {
            if (!daypart) return;
            await prepareWeek(target, deviceId);
            await api.reorderScheduleItems(target, deviceId, daypart, mrns);
            await saveStations(target, deviceId, pageId);
          }
        : () => api.reorderPageItems(deviceId, pageId, itemOrder),
    });
  }, [deviceWeekContext, projectedWorkflowDevice, menuItems, queueChange, prepareWeek, saveStations]);

  // Auto Fill: a page's stations, or the choices for one of them. Read from the label's working copy
  // when applied, so changes that build on each other all save the latest.
  const queueAutoFill = useCallback((deviceId: string, pageId: string, stationKey: string, stations: boolean, change: LocalChange) => {
    const target = deviceWeekContext && { isDefault: deviceWeekContext.isDefault, weekStart: deviceWeekContext.weekStart };
    const key = `${deviceId}|${draftContext}`;
    queueChange(deviceId, {
      ...change,
      // The station itself, not a product someone puts on or leaves off
      pin: stations,
      commit: async () => {
        const draft = getDraft(key);
        const daypart = draft?.device.pages.find(p => p.id === pageId)?.daypart;
        if (!target || !draft?.autoFill || !daypart) return;
        if (stations) {
          await prepareWeek(target, deviceId);
          await saveStations(target, deviceId, pageId);
        }
        // Choices for a sample station aren't saved either
        const placed = draft.autoFill.entries.filter(e => e.daypart === daypart && e.stationKey === stationKey);
        if (placed.length > 0 && placed.every(e => e.sample)) return;
        if (draft.autoFill.cleared.includes(`${daypart}|${stationKey}`)) await api.clearPastChoices(deviceId, daypart, stationKey);
        await api.savePastChoices(draft.autoFill.choices.filter(c => c.daypart === daypart && c.stationKey === stationKey));
      },
    });
  }, [deviceWeekContext, draftContext, queueChange, prepareWeek, saveStations]);

  // An item's day settings on a page: written as its whole week when applied, from the
  // label's working copy at that moment
  const queueItemDays = useCallback((deviceId: string, pageId: string, itemId: number, change: LocalChange) => {
    const target = deviceWeekContext && { isDefault: deviceWeekContext.isDefault, weekStart: deviceWeekContext.weekStart };
    const mrn = menuItems.find(i => i.id === itemId)?.mrn;
    const daypart = projectedWorkflowDevice?.pages.find(p => p.id === pageId)?.daypart;
    const key = `${deviceId}|${draftContext}`;
    queueChange(deviceId, {
      ...change,
      commit: target && mrn && daypart
        ? async () => {
            const days = getDraft(key)?.toggles[pageId]?.[itemId] ?? {};
            await prepareWeek(target, deviceId);
            await api.setItemDaySettings(target, deviceId, daypart, mrn, days);
          }
        : async () => {},
    });
  }, [deviceWeekContext, menuItems, projectedWorkflowDevice, draftContext, queueChange, prepareWeek]);

  // Pictures on a page, kept in this browser (pageImageStore)
  const queueImages = useCallback((deviceId: string, change: LocalChange) => {
    const key = `${deviceId}|${draftContext}`;
    queueChange(deviceId, {
      ...change,
      pin: true,
      commit: async () => {
        const draft = getDraft(key);
        if (draft && draftContext) saveImages(draft.device, draftContext);
      },
    });
  }, [draftContext, queueChange]);

  // Substitutions are for one date, beside the schedule: no week gets its own copy for one, and from
  // the Core Menu they're for this week only
  const savedSubstitutions = useSyncExternalStore(subscribeSubstitutions, substitutionsSnapshot);
  const substituteOf = useMemo(() => {
    const items = new Map(savedSubstitutions.map(s => [spotKey(s), s.item]));
    return (spot: SubstitutionSpot) => items.get(spotKey(spot));
  }, [savedSubstitutions]);
  const substituteWeek = useMemo((): SubstituteWeek => {
    if (!deviceWeekContext) return thisWeek();
    if (!deviceWeekContext.isDefault) return { weekStart: deviceWeekContext.weekStart };
    return currentWeekSource === 'default' ? thisWeek() : {
      weekStart: null,
      reason: currentWeekSource ? 'Open This Week to substitute' : undefined,
    };
  }, [deviceWeekContext, currentWeekSource]);

  const queueSubstitution = useCallback((edit: SubstitutionEdit, summary: string) => {
    const isSaved = savedSubstitutions.some(s => spotKey(s) === spotKey(edit));
    queueChange(edit.deviceId, {
      summary,
      daypart: edit.daypart,
      day: dayOfDate(edit.date),
      mergeKey: `sub|${spotKey(edit)}`,
      // Ending one that was never saved leaves nothing to save
      mode: edit.item || isSaved ? 'replace' : 'toggle',
      substitution: edit,
      commit: async () => saveSubstitution(edit),
    });
  }, [queueChange, savedSubstitutions]);

  // Every other label page that shows a product on a date, without a substitute there already
  const placesFor = useCallback((spot: SubstitutionSpot) => {
    const week = substituteWeek.weekStart;
    if (!week) return [];
    const overrides = deviceWeekContext && !deviceWeekContext.isDefault ? contextWeekSchedules : currentWeekOverrides;
    const taken = new Set(withEdits(savedSubstitutions, pendingChanges.flatMap(c => c.substitution ?? [])).map(spotKey));
    return resolveWeekSchedules(week, overrides, defaultSchedules, recurringSchedules, deviceIds).map(s => fill(s, week)).flatMap(s => {
      const device = devices.find(d => d.id === s.deviceId);
      const dayparts = new Set((s.items ?? []).filter(i => i.menuItemMrn === spot.mrn).map(i => i.daypart));
      return !device ? [] : [...dayparts]
        .filter(daypart => !(s.deviceId === spot.deviceId && daypart === spot.daypart)
          && !taken.has(spotKey({ ...spot, deviceId: s.deviceId, daypart }))
          && shownOnDay(s, daypart, spot.mrn, dayOfDate(spot.date)))
        .map(daypart => ({ deviceId: s.deviceId, label: deviceName(device), daypart }));
    });
  }, [substituteWeek, deviceWeekContext, contextWeekSchedules, currentWeekOverrides, savedSubstitutions, pendingChanges, defaultSchedules, recurringSchedules, deviceIds, fill, devices, shownOnDay]);

  // Page-only edits aren't stored by the API; applying them just updates the label
  const queueLocalChange = useCallback((deviceId: string, change: LocalChange) => {
    queueChange(deviceId, { ...change, commit: async () => {} });
  }, [queueChange]);

  // Reload what applied changes wrote
  useEffect(() => {
    setAfterApply(async () => {
      setDevices(await api.getDevices());
      await refreshCurrentWeek();
      setLabelsVersion(v => v + 1);
    });
    return () => setAfterApply(null);
  }, [refreshCurrentWeek]);

  // Leaving Smart Labels (or the page) with pending changes asks first
  const pendingSummary = usePendingSummary();
  // What to do after "Discard and leave" / "Save and leave": switch screens or change location
  const [leaveTarget, setLeaveTarget] = useState<(() => void) | null>(null);
  useEffect(() => {
    if (pendingSummary.count === 0) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingSummary.count]);

  // Load location data
  useEffect(() => {
    const loadLocationData = async () => {
      setLoadingLocations(true);
      try {
        const [conceptsData, companiesData, storesData, placementsData] = await Promise.all([
          api.getConcepts(),
          api.getCompanies(),
          api.getStores(),
          api.getPlacements()
        ]);
        
        setConcepts(conceptsData);
        setCompanies(companiesData);
        setStores(storesData);
        setPlacements(placementsData);
      } catch (error) {
        console.error('Error loading location data:', error);
      } finally {
        setLoadingLocations(false);
      }
    };

    loadLocationData();
  }, []);


  // Handlers
  // Saves a new product to Supabase and reloads the list so it shows everywhere. Throws on failure.
  const createMenuItem = useCallback(async (data: Parameters<typeof api.createMenuItem>[0]): Promise<MenuItem | null> => {
    const id = await api.createMenuItem(data);
    const updated = await api.getMenuItems();
    setMenuItems(updated);
    return updated.find(i => i.id === id) ?? null;
  }, []);

  const handleDeviceSelect = useCallback((device: Device, daypart?: string | null) => {
    setSelectedDevice(device);
    setSteppingLabels(false);
    setLabelFromPicker(false);
    setWorkflowDaypart(daypart || selectedDaypart);
    if (selectedQuickAction === 'smart-labels') {
      const isDefault = isDefaultWeekSelected;
      const weekStart = isDefault ? null : getWeekStartString(labelWeekOffset);
      const label = isDefault
        ? 'Core Menu'
        : labelWeekOffset === 0 ? 'This Week'
        : labelWeekOffset === 1 ? 'Next Week'
        : labelWeekOffset === -1 ? 'Last Week'
        : `Week of ${new Date(getWeekStartString(labelWeekOffset) + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
      setDeviceWeekContext({ isDefault, weekStart, label });
      setLastOpenedLabelId(device.id);
    } else {
      setDeviceWeekContext(null);
    }
    setShowDeviceWorkflow(true);
  }, [selectedDaypart, selectedQuickAction, isDefaultWeekSelected, labelWeekOffset]);

  const selectedPlacementIds = useMemo(
    () => activeFilters.find(f => f.type === 'placement')?.selectedValues ?? [],
    [activeFilters],
  );

  // The labels on screen, in order: what previous / next on the label page walk through
  const visibleLabels = useMemo(
    () => filterLabels(devices, searchValue, selectedPlacementIds),
    [devices, searchValue, selectedPlacementIds],
  );

  // What's being edited; a label counts as reviewed once it's been opened for it
  const labelSessionKey = `${scheduleOpen ? (isDefaultWeekSelected ? 'default' : getWeekStartString(labelWeekOffset)) : 'live'}|${labelDay}|${labelViewMode === 'grid' ? 'all' : selectedDaypart}`;
  const openLabelId = showDeviceWorkflow && selectedQuickAction === 'smart-labels' ? selectedDevice?.id : undefined;
  useEffect(() => {
    if (!openLabelId) return;
    setReviewedLabels(prev => {
      const key = `${labelSessionKey}|${openLabelId}`;
      return prev.has(key) ? prev : new Set(prev).add(key);
    });
  }, [openLabelId, labelSessionKey]);

  const reviewedLabelIds = useMemo(() => {
    const prefix = `${labelSessionKey}|`;
    const ids = new Set<string>();
    reviewedLabels.forEach(k => { if (k.startsWith(prefix)) ids.add(k.slice(prefix.length)); });
    return ids;
  }, [reviewedLabels, labelSessionKey]);

  const labelNav = useMemo((): LabelNav | undefined => {
    if (selectedQuickAction !== 'smart-labels' || !selectedDevice) return undefined;
    const index = visibleLabels.findIndex(d => d.id === selectedDevice.id);
    if (index === -1) return undefined;
    const prev = visibleLabels[index - 1];
    const next = visibleLabels[index + 1];
    const step = (device: Device) => {
      handleDeviceSelect(device, workflowDaypart);
      setSteppingLabels(true);
    };
    return {
      index,
      total: visibleLabels.length,
      prevName: prev?.name,
      nextName: next?.name,
      onPrev: prev ? () => step(prev) : undefined,
      onNext: next ? () => step(next) : undefined,
    };
  }, [selectedQuickAction, selectedDevice, visibleLabels, workflowDaypart, handleDeviceSelect]);

  const labelDayparts = useMemo(() => orderedDayparts(devices), [devices]);
  // The product behind a scheduled item, so label lists and cards show the label's own name
  const productByMrn = useMemo(() => new Map(menuItems.map(i => [i.mrn, i])), [menuItems]);
  const productOf = useCallback((mrn: string) => productByMrn.get(mrn), [productByMrn]);
  const gapsByDay = useMemo(
    () => new Map(weekCoverage.map(c => [c.dayOfWeek, c.gaps])),
    [weekCoverage],
  );
  const reviewedShownCount = useMemo(
    () => visibleLabels.filter(d => reviewedLabelIds.has(d.id)).length,
    [visibleLabels, reviewedLabelIds],
  );

  // Schedule button text while the schedule is open
  const scheduleContextLabel = useMemo(() => {
    if (isDefaultWeekSelected) {
      return labelDay === 'every-day' ? 'Core Menu' : `Core Menu · ${formatEditingDay(labelDay, null)}`;
    }
    const weekStart = getWeekStartString(labelWeekOffset);
    return labelDay === 'every-day' ? formatWeekRange(weekStart) : formatEditingDay(labelDay, weekStart);
  }, [isDefaultWeekSelected, labelDay, labelWeekOffset]);

  const nfc = useNfc();

  // Retail Labels: groups (where each label is) and live sync state feed the filters
  const [retailGroups, setRetailGroups] = useState<DeviceGroup[]>([]);
  useEffect(() => {
    if (selectedQuickAction !== 'retail-labels') return;
    api.getDeviceGroups().then(setRetailGroups).catch(err => console.warn('Groups not loaded', err));
  }, [selectedQuickAction]);
  const retailSyncStates = useLabelSyncStates(retailLabels.map(l => l.id));
  const retailFacts = useMemo(() => {
    const groupIds = new Map<string, string[]>();
    for (const g of retailGroups) {
      for (const m of g.members ?? []) groupIds.set(m.deviceId, [...(groupIds.get(m.deviceId) ?? []), g.id]);
    }
    return new Map<string, RetailLabelFacts>(retailLabels.map((l, i) => [
      l.id, { groupIds: groupIds.get(l.id) ?? [], sync: retailSyncStates[i] },
    ]));
  }, [retailLabels, retailGroups, retailSyncStates]);
  const shownRetailLabels = useMemo(() => retailLabels.filter(l =>
    matchesRetailSearch(l, searchValue)
    && matchesRetailFilters(l, retailFacts.get(l.id) ?? { groupIds: [] }, activeFilters)),
  [retailLabels, retailFacts, searchValue, activeFilters]);
  const retailGroupNames = useCallback((label: Device) => {
    const ids = retailFacts.get(label.id)?.groupIds ?? [];
    return ids.map(id => retailGroups.find(g => g.id === id)?.name).filter(Boolean) as string[];
  }, [retailFacts, retailGroups]);

  // A scanned tag on Retail Labels narrows the list to that label
  const handleRetailScan = useCallback((query: string): boolean => {
    const label = retailLabels.find(d => matchesDevice(d, query));
    if (!label) return false;
    setSearchValue(label.name);
    return true;
  }, [retailLabels]);

  const handleScanLookup = useCallback((query: string): boolean => {
    const q = query.trim().toLowerCase();
    if (!q) return false;
    const device = devices.find(d => matchesDevice(d, q));
    if (device) {
      handleDeviceSelect(device, selectedDaypart);
      setSearchValue('');
      return true;
    }
    const byMrn = devices.find(d => d.pages.some(p => p.assignedItems.some(i => i.mrn.toLowerCase() === q)));
    if (byMrn) {
      handleDeviceSelect(byMrn, selectedDaypart);
      setSearchValue('');
      return true;
    }
    return false;
  }, [devices, selectedDaypart, handleDeviceSelect]);

  // A tag scanned while choosing a label for a product picks that label (the picker
  // matches it, so the label opens on the picker's daypart)
  const [pickerScan, setPickerScan] = useState<string | null>(null);

  useEffect(() => {
    if (!nfc.lastReading) return;
    if (showLabelPicker) {
      setPickerScan(nfc.lastReading.text);
      nfc.stopScan();
      nfc.clearReading();
      return;
    }
    {
      const found = selectedQuickAction === 'retail-labels'
        ? handleRetailScan(nfc.lastReading.text)
        : handleScanLookup(nfc.lastReading.text);
      if (found) {
        nfc.stopScan();
      }
      nfc.clearReading();
    }
  }, [nfc.lastReading, handleScanLookup, handleRetailScan, selectedQuickAction, nfc, showLabelPicker]);

  useEffect(() => {
    const demoLabels = selectedQuickAction === 'retail-labels' ? retailLabels : devices;
    if (nfc.scanning && demoLabels.length > 0) {
      const hasRealNfc = typeof window !== 'undefined' && 'NDEFReader' in window;
      if (!hasRealNfc) {
        const demoTimer = setTimeout(() => {
          const demoDevice = demoLabels[0];
          nfc.simulateReading(demoDevice.id);
        }, 3500);
        return () => clearTimeout(demoTimer);
      }
    }
  }, [nfc.scanning, devices, retailLabels, selectedQuickAction, nfc]);

  const handleFiltersChange = useCallback((filters: FilterConfig[]) => {
    setActiveFilters(filters);
  }, []);

  const switchQuickAction = useCallback((action: QuickActionType) => {
    setSelectedQuickAction(action);
    localStorage.setItem('selectedQuickAction', action);
    setSearchValue('');
    setActiveFilters([]);
    resetLabelSession();
    setLastOpenedProductMrn(null);
    setLastPickedLabelId(null);
  }, [resetLabelSession]);

  // Pending changes stay while you move around Smart Labels; leaving asks first
  const handleQuickActionSelect = useCallback((action: QuickActionType) => {
    if (action !== selectedQuickAction && hasPendingChanges()) {
      setLeaveTarget(() => () => switchQuickAction(action));
      return;
    }
    switchQuickAction(action);
  }, [selectedQuickAction, switchQuickAction]);

  // Changing location from the header asks first too: pending changes belong to this
  // location's labels. With none, it goes straight through.
  const guardLeave = <A extends unknown[]>(go: (...args: A) => void) => (...args: A) => {
    if (hasPendingChanges()) {
      setLeaveTarget(() => () => go(...args));
      return;
    }
    go(...args);
  };

  // The bell's station notices open Archiving soon
  const reviewLeavingStations = guardLeave(() => {
    setProductSheetItem(null);
    setShowSiteSettings(false);
    setShowDeviceWorkflow(false);
    setSelectedDevice(null);
    switchQuickAction('products');
    setActiveFilters([{ id: 'filter-menu_status', type: 'menu_status', selectedValues: ['archive_soon'] }]);
  });

  // User guide → Show me: open the screen an update is about, then point at the spot.
  // Switching pages can ask about pending changes first, so the rest waits for the page.
  const [pendingShowMe, setPendingShowMe] = useState<GuideShowMe | null>(null);
  const showMePage = (open: GuideShowMe['open']): QuickActionType =>
    open === 'products' || open === 'product' ? 'products'
      : open === 'retail-labels' ? 'retail-labels' : 'smart-labels';
  const handleShowMe = useCallback((showMe: GuideShowMe) => {
    setProductSheetItem(null);
    setShowSiteSettings(false);
    if (showMe.open === 'site-settings') {
      setShowSiteSettings(true);
      showGuideSpot(showMe.target, showMe.note);
      return;
    }
    // A page spot sits behind an open label, so close it (its pending changes are kept)
    if (showMe.open !== 'label' && showDeviceWorkflow) {
      setShowDeviceWorkflow(false);
      setSelectedDevice(null);
    }
    if (selectedQuickAction !== showMePage(showMe.open)) handleQuickActionSelect(showMePage(showMe.open));
    // The label card's daypart rows are in the grid view only
    if (showMe.target === 'label-card-dayparts') setLabelViewMode('grid');
    setPendingShowMe(showMe);
  }, [showDeviceWorkflow, selectedQuickAction, handleQuickActionSelect]);
  useEffect(() => {
    if (!pendingShowMe || selectedQuickAction !== showMePage(pendingShowMe.open)) return;
    if (pendingShowMe.open === 'label' && !showDeviceWorkflow) {
      const label = visibleLabels[0] ?? devices[0];
      if (!label) { setPendingShowMe(null); return; }
      handleDeviceSelect(label, selectedDaypart);
    }
    if (pendingShowMe.open === 'product') {
      const product = pendingShowMe.target === 'variant-tabs'
        ? menuItems.find(i => (i.variants?.length ?? 0) > 1) ?? menuItems[0]
        : menuItems[0];
      if (product) setProductSheetItem(product);
    }
    showGuideSpot(pendingShowMe.target, pendingShowMe.note);
    setPendingShowMe(null);
  }, [pendingShowMe, selectedQuickAction, showDeviceWorkflow, visibleLabels, devices, menuItems, selectedDaypart, handleDeviceSelect]);

  // Product refresh from Webtrition (simulated). Applied to the in-memory list;
  // added/changed products are tagged in the list until the next refresh.
  const [refreshTags, setRefreshTags] = useState<Map<number, 'new' | 'updated'>>(new Map());
  const productRefresh = useProductRefresh(loadedItems, (items, report) => {
    setMenuItems(items);
    setRefreshTags(new Map([
      ...report.added.map(i => [i.id, 'new'] as const),
      ...report.changed.map(c => [c.item.id, 'updated'] as const),
    ]));
  });
  // Demo: tag a few of the week's products as if a refresh just ran (until a real refresh)
  const demoTagsSet = useRef(false);
  useEffect(() => {
    if (demoTagsSet.current || productWeekItems.length === 0) return;
    demoTagsSet.current = true;
    setRefreshTags(prev => (prev.size > 0 ? prev : demoRefreshTags(productWeekItems)));
  }, [productWeekItems]);

  const handleShowRefreshedProduct = useCallback((item: MenuItem) => {
    productRefresh.closeSheet();
    handleQuickActionSelect('products');
    setSearchValue(item.name);
  }, [productRefresh.closeSheet, handleQuickActionSelect]);

  const handlePlaceRefreshedProduct = useCallback((item: MenuItem) => {
    productRefresh.closeSheet();
    setSelectedItem(item);
    setShowLabelPicker(true);
  }, [productRefresh.closeSheet]);

  // Resets the open label's week only. Changes still pending on that week go with it.
  const askResetLabel = () => {
    const weekStart = deviceWeekContext?.weekStart;
    if (!selectedDevice || !weekStart) return;
    const { id } = selectedDevice;
    const key = `${id}|${weekStart}`;
    const waiting = pendingChanges.filter(c => c.draftKey === key).length;
    const name = deviceName(selectedDevice);
    setWeekAction({
      title: `Reset ${weekInText(weekStart)} on ${name}?`,
      text: `Its own schedule for the week is removed, and it shows ${comesBack(weekStart, [id])} again. Other labels don't change.`
        + (openLabelOwnWeek?.isRecurring ? ' Its repeat that starts there is removed too.' : '')
        + (waiting ? ` ${waiting === 1 ? 'Your pending change' : `Your ${waiting} pending changes`} on this week ${waiting === 1 ? 'is' : 'are'} discarded.` : ''),
      confirm: 'Reset week',
      danger: true,
      run: async () => {
        await api.resetWeek(weekStart, id);
        forgetDraft(key);
        await refreshCurrentWeek();
        setLabelsVersion(v => v + 1);
        if (weekStart === getWeekStartString(0)) { recordLabelChange(id); sendNow(id); }
        showSaveNotice(`Reset ${weekInText(weekStart)} on ${name}`);
      },
    });
  };

  // Labels opened from Products edit the week Products shows: this week, or a later week
  // that already has a schedule. Never the Core Menu.
  const productWeekContext = useMemo(() => ({
    isDefault: false,
    weekStart: getWeekStartString(selectedCycleWeek),
    label: selectedCycleWeek === 0 ? 'This Week'
      : selectedCycleWeek === 1 ? 'Next Week'
      : `Week of ${new Date(getWeekStartString(selectedCycleWeek) + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
  }), [selectedCycleWeek]);

  const handleLabelPickedForItem = useCallback((device: Device, daypart: string) => {
    setShowLabelPicker(false);
    setDeviceItemSearch(selectedItem?.name ?? '');
    setSelectedDevice(device);
    setWorkflowDaypart(daypart);
    setDeviceWeekContext(productWeekContext);
    setLabelFromPicker(true);
    setLastPickedLabelId(device.id);
    setShowDeviceWorkflow(true);
  }, [selectedItem, productWeekContext]);

  // Select several in the label picker: the product goes on each chosen label for the picked
  // daypart and days of the Products week, then each label syncs. Saved here, not as pending
  // changes: the picker's check step is the review.
  const handleSaveToLabels = useCallback(async (labels: Device[], fits: Map<string, BatchFit>, daypart: string, placement: BatchPlacement): Promise<BatchResult> => {
    const item = selectedItem;
    const live = selectedCycleWeek === 0;
    if (!item) return { saved: [], failed: labels, live };
    const weekStart = productWeekContext.weekStart;
    const target = { isDefault: false, weekStart };
    const days = labelDay === 'every-day' ? [0, 1, 2, 3, 4, 5, 6] : [labelDay];
    const saved: Device[] = [];
    const failed: Device[] = [];
    for (const device of labels) {
      const fit = fits.get(device.id);
      if (!fit || !canTake(fit)) continue;
      try {
        const shown = productWeekSchedules.find(sc => sc.deviceId === device.id);
        // A week without its own schedule gets a copy of what it shows first
        await api.ensureWeekCopy(weekStart, device.id, shown);
        const before = pageMrns(shown, fit.daypart, days);
        if (placement === 'clear') {
          for (const mrn of before) {
            await api.removeScheduleItemOnDays(target, device.id, fit.daypart, mrn, days);
          }
        }
        // On another daypart's page (a label's only page), it follows the picked daypart's days
        const toAdd = { ...item, followsDaypart: fit.daypart !== daypart ? daypart : item.followsDaypart };
        // A custom product: the section picked in its sheet, else the one adding it on the page uses
        if (item.servedAt) {
          const pick = pickVariant(item, customAddDaypart(item, fit.daypart, daypart), item.variant?.section !== undefined ? new Set([item.variant.section]) : undefined);
          toAdd.variant = pick.kind === 'inferred' ? pick.variant : null;
        }
        // A custom product added for Every day starts on the days it's offered
        const custom = isCustomItem(item);
        const addDays = custom && labelDay === 'every-day' ? days.filter(d => customOfferedOn(toAdd, d, fit.daypart)) : days;
        await api.addScheduleItems(target, device.id, fit.daypart, [toAdd], addDays, custom ? addDays : []);
        if (placement === 'top') {
          // The page's whole order (every day), with the new item first
          const order = pageMrns(shown, fit.daypart, [0, 1, 2, 3, 4, 5, 6]);
          await api.reorderScheduleItems(target, device.id, fit.daypart, [item.mrn, ...order.filter(m => m !== item.mrn)]);
        }
        if (live) { recordLabelChange(device.id); sendNow(device.id); }
        saved.push(device);
      } catch (e) {
        console.error('Adding to label failed', device.id, e);
        failed.push(device);
      }
    }
    setLabelsVersion(v => v + 1);
    setLastPickedLabelId(null);
    // The picker shows each label's result; its notice comes when that's closed
    return { saved, failed, live };
  }, [selectedItem, productWeekContext, labelDay, productWeekSchedules, selectedCycleWeek]);

  // Weeks after next are planned in Schedule, opened on the week after next
  const handlePlanAnotherWeek = useCallback(() => {
    handleQuickActionSelect('smart-labels');
    setScheduleOpen(true);
    setLabelWeekOffset(2);
    setIsDefaultWeekSelected(false);
  }, [handleQuickActionSelect]);

  const handleAddFromProductSheet = useCallback((item: MenuItem) => {
    setProductSheetItem(null);
    setSelectedItem(item);
    setShowLabelPicker(true);
  }, []);

  // Takes a product off the labels, or moves it to another section there, as its section changes said.
  // The product is already saved, so a label that fails is named rather than stopping the rest.
  const applyLabelChanges = useCallback(async (mrn: string, { remove, move }: LabelChanges) => {
    const today = new Date().getDay();
    const send = new Set<string>();
    const failed = new Set<string>();
    const off = new Set<string>();
    const run = async (p: LabelPlacement, change: () => Promise<void>) => {
      try {
        await change();
        if (p.current && p.days.includes(today)) send.add(p.deviceId);
        return true;
      } catch (e) {
        console.error('Changing a label failed', p.deviceId, e);
        failed.add(p.label);
        return false;
      }
    };
    for (const p of remove) {
      if (await run(p, () => api.removePlacement(p.scheduleId, p.page, mrn, p.days))) off.add(p.deviceId);
    }
    for (const { placement: p, variant } of move) {
      await run(p, () => api.setPlacementVariant(p.scheduleId, p.page, mrn, p.days, variant));
    }
    send.forEach(id => { recordLabelChange(id); sendNow(id); });
    setLabelsVersion(v => v + 1);
    await refreshCurrentWeek().catch(() => {});
    if (failed.size > 0) showSaveNotice(`Product saved, but these labels could not be changed: ${[...failed].join(', ')}`);
    else if (off.size > 0) showSaveNotice(`Saved · taken off ${off.size} ${off.size === 1 ? 'label' : 'labels'}`);
  }, [refreshCurrentWeek]);

  // Create or edit a custom product, reload, and show the saved product in the sheet
  const handleSaveProduct = useCallback(async (input: ProductInput, item: MenuItem | null, labels?: LabelChanges) => {
    let saved: MenuItem | null;
    if (item && !isCustomItem(item)) {
      // Linked to a source: save what differs from the source as local values
      const source = item.source ?? valuesOf(item);
      const next: ProductValues = {
        name: input.name.trim(),
        description: input.enticingDescription || input.description || null,
        price: input.price ?? source.price,
        calories: input.calories ?? source.calories,
        ingredients: input.ingredients ?? '',
        allergens: input.allergens ?? '',
        icons: input.icons ?? [],
        nutrition: input.nutrition ?? source.nutrition,
        dayparts: input.dayparts ?? [],
      };
      await api.setLocalValues(item.mrn, localDiff(source, next));
      if (input.displayName !== undefined) await api.setDisplayName(item.mrn, input.displayName);
      const updated = await api.getMenuItems();
      setMenuItems(updated);
      saved = updated.find(i => i.mrn === item.mrn) ?? null;
    } else if (item) {
      await api.updateCustomProduct(item.mrn, input);
      if (labels && labels.remove.length + labels.move.length > 0) await applyLabelChanges(item.mrn, labels);
      const updated = await api.getMenuItems();
      setMenuItems(updated);
      saved = updated.find(i => i.mrn === item.mrn) ?? null;
    } else {
      saved = await createMenuItem(input);
    }
    setCreatingProduct(false);
    setProductSheetItem(saved);
    return saved;
  }, [createMenuItem, applyLabelChanges]);

  // Display name for any product (Webtrition ones only change it here)
  const handleSaveDisplayName = useCallback(async (item: MenuItem, displayName: string) => {
    await api.setDisplayName(item.mrn, displayName);
    const updated = await api.getMenuItems();
    setMenuItems(updated);
    setProductSheetItem(updated.find(i => i.mrn === item.mrn) ?? item);
  }, []);

  // One variant's local values (only what differs from the product); keeps the sheet on that variant
  const handleSaveVariant = useCallback(async (item: MenuItem, variant: ProductVariant, local: Partial<Record<VariantField, string>>) => {
    await api.setVariantLocalValues(item.mrn, variant.stationId, variant.mealPeriodId, local);
    const updated = await api.getMenuItems();
    setMenuItems(updated);
    setProductSheetItem(updated.find(i => i.mrn === item.mrn) ?? item);
  }, []);

  // Open a label the product is on, with the product searched in Available Items
  const handleOpenLabelFromProductSheet = useCallback((device: Device, daypart: string) => {
    const item = productSheetItem;
    setProductSheetItem(null);
    setDeviceItemSearch(item?.name.trim() ?? '');
    setSelectedDevice(device);
    setWorkflowDaypart(daypart);
    setDeviceWeekContext(productWeekContext);
    setLabelFromPicker(false);
    setShowDeviceWorkflow(true);
  }, [productSheetItem, productWeekContext]);

  const handleCustomize = useCallback(() => {
    setShowCustomizeModal(true);
  }, []);

  const handleSaveQuickActionConfigs = useCallback((configs: QuickActionConfig[]) => {
    setQuickActionConfigs(configs);
    const toSave = configs.map(c => ({ id: c.id, visible: c.visible, order: c.order }));
    localStorage.setItem('quickActionConfigs', JSON.stringify(toSave));
  }, []);

  // MOCKUP: on a tablet (lib/tablet.ts). Pages start at the top without the header bar, or under the
  // strip that says who's there. Locking closes what needed the sign-in and goes back to its own store.
  const tablet = useTablet();
  useEffect(() => {
    const strip = tablet.on && tablet.mode !== 'everyday' ? 3.5 : 0;
    document.documentElement.style.setProperty('--app-top', `${(tablet.bare ? 0 : 4) + strip}rem`);
  }, [tablet.on, tablet.bare, tablet.mode]);
  const tabletStore = tablet.on ? tablet.tablet?.storeId : undefined;
  useEffect(() => {
    if (!tablet.needsLogin) return;
    setIsSidebarOpen(false);
    setShowLocationModal(false);
    setShowSiteSettings(false);
    setShowCustomizeModal(false);
    setCreatingProduct(false);
    if (tabletStore) setSelectedStore(tabletStore);
  }, [tablet.needsLogin, tabletStore]);
  const onTabletPage = selectedQuickAction === 'smart-labels' || (selectedQuickAction === 'products' && tablet.can.products);
  useEffect(() => {
    if (tablet.can.products) return;
    setProductSheetItem(null);
    setShowLabelPicker(false);
  }, [tablet.can.products]);
  useEffect(() => {
    if (tablet.needsLogin && !onTabletPage) switchQuickAction('smart-labels');
  }, [tablet.needsLogin, onTabletPage, switchQuickAction]);

  return (
    <SiteSettingsContext.Provider value={siteSettings}>
    <div className={theme}>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white">
        {!tablet.bare && <Navigation
          onShowMe={handleShowMe}
          notifications={notifications}
          setNotifications={setNotifications}
          leavingStations={leavingStations}
          onReviewStations={reviewLeavingStations}
          onRestoreStation={keepStation}
          theme={theme}
          setTheme={setTheme}
          onMenuClick={() => setIsSidebarOpen(true)}
          onOpenSettings={() => setShowSiteSettings(true)}
          locationModalOpen={showLocationModal}
          onLocationModalChange={setShowLocationModal}
          concepts={concepts}
          companies={companies}
          stores={stores}
          selectedConcept={selectedConcept}
          selectedCompany={selectedCompany}
          selectedStore={selectedStore}
          expandedConcept={expandedConcept}
          expandedCompany={expandedCompany}
          onExpandConcept={setExpandedConcept}
          onExpandCompany={setExpandedCompany}
          isMultiDomainUser={isMultiDomainUser}
          selectedSecondaryDomain={selectedSecondaryDomain}
          onResetLocation={guardLeave(() => {
            setSelectedConcept(null);
            setSelectedCompany(null);
            setSelectedStore(null);
            setExpandedConcept(null);
            setExpandedCompany(null);
            setLocationChangeInfo({ label: 'WAND', path: [] });
            setLocationChangeTrigger(t => t + 1);
          })}
          loadingLocations={loadingLocations}
          onSelectConcept={guardLeave((id: string) => {
            setSelectedConcept(id);
            setSelectedCompany(null);
            setSelectedStore(null);
            setExpandedConcept(id);
            setExpandedCompany(null);
            const c = concepts.find(c => c.id === id);
            setLocationChangeInfo({ label: c?.name || 'Concept', path: [] });
            setLocationChangeTrigger(t => t + 1);
          })}
          onSelectCompany={guardLeave((id: string) => {
            setSelectedCompany(id);
            setSelectedStore(null);
            setExpandedCompany(id);
            const co = companies.find(c => c.id === id);
            const cName = concepts.find(c => c.id === selectedConcept)?.name || '';
            setLocationChangeInfo({ label: cName, path: [co?.name || 'Company'] });
            setLocationChangeTrigger(t => t + 1);
          })}
          onSelectStore={guardLeave((id: string) => {
            setSelectedStore(id);
            const s = stores.find(s => s.id === id);
            const cName = concepts.find(c => c.id === selectedConcept)?.name || '';
            setLocationChangeInfo({ label: cName, path: [s?.name || 'Store'] });
            setLocationChangeTrigger(t => t + 1);
          })}
          onSelectOtherStore={guardLeave((storeId: string) => {
            const s = stores.find(s => s.id === storeId);
            const co = companies.find(c => c.id === s?.companyId);
            const con = concepts.find(c => c.id === co?.conceptId);
            setSelectedConcept(con?.id || null);
            setSelectedCompany(co?.id || null);
            setSelectedStore(storeId);
            setExpandedConcept(con?.id || null);
            setExpandedCompany(co?.id || null);
            setLocationChangeInfo({ label: con?.name || 'Concept', path: [s?.name || 'Store'] });
            setLocationChangeTrigger(t => t + 1);
          })}
          onSelectOtherConcept={guardLeave((conceptId: string) => {
            if (selectedSecondaryDomain && conceptId === selectedSecondaryDomain.concept.id) {
              setSelectedConcept(conceptId);
              setSelectedCompany(null);
              setSelectedStore(null);
              setExpandedConcept(conceptId);
              setExpandedCompany(null);
              setLocationChangeInfo({ label: selectedSecondaryDomain.concept.name, path: [] });
              setLocationChangeTrigger(t => t + 1);
            }
          })}
          onSelectOtherCompany={guardLeave((companyId: string) => {
            if (selectedSecondaryDomain) {
              const co = selectedSecondaryDomain.companies.find(c => c.id === companyId);
              if (co) {
                setSelectedConcept(selectedSecondaryDomain.concept.id);
                setSelectedCompany(companyId);
                setSelectedStore(null);
                setExpandedConcept(selectedSecondaryDomain.concept.id);
                setExpandedCompany(companyId);
                setLocationChangeInfo({ label: selectedSecondaryDomain.concept.name, path: [co.name] });
                setLocationChangeTrigger(t => t + 1);
              }
            }
          })}
        />}
        <TabletStrip />

        <Sidebar
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          onOpenSettings={() => setShowSiteSettings(true)}
          quickActionConfigs={quickActionConfigs}
          selectedQuickAction={selectedQuickAction}
          onActionSelect={handleQuickActionSelect}
          locationName={navName}
          locationLevel={navLevel}
          onChangeLocation={() => setShowLocationModal(true)}
        />

        <div className="w-full mx-auto">
          <main className="pt-app">
            <TabletTop />
            {/* With Products off there's one page, so nothing to pick from */}
            {tablet.can.products && <QuickActionBar
              selectedAction={selectedQuickAction}
              onActionSelect={handleQuickActionSelect}
              devices={devices}
              retailLabels={retailLabels}
              menuItems={menuItems}
              onCustomize={tablet.needsLogin ? undefined : handleCustomize}
              actionConfigs={tablet.needsLogin
                ? quickActionConfigs.filter(c => c.id === 'smart-labels' || c.id === 'products').map(c => ({ ...c, visible: true }))
                : quickActionConfigs}
            />}

            <div className="mx-auto px-4 sm:px-6 lg:px-8 py-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                  <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">
                    {selectedQuickAction === 'smart-labels' ? 'Smart Labels' :
                     selectedQuickAction === 'products' ? 'Products' :
                     selectedQuickAction === 'groups' ? 'Groups' :
                     selectedQuickAction === 'signage' ? 'Signage' :
                     selectedQuickAction === 'retail-labels' ? 'Retail Labels' :
                     selectedQuickAction === 'activity' ? 'Activity' : 'Displays'}
                  </h2>
                  {selectedQuickAction === 'products' && (
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-gray-800 border rounded-lg shadow-sm border-brand">
                      <Database className="h-4 w-4 text-brand" />
                      <span className="text-sm font-medium text-brand">{sourceSystem().name}</span>
                      <RefreshAge refresh={productRefresh} />
                    </div>
                  )}
                </div>

                {selectedQuickAction === 'products' && (
                  <div className="flex items-center gap-2">
                    <ProductRefreshButton refresh={productRefresh} />
                    {!tablet.needsLogin && <button
                      onClick={() => setCreatingProduct(true)}
                      data-guide="create-product"
                      className="flex items-center gap-2 h-12 px-4 text-sm font-medium rounded-lg transition-colors border border-brand bg-white text-brand-action-dark hover:bg-sky-50 dark:bg-gray-800 dark:text-brand-light dark:hover:bg-sky-900/30"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Create Product</span>
                    </button>}
                  </div>
                )}
              </div>

              {selectedQuickAction !== 'groups' && (
              <MenuFilters
                viewMode={selectedQuickAction === 'smart-labels' ? labelViewMode : viewMode}
                setViewMode={selectedQuickAction === 'smart-labels'
                  ? (m) => setLabelViewMode(m === 'grid' ? 'grid' : 'list')
                  : setViewMode}
                searchValue={searchValue}
                setSearchValue={setSearchValue}
                selectedQuickAction={selectedQuickAction}
                activeFilters={activeFilters}
                onToggleFilterSidebar={() => setIsFilterSidebarOpen(!isFilterSidebarOpen)}
                isFilterSidebarOpen={isFilterSidebarOpen}
                menuItems={menuItems}
                onScanLookup={selectedQuickAction === 'smart-labels' ? handleScanLookup
                  : selectedQuickAction === 'retail-labels' ? handleRetailScan : undefined}
                nfcSupported={selectedQuickAction === 'smart-labels' || selectedQuickAction === 'retail-labels'}
                nfcScanning={nfc.scanning}
                onNfcStart={nfc.startScan}
                onNfcStop={nfc.stopScan}
                weekControl={
                  <ProductWeekPicker
                    weeks={productWeeks}
                    value={selectedCycleWeek}
                    onChange={setSelectedCycleWeek}
                    onPlanAnother={handlePlanAnotherWeek}
                  />
                }
                scheduleOpen={scheduleOpen}
                onToggleSchedule={handleToggleSchedule}
                scheduleGapCount={weekGapCount}
                scheduleContextLabel={scheduleContextLabel}
                scheduleDaypart={selectedDaypart}
              />
              )}

              <div className="flex gap-6 min-h-[calc(100vh-280px)]">
                {selectedQuickAction === 'products' && (
                  <FilterSidebar
                    isOpen={isFilterSidebarOpen}
                    onClose={() => setIsFilterSidebarOpen(false)}
                    activeFilters={activeFilters}
                    onFiltersChange={handleFiltersChange}
                    menuItems={productWeekItems}
                    filteredCount={filteredItemCount}
                    // Reviewing products no longer on the menu reaches past the week
                    totalCount={activeFilters.some(f => f.type === 'menu_status' && f.selectedValues[0] === 'archived') ? archivedItems.length
                      : activeFilters.some(f => f.type === 'menu_status') ? menuItems.length : productWeekItems.length}
                    labelDaysByMrn={productLabelDays}
                    usageWeekLabel={formatWeekRange(getWeekStartString(selectedCycleWeek))}
                    weekOffset={selectedCycleWeek}
                    refreshTags={refreshTags}
                  />
                )}

                {selectedQuickAction === 'retail-labels' && (
                  <RetailLabelFilters
                    isOpen={isFilterSidebarOpen}
                    onClose={() => setIsFilterSidebarOpen(false)}
                    activeFilters={activeFilters}
                    onFiltersChange={handleFiltersChange}
                    labels={retailLabels}
                    facts={retailFacts}
                    groups={retailGroups}
                    filteredCount={shownRetailLabels.length}
                  />
                )}

                {selectedQuickAction === 'smart-labels' && (
                  <SmartLabelFilters
                    isOpen={isFilterSidebarOpen}
                    onClose={() => setIsFilterSidebarOpen(false)}
                    activeFilters={activeFilters}
                    onFiltersChange={handleFiltersChange}
                    placements={placements}
                  />
                )}

                <div className="flex-1 min-w-0">
                  {selectedQuickAction === 'smart-labels' ? (
                    <div className="space-y-4">
                      {/* Same day + daypart pickers as the schedule bar, for this week */}
                      {!scheduleOpen && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <DayPicker
                            value={labelDay}
                            onChange={setLabelDay}
                            weekStart={getWeekStartString(0)}
                            gapsByDay={gapsByDay}
                          />
                          {/* Grid cards show every daypart, so only the list needs one picked */}
                          {labelViewMode === 'list' && (
                            <DaypartPicker
                              value={selectedDaypart}
                              onChange={setSelectedDaypart}
                              dayparts={labelDayparts}
                            />
                          )}
                          {visibleLabels.length > 0 && (
                            <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">{reviewedShownCount}</span> of {visibleLabels.length} reviewed
                            </span>
                          )}
                        </div>
                      )}
                      {scheduleOpen && (
                        <WeekScheduleBar
                          selectedWeekOffset={labelWeekOffset}
                          isDefaultSelected={isDefaultWeekSelected}
                          onSelectWeek={handleLabelWeekChange}
                          onSelectDefault={handleSelectDefaultWeek}
                          overrideWeekStarts={overrideWeekStartSet}
                          recurringSchedules={recurringSchedules}
                          clipboardActive={weekClipboard !== null}
                          onCopy={handleCopyWeek}
                          onPaste={handlePasteWeek}
                          onRepeat={() => askWeekAction(() => setRepeatOpen(true))}
                          onEmpty={handleEmptyWeek}
                          onReset={handleResetWeek}
                          ownLabelCount={ownWeekSchedules.length}
                          onClose={closeSchedule}
                          loadingSchedules={loadingSchedules}
                          differingLabelCount={differingLabelCount}
                          totalLabelCount={devices.length}
                          selectedDay={labelDay}
                          onSelectDay={setLabelDay}
                          selectedDaypart={selectedDaypart}
                          onSelectDaypart={setSelectedDaypart}
                          dayparts={labelDayparts}
                          hideDaypart={labelViewMode === 'grid'}
                          gapsByDay={gapsByDay}
                          reviewedCount={reviewedShownCount}
                          shownLabelCount={visibleLabels.length}
                        />
                      )}
                      {labelViewMode === 'list' ? (
                        <SmartLabelList
                          loading={loadingDevices}
                          error={deviceError}
                          devices={devices}
                          onDeviceSelect={(device, daypart) => handleDeviceSelect(device, daypart)}
                          searchValue={searchValue}
                          selectedDaypart={selectedDaypart}
                          selectedPlacements={selectedPlacementIds}
                          selectedWeekStart={isDefaultWeekSelected ? null : getWeekStartString(labelWeekOffset)}
                          weekSchedules={effectiveSchedules}
                          defaultSchedules={scheduleOpen && !isDefaultWeekSelected ? defaultsThatWeek : undefined}
                          selectedDay={labelDay}
                          reviewedIds={reviewedLabelIds}
                          lastOpenedId={lastOpenedLabelId}
                          shownOnDay={shownOnDay}
                          productOf={productOf}
                          substituteOf={substituteOf}
                        />
                      ) : (
                        <SmartLabelGrid
                          loading={loadingDevices}
                          error={deviceError}
                          devices={devices}
                          onDeviceSelect={(device, daypart) => handleDeviceSelect(device, daypart)}
                          searchValue={searchValue}
                          selectedPlacements={selectedPlacementIds}
                          weekSchedules={effectiveSchedules}
                          showGaps={scheduleOpen}
                          selectedDay={labelDay}
                          isThisWeek={!isDefaultWeekSelected && labelWeekOffset === 0}
                          reviewedIds={reviewedLabelIds}
                          lastOpenedId={lastOpenedLabelId}
                          shownOnDay={shownOnDay}
                          productOf={productOf}
                          substituteOf={substituteOf}
                        />
                      )}
                    </div>
                  ) : selectedQuickAction === 'products' ? (
                    <div>
                      <MenuItems
                        loading={loading}
                        error={error}
                        menuItems={menuItems}
                        archivedItems={archivedItems}
                        weekItems={productWeekItems}
                        weekLabel={formatWeekRange(getWeekStartString(selectedCycleWeek))}
                        onFiltersChange={handleFiltersChange}
                        onOpenFilters={() => setIsFilterSidebarOpen(true)}
                        viewMode={viewMode}
                        setSelectedItem={(item) => {
                          setSelectedItem(item);
                        }}
                        setShowDeviceModal={setShowLabelPicker}
                        setWorkflowType={() => {}}
                        devices={devices}
                        searchValue={searchValue}
                        activeFilters={activeFilters}
                        onFilteredCountChange={setFilteredItemCount}
                        refreshTags={refreshTags}
                        leavingStations={leavingStations}
                        onKeepStation={keepStation}
                        onRemoveStation={removeStation}
                        onNameStation={nameStation}
                        onOpen={setProductSheetItem}
                        lastOpenedMrn={lastOpenedProductMrn}
                        labelDaysByMrn={productLabelDays}
                        labelUseByMrn={productLabelUse}
                        selectedCycleWeek={selectedCycleWeek}
                      />
                    </div>
                  ) : selectedQuickAction === 'retail-labels' ? (
                    <RetailLabelList
                      loading={loadingDevices}
                      error={deviceError}
                      total={retailLabels.length}
                      labels={shownRetailLabels}
                      groupNames={retailGroupNames}
                      filtered={activeFilters.length > 0}
                    />
                  ) : selectedQuickAction === 'groups' ? (
                    <GroupsPage devices={[...devices, ...retailLabels]} />
                  ) : (
                    <div className="text-center py-20">
                      <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-400 mb-2">
                        {selectedQuickAction.charAt(0).toUpperCase() + selectedQuickAction.slice(1).replace('-', ' ')}
                      </h3>
                      <p className="text-gray-500 dark:text-gray-500">Coming soon</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </main>
        </div>


        {showSiteSettings && (
          <SiteSettingsPage
            settings={siteSettings}
            onSave={async (next) => {
              await api.saveSiteSettings(SITE_ID, next);
              setSiteSettings(next);
            }}
            onClose={() => setShowSiteSettings(false)}
          />
        )}

        <ProductRefreshSheet
          refresh={productRefresh}
          devices={devices}
          onShowProduct={handleShowRefreshedProduct}
          onPlaceOnLabel={handlePlaceRefreshedProduct}
        />

        <CustomizeQuickActionsModal
          isOpen={showCustomizeModal}
          onClose={() => setShowCustomizeModal(false)}
          actions={quickActionConfigs}
          onSave={handleSaveQuickActionConfigs}
        />

        {showDeviceWorkflow && selectedDevice && (
          <div className="fixed inset-x-0 top-app bottom-0 z-40">
          <DeviceFirstWorkflow
            devices={devices}
            menuItems={menuItems}
            preSelectedDevice={projectedWorkflowDevice ?? selectedDevice}
            preSelectedDaypart={workflowDaypart}
            initialItemSearch={deviceItemSearch}
            weekStart={deviceWeekContext?.weekStart ?? null}
            // A recurring week is edited in its first week; editing a later one gives that week its own schedule
            repeatsEvery={deviceId => contextWeekSchedules.find(s => s.deviceId === deviceId && s.isRecurring)?.recurrenceWeeks ?? null}
            onResetWeek={tablet.can.weeks && openLabelOwnWeek && deviceWeekContext!.weekStart! >= getWeekStartString(0) ? askResetLabel : undefined}
            weekContextLabel={deviceWeekContext?.label}
            weekContextNote={weekContextNote}
            initialDay={labelDay}
            onDayChange={setLabelDay}
            onDaypartChange={d => {
              setWorkflowDaypart(d);
              if (d && selectedQuickAction === 'smart-labels') setSelectedDaypart(d);
            }}
            labelNav={labelNav}
            animateIn={!steppingLabels}
            draftKey={`${selectedDevice.id}|${draftContext}`}
            substitutions={savedSubstitutions}
            substituteWeek={substituteWeek}
            placesFor={placesFor}
            onSubstitute={queueSubstitution}
            onLocalChange={queueLocalChange}
            onItemDaysChange={queueItemDays}
            autoFill={workflowAutoFill}
            onAutoFillChange={queueAutoFill}
            onImagesChange={deviceWeekContext ? queueImages : undefined}
            storedToggles={storedDayToggles}
            onAddItems={queueAddItems}
            onSetItemVariant={queueSetVariant}
            initialFilters={(() => {
              // A section picked in a custom product's sheet: used in any daypart
              if (labelFromPicker && selectedItem?.variant?.section !== undefined) {
                return { mrn: selectedItem.mrn, station: '', daypart: '', section: selectedItem.variant.section };
              }
              const v = labelFromPicker && selectedItem?.variant ? findVariant(selectedItem, selectedItem.variant) : undefined;
              return v ? { mrn: selectedItem!.mrn, station: v.station, daypart: v.daypart } : null;
            })()}
            onRemoveItem={queueRemoveItem}
            onReorderItems={queueReorder}
            onClose={() => {
              setShowDeviceWorkflow(false);
              setDeviceItemSearch('');
              setSelectedDevice(null);
              setSteppingLabels(false);
              // Back to the picker or the grid, with the label you were on brought into view
              const lastId = labelFromPicker ? lastPickedLabelId : lastOpenedLabelId;
              if (labelFromPicker) {
                setLabelFromPicker(false);
                setShowLabelPicker(true);
              }
              if (lastId) {
                requestAnimationFrame(() => {
                  document.querySelector(`[data-label-id="${CSS.escape(lastId)}"]`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                });
              }
            }}
            onRenameDevice={tablet.needsLogin ? undefined : async (deviceId, name) => {
              await api.setDeviceName(deviceId, name);
              const updatedDevices = await api.getDevices();
              setDevices(updatedDevices);
              setSelectedDevice(prev => (prev && prev.id === deviceId ? updatedDevices.find(d => d.id === deviceId) ?? prev : prev));
            }}
            setNotifications={setNotifications}
            onCreateMenuItem={tablet.needsLogin ? undefined : async (data) => {
              try {
                return await createMenuItem(data);
              } catch (err) {
                console.error('Error creating menu item from device page:', err);
                return null;
              }
            }}
          />
          </div>
        )}

        <ProductSheet
          onOpenProduct={setProductSheetItem}
          item={openProduct}
          creating={creatingProduct}
          readOnly={tablet.needsLogin}
          weekOffset={selectedCycleWeek}
          labelDays={productSheetItem ? productLabelDays.get(productSheetItem.mrn) : undefined}
          labelUse={productSheetItem ? productLabelUse.get(productSheetItem.mrn) : undefined}
          devices={devices}
          menuItems={menuItems}
          onClose={() => { setProductSheetItem(null); setCreatingProduct(false); }}
          onSave={handleSaveProduct}
          onSaveDisplayName={handleSaveDisplayName}
          onSaveVariant={handleSaveVariant}
          onAddToLabel={handleAddFromProductSheet}
          onOpenLabel={handleOpenLabelFromProductSheet}
          weekStateOf={productWeekStateOf}
          loadSchedule={loadProductSchedule}
          loadPlacements={loadPlacements}
        />

        <LabelPickerSheet
          item={showLabelPicker ? selectedItem : null}
          devices={devices}
          placements={placements}
          loading={loadingDevices}
          error={deviceError}
          initialDaypart={selectedDaypart}
          weekStart={productWeekContext.weekStart}
          weekLabel={productWeekContext.label}
          day={labelDay}
          onDayChange={setLabelDay}
          onPick={handleLabelPickedForItem}
          onClose={() => { nfc.stopScan(); setPickerScan(null); setShowLabelPicker(false); }}
          nfcScanning={nfc.scanning}
          onNfcStart={nfc.startScan}
          onNfcStop={nfc.stopScan}
          scannedTag={pickerScan}
          onScanHandled={() => setPickerScan(null)}
          weekSchedules={productWeekSchedules}
          viewMode={labelViewMode}
          lastOpenedId={lastPickedLabelId}
          shownOnDay={shownOnDay}
          onViewModeChange={setLabelViewMode}
          onSaveToLabels={labelDay === 'every-day' && !tablet.can.weeks ? undefined : handleSaveToLabels}
        />

        <GuideSpotlight />
        <TabletScreens stores={stores} />
        {!showSiteSettings && <PendingChangesBar openDeviceId={showDeviceWorkflow ? selectedDevice?.id : undefined} />}
        {weekAction && <WeekActionDialog key={weekAction.title} action={weekAction} onClose={closeWeekAction} />}
        {repeatOpen && (
          <RepeatWeekDialog
            weekName={weekInText(actionWeek)}
            weekStart={actionWeek}
            labelCount={effectiveSchedules.length}
            current={startsHere ? { every: startsHere.recurrenceWeeks ?? 2, until: startsHere.repeatUntil ?? null } : null}
            onRepeat={handleRepeatWeek}
            onStop={weekRepeats.length > 0 ? handleStopRepeat : undefined}
            onClose={closeRepeat}
          />
        )}
        <PendingChangesSheet
          devices={devices}
          leaving={leaveTarget && {
            onStay: () => setLeaveTarget(null),
            onLeave: () => {
              const go = leaveTarget;
              setLeaveTarget(null);
              setShowDeviceWorkflow(false);
              setSelectedDevice(null);
              setLabelFromPicker(false);
              go();
            },
          }}
        />
      </div>
      <LocationChangeOverlay
        locationLabel={locationChangeInfo.label}
        locationPath={locationChangeInfo.path}
        trigger={locationChangeTrigger}
      />
      <ScrollToTopButton />
    </div>
    </SiteSettingsContext.Provider>
  );
}

export default App
