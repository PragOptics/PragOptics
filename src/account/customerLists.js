// src/account/customerLists.js
//
// THE CUSTOMERS' LISTS (2026-12-07, Cameron: every table at the look of the Shippo label list, on both layers; this is
// the layer a customer and their team see). A person's purchases from PragOptics, the grouping of a team's people, and
// an environment's API keys, drawn with the panel's shared list (recordList.js). This file draws; it reads nothing. The
// formats and tags are the panel's own and arrive in `h`; the icon buttons are the panel's one copy in cards.js.

import { esc } from '../ui/words.js';
import { recordListHtml, listFilter } from './recordList.js';
import { iconBtn, ico } from './cards.js';

const dash = '<span class="adm-muted">—</span>';
const sub = text => (text ? `<span class="ev-label-sub">${esc(text)}</span>` : '');

/* ---------- Shop purchases: what the person bought from PragOptics ---------- */

const ORDER_STATES = [['shipped', 'On the way'], ['preparing', 'Being prepared'], ['delivered', 'Delivered'], ['refunded', 'Refunded or returned'], ['unpaid', 'Payment not completed'], ['closed', 'Closed']];
function orderState(o) {
  const s = String(o?.status || '').toUpperCase();
  if (s === 'SHIPPED') return 'shipped';
  if (s === 'PAID' || s === 'LABEL_PURCHASED') return 'preparing';
  if (s === 'DELIVERED') return 'delivered';
  if (['REFUNDED', 'PARTIALLY_REFUNDED', 'RETURNED'].includes(s)) return 'refunded';
  if (['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(s)) return 'unpaid';
  return 'closed';   // a status this page does not know is never shown as on its way
}
/** The purchases by where each stands, what is moving first; a state with no purchase is left out. */
export function myOrderGroups(orders) {
  const list = Array.isArray(orders) ? orders : [];
  return ORDER_STATES.map(([key, heading]) => ({ key, heading, rows: list.filter(o => orderState(o) === key) })).filter(g => g.rows.length);
}
/** orders: GET v1/orders/mine; h: { fmtDate, fmtDay, usd, linesLabel, statusPill, safeUrl, carrierWords }. */
export function myOrdersHtml({ orders, view = '', h } = {}) {
  const list = Array.isArray(orders) ? orders : [];
  if (!list.length) return '<p class="acct-empty">No orders on this account yet.</p>';
  const number = o => { const url = h.safeUrl(o.trackingUrl); return url ? `<a class="acct-inline-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(o.trackingNumber)}</a>` : `<code>${esc(o.trackingNumber)}</code>`; };
  // the carrier's latest word under the number, and the journey (the map and the scans) one press away where the order carries it
  const tracking = o => {
    if (!o.trackingNumber) return dash;
    const word = o.shipmentStatus ? `${h.carrierWords(o.shipmentStatus)}${o.lastTrackUpdateAt ? ` · ${h.fmtDay(o.lastTrackUpdateAt)}` : ''}` : '';
    return `${number(o)}${sub(word)}`;
  };
  return recordListHtml({
    name: 'my-orders', noun: 'orders', view,
    columns: [
      { head: 'Date', card: false, cls: 'adm-muted', cell: o => esc(h.fmtDate(o.createdAt)) },
      { head: 'Items', cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: o => `<span title="${esc(h.linesLabel(o.lines))}">${esc(h.linesLabel(o.lines))}</span>`, cardCell: o => esc(h.linesLabel(o.lines)) },
      { head: 'Total', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: o => `${esc(h.usd(o.totalCents))}${Number(o.taxCents) > 0 ? sub(`incl. ${h.usd(o.taxCents)} tax`) : ''}` },
      { head: 'Status', cell: o => h.statusPill(o.status) },
      { head: 'Tracking', cell: tracking }
    ],
    groups: myOrderGroups(list),
    title: o => esc(h.fmtDate(o.createdAt)),
    actions: o => `<span class="act-row">${o.trackingNumber && o.tracking ? `<button class="btn btn-sm" type="button" data-order-journey="${esc(o.orderId)}">View journey</button>` : ''}</span>`
  });
}

/* ---------- Team: the roster's groups ---------- */

/** A team's people by standing: those who can work, then those suspended; a group with nobody is left out. */
export function memberGroups(members) {
  const list = Array.isArray(members) ? members : [];
  const suspended = m => String(m?.status || '').toUpperCase() === 'SUSPENDED';
  return [{ key: 'active', heading: 'Active', rows: list.filter(m => !suspended(m)) }, { key: 'suspended', heading: 'Suspended', rows: list.filter(suspended) }].filter(g => g.rows.length);
}

/* ---------- Environment: API keys ---------- */

/** The Environment section's API keys, by name, for the panel's list controls (listControls.js). */
export const KEYS_LIST = 'env-keys';
/**
 * The keys by standing: active, then revoked. The service refuses a call with any key whose status is not ACTIVE
 * (apiKeyStore.js verify), so a status this page does not know is listed with the revoked keys, never as active.
 */
export function keyGroups(keys) {
  const list = Array.isArray(keys) ? keys : [];
  const active = k => String(k?.status || '').toUpperCase() === 'ACTIVE';
  return [{ key: 'active', heading: 'Active keys', rows: list.filter(active), empty: 'No active keys.' }, { key: 'revoked', heading: 'Revoked keys', rows: list.filter(k => !active(k)), empty: 'No revoked keys.' }];
}
/**
 * keys: GET /environment/keys (null while it loads); me: the signed-in member's userId; canManage: the member may revoke
 * anyone's key (an owner or admin), otherwise only their own; armed: the keyId whose Revoke was pressed once and asks
 * again; h: { fmtDate }. The revoke controls are the Environment section's own data-env-action names.
 */
export function keysListHtml({ keys, me = '', canManage = false, armed = '', filter = '', view = '', h } = {}) {
  if (keys == null) return recordListHtml({ loading: 'Loading keys…' });
  const list = Array.isArray(keys) ? keys : [];
  if (!list.length) return '<p class="acct-empty">No keys yet.</p>';
  const [active, revoked] = keyGroups(list);
  const asked = filter || listFilter(KEYS_LIST, 'active'), chosen = ['active', 'revoked', 'all'].includes(asked) ? asked : 'active';
  const mine = k => !!k.createdBy && k.createdBy === me;
  const actions = k => {
    if (!(String(k.status || '').toUpperCase() === 'ACTIVE' && (mine(k) || canManage))) return '<span class="act-row"></span>';
    const id = `data-key="${esc(k.keyId)}" data-label="${esc(k.label || k.prefix)}"`;
    // no tip on the pressed button: the pointer is on it the moment it changes, and a bubble there covers Keep it (cards.js armed())
    return armed === k.keyId
      ? `<span class="act-row"><button class="btn btn-sm btn-ico is-armed" type="button" data-env-action="key-revoke" ${id} aria-label="Revoke? Every call with it stops. Press again to confirm.">${ico('trash')}<span>Revoke?</span></button>${iconBtn('key-arm-cancel', 'x', 'Keep it', '', 'btn-arm-cancel')}</span>`
      : `<span class="act-row">${iconBtn('key-revoke', 'trash', 'Revoke this key: every call with it stops', id, 'is-risky')}</span>`;
  };
  const label = k => esc(k.label || 'Unlabelled');
  return recordListHtml({
    name: KEYS_LIST, noun: 'keys', view,
    filters: [{ value: 'active', text: 'Active', count: active.rows.length }, { value: 'revoked', text: 'Revoked', count: revoked.rows.length }, { value: 'all', text: 'All', count: list.length }], filter: chosen,
    columns: [
      { head: 'Label', card: false, clip: true, tip: k => k.label || 'Unlabelled', cell: k => `<span class="ev-label-main">${label(k)}</span>` },
      { head: 'Key', cell: k => `<code class="ev-prefix">${esc(k.prefix)}_…</code>` },
      { head: 'Scopes', cell: k => (k.scopes || []).map(s => `<span class="acct-tag">${esc(s)}</span>`).join(' ') || dash },
      { head: 'Made by', clip: true, tip: k => k.createdByEmail || '', cell: k => (k.createdByEmail || mine(k) ? `${esc(k.createdByEmail || '')}${mine(k) ? ' <span class="adm-muted">(you)</span>' : ''}` : dash) },
      { head: 'Last used', cls: 'adm-muted', cell: k => (k.lastUsedAt ? esc(h.fmtDate(k.lastUsedAt)) : 'never') }
    ],
    groups: chosen === 'all' ? [active, revoked] : chosen === 'revoked' ? [revoked] : [active],
    title: label, marks: k => (String(k.status || '').toUpperCase() === 'ACTIVE' ? '<span class="acct-tag is-verified">active</span>' : `<span class="acct-tag">${esc(String(k.status || 'revoked').toLowerCase())}</span>`),
    actions
  });
}
