/* THE STORE CARD (PO-0219, 2026-12-27; Cameron: "there is no point either in her not getting the same, or any other user the same ui that i get for my platform for their shit, like how i can
 * see my stripe info or shipping tracking, all that is stuff that she should get natively to the platform, along with every other human that may sign up"). An environment that runs a shop sees
 * its orders here as the platform's owner sees the platform's own (adminOrders.js): what each needs next, what it brought and what it cost, where its parcel is; and its own Stripe's balance,
 * payments and payouts, drawn by the very lists of the owner's Payments page (platformLists.js). Labels and their tracking are the Shipping card beside it, one account for both.
 *
 * What an order needs done (a label with its box and weight, a refund, a sale at the counter) is done in the store's own desk in Studio, which every member with the right role has; this card
 * reads. It is there only for an environment with a store. Orders are read when the card stands open, Stripe only when Money is pressed. */
import { PRAG_API_BASE } from '../runtime/config.js';
import { esc, countWord } from '../ui/words.js';
import { cardHtml, iconBtn, leadBtn, isOpen } from './cards.js';
import { recordListHtml } from './recordList.js';
import { listHost } from './listControls.js';
import { chargesHtml, payoutsHtml } from './platformLists.js';
import { openShipmentTracking } from './shippingTracking.js';

const CARD = 'environment:store';
const COMMERCE = `${PRAG_API_BASE}/environment/commerce`, PAYMENTS = `${PRAG_API_BASE}/environment/payments/overview`;
let D = null;   // apiFetch, fmtDate, friendlyError
let X = null;   // url(path, extra), lane(), scope() (changes with the session, the team and the lane), openLabel(transactionId, connectionId), track(connectionId, transactionId), openStudio()
let st = fresh();
function fresh() { return { stores: null, storeId: '', tab: 'orders', orders: null, next: '', note: '', busy: false, pay: null, payNote: '', payBusy: false }; }
export function setStoreContext(deps, ctx) { D = deps; X = ctx; }
export function resetStore() { st = fresh(); }

