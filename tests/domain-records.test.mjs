// A domain's records, drawn and pressed on the two pages that show them (2026-12-24, PO-0044): the Environment page's Domains
// card and the platform owner's Domains page, each whole on a small page (tests/small-page.mjs), over a stand-in for the
// service that keeps the records and answers in its shapes and its words (backend auth/dnsRecords.js, auth/dnsHosting.js).
// A record is one line until its icon is pressed; its form, its question and what a press did stand under that record; what is
// typed is never lost to a redraw; and nobody is shown a control the service refuses them.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { smallPage } from './small-page.mjs';
import { esc } from '../src/ui/words.js';
import { rememberListFilter, rememberListView, listView, FIRST_ROWS } from '../src/account/recordList.js';
import { KINDS, changeParts, formValues, recordGroups, recordKey, recordOf, recordsList, typedRecord } from '../src/account/dnsRecordsView.js';
import { renderEnvironment, bindEnvironmentActions } from '../src/account/environment.js';
import { renderDomainsDesk } from '../src/account/domainsDesk.js';

const page = smallPage('<header></header><main id="acctMain"></main>');
const { words } = page, HOST = 'harbor.test', OTHER = 'dock.test', OWN = 'platform.test';

/* ---------- the service ---------- */

const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA', 'NS', 'PTR'];
const rec = (type, label, content, more = {}, zone = HOST) => ({ type, name: label === '@' ? zone : `${label}.${zone}`, content, ttl: 3600, ...more });
const KEY = '0 issue "letsencrypt.org"';
const RECORDS = () => [
  rec('A', '@', '198.51.100.7'), rec('A', 'shop', '198.51.100.8', { ttl: 300 }), rec('CNAME', 'www', 'harbor.github.io'),
  rec('MX', '@', 'mail.harbor.test', { priority: 10 }), rec('TXT', '@', 'v=spf1 include:mail.harbor.test -all'),
  rec('TXT', '_pragoptics-verify', 'proof-1'), rec('TXT', '@', 'google-site-verification=abc'),
  rec('SRV', '_sip._tls', '100 1 443 sip.harbor.test', { data: { priority: 100, weight: 1, port: 443, target: 'sip.harbor.test' } }), rec('CAA', '@', KEY, { data: { flags: 0, tag: 'issue', value: 'letsencrypt.org' } })
];
const kindOf = r => (r.type === 'MX' || /^v=spf1/.test(r.content) ? 'email' : r.type === 'TXT' && /verif/.test(`${r.name} ${r.content}`) ? 'verification' : ['A', 'AAAA', 'CNAME'].includes(r.type) ? 'website' : 'other');
const CARRIES = { email: 'the domain’s email', website: 'where the website or the software answers', verification: 'a proof another service reads', other: '' };
const keyOf = r => `${r.type}|${r.name}|${r.type === 'MX' ? `${r.priority} ` : ''}${r.type === 'TXT' ? r.content : String(r.content).toLowerCase()}`;
const refusal = (status, error, code, more = {}) => Object.assign(new Error(error), { status, data: { ok: false, error, code, ...more } });
const invalid = (error, field) => refusal(400, error, 'RECORD_INVALID', { field });

let zones, me, team, sent, reads, wait, broken, phases, moves, registered;
const zoneAt = host => (zones[host] ||= { records: RECORDS(), live: true, where: 'Spaceship’s DNS' });
const carriesOf = r => (r.name.startsWith('_pragoptics-verify.') ? 'PragOptics’s own proof that the domain is yours' : r.quiet ? '' : CARRIES[kindOf(r)]);
const shownAs = (r, zone) => ({ type: r.type, name: r.name, label: r.name === zone ? '@' : r.name.slice(0, -zone.length - 1), content: r.content, ttl: r.ttl, priority: r.priority, data: r.data, kind: kindOf(r), locked: r.name.startsWith('_pragoptics-verify.'), carries: r.unsaid ? '' : carriesOf(r) });
const listOf = host => { const z = zoneAt(host); return { ok: true, records: z.records.map(r => shownAs(r, host)), counts: {}, groups: {}, editable: true, where: z.where, live: z.live, limits: { ttlMin: 60, ttlMax: 3600 }, kinds: TYPES }; };
/** A typed record as the service reads it, or its refusal. */
function checked(host, r) {
  const typed = String(r.name).toLowerCase(), name = typed === '@' || typed === host ? host : typed.endsWith(`.${host}`) ? typed : `${typed}.${host}`, out = { type: r.type, name, ttl: r.ttl };
  if (r.type === 'A' && !/^\d+(\.\d+){3}$/.test(r.content)) throw invalid('An A record holds an IPv4 address, for example 198.51.100.7.', 'content');
  if (r.type === 'MX' && r.priority === '') throw invalid('An MX record needs a priority: a whole number from 0 to 65535, the lowest tried first.', 'priority');
  if (r.type === 'CNAME' && name === host) throw invalid(`A CNAME cannot sit at ${host} itself. Put an A record there, or the CNAME at www.`, 'name');
  if (r.type === 'SRV') { const d = r.data; if (!d.target.includes('.')) throw invalid('An SRV record’s target is the full name it points to, for example example.github.io.', 'content'); return { ...out, content: `${d.priority} ${d.weight} ${d.port} ${d.target}`, data: { priority: +d.priority, weight: +d.weight, port: +d.port, target: d.target } }; }
  if (r.type === 'CAA') { const d = r.data; if (!(+d.flags >= 0 && +d.flags <= 255)) throw invalid('A CAA record’s flag is a whole number from 0 to 255.', 'flags'); return { ...out, content: `${d.flags} ${d.tag} "${d.value}"`, data: { flags: +d.flags, tag: d.tag, value: d.value } }; }
  return { ...out, content: r.content, ...(r.type === 'MX' ? { priority: +r.priority } : {}) };
}
function changed(host, step, body) {
  const z = zoneAt(host), here = r => z.records.find(x => keyOf(x) === keyOf(r)), says = (live, copy) => (z.live ? live : copy);
  const guard = (cur, doing) => {
    if (cur.name.startsWith('_pragoptics-verify.')) throw refusal(409, 'PragOptics reads this record to know the domain is yours. It stays for as long as the domain is here.', 'RECORD_LOCKED');
    const carries = carriesOf(cur);
    if (carries && body.confirm !== true) throw refusal(409, `This record carries ${carries}. ${doing} it can take that down${z.live ? '' : ' once this copy answers for the domain'}. Press again to go ahead.`, 'CONFIRM_NEEDED', { carries });
  };
  const gone = () => refusal(409, 'That record is no longer there. The list has been read again.', 'RECORD_GONE');
  if (step === 'add') {
    const r = checked(host, body.record);
    if (here(r)) throw refusal(409, 'That record is already there.', 'RECORD_EXISTS');
    z.records.push(r);
    return { ...listOf(host), record: shownAs(r, host), note: says(`Added. ${r.name} answers with it now.`, `Added to the copy. It answers once ${host} is switched.`) };
  }
  if (step === 'change') {
    const cur = here(body.was); if (!cur) throw gone();
    guard(cur, 'Changing');
    const r = checked(host, body.record);
    if (keyOf(r) === keyOf(cur) && r.ttl === cur.ttl) throw refusal(409, 'Nothing was changed: the record already reads that way.', 'NOTHING_CHANGED');
    z.records.splice(z.records.indexOf(cur), 1, r);
    return { ...listOf(host), record: shownAs(r, host), was: shownAs(cur, host), note: says(`Changed. ${r.name} answers with the new one now.`, `Changed in the copy. ${r.name} answers that way once it is switched.`) };
  }
  const cur = here(body.record); if (!cur) throw gone();
  guard(cur, 'Removing');
  z.records.splice(z.records.indexOf(cur), 1);
  return { ...listOf(host), removed: shownAs(cur, host), note: says(`Removed. ${cur.name} no longer answers with it.`, `Removed from the copy. ${cur.name} answers as it does today until it is switched.`) };
}
const domainRow = host => ({ host, status: 'VERIFIED', records: [], dns: { managed: 'platform', provider: 'spaceship' }, ...(phases[host] ? { hosted: { phase: phases[host], recordCount: zoneAt(host).records.length, dnsHost: 'Microsoft 365', registrar: 'GoDaddy', nameServers: ['ns1.test', 'ns2.test'], ...moves } } : { registrar: { provider: 'spaceship', facts: {} } }) });
async function answer(method, path, body) {
  const step = /\/(?:record|platform\/record)[/-](add|change|remove)$/.exec(path)?.[1], host = body.host || body.zone;
  if (step) sent.push({ step, body }); else if (/records$/.test(path) && method === 'POST') reads.push(host);
  if ((step || /records$/.test(path)) && wait) await wait;
  if (broken) { const ex = broken(step || (/records$/.test(path) ? 'read' : path), body); if (ex) throw ex; }
  if (path === '/tenant') return { ok: true, canManage: me === 'owner', canReadTeam: true, membership: { userId: `u-${me}`, role: me, status: 'ACTIVE' }, teams: [{ environmentId: team, organizationName: 'Harbor', role: me, own: true }], tenant: { environmentId: team, organizationName: 'Harbor', tier: 'partner', phase: 'READY', provisioned: true, ownerEmail: 'riley@x.test', seats: { used: 1, pending: 0, limit: 5, available: 4, over: 0 }, limits: {} } };
  if (path === '/environment/domains') return { ok: true, domains: registered.map(h => (typeof h === 'string' ? domainRow(h) : { ...domainRow(h.host), ...h })), limit: 5 };
  if (/\/domains\/dns\/records$/.test(path) || path === '/admin/domains/platform/records') return listOf(host);
  if (step) return { ...structuredClone(changed(host, step, body)), ...(phases[host] ? { hosted: { phase: phases[host], recordCount: zoneAt(host).records.length } } : {}) };
  if (path === '/admin/domains') return { ok: true, domains: [], next: '', platform: { zones: [{ zone: OWN, answersFromSpaceship: true, where: 'Spaceship’s DNS', nameServers: ['launch1.spaceship.net'], history: sent.map(s => ({ action: `record-${s.step}`, at: '2026-12-24T20:00:00Z', by: 'cameron', note: '' })) }] } };
  throw refusal(404, `no such route here: ${method} ${path}`);
}
const deps = {
  escapeHtml: esc, friendlyError: (_ex, sentence) => sentence, fmtDate: v => String(v).slice(0, 10), fmtDay: v => String(v).slice(0, 10), isAdmin: () => false, cachedPing: () => ({ user: {} }), teamPicked() {},
  showError(id, text) { const el = document.getElementById(id); if (el) { el.textContent = text; el.hidden = !text; } },
  async apiFetch(address, { method = 'GET', body = '{}' } = {}) { const u = new URL(address); return answer(method, u.pathname.replace(/^.*?\/v1/, ''), JSON.parse(body)); }
};
globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' });
bindEnvironmentActions(deps);

