import { useMemo, useState, type ReactNode } from 'react';
import { X, Copy, Search, Save, ArrowLeftRight, Check, UtensilsCrossed } from 'lucide-react';
import { MenuItem, SubstitutionContext } from '../types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardContent, CardFooter } from '@/components/ui/card';
import { isCustomItem, labelName, labelPrice } from '../lib/labelDisplay';
import { placedAsIs, shortDate, substituteCopy, type SubstitutionPlace } from '../lib/substitutions';
import { DietaryIcon, splitAllergens } from './ProductEditPage';

interface SubstitutionFlowProps {
  isOpen: boolean;
  context: SubstitutionContext;
  menuItems: MenuItem[];
  assignedItemIds: Set<number>;
  // Other label pages with the product that day
  places: SubstitutionPlace[];
  onComplete: (substituteItem: MenuItem, also: SubstitutionPlace[]) => void;
  onClose: () => void;
}

const amount = (v?: string) => (v && v !== '0' ? v : '');
const price2 = (v?: string) => (v && parseFloat(v) > 0 ? parseFloat(v).toFixed(2) : '');
const iconNames = (item: MenuItem) => new Set(item.iconImages?.map(i => i.name) ?? []);
const allergenNames = (item: MenuItem) => new Set(splitAllergens(item.allergens));
const toggled = (set: Set<string>, value: string) => {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
};

