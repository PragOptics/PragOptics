// src/account/adminOrders.js
//
// THE SHOP ORDERS DESK'S LEDGER (2026-12-07, the list pass: every table in the panel follows the Shippo label list).
// The orders PragOptics' own shop took, drawn with the panel's shared list (recordList.js) and grouped by what each
// order needs next, so the desk says at a glance how many wait for a label, how many are on the way and how many are
// done. Every money column, its tooltip and every action is the one the plain table had (2026-09 to 2026-11); only
// the arrangement changed. The rows are the ones the desk's tab and date range already read; nothing more is read.
//
// The money rules (net, tax still owed, what can be refunded), the date and dollar formats and the status tag are the
// panel's own and arrive in `h`, so there is one copy of each: account.js passes its functions.

import { esc } from '../ui/words.js';
import { recordListHtml } from './recordList.js';

const STAGES = [
  ['needs-label', 'Needs a label'], ['labeled', 'Label bought, waiting to ship'], ['shipped', 'On the way'], ['delivered', 'Delivered'],
  ['no-ship', 'Paid, nothing to ship'], ['refunded', 'Refunded or returned'], ['unpaid', 'Not paid'], ['closed', 'Abandoned or canceled']
];
const ICON = {
  print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>',
  label: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
  refund: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>'
};

/** An order has something to ship when it carries a carrier, a shipping charge or a rate (the desk's rule since 2026-09). */
export function isPhysical(o) { return !!(o?.shipCarrier || o?.shippingCents || o?.shipRateCents); }
const hasLabel = o => /^https:\/\//i.test(String(o?.labelUrl || ''));

