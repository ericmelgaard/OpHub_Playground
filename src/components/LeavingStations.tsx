import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, RotateCcw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MenuItem } from '../types';
import { shortDay } from '../lib/archiveDays';
import {
  leavingText, restoreUntil, stationKeptUntil, type LeavingStation,
} from '../lib/stationLeaving';
import { inStations, stationOptions } from '../lib/stations';
import { itemDayparts } from '../lib/productValues';
import { PinLock } from './Tablet';
import { useTablet, withPin } from '../lib/tablet';

// Stations on Auto Fill that are leaving the menu, above the products in Archiving soon
export function LeavingStations({ stations, menuItems, onKeep, onRemove, onName }: {
  stations: LeavingStation[];
  menuItems: MenuItem[];
  // Keep longer, and Restore for one that was removed
  onKeep: (station: LeavingStation) => void;
  onRemove: (station: LeavingStation) => void;
  onName: (station: LeavingStation, to: { key: string; name: string }) => void;
}) {
  const [naming, setNaming] = useState<LeavingStation | null>(null);
  const [removing, setRemoving] = useState<LeavingStation | null>(null);
  const { can } = useTablet();
  if (stations.length === 0) return null;
  return (
    <section aria-label="Stations on Auto Fill" className="space-y-2">
      <h3 className="pl-1 text-sm font-semibold text-gray-900 dark:text-white">
        Stations on Auto Fill <span className="font-normal text-gray-500 dark:text-gray-400">{stations.length}</span>
      </h3>
      <ul className="space-y-2">
        {stations.map(s => (
          <li key={s.key} className="flex flex-wrap items-center gap-x-2 gap-y-2 p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
            <Sparkles className="h-4 w-4 flex-shrink-0 text-teal-700 dark:text-teal-300" />
            <div className="flex-1 min-w-[14rem]">
              <p className="text-sm font-medium text-gray-900 dark:text-white">{s.name}</p>
              <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{leavingText(s)}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {s.state === 'removed' ? `Restore it until ${shortDay(restoreUntil(s))}. Was on ` : 'On '}
                {s.labels.map(l => l.name).join(', ')}
                {s.state === 'leaving' && '. It works as usual until then.'}
              </p>
            </div>
            {s.state !== 'leaving' && can.stations && (
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                {s.state === 'removed' ? (
                  <Button variant="outline" onClick={withPin(() => onKeep(s))} className="gap-2"><RotateCcw className="h-4 w-4" /> Restore <PinLock /></Button>
                ) : (
                  <>
                    <Button variant="open" onClick={withPin(() => setNaming(s))} className="gap-2">It's now called… <PinLock /></Button>
                    <Button variant="outline" disabled={s.removeOn! >= stationKeptUntil()} title={s.removeOn! >= stationKeptUntil() ? 'Kept today' : undefined} onClick={withPin(() => onKeep(s))} className="gap-2">
                      <Clock className="h-4 w-4" /> Keep longer <PinLock />
                    </Button>
                    <Button variant="outline" onClick={withPin(() => setRemoving(s))} className="gap-2"><Trash2 className="h-4 w-4" /> Remove now <PinLock /></Button>
                  </>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {naming && <NowCalled station={naming} menuItems={menuItems} onClose={() => setNaming(null)} onPick={to => { onName(naming, to); setNaming(null); }} />}
      {removing && (
        <Sheet title={`Remove Auto Fill for ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p className="px-4 pb-4 text-sm text-gray-600 dark:text-gray-300">
            It comes off {removing.labels.map(l => l.name).join(', ')} now instead of {shortDay(removing.removeOn!)}. Its past
            choices are kept, and you can restore it for 30 days.
          </p>
          <div className="flex justify-end gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { onRemove(removing); setRemoving(null); }}>Remove</Button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

// The station's new name: menus are matched by name, so a renamed station looks like one leaving
export function NowCalled({ station, menuItems, onClose, onPick }: {
  station: LeavingStation;
  menuItems: MenuItem[];
  onClose: () => void;
  onPick: (to: { key: string; name: string }) => void;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  // Stations on the menu that serve one of its dayparts
  const options = useMemo(() => {
    const onMenu = menuItems.filter(i => !i.mrn.startsWith('CUSTOM-') && !i.menuEnded);
    const all = station.dayparts.flatMap(d => stationOptions(onMenu, i => itemDayparts(i).includes(d) && i.isActive !== false, [], d)
      .filter(o => onMenu.some(i => inStations(i, new Set([o.key]), d))));
    return [...new Map(all.map(o => [o.key, o])).values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [menuItems, station.dayparts]);
  const shown = options.filter(o => o.name.toLowerCase().includes(query.trim().toLowerCase()));
  const to = options.find(o => o.key === picked);
  return (
    <Sheet title={`${station.name} is now called…`} onClose={onClose}>
      <div className="px-4 pb-3 space-y-3">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Pick its new name on the menu. Its place on {station.labels.map(l => l.name).join(', ')} and its past choices carry on.
        </p>
        <label className="flex items-center gap-2 h-12 px-3 rounded-lg border border-gray-300 dark:border-gray-600">
          <Search className="h-4 w-4 text-gray-400" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search stations" aria-label="Search stations" className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 dark:text-white outline-none" />
        </label>
      </div>
      <div role="radiogroup" aria-label="New name" className="max-h-[40vh] overflow-y-auto px-2 pb-2">
        {shown.map(o => (
          <button key={o.key} type="button" role="radio" aria-checked={picked === o.key} onClick={() => setPicked(o.key)}
            className={`w-full min-h-12 px-3 flex items-center gap-2 rounded-lg text-left text-sm text-gray-900 dark:text-white ${picked === o.key ? 'bg-sky-50 dark:bg-sky-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
            <span className="flex-1 min-w-0">{o.name}</span>
            {picked === o.key && <Check className="h-4 w-4 text-sky-700 dark:text-sky-300" />}
          </button>
        ))}
        {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">No stations match.</p>}
      </div>
      <div className="flex justify-end gap-2 p-4 border-t border-gray-200 dark:border-gray-700">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!to} onClick={() => to && onPick({ key: to.key, name: to.name })}>Use this name</Button>
      </div>
    </Sheet>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  // Escape closes this, not the page behind it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="alertdialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-xl">
        <div className="flex items-center gap-2 pl-4 pr-2 py-2">
          <h3 className="flex-1 min-w-0 text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></Button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
