import { useMemo, useState } from 'react';
import { Copy, Search } from 'lucide-react';
import { MenuItem } from '../types';
import { plainText } from '../lib/richText';
import { money } from './ProductVariants';

// Fills a new product from an existing one. Used by Quick Add and Create product
export function CopyFromProduct({ menuItems, copiedFrom, onPick }: {
  menuItems: MenuItem[];
  // Name of the product it was filled from
  copiedFrom: string | null;
  onPick: (item: MenuItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const close = () => { setOpen(false); setSearch(''); };
  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (q ? menuItems.filter(i => i.name.toLowerCase().includes(q) || plainText(i.description).toLowerCase().includes(q)) : menuItems)
      .slice(0, 50);
  }, [menuItems, search]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full min-h-12 flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-gray-300 dark:border-gray-600 text-sm text-left text-gray-500 dark:text-gray-400 hover:border-sky-400 hover:text-sky-700 dark:hover:text-sky-400 transition-colors"
      >
        <Copy className="h-4 w-4 flex-shrink-0" />
        {copiedFrom ? (
          <span>Filled from <span className="font-medium text-gray-700 dark:text-gray-300">{copiedFrom}</span> &middot; tap to change</span>
        ) : (
          <span>Fill from an existing product</span>
        )}
      </button>
    );
  }
  return (
    <div className="space-y-2 border border-sky-200 dark:border-sky-800 rounded-lg p-2 bg-sky-50/50 dark:bg-sky-900/10">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-sky-700 dark:text-sky-400">Pick a product to fill from</span>
        <button type="button" onClick={close} className="tap h-9 px-2 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">Cancel</button>
      </div>
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          // Enter searches; it doesn't save the form around it
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
          placeholder="Search products..."
          aria-label="Search products to fill from"
          autoFocus
          className="w-full h-12 pl-8 pr-3 text-sm rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-sky-600"
        />
      </div>
      <div className="max-h-[240px] overflow-y-auto rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-gray-100 dark:divide-gray-700/50">
        {matches.length === 0 ? (
          <p className="text-xs text-gray-500 dark:text-gray-400 text-center py-4">No matching products</p>
        ) : matches.map(item => (
          <button
            key={item.id}
            type="button"
            onClick={() => { onPick(item); close(); }}
            className="w-full min-h-12 flex items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
          >
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate text-gray-900 dark:text-white">{item.name}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                {[item.mealStation, parseFloat(item.price) > 0 ? money(item.price) : ''].filter(Boolean).join(' · ')}
              </span>
            </span>
            <Copy className="h-4 w-4 text-gray-400 flex-shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
}
