// THE STORE CARD (PO-0219, 2026-12-27): an environment with a shop sees its orders as the platform's owner sees the platform's own, and does to them what his ledger does. What each order needs next, its money, what is read
// and when, and that nothing a customer typed is ever drawn as HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
const kept = new Map();
globalThis.sessionStorage = globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
const el = { innerHTML: '' };
globalThis.CSS = { escape: String };
globalThis.window = globalThis;
globalThis.document = { getElementById: id => (id === 'evStore' ? el : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { style: {} } };
const { storeStage, storeStageGroups, storeMoney, storeTotals, storeOrdersHtml, setStoreContext, resetStore, loadStore, storeAction, storeToggled, storeDo, refundable, labelFormHtml, refundFormHtml, labelInput, refundInput, packed, weighs } = await import('../src/account/storeCard.js');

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
  assert.match(html, /\$32\.48/);
  assert.match(storeOrdersHtml({ orders: [], h }), /No orders yet/);
});

test('an environment without a store has no card and one read; with one, orders are read when the card is open, and its Stripe is not read here at all', async () => {
  const asked = [], wait = () => new Promise(r => setTimeout(r, 5));
  let stores = [];
  setStoreContext({
    apiFetch: async u => {
      asked.push(u.replace(/^.*\/environment\//, ''));
      if (/stores$/.test(u)) return { result: { stores } };
      if (/orders\.list/.test(u)) return { result: { orders: [order('a', 'PAID')], nextAfter: null } };
      throw new Error('nothing else is read by this card: ' + u);
    },
    fmtDate: h.fmtDate, friendlyError: (e, f) => f
  }, { url: (p, extra = {}) => p + (Object.keys(extra).length ? '?' + new URLSearchParams(extra) : ''), scope: () => 'one', openLabel() {}, track: async () => ({}), openStudio() {} });
  await loadStore();
  assert.deepEqual([el.innerHTML, asked], ['', ['commerce/stores']]);
  resetStore(); stores = [{ id: 's-1', name: 'Sample & Co' }]; await loadStore();
  assert.match(el.innerHTML, /Sample &amp; Co/);
  assert.equal(asked.filter(u => /orders/.test(u)).length, 0, 'folded, it reads no orders');
  sessionStorage.setItem('pragoptics_acct_open_list', JSON.stringify({ 'environment:store': true }));
  storeToggled({ closest: () => ({}) }); await wait();
  assert.equal(asked.filter(u => /s-1\/orders\.list\?limit=20/.test(u)).length, 1);
  assert.match(el.innerHTML, /1 order to look after/);
  assert.match(el.innerHTML, /1 paid order on this page/);
  assert.equal(storeAction('store-refresh', { dataset: {} }), true); await wait(); assert.equal(asked.filter(u => /orders\.list/.test(u)).length, 2); assert.equal(asked.filter(u => /payments/.test(u)).length, 0); assert.doesNotMatch(el.innerHTML, /store-tab|Money/);
  assert.equal(storeAction('files-open', { dataset: {} }), false);
});

// "OPEN THE STORE IN STUDIO" OPENS THAT STORE (PO-0235, 2026-12-28): the press hands over the store the card shows, the one chosen when there are several.
test('Open the store in Studio hands over the store the card shows', async () => {
  const opened = []; resetStore(); kept.clear(); el.innerHTML = '';
  setStoreContext({ apiFetch: async u => { if (/stores$/.test(u)) return { result: { stores: [{ id: 's-1', name: 'Sample' }, { id: 's-2', name: 'Shirts' }] } }; return { result: { orders: [], nextAfter: null } }; }, fmtDate: h.fmtDate, friendlyError: (e, f) => f },
    { url: p => p, post: async () => ({}), scope: () => 'one', can: () => ({}), openLabel() {}, track: async () => ({}), openStudio: (...a) => opened.push(a) });
  await loadStore();
  assert.equal(storeAction('store-studio', { dataset: {} }), true); assert.deepEqual(opened, [['s-1']], 'the first store, the one the card shows');
});

// THE BUTTONS OF THE OWNER'S OWN LEDGER (PO-0219, 2026-12-27; Cameron: "did you make the ui for users environments that have connected thier accounts follow my fornt end"): his Shop orders
// page buys a label and refunds from the row. An environment's store does the same from its card, through the store's own door, and hands over a local order in two presses.
const line = (lineId, quantity) => ({ lineId, name: 'House Pequin', variant: '16 oz jar', quantity });
function shopWorld({ orders = [], get = o => ({ ...o, version: 7 }), posts = () => ({ result: {} }), role = { fulfill: true, finance: true, refund: true } } = {}) {
  const asked = [], posted = []; resetStore(); kept.clear(); el.innerHTML = '';
  setStoreContext({ apiFetch: async u => { const at = u.replace(/^.*\/environment\//, ''); asked.push(at); if (/stores$/.test(u)) return { result: { stores: [{ id: 's-1', name: 'Sample' }] } }; if (/orders\.list/.test(u)) return { result: { orders, nextAfter: null } };
    if (/order\.get/.test(u)) { const o = orders.find(x => at.includes('orderId=' + x.id)); return { result: get(o) }; } if (/settings\.read/.test(u)) return { result: { boxes: [{ id: 'medium', name: 'Medium', lengthIn: 8, widthIn: 6, heightIn: 6 }], labelService: 'ups_ground' } }; return { result: { providers: { shipping: true, paymentMode: 'test' } } }; },
    fmtDate: h.fmtDate, friendlyError: (e, f) => f },
  { url: (p, extra = {}) => p + (Object.keys(extra).length ? '?' + new URLSearchParams(extra) : ''), post: async (p, input) => { posted.push([p.replace(/^.*\/environment\/commerce\//, ''), JSON.parse(JSON.stringify(input))]); const r = posts(p, input); if (r instanceof Error) throw r; return r; }, scope: () => 'one', can: () => role, openLabel() {}, track: async () => ({}), openStudio() {} });
  return { asked, posted, open: async () => { await loadStore(); sessionStorage.setItem('pragoptics_acct_open_list', JSON.stringify({ 'environment:store': true })); storeToggled({ closest: () => ({}) }); await new Promise(r => setTimeout(r, 5)); } };
}
const pause = (ms = 8) => new Promise(r => setTimeout(r, ms));

test('for those who may: Buy label on what waits to be sent, Delivered or Picked up on what the shop hands over, Refund on a card payment that has something left; nobody else is offered any of it', () => {
  const orders = [order('a', 'PAID'), order('b', 'PAID', { method: 'local_delivery' }), order('c', 'PAID', { method: 'pickup' }), order('d', 'FULFILLED', { channel: 'counter', method: 'counter', payment: { method: 'cash', paidMinor: 3248, refundedMinor: 0 } }), order('e', 'REFUNDED', { payment: { method: 'stripe', paidMinor: 3248, refundedMinor: 3248 } }), order('f', 'PAYMENT_REVIEW')];
  const n = (html, action) => (html.match(new RegExp(`data-env-action="${action}"`, 'g')) || []).length, draw = (can, more = {}) => storeOrdersHtml({ orders, h, can, ...more });
  const all = draw({ fulfill: true, finance: true, refund: true }); assert.match(all, /Sold in person/); assert.doesNotMatch(all, /counter</i, 'the Point of Sale is not called a counter'); assert.deepEqual([n(all, 'store-buy'), n(all, 'store-done'), n(all, 'store-refund'), n(all, 'store-studio')], [1, 2, 4, 1]); for (const words of ['Buy label', 'Delivered', 'Picked up', 'Refund']) assert.ok(all.includes(`<span>${words}</span>`), words);
  const hands = draw({ fulfill: true }); assert.deepEqual([n(hands, 'store-buy'), n(hands, 'store-done'), n(hands, 'store-refund')], [1, 2, 0], 'who packs does not refund');
  // giving money back is its own permission (PO-0292): the owner gives it on the Team tab, and it brings nothing else along
  const money = draw({ refund: true }); assert.deepEqual([n(money, 'store-buy'), n(money, 'store-done'), n(money, 'store-refund')], [0, 0, 4]); assert.equal(n(draw({ fulfill: true, finance: true }), 'store-refund'), 0, 'the role alone does not');
  const reads = draw({}); assert.deepEqual([n(reads, 'store-buy'), n(reads, 'store-done'), n(reads, 'store-refund'), n(reads, 'store-studio')], [0, 0, 0, 0]);
  const asked = draw({ fulfill: true }, { arm: 'done:b' }); assert.match(asked, /<span>Delivered\?<\/span>/); assert.match(asked, /Press again to confirm/); assert.equal(n(asked, 'store-keep'), 1); assert.match(asked, /<span>Picked up<\/span>/, 'only the one that was pressed asks');
  assert.match(draw({ fulfill: true }, { acting: 'a' }), /data-env-action="store-buy" data-id="a" disabled aria-busy="true"/);
  assert.deepEqual([refundable(order('x', 'PAID')), refundable(order('x', 'PAID', { payment: { method: 'stripe', paidMinor: 3248, refundedMinor: 1000 } })), refundable(order('x', 'PAID', { payment: { method: 'cash', paidMinor: 3248 } })), refundable(null)], [3248, 2248, 0, 0]);
});

test('Delivered is two presses: the first asks, the second reads the order as it stands and hands over what is left of it; Keep it takes the question back; a refusal is read in the card', async () => {
  const local = order('b', 'PAID', { method: 'local_delivery', lines: [line('l1', 2), line('l2', 1)] }), w = shopWorld({ orders: [local], get: o => ({ ...o, version: 7, shipments: [{ lines: [{ lineId: 'l1', quantity: 1 }] }] }) }); await w.open();
  assert.equal(storeAction('store-done', { dataset: { id: 'b' } }), true); assert.match(el.innerHTML, /<span>Delivered\?<\/span>/); assert.deepEqual(w.posted, [], 'asked, nothing sent');
  storeAction('store-keep', { dataset: {} }); assert.doesNotMatch(el.innerHTML, /Delivered\?/); storeAction('store-done', { dataset: { id: 'b' } }); storeAction('store-done', { dataset: { id: 'b' } }); await pause();
  assert.ok(w.asked.includes('commerce/s-1/order.get?orderId=b'), 'read right before'); assert.equal(w.posted.length, 1); const [door, input] = w.posted[0]; assert.equal(door, 's-1/order.fulfill');
  assert.deepEqual([input.orderId, input.version, input.confirm, input.lines], ['b', 7, true, [{ lineId: 'l1', quantity: 1 }, { lineId: 'l2', quantity: 1 }]]); assert.ok(String(input.requestId).length >= 8);
  assert.match(el.innerHTML, /PPSC-b is delivered, and the customer is told\./); assert.equal(w.asked.filter(u => /orders\.list/.test(u)).length, 2, 'the list is read again');
  const no = shopWorld({ orders: [order('c', 'PAID', { method: 'pickup', lines: [line('l1', 1)] })], posts: () => Object.assign(new Error('x'), { status: 409, data: { error: 'This order changed. Refresh before continuing.' } }) }); await no.open();
  storeAction('store-done', { dataset: { id: 'c' } }); assert.match(el.innerHTML, /<span>Picked up\?<\/span>/); storeAction('store-done', { dataset: { id: 'c' } }); await pause();
  assert.match(el.innerHTML, /This order changed\. Refresh before continuing\./); assert.doesNotMatch(el.innerHTML, /aria-busy/, 'the button is free again');
});

test('what goes through the store’s door is what the store takes: a label with its box, weight in ounces and service; a refund with its amount, reason and one request for one form; each with the order’s version and its confirmation', async () => {
  const w = shopWorld({ posts: p => (/order\.label/.test(p) ? { result: { order: {}, label: { carrier: 'UPS', service: 'Ground', trackingNumber: '1Z999', costMinor: 912, test: false } } } : { result: {} }) }); await w.open();
  const o = { id: 'a', number: 'PPSC-a', version: 3, method: 'shipping', totals: { currency: 'USD' } };
  assert.equal(await storeDo('label', o, { boxId: 'medium', weightOz: 90, service: 'ups_ground' }), 'Label for PPSC-a: UPS Ground, tracking 1Z999, $9.12.'); assert.deepEqual(w.posted[0], ['s-1/order.label', { orderId: 'a', version: 3, confirm: true, boxId: 'medium', weightOz: 90, service: 'ups_ground' }]);
  assert.equal(await storeDo('refund', o, { amountMinor: 1000, reason: 'A broken jar', requestId: 'form-12345678' }), '$10.00 of PPSC-a went back to the customer’s card.'); assert.deepEqual(w.posted[1], ['s-1/order.refund', { orderId: 'a', version: 3, confirm: true, amountMinor: 1000, reason: 'A broken jar', requestId: 'form-12345678' }]);
  const t = shopWorld({ posts: () => ({ result: { label: { carrier: 'USPS', service: 'Priority Mail', trackingNumber: '92', costMinor: 710, test: true } } }) }); await t.open(); assert.equal(await storeDo('label', o, { boxId: 'medium', weightOz: 16, service: 'ups_ground' }), 'Test label for PPSC-a: USPS Priority Mail, tracking 92. It cost nothing.');
});

test('the forms: a label asks for one of the shop’s own boxes, the weight and the service it chose, and says what is missing instead; a refund says how much is left; what was typed is checked before anything is sent', () => {
  const o = order('a', 'PAID', { shippingAddress: { name: '<img src=x onerror=alert(1)>', line1: '5 Pepper St', city: 'Cleveland', region: 'OH', postalCode: '44101' }, payment: { method: 'stripe', mode: 'test', paidMinor: 3248, refundedMinor: 1000 } }), s = { boxes: [{ id: 'medium', name: 'Medium "box"', lengthIn: 8, widthIn: 6, heightIn: 6 }], labelService: 'own_service' };
  const form = labelFormHtml({ order: o, settings: s, providers: { shipping: true } }); assert.doesNotMatch(form, /<img src=x/); for (const words of ['Label for PPSC-a', '5 Pepper St, Cleveland, OH, 44101', 'value="medium"', 'Medium &quot;box&quot;, 8 × 6 × 6 in', '<option value="own_service" selected>', 'UPS Ground', 'test label: it costs nothing', 'data-st-confirm']) assert.ok(form.includes(words), words);
  assert.match(labelFormHtml({ order: order('b', 'PAID'), settings: s, providers: { shipping: true } }), /Your Shippo account buys it and bills you/); assert.match(labelFormHtml({ order: order('b', 'PAID', { payment: { method: 'cash', paidMinor: 1 } }), settings: s, providers: { shipping: true, paymentMode: 'test' } }), /test label/, 'while the shop’s Stripe is in test mode every label is one');
  // FedEx and USPS make no label without the sender's number (2026-12-30): said before the press, and only when the address is known to be without one
  const calls = origin => labelFormHtml({ order: o, settings: { ...s, origin }, providers: { shipping: true } }), number = /FedEx and USPS make no label without your shop’s phone number\. Add it in the store’s settings first: Open the store in Studio, then Settings, Delivery\./; assert.match(calls({ line1: '1 Kitchen Rd', phone: '' }), number); assert.match(calls({ line1: '1 Kitchen Rd', phone: '' }), /data-st-confirm/, 'UPS makes one, so the form stays'); assert.doesNotMatch(calls({ line1: '1 Kitchen Rd', phone: '(281) 555-0100' }), number); assert.doesNotMatch(calls(null), number); assert.doesNotMatch(calls(undefined), number);
  const unconnected = labelFormHtml({ order: o, settings: s, providers: {} }); assert.match(unconnected, /Connect the shop’s Shippo account under Connected accounts first/); assert.doesNotMatch(unconnected, /data-st-confirm|stBox/);
  const boxless = labelFormHtml({ order: o, settings: { boxes: [] }, providers: { shipping: true } }); assert.match(boxless, /Add a box in the store’s settings first/); assert.doesNotMatch(boxless, /data-st-confirm/);
  const refund = refundFormHtml({ order: o }); for (const words of ['Refund PPSC-a', 'already refunded $10.00', 'You can refund up to $22.48', 'value="22.48"', 'data-digits="2"', 'This moves money', 'data-st-confirm']) assert.ok(refund.includes(words), words);
  assert.deepEqual([labelInput({ boxId: 'medium', pounds: '5', ounces: '10', service: 'ups_ground' }), labelInput({ boxId: 'medium', pounds: '', ounces: '0' }).error, labelInput({ boxId: '', pounds: '1' }).error], [{ boxId: 'medium', weightOz: 90, service: 'ups_ground' }, 'Enter the weight of the packed box.', 'Choose a box.']);
  assert.deepEqual([refundInput({ amount: '10', reason: ' A broken jar ', digits: 2, max: 2248 }), refundInput({ amount: '22.49', reason: 'x', digits: 2, max: 2248 }).error, refundInput({ amount: '', reason: 'x', digits: 2, max: 2248 }).error, refundInput({ amount: '5', reason: ' ', digits: 2, max: 2248 }).error],
    [{ amountMinor: 1000, reason: 'A broken jar' }, 'That is more than is left of this payment.', 'Enter a refund amount.', 'Say why it goes back: the reason stays with the order.']);
});

// THE LOWEST PRICE OF ANY CARRIER (Cameron, 2026-12-28: "we are not going to use ups only, we are going to select the lowest rate and ship that way, usps, ups, fedex, etc.").
test('the label form offers the lowest price of any carrier first; a shop with no service chosen starts on it; a shop that named one keeps it', () => {
  const o = order('a', 'PAID', { shippingAddress: { name: 'A Customer', line1: '5 Pepper St', city: 'Cleveland', region: 'OH', postalCode: '44101' }, payment: { method: 'stripe', mode: 'test', paidMinor: 3248, refundedMinor: 0 } }), boxes = [{ id: 'medium', name: 'Medium', lengthIn: 8, widthIn: 6, heightIn: 6 }];
  const none = labelFormHtml({ order: o, settings: { boxes }, providers: { shipping: true } });
  assert.ok(none.includes('<option value="lowest" selected>The lowest price of any carrier</option>'), 'no carrier is assumed'); assert.ok(none.indexOf('value="lowest"') < none.indexOf('value="ups_ground"'), 'it is offered first');
  const named = labelFormHtml({ order: o, settings: { boxes, labelService: 'ups_ground' }, providers: { shipping: true } });
  assert.ok(named.includes('<option value="ups_ground" selected>')); assert.ok(named.includes('<option value="lowest">The lowest price of any carrier</option>'));
});

// WHAT THE CUSTOMER CHOSE AND PAID FOR (Cameron, 2026-12-29: the customer picks UPS, USPS or FedEx at checkout). The desk in the Studio offered it first; this form did not know of it until 2026-12-30 and started on the lowest price of any carrier.
test('the label form starts on what the customer chose and paid for, on the box that holds the order and on what both weigh', () => {
  const boxes = [{ id: 'l', name: 'Large', lengthIn: 16, widthIn: 12, heightIn: 8, holds: 12, emptyOz: 88 }, { id: 's', name: 'Small', lengthIn: 8, widthIn: 6, heightIn: 6, holds: 2, emptyOz: 22 }, { id: 'm', name: 'Medium', lengthIn: 12, widthIn: 9, heightIn: 9, holds: 6, emptyOz: 61 }];
  const line = (lineId, quantity, grams) => ({ lineId, name: 'House Pequin', quantity, weightGrams: grams * quantity }), base = { shippingAddress: { name: 'A Customer', line1: '5 Pepper St', city: 'Cleveland', region: 'OH', postalCode: '44101' }, payment: { method: 'stripe', mode: 'live', paidMinor: 3300, refundedMinor: 0 }, shippingCarrier: 'fedex', shippingToken: 'fedex_ground_economy', shippingVia: 'FedEx Ground Economy' };
  const o = order('a', 'PAID', { ...base, lines: [line('x', 2, 737), line('y', 1, 737)] }); o.totals = { ...o.totals, shippingMinor: 1280, currency: 'USD' }; const form = labelFormHtml({ order: o, settings: { boxes, labelService: 'lowest' }, providers: { shipping: true } });
  assert.ok(form.includes('<option value="fedex_ground_economy" selected>FedEx Ground Economy, the customer’s choice</option>'), 'the choice stands first'); assert.ok(form.indexOf('fedex_ground_economy') < form.indexOf('value="lowest"')); assert.doesNotMatch(form, /value="lowest" selected/); assert.match(form, /The customer chose FedEx Ground Economy and paid \$12\.80 for it\./);
  // three jars: the smallest box that holds three; 3 x 737 g is 77.99 oz, and the box 61 oz: 139 oz, 8 lb 11 oz
  assert.ok(form.includes('<option value="m" selected>')); assert.deepEqual([packed(o, boxes).box.id, packed(o, boxes).weightOz], ['m', 139]); assert.match(form, /id="stPounds"[^>]* value="8"/); assert.match(form, /id="stOunces"[^>]* value="11"/); assert.match(form, /Weigh the packed box and correct it/);
  // what is sent already is not weighed again; goods without a weight leave the field empty; no choice, as before
  const rest = { ...o, shipments: [{ lines: [{ lineId: 'x', quantity: 2 }] }] }; assert.deepEqual([packed(rest, boxes).box.id, packed(rest, boxes).weightOz], ['s', 48]); const bare = { ...o, lines: [line('x', 1, 737), line('y', 1, 0)] }; assert.equal(packed(bare, boxes).weightOz, 0); assert.match(labelFormHtml({ order: bare, settings: { boxes }, providers: { shipping: true } }), /id="stPounds"[^>]* value=""/); assert.deepEqual(packed({ lines: [] }, []), { box: null, weightOz: 0 });
  const free = labelFormHtml({ order: { ...o, shippingCarrier: '', shippingToken: '', shippingVia: '' }, settings: { boxes }, providers: { shipping: true } }); assert.ok(free.includes('<option value="lowest" selected>')); assert.doesNotMatch(free, /The customer chose/);
  const twice = labelFormHtml({ order: { ...o, shippingCarrier: 'ups', shippingToken: 'ups_ground', shippingVia: 'UPS Ground' }, settings: { boxes }, providers: { shipping: true } }); assert.equal(twice.split('value="ups_ground"').length, 2, 'a service stands in the list once');
});

test('another box chosen: the weight is worked out for it; a weight somebody typed is theirs', () => {
  class Field extends EventTarget { constructor(value) { super(); this.value = value; } say(type) { this.dispatchEvent(new Event(type)); } } const boxes = [{ id: 's', holds: 2, emptyOz: 22 }, { id: 'l', holds: 12, emptyOz: 88 }], o = { lines: [{ lineId: 'x', quantity: 2, weightGrams: 1474 }] }, open = () => { const f = { '#stBox': new Field('s'), '#stPounds': new Field('4'), '#stOunces': new Field('10') }; weighs({ $: s => f[s] || null }, o, { boxes }); return f; };
  const f = open(); f['#stBox'].value = 'l'; f['#stBox'].say('change'); assert.deepEqual([f['#stPounds'].value, f['#stOunces'].value], ['8', '12']); f['#stOunces'].value = '3'; f['#stOunces'].say('input'); f['#stBox'].value = 's'; f['#stBox'].say('change'); assert.deepEqual([f['#stPounds'].value, f['#stOunces'].value], ['8', '3'], 'what the scale said stays');
  const g = open(); weighs({ $: () => null }, o, { boxes }); g['#stBox'].value = 'gone'; g['#stBox'].say('change'); assert.equal(g['#stPounds'].value, '4');
});

// 2026-12-30: the first real order of a store whose goods Printful makes stood here under "To send", with a button that buys a label for a parcel Printful sends, and with $38.73 as what is left of it. $3.72 was.
const sleeve = (status, printful, more = {}) => order('p', status, { lines: [{ lineId: 'l1', name: 'Laptop Sleeve', quantity: 1, production: 'printful' }], totals: { currency: 'USD', subtotalMinor: 3200, discountMinor: 0, pointsMinor: 0, shippingMinor: 829, taxMinor: 332, totalMinor: 4361 }, payment: { status: 'PAID', method: 'stripe', paidMinor: 4361, refundedMinor: 0, feeMinor: 156, mode: 'live' }, ...(printful ? { printful } : {}), ...more });
const billed = { minor: 3501, currency: 'USD' }, press = (html, action) => (html.match(new RegExp(`data-env-action="${action}"`, 'g')) || []).length;
test('what Printful makes it also sends: no label is offered for it and it does not wait for the shop, unless Printful asks something of it; once Printful has cancelled, it is the shop’s to send', () => {
  const draw = (o, can = { fulfill: true, finance: true, refund: true }) => storeOrdersHtml({ orders: [o], h, can });
  const made = draw(sleeve('PAID', { status: 'pending', cost: billed })); assert.equal(storeStage(sleeve('PAID', { status: 'pending' })), 'printful'); assert.match(made, /Made by Printful/); assert.match(made, /Printful makes it/); assert.deepEqual([press(made, 'store-buy'), press(made, 'store-studio'), press(made, 'store-refund')], [0, 0, 1]);
  assert.match(draw(sleeve('PAID', null)), /on its way to Printful/); assert.match(draw(sleeve('PAID', { status: 'draft', due: true })), /on its way to Printful/); assert.match(draw(sleeve('PARTIALLY_REFUNDED', { status: 'pending' })), /Made by Printful/);
  for (const [p, words] of [[{ status: 'draft' }, /waits for your release/], [{ status: 'refused' }, /look at Printful/], [{ status: 'onhold' }, /look at Printful/], [{ status: 'draft', stuck: true }, /look at Printful/], [{ status: 'pending', elsewhere: '5 Pepper St, Austin' }, /look at Printful/]]) { const html = draw(sleeve('PAID', p)); assert.match(html, words); assert.deepEqual([press(html, 'store-buy'), press(html, 'store-studio')], [0, 1], p.status); }
  assert.equal(storeStage(sleeve('PAID', { status: 'canceled' })), 'send'); assert.equal(press(draw(sleeve('PAID', { status: 'canceled' })), 'store-buy'), 1);
  assert.deepEqual([storeStage(sleeve('FULFILLED', { status: 'fulfilled' }, { shipments: [ship('shipped')] })), storeStage(sleeve('FULFILLED', { status: 'fulfilled' }, { shipments: [ship('delivered')] })), storeStage(sleeve('REFUNDED', { status: 'canceled' }))], ['going', 'done', 'back']);
  const looks = draw(sleeve('PAID', null), {}); assert.match(looks, /Made by Printful/); assert.doesNotMatch(looks, /on its way|your release/, 'who sends nothing out is not sent what Printful says: it is not guessed at');
});

test('an order of both: the shop packs, weighs and hands over its own part only, and when that has left nothing waits for it', async () => {
  const lines = [{ lineId: 'own', name: 'Gauge', quantity: 1, weightGrams: 400, production: 'in_house' }, { lineId: 'theirs', name: 'Tee', quantity: 9, weightGrams: 0, production: 'printful' }], both = (status, more) => order('m', status, { lines, printful: { status: 'pending', cost: billed }, ...more });
  assert.equal(storeStage(both('PAID')), 'send'); assert.equal(storeStage(both('PARTIALLY_FULFILLED', { shipments: [ship('shipped', { lines: [{ lineId: 'own', quantity: 1 }] })] })), 'printful'); assert.equal(storeStage(both('PAID', { method: 'local_delivery' })), 'bring');
  const p = packed(both('PAID'), [{ id: 's', holds: 2, emptyOz: 1 }, { id: 'l', holds: 12, emptyOz: 9 }]); assert.deepEqual([p.box.id, p.weightOz], ['s', 16]);
  const w = shopWorld({}); await w.open(); await storeDo('done', { ...both('PAID', { method: 'local_delivery' }), version: 4 }); assert.deepEqual(w.posted[0][1].lines, [{ lineId: 'own', quantity: 1 }]);
});

test('brought by the shop with a parcel of Printful’s beside it: the shop’s part is brought, then Printful has the rest, then it is on its way with the carrier; a try from the Studio’s Preview is never said to be made', async () => {
  const lines = [{ lineId: 'own', name: 'Gauge', quantity: 1, production: 'in_house' }, { lineId: 'theirs', name: 'Tee', quantity: 1, production: 'printful' }], both = (status, more) => order('m', status, { method: 'local_delivery', apart: [{ by: 'printful', name: 'Shipping', amountMinor: 475, lineIds: ['theirs'] }], lines, printful: { status: 'pending', cost: billed }, ...more });
  const brought = ship('delivered', { method: 'local_delivery', lines: [{ lineId: 'own', quantity: 1 }] }), sent = status => ship(status, { method: 'shipping', lines: [{ lineId: 'theirs', quantity: 1 }] });
  assert.deepEqual([both('PAID'), both('PARTIALLY_FULFILLED', { shipments: [brought] }), both('FULFILLED', { shipments: [brought, sent('shipped')] }), both('FULFILLED', { shipments: [brought, sent('problem')] }), both('FULFILLED', { shipments: [brought, sent('delivered')] })].map(storeStage), ['bring', 'printful', 'going', 'problem', 'done']);
  const w = shopWorld({}); await w.open(); assert.equal(await storeDo('done', { ...both('PAID'), version: 4 }), 'Your part of PPSC-m is delivered, and the customer is told.'); assert.deepEqual(w.posted[0][1].lines, [{ lineId: 'own', quantity: 1 }]);
  const tried = sleeve('PAID', null, { tried: true, payment: { status: 'PAID', method: 'stripe', mode: 'test', paidMinor: 1, refundedMinor: 0 } }); delete tried.printful; const shown = storeOrdersHtml({ orders: [tried], h, can: { fulfill: true, finance: true, refund: true } }); assert.match(shown, /not made/); assert.doesNotMatch(shown, /on its way to Printful/);
});

test('EVERY WHO SENDS HAS A PARCEL AND A NUMBER: a supplier’s part waits for somebody of the shop once its own has left; each number can be followed by itself, the sending is told line by line, and an order is done when every parcel has arrived', async () => {
  const L = (lineId, name, production) => ({ lineId, name, quantity: 1, production }), lines = [L('own', 'Gauge', 'in_house'), L('tee', 'Tee', 'printful'), L('mug', 'Steel mug', 'supplier')], apart = [{ by: 'printful', name: 'Shipping', amountMinor: 475, lineIds: ['tee'] }, { by: 'supplier', name: 'Shipping', amountMinor: 1500, lineIds: ['mug'] }];
  const go = (lineId, status, more = {}) => ship(status, { method: 'shipping', lines: [{ lineId, quantity: 1 }], ...more }), three = (status, shipments = [], more = {}) => order('m', status, { method: 'shipping', shippingName: 'Shipping', shippingVia: 'UPS Ground', apart, lines, totals: { ...order('m', status).totals, shippingMinor: 1234 + 475 + 1500 }, printful: { status: 'pending', cost: billed }, shipments, ...more }), draw = o => storeOrdersHtml({ orders: [o], h, can: { fulfill: true, finance: true, refund: true } });
  const jar = go('own', 'shipped', { carrier: 'UPS', trackingNumber: '1Z000001', label: { labelId: 'l-1', connectionId: 'c-1', costMinor: 800 } }), tee = go('tee', 'shipped', { carrier: 'USPS', trackingNumber: '94000002' }), mug = go('mug', 'shipped', { carrier: 'FedEx', trackingNumber: '77000003' });
  assert.deepEqual([three('PAID'), three('PARTIALLY_FULFILLED', [jar]), three('PARTIALLY_FULFILLED', [jar], { printful: { status: 'draft' } }), three('PARTIALLY_FULFILLED', [jar, tee]), three('PARTIALLY_FULFILLED', [jar, mug]), three('FULFILLED', [jar, tee, mug])].map(storeStage), ['send', 'supplier', 'printful', 'supplier', 'printful', 'going'], 'what somebody has to press comes first');
  const done = x => ({ ...x, status: 'delivered' }); assert.equal(storeStage(three('FULFILLED', [jar, done(tee), done(mug)])), 'going', 'the last one that arrived is not all of it'); assert.equal(storeStage(three('FULFILLED', [done(jar), done(tee), done(mug)])), 'done'); assert.equal(storeStage(three('FULFILLED', [{ ...jar, status: 'problem' }, done(tee), done(mug)])), 'problem');
  const open = draw(three('PARTIALLY_FULFILLED', [jar])); assert.match(open, /To order at your supplier/); assert.match(open, /order it at your supplier/); assert.deepEqual([press(open, 'store-studio'), press(open, 'store-buy'), press(open, 'store-track')], [1, 0, 1]); assert.match(open, /Shipping, UPS Ground: \$12\.34 · Shipping for Tee: \$4\.75 · Shipping for Steel mug: \$15\.00/);
  const all = draw(three('FULFILLED', [jar, tee, mug])); assert.equal(press(all, 'store-track'), 3); for (const [n, what] of [['1Z000001', 'Gauge'], ['94000002', 'Tee'], ['77000003', 'Steel mug']]) { assert.match(all, new RegExp(`${n} · ${what}`)); assert.match(all, new RegExp(`Check tracking: ${what}`)); } assert.equal(press(all, 'store-label'), 1, 'the shop’s own label stays at hand when another’s parcel left last');
  const w = shopWorld({}); await w.open(); await storeDo('done', { ...three('PAID', [], { method: 'local_delivery' }), version: 4 }); assert.deepEqual(w.posted[0][1].lines, [{ lineId: 'own', quantity: 1 }], 'handing over its own part says nothing of the mug'); assert.equal(storeMoney(three('PAID', [], { lines: [lines[2]], apart: undefined, printful: null })).made, undefined, 'a supplier’s goods are no bill of Printful’s');
});

test('what is left of an order counts Printful’s bill; one that is not known is not taken for none; a test order moves no money and is not in the figures', () => {
  const m = storeMoney(sleeve('PAID', { status: 'pending', cost: billed })); assert.deepEqual([m.made, m.net], [3501, 372]); assert.equal(storeMoney(sleeve('PAID', null)).net, null, 'not asked yet'); assert.equal(storeMoney(sleeve('PAID', { status: 'pending' })).net, null, 'or not for this person to see'); assert.equal(storeMoney(sleeve('PAID', { status: 'pending', cost: { minor: 3501, currency: 'EUR' } })).net, null, 'nor is another currency taken off');
  assert.deepEqual([storeMoney(sleeve('PAID', { status: 'draft', test: true, cost: billed })).made, storeMoney(sleeve('PAID', { status: 'canceled', cost: billed })).made], [0, undefined]);
  const tried = sleeve('PAID', { status: 'draft', test: true, cost: billed }, { id: 't', payment: { status: 'PAID', method: 'stripe', paidMinor: 4906, refundedMinor: 0, feeMinor: 172, mode: 'test' } }), t = storeTotals([sleeve('PAID', { status: 'pending', cost: billed }), tried]); assert.deepEqual([t.orders, t.paid, t.made, t.net, t.tests], [1, 4361, 3501, 372, 1]);
  const html = storeOrdersHtml({ orders: [sleeve('PAID', { status: 'pending', cost: billed })], h, can: { finance: true } }); assert.match(html, /-\$35\.01/); assert.match(html, /\$3\.72/); assert.match(html, /less Printful’s bill \$35\.01/); const heads = x => [...x.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map(m => m[1]).filter(w => ['Label', 'Printful'].includes(w)), mine = storeOrdersHtml({ orders: [order('a', 'PAID')], h, can: { finance: true } }), all = storeOrdersHtml({ orders: [sleeve('PAID', { status: 'pending', cost: billed }), order('a', 'FULFILLED', { shipments: [ship('delivered')] })], h, can: { finance: true } }); assert.doesNotMatch(mine, /printful/i, 'a shop of its own goods sees nothing of it');
  // where Printful makes everything there is no label to pay: its bill stands in that column's place, and the names keep their room
  assert.deepEqual([heads(mine), heads(html), [...new Set(heads(all))]], [['Label'], ['Printful'], ['Label', 'Printful']]); assert.match(html, /st-orders-list is-printful/); assert.match(all, /st-orders-list is-both/);
  assert.match(storeOrdersHtml({ orders: [sleeve('CANCELLED', null, { payment: { status: 'UNPAID', method: 'stripe', paidMinor: 0, refundedMinor: 0 } })], h, can: { finance: true } }), /Cancelled or not paid/); assert.doesNotMatch(storeOrdersHtml({ orders: [sleeve('CANCELLED', null, { payment: { status: 'UNPAID', method: 'stripe', paidMinor: 0, refundedMinor: 0 } })], h, can: { finance: true } }), /Not known for this order/, 'nobody billed what was never paid');
});

test('the card says how many orders wait for the shop: not the ones Printful makes, not the test ones; and gives the page’s money without them', async () => {
  const w = shopWorld({ orders: [sleeve('PAID', { status: 'pending', cost: billed }), sleeve('PAID', { status: 'draft', test: true }, { id: 't', payment: { status: 'PAID', method: 'stripe', paidMinor: 4906, refundedMinor: 0, feeMinor: 172, mode: 'test' } })] }); await w.open(); assert.match(el.innerHTML, /nothing waiting/); assert.match(el.innerHTML, /1 paid order on this page: \$43\.61 paid · \$3\.32 tax to pay · \$1\.56 to Stripe · \$35\.01 to Printful · \$3\.72 net\. One test order is not counted here\./);
  const x = shopWorld({ orders: [sleeve('PAID', { status: 'refused' })] }); await x.open(); assert.match(el.innerHTML, /1 order to look after/); assert.match(el.innerHTML, /not known for 1/);
});
