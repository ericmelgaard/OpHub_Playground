import type { DevicePage } from '../types';

// Pictures people put on a label page (Add image). One covers the whole page on the days it's set;
// the page's products stay behind it and come back when it's removed.

export interface LabelImage {
  name: string;
  // A data: URL, already at the label's own size
  src: string;
}

// How the label page keeps pictures. A page holds only their ids (DevicePage.images).
export interface PageImages {
  // The label's size in its own dots. Null while it isn't known: no picture can be made for it yet
  size: { width: number; height: number } | null;
  // Undefined while it's being read
  get: (id: string) => LabelImage | undefined;
  // Keeps a picture and gives its id. The page changes with `set`, which waits for Save like any edit
  add: (image: LabelImage) => Promise<string>;
  set: (pageId: string, day: number | 'every-day', id: string | null) => void;
}

const WEEK = [0, 1, 2, 3, 4, 5, 6];

// The days a page has a picture on
export const imageDays = (page: DevicePage) => WEEK.filter(d => page.images?.[d]);

// The picture covering a page: that day's, or in Every day (null) the one it has every day
export function imageOn(page: DevicePage, day: number | null): string | null {
  if (day !== null) return page.images?.[day] ?? null;
  const first = page.images?.[0];
  return first && WEEK.every(d => page.images?.[d] === first) ? first : null;
}

export function withImage(images: DevicePage['images'], day: number | 'every-day', id: string | null): DevicePage['images'] {
  const next = { ...images };
  for (const d of day === 'every-day' ? WEEK : [day]) {
    if (id) next[d] = id;
    else delete next[d];
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

// Fill covers the label and crops what's over; Fit shows all of it, with white around it
export type ImageFit = 'fill' | 'fit';

// Where a picture is drawn on the label. `at` is which part shows when it's cropped: 0 to 1 each way, 0.5 the middle
export function placeImage(
  image: { width: number; height: number },
  label: { width: number; height: number },
  fit: ImageFit,
  at: { x: number; y: number },
) {
  const [w, h] = [label.width / image.width, label.height / image.height];
  const scale = fit === 'fill' ? Math.max(w, h) : Math.min(w, h);
  const [width, height] = [image.width * scale, image.height * scale];
  const along = (room: number, part: number) => room < 0 ? room * part : room / 2;
  return { x: along(label.width - width, at.x), y: along(label.height - height, at.y), width, height, scale };
}

// PNG keeps text sharp. A photo that would be large as one is a JPEG instead
const LARGE = 400_000;
export function toLabelImage(canvas: HTMLCanvasElement): string {
  const png = canvas.toDataURL('image/png');
  return png.length <= LARGE ? png : canvas.toDataURL('image/jpeg', 0.92);
}
