// WHAT THE PLATFORM COSTS AND BRINGS, THE FIVE CARDS OF COST AND USAGE (2026-12-31, PO-0281; src/account/azureCostCard.js). Cameron: "IT
// NEEDS TO BE A LIVE FORCAST SO I CAN SEE THIS IN REAL TIME AND NEVER HAVE TO ASK FOR IT AGAIN"; "STOP WEAVING CURRENT COST INTO
// FORECAST COST". Pressed the way a person does (small-page.mjs), with answers in the server's own shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { smallPage } from './small-page.mjs';

smallPage('');
const { createAzureCostCard, profitHtml, currentHtml, forecastHtml, programsHtml, freeHtml, centsThatAddUp } = await import('../src/account/azureCostCard.js');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const statCard = (n, label, hint) => `<div class="adm-stat-card">${n} ${label} ${hint || ''}</div>`, evil = '<img src=x onerror=1>';

const PLANS = { user: { name: 'User plan', monthly: 7.5, annual: 81 }, partner: { name: 'Partner plan', monthly: 49, annual: 529.2 }, super: { name: 'Super plan', monthly: 350, annual: 3780 } };
const profit = (over = {}) => ({ ok: true, at: '2026-12-31T20:00:00Z', countedAt: '2026-12-31T19:55:00Z', billAt: '2026-12-31T18:00:00Z', complete: true, ratio: 1, freeCapUsd: 10, plans: PLANS, settings: { freePerPaying: null, partner: 0, super: 0, yearly: 0 },
  columns: [{ key: 'now', paying: 3, free: 3, cents: true, carries: 0 }, { key: '100', paying: 100, free: 100, cents: true, carries: 106 }, { key: '1000000', paying: 1000000, free: 1000000, cents: false, carries: 7151305 }],
  rows: [{ key: 'income-user', kind: 'income', name: 'User plan', values: [15, 750, 7500000] }, { key: 'income', kind: 'sum', name: 'Income', values: [15, 750, 7500000] }, { key: 'free', kind: 'cost', name: 'Free accounts, everything they use', values: [2.11, 52.64, 243953] }, { key: 'most', kind: 'result', name: 'Profit or loss, everyone uses everything', values: [-75.26, 2.95, 1596347] }], ...over });
const parts = (over = {}) => ({ ok: true, currency: 'USD', month: '2026-12', daysInMonth: 31, through: 3, whole: 2, hoursOfLast: 8, total: 10.005, fixed: 6.7, budgetUsd: 150, asOf: '2026-12-31T18:00:00Z',
  lastMonth: { month: '2026-11', total: 100.19, sameDays: 5, soFar: 8, days: 2 },
  parts: [{ key: 'front-door', name: 'Front Door', what: 'The way in.', kind: 'fixed', tone: 'fixed', total: 6.7, change: 0, days: [2.2, 2.2, 2.3] }, { key: 'server', name: 'Platform server, running time', what: 'Every request.', kind: 'use', tone: 'server', total: 3.305, change: 3, days: [1, 2, 0.305] }],
  free: [{ key: 'server-time', name: 'Server running time', unit: 'GB-seconds', free: 100000, used: 606529, over: '2026-12-08', cost: 13 }],
  forecast: { taxPercent: 6.6, months: [{ month: '2026-12', days: 31, usd: 125.28, tax: 8.27, bill: 133.55, billOn: '2027-01-08' }, { month: '2027-01', days: 31, usd: 97.2, tax: 6.42, bill: 103.62, billOn: '2027-02-08' }],
    parts: [{ key: 'front-door', name: 'Front Door', aDay: 1.1389, free: 0, basis: 'fixed', months: [35.19, 35.31] }, { key: 'server', name: 'Platform server, running time', aDay: 0.25, free: 2.6, basis: 'worked-out', why: 'Two timers start all background programs.', countedFrom: '2027-01-03', months: [12.65, 5.15] }] }, ...over });
