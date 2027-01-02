// COST AND USAGE, ONE SECTION (2026-12-31, PO-0281; src/account/costDesk.js). Cameron: "i dont want the live table where it is, i
// want cost and usage all in one section, you have shit scattered across the front end in the overview page." Pressed the way a
// person does (small-page.mjs), with answers in the server's own shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { smallPage } from './small-page.mjs';

smallPage('');
const { renderCostDesk, costFigure } = await import('../src/account/costDesk.js');
const statCard = (n, label, hint) => `<div class="adm-stat-card">${n} ${label} ${hint || ''}</div>`;
const PLANS = { user: { name: 'User plan' }, partner: { name: 'Partner plan' }, super: { name: 'Super plan' } };
const profitCase = (key, name, v) => ({ key, name, even: 20, rows: [{ key: 'income', kind: 'sum', name: 'Income', values: [64] }, { key: 'left', kind: 'result', name: 'Profit or loss', values: [v] }] });
const profit = (worst = -86.71, normal = -53.1) => ({ ok: true, at: '2027-01-01T19:15:00Z', billAt: '2027-01-01T18:00:00Z', complete: true, grace: 1.1, normal: { month: '2026-12' }, plans: PLANS, settings: {}, columns: [{ key: 'now', paying: 3, cents: true }], cases: [profitCase('worst', 'Worst case', worst), profitCase('normal', 'Normal case', normal), profitCase('best', 'Best case', -48.27)] });
const parts = (over = {}) => ({ ok: true, month: '2026-12', daysInMonth: 31, through: 1, whole: 1, hoursOfLast: 0, total: 123.11, fixed: 85.7, budgetUsd: 150, asOf: '2026-12-31T18:00:00Z', lastMonth: { month: '2026-11', total: 100.19, sameDays: 5, soFar: 8, days: 2 },
  parts: [{ key: 'front-door', name: 'Front Door', what: 'The way in.', kind: 'fixed', tone: 'fixed', total: 123.11, change: 0, days: [123.11] }], free: [],
  forecast: { taxPercent: 6.6, months: [{ month: '2026-12', days: 31, usd: 125.28, tax: 8.27, bill: 133.55, billOn: '2027-01-08' }, { month: '2027-01', days: 31, usd: 97.2, tax: 6.42, bill: 103.62, billOn: '2027-02-08' }], parts: [{ key: 'front-door', name: 'Front Door', aDay: 1.1, free: 0, basis: 'fixed', months: [35, 35] }] }, ...over });
const jobs = (over = {}) => ({ ok: true, month: '2026-12', next: { month: '2027-01', days: 31 }, countedFrom: '', timers: { starts: 1, usd: 1 }, strikesADay: 1152, copies: 3, jobs: [{ key: 'a', side: 'customers', name: 'A', what: 'x', whenOff: 'y', paces: [], every: 5, off: false, pace: 0, starts: 1, seconds: 1, failed: 0, usd: 0, last: null, expected: null, ...over }, { key: 'b', side: 'platform', name: 'B', what: 'x', whenOff: 'y', paces: [], every: 5, off: true, pace: 0, starts: 0, seconds: 0, failed: 0, usd: 0, last: null, expected: null }] });
const free = { ok: true, month: '2026-12', ceilingCents: 1000, usedCents: 52, pages: 1, calls: 1, trafficGb: 1, full: false, startsAgain: 'January 1' };
const calls = { ok: true, month: '2026-12', meteredUsers: 6, totals: { apiCalls: 29924 }, nearBaseCap: 0, top: [] };
const alert = { alert: { enabled: true, amountUsd: 150, thresholds: [100, 50, 80], firedBands: [50, 80] } };
const ai = { month: '2026-12', money: { costCents: 2.11, revenueCents: 4.22, marginCents: 2.11 }, cap: {} };

