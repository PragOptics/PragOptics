// Licensing's two lists, Your licenses and Mailboxes (2026-12-24, PO-0044): drawn and pressed through the page's own code.
// Each is the panel's one list; where a row stands (its tag, its group, the card's count) comes from one answer; a row stays
// one line until its icon is pressed; and what a press did is said under the row it was on. Every press below is made on a
// button that is on the page as drawn, and goes through the tab's own click listener to a stand-in for the service.
// The licenses and team seats are in the shapes GET /environment/licensing answers (backend auth/licensing.js describe).

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bindLicensingActions, mailboxesHtml, mailboxStanding } from '../src/account/licensing.js';
import { licensesHtml, licenseStanding, seatsEnter } from '../src/account/licensingOrders.js';
import { requestsHtml } from '../src/account/licensingRequests.js';
import { lc, st, showAnswers } from '../src/account/licensingShared.js';
import { disarm } from '../src/account/cards.js';
import { LICENSES_LIST, MAILBOXES_LIST } from '../src/account/customerLists.js';
import { rememberListFilter, rememberListView } from '../src/account/recordList.js';
import { esc } from '../src/ui/words.js';

const src = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const DAY = 86400000, ahead = days => new Date(Date.now() + days * DAY).toISOString();
const dateWord = iso => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/* ---------- what the service answers ---------- */

const lic = (id, productName, status, statusText, more = {}) => ({
  id, productName, sku: `SKU-${id}`, status, statusText, quantity: 6, pendingQuantity: null, pendingAt: null, billingTerm: 'Monthly', termWord: 'month to month', listCents: 1000,
  delayed: false, cancelAt: null, commitmentMonths: 1, commitmentEndsAt: null, included: false, endedFor: '', mailbox: 'no', endsIfEndedAt: ahead(20), priceText: '', canKeep: false, holders: [], free: 6, ...more
});
const held = (...emails) => emails.map(email => ({ userId: `u-${email.split('@')[0]}`, email }));
const LICENSES = () => [
  lic('kiosk', 'Exchange Online Kiosk', 'ACTIVE', 'Active.', { included: true }),
  lic('std', 'Microsoft 365 Business Standard', 'ACTIVE', 'Active.', { mailbox: 'yes', billingTerm: 'Annual', termWord: 'billed yearly', listCents: 15000, holders: held('lee@x.test', 'sam@x.test'), free: 4 }),
  lic('pbi', 'Power BI Pro', 'ACTIVE', 'Active.', { quantity: 3, free: 3 }),
  lic('e3', 'Microsoft 365 E3', 'ORDERED', 'Being set up. This usually takes a few hours.', { mailbox: 'yes' }),
  lic('plan', 'Planner Plan 1', 'PAID', 'Paid, ordering from Microsoft.', { free: 1 }),
  lic('copilot', 'Microsoft 365 Copilot', 'ENDING', 'Ends on November 30, 2030. It stays usable until then.', { cancelAt: ahead(300), canKeep: true, holders: held('lee@x.test'), free: 0, quantity: 2 }),
  lic('visio', 'Visio Plan 2', 'ENDING', 'Ends on January 3, 2030: its payment failed. It stays usable until then. $30.00 is owed for Visio Plan 2, the rest of its term.', { cancelAt: ahead(9), endedFor: 'unpaid', holders: held('pat@x.test'), quantity: 2 }),
  lic('project', 'Project Plan 3', 'CANCELED', 'Ended.', { quantity: 2 }),
  lic('defender', 'Microsoft Defender for Business', 'FAILED', 'Microsoft refused this order: the tenant already holds the most seats it allows.', { quantity: 5 })
];
const seat = (name, role, more = {}) => ({ userId: `u-${name}`, email: `${name}@x.test`, role, status: 'ACTIVE', included: false, mailbox: null, licenses: [], ...more });
const holds = (lineId, productName, mailbox = 'no') => [{ lineId, productName, mailbox }];
const SEATS = () => [
  seat('dee', 'member'), seat('jo', 'member', { status: 'SUSPENDED' }), seat('noa', 'member'),
  seat('sam', 'developer', { included: true, mailbox: { state: 'waiting-license', address: '', text: "Waiting for Microsoft's license" } }),
  seat('fay', 'member', { included: true, mailbox: { state: 'failed', address: '', text: 'Not made yet. We are looking into it.' } }),
  seat('lee', 'member', { licenses: holds('std', 'Microsoft 365 Business Standard', 'yes') }),
  seat('kai', 'member', { licenses: holds('e3', 'Microsoft 365 E3', 'yes') }),
  seat('pat', 'admin', { licenses: holds('visio', 'Visio Plan 2') }),
  seat('riley', 'owner', { included: true, mailbox: { state: 'ready', address: 'riley@harbor.test', text: '' } })
];
const none = { isOwner: false, readOnly: false, canOpenAccount: false, canNameTenant: false, canTurnOnMail: false, canBuy: false, canRequest: false, canAssign: false, canAccept: false, canAskForMailbox: false, canDecline: false };
const ROLES = {
  owner: { id: 'u-riley', may: { ...none, isOwner: true, canBuy: true, canAssign: true, canTurnOnMail: true, canDecline: true } },
  agent: { id: 'u-agent', may: { ...none, canRequest: true, canAssign: true } },
  member: { id: 'u-dee', may: { ...none, canAskForMailbox: true } }
};
const ask = (id, kind, payload, by) => ({ id, kind, payload, status: 'PENDING', summary: 'as the service words it', requestedBy: { userId: `u-${by}`, email: `${by}@x.test` } });

/* ---------- the page, as far as a press needs one ---------- */