/* ---------- the page ---------- */

const main = () => page.one('#acctMain');
async function environment(as = 'owner') { me = as; main().innerHTML = ''; await renderEnvironment(main(), deps); await page.settle(); await page.settle(); }
const showBtn = host => page.all('[data-env-action="domain-dns-records"]').find(b => b.dataset.host === host);
/** The Environment page opened by this person, with this name's records shown. */
async function open(as = 'owner', { phase = '', host = HOST } = {}) {
  if (phase) phases[host] = phase;
  await environment(as);
  await page.press(showBtn(host)); await page.settle();
  sent.length = 0; reads.length = 0; page.broughtIntoView.length = 0;
}
beforeEach(async () => {
  // what an earlier test left open or typed belongs to another team: this one starts as a first visit
  const next = `env-${Number((team || 'env-0').slice(4)) + 1}`;
  zones = {}; phases = {}; moves = {}; registered = [HOST, OTHER]; [sent, reads, wait, broken, team] = [[], [], null, null, next];
  for (const h of [HOST, OTHER, OWN]) rememberListFilter(recordsList(h), 'all');
  rememberListView(recordsList(HOST), 'list'); page.byKeys = false; page.focused = null; sessionStorage.clear();
});

const block = (host = HOST) => page.one(`[data-recs="${host}"]`);
/** The list as it is drawn: its groups by heading, each a list of records with the lines that stand under them. */
function drawn(host = HOST) {
  const out = {};
  for (const g of block(host).querySelectorAll('.ev-label-group')) {
    const rows = [];
    for (const tr of g.querySelectorAll('tbody > tr')) { if (tr.dataset.under) rows.at(-1).under[tr.dataset.under] = tr; else if (tr.querySelector('.ev-label-main')) rows.push({ at: tr, name: words(tr.querySelector('.ev-label-main')), cells: tr.querySelectorAll('td').map(words), under: {} }); }
    for (const card of g.querySelectorAll('.ev-label-card')) rows.push({ at: card, name: words(card.querySelector('strong')), under: Object.fromEntries(card.querySelectorAll('.ev-label-card-under').map((u, i) => [i, u])) });
    out[words(g.querySelector('h5')).replace(/ ?\d+$/, '') || 'all'] = Object.assign(rows, { heading: words(g.querySelector('h5')), heads: g.querySelectorAll('thead th').map(words) });
  }
  return out;
}
const rowsOf = host => Object.values(drawn(host)).flat();
const row = (type, text, host) => { const r = rowsOf(host).find(x => (x.cells ? x.cells[1] === type && x.cells[2].includes(text) : words(x.at).includes(text) && words(x.at.querySelector('.acct-tag')) === type)); if (!r) throw new Error(`no ${type} ${text} in ${rowsOf(host).map(x => x.cells?.join(' ')).join('; ')}`); return r; };
const on = (r, name) => r.at.querySelector(`[data-rec-action="${name}"]`);
const btn = (name, host = HOST) => block(host).querySelector(`[data-rec-action="${name}"]`);
const icons = r => r.at.querySelectorAll('[data-rec-action]').map(b => b.dataset.recAction);
const form = (host = HOST) => block(host).querySelector('[data-rec-form]');
const box = (k, at = form()) => at.querySelector(`[name="${k}"]`);
const typedIn = (at = form()) => Object.fromEntries(['type', 'name', 'content', 'priority', 'weight', 'port', 'target', 'flag', 'tag', 'ttl'].map(k => [k, box(k, at).value]));
/** What the last press is said to have done, and under which record ('' above the list). */
function said(host = HOST) {
  const all = block(host).querySelectorAll('[data-said]'); if (!all.length) return null;
  assert.equal(all.length, 1, 'said once');
  const under = rowsOf(host).find(r => Object.values(r.under).some(u => u.contains(all[0])));
  return { at: under ? (under.cells ? `${under.cells[1]} ${under.cells[2]}` : under.name) : '', text: words(all[0]), bad: all[0].className.includes('acct-error') };
}
const held = () => { let go; wait = new Promise(r => { go = r; }); return async () => { wait = null; go(); await page.settle(); }; };
const focused = () => page.document.activeElement;
/** The words of a piece of the page with its lines, buttons and facts apart, as they stand there. */
const apart = el => { const read = n => (n.childNodes ? [n.childNodes.map(read).join('')].map(t => (['P', 'BUTTON', 'DIV', 'DT', 'DD', 'SPAN'].includes(n.tagName) ? ` ${t} ` : t))[0] : n.textContent); return words({ textContent: read(el) }); };