test('each figure says what it is, of which month, and what it is measured against; current and forecast never share one', () => {
  assert.deepEqual(costFigure('profit', profit()), { value: '-$86.71', sub: 'a month now in the worst case; -$53.10 in the normal case', warn: true });
  assert.deepEqual(costFigure('azure', parts()), { value: '$123.11', sub: 'so far in December, before tax; 82 percent of your $150', warn: false });
  assert.deepEqual(costFigure('azure', parts({ total: 151 })).warn, true); assert.equal(costFigure('azure', parts({ total: 20 })).sub, 'so far in December, before tax');
  assert.deepEqual(costFigure('alert', alert), { value: '$150', sub: 'emailed you at 80 percent; next at 100 percent', warn: false }); assert.equal(costFigure('alert', { alert: { ...alert.alert, firedBands: [] } }).sub, 'emails you at 50, 80, 100 percent'); assert.deepEqual(costFigure('alert', { alert: { ...alert.alert, firedBands: [50, 80, 100] } }), { value: '$150', sub: 'emailed you at 100 percent; that was the last level', warn: true }); assert.deepEqual(costFigure('alert', { alert: { ...alert.alert, enabled: false } }), { value: '$150', sub: 'alerts are off', warn: true });
  assert.deepEqual(costFigure('forecast', parts()), { value: '$133.55', sub: "December's bill with tax, around January 8" });
  assert.deepEqual(costFigure('programs', jobs()), { value: '1 of 2 on', sub: 'none failed in December', warn: false }); assert.deepEqual(costFigure('programs', jobs({ failed: 2 })), { value: '1 of 2 on', sub: '1 failed at least once in December', warn: true });
  assert.deepEqual(costFigure('calls', calls), { value: '29,924', sub: 'in December; no account near its limit', warn: false });
  assert.equal(costFigure('calls', { ...calls, nearBaseCap: 1 }).sub, 'in December; 1 account near its limit'); assert.equal(costFigure('calls', { ...calls, nearBaseCap: 2 }).sub, 'in December; 2 accounts near their limit');
  assert.deepEqual(costFigure('free', free), { value: '$0.52', sub: 'in December, of the $10.00 you allow', warn: false });
  assert.deepEqual(costFigure('free', { ...free, full: true, usedCents: 1000 }), { value: '$10.00', sub: 'the limit of $10.00 is reached: all are stopped until January 1', warn: true }); assert.equal(costFigure('free', { ...free, resetAt: '2026-12-31T22:00:00Z' }).sub, 'since your reset, of the $10.00 you allow');
  assert.deepEqual(costFigure('ai', ai), { value: '$0.02', sub: 'cost in December; $0.04 charged', warn: false });
  assert.deepEqual(costFigure('email', { amazon: 33, microsoft: 2 }), { value: '35', sub: 'in the last 24 hours: 33 Amazon, 2 Microsoft' });
  assert.equal(costFigure('email', { amazon: 33, microsoft: null }).sub, 'in the last 24 hours: 33 Amazon; Microsoft not read'); assert.equal(costFigure('email', { amazon: null, microsoft: null }), null);
  for (const key of ['profit', 'azure', 'forecast', 'programs', 'calls', 'free', 'ai', 'email']) assert.equal(costFigure(key, null), null, 'what was not read is never a zero');
});

async function section({ owner = true, start = '', bill = parts(), fail = {} } = {}) {
  const page = smallPage('<main id="acctMain"></main>'), opened = [], asked = [], put = (id, text) => { page.one(`#${id}`).innerHTML = `<div class="adm-card">${text}</div>`; };
  const read = (name, d, id, text) => async () => { asked.push(name); if (fail[name]) { if (id) put(id, 'not read'); return null; } if (id) put(id, text); return d; };
  await renderCostDesk(page.one('#acctMain'), { statCard, clock: t => t, friendlyError: (e, w) => w, canSet: owner, owner, lane: 'live', start, onPart: p => opened.push(p), urls: { profit: '/profit', parts: '/parts', jobs: '/jobs', free: '/free' },
    apiFetch: async url => { asked.push(url); if (fail[url]) throw new Error('x'); return { '/profit': profit(), '/parts': bill, '/jobs': jobs(), '/free': free }[url]; },
    alert: read('alert', alert, 'admCostAlertBlock', 'Email me when spend reaches'), calls: read('calls', calls, 'admUsageBlock', 'Top consumers'), ai: read('ai', ai, 'admAiBody', 'Who uses it'), tenants: read('tenants', { tenants: [{ last24: 2 }, { last24: 0 }] }, 'admMailTenantsBlock', 'Notify and Platform mail'),
    amazon: async on => { asked.push('amazon'); put('admAmazonMailBlock', 'Amazon'); on(fail.amazon ? null : { sent24: 33 }); } });
  await page.settle();
  const seen = () => page.all('[data-cu-panel]').filter(p => !p.hidden).map(p => p.dataset.cuPanel), tile = key => page.words(page.one(`[data-cu-part="${key}"]`));
  return { page, opened, asked, seen, tile };
}

