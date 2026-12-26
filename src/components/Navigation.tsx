import { useState, useRef, useEffect } from 'react';
import { leavingText, type LeavingStation } from '../lib/stationLeaving';
import { ArrowUp, Bell, Search, BookOpen, Sun, Moon, Laptop, Menu, CheckCircle, Wand2, Map as MapIcon, ChevronDown, Loader2, Building2, Building, Settings, Store as StoreIcon } from 'lucide-react';
import { Theme } from '../types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LocationSelectionModal } from './LocationSelectionModal';
import { UserGuideSheet } from './UserGuideSheet';
import { unseenUpdates, markUpdatesSeen } from '@/lib/userGuide';
import { levelIconColor } from '@/lib/levelColors';
import type { DemoSecondaryDomain } from '../services/mockData';
import type { GuideShowMe } from '../lib/userGuide';

interface NavigationProps {
  // User guide → Show me: open the screen an update is about
  onShowMe?: (showMe: GuideShowMe) => void;
  notifications: number;
  // One notice per station leaving the menu, and per one removed from Auto Fill
  leavingStations?: LeavingStation[];
  onReviewStations?: () => void;
  onRestoreStation?: (station: LeavingStation) => void;
  setNotifications: (count: number) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  onMenuClick: () => void;
  // Gear menu → Site settings
  onOpenSettings?: () => void;
  // Full location selector, also opened from the side panel's location card
  locationModalOpen: boolean;
  onLocationModalChange: (open: boolean) => void;
  concepts?: any[];
  companies?: any[];
  stores?: any[];
  selectedConcept?: string | null;
  selectedCompany?: string | null;
  selectedStore?: string | null;
  expandedConcept?: string | null;
  expandedCompany?: string | null;
  onSelectConcept?: (conceptId: string) => void;
  onSelectCompany?: (companyId: string) => void;
  onSelectStore?: (storeId: string) => void;
  onExpandConcept?: (conceptId: string | null) => void;
  onExpandCompany?: (companyId: string | null) => void;
  onResetLocation?: () => void;
  loadingLocations?: boolean;
  onSelectOtherStore?: (storeId: string) => void;
  onSelectOtherConcept?: (conceptId: string) => void;
  onSelectOtherCompany?: (companyId: string) => void;
  isMultiDomainUser?: boolean;
  selectedSecondaryDomain?: DemoSecondaryDomain | null;
}

