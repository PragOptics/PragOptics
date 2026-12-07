// src/account/platformLists.js
//
// THE PLATFORM DESKS' LISTS (2026-12-07, Cameron: every table across the front end at the look of the Shippo label list,
// on "the platform layer ... that I see on my admin login" first). Users, the Overview's top consumers and Azure spend,
// Payments' charges and payouts, the Warranty code inventory and the Catalog's plans and goods, each drawn with the
// panel's shared list (recordList.js): states with their counts, List or Cards, the actions in view.
//
// This file draws; it reads nothing. The rows are the ones each desk already reads, and every figure, tag, tooltip and
// button is the one the plain table carried: the panel's own formats and buttons arrive in `h` (account.js passes its
// functions), so there is one copy of each. Each list has a name and runs its own controls (listControls.js).

import { esc } from '../ui/words.js';
import { recordListHtml, listFilter } from './recordList.js';

const dash = '<span class="adm-muted">—</span>';
const muted = text => `<span class="adm-muted">${esc(text)}</span>`;
const sub = text => (text ? `<span class="ev-label-sub">${esc(text)}</span>` : '');
const tag = (text, cls = '') => `<span class="acct-tag ${cls}">${esc(text)}</span>`;
const code = text => `<code>${esc(text)}</code>`;
const NUM = 'ev-label-number adm-num';
const day = iso => String(iso || '').slice(0, 10);

/* ---------- Users ---------- */

export const USERS_LIST = 'admin-users';
const USER_STATES = [['ACTIVE', 'Active'], ['SUSPENDED', 'Suspended'], ['CLOSED', 'Closed']];
/** The accounts by state, in the order an operator works them; a state with no account is left out, and a state this page does not know is Other. */
export function userGroups(users) {
  const known = new Set(USER_STATES.map(([key]) => key)), list = Array.isArray(users) ? users : [];
  const state = u => String(u?.status || '').toUpperCase();
  const groups = USER_STATES.map(([key, heading]) => ({ key: key.toLowerCase(), heading, rows: list.filter(u => state(u) === key) }));
  groups.push({ key: 'other', heading: 'Other', rows: list.filter(u => !known.has(state(u))) });
  return groups.filter(g => g.rows.length);
}
/** users: the rows the desk's search and filters left; h: { tierPill, statusPill, roleLabel, manageButton, copyIdButton, reviewLine }. */
export function adminUsersHtml({ users, view = '', h } = {}) {
  const list = Array.isArray(users) ? users : [];
  if (!list.length) return '<p class="adm-empty">No users match this view.</p>';
  const flags = u => [
    u.isAdmin ? '<span class="adm-pill adm-flag-admin">admin</span>' : '', u.isDev ? '<span class="adm-pill adm-flag-dev">dev</span>' : '',
    u.canPublishModules ? '<span class="adm-pill">module publisher</span>' : '', u.isAgent ? '<span class="adm-pill adm-flag-agent">agent</span>' : '',
    u.phoneChangesFrozen ? '<span class="adm-pill is-bad" title="Phone changes are paused pending review">phone paused</span>' : ''
  ].filter(Boolean).join(' ') || dash;
  return recordListHtml({
    name: USERS_LIST, noun: 'accounts', view, cls: 'adm-users-list',
    columns: [
      { head: 'Email', card: false, clip: true, tip: u => u.email || '', cell: u => `<span class="ev-label-main">${esc(u.email || '—')}</span>${sub(h.reviewLine(u))}` },
      // the short id and its Copy stand on one line, centred on each other (the button is taller than the text)
      { head: 'Account id', cell: u => (u.userId ? `<span class="act-row"><code class="ev-code" title="${esc(u.userId)}">${esc(String(u.userId).slice(0, 8))}</code>${h.copyIdButton(u)}</span>` : dash) },
      { head: 'Tier', cell: u => h.tierPill(u.tier) },
      { head: 'Role', cell: u => (u.role ? esc(h.roleLabel(u.role)) : dash) },
      { head: 'Flags', cell: flags },
      { head: 'Joined', cell: u => (day(u.createdAt) ? esc(day(u.createdAt)) : dash) },
      { head: 'Shopify review', table: false, cell: u => (h.reviewLine(u) ? esc(h.reviewLine(u)) : dash) }
    ],
    groups: userGroups(list),
    title: u => esc(u.email || u.userId || '—'), marks: u => h.statusPill(u.status),
    actions: u => `<span class="act-row">${h.manageButton(u)}</span>`
  });
}

/* ---------- Overview ---------- */

