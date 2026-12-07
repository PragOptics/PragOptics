// src/account/recordList.js
//
// THE ACCOUNT PANEL'S ONE LIST (2026-12-07, Cameron: every table and card should look like the Shippo label list).
// The look was first built for the Shipping card's labels (shippingLabels.js, 2026-11), which is why its classes
// read ev-label-*: the styles live in css/views/environment.css under that name and every list here uses them.
//
// What a list is: a filter that names each state with its count, a List or Cards choice the person's browser
// remembers per list, groups that carry their own heading and count (or their empty line), a bordered table whose
// actions stay in view when the table scrolls sideways, and the same rows as cards with the same actions.
//
// It draws only. The caller owns the rows, the reads and the handlers: a control here carries the caller's own
// data-*-action name and a data-value, and the caller's click handler does the rest. Every cell, title and action is
// HTML the caller has already escaped; the headings, the labels and the empty lines are text and are escaped here.
//
// A card's head and foot are plain blocks, never <header> or <footer>: the site styles the bare header element as its
// own fixed top bar (css/components/header.css), which pulled every label card's tracking number out of its card and
// pinned it to the top of the page (found 2026-12-07).

import { esc } from '../ui/words.js';

const VIEW_KEY = 'pragoptics_list_view_v1:';
/** What a list opens as before the person has chosen: List, or Cards on a screen too narrow for a table's columns (a phone). */
export function defaultListView() { try { return typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches ? 'cards' : 'list'; } catch { return 'list'; } }
// A LIST ANSWERS TO ITS OWN WIDTH (2026-12-07, Cameron: "you constantly dont consider the future when you make shit, or
// break points"). A table wider than its frame keeps its last columns under the pinned actions until it is scrolled
// sideways. Measured at a laptop window with the panel's menu beside it (a frame near 740px), that was most desks:
// Users, Tenants, Agents, Shop orders, Catalog, the AI desk. The default above only knows a phone-width window. So a
// list whose table cannot fit its frame is drawn as its cards, which have the room, and as its table again once the
// frame is wide enough. listControls.js measures (fitLists) and says so here; this file keeps what it was told:
//   tooNarrow    list name -> the width (px) the list needed for its table when the table last did not fit
//   tableAnyway  lists whose List the person pressed while too narrow: the table, scrolling sideways, until it fits again
// Cards the person chose stay cards at any width. A List chosen earlier, on a wider screen, still gives way to cards
// when the table cannot fit; only a press on List while the list is too narrow asks for the scrolling table.
const tooNarrow = new Map(), tableAnyway = new Set();
export function noteTooNarrow(name, needed) { if (name && needed > 0) tooNarrow.set(name, Math.ceil(needed)); }
/** The list fits again, or is to be judged afresh: it is drawn by the person's choice and the default until measured. */
export function clearTooNarrow(name) { tooNarrow.delete(name); tableAnyway.delete(name); }
/** A list whose columns just changed (another filter) is measured again, unless the person asked for the table anyway. */
export function measureAgain(name) { if (!tableAnyway.has(name)) tooNarrow.delete(name); }
/** The width a list last needed for its table and did not have; 0 for a list that fits or was never measured. */
export function widthNeeded(name) { return tooNarrow.get(name) || 0; }
export function wantsTableAnyway(name) { return tableAnyway.has(name); }
/** A press on List or Cards, as far as the width goes (a list that stores its own choice under its own key says so here too). */
export function noteViewPressed(name, view) { if (view === 'list' && tooNarrow.has(name)) tableAnyway.add(name); else if (view === 'cards') tableAnyway.delete(name); }
/** The view a list is drawn in: from the choice stored for it (here, or under the list's own key) and from its own width. */
export function viewFor(name, stored) {
  if (stored === 'cards') return 'cards';
  if (name && tooNarrow.has(name) && !tableAnyway.has(name)) return 'cards';
  return stored === 'list' ? 'list' : defaultListView();
}
/** The List or Cards one list is drawn in (by its name): the remembered choice and the list's own width; until the person chooses, the default above. */
export function listView(name) {
  let stored = null;
  try { stored = localStorage.getItem(VIEW_KEY + name); } catch { /* no storage: the default */ }
  return viewFor(name, stored);
}
export function rememberListView(name, view) {
  if (!['list', 'cards'].includes(view)) return;
  noteViewPressed(name, view);
  try { localStorage.setItem(VIEW_KEY + name, view); } catch { /* the choice lasts for this paint only */ }
}

// A named list's chosen filter, kept for this page only: the next sign-in opens every list on its first state again.
const filterChosen = new Map();
export function listFilter(name, fallback = '') { return filterChosen.has(name) ? filterChosen.get(name) : fallback; }
export function rememberListFilter(name, value) { filterChosen.set(name, String(value ?? '')); }

/** 'ship-label-filter' is the Environment section's data-env-action; { la: 'case-filter' } is data-la-action (as iconBtn in cards.js). */
function actionAttr(action) {
  const [attr, value] = typeof action === 'string' ? ['data-env-action', action] : Object.entries(action).map(([k, v]) => [`data-${k}-action`, v])[0];
  return `${attr}="${esc(value)}"`;
}
function pick(action, value, text, on, name = '') {
  return `<button type="button" class="btn btn-sm ${on ? 'is-on' : ''}" ${actionAttr(action)}${name ? ` data-list="${esc(name)}"` : ''} data-value="${esc(value)}" aria-pressed="${on}">${text}</button>`;
}
const capital = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const textOf = (v, row) => esc(typeof v === 'function' ? v(row) : v);

