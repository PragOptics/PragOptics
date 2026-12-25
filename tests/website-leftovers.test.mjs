// The small things found while the account tables were rebuilt (PO-0192): a day read in the reader's own time, the next
// setup step never cut to dots, and a notice described without the day it was added to the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.TZ = 'America/Chicago';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('something done in the evening reads the evening it was done, and a term still ends on its own day', async () => {
  const { dayHere, dayWord } = await import('../src/ui/words.js');
  assert.equal(dayHere('2026-12-10T03:26:00Z'), 'December 9, 2026');
  assert.equal(dayWord('2027-02-18T00:00:00Z'), 'February 18, 2027');
  assert.equal(dayHere(''), ''); assert.equal(dayHere('not a date'), '');
});

test('a request, an approval and a proof are read with that day; a term and a period keep theirs', () => {
  assert.match(read('src/account/licensingRequests.js'), /dayHere\(r\.createdAt\)/);
  for (const f of ['agreementNotice', 'licensing', 'licensingCatalog', 'licensingExchange', 'licensingRequests', 'licensingTenant']) assert.doesNotMatch(read(`src/account/${f}.js`), /\bdayWord\b/, f);
  assert.match(read('src/account/licensingMoney.js'), /dayWord\(q\.periodEnd\)/);
  assert.match(read('src/account/account.js'), /dayWord\(l\.commitmentEndsAt\)/);
});

test('the next setup step stands on a line of its own and is never cut short', () => {
  const rule = read('css/views/account.css').match(/^\.su-next \{([^}]*)\}/m)[1];
  assert.match(rule, /flex: 1 1 100%/); assert.doesNotMatch(rule, /ellipsis|nowrap|hidden/);
  assert.match(read('css/views/account.css'), /\.su-cat \.su-line \{[^}]*flex-wrap: wrap/);
  assert.doesNotMatch(read('src/account/setup.js'), /su-sep/);
});

test('a notice is described without the day it was added', async () => {
  const { routingListHtml } = await import('../src/account/routingList.js');
  const html = routingListHtml({ events: [{ key: 'x', label: 'Launch interest', group: 'Commerce', detail: 'Someone asked, from the form on pragoptics.com (2026-11-15).' }], routes: {}, owner: true, sms: false, h: { checks: () => '', audiences: [], person: () => '' } });
  assert.match(html, /from the form on pragoptics\.com\./); assert.doesNotMatch(html, /2026-11-15/);
});

test('a tag in the account pages, the footer and the warranty page has small corners, never a pill', () => {
  for (const [file, tag] of [['css/views/account.css', '.su-num'], ['css/views/admin.css', '.adm-budget-state'], ['css/components/footer.css', '#footerEnv'], ['css/views/warranty.css', '.wr-code-chip']]) {
    const css = read(file), at = css.search(new RegExp(`^${tag.replace('.', '\\.')} ?\\{`, 'm')), rule = css.slice(at, css.indexOf('}', at));
    assert.ok(at >= 0, tag); assert.match(rule, /border-radius: ?[4-8]px/, `${file} ${tag}`);
  }
});

test('a revoked key says the day it stopped, and an active one has no such column', async () => {
  const { keysListHtml } = await import('../src/account/customerLists.js');
  const keys = [{ keyId: 'a', label: 'Shop', prefix: 'po_aa', status: 'ACTIVE', scopes: ['read'] }, { keyId: 'b', label: 'Old', prefix: 'po_bb', status: 'REVOKED', scopes: ['read'], revokedAt: '2026-12-10T03:26:00Z' }];
  const h = { fmtDate: v => new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) };
  const [active, revoked] = ['active', 'revoked'].map(filter => keysListHtml({ keys, filter, view: 'list', h }));
  assert.match(revoked, /<th[^>]*>Revoked<\/th>/); assert.match(revoked, /Dec 9, 2026/);
  assert.doesNotMatch(active, /<th[^>]*>Revoked<\/th>/);
});