const listeners = {}, sent = [];
let role = 'owner', view, reqs, service, shown = '', elements = new Map();
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? m[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&') : null; };
const tagsOf = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) || [];
/** A button drawn on the page, as an element a press lands on; the same one until the page is drawn again. */
function element(tag) {
  const el = {
    dataset: {}, innerHTML: '', attrs: new Map(), classes: new Set((attr(tag, 'class') || '').split(/\s+/).filter(Boolean)), disabled: /\sdisabled\b/.test(tag),
    setAttribute(k, v) { this.attrs.set(k, v); }, getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : attr(tag, k); }, removeAttribute(k) { this.attrs.set(k, null); }, hasAttribute(k) { return this.getAttribute(k) != null; },
    querySelector: () => null, after(n) { this.nextElementSibling = n; n.remove = () => { this.nextElementSibling = null; }; }, parentElement: { tagName: 'SPAN', after() {} }, remove() {}, contains(n) { return n === this; }, closest(sel) { return sel === '[data-lic-action]' ? this : null; }
  };
  el.classList = { add: c => el.classes.add(c), remove: c => el.classes.delete(c), contains: c => el.classes.has(c) };
  for (const [, k, v] of tag.matchAll(/\bdata-([a-z-]+)="([^"]*)"/g)) el.dataset[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v.replaceAll('&quot;', '"').replaceAll('&amp;', '&');
  return el;
}
function button(action, row = '') {
  const tag = tagsOf(shown, 'button').find(t => attr(t, 'data-lic-action') === action && (!row || attr(t, 'data-line') === row || attr(t, 'data-user') === row));
  if (!tag) return null;
  if (!elements.has(tag)) elements.set(tag, element(tag));
  return elements.get(tag);
}
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
async function press(action, row = '') {
  const btn = button(action, row);
  assert.ok(btn, `${action} ${row} is on the page`); assert.equal(btn.disabled, false, `${action} ${row} can be pressed`);
  for (const f of listeners.click) f({ target: btn, preventDefault() {} });
  await settle();
  return btn;
}
function type(id, value) {
  const field = [...tagsOf(shown, 'input'), ...tagsOf(shown, 'select')].find(t => attr(t, 'id') === id);
  assert.ok(field, `${id} is on the page`); assert.match(field, / data-keep\b/, 'what is typed there is kept');
  for (const f of listeners.input) f({ target: { id, value, type: 'text', closest: sel => (sel === '#licBody' ? {} : null), hasAttribute: n => n === 'data-keep' } });
  st.paint();
}

globalThis.CSS ||= { escape: String };
const stored = new Map(); globalThis.localStorage = { getItem: k => stored.get(k) ?? null, setItem: (k, v) => { stored.set(k, String(v)); }, removeItem: k => { stored.delete(k); } };
globalThis.document = {
  addEventListener: (name, f) => { (listeners[name] ||= []).push(f); }, createElement: () => element('<button>'),
  // a field as it is drawn, with the value it is drawn with
  getElementById: id => { const tag = [...tagsOf(shown, 'input'), ...tagsOf(shown, 'select')].find(t => attr(t, 'id') === id); return tag ? { id, value: attr(tag, 'value') ?? '', focus() {} } : null; },
  querySelector: sel => { const m = /^\[data-lic-action="([^"]+)"\]\[data-line="([^"]+)"\]$/.exec(sel); return m ? button(m[1], m[2]) : null; }
};
st.D = {
  escapeHtml: esc, friendlyError: (_e, words) => words, cachedPing: () => ({ user: { userId: ROLES[role].id, email: `${ROLES[role].id.slice(2)}@x.test` } }),
  apiFetch: async (address, o = {}) => { const call = { method: o.method || 'GET', path: new URL(address).pathname.split('/licensing')[1], body: JSON.parse(o.body || '{}') }; sent.push(call); return (await service(call)) || {}; }
};
bindLicensingActions(st.D);
const refused = (message, data = {}) => Object.assign(new Error(message), { status: 409, data: { error: message, ...data } });
const said = () => sent.map(c => `${c.method} ${c.path}`);

/** Draws the two cards for this role over what the service holds now. */
function open(as = 'owner', { filter = {} } = {}) {
  role = as; lc.view = null;
  Object.assign(lc, { busy: '', busyWord: '', draft: {}, err: {}, links: {}, notes: {}, seatQuote: {}, asking: null, saidAt: {}, allHolders: {} });
  st.paint = () => { elements = new Map(); shown = lc.view ? licensesHtml() + mailboxesHtml() : ''; };
  st.load = async () => { lc.view = { eligible: true, hasLicensing: true, account: { id: 'a1' }, mail: { state: 'on', text: 'On.' }, microsoft: {}, lane: null, permissions: ROLES[as].may, licenses: structuredClone(view.licenses), seats: structuredClone(view.seats) }; lc.reqs = structuredClone(reqs); };
  for (const [list, value] of Object.entries({ [LICENSES_LIST]: 'now', [MAILBOXES_LIST]: 'all', ...filter })) rememberListFilter(list, value);
  return st.load().then(() => { st.paint(); return shown; });
}
beforeEach(() => { disarm(); sent.length = 0; view = { licenses: LICENSES(), seats: SEATS() }; reqs = []; service = async () => ({}); });

/* ---------- reading what is drawn ---------- */