test('the section opens on the live profit and loss, with every figure at the top, and each thing is read once', async () => {
  const w = await section(); assert.deepEqual(w.seen(), ['profit']); assert.match(w.page.words(w.page.one('[data-cu-panel="profit"]')), /Profit and loss, live.*-86\.71/);
  assert.deepEqual(w.page.all('[data-cu-part]').map(t => t.dataset.cuPart), ['profit', 'azure', 'alert', 'forecast', 'programs', 'calls', 'free', 'ai', 'email']);
  assert.match(w.tile('alert'), /Cost alert \$150 emailed you at 80 percent/); assert.match(w.tile('azure'), /Azure bill, current \$123\.11/); assert.match(w.tile('forecast'), /Azure bill, forecast \$133\.55/); assert.match(w.tile('calls'), /API calls 29,924/); assert.match(w.tile('ai'), /AI \$0\.02/); assert.match(w.tile('email'), /Email 35 .*33 Amazon, 2 Microsoft/);
  assert.deepEqual([...w.asked].sort(), ['/free', '/jobs', '/parts', '/profit', 'ai', 'alert', 'amazon', 'calls', 'tenants']);
});

test('a press on a figure opens its part alone and tells the address; the arrow keys go along them', async () => {
  const w = await section(), words = key => w.page.words(w.page.one(`[data-cu-panel="${key}"]`));
  for (const [key, has] of [['azure', /Azure bill, current.*Used so far in December/], ['alert', /Email me when spend reaches/], ['forecast', /Azure bill, forecast.*nothing of it has been used or billed/], ['programs', /Background programs/], ['calls', /Top consumers/], ['free', /Free accounts/], ['ai', /Who uses it/], ['email', /Notify and Platform mail.*Amazon/]]) {
    await w.page.press(`[data-cu-part="${key}"]`); assert.deepEqual(w.seen(), [key]); assert.match(words(key), has);
    assert.deepEqual(w.page.all('[data-cu-part]').filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.dataset.cuPart), [key]);
  }
  assert.deepEqual(w.opened, ['azure', 'alert', 'forecast', 'programs', 'calls', 'free', 'ai', 'email']);
  assert.doesNotMatch(words('azure'), /forecast/i, 'no word of a forecast among what is counted');
  w.page.send('keydown', w.page.one('[data-cu-part="email"]'), { key: 'ArrowRight' }); assert.deepEqual(w.seen(), ['profit']); w.page.send('keydown', w.page.one('[data-cu-part="profit"]'), { key: 'ArrowLeft' }); assert.deepEqual(w.seen(), ['email']);
});

test('a link names the part it opens; one that is no part opens the first', async () => {
  assert.deepEqual((await section({ start: 'ai' })).seen(), ['ai']); assert.deepEqual((await section({ start: 'nothing' })).seen(), ['profit']);
});

test('what could not be read says so on its figure, and the others stand', async () => {
  const w = await section({ fail: { '/profit': true, calls: true, amazon: true }, bill: { ok: false, message: 'Azure has not said it yet.' } });
  for (const key of ['profit', 'azure', 'forecast', 'calls']) assert.match(w.tile(key), /\? could not be read just now/, key);
  assert.match(w.tile('free'), /\$0\.52/); assert.match(w.tile('email'), /2 in the last 24 hours: 2 Microsoft; Amazon not read/);
});

test('an agent reads the section without Email, which is the platform owner\'s', async () => {
  const w = await section({ owner: false }); assert.equal(w.page.all('[data-cu-part="email"]').length, 0); assert.ok(!w.asked.includes('amazon') && !w.asked.includes('tenants')); assert.equal(w.page.all('input').length, 0);
});