/* ---------- an order, in the ledger's own terms ---------- */
const STAGES = [['send', 'To send'], ['bring', 'To bring'], ['fetch', 'To be picked up'], ['problem', 'The carrier reports a problem'], ['going', 'On the way'], ['review', 'Payment to look at'], ['waiting', 'Waiting for payment'], ['done', 'Delivered'], ['counter', 'Sold at the counter'], ['back', 'Refunded'], ['closed', 'Cancelled or not paid']];
const money = (minor, currency) => { try { const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }); return f.format(Number(minor || 0) / 10 ** f.resolvedOptions().maximumFractionDigits); } catch { return String(minor); } };
/** What an order needs next. A state this page does not know is never shown as waiting to be sent. */
export function storeStage(o) {
  const s = String(o?.status || ''), ships = o?.shipments || [], last = ships[ships.length - 1];
  if (s === 'REFUNDED') return 'back'; if (s === 'CANCELLED') return 'closed'; if (s === 'PAYMENT_REVIEW') return 'review'; if (['AWAITING_PAYMENT', 'QUOTE_REQUESTED'].includes(s)) return 'waiting';
  if (o?.channel === 'counter') return 'counter';
  if (['PAID', 'IN_PRODUCTION', 'READY', 'PARTIALLY_FULFILLED'].includes(s)) return o.method === 'local_delivery' ? 'bring' : o.method === 'pickup' ? 'fetch' : 'send';
  if (['FULFILLED', 'PARTIALLY_REFUNDED'].includes(s)) return !last ? (o.method === 'shipping' ? 'send' : 'done') : ['problem', 'returned'].includes(last.status) ? 'problem' : last.status === 'delivered' || o.method !== 'shipping' ? 'done' : 'going';
  return 'closed';
}
export function storeStageGroups(orders) {
  const by = new Map(STAGES.map(([k]) => [k, []])); for (const o of Array.isArray(orders) ? orders : []) by.get(storeStage(o)).push(o);
  return STAGES.filter(([k]) => by.get(k).length).map(([key, heading]) => ({ key, heading, rows: by.get(key) }));
}
/** The money of an order: tax still owed after a refund is not the shop's; net is known once Stripe's fee is (cash has none). */
export function storeMoney(o) {
  const t = o.totals || {}, p = o.payment || {}, paid = Number(p.paidMinor || 0), refunded = Number(p.refundedMinor || 0), card = p.method === 'stripe', fee = card ? (p.feeMinor ?? null) : 0;
  const label = (o.shipments || []).reduce((n, s) => (s.label && !s.label.test ? (n || 0) + Number(s.label.costMinor || 0) : n), null), tax = t.taxInclusive ? 0 : Number(t.taxMinor || 0);
  const kept = tax && t.totalMinor ? Math.max(0, Math.round(tax * Math.max(0, 1 - refunded / t.totalMinor))) : 0, owed = paid ? kept : 0;
  return { paid, refunded, fee, label, taxOwed: owed, net: !paid || fee == null ? null : paid - refunded - owed - fee - (label || 0) };
}
/** The figures of the orders on the page, one line under the list. */
export function storeTotals(orders) {
  const out = { orders: 0, paid: 0, refunded: 0, taxOwed: 0, fee: 0, label: 0, net: 0, unknown: 0 };
  for (const o of orders || []) { const m = storeMoney(o); if (!m.paid) continue; out.orders++; out.paid += m.paid; out.refunded += m.refunded; out.taxOwed += m.taxOwed; out.label += m.label || 0; if (m.fee == null) out.unknown++; else { out.fee += m.fee; out.net += m.net; } }
  return out;
}
/** "Dec 27", with the year only when it is not this year; the full time is its tooltip. */
function shortDay(iso) { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) : ''; }
const WORDS = { PAID: 'paid', IN_PRODUCTION: 'being made', READY: 'ready', PARTIALLY_FULFILLED: 'part sent', FULFILLED: 'done', AWAITING_PAYMENT: 'not paid yet', QUOTE_REQUESTED: 'quote asked', PAYMENT_REVIEW: 'look at payment', PARTIALLY_REFUNDED: 'partial refund', REFUNDED: 'refunded', CANCELLED: 'cancelled' };
function stateTag(o) {
  const last = (o.shipments || []).at?.(-1), s = String(o.status || ''), word = s === 'FULFILLED' && last ? { shipped: 'shipped', delivered: 'delivered', problem: 'delivery problem', returned: 'coming back' }[last.status] || WORDS[s] : WORDS[s] || s.replaceAll('_', ' ').toLowerCase();
  const cls = ['REFUNDED', 'PARTIALLY_REFUNDED', 'PAYMENT_REVIEW'].includes(s) || ['problem', 'returned'].includes(last?.status) ? 'is-bad' : ['PAID', 'IN_PRODUCTION', 'READY', 'PARTIALLY_FULFILLED', 'FULFILLED'].includes(s) ? 'is-verified' : s === 'CANCELLED' ? '' : 'is-pending';
  return `<span class="acct-tag ${cls}">${esc(word)}</span>${o.payment?.mode === 'test' ? ' <span class="acct-tag">Test</span>' : ''}`;
}

