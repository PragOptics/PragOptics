// src/account/supplierOrders.js
//
// ORDERS AT A SHOPIFY SUPPLIER (2026-12-30, PO-0039). An order for a supplier's product is prepared in the supplier's own
// Shopify store, and the person pays it there, at that store's own Shopify checkout: the shipping is chosen there, the money
// goes from the person to the supplier, and PragOptics never touches it. Shopify then makes the order and the supplier sends
// it. Until that day the platform put a finished order into the store and the supplier billed for it some other way.
//
// The orders are the environment's own rows (table supplier_orders), listed newest first under the connected accounts of an
// environment that has a supplier: where each stands, the way to the checkout of one that waits for its payment, and its
// tracking. They are read once when the card is, a page at a time. One is asked for at the supplier's store when the person
// presses its check, and by itself once, when they come back to this page from its checkout.

import { PRAG_API_BASE } from '../runtime/config.js';
import { esc } from '../ui/words.js';
import { recordListHtml, listFilter } from './recordList.js';
import { listHost } from './listControls.js';
import { dash, sub } from './customerLists.js';
import { ico, stateIcon, stateLead } from './cards.js';
import { publicWebUrl } from './shopifySupplier.js';

export const SUPPLIER_ORDERS_LIST = 'supplier-orders';
const ROWS = `${PRAG_API_BASE}/environment/data/supplier_orders`, STATUS = `${PRAG_API_BASE}/environment/connections/shopify/order-status`, PAGE = 100;
const STATES = [['pay', 'To pay'], ['waiting', 'With the supplier'], ['sent', 'Sent'], ['ended', 'Canceled or refunded']];

let D = null;   // apiFetch, fmtDate, friendlyError
let X = null;   // url(path, extra), post(url, body), scope() (changes with the session, the team and the lane), suppliers(): the connected Shopify rows, manage(), paint(): the card
let st = fresh();
function fresh() { return { rows: null, after: '', busy: false, checking: '', note: '', error: '', paying: '' }; }
export function setSupplierOrdersContext(deps, ctx) { D = deps; X = ctx; }
export function resetSupplierOrders() { st = fresh(); }

/** The Shopify record an order stands on: the draft it was prepared as, or, for one from before 2026-12-30, the order. */
const refOf = o => String(o?.draftId || o?.supplierOrderId || '');
const words = v => String(v ?? '').trim();
const status = o => words(o?.status).toUpperCase();
/** The orders in an answer of the data route, each with the key of its row; a row that is no order (typed by hand) is not listed here. */
export function supplierOrderRows(answer) {
  if (!answer || answer.ok === false || !Array.isArray(answer.items)) return [];
  return answer.items.filter(r => r?.value && typeof r.value === 'object' && refOf(r.value) && words(r.value.supplier)).map(r => ({ ...r.value, key: r.key }));
}
/** Whether an order that Shopify made is paid, by Shopify's own word: a store can take the payment later (a bank transfer), and then it is open. '' when it is not known. */
function payment(o) {
  const p = words(o?.payment).toUpperCase();
  return ['PAID', 'AUTHORIZED', 'PARTIALLY_REFUNDED'].includes(p) ? 'paid' : ['PENDING', 'PARTIALLY_PAID', 'EXPIRED', 'VOIDED'].includes(p) ? 'open' : p === 'REFUNDED' ? 'refunded' : '';
}
export function supplierOrderState(o) {
  const s = status(o);
  return s === 'AWAITING_PAYMENT' ? 'pay' : s === 'FULFILLED' ? 'sent' : s === 'CANCELLED' || payment(o) === 'refunded' ? 'ended' : 'waiting';
}
export function supplierOrderWords(o) {
  const s = status(o);
  if (s === 'AWAITING_PAYMENT') return 'Waiting for your payment';
  if (s === 'CANCELLED') return 'Canceled';
  if (s === 'FULFILLED') return 'Sent';
  if (s === 'PARTIALLY_FULFILLED') return 'Partly sent';
  return { paid: 'Paid, not sent yet', open: 'Payment open', refunded: 'Refunded' }[payment(o)] || 'Not sent yet';
}
const total = o => { const n = Number(o?.total); return words(o?.total) && Number.isFinite(n) ? `${words(o.currency)} ${n.toFixed(2)}`.trim() : ''; };
/** What stands in for a name when an order carries none. */
const nameOf = o => words(o?.name) || refOf(o).split('/').pop();

