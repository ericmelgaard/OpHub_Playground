// Allergens as a US label names them. The rules are Studio beta's (supabase/functions/_shared/products.ts).
// They aren't icons: an icon is a picture a store picks, an allergen is what the product contains.

export const ALLERGENS = [
  'Eggs', 'Fish', 'Milk', 'Peanuts', 'Sesame', 'Shellfish', 'Soybeans', 'Tree Nuts', 'Wheat',
];

// Webtrition's names for them
const LABEL_NAMES: Record<string, string> = {
  egg: 'Eggs', eggs: 'Eggs', fish: 'Fish', milk: 'Milk', peanut: 'Peanuts', peanuts: 'Peanuts', sesame: 'Sesame',
  shellfish: 'Shellfish', 'shellfish - crustacean': 'Shellfish', 'shellfish - mollusk': 'Shellfish',
  soy: 'Soybeans', soybean: 'Soybeans', soybeans: 'Soybeans', 'tree nut': 'Tree Nuts', 'tree nuts': 'Tree Nuts', wheat: 'Wheat',
};
// It sends these too, but a label doesn't name them. Any other name is shown, never dropped silently
const NOT_ON_LABELS = new Set([
  'alcohol', 'beef', 'buckwheat', 'celery', 'garlic', 'gluten', 'lupin', 'msg', 'mushroom', 'mustard', 'onion', 'orange',
  'pork', 'poultry', 'strawberry', 'sulphites', 'tomato',
]);

// "Tree Nuts* (Almond, Walnut (English)), Milk" is two entries: a comma inside brackets isn't a new one
export function allergenEntries(text: string | null | undefined): string[] {
  const out: string[] = [];
  let depth = 0;
  let entry = '';
  for (const c of text ?? '') {
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) { out.push(entry); entry = ''; } else entry += c;
  }
  return [...out, entry].map(e => e.trim()).filter(Boolean);
}

// Without brackets and at-risk stars
const plainName = (entry: string) => entry.replace(/\(.*$/, '').replace(/\*/g, '').trim();
const labelName = (entry: string): string | undefined => LABEL_NAMES[plainName(entry).toLowerCase()];

// The ones a label names, in alphabetical order. At-risk ones count.
export function labelAllergens(text: string | null | undefined): string[] {
  const found = new Set(allergenEntries(text).map(labelName));
  return ALLERGENS.filter(a => found.has(a));
}

// The rest of the text as it was sent, so saving a product doesn't lose it
export const otherEntries = (text: string | null | undefined) => allergenEntries(text).filter(e => !labelName(e));

// Names nobody has said how to show
export const unrecognizedAllergens = (text: string | null | undefined) => [...new Set(otherEntries(text).map(plainName))]
  .filter(n => n && !NOT_ON_LABELS.has(n.toLowerCase()) && !/\bask us\b/i.test(n));

export const asksUs = (text: string | null | undefined) => /\bask us\b/i.test(text ?? '');
