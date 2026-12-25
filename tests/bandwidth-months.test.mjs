// The Bandwidth card's past months (Billing; 2026-12-24, PO-0044): one of the panel's lists, drawn and pressed through the card's
// own code on a small page (tests/small-page.mjs), over answers in the shape of GET v1/usage/bandwidth (backend
// auth/bandwidthView.js). Where a month stands comes from one answer; nothing on a row says more than the service does.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';
import { loadBandwidthCard, bandwidthAction } from '../src/account/bandwidth.js';
import { MONTHS_LIST, monthStanding, monthsListHtml } from '../src/account/customerLists.js';
import { rememberListView, listView } from '../src/account/recordList.js';

// the card's clock (the time left in the month) would keep this file running
globalThis.setInterval = () => 0; globalThis.clearInterval = () => {};
const page = smallPage('<header></header><main id="acctMain"><div id="acctBandwidthCard"></div></main>');
const GB = 1024 ** 3;
// a line under a value, a cell and a sentence are read apart, as they stand on the page
const words = el => { const read = n => (n.childNodes ? (['P', 'BUTTON', 'DIV', 'DT', 'DD', 'SPAN', 'H4'].includes(n.tagName) ? ` ${n.childNodes.map(read).join('')} ` : n.childNodes.map(read).join('')) : n.textContent); return page.words({ textContent: read(el) }); };

/** A month's row in the usage table as the service answers it: a charge only under one of the three words it bills with. */
const month = (m, served, allowance, more = {}) => {
  const counted = served - (more.resetAt || 0), billing = more.billing || '';
  return { month: m, bytes: served * GB, allowanceBytes: allowance * GB, overageBytes: Math.max(0, counted - allowance) * GB, chargedCents: ['invoice-item', 'invoice', 'carried'].includes(billing) ? more.cents || 0 : 0, billing, paused: !!more.paused };
};
const PAID = () => [
  month('2026-11', 12.4, 10, { billing: 'invoice-item', cents: 48 }), month('2026-10', 6.1, 10), month('2026-09', 14, 10, { billing: 'invoice', cents: 80 }),
  month('2026-08', 11, 10, { billing: 'carried', cents: 20 }), month('2026-07', 10.02, 10, { paused: true }), month('2026-06', 0.01, 10)
];
let answered, sent;
const answer = (history, more = {}) => ({
  ok: true, tier: 'user', month: '2026-12', usedBytes: 2 * GB, allowanceBytes: 10 * GB, percent: 20, level: '', paused: false, clearsAt: null, bySite: [], siteSplit: 'logs', forecast: { sites: [], build: null },
  reset: { kind: 'request', canAct: true, available: true, request: null }, payg: { available: true, on: false, capCents: 0, rateCents: 20, accruedCents: 0, canChange: true }, history, ...more
});
const FREE = { tier: 'free', allowanceBytes: GB, usedBytes: 0.5 * GB, payg: { available: false, on: false, capCents: 0, rateCents: 20, accruedCents: 0, canChange: false } };
const gbFmt = bytes => { const gb = Number(bytes || 0) / GB; return gb >= 100 ? `${Math.round(gb)} GB` : `${gb.toFixed(1)} GB`; };   // account.js
async function open(history, more) {
  answered = answer(history, more);
  await loadBandwidthCard({ apiFetch: async (url, how) => { if (how?.method === 'POST') { sent.push(JSON.parse(how.body)); answered = { ...answered, payg: { ...answered.payg, on: true, capCents: sent.at(-1).capCents } }; } return structuredClone(answered); }, friendlyError: ex => ex.message, meterRowHtml: () => '', gbFmt, cachedPing: () => ({ environment: {} }), pickedTeam: () => '' });
  await page.settle();
}
const list = () => page.one(`[data-list="${MONTHS_LIST}"].ev-labels`);
const heads = () => list().querySelectorAll('thead th').map(words);
const rows = () => list().querySelectorAll('tbody > tr:not(.ev-note-row)').map(tr => tr.querySelectorAll('td').map(words));
const pick = value => list().querySelector(`[data-list-action="view"][data-value="${value}"]`);

beforeEach(() => { sent = []; rememberListView(MONTHS_LIST, 'list'); });

test('where a closed month stands is one answer: its sites were paused, it went past, it stayed within, or it is still being counted', () => {
  const is = m => { const s = monthStanding(m); return [s.state, s.word, s.tone]; };
  assert.deepEqual(is(month('2026-11', 12, 10)), ['past', 'past allowance', 'is-pending']);
  assert.deepEqual(is(month('2026-11', 10.1, 10, { paused: true })), ['paused', 'sites paused', 'is-bad'], 'the pause is what an owner looks for');
  assert.deepEqual(is(month('2026-11', 9, 10)), ['within', 'within allowance', 'is-quiet']);
  // the first pass of a new month writes what the closed one is held against; before it there is nothing to compare with
  assert.deepEqual(is({ month: '2026-11', bytes: 3 * GB, allowanceBytes: 0, overageBytes: 0, chargedCents: 0, billing: '', paused: false }), ['open', 'being counted', 'is-quiet']);
});