const job = (key, over = {}) => ({ key, side: 'customers', name: `Program ${key}`, what: 'It does this.', whenOff: 'Then this stops.', clock: 'people', aDay: 288, every: 5, paces: [10, 15, 30, 60, 360, 1440], off: false, pace: 0, starts: 29, seconds: 4, failed: 0, usd: 0.0002, expected: { runs: 8928, usd: 0.06 }, last: null, ...over });
const jobs = (over = [{}, {}]) => ({ ok: true, month: '2026-12', next: { month: '2027-01', days: 31 }, countedFrom: '2026-12-31T14:43:00.000Z', timers: { starts: 35712, usd: 1.86 }, strikesADay: 1152, copies: 3, jobs: [job('stores', over[0]), job('vaults', { side: 'platform', every: undefined, at: ['04:40'], paces: [], ...over[1] })] });
const free = (over = {}) => ({ ok: true, month: '2026-12', ceilingCents: 1000, floorCents: 1000, percent: 10, incomeCents: 6400, usedCents: 250, pagesAndAiCents: 228, pages: 7000, calls: 12, apiCalls: 5000, apiCents: 17.1, storedGb: 1.07, storedCents: 4.9, trafficGb: 3.21, trafficCents: 0, countedAt: '2026-12-31T19:10:00Z', full: false, startsAgain: 'January 1', ...over });

test('the profit and loss: every size with its Free accounts, a loss marked as one, cents only where they count', () => {
  const html = profitHtml(profit(), { ui: { canSet: true } }), t = text(html);
  for (const w of ['Now: 3', '1,000,000', 'Free accounts 3 100 1,000,000', '-75.26', '2.95', '1,596,347', 'Free accounts it can carry before a loss 0 106 7,151,305', 'as they are now', 'every person at work in the Studio and FNM']) assert.ok(t.includes(w), w);
  assert.match(html, /class="is-minus">-75\.26/); assert.match(html, /class="is-plus">2\.95/); assert.match(html, /placeholder="as now: 1"/);
  assert.doesNotMatch(profitHtml(profit(), { ui: {} }), /<input/, 'an agent reads and changes nothing');
  assert.match(text(profitHtml(profit({ complete: false }), {})), /may be too low/); assert.match(text(profitHtml(profit(), { lane: 'dev' })), /the test accounts of Dev/);
  assert.doesNotMatch(profitHtml(profit({ rows: [{ key: 'x', kind: 'cost', name: evil, values: [1, 1, 1] }] }), {}), /<img/);
});

test('Current holds nothing of a forecast, and Forecast says that nothing of it is used or billed', () => {
  const now = text(currentHtml(parts(), { view: 'list', statCard })), next = text(forecastHtml(parts(), { view: 'list', statCard }));
  assert.doesNotMatch(now, /forecast|January|a day|with tax/i); assert.match(now, /What Azure has counted from December 1 to/); assert.match(now, /\$10\.0[01] Used so far in December/);
  assert.match(next, /nothing of it has been used or billed/); for (const w of ['$133.55 December, the whole bill with tax, comes around January 8', '$103.62 January, the whole bill with tax, comes around February 8', 'Tax, 6.6 percent $8.27 $6.42', 'The bill $133.55 $103.62', '$1.139', "Azure's own count replaces it from January 3 on", 'Azure gives $2.60 of it for nothing each month']) assert.ok(next.includes(w), w);
});

test('the parts of the bill add up to its sum to the cent, whatever the rounding', () => {
  assert.deepEqual(centsThatAddUp([3.335, 3.335, 3.335], 10.005), [3.34, 3.34, 3.33]); assert.deepEqual(centsThatAddUp([1, 2], 3), [1, 2]); assert.deepEqual(centsThatAddUp([], 0), []);
  for (const seed of [1, 2, 3]) { const v = Array.from({ length: 14 }, (_, i) => ((i * 7919 * seed) % 1000) / 333), s = v.reduce((a, b) => a + b, 0); assert.equal(Math.round(centsThatAddUp(v, s).reduce((a, b) => a + b, 0) * 100), Math.round(s * 100)); }
});

