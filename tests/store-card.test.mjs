// THE STORE CARD (PO-0219, 2026-12-27): an environment with a shop sees its orders and its own Stripe as the platform's owner sees theirs. What each order needs next, its money, what is read
// and when, and that nothing a customer typed is ever drawn as HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
const kept = new Map();
globalThis.sessionStorage = globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
const el = { innerHTML: '' };
globalThis.CSS = { escape: String };
globalThis.window = globalThis;
globalThis.document = { getElementById: id => (id === 'evStore' ? el : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { style: {} } };
const { storeStage, storeStageGroups, storeMoney, storeTotals, storeOrdersHtml, storeMoneyHtml, setStoreContext, resetStore, loadStore, storeAction, storeToggled } = await import('../src/account/storeCard.js');

const order = (id, status, more = {}) => ({ id, number: `PPSC-${id}`, status, method: 'shipping', customerEmail: `${id}@example.test`, createdAt: '2026-12-27T15:00:00Z', lines: [{ name: 'House Pequin', quantity: 2 }], totals: { currency: 'USD', subtotalMinor: 2000, discountMinor: 0, pointsMinor: 0, shippingMinor: 1000, taxMinor: 248, totalMinor: 3248 }, payment: { status: 'PAID', method: 'stripe', paidMinor: 3248, refundedMinor: 0, feeMinor: 124, mode: 'live' }, shipments: [], ...more });
const ship = (status, more = {}) => ({ id: 's', status, trackingNumber: '1Z999AA10123456784', trackingUrl: 'https://www.ups.com/track?1Z', label: { labelId: 'tx-1', connectionId: 'c-1', costMinor: 912, test: false }, ...more });
const h = { fmtDate: v => (v ? 'Dec 27, 2026, 9:00 AM' : ''), usd: c => `$${(c / 100).toFixed(2)}`, safeUrl: u => (/^https:\/\//.test(String(u || '')) ? u : '') };

test('an order stands where it says what it needs next: sent, brought, picked up, looked at; and what came of it', () => {
  const at = (status, more) => storeStage(order('x', status, more));
  assert.deepEqual([at('PAID'), at('READY', { method: 'local_delivery' }), at('PAID', { method: 'pickup' }), at('PARTIALLY_FULFILLED', { shipments: [ship('shipped')] })], ['send', 'bring', 'fetch', 'send']);
  assert.deepEqual([at('FULFILLED', { shipments: [ship('shipped')] }), at('FULFILLED', { shipments: [ship('delivered')] }), at('FULFILLED', { shipments: [ship('problem')] }), at('FULFILLED', { shipments: [ship('returned')] }), at('FULFILLED', { method: 'local_delivery', shipments: [ship('delivered')] })], ['going', 'done', 'problem', 'problem', 'done']);
  assert.deepEqual([at('AWAITING_PAYMENT'), at('PAYMENT_REVIEW'), at('REFUNDED'), at('CANCELLED'), at('FULFILLED', { channel: 'counter', method: 'counter' }), at('SOMETHING_NEW')], ['waiting', 'review', 'back', 'closed', 'counter', 'closed'], 'a word this page does not know is never something to send');
  assert.deepEqual(storeStageGroups([order('a', 'CANCELLED'), order('b', 'PAID')]).map(g => g.key), ['send', 'closed'], 'what needs doing stands first');
});

test('the money: tax still owed is not the shop’s, a test label costs nothing, cash has no fee, and a fee nobody knows is not taken for none', () => {
  assert.deepEqual(storeMoney(order('a', 'FULFILLED', { shipments: [ship('shipped')] })), { paid: 3248, refunded: 0, fee: 124, label: 912, taxOwed: 248, net: 3248 - 248 - 124 - 912 });
  assert.equal(storeMoney(order('b', 'PAID', { shipments: [ship('shipped', { label: { labelId: 't', costMinor: 912, test: true } })] })).net, 2876);
  const cash = storeMoney(order('c', 'FULFILLED', { payment: { method: 'cash', paidMinor: 3248, refundedMinor: 0 } }));
  assert.deepEqual([cash.fee, cash.net], [0, 3000]);
  assert.equal(storeMoney(order('d', 'PAID', { payment: { method: 'stripe', paidMinor: 3248 } })).net, null);
  assert.equal(storeMoney(order('e', 'PARTIALLY_REFUNDED', { payment: { method: 'stripe', paidMinor: 3248, refundedMinor: 1624, feeMinor: 124 } })).taxOwed, 124, 'half given back, half the tax');
  const t = storeTotals([order('a', 'PAID'), order('d', 'PAID', { payment: { method: 'stripe', paidMinor: 100 } }), order('f', 'CANCELLED', { payment: { paidMinor: 0 } })]);
  assert.deepEqual([t.orders, t.paid, t.unknown, t.net], [2, 3348, 1, 2876]);
});

test('the ledger draws what a customer typed as text; a link only to https; a label opens only where there is one', () => {
  const html = storeOrdersHtml({ orders: [order('a', 'PAID', { shippingAddress: { name: '<img src=x onerror=alert(1)>' }, lines: [{ name: '"><script>x</script>', quantity: 1 }] }), order('b', 'FULFILLED', { shipments: [ship('shipped', { trackingUrl: 'javascript:alert(1)' })] })], h });
  assert.doesNotMatch(html, /<img src=x|<script>x|javascript:/);
  assert.match(html, /To send/);
  assert.match(html, /On the way/);
  assert.equal((html.match(/data-env-action="store-label"/g) || []).length, 1);
  assert.match(html, /Make its label in the store, in Studio/);
  assert.match(html, /\$32\.48/);
  assert.match(storeOrdersHtml({ orders: [], h }), /No orders yet/);
});

test('Stripe as on the owner’s Payments page: balances, payments, payouts; a part the key may not read is said and the rest is there', () => {
  const html = storeMoneyHtml({ mode: 'test', balance: { available: [{ amountCents: 12345, currency: 'USD' }], pending: [] }, payments: [{ id: 'ch', createdAt: 'x', amountCents: 3248, currency: 'USD', status: 'succeeded', email: 'ann@example.test', receiptUrl: 'https://pay.stripe.com/r' }], payouts: null, notes: ['This key may not read the payouts.'] }, h);
  for (const words of ['$123.45', '$0.00', 'TEST', 'ann@example.test', 'This key may not read the payouts.', 'https://pay.stripe.com/r']) assert.ok(html.includes(words), words);
  assert.doesNotMatch(html, /Payouts to your bank/);
});

test('an environment without a store has no card and one read; with one, orders are read when the card is open and Stripe when Money is pressed', async () => {
  const asked = [], wait = () => new Promise(r => setTimeout(r, 5));
  let stores = [], money = null;
  setStoreContext({
    apiFetch: async u => {
      asked.push(u.replace(/^.*\/environment\//, ''));
      if (/stores$/.test(u)) return { result: { stores } };
      if (/orders\.list/.test(u)) return { result: { orders: [order('a', 'PAID')], nextAfter: null } };
      if (money instanceof Error) throw money;
      return money;
    },
    fmtDate: h.fmtDate, friendlyError: (e, f) => f
  }, { url: (p, extra = {}) => p + (Object.keys(extra).length ? '?' + new URLSearchParams(extra) : ''), scope: () => 'one', openLabel() {}, track: async () => ({}), openStudio() {} });
  await loadStore();
  assert.deepEqual([el.innerHTML, asked], ['', ['commerce/stores']]);
  resetStore(); stores = [{ id: 's-1', name: 'Salsa & Co' }]; await loadStore();
  assert.match(el.innerHTML, /Salsa &amp; Co/);
  assert.equal(asked.filter(u => /orders/.test(u)).length, 0, 'folded, it reads no orders');
  sessionStorage.setItem('pragoptics_acct_open_list', JSON.stringify({ 'environment:store': true }));
  storeToggled({ closest: () => ({}) }); await wait();
  assert.equal(asked.filter(u => /s-1\/orders\.list\?limit=20/.test(u)).length, 1);
  assert.match(el.innerHTML, /1 order to look after/);
  assert.match(el.innerHTML, /1 paid order on this page/);
  money = Object.assign(new Error('x'), { status: 404, data: { code: 'NO_STRIPE', error: 'none' } });
  assert.equal(storeAction('store-tab', { dataset: { value: 'money' } }), true); await wait();
  assert.match(el.innerHTML, /No Stripe account is connected on this lane yet/);
  assert.equal(asked.filter(u => /payments\/overview/.test(u)).length, 1);
  money = { mode: 'test', balance: { available: [{ amountCents: 100, currency: 'USD' }], pending: [] }, payments: [], payouts: [], notes: [] };
  storeAction('store-refresh', { dataset: {} }); await wait();
  assert.match(el.innerHTML, /\$1\.00/);
  assert.equal(storeAction('files-open', { dataset: {} }), false);
});

test('the payments of a store open on the first eight and say how many there are; the owner\'s own Payments page keeps its hundred', async () => {
  const { storeMoneyHtml } = await import('../src/account/storeCard.js'), { chargesHtml } = await import('../src/account/platformLists.js'), h = { fmtDate: () => 'Sep 14, 2025', usd: c => '$' + (c / 100).toFixed(2), safeUrl: u => u };
  const payments = Array.from({ length: 50 }, (_, i) => ({ id: 'ch_' + i, createdAt: '2025-09-14', email: 'a@example.test', amountCents: 2382, status: 'succeeded', refunded: false, receiptUrl: 'https://pay.example/' + i })), rows = html => (html.match(/https:\/\/pay\.example\//g) || []).length;
  const card = storeMoneyHtml({ mode: 'test', balance: { available: [], pending: [] }, payments, payouts: [], notes: [] }, h); assert.match(card, /Show all 50/); assert.match(card, /The first 8 are shown/); assert.match(card, /All \(50\)/); assert.ok(rows(card) <= 16, 'eight rows, each drawn once as a row and at most once as a card'); assert.doesNotMatch(chargesHtml({ charges: payments, h }), /Show all/);
});
