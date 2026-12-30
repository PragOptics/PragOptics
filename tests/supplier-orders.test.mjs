// Orders at a Shopify supplier (2026-12-30, PO-0039): prepared in the supplier's store, paid at that store's own Shopify
// checkout. What each order says, where its button goes, and what a press does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { supplierOrderRows, supplierOrderState, supplierOrderWords, supplierOrdersListHtml, setSupplierOrdersContext, resetSupplierOrders, loadSupplierOrders, supplierOrdersHtml, supplierOrdersAction, supplierOrderPrepared, supplierPayPressed, supplierPayReturned } from '../src/account/supplierOrders.js';

const PAY = 'https://hives.myshopify.com/12345/invoices/0a1b2c';
const draft = (n, extra = {}) => ({ supplier: 'c-1', supplierName: 'Hive & Co', shop: 'hives.myshopify.com', draftId: 'gid://shopify/DraftOrder/' + n, supplierOrderId: '', name: '#D' + n, status: 'AWAITING_PAYMENT', payUrl: PAY, total: '84.2', currency: 'USD', tracking: [], placedAt: '2026-12-30T18:00:00Z', ...extra });
const row = (key, value) => ({ key, value });
const h = { fmtDate: v => 'day ' + String(v).slice(0, 10), manage: true };

