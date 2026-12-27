// THE AI DESK of the platform's owner (src/account/adminAiDesk.js; made over 2026-12-26, PO-0215, Cameron: "that has no logo or icon, and the whole page is shit"):
// what came in, what it cost, what stays, the monthly stop, who uses it, what a model costs. Every figure is the service's; one that could not be read is said.
//
//   node --test tests/admin-ai-desk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aiMoney, aiMoneyShort, adminAiDeskHtml, AI_DESK_TITLE } from '../src/account/adminAiDesk.js';
const helpers = { statCard: (value, label, hint) => `<article>${value}|${label}|${hint}</article>`, tierPill: tier => tier, platformLane: 'dev' };
const data = { ok: true, platform: 'dev', scope: 'customer-ai-passthrough', month: '2026-11', provider: { configured: true, name: 'Fixture', defaultLane: 'fast' }, cap: { capCents: 5000, percent: 7.4, totalCalls: 27, totalCents: 371.2 }, usage: { platformCalls: 27, trialCalls: 5, trialEstimatedCostCents: 22.4, ownCalls: 24, ownComplete: true }, money: { revenueCents: 697.6, costCents: 371.2, marginCents: 326.4, markupPercent: 100, grossMarginPercent: 46.79, outstandingCents: 997.8342, outstandingOwners: 2, outstandingComplete: true }, pricing: { markupPercent: 100, example: { inputTokens: 2000, outputTokens: 500 }, lanes: [{ lane: 'fast', model: 'fixture-1', inputUsdPerMillion: 3, outputUsdPerMillion: 15, estimatedCostCents: 1.35, estimatedChargeCents: 2.7 }] }, rows: [{ userId: 'u1', email: 'ann@example.test', tier: 'user', usedCents: 402.2, costCents: 201.1, marginCents: 201.1, balanceCents: 1890.4, calls: 21, ownCalls: 24, ownCostCents: 1 }, { userId: 'u2', email: 'bo@example.test', tier: 'free', usedCents: 201.1, costCents: 100, marginCents: 101, balanceCents: 0, calls: 6, ownCalls: 0 }] };
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('in the order the owner asks: what came in, what it cost, what stays, the stop, who uses it, the models, and at the end how it is counted', () => {
  const html = adminAiDeskHtml(data, helpers), t = text(html); assert.match(t, /Dev platform November 2026 so far/); assert.match(html, /\$6\.98\|Charged to customers/); assert.match(html, /\$3\.71\|Cost at Fixture\|Estimated; \$0\.22 of it free trials/); assert.match(html, /\$3\.26\|Stays with PragOptics\|47% of what was charged/); assert.match(html, /\$9\.98\|Credit customers hold\|In 2 accounts/);
  const at = ['Charged to customers', 'Monthly stop', 'Who uses it', 'Models and prices', 'How this is counted'].map(x => t.indexOf(x)); assert.deepEqual(at, [...at].sort((a, b) => a - b)); assert.ok(at.every(x => x >= 0)); assert.match(t, /\$3\.71 of \$50\.00 used/); assert.match(t, /27 answers through PragOptics \(5 free trials\)/); assert.match(html, /<details[^>]*>\s*<summary>How this is counted/); assert.match(html, /width:100%[\s\S]*width:50%/, 'a share is told by the most');
  assert.match(t, /provider's price plus 100%/); assert.match(t, /\$0\.0135/); assert.match(t, /\$0\.0270/); assert.equal(AI_DESK_TITLE, 'AI desk');
});
test('an amount reads in cents and keeps its whole figure as a tip; one that was not read is never a zero', () => {
  assert.equal(aiMoney(1.1161), '$0.011161'); assert.equal(aiMoney(0), '$0.00'); assert.equal(aiMoney(null), 'Unavailable'); assert.deepEqual([697.6, 0.45, 0, 1.1, null, 'x'].map(aiMoneyShort), ['$6.98', '$0.0045', '$0.00', '$0.01', 'Unavailable', 'Unavailable']); assert.match(adminAiDeskHtml(data, helpers), /title="\$3\.712"/);
  const html = adminAiDeskHtml({ ...data, money: { ...data.money, outstandingCents: null, outstandingComplete: false, overdrawnCents: 250, overdrawnOwners: 1 }, cap: { ...data.cap, capCents: 0, totalsAvailable: false } }, helpers), t = text(html); assert.match(html, /Unavailable\|Credit customers hold\|Not every balance could be read/); assert.match(t, /not confirmed/); assert.match(t, /is not counted as zero/); assert.match(t, /Overdrawn: \$2\.50 in 1/); assert.match(t, /No stop is set/);
});
test('an older service stays readable, a list that is not whole says so, nobody is said when nobody used it, and no name is markup', () => {
  const html = adminAiDeskHtml({ month: '2026-11', provider: { configured: true, lanes: [{ lane: 'fast', model: '<script>bad</script>', exchangeCents: 0.03 }] }, money: { marginPercent: 100 }, rows: [], truncated: true }, helpers); assert.match(text(html), /does not yet say what customers hold/); assert.match(text(html), /the list is not complete/); assert.match(text(html), /Nobody has used it this month/); assert.doesNotMatch(html, /<script>/);
});
test('every entry of the account rail has its icon, the desks too', () => {
  const s = readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8'), icons = s.slice(s.indexOf('const ICONS = {'), s.indexOf('\n};', s.indexOf('const ICONS = {'))), ids = name => [...s.slice(s.indexOf(`const ${name} = [`), s.indexOf('];', s.indexOf(`const ${name} = [`))).matchAll(/id: '(\w+)'/g)].map(m => m[1]); const all = [...ids('ACCOUNT_SECTIONS'), ...ids('INTERNAL_SECTIONS')]; assert.ok(all.length > 20); assert.deepEqual(all.filter(id => !new RegExp(`^\\s+${id}:`, 'm').test(icons)), []); assert.match(s, /adm-sec-title">\$\{AI_DESK_TITLE\}/);
});
