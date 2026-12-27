import { spotKey, withEdits, type DatedSubstitution, type SubstitutionEdit } from '../lib/substitutions';
import { addDays, localDate } from '../lib/weekSchedule';

// Substitutions, kept in this browser only, like label pictures. The beta keeps them for everyone.

const KEY = 'labelSubstitutions';
// A substitute is off the label the day after, and deleted 30 days later
const KEEP_DAYS = 30;

const current = (list: DatedSubstitution[]) => {
  const oldest = addDays(localDate(new Date()), -KEEP_DAYS);
  return list.filter(s => s.date >= oldest);
};

function read(): DatedSubstitution[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (Array.isArray(list)) return current(list.filter(s => s?.item && s.date && spotKey(s)));
  } catch { /* nothing saved yet */ }
  return [];
}

let saved = read();
const listeners = new Set<() => void>();

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const snapshot = () => saved;

export function saveSubstitution(edit: SubstitutionEdit) {
  const next = current(withEdits(saved, [edit]));
  localStorage.setItem(KEY, JSON.stringify(next));
  saved = next;
  listeners.forEach(l => l());
}
