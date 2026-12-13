// FREE NOTICES ON PRAGOPTICS.COM (PO-0121; Cameron 2026-12-08 and 2026-12-12). The Mail card's Notices part for a Free
// owner with no mailer of their own (the switch, from PragOptics to them alone, today's share, what was held), and the
// platform owner's Notification desk card for the notice tenants (each tenant's age, share, stop, today, licenses, the two
// approvals, Check and the two approval pages). The words are pure (src/account/noticeWords.js); the wiring is read from
// the card and the desk.
//
//   node --test tests/free-notices.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { heldWords, noticesPartHtml, ageWords, noticeTenantColumns, noticeTenantActions } from '../src/account/noticeWords.js';

const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

test('the Mail card tells a Free owner with no mailer about notices, and shows nothing to anyone else', () => {
  const off = noticesPartHtml({ free: true, ownMailer: false, on: false, address: '', share: 20, today: 0, held: [] }, e);
  assert.match(off, /Notices by email/);
  assert.match(off, /only you/);
  assert.match(off, /never from your own domain/);
  assert.match(off, /data-action="mail-notices-on"[^>]*>Turn on</);
  const on = noticesPartHtml({ free: true, ownMailer: false, on: true, address: 'n-envf@notify.pragoptics.com', share: 20, today: 4, held: [{ subject: '<b>New review</b>', held: 'environment-day' }] }, e);
  assert.match(on, /n-envf@notify\.pragoptics\.com/);
  assert.match(on, /Today: 4 of 20/);
  assert.match(on, /data-action="mail-notices-off"[^>]*>Turn off</);
  assert.match(on, /&lt;b&gt;New review&lt;\/b&gt; \(today's 20 were already sent\)/, 'held in words, escaped');
  assert.equal(noticesPartHtml({ free: false, ownMailer: false, on: false }, e), '', 'a paid account: nothing');
  assert.equal(noticesPartHtml({ free: true, ownMailer: true, on: false }, e), '', 'its own mailer: nothing');
  assert.equal(noticesPartHtml(null, e), '');
  assert.equal(heldWords('tenant-day'), "PragOptics' notice mail reached its limit for today");
});

test("the desk's notice tenant list: age and share, today against the stop, licenses, both approvals, Check and the two approval pages", () => {
  const now = new Date('2026-12-13T06:00:00Z');
  assert.equal(ageWords('2026-12-03T06:00:00Z', now), '10 days old');
  assert.equal(ageWords(null, now), 'age not read yet');
  const t = { tenantId: '11111111-2222-3333-4444-555555555555', domain: 'notify.pragoptics.com', createdDateTime: '2026-12-03T06:00:00Z', share: 0.1, today: 12, stop: 900, fullLimit: 10000, licenses: 1, mailboxes: 3,
    graphConsentAt: '2026-12-12T00:00:00Z', runtimeConsentAt: '', domainVerified: true, ready: false, checkNote: 'The Exchange runtime is not approved in this tenant yet.',
    approvals: { graph: 'https://login.microsoftonline.com/g?a=1&b=2', runtime: 'https://login.microsoftonline.com/r' } };
  const text = noticeTenantColumns(e, now).map(c => `${c.head}: ${c.cell(t)}`).join(' | ');
  assert.match(text, /10 days old, 10% of its limit/);
  assert.match(text, /12 of 900 \(stops at 90% of 10000\)/);
  assert.match(text, /Graph app approved/);
  assert.match(text, /Exchange runtime not approved/);
  assert.match(text, /notify\.pragoptics\.com verified/);
  assert.match(text, /Not ready/);
  const acts = noticeTenantActions(e)(t);
  assert.match(acts, /data-nt-action="check" data-value="11111111-2222-3333-4444-555555555555"/);
  assert.match(acts, /href="https:\/\/login\.microsoftonline\.com\/g\?a=1&amp;b=2"[^>]*>Approve the Graph app</);
  assert.match(acts, />Approve the Exchange runtime</);
});

test('wired: the Mail card reads and turns the switch on live for the owner; the Notifications desk shows the tenants to the platform owner only', () => {
  const card = fs.readFileSync(new URL('../src/account/mailCard.js', import.meta.url), 'utf8');
  assert.match(card, /\$\{ENV_URL\}\/notices/, 'the card reads v1/environment/notices');
  assert.match(card, /'mail-notices-on'/);
  assert.match(card, /'mail-notices-off'/);
  assert.match(card, /noticesPartHtml\(/);
  const acct = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
  assert.match(acct, /if \(isOwner\(\)\) renderNoticeTenantsBlock\(/, 'only the platform owner gets the notice tenants card');
});
