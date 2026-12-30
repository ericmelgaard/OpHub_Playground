import { useEffect, useMemo, useRef, useState, type ElementType, type ReactNode } from 'react';
import {
  X, Plus, Leaf, Link2, Unlink, PenLine, Loader2, Check, ListChecks, Package, Image as ImageIcon,
  Layers, CalendarDays, Building2, ChevronLeft, ChevronRight, LayoutTemplate, Lock, MapPin, Plug, Activity, ShieldAlert,
} from 'lucide-react';
import { CloseButton } from './CloseButton';
import { SaveButton } from './SaveButton';
import { WeekActionDialog } from './WeekActionDialog';
import { useBackClose } from '../hooks/useBackClose';
import { MenuItem, ProductField, ProductValues, ProductVariant, VariantField } from '../types';
import { valuesOf, sameValue, withSourceAllergens, FIELD_LABELS, PRODUCT_FIELDS } from '../lib/productValues';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { daypartColor } from '../lib/daypartColors';
import { levelIconColor } from '../lib/levelColors';
import { isCustomItem, wandId, linkedSourceId, isBaseOffered } from '../lib/labelDisplay';
import { ALLERGENS, allergenEntries, labelAllergens, otherEntries, unrecognizedAllergens } from '../lib/allergens';
import { parseIngredients, plainText, sameText } from '../lib/richText';
import { NUTRIENTS, nutritionFrom, nutritionText, showNutrient } from '../lib/nutrition';
import {
  menuDaysInWeek, getWeekStartDate, getWeekStartString, formatWeekRange, sortDayparts, WEEK_ORDER, type WeekState,
} from '../lib/weekSchedule';
import { productDayparts } from '../lib/stations';
import { DAY_ABBR } from '../lib/availability';
import { dayClass } from './ProductDays';
import type { ProductInput } from '../services/api';
import { RichTextEditor } from './RichTextEditor';
import { productSource, sourceSystem, type ProductSource } from '../lib/sources';
import { CopyButton } from './CopyButton';
import { variantValues } from '../lib/variants';
import { VariantList, money, variantRows } from './ProductVariants';
import { OwnValues } from './OwnValues';
import { CopyFromProduct } from './CopyFromProduct';
import { STATION } from '../lib/fieldNames';
import { ServedAtEditor, servedRows, stationChoices } from './ServedAtEditor';
import { labelChanges, type LabelChanges, type LabelPlacement } from '../lib/sectionLabels';
import { activeEntries, customServedAt, daypartChoices, type ServedStation } from '../lib/servedAt';

// One product on one label page in a week: the days it shows there
export interface ProductScheduleRow {
  daypart: string;
  deviceId: string;
  label: string;
  station?: string;
  days: number[];
}

interface ProductEditPageProps {
  // The product being edited, or null to create one
  item: MenuItem | null;
  // All products, for the daypart, icon and ingredient choices
  menuItems: MenuItem[];
  // How a week is scheduled (Core Menu, its own schedule, recurring); week offset from this week
  weekStateOf?: (weekOffset: number) => WeekState;
  // Where the product is on labels in a week (null = the Core Menu)
  loadSchedule?: (mrn: string, weekOffset: number | null) => Promise<ProductScheduleRow[]>;
  // Every label page a custom product is on, from this week on and in the Core Menu. Throws on failure.
  loadPlacements?: (mrn: string) => Promise<LabelPlacement[]>;
  // The station or section picked when Edit was tapped (its key): the page opens on its values
  servedKey?: string | null;
  onCancel: () => void;
  // Saves a new (item null) or edited product. Throws on failure.
  // labels: what its section changes do there.
  onSave: (input: ProductInput, labels?: LabelChanges) => Promise<MenuItem | null>;
  // Saves one variant's local values (source products). Throws on failure.
  onSaveVariant?: (variant: ProductVariant, local: Partial<Record<VariantField, string>>) => Promise<void>;
}

const chip = (on: boolean) => `inline-flex items-center gap-2 min-h-12 px-3 rounded-full border text-sm transition-colors ${
  on
    ? 'bg-sky-50 dark:bg-sky-900/30 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
    : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
}`;

// What one station can have of its own
const VARIANT_FIELDS = ['name', 'price', 'portion', 'description'] as const;
const SECTION_FIELDS = ['name', 'price', 'description'] as const;

type SectionId = 'basics' | 'images' | 'ingredients' | 'icons' | 'allergens' | 'nutrition' | 'schedule' | 'customizations' | 'source';

