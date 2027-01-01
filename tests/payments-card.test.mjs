// THE PAYMENTS CARD (PO-0219, 2026-12-27; Cameron: "did you make the ui for users environments that have connected thier accounts follow my fornt end, the shipping tracking, stripe all that"):
// an environment with a Stripe account connected sees it part for part as the owner's own Payments page shows the platform's, with a store or without one. When it is there, what is read
// and when, and that the owner's own page is as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
const kept = new Map();
globalThis.sessionStorage = globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
const el = { innerHTML: '' };
globalThis.CSS = { escape: String };
globalThis.window = globalThis;
globalThis.document = { getElementById: id => (id === 'evPayments' ? el : null), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { style: {} } };
const { setPaymentsContext, resetPayments, loadPayments, paymentsHtml, paymentsBodyHtml, paymentsAction, paymentsChange, paymentsToggled } = await import('../src/account/paymentsCard.js');
const { subscriptionReportHtml } = await import('../src/account/subscriptionReport.js'), { chargesHtml } = await import('../src/account/platformLists.js');

const h = { fmtDate: v => (v ? 'Dec 27, 2026, 9:00 AM' : ''), usd: c => `$${(c / 100).toFixed(2)}`, safeUrl: u => (/^https:\/\//.test(String(u || '')) ? u : '') };
const report = { active: 2, countComplete: true, warnings: [], rows: [{ label: 'sample_club_monthly', currency: 'USD', subscriptions: 2, units: 3, monthlyMinor: 7500, pricedItems: 2, unpricedItems: 0 }] };
const view = (more = {}) => ({ ok: true, connectionId: 'c-1', name: 'Sample', mode: 'test', balance: { available: [{ amountCents: 12345, currency: 'USD' }], pending: [{ amountCents: 500, currency: 'USD' }] }, activeSubscriptions: '2', subscriptionReport: report,
  payments: [{ id: 'ch', createdAt: 'x', amountCents: 3248, currency: 'USD', status: 'succeeded', email: 'ann@example.test', receiptUrl: 'https://pay.stripe.com/r' }], payouts: [{ id: 'po', createdAt: 'x', arrivalAt: 'y', amountCents: 9000, currency: 'USD', status: 'in_transit' }], notes: [], ...more });
const wait = () => new Promise(r => setTimeout(r, 5));
function world({ accounts = [], answer = () => view() } = {}) {
  const asked = []; let scope = 'one';
  resetPayments(); kept.clear(); el.innerHTML = '';
  setPaymentsContext({ apiFetch: async u => { asked.push(u.replace(/^.*\/environment\//, '')); const a = answer(u); if (a instanceof Error) throw a; return a; }, fmtDate: h.fmtDate, friendlyError: (e, f) => f },
    { url: (p, extra = {}) => p + (Object.keys(extra).length ? '?' + new URLSearchParams(extra) : ''), scope: () => scope, accounts: () => accounts });
  return { asked, open: async () => { sessionStorage.setItem('pragoptics_acct_open_list', JSON.stringify({ 'environment:payments': true })); paymentsToggled({ closest: () => ({}) }); await wait(); }, leave: () => { scope = 'two'; } };
}

test('part for part as the owner’s own Payments page: the two balances, the active subscriptions, the mode, the subscriptions in force, recent charges, payouts', () => {
  const html = paymentsBodyHtml(view(), h);
  for (const words of ['$123.45', 'Available balance', '$5.00', 'Pending balance', 'Active subscriptions', 'TEST', 'Stripe mode', 'Subscriptions in force', 'sample_club_monthly', 'Recent charges', 'ann@example.test', 'https://pay.stripe.com/r', 'Payouts', '$90.00', 'read-only by design']) assert.ok(html.includes(words), words);
  assert.ok(html.indexOf('Subscriptions in force') < html.indexOf('Recent charges') && html.indexOf('Recent charges') < html.indexOf('Payouts<'), 'in his page’s own order');
  const part = paymentsBodyHtml(view({ payouts: null, balance: null, activeSubscriptions: undefined, subscriptionReport: undefined, notes: ['This key may not read the payouts.'] }), h);
  assert.ok(part.includes('This key may not read the payouts.')); assert.doesNotMatch(part, /Payouts<|Subscriptions in force/); assert.match(part, /ann@example\.test/, 'the parts that could be read are there');
  assert.doesNotMatch(paymentsBodyHtml(view({ notes: ['<img src=x onerror=alert(1)>'], payments: [{ id: 'c', createdAt: 'x', amountCents: 1, status: 'succeeded', email: '"><script>x</script>', receiptUrl: 'javascript:alert(1)' }] }), h), /<img src=x|<script>x|javascript:/);
});

test('no Stripe account connected: no card, and nothing is read. Connected, with no store at all: the card, and Stripe is read only once it stands open', async () => {
  const none = world(); await loadPayments(); assert.deepEqual([el.innerHTML, paymentsHtml(), none.asked], ['', '', []]);
  const w = world({ accounts: [{ id: 'c-1', name: 'Sample & Co', mode: 'test' }] }); await loadPayments();
  assert.match(el.innerHTML, /Payments/); assert.match(el.innerHTML, /Sample &amp; Co · test mode/); assert.deepEqual(w.asked, [], 'folded, it reads nothing');
  await w.open(); assert.deepEqual(w.asked, ['payments/overview?connectionId=c-1']); assert.match(el.innerHTML, /\$123\.45/); assert.match(el.innerHTML, /Subscriptions in force/);
  await w.open(); assert.equal(w.asked.length, 1, 'opened again, what it has is shown');
  assert.equal(paymentsAction('pay-refresh'), true); await wait(); assert.equal(w.asked.length, 2); assert.equal(paymentsAction('store-refresh'), false);
});

test('two accounts: a chooser, and the one chosen is the one read; a page that was left takes no late answer', async () => {
  const w = world({ accounts: [{ id: 'c-1', name: 'Sandbox', mode: 'test' }, { id: 'c-2', name: 'Shop', mode: 'live' }], answer: u => view({ mode: /c-2/.test(u) ? 'live' : 'test' }) }); await loadPayments(); await w.open();
  assert.match(el.innerHTML, /id="evPayPick"/); assert.match(el.innerHTML, /LIVE/);
  assert.equal(paymentsChange({ target: { id: 'evPayPick', value: 'c-1' } }), true); await wait(); assert.equal(w.asked.at(-1), 'payments/overview?connectionId=c-1'); assert.match(el.innerHTML, /TEST/); assert.match(el.innerHTML, /Sandbox · test mode/);
  assert.equal(paymentsChange({ target: { id: 'evStorePick', value: 'x' } }), false);
  let release; const held = new Promise(r => { release = r; }), late = world({ accounts: [{ id: 'c-1', name: 'Sandbox', mode: 'test' }], answer: () => held }); await loadPayments(); await late.open(); assert.equal(late.asked.length, 1);
  late.leave(); release(view()); await wait(); assert.doesNotMatch(el.innerHTML, /\$123\.45/, 'another team or lane is on the page by now');
});

// 2026-12-30: a shop that had begun on Stripe's sandbox took real money, and its card went on opening on the sandbox, which was connected first.
test('the account that takes real money is the one the card opens on, however late it was connected; each is named with its mode', async () => {
  const two = [{ id: 'c-1', name: 'stripe sandbox', mode: 'test' }, { id: 'c-2', name: 'Stripe', mode: 'live' }], w = world({ accounts: two, answer: u => view({ mode: /c-2/.test(u) ? 'live' : 'test' }) }); await loadPayments(); assert.match(el.innerHTML, /Stripe · live/); await w.open(); assert.equal(w.asked.length, 1); assert.match(w.asked[0], /c-2/);
  assert.match(el.innerHTML, /<option value="c-1">stripe sandbox · test mode<\/option>/); assert.match(el.innerHTML, /<option value="c-2" selected>Stripe · live<\/option>/);
  const tests = world({ accounts: [{ id: 'c-1', name: 'One', mode: 'test' }, { id: 'c-3', name: 'Two', mode: 'test' }] }); await loadPayments(); await tests.open(); assert.match(tests.asked[0], /c-1/, 'with no live account the first stands, as it did');
});

test('who may not see the money reads that; a Stripe that does not answer is said with its own words', async () => {
  const no = world({ accounts: [{ id: 'c-1', name: 'Sample', mode: 'live' }], answer: () => Object.assign(new Error('x'), { status: 403, data: { error: 'Forbidden' } }) }); await loadPayments(); await no.open();
  assert.match(el.innerHTML, /The owner or an admin sees the money/); assert.doesNotMatch(el.innerHTML, /Forbidden/);
  const key = world({ accounts: [{ id: 'c-1', name: 'Sample', mode: 'live' }], answer: () => Object.assign(new Error('x'), { status: 409, data: { code: 'STRIPE_KEY', error: 'Stripe does not accept this account’s key any more. Connect it again from Connected accounts.' } }) }); await loadPayments(); await key.open();
  assert.match(el.innerHTML, /Connect it again from Connected accounts/);
});

test('the charges of an environment open on the first eight and say how many there are; the owner’s own page keeps its whole list, and its subscriptions keep their frame', () => {
  const payments = Array.from({ length: 50 }, (_, i) => ({ id: 'ch_' + i, createdAt: '2025-09-14', email: 'a@example.test', amountCents: 2382, status: 'succeeded', refunded: false, receiptUrl: 'https://pay.example/' + i })), rows = html => (html.match(/https:\/\/pay\.example\//g) || []).length;
  const card = paymentsBodyHtml(view({ payments }), h); assert.match(card, /Show all 50/); assert.match(card, /The first 8 are shown/); assert.ok(rows(card) <= 16, 'eight rows, each drawn once as a row and at most once as a card'); assert.doesNotMatch(chargesHtml({ charges: payments, h }), /Show all/);
  const his = subscriptionReportHtml(report), theirs = subscriptionReportHtml(report, null, { plain: true });
  assert.ok(his.startsWith('<div class="adm-card"><h3 class="adm-card-h">Subscriptions in force</h3>'), 'his page as it was'); assert.ok(theirs.startsWith('<div><h4 class="ev-ship-h">Subscriptions in force</h4>')); assert.doesNotMatch(theirs, /adm-card"/); assert.equal(his.replace(/^<div class="adm-card"><h3 class="adm-card-h">/, '').replace('</h3>', ''), theirs.replace(/^<div><h4 class="ev-ship-h">/, '').replace('</h4>', ''), 'the same list inside');
});
