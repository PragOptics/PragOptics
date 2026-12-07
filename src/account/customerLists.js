// src/account/customerLists.js
//
// THE CUSTOMERS' LISTS (2026-12-07, Cameron: every table at the look of the Shippo label list, on both layers; this is
// the layer a customer and their team see). A person's purchases from PragOptics, and the grouping of a team's people,
// drawn with the panel's shared list (recordList.js). This file draws; it reads nothing. The formats and tags are the
// panel's own and arrive in `h`.

import { esc } from '../ui/words.js';
import { recordListHtml } from './recordList.js';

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
