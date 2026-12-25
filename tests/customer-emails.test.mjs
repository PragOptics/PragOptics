import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// SEND ANY CUSTOMER EMAIL TO YOURSELF (2026-12-24, PO-0137; Cameron: "test it in full. that way there were no issues or
// surprises", "i dont have the activity to hit all cases"). The card on the Notifications desk (src/account/customerEmails.js)
// and the team's own Test, which both say which mailer carried the email. What the server sends is tested in PragOpticsBE
// (tools/test/customer-email-samples.test.js).

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
const ce = await import('../src/account/customerEmails.js');
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const NEW = 'no-reply@mail.pragoptics.com';
const data = { to: 'you@example.test', gapMs: 5000, emails: [
  { key: 'welcome', group: 'Account', label: 'Welcome' }, { key: 'order-shipped', group: 'Orders', label: 'Shipped' },
  { key: 'locked', group: 'Account', label: 'Account locked' }, { key: 'x"><img src=x>', group: 'Orders', label: '<img src=x onerror=1>' }] };

test('the card has a button for each email under its kind, says who gets it, and escapes what the server sent', () => {
  const html = ce.customerEmailsHtml(data, esc);
  assert.equal((html.match(/data-ce-one="/g) || []).length, 4);
  assert.equal((html.match(/class="ce-group"/g) || []).length, 2, 'one group a kind, however the list is ordered');
  assert.match(html, /aria-label="Account">[\s\S]*Welcome[\s\S]*Account locked[\s\S]*aria-label="Orders">[\s\S]*Shipped/);
  assert.match(html, /sent to you, at <b>you@example\.test<\/b>, with made-up details\. Its subject says Test\. Nobody else gets it\./);
  assert.match(html, /data-ce-action="all"[\s\S]*Send all 4 to me/);
  assert.equal(html.includes('<img'), false);
});

test('a press says which mailer carried the email, or why it did not go', () => {
  const m = data.emails[1];
  assert.equal(ce.oneLine(m, { sent: true, from: NEW }), `Orders, Shipped: sent to you from ${NEW}.`);
  assert.equal(ce.oneLine(m, { sent: true, from: 'the old mailbox' }), 'Orders, Shipped: sent to you from the old mailbox.');
  assert.equal(ce.oneLine(m, { sent: false, reason: 'email is switched off on this lane' }), 'Orders, Shipped was not sent: email is switched off on this lane.');
});

test('an email that waits its turn in the platform\u2019s line is not called sent: on one press, over the list, on the team\u2019s Test, on a notice and on an invite', () => {
  const [a, b] = data.emails, ok = { sent: true, from: NEW }, waits = { sent: true, waiting: true };
  assert.equal(ce.oneLine(b, waits), 'Orders, Shipped waits its turn and goes to you by itself.');
  assert.equal(ce.allLine([{ mail: a, r: ok }, { mail: b, r: waits }], 2), `1 of 2 was sent to you from ${NEW}. 1 more email waits its turn and goes by itself.`);
  assert.equal(ce.allLine([{ mail: a, r: waits }, { mail: b, r: waits }], 2), '0 of 2 were sent to you. 2 more emails wait their turn and go by themselves.');
  assert.deepEqual([ce.wentWords({ mailed: 1 }), ce.wentWords({ mailed: 3, texted: 1, waiting: 2 }), ce.wentWords({ mailed: 1, waiting: 1, from: NEW })],
    ['1 email, 0 texts.', '1 email, 1 text. 2 more emails wait their turn and go by themselves.', `0 emails, 0 texts, from ${NEW}. 1 more email waits its turn and goes by itself.`]);
  const src = read('src/account/account.js'); assert.equal((src.match(/\$\{wentWords\(res/g) || []).length, 2, 'the Test and the notice');
  assert.match(read('src/account/team.js'), /r\.emailed === true \? \(r\.waiting \? 'The email waits its turn and goes by itself\.' : 'Emailed\.'\)/);
});

test('the whole list says how many went and from where, and names each one that did not go', () => {
  const [a, b, c] = data.emails, ok = { sent: true, from: NEW };
  assert.equal(ce.allLine([{ mail: a, r: ok }, { mail: b, r: ok }, { mail: c, r: ok }], 3), `All 3 were sent to you from ${NEW}.`);
  assert.equal(ce.allLine([{ mail: a, r: ok }, { mail: b, r: { sent: false, reason: 'it took too long' } }, { mail: c, r: { sent: true, from: 'the old mailbox' } }], 3),
    `2 of 3 were sent to you from ${NEW} and the old mailbox. Not sent: Orders, Shipped (it took too long).`);
  assert.equal(ce.allLine([{ mail: a, r: ok }], 3, true), `Stopped: 1 of 3 was sent to you from ${NEW}.`);
  assert.equal(ce.allLine([], 3, true), 'Stopped: 0 of 3 were sent to you.');
});

test('the list goes in order, one at a time, as far apart as the lane says, past one that did not go, and stops when told', async () => {
  let clock = 0, out = 0; const asked = [], waits = [];
  const send = async m => { assert.equal(++out, 1, 'never two at once'); clock += 1200; await null; asked.push(m.key); out--; return m.key === 'order-shipped' ? { sent: false, reason: 'no' } : { sent: true, from: NEW }; };
  const rest = async ms => { waits.push(ms); clock += ms; };
  const done = await ce.sendAll(data, { send, rest, going: () => true, now: () => clock });
  assert.deepEqual(asked, data.emails.map(m => m.key)); assert.equal(done.length, 4); assert.deepEqual(waits, [3800, 3800, 3800], 'the wait counts the time the send took, and there is none after the last');
  asked.length = 0; const some = await ce.sendAll(data, { send, rest, going: () => asked.length < 2, now: () => clock });
  assert.deepEqual(asked, ['welcome', 'order-shipped']); assert.equal(some.length, 2);
  const steps = []; await assert.rejects(ce.sendAll(data, { send: async m => { if (m.key === 'locked') throw Object.assign(new Error('Too many'), { status: 429 }); return { sent: true, from: NEW }; }, rest, going: () => true, step: l => steps.push(l.length), now: () => clock }), /Too many/);
  assert.deepEqual(steps, [1, 2], 'a refusal of every press ends it, and what went before is known');
});

test('the desk draws the card from its own read, and the team’s Test says which mailer carried it', () => {
  const src = read('src/account/account.js');
  assert.match(src, /import \{ renderCustomerEmails, wentWords \} from '\.\/customerEmails\.js';/);
  assert.match(src, /<div id="ntBody">[\s\S]{0,80}<div id="ceHost"><\/div>\s*<div id="agNoticeHost"><\/div>/);
  assert.match(src, /await refreshNotify\(\);\s*renderCustomerEmails\(document\.getElementById\('ceHost'\), \{ apiFetch, escapeHtml, friendlyError \}, ntState\.customerEmails\);/);
  assert.match(src, /say\(res\.sent \? \{ text: `Test sent: \$\{wentWords\(res\)\}` \}/);
  assert.match(read('docs/explain/notify-routing.md'), /\*\*Customer emails\*\*[\s\S]*waits its turn and goes by itself, sign-in codes first/);
  assert.match(read('docs/explain/broadcast.md'), /goes out at a steady pace, after every email that is one person's/);
  assert.match(read('docs/explain/needs-attention.md'), /only wait their turn are shown without an email/);
});
