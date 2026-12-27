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
// A LIST IS ITS TABLE UNTIL THE PERSON PRESSES CARDS (Cameron, 2026-12-22: "now the ui is gone for that, and its all in
// the breakpoints you have, because you are not making it a scrollable table"). From 2026-12-07 to that date a list
// measured itself and was drawn as cards whenever its table was wider than its frame, and a phone-width window opened
// every list as cards; at the width he works at, the Users, Tenants, Domains and AI desk tables were never drawn. Both
// are gone. The table keeps the width its columns need and its frame scrolls sideways (css/views/admin.css, "A TABLE
// SCROLLS SIDEWAYS"); Cards is the person's own choice, remembered per list, at any width.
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
/** What the List or Cards choice is remembered under. Lists drawn once per thing (a domain's records: "dns-records:example.com") share one choice: the name before the colon. */
export const viewName = name => String(name).split(':')[0];
/** The view a list is drawn in, from the choice stored for it (here, or under the list's own key): Cards only when the person chose Cards; the table otherwise, at every width. */
export function viewFor(stored) { return stored === 'cards' ? 'cards' : 'list'; }
/** The List or Cards one list is drawn in (by its name): the remembered choice; until the person chooses, the table. */
export function listView(name) {
  let stored = null;
  try { stored = localStorage.getItem(VIEW_KEY + viewName(name)); } catch { /* no storage: the table */ }
  return viewFor(stored);
}
export function rememberListView(name, view) {
  if (!['list', 'cards'].includes(view)) return;
  try { localStorage.setItem(VIEW_KEY + viewName(name), view); } catch { /* the choice lasts for this paint only */ }
}

// A named list's chosen filter, kept for this page only: the next sign-in opens every list on its first state again.
const filterChosen = new Map();
export function listFilter(name, fallback = '') { return filterChosen.has(name) ? filterChosen.get(name) : fallback; }
export function rememberListFilter(name, value) { filterChosen.set(name, String(value ?? '')); }

// A GROUP OF MORE THAN A HUNDRED ROWS OPENS ON ITS FIRST HUNDRED (2026-12-24). A press draws its list again, and with 2,000
// people on a team that took 3.2 seconds, on every press. The heading and the filter still count every row, and "Show all"
// under the group draws the rest, for this page. Only in a named list that runs its own controls, for a group with a key.
export const FIRST_ROWS = 100;
/** A group inside a card of its own may open on fewer: `first` on the group (a store's payments, storeCard.js). */
export const firstRows = g => (Number(g?.first) > 0 ? Number(g.first) : FIRST_ROWS);
const allRows = new Set();   // "list group": the groups opened to every row
export function toggleAllRows(name, key) { const g = `${name} ${key}`; if (!allRows.delete(g)) allRows.add(g); }
/** The rows of a group that are drawn. A page that answers a press under its row looks for the row here, not in the whole group. */
export function rowsDrawn(name, g) { return g.rows.length > firstRows(g) && !allRows.has(`${name} ${g.key}`) ? g.rows.slice(0, firstRows(g)) : g.rows; }
const count = n => (Number(n) || 0).toLocaleString('en-US');

/** 'ship-label-filter' is the Environment section's data-env-action; { la: 'case-filter' } is data-la-action (as iconBtn in cards.js). */
function actionAttr(action) {
  const [attr, value] = typeof action === 'string' ? ['data-env-action', action] : Object.entries(action).map(([k, v]) => [`data-${k}-action`, v])[0];
  return `${attr}="${esc(value)}"`;
}
function pick(action, value, text, on, name = '', tip = '') {
  return `<button type="button" class="btn btn-sm ${on ? 'is-on' : ''}" ${actionAttr(action)}${name ? ` data-list="${esc(name)}"` : ''} data-value="${esc(value)}" aria-pressed="${on}"${tip ? ` data-tip="${esc(tip)}"` : ''}>${text}</button>`;
}
const LIST_OR_CARDS = [['list', 'List'], ['cards', 'Cards']];
const capital = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const textOf = (v, row) => esc(typeof v === 'function' ? v(row) : v);

