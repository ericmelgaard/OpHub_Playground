import type { AutoFillEntry } from './lib/autoFill';
import type { ServedStation } from './lib/servedAt';

// Update RuleAction type to reflect the new action structure
export interface RuleAction {
  type: 'presentation' | 'replace' | 'components';
  field?: string;
  value?: string;
  target?: string; // For replace actions
  tags?: {
    type: 'language' | 'location';
    value: string;
  }[];
  presentationRules?: {
    daypart?: string[];
    station?: string[];
    displayName?: boolean;
    displayDescription?: boolean;
    displayPrice?: boolean;
    displayCalories?: boolean;
    displayAllergens?: boolean;
    displayNutrition?: boolean;
  };
  components?: {
    [key: string]: {
      enabled: boolean;
      alternates: string[];
    };
  };
}

export interface DevicePage {
  id: string;
  name: string;
  daypart: string;
  displayCapacity: number;
  assignedItems: MenuItem[];
  itemOrder: number[];
  schedule?: {
    startTime: string;
    endTime: string;
  };
  // Pictures covering the page: day (0 = Sunday) → picture id
  images?: Record<number, string>;
}

export type LabelSize = '2-inch' | '3-inch' | '4-inch' | '7-inch' | '11-inch';

// Push state between us and the label partner. Mocked until the partner API reports it.
export type SyncState = 'synced' | 'syncing' | 'failed';

export interface DeviceSync {
  state: SyncState;
  lastSyncedAt: string; // last successful sync
  error?: string;       // set when state is failed
}

export interface Device {
  id: string;
  // The device ID ("ESL-SU-002"); always kept, shown after the label's own name
  name: string;
  // The name people give the label ("Grill Station - 1"), from device_names; use deviceName()
  displayName?: string | null;
  location: string;
  labelSize: LabelSize;
  status: {
    wifiStrength: number;
    // Demo data only; the devices report a state (battery), never a percent
    batteryLevel: number;
    battery?: 'good' | 'weak' | 'dead';
    currentPage: string;
    forcedPage: string | null;
    lastUpdated: string;
    sync?: DeviceSync;
  };
  pages: DevicePage[];
  assignedItems: MenuItem[];
  placementId?: string;
  // Smart labels have pages, dayparts and weeks; retail labels just show their product(s).
  // A label setting (set on import, can be changed). Unset = smart.
  labelType?: LabelType;
  // The AIMS label template it uses: its pages, their hours and how many items fit
  template?: string;
}

export type LabelType = 'smart' | 'retail';