/* ---------- on each kind of name ---------- */

const card = (host = HOST) => page.all('.ev-dom').find(c => words(c.querySelector('.ev-dom-host')) === host);
const steps = (host = HOST) => card(host).querySelectorAll('[data-env-action]').map(b => b.dataset.envAction.replace(/^domain-/, '')).filter(a => /^dns-/.test(a) && a !== 'dns-records');
const PHASES = { '': [], REVIEW: ['dns-add', 'dns-switch'], SWITCHING: ['dns-add', 'dns-check'], MANAGED: [], MOVED: ['dns-check'] };

test('every kind of name offers its records the same way: a worded button, the list right under it, the steps of a move after it', async () => {
  for (const [phase, after] of Object.entries(PHASES)) {
    await open('owner', { phase });
    const order = card().querySelectorAll('[data-env-action="domain-dns-records"], [data-recs], [data-env-action^="domain-dns-"]').map(el => el.dataset.recs || el.dataset.envAction.replace('domain-', ''));
    assert.deepEqual(order, ['dns-records', HOST, ...after, ...(phase ? ['dns-cancel'] : [])], phase || 'held here');
    assert.equal(words(showBtn(HOST)), 'Hide the records'); assert.equal(showBtn(HOST).getAttribute('aria-expanded'), 'true');
    await page.press(showBtn(HOST)); assert.equal(words(showBtn(HOST)), 'Show the records'); assert.equal(showBtn(HOST).getAttribute('aria-expanded'), 'false'); assert.equal(page.all(`[data-recs="${HOST}"]`).length, 0);
  }
});

test('whoever may not change a domain reads where its move stands, and its records, with none of its steps', async () => {
  const say = { REVIEW: /Copied 9 records from Microsoft 365, a domain bought at GoDaddy\. Nothing has changed for harbor\.test yet\. ?Hide/, SWITCHING: /Waiting for the nameservers at GoDaddy to be changed to these: ?ns1\.test ?ns2\.test ?Hide/, MANAGED: /Managed by PragOptics\..*stays at GoDaddy\. ?Hide/, MOVED: /harbor\.test no longer answers from PragOptics\. ?Hide/ };
  for (const as of ['member', 'viewer']) for (const phase of Object.keys(PHASES)) {
    await open(as, { phase });
    assert.deepEqual(steps(), [], `${as} ${phase}`); assert.equal(rowsOf().length, 9); assert.equal(btn('add'), null);
    if (phase) { assert.match(apart(card()), say[phase]); assert.doesNotMatch(words(card()), /then switch|press I did it|Point it back|Add records we did not find/); }
    await page.press(showBtn(HOST));
  }
  // and those who may take them have them
  for (const as of ['admin', 'developer', 'agent']) { await open(as, { phase: 'REVIEW' }); assert.deepEqual(steps(), [...PHASES.REVIEW, 'dns-cancel'], as); await page.press(showBtn(HOST)); }
});

test('the platform’s own switch says it is checking, and a registrar’s name that ends in a period takes no second one', async () => {
  moves = { switchedBy: 'platform:spaceship', at: 'spaceship', registrar: 'Spaceship, Inc.', originalNameServers: ['a.old.test', 'b.old.test'] };
  await open('owner', { phase: 'SWITCHING' });
  assert.match(apart(card()), /The nameservers were set at Spaceship, Inc\. Checking\./); assert.deepEqual(steps(), ['dns-check', 'dns-switch-back']); assert.match(words(card()), /Check now/, 'in words: it stands on a line of its own');
  await page.press(showBtn(HOST)); await open('owner', { phase: 'REVIEW' }); assert.match(apart(card()), /bought at Spaceship, Inc\. Nothing has changed/);
  await page.press(showBtn(HOST)); await open('owner', { phase: 'MANAGED' }); assert.match(apart(card()), /the domain itself stays at Spaceship, Inc\. Hide/);
  await page.press(showBtn(HOST)); moves = { registrar: '', dnsHost: '' }; await open('owner', { phase: 'REVIEW' }); assert.match(apart(card()), /Copied 9 records from the current host\. Nothing has changed/);
});

// SEEN 2026-12-24: a name with another name under it is one card, and that card offered neither its records nor the steps of a move
test('a name with another name under it offers its own records and the steps of its move too', async () => {
  const under = { host: `shop.${HOST}`, status: 'PENDING', registrar: null, dns: { managed: 'self' }, verifyRecord: { type: 'TXT', name: `_pragoptics-verify.shop.${HOST}`, value: 'proof-2' } };
  registered = [HOST, under, OTHER];
  await open();
  assert.match(card().className, /ev-dom-family/); assert.equal(rowsOf().length, 9); assert.deepEqual(steps(), []);
  // what it needs is added right here
  await page.press(btn('add')); page.pick(box('type'), 'TXT'); page.type(box('name'), '_pragoptics-verify.shop'); page.type(box('content'), 'proof-2'); await page.press(btn('add-save'));
  assert.match(said().text, /^Added\. _pragoptics-verify\.shop\.harbor\.test answers with it now\./);
  await page.press(showBtn(HOST));
  for (const [phase, after] of Object.entries(PHASES).slice(1)) {
    await open('owner', { phase });
    assert.deepEqual(steps(), [...after, 'dns-cancel'], phase); assert.match(words(card().querySelector('.ev-dom-head')), { REVIEW: /DNS copied, not switched/, SWITCHING: /switching DNS/, MANAGED: /DNS managed here/, MOVED: /DNS moved away/ }[phase]);
    await page.press(showBtn(HOST));
  }
  // its way back asks once, on this card as on the other
  await page.press(card().querySelector('[data-env-action="domain-dns-cancel"]')); assert.match(words(card()), /Hand DNS back\?/);
  // a name held here whose DNS is still elsewhere is brought here from this card
  phases = {}; registered = [{ host: HOST, dns: { managed: 'self' } }, under]; await environment(); assert.deepEqual(steps(), ['dns-start']); assert.equal(showBtn(HOST), undefined);
  await environment('member'); assert.deepEqual(steps(), []);
  // a head whose proof comes with its records is not told to add it where its DNS is
  phases = { [HOST]: 'REVIEW' }; registered = [{ host: HOST, status: 'PENDING', verifyRecord: { type: 'TXT', name: 'x', value: 'y' } }, under]; await environment();
  assert.deepEqual(card().querySelectorAll('.ev-dom-need-h').map(words), [`shop.${HOST} needs its record where you manage the domain's DNS.`]);
  // once its DNS is here, its proof is among its records: only Verify is left
  phases = { [HOST]: 'MANAGED' }; await environment();
  assert.match(words(card().querySelector('.ev-dom-need-h')), /^harbor\.test is not verified yet\. The platform wrote its record with the others here: press Verify, or leave it, the platform checks daily\.$/);
  assert.equal(card().querySelectorAll('.ev-dom-need')[0].querySelectorAll('code').length, 0, 'no record to copy anywhere'); assert.ok(card().querySelectorAll('.ev-dom-need')[0].querySelector('[data-env-action="domain-verify"]')); assert.ok(card().querySelectorAll('.ev-dom-need')[1].querySelectorAll('code').length);
});

