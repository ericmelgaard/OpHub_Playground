import type { Device, DevicePage } from '../types';
import type { LabelImage } from '../lib/pageImages';

// Label pictures, kept in this browser only: the prototype's database can be written by anyone, so
// it's no place for uploaded files. Copying or repeating a week doesn't carry them here (the beta does).

const KEY = 'labelPageImages';

interface Saved {
  files: Record<string, LabelImage>;
  // "<label>|<week, or default>" → page daypart → day → picture id
  weeks: Record<string, Record<string, NonNullable<DevicePage['images']>>>;
}

function read(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (saved?.files && saved?.weeks) return saved;
  } catch { /* nothing saved yet */ }
  return { files: {}, weeks: {} };
}

let saved = read();
// Picked, but not saved with a label yet
const picked = new Map<string, LabelImage>();
const listeners = new Set<() => void>();

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const snapshot = () => saved;

export const getImage = (id: string) => picked.get(id) ?? saved.files[id];

export async function addImage(image: LabelImage): Promise<string> {
  const id = crypto.randomUUID();
  picked.set(id, image);
  return id;
}

// A label with its pictures for a week: the week's own, else the Core Menu's
export function withSavedImages(device: Device, context: string): Device {
  const own = saved.weeks[`${device.id}|${context}`] ?? saved.weeks[`${device.id}|default`];
  return own ? { ...device, pages: device.pages.map(p => ({ ...p, images: own[p.daypart] })) } : device;
}

export function saveImages(device: Device, context: string) {
  const pages: Saved['weeks'][string] = {};
  for (const p of device.pages) if (p.images) pages[p.daypart] = p.images;
  const weeks = { ...saved.weeks, [`${device.id}|${context}`]: pages };
  const used = new Set(Object.values(weeks).flatMap(w => Object.values(w).flatMap(days => Object.values(days))));
  const files: Saved['files'] = {};
  for (const id of used) {
    const image = getImage(id);
    if (image) files[id] = image;
  }
  const next = { files, weeks };
  localStorage.setItem(KEY, JSON.stringify(next));
  saved = next;
  listeners.forEach(l => l());
}
