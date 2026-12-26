import type { ShownNutrient } from '../lib/nutrition';

// The short nutrition list on a product (lib/nutrition.ts). Calories are beside the price.
export function NutritionList({ nutrients }: { nutrients: ShownNutrient[] }) {
  return (
    <>
      <dl data-guide="product-nutrition" className="grid grid-cols-3 sm:grid-cols-5 gap-x-3 gap-y-2">
        {nutrients.map(n => (
          <div key={n.key}>
            <dt className="text-xs text-gray-500 dark:text-gray-400">{n.label}</dt>
            <dd className={`text-sm tabular-nums ${n.shown ? 'font-medium text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}>{n.shown || 'Not known'}</dd>
          </div>
        ))}
      </dl>
      {nutrients.some(n => n.shown.endsWith('+')) && (
        <p className="text-xs text-gray-500 dark:text-gray-400">+ means some ingredients have no data, so there may be more.</p>
      )}
    </>
  );
}