/**
 * name          a list that runs its own controls (listControls.js answers them for the whole panel): its List or Cards and
 *               its filter carry data-list-action and this name, the view is the one remembered for the name, and the
 *               filter is the one chosen for it on this page (listFilter). A list given its caller's own viewAction or
 *               filterAction keeps those instead. Either way the list is its table until the person presses Cards (above).
 * noun          the plural word for what is listed ("labels", "cases"): names the two control groups for a screen reader
 * filters       [{ value, text, count? }] with filter (the chosen value) and filterAction; a count is shown in brackets
 * view          'list' | 'cards', with viewAction; a list given no viewAction is a table only
 * views         [[value, text, tip?]] for a caller with a choice of its own (a data table's Table, Cards and Visuals): 'cards'
 *               draws the cards, any other value the table; a view that is neither brings no groups, and what it shows is `more`
 * groups        [{ key, heading, rows, empty, columns?, actions? }] drawn in order; a group with no rows says its empty line,
 *               and a long one opens on its first rows (FIRST_ROWS above)
 * columns       [{ head, cell(row), cls?, headCls?, tdCls?(row), card?, cardLabel?, cardCell?, wide?(row), clip?, tip?(row) }]: a table
 *               column unless table is false (a fact only the card has room for), and a fact on the card unless card
 *               is false (the column the card's title already shows), across the whole card where wide says so (a long
 *               text); tdCls marks one row's cell; clip keeps a long value (an email) from widening the table, with tip(row) as the
 *               whole text in its tooltip
 * tableCls      a further class on the table (a dense ledger keeps its own column rules)
 * title, marks  the card's head: the row's name, and the tags beside it
 * actions       row => HTML: the last table column, the card's foot
 * under         row => [{ kind, html }]: what stands under a row, in order (what an account still needs, the question a
 *               removal asks, a form opened in place): a line of its own across the table, as wide as the frame and pinned
 *               in view, and on a card a block above its buttons. An entry with no html is left out, so a caller names every
 *               line a row can have and the empty ones fall away
 * rowCls, rowAttrs   row => a further class, and further attributes (already escaped), for the row and for its card
 * more          HTML under the groups (a "Load earlier" row); loading: one line in place of the whole list
 */
