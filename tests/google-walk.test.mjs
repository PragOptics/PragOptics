// THE WALK THROUGH GOOGLE (2027-01-01), pressed on the whole Environment page (tests/small-page.mjs) over a stand-in for the platform that answers in its shapes: the sign-in, the window that opens by itself on the way back, one press,
// what is the platform's to do and what is the person's at Google, the free tier said before it is taken, and the account's row, which says the same as the window. Nothing reaches Google.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smallPage } from './small-page.mjs';
import { esc } from '../src/ui/words.js';

const page = smallPage('<header></header><main id="acctMain"></main>'), { words } = page;
const { renderEnvironment, bindEnvironmentActions, askConnectionDoor } = await import('../src/account/environment.js');
const { walkHtml, choicesHtml, chosen, googleStanding, googleIdentity, googleStep } = await import('../src/account/googleWalk.js');
const { setOpen } = await import('../src/account/cards.js');

/* ---------- the platform ---------- */
const LABELS = ['Sign in', 'Project', 'Billing', 'First answer'];
const view = (done, now, more = {}) => ({ steps: LABELS.map((label, i) => ({ id: label, label, done: i < done })), lines: [{ ok: true, words: 'Signed in at Google as owner@shop.test' }, { ok: done > 1, words: 'A project only for your assistants' }], now, choices: null, again: 0, ...more });
const ACC = { id: 'billingAccounts/01AAAA-02BBBB-03CCCC', name: 'Shop card (USD)' }, ACC2 = { id: 'billingAccounts/0A0A0A-0B0B0B-0C0C0C', name: 'Old card (USD)' };
const NEW = { id: 'new', name: 'A new one, only for your assistants', note: '', billed: false }, READY = { id: 'ready', name: 'Ready', note: 'Gemini is on, billing is on', billed: true }, BARE = { id: 'bare', name: 'Bare', note: '', billed: false };
const CHOOSE = (choices = {}) => view(1, { turn: 'yours', kind: 'choose', title: 'Ready to set up', words: 'PragOptics makes a project.', press: { do: 'start' } }, { choices: { projects: [NEW], project: 'new', accounts: [ACC], account: ACC.id, more: 0, ...choices } });
const WORKING = view(1, { turn: 'ours', kind: 'working', title: 'Your project is being made', words: 'It takes up to a minute.' }, { again: 5 });
const BILLING = view(2, { turn: 'google', kind: 'billing', title: 'Google needs a payment method', words: 'Your card is added on its own page.', todo: ['Press Set up billing beside it.', 'Come back here.'], page: { word: 'Open Google AI Studio', link: 'https://aistudio.google.com/projects' }, press: { do: 'again' }, free: 'On its free tier Google may read what your assistants are asked.' });
const DONE = view(4, { turn: 'done', kind: 'done', title: 'Gemini answers for you', words: 'Google bills Shop card for it.' });
const row = (status, detail = {}, lastError = '') => ({ id: 'g1', provider: 'google', label: 'Google Gemini, signed in with Google', status, lane: 'live', hint: '', verifiedAt: null, lastError, fields: {}, detail: { managed: 'google-oauth', email: 'owner@shop.test', ...detail } });
const refusal = (status, error, code) => Object.assign(new Error(error), { status, data: { ok: false, error, code } });