/** One card's list, group by group: { heading: [row, …] }, a row being its own line and the lines under it. */
function groups(html, list) {
  const at = html.indexOf(`data-list="${list}"`); assert.ok(at >= 0, `the list ${list} is drawn`);
  const next = html.indexOf('<div class="ev-labels ', at), part = html.slice(at, next < 0 ? undefined : next), out = {};
  for (const m of part.matchAll(/<section class="ev-label-group"[^>]*aria-label="([^"]*)"[^>]*>([\s\S]*?)<\/section>/g)) {
    const rows = m[2].slice(m[2].indexOf('<tbody')).split(/(?=<tr\b)/).filter(r => r.startsWith('<tr'));
    out[m[1]] = Object.assign(rows.filter(r => !/ev-subrow/.test(r)).map(r => { const i = rows.indexOf(r); let j = i + 1; while (j < rows.length && /ev-subrow/.test(rows[j])) j++; return { row: r, under: rows.slice(i + 1, j).join('') }; }), { head: (m[2].match(/<thead[\s\S]*?<\/thead>/) || [''])[0] });
  }
  return out;
}
const words = html => html.replace(/<[^>]*>/g, ' ').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const licenseRow = name => Object.values(groups(shown, LICENSES_LIST)).flat().find(r => words(r.row).startsWith(name));
const personRow = email => Object.values(groups(shown, MAILBOXES_LIST)).flat().find(r => words(r.row).startsWith(email));
const icons = r => tagsOf(r.row, 'button').map(t => attr(t, 'data-lic-action'));

/* ---------- Your licenses ---------- */

test('where a license stands is one answer: its group, its tag, and only what the tag has not said yet', () => {
  lc.view = { lane: null };
  const past = new Date(Date.now() - DAY).toISOString();
  const cases = [
    ['works', lic('a', 'A', 'ACTIVE', 'Active.'), 'active', 'active', 'is-verified', ''],
    ['works, with a word from the service', lic('a', 'A', 'ACTIVE', 'Active. Microsoft renews it on January 3.'), 'active', 'active', 'is-verified', 'Microsoft renews it on January 3.'],
    ['ends later', lic('a', 'A', 'ENDING', 'Ends on March 1, 2030.', { cancelAt: ahead(5) }), 'ending', 'ending', 'is-pending', 'Ends on March 1, 2030.'],
    ['ends because its payment failed', lic('a', 'A', 'ENDING', 'Ends on March 1, 2030: its payment failed.', { cancelAt: ahead(5), endedFor: 'unpaid' }), 'ending', 'payment failed', 'is-bad', 'Ends on March 1, 2030: its payment failed.'],
    ['ended by Microsoft', lic('a', 'A', 'ENDING', 'Microsoft cancelled it.', { cancelAt: ahead(5), endedFor: 'provider' }), 'ending', 'cancelled at Microsoft', 'is-bad', 'Microsoft cancelled it.'],
    ['its last day has come', lic('a', 'A', 'ENDING', 'Ended.', { cancelAt: past }), 'past', 'ended', 'is-quiet', ''],
    ['its account is closed', lic('a', 'A', 'ENDING', 'Ended with the account.', { cancelAt: ahead(5), endedFor: 'closed' }), 'past', 'ended', 'is-bad', 'Ended with the account.'],
    ['over', lic('a', 'A', 'CANCELED', 'Ended.'), 'past', 'ended', 'is-quiet', ''],
    ['never bought', lic('a', 'A', 'FAILED', 'Microsoft refused this order.'), 'past', 'not completed', 'is-bad', 'Microsoft refused this order.'],
    ['charging', lic('a', 'A', 'CHARGING', 'Charging your card.'), 'setup', 'charging', 'is-pending', 'Charging your card.'],
    ['paid', lic('a', 'A', 'PAID', 'Paid, ordering from Microsoft.'), 'setup', 'ordering', 'is-pending', 'Paid, ordering from Microsoft.'],
    ['ordered', lic('a', 'A', 'ORDERED', 'Being set up. This usually takes a few hours.'), 'setup', 'being set up', 'is-pending', 'This usually takes a few hours.'],
    ['ordered and late', lic('a', 'A', 'ORDERED', 'This order is delayed. We are working on it.', { delayed: true }), 'setup', 'delayed', 'is-bad', 'This order is delayed. We are working on it.'],
    ['a status this page does not know', lic('a', 'A', 'PARKED', 'Parked.'), 'setup', 'parked', 'is-pending', '']
  ];
  for (const [what, l, state, word, tone, why] of cases) assert.deepEqual(licenseStanding(l), { state, word, tone, why }, what);
  // the test lane says its note once, on the page's banner, not under every license
  lc.view = { lane: { test: true, note: 'Test lane: nothing is bought' } };
  assert.equal(licenseStanding(lic('a', 'A', 'ACTIVE', 'Active. Test lane: nothing is bought.')).why, '');
});