test('each program: whose work it is, how often, what it cost and its forecast apart; a failure and what stops without it in words', () => {
  const j = jobs([{ failed: 2, last: { at: '2026-12-31T18:00:00Z', ms: 10, error: evil } }, { off: true, expected: null, starts: 0 }]), html = programsHtml(j, { view: 'list', ui: { canSet: true }, clock: () => '10:40 PM' }), t = text(html);
  for (const w of ["Work for customers' environments 1", 'Work for the platform itself 1', '29 runs, 4 seconds', 'under $0.01', 'January, forecast', 'every day at 10:40 PM', 'not run yet', 'not known yet', '2 of its runs in December did not work', 'It is off. Then this stops.', 'Runs are counted since December 31']) assert.ok(t.includes(w), w);
  assert.doesNotMatch(html, /<img/); assert.doesNotMatch(programsHtml(j, { view: 'list', ui: {} }), /role="switch"|<select/, 'an agent reads and switches nothing');
});

test('the amount over all Free accounts, before it is reached and after', () => {
  const t = text(freeHtml(free(), { ui: { canSet: true } })); for (const w of ['have cost you $2.50 of the $10.00 they may cost', 'Scanned pages and AI calls 7,000 pages, 12 calls $2.28', 'API calls 5,000 $0.17', 'Stored data 1.07 GB $0.05', 'Website traffic 3.21 GB $0.00', 'The limit: $10.00 a month, or 10 percent of the month\'s income once that is more. Your income is $64.00 a month, 10 percent of it is $6.40, so the limit is $10.00.', 'At the limit all of this stops for Free accounts until January 1. They can still sign in and subscribe, and paid plans notice nothing.']) assert.ok(t.includes(w), `${w} | ${t}`);
  assert.match(text(freeHtml(free({ full: true }))), /The limit is reached\. All of this has stopped for Free accounts until January 1/); assert.match(text(freeHtml(free({ incomeCents: 750000, ceilingCents: 75000, countedAt: '' }))), /10 percent of it is \$750\.00, so the limit is \$750\.00\..*the first time is still to come/);
  assert.doesNotMatch(freeHtml(free()), /<input/);
});

/* ---------- on the page ---------- */
async function overview({ canSet = true, answers = {} } = {}) {
  const page = smallPage('<div id="desk"><div data-cost-place="profit"></div><div data-cost-place="current"></div><div data-cost-place="forecast"></div><div data-cost-place="programs"></div><div data-cost-place="free"></div></div>'), asked = [], state = { profit: profit(), parts: parts(), jobs: jobs(), free: free() }; let hold = null;
  const card = createAzureCostCard({ host: page.one('#desk'), statCard, canSet, clock: t => t, friendlyError: (e, word) => e.said || word, urls: { profit: '/profit', parts: '/parts', jobs: '/jobs', free: '/free' },
    apiFetch: async (url, o = {}) => { const what = /^\/(\w+)/.exec(url)[1], body = o.body ? JSON.parse(o.body) : null; asked.push([o.method || 'GET', url, body]); if (hold) await hold; const a = answers[`${o.method || 'GET'} ${what}`]; if (a instanceof Error) throw a; return a ? a(body, state) : state[what]; } });
  await card.load(); await page.settle();
  return { page, asked, state, slow() { let go; hold = new Promise(r => { go = r; }); return () => { hold = null; go(); }; } };
}
const cardOf = (page, key) => page.one(`[data-cost-card="${key}"]`);