/* ---------- what is drawn ---------- */

test('a name’s records are one list by what they are for, one line each, all of them in view first', async () => {
  await open();
  const d = drawn();
  assert.deepEqual(Object.keys(d), ['Website', 'Email', 'Verification', 'Other']);
  assert.deepEqual(Object.values(d).map(g => g.length), [3, 2, 2, 2]);
  assert.deepEqual(d.Website.heads, ['Name', 'Type', 'Value', 'Lifetime', 'Actions']);
  assert.deepEqual(block().querySelectorAll('[data-list-action="filter"]').map(b => `${words(b)}${b.getAttribute('aria-pressed') === 'true' ? ' *' : ''}`), ['Website (3)', 'Email (2)', 'Verification (2)', 'Other (2)', 'All (9) *']);
  assert.deepEqual(row('MX', 'mail.harbor.test').cells.slice(0, 4), [HOST, 'MX', '10 mail.harbor.test', '1 hour'], 'the name itself is written out, a mail server with its priority');
  assert.deepEqual(row('A', '198.51.100.8').cells.slice(0, 4), ['shop', 'A', '198.51.100.8', '5 minutes']);
  // the bubble over a short name is its full name; over the name itself it would only say it again
  const bubble = r => r.at.querySelector('td').getAttribute('title');
  assert.equal(bubble(row('A', '198.51.100.8')), 'shop.harbor.test'); assert.equal(bubble(row('MX', 'mail.harbor.test')), null);
  assert.match(words(block()), /^These are kept in Spaceship’s DNS and answer for harbor\.test now\. A change is picked up as resolvers’ copies run out\. Add a record/);
  assert.equal(form(), null, 'nothing is open'); assert.equal(said(), null);
  // every group carries one thing each but Verification: there the difference is said
  assert.equal(block().querySelectorAll('.ev-label-sub').length, 1); assert.match(row('TXT', 'google-site').cells[2], /A proof another service reads$/); assert.equal(row('TXT', 'google-site').cells[0], HOST, 'under the value: a long one pushed the value out of view from under the name');
});

test('the filter shows one group, a group without records says so, and a name with no records says that', async () => {
  zoneAt(HOST).records = RECORDS().filter(r => kindOf(r) !== 'other');
  await open();
  await page.press(block().querySelectorAll('[data-list-action="filter"]').find(b => words(b).startsWith('Email')));
  assert.deepEqual(Object.keys(drawn()), ['Email']);
  assert.equal(block().querySelectorAll('[data-list-action="filter"]').some(b => words(b).startsWith('Other')), false, 'a group with nothing in it is not offered');
  zones[HOST].records = RECORDS().filter(r => kindOf(r) === 'website'); await page.press(btn('read')); await page.settle();
  assert.match(words(block()), /No email records\./);
  zones[HOST].records = []; rememberListFilter(recordsList(HOST), 'all'); await page.press(btn('read')); await page.settle();
  assert.match(words(block()), /No records yet\.$/); assert.equal(block().querySelectorAll('[data-list-action="filter"]').length, 0);
});

test('the record that proves the domain has a lock and its reason under it, for everyone, and no icons', async () => {
  await open();
  const r = row('TXT', 'proof-1');
  assert.deepEqual(icons(r), []);
  assert.equal(r.at.querySelector('.ev-rec-lock').getAttribute('role'), 'img'); assert.ok(r.at.querySelector('.ev-rec-lock').getAttribute('aria-label'));
  assert.equal(words(r.under.why), 'This record is PragOptics’s own proof that the domain is yours. It stays while the domain is here.');
  assert.deepEqual(icons(row('A', '198.51.100.7')), ['change', 'remove']);
});

test('a copy that does not answer yet says so, and so does the question on it', async () => {
  zoneAt(HOST).live = false; await open('owner', { phase: 'REVIEW' });
  assert.match(words(block()), /^These are a copy kept in Spaceship’s DNS\. It does not answer for harbor\.test yet; a change here changes the copy\./);
  await page.press(on(row('MX', 'mail'), 'remove'));
  assert.match(words(row('MX', 'mail').under.ask), /Removing it can take that down once this copy answers for the domain\./);
  await page.press(btn('remove-sure'));
  assert.match(said().text, /Removed from the copy\./);
});

test('someone who may not change domains reads the records and is shown no control the service refuses', async () => {
  for (const as of ['member', 'viewer']) {
    await open(as, { phase: 'MANAGED' });
    assert.deepEqual(drawn().Website.heads, ['Name', 'Type', 'Value', 'Lifetime'], `${as}: no empty Actions column`);
    assert.deepEqual([...new Set(block().querySelectorAll('[data-rec-action]').map(b => b.dataset.recAction))], ['read'], as);
    assert.match(words(block()), /answer for harbor\.test now\. The owner, an admin or a developer changes them\./);
    await page.press(btn('read')); await page.settle(); assert.deepEqual(reads, [HOST]);
  }
  for (const as of ['owner', 'admin', 'developer', 'agent']) { await open(as, { phase: 'MANAGED' }); assert.ok(btn('add'), as); assert.ok(btn('change'), as); await page.press(showBtn(HOST)); }
});

/* ---------- a change ---------- */

test('the pencil opens the record’s form under it with the keyboard on its value, and a second press closes it', async () => {
  await open(); page.byKeys = true;
  await page.press(on(row('A', '198.51.100.8'), 'change'));
  const r = row('A', '198.51.100.8');
  assert.ok(r.under.change.contains(form())); assert.equal(focused(), box('content'));
  assert.deepEqual([typedIn().type, typedIn().name, typedIn().content, typedIn().ttl], ['A', 'shop', '198.51.100.8', '300']);
  assert.equal(on(r, 'change').getAttribute('aria-expanded'), 'true'); assert.equal(on(r, 'change').dataset.tip, undefined, 'no bubble over what it opened');
  assert.equal(on(r, 'remove').getAttribute('aria-expanded'), 'false');
  assert.ok(page.broughtIntoView.some(b => b.el.contains(form()) || form().contains(b.el)));
  await page.press(on(row('MX', 'mail'), 'change'));
  assert.equal(block().querySelectorAll('[data-rec-form]').length, 1, 'one record at a time'); assert.ok(row('MX', 'mail').under.change);
  assert.equal(typedIn().priority, '10');
  await page.press(on(row('MX', 'mail'), 'change'));
  assert.equal(form(), null); assert.equal(focused(), on(row('MX', 'mail'), 'change'), 'the keyboard is back on the pencil'); assert.deepEqual(sent, []);
});