test('the licenses are one list: in groups, the ones held now first, the count of the card the same', async () => {
  await open('owner');
  const g = groups(shown, LICENSES_LIST);
  assert.deepEqual(Object.entries(g).map(([k, rows]) => [k, rows.map(r => words(r.row).split(' SKU-')[0])]), [['Being set up', ['Microsoft 365 E3', 'Planner Plan 1']], ['Active', ['Microsoft 365 Business Standard', 'Power BI Pro']], ['Ending', ['Microsoft 365 Copilot', 'Visio Plan 2']]]);
  assert.match(words(shown), /Your licenses 25 license seats across 6 licenses/, 'a past license is not counted, and the mailbox that comes with the plan is not a bought license');
  assert.match(words(shown), /Current \(6\) Past \(2\) All \(8\)/);
  assert.equal(words(licenseRow('Microsoft 365 Business Standard').row), 'Microsoft 365 Business Standard SKU-std active 6 2 of 6 $150.00 a license seat a year billed yearly');
  assert.match(words(licenseRow('Visio Plan 2').under), /^Ends on January 3, 2030: its payment failed\..*\$30\.00 is owed for Visio Plan 2/);
  await open('owner', { filter: { [LICENSES_LIST]: 'past' } });
  assert.deepEqual(Object.keys(groups(shown, LICENSES_LIST)), ['Past']); assert.match(words(licenseRow('Microsoft Defender for Business').under), /tenant already holds the most seats it allows/);
  await open('owner', { filter: { [LICENSES_LIST]: 'all' } });
  assert.deepEqual(Object.keys(groups(shown, LICENSES_LIST)), ['Being set up', 'Active', 'Ending', 'Past']);
  view.licenses = view.licenses.filter(l => !['CANCELED', 'FAILED'].includes(l.status));
  await open('owner', { filter: { [LICENSES_LIST]: 'past' } });
  assert.doesNotMatch(words(shown), /Current \(/, 'nothing is past: there is nothing to choose between'); assert.equal(Object.keys(groups(shown, LICENSES_LIST)).length, 3);
  view.licenses = view.licenses.slice(0, 1); await open('owner');
  assert.match(words(shown), /Your licenses none yet/); assert.match(words(shown), /No licenses bought yet\./);
});

test('a license is one line until an icon is pressed; one thing is open at a time, and the same press closes it', async () => {
  await open('owner');
  assert.doesNotMatch(shown, /licQty-|licGive-|nothing is refunded\.<\/div>|class="lic-line/, 'no form stands under any license');
  assert.deepEqual(icons(licenseRow('Microsoft 365 Business Standard')), ['open-people', 'open-seats', 'open-end']);
  await press('open-people', 'std');
  assert.match(licenseRow('Microsoft 365 Business Standard').under, /licGive-std/); assert.equal((shown.match(/class="lic-line is-asking"/g) || []).length, 1);
  // the icon whose line is open is lit, and has no bubble: the pointer is on it, and a bubble covers what it opened
  const lit = tagsOf(shown, 'button').filter(t => attr(t, 'aria-expanded') === 'true');
  assert.deepEqual(lit.map(t => [attr(t, 'data-lic-action'), attr(t, 'data-line'), attr(t, 'data-tip'), /\bis-on\b/.test(attr(t, 'class'))]), [['open-people', 'std', null, true]]);
  assert.ok(attr(tagsOf(shown, 'button').find(t => attr(t, 'data-lic-action') === 'open-seats'), 'data-tip'), 'the closed ones keep theirs');
  await press('open-seats', 'pbi');
  assert.doesNotMatch(shown, /licGive-std/); assert.match(licenseRow('Power BI Pro').under, /licQty-pbi/);
  await press('open-seats', 'pbi'); assert.doesNotMatch(shown, /licQty-pbi/);
  assert.deepEqual(sent.filter(c => c.method !== 'GET'), [], 'opening and closing asks the service nothing');
});

test('a license nobody can act on shows no icon, and a group with none has no actions column', async () => {
  await open('owner', { filter: { [LICENSES_LIST]: 'all' } });
  const g = groups(shown, LICENSES_LIST);
  assert.deepEqual(icons(licenseRow('Planner Plan 1')), [], 'ordered at Microsoft right now'); assert.match(g['Being set up'].head, /ev-actions-head/);
  assert.deepEqual(g.Past.map(icons), [[], []]); assert.doesNotMatch(g.Past.head, /ev-actions-head/); assert.doesNotMatch(g.Past[0].row, /ev-actions-cell/);
});

test('more license seats: the charge is read first, the number stays in view while it asks, and the second press sends exactly that charge', async () => {
  await open('owner'); await press('open-seats', 'std');
  const under = () => licenseRow('Microsoft 365 Business Standard').under;
  // buttons.css hides the rest of a button's own row while it asks: the number box is not in that row
  assert.match(under(), /<div class="lic-line-in"><input [^>]*id="licQty-std"[^>]*><span class="act-row"><button [^>]*data-lic-action="seats"/);
  assert.equal(attr(tagsOf(under(), 'button').find(t => attr(t, 'data-lic-action') === 'seats'), 'data-tip'), null, 'its bubble covered the sentence under it');
  assert.match(words(under()), /More are charged now, for the rest of the period\. Fewer start on Microsoft's renewal date/);
  await press('seats', 'std'); assert.match(words(under()), /Microsoft 365 Business Standard has 6 license seats already\./); assert.deepEqual(said(), []);
  type('licQty-std', '0'); await press('seats', 'std'); assert.match(words(under()), /License seats are a whole number from 1 to 500\./); assert.deepEqual(said(), []);
  type('licQty-std', '8');
  service = async c => (/quote$/.test(c.path) ? { quote: { kind: 'seats', quantity: 8, from: 6, subtotalCents: 30000, taxCents: 2475, totalCents: 32475, perPeriodCents: 120000, prorationDate: 77, periodEnd: '2030-10-27T00:00:00.000Z' } } : {});
  await press('seats', 'std');
  assert.deepEqual(said(), ['POST /licenses/std/quote'], 'nothing is charged by the first press'); assert.deepEqual(sent[0].body, { quantity: 8 });
  const asking = button('seats', 'std');
  assert.equal(asking.dataset.armed, '1'); assert.match(asking.innerHTML, /Add 2\? Charge \$324\.75/);
  assert.match(words(under()), /Charged now when you confirm: \$324\.75 .*for 2 more license seats from today to October 27, 2030\. From then, \$1,200\.00.* every year\./);
  // Enter in the box never confirms a charge
  const enter = more => seatsEnter({ key: 'Enter', preventDefault() {}, target: { id: 'licQty-std', closest: s => (s === '.lic-line-in' ? { querySelector: () => ({ ...asking, dataset: asking.dataset, click: () => { sent.push({ method: 'CLICK', path: '' }); } }) } : null) }, ...more });
  enter({}); assert.deepEqual(said(), ['POST /licenses/std/quote']);
  service = async c => { if (c.method === 'PUT') { view.licenses.find(l => l.id === 'std').quantity = 8; return { license: { quantity: 8 } }; } return {}; };
  await press('seats', 'std');
  assert.deepEqual(said().slice(1), ['PUT /licenses/std']); assert.deepEqual(sent[1].body, { quantity: 8, expectedTotalCents: 32475, prorationDate: 77 });
  assert.match(words(under()), /^Microsoft 365 Business Standard: 8 license seats, applied now\. Your card was charged \$324\.75\.$/, 'said under that license, and the box is closed');
  assert.equal((shown.match(/applied now/g) || []).length, 1, 'once');
});

test('a number changed after the charge was asked for is asked again, never confirmed by the press that was waiting', async () => {
  await open('owner'); await press('open-seats', 'std'); type('licQty-std', '8');
  service = async c => (/quote$/.test(c.path) ? { quote: { kind: 'seats', quantity: 8, from: 6, subtotalCents: 30000, taxCents: 0, totalCents: 30000, perPeriodCents: 120000, prorationDate: 77 } } : {});
  await press('seats', 'std');
  const btn = button('seats', 'std'); assert.match(btn.innerHTML, /Add 2\?/);
  lc.draft['licQty-std'] = '3';   // typed: nothing is drawn again while a person types
  await press('seats', 'std');
  assert.deepEqual(said(), ['POST /licenses/std/quote'], 'nothing is lowered'); assert.match(btn.innerHTML, /Lower to 3\?/);
  await press('seats', 'std'); assert.deepEqual(sent.at(-1), { method: 'PUT', path: '/licenses/std', body: { quantity: 3 } });
});

test('another number typed while the charge is asked: the question goes, and the sentence under the box is about the number in it', async () => {
  await open('owner'); await press('open-seats', 'std'); type('licQty-std', '8');
  service = async c => (/quote$/.test(c.path) ? { quote: { kind: 'seats', quantity: 8, from: 6, subtotalCents: 30000, taxCents: 0, totalCents: 30000, perPeriodCents: 120000, prorationDate: 77 } } : {});
  await press('seats', 'std');
  const btn = button('seats', 'std'), says = { innerHTML: '' }; assert.match(btn.innerHTML, /Add 2\? Charge \$300\.00/);
  const typed = value => { for (const f of listeners.input) f({ target: { id: 'licQty-std', value, type: 'number', hasAttribute: n => n === 'data-keep', closest: sel => (sel === '#licBody' ? {} : sel === '.lic-line' ? { parentElement: { querySelector: q => (q === '.lic-charge' ? says : null) } } : null) } }); };
  typed('3'); assert.equal(btn.dataset.armed, undefined); assert.doesNotMatch(btn.innerHTML, /Charge/); assert.match(says.innerHTML, /^More are charged now, for the rest of the period\./);
  typed('8'); assert.match(words(says.innerHTML), /^Charged now when you confirm: \$300\.00 .*for 2 more license seats/, 'the number the charge was read for');
  assert.deepEqual(said(), ['POST /licenses/std/quote'], 'typing asks the service nothing');
  service = null; await open('agent'); await press('open-seats', 'std'); typed('9'); assert.equal(says.innerHTML, 'The owner is asked, and you are emailed the answer.');
});

test('Enter in a number box presses its button once; a held key and any other box are left alone', () => {
  let pressed = 0, stopped = 0;
  const btn = { dataset: {}, click: () => { pressed++; } }, at = (id, more = {}) => ({ key: 'Enter', preventDefault: () => { stopped++; }, target: { id, closest: s => (s === '.lic-line-in' ? { querySelector: q => (q === '[data-lic-action]' ? btn : null) } : null) }, ...more });
  seatsEnter(at('licQty-std')); assert.equal(pressed, 1);
  seatsEnter(at('licQty-std', { repeat: true })); assert.equal(pressed, 1, 'held down');
  btn.dataset.armed = '1'; seatsEnter(at('licQty-std')); assert.equal(pressed, 1, 'it is asking for the charge'); assert.equal(stopped, 3);
  delete btn.dataset.armed; seatsEnter(at('licCatQ')); seatsEnter({ ...at('licQty-std'), key: 'a' }); assert.equal(pressed, 1); assert.equal(stopped, 3);
  assert.ok(listeners.keydown.includes(seatsEnter), 'the tab listens for it');
});

test('End asks on a line under the license; Keep it changes nothing; End it ends it, and the answer follows the license to its new group', async () => {
  await open('owner');
  const on = dateWord(view.licenses.find(l => l.id === 'pbi').endsIfEndedAt);
  assert.equal(button('open-end', 'pbi').getAttribute('data-tip'), `End it on ${on}, the end of what was paid for`);
  await press('open-end', 'pbi');
  assert.equal(words(licenseRow('Power BI Pro').under), `End Power BI Pro on ${on}, the end of what was paid for? It is billed and usable until then; nothing is refunded. End it Keep it`);
  await press('asking-no'); assert.doesNotMatch(shown, /data-lic-action="end"/); assert.deepEqual(said(), []);
  await press('open-end', 'pbi');
  service = async c => { if (c.method !== 'DELETE') return {}; Object.assign(view.licenses.find(l => l.id === 'pbi'), { status: 'ENDING', statusText: `Ends on ${on}.`, cancelAt: ahead(20), canKeep: true }); return { license: { cancelAt: ahead(20) } }; };
  await press('end', 'pbi'); assert.equal(said()[0], 'DELETE /licenses/pbi');
  const g = groups(shown, LICENSES_LIST), row = g.Ending.find(r => words(r.row).startsWith('Power BI Pro'));
  assert.ok(row, 'it is with the licenses that are ending'); assert.match(words(row.under), /Keep it.*Power BI Pro ends on .* It is billed and usable until then; nothing is refunded\./);
  assert.equal(button('open-seats', 'pbi'), null, 'an ending license is not changed'); assert.equal(button('open-end', 'pbi'), null);
  service = async c => { if (/keep$/.test(c.path)) Object.assign(view.licenses.find(l => l.id === 'pbi'), { status: 'ACTIVE', statusText: 'Active.', cancelAt: null, canKeep: false }); return {}; };
  await press('keep', 'pbi'); assert.match(words(groups(shown, LICENSES_LIST).Active.find(r => words(r.row).startsWith('Power BI Pro')).under), /^Power BI Pro continues; it no longer ends\.$/);
});

test('the people with a license: the first eight, the rest on a press; nobody chosen gives it to nobody; taking it back asks first', async () => {
  const std = view.licenses.find(l => l.id === 'std');
  Object.assign(std, { quantity: 40, free: 3, holders: Array.from({ length: 37 }, (_, i) => ({ userId: `u-p${i + 1}`, email: `p${i + 1}@x.test` })) });
  await open('owner'); await press('open-people', 'std');
  const under = () => licenseRow('Microsoft 365 Business Standard').under, takes = () => tagsOf(under(), 'button').filter(t => attr(t, 'data-lic-action') === 'holder-take').length;
  assert.equal(takes(), 8); assert.match(words(under()), /Show all 37 people/);
  await press('holders-all', 'std'); assert.equal(takes(), 37); assert.match(words(under()), /Show fewer/); await press('holders-all', 'std'); assert.equal(takes(), 8);
  assert.match(under(), /<option value="">Choose a person<\/option>/, 'no person is chosen for the owner'); assert.doesNotMatch(under(), /selected/);
  assert.doesNotMatch(under(), /<option value="u-jo"/, 'a suspended person is not offered');
  await press('holder-give', 'std'); assert.deepEqual(said(), []); assert.match(words(under()), /Choose the person to give it to\.$/);
  type('licGive-std', 'u-dee');
  service = async c => { if (c.method === 'POST') { std.holders.push({ userId: 'u-dee', email: 'dee@x.test' }); std.free = 2; } return {}; };
  await press('holder-give', 'std'); assert.deepEqual(said(), ['POST /licenses/std/holders/u-dee']); assert.match(words(under()), /Microsoft 365 Business Standard given to dee@x\.test\.$/); assert.match(licenseRow('Microsoft 365 Business Standard').row, /38 of 40/);
  const btn = await press('holder-take', 'u-p1'); assert.equal(btn.dataset.armed, '1'); assert.equal(sent.length, 1, 'the first press asks');
  await press('holder-take', 'u-p1'); assert.equal(said()[1], 'DELETE /licenses/std/holders/u-p1');
});

test('a refusal is said under the license it was about, in the service\'s words, and goes with the next press', async () => {
  await open('owner'); await press('open-end', 'pbi');
  service = async () => { throw refused('Microsoft is still setting this license up. Try again in an hour.'); };
  await press('end', 'pbi');
  assert.match(licenseRow('Power BI Pro').under, /class="acct-error" role="alert">Microsoft is still setting this license up\./); assert.equal((shown.match(/class="acct-error"/g) || []).length, 1);
  await press('open-people', 'std'); assert.doesNotMatch(shown, /class="acct-error"/);
});

test('someone who may only ask: the owner is asked, the row says it once, and asking twice is answered', async () => {
  await open('agent');
  assert.deepEqual(icons(licenseRow('Power BI Pro')), ['open-people', 'open-seats', 'ask-end']);
  await press('open-seats', 'pbi'); assert.match(words(licenseRow('Power BI Pro').under), /Ask the owner The owner is asked, and you are emailed the answer\./); assert.doesNotMatch(shown, /data-lic-action="seats"/);
  type('licQty-pbi', '5');
  service = async c => { if (c.method === 'POST') reqs = [ask('r1', 'license.seats', { lineId: 'pbi', quantity: 5 }, 'agent')]; return { request: { summary: 'Add license seats' } }; };
  await press('ask-seats', 'pbi');
  assert.deepEqual(sent[0], { method: 'POST', path: '/requests', body: { kind: 'license.seats', payload: { lineId: 'pbi', quantity: 5 } } });
  assert.equal(words(licenseRow('Power BI Pro').under), "Asked for 5 license seats. It waits for the owner's approval, and you are emailed the answer."); assert.doesNotMatch(shown, /Sent to the owner/);
  service = async () => ({ duplicate: true, request: { summary: 'Add license seats' } });
  await press('open-seats', 'pbi'); type('licQty-pbi', '5'); await press('ask-seats', 'pbi');
  assert.match(words(licenseRow('Power BI Pro').under), /You asked for this already\. It is waiting for the owner/);
  service = async c => { if (c.method === 'POST') reqs = [...reqs, ask('r2', 'license.end', { lineId: 'std' }, 'agent')]; return {}; };
  await press('ask-end', 'std'); assert.equal(sent.at(-1).body.kind, 'license.end'); assert.match(words(licenseRow('Microsoft 365 Business Standard').under), /^Asked to end it\. It waits/);
});

test('a member sees who has a license and nothing to press beyond that', async () => {
  await open('member');
  assert.deepEqual([...new Set(Object.values(groups(shown, LICENSES_LIST)).flat().flatMap(icons))], ['open-people']);
  assert.deepEqual(icons(licenseRow('Power BI Pro')), [], 'nobody has it'); assert.doesNotMatch(groups(shown, LICENSES_LIST)['Being set up'].head, /ev-actions-head/);
  await press('open-people', 'std');
  assert.equal(words(licenseRow('Microsoft 365 Business Standard').under), 'Given to lee@x.test sam@x.test'); assert.doesNotMatch(shown, /holder-take|holder-give|licGive-/);
});

/* ---------- Mailboxes ---------- */

test('where a team seat stands is one answer, and a mailbox that is not there yet is not counted as one', async () => {
  reqs = [ask('r1', 'mailbox.request', { userId: 'u-noa' }, 'noa')];
  await open('owner');
  const at = Object.fromEntries(view.seats.map(s => [s.userId.slice(2), mailboxStanding(s)]));
  assert.deepEqual(Object.fromEntries(Object.entries(at).map(([k, s]) => [k, [s.state, s.word, s.words]])), {
    dee: ['without', 'none', ''], jo: ['without', 'none', ''], noa: ['without', 'asked for', ''], sam: ['waiting', 'waiting', "Waiting for Microsoft's license"], fay: ['waiting', 'not made', 'Not made yet. We are looking into it.'],
    lee: ['with', 'with a license', 'Comes with Microsoft 365 Business Standard'], kai: ['waiting', 'waiting', 'Comes with Microsoft 365 E3, which is being set up'], pat: ['without', 'none', ''], riley: ['with', 'ready', 'riley@harbor.test']
  });
  const g = groups(shown, MAILBOXES_LIST);
  assert.deepEqual(Object.entries(g).map(([k, rows]) => [k, rows.map(r => words(r.row).split('@')[0])]), [['Not ready yet', ['sam', 'fay', 'kai']], ['With a mailbox', ['riley', 'lee']], ['No mailbox', ['dee', 'jo', 'noa', 'pat']]]);
  assert.match(words(shown), /Mailboxes mail on · 2 of 9 team seats with a mailbox, 3 not ready yet/); assert.match(words(shown), /Not ready yet \(3\) With a mailbox \(2\) No mailbox \(4\) All \(9\)/);
  assert.equal(words(personRow('riley@x.test').row), 'riley@x.test Owner · you ready riley@harbor.test —'); assert.match(words(personRow('jo@x.test').row), /Member · suspended/);
  assert.match(words(personRow('noa@x.test').under), /^noa@x\.test asked for a mailbox\. Answer it in Requests for you$/);
  // the tag above says mail is on: it is not said again under it
  assert.doesNotMatch(words(shown), /Mail is on\./);
});

test('giving a mailbox is one press; taking it back asks under the person; the answer is said there', async () => {
  await open('owner');
  assert.deepEqual(['dee', 'jo', 'sam', 'lee', 'riley', 'pat'].map(n => [n, icons(personRow(`${n}@x.test`))]), [['dee', ['seat-give']], ['jo', []], ['sam', ['seat-release']], ['lee', []], ['riley', []], ['pat', ['seat-give']]]);
  assert.doesNotMatch(groups(shown, MAILBOXES_LIST)['With a mailbox'].head, /ev-actions-head/, 'nothing to press on anyone in that group');
  await press('seat-release', 'u-sam');
  assert.equal(words(personRow('sam@x.test').under), "Take back sam@x.test 's mailbox? Microsoft keeps its mail for 30 days, then deletes it. Take it back Leave it"); assert.deepEqual(said(), []);
  await press('asking-no'); assert.doesNotMatch(shown, /Take back <strong>/); assert.deepEqual(said(), []);
  await press('seat-release', 'u-sam');
  service = async c => { if (c.method === 'DELETE') Object.assign(view.seats.find(s => s.userId === 'u-sam'), { included: false, mailbox: null }); if (c.method === 'POST') Object.assign(view.seats.find(s => s.userId === 'u-dee'), { included: true, mailbox: { state: 'waiting-license', text: 'Waiting' } }); return {}; };
  await press('seat-release-go', 'u-sam'); assert.deepEqual(said(), ['DELETE /mailboxes/u-sam']); assert.equal(words(personRow('sam@x.test').under), "sam@x.test's mailbox is taken back."); assert.doesNotMatch(shown, /Take back <strong>/);
  await press('seat-give', 'u-dee'); assert.equal(said()[1], 'POST /mailboxes/u-dee'); assert.equal(words(personRow('dee@x.test').under), 'A mailbox is given to dee@x.test. Nothing is charged.');
  assert.equal(personRow('sam@x.test').under, '', 'the earlier answer is gone');
});

test('an answer whose row moved to another group is brought into view, once', async () => {
  await open('owner');
  const moved = [], at = { getBoundingClientRect: () => ({ top: -400, bottom: -360 }), closest: () => null, scrollIntoView: o => moved.push(o) }, host = { querySelector: sel => (sel === '[data-said="mailboxes"]' && /data-said="mailboxes"/.test(shown) ? at : null) };
  const was = [document.querySelector, globalThis.window]; document.querySelector = sel => (sel === 'header' ? { getBoundingClientRect: () => ({ bottom: 118 }) } : null); globalThis.window = { ...was[1], innerHeight: 900 };
  try {
    showAnswers(host); assert.deepEqual(moved, [], 'nothing was pressed');
    service = async c => { if (c.method === 'POST') Object.assign(view.seats.find(s => s.userId === 'u-dee'), { included: true, mailbox: { state: 'waiting-license', text: 'Waiting' } }); return {}; };
    await press('seat-give', 'u-dee');
    assert.match(shown, /<p data-said="mailboxes" class="acct-card-note ev-note[^"]*" role="status">A mailbox is given to dee@x\.test/);
    showAnswers(host); showAnswers(host); assert.deepEqual(moved, [{ block: 'center', inline: 'nearest', behavior: 'smooth' }], 'a later repaint leaves the person where they scrolled to');
    // the next press on a row says its own answer
    service = async () => { throw refused('Try again in an hour.'); };
    await press('seat-give', 'u-pat'); showAnswers(host); assert.equal(moved.length, 2, 'a refusal too');
  } finally { [document.querySelector, globalThis.window] = was; }
});

test('a press that moves a person out of the list in view is answered at the top of the card', async () => {
  await open('owner', { filter: { [MAILBOXES_LIST]: 'without' } });
  service = async c => { if (c.method === 'POST') Object.assign(view.seats.find(s => s.userId === 'u-dee'), { included: true, mailbox: { state: 'waiting-license', text: 'Waiting' } }); return {}; };
  await press('seat-give', 'u-dee');
  assert.equal(personRow('dee@x.test'), undefined); assert.equal((shown.match(/A mailbox is given to dee@x\.test/g) || []).length, 1);
  assert.ok(shown.indexOf('A mailbox is given to dee@x.test') < shown.indexOf(`data-list="${MAILBOXES_LIST}"`), 'above the list');
});

test('a member asks for their own mailbox at the top of the card, once, and has no actions column', async () => {
  await open('member');
  for (const rows of Object.values(groups(shown, MAILBOXES_LIST))) { assert.doesNotMatch(rows.head, /ev-actions-head/); assert.equal(rows.flatMap(icons).length, 0); }
  assert.match(words(personRow('dee@x.test').row), /Member · you none/); assert.equal(words(groups(shown, MAILBOXES_LIST)['No mailbox'][0].row).split(' ')[0], 'dee@x.test', 'their own row leads its group');
  service = async c => { if (c.method === 'POST') reqs = [ask('r1', 'mailbox.request', { userId: 'u-dee' }, 'dee')]; return { request: { summary: 'A mailbox for dee@x.test' } }; };
  await press('ask-mailbox'); assert.deepEqual(sent[0], { method: 'POST', path: '/requests', body: { kind: 'mailbox.request', payload: {} } });
  assert.equal(button('ask-mailbox'), null); assert.match(words(personRow('dee@x.test').under), /^Asked for a mailbox\. It waits for the owner's approval\.$/); assert.match(words(shown), /Sent to the owner for approval: A mailbox for dee@x\.test\. You are emailed the answer\./);
  view.seats.find(s => s.userId === 'u-dee').licenses = holds('std', 'Microsoft 365 Business Standard', 'yes'); reqs = []; await open('member'); assert.equal(button('ask-mailbox'), null, 'a person who has a mailbox does not ask for one');
});

/* ---------- both, as the page stands ---------- */

test('as cards, both lists say the same and keep their lines and icons', async () => {
  rememberListView(LICENSES_LIST, 'cards'); rememberListView(MAILBOXES_LIST, 'cards');
  try {
    await open('owner'); await press('open-seats', 'std');
    const card = (shown.match(/<article\b[\s\S]*?<\/article>/g) || []).map(c => c), std = card.find(c => words(c).startsWith('Microsoft 365 Business Standard')), sam = card.find(c => words(c).startsWith('sam@x.test'));
    assert.match(words(std), /active SKU SKU-std License seats 6 Given to 2 of 6 Price \$150\.00/); assert.match(std, /ev-label-card-under[\s\S]*licQty-std[\s\S]*data-lic-action="open-end"/);
    assert.match(words(sam), /^sam@x\.test waiting Role Developer Mailbox Waiting for Microsoft's license/); assert.match(sam, /data-lic-action="seat-release"/);
  } finally { rememberListView(LICENSES_LIST, 'list'); rememberListView(MAILBOXES_LIST, 'list'); }
});

test('what a person typed is escaped, and a repaint leaves the tables and the keyboard where they were', async () => {
  view.licenses[1].holders = [{ userId: 'u-x', email: '<img src=x onerror=1>@x.test' }]; view.licenses[1].productName = 'A <b>bold</b> name'; view.seats[0].email = '"><script>1</script>@x.test';
  await open('owner'); await press('open-people', 'std');
  assert.doesNotMatch(shown, /<img|<script|<b>bold/);
  assert.match(src('src/account/licensing.js'), /\n {2}keepSideways\(host, \(\) => keepKeyboard\(host, \(\) => draw\(host\)\)\);\n {2}showAnswers\(host\);\n/);
});

test('the link on a waiting request opens a card that is there', async () => {
  reqs = [ask('r1', 'license.seats', { lineId: 'pbi', quantity: 5 }, 'sam')];
  await open('owner');
  assert.match(licenseRow('Power BI Pro').under, /data-acct-section="licensing" data-acct-card="requests"/);
  const id = /\blicensing: \{[^}]*\brequests: '([^']+)'/.exec(src('src/account/account.js'))?.[1];
  assert.equal(id, 'card-licensing-requests'); assert.match(requestsHtml(), new RegExp(`id="${id}"`));
});

test('a license somebody holds says whether it is on at Microsoft, and their mailbox shows the address it was made with (PO-0177)', async () => {
  const people = [{ userId: 'u-lee', email: 'lee@x.test', on: true, why: '' }, { userId: 'u-sam', email: 'sam@x.test', on: false, why: 'Microsoft shows no free license yet.' }, { userId: 'u-pat', email: 'pat@x.test', on: false, why: '' }, { userId: 'u-old', email: 'old@x.test' }];
  view.licenses.find(l => l.id === 'std').holders = people; await open('owner'); await press('open-people', 'std'); const w = words(licenseRow('Microsoft 365 Business Standard').under);
  assert.match(w, /lee@x\.test on at Microsoft/); assert.match(w, /sam@x\.test Microsoft shows no free license yet\./); assert.match(w, /pat@x\.test not on at Microsoft yet/); assert.doesNotMatch(w, /old@x\.test (on|not on)/);
  const box = (o) => mailboxStanding({ userId: 'u-lee', licenses: [{ lineId: 'std', productName: 'Microsoft 365 Business Standard', mailbox: 'yes', ...o }] });
  assert.deepEqual([box({ on: true, address: 'lee@harbor.test' }).word, box({ on: true, address: 'lee@harbor.test' }).words], ['ready', 'lee@harbor.test']); assert.deepEqual([box({ on: false, why: 'Microsoft shows no free license yet.' }).state, box({ on: false, why: 'Microsoft shows no free license yet.' }).words], ['waiting', 'Microsoft shows no free license yet.']); assert.equal(box({}).word, 'with a license');
});
