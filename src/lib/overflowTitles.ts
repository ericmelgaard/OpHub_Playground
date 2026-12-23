// Full text on hover for anything cut off (docs/build-guide.md → "Cut-off text → full text on hover").
// Any element with `truncate` or `line-clamp-*` gets a title holding its full text while it's
// actually cut off: on mouse hover, and on keyboard focus inside it. Text that fits gets no title,
// and an element that sets its own title keeps it (the grid card's device ID, a row's full list).
// Screen readers already read the whole text: CSS only hides it from view.
const CUT = '.truncate, .line-clamp-1, .line-clamp-2, .line-clamp-3';

function update(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const el = target.closest(CUT);
  if (!(el instanceof HTMLElement)) return;
  const auto = el.dataset.autoTitle === '1';
  // A title set in the markup (here or on a parent) says something on purpose: leave it
  if (!auto && (el.hasAttribute('title') || el.parentElement?.closest('[title]:not([data-auto-title])'))) return;
  const cut = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
  const text = el.textContent?.replace(/\s+/g, ' ').trim();
  if (cut && text) {
    if (el.title !== text) el.title = text;
    el.dataset.autoTitle = '1';
  } else if (auto) {
    el.removeAttribute('title');
    delete el.dataset.autoTitle;
  }
}

let installed = false;
export function installOverflowTitles() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener('mouseover', e => update(e.target), true);
  document.addEventListener('focusin', e => update(e.target), true);
}