/** rows: the month's largest API consumers; h: { tierPill, nFmt }. */
export function topConsumersHtml({ rows, view = '', h } = {}) {
  return recordListHtml({
    name: 'admin-top-consumers', noun: 'accounts', view,
    columns: [
      { head: 'Account', card: false, clip: true, tip: u => u.email || '', cell: u => `<span class="ev-label-main">${esc(u.email || '')}</span>` },
      { head: 'Tier', cell: u => h.tierPill(u.tier) },
      { head: 'API calls', headCls: 'adm-num', cls: NUM, cell: u => esc(h.nFmt(u.apiCalls)) },
      { head: '% of base', headCls: 'adm-num', cls: NUM, tdCls: u => (u.apiPctOfBase >= 80 ? 'adm-money-neg' : ''), cell: u => `${esc(String(u.apiPctOfBase))}%` }
    ],
    groups: [{ key: 'top', rows: Array.isArray(rows) ? rows : [], empty: 'No metered use yet this month.' }],
    title: u => esc(u.email || '')
  });
}
/** rows: Azure cost by resource group, month to date; h: { money }. */
export function costGroupsHtml({ rows, view = '', h } = {}) {
  return recordListHtml({
    name: 'admin-cost-groups', noun: 'resource groups', view,
    columns: [
      { head: 'Resource group', card: false, cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: r => `<span title="${esc(r.name)}">${esc(r.name)}</span>` },
      { head: 'Cost', headCls: 'adm-num', cls: NUM, cell: r => esc(h.money(r.cost)) }
    ],
    groups: [{ key: 'groups', rows: Array.isArray(rows) ? rows : [], empty: 'No cost recorded yet this month.' }],
    title: r => esc(r.name)
  });
}

/* ---------- Payments (read from Stripe; read-only by design) ---------- */