test('the Overview shows the platform as a whole: the cost figures, what waits and the accounts, each a button that opens its page; a closed account is no user', async () => {
  const { renderOverviewFigures, accountFigure } = await import('../src/account/overviewDesk.js'), page = smallPage('<div id="h"></div>'), asked = [];
  const users = { users: [{ status: 'ACTIVE', tier: 'user' }, { status: 'ACTIVE', tier: 'partner' }, { status: 'ACTIVE', tier: 'free' }, { status: 'CLOSED', tier: 'free' }, { status: 'closed', tier: 'user' }] }, A = { '/admin/profit-loss': profit(), '/admin/costs/parts': parts(), '/admin/costs/alert': alert, '/admin/jobs': jobs(), '/admin/free-plan': free, '/admin/usage/overview': calls, '/admin/ai/usage': ai, '/admin/mail-tenants': { tenants: [{ last24: 2 }] }, '/admin/amazon-mail': { amazon: { sent24: 33 } }, '/admin/needs-attention': { items: [{}, {}] }, '/admin/support': { reports: [] }, '/admin/anomalies': { reports: [{}] }, '/admin/builds': { builds: [{ status: 'pending' }, { status: 'draft', ready: true }, { status: 'published' }] }, '/admin/orders': { orders: [] }, '/admin/users': users, '/admin/tenants': { tenants: [{}, {}] } };
  let kept = null; await renderOverviewFigures(page.one('#h'), { base: '', owner: true, codesUrl: '/codes', interest: async () => 2, onUsers: d => { kept = d; }, apiFetch: async u => { const p = u.split('?')[0]; asked.push(p); if (p === '/codes') return { codes: u.includes('AVAILABLE') ? [{}, {}, {}] : [{}] }; if (p === '/admin/anomalies') throw new Error('x'); return A[p]; } }); await page.settle();
  const t = k => page.words(page.one(`[data-ov="${k}"]`)); assert.match(t('users'), /Users 3 2 paying, 1 Free/); assert.equal(kept, users); assert.match(t('cost-profit'), /-\$86\.71/); assert.match(t('cost-azure'), /\$123\.11/); assert.match(t('cost-email'), /35/); assert.match(t('attention'), /2 items are open/); assert.match(t('support'), /0 no request is open/); assert.match(t('reports'), /\? could not be read just now/); assert.match(t('builds'), /1 waits for your review/); assert.match(t('codes'), /3 free to use, 1 claimed/); assert.match(t('interest'), /2 waiting for a product/); assert.match(t('tenants'), /2 customer environments/);
  const all = page.all('[data-ov]'); assert.equal(all.length, 18); assert.match(t('cost-alert'), /\$150/); assert.ok(all.every(b => b.tagName === 'BUTTON' && b.dataset.acctSection)); assert.deepEqual(all.slice(0, 9).map(b => `${b.dataset.acctSection}:${b.dataset.acctCard}`), ['profit', 'azure', 'alert', 'forecast', 'programs', 'calls', 'free', 'ai', 'email'].map(k => `costs:${k}`)); assert.equal(accountFigure('users', {}), null);
});

test('the section Cost and usage stands under the Overview in the menu, and the old AI desk leads there', () => {
  const s = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), body = name => s.slice(s.indexOf(`function ${name}(`), s.indexOf('\n}\n', s.indexOf(`function ${name}(`)));
  assert.match(body('renderOverview'), /renderOverviewFigures/); assert.match(body('renderOverview'), /admIntegrationsResult/); assert.match(body('renderOverview'), /admArrivalsBlock/);
  assert.match(s, /id: 'overview',\s+label: 'Overview' \},\n\s+\{ id: 'costs',\s+label: 'Cost and usage' \}/); assert.doesNotMatch(s.slice(s.indexOf('const INTERNAL_SECTIONS = ['), s.indexOf('];', s.indexOf('const INTERNAL_SECTIONS = ['))), /aidesk/);
  assert.match(s, /const MOVED_SECTIONS = \{ aidesk: \{ section: 'costs', card: 'ai' \} \};/); for (const f of ['showSection', 'presetAccountSection']) assert.match(body(f).split('\n').slice(0, 3).join('\n'), /id = movedTo\(id\);/, f);
});