test('Save on a record nothing depends on sends it, and the answer stands under it as it reads now', async () => {
  await open(); page.byKeys = true;
  await page.press(on(row('SRV', 'sip.harbor'), 'change'));
  assert.equal(focused(), box('target'), 'an SRV record’s value is its target');
  page.type(box('port'), '5061'); await page.press(btn('change-save'));
  assert.deepEqual(sent, [{ step: 'change', body: { host: HOST, was: recordOf(shownAs(RECORDS()[7], HOST)), record: { type: 'SRV', name: '_sip._tls', ttl: 3600, data: { priority: '100', weight: '1', port: '5061', target: 'sip.harbor.test' } } } }].map(s => ({ ...s, body: { ...s.body, was: JSON.parse(JSON.stringify(s.body.was)) } })));
  assert.deepEqual(said(), { at: 'SRV 100 1 5061 sip.harbor.test', text: 'Changed. _sip._tls.harbor.test answers with the new one now.', bad: false });
  assert.equal(form(), null); assert.equal(focused(), on(row('SRV', '5061'), 'change'));
  // the lifetime alone: it is the same record, and its form closes all the same
  await page.press(on(row('SRV', '5061'), 'change')); page.pick(box('ttl'), '300'); await page.press(btn('change-save'));
  assert.equal(form(), null); assert.equal(row('SRV', '5061').cells[3], '5 minutes'); assert.equal(said().at, 'SRV 100 1 5061 sip.harbor.test');
});

test('an answer below the window is brought into view, one time; what stands in view is left where it is', async () => {
  await open();
  page.places = el => (el.dataset?.said !== undefined ? { top: 1500, bottom: 1530 } : {});
  await page.press(on(row('SRV', 'sip'), 'change')); page.type(box('port'), '5061'); page.broughtIntoView.length = 0; await page.press(btn('change-save'));
  const seen = () => page.broughtIntoView.filter(b => b.el.querySelector?.('[data-said]') || b.el.dataset?.said !== undefined).length;
  assert.equal(seen(), 1); await page.press(btn('add')); await page.press(btn('add-close')); assert.equal(seen(), 1);
  page.places = el => (el.dataset?.said !== undefined ? { top: 200, bottom: 230 } : {}); page.broughtIntoView.length = 0;
  await page.press(on(row('SRV', 'sip'), 'change')); page.type(box('port'), '5062'); page.broughtIntoView.length = 0; await page.press(btn('change-save')); assert.equal(seen(), 0);
  page.places = null;
});

test('a change to a copy is told to the card: its count of records follows', async () => {
  zoneAt(HOST).live = false; await open('owner', { phase: 'REVIEW' }); assert.match(words(card()), /Copied 9 records from Microsoft 365/);
  await page.press(btn('add')); page.type(box('content'), '198.51.100.1'); await page.press(btn('add-save')); await page.settle();
  assert.match(words(card()), /Copied 10 records from Microsoft 365/); assert.equal(rowsOf().length, 10); assert.match(said().text, /^Added to the copy/, 'and what the press did is still said');
});

test('a record something depends on is asked about first: what changes and what it carries; back keeps what was typed', async () => {
  await open(); page.byKeys = true;
  await page.press(on(row('A', '198.51.100.7'), 'change'));
  page.type(box('content'), '203.0.113.9'); await page.pick(box('ttl'), '300');
  await page.press(btn('change-save'));
  assert.deepEqual(sent, [], 'nothing is sent before the answer'); assert.equal(form(), null);
  assert.equal(apart(row('A', '198.51.100.7').under.ask), 'Change A harbor.test? This record carries where the website or the software answers. Changing it can take that down. Value: 198.51.100.7 becomes 203.0.113.9 Lifetime: 1 hour becomes 5 minutes Save the change Back to the form');
  assert.equal(focused(), btn('back'), 'the keyboard is on the answer that changes nothing'); assert.equal(on(row('A', '198.51.100.7'), 'change').getAttribute('aria-expanded'), 'true');
  await page.press(btn('back'));
  assert.equal(typedIn().content, '203.0.113.9'); assert.equal(typedIn().ttl, '300');
  await page.press(btn('change-save')); await page.press(btn('change-sure'));
  assert.equal(sent.length, 1); assert.equal(sent[0].body.confirm, true); assert.equal(sent[0].body.record.content, '203.0.113.9');
  assert.deepEqual(said(), { at: 'A 203.0.113.9', text: 'Changed. harbor.test answers with the new one now.', bad: false });
});

test('a form saved as it was says so and sends nothing', async () => {
  await open();
  await page.press(on(row('MX', 'mail'), 'change')); await page.press(btn('change-save'));
  assert.deepEqual(sent, []); assert.match(words(form()), /Nothing was changed: the record already reads that way\./);
});

test('what the service refuses in a record is said in its form, at its box, with everything typed still there', async () => {
  await open(); page.byKeys = true;
  await page.press(btn('add')); page.type(box('name'), 'blog'); page.type(box('content'), 'not an address'); await page.press(btn('add-save'));
  assert.match(words(form().querySelector('[role="alert"]')), /^An A record holds an IPv4 address/);
  assert.equal(box('content').getAttribute('aria-invalid'), 'true'); assert.equal(box('content').getAttribute('aria-describedby'), form().querySelector('[role="alert"]').id); assert.equal(focused(), box('content'));
  assert.deepEqual([typedIn().name, typedIn().content], ['blog', 'not an address']); assert.equal(said(), null, 'said once, in the form'); assert.deepEqual(reads, [], 'the list stands');
  // the service calls an SRV target "content" and a CAA flag "flags"
  await page.press(btn('add-close'));
  await page.press(on(row('SRV', 'sip'), 'change')); page.type(box('target'), 'nowhere'); await page.press(btn('change-save'));
  assert.equal(focused(), box('target')); assert.equal(box('target').getAttribute('aria-invalid'), 'true');
  // after a question was answered the refusal is back in the form
  await page.press(on(row('A', '198.51.100.7'), 'change')); page.type(box('content'), 'x.y'); await page.press(btn('change-save')); await page.press(btn('change-sure'));
  assert.equal(typedIn().content, 'x.y'); assert.match(words(row('A', '198.51.100.7').under.change), /An A record holds an IPv4 address/);
});

/* ---------- adding ---------- */