test('the five cards read what is theirs; one that cannot be read says so and leaves the others standing', async () => {
  const { page, asked } = await overview(); assert.deepEqual(asked.map(a => a[1]).sort(), ['/free', '/jobs', '/parts', '/profit']);
  assert.deepEqual(page.all('[data-cost-card]').map(c => page.words(c.querySelector('h3'))), ['Profit and loss, live', 'Azure bill, current', 'Azure bill, forecast', 'Background programs', 'Free accounts']);
  const b = await overview({ answers: { 'GET profit': new Error('x'), 'GET jobs': new Error('x') } });
  assert.match(b.page.words(cardOf(b.page, 'profit')), /could not be read/); assert.match(b.page.words(cardOf(b.page, 'programs')), /could not be read/); assert.match(b.page.words(cardOf(b.page, 'current')), /Used so far/);
});

test('a number of his own is sent at once, the card says that it works, and the table stands after it; a refused one is said and changes nothing', async () => {
  const w = await overview({ answers: { 'POST profit': b => profit({ settings: { ...b, freePerPaying: Number(b.freePerPaying) }, ratio: Number(b.freePerPaying), rows: [{ key: 'most', kind: 'result', name: 'Profit or loss, everyone uses everything', values: [-75.26, -408.77, 9] }] }) } });
  const go = w.slow(); w.page.type('#admPlFree', '10'); w.page.send('change', w.page.one('#admPlFree')); await w.page.settle();
  assert.match(w.page.words(cardOf(w.page, 'profit')), /Working it out/); assert.equal(w.page.one('#admPlFree').disabled, true); go(); await w.page.settle();
  assert.deepEqual(w.asked.at(-1), ['POST', '/profit', { freePerPaying: '10', partner: '0', super: '0', yearly: '0' }]); assert.match(w.page.words(cardOf(w.page, 'profit')), /-408\.77/); assert.equal(w.page.one('#admPlFree').value, '10');
  const bad = await overview({ answers: { 'POST profit': Object.assign(new Error('x'), { said: 'Give the Free accounts as a number.' }) } });
  bad.page.type('#admPlFree', '-1'); bad.page.send('change', bad.page.one('#admPlFree')); await bad.page.settle();
  assert.match(bad.page.words(cardOf(bad.page, 'profit')), /Give the Free accounts as a number\./); assert.match(bad.page.words(cardOf(bad.page, 'profit')), /2\.95/);
});

test('turning a program off says first what stops, and only the second press does it; a failure leaves it running and says so', async () => {
  const w = await overview({ answers: { 'POST jobs': b => jobs([{ off: b.off, pace: b.pace }, {}]) } }), sw = '[data-cost-action="program"][data-key="stores"]';
  await w.page.press(sw); assert.equal(w.asked.filter(a => a[0] === 'POST').length, 0); assert.match(w.page.words(cardOf(w.page, 'programs')), /If you turn it off: Then this stops\./);
  await w.page.press('[data-cost-action="program-keep"]'); assert.doesNotMatch(w.page.words(cardOf(w.page, 'programs')), /If you turn it off/);
  await w.page.press(sw); const go = w.slow(); await w.page.press('[data-cost-action="program-off"]'); assert.equal(w.page.one(sw).getAttribute('aria-busy'), 'true'); assert.match(w.page.words(w.page.one(sw)), /Saving/); go(); await w.page.settle();
  assert.deepEqual(w.asked.at(-1), ['POST', '/jobs', { key: 'stores', off: true, pace: 0 }]); assert.equal(w.page.one(sw).getAttribute('aria-checked'), 'false'); assert.match(w.page.words(cardOf(w.page, 'programs')), /It is off since now\./);
  await w.page.press(sw); assert.deepEqual(w.asked.at(-1)[2], { key: 'stores', off: false, pace: 0 }, 'on again needs no question');
  await w.page.pick('[data-cost-pace="stores"]', '60'); assert.deepEqual(w.asked.at(-1)[2], { key: 'stores', off: false, pace: 60 });
  const f = await overview({ answers: { 'POST jobs': new Error('x') } }); await f.page.press(sw); await f.page.press('[data-cost-action="program-off"]');
  assert.match(f.page.words(cardOf(f.page, 'programs')), /That was not saved\. The program runs as before\./); assert.equal(f.page.one(sw).getAttribute('aria-checked'), 'true');
});