function tracking(o) {
  const parts = (Array.isArray(o.tracking) ? o.tracking : []).filter(t => words(t?.number)).map(t => {
    const url = publicWebUrl(t.url), number = esc(words(t.number)), by = words(t.company);
    return `${by ? `${esc(by)} ` : ''}${url ? `<a class="acct-inline-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${number}</a>` : number}`;
  });
  return parts.length ? parts.join('<br>') : dash;
}
/** What an order to pay asks for stands on the line under its row, which is always in view: on a phone the actions column is a scroll away. */
function payLine(o, h) {
  const pay = h.manage && supplierOrderState(o) === 'pay' ? publicWebUrl(o.payUrl) : '';
  return pay ? `<span class="act-row"><a class="btn btn-sm btn-lead btn-primary" href="${esc(pay)}" target="_blank" rel="noopener noreferrer" data-supplier-pay="${esc(o.key)}" data-tip="Opens the supplier’s own Shopify checkout for this order">${ico('external')}<span>Pay at their checkout</span></a></span>` : '';
}
function actions(o, h) {
  const state = supplierOrderState(o), busy = h.checking === o.key;
  if (!h.manage || state === 'ended') return '<span class="act-row"></span>';
  return `<span class="act-row">${stateIcon('supplier-order-check', 'check', state === 'pay' ? 'Check whether it is paid' : 'Check it at the supplier’s store', { out: busy, busyWord: 'Checking…', waiting: h.checking && !busy ? 'Wait for the check being made' : '' }, `data-id="${esc(o.key)}"`)}</span>`;
}
/** rows: the orders (supplierOrderRows); h: { fmtDate, manage, checking }. */
export function supplierOrdersListHtml({ rows, filter = '', view = '', h } = {}) {
  const list = Array.isArray(rows) ? rows : [], groups = STATES.map(([key, heading]) => ({ key, heading, rows: list.filter(o => supplierOrderState(o) === key) }));
  const asked = filter || listFilter(SUPPLIER_ORDERS_LIST, 'all'), chosen = STATES.some(s => s[0] === asked) ? asked : 'all';
  const name = o => esc(nameOf(o)), where = o => `<span class="acct-tag ${{ pay: 'is-pending', waiting: 'is-quiet', sent: 'is-verified', ended: 'is-quiet' }[supplierOrderState(o)]}">${esc(supplierOrderWords(o))}</span>`;
  return recordListHtml({
    name: SUPPLIER_ORDERS_LIST, noun: 'orders', view,
    filters: [...groups.filter(g => g.rows.length || g.key === chosen).map(g => ({ value: g.key, text: g.heading, count: g.rows.length })), { value: 'all', text: 'All', count: list.length }], filter: chosen,
    columns: [
      { head: 'Order', cell: o => `<span class="ev-label-main">${name(o)}</span>${sub(words(o.supplierName) || words(o.shop))}`, cardLabel: 'Supplier', cardCell: o => esc(words(o.supplierName) || words(o.shop)) },
      { head: 'Status', card: false, cell: where },
      { head: 'Total', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: o => (total(o) ? `${esc(total(o))}${supplierOrderState(o) === 'pay' ? sub('before shipping') : ''}` : dash) },
      { head: 'Tracking', cell: tracking },
      { head: 'Made', cls: 'adm-muted', cell: o => (o.placedAt || o.at ? esc(h.fmtDate(o.placedAt || o.at)) : dash) }
    ],
    groups: chosen === 'all' ? groups.filter(g => g.rows.length) : groups.filter(g => g.key === chosen),
    title: name, marks: where, actions: o => actions(o, h), under: o => [{ kind: 'needs', html: payLine(o, h) }]
  });
}

/** The part of the connected accounts card that lists the orders; nothing for an environment with no Shopify supplier. */
export function supplierOrdersHtml() {
  if (!X || !X.suppliers().length) return '';
  const body = st.rows === null ? '<p class="acct-loading">Loading the orders…</p>'
    : st.rows.length ? listHost(SUPPLIER_ORDERS_LIST, () => supplierOrdersListHtml({ rows: st.rows, h: { fmtDate: D.fmtDate, manage: X.manage(), checking: st.checking } }))
    : st.error ? '' : '<p class="acct-empty">No order yet. New order on a supplier’s line prepares one.</p>';
  return `<section class="ev-supplier-orders" id="evSupplierOrders" aria-label="Orders at your suppliers"><h4 class="ev-ship-h">Orders at your suppliers</h4>
    ${st.note ? `<p class="acct-card-note ev-note" role="status">${esc(st.note)}</p>` : ''}${st.error ? `<p class="acct-error" role="alert">${esc(st.error)}</p>` : ''}
    ${body}${st.after ? `<div class="ev-key-row">${stateLead('supplier-orders-more', 'refresh', 'Show older orders', { out: st.busy, busyWord: 'Reading…' })}</div>` : ''}</section>`;
}