test('Add a record opens above the list, takes every kind, and says what it did under the new record', async () => {
  await open(); page.byKeys = true;
  await page.press(btn('add'));
  assert.equal(focused(), box('type')); assert.deepEqual([typedIn().type, typedIn().ttl, typedIn().priority], ['A', '3600', '10']);
  assert.equal(rowsOf().some(r => Object.values(r.under).some(u => u.contains(form()))), false, 'not under a record'); assert.equal(btn('add').getAttribute('aria-expanded'), 'true');
  assert.deepEqual(box('type').options.map(o => o.value), KINDS, 'PTR belongs to an address and is not offered');
  await page.pick(box('type'), 'MX'); page.type(box('content'), 'mail2.harbor.test'); page.type(box('priority'), '20');
  await page.key('Enter');
  assert.deepEqual(sent, [{ step: 'add', body: { host: HOST, record: { type: 'MX', name: '@', ttl: 3600, content: 'mail2.harbor.test', priority: '20' } } }], 'Enter in a box adds it, once');
  assert.deepEqual(said(), { at: 'MX 20 mail2.harbor.test', text: 'Added. harbor.test answers with it now.', bad: false });
  assert.equal(form(), null); assert.equal(focused(), btn('add'), 'ready for the next one');
  // one the service refuses for what is already there
  await page.press(btn('add')); await page.pick(box('type'), 'MX'); page.type(box('content'), 'mail2.harbor.test'); page.type(box('priority'), '20'); await page.press(btn('add-save'));
  assert.match(words(form()), /That record is already there\./); assert.equal(typedIn().content, 'mail2.harbor.test');
});

test('a filter that hides the new record does not hide the answer: it stands above the list and names the record', async () => {
  await open();
  await page.press(block().querySelectorAll('[data-list-action="filter"]').find(b => words(b).startsWith('Email')));
  await page.press(btn('add')); page.type(box('name'), 'blog'); page.type(box('content'), '198.51.100.9'); await page.press(btn('add-save'));
  assert.deepEqual(said(), { at: '', text: 'A blog.harbor.test: Added. blog.harbor.test answers with it now.', bad: false });
});

test('past the first hundred records the answer is said above the list, and Show all brings the rest', async () => {
  zoneAt(HOST).records = Array.from({ length: FIRST_ROWS + 5 }, (_, i) => rec('A', `n${i}`, `198.51.100.${i}`));
  await open();
  assert.equal(rowsOf().length, FIRST_ROWS);
  await page.press(btn('add')); page.type(box('name'), 'zz'); page.type(box('content'), '203.0.113.1'); await page.press(btn('add-save'));
  assert.equal(said().at, ''); assert.match(said().text, /^A zz\.harbor\.test: Added\./);
  await page.press(block().querySelector('[data-list-action="rows"]')); assert.equal(rowsOf().length, FIRST_ROWS + 6);
});

/* ---------- removing ---------- */

test('the bin asks under the record, keeps the keyboard on Keep it, and the answer stands beside where it was', async () => {
  await open(); page.byKeys = true;
  await page.press(on(row('TXT', 'v=spf1'), 'remove'));
  assert.equal(apart(row('TXT', 'v=spf1').under.ask), 'Remove TXT harbor.test? This record carries the domain’s email. Removing it can take that down. Value: v=spf1 include:mail.harbor.test -all Remove it Keep it');
  assert.equal(focused(), btn('close')); assert.deepEqual(sent, []);
  await page.press(btn('close')); assert.equal(focused(), on(row('TXT', 'v=spf1'), 'remove')); assert.equal(row('TXT', 'v=spf1').under.ask, undefined);
  await page.press(on(row('TXT', 'v=spf1'), 'remove')); await page.press(btn('remove-sure'));
  assert.deepEqual(sent, [{ step: 'remove', body: { host: HOST, record: { type: 'TXT', name: HOST, content: 'v=spf1 include:mail.harbor.test -all' }, confirm: true } }]);
  assert.deepEqual(said(), { at: 'MX 10 mail.harbor.test', text: 'TXT harbor.test: Removed. harbor.test no longer answers with it.', bad: false });
  assert.equal(focused(), on(row('MX', 'mail'), 'remove'));
  // the last one of its group: above the list
  await page.press(on(row('MX', 'mail'), 'remove')); await page.press(btn('remove-sure'));
  assert.deepEqual(said(), { at: '', text: 'MX harbor.test: Removed. harbor.test no longer answers with it.', bad: false }); assert.equal(focused(), btn('add'));
});

test('a record whose value holds quotation marks is changed and removed like any other', async () => {
  await open();
  await page.press(on(row('CAA', 'letsencrypt'), 'change')); assert.deepEqual([typedIn().flag, typedIn().tag, typedIn().content], ['0', 'issue', 'letsencrypt.org']);
  await page.pick(box('tag'), 'issuewild'); await page.press(btn('change-save'));
  assert.equal(said().at, 'CAA 0 issuewild "letsencrypt.org"');
  await page.press(on(row('CAA', 'letsencrypt'), 'remove')); await page.press(btn('remove-sure'));
  assert.equal('confirm' in sent.at(-1).body, false, 'nothing depends on it, so nothing was confirmed'); assert.match(said().text, /^CAA harbor\.test: Removed\./);
});

test('when the list did not say what a record carries, the service’s question is asked in its words, and answered', async () => {
  zoneAt(HOST).records[7].unsaid = zoneAt(HOST).records[4].unsaid = true;
  await open();
  await page.press(on(row('TXT', 'v=spf1'), 'remove')); assert.doesNotMatch(words(row('TXT', 'v=spf1').under.ask), /carries/);
  await page.press(btn('remove-sure'));
  assert.equal(sent.length, 1); assert.match(words(row('TXT', 'v=spf1').under.ask), /This record carries the domain’s email\. Removing it can take that down\./); assert.equal(said(), null);
  await page.press(btn('remove-sure')); assert.equal(sent[1].body.confirm, true); assert.match(said().text, /Removed\./);
});

/* ---------- when it does not go as asked ---------- */

test('a record that is gone by then: the list is read again and says so', async () => {
  await open();
  await page.press(on(row('SRV', 'sip'), 'remove')); zones[HOST].records = zones[HOST].records.filter(r => r.type !== 'SRV');
  await page.press(btn('remove-sure'));
  assert.deepEqual(reads, [HOST]); assert.deepEqual(said(), { at: 'CAA 0 issue "letsencrypt.org"', text: 'SRV _sip._tls.harbor.test: That record is no longer there. The list has been read again.', bad: true });
  await page.press(on(row('CAA', 'letsencrypt'), 'change')); await page.pick(box('tag'), 'iodef'); zones[HOST].records = zones[HOST].records.filter(r => r.type !== 'CAA');
  await page.press(btn('change-save'));
  assert.equal(form(), null, 'there is nothing left to change'); assert.match(said().text, /^CAA harbor\.test: That record is no longer there\./);
});

test('a change the DNS host does not list yet closes the form and says to read the records again', async () => {
  await open();
  broken = step => (step === 'change' ? refusal(502, 'The change was sent, but Spaceship’s DNS does not list SRV _sip._tls.harbor.test yet. Read the records again before changing more.', 'NOT_READ_BACK') : null);
  await page.press(on(row('SRV', 'sip'), 'change')); page.type(box('port'), '1'); await page.press(btn('change-save'));
  assert.equal(form(), null); assert.equal(said().bad, true); assert.match(said().text, /Read the records again before changing more\.$/); assert.deepEqual(reads, [], 'not read again by itself: the host needs a moment');
  zones[HOST].records[7] = { ...zones[HOST].records[7], content: '100 1 1 sip.harbor.test' }; broken = null;
  await page.press(btn('read')); await page.settle();
  assert.equal(said(), null); assert.ok(row('SRV', '100 1 1 sip'));
});

