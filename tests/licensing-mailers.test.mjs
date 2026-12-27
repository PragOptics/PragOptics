// The Licensing tab's mailers in a tenant the platform made (PO-0180, 2026-12-26; src/account/licensingExchange.js): a test is not a
// proof when Microsoft takes it. The row says that it is being checked, then that it is proven, or what Microsoft said; a mailbox
// Microsoft is still switching on for sending is a wait and never a fault. The answers have the shape of the backend's
// auth/environmentMailers.js status() and test().

import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeAction, exchangeHtml, loadExchange } from '../src/account/licensingExchange.js';
import { lc, st } from '../src/account/licensingShared.js';
import { esc } from '../src/ui/words.js';

globalThis.document = { getElementById: () => null, querySelector: () => null, addEventListener() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const words = html => html.replace(/<(svg|details)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replace(/\s+/g, ' ').trim();
const A = 'support@salsa.test';
async function card(mailer, answer, more = {}) {
  const made = { address: A, displayName: 'Picante', createdAt: '2026-12-26T15:00:00Z', host: 'salsa.test' }; let shown = '';
  st.D = { escapeHtml: esc, friendlyError: (_e, w) => w, fmtDate: d => String(d).slice(0, 10), cachedPing: () => ({ user: { userId: 'u-1' } }),
    apiFetch: async (u, o = {}) => { const p = new URL(u).pathname; if (o.method && o.method !== 'GET') return answer(u, o); return p.endsWith('/licensing/exchange') ? { canAssign: more.assign !== false, canManageDomainsMail: true, exchange: { configured: true, connected: true, approved: true, approvedAt: '2026-12-26T14:00:00Z', provenAt: '2026-12-26T14:00:00Z', role: { assignedAt: '2026-12-26T14:00:00Z' }, count: 1, limit: 2, mailboxes: [{ ...made, ...(more.box || {}) }], ...(more.people ? { people: more.people } : {}), domains: [{ host: 'salsa.test', mailAt: 'x', mailReadyAt: 'x' }] } } : { mailers: [{ ...made, notify: [], confirmVisitor: true, ...mailer }], default: A, sendProvenAt: null }; } };
  Object.assign(lc, { busy: '', busyWord: '', err: {}, links: {}, notes: {}, draft: {}, exTest: null, exNew: false, exLive: null, tn: { tenant: { configured: true, connected: true, tenantId: 't' } }, view: { eligible: true, permissions: { isOwner: true, canManageDomainsMail: true, canAssign: more.assign !== false }, microsoft: { tenantId: 't' }, mailDomains: ['salsa.test'], account: {} } });
  st.paint = () => { shown = exchangeHtml(); }; st.load = async () => {}; await loadExchange(); st.paint();
  return { get text() { return words(shown); }, get html() { return shown; }, async test() { exchangeAction('ex-test', { dataset: { address: A } }); for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); } };
}

test('one made before December 26 reads as it did; one made since says that its test is still to come, is being checked, is proven, or what Microsoft said', async () => {
  assert.doesNotMatch((await card({})).text, /proven|record|Send a test to/i);
  assert.match((await card({ via: 'smtp', smtpAt: 'x', state: 'untried' })).text, /Not tested yet: send a test, and PragOptics reads in Microsoft's own record whether it was delivered\./);
  assert.match((await card({ via: 'smtp', state: 'checking', proofAt: '2026-12-26T16:00:00Z' })).text, /A test went out on December 26, 2026 at 10:00 AM Central\. PragOptics reads in Microsoft's own record within the hour whether it was delivered\./);
  assert.match((await card({ via: 'smtp', state: 'proven', provenAt: '2026-12-26T16:40:00Z' })).text, /Proven on December 26, 2026 at 10:40 AM Central: Microsoft's record shows no failed delivery of its test\./);
  const bad = await card({ via: 'smtp', state: 'failed', why: '550 5.7.708 <img src=x>' }); assert.match(bad.text, /Microsoft did not deliver its test: 550 5\.7\.708 <img src=x>\. Send another/); assert.match(bad.html, /lic-hint is-bad/); assert.doesNotMatch(bad.html, /<img/);
});

test('pressing Send a test: Microsoft took it, and the proof comes later; a mailbox still being switched on is a wait, not a fault', async () => {
  const c = await card({ via: 'smtp', state: 'untried' }, () => ({ ok: true, address: A, sentTo: 'dee@gmail.test', waiting: true })); await c.test(); assert.match(c.text, /A test is on its way to dee@gmail\.test\. Within the hour PragOptics reads in Microsoft's own record whether it was delivered\./);
  const w = await card({ via: 'smtp', state: 'untried' }, () => { throw Object.assign(new Error('x'), { status: 409, data: { code: 'MAILER_WAITING', error: 'Microsoft is still switching support@salsa.test on for sending.' } }); }); await w.test(); assert.match(w.text, /Microsoft is still switching this mailbox on for sending\. It takes half an hour to about an hour after the mailbox is made; try again then\./); assert.doesNotMatch(w.html, /class="lic-hint is-bad" role="status"/);
  const old = await card({}, () => ({ ok: true, address: A, sentTo: 'dee@gmail.test', at: 'x' })); await old.test(); assert.match(old.text, /A test went to dee@gmail\.test\./);
  const no = await card({ via: 'smtp', state: 'untried' }, () => { throw Object.assign(new Error('x'), { status: 502, data: { code: 'MAIL_SEND_FAILED', error: 'Microsoft did not take the message from support@salsa.test: 550.' } }); }); await no.test(); assert.match(no.html, /lic-hint is-bad" role="status">Microsoft did not take the message/);
});

/* WHOSE INBOX AN ADDRESS'S EMAIL ARRIVES IN (PO-0209, 2026-12-26): the mailbox included in a plan may not open another one, so an address goes onto the person's own. */
const DEE = { userId: 'u-dee', address: 'dee@salsa.test' }, on = (copy) => ({ on: { userId: 'u-dee', address: 'dee@salsa.test', at: '2026-12-26T23:00:00Z', ...(copy ? { copy } : {}) } });
const picks = (html) => [...html.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)</g)].map(m => `${m[1]}${m[2] ? '*' : ''}=${m[3]}`);

test('an address on its own mailbox: the people it can go to are offered, in words that say why; nobody is sent to the Exchange admin center for it', async () => {
  const c = await card({}, null, { people: [DEE] });
  assert.match(c.text, /Its email arrives in/); assert.deepEqual(picks(c.html), ['*=Its own mailbox', 'u-dee=dee@salsa.test']);
  assert.match(c.text, /With the mailbox included in your plan, a person can't open another mailbox\. Put the address on their own mailbox: its email arrives in their inbox, and they answer from it\./);
  assert.doesNotMatch(c.text, /admin center/);
  // nobody has a mailbox yet: nothing to pick from, and no word about it
  const none = await card({}, null, {}); assert.doesNotMatch(none.html, /licExWho/); assert.doesNotMatch(none.text, /admin center|can't open another/);
  // a role that may not give out mailboxes reads it and changes nothing
  const c2 = await card({}, null, { people: [DEE], box: on(), assign: false }); assert.doesNotMatch(c2.html, /licExWho/); assert.match(c2.text, /dee@salsa\.test gets its email and writes from it/);
});

test('putting it on a person: the pick is sent, the answer is said, and the card shows what is saved', async () => {
  const sent = [], more = { people: [DEE] }, c = await card({}, async (u, o) => { sent.push([o.method, new URL(u).pathname.replace(/^.*\/v1\//, ''), typeof o.body === 'string' ? JSON.parse(o.body) : o.body]); more.box = on({ state: 'copying', items: 0, copied: 0, why: '' }); return { ok: true, changed: true, note: `Email to ${A} now arrives in the inbox of dee@salsa.test.` }; }, more);
  lc.draft[`licExWho-${A}`] = 'u-dee'; exchangeAction('ex-who', { dataset: { address: A } }); for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r));
  assert.deepEqual(sent, [['PUT', `environment/licensing/exchange/mailboxes/${encodeURIComponent(A)}`, { person: 'u-dee' }]]);
  assert.match(c.text, /Email to support@salsa\.test now arrives in the inbox of dee@salsa\.test\./); assert.deepEqual(picks(c.html), ['=Its own mailbox', 'u-dee*=dee@salsa.test']); assert.equal(`licExWho-${A}` in lc.draft, false);
  assert.match(c.text, /In Outlook a reply goes out from support@salsa\.test by itself; for a new email, pick it in the From field\./);
  const no = await card({}, () => { throw Object.assign(new Error('x'), { status: 409, data: { code: 'NO_MAILBOX', error: 'That person has no mailbox on this team yet.' } }); }, { people: [DEE] });
  lc.draft[`licExWho-${A}`] = 'u-dee'; exchangeAction('ex-who', { dataset: { address: A } }); for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); assert.match(no.text, /That person has no mailbox on this team yet\./);
});

test('its older email: on its way with the reason, how far, and there; a person who is not on the list any more is still the one shown', async () => {
  const said = async (copy) => (await card({}, null, { people: [DEE], box: on(copy) })).text;
  assert.match(await said({ state: 'copying', items: 0, copied: 0, why: 'Microsoft takes up to two hours <img src=x>.' }), /Its older email is on its way into the folder support@salsa\.test of that mailbox\. Microsoft takes up to two hours <img src=x>\./);
  assert.match(await said({ state: 'copying', items: 390, copied: 120, why: '' }), /Its older email is being copied into the folder support@salsa\.test of that mailbox: 120 of 390 so far\./);
  assert.match(await said({ state: 'done', items: 390, copied: 390, why: '' }), /Its older email is in the folder support@salsa\.test of that mailbox: 390 items\./);
  assert.doesNotMatch((await card({}, null, { people: [DEE], box: on({ state: 'copying', why: '<img src=x>' }) })).html, /<img src=x>/);
  assert.deepEqual(picks((await card({}, null, { people: [], box: on() })).html), ['=Its own mailbox', 'u-dee*=dee@salsa.test']);
});