/**
 * name          a list that runs its own controls (listControls.js answers them for the whole panel): its List or Cards and
 *               its filter carry data-list-action and this name, the view is the one remembered for the name, and the
 *               filter is the one chosen for it on this page (listFilter). A list given its caller's own viewAction or
 *               filterAction keeps those instead. Either way a named list with a List or Cards control answers to its own
 *               width: a table that cannot fit its frame is drawn as cards (above; listControls.js fitLists redraws it by
 *               the painter its desk registered with watchList or listHost).
 * noun          the plural word for what is listed ("labels", "cases"): names the two control groups for a screen reader
 * filters       [{ value, text, count? }] with filter (the chosen value) and filterAction; a count is shown in brackets
 * view          'list' | 'cards', with viewAction; a list given no viewAction is a table only
 * groups        [{ key, heading, rows, empty, columns?, actions? }] drawn in order; a group with no rows says its empty line
 * columns       [{ head, cell(row), cls?, headCls?, tdCls?(row), card?, cardLabel?, cardCell?, clip?, tip?(row) }]: a table
 *               column unless table is false (a fact only the card has room for), and a fact on the card unless card
 *               is false (the column the card's title already shows); tdCls
 *               marks one row's cell; clip keeps a long value (an email) from widening the table, with tip(row) as the
 *               whole text in its tooltip
 * tableCls      a further class on the table (a dense ledger keeps its own column rules)
 * title, marks  the card's head: the row's name, and the tags beside it
 * actions       row => HTML: the last table column, the card's foot
 * more          HTML under the groups (a "Load earlier" row); loading: one line in place of the whole list
 */
export function recordListHtml({ name = '', noun = 'records', cls = '', rootAttrs = '', filters = null, filter = '', filterAction = null, view = '', viewAction = null,
  groups = [], columns = [], title = null, marks = null, actions = null, more = '', loading = '', tableCls = '' } = {}) {
  if (loading) return `<p class="acct-loading">${esc(loading)}</p>`;
  const ownView = !!name && !viewAction, ownFilter = !!name && !filterAction;
  // a caller that already knows the choice (it picked its rows by it) says so; otherwise the list's own remembered one
  if (ownView) { viewAction = { list: 'view' }; view = view || listView(name); }
  if (ownFilter && filters) { filterAction = { list: 'filter' }; filter = filter || listFilter(name, filters[0]?.value ?? ''); }
  const cards = view === 'cards' && !!viewAction;
  const filterHtml = filters && filterAction
    ? `<div class="ev-label-filter" role="group" aria-label="Filter ${esc(noun)}">${filters.map(f => pick(filterAction, f.value, `${esc(f.text)}${f.count == null ? '' : ` (${Number(f.count) || 0})`}`, f.value === filter, ownFilter ? name : '')).join('')}</div>` : '';
  const viewHtml = viewAction
    ? `<div class="ev-label-view" role="group" aria-label="${esc(capital(noun))} view">${pick(viewAction, 'list', 'List', !cards, ownView ? name : '')}${pick(viewAction, 'cards', 'Cards', cards, ownView ? name : '')}</div>` : '';
  const controls = filterHtml || viewHtml ? `<div class="ev-label-controls">${filterHtml}${viewHtml}</div>` : '';
  const group = g => {
    const rows = g.rows || [], all = g.columns || columns, cols = all.filter(c => c.table !== false), acts = g.actions === undefined ? actions : g.actions;
    const label = g.heading ? ` aria-label="${esc(g.heading)}"` : '';
    if (!rows.length) return `<section class="ev-label-group"${label}>${g.heading ? `<h5>${esc(g.heading)}</h5>` : ''}<p class="acct-empty">${esc(g.empty || `No ${noun}.`)}</p></section>`;
    const content = cards
      ? `<div class="ev-label-cards">${rows.map(row => `<article class="ev-label-card"><div class="ev-label-card-head">${title ? `<strong>${title(row)}</strong>` : ''}${marks ? marks(row) : ''}</div><dl>${all.filter(c => c.card !== false).map(c => `<div><dt>${textOf(c.cardLabel || c.head, row)}</dt><dd>${(c.cardCell || c.cell)(row)}</dd></div>`).join('')}</dl>${acts ? `<div class="ev-label-card-foot">${acts(row)}</div>` : ''}</article>`).join('')}</div>`
      : `<div class="adm-table-scroll ev-label-scroll"><table class="adm-table ev-label-table${tableCls ? ` ${esc(tableCls)}` : ''}"><thead><tr>${cols.map(c => `<th${c.headCls ? ` class="${c.headCls}"` : ''}>${esc(c.head)}</th>`).join('')}${acts ? '<th class="ev-actions-head"><span class="sr-only">Actions</span></th>' : ''}</tr></thead><tbody>${rows.map(row => `<tr>${cols.map(c => { const cls = [c.cls, c.tdCls ? c.tdCls(row) : '', c.clip ? 'ev-label-clip' : ''].filter(Boolean).join(' '); const tip = c.clip && c.tip ? String(c.tip(row) ?? '') : ''; return `<td${cls ? ` class="${cls}"` : ''}${tip ? ` title="${esc(tip)}"` : ''}>${c.cell(row)}</td>`; }).join('')}${acts ? `<td class="ev-actions-cell">${acts(row)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
    return `<section class="ev-label-group"${label}>${g.heading ? `<h5>${esc(g.heading)} <span>${rows.length}</span></h5>` : ''}${content}</section>`;
  };
  // a named list that can be drawn both ways is found by these two attributes when the lists on the page are measured
  const fit = name && viewAction ? ` data-list="${esc(name)}" data-view-fit="1"` : '';
  return `<div class="ev-labels ${cls}" data-list-view="${cards ? 'cards' : 'list'}"${fit} ${rootAttrs}>${controls}${groups.map(group).join('')}${more}</div>`;
}
