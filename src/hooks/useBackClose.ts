import { useEffect, useRef } from 'react';

// Back closes what's on top instead of leaving the page. Each open layer (a side panel, the page over
// it) has one history entry, so closing it any other way also takes its entry away.

interface Layer {
  // Closes the layer. Returns false when it stays open (it asked first, or it's saving)
  onBack: () => boolean | void;
}

const layers: Layer[] = [];
// The layer count the current history entry stands for
let depth = 0;
// A move made here, not a Back press, is on its way
let moving = false;

const entryDepth = (): number => window.history.state?.layer ?? 0;

const move = (by: number) => {
  moving = true;
  window.history.go(by);
};

const matchHistory = () => {
  if (moving) return;
  if (depth > layers.length) return move(layers.length - depth);
  while (depth < layers.length) {
    depth += 1;
    window.history.pushState({ ...window.history.state, layer: depth }, '');
  }
};

const handlePop = () => {
  depth = entryDepth();
  if (moving) {
    moving = false;
    matchHistory();
    return;
  }
  // Forward onto a layer that's closed: step back again
  if (depth >= layers.length) return matchHistory();
  // It stays open, so its entry is needed again
  if (layers[layers.length - 1].onBack() === false) move(layers.length - depth);
};

if (typeof window !== 'undefined') {
  depth = entryDepth();
  window.addEventListener('popstate', handlePop);
}

export function useBackClose(open: boolean, onBack: Layer['onBack']) {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!open) return;
    const layer: Layer = { onBack: () => latest.current() };
    layers.push(layer);
    // Once everything that opens or closes together has done so
    queueMicrotask(matchHistory);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      queueMicrotask(matchHistory);
    };
  }, [open]);
}