const said = (ex, fallback) => (ex?.sessionInvalidated ? '' : ex?.data?.error || D.friendlyError(ex, fallback));
async function read(more = false) {
  const mine = st, at = X.scope(); st.busy = true; st.error = '';
  if (more) X.paint();
  let rows = [], after = '', error = '';
  try {
    const d = await D.apiFetch(X.url(ROWS, { values: 1, limit: PAGE, order: 'newest', ...(more ? { after: st.after } : {}) }));
    rows = supplierOrderRows(d); after = words(d?.nextAfter);
  } catch (ex) { if (ex?.status !== 404) error = said(ex, 'Could not read the orders.'); }   // 404: no order was ever kept, so there is no table yet
  if (st !== mine || X.scope() !== at) return;
  const held = st.rows || [], keys = new Set(held.map(o => o.key));
  st.rows = [...held, ...rows.filter(o => !keys.has(o.key))]; st.after = error && more ? st.after : after; st.busy = false; st.error = error;
  X.paint();
}
/** Once the connected accounts are known: one read, for an environment that has a supplier. */
export async function loadSupplierOrders() { if (!X || !X.suppliers().length || st.busy || st.rows !== null) return; await read(); }

function put(order) { st.rows = [order, ...(st.rows || []).filter(o => o.key !== order.key)].sort((a, b) => words(b.placedAt || b.at).localeCompare(words(a.placedAt || a.at))); }
/** An order that was just prepared: first in the list, its way to pay in view and under the keyboard. */
export function supplierOrderPrepared(order, note = '') {
  if (!order?.key || !refOf(order)) return;
  put(order); st.note = words(note); st.error = ''; X.paint();
  if (typeof document === 'undefined') return;
  const pay = document.querySelector(`[data-supplier-pay="${CSS.escape(order.key)}"]`);
  try { pay?.scrollIntoView({ block: 'center', inline: 'nearest' }); pay?.focus({ preventScroll: true }); } catch { /* where it is drawn is not worth a failure */ }
}
async function check(key) {
  const order = (st.rows || []).find(o => o.key === key);
  if (!order || st.checking) return;
  const mine = st, at = X.scope(), was = supplierOrderState(order); st.checking = key; st.error = ''; st.note = ''; X.paint();
  let answer = null, error = '';
  try { answer = await X.post(STATUS, { id: String(order.supplier), ...(order.draftId ? { draftId: order.draftId } : { supplierOrderId: order.supplierOrderId }) }); }
  catch (ex) { error = said(ex, 'Could not check that order at the supplier’s store.'); }
  if (st !== mine || X.scope() !== at) return;
  st.checking = '';
  if (answer?.order) {
    const now = { ...answer.order, key }; st.rows = st.rows.map(o => (o.key === key ? now : o));
    const stands = supplierOrderState(now);
    st.note = stands === 'pay' ? `${nameOf(now)} is not paid yet.` : was === 'pay' && payment(now) === 'paid' ? `${nameOf(now)} is paid. The supplier sends it.` : was === 'pay' && payment(now) === 'open' ? `${nameOf(now)} is with the supplier. Its payment is still open there.` : `${nameOf(now)}: ${supplierOrderWords(now)}.`;
  } else st.error = error || 'The supplier’s store did not answer about that order.';
  X.paint();
}
/** The way to a checkout was pressed; the page it opens is the supplier's. */
export function supplierPayPressed(key) { st.paying = words(key); }
/** The person is back on this page: the order they went to pay is asked for once, by itself. */
export async function supplierPayReturned() { const key = st.paying; if (!key) return; st.paying = ''; await check(key); }

/** A press in the list. True when it was one of its own. */
export function supplierOrdersAction(a, btn) {
  if (a === 'supplier-order-check') { void check(words(btn?.dataset?.id)); return true; }
  if (a === 'supplier-orders-more') { if (st.after && !st.busy) void read(true); return true; }
  return false;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('click', e => { const pay = e.target.closest?.('[data-supplier-pay]'); if (pay) supplierPayPressed(pay.dataset.supplierPay); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void supplierPayReturned(); });
}