test('an order says in words where it stands, a prepared one and one from before', () => {
  const words = (o) => [supplierOrderState(o), supplierOrderWords(o)];
  assert.deepEqual(words(draft(1)), ['pay', 'Waiting for your payment']);
  const made = (payment, more = {}) => words(draft(1, { status: 'UNFULFILLED', supplierOrderId: 'gid://shopify/Order/9', payment, ...more }));
  for (const paid of ['PAID', 'AUTHORIZED', 'PARTIALLY_REFUNDED']) assert.deepEqual(made(paid), ['waiting', 'Paid, not sent yet'], paid);
  // a store can take the payment later, by bank transfer for example: such an order is never called paid
  for (const open of ['PENDING', 'PARTIALLY_PAID', 'EXPIRED', 'VOIDED']) assert.deepEqual(made(open), ['waiting', 'Payment open'], open);
  assert.deepEqual(made('REFUNDED'), ['ended', 'Refunded']); assert.deepEqual(made(undefined), ['waiting', 'Not sent yet'], 'what is not known is not said');
  assert.deepEqual(made('PENDING', { status: 'FULFILLED' }), ['sent', 'Sent']);
  assert.deepEqual(words({ supplierOrderId: 'gid://shopify/Order/9', status: 'UNFULFILLED' }), ['waiting', 'Not sent yet']);
  assert.deepEqual(words(draft(1, { status: 'PARTIALLY_FULFILLED' })), ['waiting', 'Partly sent']);
  assert.deepEqual(words(draft(1, { status: 'FULFILLED' })), ['sent', 'Sent']);
  assert.deepEqual(words(draft(1, { status: 'CANCELLED' })), ['ended', 'Canceled']);
});
test('only what is an order is listed, each with its row', () => {
  const rows = supplierOrderRows({ items: [row('a-d1', draft(1)), row('x', { note: 'typed by hand' }), row('a-9', { supplier: 'c-1', supplierOrderId: 'gid://shopify/Order/9', name: '#1009', status: 'FULFILLED' }), null] });
  assert.deepEqual(rows.map(o => [o.key, o.name]), [['a-d1', '#D1'], ['a-9', '#1009']]);
  for (const nothing of [null, {}, { ok: false, items: [row('a', draft(1))] }]) assert.deepEqual(supplierOrderRows(nothing), []);
});
test('an order to pay has one way on, the supplier\u2019s own checkout, and nothing typed by a store is read as markup', () => {
  const html = supplierOrdersListHtml({ rows: [{ key: 'a-d1', ...draft(1, { name: '<b>#D1</b>' }) }], h });
  assert.match(html, new RegExp('<a [^>]*href="' + PAY + '"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>.*Pay at their checkout'));
  assert.match(html, /To pay/); assert.match(html, /USD 84\.20/); assert.match(html, /before shipping/); assert.match(html, /Hive &amp; Co/);
  assert.doesNotMatch(html, /<b>#D1/); assert.match(html, /data-env-action="supplier-order-check"/);
  for (const bad of ['http://hives.myshopify.com/x', 'javascript:alert(1)', 'https://a:b@hives.myshopify.com/x', '']) assert.doesNotMatch(supplierOrdersListHtml({ rows: [{ key: 'k', ...draft(1, { payUrl: bad }) }], h }), /<a /);
});
test('a paid order shows what was paid and its tracking, asks for nothing, and a member who cannot act has no buttons', () => {
  const paid = { key: 'a-d1', ...draft(1, { status: 'FULFILLED', payUrl: '', total: '96.70', tracking: [{ company: 'UPS', number: '1Z9', url: 'https://track.example/1Z9' }, { company: 'X', number: '7', url: 'javascript:1' }] }) };
  const html = supplierOrdersListHtml({ rows: [paid], h });
  assert.match(html, /USD 96\.70/); assert.doesNotMatch(html, /before shipping|Pay at their checkout/);
  assert.match(html, /<a [^>]*href="https:\/\/track\.example\/1Z9"[^>]*>1Z9<\/a>/); assert.doesNotMatch(html, /javascript:/); assert.match(html, /X 7|>7</);
  const seen = supplierOrdersListHtml({ rows: [{ key: 'a-d1', ...draft(1) }], h: { ...h, manage: false } });
  assert.doesNotMatch(seen, /Pay at their checkout|supplier-order-check/); assert.match(seen, /Waiting for your payment|Waiting for payment/);
});

function card({ answers = {}, suppliers = [{ id: 'c-1', name: 'Hive & Co', active: true }], scope = () => 's' } = {}) {
  const calls = []; let paints = 0;
  resetSupplierOrders();
  setSupplierOrdersContext({ fmtDate: h.fmtDate, friendlyError: (e, d) => d, apiFetch: async u => { calls.push(['GET', u]); const a = answers.read; if (a instanceof Error) throw a; return typeof a === 'function' ? a(u) : a || { items: [] }; } },
    { url: (p, extra = {}) => p + '?' + new URLSearchParams(extra), scope, suppliers: () => suppliers, manage: () => true, paint: () => { paints++; },
      post: async (u, body) => { calls.push(['POST', u, body]); const a = answers.check; if (a instanceof Error) throw a; return a; } });
  return { calls, paints: () => paints };
}
test('the orders are read once, newest first, and only by an environment that has a supplier', async () => {
  const none = card({ suppliers: [] }); await loadSupplierOrders(); assert.equal(none.calls.length, 0); assert.equal(supplierOrdersHtml(), '');
  const c = card({ answers: { read: { items: [row('a-d1', draft(1))], nextAfter: 't|a-d1' } } });
  await loadSupplierOrders(); await loadSupplierOrders();
  assert.equal(c.calls.length, 1); assert.match(c.calls[0][1], /\/environment\/data\/supplier_orders\?.*values=1/); assert.match(c.calls[0][1], /order=newest/);
  assert.match(supplierOrdersHtml(), /Orders at your suppliers/); assert.match(supplierOrdersHtml(), /Show older orders/);
  assert.equal(supplierOrdersAction('supplier-orders-more', {}), true); await new Promise(r => setTimeout(r, 0));
  assert.match(c.calls[1][1], /after=t%7Ca-d1/);
});
test('a table that is not there yet is no error, and an environment left meanwhile keeps its own list', async () => {
  card({ answers: { read: Object.assign(new Error('x'), { status: 404 }) } }); await loadSupplierOrders();
  assert.match(supplierOrdersHtml(), /No order yet/); assert.doesNotMatch(supplierOrdersHtml(), /acct-error/);
  let now = 'one'; const moved = card({ scope: () => now, answers: { read: () => { now = 'two'; return { items: [row('a-d1', draft(1))] }; } } });
  await loadSupplierOrders(); assert.doesNotMatch(supplierOrdersHtml(), /#D1/); assert.equal(moved.calls.length, 1);
});
test('a new order stands first with its way to pay, and back from the checkout it is checked by itself, once', async () => {
  const c = card({ answers: { read: { items: [row('a-d1', draft(1))] }, check: { ok: true, order: { key: 'a-d2', ...draft(2, { status: 'UNFULFILLED', payment: 'PAID', supplierOrderId: 'gid://shopify/Order/88', name: '#1088', payUrl: '', total: '90.00' }) } } } });
  await loadSupplierOrders(); supplierOrderPrepared({ key: 'a-d2', ...draft(2) });
  let html = supplierOrdersHtml(); assert.ok(html.indexOf('#D2') > 0 && html.indexOf('#D2') < html.indexOf('#D1'));
  supplierPayReturned(); assert.equal(c.calls.length, 1, 'nothing was opened, nothing is asked');
  supplierPayPressed('a-d2'); await supplierPayReturned(); await supplierPayReturned();
  const asked = c.calls.filter(x => x[0] === 'POST'); assert.equal(asked.length, 1);
  assert.match(asked[0][1], /\/environment\/connections\/shopify\/order-status$/); assert.deepEqual(asked[0][2], { id: 'c-1', draftId: 'gid://shopify/DraftOrder/2' });
  html = supplierOrdersHtml(); assert.match(html, /#1088/); assert.match(html, /Paid, not sent yet/); assert.doesNotMatch(html, /#D2/);
});
test('back from a checkout that took no payment yet, the list says the payment is open and never that it is paid', async () => {
  card({ answers: { read: { items: [row('a-d2', draft(2))] }, check: { ok: true, order: { key: 'a-d2', ...draft(2, { status: 'UNFULFILLED', payment: 'PENDING', supplierOrderId: 'gid://shopify/Order/88', name: '#1088', payUrl: '' }) } } } });
  await loadSupplierOrders(); supplierPayPressed('a-d2'); await supplierPayReturned();
  const html = supplierOrdersHtml(); assert.match(html, /#1088 is with the supplier\. Its payment is still open there\./); assert.match(html, /Payment open/); assert.doesNotMatch(html, /is paid|Paid, not sent/);
});
test('an order from before is checked by its order number, and a check that fails says why on the list', async () => {
  const old = { supplier: 'c-1', supplierOrderId: 'gid://shopify/Order/9', name: '#1009', status: 'UNFULFILLED' };
  const c = card({ answers: { read: { items: [row('a-9', old)] }, check: Object.assign(new Error('x'), { status: 409, data: { error: 'The supplier has revoked this connection.' } }) } });
  await loadSupplierOrders();
  assert.equal(supplierOrdersAction('supplier-order-check', { dataset: { id: 'a-9' } }), true); await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(c.calls[1][2], { id: 'c-1', supplierOrderId: 'gid://shopify/Order/9' });
  assert.match(supplierOrdersHtml(), /The supplier has revoked this connection\./); assert.equal(supplierOrdersAction('something-else', {}), false);
});
test('the connections card carries the list, and the page asks once when the person comes back to it', () => {
  const source = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(source, /\$\{list\}\s*\$\{supplierOrdersHtml\(\)\}/); assert.match(source, /if \(supplierOrdersAction\(a, btn\)\) return;/);
  assert.match(source, /resetSupplierOrders\(\);/); assert.match(source, /void loadSupplierOrders\(\);/);
});
