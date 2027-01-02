/* THE STORE CARD (PO-0219, 2026-12-27; Cameron: "there is no point either in her not getting the same, or any other user the same ui that i get for my platform for their shit, like how i can
 * see my stripe info or shipping tracking, all that is stuff that she should get natively to the platform, along with every other human that may sign up"). An environment that runs a shop sees
 * its orders here as the platform's owner sees the platform's own (adminOrders.js): what each needs next, what it brought and what it cost, where its parcel is; and does to them what his
 * ledger does: Buy label, the label's PDF, tracking, Refund, and for an order the shop brings itself or hands over, one press. Its own Stripe is the Payments card beside it
 * (paymentsCard.js), labels and their tracking the Shipping card: one account for each.
 *
 * Everything is done through the store's own door, the one its desk in Studio uses, so the store's rules decide: who may do it, the order's version, a test label for a test order. The rest
 * of a shop's work (products, settings, a sale at the counter) is that desk. Its orders are read when it stands open.
 * SETTING IT UP HAPPENS HERE TOO (PO-0282, 2026-12-31; storeSetup.js draws it, PragOpticsBE auth/storeSetup.js knows it): an environment on a plan that has no store is asked one thing, where its products come
 * from, and a store on its way says one thing at a time that is a person's to do. */
import { PRAG_API_BASE } from '../runtime/config.js';
import { esc, countWord } from '../ui/words.js';
import { cardHtml, iconBtn, leadBtn, isOpen, setOpen, openModal } from './cards.js';
import { chooseHtml, walkHtml, besideHtml, saleHtml, saleChanges, saleSeen, policiesHtml, policiesInput, taxRowHtml, nameHtml, nameInput, changesHtml, comingWords } from './storeSetup.js';
import { explainLink } from '../components/explainer.js';
import { recordListHtml } from './recordList.js';
import { listHost } from './listControls.js';
import { openShipmentTracking } from './shippingTracking.js';

const CARD = 'environment:store';
const COMMERCE = `${PRAG_API_BASE}/environment/commerce`;
let D = null;   // apiFetch, fmtDate, friendlyError
let X = null;   // url(path, extra), post(path, payload), scope() (changes with the session, the team and the lane), can(): what this person may do, { fulfill, finance, refund }, openLabel(transactionId, connectionId), track(connectionId, transactionId), openStudio(storeId, tab): that store's own screens in the Studio; for the setup: sells() whether this plan has a store, business() the name and email it starts with, connect(account) the way to connect one
let st = fresh();
let wanted = '';   // what a link asked this card for: 'sale', from the email that says that products came in from Printful
function fresh() { return { stores: null, storeId: '', orders: null, next: '', note: '', said: '', busy: false, arm: '', acting: '', setup: null, work: '', picked: '', problems: [], requestId: '' }; }
export function setStoreContext(deps, ctx) { D = deps; X = ctx; }
export function resetStore() { st = fresh(); wanted = ''; }
/** A link leads to one thing in this card (#account?section=environment&card=store&row=sale): it opens as soon as the store is read. */
export function storeAsked(what) { wanted = what === 'sale' ? what : ''; }

/* ---------- an order, in the ledger's own terms ---------- */
const STAGES = [['send', 'To send'], ['bring', 'To bring'], ['fetch', 'To be picked up'], ['supplier', 'To order at your supplier'], ['printful', 'Made by Printful'], ['problem', 'The carrier reports a problem'], ['going', 'On the way'], ['review', 'Payment to look at'], ['waiting', 'Waiting for payment'], ['done', 'Delivered'], ['counter', 'Sold in person'], ['back', 'Refunded'], ['closed', 'Cancelled or not paid']];
const money = (minor, currency) => { try { const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }); return f.format(Number(minor || 0) / 10 ** f.resolvedOptions().maximumFractionDigits); } catch { return String(minor); } };
/* WHO SENDS WHAT (2026-12-30, alike for a supplier's goods since 2027-01-01), the rule of the store's own desk (PragOpticsUI commerce/merchant.js) and of its labels: what Printful makes it also sends, and a supplier what it has in
 * stock, each in a parcel of its own; everything else is the shop's, and so is Printful's part once Printful has cancelled it. A supplier's part waits for somebody of the shop: to order it there and to write down its tracking number. */
