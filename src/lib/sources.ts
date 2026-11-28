import { MenuItem } from '../types';
import { isCustomItem } from './labelDisplay';

// The APIs products come in from, by WAND API source system number. The UI always shows a
// source's name and ID label from here (or from the item), never a vendor name typed into a component.
//
// Each source uses a product template: the shape of its products (fields, columns, filters). The
// template works behind the scenes and isn't named on screen; staff see the source. Products created
// here while a source is picked use its template and look like its products, just not linked.
export type ProductTemplateId = 'food-service-nutritional';

export interface ProductTemplate {
  id: ProductTemplateId;
  // Named only in setup, never on staff screens
  name: string;
}

export const PRODUCT_TEMPLATES: Record<ProductTemplateId, ProductTemplate> = {
  'food-service-nutritional': { id: 'food-service-nutritional', name: 'Food Service - Nutritional' },
};

export interface ProductSource {
  id: number;
  // Shown in the UI ("Webtrition")
  name: string;
  // What the source calls its item ID ("MRN")
  idLabel: string;
  template: ProductTemplateId;
}

export const SOURCE_SYSTEMS: Record<number, ProductSource> = {
  1: { id: 1, name: 'Webtrition', idLabel: 'MRN', template: 'food-service-nutritional' },
  // Retail products. Uses the food service template for now. The number is a placeholder until
  // WAND's source system number for it is known; no products load from it yet.
  2: { id: 2, name: 'Shift: Venue', idLabel: 'PLU', template: 'food-service-nutritional' },
};

// The source system the product sync loads from today (see services/menuDataLoader.ts)
export const DEFAULT_SOURCE_SYSTEM = 1;

// When a source system isn't listed above
const UNKNOWN = (id: number): ProductSource => ({ id, name: 'Source', idLabel: 'ID', template: 'food-service-nutritional' });

export function sourceSystem(id: number = DEFAULT_SOURCE_SYSTEM): ProductSource {
  return SOURCE_SYSTEMS[id] ?? UNKNOWN(id);
}

// The source a product is linked to, or null when it isn't linked (custom products)
export function productSource(item: MenuItem): ProductSource | null {
  if (isCustomItem(item)) return null;
  return sourceSystem(item.sourceSystem ?? DEFAULT_SOURCE_SYSTEM);
}
