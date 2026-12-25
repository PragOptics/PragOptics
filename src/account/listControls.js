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
 * Repaints a piece of the page and leaves its tables where they were scrolled sideways (2026-12-24: at the width Cameron
 * works at, the first press on Revoke redrew the table from its left edge, and the question it asked was out of sight).
 * For a repaint that draws the same tables again; a press on a filter or on List or Cards starts from the left.
 */
export function keepSideways(root, paint) {
  const frames = () => [...(root?.querySelectorAll?.('.adm-table-scroll') || [])];
  const at = frames().map(f => f.scrollLeft);
  paint();
  frames().forEach((f, i) => { if (at[i]) f.scrollLeft = at[i]; });
}
/** Repaints a piece of the page and leaves what is typed or picked in its named fields (a quantity, an email address) as it was. */
export function keepTyped(root, paint) {
  const fields = () => [...(root?.querySelectorAll?.('input[id], select[id], textarea[id]') || [])];
  const was = new Map(fields().map(f => [f.id, f.type === 'checkbox' || f.type === 'radio' ? f.checked : f.value]));
  paint();
  for (const f of fields()) if (was.has(f.id)) { if (typeof was.get(f.id) === 'boolean') f.checked = was.get(f.id); else if (f.value !== was.get(f.id)) f.value = was.get(f.id); }
}
/** After a press that asks again: the question and Keep it are brought into view, however narrow the table's frame is. */
export function showAsked(root) {
  const asked = root?.querySelector?.('.is-armed');
  try { (asked?.closest('td') || asked)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* where it is drawn is not worth a failure */ }
}

/**
 * The list inside its own host element, for a list that sits in a larger piece of markup: build() returns the list's
 * HTML (recordListHtml with the same name) and is called again, into that host, on each press. A press on a filter or on
 * List or Cards never takes away what is half typed in a row.
 */
export function listHost(name, build) {
  watchList(name, () => { const host = document.querySelector(`[data-list-host="${CSS.escape(name)}"]`); if (host) keepTyped(host, () => { host.innerHTML = build(); }); });
  return `<div class="ev-list-host" data-list-host="${esc(name)}">${build()}</div>`;
}