export function Navigation({
  onShowMe,
  notifications,
  leavingStations = [],
  onReviewStations,
  onRestoreStation,
  setNotifications,
  theme,
  setTheme,
  onMenuClick,
  onOpenSettings,
  locationModalOpen,
  onLocationModalChange,
  concepts = [],
  companies = [],
  stores = [],
  selectedConcept,
  selectedCompany,
  selectedStore,
  expandedConcept,
  expandedCompany,
  onSelectConcept,
  onSelectCompany,
  onSelectStore,
  onExpandConcept,
  onExpandCompany,
  onResetLocation,
  loadingLocations = false,
  onSelectOtherStore,
  onSelectOtherConcept,
  onSelectOtherCompany,
  isMultiDomainUser = false,
  selectedSecondaryDomain = null,
}: NavigationProps) {
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [showNotificationsMenu, setShowNotificationsMenu] = useState(false);
  const [dismissedNotices, setDismissedNotices] = useState<string[]>([]);
  const noticeId = (s: LeavingStation) => `${s.key}|${s.state === 'removed' ? 'removed' : 'leaving'}`;
  const notices = leavingStations.filter(s => !dismissedNotices.includes(noticeId(s)));
  const noticeCount = notifications + notices.length;
  // User guide: a dot on the button until new What's new entries have been seen
  const [showGuide, setShowGuide] = useState(false);
  const [guideNewIds, setGuideNewIds] = useState<Set<string>>(() => new Set(unseenUpdates().map(u => u.id)));
  const [guideHasNew, setGuideHasNew] = useState(() => unseenUpdates().length > 0);
  const openGuide = () => {
    setGuideNewIds(new Set(unseenUpdates().map(u => u.id)));
    markUpdatesSeen();
    setGuideHasNew(false);
    setShowGuide(true);
  };
  const [showDismissAllConfirm, setShowDismissAllConfirm] = useState(false);
  const [showStoreDropdown, setShowStoreDropdown] = useState(false);
  // Quick switch filter (same as Studio's): cleared whenever the dropdown closes
  const [quickFilter, setQuickFilter] = useState('');
  useEffect(() => {
    if (!showStoreDropdown) setQuickFilter('');
  }, [showStoreDropdown]);
  const [navSpinner, setNavSpinner] = useState(false);
  const storeDropdownRef = useRef<HTMLDivElement>(null);
  const dropdownScrollRef = useRef<HTMLDivElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [dropdownMinWidth, setDropdownMinWidth] = useState(0);

  useEffect(() => {
    if (!showStoreDropdown) return;
    if (triggerRef.current) {
      setDropdownMinWidth(triggerRef.current.offsetWidth);
    }
    if (!activeItemRef.current) return;
    const t = setTimeout(() => {
      activeItemRef.current?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => clearTimeout(t);
  }, [showStoreDropdown]);

  useEffect(() => {
    if (!showStoreDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        storeDropdownRef.current &&
        !storeDropdownRef.current.contains(e.target as Node)
      ) {
        setShowStoreDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showStoreDropdown]);

  const themeOptions = [
    { value: 'light', label: 'Light Mode', icon: Sun },
    { value: 'dark', label: 'Dark Mode', icon: Moon },
    { value: 'system', label: 'System Theme', icon: Laptop },
  ] as const;

  // Determine current navigation level
  const currentLevel: 'wand' | 'concept' | 'company' | 'store' = selectedStore
    ? 'store'
    : selectedCompany
      ? 'company'
      : selectedConcept
        ? 'concept'
        : 'wand';

  const triggerNavSpinner = () => {
    setNavSpinner(true);
    setTimeout(() => setNavSpinner(false), 600);
  };

  const getCurrentLabel = () => {
    if (currentLevel === 'wand') return 'WAND';
    if (currentLevel === 'concept') {
      const c = concepts.find((c) => c.id === selectedConcept);
      return c?.name || 'WAND';
    }
    if (currentLevel === 'company') {
      const c = companies.find((c) => c.id === selectedCompany);
      return c?.name || 'WAND';
    }
    // store
    const s = stores.find((s) => s.id === selectedStore);
    return s?.name || 'WAND';
  };

  const getCurrentIcon = () => {
    if (currentLevel === 'wand') return Wand2;
    if (currentLevel === 'concept') return Building2;
    if (currentLevel === 'company') return Building;
    return StoreIcon;
  };

  const CurrentIcon = getCurrentIcon();
  const isWandLevel = currentLevel === 'wand';

  // Drill-down items for the quick-select dropdown.
  // WAND/concept/company show children (one step down the hierarchy);
  // store shows siblings (stores in the same company) plus an "Other stores" group.
  const getDropdownItems = () => {
    if (currentLevel === 'wand') {
      return concepts.map((c) => ({
        id: c.id,
        name: c.name,
        type: 'concept' as const,
        icon: Building2,
      }));
    }
    if (currentLevel === 'concept') {
      return companies
        .filter((c) => c.conceptId === selectedConcept)
        .map((c) => ({
          id: c.id,
          name: c.name,
          type: 'company' as const,
          icon: Building,
        }));
    }
    if (currentLevel === 'company') {
      return stores
        .filter((s) => s.companyId === selectedCompany)
        .map((s) => ({
          id: s.id,
          name: s.name,
          type: 'store' as const,
          icon: StoreIcon,
        }));
    }
    // store level: sibling stores within the same company
    return stores
      .filter((s) => s.companyId === selectedCompany)
      .map((s) => ({
        id: s.id,
        name: s.name,
        type: 'store' as const,
        icon: StoreIcon,
      }));
  };

  const siblings = getDropdownItems();

  // Multi-domain "Other" sections — only shown when the user is multi-domain.
  // Each level shows nodes from the selected secondary domain that are outside
  // the current navigation context.
  const otherItems: { id: string; name: string; type: 'concept' | 'company' | 'store'; icon: any }[] = [];
  if (isMultiDomainUser && selectedSecondaryDomain) {
    if (currentLevel === 'wand' || currentLevel === 'concept') {
      otherItems.push({
        id: selectedSecondaryDomain.concept.id,
        name: selectedSecondaryDomain.concept.name,
        type: 'concept',
        icon: Building2,
      });
    }
    if (currentLevel === 'company') {
      otherItems.push(
        ...selectedSecondaryDomain.companies.map((c) => ({
          id: c.id,
          name: c.name,
          type: 'company' as const,
          icon: Building,
        })),
      );
    }
    if (currentLevel === 'store') {
      otherItems.push(
        ...selectedSecondaryDomain.stores.map((s) => ({
          id: s.id,
          name: s.name,
          type: 'store' as const,
          icon: StoreIcon,
        })),
      );
    }
  }

  const filterText = quickFilter.trim().toLowerCase();
  const matchesFilter = (item: { name: string }) =>
    !filterText || item.name.toLowerCase().includes(filterText);
  const shownSiblings = siblings.filter(matchesFilter);
  const shownOther = otherItems.filter(matchesFilter);

  const otherSectionTitle =
    currentLevel === 'company'
      ? 'Other Companies'
      : currentLevel === 'store'
        ? 'Other Stores'
        : 'Other Concepts';

  const handleSiblingSelect = (sibling: { id: string; type: 'concept' | 'company' | 'store' }) => {
    triggerNavSpinner();
    if (sibling.type === 'concept') {
      onSelectConcept?.(sibling.id);
    } else if (sibling.type === 'company') {
      onSelectCompany?.(sibling.id);
    } else {
      onSelectStore?.(sibling.id);
    }
    setShowStoreDropdown(false);
  };

  const handleOtherStoreSelect = (storeId: string) => {
    triggerNavSpinner();
    onSelectOtherStore?.(storeId);
    setShowStoreDropdown(false);
  };

  const handleOtherConceptSelect = (conceptId: string) => {
    triggerNavSpinner();
    onSelectOtherConcept?.(conceptId);
    setShowStoreDropdown(false);
  };

  const handleOtherCompanySelect = (companyId: string) => {
    triggerNavSpinner();
    onSelectOtherCompany?.(companyId);
    setShowStoreDropdown(false);
  };

  const handleOtherSelect = (item: { id: string; type: 'concept' | 'company' | 'store' }) => {
    if (item.type === 'concept') {
      handleOtherConceptSelect(item.id);
    } else if (item.type === 'company') {
      handleOtherCompanySelect(item.id);
    } else {
      handleOtherStoreSelect(item.id);
    }
  };

  // "Go to <parent>" at the top of the quick switch (replaces the old Home button)
  const parent: { name: string; go: () => void } | null =
    currentLevel === 'store' && selectedCompany
      ? {
          name: companies.find((c) => c.id === selectedCompany)?.name || 'company',
          go: () => onSelectCompany?.(selectedCompany),
        }
      : currentLevel === 'company' && selectedConcept
        ? {
            name: concepts.find((c) => c.id === selectedConcept)?.name || 'concept',
            go: () => onSelectConcept?.(selectedConcept),
          }
        : currentLevel === 'concept'
          ? { name: 'WAND', go: () => onResetLocation?.() }
          : null;

  const handleParent = () => {
    if (!parent) return;
    triggerNavSpinner();
    parent.go();
    setShowStoreDropdown(false);
  };

  return (
    <>
      <nav className="bg-brand-navy dark:bg-gray-950 shadow-sm fixed w-full z-[45] transition-colors">
        {/* Same spacing and sizes as Studio's AppShell header */}
        <div className="mx-auto px-2 sm:px-4 md:px-6">
          <div className="flex justify-between h-16">
            <div className="flex min-w-0 items-center gap-1 sm:gap-2">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open navigation"
                onClick={onMenuClick}
                className="h-9 w-9 flex-shrink-0 rounded-lg hover:bg-white/10 dark:hover:bg-gray-900"
              >
                <Menu className="h-5 w-5 text-gray-300 dark:text-gray-400" />
              </Button>

              {/* App name (style guide: App frame), hidden on phones to leave room for the location */}
              <div className="hidden flex-shrink-0 items-center gap-2 pl-1 sm:flex">
                <span className="text-base font-semibold text-white">OpHub</span>
                <span aria-hidden="true" className="ml-1 h-6 w-px bg-white/20" />
              </div>

              <div className="flex min-w-0 items-center gap-1">
                <div className="relative" ref={storeDropdownRef}>
                  <div className="flex items-center gap-1">
                    <button
                      ref={triggerRef}
                      onClick={() => setShowStoreDropdown(!showStoreDropdown)}
                      className="tap flex items-center gap-2 px-2 py-2 sm:px-3 text-white font-semibold text-base hover:bg-white/10 dark:hover:bg-gray-900 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {isWandLevel ? (
                        <img src={`${import.meta.env.BASE_URL}wand-level.webp`} alt="WAND" className="h-5 w-5 flex-shrink-0 object-contain" />
                      ) : (
                        <CurrentIcon className={`h-5 w-5 flex-shrink-0 ${levelIconColor(currentLevel, 'onDark')}`} />
                      )}
                      {getCurrentLabel()}
                      <ChevronDown className="h-4 w-4" />
                    </button>

                    {navSpinner && (
                      <Loader2 className="h-4 w-4 animate-spin text-white/70" />
                    )}
                  </div>

                  {showStoreDropdown && (
                    <Card ref={dropdownScrollRef} className="absolute top-full left-0 mt-2 w-72 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 max-h-96 overflow-y-auto" style={{ minWidth: dropdownMinWidth ? `${dropdownMinWidth}px` : undefined }}>
                      <CardContent className="p-2">
                        {parent && (
                          <button
                            onClick={handleParent}
                            className="flex w-full items-center gap-2 px-3 py-2 mb-1 text-sm font-medium text-sky-700 dark:text-sky-400 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"
                          >
                            <ArrowUp className="h-4 w-4 flex-shrink-0" />
                            <span className="truncate">Go to {parent.name}</span>
                          </button>
                        )}
                        <div className="relative px-1 pb-2">
                          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 -mt-1 text-gray-400" />
                          <Input
                            type="text"
                            autoFocus
                            aria-label="Filter locations"
                            placeholder="Filter locations..."
                            value={quickFilter}
                            onChange={(e) => setQuickFilter(e.target.value)}
                            className="h-9 pl-9 text-sm dark:bg-gray-700 dark:border-gray-600"
                          />
                        </div>
                        <div className="px-3 py-1 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide border-b border-gray-100 dark:border-gray-700 mb-1">
                          {currentLevel === 'wand'
                            ? 'Concepts'
                            : currentLevel === 'concept'
                              ? 'Companies'
                              : currentLevel === 'company'
                                ? 'Stores'
                                : 'Stores in Company'}
                        </div>
                        {loadingLocations && siblings.length === 0 && otherItems.length === 0 ? (
                          <div className="flex items-center justify-center py-6">
                            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                          </div>
                        ) : shownSiblings.length === 0 && shownOther.length === 0 ? (
                          <p className="text-sm text-gray-400 dark:text-gray-500 px-3 py-4 text-center">
                            {filterText ? 'No locations match that filter.' : 'No locations found.'}
                          </p>
                        ) : (
                          <>
                          {shownSiblings.map((sibling) => {
                            const SibIcon = sibling.icon;
                            const isActive =
                              (sibling.type === 'concept' && sibling.id === selectedConcept) ||
                              (sibling.type === 'company' && sibling.id === selectedCompany) ||
                              (sibling.type === 'store' && sibling.id === selectedStore);
                            return (
                              <Button
                                key={sibling.id}
                                ref={isActive ? activeItemRef : undefined}
                                title={sibling.name}
                                variant="ghost"
                                onClick={() => handleSiblingSelect(sibling)}
                                className={`flex justify-start gap-2 w-full px-3 py-2 text-sm rounded-md ${
                                  isActive
                                    ? 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-900/30 dark:text-sky-400 dark:hover:bg-sky-900/40'
                                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                                }`}
                              >
                                <SibIcon className={`h-4 w-4 flex-shrink-0 ${
                                  levelIconColor(sibling.type)
                                }`} />
                                <span className="truncate">{sibling.name}</span>
                              </Button>
                            );
                          })}
                          {shownOther.length > 0 && (
                            <>
                              <div className="px-3 py-1 mt-2 text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wide border-t border-gray-100 dark:border-gray-700 pt-2">
                                {otherSectionTitle}
                              </div>
                              {shownOther.map((s) => {
                                const SibIcon = s.icon;
                                const isActive =
                                  (s.type === 'concept' && s.id === selectedConcept) ||
                                  (s.type === 'company' && s.id === selectedCompany) ||
                                  (s.type === 'store' && s.id === selectedStore);
                                return (
                                  <Button
                                    key={s.id}
                                    ref={isActive ? activeItemRef : undefined}
                                    title={s.name}
                                    variant="ghost"
                                    onClick={() => handleOtherSelect(s)}
                                    className={`flex justify-start gap-2 w-full px-3 py-2 text-sm rounded-md ${
                                      isActive
                                        ? 'bg-sky-50 text-sky-700 hover:bg-sky-100 dark:bg-sky-900/30 dark:text-sky-400 dark:hover:bg-sky-900/40'
                                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                                    }`}
                                  >
                                    <SibIcon className={`h-4 w-4 flex-shrink-0 ${
                                      levelIconColor(s.type)
                                    }`} />
                                    <span className="truncate">{s.name}</span>
                                  </Button>
                                );
                              })}
                            </>
                          )}
                          </>
                        )}
                      </CardContent>
                    </Card>
                  )}
                </div>

                <button
                  onClick={() => onLocationModalChange(true)}
                  className="tap p-2 text-brand hover:bg-white/10 dark:hover:bg-gray-900 rounded-lg transition-colors"
                  title="All locations"
                  aria-label="All locations"
                >
                  <MapIcon className="h-5 w-5" />
                </button>
              </div>
            </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <Button
              variant="ghost"
              className="relative p-2 rounded-full hover:bg-white/10 dark:hover:bg-gray-900 transition-colors"
              onClick={openGuide}
              aria-label={guideHasNew ? 'User guide (new updates)' : 'User guide'}
              title={guideHasNew ? 'User guide · new updates' : 'User guide'}
            >
              <BookOpen className="h-5 w-5 text-gray-300 dark:text-gray-400" />
              {guideHasNew && (
                <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-brand-navy dark:ring-gray-950" />
              )}
            </Button>

            <div className="relative">
              <Button
                variant="ghost"
                className="relative p-2 rounded-full hover:bg-white/10 dark:hover:bg-gray-900 transition-colors"
                aria-label="Notifications"
                onClick={() => setShowNotificationsMenu(!showNotificationsMenu)}
              >
                <Bell
                  className={`h-5 w-5 ${
                    noticeCount > 0
                      ? 'text-amber-500 dark:text-amber-400'
                      : 'text-gray-300 dark:text-gray-400'
                  }`}
                />
                {noticeCount > 0 && (
                  <Badge
                    variant="default"
                    className="absolute top-0 right-0 h-4 w-4 rounded-full bg-amber-500 text-xs text-white text-center"
                  >
                    {noticeCount}
                  </Badge>
                )}
              </Button>

              {showNotificationsMenu && noticeCount > 0 && (
                <Card className="fixed sm:absolute right-0 sm:right-0 mt-2 w-full sm:w-96 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 max-h-[80vh] overflow-y-auto">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                        Notifications
                      </h3>
                      {noticeCount > 0 && !showDismissAllConfirm && (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setNotifications(0);
                            setDismissedNotices(ids => [...ids, ...notices.map(noticeId)]);
                            setShowDismissAllConfirm(true);
                            setTimeout(() => setShowDismissAllConfirm(false), 2000);
                          }}
                          className="px-2 py-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20"
                        >
                          Dismiss All
                        </Button>
                      )}
                      {showDismissAllConfirm && (
                        <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle className="h-4 w-4" />
                          <span className="text-xs font-medium">
                            All Dismissed
                          </span>
                        </div>
                      )}
                    </div>
                    {notices.length > 0 && (
                      <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                        {notices.map(s => (
                          <li key={noticeId(s)} className="py-2 flex items-center gap-2">
                            <div className="flex-1 min-w-0 text-sm">
                              <p className="font-medium text-gray-900 dark:text-white">{s.name}</p>
                              <p className="text-gray-600 dark:text-gray-300">{leavingText(s)}</p>
                            </div>
                            {s.state === 'removed' ? (
                              <Button variant="outline" onClick={() => onRestoreStation?.(s)}>Restore</Button>
                            ) : onReviewStations && (
                              <Button variant="open" onClick={() => { setShowNotificationsMenu(false); onReviewStations(); }}>Review</Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {notices.some(s => s.sample) && <p className="pt-2 text-xs text-gray-500 dark:text-gray-400">Sample dates. What you do here lasts until you refresh the page.</p>}
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="relative">
              {/* Trailing menu (Studio's avatar slot): appearance and site settings */}
              <button
                type="button"
                aria-label="Settings menu"
                aria-expanded={showSettingsMenu}
                className="tap flex items-center gap-2 rounded-lg p-1 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 dark:hover:bg-gray-900"
                onClick={() => setShowSettingsMenu(!showSettingsMenu)}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white">
                  <Settings className="h-5 w-5" />
                </span>
                <ChevronDown className="hidden h-4 w-4 text-gray-300 dark:text-gray-400 sm:block" />
              </button>

              {showSettingsMenu && (
                <Card className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700">
                  <CardContent className="p-2">
                    <div className="px-3 py-2">
                      <h3 className="text-xs font-medium text-gray-500 dark:text-gray-400">
                        Appearance
                      </h3>
                    </div>
                    <div className="mt-1">
                      {themeOptions.map(({ value, label, icon: Icon }) => (
                        <Button
                          key={value}
                          variant={theme === value ? 'secondary' : 'ghost'}
                          onClick={() => {
                            setTheme(value as Theme);
                            setShowSettingsMenu(false);
                          }}
                          className={`flex justify-start gap-2 w-full px-3 py-2 text-sm rounded-md ${
                            theme === value
                              ? 'bg-brand-action text-white hover:bg-brand-action-dark hover:text-white'
                              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          {label}
                        </Button>
                      ))}
                    </div>
                    {onOpenSettings && (
                      <div className="mt-2 border-t border-gray-200 pt-2 dark:border-gray-700">
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setShowSettingsMenu(false);
                            onOpenSettings();
                          }}
                          className="flex justify-start gap-2 w-full px-3 py-2 text-sm rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          <Settings className="h-4 w-4" />
                          Site settings
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>

      <UserGuideSheet open={showGuide} newIds={guideNewIds} onClose={() => setShowGuide(false)} onShowMe={onShowMe} />

      <LocationSelectionModal
        isOpen={locationModalOpen}
        onClose={() => onLocationModalChange(false)}
        concepts={concepts}
        companies={companies}
        stores={stores}
        selectedConcept={selectedConcept || null}
        selectedCompany={selectedCompany || null}
        selectedStore={selectedStore || null}
        expandedConcept={expandedConcept || null}
        expandedCompany={expandedCompany || null}
        onSelectConcept={onSelectConcept || (() => {})}
        onSelectCompany={onSelectCompany || (() => {})}
        onSelectStore={onSelectStore || (() => {})}
        onExpandConcept={onExpandConcept || (() => {})}
        onExpandCompany={onExpandCompany || (() => {})}
        onReset={onResetLocation || (() => {})}
        loading={loadingLocations}
      />
    </>
  );
}