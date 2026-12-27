// src/account/platformLists.js
//
// THE PLATFORM DESKS' LISTS (2026-12-07, Cameron: every table across the front end at the look of the Shippo label list,
// on "the platform layer ... that I see on my admin login" first). Users, the Overview's top consumers and Azure spend,
// Payments' charges and payouts, the Warranty code inventory and the Catalog's plans and goods, each drawn with the
// panel's shared list (recordList.js): states with their counts, List or Cards, the actions in view. Also the Tenants
// desk's bandwidth cell and its Reset bandwidth button (at the end; the desk itself is drawn in team.js).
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
// "Oct 1, 2026", read in UTC like the server's own words (2026-12-11; was "2026-10-01")
const day = iso => { const t = Date.parse(String(iso || '')); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''; };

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
export function chargesHtml({ charges, filter = '', view = '', h, first = 0 } = {}) {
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
    groups: [{ key: 'charges', rows, first, empty: 'No charges in this view.' }],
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
      { head: 'Amount', cls: 'ev-label-number', cell: r => (r.amount !== '' && r.amount != null ? `$${(Number(r.amount) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : dash) }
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

/* ---------- Tenants: this month's bandwidth and the platform admin's reset (2026-12-07) ---------- */
// Cameron: "i need a bandwidth reset for users that i can reset for them from the admin panel". The desk's rows carry
// the environment's bandwidth as the tenant view reads it (usedBytes, limitBytes, month, paused); the reset is
// POST v1/admin/tenants/bandwidth/reset (backend auth/bandwidthReset.js), pressed and confirmed in team.js.

/** Bytes in the desk's words: MB under a GB (one decimal under 10 MB), GB with up to two decimals under 10 GB, whole above. */
export function bandwidthWords(n) {
  const v = Math.max(0, Number(n) || 0), MB = 1024 * 1024, GB = 1024 * MB;
  if (v < GB) { const m = v / MB; return `${m < 10 ? Math.round(m * 10) / 10 : Math.round(m)} MB`; }
  const g = v / GB;
  return `${g < 10 ? Math.round(g * 100) / 100 : Math.round(g)} GB`;
}
/** One environment's bandwidth on the desk: this month's figure (a figure the pass wrote in an earlier month is not this month's), the allowance, the pause. */
export function tenantBandwidth(t, month) {
  const b = t?.bandwidth || {};
  return { used: String(b.month || '') === String(month) ? Math.max(0, Number(b.usedBytes) || 0) : 0, limit: Math.max(0, Number(b.limitBytes) || 0), paused: b.paused === true };
}
const PAUSED_TAG = '<span class="acct-tag is-bad" title="Its published sites are paused for bandwidth until the month turns or its bandwidth is reset">paused</span>';
/** The desk's Bandwidth cell: this month's figure against the allowance, the share of it, and the pause. */
export function tenantBandwidthCell(t, { month } = {}) {
  const { used, limit, paused } = tenantBandwidth(t, month);
  if (!limit && !used) return paused ? PAUSED_TAG : dash;
  return `<span class="adm-num">${esc(bandwidthWords(used))} / ${esc(bandwidthWords(limit))}</span>${sub(limit ? `${Math.floor((used / limit) * 100)}% this month` : 'this month')}${paused ? `<div>${PAUSED_TAG}</div>` : ''}`;
}
/**
 * The same figure as a line under the Storage cell, for the desk's table. A column of its own made the table wider than
 * its frame in a 1400px window and turned the desk into cards (measured 2026-12-07 in the local run: 1,085px needed,
 * 958px there); the cards keep a Bandwidth fact of their own (tenantBandwidthCell). It is the list's sub-line, which
 * wraps in a cell marked ev-label-wrap rather than widen the column. Shown for an environment that is running (READY, or
 * SUSPENDED with its figure kept).
 */
export function tenantBandwidthLine(t, { month } = {}) {
  const phase = String(t?.phase || (t?.provisioned ? 'READY' : '')).toUpperCase();
  if (phase !== 'READY' && phase !== 'SUSPENDED') return '';
  const { used, limit, paused } = tenantBandwidth(t, month);
  if (!limit && !used && !paused) return '';
  return `${sub(`bandwidth ${bandwidthWords(used)}${limit ? ` / ${bandwidthWords(limit)}` : ''}`)}${paused ? `<div>${PAUSED_TAG}</div>` : ''}`;
}
/**
 * The row's Reset bandwidth: for the platform admin only (the server refuses anyone else, and an operations reader sees the
 * figure without the button), on a READY environment with something to reset. iconBtn is the panel's (cards.js).
 */
export function bandwidthResetButton(t, { month, admin = false, iconBtn } = {}) {
  const phase = String(t?.phase || (t?.provisioned ? 'READY' : '')).toUpperCase();
  if (!admin || phase !== 'READY' || typeof iconBtn !== 'function') return '';
  const { used, paused } = tenantBandwidth(t, month);
  if (!used && !paused) return '';
  const name = t.organizationName || t.ownerEmail || 'this environment';
  return iconBtn({ tenant: 'bandwidth-reset' }, 'refresh', `Reset this month's bandwidth for ${name}: it counts from now${paused ? ' and its paused sites come back' : ''}; the plan and its allowance stay as they are`,
    `data-env="${esc(t.environmentId)}" data-name="${esc(name)}" data-paused="${paused ? '1' : '0'}"`, 'is-risky');
}
/** What the desk says once the reset is done (text, not HTML): what had counted, and what came back. */
export function bandwidthResetDone(r, name) {
  const parts = [`The bandwidth of ${name} counts from now.`, `${bandwidthWords(r?.bytesBefore)} had counted this month before the reset.`];
  if (r?.resumed) {
    const back = Array.isArray(r.back) ? r.back.filter(Boolean).map(String) : [];
    parts.push(back.length ? `Its ${back.join(' and ')} sites are being served again.` : 'The pause is lifted; no site came back, because none was set aside or its lane is held for the community standards.');
  }
  if (r?.note) parts.push(String(r.note));
  return parts.join(' ');
}
