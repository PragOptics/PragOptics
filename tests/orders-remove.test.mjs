// ORDERS TAKEN OFF THE SHOP'S DESK (2026-12-31; src/account/ordersRemove.js), pressed the way a person does (small-page.mjs), with
// answers in the server's own shape (PragOpticsBE auth/orderRemove.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';

smallPage('');
const { createOrdersRemove, removeOrderBtn } = await import('../src/account/ordersRemove.js');
const { adminOrdersHtml } = await import('../src/account/adminOrders.js');
const order = (orderId, over = {}) => ({ orderId, status: 'PAID', totalCents: 517, refundedCents: 0, ...over });

function desk({ list = [order('a'), order('b', { totalCents: 3058 }), order('c', { status: 'ABANDONED', totalCents: 5000 })], owner = true, answer = null } = {}) {
  const page = smallPage('<div id="desk"><div id="line"></div><div id="rows"></div></div>'), asked = []; let hold = null, rows = [...list];
  const paint = () => { page.one('#rows').innerHTML = rows.map(o => `<p>${o.orderId} ${owner ? removeOrderBtn(o.orderId) : ''}</p>`).join(''); };
  const tool = createOrdersRemove({ place: () => page.one('#line'), shown: () => rows, owner: () => owner, paid: o => (o.status === 'PAID' ? o.totalCents - o.refundedCents : 0), usd: c => `$${(c / 100).toFixed(2)}`, url: '/remove', friendlyError: (e, word) => word,
    reload: async () => { paint(); },
    apiFetch: async (url, o) => {
      const body = JSON.parse(o.body); asked.push([o.method, url, body]); if (hold) await hold; const said = answer?.(body, asked.length); if (said instanceof Error) throw said;
      const r = said || { ok: true, done: body.orderIds, refused: [] }; rows = body.back ? [...rows, ...list.filter(x => r.done.includes(x.orderId))] : rows.filter(x => !r.done.includes(x.orderId)); return r;
    } });
  page.one('#desk').addEventListener('click', e => { const b = e.target.closest('[data-adm-action]'); if (b && tool.handles(b.dataset.admAction)) void tool.handle(b.dataset.admAction, b); });
  paint(); tool.draw();
  return { page, asked, tool, rows: () => rows.map(o => o.orderId), line: () => page.words(page.one('#line')), slow() { let go; hold = new Promise(r => { go = r; }); return () => { hold = null; go(); }; } };
}
const ALL = '[data-adm-action="orders-remove-all"]', BACK = '[data-adm-action="orders-put-back"]', ONE = id => `[data-adm-action="order-remove"][data-order="${id}"]`;

test('all at once: the first press only asks, the second shows that it works, and the line says what went and that no money moved; put back brings them back', async () => {
  const w = desk(); assert.match(w.line(), /Remove all 3/);
  await w.page.press(ALL); assert.equal(w.asked.length, 0, 'nothing is sent by the first press'); assert.match(w.line(), /Remove all 3 orders\?/); assert.match(w.line(), /Keep them/);
  const go = w.slow(); await w.page.press(ALL); assert.match(w.line(), /Removing…/); assert.equal(w.page.one(ALL).disabled, true); go(); await w.page.settle();
  assert.deepEqual(w.asked, [['POST', '/remove', { orderIds: ['a', 'b', 'c'] }]]); assert.deepEqual(w.rows(), []);
  assert.match(w.line(), /^3 orders removed\. \$35\.75 was paid on them and is not refunded by this\./); assert.equal(w.page.all(ALL).length, 0, 'nothing left to remove');
  await w.page.press(BACK); await w.page.settle(); assert.deepEqual(w.asked.at(-1)[2], { orderIds: ['a', 'b', 'c'], back: true }); assert.deepEqual(w.rows().sort(), ['a', 'b', 'c']); assert.match(w.line(), /^3 orders are back\./); assert.equal(w.page.all(BACK).length, 0);
});

test('one order from its own row; an unpaid one says nothing of money', async () => {
  const w = desk(); await w.page.press(ONE('c')); assert.equal(w.asked.length, 0); await w.page.press(ONE('c')); await w.page.settle();
  assert.deepEqual(w.asked[0][2], { orderIds: ['c'] }); assert.deepEqual(w.rows(), ['a', 'b']); assert.match(w.line(), /^1 order removed\.\s*Put it back/); assert.doesNotMatch(w.line(), /paid/);
});

test('what stays is said with its reason; a failure says so, keeps everything and can be pressed again', async () => {
  const w = desk({ answer: b => ({ ok: true, done: b.orderIds.filter(i => i !== 'a'), refused: b.orderIds.includes('a') ? [{ id: 'a', why: 'Somebody may be paying this order right now.' }] : [] }) });
  await w.page.press(ALL); await w.page.press(ALL); await w.page.settle(); assert.deepEqual(w.rows(), ['a']); assert.match(w.line(), /^2 orders removed\. \$30\.58 was paid on them and is not refunded by this\. 1 order stayed\. Somebody may be paying this order right now\./);
  const f = desk({ answer: (b, n) => (n === 1 ? new Error('x') : null) }); await f.page.press(ALL); await f.page.press(ALL); await f.page.settle();
  assert.deepEqual(f.rows(), ['a', 'b', 'c']); assert.match(f.line(), /^That did not work\. Press again\.\s*Remove all 3/); assert.equal(f.page.all(BACK).length, 0); await f.page.press(ALL); await f.page.press(ALL); await f.page.settle(); assert.deepEqual(f.rows(), []);
});

test('more than one call holds goes in several, and what was reached before a failure can be put back', async () => {
  const many = Array.from({ length: 450 }, (_, i) => order(`n${i}`)), w = desk({ list: many }); assert.match(w.line(), /Remove all 450/); await w.page.press(ALL); await w.page.press(ALL); await w.page.settle();
  assert.deepEqual(w.asked.map(a => a[2].orderIds.length), [200, 200, 50]); assert.deepEqual(w.rows(), []);
  const f = desk({ list: many, answer: (b, n) => (n === 2 ? new Error('x') : null) }); await f.page.press(ALL); await f.page.press(ALL); await f.page.settle();
  assert.equal(f.rows().length, 250); assert.match(f.line(), /^200 orders removed\. .* That did not work\. Press again\./); await f.page.press(BACK); await f.page.settle(); assert.equal(f.asked.at(-1)[2].orderIds.length, 200); assert.equal(f.rows().length, 450);
});

test('only the platform owner has the buttons, in the list and in the cards', () => {
  const h = { fmtDate: v => v, fmtDay: v => v, usd: c => c, linesLabel: () => 'x', statusPill: s => s, net: () => 0, taxKept: () => 0, refundable: () => true, safeUrl: u => u };
  for (const view of ['list', 'cards']) { assert.equal((adminOrdersHtml({ orders: [order('a'), order('"b')], view, h: { ...h, remove: removeOrderBtn } }).match(/data-adm-action="order-remove"/g) || []).length, 2, view); assert.doesNotMatch(adminOrdersHtml({ orders: [order('a')], view, h }), /order-remove/); }
  assert.match(removeOrderBtn('"b'), /data-order="&quot;b"/); const w = desk({ owner: false }); assert.equal(w.line(), ''); assert.equal(w.page.all('button').length, 0);
});