let me, rows, script, sent, doors, left, hold;
async function answer(method, path, body) {
  if (path === '/tenant') return { ok: true, canManage: me === 'owner', canReadTeam: true, membership: { userId: `u-${me}`, role: me, status: 'ACTIVE' }, teams: [{ environmentId: 'env-1', organizationName: 'Harbor', role: me, own: true }], tenant: { environmentId: 'env-1', organizationName: 'Harbor', phase: 'READY', tier: 'partner' } };
  if (path === '/environment/connections' && method === 'GET') return { ok: true, connections: structuredClone(rows), providers: [], managedProviders: doors, limit: 20, used: rows.length };
  if (path === '/environment/connections/google/start') { sent.push(['start']); rows = [row('PENDING', { email: '' })]; return { ok: true, connection: rows[0], url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' }; }
  if (path === '/environment/connections/google/setup') {
    sent.push(['setup', body.id, body.press || null]); if (hold) await hold; const s = script.length > 1 ? script.shift() : script[0]; if (s instanceof Error) throw s;
    const made = s.steps[1].done ? { made: true, name: 'PragOptics assistants' } : {}; rows = [s.now.turn === 'done' ? row('ACTIVE', { projectId: 'pragoptics-1', setup: { stage: 'done', stop: null, ...made } }) : row('PENDING', { setup: { stage: 'project', stop: s.now.turn === 'google' ? { kind: s.now.kind } : null, ...made } })]; return { ok: true, connection: rows[0], setup: s };
  }
  throw refusal(404, `no such route here: ${method} ${path}`);
}
const deps = { escapeHtml: esc, friendlyError: (ex, sentence) => ex?.data?.error || sentence, fmtDate: v => String(v).slice(0, 10), fmtDay: v => String(v).slice(0, 10), isAdmin: () => false, cachedPing: () => ({ user: {} }), teamPicked() {},
  showError(id, text) { const el = document.getElementById(id); if (el) { el.textContent = text; el.hidden = !text; } },
  async apiFetch(address, { method = 'GET', body = '{}' } = {}) { const u = new URL(address); return answer(method, u.pathname.replace(/^.*?\/v1/, ''), JSON.parse(body)); } };
globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' });
window.location.assign = (url) => { left = url; };
bindEnvironmentActions(deps);
const RealNow = Date.now; let skew = 0; Date.now = () => RealNow() + skew;

beforeEach(() => { page.all('[data-gw-close]')[0]?.click?.(); me = 'owner'; rows = []; script = [CHOOSE()]; sent = []; doors = ['google']; left = ''; hold = null; });
const main = () => page.one('#acctMain'), card = () => words(page.one('#evConnections')), win = () => document.querySelector('.gw-window'), said = () => words(win()), btn = (a) => page.all(`[data-gw-action="${a}"]`)[0], presses = () => sent.filter(s => s[0] === 'setup').map(s => s[2]);
async function open(as = 'owner') { me = as; main().innerHTML = ''; setOpen('environment:connections', true); await renderEnvironment(main(), deps); await page.settle(); await page.settle(); await new Promise(r => setTimeout(r, 2)); await page.settle(); }
async function goOn() { await open(); await page.press('[data-env-action="conn-google-walk"]'); await page.settle(); }

test('back from Google the window opens by itself; one press, and the row says connected', async () => {
  sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'google', id: 'g1' })); rows = [row('PENDING')]; await open(); await page.settle();   // the page as it is read anew after the sign-in
  assert.ok(win(), 'the window opens by itself'); assert.match(said(), /Your next step\s*Ready to set up\s*PragOptics makes a project\./); assert.match(said(), /Google will bill Shop card \(USD\)\./); assert.equal(words(btn('setup-pay')), 'Set it up'); assert.equal(page.all('.gw-window select').length, 0, 'with nothing to choose nothing is asked'); assert.deepEqual(presses(), [null], 'a look, nothing pressed');
  let go; hold = new Promise(r => { go = r; }); script = [WORKING, WORKING, DONE]; await page.press(btn('setup-pay')); assert.match(said(), /We are on it\s*Setting it up at Google/, 'said at the press, before anything has answered'); assert.equal(page.all('.gw-foot button').length, 0); hold = null; go(); await page.settle();
  assert.match(said(), /Your project is being made/); for (let i = 0; i < 20 && !/Gemini answers/.test(said()); i++) { await new Promise(r => setTimeout(r, 6)); await page.settle(); }
  assert.match(said(), /Done\s*Gemini answers for you\s*Google bills Shop card for it\./); assert.match(said(), /Which AI answers first is your choice/); assert.deepEqual(presses(), [null, { do: 'start', project: 'new', account: ACC.id }, null, null]); assert.equal(page.one('.gw-foot').hidden, true, 'nothing is left to press but the X'); assert.match(readFileSync(new URL('../css/views/environment.css', import.meta.url), 'utf8'), /\.gw-foot\[hidden\] \{ display: none !important; \}/, 'and no empty strip stays in its place');
  await page.press('.gw-window [aria-label="Close"]'); assert.equal(win(), null); await page.settle(); assert.match(card(), /connected/); assert.match(card(), /owner@shop\.test · project PragOptics assistants/); assert.equal(page.all('[data-env-action="conn-google-walk"]').length, 0); assert.equal(page.all('#evConnProvider option').some(o => o.value === 'm:google'), false, 'the door is gone from the picker');
});

test('from the picker to Google: what will be done there is said first, with no word of a program', async () => {
  await open(); await page.pick('#evConnProvider', 'm:google'); assert.match(card(), /makes a project in your Google account only for your assistants/); assert.match(card(), /Google bills you for the answers/); assert.doesNotMatch(card(), /Generative Language|API/);
  await page.press('[data-env-action="conn-google-start"]'); assert.equal(left, 'https://accounts.google.com/o/oauth2/v2/auth?x=1'); assert.deepEqual(JSON.parse(sessionStorage.getItem('pragoptics_connect_return')), { provider: 'google', id: 'g1' });
});

