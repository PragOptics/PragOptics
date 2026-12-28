// The two builds pages, the platform's queue and a builder's own (2026-12-25, PO-0044): drawn and pressed through the pages'
// own code on a small page (tests/small-page.mjs), over a stand-in for the service that keeps the builds and answers in its
// shapes and its words (backend auth/buildsStore.js view, catalogRow, submit, retract, approve, reject, remove, diff;
// functions/builds.js for the gate and the review email). Where a build stands comes from one answer; what a press needs opens
// under its row; nothing reaches everyone on one press; and what a press did, or why it was refused, is said at the row.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smallPage } from './small-page.mjs';
import * as desk from '../src/account/buildsDesk.js';
import { rememberListFilter, rememberListView } from '../src/account/recordList.js';
import { esc } from '../src/ui/words.js';

const DAY = 86400000, NOW = Date.UTC(2026, 11, 25, 12), at = days => new Date(NOW + days * DAY).toISOString();
const page = smallPage('<header></header><main id="acctMain"></main>');

/* ---------- the service ---------- */

const RILEY = 'u-riley', LAKE = 'u-lake', OWNER = 'u-owner';
const build = (buildId, name, version, status, more = {}) => {
  const moduleId = name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), who = more.publisherUserId || RILEY;
  return { buildId, name, version, status, summary: '', type: 'module', handle: 'Harbor Tinting', publisherUserId: who, moduleId, lineage: `${moduleId}|${who}`, revision: 1, size: 20480, installs: 0, reason: '', ready: true,
    manifest: { settings: [], actions: [] }, submittedAt: null, reviewedAt: null, publishedAt: null, createdAt: at(-60), updatedAt: at(-60), supersededBy: '', previousBuildId: '', ...more };
};
const REASON = 'The settings form posts to an address outside the environment; use the environment\'s own mailer and submit it again.';
const BUILDS = () => [
  build('quote140x', 'Quote form', '1.4.0', 'pending', { revision: 3, summary: 'A quote form that mails the owner', manifest: { settings: [{ key: 'title' }, { key: 'replyTone' }], actions: [{ name: 'requestQuote' }] }, size: 76800, submittedAt: at(-1), updatedAt: at(-1), previousBuildId: 'quote132x' }),
  build('wall100x', 'Fabric <b>wall</b>', '1.0', 'pending', { handle: 'Lakeside Awnings', publisherUserId: LAKE, summary: 'Shows <i>every</i> fabric', submittedAt: at(-2), updatedAt: at(-2) }),
  build('quote132x', 'Quote form', '1.3.2', 'published', { revision: 2, installs: 12, publishedAt: at(-30), reviewedAt: at(-30), updatedAt: at(-30) }),
  build('reviews2x', 'Reviews', '2.0.1', 'published', { installs: 1284, publishedAt: at(-20), reviewedAt: at(-20), updatedAt: at(-20), manifest: { settings: [{ key: 'heading' }], actions: [] } }),
  build('breaklogx', 'Break-in log', '0.9.0', 'rejected', { reason: REASON, submittedAt: at(-5), reviewedAt: at(-4), updatedAt: at(-4) }),
  build('pricelstx', 'Price list', '0.1.0', 'draft', { revision: 0, lineage: '', updatedAt: at(-9) }),
  build('hours100x', 'Opening hours', '1.0', 'draft', { revision: 0, lineage: '', ready: false, size: 0, updatedAt: at(-12) }),
  build('quote120x', 'Quote form', '1.2.0', 'superseded', { installs: 3, publishedAt: at(-80), reviewedAt: at(-80), updatedAt: at(-30), supersededBy: 'quote132x' })
];
const DIFF = {
  quote140x: { version: '1.4.0', status: 'pending', revision: 3, against: { buildId: 'quote132x', version: '1.3.2', publishedAt: at(-30), installs: 12 },
    manifest: { name: null, summary: { from: 'A quote form', to: 'A quote form that mails the owner' }, version: { from: '1.3.2', to: '1.4.0' }, settings: { added: ['replyTone'], removed: [], changed: [{ key: 'title', from: { key: 'title', required: false }, to: { key: 'title', required: true } }] }, actions: { added: [], removed: ['oldAction'], changed: [] }, doors: { added: [], removed: [] } },
    files: [{ path: 'element.js', change: 'changed', size: [59392, 76800] }, { path: 'extra<b>.css', change: 'added', size: [null, 2048] }, { path: 'old.css', change: 'removed', size: [1024, null] }, { path: 'element.css', change: 'same', size: [300, 300] }],
    text: { 'manifest.json': { tooLarge: false, added: 2, removed: 1, hunks: [{ at: 3, lines: [' {', '-  "version": "1.3.2"', '+  "version": "1.4.0"', '+  "tone": "<i>"'] }, { at: 40, lines: ['+ end'] }] }, 'project.json': { tooLarge: true, linesA: 1600, linesB: 1700, hunks: [] } } },
  wall100x: { version: '1.0', status: 'pending', revision: 1, against: null,
    manifest: { name: { from: '', to: 'Fabric wall' }, summary: { from: '', to: '' }, version: { from: '', to: '1.0' }, settings: { added: ['fabric'], removed: [], changed: [] }, actions: { added: [], removed: [], changed: [] }, doors: { added: ['read'], removed: [] } },
    files: [{ path: 'element.js', change: 'added', size: [null, 33792] }], text: {} },
  breaklogx: { version: '0.9.0', status: 'rejected', revision: 1, against: { buildId: 'gone', version: '0.8.0', publishedAt: at(-50), installs: 0 }, manifest: { name: null, summary: null, version: { from: '0.8.0', to: '0.9.0' }, settings: { added: [], removed: [], changed: [] }, actions: { added: [], removed: [], changed: [] }, doors: { added: [], removed: [] } }, files: [{ path: 'element.js', change: 'same size', size: [10, 10] }], text: {} }
};
const refusal = (status, error, more = {}) => Object.assign(new Error(error), { status, data: { error, ...more } });
const CHANGED = 'This build changed while you were reviewing it. Refresh the Builds desk.';