export interface MenuItem {
  id: number;
  date: string;
  name: string;
  // What labels show instead of the name, when set (see labelName())
  displayName?: string | null;
  description: string | null;
  enticingDescription: string | null;
  ingredients: string;
  price: string;
  mrn: string;
  // WAND API source system the product came from (see lib/sources.ts); unset = the default one
  sourceSystem?: number;
  nutrition: {
    calories: { value: string; dailyValue: string | null; displayValue: string };
    protein: { value: string; dailyValue: string | null; displayValue: string };
    carbohydrates: { value: string; dailyValue: string | null; displayValue: string };
    fat: { value: string; dailyValue: string | null; displayValue: string };
    sugar: { value: string; dailyValue: string | null; displayValue: string };
    sodium: { value: string; dailyValue: string | null; displayValue: string };
    kcalPer100g?: { value: string; dailyValue: string | null; displayValue: string };
  };
  allergens: string;
  portion: string;
  icons: string[];
  // Dietary icon images from Webtrition (Vegan, Vegetarian), highest rank first
  iconImages?: { name: string; url: string; rank?: number }[];
  calories: string;
  mealPeriodId: number;
  mealStation: string;
  mealPeriod: string;
  sortOrder: number;
  isActive?: boolean;
  customAttributes?: CustomAttribute[];
  // MRN grouping fields
  isGrouped?: boolean;
  mealPeriods?: string[];
  mealStations?: string[];
  originalItemIds?: number[];
  occurrenceCount?: number;
  // Day-of-week availability tracking (recent imports only; see AVAILABILITY_RECENT_WEEKS)
  activeDays?: number[];
  // Custom products only: the days it's offered (0 = Sunday), set on the product. Unset = every day.
  // Decides where Available Items lists it and which days an add starts on; it never changes a
  // label it's already on, so it's kept apart from activeDays.
  offeredOn?: number[];
  // Has any imported availability, even if all of it is too old to count
  hasAvailability?: boolean;
  // The source's days per meal period (Breakfast → [1,2,3]); activeDays merges them
  daysByDaypart?: Record<string, number[]>;
  // On a label page only: the source daypart whose days this item follows (Auto), when it isn't
  // the page's own (a Brunch item on the Breakfast page). Unset = the page's daypart.
  followsDaypart?: string | null;
  dates?: string[];
  // The last date the source served it (YYYY-MM-DD); source products only
  lastSeen?: string;
  // The day its last menu ended; unset while a menu has it. And, while it's Archiving soon, the day
  // it's archived (src/lib/retention.ts)
  menuEnded?: string;
  archiveOn?: string;
  // The day it was archived, and by whom; without a name it happened by itself
  archivedAt?: string;
  archivedBy?: string;
  activeMealPeriods?: string[];
  availabilityData?: {
    dayOfWeek: number;
    mealPeriod: string;
    lastSeen: string;
  }[];
  // Linked to a source: the source's own values, and the fields changed here (local values)
  source?: ProductValues;
  localFields?: ProductField[];
  // Its variants: each meal station + daypart it's served at (menu platform spec §6).
  // A custom product's come from its sections (servedAt); none while it has only the plain Any section.
  variants?: ProductVariant[];
  // Custom products only: its sections, when it has more than the plain Any section (lib/servedAt.ts)
  servedAt?: ServedStation[];
  // Source products are MRN + portion (spec D64). mrn above is the product's key (the MRN, or
  // "MRN|portion" when the MRN comes in several portions); these are what the source sends.
  sourceMrn?: string;
  size?: string;
  // The MRN's portions as products ("1/2 lb", "1 lb"), when it comes in more than one
  sizes?: { mrn: string; size: string; id: number }[];
  // On a label page only: the variant this item stands for there (see lib/variants.ts)
  variant?: PlacedVariant | null;
}

// A product at one meal station in one daypart (meal period). Station and daypart always go together.
export interface ProductVariant {
  key: string;            // `${stationId}|${mealPeriodId}`
  stationId: number;
  station: string;        // meal station name
  mealPeriodId: number;
  daypart: string;        // meal period name
  // Every meal period id merged into this variant (the source can send two with the same name)
  mealPeriodIds: number[];
  // Its own values there (latest the source sent) and the dates it's served
  name: string;
  price: string;
  dates: string[];
  // Values set here for this variant only (variant_local_values); see variantValues()
  local?: Partial<Record<VariantField, string>>;
  // Custom products: the section it is ('' = Any section) and the days it's offered there. The ids
  // above are 0; it's matched on section + daypart
  section?: string;
  offered?: number[];
}

// Fields a variant can have a local value for. Portion is how the size is shown there ("slice"),
// never which product it is.
export type VariantField = 'name' | 'description' | 'price' | 'portion';

// The variant a label item names, and how it was chosen
export interface PlacedVariant {
  stationId: number;
  mealPeriodId: number;
  // user: picked; inferred: chosen by logic; review: picked among several, needs a look (nothing sets it now)
  choice: 'user' | 'inferred' | 'review';
  // Custom products: the section ('' = Any section) and daypart, instead of the ids (0)
  section?: string;
  daypart?: string;
}

// A product's editable values (see src/lib/productValues.ts)
export interface ProductValues {
  name: string;
  // The one description: enticing description when there is one, else the description
  description: string | null;
  price: string;
  calories: string;
  ingredients: string;
  allergens: string;
  icons: { name: string; url: string; rank?: number }[];
  nutrition: MenuItem['nutrition'];
  // Empty = all dayparts
  dayparts: string[];
}
export type ProductField = keyof ProductValues;

export interface CustomAttribute {
  definitionId: string;
  values: CustomAttributeValue[];
}

export interface CustomAttributeValue {
  value: string;
  language?: string;
  isInherited?: boolean;
}

export interface Concept {
  id: string;
  name: string;
  children: Concept[];
}

export interface Company {
  id: string;
  name: string;
  conceptId: string;
}

export interface Store {
  id: string;
  name: string;
  companyId: string;
}