test('a payment method is the person’s at Google: its page in another tab, one look when they are back, and no other', async () => {
  rows = [row('PENDING', { setup: { stage: 'billing', stop: { kind: 'billing' }, made: true, name: 'PragOptics assistants' } })]; script = [BILLING]; await goOn();
  assert.match(card(), /needs a payment method/); const out = page.one('[data-gw-leave]'); assert.equal(out.getAttribute('href'), 'https://aistudio.google.com/projects'); assert.equal(out.getAttribute('target'), '_blank'); assert.equal(out.getAttribute('rel'), 'noopener noreferrer'); assert.match(said(), /Your part at Google/); assert.deepEqual(page.all('.gw-todo li').map(words), ['Press Set up billing beside it.', 'Come back here.']); assert.equal(page.all('.gw-window .lic-wiz-steps').length, 0, 'one list to follow, not two');
  page.send('visibilitychange', page.body); await page.settle(); assert.equal(presses().length, 1, 'back at once: nothing can have changed');
  skew += 60000; out.click(); page.send('visibilitychange', page.body); await page.settle(); assert.equal(presses().length, 1, 'the same a moment after leaving for Google');
  skew += 60000; document.visibilityState = 'hidden'; page.send('visibilitychange', page.body); await page.settle(); assert.equal(presses().length, 1, 'leaving asks nothing');
  document.visibilityState = 'visible'; script = [DONE]; page.send('visibilitychange', page.body); assert.match(said(), /Looking at Google again/); await page.settle(); assert.deepEqual(presses(), [null, null]); assert.match(said(), /Gemini answers for you/);
  skew += 60000; page.send('visibilitychange', page.body); await page.settle(); assert.equal(presses().length, 2, 'a finished walk asks no more'); win().querySelector('[data-gw-action="close"]').click(); page.send('visibilitychange', page.body); await page.settle(); assert.equal(presses().length, 2);
});

test('the free tier is taken by nobody who has not read what Google does with it', async () => {
  rows = [row('PENDING')]; script = [BILLING]; await goOn(); assert.match(card(), /needs a payment method/, 'the row behind the window says the same'); assert.match(said(), /uses what is asked and answered/); assert.doesNotMatch(said(), /may read what your assistants are asked/); assert.equal(btn('free-yes'), undefined);
  await page.press(btn('free')); assert.match(said(), /Google may read what your assistants are asked/); assert.equal(document.activeElement.dataset.gwAction, 'free-no', 'the keyboard is on No'); await page.press(btn('free-no')); assert.equal(btn('free-yes'), undefined); assert.equal(presses().length, 1);
  await page.press(btn('free')); script = [view(3, { turn: 'google', kind: 'verify', title: 'Google wants to see your phone', words: 'A short check.', page: { word: 'Open Google’s check', link: 'https://aistudio.google.com/verify?project=5' }, press: { do: 'again' }, pay: true })]; await page.press(btn('free-yes')); assert.deepEqual(presses()[1], { do: 'free' });
  assert.equal(page.one('[data-gw-leave]').getAttribute('href'), 'https://aistudio.google.com/verify?project=5'); script = [BILLING]; await page.press(btn('pay')); assert.deepEqual(presses()[2], { do: 'pay' });
});

test('what there is to choose is asked once and nothing else: a project that is billed keeps its payer, two billing accounts need a word', async () => {
  rows = [row('PENDING')]; script = [CHOOSE({ projects: [NEW, READY, BARE], accounts: [ACC, ACC2], account: '' })]; await goOn();
  await page.press(btn('setup-pay')); assert.equal(words(page.one('#gwError')), 'Choose the billing account that pays.'); assert.equal(page.one('#gwError').hidden, false); assert.equal(document.activeElement.id, 'gwAccount'); assert.equal(presses().length, 1, 'nothing was sent');
  await page.pick('#gwProject', 'ready'); assert.equal(page.all('#gwAccount').length, 0); assert.match(said(), /the account this project already has/); await page.pick('#gwProject', 'bare'); await page.pick('#gwAccount', ACC2.id); assert.equal(page.one('#gwProject').value, 'bare', 'one choice does not undo the other'); script = [DONE]; await page.press(btn('setup-pay')); assert.deepEqual(presses()[1], { do: 'start', project: 'bare', account: ACC2.id });
  assert.deepEqual(chosen({ projects: [NEW, READY], project: 'new', accounts: [ACC], account: ACC.id }, { project: 'ready' }), { project: 'ready', account: '', billed: true, owes: false });
  // a stop that needs another project, and an account that has none
  const org = (projects, accounts = []) => view(1, { turn: 'yours', kind: 'org', title: 'Your organization makes the projects', words: 'Choose one.', press: { do: 'start' }, pick: 'project' }, { choices: { projects, project: '', accounts, account: accounts[0]?.id || '', more: 0 } });
  rows = [row('PENDING')]; script = [org([BARE])]; await goOn(); assert.equal(words(btn('setup-pay')), 'Use this project'); await page.press(btn('setup-pay')); assert.equal(words(page.one('#gwError')), 'Choose a project.'); await page.pick('#gwProject', 'bare'); script = [org([], [ACC])]; await page.press(btn('setup-pay')); assert.deepEqual(presses().at(-1), { do: 'start', project: 'bare', account: '' }); assert.match(said(), /no project to choose from/); assert.doesNotMatch(said(), /will bill/); assert.equal(btn('setup-pay'), undefined); assert.ok(btn('again'));
});