const atSupplier = (o, l) => l.production === 'supplier', byPrintful = (o, l) => l.production === 'printful' && o.printful?.status !== 'canceled', own = (o, l) => !atSupplier(o, l) && !byPrintful(o, l);
const printed = o => (o?.lines || []).some(l => byPrintful(o, l));
/** The lines the shop itself has still to send, each with how many are `left` of it; `whose`: another's part. */
function unsent(o, whose = own) {
  const sent = new Map(); for (const s of o?.shipments || []) for (const l of s.lines || []) sent.set(l.lineId, (sent.get(l.lineId) || 0) + l.quantity);
  return (o?.lines || []).filter(l => whose(o, l)).map(l => ({ ...l, left: l.quantity - (sent.get(l.lineId) || 0) })).filter(l => l.left > 0);
}
/** Where Printful's part of an order stands, in the words of the store's desk; `press`: it waits for somebody of the shop. The store tells it only to those who send orders out (`sees`): for others nothing is guessed. */
export function atPrintful(o, sees = true) {
  const p = o.printful; if (!sees) return { word: 'paid', press: false }; if (o.tried) return { word: 'not made', press: false };   // tried in the Studio's Preview: nothing goes to Printful
  if (['refused', 'failed', 'onhold'].includes(p?.status) || p?.elsewhere || p?.stuck && p.status === 'draft') return { word: 'look at Printful', press: true, bad: true };
  if (!p || p.due && p.status === 'draft') return { word: 'on its way to Printful', press: false };
  return p.status === 'draft' && !p.test ? { word: 'waits for your release', press: true } : { word: p.test ? 'not made' : 'Printful makes it', press: false };
}
/** What an order needs next. A state this page does not know is never shown as waiting to be sent. */
export function storeStage(o) {
  const s = String(o?.status || ''), ships = o?.shipments || [], last = ships[ships.length - 1];
  if (s === 'REFUNDED') return 'back'; if (s === 'CANCELLED') return 'closed'; if (s === 'PAYMENT_REVIEW') return 'review'; if (['AWAITING_PAYMENT', 'QUOTE_REQUESTED'].includes(s)) return 'waiting';
  if (o?.channel === 'counter') return 'counter';
  const mine = unsent(o).length, there = !mine && unsent(o, atSupplier).length && !(unsent(o, byPrintful).length && atPrintful(o).press), theirs = !mine && !there && printed(o);   // the shop's own part first, then what somebody of the shop has to press, then what Printful does by itself
  if (['PAID', 'IN_PRODUCTION', 'READY', 'PARTIALLY_FULFILLED'].includes(s)) return there ? 'supplier' : theirs ? 'printful' : o.method === 'local_delivery' ? 'bring' : o.method === 'pickup' ? 'fetch' : 'send';
  // an order has as many parcels as there are who sent them: one in trouble is trouble, and it is done when each has arrived
  if (['FULFILLED', 'PARTIALLY_REFUNDED'].includes(s)) return !last ? (there ? 'supplier' : theirs ? 'printful' : o.method === 'shipping' ? 'send' : 'done') : ships.some(x => ['problem', 'returned'].includes(x.status)) ? 'problem' : ships.every(x => x.status === 'delivered' || (x.method || o.method) !== 'shipping') ? 'done' : 'going';
  return 'closed';
}
export function storeStageGroups(orders) {
  const by = new Map(STAGES.map(([k]) => [k, []])); for (const o of Array.isArray(orders) ? orders : []) by.get(storeStage(o)).push(o);
  return STAGES.filter(([k]) => by.get(k).length).map(([key, heading]) => ({ key, heading, rows: by.get(key) }));
}
/** The money of an order: tax still owed after a refund is not the shop's; net is known once Stripe's fee is (cash has none) and, where Printful makes something of it, Printful's bill (a test order has none). */
export function storeMoney(o) {
  const t = o.totals || {}, p = o.payment || {}, paid = Number(p.paidMinor || 0), refunded = Number(p.refundedMinor || 0), card = p.method === 'stripe', fee = card ? (p.feeMinor ?? null) : 0;
  const label = (o.shipments || []).reduce((n, s) => (s.label && !s.label.test ? (n || 0) + Number(s.label.costMinor || 0) : n), null), tax = t.taxInclusive ? 0 : Number(t.taxMinor || 0);
  const kept = tax && t.totalMinor ? Math.max(0, Math.round(tax * Math.max(0, 1 - refunded / t.totalMinor))) : 0, owed = paid ? kept : 0;
  const bill = o.printful?.cost, made = !printed(o) ? 0 : o.printful?.test ? 0 : bill && bill.currency === (t.currency || 'USD') ? Number(bill.minor || 0) : null;
  return { paid, refunded, fee, label, ...(printed(o) ? { made } : {}), taxOwed: owed, net: !paid || fee == null || made == null ? null : paid - refunded - owed - fee - (label || 0) - made };
}
/** The figures of the orders on the page, one line under the list. A test order moved no money: it is counted by itself, as at the store's desk. */
const tried = o => o.payment?.mode === 'test';
export function storeTotals(orders) {
  const out = { orders: 0, paid: 0, refunded: 0, taxOwed: 0, fee: 0, label: 0, made: 0, net: 0, unknown: 0, tests: 0 };
  for (const o of orders || []) { const m = storeMoney(o); if (!m.paid) continue; if (tried(o)) { out.tests++; continue; } out.orders++; out.paid += m.paid; out.refunded += m.refunded; out.taxOwed += m.taxOwed; out.label += m.label || 0; out.made += m.made || 0; if (m.net == null) out.unknown++; else { out.fee += m.fee; out.net += m.net; } }
  return out;
}
/** "Dec 27", with the year only when it is not this year; the full time is its tooltip. */
function shortDay(iso) { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) : ''; }
const WORDS = { PAID: 'paid', IN_PRODUCTION: 'being made', READY: 'ready', PARTIALLY_FULFILLED: 'part sent', FULFILLED: 'done', AWAITING_PAYMENT: 'not paid yet', QUOTE_REQUESTED: 'quote asked', PAYMENT_REVIEW: 'look at payment', PARTIALLY_REFUNDED: 'partial refund', REFUNDED: 'refunded', CANCELLED: 'cancelled' };
function stateTag(o, sees = true) {
  const at = storeStage(o), p = at === 'printful' ? atPrintful(o, sees) : at === 'supplier' && sees ? { word: 'order it at your supplier', press: true } : null; if (p) return `<span class="acct-tag ${p.bad ? 'is-bad' : p.press ? 'is-pending' : 'is-verified'}">${esc(p.word)}</span>${tried(o) ? ' <span class="acct-tag">Test</span>' : ''}`;
  const last = (o.shipments || []).at?.(-1), s = String(o.status || ''), word = s === 'FULFILLED' && last ? { shipped: 'shipped', delivered: 'delivered', problem: 'delivery problem', returned: 'coming back' }[last.status] || WORDS[s] : WORDS[s] || s.replaceAll('_', ' ').toLowerCase();
  const cls = ['REFUNDED', 'PARTIALLY_REFUNDED', 'PAYMENT_REVIEW'].includes(s) || ['problem', 'returned'].includes(last?.status) ? 'is-bad' : ['PAID', 'IN_PRODUCTION', 'READY', 'PARTIALLY_FULFILLED', 'FULFILLED'].includes(s) ? 'is-verified' : s === 'CANCELLED' ? '' : 'is-pending';
  return `<span class="acct-tag ${cls}">${esc(word)}</span>${tried(o) ? ' <span class="acct-tag">Test</span>' : ''}`;
}