/** What an order needs next. A status this page does not know is 'closed': it is never shown as waiting for a label. */
export function orderStage(o) {
  const s = String(o?.status || '').toUpperCase();
  if (s === 'PAID') return !isPhysical(o) ? 'no-ship' : hasLabel(o) ? 'labeled' : 'needs-label';
  if (s === 'LABEL_PURCHASED') return 'labeled';
  if (s === 'SHIPPED') return 'shipped';
  if (s === 'DELIVERED') return 'delivered';
  if (['REFUNDED', 'PARTIALLY_REFUNDED', 'RETURNED'].includes(s)) return 'refunded';
  if (['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(s)) return 'unpaid';
  return 'closed';
}

/** The orders as stages, what needs doing first; a stage with no order is left out. Each keeps the order the read gave. */
export function orderStageGroups(orders) {
  const by = new Map(STAGES.map(([key]) => [key, []]));
  for (const o of Array.isArray(orders) ? orders : []) by.get(orderStage(o)).push(o);
  return STAGES.filter(([key]) => by.get(key).length).map(([key, heading]) => ({ key, heading, rows: by.get(key) }));
}

/**
 * orders: the rows the desk read; view: 'list' | 'cards'; truncated: the read left the oldest out.
 * h: { fmtDate, fmtDay, usd, linesLabel, statusPill, net, taxKept, refundable, safeUrl } from the panel, and remove(id), the button
 * that takes an order off the shop, for the platform owner alone (ordersRemove.js).
 */
export function adminOrdersHtml({ orders, view = 'list', truncated = false, h } = {}) {
  const list = Array.isArray(orders) ? orders : [];
  if (!list.length) return '<p class="adm-empty">No orders in this view.</p>';
  const dash = '<span class="adm-muted">—</span>';
  const amt = c => (c == null ? dash : esc(h.usd(c)));
  const tip = (text, html) => (text ? `<span title="${esc(text)}">${html}</span>` : html);
  const taxBad = o => o.taxStatus === 'uncalculated';
  const taxTitle = o => taxBad(o) ? 'Sales tax was NOT calculated on this order. Remit it by hand.' : (o.taxSummary ? `Stripe Tax: ${o.taxSummary}` : (o.taxCents ? 'Sales tax' : 'No taxable goods'));
  const shipTitle = o => o.shipRateCents ? `Rate ${h.usd(o.shipRateCents)}${o.shippingCents ? '' : ', shipped free'}` : '';
  const labelTitle = o => o.labelCostCents != null ? `Label cost ${h.usd(o.labelCostCents)}${o.shippingCents ? `, customer paid ${h.usd(o.shippingCents)}` : ', customer paid nothing'}` : (o.labelUrl ? 'Label bought; cost not recorded yet' : 'No label yet');
  const netTitle = o => { const net = h.net(o), kept = h.taxKept(o); return net == null ? 'Net is known once Stripe reports its fee'
    : `Net: total ${h.usd(o.totalCents)}${o.refundedCents ? ` less refunds ${h.usd(o.refundedCents)}` : ''}${kept ? ` less tax owed ${h.usd(kept)}` : ''} less Stripe fee ${h.usd(o.stripeFeeCents)}${o.labelCostCents != null ? ` less label ${h.usd(o.labelCostCents)}` : ''}${o.cogsCents != null ? ` less unit cost ${h.usd(o.cogsCents)}` : ''}`; };
  const tracking = o => {
    if (!o.trackingNumber) return dash;
    const tail = `…${esc(String(o.trackingNumber).slice(-8))}`, url = h.safeUrl(o.trackingUrl);
    return tip(o.trackingNumber, url ? `<a class="acct-inline-link" href="${esc(url)}" target="_blank" rel="noopener">${tail}</a>` : `<code>${tail}</code>`);
  };
  const actions = o => {
    const label = h.safeUrl(o.labelUrl), paid = String(o.status).toUpperCase() === 'PAID';
    const print = label ? `<a class="btn btn-sm btn-lead" href="${esc(label)}" target="_blank" rel="noopener" title="Opens the 4x6 label PDF for printing">${ICON.print}Print</a>`
      : (paid && isPhysical(o) ? `<button class="btn btn-sm btn-lead btn-primary" type="button" data-adm-action="order-label" data-order="${esc(o.orderId)}" title="Buys the shipping label from Shippo with the rate the customer paid for">${ICON.label}Buy label</button>` : '');
    const refund = h.refundable(o) ? `<button class="btn btn-sm btn-lead is-danger" type="button" data-adm-action="order-refund"
                 data-order="${esc(o.orderId)}" data-total="${Number(o.totalCents) || 0}"
                 data-refunded="${Number(o.refundedCents) || 0}" data-goods="${Number(o.goodsCents) || 0}"
                 title="Refund this order through Stripe (a hardware return)">${ICON.refund}Refund</button>` : '';
    return `<span class="act-row adm-order-actions">${print}${refund}${h.remove ? h.remove(o.orderId) : ''}</span>`;
  };
  const num = 'adm-num cell-tight';
  const columns = [
    { head: 'Date', cls: 'adm-muted cell-tight', cell: o => tip(h.fmtDate(o.createdAt), esc(h.fmtDay(o.createdAt))) },
    // THE LEDGER FITS A LAPTOP (2026-12-07): twelve columns left the customer and the items a few letters each at a
    // 1400px window, with Tracking partly under the pinned buttons. What was bought now sits under who bought it, and
    // the tracking number under the status (below): ten columns. A card has the room and keeps Items and Tracking as
    // their own facts. The tooltip on the customer says both in full.
    { head: 'Customer', cls: 'od-ellip', card: false, cell: o => `<span class="ev-label-main" title="${esc(`${o.email || ''} · ${h.linesLabel(o.lines)}`)}">${esc(o.email || '')}</span><span class="ev-label-sub">${esc(h.linesLabel(o.lines))}</span>` },
    { head: 'Items', table: false, cell: o => esc(h.linesLabel(o.lines)) },
    { head: 'Goods', headCls: 'adm-num', cls: num, cell: o => amt(o.goodsCents) },
    { head: 'Ship', headCls: 'adm-num', cls: num, cell: o => tip(shipTitle(o), o.shippingCents ? amt(o.shippingCents) : (isPhysical(o) ? '<span class="adm-muted">Free</span>' : dash)) },
    { head: 'Tax', headCls: 'adm-num', cls: num, cell: o => tip(taxTitle(o), taxBad(o) ? 'none' : (o.taxCents ? amt(o.taxCents) : dash)), tdCls: o => (taxBad(o) ? 'od-bad' : '') },
    { head: 'Total', headCls: 'adm-num', cls: num, cell: o => `${amt(o.totalCents)}${o.refundedCents ? `<div class="adm-muted adm-money-neg">-${esc(h.usd(o.refundedCents))}</div>` : ''}` },
    { head: 'Fee', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => tip('Stripe processing fee', o.stripeFeeCents == null ? dash : '-' + esc(h.usd(o.stripeFeeCents))) },
    { head: 'Label', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => tip(labelTitle(o), o.labelCostCents == null ? (o.labelUrl ? '?' : dash) : '-' + esc(h.usd(o.labelCostCents))) },
    { head: 'Net', headCls: 'adm-num', cls: num, cell: o => { const net = h.net(o); return tip(netTitle(o), net == null ? dash : esc(h.usd(net))); } },
    { head: 'Status', cls: 'cell-tight', card: false, cell: o => `${h.statusPill(o.status)}${o.labelError ? `<div class="adm-muted" title="${esc(o.labelError)}">label error</div>` : ''}${o.trackingNumber ? `<span class="ev-label-sub">${tracking(o)}</span>` : ''}` },
    { head: 'Tracking', table: false, cell: tracking }
  ];
  return recordListHtml({
    name: 'admin-orders', noun: 'orders', cls: 'adm-orders-list', viewAction: { adm: 'orders-view' }, view, tableCls: 'adm-table--orders',
    groups: orderStageGroups(list), columns, actions,
    title: o => esc(o.email || o.orderId || ''), marks: o => `${h.statusPill(o.status)}${o.labelError ? `<span class="adm-muted" title="${esc(o.labelError)}">label error</span>` : ''}`,
    more: truncated ? '<p class="adm-note">The oldest orders were left out of this view. Narrow the date range to see them.</p>' : ''
  });
}