test('a request that fails is said in the window and nothing is lost; an ended permission leads to the sign-in', async () => {
  rows = [row('PENDING')]; script = [CHOOSE()]; await goOn(); script = [refusal(502, 'Google could not be reached. Try again in a moment.', 'GOOGLE_UNREACHABLE')]; await page.press(btn('setup-pay')); assert.match(said(), /Not finished\s*Google did not answer in time\s*Google could not be reached/); assert.equal(btn('setup-pay'), undefined);
  script = [DONE]; await page.press(btn('again')); assert.match(said(), /Gemini answers for you/);
  script = [refusal(409, 'Google no longer accepts this connection’s permission.', 'GOOGLE_RECONNECT')]; rows = [row('PENDING')]; await goOn(); assert.match(said(), /no longer accepts/); await page.press(btn('signin')); assert.equal(win(), null); assert.equal(left.startsWith('https://accounts.google.com/'), true);
});

test('closed while the platform is at work: what it answers still reaches the row, and nothing more is asked', async () => {
  rows = [row('PENDING')]; await goOn(); assert.match(card(), /not finished yet/); let go; hold = new Promise(r => { go = r; }); script = [BILLING]; await page.press(btn('setup-pay')); await page.key('Escape'); assert.equal(win(), null); hold = null; go(); await page.settle(); await new Promise(r => setTimeout(r, 30)); await page.settle();
  assert.equal(presses().length, 2); assert.match(card(), /project PragOptics assistants/); assert.match(card(), /needs a payment method/);
  await page.press('[data-env-action="conn-google-walk"]'); script = [WORKING]; await page.press(btn('again')); await page.key('Escape'); const n = presses().length; await new Promise(r => setTimeout(r, 30)); await page.settle(); assert.equal(presses().length, n, 'a closed window asks no more, although the platform is still at work');
});

test('the owner alone sets it up, and the door stands only where the sign-in is switched on', async () => {
  for (const [as, on, there] of [['owner', ['google'], true], ['admin', ['google'], false], ['owner', [], false], ['owner', undefined, false]]) { doors = on; await open(as); assert.equal(page.all('#evConnProvider option').some(o => o.value === 'm:google'), there, `${as} ${on}`); }
  doors = ['google']; rows = [row('PENDING')]; await open('admin'); assert.equal(page.all('[data-env-action^="conn-google"]').length, 0); assert.match(card(), /The owner takes care of this account\./); await open('viewer'); assert.equal(page.all('[data-env-action^="conn-"]').length, 0); assert.match(card(), /The owner or an admin takes care of this/);
});

test('a step of the setup list opens the account’s own door, also from another page of the panel; an account that is there is left alone', async () => {
  const elsewhere = (p) => { main().innerHTML = ''; askConnectionDoor(p); };
  elsewhere('google'); await open(); assert.equal(page.one('#evConnProvider').value, 'm:google'); assert.ok(page.one('[data-env-action="conn-google-start"]')); askConnectionDoor('twilio'); assert.equal(page.one('#evConnProvider').value, 'm:twilio', 'on the page itself at once');
  await open(); assert.equal(page.one('#evConnProvider').value, '', 'asked once, opened once'); const noDoor = () => { assert.equal(page.one('#evConnProvider').value, ''); assert.equal(page.all('[data-env-action="conn-google-start"]').length, 0); };
  rows = [row('ACTIVE', { projectId: 'p' })]; elsewhere('google'); await open(); noDoor(); askConnectionDoor('anything'); assert.equal(page.one('#evConnProvider').value, '');
  rows = []; elsewhere('google'); await open('admin'); noDoor(); doors = []; elsewhere('google'); await open(); noDoor();
  const setup = readFileSync(new URL('../src/account/setup.js', import.meta.url), 'utf8'), account = readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8'); assert.match(setup, /data-conn-door=/); assert.match(account, /if \(nav\.dataset\.connDoor\) askConnectionDoor\(nav\.dataset\.connDoor\);/);
});