export function storeOrdersHtml({ orders, view = '', h, more = '' } = {}) {
  const list = Array.isArray(orders) ? orders : []; if (!list.length) return '<p class="adm-empty">No orders yet. They show here from the first one on.</p>';
  const dash = '<span class="adm-muted">—</span>', num = 'adm-num cell-tight', amt = (o, minor) => (minor == null ? dash : esc(money(minor, o.totals?.currency))), tip = (text, html) => (text ? `<span title="${esc(text)}">${html}</span>` : html);
  const lines = o => (o.lines || []).map(l => `${l.name}${l.quantity > 1 ? ` ×${l.quantity}` : ''}`).join(', '), who = o => o.shippingAddress?.name || o.customerEmail || (o.channel === 'counter' ? 'At the counter' : ''), last = o => (o.shipments || [])[(o.shipments || []).length - 1] || null;
  const tracking = o => { const s = last(o); if (!s?.trackingNumber) return dash; const tail = `…${esc(String(s.trackingNumber).slice(-8))}`, url = /^https:\/\//.test(s.trackingUrl || '') ? s.trackingUrl : ''; return tip(s.trackingNumber, url ? `<a class="acct-inline-link" href="${esc(url)}" target="_blank" rel="noopener">${tail}</a>` : `<code>${tail}</code>`); };
  const actions = o => {
    const s = last(o), l = s?.label, id = `data-id="${esc(o.id)}"`, stage = storeStage(o);
    return `<span class="act-row adm-order-actions">${l?.labelId && l.connectionId ? iconBtn('store-label', 'external', 'Open the label PDF', id) : ''}${s?.trackingNumber ? iconBtn('store-track', 'search', 'Check tracking', id) : ''}${['send', 'bring', 'fetch', 'review'].includes(stage) ? leadBtn('store-studio', stage === 'send' ? 'send' : 'external', stage === 'send' ? 'Send' : 'Open', `${id} data-tip="${stage === 'send' ? 'Make its label in the store, in Studio' : 'Open the store in Studio'}"`) : ''}</span>`;
  };
  const columns = [
    { head: 'Date', cls: 'adm-muted cell-tight', cell: o => tip(h.fmtDate(o.createdAt), esc(shortDay(o.createdAt))) },
    { head: 'Customer', cls: 'od-ellip', card: false, cell: o => `<span class="ev-label-main" title="${esc(`${who(o)} · ${lines(o)}`)}">${esc(who(o))}</span><span class="ev-label-sub">${esc(o.number)} · ${esc(lines(o))}</span>` },
    { head: 'Items', table: false, cell: o => esc(lines(o)) },
    { head: 'Goods', headCls: 'adm-num', cls: num, cell: o => amt(o, (o.totals?.subtotalMinor || 0) - (o.totals?.discountMinor || 0) - (o.totals?.pointsMinor || 0)) },
    { head: 'Ship', headCls: 'adm-num', cls: num, cell: o => (o.totals?.shippingMinor ? amt(o, o.totals.shippingMinor) : ['counter', 'pickup'].includes(o.method) ? dash : '<span class="adm-muted">Free</span>') },
    { head: 'Tax', headCls: 'adm-num', cls: num, cell: o => (o.totals?.taxMinor ? amt(o, o.totals.taxMinor) : dash) },
    { head: 'Total', headCls: 'adm-num', cls: num, cell: o => `${amt(o, o.totals?.totalMinor || 0)}${o.payment?.refundedMinor ? `<div class="adm-muted adm-money-neg">-${amt(o, o.payment.refundedMinor)}</div>` : ''}` },
    { head: 'Fee', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => { const m = storeMoney(o); return m.fee ? tip('What Stripe took of this payment', `-${amt(o, m.fee)}`) : o.payment?.method === 'stripe' && m.paid ? tip('Not known for this order', '?') : dash; } },
    { head: 'Label', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => { const m = storeMoney(o), test = (o.shipments || []).some(s => s.label?.test); return m.label ? `-${amt(o, m.label)}` : test ? tip('A test label costs nothing', 'test') : dash; } },
    { head: 'Net', headCls: 'adm-num', cls: num, cell: o => { const m = storeMoney(o); return m.net == null ? dash : tip(`Paid ${money(m.paid, o.totals?.currency)}${m.refunded ? ` less refunds ${money(m.refunded, o.totals?.currency)}` : ''}${m.taxOwed ? ` less tax owed ${money(m.taxOwed, o.totals?.currency)}` : ''}${m.fee ? ` less Stripe's fee ${money(m.fee, o.totals?.currency)}` : ''}${m.label ? ` less the label ${money(m.label, o.totals?.currency)}` : ''}`, amt(o, m.net)); } },
    { head: 'Status', cls: 'cell-tight', card: false, cell: o => `${stateTag(o)}${last(o)?.trackingNumber ? `<span class="ev-label-sub">${tracking(o)}</span>` : ''}` },
    { head: 'Tracking', table: false, cell: tracking }
  ];
  return recordListHtml({ name: 'store-orders', noun: 'orders', cls: 'adm-orders-list st-orders-list', view, tableCls: 'adm-table--orders', groups: storeStageGroups(list), columns, actions, title: o => esc(who(o) || o.number), marks: stateTag, more });
}

const stat = (n, label, cls = '') => `<div class="adm-stat-card${cls ? ` adm-stat-${cls}` : ''}"><span class="adm-stat-n">${esc(String(n))}</span><span class="adm-stat-l">${esc(label)}</span></div>`;
/** Stripe's own figures, as on the owner's Payments page. A part the key may not read is said and the others are shown. */
export function storeMoneyHtml(d, h) {
  const sum = list => (list || []).map(b => money(b.amountCents, b.currency)).join(' · ') || money(0, 'USD');
  return `<div class="adm-stat-grid">${stat(d.balance ? sum(d.balance.available) : '—', 'Available balance')}${stat(d.balance ? sum(d.balance.pending) : '—', 'Pending balance')}${stat(d.mode === 'test' ? 'TEST' : d.mode === 'live' ? 'LIVE' : '—', 'Stripe mode', d.mode === 'test' ? 'amber' : d.mode === 'live' ? 'teal' : '')}</div>
    ${(d.notes || []).map(n => `<p class="acct-card-note">${esc(n)}</p>`).join('')}
    ${d.payments ? `<h4 class="ev-ship-h">Payments</h4>${listHost('admin-charges', () => chargesHtml({ charges: d.payments, h, first: 8 }))}` : ''}
    ${d.payouts ? `<h4 class="ev-ship-h">Payouts to your bank</h4>${listHost('admin-payouts', () => payoutsHtml({ payouts: d.payouts, h }))}` : ''}
    <p class="acct-card-note">Read from Stripe a moment ago. Money moves in your Stripe account; a refund for an order is made in its store.</p>`;
}

/* ---------- the card ---------- */
const helpers = () => ({ fmtDate: D.fmtDate, usd: c => money(c, 'USD'), safeUrl: u => (/^https:\/\//.test(String(u || '')) ? u : '') });
const tab = (key, text) => `<button type="button" class="btn btn-sm ${st.tab === key ? 'is-on' : ''}" data-env-action="store-tab" data-value="${key}" aria-pressed="${st.tab === key}">${esc(text)}</button>`;
function totalsLine() {
  const t = storeTotals(st.orders), c = st.orders?.[0]?.totals?.currency; if (!t.orders) return '';
  const parts = [`${money(t.paid, c)} paid`, t.refunded ? `${money(t.refunded, c)} refunded` : '', t.taxOwed ? `${money(t.taxOwed, c)} tax to pay` : '', t.fee ? `${money(t.fee, c)} to Stripe` : '', t.label ? `${money(t.label, c)} for labels` : '', `${money(t.net, c)} net`].filter(Boolean);
  return `<p class="acct-card-note">${esc(`${countWord(t.orders, 'paid order', 'paid orders')} on this page: ${parts.join(' · ')}${t.unknown ? `. Stripe's fee is not known for ${t.unknown}, so ${t.unknown === 1 ? 'it is' : 'they are'} not in the net.` : ''}`)}</p>`;
}
export function storeHtml() {
  if (!st.stores?.length) return '';
  const store = st.stores.find(s => s.id === st.storeId) || st.stores[0], todo = (st.orders || []).filter(o => ['send', 'bring', 'fetch', 'review', 'problem'].includes(storeStage(o))).length;
  const pick = st.stores.length > 1 ? `<select class="acct-input acct-select" id="evStorePick" aria-label="Which store">${st.stores.map(s => `<option value="${esc(s.id)}"${s.id === store.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : '';
  const orders = st.orders ? `${listHost('store-orders', () => storeOrdersHtml({ orders: st.orders, h: helpers(), more: st.next ? `<div class="ev-key-row">${leadBtn('store-more', 'refresh', st.busy ? 'Loading…' : 'Earlier orders', st.busy ? 'disabled' : '')}</div>` : '' }))}${totalsLine()}` : st.note ? '' : '<p class="acct-loading">Loading the orders…</p>';
  const pay = st.pay ? storeMoneyHtml(st.pay, helpers()) : st.payNote ? `<p class="acct-card-note">${esc(st.payNote)}</p>` : '<p class="acct-loading">Loading from Stripe…</p>';
  return cardHtml({ key: CARD, open: false, icon: 'cart', title: 'Store', summary: esc(st.orders ? `${store.name} · ${todo ? countWord(todo, 'order to look after', 'orders to look after') : 'nothing waiting'}` : store.name),
    body: `<div class="act-row ev-key-row" role="group" aria-label="What to show">${pick}${tab('orders', 'Orders')}${tab('money', 'Money')}${iconBtn('store-refresh', 'refresh', 'Read it again')}${leadBtn('store-studio', 'external', 'Open the store in Studio')}</div>
      ${st.tab === 'money' ? pay : `${st.note ? `<p class="acct-error">${esc(st.note)}</p>` : ''}${orders}`}` });
}
export function paintStore() { const el = document.getElementById('evStore'); if (el) el.innerHTML = storeHtml(); }

const said = (ex, fallback) => (ex?.sessionInvalidated ? '' : ex?.data?.error || D.friendlyError(ex, fallback));
/** The environment's shops, and the first page of orders of the one shown when the card stands open. An environment without a store has no card. */
export async function loadStore() {
  const at = X.scope(), mine = st;
  try { const d = await D.apiFetch(X.url(`${COMMERCE}/stores`)); if (st !== mine || X.scope() !== at) return; st.stores = d.result?.stores || []; if (!st.stores.some(s => s.id === st.storeId)) st.storeId = st.stores[0]?.id || ''; }
  catch { if (st === mine) st.stores = []; }
  paintStore(); if (st.storeId && isOpen(CARD, false)) await loadOrders();
}
async function loadOrders(more = false) {
  if (st.busy || !st.storeId) return; const at = X.scope(), mine = st, id = st.storeId; st.busy = true; st.note = ''; if (more) paintStore();
  try { const d = await D.apiFetch(X.url(`${COMMERCE}/${encodeURIComponent(id)}/orders.list`, { limit: 20, ...(more && st.next ? { after: st.next } : {}) })); if (st !== mine || X.scope() !== at || st.storeId !== id) return; st.orders = more ? [...(st.orders || []), ...(d.result?.orders || [])] : d.result?.orders || []; st.next = d.result?.nextAfter || ''; }
  catch (ex) { if (st !== mine) return; st.note = said(ex, 'The orders could not be read. Try again in a moment.'); }
  st.busy = false; paintStore();
}
async function loadMoney() {
  if (st.payBusy) return; const at = X.scope(), mine = st; st.payBusy = true; st.pay = null; st.payNote = ''; paintStore();
  try { const d = await D.apiFetch(X.url(PAYMENTS)); if (st !== mine || X.scope() !== at) return; st.pay = d; }
  catch (ex) { if (st !== mine) return; st.payNote = ex?.data?.code === 'NO_STRIPE' ? 'No Stripe account is connected on this lane yet. Connect it under Connected accounts, and its balance, payments and payouts show here.' : ex?.status === 403 ? 'The owner or an admin sees the money.' : said(ex, 'Stripe could not be read. Try again in a moment.'); }
  st.payBusy = false; paintStore();
}
function track(o) {
  const s = (o.shipments || []).at(-1), at = X.scope(); if (!s?.trackingNumber) return;
  openShipmentTracking({ isCurrent: () => X.scope() === at && !!document.getElementById('evStore'), onClose: () => document.querySelector(`#evStore [data-env-action="store-track"][data-id="${CSS.escape(o.id)}"]`)?.focus(),
    // asked of Shippo itself where the label came from it; the scans kept with the order otherwise
    read: async () => { if (s.label?.labelId && s.label.connectionId && !s.label.test) { try { return await X.track(s.label.connectionId, s.label.labelId); } catch (ex) { if (!s.tracking) throw ex; } } if (s.tracking) return s.tracking; throw new Error(s.label?.test ? 'This is a test label: no carrier ever has it.' : 'The carrier has said nothing about this parcel yet.'); },
    errorText: ex => said(ex, 'Could not get the tracking.') || ex?.message, onResult: () => {} });
}
/** A press in the card. True when it was one of its own. */
export function storeAction(a, btn) {
  if (!a?.startsWith('store-')) return false; const o = (st.orders || []).find(x => x.id === btn.dataset.id);
  if (a === 'store-tab') { st.tab = btn.dataset.value === 'money' ? 'money' : 'orders'; paintStore(); if (st.tab === 'money' && !st.pay) void loadMoney(); else if (st.tab === 'orders' && !st.orders) void loadOrders(); document.querySelector(`#evStore [data-env-action="store-tab"][data-value="${st.tab}"]`)?.focus({ preventScroll: true }); }
  else if (a === 'store-refresh') void (st.tab === 'money' ? loadMoney() : loadOrders());
  else if (a === 'store-more') void loadOrders(true);
  else if (a === 'store-studio') X.openStudio();
  else if (a === 'store-label' && o) { const l = (o.shipments || []).at(-1)?.label; if (l) X.openLabel(l.labelId, l.connectionId); }
  else if (a === 'store-track' && o) track(o);
  return true;
}
export function storeChange(e) { if (e.target?.id !== 'evStorePick') return false; st.storeId = e.target.value; st.orders = null; st.next = ''; paintStore(); void loadOrders(); return true; }
/** The card was opened: what it shows is read now, not before. */
export function storeToggled(target) { if (target?.closest?.(`[data-card-toggle="${CARD}"], [data-card-head="${CARD}"]`)) setTimeout(() => { if (isOpen(CARD, false)) storeOpened(); }, 0); }
export function storeOpened() { if (st.storeId && !st.orders && !st.busy) void loadOrders(); }
