import test from 'node:test';
import assert from 'node:assert/strict';
import { orderStage, orderStageGroups, adminOrdersHtml } from '../src/account/adminOrders.js';

const order = (id, status, extra = {}) => ({ orderId: id, status, email: `${id}@example.test`, createdAt: '2026-12-05T10:00:00Z', lines: [{ name: 'OmniBus', qty: 1 }], goodsCents: 10000, shippingCents: 900, shipRateCents: 900, taxCents: 825, totalCents: 11725, stripeFeeCents: 370, ...extra });
const orders = [
  order('delivered', 'DELIVERED', { labelUrl: 'https://labels.example.test/d.pdf', trackingNumber: '9400111899223300112233', trackingUrl: 'https://carrier.example.test/d', labelCostCents: 812 }),
  order('needs', 'PAID'),
  order('digital', 'PAID', { shippingCents: 0, shipRateCents: 0, shipCarrier: '' }),
  order('labeled', 'LABEL_PURCHASED', { labelUrl: 'https://labels.example.test/l.pdf', trackingNumber: '1Z999AA10123456784' }),
  order('shipped', 'SHIPPED', { labelUrl: 'javascript:alert(1)', trackingNumber: '1Z999AA10123456799', trackingUrl: 'http://not-https.example.test' }),
  order('partial', 'PARTIALLY_REFUNDED', { refundedCents: 2000 }),
  order('refunded', 'REFUNDED', { refundedCents: 11725 }),
  order('failed', 'PAYMENT_FAILED', { stripeFeeCents: null }),
  order('pending', 'PENDING_PAYMENT', { stripeFeeCents: null }),
  order('abandoned', 'ABANDONED', { stripeFeeCents: null }),
  order('untaxed', 'PAID', { taxStatus: 'uncalculated', taxCents: 0 })
];
// the panel's own helpers, as account.js passes them; simple stand-ins here
const h = {
  fmtDate: v => 'D:' + v, fmtDay: v => 'day:' + String(v).slice(5, 10), usd: c => '$' + (Number(c) / 100).toFixed(2),
  linesLabel: lines => (lines || []).map(l => `${l.qty} x ${l.name}`).join(', '),
  statusPill: s => `<span class="acct-tag">${String(s).toLowerCase()}</span>`,
  net: o => o.stripeFeeCents == null ? null : o.totalCents - (o.refundedCents || 0) - o.stripeFeeCents,
  taxKept: o => o.taxCents || 0,
  refundable: o => ['PAID', 'LABEL_PURCHASED', 'SHIPPED', 'DELIVERED', 'PARTIALLY_REFUNDED'].includes(o.status) && o.totalCents > (o.refundedCents || 0),
  safeUrl: u => /^https:\/\//.test(String(u || '')) ? u : ''
};