test('the months are the panel’s list, newest first: each one’s standing, what was served against its allowance, what went past it, what was charged', async () => {
  await open(PAID());
  assert.deepEqual(heads(), ['Month', 'Status', 'Served', 'Charged']);
  assert.deepEqual(rows(), [
    ['November 2026', 'past allowance', '12.4 GB 2.4 GB past 10 GB', '$0.48 with the plan'],
    ['October 2026', 'within allowance', '6.1 GB of 10 GB', 'None'],
    ['September 2026', 'past allowance', '14.0 GB 4.0 GB past 10 GB', '$0.80 invoiced'],
    ['August 2026', 'past allowance', '11.0 GB 1.0 GB past 10 GB', '$0.20 on a later invoice'],
    ['July 2026', 'sites paused', '10.0 GB just past 10 GB', 'Not charged'],
    ['June 2026', 'within allowance', 'under 0.1 GB of 10 GB', 'None']
  ]);
  for (const cell of [...list().querySelectorAll('th'), ...list().querySelectorAll('td')].filter(c => /Served|Charged|GB|\$|None|Not/.test(words(c)))) assert.ok(cell.classList.contains('adm-num'), `${words(cell)}: a figure and its heading stand right`);
  assert.equal(list().querySelectorAll('.ev-actions-head').length, 0, 'nothing to press on a closed month');
  assert.deepEqual(list().querySelectorAll('[data-under]').map(words), [], 'a month that counted in full carries no line, however far past the allowance it went');
  assert.deepEqual(list().querySelectorAll('.ev-label-main').map(words).filter(w => w.startsWith('$')), ['$0.48', '$0.80', '$0.20'], 'what was charged stands out: the fourth column of a table is drawn quiet (css/views/admin.css)');
  assert.equal(words(page.one('#acctBandwidthCard')).split('On an annual plan, charges under $5.00 are carried').length, 2, 'said once, under the list');
});

test('past the allowance with nothing charged is said as that, not as nothing to charge', async () => {
  await open([month('2026-11', 12.4, 10), month('2026-10', 4, 10)]);
  assert.deepEqual(rows().map(r => r[3]), ['Not charged', 'None']);
  assert.ok(!words(page.one('#acctBandwidthCard')).includes('On an annual plan'), 'no month is carried');
});

test('Free has no Charged column, unless a month was charged before the move to Free', async () => {
  await open([month('2026-11', 1.01, 1, { paused: true }), month('2026-10', 0.4, 1)], FREE);
  assert.deepEqual(heads(), ['Month', 'Status', 'Served']); assert.deepEqual(rows()[0], ['November 2026', 'sites paused', '1.0 GB just past 1 GB']);
  await open([month('2026-11', 0.4, 1), month('2026-10', 14, 10, { billing: 'invoice', cents: 80 })], FREE);
  assert.deepEqual(rows().map(r => r[3]), ['None', '$0.80 invoiced']);
});

test('no closed month yet: one sentence, no table and no List or Cards', async () => {
  for (const none of [[], undefined, [null]]) {
    await open(none);
    assert.ok(words(page.one('#acctBandwidthCard')).includes('Past months No closed months yet. Each month appears here once it ends.'));
    assert.equal(page.all('table').length, 0); assert.equal(page.all('[data-list-action]').length, 0);
  }
});

test('a month whose count was reset says so under it, in the table and on its card; the figures alone would contradict each other', async () => {
  // served 1.4 GB, reset by PragOptics at 1 GB: 0.4 GB counted
  await open([month('2026-11', 1.4, 1, { resetAt: 1, paused: true }), month('2026-10', 1.04, 1, { resetAt: 0.5 }), month('2026-09', 0.9, 1, { resetAt: 0.5 }), month('2026-08', 14, 10, { resetAt: 2 })], FREE);
  const said = 'Part of this month has not counted against the allowance.';
  assert.deepEqual(rows()[0], ['November 2026', 'sites paused', '1.4 GB of 1 GB']);
  const under = () => list().querySelectorAll('[data-under]').map(words);
  assert.deepEqual(under(), [said, said], 'November and August; October reads 1.0 GB of 1 GB, and September is under its allowance: nothing on their rows to explain');
  assert.equal(list().querySelectorAll('tbody tr')[1].getAttribute('data-under'), 'uncounted');
  await page.press(pick('cards')); assert.deepEqual(under(), [said, said]); assert.ok(words(list().querySelector('.ev-label-card')).endsWith(said));
});

