// src/account/listControls.js
//
// THE CONTROLS OF A NAMED LIST, ANSWERED ONCE FOR THE WHOLE PANEL (2026-12-07). recordList.js draws a list; a list that
// is given a name carries data-list-action on its filter and its List or Cards. One click listener here remembers the
// choice (the view in the browser, the filter for this page, a long group opened to every row) and redraws that list: in its
// own host element, or by the painter its desk registered. A desk writes its columns and its rows; it writes no handler for
// these controls.
//
// Nothing here reads the platform: a press redraws rows the desk already holds.
//
// Nothing here measures a list (2026-12-22, Cameron: "you are not making it a scrollable table"). From 2026-12-07 this
// file watched every list's width and redrew one as cards when its table was wider than its frame (fitLists). A list is
// its table until the person presses Cards, and a table wider than its frame scrolls sideways (recordList.js;
// css/views/admin.css, "A TABLE SCROLLS SIDEWAYS").

import { esc } from '../ui/words.js';
import { rememberListView, rememberListFilter, toggleAllRows, viewName, FIRST_ROWS } from './recordList.js';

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
    if (action === 'view') rememberListView(name, value); else if (action === 'filter') rememberListFilter(name, value); else if (action === 'rows') toggleAllRows(name, value); else return;
    painters.get(name)();
    // the lists that share this choice (every domain's records) are drawn as it says too
    if (action === 'view') for (const [other, paint] of painters) if (other !== name && viewName(other) === viewName(name)) paint();
    // the pressed control was redrawn: the keyboard goes back to the same one
    try {
      const again = document.querySelector(`[data-list="${CSS.escape(name)}"][data-list-action="${CSS.escape(action)}"][data-value="${CSS.escape(value)}"]`);
      // a long list opened to every row goes on where the person is: the keyboard is on the first row that was not there, and
      // the window stays. Folded again it is much shorter, and its control is brought back into view
      const next = action === 'rows' && again?.getAttribute('aria-expanded') === 'true' ? [...again.closest('.ev-label-group').querySelectorAll('tbody > tr:not(.ev-note-row), .ev-label-card')][Number(again?.dataset?.first) || FIRST_ROWS]?.querySelector('button, select, input, a') : null;
      (next || again)?.focus({ preventScroll: true });
      if (action === 'rows' && !next) showSaid(again);
    } catch { /* focus is a courtesy */ }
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
  // a table is found again by its list and its group, so one that came or went leaves the others' places right; a table with
  // no name of its own is found by its place among those
  const places = () => { let n = 0; return frames().map(f => { const list = f.closest?.('[data-list]')?.dataset?.list; return [list ? `${list} ${f.closest('.ev-label-group')?.getAttribute('aria-label') || ''}` : `#${n++}`, f]; }); };
  const at = new Map(places().map(([k, f]) => [k, f.scrollLeft]));
  paint();
  for (const [k, f] of places()) if (at.get(k)) f.scrollLeft = at.get(k);
}
const keyboardAt = new WeakMap();   // a piece of the page -> the control its keyboard goes back to, while a request has that control disabled
const isField = el => !!el?.matches?.('input, select, textarea');
/** A selector for the same control in the next drawing: by its id, else by the data attributes it acts by. */
export function sameControl(el) {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const by = [...(el.attributes || [])].filter(a => a.name.startsWith('data-') && !['data-tip', 'data-armed'].includes(a.name));
  return by.length ? by.map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';
}
/**
 * Repaints a piece of the page and leaves the keyboard where it was: in the same field, after what is typed there, or, for a
 * person who moves with the keys, on the same button (2026-12-24: Enter in a number box drew the tab again, and the next digit
 * went nowhere). A control that a request has disabled gets it back at the paint that enables it, unless the person has moved on.
 */
export function keepKeyboard(root, paint) {
  const at = typeof document === 'undefined' ? null : document.activeElement, inside = at && at !== root && !!root?.contains?.(at);
  const back = inside ? (isField(at) || at.matches?.(':focus-visible') ? sameControl(at) : '') : !at || at === document.body ? keyboardAt.get(root) || '' : '';
  const caret = inside && typeof at.selectionStart === 'number' ? [at.selectionStart, at.selectionEnd] : null;
  paint();
  if (root) keyboardAt.delete(root);
  const el = back ? root.querySelector(back) : null;
  if (!el) return;
  if (el.disabled) { keyboardAt.set(root, back); return; }
  el.focus({ preventScroll: true });
  if (caret) { try { el.setSelectionRange(...caret); } catch { /* a field with no caret of its own */ } }
  // a number box tells nobody where its caret is: after what is typed
  else if (isField(el) && el.type === 'number') { const typed = el.value; el.value = ''; el.value = typed; }
}
/** Repaints a piece of the page and leaves what is typed or picked in its named fields (a quantity, an email address) as it was. */
export function keepTyped(root, paint) {
  const fields = () => [...(root?.querySelectorAll?.('input[id], select[id], textarea[id]') || [])];
  const was = new Map(fields().map(f => [f.id, f.type === 'checkbox' || f.type === 'radio' ? f.checked : f.value]));
  paint();
  for (const f of fields()) if (was.has(f.id)) { if (typeof was.get(f.id) === 'boolean') f.checked = was.get(f.id); else if (f.value !== was.get(f.id)) f.value = was.get(f.id); }
}
/** After a press that asks again: the question and Keep it are brought into view, however narrow the table's frame is (on the button itself, or on a line under the row). */
export function showAsked(root) {
  const asked = root?.querySelector?.('.is-armed, .is-asking');
  // a line under a row is pinned in the frame already: its cell is as wide as the whole table and would drag the frame along
  try { (asked?.closest('.ev-subrow') || asked?.closest('td') || asked)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch { /* where it is drawn is not worth a failure */ }
}

/**
 * The icon that opens something under its row (iconBtn's markup): while that is open the icon reads as pressed, and has no
 * bubble (the pointer is on it, and a bubble covers what it opened).
 */
export function litWhileOpen(on, html) {
  const out = html.replace('<button class="', `<button aria-expanded="${on}" class="${on ? 'is-on ' : ''}`);
  return on ? out.replace(/ data-tip="[^"]*"/, '') : out;
}
/** The keyboard goes to the first of these that is there: what just opened, else the control that opened it. */
export function focusFirst(root, selectors) {
  for (const s of selectors) { const el = s ? root?.querySelector?.(s) : null; if (el) { el.focus({ preventScroll: true }); return; } }
}

/**
 * What a press did is said under its row, and by then the row can stand in another group, out of sight (a mailbox just given, a
 * license that ended): the answer is brought to the middle of the window, clear of the site's fixed header. One that is in
 * view stays where it is.
 */
export function showSaid(el) {
  if (!el?.getBoundingClientRect) return;
  const r = el.getBoundingClientRect(), top = document.querySelector('header')?.getBoundingClientRect?.().bottom || 0;
  if (r.top >= top && r.bottom <= window.innerHeight) return;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  try { (el.closest?.('.ev-subrow') || el).scrollIntoView({ block: 'center', inline: 'nearest', behavior: still ? 'auto' : 'smooth' }); } catch { /* it is said where it stands */ }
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