test('a record the DNS host lost halfway is in the Add form as it was, ready to be added again', async () => {
  await open();
  broken = step => { if (step !== 'change') return null; zones[HOST].records = zones[HOST].records.filter(r => r.type !== 'CNAME'); return refusal(502, 'Spaceship’s DNS did not take the record: 422 The earlier record could NOT be put back: add it again.', 'DNS_HOST_REFUSED'); };
  await page.press(on(row('CNAME', 'harbor.github.io'), 'change')); page.type(box('content'), 'elsewhere.test'); await page.press(btn('change-save')); await page.press(btn('change-sure'));
  assert.deepEqual([typedIn().type, typedIn().name, typedIn().content], ['CNAME', 'www', 'harbor.github.io']); assert.match(words(form()), /could NOT be put back: add it again\./);
  broken = null; await page.press(btn('add-save')); assert.deepEqual(said(), { at: 'CNAME harbor.github.io', text: 'Added. www.harbor.test answers with it now.', bad: false });
});

test('no answer at all: the list is read again, and says whether the removal happened', async () => {
  await open();
  broken = step => (step === 'remove' ? (zones[HOST].records.splice(8, 1), new TypeError('Failed to fetch')) : null);
  await page.press(on(row('CAA', 'letsencrypt'), 'remove')); await page.press(btn('remove-sure'));
  assert.deepEqual(said(), { at: 'SRV 100 1 443 sip.harbor.test', text: 'CAA harbor.test: Removed: the list no longer has it.', bad: false });
  broken = step => (step === 'remove' ? new TypeError('Failed to fetch') : null);
  await page.press(on(row('SRV', 'sip'), 'remove')); await page.press(btn('remove-sure'));
  assert.deepEqual(said(), { at: 'SRV 100 1 443 sip.harbor.test', text: 'That record could not be removed. The list was read again just now.', bad: true });
  broken = step => (step === 'add' ? new TypeError('Failed to fetch') : null);
  await page.press(btn('add')); page.type(box('content'), '198.51.100.1'); await page.press(btn('add-save'));
  assert.match(words(form()), /That record could not be added\. The list was read again just now\./); assert.equal(typedIn().content, '198.51.100.1');
});

test('one request at a time: what waits says why, and an answer for a name folded away meanwhile is dropped', async () => {
  await open();
  await page.press(btn('add')); page.type(box('content'), '198.51.100.1');
  const go = held(); await page.press(btn('add-save'));
  assert.equal(btn('add-save').disabled, true); assert.match(words(btn('add-save')), /Adding/); assert.equal(box('content').disabled, true, 'what is being sent is not typed over'); assert.equal(btn('add-close'), null);
  assert.equal(on(row('MX', 'mail'), 'change').disabled, true); assert.match(on(row('MX', 'mail'), 'change').dataset.tip, /Change this record\. Wait/); assert.equal(btn('read').disabled, true);
  await page.press(showBtn(HOST)); assert.equal(page.all(`[data-recs="${HOST}"]`).length, 0);
  await go(); assert.equal(sent.length, 1); assert.equal(page.all(`[data-recs="${HOST}"]`).length, 0, 'it does not come back by itself');
  await page.press(showBtn(HOST)); await page.settle(); assert.ok(row('A', '198.51.100.1')); assert.equal(said(), null); assert.equal(form(), null);
});

test('folded away and opened again while a change is out: the list shows what the change did, and takes nothing from the person', async () => {
  await open(); page.byKeys = true;
  await page.press(btn('add')); page.type(box('content'), '198.51.100.1');
  const go = held(); await page.press(btn('add-save')); wait = null;
  await page.press(showBtn(HOST)); await page.press(showBtn(HOST)); await page.settle(); assert.equal(rowsOf().length, 9, 'read before the change was done');
  await page.press(on(row('SRV', 'sip'), 'change')); page.type(box('port'), '5061'); assert.equal(focused(), box('port'));
  await go(); assert.equal(rowsOf().length, 10); assert.ok(row('A', '198.51.100.1'));
  assert.equal(box('port').value, '5061', 'what is typed meanwhile stays'); assert.equal(focused(), box('port')); assert.equal(said(), null);
  // on another team's page the answer has no place
  const second = held(); await page.press(btn('change-save')); wait = null; team = `${team}-b`; zones = {}; await environment(); await page.press(showBtn(HOST)); await page.settle(); await second();
  assert.ok(row('SRV', '443')); assert.equal(form(), null);
});

/* ---------- what is typed stays ---------- */

test('what is typed outlives a redraw of the card, List or Cards, and leaving the page; another team starts over', async () => {
  await open();
  await page.press(on(row('MX', 'mail'), 'change')); page.type(box('content'), 'half-typed'); await page.press(btn('add')); page.type(box('name', block().querySelector('[data-rec-form]')), 'new-one');
  const forms = () => block().querySelectorAll('[data-rec-form]').map(f => [box('name', f).value, box('content', f).value]);
  assert.deepEqual(forms(), [['new-one', ''], ['@', 'half-typed']], 'both can be open');
  await page.press(showBtn(OTHER)); await page.settle(); assert.deepEqual(forms(), [['new-one', ''], ['@', 'half-typed']], 'the other name’s records redraw the card');
  await page.press(block().querySelector('[data-list-action="view"][data-value="cards"]')); assert.deepEqual(forms(), [['new-one', ''], ['@', 'half-typed']]);
  reads.length = 0; main().innerHTML = '<p>Another page</p>'; await environment(); await page.settle();
  assert.deepEqual(forms(), [['new-one', ''], ['@', 'half-typed']], 'as it was left'); assert.deepEqual(reads.sort(), [OTHER, HOST].sort(), 'and read again');
  team = 'env-9000'; await environment(); await page.settle();
  assert.equal(page.all('[data-recs]').length, 0, 'another team’s page shows nothing of it');
});

test('List or Cards is one choice for every name’s records; the filter is each name’s own', async () => {
  await open(); await page.press(showBtn(OTHER)); await page.settle();
  await page.press(block().querySelector('[data-list-action="view"][data-value="cards"]'));
  assert.equal(listView(recordsList(OTHER)), 'cards');
  for (const h of [HOST, OTHER]) assert.equal(block(h).querySelectorAll('.ev-label-card').length, 9, h);
  await page.press(block().querySelectorAll('[data-list-action="filter"]').find(b => words(b).startsWith('Other')));
  assert.equal(rowsOf(HOST).length, 2); assert.equal(rowsOf(OTHER).length, 9);
});

test('as cards: the whole value, what it carries, and the same presses under the card', async () => {
  rememberListView(recordsList(HOST), 'cards'); await open();
  const r = row('MX', 'mail'); assert.equal(r.name, HOST); assert.match(apart(r.at), /Value 10 mail\.harbor\.test Lifetime 1 hour Carries The domain’s email/);
  assert.deepEqual([...block().querySelectorAll('.ev-label-sub')].map(words), [], 'a card says what a record carries in its own place, once');
  await page.press(on(r, 'change')); assert.ok(row('MX', 'mail').at.contains(form())); page.type(box('priority'), '5');
  await page.press(btn('change-save')); await page.press(btn('change-sure'));
  assert.deepEqual(said(), { at: HOST, text: 'Changed. harbor.test answers with the new one now.', bad: false }); assert.ok(row('MX', '5 mail'));
});

