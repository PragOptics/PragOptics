// Amazon on the platform owner's Overview (PO-0186; Cameron, 2026-12-25: "the overview that i would have to go to amazon for, from
// my own platform admin"), drawn and pressed through its own code (src/account/amazonMail.js) on a small page. The answers have
// the shape of the backend's GET v1/admin/amazon-mail (auth/platformAmazon.js view).

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smallPage } from './small-page.mjs';
import { amazonCardHtml, loadAmazonMail, standing } from '../src/account/amazonMail.js';
import { rememberListView } from '../src/account/recordList.js';

const page = smallPage('<header></header><main><div id="host"></div></main>');
const statCard = (n, label, hint, tone) => `[${n}|${label}|${hint}|${tone || ''}]`;
const BOX = { production: false, sendingOn: true, status: 'HEALTHY', day: 200, second: 1, sent24: 0, review: '', suppresses: [] };
const YES = { ...BOX, production: true, day: 50000, second: 14, sent24: 1204, review: 'GRANTED' };
const FIGURES = { readAt: '2026-12-29T21:00:00.000Z', days: [{ day: '2026-12-29', sent: 900, bounced: 3, reported: 0, refused: 0 }, { day: '2026-12-28', sent: 1100, bounced: 5, reported: 1, refused: 2 }], sent: 2000, bounced: 8, reported: 1, refused: 2, bouncedRate: 0.004, reportedRate: 0.0005 };
const GONE = { address: 'gone@example.com', reason: 'bounced', at: '2026-12-29T20:05:00.000Z', words: 'smtp; 550 5.1.1 no such person', why: 'Their mail service says it cannot deliver to this address.' };
const ANGRY = { address: 'angry@example.com', reason: 'reported', at: '2026-12-28T15:00:00.000Z', words: '', why: "They reported one of the platform's emails as spam." };
const view = (step, more = {}) => ({ step, on: false, onAt: '', can: false, dev: false, account: BOX, domain: { verified: true }, sent24: (more.account || BOX).sent24, figures: { ...FIGURES, days: [], sent: 0, bounced: 0, reported: 0, refused: 0, bouncedRate: 0, reportedRate: 0 },
  lines: { bounced: 0.02, reported: 0.001 }, fewest: 200, arrived: null, later: [], stopped: [], stoppedMore: false, stoppedUnread: false, readAt: '2026-12-29T21:05:00.000Z', readNote: '', downWhy: '', ...more });
const ON = (more = {}) => view('on', { on: true, can: true, onAt: '2026-12-29T21:10:00.000Z', account: YES, figures: FIGURES, stopped: [GONE, ANGRY], ...more });
const words = el => { const read = n => (n.childNodes ? ` ${n.childNodes.map(read).join('')} ` : n.textContent); return read(el).replace(/\s+/g, ' ').trim(); };

let answers, sent;
const host = () => page.one('#host');
async function open(first) {
  page.one('main').innerHTML = '<div id="host"></div>';
  answers = [first]; sent = [];
  await loadAmazonMail(host(), { url: '/admin/amazon-mail', statCard, friendlyError: (e, f) => e.message || f, apiFetch: async (url, how) => { sent.push([url, how?.method || 'GET', how?.body ? JSON.parse(how.body) : null]); const a = answers.shift(); if (a instanceof Error) throw a; return a?.found ? a : { amazon: a }; } });
  await page.settle();
}
const btn = (action) => host().querySelector(`[data-amz-action="${action}"]`), said = () => host().querySelector('[data-amz-said]');
beforeEach(() => { rememberListView('amazon-stopped', 'list'); rememberListView('amazon-days', 'list'); });