export function recordListHtml({ name = '', noun = 'records', cls = '', rootAttrs = '', filters = null, filter = '', filterAction = null, view = '', viewAction = null, views = LIST_OR_CARDS,
  groups = [], columns = [], title = null, marks = null, actions = null, under = null, rowCls = null, rowAttrs = null, more = '', loading = '', tableCls = '' } = {}) {
  if (loading) return `<p class="acct-loading">${esc(loading)}</p>`;
  const ownView = !!name && !viewAction, ownFilter = !!name && !filterAction;
  // a caller that already knows the choice (it picked its rows by it) says so; otherwise the list's own remembered one
  if (ownView) { viewAction = { list: 'view' }; view = view || listView(name); }
  if (ownFilter && filters) { filterAction = { list: 'filter' }; filter = filter || listFilter(name, filters[0]?.value ?? ''); }
  const cards = view === 'cards' && !!viewAction, chosen = views.some(([v]) => v === view) ? view : views[0][0];
  const filterHtml = filters && filterAction
    ? `<div class="ev-label-filter" role="group" aria-label="Filter ${esc(noun)}">${filters.map(f => pick(filterAction, f.value, `${esc(f.text)}${f.count == null ? '' : ` (${count(f.count)})`}`, f.value === filter, ownFilter ? name : '')).join('')}</div>` : '';
  const viewHtml = viewAction
    ? `<div class="ev-label-view" role="group" aria-label="${esc(capital(noun))} view">${views.map(([v, text, tip]) => pick(viewAction, v, esc(text), v === chosen, ownView ? name : '', tip)).join('')}</div>` : '';
  const controls = filterHtml || viewHtml ? `<div class="ev-label-controls">${filterHtml}${viewHtml}</div>` : '';
  const lines = row => (under ? under(row) || [] : []).filter(u => u && u.html);
  const own = (row, cls = '') => { const c = [cls, rowCls ? rowCls(row) : ''].filter(Boolean).join(' '), a = rowAttrs ? rowAttrs(row) : ''; return `${c ? ` class="${c}"` : ''}${a ? ` ${a}` : ''}`; };
  const group = g => {
    const every = g.rows || [], long = ownView && !!g.key && every.length > firstRows(g), rows = long ? rowsDrawn(name, g) : every, all = g.columns || columns, cols = all.filter(c => c.table !== false), acts = g.actions === undefined ? actions : g.actions;
    const label = g.heading ? ` aria-label="${esc(g.heading)}"` : '';
    if (!rows.length) return `<section class="ev-label-group"${label}>${g.heading ? `<h5>${esc(g.heading)}</h5>` : ''}<p class="acct-empty">${esc(g.empty || `No ${noun}.`)}</p></section>`;
    const content = cards
      ? `<div class="ev-label-cards">${rows.map(row => `<article${own(row, 'ev-label-card')}><div class="ev-label-card-head">${title ? `<strong>${title(row)}</strong>` : ''}${marks ? marks(row) : ''}</div><dl>${all.filter(c => c.card !== false).map(c => `<div${c.wide && c.wide(row) ? ' class="ev-fact-long"' : ''}><dt>${textOf(c.cardLabel || c.head, row)}</dt><dd>${(c.cardCell || c.cell)(row)}</dd></div>`).join('')}</dl>${lines(row).map(u => `<div class="ev-label-card-under" data-under="${esc(u.kind)}">${u.html}</div>`).join('')}${acts ? `<div class="ev-label-card-foot">${acts(row)}</div>` : ''}</article>`).join('')}</div>`
      : `<div class="adm-table-scroll ev-label-scroll"><table class="adm-table ev-label-table${tableCls ? ` ${esc(tableCls)}` : ''}"><thead><tr>${cols.map(c => `<th${c.headCls ? ` class="${c.headCls}"` : ''}>${esc(c.head)}</th>`).join('')}${acts ? '<th class="ev-actions-head"><span class="sr-only">Actions</span></th>' : ''}</tr></thead><tbody>${rows.map(row => `<tr${own(row)}>${cols.map(c => { const cls = [c.cls, c.tdCls ? c.tdCls(row) : '', c.clip ? 'ev-label-clip' : ''].filter(Boolean).join(' '); const tip = c.clip && c.tip ? String(c.tip(row) ?? '') : ''; return `<td${cls ? ` class="${cls}"` : ''}${tip ? ` title="${esc(tip)}"` : ''}>${c.cell(row)}</td>`; }).join('')}${acts ? `<td class="ev-actions-cell">${acts(row)}</td>` : ''}</tr>${lines(row).map(u => `<tr class="ev-note-row" data-under="${esc(u.kind)}"><td colspan="${cols.length + (acts ? 1 : 0)}"><div class="ev-subrow">${u.html}</div></td></tr>`).join('')}`).join('')}</tbody></table></div>`;
    const cut = rows.length < every.length;
    const rest = long ? `<div class="ev-key-row"><button type="button" class="btn btn-sm" data-list-action="rows" data-list="${esc(name)}" data-value="${esc(g.key)}" data-first="${firstRows(g)}" aria-expanded="${!cut}">${cut ? `Show all ${count(every.length)}` : `Show the first ${count(firstRows(g))}`}</button><span class="acct-card-note">${cut ? `The first ${count(rows.length)} are shown` : `All ${count(every.length)} are shown`}</span></div>` : '';
    return `<section class="ev-label-group"${label}>${g.heading ? `<h5>${esc(g.heading)} <span>${count(every.length)}</span></h5>` : ''}${content}${rest}</section>`;
  };
  // a named list says its name on its root (a test, or a person reading the page's markup, finds the list by it)
  const named = name && viewAction ? ` data-list="${esc(name)}"` : '';
  return `<div class="ev-labels ${cls}" data-list-view="${cards ? 'cards' : 'list'}"${named} ${rootAttrs}>${controls}${groups.map(group).join('')}${more}</div>`;
}
