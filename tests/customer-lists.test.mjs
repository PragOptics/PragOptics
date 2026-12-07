import test from 'node:test';
import assert from 'node:assert/strict';
import { myOrderGroups, myOrdersHtml, memberGroups } from '../src/account/customerLists.js';

const h = {
  fmtDate: v => 'D:' + v, fmtDay: v => 'day:' + String(v).slice(5, 10), usd: c => '$' + (Number(c) / 100).toFixed(2),
  linesLabel: lines => (lines || []).map(l => `${l.label}${l.qty > 1 ? ` ×${l.qty}` : ''}`).join(', '),
  statusPill: s => `<span class="acct-tag">${String(s).toLowerCase()}</span>`, safeUrl: u => /^https:\/\//.test(String(u || '')) ? u : '',
  carrierWords: s => ({ TRANSIT: 'In transit', DELIVERED: 'Delivered' })[String(s).toUpperCase()] || s
};
const order = (id, status, extra = {}) => ({ orderId: id, status, createdAt: '2026-12-05T10:00:00Z', lines: [{ label: 'OmniBus', qty: 1 }], totalCents: 28249, taxCents: 2054, ...extra });
const orders = [
  order('o-delivered', 'DELIVERED', { trackingNumber: '9400111899223300112233', trackingUrl: 'https://carrier.example.test/d', tracking: { steps: [] }, shipmentStatus: 'DELIVERED', lastTrackUpdateAt: '2026-12-06T10:00:00Z' }),
  order('o-paid', 'PAID'),
  order('o-labeled', 'LABEL_PURCHASED', { trackingNumber: '1Z999AA10123456784' }),
  order('o-shipped', 'SHIPPED', { trackingNumber: '1Z999AA10123456799', trackingUrl: 'javascript:alert(1)', tracking: {}, shipmentStatus: 'TRANSIT' }),
  order('o-refunded', 'REFUNDED', { taxCents: 0 }),
  order('o-failed', 'PAYMENT_FAILED'),
  order('o-odd', 'SOMETHING_NEW')
];

test('a customer\'s purchases are grouped by where each stands: on the way first, then being prepared, delivered, refunded, unpaid', () => {
  assert.deepEqual(myOrderGroups(orders).map(g => [g.heading, g.rows.length]), [['On the way', 1], ['Being prepared', 2], ['Delivered', 1], ['Refunded or returned', 1], ['Payment not completed', 1], ['Closed', 1]]);
  assert.deepEqual(myOrderGroups([orders[1]]).map(g => g.heading), ['Being prepared']);
  assert.deepEqual(myOrderGroups(null), []);
});
test('each purchase shows its items, total with tax, status and tracking, in List and in Cards; the journey opens from its own order', () => {
  for (const view of ['list', 'cards']) {
    const html = myOrdersHtml({ orders, view, h });
    for (const text of ['OmniBus', '$282.49', 'incl. $20.54 tax', 'D:2026-12-05T10:00:00Z', 'On the way <span>1</span>', 'Being prepared <span>2</span>', '9400111899223300112233', 'In transit', 'Delivered · day:12-06', 'data-order-journey="o-delivered"', 'data-order-journey="o-shipped"', 'data-list="my-orders"']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.equal((html.match(/data-order-journey=/g) || []).length, 2, 'only an order that carries a journey');
    assert.match(html, /<a class="acct-inline-link" href="https:\/\/carrier\.example\.test\/d"/); assert.doesNotMatch(html, /javascript:/);
    assert.equal(html.includes('<table'), view === 'list');
  }
  assert.equal(myOrdersHtml({ orders: [], h }), '<p class="acct-empty">No orders on this account yet.</p>');
  const evil = '<img src=x onerror=1>';
  assert.doesNotMatch(myOrdersHtml({ orders: [order('x"y', 'SHIPPED', { trackingNumber: evil, shipmentStatus: evil, lines: [{ label: evil, qty: 1 }] })], h }), /<img|data-order-journey="x"y"/);
});
test('a team\'s people are grouped by standing: those who can work, then those suspended', () => {
  const people = [{ userId: 'a', status: 'ACTIVE' }, { userId: 'b', status: 'SUSPENDED' }, { userId: 'c', status: 'active' }, { userId: 'd' }];
  assert.deepEqual(memberGroups(people).map(g => [g.heading, g.rows.map(m => m.userId)]), [['Active', ['a', 'c', 'd']], ['Suspended', ['b']]]);
  assert.deepEqual(memberGroups([people[0]]).map(g => g.heading), ['Active']);
  assert.deepEqual(memberGroups([]), []);
});
