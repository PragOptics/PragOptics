// FREE MAIL ON PRAGOPTICS.COM (PO-0121; Cameron 2026-12-13, the locked path forward). A Free owner's Mail card says where their
// automations' email comes from (a PragOptics address made the first time something needs to email them), today against the
// day's share and what was held, with no button; the operator's Tenants desk shows each Free environment's mailbox, today out
// of the share and what was held; the platform owner's Overview shows each Free mailer's day against its stop. The switch,
// the Notifications card and its type-a-tenant form are gone. The words are pure (src/account/freeMailWords.js); the wiring is
// read from the card, the Overview and the desk.
//
//   node --test tests/free-mail.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { heldWords, freeMailPartHtml, freeMailLine, freeMailCell, freeMailersCardHtml } from '../src/account/freeMailWords.js';

const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('the Mail card tells a Free owner where their email comes from, today and what was held, with no button; nothing to anyone else', () => {
  const before = freeMailPartHtml({ free: true, ownMailer: false, address: '', share: 20, today: 0, held: [] }, e);
  assert.match(before, /Email from PragOptics/);
  assert.match(before, /only you/);
  assert.match(before, /never from your own domain/);
  assert.match(before, /made the first time something needs to email you/);
  assert.doesNotMatch(before, /<button|data-action/, 'no switch');
  const made = freeMailPartHtml({ free: true, ownMailer: false, address: 'n-envf@free1.pragoptics.com', share: 20, today: 4, held: [{ subject: '<b>New review</b>', held: 'environment-day' }, { subject: 'Later', held: 'subscribed' }] }, e);
  assert.match(made, /It comes from <code>n-envf@free1\.pragoptics\.com<\/code>\. Today: 4 of 20\./);
  assert.match(made, /Later \(your account subscribed, so it was not sent from PragOptics\); &lt;b&gt;New review&lt;\/b&gt; \(today's 20 were already sent\)/, 'held in words, newest first, escaped');
  assert.doesNotMatch(made, /<button|data-action/);
  assert.equal(freeMailPartHtml({ free: false, ownMailer: false }, e), '', 'a paid account: nothing');
  assert.equal(freeMailPartHtml({ free: true, ownMailer: true }, e), '', 'its own mailer: nothing');
  assert.equal(freeMailPartHtml(null, e), '');
  assert.equal(heldWords('free-mailer-day'), "PragOptics' Free mail reached its limit for today");
  assert.equal(heldWords('no-free-mailer'), 'no PragOptics mailbox was available');
});

test("the Tenants desk: a Free environment's mailbox, today out of the share and what was held; a paid one shows nothing", () => {
  const t = { tier: 'free', freeMail: { address: 'n-envf@free1.pragoptics.com', freeMailer: 1, today: 4, held: 2, share: 20 } };
  assert.equal(freeMailLine(t, e), '<span class="ev-label-sub" title="n-envf@free1.pragoptics.com">Free mail 4 of 20 today, 2 held</span>');
  assert.equal(freeMailCell(t, e), '<code>n-envf@free1.pragoptics.com</code><br>Free mail 4 of 20 today, 2 held');
  assert.equal(freeMailLine({ tier: 'free', freeMail: { address: '', today: 0, held: 0, share: 20 } }, e), '<span class="ev-label-sub">Free mail: no mailbox yet</span>');
  assert.equal(freeMailLine({ tier: 'user', freeMail: { address: '', today: 0, held: 0, share: 20 } }, e), '', 'a paid environment without a Free mailbox: nothing');
  assert.equal(freeMailLine({ tier: 'free' }, e), '', 'a backend not deployed yet sends no freeMail: nothing');
  assert.equal(freeMailCell({ tier: 'user', freeMail: { address: '' } }, e), 'Not on the Free plan', 'a card never shows an empty fact');
  assert.equal(freeMailCell({ tier: 'free' }, e), 'Not read yet');
});

test("the Overview's Free mailers card: each one's day against its stop, its state and ramp; none yet says where to create the first", () => {
  const statCard = (n, label, hint, accent) => `[${n}|${label}|${hint}|${accent || ''}]`;
  const html = freeMailersCardHtml({ freeMailers: [
    { n: 1, domain: 'free1.pragoptics.com', ready: true, state: 'ready', today: 12, stop: 900, fullLimit: 10000, share: 0.1, mailboxes: 3 },
    { n: 2, domain: 'free2.pragoptics.com', ready: false, state: 'waiting for your approval of the Graph app', today: 0, stop: 900, fullLimit: 10000, share: 0.1, mailboxes: 0 }] }, { statCard });
  assert.match(html, /\[12 of 900\|Free mailer 1: today\|Ready\. free1\.pragoptics\.com, 3 owner mailboxes, 10% of its 10,000 limit while it is new\.\|\]/);
  assert.match(html, /\[0 of 900\|Free mailer 2: today\|waiting for your approval of the Graph app\. free2\.pragoptics\.com, 0 owner mailboxes, 10% of its 10,000 limit while it is new\.\|amber\]/);
  assert.match(freeMailersCardHtml({ freeMailers: [] }, { statCard }), /None yet\. Create the first from its item in Needs attention/);
});

test('wired: the Mail card reads the status with no switch; the Overview reads the Free mailers for the platform owner only; the Tenants desk shows Free mail; the Notifications card is gone', () => {
  const card = read('../src/account/mailCard.js');
  assert.match(card, /\$\{ENV_URL\}\/notices/, 'the card reads v1/environment/notices');
  assert.match(card, /freeMailPartHtml\(/);
  assert.doesNotMatch(card, /mail-notices-on|mail-notices-off|turnNotices|method: 'POST', body: X\.body\(\{ on \}\)/, 'no switch');
  const acct = read('../src/account/account.js');
  assert.doesNotMatch(acct, /renderNoticeTenantsBlock|noticeTenantsDesk|ntTenantsHost/, 'the Notifications card is gone');
  assert.match(acct, /\/admin\/free-mailers`/);
  assert.match(acct, /if \(isOwner\(\)\) loadFreeMailers\(\)/, 'the Overview reads the Free mailers for the platform owner only');
  assert.equal(fs.existsSync(new URL('../src/account/noticeTenantsDesk.js', import.meta.url)), false);
  const team = read('../src/account/team.js');
  assert.match(team, /freeMailLine\(t, e\)/);
  assert.match(team, /head: 'Free mail', table: false/);
});