test('the amount for Free accounts: a number is saved and said, letters are not sent', async () => {
  const w = await overview({ answers: { 'POST free': b => free({ ceilingCents: b.ceilingUsd * 100 }) } });
  w.page.type('#admFreeAmount', '25'); await w.page.press('[data-cost-action="free-save"]'); assert.deepEqual(w.asked.at(-1), ['POST', '/free', { ceilingUsd: 25, percent: 10 }]); assert.match(w.page.words(cardOf(w.page, 'free')), /Saved\. The limit is \$25\.00 a month now\./);
  w.page.type('#admFreePercent', '15'); await w.page.press('[data-cost-action="free-save"]'); assert.equal(w.asked.at(-1)[2].percent, 15); const k = w.asked.length; w.page.type('#admFreePercent', '150'); await w.page.press('[data-cost-action="free-save"]'); assert.equal(w.asked.length, k); assert.match(w.page.words(cardOf(w.page, 'free')), /percentage as a number from 0 to 100/); w.page.type('#admFreePercent', '10');
  const n = w.asked.length; w.page.type('#admFreeAmount', 'lots', { letters: true }); await w.page.press('[data-cost-action="free-save"]'); assert.equal(w.asked.length, n); assert.match(w.page.words(cardOf(w.page, 'free')), /Give an amount in dollars/);
});

test('when all Free accounts are stopped he can let them go on: it asks once, shows that it works, and says what came back; a refusal changes nothing', async () => {
  const w = await overview({ answers: { 'POST free': () => free({ usedCents: 0, monthCents: 1002, full: false, resetAt: '2026-12-31T22:20:00Z', sites: { back: 2, left: 0 } }) } }), btn = '[data-cost-action="free-reset"]', words = () => w.page.words(cardOf(w.page, 'free'));
  await w.page.press(btn); assert.equal(w.asked.filter(a => a[0] === 'POST').length, 0, 'the first press only asks'); assert.match(words(), /Start the count again at \$0\.00\?/);
  const go = w.slow(); await w.page.press(btn); assert.match(words(), /Resetting…/); go(); await w.page.settle();
  assert.deepEqual(w.asked.at(-1), ['POST', '/free', { reset: true }]); assert.match(words(), /Reset\. Free accounts go on, up to \$10\.00 more this month\. 2 paused websites are back\./); assert.match(words(), /You reset it on December 31.*Since then they have cost \$0\.00, in the whole month \$10\.02\./);
  assert.match(text(freeHtml(free({ full: true }), { ui: { canSet: true } })), /Reset: let them go on/); assert.doesNotMatch(freeHtml(free({ full: true })), /free-reset/, 'an agent cannot');
  const f = await overview({ answers: { 'POST free': new Error('x') } }); await f.page.press(btn); await f.page.press(btn); assert.match(f.page.words(cardOf(f.page, 'free')), /It was not reset\. Everything stands as before\./);
});

test('Refresh asks Azure again; Azure saying no leaves the last bill standing with the reason', async () => {
  const w = await overview(); w.state.parts = parts({ stale: true, lastQueryError: { message: 'Azure rate-limited the cost query. Try again later.', providerStatus: 429 } });
  await w.page.press('[data-cost-action="refresh"]'); assert.ok(w.asked.some(a => a[1] === '/parts?refresh=1')); assert.match(w.page.words(cardOf(w.page, 'current')), /rate-limited.*429/); assert.match(w.page.words(cardOf(w.page, 'current')), /Used so far/);
});

test('the public code of the page holds no price and no measure of the platform', () => {
  const code = fs.readFileSync(new URL('../src/account/azureCostCard.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /0\.0000\d|2\.11|0\.0825|\b409\b|\b15\.4\b|2360/);
});