test('an order sits in the stage that says what it needs next', () => {
  const stage = id => orderStage(orders.find(o => o.orderId === id));
  assert.equal(stage('needs'), 'needs-label'); assert.equal(stage('untaxed'), 'needs-label');
  assert.equal(stage('digital'), 'no-ship', 'a paid order with nothing to ship never asks for a label');
  assert.equal(stage('labeled'), 'labeled'); assert.equal(stage('shipped'), 'shipped'); assert.equal(stage('delivered'), 'delivered');
  assert.equal(stage('partial'), 'refunded'); assert.equal(stage('refunded'), 'refunded');
  assert.equal(stage('failed'), 'unpaid'); assert.equal(stage('pending'), 'unpaid');
  assert.equal(stage('abandoned'), 'closed'); assert.equal(orderStage({ status: 'SOMETHING_NEW' }), 'closed', 'a status this page does not know is never shown as needing a label');
  assert.equal(orderStage({ status: 'PAID', shippingCents: 900, labelUrl: 'https://labels.example.test/x.pdf' }), 'labeled', 'a paid order that already has its label is past needing one');
});
test('the stages come in the order of what needs doing first, each with its count; an empty stage is left out', () => {
  const groups = orderStageGroups(orders);
  assert.deepEqual(groups.map(g => [g.key, g.rows.length]), [['needs-label', 2], ['labeled', 1], ['shipped', 1], ['delivered', 1], ['no-ship', 1], ['refunded', 2], ['unpaid', 2], ['closed', 1]]);
  assert.equal(groups[0].heading, 'Needs a label');
  assert.deepEqual(orderStageGroups([orders[0]]).map(g => g.key), ['delivered']);
  assert.deepEqual(orderStageGroups([]), []);
});
test('List draws the money ledger as before, grouped by stage, with the List or Cards choice', () => {
  const html = adminOrdersHtml({ orders, h });
  assert.match(html, /<table class="adm-table ev-label-table adm-table--orders">/);
  // THE LEDGER FITS A LAPTOP (2026-12-07): the items sit under the customer and the tracking under the status, so the
  // table has ten columns, not twelve; a card keeps Items and Tracking as their own facts
  const heads = [...html.matchAll(/<th(?:\s[^>]*)?>(?:<span[^>]*>)?([^<]*)/g)].map(m => m[1]);
  assert.deepEqual(heads.slice(0, 11), ['Date', 'Customer', 'Goods', 'Ship', 'Tax', 'Total', 'Fee', 'Label', 'Net', 'Status', 'Actions']);
  assert.match(html, /needs@example\.test<\/span><span class="ev-label-sub">1 x OmniBus<\/span>/, 'what was bought, under who bought it');
  assert.match(html, /<span class="acct-tag">delivered<\/span><span class="ev-label-sub">[\s\S]*?…00112233/, 'the tracking number under the status');
  const cards = adminOrdersHtml({ orders, view: 'cards', h });
  for (const fact of ['<dt>Items</dt>', '<dt>Tracking</dt>', '<dt>Goods</dt>', '<dt>Net</dt>']) assert.ok(cards.includes(fact), fact);
  for (const text of ['Needs a label <span>2</span>', 'On the way <span>1</span>', 'Refunded or returned <span>2</span>', 'data-adm-action="orders-view"', 'needs@example.test', '1 x OmniBus', '$100.00', '$117.25', '-$3.70', 'day:12-05', 'D:2026-12-05T10:00:00Z']) assert.ok(html.includes(text), text);
  assert.ok(html.indexOf('Needs a label') < html.indexOf('Label bought, waiting to ship') && html.indexOf('On the way') < html.indexOf('Delivered'));
  assert.match(html, /<th class="adm-num od-cost">Fee<\/th>/);
  assert.match(html, /-\$20\.00/, 'a refund shows under the total it came off');
});
test('each order keeps its own actions: Buy label only where a label is needed, Refund only where money can go back, Print only by an https link', () => {
  for (const view of ['list', 'cards']) {
    const html = adminOrdersHtml({ orders, view, h });
    assert.equal((html.match(/data-adm-action="order-label"/g) || []).length, 2, view);
    assert.match(html, /data-adm-action="order-label" data-order="needs"/); assert.match(html, /data-adm-action="order-label" data-order="untaxed"/);
    assert.doesNotMatch(html, /data-adm-action="order-label" data-order="digital"/);
    assert.match(html, /data-adm-action="order-refund"\s+data-order="partial" data-total="11725"\s+data-refunded="2000" data-goods="10000"/);
    assert.doesNotMatch(html, /data-adm-action="order-refund"\s+data-order="(refunded|failed|pending|abandoned)"/);
    assert.equal((html.match(/>Print<\/a>/g) || []).length, 2, 'the two orders whose label link is https');
    assert.doesNotMatch(html, /javascript:|not-https/);
    assert.equal(html.includes('<table'), view === 'list'); assert.equal(html.includes('<article'), view === 'cards');
  }
});
test('what a figure means stays on it: the net, an uncalculated tax, a label not yet costed', () => {
  const html = adminOrdersHtml({ orders, h });
  assert.match(html, /title="Net: total \$117\.25 less tax owed \$8\.25 less Stripe fee \$3\.70 less label \$8\.12"/);
  assert.match(html, /title="Net is known once Stripe reports its fee"/);
  assert.match(html, /class="[^"]*od-bad[^"]*"><span title="Sales tax was NOT calculated on this order\. Remit it by hand\.">none<\/span>/);
  assert.match(html, /title="Label bought; cost not recorded yet"/);
  assert.match(html, /title="No label yet"/);
});
test('an empty view says so; a view cut short by the limit says the oldest were left out', () => {
  assert.equal(adminOrdersHtml({ orders: [], h }), '<p class="adm-empty">No orders in this view.</p>');
  assert.match(adminOrdersHtml({ orders, truncated: true, h }), /The oldest orders were left out of this view\. Narrow the date range to see them\./);
  assert.doesNotMatch(adminOrdersHtml({ orders, h }), /oldest orders were left out/);
});
test('every field of an order is escaped in both views', () => {
  const evil = '<img src=x onerror=1>';
  for (const view of ['list', 'cards']) {
    const html = adminOrdersHtml({ orders: [order('e"1', 'PAID', { email: evil, lines: [{ name: evil, qty: 1 }], trackingNumber: evil, labelError: evil, taxSummary: evil })], view, h: { ...h, statusPill: () => '<span class="acct-tag">paid</span>' } });
    assert.doesNotMatch(html, /<img/); assert.match(html, /&lt;img/); assert.doesNotMatch(html, /data-order="e"1"/);
  }
});