let builds, me, sent, reads, broken, hold, reviewEmail, mailed, packaged, views;
const catalogRow = b => {
  const row = { buildId: b.buildId, name: b.name, summary: b.summary, type: b.type, moduleId: b.moduleId, version: b.version, status: b.status, handle: b.handle, publishedAt: b.publishedAt, installs: b.installs, assistantReady: b.manifest.actions.length > 0 };
  return b.publisherUserId !== me.userId ? row : { ...row, mine: true, ready: b.ready, reason: b.reason, heldFor: b.heldFor || '', revision: b.revision, size: b.size, settingsCount: b.manifest.settings.length, createdAt: b.createdAt, updatedAt: b.updatedAt };
};
function publish(b) {
  b.lineage ||= `${b.moduleId}|${b.publisherUserId}`;
  const prev = builds.find(x => x !== b && x.status === 'published' && x.lineage === b.lineage);
  Object.assign(b, { status: 'published', publishedAt: at(0), reviewedAt: at(0), updatedAt: at(0), reason: '', revision: b.revision || (prev ? prev.revision + 1 : 1) });
  if (prev) Object.assign(prev, { status: 'superseded', supersededBy: b.buildId, updatedAt: at(0) });
}
const numbers = v => String(v).split('.').map(Number), later = (a, b) => { const x = numbers(a), y = numbers(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const onRecord = b => ['published', 'superseded'].includes(b.status);
function nextOf(rows) {
  const used = rows.filter(r => onRecord(r) || r.status === 'pending').map(r => r.version).sort(later);
  if (!used.length) return '1.0';
  const top = numbers(used.pop()); top[top.length - 1] += 1; return top.join('.');
}
function packagesOf(list) {
  const by = new Map();
  for (const b of list.filter(x => x.publisherUserId === me.userId)) { const key = b.lineage || `${b.moduleId}|${b.publisherUserId}`; by.set(key, [...(by.get(key) || []), b]); }
  return [...by.entries()].map(([key, rows]) => {
    const rowOf = b => ({ ...catalogRow(b), replacedAt: b.status === 'superseded' ? b.updatedAt : null, supersededBy: b.supersededBy || '', from: b.fromBuildId ? { buildId: b.fromBuildId, version: b.fromVersion } : null, reviewedAt: b.reviewedAt, submittedAt: b.submittedAt });
    const board = rows.filter(onRecord).sort((x, y) => later(y.version, x.version)), rest = rows.filter(b => !onRecord(b)).sort((x, y) => String(y.updatedAt).localeCompare(String(x.updatedAt)));
    const current = rows.find(b => b.status === 'published') || null, head = current || board[0] || rest[0];
    return { packageId: key.replace(/[^a-z0-9]/g, '').slice(0, 16).padEnd(16, '0'), moduleId: head.moduleId, name: head.name, type: head.type, handle: head.handle, current: current ? rowOf(current) : null, versions: board.map(rowOf), drafts: rest.map(rowOf), next: nextOf(rows), installs: board.reduce((n, b) => n + b.installs, 0) };
  });
}
async function answer(method, path, body, view = '') {
  // a list is read as it stands when it is asked for, and may arrive late; a press is done when its answer comes
  const waits = hold, asked = method === 'GET' && !waits ? null : builds.map(b => ({ ...b }));
  if (waits) await waits;
  const failed = broken?.(method, path); if (failed) throw failed;
  const [, admin, id, verb] = /^\/(admin\/)?builds(?:\/([^/]+))?(?:\/([a-z-]+))?$/.exec(path) || [], b = builds.find(x => x.buildId === id);
  if (admin && !me.isAdmin) throw refusal(403, 'Admin only');
  if (method === 'GET' && !id) {
    const list = asked || builds;
    if (!admin && view === 'packages' && packaged) return structuredClone({ ok: true, packages: packagesOf(list) });   // a lane that has packages (PO-0239)
    if (!admin) return structuredClone({ ok: true, builds: list.filter(x => x.status === 'published' || x.publisherUserId === me.userId).map(catalogRow) });
    const order = { pending: 0, published: 1, rejected: 2, draft: 3 };
    return structuredClone({ ok: true, builds: [...list].sort((x, y) => (order[x.status] ?? 9) - (order[y.status] ?? 9)), ...(reviewEmail === undefined ? {} : { reviewEmail }) });
  }
  if (!b) throw refusal(404, 'No build by that id.');
  if (method === 'GET' && verb === 'diff') return structuredClone({ ok: true, buildId: id, ...DIFF[id] });
  if (method === 'DELETE') { builds = builds.filter(x => x !== b); return { ok: true, buildId: id, removed: true, files: 4 }; }
  if (verb === 'submit') { if (me.isAdmin) publish(b); else Object.assign(b, { status: 'pending', submittedAt: at(0), updatedAt: at(0), reason: '' }); return { ok: true, build: structuredClone(b) }; }
  if (verb === 'rollback') {
    const rows = builds.filter(x => (x.lineage || `${x.moduleId}|${x.publisherUserId}`) === (b.lineage || `${b.moduleId}|${b.publisherUserId}`)), current = rows.find(x => x.status === 'published');
    if (b.status === 'pending') throw refusal(409, 'This build is awaiting review. Retract it, or wait for the decision, then roll back.', { code: 'IN_REVIEW' });
    if (current === b) throw refusal(409, `${b.version} is the version on the board now.`, { code: 'ALREADY_CURRENT' });
    const made = { ...structuredClone(b), buildId: `${b.buildId}n`, name: (current || b).name, version: nextOf(rows), status: 'draft', installs: 0, revision: 0, fromBuildId: b.buildId, fromVersion: b.version, publishedAt: null, supersededBy: '', createdAt: at(0), updatedAt: at(0) };
    builds.push(made);
    if (me.isAdmin) publish(made); else Object.assign(made, { status: 'pending', submittedAt: at(0) });
    return { ok: true, build: structuredClone(made) };
  }
  if (verb === 'retract') { if (b.status !== 'pending') throw refusal(409, 'Only a build awaiting review can be retracted.'); Object.assign(b, { status: 'draft', updatedAt: at(0) }); return { ok: true, build: structuredClone(b) }; }
  if (verb === 'approve') { if (b.status === 'superseded') throw refusal(409, 'A newer build of this module is on the board.'); publish(b); return { ok: true, build: structuredClone(b) }; }
  if (verb === 'reject') { Object.assign(b, { status: 'rejected', reason: String(body.reason || '').trim().slice(0, 300), reviewedAt: at(0), updatedAt: at(0) }); return { ok: true, build: structuredClone(b) }; }
  if (verb === 'notify-review') { if (mailed++) throw refusal(429, 'A review email was requested recently. Wait one minute.'); return { ok: true, mailed: 1 }; }
  throw refusal(404, `no such route here: ${method} ${path}`);
}
const deps = {
  escapeHtml: esc, isAdmin: () => me.isAdmin, cachedPing: () => ({ user: { userId: me.userId, isAdmin: me.isAdmin } }),
  fmtDate: iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
  // account.js friendlyError, the parts a refusal here can meet
  friendlyError: (ex, words) => (ex?.sessionInvalidated ? '' : ex?.status === 404 ? 'This feature is not available yet.' : ex?.status === 403 ? 'This action is not available for your account.' : ex?.message || words),
  showError(id, text) { const el = document.getElementById(id); if (el) { el.textContent = text; el.hidden = !text; } },
  async apiFetch(address, { method = 'GET', body = '{}' } = {}) {
    const path = new URL(address).pathname.replace(/^.*?\/v1/, ''), said = JSON.parse(body), view = new URL(address).searchParams.get('view') || '';
    if (method === 'GET') { reads.push(path); views.push(view); } else sent.push({ method, path, body: said });
    return answer(method, path, said, view);
  }
};

/* ---------- the page ---------- */

const words = el => { const read = n => (n.childNodes ? (['P', 'BUTTON', 'DIV', 'DT', 'DD', 'SPAN', 'H4', 'H5', 'TD', 'TH'].includes(n.tagName) ? ` ${n.childNodes.map(read).join('')} ` : n.childNodes.map(read).join('')) : n.textContent); return el ? page.words({ textContent: read(el) }) : ''; };
const main = () => page.one('#acctMain');
const row = id => page.one(`[data-build-row="${id}"]`);
const lines = id => { const out = []; for (let el = row(id).nextElementSibling; el?.classList.contains('ev-note-row'); el = el.nextElementSibling) out.push(el); return out; };
const under = (id, kind) => words(lines(id).find(l => l.dataset.under === kind));
const icons = id => row(id).querySelectorAll('.ev-actions-cell [data-build-action]').map(b => b.dataset.buildAction);
const icon = (id, action) => row(id).querySelector(`.ev-actions-cell [data-build-action="${action}"]`);
const button = (id, action) => { const b = lines(id).flatMap(l => l.querySelectorAll(`[data-build-action="${action}"]`))[0]; assert.ok(b, `${action} under ${id}`); return b; };
const groups = () => page.all('#acctMain .ev-label-group').filter(g => !g.closest('.bd-diff-box')).map(g => [words(g.querySelector('h5')), g.querySelectorAll('[data-build-row]').map(r => r.dataset.buildRow)]);
const heads = heading => page.all('#acctMain .ev-label-group').find(g => words(g.querySelector('h5')).startsWith(heading)).querySelectorAll('thead th').filter(t => !t.closest('.bd-diff-box')).map(words);
const cell = (id, head) => { const r = row(id), g = r.closest('.ev-label-group'), n = g.querySelectorAll('thead th').map(words).indexOf(head); assert.ok(n >= 0, `${head} is a column`); return r.children[n]; };
const filters = () => page.all('#acctMain [data-list-action="filter"]').map(words);
const said = () => page.all('#acctMain [data-said]').map(words);
const opened = () => page.all('#acctMain .ev-actions-cell [aria-expanded="true"]').map(b => [b.dataset.id, b.dataset.buildAction]);

async function queue() { me = { userId: OWNER, isAdmin: true }; await desk.renderBuildsQueue(main(), deps); await page.settle(); }
async function mine({ admin = false } = {}) { me = { userId: admin ? OWNER : RILEY, isAdmin: admin }; await desk.renderMyBuilds(main(), deps); await page.settle(); }
const D_error = text => deps.showError('bqError', text);
const pause = () => { let go; hold = new Promise(r => { go = r; }); return async () => { hold = null; go(); await page.settle(); }; };

beforeEach(() => {
  builds = BUILDS(); sent = []; reads = []; broken = null; hold = null; reviewEmail = true; mailed = 0; packaged = false; views = []; page.byKeys = false; page.places = null; page.broughtIntoView.length = 0; page.focused = null;
  localStorage.clear(); for (const name of ['builds-queue', 'my-builds']) rememberListFilter(name, '');
});

test('where a build stands is said once, and only a published one is on the board', () => {
  const say = (status, more) => { const { state, word } = desk.buildStanding({ status, ...more }); return [state, word]; };
  assert.deepEqual(say('pending'), ['pending', 'Awaiting review']); assert.deepEqual(say('published'), ['published', 'On the board']);
  assert.deepEqual(say('rejected'), ['rejected', 'Sent back']); assert.deepEqual(say('superseded'), ['superseded', 'Replaced']);
  assert.deepEqual(say('draft', { ready: true }), ['draft', 'Ready to submit']); assert.deepEqual(say('draft'), ['draft', 'Not finished']); assert.deepEqual(say(undefined), ['draft', 'Not finished']);
  assert.deepEqual(say('withheld', { ready: true }), ['other', 'Not on the board'], 'a status this page does not know is never shown as on the board, nor as ready');
  assert.deepEqual(['pending', 'published', 'rejected', 'superseded', 'draft'].map(s => desk.buildStanding({ status: s }).tone), ['is-pending', 'is-verified', 'is-bad', 'is-quiet', 'is-quiet']);
  // only its builder can submit a finished draft: on My Builds it asks for that, in the platform's queue it asks for nothing
  const { state, word, tone } = desk.buildStanding({ status: 'draft', ready: true }, { operator: true }); assert.deepEqual([state, word, tone], ['draft', 'Not submitted', 'is-quiet']);
  assert.equal(desk.buildStanding({ status: 'draft', ready: true }).tone, 'is-pending'); assert.equal(desk.buildStanding({ status: 'draft' }, { operator: true }).word, 'Not finished');
});

test('a finished draft in the queue is its builder\'s to submit: quiet, in the list and as a card', async () => {
  await queue(); for (const view of ['list', 'cards']) {
    if (view === 'cards') await page.press('[data-list-action="view"][data-value="cards"]');
    const tag = page.one('[data-build-row="pricelstx"] .acct-tag'); assert.equal(words(tag), 'Not submitted'); assert.ok(tag.classList.contains('is-quiet'), view);
  }
  await mine(); const own = page.one('[data-build-row="pricelstx"] .acct-tag'); assert.equal(words(own), 'Ready to submit'); assert.ok(own.classList.contains('is-pending'));
});

test('the queue: what waits for review first, then the board, what was sent back and the drafts; a replaced build is not on the board', async () => {
  await queue();
  assert.deepEqual(groups(), [['Awaiting review 2', ['quote140x', 'wall100x']], ['On the board 2', ['quote132x', 'reviews2x']], ['Sent back 1', ['breaklogx']], ['Drafts 2', ['pricelstx', 'hours100x']]]);
  assert.deepEqual(filters(), ['Current (7)', 'Replaced (1)', 'All (8)']);
  await page.press('[data-list-action="filter"][data-value="past"]');
  assert.deepEqual(groups(), [['Replaced 1', ['quote120x']]]);
  await page.press('[data-list-action="filter"][data-value="all"]');
  assert.deepEqual(groups().map(g => g[0]), ['Awaiting review 2', 'On the board 2', 'Sent back 1', 'Drafts 2', 'Replaced 1']);
  assert.equal(reads.length, 1, 'a filter reads nothing');
});

test('with nothing replaced there is no filter, and a queue where nothing waits says so', async () => {
  builds = BUILDS().filter(b => !['superseded', 'pending'].includes(b.status));
  await queue();
  assert.deepEqual(filters(), []);
  assert.deepEqual(groups()[0], ['Awaiting review', []]); assert.match(words(main()), /Nothing is waiting for review\./);
  await mine();
  assert.ok(!groups().some(g => g[0].startsWith('Awaiting review')), 'on My Builds a group with nothing in it is left out');
});

test('My Builds: what needs its builder first; the builds of other people are not on it', async () => {
  builds.push(build('awning10x', 'Awning finder', '1.0', 'published', { handle: 'Lakeside Awnings', publisherUserId: LAKE, publishedAt: at(-2) }));
  await mine();
  assert.deepEqual(groups(), [['Sent back 1', ['breaklogx']], ['Drafts 2', ['pricelstx', 'hours100x']], ['Awaiting review 1', ['quote140x']], ['On the board 2', ['quote132x', 'reviews2x']]]);
  assert.deepEqual(filters(), ['Current (6)', 'Replaced (1)', 'All (7)']);
  assert.ok(!words(main()).includes('Awning finder'));
  builds = BUILDS().filter(b => b.status === 'superseded'); rememberListFilter('my-builds', '');
  await mine();
  assert.deepEqual(groups(), [['Replaced 1', ['quote120x']]], 'when every one is replaced the list is not empty');
});

test('each row has its facts under headings that say what they are', async () => {
  await queue();
  assert.deepEqual(heads('Awaiting review'), ['Build', 'Status', 'Builder', 'Actions']);
  assert.deepEqual(heads('On the board'), ['Build', 'Status', 'Builder', 'Installs'], 'nothing to press on the board: no actions column');
  assert.deepEqual(heads('Sent back'), ['Build', 'Status', 'Builder', 'Actions']);
  assert.deepEqual(heads('Drafts'), ['Build', 'Status', 'Builder']);
  const is = (id, facts) => { for (const [head, text] of Object.entries(facts)) assert.equal(words(cell(id, head)), text, `${id} ${head}`); };
  is('quote140x', { Build: 'Quote form v1.4.0 · revision 3', Status: 'Awaiting review submitted Dec 24, 2026', Builder: 'Harbor Tinting' });
  is('wall100x', { Build: 'Fabric <b>wall</b> v1.0 · revision 1', Status: 'Awaiting review submitted Dec 23, 2026', Builder: 'Lakeside Awnings' });
  is('reviews2x', { Status: 'On the board since Dec 5, 2026', Installs: '1,284' }); is('breaklogx', { Status: 'Sent back Dec 21, 2026' });
  is('pricelstx', { Build: 'Price list v0.1.0', Status: 'Not submitted changed Dec 16, 2026' }); is('hours100x', { Status: 'Not finished changed Dec 13, 2026' });
  // what it does and what it is are read whole on the line under the row, first of its lines
  assert.equal(under('quote140x', 'about'), 'A quote form that mails the owner Module · 2 settings · 75 KB · assistant-ready'); assert.equal(lines('breaklogx')[0].dataset.under, 'about');
  assert.equal(under('wall100x', 'about'), 'Shows <i>every</i> fabric Module · 20 KB'); assert.equal(under('breaklogx', 'about'), 'Module · 20 KB'); assert.equal(under('reviews2x', 'about'), 'Module · 1 setting · 20 KB'); assert.equal(under('hours100x', 'about'), 'Module', 'no size is known until its files are here');
  // one taken off the board after it was installed: its installs are said there, where no column has them
  builds.find(b => b.buildId === 'breaklogx').installs = 1207; await page.press('#bqRefresh'); assert.equal(under('breaklogx', 'about'), 'Module · 20 KB · 1,207 installs'); assert.equal(under('reviews2x', 'about'), 'Module · 1 setting · 20 KB');
  assert.ok(cell('reviews2x', 'Installs').classList.contains('adm-num'), 'a figure stands right, under its heading');
  await page.press('[data-list-action="filter"][data-value="past"]');
  assert.deepEqual(heads('Replaced'), ['Build', 'Status', 'Builder', 'Installs']); is('quote120x', { Status: 'Replaced Nov 25, 2026', Installs: '3' });
  await mine();
  assert.deepEqual(heads('Awaiting review'), ['Build', 'Status', 'Actions'], 'on My Builds every builder is the same person');
  is('quote140x', { Status: 'Awaiting review submitted Dec 24, 2026' }); is('breaklogx', { Status: 'Sent back Dec 21, 2026' }); assert.equal(under('quote140x', 'about'), 'A quote form that mails the owner Module · 2 settings · 75 KB · assistant-ready');
});

test('what may be pressed follows where the build stands, on both pages', async () => {
  await queue();
  assert.deepEqual(icons('quote140x'), ['diff', 'approve', 'reject', 'notify-review']); assert.deepEqual(icons('breaklogx'), ['diff', 'approve']);
  assert.equal(page.all('#acctMain [data-build-action="notify-review"]').length, 2, 'the review email is for what awaits review, nothing else');
  assert.equal(page.all('#acctMain [data-build-action="submit"], #acctMain [data-build-action="retract"], #acctMain [data-build-action="remove"]').length, 0);
  reviewEmail = undefined; await queue();
  assert.deepEqual(icons('quote140x'), ['diff', 'approve', 'reject'], 'a service that does not offer the review email gets no button for it');
  reviewEmail = true; await mine();
  assert.deepEqual(icons('quote140x'), ['diff', 'retract', 'remove']); assert.deepEqual(icons('breaklogx'), ['remove']); assert.deepEqual(icons('pricelstx'), ['remove']); assert.deepEqual(icons('hours100x'), ['remove']);
  assert.equal(row('quote132x').querySelector('[data-build-action]'), null);
  assert.deepEqual(page.all('#acctMain [data-build-action="submit"]').map(b => b.dataset.id), ['breaklogx', 'pricelstx'], 'a build is submitted from the line under its row, once it is finished');
  assert.equal(page.all('#acctMain [data-build-action="notify-review"], #acctMain [data-build-action="approve"], #acctMain [data-build-action="reject"]').length, 0);
  builds = [build('strange1x', 'Strange', '1.0', 'withheld')]; await mine();
  assert.equal(page.all('#acctMain [data-build-action]').length, 0, 'nothing is offered on a status this page does not know');
  builds = [build('bad id', 'No id', '1.0', 'rejected')]; await mine();
  assert.match(words(main()), /No id v1\.0/); assert.equal(page.all('#acctMain [data-build-action]').length, 0, 'nor on one whose id cannot be sent');
});

test('a build taken off for data it carried is offered neither to review nor to the board, which the service refuses; its reason says what to do instead', async () => {
  const why = 'This build carried data of its own (rows in Orders). Take it out, then publish it again as a new build.', held = id => Object.assign(builds.find(b => b.buildId === id), { status: 'rejected', reason: why, heldFor: 'data', ready: true });
  held('pricelstx'); held('quote140x');
  await mine(); assert.equal(lines('pricelstx').some(l => l.querySelector('[data-build-action="submit"]')), false); assert.deepEqual(icons('pricelstx'), ['remove']); assert.equal(under('pricelstx', 'reason'), `Reason: ${why}`);
  assert.doesNotMatch(lines('pricelstx').map(words).join(' '), /sends the same files again/);
  await queue(); assert.deepEqual(icons('quote140x'), ['diff']);
});
test('a sent-back build says why under its row, to the operator and to its builder; an unfinished one says what to do', async () => {
  await queue(); assert.equal(under('breaklogx', 'reason'), `Reason: ${REASON}`);
  assert.ok(!words(main()).includes('This sends the same files'), 'that is for its builder');
  await mine(); assert.equal(under('breaklogx', 'reason'), `Reason: ${REASON}`);
  assert.equal(under('breaklogx', 'steps'), 'This sends the same files again. To send a corrected version, publish it from the Studio. Submit for review');
  assert.equal(under('pricelstx', 'steps'), 'Submit for review');
  assert.match(under('hours100x', 'needs'), /^Not every file arrived\. Publish it again from the Studio, then remove this one\.$/);
  assert.equal(lines('pricelstx').some(l => l.dataset.under === 'needs'), false);
  builds.find(b => b.buildId === 'breaklogx').reason = ''; await mine();
  assert.equal(under('breaklogx', 'reason'), 'No reason was given.'); await queue(); assert.deepEqual(lines('breaklogx').map(l => l.dataset.under), ['about']);
});

test('Approve asks first, naming the version it replaces; nothing is sent until the answer', async () => {
  await queue(); await page.press(icon('quote140x', 'approve'));
  assert.deepEqual(sent, []); assert.deepEqual(opened(), [['quote140x', 'approve']]);
  assert.equal(under('quote140x', 'open'), 'List Quote form v1.4.0 on the board for everyone? It takes the place of v1.3.2. Whoever installed that version (12 installs) keeps it. Approve Not now');
  assert.equal(document.activeElement.dataset.buildAction, 'line-close', 'the keyboard lands on the answer that changes nothing');
  assert.equal(icon('quote140x', 'approve').hasAttribute('data-tip'), false, 'no bubble over what it opened');
  await page.press(button('quote140x', 'line-close'));
  assert.deepEqual(opened(), []); assert.deepEqual(sent, []); assert.equal(document.activeElement, icon('quote140x', 'approve'));
  await page.press(icon('quote140x', 'approve')); await page.press(button('quote140x', 'approve-yes'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/admin/builds/quote140x/approve', body: {} }]);
  assert.deepEqual(groups()[0], ['Awaiting review 1', ['wall100x']]); assert.deepEqual(groups()[1], ['On the board 2', ['quote140x', 'reviews2x']], 'the one it replaced has left the board');
  assert.equal(under('quote140x', 'said'), 'Approved. Quote form v1.4.0 is on the board for everyone, in place of v1.3.2.');
  assert.deepEqual(filters(), ['Current (6)', 'Replaced (2)', 'All (8)']);
});

test('Approve on the first build of a module, and on one that was sent back', async () => {
  await queue(); await page.press(icon('wall100x', 'approve'));
  assert.equal(under('wall100x', 'open'), 'List Fabric <b>wall</b> v1.0 on the board for everyone? Approve Not now');
  await page.press(icon('breaklogx', 'approve'));
  assert.deepEqual(opened(), [['breaklogx', 'approve']], 'one line at a time'); assert.deepEqual(lines('wall100x').map(l => l.dataset.under), ['about']);
  await page.press(button('breaklogx', 'approve-yes'));
  assert.equal(sent[0].path, '/admin/builds/breaklogx/approve'); assert.equal(under('breaklogx', 'said'), 'Approved. Break-in log v0.9.0 is on the board for everyone.');
  // the version on the board belongs to another builder: it is not what this one replaces
  builds.push(build('wallother', 'Fabric <b>wall</b>', '9.0', 'published', { installs: 4, publishedAt: at(-3) })); await queue(); await page.press(icon('wall100x', 'approve'));
  assert.ok(!under('wall100x', 'open').includes('9.0'));
});

test('sending a build back needs a reason of up to 300 characters, sent by Enter or the button', async () => {
  await queue(); await page.press(icon('quote140x', 'reject'));
  const box = () => page.one('#acctMain .bd-reason input');
  assert.match(under('quote140x', 'open'), /^Send Quote form v1\.4\.0 back to its builder\? They read your reason, up to 300 characters, on their My Builds page\./);
  assert.equal(box().getAttribute('maxlength'), '300'); assert.equal(document.activeElement, box());
  await page.press(button('quote140x', 'reject-send'));
  assert.deepEqual(sent, []); assert.equal(under('quote140x', 'said'), 'Write the reason first; the builder reads it.'); assert.equal(document.activeElement, box());
  page.type(box(), '  The form mails <outside>.  '); await page.key('Enter');
  assert.deepEqual(sent, [{ method: 'POST', path: '/admin/builds/quote140x/reject', body: { reason: 'The form mails <outside>.' } }]);
  assert.deepEqual(groups().find(g => g[0].startsWith('Sent back')), ['Sent back 2', ['quote140x', 'breaklogx']]);
  assert.equal(under('quote140x', 'reason'), 'Reason: The form mails <outside>.'); assert.equal(under('quote140x', 'said'), 'Sent back. The builder reads the reason on their My Builds page.');
});

test('a half-typed reason is kept: over Refresh, over List and Cards, and while another row is open', async () => {
  await queue(); await page.press(icon('quote140x', 'reject'));
  const box = () => page.one('#acctMain .bd-reason input');
  page.type(box(), 'The form mails'); await page.press('#bqRefresh'); assert.equal(box().value, 'The form mails');
  await page.press('[data-list-action="view"][data-value="cards"]'); assert.equal(box().value, 'The form mails');
  await page.press('[data-list-action="view"][data-value="list"]');
  await page.press(icon('wall100x', 'reject')); assert.equal(box().value, '', 'it is one build\'s reason, not another\'s');
  await page.press(icon('quote140x', 'reject')); assert.equal(box().value, 'The form mails');
  await page.key('Enter', box()); Object.assign(builds.find(b => b.buildId === 'quote140x'), { status: 'pending' }); await page.press('#bqRefresh');
  await page.press(icon('quote140x', 'reject')); assert.equal(box().value, '', 'sent, it is not there for the next one');
});

test('the review email is sent once, says it decides nothing, and its refusal is said at the row', async () => {
  await queue(); await page.press(icon('quote140x', 'notify-review'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/admin/builds/quote140x/notify-review', body: {} }]);
  assert.match(under('quote140x', 'said'), /still awaiting review/); assert.deepEqual(groups()[0][1], ['quote140x', 'wall100x'], 'nothing is approved by it');
  await page.press(icon('wall100x', 'notify-review'));
  assert.equal(under('wall100x', 'said'), 'A review email was requested recently. Wait one minute.'); assert.equal(said().length, 1, 'the earlier answer is gone');
  await page.press(icon('wall100x', 'approve')); assert.deepEqual(said(), [], 'and so is this one when a line opens');
  await page.press(icon('quote140x', 'notify-review')); assert.deepEqual(opened(), [['wall100x', 'approve']], 'a question open on another build stays');
});

test('What changed: only what did, its files with their sizes, and the lines of its text', async () => {
  await queue(); const go = pause(); page.press(icon('quote140x', 'diff')); await page.settle();
  assert.equal(under('quote140x', 'open'), 'Reading the changes…'); assert.deepEqual(opened(), [['quote140x', 'diff']]); await go();
  const text = under('quote140x', 'open');
  assert.match(text, /^Revision 3: v1\.4\.0 against v1\.3\.2, listed Nov 25, 2026, 12 installs\. Summary: A quote form → A quote form that mails the owner Settings added replyTone; changed title \(required\) Actions removed oldAction /);
  assert.ok(!/Doors|Name/.test(text), 'what is the same is not listed');
  const files = page.all('.bd-diff-box tbody tr').map(r => r.children.map(words));
  assert.deepEqual(files, [['element.js', 'changed', '58 KB → 75 KB'], ['extra<b>.css', 'added', '2 KB'], ['old.css', 'removed', 'was 1 KB'], ['element.css', 'same', '300 B']]);
  assert.match(text, /project\.json: too large to show line by line \(1,600 → 1,700 lines\)\./);
  const d = page.one('.bd-diff-box details'); assert.equal(words(d.querySelector('summary')), 'manifest.json: +2 −1 lines');
  assert.deepEqual(d.querySelectorAll('.is-add').map(x => x.textContent), ['+  "version": "1.4.0"', '+  "tone": "<i>"', '+ end']); assert.equal(d.querySelectorAll('.is-del').length, 1); assert.ok(d.textContent.includes('…'), 'what is between two changes is marked');
  assert.equal(reads.filter(r => r.endsWith('/diff')).length, 1); assert.deepEqual(sent, []);
  await page.press(icon('quote140x', 'diff')); assert.deepEqual(opened(), []); assert.deepEqual(lines('quote140x').map(l => l.dataset.under), ['about']);
});

test('What changed on a first build, and on one where nothing its manifest names did', async () => {
  await queue(); await page.press(icon('wall100x', 'diff'));
  assert.match(under('wall100x', 'open'), /^The first build of this module: there is nothing on the board to compare it with\. Settings fabric Doors read /);
  assert.ok(!under('wall100x', 'open').includes('→'));
  await page.press(icon('breaklogx', 'diff'));
  assert.match(under('breaklogx', 'open'), /^Revision 1: v0\.9\.0 against v0\.8\.0, listed Nov 5, 2026\. Its name, summary, settings, actions and doors are the same\. /);
});

test('the text a person opened in What changed stays open when the page is drawn again', async () => {
  await queue(); await page.press(icon('quote140x', 'diff'));
  const d = () => page.one('.bd-diff-box details'); assert.equal(d().hasAttribute('open'), false);
  d().setAttribute('open', ''); page.send('toggle', d()); await page.press('#bqRefresh');
  assert.equal(d().hasAttribute('open'), true); assert.equal(reads.filter(r => r.endsWith('/diff')).length, 1, 'what was read is not read again');
  d().removeAttribute('open'); page.send('toggle', d()); await page.press('#bqRefresh'); assert.equal(d().hasAttribute('open'), false);
});

test('changes that could not be read say so under the row; an answer that comes after its line closed is not drawn', async () => {
  await queue(); broken = (m, p) => (p.endsWith('/diff') ? refusal(503, 'The builds board is not set up on this lane yet.') : null);
  await page.press(icon('quote140x', 'diff')); assert.equal(under('quote140x', 'open'), 'The builds board is not set up on this lane yet.'); broken = null;
  await page.press(icon('quote140x', 'diff')); await page.press(icon('quote140x', 'diff')); assert.match(under('quote140x', 'open'), /^Revision 3/, 'pressed again, it is read again');
  await page.press(icon('quote140x', 'diff')); const go = pause(); page.press(icon('quote140x', 'diff')); await page.settle(); page.press(icon('wall100x', 'approve')); await page.settle(); await go();
  assert.deepEqual(opened(), [['wall100x', 'approve']]); assert.equal(page.all('.bd-diff-box').length, 0);
});

test('My Builds: a finished build goes to review from the line under it, and can be taken back', async () => {
  await mine(); assert.equal(words(button('pricelstx', 'submit')), 'Submit for review'); await page.press(button('pricelstx', 'submit'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/builds/pricelstx/submit', body: {} }]);
  assert.deepEqual(groups().find(g => g[0].startsWith('Awaiting'))[1], ['quote140x', 'pricelstx']); assert.equal(under('pricelstx', 'said'), 'Submitted for review. You can retract it until it is decided.');
  await page.press(icon('pricelstx', 'retract'));
  assert.equal(sent[1].path, '/builds/pricelstx/retract'); assert.equal(under('pricelstx', 'said'), 'Taken out of review. It is a draft again; submit it when it is ready.');
  assert.deepEqual(groups().find(g => g[0].startsWith('Drafts'))[1], ['pricelstx', 'hours100x']);
});

test('the platform owner\'s own build goes on the board at once: the page says so and asks first', async () => {
  builds.push(build('apparel10', 'Apparel Designer', '1.0.1', 'published', { publisherUserId: OWNER, installs: 1, publishedAt: at(-60) }), build('apparel11', 'Apparel Designer', '1.1.0', 'draft', { publisherUserId: OWNER, lineage: '', revision: 0 }));
  await mine({ admin: true }); assert.equal(words(button('apparel11', 'submit')), 'Put it on the board'); await page.press(button('apparel11', 'submit'));
  assert.deepEqual(sent, []);
  assert.equal(under('apparel11', 'open'), 'Put Apparel Designer v1.1.0 on the board for everyone now? A build of your own is not reviewed first. It takes the place of v1.0.1. Whoever installed that version (1 install) keeps it. Put it on the board Not now');
  assert.equal(lines('apparel11').some(l => l.dataset.under === 'steps'), false, 'the button that asked is not there twice');
  await page.press(button('apparel11', 'submit-yes'));
  assert.equal(sent[0].path, '/builds/apparel11/submit'); assert.equal(under('apparel11', 'said'), 'Apparel Designer v1.1.0 is on the board for everyone, in place of v1.0.1.');
});

test('Remove asks first and says what goes with it; the answer stands where the build stood', async () => {
  await mine(); await page.press(icon('quote140x', 'remove'));
  assert.equal(under('quote140x', 'open'), 'Remove Quote form v1.4.0 and its files? This can\'t be undone. It is taken out of review too. A site of yours that has it installed may not publish again until you take it off. Remove it Keep it');
  await page.press(icon('pricelstx', 'remove')); assert.ok(!lines('pricelstx').some(l => l.dataset.under === 'steps'), 'a question stands alone: the row\'s Submit steps aside until it is answered');
  await page.press(button('pricelstx', 'line-close')); assert.equal(under('pricelstx', 'steps'), 'Submit for review');
  await page.press(icon('hours100x', 'remove')); assert.equal(under('hours100x', 'open'), 'Remove Opening hours v1.0 and its files? This can\'t be undone. Remove it Keep it', 'an unfinished build was never installed anywhere');
  assert.deepEqual(sent, []); await page.press(button('hours100x', 'remove-yes'));
  assert.deepEqual(sent, [{ method: 'DELETE', path: '/builds/hours100x', body: {} }]); assert.equal(page.all('[data-build-row="hours100x"]').length, 0);
  assert.equal(under('pricelstx', 'said'), 'Opening hours v1.0 and its files are removed.', 'under the row next to it');
});

test('the last build removed leaves the empty page with the answer on it', async () => {
  builds = [build('pricelstx', 'Price list', '0.1.0', 'draft')]; await mine(); await page.press(icon('pricelstx', 'remove')); await page.press(button('pricelstx', 'remove-yes'));
  assert.deepEqual(said(), ['Price list v0.1.0 and its files are removed.']); assert.match(words(main()), /Nothing yet\. In the Studio, open a web app and choose Export, Publish as a module\./);
});

test('someone else decided it first: the list is read again, and the refusal is said where the build stands now', async () => {
  await queue(); await page.press(icon('quote140x', 'approve'));
  broken = (m, p) => { if (!p.endsWith('/approve')) return null; broken = null; Object.assign(builds.find(b => b.buildId === 'quote140x'), { status: 'rejected', reason: 'By email', updatedAt: at(0) }); return refusal(409, CHANGED); };
  await page.press(button('quote140x', 'approve-yes'));
  assert.deepEqual(groups().find(g => g[0].startsWith('Sent back'))[1], ['quote140x', 'breaklogx']); assert.equal(under('quote140x', 'said'), 'This build changed while you were reviewing it. The list is read again.');
  assert.equal(page.one('[data-said]').getAttribute('role'), 'alert'); assert.deepEqual(opened(), [['quote140x', 'approve']], 'it can still be approved, so the question stays');
  // gone altogether: said by the row next to where it stood
  await page.press(icon('wall100x', 'reject')); page.type('#acctMain .bd-reason input', 'x'); builds = builds.filter(b => b.buildId !== 'wall100x'); await page.press(button('wall100x', 'reject-send'));
  assert.deepEqual(said(), ['Fabric <b>wall</b> v1.0 is no longer here: it was removed since this list was read.']); assert.deepEqual(opened(), []);
});

test('an answer that cannot stand under its own build names it', async () => {
  await queue(); await page.press(icon('quote140x', 'approve'));
  broken = (m, p) => { if (!p.endsWith('/approve')) return null; broken = null; Object.assign(builds.find(b => b.buildId === 'quote140x'), { status: 'superseded', updatedAt: at(0) }); return refusal(409, 'A newer build of this module is on the board.'); };
  await page.press(button('quote140x', 'approve-yes'));
  assert.deepEqual(said(), ['Quote form v1.4.0: A newer build of this module is on the board.'], 'it stands among the replaced ones now, which are not in view'); assert.equal(under('wall100x', 'said'), said()[0]);
  await page.press('[data-list-action="filter"][data-value="past"]'); assert.equal(under('quote140x', 'said'), 'A newer build of this module is on the board.', 'under its own row its name is not said twice');
});

test('the service\'s own sentence is shown when a builder may not publish, not a general one', async () => {
  const tier = 'Publishing to the Builds board is for paid plans. A Free account can install builds and publish its own site; it does not publish builds.';
  await mine(); broken = (m) => (m === 'POST' ? refusal(403, tier, { code: 'PUBLISH_TIER' }) : null); await page.press(button('pricelstx', 'submit')); assert.equal(under('pricelstx', 'said'), tier);
  broken = (m) => (m === 'POST' ? Object.assign(new Error('gone'), { sessionInvalidated: true, status: 401, data: { error: 'Your session has ended.' } }) : null); await page.press(button('pricelstx', 'submit')); assert.deepEqual(said(), [], 'a session that ended says so itself');
});

test('while a press is out the page waits: its button says what it does, the others and Refresh are held, a second press sends nothing', async () => {
  await queue(); await page.press(icon('quote140x', 'reject')); page.type('#acctMain .bd-reason input', 'No'); const go = pause(); const send = button('quote140x', 'reject-send'); send.click(); send.click(); await page.settle();
  assert.equal(words(button('quote140x', 'reject-send')), 'Sending it back…'); assert.equal(button('quote140x', 'reject-send').getAttribute('aria-busy'), 'true'); assert.ok(page.one('#acctMain .bd-reason input').disabled);
  for (const b of page.all('#acctMain [data-build-action]')) assert.ok(b.disabled, `${b.dataset.buildAction} waits`);
  page.send('click', icon('wall100x', 'notify-review')); await page.settle();
  assert.ok(page.one('#bqRefresh').disabled); assert.match(icon('wall100x', 'approve').getAttribute('aria-label'), /Waiting for the answer: Sending it back/);
  await go(); assert.equal(sent.length, 1); assert.equal(page.one('#bqRefresh').disabled, false); assert.ok(!page.all('#acctMain [data-build-action]').some(b => b.disabled));
});

test('Refresh leaves the list on the page while it reads, and a line that no longer fits its build closes', async () => {
  await queue(); await page.press(icon('quote140x', 'approve')); Object.assign(builds.find(b => b.buildId === 'quote140x'), { status: 'published', publishedAt: at(0) }); const go = pause(); page.press('#bqRefresh'); await page.settle();
  assert.equal(groups().length, 4, 'the list is still there'); assert.ok(page.one('#bqRefresh').disabled); await go();
  assert.equal(page.all('#acctMain [data-under="open"]').length, 0); assert.deepEqual(groups()[1][1], ['quote140x', 'quote132x', 'reviews2x']); assert.equal(page.one('#bqRefresh').disabled, false);
});

test('a list that cannot be read: said at the top; one that is already on the page stays, unless the page is no longer theirs', async () => {
  broken = () => refusal(503, 'The builds board is not set up on this lane yet.'); await queue();
  assert.equal(words(page.one('#bqError')), 'The builds board is not set up on this lane yet.'); assert.equal(words(page.one('#bqBody')), ''); broken = null; await page.press('#bqRefresh'); assert.equal(page.one('#bqError').hidden, true); assert.equal(groups().length, 4);
  broken = () => new TypeError('Failed to fetch'); await page.press('#bqRefresh'); assert.equal(groups().length, 4); assert.equal(words(page.one('#bqError')), 'The builds could not be read again, so what is below may be out of date.');
  broken = () => refusal(403, 'Admin only'); await page.press('#bqRefresh'); assert.equal(groups().length, 0, 'refused: nothing of it stays'); assert.equal(words(page.one('#bqError')), 'This action is not available for your account.');
  broken = () => refusal(404, 'Not found'); await queue(); assert.equal(words(page.one('#bqBody')), 'The builds routes are not on this lane yet.');
});

test('a press that went through is said even when the list could not be read after it', async () => {
  await queue(); await page.press(icon('quote140x', 'approve')); broken = (m, p) => (m === 'GET' ? new TypeError('Failed to fetch') : null); await page.press(button('quote140x', 'approve-yes'));
  assert.deepEqual(groups()[1][1].includes('quote140x'), true, 'the row stands where the answer put it'); assert.equal(under('quote140x', 'said'), 'Approved. Quote form v1.4.0 is on the board for everyone, in place of v1.3.2.'); assert.match(words(page.one('#bqError')), /may be out of date/);
});

test('a list that arrives after a newer one is not drawn: it was read before the press', async () => {
  await queue(); await page.press(icon('quote140x', 'approve')); const go = pause(); page.press('#bqRefresh'); await page.settle(); hold = null;
  await page.press(button('quote140x', 'approve-yes')); assert.deepEqual(groups()[1][1], ['quote140x', 'reviews2x']);
  await go(); assert.deepEqual(groups()[1][1], ['quote140x', 'reviews2x'], 'the late list still had it waiting'); assert.match(under('quote140x', 'said'), /^Approved\./);
});

test('an answer that comes after the page was left draws nothing on the next one', async () => {
  await queue(); await page.press(icon('quote140x', 'approve')); const go = pause(); page.press(button('quote140x', 'approve-yes')); await page.settle(); main().innerHTML = '<p id="mbError" hidden></p><p id="bqError" hidden></p><p>Another page</p>'; await go();
  assert.equal(words(main()), 'Another page'); assert.equal(page.one('#bqError').hidden, true);
  // the same page opened again while the first one's list is still out: its error is not this one's
  for (const arrives of [new TypeError('Failed to fetch'), null]) {
    await queue(); const late = pause(); page.press('#bqRefresh'); await page.settle(); hold = null; await queue(); D_error('kept'); broken = () => arrives; await late(); broken = null;
    assert.equal(words(page.one('#bqError')), 'kept'); assert.equal(groups().length, 4);
  }
});

test('an empty board and an empty My Builds say how a build gets there', async () => {
  builds = []; await queue(); assert.match(words(page.one('#bqBody')), /^Nothing published yet\. Publish a web app as a module from the Studio's Export menu\.$/);
  await mine(); assert.match(words(page.one('#mbBody')), /^Nothing yet\. In the Studio, open a web app and choose Export, Publish as a module\.$/);
});

test('the reason\'s box keeps a line of its own where its buttons would leave it none', () => {
  const css = readFileSync(new URL('../css/views/account.css', import.meta.url), 'utf8');
  assert.match(css, /#accountView \.bd-reason \{[^}]*flex-wrap: wrap/); assert.match(css, /#accountView \.bd-reason \.acct-input \{[^}]*flex: 1 1 16rem/);
});

test('as cards the same builds carry the same facts, presses and lines', async () => {
  await queue(); await page.press('[data-list-action="view"][data-value="cards"]');
  const card = row('quote140x'); assert.ok(card.classList.contains('ev-label-card')); assert.match(words(card), /^Quote form v1\.4\.0 · revision 3 Awaiting review Builder Harbor Tinting Submitted Dec 24, 2026 Kind Module · 2 settings · 75 KB · assistant-ready What it does A quote form that mails the owner$/, 'each fact once, under its own name');
  assert.deepEqual(card.querySelectorAll('.ev-label-card-foot [data-build-action]').map(b => b.dataset.buildAction), ['diff', 'approve', 'reject', 'notify-review']);
  await page.press(card.querySelector('[data-build-action="approve"]')); assert.match(words(row('quote140x').querySelector('.ev-label-card-under')), /^List Quote form v1\.4\.0 on the board/);
  await page.press(row('quote140x').querySelector('[data-build-action="approve-yes"]')); assert.match(words(row('quote140x').querySelector('[data-under="said"]')), /^Approved\./);
});

test('more than a hundred on the board open on the first hundred', async () => {
  for (let i = 0; i < 240; i++) builds.push(build(`many${String(i).padStart(4, '0')}`, `Parts lookup ${i}`, '1.0', 'published', { publisherUserId: LAKE, publishedAt: at(-90 - i) })); await queue();
  const board = () => groups().find(g => g[0].startsWith('On the board')); assert.equal(board()[0], 'On the board 242'); assert.equal(board()[1].length, 100); await page.press('[data-list-action="rows"][data-value="published"]'); assert.equal(board()[1].length, 242);
});

test('a person who works by the keys keeps their place: on the button that opened a line, and on the answer of a press', async () => {
  page.byKeys = true; await queue(); await page.press(icon('quote140x', 'reject')); await page.press(button('quote140x', 'line-close')); assert.equal(document.activeElement, icon('quote140x', 'reject'));
  await page.press(icon('quote140x', 'approve')); await page.press(button('quote140x', 'approve-yes')); assert.equal(document.activeElement, page.one('[data-said]'), 'the row has nothing left to press');
  assert.ok(page.broughtIntoView.length, 'an answer out of sight is brought into view');
});

/* ---------- a module is one package with its versions inside it (PO-0239, 2026-12-28) ---------- */
// Cameron: "it should be a package, that has the latest build as the current ... i do not like what i am seeing in the front end,
// as far as tracking this, keeping it organized and contained, and auditable/ versionable."

// Its versions, under a package's row: the rows inside, one row's icons, the line under one, and a control on one
const versions = id => lines(id).find(l => l.dataset.under === 'history');
const versionRows = id => (versions(id)?.querySelectorAll('tr') || []).filter(r => r.parentElement.tagName === 'TBODY' && !r.classList.contains('ev-note-row'));
const version = (id, of) => { const r = versionRows(id).find(x => x.dataset.buildVersion === of); assert.ok(r, `${of} is in the versions of ${id}`); return r; };
const versionIcons = (id, of) => version(id, of).querySelectorAll('.btn-ico[data-build-action]').map(b => b.dataset.buildAction);
const versionUnder = (id, of, kind) => { const out = []; for (let el = version(id, of).nextElementSibling; el?.classList.contains('ev-note-row'); el = el.nextElementSibling) out.push(el); return words(out.find(l => l.dataset.under === kind)); };
const inVersion = (id, of, action) => { const b = version(id, of).querySelector(`[data-build-action="${action}"]`); assert.ok(b, `${action} on ${of}`); return b; };
const CONTACT = () => [build('contact20', 'Contact form', '2.0', 'published', { publisherUserId: OWNER, installs: 1, publishedAt: at(-98), updatedAt: at(-98) }),
  build('intake20', 'Intake form', '2.0', 'draft', { publisherUserId: OWNER, moduleId: 'contact-form', lineage: 'contact-form|u-owner', installs: 3, revision: 0, updatedAt: at(-60) })];

test('My Builds asks for packages; a lane that does not have them yet answers the builds one by one, drawn as before', async () => {
  await mine();
  assert.deepEqual(views, ['packages']);
  assert.deepEqual(groups().map(g => g[0]), ['Sent back 1', 'Drafts 2', 'Awaiting review 1', 'On the board 2'], 'nothing is lost on a lane that is a deploy behind');
  views = []; await queue(); assert.deepEqual(views, [''], 'the queue reviews builds one by one');
});

test('packages: one row for each module, by its version on the board; its next version on the way is said under it', async () => {
  packaged = true; await mine();
  assert.deepEqual(groups(), [['Sent back 1', ['breaklogx']], ['Drafts 2', ['pricelstx', 'hours100x']], ['On the board 2', ['quote132x', 'reviews2x']]], 'the version in review and the replaced one are inside Quote form');
  assert.deepEqual(filters(), [], 'a replaced version is in its package, so there is nothing to filter');
  assert.equal(words(cell('quote132x', 'Build')), 'Quote form v1.3.2 · revision 2');
  assert.match(under('quote132x', 'about'), /2 versions on record · 1 not on the board$/);
  assert.equal(under('quote132x', 'next'), 'v1.4.0 is awaiting review. Retract');
  assert.deepEqual(icons('quote132x'), ['history']);
  assert.deepEqual(icons('reviews2x'), [], 'a module with one version has no record to open');
  assert.deepEqual(icons('pricelstx'), ['remove'], 'a module that never reached the board is its draft, with what a draft offers');
  assert.equal(words(button('pricelstx', 'submit')), 'Submit for review');
});

test('the next version goes to review, and comes back, from the line under its module', async () => {
  builds.find(b => b.buildId === 'quote140x').status = 'draft';   // finished, not sent yet
  packaged = true; await mine();
  assert.equal(under('quote132x', 'next'), 'v1.4.0 is ready to submit. Submit for review');
  await page.press(button('quote132x', 'submit'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/builds/quote140x/submit', body: {} }]);
  assert.equal(under('quote132x', 'said'), 'Quote form v1.4.0: Submitted for review. You can retract it until it is decided.');
  assert.equal(under('quote132x', 'next'), 'v1.4.0 is awaiting review. Retract');
  await page.press(button('quote132x', 'retract'));
  assert.equal(under('quote132x', 'next'), 'v1.4.0 is ready to submit. Submit for review');
  // sent back: its reason is said with it
  Object.assign(builds.find(b => b.buildId === 'quote140x'), { status: 'rejected', reason: 'The reply address is not yours.' });
  await page.press('#mbRefresh');
  assert.equal(under('quote132x', 'next'), 'v1.4.0 was sent back. Reason: The reply address is not yours. Submit for review');
});

test('an older build that never reached the board asks for nothing on the row: it is in Its versions, quiet, to publish as the next number or to remove', async () => {
  builds = CONTACT(); packaged = true; await mine({ admin: true });
  assert.deepEqual(groups(), [['On the board 1', ['contact20']]]);
  assert.deepEqual(lines('contact20').map(l => l.dataset.under), ['about'], 'no step is pushed under the row for it');
  assert.match(under('contact20', 'about'), /· 1 not on the board$/);
  await page.press(icon('contact20', 'history'));
  assert.equal(words(version('contact20', 'intake20')), 'v2.0 Intake form Draft changed Oct 26, 2026 3');
  assert.ok(version('contact20', 'intake20').querySelector('.acct-tag').classList.contains('is-quiet'), 'not in the color of work that waits');
  assert.deepEqual(versionIcons('contact20', 'intake20'), ['rollback', 'remove']);
  assert.equal(inVersion('contact20', 'intake20', 'rollback').getAttribute('aria-label'), 'Put it on the board as v2.1');
  assert.deepEqual(versionIcons('contact20', 'contact20'), [], 'the version on the board asks for nothing');
});

test('Its versions: every version on record, newest first, then what is not on the board, each with what may be done', async () => {
  packaged = true; await mine(); await page.press(icon('quote132x', 'history'));
  assert.deepEqual(opened(), [['quote132x', 'history']]);
  assert.deepEqual(versions('quote132x').querySelectorAll('.ev-label-group h5').map(words), ['Versions on record 2', 'Not on the board 1']);
  assert.deepEqual(versionRows('quote132x').map(words), ['v1.3.2 On the board since Nov 25, 2026 12', 'v1.2.0 Replaced Nov 25, 2026 3', 'v1.4.0 Awaiting review submitted Dec 24, 2026 0']);
  assert.deepEqual(versionIcons('quote132x', 'quote120x'), ['rollback']); assert.equal(inVersion('quote132x', 'quote120x', 'rollback').getAttribute('aria-label'), 'Roll back to this version');
  assert.equal(versions('quote132x').querySelectorAll('.ev-actions-cell .btn-lead').length, 0, 'the Actions column holds icons alone, as in the list it is part of');
  assert.deepEqual(versionIcons('quote132x', 'quote140x'), ['diff', 'retract', 'remove'], 'the page\'s own icons for a build in review');
  assert.deepEqual(versionIcons('quote132x', 'quote132x'), []);
  await page.press(icon('quote132x', 'history'));
  assert.equal(versions('quote132x'), undefined, 'the same press puts them away');
});

test('a roll back asks under the version, says the number it takes and that nothing is removed; then it goes to review as that number', async () => {
  packaged = true; await mine(); await page.press(icon('quote132x', 'history')); await page.press(inVersion('quote132x', 'quote120x', 'rollback'));
  assert.deepEqual(sent, []);
  assert.equal(versionUnder('quote132x', 'quote120x', 'open'), 'Publish Quote form v1.2.0 again as v1.4.1? It goes on the board in place of v1.3.2, which stays in the history behind it. Nothing is moved or removed. It is reviewed first, as every version is. Publish it as v1.4.1 Not now');
  assert.equal(lines('quote132x').some(l => l.dataset.under === 'open'), false, 'the question is under the version, not under the module');
  await page.press(button('quote132x', 'rollback-yes'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/builds/quote120x/rollback', body: {} }]);
  assert.equal(under('quote132x', 'said'), 'Quote form v1.2.0 is submitted for review as v1.4.1. It goes on the board once it is approved; v1.3.2 stays there until then.');
  assert.match(under('quote132x', 'about'), /2 versions on record · 2 not on the board$/, 'the version rolled back from is still on record, and the new one waits');
  assert.deepEqual(versionRows('quote132x').map(r => r.dataset.buildVersion), ['quote132x', 'quote120x', 'quote120xn', 'quote140x'], 'the versions stay open, with the new one in them');
  assert.equal(versions('quote132x').querySelector('.is-asking'), null, 'and the question is answered');
});

test('the platform owner\'s own roll back goes on the board at once, and the version it replaced stays in the record', async () => {
  builds = [build('rev111', 'Reviews', '1.1.1', 'superseded', { publisherUserId: OWNER, installs: 1, publishedAt: at(-27), updatedAt: at(-16), supersededBy: 'rev112' }), build('rev112', 'Reviews', '1.1.2', 'published', { publisherUserId: OWNER, installs: 2, revision: 2, publishedAt: at(-16), updatedAt: at(-16) })];
  packaged = true; await mine({ admin: true }); await page.press(icon('rev112', 'history')); await page.press(inVersion('rev112', 'rev111', 'rollback'));
  assert.equal(versionUnder('rev112', 'rev111', 'open'), 'Publish Reviews v1.1.1 again as v1.1.3? It goes on the board in place of v1.1.2, which stays in the history behind it. Nothing is moved or removed. Publish it as v1.1.3 Not now');
  await page.press(button('rev112', 'rollback-yes'));
  assert.equal(said()[0], 'Reviews v1.1.1 is on the board for everyone as v1.1.3, in place of v1.1.2, which stays in the history.');
  assert.deepEqual(groups(), [['On the board 1', ['rev111n']]]);
  assert.deepEqual(opened(), [['rev111n', 'history']], 'its versions stay open on what the press made');
  assert.deepEqual(versionRows('rev111n').map(words), ['v1.1.3 made from v1.1.1 On the board since Dec 25, 2026 0', 'v1.1.2 Replaced Dec 25, 2026 2', 'v1.1.1 Replaced Dec 9, 2026 1'], '1.1.1 still exists, 1.1.2 is behind the new one');
  assert.deepEqual(['rev111n', 'rev112', 'rev111'].map(of => versionIcons('rev111n', of)), [[], ['rollback'], ['rollback']], 'each earlier version can be rolled back to');
  assert.equal(versions('rev111n').querySelector('.is-asking'), null, 'the question is answered');
});

test('a draft is put on the board as the next number from Its versions: the page says why, and asks first', async () => {
  builds = CONTACT(); packaged = true; await mine({ admin: true }); await page.press(icon('contact20', 'history')); await page.press(inVersion('contact20', 'intake20', 'rollback'));
  assert.deepEqual(sent, []);
  assert.equal(versionUnder('contact20', 'intake20', 'open'), 'Put Intake form v2.0 on the board as v2.1? Its own number is not after v2.0, the newest on record, and versions only go forward. It takes the place of v2.0 under the name on the board, Contact form. This draft stays as it is. Publish it as v2.1 Not now');
  await page.press(button('contact20', 'rollback-yes'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/builds/intake20/rollback', body: {} }]);
  assert.equal(said()[0], 'Intake form v2.0 is on the board for everyone as v2.1, named Contact form, in place of v2.0, which stays in the history.');
  assert.deepEqual(versionRows('intake20n').map(words), ['v2.1 made from the draft v2.0, Intake form On the board since Dec 25, 2026 0', 'v2.0 Replaced Dec 25, 2026 1', 'v2.0 Intake form Draft changed Oct 26, 2026 3'], 'the new version says what it was made from, and the draft is still there');
});

test('Not now on a question inside Its versions leaves them open; their own icon puts them away with whatever is asked', async () => {
  packaged = true; await mine(); await page.press(icon('quote132x', 'history')); await page.press(inVersion('quote132x', 'quote120x', 'rollback'));
  await page.press(button('quote132x', 'line-close'));
  assert.ok(versions('quote132x'), 'the versions are still there'); assert.equal(versions('quote132x').querySelector('.is-asking'), null);
  await page.press(inVersion('quote132x', 'quote140x', 'remove'));
  assert.match(versionUnder('quote132x', 'quote140x', 'open'), /^Remove Quote form v1\.4\.0 and its files\? This can't be undone\. It is taken out of review too\./);
  await page.press(icon('quote132x', 'history'));
  assert.deepEqual(lines('quote132x').map(l => l.dataset.under), ['about', 'next']);
  assert.deepEqual(sent, []);
});

test('Remove inside Its versions says how many times the build is installed, and the versions stay open for the next one', async () => {
  builds = [...CONTACT(), build('old19x', 'Contact form', '1.9', 'draft', { publisherUserId: OWNER, revision: 0, updatedAt: at(-70) })];
  packaged = true; await mine({ admin: true }); await page.press(icon('contact20', 'history')); await page.press(inVersion('contact20', 'intake20', 'remove'));
  assert.equal(versionUnder('contact20', 'intake20', 'open'), 'Remove Intake form v2.0 and its files? This can\'t be undone. It is installed 3 times. A site of yours that has it installed may not publish again until you take it off. Remove it Keep it');
  assert.deepEqual(sent, []);
  await page.press(button('contact20', 'remove-yes'));
  assert.deepEqual(sent, [{ method: 'DELETE', path: '/builds/intake20', body: {} }]);
  assert.equal(under('contact20', 'said'), 'Intake form v2.0 and its files are removed.');
  assert.deepEqual(versionRows('contact20').map(r => r.dataset.buildVersion), ['contact20', 'old19x'], 'the versions stay open');
  await page.press(inVersion('contact20', 'old19x', 'remove')); await page.press(button('contact20', 'remove-yes'));
  assert.equal(versions('contact20'), undefined, 'one version is left: there is no record to open');
  assert.deepEqual(icons('contact20'), []);
  assert.equal(under('contact20', 'said'), 'Contact form v1.9 and its files are removed.');
});

test('a module that never reached the board is its newest draft; an older draft of it is in Its versions', async () => {
  builds = [build('hrs11x', 'Opening hours', '1.1', 'draft', { revision: 0, updatedAt: at(-2) }), build('hrs10x', 'Opening hours', '1.0', 'draft', { revision: 0, updatedAt: at(-9) })];
  packaged = true; await mine();
  assert.deepEqual(groups(), [['Drafts 1', ['hrs11x']]]);
  assert.deepEqual(icons('hrs11x'), ['history', 'remove']);
  assert.equal(under('hrs11x', 'steps'), 'Submit for review');
  assert.equal(lines('hrs11x').some(l => l.dataset.under === 'next'), false, 'the row is the draft itself');
  await page.press(icon('hrs11x', 'history'));
  assert.deepEqual(versions('hrs11x').querySelectorAll('.ev-label-group h5').map(words), ['Versions on record', 'Not on the board 2']);
  assert.equal(words(versions('hrs11x').querySelector('.acct-empty')), 'No version has reached the board yet.');
  assert.deepEqual(versionIcons('hrs11x', 'hrs11x'), [], 'the row above is this draft already');
  assert.deepEqual(versionIcons('hrs11x', 'hrs10x'), ['submit', 'remove']);
  assert.equal(inVersion('hrs11x', 'hrs10x', 'submit').getAttribute('aria-label'), 'Submit for review');
  await page.press(inVersion('hrs11x', 'hrs10x', 'submit'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/builds/hrs10x/submit', body: {} }]);
  // until a version reaches the board the module's row is the build that changed last: the one just sent
  assert.deepEqual(groups(), [['Awaiting review 1', ['hrs10x']]]);
  assert.equal(under('hrs10x', 'said'), 'Submitted for review. You can retract it until it is decided.');
  assert.deepEqual(versionRows('hrs10x').map(r => r.dataset.buildVersion), ['hrs10x', 'hrs11x'], 'its versions stay open under the row it is now');
});

test('as cards a package is one card: its next version and its versions are on it', async () => {
  packaged = true; await mine(); await page.press('[data-list-action="view"][data-value="cards"]');
  const card = row('quote132x'); assert.ok(card.classList.contains('ev-label-card'));
  assert.deepEqual(card.querySelectorAll('.ev-label-card-under').map(u => u.dataset.under), ['next']);
  assert.deepEqual(card.querySelectorAll('.ev-label-card-foot [data-build-action]').map(b => b.dataset.buildAction), ['history']);
  await page.press(card.querySelector('.ev-label-card-foot [data-build-action="history"]'));
  assert.deepEqual(row('quote132x').querySelectorAll('.ev-label-card-under').map(u => u.dataset.under), ['next', 'history']);
  assert.deepEqual(row('quote132x').querySelectorAll('[data-build-version]').map(r => r.dataset.buildVersion), ['quote132x', 'quote120x', 'quote140x']);
});