test('the row says what is left, whose it is, and when the account stopped answering; removing it says what stays at Google', async () => {
  const stand = (...a) => { const s = googleStanding(row(...a)); return [s.state, s.word]; };
  assert.deepEqual(stand('ACTIVE', { projectId: 'p' }), ['connected', 'connected']); assert.deepEqual(stand('ACTIVE', { projectId: 'p' }, 'Google wants its first credit.'), ['off', 'not answering']); assert.deepEqual(stand('PENDING'), ['waiting', 'not finished']);
  for (const [kind, word] of [['billing', 'needs a payment method'], ['credit', 'needs its first credit'], ['payment', 'payment question at Google'], ['terms', 'terms to accept at Google'], ['verify', 'check with your phone'], ['ours', 'ours to finish'], ['scope', 'one more tick at Google'], ['refused', 'Google did not answer'], ['org', 'a project to choose'], ['gone', 'a project to choose'], ['accounts', 'who pays is open'], ['nofree', 'needs a payment method'], ['busy', 'Google is busy'], ['anything', 'not finished']]) assert.deepEqual(stand('PENDING', { setup: { stop: { kind } } }), ['waiting', word]);
  assert.deepEqual(stand('PENDING', { email: '' }), ['waiting', 'waiting for you at Google']); assert.deepEqual(stand('PENDING', { declined: true }), ['waiting', 'declined']); assert.match(googleStanding(row('ACTIVE', { projectId: 'p', setup: { free: true } })).tip, /may read/);
  assert.equal(googleIdentity(row('ACTIVE', { projectId: 'p-1' })), 'owner@shop.test · project p-1'); assert.equal(googleIdentity(row('PENDING')), 'owner@shop.test · not finished yet'); assert.equal(googleIdentity(row('PENDING', { email: '' })), 'not yet signed in');
  assert.equal(googleStep(row('ACTIVE', { projectId: 'p' })), null); assert.equal(googleStep(row('ACTIVE', { projectId: 'p' }, 'No credit.')).act, 'conn-google-walk'); assert.deepEqual(googleStep(row('REJECTED', { disconnected: true })), { act: 'conn-google-start', word: 'Sign in again' });
  rows = [row('ACTIVE', { projectId: 'p', setup: { stage: 'done', made: true, name: 'PragOptics assistants' } })]; await open(); await page.press('[data-env-action="conn-remove"]'); assert.match(card(), /The project PragOptics assistants stays in your Google account; delete it there if you no longer need it\./);
});

test('nothing the platform, Google or a project’s name says is drawn as HTML; a wait and a fault of ours ask nobody for anything', () => {
  const bad = '<img src=x onerror=alert(1)>', all = [CHOOSE({ projects: [NEW, { id: bad, name: bad, note: bad, billed: false }], accounts: [{ id: bad, name: bad }, ACC], account: bad }), view(2, { turn: 'google', kind: bad, title: bad, words: bad, page: { word: bad, link: bad }, press: { do: 'again' }, free: bad, todo: [bad] })];
  for (const v of all) for (const arm of [false, true]) { const d = walkHtml({ ...v, lines: [{ ok: false, words: bad }], steps: [{ label: bad, done: false }] }, { arm }); assert.equal((d.body + d.foot).includes('<img'), false); } assert.equal(walkHtml(null, { fault: { words: bad } }).body.includes('<img'), false); assert.equal(choicesHtml(null), '');
  const ours = walkHtml(view(1, { turn: 'ours', kind: 'ours', title: 'We have something to finish at Google', words: 'We have been told.', press: { do: 'again' } })); assert.match(ours.body, /Ours to finish/); assert.match(ours.body, /Nothing to do/); assert.equal(ours.foot, '');
  const wait = walkHtml(view(3, { turn: 'wait', kind: 'slow', title: 'Google is still at it', words: 'x', press: { do: 'again' } })); assert.match(wait.foot, /Look again/); assert.match(wait.foot, /btn-primary/);
  const sign = walkHtml(view(1, { turn: 'yours', kind: 'scope', title: 'One box', words: 'x', press: { do: 'signin' } })); assert.match(sign.foot, /data-gw-action="signin"/);
});