export interface Placement {
  id: string;
  name: string;
  devices: Device[];
  children: Placement[];
}

export type Theme = 'light' | 'dark' | 'system';

export interface IntegrationSettings {
  type: string;
  businessUnit: string;
  location: string;
  enabled: boolean;
  customAttributeDefinitions: {
    id: string;
    label: string;
    allowAlternates?: boolean;
  }[];
  supportedLanguages?: {
    code: string;
    name: string;
  }[];
}

export interface Rule {
  id: string;
  name: string;
  description: string;
  action: RuleAction;
  active: boolean;
}

// What replaces a product on a label page on one date (lib/substitutions.ts)
export interface Substitution {
  substituteItem: MenuItem;
  // YYYY-MM-DD
  date: string;
}

export type SubstitutionKey = `${string}:${number}:${number}`;

export interface SubstitutionContext {
  originalItem: MenuItem;
  deviceId: string;
  daypart: string;
  date: string;
}

export interface ResolvedItem {
  item: MenuItem;
  isSubstituted: boolean;
  substitution?: Substitution;
  originalItem?: MenuItem;
  originalItemId: number;
}

export interface Brand {
  id: number;
  key: string;
  displayName: string;
  logoFilename: string | null;
  logoBaseUrl: string;
}

export interface DeviceGroup {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  members?: DeviceGroupMember[];
  brands?: DeviceGroupBrand[];
}

export interface DeviceGroupMember {
  id: string;
  groupId: string;
  deviceId: string;
}

export interface DeviceGroupBrand {
  id: string;
  groupId: string;
  brandId: number;
  brand?: Brand;
}

export interface DeviceWeekSchedule {
  id: string;
  deviceId: string;
  weekStart: string | null;
  isDefault: boolean;
  status: 'draft' | 'active' | 'published';
  sourceType: 'manual' | 'copied' | 'recurring';
  sourceWeekStart: string | null;
  isRecurring: boolean;
  recurrenceWeeks: number | null;
  // The last day a repeat may start on; null repeats until it's stopped
  repeatUntil?: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  items?: DeviceScheduleItem[];
  // Off / On per item and day on this schedule's labels; no entry is Auto. Worked out from the
  // per-day rows (no row that day = Off, state 'on' = On), not stored on their own
  daySettings?: DaySetting[];
  // Auto Fill (src/lib/autoFill.ts): once a week's products are worked out, `items` holds them too and
  // `stored` is the schedule as saved. `toChoose` are products nobody has chosen yet.
  autoFill?: AutoFillEntry[];
  stored?: DeviceWeekSchedule;
  toChoose?: { daypart: string; dayOfWeek: number; mrn: string }[];
}

export interface DaySetting {
  daypart: string;
  menuItemMrn: string;
  dayOfWeek: number;
  state: 'on' | 'off';
}

export interface DeviceScheduleItem {
  id: string;
  scheduleId: string;
  daypart: string;
  dayOfWeek: number;
  menuItemMrn: string;
  menuItemName: string;
  menuItemPrice: string;
  sortOrder: number;
  createdAt: string;
  // Source daypart whose days the item follows on this page; null = the page's own
  followsDaypart?: string | null;
  // The variant (station + meal period, portion) the item stands for on this page
  variant?: PlacedVariant | null;
  // This row is the item on this day (spec v2.7 scheduled item): 'auto' follows the source's
  // days, 'on' shows anyway, 'hidden' is kept off (nothing sets it now)
  state?: ScheduledState;
}

export type ScheduledState = 'auto' | 'on' | 'hidden';

export type FilterType = 'daypart' | 'station' | 'menu_item_name' | 'menu_item_mrn' | 'date' | 'week' | 'placement' | 'usage'
  // Products: 'archive_soon' = Archiving soon (src/lib/retention.ts); reaches past the week
  | 'menu_status'
  // Products: tag from the last refresh, 'new' / 'updated'
  | 'refresh'
  // Retail Labels (src/lib/retailLabelFilter.ts)
  | 'group' | 'sync' | 'product' | 'connection' | 'battery' | 'label_size';

export interface DateRange {
  start: string;
  end: string;
}

export interface FilterConfig {
  id: string;
  type: FilterType;
  selectedValues: string[];
  dateRange?: DateRange;
  singleDate?: string;
}