test('a month PragOptics reset says when, and how much of it stopped counting, whether or not it went past its allowance', async () => {
  const reset = (m, served, allowance, out, at) => ({ ...month(m, served, allowance, { resetAt: out }), resetBytes: out * GB, resetAt: at, waitingCents: 0 });
  await open([reset('2026-11', 14, 10, 2, '2026-11-14T18:00:00.000Z'), reset('2026-10', 4, 10, 1.5, '2026-10-20T18:00:00.000Z'), reset('2026-09', 4, 10, 0, '2026-09-02T18:00:00.000Z'), { ...month('2026-08', 4, 10), resetBytes: 0, resetAt: null, waitingCents: 0 }]);
  const said = ['PragOptics reset this month\'s count on November 14, 2026. The 2.0 GB served before that doesn\'t count against the allowance.', 'PragOptics reset this month\'s count on October 20, 2026. The 1.5 GB served before that doesn\'t count against the allowance.', 'PragOptics reset this month\'s count on September 2, 2026.'];
  assert.deepEqual(list().querySelectorAll('[data-under]').map(words), said);
  await page.press(pick('cards')); assert.deepEqual(list().querySelectorAll('[data-under]').map(words), said);
});
test('a charge that is not billed yet shows its amount and says so; a carried one says which invoice it goes on', async () => {
  const waits = { ...month('2026-11', 12.4, 10), resetBytes: 0, resetAt: null, waitingCents: 48 };
  await open([waits, month('2026-08', 11, 10, { billing: 'carried', cents: 20 }), month('2026-07', 12, 10)]);
  assert.deepEqual(rows().map(r => r[3]), ['$0.48 not charged yet', '$0.20 on a later invoice', 'Not charged']);
  assert.deepEqual(list().querySelectorAll('.ev-label-main').map(words).filter(w => w.startsWith('$')), ['$0.20'], 'only what was charged stands out');
  // moved to Free since: the month that waits keeps the column in view
  await open([waits, month('2026-10', 0.4, 1)], FREE); assert.deepEqual(rows().map(r => r[3]), ['$0.48 not charged yet', 'None']);
});
test('a month still being counted is never held against an allowance of nothing', async () => {
  await open([{ month: '2026-11', bytes: 3 * GB, allowanceBytes: 0, overageBytes: 0, chargedCents: 0, billing: '', paused: false }]);
  assert.deepEqual(rows(), [['November 2026', 'being counted', '3.0 GB', '—']]);
  assert.equal(list().querySelectorAll('[data-under]').length, 0);
});

test('Cards shows the same facts, is remembered, and leaves a half-typed cap as it is', async () => {
  await open(PAID()); page.type('#bwCap', '40');
  await page.press(pick('cards'));
  assert.equal(listView(MONTHS_LIST), 'cards'); assert.equal(list().querySelectorAll('table').length, 0);
  const cards = list().querySelectorAll('.ev-label-card'); assert.equal(cards.length, 6);
  assert.deepEqual([words(cards[0].querySelector('strong')), words(cards[0].querySelector('.acct-tag'))], ['November 2026', 'past allowance']);
  assert.deepEqual(cards[0].querySelectorAll('dl > div').map(words), ['Served 12.4 GB 2.4 GB past 10 GB', 'Charged $0.48 with the plan']);
  assert.equal(page.one('#bwCap').value, '40');
  // the card drawn again by another press keeps the choice
  const btn = page.one('[data-acct-action="bw-payg"]'); bandwidthAction(btn, 'bw-payg'); bandwidthAction(page.one('[data-acct-action="bw-payg"]'), 'bw-payg'); await page.settle();
  assert.deepEqual(sent, [{ on: true, capCents: 4000 }]); assert.equal(list().querySelectorAll('.ev-label-card').length, 6);
});

test('a press elsewhere on the card leaves the months where they were scrolled sideways', async () => {
  await open(PAID());
  const frame = () => list().querySelector('.adm-table-scroll'); frame().scrollLeft = 120;
  bandwidthAction(page.one('[data-acct-action="bw-payg"]'), 'bw-payg');   // no cap typed: the card says what is missing, and is drawn again
  await page.settle(); assert.equal(sent.length, 0); assert.equal(frame().scrollLeft, 120);
});

test('what the service sends is text: a month or a billing word this page does not know adds nothing of its own', () => {
  const html = monthsListHtml({ rows: [{ month: '<img src=x>', bytes: 12 * GB, allowanceBytes: 10 * GB, overageBytes: 2 * GB, chargedCents: 40, billing: '<b>new</b>', paused: false }], h: { month: String, size: gbFmt, of: gbFmt, cents: c => `$${(c / 100).toFixed(2)}` } });
  assert.doesNotMatch(html, /<img|<b>/); assert.match(html, /\$0\.40<\/span><\/td>/, 'the amount alone');
});