/* ---------- what is done to an order here (PO-0219): the buttons of the owner's own ledger, Buy label and Refund, and for an order the shop hands over itself, one press ---------- */
const SERVICES = [['lowest', 'The lowest price of any carrier'], ['ups_ground', 'UPS Ground'], ['ups_second_day_air', 'UPS 2nd Day Air'], ['usps_ground_advantage', 'USPS Ground Advantage'], ['usps_priority', 'USPS Priority Mail'], ['fedex_ground', 'FedEx Ground'], ['fedex_home_delivery', 'FedEx Home Delivery']];
/** What is left of a card payment to give back; nothing for an order that was not paid by card through the shop's Stripe. */
export const refundable = o => (o?.payment?.method === 'stripe' ? Math.max(0, Number(o.payment.paidMinor || 0) - Number(o.payment.refundedMinor || 0)) : 0);
const digitsOf = currency => { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
/** The box and the weight a label starts from, by the shop's own numbers, as its desk in the Studio works them out (PragOpticsUI commerce/merchant.js fits, packedOz): the smallest box that holds what is still to be sent, and what those goods and
 *  that box weigh. Goods without a weight: 0, and the field stays empty. */
export function packed(o, boxes = []) {
  const left = unsent(o).map(l => ({ n: l.left, each: l.quantity ? (l.weightGrams || 0) / l.quantity : 0 })), n = left.reduce((a, l) => a + l.n, 0), by = [...boxes].sort((a, b) => (a.holds || 0) - (b.holds || 0)), box = by.find(b => b.holds >= n) || by.at(-1) || null;
  return { box, weightOz: box && left.length && left.every(l => l.each > 0) ? Math.ceil(left.reduce((g, l) => g + l.n * l.each, 0) / 28.349523125 + (box.emptyOz || 0)) : 0 };
}
/** Another box: the weight is worked out for it, unless somebody has typed one. */
export function weighs(m, order, settings) {
  const box = m.$('#stBox'), lb = m.$('#stPounds'), oz = m.$('#stOunces'); if (!box || !lb || !oz) return; let own = false; for (const f of [lb, oz]) f.addEventListener('input', () => { own = true; });
  box.addEventListener('change', () => { const b = (settings?.boxes || []).find(x => x.id === box.value), w = own || !b ? 0 : packed(order, [b]).weightOz; if (w) { lb.value = String(Math.floor(w / 16)); oz.value = String(w % 16); } });
}
/** The label's form: the shop's own boxes, the weight, and the service the customer chose and paid for (2026-12-30), else the one the shop chose in its settings. What is missing is said instead of a form. */
export function labelFormHtml({ order: o, settings: s, providers = {} }) {
  const a = o.shippingAddress || {}, to = [a.name, a.line1, a.city, a.region, a.postalCode].filter(Boolean).join(', '), boxes = s?.boxes || [], theirs = o.shippingCarrier && o.shippingToken ? o.shippingToken : '', chosen = theirs || s?.labelService || 'lowest', services = theirs ? [[theirs, `${o.shippingVia || theirs}, the customer’s choice`], ...SERVICES.filter(([k]) => k !== theirs)] : SERVICES.some(([k]) => k === chosen) ? SERVICES : [[chosen, chosen], ...SERVICES], start = packed(o, boxes), w = start.weightOz;
  const test = (o.payment?.method === 'stripe' ? o.payment.mode : providers.paymentMode) === 'test';
  const why = !providers.shipping ? 'Connect the shop’s Shippo account under Connected accounts first. Then a label is bought here.' : !boxes.length ? 'Add a box in the store’s settings first: Open the store in Studio, then Settings.' : '';
  return `<div class="acct-modal-mask" data-st-close></div>
    <div class="acct-modal" role="dialog" aria-modal="true" aria-label="Buy a label">
      <div class="acct-modal-h">Label for ${esc(o.number)}</div>
      <p class="acct-modal-note">It goes to ${esc(to)}.</p>
      ${why ? `<p class="acct-card-note">${esc(why)}</p>` : `<label class="acct-label" for="stBox">Box</label>
      <select class="acct-input acct-select" id="stBox">${boxes.map(b => `<option value="${esc(b.id)}"${b === start.box ? ' selected' : ''}>${esc(`${b.name}, ${b.lengthIn} × ${b.widthIn} × ${b.heightIn} in`)}</option>`).join('')}</select>
      <div class="ev-ship-row"><label class="ev-ship-field"><span>Weight, pounds</span><input class="acct-input" id="stPounds" type="number" min="0" max="150" step="1" value="${w ? Math.floor(w / 16) : ''}" inputmode="numeric"></label><label class="ev-ship-field"><span>and ounces</span><input class="acct-input" id="stOunces" type="number" min="0" max="15.9" step="any" value="${w ? w % 16 : 0}" inputmode="decimal"></label></div>${w ? '\n      <p class="acct-card-note">Worked out from the goods and the box. Weigh the packed box and correct it: the carrier charges by what it weighs.</p>' : ''}
      <label class="acct-label" for="stService">Service</label>
      <select class="acct-input acct-select" id="stService">${services.map(([k, w]) => `<option value="${esc(k)}"${k === chosen ? ' selected' : ''}>${esc(w)}</option>`).join('')}</select>
      ${theirs ? `<p class="acct-card-note" style="margin-top:10px">The customer chose ${esc(o.shippingVia || o.shippingCarrier)} and paid ${esc(money(o.totals?.shippingMinor || 0, o.totals?.currency))} for it.</p>` : ''}
      ${s?.origin && String(s.origin.phone || '').replace(/\D/g, '').length < 8 ? '<p class="acct-card-note" style="margin-top:10px">FedEx and USPS make no label without your shop’s phone number. Add it in the store’s settings first: Open the store in Studio, then Settings, Delivery.</p>' : ''}
      <p class="acct-card-note" style="margin-top:10px">${test ? 'This order was paid with a test card, so its label is a test label: it costs nothing and no carrier takes it.' : 'Your Shippo account buys it and bills you. The customer is told when it is on its way.'}</p>`}
      <p class="acct-error" id="stError" hidden></p>
      <div class="acct-modal-actions"><button class="btn btn-ghost" type="button" data-st-close>${why ? 'Close' : 'Cancel'}</button>${why ? '' : '<button class="btn btn-primary" type="button" data-st-confirm>Buy label</button>'}</div>
    </div>`;
}
/** The refund's form, as on the owner's own ledger: how much is left, the amount, the reason that stays with the order. */
export function refundFormHtml({ order: o }) {
  const c = o.totals?.currency, left = refundable(o), digits = digitsOf(c), step = (1 / 10 ** digits).toFixed(digits);
  return `<div class="acct-modal-mask" data-st-close></div>
    <div class="acct-modal" role="dialog" aria-modal="true" aria-label="Refund order">
      <div class="acct-modal-h">Refund ${esc(o.number)}</div>
      <p class="acct-modal-note">Total ${esc(money(o.totals?.totalMinor, c))}${o.payment?.refundedMinor ? `, already refunded ${esc(money(o.payment.refundedMinor, c))}` : ''}. You can refund up to ${esc(money(left, c))}.</p>
      <label class="acct-label" for="stAmount">Refund amount (${esc(c || 'USD')})</label>
      <input class="acct-input" id="stAmount" type="number" min="${step}" step="${step}" value="${(left / 10 ** digits).toFixed(digits)}" data-digits="${digits}">
      <label class="acct-label" for="stReason">Reason</label>
      <input class="acct-input" id="stReason" type="text" maxlength="300" placeholder="Why it goes back">
      <p class="acct-card-note" style="margin-top:10px">It goes back to the customer’s card through your Stripe account, and points that came with the money go back too. Stripe keeps its processing fee on a refund. This moves money.</p>
      <p class="acct-error" id="stError" hidden></p>
      <div class="acct-modal-actions"><button class="btn btn-ghost" type="button" data-st-close>Cancel</button><button class="btn btn-danger" type="button" data-st-confirm>Refund</button></div>
    </div>`;
}
/** What a form holds, checked before anything is sent; `error` says what is missing. */
export function labelInput({ boxId, pounds, ounces, service }) { const weightOz = Math.round(Number(pounds || 0) * 16 + Number(ounces || 0)); return !boxId ? { error: 'Choose a box.' } : !(weightOz > 0) ? { error: 'Enter the weight of the packed box.' } : { boxId, weightOz, service: String(service || '') }; }
export function refundInput({ amount, reason, digits = 2, max = 0 }) {
  const amountMinor = Math.round(Number(amount) * 10 ** digits), why = String(reason || '').trim();
  return !Number.isFinite(amountMinor) || amountMinor <= 0 ? { error: 'Enter a refund amount.' } : amountMinor > max ? { error: 'That is more than is left of this payment.' } : !why ? { error: 'Say why it goes back: the reason stays with the order.' } : { amountMinor, reason: why.slice(0, 300) };
}

export function storeOrdersHtml({ orders, view = '', h, more = '', can = {}, arm = '', acting = '' } = {}) {
  const list = Array.isArray(orders) ? orders : []; if (!list.length) return '<p class="adm-empty">No orders yet. They show here from the first one on.</p>';
  const dash = '<span class="adm-muted">—</span>', num = 'adm-num cell-tight', amt = (o, minor) => (minor == null ? dash : esc(money(minor, o.totals?.currency))), tip = (text, html) => (text ? `<span title="${esc(text)}">${html}</span>` : html);
  const lines = o => (o.lines || []).map(l => `${l.name}${l.quantity > 1 ? ` ×${l.quantity}` : ''}`).join(', '), who = o => o.shippingAddress?.name || o.customerEmail || (o.channel === 'counter' ? 'In person' : ''), parcels = o => (o.shipments || []).filter(s => s.trackingNumber), inIt = (o, s) => [...new Set((s.lines || []).map(x => (o.lines || []).find(l => l.lineId === x.lineId)?.name).filter(Boolean))].join(', ');
  // each parcel has a number of its own, and each says whose goods are in it
  const number = (o, s) => { const tail = `…${esc(String(s.trackingNumber).slice(-8))}`, url = /^https:\/\//.test(s.trackingUrl || '') ? s.trackingUrl : ''; return tip([s.carrier, s.trackingNumber, inIt(o, s)].filter(Boolean).join(' · '), url ? `<a class="acct-inline-link" href="${esc(url)}" target="_blank" rel="noopener">${tail}</a>` : `<code>${tail}</code>`); }, tracking = o => parcels(o).map(s => number(o, s)).join(', ') || dash;
  // what the customer paid for sending, line by line as on the order itself: the shop's own way, then each part that somebody else sends (the store's engine, `apart`)
  const sending = o => { const parts = o.apart || [], t = o.totals || {}, rest = Number(t.shippingMinor || 0) - parts.reduce((n, p) => n + p.amountMinor, 0), say = (name, minor) => `${name}: ${minor ? money(minor, t.currency) : 'free'}`; return !parts.length ? '' : [say([o.shippingName || 'Your own goods', o.shippingVia].filter(Boolean).join(', '), rest), ...parts.map(p => say(`Shipping for ${[...new Set((o.lines || []).filter(l => p.lineIds.includes(l.lineId)).map(l => l.name))].join(', ')}`, p.amountMinor))].join(' · '); };
  // The buttons of the owner's own ledger: Buy label on what waits to be sent, Refund on a card payment. What the shop hands over itself is one press, asked once.
  const actions = o => {
    const l = (o.shipments || []).filter(x => x.label?.labelId && x.label.connectionId).at(-1)?.label, sent = parcels(o), id = `data-id="${esc(o.id)}"`, stage = storeStage(o), busy = acting === o.id ? 'disabled aria-busy="true"' : '', hand = stage === 'bring' ? 'Delivered' : 'Picked up';
    const buy = can.fulfill && stage === 'send' ? leadBtn('store-buy', 'tag', 'Buy label', `${id} ${busy} data-tip="Buys the shipping label on the shop’s own Shippo account"`, 'btn-primary') : '';
    const done = !can.fulfill || !['bring', 'fetch'].includes(stage) ? '' : arm === `done:${o.id}`
      ? `${leadBtn('store-done', 'check', `${hand}?`, `${id} aria-label="${hand}? Press again to confirm."`, 'is-armed')}${iconBtn('store-keep', 'x', 'Keep it', '', 'btn-arm-cancel')}`
      : leadBtn('store-done', 'check', hand, `${id} ${busy} data-tip="${stage === 'bring' ? 'It is with the customer, who is told' : 'The customer has it'}"`, 'btn-primary');
    const look = can.fulfill && (['review', 'supplier'].includes(stage) || stage === 'printful' && atPrintful(o).press) ? leadBtn('store-studio', 'external', 'Open', `${id} data-tip="${stage === 'supplier' ? 'Order it from your supplier, then write its tracking number at the order, in Studio' : `Look at this ${stage === 'review' ? 'payment' : 'order'} in the store, in Studio`}"`) : '';
    const back = can.refund && refundable(o) && arm !== `done:${o.id}` ? leadBtn('store-refund', 'undo', 'Refund', `${id} ${busy} data-tip="Refund this order through the shop’s Stripe"`, 'is-danger') : '';
    return `<span class="act-row adm-order-actions">${l ? iconBtn('store-label', 'external', 'Open the label PDF', id) : ''}${sent.map((s, i) => iconBtn('store-track', 'search', sent.length > 1 ? `Check tracking: ${esc(inIt(o, s) || s.carrier || `parcel ${i + 1}`)}` : 'Check tracking', `${id} data-parcel="${i}"`)).join('')}${buy}${done}${look}${back}</span>`;
  };
  // where Printful makes everything there is no label to pay: its bill stands in that column's place; a shop of both has both
  const theirs = list.some(printed), both = theirs && list.some(o => !printed(o) || (o.shipments || []).some(s => s.label));
  const columns = [
    { head: 'Date', cls: 'adm-muted cell-tight', cell: o => tip(h.fmtDate(o.createdAt), esc(shortDay(o.createdAt))) },
    { head: 'Customer', cls: 'od-ellip', card: false, cell: o => `<span class="ev-label-main" title="${esc(`${who(o)} · ${lines(o)}`)}">${esc(who(o))}</span><span class="ev-label-sub">${esc(o.number)} · ${esc(lines(o))}</span>` },
    { head: 'Items', table: false, cell: o => esc(lines(o)) },
    { head: 'Goods', headCls: 'adm-num', cls: num, cell: o => amt(o, (o.totals?.subtotalMinor || 0) - (o.totals?.discountMinor || 0) - (o.totals?.pointsMinor || 0)) },
    { head: 'Ship', headCls: 'adm-num', cls: num, cell: o => tip(sending(o), o.totals?.shippingMinor ? amt(o, o.totals.shippingMinor) : ['counter', 'pickup'].includes(o.method) ? dash : '<span class="adm-muted">Free</span>') },
    { head: 'Tax', headCls: 'adm-num', cls: num, cell: o => (o.totals?.taxMinor ? amt(o, o.totals.taxMinor) : dash) },
    { head: 'Total', headCls: 'adm-num', cls: num, cell: o => `${amt(o, o.totals?.totalMinor || 0)}${o.payment?.refundedMinor ? `<div class="adm-muted adm-money-neg">-${amt(o, o.payment.refundedMinor)}</div>` : ''}` },
    { head: 'Fee', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => { const m = storeMoney(o); return m.fee ? tip('What Stripe took of this payment', `-${amt(o, m.fee)}`) : o.payment?.method === 'stripe' && m.paid ? tip('Not known for this order', '?') : dash; } },
    ...(!theirs || both ? [{ head: 'Label', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => { const m = storeMoney(o), test = (o.shipments || []).some(s => s.label?.test); return m.label ? `-${amt(o, m.label)}` : test ? tip('A test label costs nothing', 'test') : dash; } }] : []),
    ...(theirs ? [{ head: 'Printful', headCls: 'adm-num od-cost', cls: `${num} adm-muted od-cost`, cell: o => { const m = storeMoney(o); return !printed(o) || !m.paid ? dash : m.made ? tip('Printful’s bill: making it, sending it and its tax', `-${amt(o, m.made)}`) : m.made === 0 ? tip('Nothing is made for a test order', 'test') : tip('Not known for this order', '?'); } }] : []),
    { head: 'Net', headCls: 'adm-num', cls: num, cell: o => { const m = storeMoney(o); return m.net == null ? dash : tip(`Paid ${money(m.paid, o.totals?.currency)}${m.refunded ? ` less refunds ${money(m.refunded, o.totals?.currency)}` : ''}${m.taxOwed ? ` less tax owed ${money(m.taxOwed, o.totals?.currency)}` : ''}${m.fee ? ` less Stripe's fee ${money(m.fee, o.totals?.currency)}` : ''}${m.label ? ` less the label ${money(m.label, o.totals?.currency)}` : ''}${m.made ? ` less Printful’s bill ${money(m.made, o.totals?.currency)}` : ''}`, amt(o, m.net)); } },
    { head: 'Status', cls: 'cell-tight', card: false, cell: o => `${stateTag(o, !!can.fulfill)}${parcels(o).length ? `<span class="ev-label-sub">${tracking(o)}</span>` : ''}` },
    { head: 'Tracking', table: false, cell: tracking }
  ];
  return recordListHtml({ name: 'store-orders', noun: 'orders', cls: `adm-orders-list st-orders-list${both ? ' is-both' : theirs ? ' is-printful' : ''}`, view, tableCls: 'adm-table--orders', groups: storeStageGroups(list), columns, actions, title: o => esc(who(o) || o.number), marks: o => stateTag(o, !!can.fulfill), more });
}

/* ---------- the card ---------- */
const helpers = () => ({ fmtDate: D.fmtDate, usd: c => money(c, 'USD'), safeUrl: u => (/^https:\/\//.test(String(u || '')) ? u : '') });
function totalsLine() {
  const t = storeTotals(st.orders), c = st.orders?.[0]?.totals?.currency, tests = !t.tests ? '' : t.tests === 1 ? 'One test order is not counted here.' : `${t.tests} test orders are not counted here.`; if (!t.orders) return tests ? `<p class="acct-card-note">${tests}</p>` : '';
  const parts = [`${money(t.paid, c)} paid`, t.refunded ? `${money(t.refunded, c)} refunded` : '', t.taxOwed ? `${money(t.taxOwed, c)} tax to pay` : '', t.fee ? `${money(t.fee, c)} to Stripe` : '', t.label ? `${money(t.label, c)} for labels` : '', t.made ? `${money(t.made, c)} to Printful` : '', `${money(t.net, c)} net`].filter(Boolean);
  return `<p class="acct-card-note">${esc(`${countWord(t.orders, 'paid order', 'paid orders')} on this page: ${parts.join(' · ')}${t.unknown ? `. ${(st.orders || []).some(printed) ? 'What Stripe or Printful takes' : 'Stripe\'s fee'} is not known for ${t.unknown}, so ${t.unknown === 1 ? 'it is' : 'they are'} not in the net.` : tests ? '.' : ''}${tests ? ` ${tests}` : ''}`)}</p>`;
}
const explain = () => explainLink('store', 'How your store works');
const notes = () => `${st.said ? `<p class="acct-card-note ev-row-note" role="status">${esc(st.said)}</p>` : ''}${st.note ? `<p class="acct-error">${esc(st.note)}</p>` : ''}`;
export function storeHtml() {
  if (!st.stores) return ''; const can = X.can?.() || {}, s = st.setup, manage = !!can.manage;
  // no store yet: one question, for whoever may make one, on a plan that has one
  if (!st.stores.length) return !manage || !X.sells?.() ? '' : cardHtml({ key: CARD, open: false, icon: 'cart', title: 'Store', summary: st.work ? 'being made' : 'not set up', explain: explain(), body: `${chooseHtml({ work: st.work, picked: st.picked })}${notes()}` });
  const store = st.stores.find(x => x.id === st.storeId) || st.stores[0];
  const pick = st.stores.length > 1 ? `<select class="acct-input acct-select" id="evStorePick" aria-label="Which store">${st.stores.map(x => `<option value="${esc(x.id)}"${x.id === store.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : '';
  const orders = st.orders ? `${listHost('store-orders', () => storeOrdersHtml({ orders: st.orders, h: helpers(), can, arm: st.arm, acting: st.acting, more: st.next ? `<div class="ev-key-row">${leadBtn('store-more', 'refresh', st.busy ? 'Loading…' : 'Earlier orders', st.busy ? 'disabled' : '')}</div>` : '' }))}${totalsLine()}` : st.note ? '' : '<p class="acct-loading">Loading the orders…</p>';
  // on its way: the steps of it, and under them the orders it has already (a shop tries itself before it opens); one that is there and holds nothing yet is asked the one question
  if (manage && s && !s.finished) {
    const tools = `<div class="act-row st-tools" role="group" aria-label="This store">${pick}${leadBtn('store-name', 'edit', 'Name and email')}${leadBtn('store-studio', 'external', 'Open the store in Studio')}${iconBtn('store-look', 'refresh', 'Read it again')}</div>`;
    return cardHtml({ key: CARD, open: false, icon: 'cart', title: 'Store', summary: esc(!s.source ? 'not set up' : `${s.done} of ${s.total} done`), explain: explain(), body: `${s.source ? walkHtml(s, { work: st.work, arm: st.arm, problems: st.problems, tools }) : chooseHtml({ work: st.work, picked: st.picked })}${notes()}${st.orders?.length ? orders : ''}` });
  }
  const todo = (st.orders || []).filter(o => { const at = storeStage(o); return !tried(o) && (['send', 'bring', 'fetch', 'supplier', 'review', 'problem'].includes(at) || at === 'printful' && can.fulfill && atPrintful(o).press); }).length;
  return cardHtml({ key: CARD, open: false, icon: 'cart', title: 'Store', summary: esc(st.orders ? `${store.name} · ${todo ? countWord(todo, 'order to look after', 'orders to look after') : 'nothing waiting'}` : store.name), explain: explain(),
    body: `<div class="act-row ev-key-row" role="group" aria-label="This store">${pick}${iconBtn('store-refresh', 'refresh', 'Read it again')}${leadBtn('store-studio', 'external', 'Open the store in Studio')}</div>
      ${besideHtml(s, { work: st.work, problems: st.problems, can: manage })}${notes()}${orders}` });
}
export function paintStore() { const el = document.getElementById('evStore'); if (el) el.innerHTML = storeHtml(); }

const said = (ex, fallback) => (ex?.sessionInvalidated ? '' : ex?.data?.error || D.friendlyError(ex, fallback));
/** The environment's shops, and the first page of orders of the one shown when the card stands open. An environment without a store has no card. */
export async function loadStore() {
  const at = X.scope(), mine = st;
  try { const d = await D.apiFetch(X.url(`${COMMERCE}/stores`)); if (st !== mine || X.scope() !== at) return; st.stores = d.result?.stores || []; if (!st.stores.some(s => s.id === st.storeId)) st.storeId = st.stores[0]?.id || ''; }
  catch { if (st === mine) st.stores = []; }
  paintStore(); await Promise.all([st.storeId && isOpen(CARD, false) ? loadOrders() : null, loadSetup()]);
}

/* ---------- setting it up (PO-0282): the platform says what stands and does all it can; a press here does the one thing that is a person's ---------- */
const manages = () => !!X.can?.().manage, HOUR = 3600000;
/** What stands of the shown store's setup, for whoever may do something about it. A part that is the platform's own goes on by itself; a store that follows Printful is looked through again when an hour has passed. */
async function loadSetup() {
  if (!st.storeId || !manages()) return; const at = X.scope(), mine = st, id = st.storeId, here = () => st === mine && X.scope() === at && st.storeId === id;
  try { const s = await send('setup.read', {}); if (!here()) return; st.setup = s; } catch { return; }   // a lane that does not know it yet: the card is as it was
  paintStore(); await goOn(); if (!here()) return; const open = wanted; wanted = ''; if (open === 'sale' && st.setup?.goods?.total) void openSale(null);
}
async function goOn() {
  const s = st.setup; if (!s || st.work) return; const now = s.steps.find(x => !x.done);
  // Printful is connected and this store has nothing of it yet: it comes in by itself, none of it on sale (2027-01-01). With several stores nobody can know which of them is meant, so each of those offers it (besideHtml)
  if (s.follow?.joins && st.stores.length === 1) { setOpen(CARD, true); return runSetup(s.source ? { joins: true } : { source: 'printful' }, 'Your Printful products are coming into your store…'); }
  if (!s.finished && s.chosen && now?.ours) return runSetup({}, comingWords(s));
  if (s.finished && s.follow?.on && isOpen(CARD, false) && Date.now() - Number(s.follow.at || 0) > HOUR) return runSetup({ again: true }, 'Looking at what Printful has now…');
}
/** Everything the platform can do now, in as many parts as it takes; what it says of each product is kept for the person. */
async function runSetup(input, words) {
  const at = X.scope(), mine = st, id = st.storeId, here = () => st === mine && X.scope() === at && st.storeId === id; st.work = words; st.note = ''; st.said = ''; st.problems = []; paintStore(); let from = 0, brought = 0, out = null; const problems = [], had = st.setup?.source === 'printful';   // some of Printful's were there already
  try { do { out = await send('setup.run', { ...input, from }); if (!here()) return null; brought += out.brought || 0; problems.push(...(out.problems || [])); st.setup = out; from = out.more; if (from !== null) { st.work = comingWords(out); paintStore(); } } while (from !== null); }
  catch (ex) { if (!here()) return null; st.note = said(ex, 'That could not be finished just now. Press Go on in a moment.'); }
  st.work = ''; st.problems = problems; if (out && input.joins) st.said = brought ? (had ? `${countWord(brought, 'product is', 'products are')} new or changed from your Printful. A new one is not on sale until you say so.` : `${countWord(brought, 'product', 'products')} came in from your Printful. None of them is on sale until you say so.`) : st.note ? '' : 'Your Printful is connected to your store. What you finish there comes in by itself.'; else if (out?.finished && brought) st.said = `${countWord(brought, 'product is', 'products are')} new or renewed from Printful.`; paintStore(); return out;
}
/** Where the products come from, said: the store is made when there is none, and everything that needs nobody is done. */
async function choose(source) {
  if (st.work || !manages()) return; const at = X.scope(), mine = st, here = () => st === mine && X.scope() === at; st.picked = source; st.work = 'Making your store…'; st.note = ''; paintStore();
  if (!st.stores.length) {
    const b = X.business(); st.requestId ||= newId();
    try { const d = await X.post(`${COMMERCE}/stores`, { name: b.name, contactEmail: b.email, currency: 'USD', launchState: 'draft', checkoutMode: 'quote', requestId: st.requestId }); if (!here()) return; st.stores = [{ id: d.result.storeId, name: b.name }]; st.storeId = d.result.storeId; }
    catch (ex) { if (!here()) return; st.work = ''; st.picked = ''; st.note = said(ex, 'Your store could not be made just now. Try again in a moment.'); paintStore(); return; }
  }
  const out = await runSetup({ source }, 'Making your store…'); if (!out && here()) { st.picked = ''; await loadSetup(); }
}
/**
 * An account was connected somewhere else on this page, or on the way back from its own site: the store goes on by itself. True when it was waiting for one, and always for Printful: whoever connects it has a store for what it
 * makes, so one is made when there is none (a draft: nothing is online, nothing is on sale), and one that is there gets its products (2027-01-01).
 */
export async function storeConnected(provider = '') {
  const printful = provider === 'printful'; if (printful && !st.stores) await loadStore(); if (printful && manages() && st.stores && !st.stores.length && X.sells?.()) { setOpen(CARD, true); paintStore(); document.getElementById('evStore')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); await choose('printful'); return true; }
  let waited = ''; try { waited = sessionStorage.getItem('pragoptics_store_waits') || ''; sessionStorage.removeItem('pragoptics_store_waits'); } catch { /* nothing kept */ }
  if (!waited && !printful || !st.storeId || !manages()) return false; setOpen(CARD, true); paintStore(); document.getElementById('evStore')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); await loadSetup(); return true;
}
/** One change of the store's settings, on what stands now. */
async function change(patch) { const s = await read('settings.read'); return send('settings.save', { ...patch(s), version: s.version }); }
/** A window over the page: `onGo` answers the words said afterwards, or throws; `at` handles its other presses. */
function openWindow(html, { focus = '', onGo, at = null, word = 'Saving…' }) {
  const scope = X.scope(), mine = st, id = st.storeId, here = () => st === mine && X.scope() === scope && st.storeId === id; let out = false;
  const m = openModal('evStoreAct', html, { focus, onKey: e => { if (e.key === 'Escape' && !out) m.close(); }, onClick: async e => {
    if (out) return; if (e.target.closest('[data-st-close]')) { m.close(); return; } const other = e.target.closest('[data-env-action]'); if (other && at) { at(other.dataset.envAction, other, m); return; } const go = e.target.closest('[data-st-confirm]'); if (!go || go.disabled) return;
    const err = m.$('#stError'), fail = text => { if (err) { err.textContent = text; err.hidden = !text; } }; fail(''); out = true; const says = go.textContent; go.disabled = true; go.setAttribute('aria-busy', 'true'); go.innerHTML = `<span class="way-spin st-spin" aria-hidden="true"></span> ${esc(word)}`;
    try { const words = await onGo(m); m.close(); if (!here()) return; st.said = typeof words === 'string' ? words : ''; await loadSetup(); }
    catch (ex) { out = false; go.disabled = false; go.removeAttribute('aria-busy'); go.textContent = says; fail(ex?.said || said(ex, 'That could not be saved. Try again in a moment.') || 'Sign in again, then press once more.'); if (ex?.at) m.$(ex.at)?.focus?.(); }
  } }); return m;
}
const refuse = (words, at = '') => Object.assign(new Error(words), { said: words, at });
/** Something is read before a window can open: the press says so meanwhile. */
async function reading(btn, work) {
  const at = X.scope(), mine = st, id = st.storeId; if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); } st.note = '';
  try { const out = await work(); if (st !== mine || X.scope() !== at || st.storeId !== id) return null; paintStore(); return out; } catch (ex) { if (st === mine && X.scope() === at) { st.note = said(ex, 'That could not be read just now. Try again in a moment.'); paintStore(); } return null; }
}
async function openSale(btn) {
  const goods = await reading(btn, async () => { const all = []; let after = ''; do { const d = await send('catalog.list', { includeDrafts: true, limit: 100, ...(after ? { after } : {}) }); all.push(...(d.products || [])); after = d.nextAfter || ''; } while (after && all.length < 1000); return all; }); if (!goods) return;
  const currency = st.setup?.store?.currency || 'USD', ticked = m => [...m.host.querySelectorAll('[data-st-good]:checked')].map(x => x.dataset.stGood);
  openWindow(saleHtml(goods, minor => money(minor, currency)), { at: (a, _b, m) => { if (a === 'store-all' || a === 'store-none') m.host.querySelectorAll('[data-st-good]:not(:disabled)').forEach(x => { x.checked = a === 'store-all'; }); },
    onGo: async m => { const c = saleChanges(goods, ticked(m)), wrong = []; for (const [ids, on] of [[c.on, true], [c.off, false]]) for (let i = 0; i < ids.length; i += 200) wrong.push(...((await send('setup.sale', { ids: ids.slice(i, i + 200), on })).problems || [])); const seen = saleSeen(goods, wrong.map(p => p.id)); for (let i = 0; i < seen.length; i += 200) await send('setup.sale', { ids: [], seen: seen.slice(i, i + 200) }); st.problems = wrong; return !c.on.length && !c.off.length ? '' : [c.on.length ? `${countWord(c.on.length, 'product is', 'products are')} on sale now.` : '', c.off.length ? `${countWord(c.off.length, 'product is', 'products are')} off sale.` : ''].filter(Boolean).join(' '); } });
}
async function openPolicies(btn) {
  const s = await reading(btn, () => read('settings.read')); if (!s) return; const value = (m, k) => m.$(`#st_${k}`)?.value;
  openWindow(policiesHtml(s), { at: (a, b, m) => { if (a === 'store-tax-add') { m.$('#stTaxes').insertAdjacentHTML('beforeend', taxRowHtml()); m.$('#stTaxes').lastElementChild?.querySelector('select')?.focus(); } if (a === 'store-tax-remove') b.closest('.st-tax')?.remove(); },
    onGo: async m => { const taxes = [...m.host.querySelectorAll('.st-tax')].map(r => ({ id: r.dataset.stTax, region: r.querySelector('select').value, rate: r.querySelector('input').value })), got = policiesInput({ terms: value(m, 'terms'), privacyPolicy: value(m, 'privacyPolicy'), returnPolicy: value(m, 'returnPolicy'), taxes, had: s.taxRules || [] }); if (got.error) throw refuse(got.error, got.at); await change(() => got.patch); return ''; } });
}
function openName() { const s = st.setup?.store || {}; openWindow(nameHtml({ name: s.name, email: s.email }), { focus: '#stName', onGo: async m => { const got = nameInput({ name: m.$('#stName')?.value, email: m.$('#stEmail')?.value }); if (got.error) throw refuse(got.error, got.at); await change(() => got.patch); const shown = st.stores.find(x => x.id === st.storeId); if (shown) shown.name = got.patch.name; return ''; } }); }
/** What would change if the store followed Printful: read product by product while the window stands, and only the last press changes anything. */
async function openChanges() {
  const scope = X.scope(), mine = st, id = st.storeId; let c = null, asked = 0, open = true; const m = openWindow(changesHtml(null), { word: 'Taking it over…', onGo: async () => { await change(s => ({ printful: { ...(s.printful || {}), follow: true } })); setTimeout(() => void runSetup({ again: true }, 'Taking over what Printful has…'), 0); return ''; } }), shut = m.close; m.close = () => { open = false; shut(); };
  const alive = () => open && st === mine && X.scope() === scope && st.storeId === id && m.host.querySelector('.st-window'), draw = () => { const keep = m.host.querySelector('.st-window'); if (!keep) return; const top = keep.scrollTop; m.host.innerHTML = changesHtml(c, { asked }); const next = m.host.querySelector('.st-window'); if (next) next.scrollTop = top; };
  try { let from = 0; do { const part = await send('printful.compare', { from }); if (!alive()) return; c = { ...part, products: [...(c?.products || []), ...part.products], untouched: (c?.untouched || 0) + part.untouched }; from = part.more; asked = from ?? part.total; draw(); } while (from !== null); }
  catch (ex) { if (!alive()) return; const err = m.$('#stError'); if (err) { err.textContent = said(ex, 'Printful could not be read just now. Try again in a moment.'); err.hidden = false; } m.host.querySelector('.st-work')?.remove(); }
}
async function openTheStore() {
  const at = X.scope(), mine = st; clearTimeout(armTimer); st.arm = ''; st.work = 'Opening your store…'; st.note = ''; paintStore();
  try { await change(() => ({ launchState: 'open' })); if (st !== mine || X.scope() !== at) return; st.work = ''; st.said = 'Your store is open.'; await loadSetup(); if (!st.orders) await loadOrders(); } catch (ex) { if (st !== mine || X.scope() !== at) return; st.work = ''; st.note = said(ex, 'Your store could not be opened just now. Try again in a moment.'); paintStore(); }
}
function go(what, btn) {
  if (st.work) return; const to = /^connect-(\w+)$/.exec(what)?.[1];
  if (to) { try { sessionStorage.setItem('pragoptics_store_waits', to); } catch { /* then a press on Go on does it */ } X.connect(to); return; }
  if (what === 'sale') void openSale(btn); else if (what === 'policies') void openPolicies(btn); else if (what === 'open') { if (st.arm === 'open') void openTheStore(); else ask('open'); }
  else if (what === 'page') X.openStudio(st.storeId, 'page'); else if (what === 'desk-delivery') X.openStudio(st.storeId, 'settings'); else if (what === 'desk-products') X.openStudio(st.storeId, 'catalog');
}
async function loadOrders(more = false) {
  if (st.busy || !st.storeId) return; const at = X.scope(), mine = st, id = st.storeId; st.busy = true; st.note = ''; if (more) paintStore();
  try { const d = await D.apiFetch(X.url(`${COMMERCE}/${encodeURIComponent(id)}/orders.list`, { limit: 20, ...(more && st.next ? { after: st.next } : {}) })); if (st !== mine || X.scope() !== at || st.storeId !== id) return; st.orders = more ? [...(st.orders || []), ...(d.result?.orders || [])] : d.result?.orders || []; st.next = d.result?.nextAfter || ''; }
  catch (ex) { if (st !== mine) return; st.note = said(ex, 'The orders could not be read. Try again in a moment.'); }
  st.busy = false; paintStore();
}
function track(o, parcel = 0) {
  const s = (o.shipments || []).filter(x => x.trackingNumber)[parcel], at = X.scope(); if (!s) return;
  openShipmentTracking({ isCurrent: () => X.scope() === at && !!document.getElementById('evStore'), onClose: () => document.querySelector(`#evStore [data-env-action="store-track"][data-id="${CSS.escape(o.id)}"][data-parcel="${parcel}"]`)?.focus(),
    // asked of Shippo itself where the label came from it; the scans kept with the order otherwise
    read: async () => { if (s.label?.labelId && s.label.connectionId && !s.label.test) { try { return await X.track(s.label.connectionId, s.label.labelId); } catch (ex) { if (!s.tracking) throw ex; } } if (s.tracking) return s.tracking; throw new Error(s.label?.test ? 'This is a test label: no carrier ever has it.' : 'The carrier has said nothing about this parcel yet.'); },
    errorText: ex => said(ex, 'Could not get the tracking.') || ex?.message, onResult: () => {} });
}
/* ---------- doing it: through the store's own door, the one the store's desk in Studio uses, with the order's version as it was just read ---------- */
const read = (action, extra = {}) => D.apiFetch(X.url(`${COMMERCE}/${encodeURIComponent(st.storeId)}/${action}`, extra)).then(d => d.result);
const send = (action, input) => X.post(`${COMMERCE}/${encodeURIComponent(st.storeId)}/${action}`, input).then(d => d.result);
const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `r${Date.now()}${Math.random().toString(36).slice(2, 12)}`);
/** One thing done to an order. Answers the words the card says afterwards. */
export async function storeDo(kind, order, input = {}) {
  const base = { orderId: order.id, version: order.version, confirm: true }, c = order.totals?.currency;
  if (kind === 'label') {
    const out = await send('order.label', { ...base, boxId: input.boxId, weightOz: input.weightOz, service: input.service }), l = out?.label || {};
    return `${l.test ? 'Test label' : 'Label'} for ${order.number}: ${[l.carrier, l.service].filter(Boolean).join(' ')}${l.trackingNumber ? `, tracking ${l.trackingNumber}` : ''}${l.test ? '. It cost nothing.' : l.costMinor ? `, ${money(l.costMinor, c)}.` : '.'}`;
  }
  if (kind === 'refund') { await send('order.refund', { ...base, amountMinor: input.amountMinor, reason: input.reason, requestId: input.requestId || newId() }); return `${money(input.amountMinor, c)} of ${order.number} went back to the customer’s card.`; }
  const lines = unsent(order).map(l => ({ lineId: l.lineId, quantity: l.left }));
  await send('order.fulfill', { ...base, lines, requestId: newId() });
  const yours = order.apart ? `Your part of ${order.number}` : order.number; return order.method === 'local_delivery' ? `${yours} is delivered, and the customer is told.` : `${yours} is picked up.`;
}
let armTimer = null;
function ask(key) { st.arm = key; st.said = ''; paintStore(); clearTimeout(armTimer); armTimer = setTimeout(() => { if (st.arm === key) { st.arm = ''; paintStore(); } }, 6000); armTimer?.unref?.(); }
/** Delivered or Picked up, on the second press. */
async function handOver(o) {
  const at = X.scope(), id = st.storeId, mine = st; clearTimeout(armTimer); st.arm = ''; st.acting = o.id; st.said = ''; st.note = ''; paintStore();
  let words = '';
  try { words = await storeDo('done', await read('order.get', { orderId: o.id })); }
  catch (ex) { if (st !== mine || X.scope() !== at || st.storeId !== id) return; st.acting = ''; st.note = said(ex, 'That could not be saved. Try again in a moment.'); paintStore(); return; }
  if (st !== mine || X.scope() !== at || st.storeId !== id) return; st.acting = ''; await loadOrders(); st.said = words; paintStore();
}
/** The form of a label or of a refund, over the page; the order, the shop's boxes and what is connected are read as it opens. */
async function openForm(kind, o) {
  const at = X.scope(), id = st.storeId, mine = st, here = () => st === mine && X.scope() === at && st.storeId === id; st.arm = ''; st.acting = o.id; st.said = ''; st.note = ''; paintStore();
  let order = null, settings = null, ready = null;
  try { [order, settings, ready] = await Promise.all([read('order.get', { orderId: o.id }), kind === 'label' ? read('settings.read') : null, kind === 'label' ? read('readiness') : null]); }
  catch (ex) { if (here()) { st.acting = ''; st.note = said(ex, 'The order could not be read. Try again in a moment.'); paintStore(); } return; }
  if (!here()) return; st.acting = ''; paintStore();
  const requestId = newId(); let out = false;   // one request for one form: pressed twice, a refund is still made once
  const m = openModal('evStoreAct', kind === 'label' ? labelFormHtml({ order, settings, providers: ready?.providers || {} }) : refundFormHtml({ order }), {
    focus: kind === 'label' ? '#stPounds' : '#stAmount',
    onKey: e => { if (e.key === 'Escape' && !out) m.close(); },
    onClick: async e => {
      if (e.target.closest('[data-st-close]')) { if (!out) m.close(); return; }
      const go = e.target.closest('[data-st-confirm]'); if (!go || out) return;
      const v = name => m.$(`#${name}`)?.value ?? '', err = m.$('#stError'), fail = text => { if (err) { err.textContent = text; err.hidden = !text; } };
      const input = kind === 'label' ? labelInput({ boxId: v('stBox'), pounds: v('stPounds'), ounces: v('stOunces'), service: v('stService') }) : refundInput({ amount: v('stAmount'), reason: v('stReason'), digits: Number(m.$('#stAmount')?.dataset.digits || 2), max: refundable(order) });
      if (input.error) return fail(input.error);
      out = true; fail(''); const word = go.textContent; go.disabled = true; go.textContent = kind === 'label' ? 'Buying…' : 'Refunding…';
      try { const words = await storeDo(kind, order, { ...input, requestId }); m.close(); if (!here()) return; await loadOrders(); st.said = words; paintStore(); }
      catch (ex) { out = false; go.disabled = false; go.textContent = word; fail(said(ex, kind === 'label' ? 'The label could not be bought.' : 'The refund could not be made.') || 'Sign in again, then press once more.'); }
    }
  });
  if (kind === 'label') weighs(m, order, settings);
}
/** A press in the card. True when it was one of its own. */
export function storeAction(a, btn) {
  if (!a?.startsWith('store-')) return false; const o = (st.orders || []).find(x => x.id === btn.dataset.id);
  if (a === 'store-refresh') { st.said = ''; void loadOrders(); void loadSetup(); }
  else if (a === 'store-source') void choose(btn.dataset.source);
  else if (a === 'store-go') go(btn.dataset.do, btn);
  else if (a === 'store-look') { if (!st.work) { const s = st.setup; if (s && !s.finished && s.source) void runSetup({ source: s.source, again: !s.goods?.onSale }, 'Looking at what is there…'); else void loadSetup(); } }
  else if (a === 'store-name') openName();
  else if (a === 'store-changes') void openChanges();
  else if (a === 'store-more') void loadOrders(true);
  else if (a === 'store-studio') X.openStudio(((st.stores || []).find(s => s.id === st.storeId) || (st.stores || [])[0])?.id || '');   // the store this card shows (PO-0235)
  else if (a === 'store-label' && o) { const l = (o.shipments || []).filter(x => x.label?.labelId && x.label.connectionId).at(-1)?.label; if (l) X.openLabel(l.labelId, l.connectionId); }
  else if (a === 'store-track' && o) track(o, Number(btn.dataset.parcel || 0));
  else if (a === 'store-keep') { clearTimeout(armTimer); st.arm = ''; paintStore(); }
  else if (st.acting) return true;   // one thing at a time: the answer to the last press is still on its way
  else if (a === 'store-done' && o) { if (st.arm === `done:${o.id}`) void handOver(o); else ask(`done:${o.id}`); }
  else if (a === 'store-buy' && o) void openForm('label', o);
  else if (a === 'store-refund' && o) void openForm('refund', o);
  return true;
}
export function storeChange(e) { if (e.target?.id !== 'evStorePick') return false; st.storeId = e.target.value; st.orders = null; st.next = ''; st.setup = null; st.problems = []; st.said = ''; paintStore(); void loadOrders(); void loadSetup(); return true; }
/** The card was opened: what it shows is read now, not before. */
export function storeToggled(target) { if (target?.closest?.(`[data-card-toggle="${CARD}"], [data-card-head="${CARD}"]`)) setTimeout(() => { if (isOpen(CARD, false)) storeOpened(); }, 0); }
export function storeOpened() { if (st.storeId && !st.orders && !st.busy) void loadOrders(); void goOn(); }
