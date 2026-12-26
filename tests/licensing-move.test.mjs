// A domain in another Microsoft organization, moved with its mail (src/account/licensingMove.js, 2026-12-26, PO-0201): the
// business's row and the holder's card, drawn and pressed through the Licensing tab's own code. Every press below lands on a
// button that is on the page as drawn and goes through the tab's click listener to a stand-in for the service, whose answers
// have the shape of the backend's auth/domainMove.js view() and look().

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { bindLicensingActions, roleLine } from '../src/account/licensing.js';
import { askedForHtml, loadMoves, onItsWay } from '../src/account/licensingMove.js';
import { loadTenantStatus, myMailboxHtml, tenantConnectedHtml } from '../src/account/licensingTenant.js';
import { phase3Lead, setupDone } from '../src/account/licensingWizard.js';
import { lc, st } from '../src/account/licensingShared.js';
import { disarm } from '../src/account/cards.js';
import { esc } from '../src/ui/words.js';

const H = 'harbor.test', listeners = {}, sent = [];
let service, shown = '', elements = new Map();
const plain = s => s.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? plain(m[1]) : null; };
const tags = name => shown.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) || [];
const words = html => plain(html.replace(/<(svg|details)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function element(tag) {
  const el = { dataset: {}, innerHTML: '', attrs: new Map(), classes: new Set((attr(tag, 'class') || '').split(/\s+/)), disabled: /\sdisabled\b/.test(tag),
    setAttribute(k, v) { this.attrs.set(k, v); }, getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : attr(tag, k); }, removeAttribute(k) { this.attrs.set(k, null); }, hasAttribute(k) { return this.getAttribute(k) != null; },
    querySelector: () => null, after(n) { this.nextElementSibling = n; n.remove = () => { this.nextElementSibling = null; }; }, parentElement: { tagName: 'SPAN', after() {} }, remove() {}, contains(n) { return n === this; }, closest(sel) { return sel.includes('[data-lic-action]') || sel === 'button' || sel === '#licBody' ? this : null; }, isConnected: true };
  el.classList = { add: c => el.classes.add(c), remove: c => el.classes.delete(c), contains: c => el.classes.has(c) };
  for (const [, k, v] of tag.matchAll(/\bdata-([a-z-]+)="([^"]*)"/g)) el.dataset[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = plain(v);
  return el;
}
const button = action => { const tag = tags('button').find(t => attr(t, 'data-lic-action') === action); if (!tag) return null; if (!elements.has(tag)) elements.set(tag, element(tag)); return elements.get(tag); };
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
async function press(action) { const b = button(action); assert.ok(b, `${action} is on the page`); assert.equal(b.disabled, false); for (const f of listeners.click) f({ target: b, preventDefault() {} }); await settle(); }
function type(id, value) { const tag = tags('input').find(t => attr(t, 'id') === id); assert.ok(tag, `${id} is on the page`); assert.match(tag, / data-keep\b/); for (const f of listeners.input) f({ target: { id, value, type: 'text', closest: sel => (sel === '#licBody' ? {} : null), hasAttribute: n => n === 'data-keep' } }); st.paint(); }

globalThis.CSS ||= { escape: String };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { addEventListener: (n, f) => { (listeners[n] ||= []).push(f); }, createElement: () => element('<button>'), getElementById: () => null, querySelector: () => null };
st.D = { escapeHtml: esc, friendlyError: (_e, w) => w, cachedPing: () => ({ user: { userId: 'u-1', email: 'riley@x.test' } }),
  apiFetch: async (address, o = {}) => { const u = new URL(address), c = { method: o.method || 'GET', path: decodeURIComponent(u.pathname.split('/licensing')[1]), body: JSON.parse(o.body || '{}') }; sent.push(c); return (await service(c)) || {}; } };
bindLicensingActions(st.D);

const move = (side, step, more = {}) => ({ host: H, side, step, words: 'The words of the step.', why: '', other: side === 'to' ? 'Bridges Industrial' : 'Harbor Outfitters', askedAt: '2026-12-26T16:00:00Z', told: true, letGoAt: null, startAt: null, stepAt: '2026-12-26T16:00:00Z', holdAt: null, openedAt: null, copiedAt: null, doneAt: null, copied: 0, items: 0, refused: 0,
  can: { withdraw: side === 'to' && ['asked', 'waiting', 'stopped', 'declined'].includes(step), letGo: side === 'from' && ['asked', 'stopped', 'declined'].includes(step), startNow: false, notYet: side === 'from' && step === 'waiting', decline: side === 'from' && ['asked', 'stopped'].includes(step) }, ...more });
const away = (more = {}) => ({ host: H, state: 'elsewhere', holder: 'Bridges Industrial', holderHere: true, ...more });
const LOOK = (more = {}) => ({ ...move('from', 'asked'), blocks: [], startAt: null, mailboxes: [{ address: `dee@${H}`, name: 'Dee', kind: 'person', others: [], items: 4200, bytes: 9e8, size: '858 MB' }, { address: `support@${H}`, name: 'Support', kind: 'shared', others: [`help@${H}`], items: 1, bytes: 10, size: '1 MB' }], stays: [{ name: 'Harbor Team', address: `team@${H}`, why: 'A group. It stays where it is, with its people and files.' }], ...more });

/** The tab as one side sees it: the domain as the tenant's read answers it, and the moves. */
async function open({ domains = [], moves = [], can = true, seats = [{ userId: 'u-1', email: 'riley@gmail.test', role: 'owner', included: true, mailbox: { state: 'waiting-tenant', address: '' } }], answer = () => ({}) } = {}) {
  let list = moves;
  service = async c => (c.path === '/tenant' ? { tenant: { configured: true, connected: true, tenantId: 't-1', orgName: 'Harbor', domains } } : c.path === '/tenant/moves' ? { moves: list } : answer(c));
  Object.assign(lc, { busy: '', busyWord: '', draft: {}, err: {}, links: {}, notes: {}, moves: [], moveLook: {}, tnPlan: {}, view: { eligible: true, mailDomains: [H], seats, microsoft: { tenantId: 't-1' }, permissions: { isOwner: true, canManageDomainsMail: can, canAssign: true } } });
  st.paint = () => { elements = new Map(); shown = askedForHtml() + tenantConnectedHtml(); }; st.load = async () => { await loadTenantStatus(lc.view); };
  await st.load(); st.paint(); sent.length = 0; return { set: m => { list = m; } };
}
beforeEach(() => { disarm(); sent.length = 0; });

test('a domain that has nothing to do with a move reads as it always has', async () => {
  await open(); assert.match(words(shown), /harbor\.test not in your tenant/); assert.equal(button('mv-ask'), null); assert.equal(askedForHtml(), '');
  await open({ domains: [{ host: H, state: 'verified', mailAt: '2026-12-01T00:00:00Z' }], moves: [move('to', 'done', { doneAt: '2026-12-20T00:00:00Z' })] }); assert.match(words(shown), /in your tenant · mail at Microsoft since/); assert.doesNotMatch(words(shown), /on its way|being copied/);
  service = async () => { throw new Error('no such route'); }; await loadMoves(); assert.deepEqual(lc.moves, [], 'a backend without the route says nothing');
});

test('the business: its domain is in another organization, each person writes the address they have now, and it is asked for', async () => {
  const page = await open({ domains: [away()], answer: c => { page.set([move('to', 'asked')]); return { move: move('to', 'asked') }; } });
  assert.match(words(shown), /harbor\.test in Bridges Industrial's Microsoft organization .* Ask for it, and Bridges Industrial gets an email\. Once they let it go, PragOptics brings it over with its mailboxes and everything in them\./);
  assert.match(words(shown), /riley@gmail\.test @harbor\.test/); assert.equal(attr(tags('input').find(t => attr(t, 'id') === 'licMoveName-u-1'), 'value'), 'riley');
  type('licMoveName-u-1', ' Dee.Brown@harbor.test '); await press('mv-ask');
  assert.deepEqual(sent.filter(c => c.method === 'POST'), [{ method: 'POST', path: `/tenant/moves/${H}`, body: { action: 'ask', people: { [`dee.brown@${H}`]: 'u-1' } } }]);
  assert.match(words(shown), /asked for on December 26, 2026 at 10:00 AM Central.* Bridges Industrial has been emailed\. Nothing changes until they let it go\./);
  assert.equal(attr(tags('input').find(t => attr(t, 'id') === 'licMoveName-u-1'), 'value'), ' Dee.Brown@harbor.test ', 'what was typed stays');
  assert.match(words(shown), /You asked for harbor\.test\./); assert.equal(lc.saidAt[`move:${H}`], H, 'and what the press did is brought into view');
  await press('mv-ask'); assert.match(words(shown), /The addresses are saved\./);
  await press('mv-withdraw'); assert.equal(sent.filter(c => c.body?.action === 'withdraw').length, 0, 'it asks first');
  service = async c => (c.method === 'POST' ? { move: { host: H, step: 'withdrawn' } } : {}); await press('mv-withdraw'); assert.equal(sent.at(-1).body.action, 'withdraw'); assert.ok(button('mv-ask'), 'and it can be asked for again'); assert.match(words(shown), /You took it back\. Nothing was changed\./);
  await open({ domains: [away()], moves: [move('to', 'asked', { told: false })] }); assert.match(words(shown), /Bridges Industrial sees it on its own Licensing tab\. Nothing changes until they let it go\./); assert.doesNotMatch(words(shown), /emailed/);
  await open({ domains: [away()], seats: [] }); assert.match(words(shown), /Turn on mail and give each person their mailbox first/);
});

test('the business reads what is its to do after the other side has looked', async () => {
  const needs = ['dee@harbor.test is a person\'s mailbox, and nobody has a mailbox with that name waiting.', '<img src=x>'];
  await open({ domains: [away()], moves: [move('to', 'asked', { needs })] }); assert.match(words(shown), /Bridges Industrial had a look\. Before it can move, on your side: dee@harbor\.test is a person's mailbox, and nobody has a mailbox with that name waiting\. <img src=x> Everyone keeps the address/); assert.doesNotMatch(shown, /<img/);
  await open({ domains: [away()], moves: [move('to', 'stopped', { needs, why: 'It holds 3 GB' })] }); assert.match(words(shown), /Before it can move, on your side:/);
  await open({ domains: [away()], moves: [move('to', 'asked', { needs: [] })] }); assert.doesNotMatch(words(shown), /had a look/);
});

test('the business: the tenant card opens by itself while its domain is elsewhere, and only then', async () => {
  await open({ domains: [away()] }); assert.match(shown, /data-card="licensing:tenant-connected"[^>]* data-start-open="1"/);
  await open({ domains: [{ host: H, state: 'verified', mailAt: 'x' }] }); assert.doesNotMatch(shown, /data-start-open/);
});

test('the business: somebody whose mailbox comes with a license they bought is asked for the address they keep as well, until it is made', async () => {
  const seat = (l) => ({ userId: 'u-1', email: 'riley@gmail.test', role: 'owner', included: false, mailbox: null, licenses: [l] });
  await open({ domains: [away()], seats: [seat({ lineId: 'p1', productName: 'Exchange Online (Plan 1)', mailbox: 'yes', on: false, address: '', why: '' })] }); assert.match(words(shown), /riley@gmail\.test @harbor\.test/);
  await open({ domains: [away()], seats: [seat({ lineId: 'pbi', productName: 'Power BI Pro', mailbox: 'no', on: false, address: '', why: '' })] }); assert.match(words(shown), /Turn on mail and give each person their mailbox first/);
  await open({ domains: [away()], seats: [seat({ lineId: 'p1', productName: 'Exchange Online (Plan 1)', mailbox: 'yes', on: true, address: 'riley@harbor.test', why: '' })] }); assert.doesNotMatch(words(shown), /riley@gmail\.test @harbor/);
});

test('the business: an organization that is not on PragOptics has to be asked by hand, and the page says where', async () => {
  await open({ domains: [away({ holder: '', holderHere: false })] }); assert.match(words(shown), /Its administrator removes the domain there: Microsoft 365 admin center, Settings, Domains\. Then look again here\./); assert.equal(button('mv-ask'), null); assert.ok(button('tn-dom-add'));
});

test('while its domain is elsewhere or on its way, the page never says a mailbox is being made now, and does not keep asking', async () => {
  const wait = 'harbor.test is still in Bridges Industrial\'s Microsoft organization (the tenant card on the Licensing tab says where that stands). The mailbox is made on it once it is in your tenant.';
  const page = (domains, mine, brought) => { lc.view.account = { businessName: 'Harbor' }; lc.view.hasLicensing = true; lc.view.microsoft = brought ? { tenantId: 't-1' } : { tenantId: 't-1', domainPrefix: 'harbor' }; lc.tn = { tenant: { configured: true, connected: true, tenantId: 't-1', domains }, mine: { seat: true, connected: true, state: 'pending', ...mine } }; return words(phase3Lead(lc.view) + myMailboxHtml()); };
  await open({ domains: [away()] });
  const w = page([away()], { plannedWait: wait }); assert.match(w, /almost ready Your tenant is connected\. harbor\.test is still in Bridges Industrial's Microsoft organization/); assert.match(w, /My mailbox Waiting for your domain to be ready for mail/); assert.doesNotMatch(w, /being made now/i); assert.equal(onItsWay(), true);
  assert.match(page([away()], { plannedWait: wait }, true), /almost ready Your tenant is connected\. harbor\.test is still in/, 'also in a tenant the business brought'); assert.match(page([], { plannedWait: 'Add your own domain' }, true), /Add your domain to it and switch its mail/);
  page([{ host: H, state: 'verified', mailAt: 'x', moving: true }], { plannedWait: wait }); assert.equal(onItsWay(), true);
  assert.match(page([{ host: H, state: 'verified', mailAt: 'x' }], {}), /Your mailbox and your own administrator account are being made now/, 'a mailbox that really is being made says so'); assert.equal(onItsWay(), false);
  assert.doesNotMatch(phase3Lead(Object.assign(lc.view, {})) + (page([away()], { plannedWait: '<img src=x>' }) && phase3Lead(lc.view)), /<img/);
});

test('the business reads where the move stands at every step, and what was held back or could not be copied', async () => {
  const at = async (step, more, d = away()) => { await open({ domains: [d], moves: [move('to', step, more)] }); return words(shown); };
  assert.match(await at('waiting', { startAt: '2026-12-28T16:14:00Z' }), /let go, not started yet .* The move starts by itself on December 28, 2026 at 10:14 AM Central\./);
  assert.match(await at('leaving', { holdAt: '2026-12-28T17:00:00Z', why: 'Microsoft is taking the name out of the old tenant.' }), /on its way to your tenant .*The words of the step\. Microsoft is taking the name out of the old tenant\. Email to it has been waiting at its senders since December 28, 2026 at 11:00 AM Central\. It arrives when the domain does\./); assert.equal(button('mv-withdraw'), null);
  assert.match(await at('stopped', { why: 'Cannot delete a purchased domain' }), /everything is as it was\. Cannot delete a purchased domain\. Bridges Industrial can let it go again/);
  assert.match(await at('declined'), /Bridges Industrial did not let it go\. You can ask again\./); assert.ok(button('mv-ask'));
  const here = { host: H, state: 'verified', mailAt: '2026-12-28T20:00:00Z', mailReady: { ready: true, at: '2026-12-28T19:00:00Z' } };
  assert.match(await at('copying', { openedAt: '2026-12-28T20:00:00Z', copied: 1204, items: 5060 }, here), /ready for mail since .* being copied: 1,204 of 5,060 so far\./);
  assert.match(await at('copying', { openedAt: '2026-12-28T20:00:00Z', copiedAt: '2026-12-28T22:00:00Z', copied: 5058, items: 5060, refused: 2 }, here), /Everything from the old mailboxes is here since December 28, 2026 at 4:00 PM Central: 5,058 emails and other items\. 2 items could not be copied and are still in the old mailbox\./);
  await open({ domains: [here], moves: [move('to', 'making')] }); assert.match(words(shown), /on its way to your tenant/); assert.doesNotMatch(words(shown), /ready for mail since/, 'not called ready while it moves');
});

test('the holder: a card on top says who asks; everything that moves and what stays is read first; letting it go is asked twice', async () => {
  await open({ moves: [move('from', 'asked')], answer: c => (c.method === 'GET' ? { move: LOOK({ startAt: '2099-12-28T16:14:00Z', settledAt: '2099-12-28T16:14:00Z' }) } : { move: move('from', 'waiting', { startAt: '2099-12-28T16:14:00Z', settledAt: '2099-12-28T16:14:00Z', can: { startNow: true, notYet: true } }) }) });
  assert.ok(shown.indexOf('Harbor Outfitters asks for') < shown.indexOf('Your Microsoft tenant'), 'on top'); assert.match(shown, /is-open[^>]* data-card="licensing:move:harbor\.test" data-open="1" data-start-open="1"/, 'and open by itself'); assert.equal(button('mv-letgo'), null, 'nothing is let go unseen');
  await press('mv-look'); const w = words(shown);
  assert.match(w, /What moves, with everything in it 2 .*dee@harbor\.test A person's mailbox 858 MB, 4,200 items nothing else .*support@harbor\.test Shared mailbox 1 MB, 1 item help@harbor\.test/); assert.match(w, /What stays with you 1 .*team@harbor\.test A group\. It stays where it is, with its people and files\./);
  assert.match(w, /it starts by itself on December 28, 2099 at 10:14 AM Central, late in the evening, when the fewest emails are written\. Its DNS has been in the new place for two days then, so no email sent on the old way comes back to its sender\./);
  await press('mv-letgo'); assert.equal(sent.filter(c => c.method === 'POST').length, 0, 'the first press asks'); await press('mv-letgo');
  assert.deepEqual(sent.at(-1), { method: 'POST', path: `/tenant/moves/${H}`, body: { action: 'letgo' } }); assert.match(words(shown), /Harbor Outfitters sees on its own page that you let it go\./); assert.equal(lc.saidAt[`move:${H}`], H); assert.match(words(shown), /You let it go\. It starts by itself on December 28, 2099 at 10:14 AM Central\./);
  assert.match(words(shown), /You can start it now\. What that risks: an email from a mail server that still uses the old DNS comes back to its sender\. By December 28, 2099 at 10:14 AM Central no server does any more\./);
  await press('mv-now'); assert.equal(sent.at(-1).body.at, undefined); await press('mv-now'); assert.deepEqual(sent.at(-1).body, { action: 'letgo', at: 'now' }); assert.match(words(shown), /Its start is now\./);
});

test('the holder: what is in the way is named with whose it is to do, and there is no way to let go until it is gone, also when it turns up at the press', async () => {
  const blocks = [{ side: 'to', code: 'NO_SEAT', words: 'dee@harbor.test has no mailbox waiting.' }, { side: 'from', code: 'LISTS_ON_IT', words: 'A distribution list is on it.' }];
  await open({ moves: [move('from', 'asked')], answer: () => ({ move: LOOK({ blocks }) }) }); await press('mv-look');
  assert.match(words(shown), /Before it can move: For Harbor Outfitters: dee@harbor\.test has no mailbox waiting\. A distribution list is on it\./); assert.equal(button('mv-letgo'), null); assert.ok(button('mv-look'));
  await open({ moves: [move('from', 'asked')], answer: c => { if (c.method === 'GET') return { move: LOOK() }; throw Object.assign(new Error('x'), { status: 409, data: { error: 'dee@harbor.test holds 3 GB.', code: 'TOO_BIG', blocks: [blocks[0]] } }); } });
  await press('mv-look'); await press('mv-letgo'); await press('mv-letgo'); assert.match(words(shown), /dee@harbor\.test holds 3 GB\./); assert.match(words(shown), /Before it can move: For Harbor Outfitters/); assert.equal(button('mv-letgo'), null);
});

test('the holder may say no, take a press back before it has started, and reads the rest of the way until the licenses can come off', async () => {
  await open({ moves: [move('from', 'asked')], answer: () => ({ move: move('from', 'declined') }) }); await press('mv-decline'); assert.equal(sent.length, 0); await press('mv-decline'); assert.equal(sent.at(-1).body.action, 'decline'); assert.match(words(shown), /You said no\. You can still let it go\./); assert.match(words(shown), /Harbor Outfitters sees your answer on its own page\./);
  await open({ moves: [move('from', 'waiting', { startAt: '2026-12-26T16:00:00Z' })], answer: () => ({ move: move('from', 'asked') }) }); assert.match(words(shown), /It starts within a few minutes\./); assert.equal(button('mv-now'), null); await press('mv-notyet'); assert.equal(sent.at(-1).body.action, 'notyet'); assert.ok(button('mv-look')); assert.match(words(shown), /Taken back\. Nothing was changed\./);
  const page = await open({ moves: [move('from', 'holding', { holdAt: '2026-12-28T17:00:00Z' })] }); assert.match(words(shown), /harbor\.test moves to Harbor Outfitters/); assert.match(words(shown), /None of it is lost\./);
  page.set([move('from', 'copying', { openedAt: '2026-12-28T20:00:00Z', copied: 10, items: 5060 })]); await press('mv-again'); assert.match(words(shown), /Leave the old accounts and their licenses as they are until everything has been copied\./);
  page.set([move('from', 'copying', { openedAt: '2026-12-28T20:00:00Z', copiedAt: '2026-12-28T22:00:00Z', copied: 5059, refused: 1 })]); await press('mv-again');
  assert.match(words(shown), /Everything in its mailboxes was copied to Harbor Outfitters by December 28, 2026 at 4:00 PM Central: 5,059 emails and other items\. 1 item could not be copied and is still in your organization\..*take their licenses off in the Microsoft 365 admin center\./);
  await open({ moves: [move('from', 'done', { openedAt: 'x', copiedAt: 'x', doneAt: new Date(Date.now() - 31 * 86400000).toISOString() })] }); assert.equal(askedForHtml(), '', 'a month later the card is gone');
});

test('a move that waits for the late evening alone says so, and names no risk; one whose DNS is still young says what starting now risks, and until when', async () => {
  const when = '2099-12-29T04:00:00Z', settledAt = '2099-12-28T16:14:00Z', can = { startNow: true, notYet: true };
  await open({ moves: [move('from', 'asked')], answer: () => ({ move: LOOK({ startAt: when, settledAt: '' }) }) }); await press('mv-look');
  assert.match(words(shown), /it starts by itself on December 28, 2099 at 10:00 PM Central, late in the evening, when the fewest emails are written\. (?!Its DNS)/);
  await open({ moves: [move('from', 'waiting', { startAt: when, settledAt: null, can })] }); assert.match(words(shown), /You can start it now\. It only waits for the evening, when the fewest emails are written\./); assert.doesNotMatch(words(shown), /risks/);
  await open({ moves: [move('from', 'waiting', { startAt: when, settledAt, can })] }); assert.match(words(shown), /What that risks: an email from a mail server that still uses the old DNS comes back to its sender\. By December 28, 2099 at 10:14 AM Central no server does any more\./);
  // no mailbox on it: nobody's email waits, so no evening is waited for
  await open({ moves: [move('from', 'asked')], answer: () => ({ move: LOOK({ startAt: when, settledAt, mailboxes: [] }) }) }); await press('mv-look'); assert.match(words(shown), /it starts by itself on December 28, 2099 at 10:00 PM Central\. Its DNS has been/);
});

test('who opens a shared mailbox is in the list of what moves, with who stays behind; what a mailbox of the plan may not do is said on both sides', async () => {
  const notes = ["dee@harbor.test opens support@harbor.test today. The mailbox included in the plan (Exchange Online Kiosk) may not open another mailbox at Microsoft; Exchange Online (Plan 1) may."];
  const box = (address, kind, openedBy) => ({ address, name: address, kind, others: [], items: 1, bytes: 1, size: '1 MB', openedBy }), mailboxes = [box('dee@harbor.test', 'person', null), box('support@harbor.test', 'shared', { along: ['dee@harbor.test'], stays: ['cam@bridges.test'] }), box('info@harbor.test', 'shared', { along: [], stays: [] }), box('old@harbor.test', 'shared', 'unread'), box('dmarc@harbor.test', 'shared', { along: [], stays: ['cam@bridges.test', '<img src=x>'] })];
  await open({ moves: [move('from', 'asked')], answer: () => ({ move: LOOK({ notes, mailboxes }) }) }); await press('mv-look'); const w = words(shown);
  assert.match(w, /Opened by/); assert.match(w, /support@harbor\.test .*dee@harbor\.test\. cam@bridges\.test stays with you and cannot open it there\./); assert.match(w, /info@harbor\.test .*nobody/); assert.match(w, /old@harbor\.test .*not read just now/); assert.match(w, /cam@bridges\.test, <img src=x> stay with you and cannot open it there\./); assert.doesNotMatch(shown, /<img/);
  assert.match(w, /What is in a mailbox moves: its emails, calendar, contacts, tasks and notes\. Its settings do not: rules, signatures, automatic replies and who a calendar is shared with are set again in the new one\. The items are Microsoft's own count, hidden entries of its own included; the copy counts what you see in the folders, so its number is lower\./);
  assert.match(w, /Good to know: dee@harbor\.test opens support@harbor\.test today\. The mailbox included in the plan \(Exchange Online Kiosk\) may not open another mailbox/); assert.ok(button('mv-letgo'), 'said, and nothing waits for it');
  for (const step of ['asked', 'waiting']) { await open({ domains: [away()], moves: [move('to', step, { notes, startAt: '2099-12-28T16:14:00Z' })] }); assert.match(words(shown), /Good to know: dee@harbor\.test opens support@harbor\.test today\./, step); }
});

test('while the new organization is tried with a test name, both sides read that nothing has changed yet, and it is never said to start within minutes', async () => {
  const why = 'PragOptics tries the new organization with a test name first (pragoptics-check.harbor.test). Its Exchange does not list the name yet. Nothing changes for the domain until then, and its mail arrives as before.';
  await open({ moves: [move('from', 'waiting', { startAt: '2025-12-26T16:00:00Z', trying: true, why })] });
  assert.match(words(shown), /You let it go\. PragOptics tries Harbor Outfitters's organization first, and the move starts by itself as soon as that is through\. PragOptics tries the new organization with a test name first/); assert.doesNotMatch(words(shown), /within a few minutes/); assert.ok(button('mv-notyet'));
  await open({ domains: [away()], moves: [move('to', 'waiting', { startAt: '2025-12-26T16:00:00Z', trying: true, why })] });
  assert.match(words(shown), /let go, not started yet .*Bridges Industrial has let it go\. PragOptics tries your organization first, and the move starts by itself as soon as that is through\./); assert.doesNotMatch(words(shown), /starts by itself on/); assert.ok(button('mv-withdraw'));
  // a start that is still ahead stays the time that is said
  await open({ moves: [move('from', 'waiting', { startAt: '2099-12-28T16:14:00Z', trying: true, why, can: { startNow: true, notYet: true } })] }); assert.match(words(shown), /It starts by itself on December 28, 2099/); assert.match(words(shown), /Its Exchange does not list the name yet/);
});

test('somebody whose role may not move domains reads it all and has nothing to press', async () => {
  await open({ domains: [away()], can: false }); assert.match(words(shown), /The owner, or a role with Connect your Microsoft tenant and set up its mail, can ask for it\./); assert.equal(button('mv-ask'), null);
});

test('nothing an organization, an address or the service says is taken for markup', async () => {
  const x = '<img src=x onerror=1>';
  for (const o of [{ domains: [away({ holder: x })] }, { domains: [away()], moves: [move('to', 'leaving', { other: x, words: x, why: x })] }, { domains: [away()], seats: [{ userId: 'u"><img', email: x, included: true }] }, { moves: [move('from', 'asked', { other: x, why: x })] }, { moves: [move('from', 'copying', { other: x, openedAt: '2026-12-28T20:00:00Z', copiedAt: '2026-12-28T20:00:00Z' })] }]) { await open(o); assert.doesNotMatch(shown, /<img/); }
  await open({ moves: [move('from', 'asked')], answer: () => ({ move: LOOK({ mailboxes: [{ address: x, name: x, kind: 'person', others: [x], items: 1, size: x }], stays: [{ name: x, address: x, why: x }], blocks: [{ side: 'to', words: x }] }) }) }); await press('mv-look'); assert.doesNotMatch(shown, /<img/); assert.match(shown, /&lt;img/);
});

test('THE OLD LICENSE WITH TEAMS: after the press its holder reads whether the Teams address is off the domain, and that the license may go then; whoever asks for the domain, and a domain nobody uses Teams on, read nothing of it', async () => {
  const startAt = '2099-12-28T16:14:00Z', can = { startNow: true, notYet: true }, off = '2026-12-26T19:05:00Z';
  for (const step of ['waiting', 'lowering']) {
    await open({ moves: [move('from', step, { startAt, can, teams: { who: 'Ann Brown', offAt: null } })] }); assert.match(words(shown), /The Teams address of Ann Brown is being taken off harbor\.test\. Keep the license with Teams until this card says it is off\./, step);
    await open({ moves: [move('from', step, { startAt, can, teams: { who: 'Ann Brown', offAt: off } })] }); assert.match(words(shown), /The Teams address of Ann Brown is off harbor\.test since December 26, 2026 at 1:05 PM Central\. The license with Teams may go now\. A mailbox still needs a license for email until everything has been copied\./, step);
    await open({ moves: [move('from', step, { startAt, can, teams: null })] }); assert.doesNotMatch(words(shown), /Teams/, step);
  }
});

test('THE THIRD CHECK SAYS THE SAME TO EVERYBODY: "Ready" is checked once the owner\'s mailbox is made, for the owner and for whoever runs it for them', async () => {
  const seat = state => ({ userId: 'u-9', email: 'dee@mail.test', role: 'owner', included: true, mailbox: { state, address: '' } });
  const as = (permissions, mine) => { lc.view.permissions = permissions; lc.tn = { ...lc.tn, mine }; return setupDone(); };
  for (const [state, done] of [['waiting-domain', false], ['pending', false], ['ready', true], ['failed', true]]) {
    await open({ seats: [seat(state)] });
    assert.equal(as({ isOwner: true }, { seat: true, state }), done, `${state}, the owner reads it`);
    assert.equal(as({ isOwner: false, canAssign: true }, { seat: false }), done, `${state}, a Live Agent reads it, who has no mailbox there`);
    assert.equal(as({ isOwner: false }, { seat: true, state: 'ready' }), done, `${state}, an administrator reads it whose own mailbox is made`);
  }
  await open({ seats: [] }); assert.equal(as({ isOwner: false }, { seat: false }), true, 'nobody has a mailbox to wait for');
});

test('THE BOX SHOWS THE ADDRESS THAT IS SAVED, also after the page was loaded again: a press on Save the addresses never puts the sign-in name in its place', async () => {
  const seat = { userId: 'u-1', email: 'riley@gmail.test', role: 'owner', included: true, mailName: 'dee.brown', mailbox: { state: 'waiting-tenant', address: '' } };
  await open({ domains: [away()], moves: [move('to', 'asked')], seats: [seat], answer: () => ({ move: move('to', 'asked') }) });
  assert.equal(attr(tags('input').find(t => attr(t, 'id') === 'licMoveName-u-1'), 'value'), 'dee.brown');
  await press('mv-ask'); assert.deepEqual(sent.find(c => c.method === 'POST').body.people, { [`dee.brown@${H}`]: 'u-1' });
});

test('before the holder lets a domain go it reads that whatever sends as its addresses stops: a flow, a printer; a domain without a mailbox says nothing of it', async () => {
  const says = /Anything in your organization that sends email as one of these addresses, such as a Power Automate flow or a printer, can no longer do so once the domain has left\. Give it another sender before then\./;
  for (const [mailboxes, said] of [[LOOK().mailboxes, true], [[], false]]) { await open({ moves: [move('from', 'asked')], answer: () => ({ move: LOOK({ mailboxes }) }) }); await press('mv-look'); assert.equal(says.test(words(shown)), said); }
});

test('the line under the head says what the person looking may do: a Live Agent reads the tenant, its mail and its domains, and that the owner buys', () => {
  const agent = { isOwner: false, canRequest: true, canAssign: true, canManageDomainsMail: true };
  assert.equal(roleLine({ eligible: true }, agent), 'You can connect the Microsoft tenant and set up its mail and domains, give out mailboxes and licenses and ask the owner to buy, change or end licenses. The owner decides the rest.');
  assert.equal(roleLine({ eligible: true }, { isOwner: false, canRequest: true }), 'You can ask the owner to buy, change or end licenses. The owner decides the rest.');
  assert.equal(roleLine({ eligible: true }, { ...agent, isOwner: true }), ''); assert.match(roleLine({ eligible: true }, { isOwner: false }), /^You can see licensing here\./);
});
