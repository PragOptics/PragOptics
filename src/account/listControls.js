// src/account/listControls.js
//
// THE CONTROLS OF A NAMED LIST, ANSWERED ONCE FOR THE WHOLE PANEL (2026-12-07). recordList.js draws a list; a list that
// is given a name carries data-list-action on its filter and its List or Cards. One click listener here remembers the
// choice (the view in the browser, the filter for this page) and redraws that list: in its own host element, or by the
// painter its desk registered. A desk writes its columns and its rows; it writes no handler for these two controls.
//
// Nothing here reads the platform: a press redraws rows the desk already holds.
//
// A LIST ANSWERS TO ITS OWN WIDTH (2026-12-07; the reason and the rules are in recordList.js). Every named list on the
// page with a List or Cards control is looked at when something is drawn (one observer on the page) and when the
// list's own width changes (each list's root is watched). A list whose table is wider than its frame is redrawn as
// cards by the painter its desk registered; cards drawn for the width become the table again once there is room. That
// reads nothing from the platform either, and nothing repeats on a clock: one look per change, before the next frame is
// drawn, with a single short timeout beside it because a page in a background tab draws no frames.

import { esc } from '../ui/words.js';
import { rememberListView, rememberListFilter, noteTooNarrow, clearTooNarrow, widthNeeded, wantsTableAnyway } from './recordList.js';

const painters = new Map();   // list name -> () => void
let bound = false;

function bind() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true;
  // anything drawn on the page may be a list, or may have changed the room a list has
  if (typeof MutationObserver === 'function' && document.body) new MutationObserver(lookSoon).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-list-action]');
    if (!btn) return;
    const name = btn.dataset.list || '', action = btn.dataset.listAction, value = btn.dataset.value || '';
    if (!painters.has(name)) return;
    e.preventDefault?.();
    if (action === 'view') rememberListView(name, value); else if (action === 'filter') rememberListFilter(name, value); else return;
    painters.get(name)();
    // the pressed control was redrawn: the keyboard goes back to the same one
    try { document.querySelector(`[data-list="${CSS.escape(name)}"][data-list-action="${CSS.escape(action)}"][data-value="${CSS.escape(value)}"]`)?.focus({ preventScroll: true }); } catch { /* focus is a courtesy */ }
  });
}

export const FIT_ROOM = 24;   // px, wider than a scrollbar: cards and a table make the page different heights, so no flipping at the edge

/**
 * What one list should do about its width: { narrow: px } (redraw it as cards; px is the list's own width at which its
 * widest table would fit), { wide: true } (redraw it as the table), { fits: true } (nothing to redraw: forget that it
 * was too narrow), or null. view is what is drawn now; frames are its tables' scrolling frames; needed is what was
 * noted for it before; tableAnyway is the person's press on List while it was too narrow.
 */
export function fitStep({ view = 'list', rootWidth = 0, frames = [], needed = 0, tableAnyway = false } = {}) {
  if (view !== 'list') return needed > 0 && rootWidth >= needed + FIT_ROOM ? { wide: true } : null;
  const measured = frames.filter(f => f.clientWidth > 0);   // a list in a closed card has no width to judge by
  const over = measured.filter(f => f.scrollWidth > f.clientWidth + 1);
  if (!over.length) return needed > 0 && measured.length ? { fits: true } : null;
  if (tableAnyway) return null;
  return { narrow: Math.max(...over.map(f => f.scrollWidth + Math.max(0, rootWidth - f.clientWidth))) };
}

let widths = null, looking = false, soon = false;
const watched = new WeakSet();
function watchWidth(root) {
  if (typeof ResizeObserver !== 'function' || watched.has(root)) return;
  widths = widths || new ResizeObserver(entries => { for (const e of entries) if (e.target.isConnected === false) widths.unobserve(e.target); lookSoon(); });
  watched.add(root); widths.observe(root);
}
function lookSoon() {
  if (soon) return;
  soon = true;
  const look = () => { if (!soon) return; soon = false; fitLists(); };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(look);
  setTimeout(look, 80);
}
/** Look at every named list on the page that can be drawn both ways, and redraw the ones whose width asks for the other. */
export function fitLists() {
  if (looking || typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  looking = true;
  try {
    for (const root of document.querySelectorAll('.ev-labels[data-view-fit][data-list]')) {
      const name = root.dataset.list || '';
      if (root.isConnected === false || !painters.has(name)) continue;   // redrawn a moment ago, or nobody can redraw it
      watchWidth(root);
      const view = root.dataset.listView === 'cards' ? 'cards' : 'list';
      const step = fitStep({ view, rootWidth: root.clientWidth, needed: widthNeeded(name), tableAnyway: wantsTableAnyway(name),
        frames: view === 'list' ? [...root.querySelectorAll('.ev-label-scroll')] : [] });
      if (!step) continue;
      if (step.narrow) {
        if (step.narrow === widthNeeded(name)) continue;   // already said, and its desk drew the table all the same: not asked again
        noteTooNarrow(name, step.narrow);
      } else clearTooNarrow(name);
      if (!step.fits) painters.get(name)();
    }
  } finally { looking = false; }
}

/** A desk that redraws itself: repaint() is called after a press on the named list's filter or view, and when the list's width asks for the other view. */
export function watchList(name, repaint) { painters.set(name, repaint); bind(); }

/**
 * The list inside its own host element, for a list that sits in a larger piece of markup: build() returns the list's
 * HTML (recordListHtml with the same name) and is called again, into that host, on each press.
 */
export function listHost(name, build) {
  watchList(name, () => { const host = document.querySelector(`[data-list-host="${CSS.escape(name)}"]`); if (host) host.innerHTML = build(); });
  return `<div class="ev-list-host" data-list-host="${esc(name)}">${build()}</div>`;
}