test('where it stands, one step at a time, always ending with which way the email goes now', () => {
  const s = (step, more) => standing(view(step, more));
  assert.equal(s('ask'), "Amazon has verified mail.pragoptics.com. What is left is its form in your Amazon account, Request production access. Until Amazon says yes, it sends 200 emails a day, and only to addresses confirmed with it. The platform's email goes through Microsoft.");
  assert.equal(s('asked'), "Amazon has your request for production access and says it answers within four days. Until Amazon says yes, it sends 200 emails a day, and only to addresses confirmed with it. The platform's email goes through Microsoft.");
  assert.equal(s('ready', { account: YES, can: true }), "Amazon has said yes: it takes 50,000 emails a day and 14 a second. The platform's email goes through Microsoft until you press Send through Amazon.");
  assert.equal(standing(ON()), "The platform's email has gone through Amazon since December 29, 2026 at 3:10 PM Central. What Amazon cannot take goes through Microsoft.");
  assert.equal(standing(ON({ step: 'down', downWhy: 'Amazon did not answer' })), "Amazon did not take an email just now (Amazon did not answer), so the platform's email goes through Microsoft. Amazon is tried again within a minute.");
  assert.match(s('domain'), /has not found the DNS lines of mail\.pragoptics\.com yet\. The five lines are on your Domains page, under pragoptics\.com\. The platform's email goes through Microsoft\.$/);
  assert.match(standing(ON({ step: 'domain' })), /^Amazon no longer finds .* Until they are back, the platform's email goes through Microsoft\.$/);
  assert.match(s('denied'), /said no .* under Support\. The platform's email goes through Microsoft\.$/);
  assert.match(s('stopped'), /^Amazon has stopped your account from sending\. .* The platform's email goes through Microsoft\.$/);
  assert.match(s('unread', { account: null, readNote: 'Amazon did not answer' }), /^What Amazon says could not be read yet: Amazon did not answer\. The platform's email goes through Microsoft\.$/);
  assert.match(standing(ON({ account: { ...YES, status: 'PROBATION' } })), /under review: it still sends/);
  assert.match(standing(view('ask', { dev: true, on: true })), /Dev's email goes through Amazon where these limits let it, and through Microsoft where they do not\.$/);
});

test("the figures stand against Amazon's own lines, and turn amber at half of either; what could not be read is a question mark, never a zero", () => {
  const card = (a) => amazonCardHtml(a, { statCard });
  const on = card(ON());
  assert.ok(on.includes("[1,204 of 50,000|Sent in the last 24 hours|Amazon's limit for a day. It takes 14 a second.|]"));
  assert.ok(on.includes('[0.4%|Bounced, last two weeks|8 of 2,000. Amazon wants this under 2%.|]'));
  assert.ok(on.includes('[0.05%|Reported as spam, last two weeks|1 of 2,000. Amazon wants this under 0.1%.|amber]'));
  assert.ok(on.includes('[2|Addresses not emailed|Each bounced or reported an email as spam. Only a sign-in code they ask for still goes to them.|]'));
  assert.ok(card(ON({ figures: { ...FIGURES, bouncedRate: 0.01 } })).includes('[1%|Bounced, last two weeks|8 of 2,000. Amazon wants this under 2%.|amber]'));
  assert.ok(card(ON({ figures: { ...FIGURES, sent: 20, bouncedRate: 0.05 } })).includes('[5%|Bounced, last two weeks|8 of 20. Amazon wants this under 2%.|]'), 'a handful of emails says nothing');
  assert.ok(card(ON({ account: { ...YES, sent24: 35000 }, sent24: 35000 })).includes("[35,000 of 50,000|Sent in the last 24 hours|Amazon's limit for a day. It takes 14 a second.|amber]"));
  assert.ok(card(ON({ account: { ...YES, day: -1 } })).includes('[1,204|Sent in the last 24 hours|Amazon sets no limit for a day. It takes 14 a second.|]'));
  const unread = card(ON({ figures: null, stoppedUnread: true, stopped: [] }));
  for (const label of ['Bounced, last two weeks', 'Reported as spam, last two weeks', 'Addresses not emailed']) assert.ok(unread.includes(`[?|${label}|Could not be read just now.|]`), label);
  assert.ok(card(ON({ stoppedMore: true })).includes('[2 or more|Addresses not emailed|'));
  const box = card(view('ask'));
  assert.ok(box.includes('[0%|Bounced, last two weeks|Nothing has gone out yet. Amazon wants this under 2%.|]'));
  assert.ok(box.includes('Amazon names the ones that bounce or report spam once it has said yes to your request.'));
  assert.doesNotMatch(box, /data-amz-action|data-list-host/, 'nothing to switch before Amazon can carry an email, and no empty lists');
  assert.match(box, /<a class="btn btn-sm btn-lead" href="https:\/\/us-east-2\.console\.aws\.amazon\.com\/[^"]+" target="_blank" rel="noopener">/);
  assert.doesNotMatch(on, /console\.aws/, 'nothing to fetch at Amazon while it works');
  const mean = card(ON({ stopped: [{ ...GONE, address: '<img src=x>@example.com', words: '<script>', why: '<b>' }], step: 'down', downWhy: '<i>' }));
  assert.doesNotMatch(mean, /<img|<script>|<b>|<i>/);
  assert.match(card(ON({ readNote: 'Amazon did not answer' })), /Amazon did not answer just now \(Amazon did not answer\)\. This is what it said on December 29, 2026 at 3:05 PM Central\./);
});

test('who is not emailed any more, newest first with the reason, and the two weeks by day, on the panel’s own lists', async () => {
  await open(ON());
  const rows = name => host().querySelector(`[data-list-host="${name}"]`).querySelectorAll('tbody > tr:not(.ev-note-row)').map(tr => tr.querySelectorAll('td').map(words).slice(0, 5));
  assert.deepEqual(rows('amazon-stopped').map(r => r.slice(0, 3)), [['gone@example.com', GONE.why, 'December 29, 2026 at 2:05 PM Central'], ['angry@example.com', ANGRY.why, 'December 28, 2026 at 9:00 AM Central']]);
  assert.match(words(host()), /Their mail service said: smtp; 550 5\.1\.1 no such person/);
  assert.deepEqual(rows('amazon-days'), [['December 29', '900', '3', '0', '0'], ['December 28', '1,100', '5', '1', '2']]);
  assert.ok(host().innerHTML.indexOf('amazon-stopped') < host().innerHTML.indexOf('amazon-days'), 'what does not arrive comes first');
});

test('the switch asks once more, sends one request, and says what it did; back again the same way', async () => {
  await open(view('ready', { can: true, account: YES }));
  page.press(btn('on')); await page.settle();
  assert.equal(sent.length, 1, 'the first press only asks');
  assert.match(words(btn('on')), /Send it all through Amazon\?/);
  answers = [ON()];
  page.press(btn('on')); await page.settle();
  assert.deepEqual(sent[1], ['/admin/amazon-mail', 'POST', { action: 'on' }]);
  assert.equal(words(said()), 'Switched. Within a minute, every email of the platform goes through Amazon.');
  assert.equal(btn('on'), null);
  answers = [view('ready', { can: true, account: YES })];
  page.press(btn('off')); page.press(btn('off')); await page.settle();
  assert.deepEqual(sent[2][2], { action: 'off' });
  assert.equal(words(said()), 'Switched back. Within a minute, every email of the platform goes through Microsoft.');
});

test("on dev the switch speaks of dev's own email, never of the platform's", async () => {
  await open(view('ready', { can: true, dev: true, account: YES }));
  answers = [ON({ dev: true })]; page.press(btn('on')); page.press(btn('on')); await page.settle();
  assert.equal(words(said()), "Switched. Within a minute, all of dev's email goes through Amazon.");
  answers = [view('ready', { can: true, dev: true, account: YES })]; page.press(btn('off')); page.press(btn('off')); await page.settle();
  assert.equal(words(said()), "Switched back. Within a minute, all of dev's email goes through Microsoft.");
  assert.doesNotMatch(words(host()), /every email of the platform/);
});

test('what went out a minute ago is not called nothing: Amazon counts bounces and reports some minutes later', () => {
  const none = { ...FIGURES, days: [], sent: 0, bounced: 0, reported: 0, refused: 0, bouncedRate: 0, reportedRate: 0 };
  assert.ok(amazonCardHtml(ON({ figures: none, sent24: 3 }), { statCard }).includes('[0%|Bounced, last two weeks|Amazon has not counted the latest ones yet. It wants this under 2%.|]'));
  assert.ok(amazonCardHtml(ON({ figures: none, sent24: 0 }), { statCard }).includes('[0%|Bounced, last two weeks|Nothing has gone out yet. Amazon wants this under 2%.|]'));
});

test('Email it again sends that address, the row goes, and it is said; a refusal is said in the server’s words and the button is ready again', async () => {
  await open(ON());
  answers = [Object.assign(new Error('Amazon did not take that just now. Nothing was changed; try again in a minute.'), { status: 502 })];
  page.press(btn('again')); page.press(btn('again')); await page.settle();
  assert.deepEqual(sent[1][2], { action: 'again', address: 'gone@example.com' });
  assert.equal(words(said()), 'Amazon did not take that just now. Nothing was changed; try again in a minute.');
  assert.ok(said().classList.contains('acct-error') && !said().hidden && !btn('again').disabled);
  answers = [ON({ stopped: [ANGRY] })];
  page.press(btn('again')); page.press(btn('again')); await page.settle();
  assert.equal(words(said()), 'gone@example.com is emailed again from now on.');
  assert.doesNotMatch(host().querySelector('[data-list-host="amazon-stopped"]').innerHTML, /gone@example/);
});

test('nobody but the platform owner sees it, a lane without it shows nothing, and a failure says so', async () => {
  for (const status of [403, 404]) { await open(Object.assign(new Error('x'), { status })); assert.equal(host().innerHTML, ''); }
  await open(Object.assign(new Error('What Amazon says could not be read just now.'), { status: 502 }));
  assert.match(words(host()), /^Amazon What Amazon says could not be read just now\.$/);
  const acct = readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
  assert.match(acct, /owner: isOwner\(\),/); assert.match(acct, /amazon: onRead => loadAmazonMail\(main\.querySelector\('#admAmazonMailBlock'\), \{ apiFetch, url: ADMIN_AMAZON_MAIL_URL, statCard, friendlyError, onRead \}\)/);   // the part Email of Cost and usage is the owner's (cost-desk.test.mjs)
  assert.match(acct, /\/admin\/amazon-mail`/);
});

test('on the desk its item is named for people, and Send through Amazon asks once more before it goes', async () => {
  const { renderNeedsAttention } = await import('../src/account/needsAttentionDesk.js');
  const item = { id: 'i-1', kind: 'platform-amazon', ref: 'ready', status: 'OPEN', count: 1, title: "Amazon is ready to carry the platform's email", detail: 'It takes 50,000 a day.', actions: [{ id: 'on', label: 'Send through Amazon' }], createdAt: '2026-12-29T20:00:00Z', lastSeenAt: '2026-12-29T20:00:00Z', history: [] };
  const posts = [];
  await renderNeedsAttention(page.one('main'), { escapeHtml: s => String(s), friendlyError: (e, f) => e.message || f, showError: () => {}, fmtDate: v => v,
    apiFetch: async (url, how) => { if (how?.method === 'POST') { posts.push([url, JSON.parse(how.body || '{}')]); return { ok: true, resolved: true, note: 'Done.', item: { ...item, status: 'RESOLVED' } }; } return { items: posts.length ? [] : [item, { ...item, id: 'i-2', kind: 'mail-tenant', title: 'Notify stopped', actions: [] }] }; } });
  await page.settle();
  assert.deepEqual(page.all('.na-head .adm-pill').map(p => page.words(p)), ['Platform mail', 'Mail tenant']);
  const press = () => page.all('button').find(b => /Amazon/.test(page.words(b)));
  await page.press(press());
  assert.deepEqual([posts, page.words(press())], [[], 'Send it all through Amazon?']);
  await page.press(press());
  assert.equal(posts.length, 1); assert.match(posts[0][0], /\/i-1\/actions\/on$/);
});

test('how many arrived has its own figure, from Amazon’s own count; none counted yet is a question mark, never a zero', () => {
  const card = a => amazonCardHtml(a, { statCard });
  assert.ok(card(ON({ arrived: { sent: 100, delivered: 98, later: 1, since: '2026-12-27' } })).includes('[98%|Delivered, last two weeks|98 of 100 that Amazon keeps track of. 1 did not get through for now.|]'));
  assert.ok(card(ON({ arrived: { sent: 60, delivered: 60, later: 0, since: '2026-12-27' } })).includes('[100%|Delivered, last two weeks|60 of 60 that Amazon keeps track of.|]'));
  assert.ok(card(ON()).includes('[?|Delivered, last two weeks|Amazon has not counted any yet. It does so a few minutes after an email.|]'));
  assert.ok(card(ON({ arrivedNote: 'EndDate is not valid' })).includes('[?|Delivered, last two weeks|Amazon did not answer that just now: EndDate is not valid.|]'), 'a refused question is not called a count of none');
  assert.ok(card(ON({ arrivedNote: 'EndDate is not valid', arrived: { sent: 60, delivered: 60, later: 0, since: '2026-12-27' } })).includes('[100%|Delivered, last two weeks|60 of 60 that Amazon keeps track of.|]'), 'the last count stays');
});

test('an email that did not get through for now is named with the other side’s words, apart from the addresses that are not emailed any more, and has nothing to press', async () => {
  await open(ON({ later: [{ address: 'full@example.com', at: '2026-12-29T20:05:00.000Z', words: 'smtp; 452 4.2.2 <b>mailbox full</b>' }] }));
  const list = host().querySelector('[data-list-host="amazon-later"]');
  assert.match(words(list), /Did not get through for now/); assert.match(words(list), /full@example\.com December 29, 2026 at 2:05 PM Central/); assert.match(words(list), /Their mail service said: smtp; 452 4\.2\.2 <b>mailbox full<\/b>/);
  assert.equal(list.querySelectorAll('[data-amz-action]').length, 0);
  assert.doesNotMatch(list.innerHTML, /<b>/);
  assert.doesNotMatch(words(host().querySelector('[data-list-host="amazon-stopped"]')), /full@/);
});

test('an address typed in shows what became of each email to it; nothing typed asks for one; none sent says so; and the box works with Enter', async () => {
  await open(ON());
  const box = () => host().querySelector('#amzFindWho'), found = () => words(host().querySelector('[data-amz-found]'));
  await page.press(btn('find')); assert.equal(sent.length, 1); assert.equal(found(), 'Type an email address first.');
  const row = (state, more = {}) => ({ at: '2026-12-29T20:00:00.000Z', subject: 'PragOptics verification code', company: 'Gmail', state, when: '2026-12-29T20:00:02.000Z', words: '', ...more });
  answers = [{ found: { address: 'dee@example.com', total: 9, stopped: '', emails: [row('arrived'), row('gone', { words: 'smtp; 550 <i>no such person</i>', company: '' }), row('later', { words: 'smtp; 452 mailbox full' }), row('delayed'), row('unknown', { subject: '', company: '' })] } }];
  page.type(box(), ' Dee@Example.com '); await page.press(btn('find'));
  assert.deepEqual(sent.at(-1), ['/admin/amazon-mail', 'POST', { action: 'find', address: 'Dee@Example.com' }]);
  for (const say of ['Arrived at Gmail on December 29, 2026 at 2:00 PM Central.', 'Did not arrive: their mail service says it cannot deliver to this address.', 'Their mail service said: smtp; 550 <i>no such person</i>', 'Did not get through for now.', 'On its way. Their mail service is putting it off, and Amazon keeps trying.', 'Amazon has no details of it. They come a few minutes after an email.', 'PragOptics verification code', 'The newest 5 of 9 to dee@example.com in the last 30 days.']) assert.ok(found().includes(say), say + '\n' + found());
  assert.doesNotMatch(host().querySelector('[data-amz-found]').innerHTML, /<i>/);
  assert.equal(box().value, ' Dee@Example.com ');
  answers = [{ found: { address: 'nobody@example.com', total: 0, stopped: '', emails: [] } }];
  page.type(box(), 'nobody@example.com'); box().focus(); await page.key('Enter');
  assert.equal(found(), 'Nothing went to nobody@example.com through Amazon in the last 30 days.');
  answers = [{ found: { address: 'gone@example.com', total: 1, stopped: GONE.why, emails: [row('gone')] } }];
  page.type(box(), 'gone@example.com'); await page.press(btn('find')); assert.ok(found().includes('The platform does not email this address any more. ' + GONE.why));
  answers = [Object.assign(new Error('Amazon did not take that just now.'), { status: 502 })];
  page.type(box(), 'a@example.com'); await page.press(btn('find')); assert.equal(found(), 'Amazon did not take that just now.'); assert.equal(btn('find').disabled, false);
});
