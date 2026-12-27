import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ImageIcon, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { placeImage, toLabelImage, type ImageFit, type LabelImage } from '../lib/pageImages';

export const IMAGE_TYPES = 'image/png,image/jpeg';
const MAX_MB = 25;
const MIDDLE = { x: 0.5, y: 0.5 };
const clamp = (n: number) => Math.min(1, Math.max(0, n));

interface AddImageProps {
  file: File;
  size: { width: number; height: number };
  // "Lunch · Mon"
  where: string;
  onUse: (image: LabelImage) => Promise<void>;
  onClose: () => void;
}

// A picture from the device, made to fit the label. What's drawn here is exactly what's kept.
export function AddImage({ file: picked, size, where, onUse, onClose }: AddImageProps) {
  const [file, setFile] = useState(picked);
  const [picture, setPicture] = useState<ImageBitmap | null>(null);
  const [fit, setFit] = useState<ImageFit>('fill');
  const [at, setAt] = useState(MIDDLE);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; y: number; at: typeof MIDDLE } | null>(null);

  useEffect(() => {
    let left = false;
    setPicture(null);
    setProblem(null);
    setAt(MIDDLE);
    if (!IMAGE_TYPES.split(',').includes(file.type)) { setProblem('Pick a JPG or PNG picture.'); return; }
    if (file.size > MAX_MB * 1024 * 1024) { setProblem(`That picture is over ${MAX_MB} MB. Pick a smaller one.`); return; }
    createImageBitmap(file)
      .then(p => { if (!left) setPicture(p); })
      .catch(() => { if (!left) setProblem("That picture can't be read. Pick another one."); });
    return () => { left = true; };
  }, [file]);

  const placed = picture && placeImage(picture, size, fit, at);
  const fits = !!picture && Math.abs(picture.width / picture.height - size.width / size.height) < 0.01;
  const canMove = !!placed && (placed.width - size.width > 1 || placed.height - size.height > 1);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size.width, size.height);
    if (!picture) return;
    const p = placeImage(picture, size, fit, at);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, p.x, p.y, p.width, p.height);
  }, [picture, size, fit, at]);

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose, saving]);

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || !placed) return;
    const dots = size.width / e.currentTarget.getBoundingClientRect().width;
    const along = (from: number, by: number, over: number) => over > 1 ? clamp(from - (by * dots) / over) : from;
    setAt({
      x: along(drag.current.at.x, e.clientX - drag.current.x, placed.width - size.width),
      y: along(drag.current.at.y, e.clientY - drag.current.y, placed.height - size.height),
    });
  };

  const use = async () => {
    if (!canvas.current) return;
    setSaving(true);
    setProblem(null);
    try {
      await onUse({ name: file.name, src: toLabelImage(canvas.current) });
      onClose();
    } catch (err) {
      setProblem(`The image wasn't added. ${(err as Error).message}`);
      setSaving(false);
    }
  };

  const fitClass = (on: boolean) => `flex-1 h-12 rounded-lg border text-sm font-medium transition-colors ${
    on ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-200'
      : 'border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
  }`;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label="Add image" className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-lg bg-white dark:bg-gray-800 shadow-xl">
        <div className="flex items-center justify-between gap-2 p-4 border-b border-gray-200 dark:border-gray-700 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white">Add image</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 truncate">Covers the whole page · {where}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} disabled={saving} aria-label="Close"><X className="h-5 w-5" /></Button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          <div className="flex justify-center rounded-lg bg-slate-700 dark:bg-slate-900 p-3">
            <canvas
              ref={canvas}
              width={size.width}
              height={size.height}
              aria-label="How the picture looks on the label"
              className={`max-w-full max-h-[42vh] rounded bg-white ${canMove ? 'cursor-move touch-none' : ''}`}
              onPointerDown={e => {
                if (!canMove) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, at };
              }}
              onPointerMove={move}
              onPointerUp={() => { drag.current = null; }}
              onPointerCancel={() => { drag.current = null; }}
            />
          </div>
          {picture && !fits && (
            <div className="flex gap-2" role="group" aria-label="How it fits">
              <button type="button" aria-pressed={fit === 'fill'} onClick={() => setFit('fill')} className={fitClass(fit === 'fill')}>Fill the label</button>
              <button type="button" aria-pressed={fit === 'fit'} onClick={() => setFit('fit')} className={fitClass(fit === 'fit')}>Show all of it</button>
            </div>
          )}
          {problem ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">{problem}</p>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {canMove && 'Drag the picture to choose what shows. '}
              {placed && placed.scale > 1.05 && 'It’s smaller than the label, so it may look soft. '}
              A label has only a few ink colors, so a photo looks simpler on the real one.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 p-4 border-t border-gray-200 dark:border-gray-700 flex-shrink-0">
          <Button variant="ghost" onClick={() => input.current?.click()} disabled={saving} className="mr-auto">Pick another</Button>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={use} disabled={!picture || saving}>{saving ? 'Adding…' : 'Use image'}</Button>
        </div>
        <input
          ref={input} type="file" accept={IMAGE_TYPES} className="hidden" aria-label="Pick another picture"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setFile(f); }}
        />
      </div>
    </div>
  );
}

// Above the page's products while a picture covers them
export function PageImageCard({ image, when, behind, onReplace, onRemove }: {
  image: LabelImage | undefined;
  // "every day", "Mon"
  when: string;
  // How many products it covers
  behind: number;
  onReplace?: () => void;
  onRemove?: () => void;
}) {
  return (
    <div className="mb-2 rounded-md border border-sky-300 dark:border-sky-500 bg-sky-50 dark:bg-sky-900/30 p-3">
      <div className="flex items-center gap-3">
        {image
          ? <img src={image.src} alt="" className="h-14 w-20 rounded border border-gray-200 dark:border-gray-700 bg-white object-contain flex-shrink-0" />
          : <span className="h-14 w-20 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-center flex-shrink-0"><ImageIcon className="h-5 w-5 text-gray-400" /></span>}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{image?.name ?? 'Image'}</p>
          <p className="text-xs text-sky-700 dark:text-sky-300">Covers this page {when}</p>
        </div>
      </div>
      <div className="flex gap-2 mt-2">
        {onReplace && <Button variant="outline" size="sm" onClick={onReplace} className="flex-1 text-xs">Replace</Button>}
        {onRemove && <Button variant="outline" size="sm" onClick={onRemove} className="flex-1 text-xs gap-1.5 text-red-600 dark:text-red-400"><Trash2 className="h-3.5 w-3.5" />Remove image</Button>}
      </div>
      {behind > 0 && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {behind === 1 ? 'The product below is' : `The ${behind} products below are`} behind the image. {behind === 1 ? 'It comes' : 'They come'} back when you remove it.
        </p>
      )}
    </div>
  );
}