// Replaces one item on one date: a changed copy of it (or of another product), or a custom product as it is
export function SubstitutionFlow({ isOpen, context, menuItems, assignedItemIds, places, onComplete, onClose }: SubstitutionFlowProps) {
  const original = context.originalItem;
  const [mode, setMode] = useState<'copy' | 'custom'>('copy');
  const [from, setFrom] = useState<MenuItem | null>(original);
  const [name, setName] = useState(labelName(original));
  const [price, setPrice] = useState(price2(labelPrice(original)));
  const [calories, setCalories] = useState(amount(original.calories));
  const [ingredients, setIngredients] = useState(original.ingredients ?? '');
  const [allergens, setAllergens] = useState(() => allergenNames(original));
  const [icons, setIcons] = useState(() => iconNames(original));
  const [showPicker, setShowPicker] = useState(false);
  const [pickSearch, setPickSearch] = useState('');
  const [custom, setCustom] = useState<MenuItem | null>(null);
  const [also, setAlso] = useState<Set<number>>(new Set());

  const customItems = useMemo(
    () => menuItems.filter(i => isCustomItem(i) && i.isActive !== false && i.id !== original.id),
    [menuItems, original],
  );
  const filteredPickItems = useMemo(() => {
    const items = mode === 'custom' ? customItems : menuItems;
    const q = pickSearch.trim().toLowerCase();
    return (q ? items.filter(i => i.name.toLowerCase().includes(q) || (i.description?.toLowerCase().includes(q) ?? false)) : items).slice(0, 50);
  }, [mode, customItems, menuItems, pickSearch]);
  const allergenOptions = useMemo(
    () => [...new Set(menuItems.flatMap(i => splitAllergens(i.allergens)))].sort((a, b) => a.localeCompare(b)),
    [menuItems],
  );
  const iconOptions = useMemo(() => {
    const byName = new Map(menuItems.flatMap(i => i.iconImages ?? []).map(i => [i.name, i]));
    return [...byName.values()].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
  }, [menuItems]);

  const fillFromItem = (item: MenuItem) => {
    setFrom(item);
    setName(item.id === original.id ? labelName(item) : item.name.trim());
    setPrice(price2(item.id === original.id ? labelPrice(item) : item.price));
    setCalories(amount(item.calories));
    setIngredients(item.ingredients ?? '');
    setAllergens(allergenNames(item));
    setIcons(iconNames(item));
    setShowPicker(false);
    setPickSearch('');
  };

  const clearForm = () => {
    setFrom(null);
    setName('');
    setPrice('');
    setCalories('');
    setIngredients('');
    setAllergens(new Set());
    setIcons(new Set());
  };

  const ready = mode === 'custom' ? !!custom : !!name.trim();
  const handleSave = () => {
    if (!ready) return;
    const item = mode === 'custom' ? placedAsIs(custom!) : substituteCopy(from, original, {
      name: name.trim(),
      price: price || '0.00',
      calories,
      ingredients: ingredients.trim(),
      allergens: [...allergens].join(', '),
      iconImages: iconOptions.filter(i => icons.has(i.name)),
    });
    onComplete(item, places.filter((_, i) => also.has(i)));
  };

  if (!isOpen) return null;

  // What the original has and the substitute won't: worth a second look
  const chosen = mode === 'custom' ? (custom ? allergenNames(custom) : null) : allergens;
  const gone = chosen ? [...allergenNames(original)].filter(a => !chosen.has(a)) : [];
  const copiedDietary = !!from && (allergenNames(from).size > 0 || iconNames(from).size > 0);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[70] p-4">
      <Card className="w-full max-w-lg flex flex-col bg-white dark:bg-gray-800 shadow-xl max-h-[85vh]">
        <CardHeader className="flex-shrink-0 p-4 border-b dark:border-gray-700">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-base font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-amber-500" />
                Substitute Item
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Replacing <span className="font-medium text-gray-700 dark:text-gray-300">{labelName(original)}</span> at {context.daypart} on <span className="font-medium text-sky-700 dark:text-sky-400">{shortDate(context.date)}</span> only
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close" className="h-12 w-12 -mt-2 -mr-2 text-gray-500">
              <X className="h-5 w-5" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
          <div className="grid grid-cols-2 gap-2">
            <ModeButton on={mode === 'copy'} icon={<Copy className="h-4 w-4" />} label="Change a copy" onClick={() => { setMode('copy'); setPickSearch(''); }} />
            <ModeButton on={mode === 'custom'} icon={<UtensilsCrossed className="h-4 w-4" />} label="Use a custom product" onClick={() => { setMode('custom'); setShowPicker(false); setPickSearch(''); }} />
          </div>

          {mode === 'custom' ? (
            <ProductPicker
              items={filteredPickItems}
              search={pickSearch}
              onSearch={setPickSearch}
              empty={customItems.length === 0 ? 'No custom products yet' : 'No matching items'}
              assignedItemIds={assignedItemIds}
              selectedId={custom?.id}
              onPick={setCustom}
            />
          ) : !showPicker ? (
            <div className="flex gap-2">
              <button
                onClick={() => setShowPicker(true)}
                className="flex-1 min-w-0 min-h-12 flex items-center gap-2 px-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-sm text-gray-500 dark:text-gray-400 hover:border-amber-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
              >
                <Copy className="h-4 w-4 flex-shrink-0" />
                {from ? (
                  <span className="truncate">From <span className="font-medium text-gray-700 dark:text-gray-300">{from.name.trim()}</span></span>
                ) : (
                  <span>Fill from existing</span>
                )}
              </button>
              {from && (
                <button
                  onClick={clearForm}
                  className="min-h-12 px-3 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:border-gray-400 transition-colors whitespace-nowrap"
                >
                  Start fresh
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2 border border-amber-200 dark:border-amber-800 rounded-lg p-2 bg-amber-50/50 dark:bg-amber-900/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">Pick a product to fill from</span>
                <button onClick={() => { setShowPicker(false); setPickSearch(''); }} className="min-h-12 px-3 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">Cancel</button>
              </div>
              <ProductPicker items={filteredPickItems} search={pickSearch} onSearch={setPickSearch} empty="No matching items" assignedItemIds={assignedItemIds} onPick={fillFromItem} />
            </div>
          )}

          {mode === 'custom' && custom && (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Contains {[...allergenNames(custom)].join(', ') || 'none of the listed allergens'}{iconNames(custom).size > 0 && ` · ${[...iconNames(custom)].join(', ')}`}
            </p>
          )}

          {mode === 'copy' && (
            <>
              <div className="space-y-2">
                <Label htmlFor="sub-name" className={LABEL}>Name <span className="text-red-500">*</span></Label>
                <Input id="sub-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Grilled Chicken Salad" className={FIELD} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="sub-price" className={LABEL}>Price</Label>
                  <Input id="sub-price" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" className={FIELD} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sub-calories" className={LABEL}>Calories</Label>
                  <Input id="sub-calories" inputMode="numeric" value={calories} onChange={e => setCalories(e.target.value)} placeholder="Not known" className={FIELD} />
                </div>
              </div>

              <div className="space-y-2">
                <p className={LABEL}>Contains</p>
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  {copiedDietary ? `Copied from ${from!.name.trim()}. Change what's different.` : 'Add any allergens and icons that apply.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {allergenOptions.map(a => (
                    <Chip key={a} on={allergens.has(a)} onClick={() => setAllergens(s => toggled(s, a))}>{a}</Chip>
                  ))}
                </div>
                {iconOptions.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {iconOptions.map(i => (
                      <Chip key={i.name} on={icons.has(i.name)} onClick={() => setIcons(s => toggled(s, i.name))}>
                        <DietaryIcon url={i.url} dim={!icons.has(i.name)} />{i.name}
                      </Chip>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="sub-ingredients" className={LABEL}>Ingredients</Label>
                <Textarea id="sub-ingredients" value={ingredients} onChange={e => setIngredients(e.target.value)} rows={3} className="w-full px-3 py-2 border rounded-md focus:ring-2 focus:ring-amber-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white" />
              </div>
            </>
          )}

          {gone.length > 0 && (
            <p className="text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
              The label won't say {gone.join(', ')} that day. {labelName(original)} does. Make sure the substitute has none.
            </p>
          )}

          {places.length > 0 && (
            <div className="space-y-1">
              <p className={LABEL}>Also on {places.length} other {places.length === 1 ? 'label page' : 'label pages'} that day</p>
              {places.map((p, i) => (
                <button
                  key={`${p.deviceId}|${p.daypart}`}
                  type="button"
                  role="checkbox"
                  aria-checked={also.has(i)}
                  onClick={() => setAlso(s => { const next = new Set(s); if (!next.delete(i)) next.add(i); return next; })}
                  className="w-full min-h-12 flex items-center gap-3 px-3 rounded-lg border border-gray-200 dark:border-gray-700 text-sm text-left text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                >
                  <span className={`h-5 w-5 flex items-center justify-center flex-shrink-0 rounded border ${also.has(i) ? 'bg-amber-500 border-amber-500 text-gray-900' : 'border-gray-300 dark:border-gray-600'}`}>
                    {also.has(i) && <Check className="h-4 w-4" />}
                  </span>
                  <span className="truncate">{p.label} <span className="text-gray-500 dark:text-gray-400">· {p.daypart}</span></span>
                </button>
              ))}
            </div>
          )}
        </CardContent>

        <CardFooter className="flex-shrink-0 border-t dark:border-gray-700 p-3">
          <div className="flex justify-end gap-2 w-full">
            <Button variant="outline" onClick={onClose} className="h-12 px-4 text-sm rounded-lg">
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={!ready}
              className={`flex items-center gap-2 h-12 px-4 text-sm font-medium rounded-lg transition-colors ${
                ready
                  ? 'bg-amber-500 text-gray-900 hover:bg-amber-400'
                  : 'bg-gray-300 dark:bg-gray-700 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Save className="h-4 w-4" />
              Substitute
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}

const LABEL = 'text-sm font-medium text-gray-700 dark:text-gray-300';
const FIELD = 'w-full h-12 px-3 border rounded-md focus:ring-2 focus:ring-amber-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white';
const CHOICE = 'inline-flex items-center gap-2 min-h-12 border text-sm transition-colors';
const choiceColors = (on: boolean) => on
  ? 'bg-sky-50 dark:bg-sky-900/30 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
  : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50';

function ModeButton({ on, icon, label, onClick }: { on: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`${CHOICE} ${choiceColors(on)} justify-center px-2 rounded-lg font-medium`}>
      {icon}{label}
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`${CHOICE} ${choiceColors(on)} px-3 rounded-full`}>
      {children}{on && <Check className="h-4 w-4" />}
    </button>
  );
}

function ProductPicker({ items, search, onSearch, empty, assignedItemIds, selectedId, onPick }: {
  items: MenuItem[]; search: string; onSearch: (value: string) => void; empty: string;
  assignedItemIds: Set<number>; selectedId?: number; onPick: (item: MenuItem) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input value={search} onChange={e => onSearch(e.target.value)} placeholder="Search products..." className={`${FIELD} pl-9`} />
      </div>
      <div className="max-h-[240px] overflow-y-auto rounded-md border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700/50">
        {items.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-4">{empty}</p>
        ) : items.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => onPick(item)}
            className={`w-full min-h-12 flex items-center gap-2 px-3 py-2 text-left transition-colors ${selectedId === item.id ? 'bg-sky-50 dark:bg-sky-900/30' : 'hover:bg-amber-50 dark:hover:bg-amber-900/20'}`}
          >
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate text-gray-900 dark:text-white">{item.name}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{[item.mealStation, parseFloat(item.price) > 0 ? `$${item.price}` : 'No price'].filter(Boolean).join(' · ')}</span>
            </span>
            {assignedItemIds.has(item.id) && (
              <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded flex-shrink-0">On page</span>
            )}
            {selectedId === item.id && <Check className="h-4 w-4 text-sky-600 dark:text-sky-400 flex-shrink-0" />}
          </button>
        ))}
      </div>
    </div>
  );
}
