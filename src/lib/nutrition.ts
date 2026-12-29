import { MenuItem } from '../types';

// The short nutrition list shown beside calories. The source sends more (saturated fat, fiber and so on).
export const NUTRIENTS = [
  { key: 'fat', label: 'Total fat', unit: 'g' },
  { key: 'carbohydrates', label: 'Carbs', unit: 'g' },
  { key: 'sugar', label: 'Sugar', unit: 'g' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
  // From WAND: the portion's calories / its weight in grams x 100. A custom product has no weight, so it's typed.
  { key: 'kcalPer100g', label: 'Kcal per 100g', unit: '' },
] as const;
export type NutrientKey = typeof NUTRIENTS[number]['key'];
type Nutrition = Partial<MenuItem['nutrition']> | null | undefined;

// A value as typed or sent. Blank = not known, never 0. Webtrition writes "-" when it has none,
// "less than 1 gram", and "5+" when some ingredients have no data.
const clean = (v: string | null | undefined) => (v ?? '').trim().replace(/^-$|,/g, '').replace(/^less than (\d+)[^+]*(\+?)$/i, '<$1$2');

export const nutritionText = (n: Nutrition) =>
  Object.fromEntries(NUTRIENTS.map(({ key }) => [key, clean(n?.[key]?.value)])) as Record<NutrientKey, string>;

// A custom product saved before sodium was added has 0 wherever a box was left empty, so its zeros aren't known
export function storedNutrition(row: { mrn?: string | null; nutrition?: Nutrition }) {
  const text = nutritionText(row.nutrition);
  // Sent as "197.59"
  if (/^\d+\.\d+$/.test(text.kcalPer100g)) text.kcalPer100g = String(Math.round(Number(text.kcalPer100g)));
  if (row.mrn?.startsWith('CUSTOM-') && !row.nutrition?.sodium) {
    NUTRIENTS.forEach(({ key }) => { if (text[key] === '0') text[key] = ''; });
  }
  return text;
}

// "12g", "<1g", "5g+"; blank when not known
export function showNutrient(value: string | undefined, unit: string): string {
  const v = clean(value);
  return !v ? '' : v.endsWith('+') ? `${v.slice(0, -1)}${unit}+` : `${v}${unit}`;
}

// The list as shown on a product; empty when nothing on it is known
export interface ShownNutrient { key: NutrientKey; label: string; shown: string }
export function shownNutrients(n: Nutrition): ShownNutrient[] {
  const list = NUTRIENTS.map(({ key, label, unit }) => ({ key, label, shown: showNutrient(n?.[key]?.value, unit) }));
  return list.some(x => x.shown) ? list : [];
}

export const nutritionFrom = (text: Partial<Record<NutrientKey, string>>) =>
  Object.fromEntries(NUTRIENTS.map(({ key, unit }) =>
    [key, { value: clean(text[key]), dailyValue: null, displayValue: showNutrient(text[key], unit) }])) as
    Omit<MenuItem['nutrition'], 'calories'>;
