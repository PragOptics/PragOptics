// src/account/listControls.js
//
// THE CONTROLS OF A NAMED LIST, ANSWERED ONCE FOR THE WHOLE PANEL (2026-12-07). recordList.js draws a list; a list that
// is given a name carries data-list-action on its filter and its List or Cards. One click listener here remembers the
// choice (the view in the browser, the filter for this page) and redraws that list: in its own host element, or by the
// painter its desk registered. A desk writes its columns and its rows; it writes no handler for these two controls.
//
// Nothing here reads the platform: a press redraws rows the desk already holds.
//
// Nothing here measures a list (2026-12-22, Cameron: "you are not making it a scrollable table"). From 2026-12-07 this
// file watched every list's width and redrew one as cards when its table was wider than its frame (fitLists). A list is
// its table until the person presses Cards, and a table wider than its frame scrolls sideways (recordList.js;
// css/views/admin.css, "A TABLE SCROLLS SIDEWAYS").

import { esc } from '../ui/words.js';
import { rememberListView, rememberListFilter } from './recordList.js';

const painters = new Map();   // list name -> () => void
let bound = false;

function bind() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true;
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

/** A desk that redraws itself: repaint() is called after a press on the named list's filter or view. */
export function watchList(name, repaint) { painters.set(name, repaint); bind(); }

/**
 * The list inside its own host element, for a list that sits in a larger piece of markup: build() returns the list's
 * HTML (recordListHtml with the same name) and is called again, into that host, on each press.
 */
export function listHost(name, build) {
  watchList(name, () => { const host = document.querySelector(`[data-list-host="${CSS.escape(name)}"]`); if (host) host.innerHTML = build(); });
  return `<div class="ev-list-host" data-list-host="${esc(name)}">${build()}</div>`;
}