// Editing or creating a product: a full-screen page like an open label, with a section bookmark nav
export function ProductEditPage({ item, menuItems, weekStateOf, loadSchedule, loadPlacements, servedKey, onCancel, onSave, onSaveVariant }: ProductEditPageProps) {
  // Whose values the top card shows: one station's (its key), or all of them (null)
  const [picked, setPicked] = useState<string | null>(servedKey ?? null);
  // Goes up with Discard, so a station's fields start again
  const [discards, setDiscards] = useState(0);
  // Variants changed here, saved with the page
  const [variantLocals, setVariantLocals] = useState<Record<string, Partial<Record<VariantField, string>>>>({});
  const [name, setName] = useState(item?.name.trim() ?? '');
  const [displayName, setDisplayName] = useState(item?.displayName?.trim() ?? '');
  const [price, setPrice] = useState(item ? parseFloat(item.price || '0').toFixed(2) : '');
  const [calories, setCalories] = useState(item?.calories && item.calories !== '0' ? item.calories : '');
  // One description: the enticing description when there is one, else the description
  const [description, setDescription] = useState(item?.enticingDescription || item?.description || '');
  const [ingredients, setIngredients] = useState<string[]>(parseIngredients(item?.ingredients));
  // Linked to a source: the source's values, to mark what's changed here (local)
  const source: ProductValues | null = item && !isCustomItem(item) ? item.source ?? valuesOf(item) : null;
  // The API it's linked to (name and ID label come from lib/sources); unlinked ones would link to the default
  const linkedTo = item ? productSource(item) : null;
  const sourceName = (linkedTo ?? sourceSystem()).name;
  // Custom products: every daypart on unless narrowed. All on is saved as none stored, so a daypart
  // added later counts too.
  const [servedAt, setServedAt] = useState<ServedStation[]>(() => customServedAt(menuItems, item));
  const daypartOptions = useMemo(() => daypartChoices(menuItems, item), [menuItems, item]);
  const stationOptions = useMemo(() => stationChoices(menuItems.filter(i => i.id !== item?.id), sourceName), [menuItems, item, sourceName]);
  const served = activeEntries(servedAt);
  const servedDayparts = daypartOptions.filter(d => served.some(e => e.daypart === d));
  const allDayparts = servedDayparts.length === daypartOptions.length;
  const servedDays = WEEK_ORDER.filter(d => served.some(e => e.days.includes(d)));
  // Label pages it's on; its sections can't be changed until they're known, so nothing on a label is missed
  const [placements, setPlacements] = useState<LabelPlacement[] | 'loading' | 'failed'>(item && !source && loadPlacements ? 'loading' : []);
  useEffect(() => {
    if (!item || source || !loadPlacements || placements !== 'loading') return;
    let cancelled = false;
    loadPlacements(item.mrn)
      .then(found => { if (!cancelled) setPlacements(found); })
      .catch(() => { if (!cancelled) setPlacements('failed'); });
    return () => { cancelled = true; };
  }, [item, loadPlacements, placements]); // eslint-disable-line react-hooks/exhaustive-deps
  const [icons, setIcons] = useState<Set<string>>(new Set(item?.iconImages?.map(i => i.name) ?? []));
  const [allergens, setAllergens] = useState<Set<string>>(new Set(labelAllergens(item?.allergens)));
  // The source's own stay. What a label doesn't name (Garlic, Gluten) is kept as it is
  const sourceAllergens = labelAllergens(source?.allergens);
  const [keptAllergens] = useState(() => {
    const own = allergenEntries(source?.allergens);
    return otherEntries(item?.allergens).filter(e => !own.includes(e));
  });
  const unrecognized = unrecognizedAllergens(item?.allergens);
  const allergenText = withSourceAllergens(source?.allergens ?? '', [...ALLERGENS.filter(a => allergens.has(a) && !sourceAllergens.includes(a)), ...keptAllergens].join(', '));
  const [nutrition, setNutrition] = useState(() => nutritionText(item?.nutrition));
  // A new product filled from another one: the one it came from
  const [copiedFrom, setCopiedFrom] = useState<MenuItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [triedSave, setTriedSave] = useState(false);

  // Choices come from the products themselves
  const iconOptions = useMemo(() => {
    const byName = new Map<string, { name: string; url: string; rank?: number }>();
    source?.icons.forEach(icon => byName.set(icon.name, icon));
    menuItems.forEach(i => i.iconImages?.forEach(icon => { if (!byName.has(icon.name)) byName.set(icon.name, icon); }));
    return [...byName.values()].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
  }, [menuItems]);
  const ingredientOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    menuItems.forEach(i => parseIngredients(i.ingredients).forEach(g => { if (!byKey.has(g.toLowerCase())) byKey.set(g.toLowerCase(), g); }));
    return [...byKey.values()].sort((a, b) => a.localeCompare(b));
  }, [menuItems]);

  const toggle = <T,>(set: Set<T>, value: T) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value); else next.add(value);
    return next;
  };
  // Every value on this page comes along, allergens and icons too. A name already typed is kept.
  // Where it's served comes along from a custom product; a source's own stations and days don't.
  const copyFrom = (from: MenuItem) => {
    if (!name.trim() || name === copiedFrom?.name.trim()) {
      setName(from.name.trim());
      setDisplayName(from.displayName?.trim() ?? '');
    }
    const amount = (v?: string) => (v && v !== '0' ? v : '');
    setPrice(parseFloat(from.price) > 0 ? parseFloat(from.price).toFixed(2) : '');
    setCalories(amount(from.calories));
    setDescription(from.enticingDescription || from.description || '');
    setIngredients(parseIngredients(from.ingredients));
    setIcons(new Set(from.iconImages?.map(i => i.name) ?? []));
    setAllergens(new Set(labelAllergens(from.allergens)));
    setNutrition(nutritionText(from.nutrition));
    setServedAt(customServedAt(menuItems, isCustomItem(from) ? from : null).filter(s => !s.removed));
    setCopiedFrom(from);
  };
  const copiedDietary = !!copiedFrom && (labelAllergens(copiedFrom.allergens).length > 0 || !!copiedFrom.iconImages?.length);
  const nameMissing = !name.trim();

  // What the form holds now, to compare with the source field by field
  const current: Partial<ProductValues> = {
    name, description: description || null, price, calories,
    ingredients: ingredients.join(', '), allergens: allergenText,
    icons: iconOptions.filter(i => icons.has(i.name)),
    nutrition: {
      calories: { value: calories || '0', dailyValue: null, displayValue: calories || '0' },
      ...nutritionFrom(nutrition),
    },
    // A source product's come from its schedule (view only), so they're never a change here
    ...(source ? {} : { dayparts: servedDayparts }),
  };
  // What the page opened with: Save stays off until something changes (see "Saving changes")
  const [initial] = useState(() => ({ values: current, displayName, servedAt }));
  const changedFields = item
    ? PRODUCT_FIELDS.filter(f => !sameValue(f, current[f] as never, initial.values[f] as never))
    : [];
  // One change per station touched
  const servedChanged = item && !source
    ? servedAt.filter(st => JSON.stringify(st) !== JSON.stringify(initial.servedAt.find(o => o.key === st.key))).length : 0;
  const displayNameChanged = !sameText(displayName, initial.displayName);
  const productChanges = changedFields.filter(f => source || f !== 'dayparts').length + servedChanged + (item && displayNameChanged ? 1 : 0);
  const changeCount = productChanges + Object.keys(variantLocals).length;
  // Back, Escape and X all close the page, and ask first when something isn't saved
  const unsaved = item ? changeCount > 0
    : PRODUCT_FIELDS.some(f => !sameValue(f, current[f] as never, initial.values[f] as never))
      || displayNameChanged || JSON.stringify(servedAt) !== JSON.stringify(initial.servedAt);
  const [asking, setAsking] = useState(false);
  const requestClose = () => {
    if (saving) return false;
    if (unsaved) { setAsking(true); return false; }
    onCancel();
  };
  // Back with the question open answers "Keep editing"
  useBackClose(true, () => {
    if (!asking) return requestClose();
    setAsking(false);
    return false;
  });
  const onEscape = useRef(requestClose);
  onEscape.current = requestClose;
  useEffect(() => {
    // An open list or window takes Escape first
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) onEscape.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const discardChanges = () => {
    const v = initial.values;
    setName(v.name ?? '');
    setDisplayName(initial.displayName);
    setPrice(v.price ?? '');
    setCalories(v.calories ?? '');
    setDescription(v.description ?? '');
    setIngredients(parseIngredients(v.ingredients));
    setAllergens(new Set(labelAllergens(v.allergens)));
    setIcons(new Set((v.icons ?? []).map(i => i.name)));
    setNutrition(nutritionText(v.nutrition));
    setServedAt(initial.servedAt);
    setVariantLocals({});
    setDiscards(n => n + 1);
    setTriedSave(false);
    setError(null);
  };

  const useSource: Record<ProductField, () => void> = {
    name: () => setName(source!.name),
    description: () => setDescription(source!.description ?? ''),
    price: () => setPrice(source!.price),
    calories: () => setCalories(source!.calories !== '0' ? source!.calories : ''),
    ingredients: () => setIngredients(parseIngredients(source!.ingredients)),
    allergens: () => setAllergens(new Set(sourceAllergens)),
    icons: () => setIcons(new Set(source!.icons.map(i => i.name))),
    nutrition: () => setNutrition(nutritionText(source!.nutrition)),
    dayparts: () => {}, // view only
  };
  const isLocal = (field: ProductField) => !!source && !sameValue(field, current[field] as never, source[field] as never);
  const localFields = PRODUCT_FIELDS.filter(isLocal);
  // The product as it is on this page, saved or not: what its stations show and inherit
  const itemNow = item && {
    ...item, name, price: price || '0.00', enticingDescription: description || undefined, description: description || undefined, localFields,
    variants: item.variants?.map(v => (variantLocals[v.key] ? { ...v, local: variantLocals[v.key] } : v)),
  } as MenuItem;
  const setVariantLocal = (key: string, local: Partial<Record<VariantField, string>>) => setVariantLocals(prev => {
    const { [key]: _was, ...rest } = prev;
    const saved = item?.variants?.find(v => v.key === key)?.local ?? {};
    const same = (['name', 'price', 'portion', 'description'] as const).every(f => (f === 'description' ? sameText(saved[f], local[f]) : saved[f] === local[f]));
    return same ? rest : { ...rest, [key]: local };
  });
  // Where it's served, as rows. The top card picks one, or all of them
  const product = { name, price, description };
  const rows = source ? (itemNow ? variantRows(itemNow) : []) : servedRows(servedAt, product);
  const variantAt = (key: string) => itemNow?.variants?.find(v => v.key === key);
  const stationAt = (key: string) => servedAt.find(s => s.key === key && !s.removed);
  // The places with a value set only there, which a change to the product doesn't reach
  const localAt = (f: VariantField) => rows.filter(r => (source ? variantAt(r.key)?.local : stationAt(r.key)?.local as Partial<Record<VariantField, string>> | undefined)?.[f] !== undefined);
  // The places the source names itself: they follow the product once its name is changed here
  const namedBySource = source ? rows.filter(r => variantValues(itemNow!, variantAt(r.key)!).name.from === 'station') : [];
  // One place with nothing of its own (its price is the product's here) has nothing to pick
  const picker = typeof placements !== 'string' && (!source || !!onSaveVariant)
    && (rows.length > 1 || (['name', 'portion', 'description'] as const).some(f => localAt(f).length > 0) || namedBySource.length > 0);
  const at = picker && picked !== null ? rows.find(r => r.key === picked) : undefined;
  // One price everywhere is edited for all of them. Different ones are edited only where they're served
  const servedPrices = [...new Set((source
    ? rows.map(row => row.price)
    : servedAt.filter(s => !s.removed).flatMap(s => s.entries.filter(e => e.on).map(e => e.local.price ?? s.local.price ?? price))
  ).map(money))];
  const pricesDiffer = servedPrices.length > 1;
  const commonPrice = servedPrices.length === 1 && servedPrices[0] !== money(price) ? servedPrices[0].slice(1) : price;
  const byAmount = [...servedPrices].sort((a, b) => parseFloat(a.slice(1)) - parseFloat(b.slice(1)));
  const priceText = pricesDiffer ? `${byAmount[0]} – ${byAmount[byAmount.length - 1]}` : money(commonPrice);
  const setPriceEverywhere = (value: string) => {
    setPrice(value);
    for (const v of source ? itemNow?.variants ?? [] : []) {
      if (v.local?.price === undefined) continue;
      const { price: _own, ...rest } = v.local;
      setVariantLocal(v.key, rest);
    }
    if (!source) {
      const strip = ({ price: _own, ...rest }: ServedStation['local']) => rest;
      setServedAt(prev => prev.map(s => ({ ...s, local: strip(s.local), entries: s.entries.map(e => ({ ...e, local: strip(e.local) })) })));
    }
  };
  // "2 of 3 have their own name": tapping it goes to the first
  const exceptions = (found: typeof rows, what: string) => picker && found.length > 0 && (
    <button type="button" onClick={() => setPicked(found[0].key)} className="block text-left text-xs text-sky-700 dark:text-sky-400 hover:underline">
      {found.length} of {rows.length} {found.length === 1 ? 'has its' : 'have their'} own {what}
    </button>
  );
  // "Local" plus a way back to the source's value, on fields that differ from the source
  const localMark = (field: ProductField) => isLocal(field) ? (
    <span className="inline-flex items-center gap-1.5 ml-2 text-xs font-normal">
      <span
        title={`Changed here. ${sourceName} isn't changed.`}
        className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
      >
        Local
      </span>
      <button type="button" onClick={useSource[field]} className="text-sky-700 dark:text-sky-400 hover:underline">
        Use source
      </button>
    </span>
  ) : null;

  // "Description isn't saved." Names what changed, so nobody has to go and look
  const notSaved = () => {
    const what = [
      ...changedFields.map(f => FIELD_LABELS[f]),
      ...(displayNameChanged ? ['Display name'] : []),
      ...(source ? [...new Set(rows.filter(r => variantLocals[r.key]).map(r => r.station))]
        : servedAt.filter(st => JSON.stringify(st) !== JSON.stringify(initial.servedAt.find(o => o.key === st.key))).map(st => st.name)
      ).map(name => `${STATION.title} “${name}”`),
    ];
    const shown = what.length > 3 ? [...what.slice(0, 2), `${what.length - 2} more changes`] : what;
    const list = shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0];
    return `${list} ${what.length > 1 || /^(Calories|Ingredients|Allergens|Icons)$/.test(what[0]) ? "aren't" : "isn't"} saved.`;
  };

  const handleSave = async () => {
    setTriedSave(true);
    if (nameMissing || (item && changeCount === 0)) return;
    setSaving(true);
    setError(null);
    const cal = calories.trim() || '0';
    try {
      // Stations first: saving the product closes the page. One that's saved isn't sent again on a retry
      for (const v of item?.variants ?? []) {
        if (!variantLocals[v.key] || !onSaveVariant) continue;
        await onSaveVariant(v, variantLocals[v.key]);
        setVariantLocals(({ [v.key]: _saved, ...rest }) => rest);
      }
      if (item && productChanges === 0) { onCancel(); return; }
      await onSave({
        name,
        displayName: displayName.trim() || null,
        price: price.trim() ? parseFloat(price).toFixed(2) : '0.00',
        calories: cal,
        // Saved back to the field it came from; clearing it clears both
        description: !description ? null : item?.enticingDescription ? item.description : description,
        enticingDescription: !description ? null : item?.enticingDescription ? description : null,
        ingredients: ingredients.join(', '),
        ...(source ? {} : {
          dayparts: allDayparts ? [] : sortDayparts(servedDayparts),
          activeDays: servedDays.length === 7 ? [] : servedDays,
          servedAt,
        }),
        icons: iconOptions.filter(i => icons.has(i.name)),
        allergens: allergenText,
        nutrition: {
          calories: { value: cal, dailyValue: null, displayValue: cal },
          ...nutritionFrom(nutrition),
        },
      }, item && !source && Array.isArray(placements) ? labelChanges(item, initial.servedAt, servedAt, placements) : undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setSaving(false);
    }
  };

  // Sections, in page order; the nav is built from the same list
  const sections: { id: SectionId; label: string; icon: ElementType }[] = [
    { id: 'basics', label: 'Basics', icon: Package },
    ...(item ? [
      { id: 'images' as const, label: 'Images', icon: ImageIcon },
    ] : []),
    { id: 'ingredients', label: 'Ingredients', icon: ListChecks },
    { id: 'icons', label: 'Icons', icon: Leaf },
    { id: 'allergens', label: 'Allergens', icon: ShieldAlert },
    { id: 'nutrition', label: 'Nutrition', icon: Activity },
    ...(item ? [
      { id: 'schedule' as const, label: 'Schedule', icon: CalendarDays },
      { id: 'customizations' as const, label: 'Customizations', icon: Building2 },
      { id: 'source' as const, label: 'Menu source', icon: Link2 },
    ] : []),
  ];
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('basics');
  const jumpTo = (id: SectionId) => {
    const container = scrollRef.current;
    const el = container?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    if (!container || !el) return;
    const top = el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 16;
    container.scrollTo({ top, behavior: 'smooth' });
    setActiveSection(id);
  };
  // Scroll-spy: the last section whose heading has reached the top
  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container) return;
    const limit = container.getBoundingClientRect().top + 96;
    let current: SectionId = sections[0].id;
    for (const s of sections) {
      const el = container.querySelector<HTMLElement>(`[data-section="${s.id}"]`);
      if (el && el.getBoundingClientRect().top <= limit) current = s.id;
    }
    // At the bottom, the last section counts as reached
    if (container.scrollTop + container.clientHeight >= container.scrollHeight - 4) current = sections[sections.length - 1].id;
    setActiveSection(current);
  };

  const sourceId = item ? linkedSourceId(item) : null;

  return (
    <>
    {asking && (
      <WeekActionDialog
        action={{
          title: 'Leave without saving?',
          text: item ? notSaved() : "This new product isn't saved.",
          confirm: item ? 'Discard changes' : 'Discard product',
          cancel: 'Keep editing',
          danger: true,
          run: async () => onCancel(),
        }}
        onClose={() => setAsking(false)}
      />
    )}
    <div
      className="fixed inset-x-0 top-app bottom-0 z-40 flex flex-col bg-gray-50 dark:bg-gray-900 animate-in fade-in slide-in-from-bottom-4 duration-300"
      role="dialog"
      aria-modal="true"
      aria-label={item ? `Edit ${item.name.trim()}` : 'New product'}
    >
      {/* Header: like the label page header */}
      <div className="flex-shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <CloseButton onClick={requestClose} disabled={saving} title="Close" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white truncate">
              {item ? (name.trim() || item.name.trim()) : (name.trim() || 'New product')}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
              {item ? (
                <span className="inline-flex items-center gap-0.5 font-medium text-gray-700 dark:text-gray-200">
                  ID {wandId(item)}
                  <CopyButton value={wandId(item)} />
                </span>
              ) : <span>New product</span>}
              {sourceId ? (
                <span className="inline-flex items-center gap-1">
                  · <Link2 className="h-3.5 w-3.5 flex-shrink-0 text-brand" />{linkedTo?.name} {linkedTo?.idLabel} {sourceId}
                  <CopyButton value={sourceId} label={linkedTo?.idLabel ?? 'source ID'} />
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  · {item ? <Unlink className="h-3.5 w-3.5 flex-shrink-0" /> : <PenLine className="h-3.5 w-3.5 flex-shrink-0" />}Not linked
                </span>
              )}
              {localFields.length > 0 && (
                <span title={`Changed here: ${localFields.map(f => FIELD_LABELS[f]).join(', ')}. ${sourceName} isn't changed.`}>
                  · {localFields.length} local {localFields.length === 1 ? 'value' : 'values'}
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {item ? (
            <SaveButton
              form="product-form"
              count={changeCount}
              saving={saving}
              onSave={handleSave}
              onDiscard={discardChanges}
            />
          ) : (
            <Button type="submit" form="product-form" disabled={saving} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {saving ? 'Saving…' : 'Create product'}
            </Button>
          )}
        </div>
      </div>
      {error && (
        <p className="flex-shrink-0 px-4 sm:px-5 py-2 text-sm bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-b border-red-200 dark:border-red-800">
          Couldn't save · {error}
        </p>
      )}

      <div className="flex-1 min-h-0 flex">
        {/* Section bookmarks */}
        <aside className="hidden lg:block w-56 flex-shrink-0 border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-y-auto scrollbar-thin">
          <nav aria-label="On this page" className="p-3">
            <div className="px-3 pt-1 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">On this page</div>
            <div className="space-y-0.5">
              {sections.map(({ id, label, icon: Icon }) => {
                const active = id === activeSection;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => jumpTo(id)}
                    aria-current={active ? 'true' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md border-l-2 text-sm text-left transition-colors ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border-sky-500 font-medium'
                        : 'text-gray-600 dark:text-gray-400 border-transparent hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>
        </aside>

        <div ref={scrollRef} onScroll={handleScroll} className="flex-1 min-w-0 overflow-y-auto scrollbar-thin">
          <form
            id="product-form"
            className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 safe-area-bottom"
            onSubmit={e => { e.preventDefault(); handleSave(); }}
          >
            {!item && (
              <div data-guide="copy-product" className="space-y-2">
                <CopyFromProduct menuItems={menuItems} copiedFrom={copiedFrom?.name.trim() ?? null} onPick={copyFrom} />
                {copiedFrom && (
                  <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
                    {copiedDietary ? 'Allergens and icons were copied too.' : `${copiedFrom.name.trim()} has no allergens or icons.`}{' '}
                    <button type="button" onClick={() => jumpTo('icons')} className="font-medium underline">{copiedDietary ? 'Check them' : 'Add any that apply'}</button> before you create it.
                  </p>
                )}
              </div>
            )}
            {/* Where it's served and what it's called and costs there: one card, as in the sheet. Pick a place and
                its values are beside it. A source product's stations, dayparts and days come from the source's
                schedule (view only, spec D72); a custom product's are all made here (D129) */}
            <Card id="basics" icon={Package} title="Basics">
              <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
                <div className="space-y-3 min-w-0">
                  <h4 className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                    <Layers className="h-4 w-4 text-gray-400" />Served at{rows.length > 1 && ` (${rows.length})`}
                  </h4>
                  {!source ? (typeof placements === 'string' ? (
                    <div className="flex items-center gap-3 min-h-12 text-sm text-gray-500 dark:text-gray-400">
                      {placements === 'loading' ? 'Checking which labels use it…' : (<>
                        <span className="flex-1">Couldn't check which labels use it, so {STATION.many} can't be changed yet.</span>
                        <Button type="button" variant="outline" className="h-12 px-4" onClick={() => setPlacements('loading')}>Try again</Button>
                      </>)}
                    </div>
                  ) : (
                    <ServedAtEditor
                      stations={servedAt}
                      onChange={setServedAt}
                      product={product}
                      item={item}
                      opened={initial.servedAt}
                      labels={placements}
                      choices={stationOptions}
                      dayparts={daypartOptions}
                      picker={picker}
                      picked={at?.key ?? null}
                      onPick={setPicked}
                      price={priceText}
                    />
                  )) : (<>
                    {rows.length > 0 ? (
                      <VariantList rows={rows} {...(picker ? { value: at?.key ?? null, onChange: setPicked, all: { price: priceText } } : {})} />
                    ) : (
                      <p className="text-sm text-gray-700 dark:text-gray-300">
                        {source.dayparts.length ? sortDayparts(source.dayparts).join(', ') : 'Every daypart'}, on the days {sourceName} offers it
                      </p>
                    )}
                    <p className="text-xs text-gray-500 dark:text-gray-400">{STATION.title}s, dayparts and days are from {sourceName}.</p>
                  </>)}
                </div>
                <div className="space-y-4 min-w-0 self-start lg:sticky lg:top-4">
                  {picker && (
                    <div>
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                        {at ? [at.station, source && at.dayparts[0]].filter(Boolean).join(' · ') : `All ${STATION.many}`}
                      </h4>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        {at ? 'Changes here are only for this one.' : `Used at every ${STATION.one}, unless one has its own.`}
                      </p>
                    </div>
                  )}
                  {at && source ? (
                    <OwnValues
                      key={`${at.key}|${discards}`}
                      fields={VARIANT_FIELDS}
                      local={variantAt(at.key)!.local ?? {}}
                      onChange={local => setVariantLocal(at.key, local)}
                      inherited={f => {
                        const v = variantValues(itemNow!, { ...variantAt(at.key)!, local: {} })[f];
                        return { value: v.value, from: v.from === 'station' ? sourceName : 'the product' };
                      }}
                    />
                  ) : at ? (
                    <OwnValues
                      key={`${at.key}|${discards}`}
                      fields={SECTION_FIELDS}
                      local={stationAt(at.key)!.local}
                      onChange={local => setServedAt(prev => prev.map(s => (s.key === at.key ? { ...s, local } : s)))}
                      inherited={f => ({ value: product[f as keyof typeof product], from: 'the product' })}
                    />
                  ) : (<>
                  <div className="space-y-1.5">
                    <div className="flex items-center"><Label htmlFor="product-name">Name</Label>{localMark('name')}</div>
                    <Input
                      id="product-name"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="e.g. House Lemonade"
                      autoFocus={!item}
                      aria-invalid={triedSave && nameMissing}
                      className={triedSave && nameMissing ? 'border-red-400 focus-visible:ring-red-400' : ''}
                    />
                    {triedSave && nameMissing && <p className="text-xs text-red-600 dark:text-red-400">Add a name to save</p>}
                    {exceptions(localAt('name'), 'name')}
                    {picker && namedBySource.length > 0 && (
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {sourceName} names {namedBySource.length} of {rows.length} itself. Changing the name here changes {namedBySource.length === 1 ? 'that one' : 'those'} too.
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="product-display-name">Display name</Label>
                    <RichTextEditor
                      id="product-display-name"
                      value={displayName}
                      onChange={setDisplayName}
                      placeholder={name.trim() || 'Same as name'}
                      ariaLabel="Display name"
                    />
                    <p className="text-xs text-gray-500 dark:text-gray-400">Shown on labels. Leave blank to use the name.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center"><Label htmlFor={pricesDiffer ? undefined : 'product-price'}>Price</Label>{!pricesDiffer && localMark('price')}</div>
                      {pricesDiffer ? (
                        <>
                          <p id="product-prices" className="h-9 flex items-center text-sm tabular-nums text-gray-900 dark:text-white">{priceText}</p>
                          {exceptions(rows.filter(r => r.ownPrice), 'price')}
                          <p className="text-xs text-gray-500 dark:text-gray-400">{picker ? `Pick a ${STATION.one} to change its price.` : 'Differs by daypart. Change it with the pencil.'}</p>
                        </>
                      ) : (
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">$</span>
                          <Input id="product-price" value={commonPrice} onChange={e => setPriceEverywhere(e.target.value.replace(/[^0-9.]/g, ''))} inputMode="decimal" placeholder="0.00" className="pl-6 tabular-nums" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center"><Label htmlFor={source ? undefined : 'product-calories'}>Calories</Label>{localMark('calories')}</div>
                      {source ? (
                        <>
                          <p id="product-calories" className="h-9 flex items-center text-sm tabular-nums text-gray-900 dark:text-white">{calories || 'Not known'}</p>
                          <ViewOnly name={sourceName} />
                        </>
                      ) : <Input id="product-calories" value={calories} onChange={e => setCalories(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" placeholder="0" className="tabular-nums" />}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center"><Label htmlFor="product-description">Description</Label>{localMark('description')}</div>
                    <RichTextEditor id="product-description" value={description} onChange={setDescription} placeholder="What it is" ariaLabel="Description" />
                    {exceptions(localAt('description'), 'description')}
                  </div>
                  </>)}
                </div>
              </div>
            </Card>

            {item && (
              <>
                <Card id="images" icon={ImageIcon} title="Images" aside={<NotBuilt />}>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Photos of the product: a main image, more images, and one per variation where it looks different.
                  </p>
                </Card>
              </>
            )}

            <Card id="ingredients" icon={ListChecks} title="Ingredients" aside={localMark('ingredients')}>
              {source ? (
                <>
                  <ViewOnly name={sourceName} />
                  <p className="text-sm leading-6 text-gray-700 dark:text-gray-200">{ingredients.join(', ') || 'None listed'}</p>
                </>
              ) : (
                <IngredientInput value={ingredients} onChange={setIngredients} suggestions={ingredientOptions} />
              )}
            </Card>

            {/* Icons are pictures a store picks. Allergens are what the product contains. No rules link them */}
            <Card id="icons" icon={Leaf} title="Icons" aside={localMark('icons')}>
              <p className="text-sm text-gray-500 dark:text-gray-400">Pictures shown with the product. They don't change its allergens.</p>
              {iconOptions.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {iconOptions.map(icon => {
                    const on = icons.has(icon.name);
                    return (
                      <button key={icon.name} type="button" aria-pressed={on} onClick={() => setIcons(toggle(icons, icon.name))} className={chip(on)}>
                        <DietaryIcon url={icon.url} dim={!on} />
                        {icon.name}
                        {on && <Check className="h-4 w-4" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card id="allergens" icon={ShieldAlert} title="Allergens" aside={localMark('allergens')}>
              {copiedFrom && (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  {labelAllergens(copiedFrom.allergens).length > 0 ? `Copied from ${copiedFrom.name.trim()}. Change what's different.` : `${copiedFrom.name.trim()} lists no allergens. Add any that apply.`}
                </p>
              )}
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {source ? `Add any that apply. ${sourceName}'s own have a lock and always stay.` : 'Pick every one it contains.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {ALLERGENS.map(a => {
                  const on = allergens.has(a);
                  const locked = sourceAllergens.includes(a);
                  return (
                    <button key={a} type="button" aria-pressed={on} disabled={locked} onClick={() => setAllergens(toggle(allergens, a))} className={chip(on)}>
                      {locked && <Lock className="h-4 w-4" aria-label={`From ${sourceName}`} />}
                      {a}
                      {on && !locked && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
              {unrecognized.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">Also listed: {unrecognized.join(', ')}</p>}
            </Card>

            <Card id="nutrition" icon={Activity} title="Nutrition" aside={localMark('nutrition')}>
              {source && <ViewOnly name={sourceName} />}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {NUTRIENTS.map(n => source ? (
                  <div key={n.key}>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{n.label}</p>
                    <p className="text-sm tabular-nums text-gray-900 dark:text-white">{showNutrient(nutrition[n.key], n.unit) || 'Not known'}</p>
                  </div>
                ) : (
                  <div key={n.key} className="space-y-1.5">
                    <Label htmlFor={`product-${n.key}`}>{n.label}{n.unit && ` (${n.unit})`}</Label>
                    <Input
                      id={`product-${n.key}`}
                      value={nutrition[n.key]}
                      onChange={e => setNutrition({ ...nutrition, [n.key]: e.target.value.replace(/[^0-9.<+]/g, '') })}
                      inputMode="decimal"
                      placeholder="Not known"
                      className="tabular-nums"
                    />
                  </div>
                ))}
              </div>
            </Card>

            {item && (
              <>
                <ScheduleCard item={item} weekStateOf={weekStateOf} loadSchedule={loadSchedule} />

                <Card id="customizations" icon={Building2} title="Customizations" aside={<NotBuilt />}>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Changes made to this product by the levels below the one you're at (groups and stores
                    under a company, for example), so you can see what they show instead.
                  </p>
                </Card>

                <Card id="source" icon={Link2} title="Menu source">
                  {source && sourceId ? (
                    <SourceValues
                      linkedTo={linkedTo ?? sourceSystem()}
                      sourceId={sourceId}
                      source={source}
                      current={current}
                      isLocal={isLocal}
                      onUseSource={f => useSource[f]()}
                    />
                  ) : (
                    <div className="flex items-start gap-3">
                      <Unlink className="h-5 w-5 text-gray-400 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-gray-600 dark:text-gray-300">
                        Not linked to {sourceName}, so every value is set here. Linking it to a {sourceName} item
                        (search by name or {sourceSystem().idLabel}) is coming; values set here will stay as local values.
                      </p>
                    </div>
                  )}
                </Card>
              </>
            )}
          </form>
        </div>
      </div>
    </div>
    </>
  );
}

function Card({ id, icon: Icon, title, aside, children }: {
  id: SectionId;
  icon: ElementType;
  title: string;
  // Next to the title (e.g. Local · Use source)
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section data-section={id} className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 sm:p-6 space-y-4">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
        <Icon className="h-4 w-4 text-gray-400" />
        {title}
        {aside}
      </h3>
      {children}
    </section>
  );
}

// Calories, ingredients and nutrition go together, so a source product's aren't changed here (spec D96)
function ViewOnly({ name }: { name: string }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
      <Lock className="h-3.5 w-3.5 flex-shrink-0" />From {name}, view only
    </p>
  );
}

function NotBuilt() {
  return (
    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800">
      Not built yet
    </span>
  );
}

// ---------- Schedule: the week selector from Smart Labels → Schedule, view only ----------

const WEEK_OFFSETS = Array.from({ length: 10 }, (_, i) => i - 1); // last week … 8 weeks out

const stateBar: Record<WeekState, { className: string; style?: React.CSSProperties }> = {
  default: { className: 'bg-gray-300 dark:bg-gray-600' },
  override: { className: 'bg-teal-400' },
  recurring: {
    className: '',
    style: { backgroundImage: 'repeating-linear-gradient(90deg, rgb(167 139 250) 0 6px, transparent 6px 10px)' },
  },
};
const stateLabel: Record<WeekState, string> = {
  default: 'Follows the Core Menu',
  override: 'Has its own schedule',
  recurring: 'Recurring schedule',
};

function weekName(offset: number) {
  if (offset === -1) return 'Last week';
  if (offset === 0) return 'This week';
  if (offset === 1) return 'Next week';
  return `Week of ${getWeekStartDate(offset).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

function ScheduleCard({ item, weekStateOf, loadSchedule }: {
  item: MenuItem;
  weekStateOf?: (weekOffset: number) => WeekState;
  loadSchedule?: (mrn: string, weekOffset: number | null) => Promise<ProductScheduleRow[]>;
}) {
  // null = the Core Menu
  const [week, setWeek] = useState<number | null>(0);
  const [rows, setRows] = useState<ProductScheduleRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loadSchedule) return;
    let cancelled = false;
    setRows(null);
    setFailed(false);
    loadSchedule(item.mrn, week)
      .then(r => { if (!cancelled) setRows(r); })
      .catch(() => { if (!cancelled) { setRows([]); setFailed(true); } });
    return () => { cancelled = true; };
  }, [item.mrn, week, loadSchedule]);

  const custom = isCustomItem(item);
  const sourceName = productSource(item)?.name ?? 'the source';
  // The source's menu is loaded for this week and next only
  const sourceKnown = !custom && (week === null || week === 0 || week === 1);
  const sourceDays = (daypart: string): number[] => {
    if (custom) return [];
    const inWeek = week === null ? WEEK_ORDER : menuDaysInWeek(item, week);
    return inWeek.filter(d => isBaseOffered(item, daypart, d));
  };

  // One row per daypart + station: labels there merged; dayparts the source offers with no labels too
  const grouped = useMemo(() => {
    const byKey = new Map<string, { daypart: string; station?: string; days: Set<number>; labels: string[] }>();
    for (const r of rows ?? []) {
      const key = `${r.daypart}|${r.station ?? ''}`;
      const g = byKey.get(key) ?? { daypart: r.daypart, station: r.station, days: new Set<number>(), labels: [] };
      r.days.forEach(d => g.days.add(d));
      g.labels.push(r.label);
      byKey.set(key, g);
    }
    if (sourceKnown) {
      const dps = productDayparts(item);
      for (const dp of dps.length > 0 ? dps : []) {
        if (![...byKey.values()].some(g => g.daypart === dp) && sourceDays(dp).length > 0) {
          byKey.set(`${dp}|`, { daypart: dp, days: new Set(), labels: [] });
        }
      }
    }
    const order = sortDayparts(new Set([...byKey.values()].map(g => g.daypart)));
    return [...byKey.values()].sort((a, b) =>
      order.indexOf(a.daypart) - order.indexOf(b.daypart) || (a.station ?? '').localeCompare(b.station ?? ''));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sourceKnown, item, week]);

  const weekStart = week === null ? null : getWeekStartString(week);
  const dayHead = (d: number) => {
    if (!weekStart) return DAY_ABBR[d][0];
    const date = new Date(weekStart + 'T00:00:00');
    date.setDate(date.getDate() + WEEK_ORDER.indexOf(d));
    return `${DAY_ABBR[d][0]} ${date.getDate()}`;
  };
  const state = week === null ? null : weekStateOf?.(week) ?? 'default';
  const scrollWeeks = (dir: -1 | 1) => stripRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' });

  return (
    <section data-section="schedule" className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-4 border-b border-gray-200 dark:border-gray-700/70">
        <div className="flex-1 min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white">
            <CalendarDays className="h-4 w-4 text-gray-400" />Schedule
          </h3>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            {week === null
              ? 'Core Menu · the base every week starts from'
              : `${weekName(week)} · ${formatWeekRange(weekStart!)} · ${stateLabel[state!]}`}
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-3.5 text-xs text-gray-500 dark:text-gray-400">
          {(['default', 'override', 'recurring'] as WeekState[]).map(s => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={`h-1 w-4 rounded-full ${stateBar[s].className}`} style={stateBar[s].style} />
              {s === 'default' ? 'Core' : s === 'override' ? 'Override' : 'Recurring'}
            </span>
          ))}
        </div>
      </div>

      {/* Week tiles, as in Smart Labels → Schedule */}
      <div className="flex items-stretch gap-2 px-4 py-3 border-b border-gray-200 dark:border-gray-700/70">
        <button
          type="button"
          onClick={() => setWeek(null)}
          className={`flex-shrink-0 flex flex-col items-start justify-center gap-0.5 px-3 py-2 rounded-xl border w-36 transition-colors ${
            week === null
              ? 'bg-sky-50 dark:bg-sky-900/40 border-sky-400 dark:border-sky-400 text-gray-900 dark:text-white'
              : 'bg-gray-50 dark:bg-gray-900/60 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100 hover:border-gray-300 dark:hover:border-gray-600'
          }`}
        >
          <span className="flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap">
            <LayoutTemplate className="h-3.5 w-3.5 text-sky-500" />Core Menu
          </span>
          <span className="text-[11px] whitespace-nowrap text-gray-500 dark:text-gray-400">Base for every week</span>
        </button>
        <div className="w-px bg-gray-200 dark:bg-gray-700 flex-shrink-0" />
        <button type="button" onClick={() => scrollWeeks(-1)} aria-label="Scroll weeks left" className="flex-shrink-0 p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 self-center">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div ref={stripRef} className="flex items-stretch gap-1.5 overflow-x-auto scroll-smooth flex-1" style={{ scrollbarWidth: 'none' }}>
          {WEEK_OFFSETS.map(offset => {
            const selected = week === offset;
            const isCurrent = offset === 0;
            const s = weekStateOf?.(offset) ?? 'default';
            return (
              <button
                key={offset}
                type="button"
                onClick={() => setWeek(offset)}
                title={stateLabel[s]}
                className={`relative overflow-hidden flex-shrink-0 flex flex-col items-start gap-0.5 px-3 pt-2 pb-3 rounded-xl border min-w-[8rem] transition-colors ${
                  selected
                    ? 'bg-sky-50 dark:bg-sky-900/40 border-sky-400 dark:border-sky-400 text-gray-900 dark:text-white'
                    : isCurrent
                      ? 'bg-white dark:bg-gray-900/60 border-sky-300 dark:border-sky-700 text-gray-900 dark:text-gray-100 hover:border-sky-400'
                      : offset < 0
                        ? 'bg-gray-50 dark:bg-gray-900/40 border-gray-200 dark:border-gray-700/70 text-gray-500 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                        : 'bg-white dark:bg-gray-900/60 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                  {isCurrent && !selected && <span className="w-1.5 h-1.5 rounded-full bg-sky-500 flex-shrink-0" />}
                  {weekName(offset)}
                </span>
                <span className="text-[11px] whitespace-nowrap opacity-75">{formatWeekRange(getWeekStartString(offset))}</span>
                <span className={`absolute inset-x-0 bottom-0 h-1 ${stateBar[s].className}`} style={stateBar[s].style} />
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => scrollWeeks(1)} aria-label="Scroll weeks right" className="flex-shrink-0 p-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 self-center">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 sm:px-6 py-4 space-y-3">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
          {!custom && <Swatch className={dayClass(true, 'none')} label={`Outline · offered by ${sourceName}`} />}
          <Swatch className={dayClass(false, 'labels')} label="Blue fill · on labels" />
          {!custom && !sourceKnown && <Swatch className="border-2 border-dashed border-gray-400 dark:border-gray-500 text-gray-500 dark:text-gray-400" label={`Dashed · ${sourceName} menu not in yet`} />}
        </div>

        {rows === null ? (
          <p className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
        ) : grouped.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {failed ? "Couldn't load this week" : week === null ? 'Not on any labels in the Core Menu' : 'Not on any labels this week'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[36rem] space-y-1">
              <div className="grid grid-cols-[10rem_repeat(7,2.75rem)_minmax(0,1fr)] gap-x-1 items-center px-3 pb-2 border-b border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-500 dark:text-gray-400">
                <span className="uppercase tracking-wider">Where</span>
                {WEEK_ORDER.map(d => <span key={d} className="text-center">{dayHead(d)}</span>)}
                <span className="text-right uppercase tracking-wider">Labels</span>
              </div>
              {grouped.map(g => {
                const offered = sourceDays(g.daypart);
                return (
                  <div key={`${g.daypart}|${g.station ?? ''}`} className="grid grid-cols-[10rem_repeat(7,2.75rem)_minmax(0,1fr)] gap-x-1 items-center px-3 py-2.5 rounded-lg border border-gray-100 dark:border-gray-700/50">
                    <div className="min-w-0 space-y-1">
                      <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full border ${daypartColor(g.daypart).chip}`}>{g.daypart}</span>
                      {g.station && (
                        <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 truncate">
                          <MapPin className={`h-3 w-3 flex-shrink-0 ${levelIconColor('placement')}`} />{g.station}
                        </div>
                      )}
                    </div>
                    {WEEK_ORDER.map(d => {
                      const onLabels = g.days.has(d);
                      const onMenu = offered.includes(d);
                      const cls = sourceKnown || custom
                        ? dayClass(onMenu, onLabels ? 'labels' : 'none')
                        : `border-2 border-dashed border-gray-400 dark:border-gray-500 ${onLabels ? 'bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200' : 'text-gray-500 dark:text-gray-400'}`;
                      return (
                        <span
                          key={d}
                          title={`${DAY_ABBR[d]} · ${sourceKnown ? (onMenu ? `offered by ${sourceName}` : `not offered by ${sourceName}`) : custom ? 'custom product' : `${sourceName} menu not in yet`} · ${onLabels ? 'on labels' : 'not on labels'}`}
                          className={`h-8 w-9 justify-self-center rounded-md flex items-center justify-center text-[11px] font-bold ${cls}`}
                        >
                          {DAY_ABBR[d][0]}
                        </span>
                      );
                    })}
                    <span className="text-xs text-gray-500 dark:text-gray-400 text-right truncate" title={g.labels.join(', ')}>
                      {g.labels.length === 0 ? 'Not on labels' : g.labels.length <= 2 ? g.labels.join(', ') : `${g.labels[0]} +${g.labels.length - 1}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <p className="text-xs text-gray-500 dark:text-gray-400">
          View only. Labels set their days in Smart Labels → Schedule.
          {!custom && !sourceKnown && ` ${sourceName} sends menus for this week and next, so later weeks show the labels' days only.`}
        </p>
      </div>
    </section>
  );
}

function Swatch({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-4 w-4 rounded flex items-center justify-center text-[9px] font-bold ${className}`}>M</span>
      {label}
    </span>
  );
}

// ---------- Menu source: what the source sends and what's set here ----------

function summarize(field: ProductField, v: Partial<ProductValues>): string {
  switch (field) {
    case 'name': return v.name?.trim() || '—';
    case 'description': return plainText(v.description) || '—';
    case 'price': return v.price ? `$${parseFloat(v.price || '0').toFixed(2)}` : '—';
    case 'calories': return v.calories && v.calories !== '0' ? v.calories : '—';
    case 'ingredients': {
      const n = parseIngredients(v.ingredients).length;
      return n === 0 ? '—' : `${n} ${n === 1 ? 'ingredient' : 'ingredients'}`;
    }
    case 'allergens': return labelAllergens(v.allergens).join(', ') || 'None listed';
    case 'icons': return (v.icons ?? []).map(i => i.name).join(', ') || 'None';
    case 'nutrition': {
      const parts = NUTRIENTS
        .map(({ key, label, unit }) => [label, showNutrient(v.nutrition?.[key]?.value, unit)])
        .filter(([, shown]) => shown)
        .map(([label, shown]) => `${label} ${shown}`);
      return parts.join(' · ') || '—';
    }
    case 'dayparts': return (v.dayparts ?? []).length === 0 ? 'Every daypart' : sortDayparts(v.dayparts!).join(', ');
  }
}

function SourceValues({ linkedTo, sourceId, source, current, isLocal, onUseSource }: {
  linkedTo: ProductSource;
  sourceId: string;
  source: ProductValues;
  current: Partial<ProductValues>;
  isLocal: (field: ProductField) => boolean;
  onUseSource: (field: ProductField) => void;
}) {
  const sourceName = linkedTo.name;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 dark:border-gray-700 px-4 py-3">
        <span className="h-9 w-9 rounded-lg bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 flex items-center justify-center flex-shrink-0">
          <Plug className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-sm font-semibold text-gray-900 dark:text-white">
            {sourceName} · {linkedTo.idLabel} {sourceId}
            <CopyButton value={sourceId} label={linkedTo.idLabel} />
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
            {source.name} · {summarize('price', source)} · {summarize('calories', source)} cal · menus for this week and next
          </div>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="min-w-[32rem] space-y-1">
          <div className="grid grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_6rem] gap-3 px-3 pb-2 border-b border-gray-200 dark:border-gray-700 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            <span>Field</span><span>{sourceName}</span><span>Here</span><span />
          </div>
          {PRODUCT_FIELDS.map(f => {
            const local = isLocal(f);
            return (
              <div key={f} className="grid grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_6rem] gap-3 items-center px-3 py-2.5 rounded-lg border border-gray-100 dark:border-gray-700/50 text-sm">
                <span className="font-medium text-gray-900 dark:text-white">{FIELD_LABELS[f]}</span>
                <span className={`truncate ${local ? 'text-gray-400 dark:text-gray-500 line-through' : 'text-gray-700 dark:text-gray-300'}`} title={summarize(f, source)}>
                  {summarize(f, source)}
                </span>
                <span className={`truncate ${local ? 'font-medium text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`} title={local ? summarize(f, current) : undefined}>
                  {local ? summarize(f, current) : 'Same'}
                </span>
                {local ? (
                  <button type="button" onClick={() => onUseSource(f)} className="justify-self-end text-xs text-sky-700 dark:text-sky-400 hover:underline">
                    Use source
                  </button>
                ) : <span />}
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {sourceName} sends these by {linkedTo.idLabel}. Values changed here are local values; {sourceName} is never changed.
      </p>
    </div>
  );
}

// ---------- Shared pieces ----------

// Ingredients as removable chips; type to add, with matches from the product data
function IngredientInput({ value, onChange, suggestions }: {
  value: string[];
  onChange: (value: string[]) => void;
  suggestions: string[];
}) {
  const [query, setQuery] = useState('');
  const has = (g: string) => value.some(v => v.toLowerCase() === g.toLowerCase());
  const add = (g: string) => {
    const t = g.trim().replace(/,+$/, '');
    if (t && !has(t)) onChange([...value, t]);
    setQuery('');
  };
  const q = query.trim().toLowerCase();
  const matches = q ? suggestions.filter(s => s.toLowerCase().includes(q) && !has(s)).slice(0, 6) : [];

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map(g => (
            <span key={g} className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/60 text-xs text-gray-700 dark:text-gray-200">
              {g}
              <button type="button" aria-label={`Remove ${g}`} onClick={() => onChange(value.filter(v => v !== g))} className="h-6 w-6 flex items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 hover:text-gray-600">
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <Input
        id="product-ingredients"
        value={query}
        onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add(matches[0] && matches[0].toLowerCase() === q ? matches[0] : query);
          }
          if (e.key === 'Backspace' && !query && value.length) onChange(value.slice(0, -1));
        }}
        placeholder={value.length ? 'Add another ingredient' : 'Type an ingredient and press Enter'}
        aria-label="Add ingredient"
      />
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {matches.map(m => (
            <button key={m} type="button" onClick={() => add(m)} className="inline-flex items-center gap-1 h-8 px-3 rounded-full border border-dashed border-gray-300 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300 hover:border-sky-300 hover:text-sky-700 dark:hover:text-sky-300">
              <Plus className="h-3 w-3" />{m}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Webtrition's icon artwork is dark on transparent; a white disc keeps it visible in dark mode
export function DietaryIcon({ url, dim }: { url: string; dim?: boolean }) {
  return (
    <span className={`h-7 w-7 rounded-full bg-white flex items-center justify-center flex-shrink-0 ${dim ? 'opacity-60' : ''}`}>
      <img src={url} alt="" className="h-5 w-5 object-contain" loading="lazy" />
    </span>
  );
}