/* ---------- the platform owner's page ---------- */

test('the platform owner’s page is the same list over its own routes, and the name’s history follows a change', async () => {
  me = 'owner'; zones[OWN] = { records: RECORDS().map(r => ({ ...r, name: r.name.replace(HOST, OWN) })), live: true, where: 'Spaceship’s DNS' };
  main().innerHTML = ''; await renderDomainsDesk(main(), deps); await page.settle();
  const show = () => page.one(`[data-dd-action="records"][data-zone="${OWN}"]`);
  await page.press(show()); await page.settle(); assert.match(words(show()), /Hide the records/); assert.equal(rowsOf(OWN).length, 9);
  await page.press(on(row('A', '198.51.100.8', OWN), 'change')); page.type(box('content', form(OWN)), '203.0.113.5'); await page.press(btn('change-save', OWN)); await page.press(btn('change-sure', OWN)); await page.settle();
  assert.deepEqual([sent[0].step, sent[0].body.zone, sent[0].body.record.content, sent[0].body.confirm], ['change', OWN, '203.0.113.5', true]);
  assert.equal(said(OWN).at, 'A 203.0.113.5'); assert.match(words(main()), /What was done \(1\).*Changed a record/);
  await page.press(show()); assert.equal(page.all(`[data-recs="${OWN}"]`).length, 0);
});

/* ---------- the pieces ---------- */

test('a PTR record keeps its own kind in its form', async () => {
  zoneAt(HOST).records = [rec('PTR', '7', 'host.harbor.test', { quiet: true })]; await open();
  await page.press(on(row('PTR', 'host'), 'change')); assert.equal(typedIn().type, 'PTR'); assert.deepEqual(box('type').options.map(o => o.value), [...KINDS, 'PTR']);
});

test('text from a record is text on the page', async () => {
  const mean = '"><img src=x onerror=alert(1)>'; zoneAt(HOST).records = [rec('TXT', '@', mean, { quiet: true })]; await open();
  assert.equal(block().querySelectorAll('img').length, 0); assert.equal(row('TXT', '<img').cells[2], mean);
  await page.press(on(row('TXT', '<img'), 'change')); assert.equal(typedIn().content, mean); assert.equal(block().querySelectorAll('img').length, 0);
  await page.press(on(row('TXT', '<img'), 'remove')); assert.equal(block().querySelectorAll('img').length, 0);
});

test('two records are told apart as the service tells them apart: kind, name, value, a mail server’s priority, never the lifetime', () => {
  const a = rec('MX', '@', 'm.test', { priority: 10 });
  assert.equal(recordKey(a), recordKey({ ...a, ttl: 60 })); assert.notEqual(recordKey(a), recordKey({ ...a, priority: 20 })); assert.notEqual(recordKey(a), recordKey({ ...a, content: 'n.test' }));
  assert.deepEqual(recordGroups([{ kind: 'website' }, { kind: 'new one' }]).map(g => g.rows.length), [1, 0, 0, 1], 'a kind this page does not know is Other');
  // whatever order the DNS host answers in, the list keeps one: the name itself, then by name, kind and priority
  const mixed = [rec('A', 'n10', '1.1.1.1'), rec('MX', '@', 'b.test', { priority: 20 }), rec('A', 'n2', '1.1.1.1'), rec('MX', '@', 'z.test', { priority: 5 }), rec('A', '@', '1.1.1.2'), rec('AAAA', 'n2', '::1')].map(r => ({ ...shownAs(r, HOST), kind: 'website' }));
  for (const list of [mixed, [...mixed].reverse()]) assert.deepEqual(recordGroups(list)[0].rows.map(r => `${r.label} ${r.type} ${r.priority ?? ''}`.trim()), ['@ A', '@ MX 5', '@ MX 20', 'n2 A', 'n2 AAAA', 'n10 A']);
  assert.equal(mixed[0].label, 'n10', 'the answer itself is left as it came');
});

test('the question names every part that would change, the name in full', () => {
  const was = shownAs(RECORDS()[1], HOST), v = { type: 'CNAME', name: 'store', content: 'x.test', ttl: '3600' };
  assert.deepEqual(changeParts(HOST, was, typedRecord(v)), [['Kind', 'A', 'CNAME'], ['Name', 'shop.harbor.test', 'store.harbor.test'], ['Value', '198.51.100.8', 'x.test'], ['Lifetime', '5 minutes', '1 hour']]);
  // the part that changes, not the whole value again
  const all = RECORDS().map(r => shownAs(r, HOST)), typed = (r, more) => typedRecord({ ...formValues(r), ...more });
  assert.deepEqual(changeParts(HOST, all[3], typed(all[3], { priority: '5' })), [['Priority', '10', '5']]);
  assert.deepEqual(changeParts(HOST, all[7], typed(all[7], { port: '5061', target: 'x.test' })), [['Port', '443', '5061'], ['Target', 'sip.harbor.test', 'x.test']]);
  assert.deepEqual(changeParts(HOST, all[8], typed(all[8], { tag: 'iodef' })), [['Tag', 'issue', 'iodef']]);
  for (const r of all) assert.deepEqual(changeParts(HOST, r, typed(r, {})), [], `${r.type}: its own form changes nothing`);
  assert.deepEqual(changeParts(HOST, was, typedRecord({ type: 'A', name: 'SHOP.harbor.test.', content: '198.51.100.8', ttl: '300' })), [], 'the same name written in full is the same name');
});

test('the form shows the boxes and the hint of the kind that is picked, for every kind', () => {
  const css = fs.readFileSync(new URL('../css/views/environment.css', import.meta.url), 'utf8');
  for (const k of [...KINDS, 'PTR']) assert.ok(css.includes(`.ev-rec-form:has(select[name="type"] option[value="${k}"]:checked) .ev-rec-hint > [data-kind="${k}"]`), k);
  assert.match(css, /option\[value="SRV"\]:checked\) \.ev-rec-f-content \{ display: none; \}/);
});

test('after the switch, and after a check of it, an open record list is read again, so it never goes on saying it is a copy (2026-12-26)', async () => {
  const { readFileSync } = await import('node:fs'), vm = await import('node:vm'), source = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8');
  const take = name => { const at = source.indexOf(`async function ${name}(`); assert.ok(at >= 0, name); return source.slice(at, source.indexOf('\n}', at) + 2); };
  for (const [name, args] of [['dnsSwitch', 'harbor.test'], ['dnsCheck', 'harbor.test']]) {
    const did = [], context = { D: { showError() {} }, ev: {}, ENV_URL: '', post: async u => { did.push(u); return { note: '' }; }, setDnsNote() {}, errText: () => '', paintDomains() {}, loadDomains: async () => { did.push('domains read'); }, domRecs: { again: () => did.push('records read') } };
    vm.default.createContext(context); await vm.default.runInContext(`${take(name)}; ${name}('${args}')`, context);
    assert.deepEqual(did.slice(-2), ['domains read', 'records read'], name);
  }
});