const chargeState = c => (c.refunded ? 'refunded' : c.status === 'succeeded' ? 'succeeded' : 'other');
/** charges: Stripe's recent charges; h: { fmtDate, usd, safeUrl }. filter: the list's own choice unless said. */
export function chargesHtml({ charges, filter = '', view = '', h } = {}) {
  const all = Array.isArray(charges) ? charges : [];
  if (!all.length) return '<p class="adm-empty">No charges yet.</p>';
  const asked = filter || listFilter('admin-charges', 'all'), chosen = ['succeeded', 'refunded', 'other'].includes(asked) ? asked : 'all';
  const count = state => all.filter(c => chargeState(c) === state).length;
  const rows = chosen === 'all' ? all : all.filter(c => chargeState(c) === chosen);
  const receipt = c => { const url = h.safeUrl(c.receiptUrl); return `<span class="act-row">${url ? `<a class="btn btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Receipt</a>` : ''}</span>`; };
  return recordListHtml({
    name: 'admin-charges', noun: 'charges', filter: chosen, view,
    filters: [{ value: 'all', text: 'All', count: all.length }, { value: 'succeeded', text: 'Succeeded', count: count('succeeded') }, { value: 'refunded', text: 'Refunded', count: count('refunded') }, { value: 'other', text: 'Other', count: count('other') }],
    columns: [
      { head: 'Date', card: false, cls: 'adm-muted', cell: c => esc(h.fmtDate(c.createdAt)) },
      { head: 'Customer', clip: true, tip: c => c.email || '', cell: c => (c.email ? esc(c.email) : dash) },
      { head: 'Amount', headCls: 'adm-num', cls: NUM, tdCls: c => (c.refunded ? 'adm-money-neg' : c.status === 'succeeded' ? 'adm-money-pos' : ''), cell: c => `${c.refunded ? '-' : ''}${esc(h.usd(c.amountCents))}` },
      { head: 'Status', cell: c => tag(c.refunded ? 'refunded' : c.status || 'unknown', c.refunded ? 'is-bad' : c.status === 'succeeded' ? 'is-verified' : 'is-quiet') }
    ],
    groups: [{ key: 'charges', rows, empty: 'No charges in this view.' }],
    title: c => esc(h.fmtDate(c.createdAt)), actions: receipt
  });
}
/** payouts: Stripe's recent payouts to the bank; h: { fmtDate, usd }. */
export function payoutsHtml({ payouts, view = '', h } = {}) {
  const all = Array.isArray(payouts) ? payouts : [];
  if (!all.length) return '<p class="adm-empty">No payouts yet.</p>';
  const paid = all.filter(p => p.status === 'paid'), coming = all.filter(p => p.status !== 'paid');
  return recordListHtml({
    name: 'admin-payouts', noun: 'payouts', view,
    columns: [
      { head: 'Created', card: false, cls: 'adm-muted', cell: p => esc(h.fmtDate(p.createdAt)) },
      { head: 'Arrives', cls: 'adm-muted', cell: p => esc(h.fmtDate(p.arrivalAt)) },
      { head: 'Amount', headCls: 'adm-num', cls: NUM, tdCls: p => (p.status === 'paid' ? 'adm-money-pos' : ''), cell: p => esc(h.usd(p.amountCents)) },
      { head: 'Status', cell: p => tag(String(p.status || 'unknown').replaceAll('_', ' '), p.status === 'paid' ? 'is-verified' : 'is-pending') }
    ],
    groups: [{ key: 'coming', heading: 'On the way', rows: coming }, { key: 'paid', heading: 'Paid', rows: paid }].filter(g => g.rows.length),
    title: p => esc(h.fmtDate(p.createdAt))
  });
}

/* ---------- Warranty: the code inventory ---------- */

/** codes: the rows of the desk's tab (Available, Claimed or All). */
export function warrantyCodesHtml({ codes, view = '' } = {}) {
  const all = Array.isArray(codes) ? codes : [];
  if (!all.length) return '<p class="adm-empty">No codes in this view.</p>';
  const claimed = c => c.status === 'CLAIMED';
  return recordListHtml({
    name: 'admin-codes', noun: 'codes', view,
    columns: [
      { head: 'Code', card: false, cell: c => code(c.code) },
      { head: 'Product', cell: c => esc(c.productId || 'Any') },
      { head: 'Issued', cls: 'adm-muted', cell: c => esc(day(c.issuedAt)) || dash },
      { head: 'Claimed by', clip: true, tip: c => c.claimedByEmail || '', cell: c => (c.claimedByEmail ? esc(c.claimedByEmail) : dash) }
    ],
    groups: [{ key: 'available', heading: 'Available', rows: all.filter(c => !claimed(c)) }, { key: 'claimed', heading: 'Claimed', rows: all.filter(claimed) }].filter(g => g.rows.length),
    title: c => code(c.code), marks: c => `<span class="adm-pill ${claimed(c) ? 'is-claimed' : 'is-available'}">${esc(c.status)}</span>`
  });
}

/* ---------- Catalog ---------- */

/** rows: this lane's plan and add-on prices, as the ping carries them. */
export function catalogPlansHtml({ rows, view = '' } = {}) {
  return recordListHtml({
    name: 'admin-catalog-plans', noun: 'prices', view,
    columns: [
      { head: 'Lookup key', card: false, cell: r => code(r.lookupKey) },
      { head: 'Interval', cell: r => esc(r.interval || '') || dash },
      { head: 'Amount', cls: 'ev-label-number', cell: r => (r.amount !== '' && r.amount != null ? `$${(Number(r.amount) / 100).toFixed(2)}` : dash) }
    ],
    groups: [{ key: 'plans', rows: Array.isArray(rows) ? rows : [], empty: 'No catalog rows on this lane yet.' }],
    title: r => code(r.lookupKey)
  });
}
/** goods: the physical goods the sync bound from Stripe; h: { usd }. */
export function catalogGoodsHtml({ goods, view = '', h } = {}) {
  const all = Array.isArray(goods) ? goods : [];
  if (!all.length) return '<p class="adm-empty">No goods rows yet. Give the Stripe product its lookup key, then Sync from Stripe.</p>';
  return recordListHtml({
    name: 'admin-goods', noun: 'goods', view,
    columns: [
      { head: 'Product', card: false, cell: g => `<span class="ev-label-main">${esc(g.name || g.sku)}</span>${sub(g.sku && g.name ? g.sku : '')}` },
      { head: 'SKU', table: false, cell: g => code(g.sku) },
      { head: 'Configuration', cell: g => `${esc(g.variant)}${sub(g.nickname)}` },
      { head: 'Price', headCls: 'adm-num', cls: NUM, cell: g => (g.amount == null ? dash : esc(h.usd(g.amount))) },
      { head: 'Unit cost', headCls: 'adm-num', cls: NUM, cell: g => (g.costCents == null ? '<span class="adm-muted" title="Set po_cost_cents on the Stripe product and sync">—</span>' : esc(h.usd(g.costCents))) },
      { head: 'Tax code', cell: g => (g.taxCode ? code(g.taxCode) : muted('general goods by default')) },
      { head: 'Ships', cell: g => (g.physical ? 'yes' : 'no') },
      { head: 'Lookup key', cell: g => code(g.lookupKey) }
    ],
    groups: [{ key: 'active', heading: 'Active', rows: all.filter(g => g.active) }, { key: 'retired', heading: 'Retired', rows: all.filter(g => !g.active) }].filter(g => g.rows.length),
    title: g => esc(g.name || g.sku), marks: g => (g.active ? tag('active', 'is-verified') : `<span class="acct-tag" title="${esc(g.retiredAt || '')}">retired</span>`)
  });
}
