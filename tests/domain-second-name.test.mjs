// A second name under a domain (2026-12-25, PO-0192): the Environment page's Domains card, whole on a small page (tests/small-page.mjs),
// over a stand-in for the service (backend auth/domainLink.js connect and verify, auth/domainStore.js view and its dns.under). Under a
// domain whose records PragOptics writes, a name is connected by the press that adds it and nobody is handed a record to copy; anywhere
// else the record is asked for as before. And a domain of several names offers each of them its website, live or not.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';
import { esc } from '../src/ui/words.js';
import { renderEnvironment, bindEnvironmentActions } from '../src/account/environment.js';
import { recordsWords } from '../src/account/domainsDesk.js';

const page = smallPage('<header></header><main id="acctMain"></main>');
const { words } = page, HOST = 'harbor.test', SHOP = `shop.${HOST}`;

/* ---------- the service ---------- */

const refusal = (status, error) => Object.assign(new Error(error), { status, data: { error } });
const proof = host => ({ type: 'TXT', name: `_pragoptics-verify.${host}`, value: `proof-of-${host}` });
const KEPT = { managed: 'platform', connectionId: '', provider: 'spaceship', under: '' }, SELF = { managed: 'self', connectionId: '', provider: '', under: '' };
const row = (host, status, dns, more = {}) => ({ host, status, records: [], dns, verifyRecord: proof(host), cname: null, binding: { status: 'UNBOUND', auto: false }, serve: null, addedBy: 'riley@harbor.test', addedAt: '2026-12-25T12:00:00.000Z', ...more });
const HELD = { registrar: { provider: 'spaceship', facts: {} } };
let rows, me, team, sent, writes, sites;
const under = host => rows.find(r => r.host !== host && host.endsWith(`.${r.host}`) && r.dns.managed === 'platform' && r.status === 'VERIFIED');
/** Writes the name's proof with the records of the domain it is under, when that domain's DNS host takes it. */
function proved(r) { if (writes) r.status = 'VERIFIED'; return writes ? '' : `The record of ${r.host} could not be written with the others of ${r.dns.under} just now. Press Verify to try again.`; }
function answer(method, path, body) {
  if (method === 'POST') sent.push([path.replace('/environment/domains', ''), body]);
  if (path === '/tenant') return { ok: true, canManage: me === 'owner', canReadTeam: true, membership: { userId: `u-${me}`, role: me, status: 'ACTIVE' }, teams: [{ environmentId: team, organizationName: 'Harbor', role: me, own: true }], tenant: { environmentId: team, organizationName: 'Harbor', tier: 'partner', phase: 'READY', provisioned: true, ownerEmail: 'riley@harbor.test', seats: { used: 1, pending: 0, limit: 5, available: 4, over: 0 }, limits: {} } };
  if (path === '/environment/publish') return { ok: true, sites };
  if (path === '/environment/domains' && method === 'GET') return { ok: true, domains: structuredClone(rows), limit: 5 };
  if (path === '/environment/domains') {
    const over = under(body.host), r = row(body.host, 'PENDING', over ? { ...KEPT, under: over.host } : SELF); rows.push(r);
    const failed = over ? proved(r) : '';
    return { ok: true, environmentId: team, domain: structuredClone(r), note: !over ? 'Create the TXT record, then Verify. Most registrars show the change within minutes; the platform also checks once a day.' : failed || `${r.host} is connected. PragOptics wrote its record with the others of ${over.host}, so there is nothing for you to add.` };
  }
  const r = rows.find(x => x.host === body.host);
  if (path === '/environment/domains/verify') { const error = r.dns.under ? proved(r) : 'The record was not found yet.'; return { ok: true, environmentId: team, domain: structuredClone(r), verified: r.status === 'VERIFIED', error }; }
  if (path === '/environment/domains/remove') { rows = rows.filter(x => x !== r); return { ok: true, environmentId: team, removed: true }; }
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
const domains = () => page.one('#evDomains');
const act = (name, host = '') => domains().querySelectorAll(`[data-env-action="${name}"]`).find(b => !host || b.dataset.host === host) || null;
const needs = () => domains().querySelectorAll('.ev-dom-need-h').map(words);
const asked = () => domains().querySelectorAll('code').map(words).filter(w => w.startsWith('_pragoptics-verify.') || w.startsWith('proof-of-'));
const offered = () => domains().querySelectorAll('[data-env-action="domain-serve"]').map(b => b.dataset.host);
async function add(host) { if (!domains().querySelector('#evDomainHost')) await page.press(act('dom-add-toggle')); page.type('#evDomainHost', host); await page.press(act('domain-add')); await page.settle(); }
beforeEach(() => {
  rows = [row(HOST, 'VERIFIED', KEPT, HELD)]; sites = [{ slug: 'root', address: 'https://harbor.sites.test', project: 'p1' }]; [sent, writes] = [[], true];
  team = `env-${Number((team || 'env-0').slice(4)) + 1}`; sessionStorage.clear(); localStorage.clear(); page.focused = null;
});

test('a name under a domain PragOptics runs is connected by the press that adds it: the card says so and asks for no record', async () => {
  await environment(); await page.press(act('dom-add-toggle'));
  assert.match(words(domains().querySelector('.ev-dom-door')), /A name under harbor\.test, like shop\.harbor\.test, needs no record from you: PragOptics writes it\.$/);
  await add(SHOP); assert.deepEqual(sent, [['', { host: SHOP }]]);
  assert.ok(words(domains()).includes(`${SHOP} is connected. PragOptics wrote its record with the others of ${HOST}, so there is nothing for you to add.`));
  assert.deepEqual(asked(), []); assert.equal(domains().querySelector('#evDomainHost'), null, 'the setup folds away: it is done');
  assert.equal(words(domains().querySelector('.ev-dom-head .acct-tag')), 'verified');
  // what was said is about that press: adding another starts without it
  await page.press(act('dom-add-toggle')); assert.doesNotMatch(words(domains()), /is connected\./);
});
test('when its record could not be written, the name says who writes it, and Verify does it; there is never a record to copy', async () => {
  writes = false; await environment(); await add(SHOP);
  assert.ok(words(domains()).includes(`The record of ${SHOP} could not be written with the others of ${HOST} just now. Press Verify to try again.`));
  assert.deepEqual(needs().filter(n => n.startsWith(SHOP)), [`${SHOP} is not verified yet. PragOptics writes its record with the others of ${HOST}: press Verify to do it now, or leave it, the platform tries every day.`]); assert.deepEqual(asked(), []);
  writes = true; await page.press(act('domain-verify', SHOP)); await page.settle();
  assert.deepEqual(sent.at(-1), ['/verify', { host: SHOP }]); assert.equal(rows[1].status, 'VERIFIED'); assert.doesNotMatch(words(domains()), /could not be written|not verified yet/);
  // a record that went missing is put back the same way
  rows[1].status = 'FAILED'; await environment(); assert.deepEqual(needs().filter(n => n.startsWith(SHOP)), [`${SHOP} has lost its record. PragOptics writes it with the others of ${HOST}: press Verify to do it now, or leave it, the platform tries every day.`]); assert.deepEqual(asked(), []);
});
test('a name anywhere else is asked for its record as before, and the setup stays open on it', async () => {
  rows = [row(HOST, 'VERIFIED', SELF)]; await environment(); await page.press(act('dom-add-toggle')); assert.doesNotMatch(words(domains().querySelector('.ev-dom-door')), /needs no record/);
  await add(SHOP); assert.deepEqual(needs().filter(n => n.startsWith(SHOP)), [`${SHOP} needs its record where you manage the domain's DNS.`]); assert.deepEqual(asked(), [`_pragoptics-verify.${SHOP}`, `proof-of-${SHOP}`]);
  assert.ok(domains().querySelector('#evDomainHost')); assert.doesNotMatch(words(domains()), /Create the TXT record, then Verify/, 'the card already says it, with the record');
});
test('a domain of several names offers each its website, whether or not one is live: an address and its www together, a name the Studio is at not at all', async () => {
  rows.push(row(`www.${HOST}`, 'VERIFIED', { ...KEPT, under: HOST }), row(SHOP, 'VERIFIED', { ...KEPT, under: HOST }), row(`studio.${HOST}`, 'VERIFIED', { ...KEPT, under: HOST }, { binding: { status: 'BOUND', auto: true, url: `https://studio.${HOST}` } }));
  await environment(); assert.deepEqual(offered(), [HOST, SHOP]); assert.deepEqual(needs(), [`${HOST} is verified and not live yet.`, `www.${HOST} goes live with ${HOST}.`, `${SHOP} is verified and not live yet.`]);
  // one on its way says so and can be asked again; one that is live is not offered
  rows[0].serve = { status: 'SERVE_PENDING', site: 'root', records: [] }; await environment(); assert.deepEqual(offered(), [SHOP]); assert.ok(act('domain-serve-check', HOST)); assert.match(words(domains()), /Putting it live at harbor\.test\./);
  rows[0].serve = { status: 'SERVING', site: 'root', url: `https://${HOST}`, www: { host: `www.${HOST}`, status: 'SERVING' } }; await environment(); assert.deepEqual(offered(), [SHOP]);
  await environment('member'); assert.deepEqual([offered(), needs()], [[], []], 'someone who may not change domains is shown no press');
});
test('a name added by mistake is taken off by itself, asked once, and the domain it was under stays', async () => {
  await environment(); await add(SHOP); await add(`www.${HOST}`);
  assert.equal(act('domain-remove', HOST), null, 'the domain itself has its own press, below'); assert.ok(needs().includes(`www.${HOST} goes live with ${HOST}.`));
  await page.press(act('domain-remove', SHOP)); assert.match(words(act('domain-remove', SHOP)), /^Remove this name\?$/); assert.equal(rows.length, 3, 'nothing yet');
  await page.press(act('domain-remove', SHOP)); await page.settle(); assert.deepEqual(rows.map(r => r.host), [HOST, `www.${HOST}`]); assert.doesNotMatch(words(domains()), /shop\.harbor|is connected\./);
  await page.press(act('domain-remove', `www.${HOST}`)); await page.press(act('domain-remove', `www.${HOST}`)); await page.settle(); assert.deepEqual(rows.map(r => r.host), [HOST]);
});
test('the platform owner’s list says whose records a second name’s are written with', () => {
  assert.equal(recordsWords({ dns: { managed: 'platform', provider: 'spaceship', under: HOST } }), `PragOptics, with the records of ${HOST}`);
  assert.equal(recordsWords({ dns: { managed: 'platform', provider: 'spaceship', under: '' } }), 'PragOptics, at Spaceship');
});
