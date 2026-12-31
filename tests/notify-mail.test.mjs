// NOTIFY AND PLATFORM MAIL ON PRAGOPTICS.COM (PO-0121, PO-0137, PO-0106; Cameron 2026-12-13, "THE WHOLE PLAN"). An owner's
// Mail card says which way their notices go (Notify for a Free account; carried over after subscribing until their own
// mailer has sent its test; their own mailer from then, with PragOptics kept as a backup for 30 days), where they come
// from, today against the day's share, what was held and a failed delivery, with no button. The operator's Tenants desk
// shows each environment's Notify. The platform owner's Overview shows each mail tenant's day against its stop and the
// mailbox the platform sent from before. The Licensing tab shows a domain's readiness for mail with Check, and a seat
// that waits for a domain. The words are pure (src/account/notifyWords.js); the wiring is read from the pages' own code.
//
//   node --test tests/notify-mail.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { heldWords, noticePartHtml, notifyLine, notifyCell, mailTenantsCardHtml, mailReadyHtml, seatWaitWords } from '../src/account/notifyWords.js';

const e = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const FREE = { free: true, ownMailer: false, mode: 'notify', address: '', share: 20, today: 0, held: [], bounced: false, backupUntil: '' };

test('the Mail card tells a Free owner where their notices come from, today and what was held, with no button; nothing to an account with its own mailer or none', () => {
  const before = noticePartHtml(FREE, e);
  assert.match(before, /Email from PragOptics/);
  assert.match(before, /only you/);
  assert.match(before, /never from your own domain/);
  assert.match(before, /The address they come from shows here once the first one is sent\./);
  assert.doesNotMatch(before, /<button|data-action|data-lic/, 'status only');
  const made = noticePartHtml({ ...FREE, address: 'no-reply@notify.pragoptics.com', today: 4, held: [{ subject: '<b>New review</b>', held: 'environment-day' }, { subject: 'Later', held: 'unconfirmed' }] }, e);
  assert.match(made, /They come from <code>no-reply@notify\.pragoptics\.com<\/code>\. Today: 4 of 20\./);
  assert.match(made, /Later \(Microsoft never confirmed it took it, so it was not sent a second time\); &lt;b&gt;New review&lt;\/b&gt; \(today's 20 were already sent\)/, 'held in words, newest first, escaped');
  assert.doesNotMatch(made, /<button|data-action|data-lic/);
  for (const n of [{ ...FREE, mode: 'own', free: false, ownMailer: true }, { ...FREE, mode: 'none', free: false }, null]) assert.equal(noticePartHtml(n, e), '');
  // a backend that does not say the mode yet (the route before this build): a Free account with no mailer reads as before
  assert.match(noticePartHtml({ free: true, ownMailer: false, address: '', share: 20, today: 0, held: [] }, e), /Email from PragOptics/);
  assert.equal(noticePartHtml({ free: false, ownMailer: false }, e), '');
});

test('the carry-over on the Mail card: PragOptics goes on until the owner\'s own mailer has sent its test; then their own mailer, with the day the backup ends', () => {
  const carry = noticePartHtml({ ...FREE, free: false, ownMailer: true, mode: 'carry', address: 'no-reply@notify.pragoptics.com', today: 2 }, e);
  assert.match(carry, /Email from PragOptics, until your mailer has sent its test/);
  assert.match(carry, /Send a test from your mailer below and your notices move to it/);
  assert.match(carry, /Today: 2 of 20\./);
  const backup = noticePartHtml({ ...FREE, free: false, ownMailer: true, mode: 'backup', address: 'no-reply@notify.pragoptics.com', backupUntil: '2027-01-19T08:00:00.000Z' }, e);
  assert.match(backup, /Your notices go from your own mailer now/);
  assert.match(backup, /until January 19, 2027/);
  assert.match(backup, /only for a notice your mailer could not send/);
  assert.doesNotMatch(carry + backup, /<button|data-action|data-lic/);
});

test('a failed delivery is said on the Mail card, and each reason an email was held has its own words', () => {
  const b = noticePartHtml({ ...FREE, address: 'no-reply@notify.pragoptics.com', bounced: true }, e);
  assert.match(b, /Your address did not take the last email from PragOptics/);
  assert.match(b, /tried again a week after/);
  assert.equal(heldWords('environment-day', 20), "today's 20 were already sent");
  assert.equal(heldWords('notify-day'), 'PragOptics had reached its sending limit', 'a Notify is counted over a sliding 24 hours, so no day is named');
  assert.equal(heldWords('subscribed'), 'your own mailer sends your notices now, so it was not sent from PragOptics');
  assert.equal(heldWords('unconfirmed'), 'Microsoft never confirmed it took it, so it was not sent a second time');
  assert.equal(heldWords('bounced'), 'your address did not take the email before it');
  assert.equal(heldWords('no-mailer'), 'there is no mailer');
  assert.equal(heldWords('something-new'), 'it was held');
});

test("the Tenants desk: an environment's Notify, today out of the share, what was held, a failed delivery; nothing for one Notify does not carry", () => {
  // the owner's own mailbox in their Notify: no-reply-<environment id> on the Notify's domain
  const BOX = 'no-reply-7c9e6679742540de944be07fc1f90ae7@notify.pragoptics.com';
  const t = { tier: 'free', notify: { address: BOX, notify: 1, mode: 'notify', today: 4, held: 2, share: 20, bouncedAt: '' } };
  assert.equal(notifyLine(t, e), `<span class="ev-label-sub" title="${BOX}">Notify 4 of 20 today, 2 held</span>`);
  assert.equal(notifyCell(t, e), `<code>${BOX}</code><br>Notify 4 of 20 today, 2 held`);
  assert.equal(notifyLine({ tier: 'free', notify: { address: '', notify: null, mode: 'notify', today: 0, held: 0, share: 20, bouncedAt: '' } }, e), '<span class="ev-label-sub">Notify: nothing sent yet</span>');
  assert.match(notifyLine({ tier: 'user', notify: { address: 'no-reply@notify2.pragoptics.com', notify: 2, mode: 'carry', today: 1, held: 0, share: 20, bouncedAt: '' } }, e), />Notify 2, carried over until its mailer is proven: 1 of 20 today</);
  assert.match(notifyLine({ tier: 'user', notify: { address: 'no-reply@notify.pragoptics.com', notify: 1, mode: 'backup', today: 0, held: 0, share: 20, bouncedAt: '' } }, e), />Notify kept as a backup</);
  assert.match(notifyLine({ ...t, notify: { ...t.notify, bouncedAt: '2026-12-20T07:30:00.000Z' } }, e), /2 held, address bounced</);
  assert.equal(notifyLine({ tier: 'user', notify: { address: '', notify: null, mode: 'none', today: 0, held: 0, share: 20, bouncedAt: '' } }, e), '');
  assert.equal(notifyLine({ tier: 'user', notify: { address: '', notify: null, mode: 'own', today: 0, held: 0, share: 20, bouncedAt: '' } }, e), '');
  assert.equal(notifyLine({ tier: 'free' }, e), '', 'a backend not deployed yet sends no notify: nothing');
  assert.equal(notifyCell({ tier: 'user', notify: { mode: 'own' } }, e), 'Its own mailer', 'a card never shows an empty fact');
  assert.equal(notifyCell({ tier: 'user', notify: { mode: 'none' } }, e), 'None');
  assert.equal(notifyCell({ tier: 'free' }, e), 'Not read yet');
});

test("the Overview's card: each mail tenant's last 24 hours against its stop, where it sends from and its state; the earlier mailbox; none yet says what happens until one is created", () => {
  const statCard = (n, label, hint, accent) => `[${n}|${label}|${hint}|${accent || ''}]`;
  // as GET v1/admin/mail-tenants answers: a Notify has no sender of its own and counts the Free owners' mailboxes it holds
  const html = mailTenantsCardHtml({ tenants: [
    { kind: 'notify', n: 1, name: 'Notify', domain: 'notify.pragoptics.com', sender: '', mailboxes: 212, ready: true, state: 'ready', last24: 12, stop: 900, fullLimit: 10000, share: 0.1 },
    { kind: 'platform', n: 1, name: 'Platform mail', domain: 'mail.pragoptics.com', sender: 'no-reply@mail.pragoptics.com', mailboxes: null, ready: false, state: 'waiting for your sign-in', last24: 0, stop: 900, fullLimit: 10000, share: 0.1 },
    { kind: 'notify', n: 2, name: 'Notify 2', domain: 'notify2.pragoptics.com', sender: '', mailboxes: 0, ready: true, state: 'ready', last24: null, stop: 9000, fullLimit: 10000, share: 1 }],
    old: { address: 'no-reply@pragoptics.com', lastUsedAt: '2026-12-20T14:05:00.000Z', retiredAt: '' } }, { statCard, e });
  assert.match(html, /<h3 class="adm-card-h">Notify and Platform mail<\/h3>/);
  assert.match(html, /each from the owner's own mailbox/);
  assert.match(html, /stops at 90% of Microsoft's limit for its age over any 24 hours/);
  assert.match(html, /\[12 of 900\|Notify: last 24 hours\|Sending from each Free owner's own mailbox on notify\.pragoptics\.com \(212 made\), at 10% of its 10,000 limit while it is new\.\|\]/);
  assert.match(html, /\[0 of 900\|Platform mail: last 24 hours\|Not sending yet: waiting for your sign-in\. no-reply@mail\.pragoptics\.com, at 10% of its 10,000 limit while it is new\.\|amber\]/);
  assert.match(html, /\[\?\|Notify 2: last 24 hours\|Sending from each Free owner's own mailbox on notify2\.pragoptics\.com \(0 made\), at its full limit of 10,000\.\|\]/);
  assert.doesNotMatch(html, /: today\|/, 'a tenant is counted over a sliding 24 hours, never named a day');
  assert.match(html, /no-reply@pragoptics\.com, the mailbox the platform sent from before, last sent on December 20, 2026 at 8:05 AM Central\./);
  const retired = mailTenantsCardHtml({ tenants: [], old: { address: 'no-reply@pragoptics.com', lastUsedAt: '2027-02-01T00:00:00.000Z', retiredAt: '2027-03-01T18:00:00.000Z' } }, { statCard, e });
  assert.match(retired, /The mailbox the platform sent from before, .*no-reply@pragoptics\.com.* in the Bridges Industrial tenant, was retired on March 1, 2027; the platform never sends from it/);
  const none = mailTenantsCardHtml({ tenants: [], old: { address: '<b>no-reply@pragoptics.com</b>', lastUsedAt: '', retiredAt: '' } }, { statCard, e });
  assert.match(none, /None yet\. Create Notify from its item in Needs attention when it appears/);
  assert.match(none, /the platform's own email goes from &lt;b&gt;no-reply@pragoptics\.com&lt;\/b&gt; as it always has/, 'what the server sent is escaped');
  assert.doesNotMatch(html + none, /border-radius:\s*999/);
});

test('where the DMARC reports arrive is said once the platform says so, and escaped', () => {
  const card = (reports) => mailTenantsCardHtml({ tenants: [{ kind: 'notify', n: 1, name: 'Notify', domain: 'notify.pragoptics.com', ready: true, reports: '' }, { kind: 'platform', n: 1, name: 'Platform mail', sender: 'x', ready: true, reports }], old: {} }, { statCard: () => '', e });
  assert.match(card('dmarc@mail.pragoptics.com'), /<p class="adm-note">DMARC reports arrive at dmarc@mail\.pragoptics\.com: each mail company's daily list of who sent email as pragoptics\.com, and whether it passed\.<\/p>/);
  assert.match(card('<b>'), /arrive at &lt;b&gt;:/);
  for (const none of ['', undefined]) assert.doesNotMatch(card(none), /DMARC reports/);
});

test('on dev the card is what dev itself sends from Platform mail: no Notify to create, no old mailbox, and a tenant Microsoft did not name says dev sends nothing', () => {
  const statCard = (v, l, h, tone) => `[${v}|${l}|${h}|${tone || ''}]`;
  const dev = mailTenantsCardHtml({ dev: true, tenants: [{ kind: 'platform', n: 1, name: 'Platform mail', sender: 'no-reply@mail.pragoptics.com', stop: 100, minute: 10, last24: 7, ready: true }], old: {} }, { statCard, e });
  assert.match(dev, /<h3 class="adm-card-h">Platform mail on dev<\/h3>/);
  assert.match(dev, /\[7 of 100\|Platform mail: last 24 hours\|Sending from no-reply@mail\.pragoptics\.com, up to 10 a minute\.\|\]/);
  assert.match(dev, /It has no Notify and no old mailbox behind it: an email that cannot go right away waits and goes by itself\./);
  assert.doesNotMatch(dev, /is an error/, 'an email that cannot go waits now');
  assert.doesNotMatch(dev, /Create|no-reply@pragoptics\.com|as it always has|None yet/);
  assert.match(mailTenantsCardHtml({ dev: true, tenants: [], old: {} }, { statCard, e }), /dev sends no email now/);
});

test("a tile of its own says how many platform emails wait, on live and on dev, also with no tenant to send from; one not read says so, and a server without the line has no tile", () => {
  const statCard = (v, l, h, tone) => `[${v}|${l}|${h}|${tone || ''}]`, at = '2026-12-24T23:02:00.000Z', since = 'December 24, 2026 at 5:02 PM Central';
  const one = [{ kind: 'platform', n: 1, name: 'Platform mail', sender: 'x', ready: true }];
  for (const dev of [false, true]) for (const tenants of [one, []]) {
    const card = (line) => mailTenantsCardHtml({ dev, tenants, old: {}, line }, { statCard, e });
    const has = (line, tile) => assert.ok(card(line).includes(`<div class="adm-stat-grid">${tenants.length ? '[' : tile}`) && card(line).includes(tile), `${tile}\n${card(line)}`);
    has({ waiting: 0, codes: 0, more: false, oldestAt: '' }, '[0|Platform email waiting|One that cannot go right away waits here and goes by itself, sign-in codes first.|]');
    has({ waiting: 1, codes: 0, oldestAt: at }, `[1|Platform email waiting|Since ${since}. It goes by itself.|amber]`);
    has({ waiting: 1, codes: 1, oldestAt: at }, `[1|Platform email waiting|A sign-in code, since ${since}. It goes by itself.|amber]`);
    has({ waiting: 1200, codes: 2, oldestAt: at }, `[1,200|Platform email waiting|2 are sign-in codes, which go first. The oldest since ${since}. They go by themselves.|amber]`);
    has({ waiting: 5000, codes: 1, more: true, oldestAt: at }, `[5,000 or more|Platform email waiting|1 is a sign-in code, which goes first. The oldest since ${since}. They go by themselves.|amber]`);
    has({ waiting: 3, codes: 0, oldestAt: at }, `[3|Platform email waiting|The oldest since ${since}. They go by themselves.|amber]`);
    has(null, '[?|Platform email waiting|Could not be read just now.|]');
    assert.doesNotMatch(card(undefined), /email waiting/);
  }
});

test('the Licensing tab: a domain that is not ready for mail says what it waits on and lists any record to add, each with Copy, and Check; a seat waiting for a domain says so', () => {
  const btn = (host) => `<button data-lic="tn-mail-ready" data-host="${host}">Check</button>`;
  const copy = (id) => `<button data-lic="tn-ready-copy" data-id="${id}">Copy</button>`;
  const waiting = mailReadyHtml('shades.com', { ready: false, at: null, why: 'Add the records below at your DNS host; this page checks again on its own, and Check checks now.', records: [
    { type: 'CNAME', name: 'selector1._domainkey.shades.com', target: 'selector1-shades-com._domainkey.x.n-v1.dkim.mail.microsoft' }, { type: 'TXT', name: '_dmarc.shades.com', value: 'v=DMARC1; p=none' }] }, { e, can: true, checkBtn: btn, copyBtn: copy });
  assert.match(waiting, /Add the records below at your DNS host/);
  assert.match(waiting, /CNAME<\/span> <code>selector1\._domainkey\.shades\.com<\/code>/);
  assert.match(waiting, /value="selector1-shades-com\._domainkey\.x\.n-v1\.dkim\.mail\.microsoft"/);
  assert.match(waiting, /value="v=DMARC1; p=none"/);
  assert.equal((waiting.match(/data-lic="tn-ready-copy"/g) || []).length, 2, 'each record has its own Copy');
  assert.match(waiting, /data-lic="tn-mail-ready" data-host="shades\.com"/);
  // someone who may not manage domains reads the words and gets no button
  assert.doesNotMatch(mailReadyHtml('shades.com', { ready: false, why: 'Microsoft has not seen the two DKIM records yet.', records: [] }, { e, can: false, checkBtn: btn, copyBtn: copy }), /data-lic="tn-mail-ready"/);
  // ready, or a backend that says nothing about readiness: nothing extra
  assert.equal(mailReadyHtml('shades.com', { ready: true, at: '2026-12-20T08:00:00.000Z', why: '', records: [] }, { e, can: true, checkBtn: btn, copyBtn: copy }), '');
  assert.equal(mailReadyHtml('shades.com', null, { e, can: true, checkBtn: btn, copyBtn: copy }), '');
  assert.equal(seatWaitWords(2), '2 seats wait for a domain of yours to be ready for mail (Your domains, above)');
  assert.equal(seatWaitWords(1), '1 seat waits for a domain of yours to be ready for mail (Your domains, above)');
  assert.equal(seatWaitWords(0), '');
});

test('wired: the Mail card, Cost and usage, the Tenants desk, the Licensing tab and the desk\'s return from Microsoft', () => {
  const card = read('../src/account/mailCard.js');
  assert.match(card, /\$\{ENV_URL\}\/notices/, 'the card reads v1/environment/notices');
  assert.match(card, /noticePartHtml\(/);
  assert.doesNotMatch(card, /mail-notices-on|mail-notices-off|turnNotices/, 'no switch');
  const acct = read('../src/account/account.js');
  assert.match(acct, /\/admin\/mail-tenants`/);
  assert.doesNotMatch(acct, /free-mailers|loadFreeMailers|admFreeMailersBlock/);
  assert.match(acct, /owner: isOwner\(\),[^\n]*\n[^\n]*\n[^\n]*tenants: loadMailTenants/, 'Cost and usage reads the mail tenants for the platform owner only (its part Email, cost-desk.test.mjs)');
  const team = read('../src/account/team.js');
  assert.match(team, /notifyLine\(t, e\)/);
  assert.match(team, /head: 'Notify', table: false/);
  const lic = read('../src/account/licensingTenant.js');
  assert.match(lic, /mailReadyHtml\(/);
  assert.match(lic, /\/mail\/ready`, 'POST'\)/, 'Check posts to the readiness route');
  assert.match(lic, /a === 'tn-mail-ready'/);
  assert.match(lic, /domain: \['is-pending', 'Waiting for your domain to be ready for mail'\]/, 'the My mailbox card names the wait');
  assert.match(lic, /mine\.plannedWait/);
  assert.match(lic, /seatWaitWords\(/);
  const boot = read('../src/runtime/bootstrap.js');
  assert.match(boot, /approval === "mail" \|\| approval === "exchange"/, 'the two new returns from Microsoft are kept for the desk');
  const desk = read('../src/account/needsAttentionDesk.js');
  assert.match(desk, /r\.kind === 'mail'/);
  assert.match(desk, /r\.kind === 'exchange'/);
  assert.equal(fs.existsSync(new URL('../src/account/freeMailWords.js', import.meta.url)), false);
});

test('the licensing page says it as it is: no mailbox on the onmicrosoft.com name, and a domain is made ready for mail first', () => {
  const page = read('../docs/explain/licensing.md');
  assert.doesNotMatch(page, /No domain is needed/);
  assert.doesNotMatch(page, /each mailbox starts on your tenant's name/);
  assert.match(page, /A mailbox is made only on a domain of yours that is ready for mail/);
  assert.match(page, /never on your tenant's onmicrosoft\.com name/);
  assert.match(page, /DKIM/);
  assert.match(page, /DMARC/);
});
