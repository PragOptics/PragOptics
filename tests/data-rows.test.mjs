// The rows of a data table (2026-12-25, PO-0044): the Environment page's Data card, whole on a small page (tests/small-page.mjs),
// over a stand-in for the service that keeps the tables and answers in its shapes and its words (backend functions/environmentData.js,
// functions/environmentApprovals.js, auth/tenantData.js, auth/approvals.js). The rows are the panel's one list, as a table or as cards;
// a row opens in place of the list with its head in view, and Back returns to it; a row is opened, decided and removed wherever in the
// table it stands, not only among the first fifty; and what a press did, or why it was refused, is said where it was pressed.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { smallPage } from './small-page.mjs';
import { esc } from '../src/ui/words.js';
import { renderEnvironment, bindEnvironmentActions } from '../src/account/environment.js';

const page = smallPage('<header></header><main id="acctMain"></main>');
const { words } = page;

/* ---------- the service ---------- */

const RANK = { viewer: 1, member: 2, developer: 3, admin: 4, agent: 4, owner: 5 };
const refusal = (status, error, code, more = {}) => Object.assign(new Error(error), { status, data: { error, ...(code ? { code } : {}), ...more } });
const key = n => `sub-${String(n).padStart(4, '0')}-4b7c-9d21`;
const PAT = { via: 'account', email: 'pat@harbor.test' }, BY_MAIL = { via: 'mail', to: ['riley@harbor.test', 'sam@harbor.test'] };
const LONG = 'Booked on Tuesday, done on Thursday. The office is ten degrees cooler and nobody has to squint at a screen in the afternoon any more.';
const review = (n, status, more = {}, fields = {}) => ({
  id: key(n), installId: 'inst-reviews', module: 'reviews', name: 'Reviews', lane: 'live', via: 'form', at: `2026-11-${String((n % 28) + 1).padStart(2, '0')}T12:00:00.000Z`,
  fields: { name: `Person ${n}`, email: `person${n}@example.test`, rating: '5', title: 'Great tint job', message: 'No bubbles.', ...fields }, status, origin: 'https://harbor.test',
  ...(status === 'pending' ? {} : { decidedAt: '2026-12-01T15:00:00.000Z', decidedBy: PAT }), ...more
});
const SENT = { mail: { from: 'hello@harbor.test', team: { to: ['riley@harbor.test'], at: '2026-11-02T12:00:01.000Z' }, visitor: { to: 'a@example.test', at: '2026-11-02T12:00:02.000Z' } } };
/** 64 reviews in key order; the 3rd and the 60th wait. */
const REVIEWS = () => Array.from({ length: 64 }, (_, i) => i + 1).map(n => [key(n), n === 3 ? review(n, 'pending', SENT, { message: LONG }) : n === 60 ? review(n, 'pending', { mailHeld: 'no-mailer' }) : n === 2 ? review(n, 'rejected', { decidedBy: BY_MAIL }) : review(n, 'approved', n % 5 ? {} : SENT)]);
const LOCKED = { read: 'viewer', write: 'member', formFed: true, studioWrite: false }, OPEN = { read: 'viewer', write: 'member', formFed: false, studioWrite: true };
const TABLES = () => ({
  reviews: { policy: { ...LOCKED }, owner: { installId: 'inst-reviews', label: 'Reviews' }, rows: new Map(REVIEWS()) },
  contacts: { policy: { ...OPEN }, owner: null, rows: new Map([['c-1', { name: 'Ana <b>Ruiz</b>', email: 'ana@example.test', at: '2026-12-02T12:00:00.000Z' }], ['c-2', { email: 'only@example.test', at: '2026-12-03T12:00:00.000Z' }]]) },
  settings: { policy: { ...OPEN }, owner: null, rows: new Map([['greeting', 'Welcome'], ['open_sundays', false], ['tint_days', 4]]) },
  mixed: { policy: { ...OPEN }, owner: null, rows: new Map([['m-1', { title: 'A record' }], ['m-2', 'A bare text']]) },
  breakins: { policy: { ...OPEN, write: 'developer' }, owner: null, rows: new Map([['b-1', { title: 'Side door', status: 'open', lines: [{ what: 'Drill', cost: 90 }] }], ['b-2', { title: 'Van', status: 'pending' }]]) },
  flags: { policy: { ...OPEN }, owner: null, rows: new Map([['f-1', { status: 'on' }]]) },
  waitlist: { policy: { ...OPEN }, owner: null, rows: new Map() },
  payroll: { policy: { ...OPEN, read: 'admin', write: 'owner' }, owner: null, rows: new Map([['p-1', { name: 'Sam' }]]) }
});
let tables, me, team, phase, asked, broken, wait, deciders;
// the service of December 25, 2026: 'newest' answers a table by the time its rows came (here the order they were put in), 'key' says a long one by its keys; null is the service before it
let order, orders;
let part = 50;   // how many rows go over to another name at one asking
/** Each row's version, a new one with every write; someone else writes one. */
let versions; const version = (table, k) => `W/"${versions.get(`${table}/${k}`) || 1}"`, wrote = (table, k) => versions.set(`${table}/${k}`, (versions.get(`${table}/${k}`) || 1) + 1);
const elsewhere = (table, k, value) => { tables[table].rows.set(k, value); wrote(table, k); };
const overVersion = (table, k, seen) => { if (seen && seen !== version(table, k)) throw refusal(409, 'This row changed after it was opened, so nothing was written. Look at it again, then decide.', 'ROW_CHANGED'); };
const may = (t, how) => RANK[me] >= RANK[t.policy[how]];
const listing = () => Object.entries(tables).map(([table, t]) => (may(t, 'read') ? { table, updatedAt: '2026-12-03T12:00:00.000Z', policy: { ...t.policy }, owner: t.owner, ...(t.renamingTo ? { renamingTo: t.renamingTo } : {}), canRead: true, canWrite: may(t, 'write') } : { table, canRead: false, canWrite: false, needs: t.policy.read }));
const view = (table, k, value) => ({ table, key: k, size: JSON.stringify(value).length, updatedAt: '2026-12-03T12:00:00.000Z', updatedBy: 'u', etag: version(table, k), value: structuredClone(value) });
const need = (t, how) => { if (!may(t, how)) throw refusal(403, `This table is ${how === 'read' ? 'read' : 'changed'} by a ${t.policy[how]} or above.`, how === 'read' ? 'TABLE_READ_DENIED' : 'TABLE_WRITE_DENIED', { needs: t.policy[how] }); };
const notPaused = code => { if (phase === 'SUSPENDED') throw refusal(409, 'This environment is paused: everything in it can still be read and downloaded, nothing new can be written.', code); };
const mayDecide = () => { if (!deciders.includes(me)) throw refusal(403, 'Only the people named to decide for Reviews can do this. The owner names them under Who decides on the Environment tab, Mail.', 'SCOPE_REQUIRED', { scope: 'approve_content' }); };
const formFed = (table, t) => refusal(403, 'This table is filled by a form.', 'TABLE_FORM_FED', { table, form: t.owner.label });
async function data(method, table, k, q, body) {
  if (!table) return { ok: true, environmentId: team, tables: listing() };
  const t = tables[table];
  // another name (2026-12-29, functions/environmentData.js renameTable): `part` rows go over at each asking
  if (method === 'PUT' && !k && body.name !== undefined) {
    notPaused('SUSPENDED'); if (RANK[me] < RANK.admin) throw refusal(403, 'Admins, an agent you let in, and the owner can rename a table. Your role is not among them.', 'RENAME_DENIED'); if (!t) throw refusal(404, 'No table by that name yet. A table appears here after its first row.', 'NO_TABLE');
    if (t.owner) throw refusal(409, `${t.owner.label} keeps its rows in this table by its name, so the name stays while that module is installed.`, 'TABLE_IN_USE');
    const to = body.name, taken = t.renamingTo ? '' : Object.keys(tables).find(x => x !== table && x.toLowerCase() === to.toLowerCase()); if (taken) throw refusal(409, `There is a table called ${taken} already. Choose another name.`, 'TABLE_EXISTS');
    t.renamingTo = to; tables[to] ||= { policy: { ...t.policy }, owner: null, rows: new Map() }; const some = [...t.rows].slice(0, part); for (const [x, v] of some) { tables[to].rows.set(x, v); t.rows.delete(x); } const done = !t.rows.size; if (done) delete tables[table];
    return { ok: true, environmentId: team, from: table, table: to, moved: some.length, done };
  }
  if (method === 'PUT' && !k) { if (me !== 'owner') throw refusal(403, 'Only the owner sets who sees a table.', 'OWNER_ONLY'); Object.assign(t.policy, body); return { ok: true, environmentId: team, table, policy: { ...t.policy } }; }
  if (method === 'GET') {
    need(t, 'read');
    if (k) { if (!t.rows.has(k)) throw refusal(404, 'No value at that key.'); return { ok: true, environmentId: team, ...view(table, k, t.rows.get(k)) }; }
    orders.push(q.get('order'));
    if (order === 'newest' && q.get('order') === 'newest') {
      const all = [...t.rows].reverse(), from = q.get('after') ? all.findIndex(([x]) => x === q.get('after')) + 1 : 0, items = all.slice(from, from + Number(q.get('limit')));
      return { ok: true, environmentId: team, table, order, items: items.map(([x, v]) => view(table, x, v)), nextAfter: from + items.length < all.length ? items.at(-1)[0] : null };
    }
    const all = [...t.rows].sort(([a], [b]) => (a < b ? -1 : 1)).filter(([x]) => !q.get('after') || x > q.get('after')), items = all.slice(0, Number(q.get('limit')));
    return { ok: true, ...(order && q.get('order') ? { order } : {}), environmentId: team, table, items: items.map(([x, v]) => view(table, x, v)), nextAfter: all.length > items.length ? items.at(-1)[0] : null };
  }
  notPaused('SUSPENDED'); need(t, 'write');
  const now = t.rows.get(k), locked = t.policy.formFed && !t.policy.studioWrite, after = method === 'PUT' ? body.value : null;
  // moving a row of a moderating module's table between its states, or removing one that waits, is the decision and asks for its right
  const decision = table === 'reviews' && (after ? now?.status !== after.status : now?.status === 'pending');
  if (decision) mayDecide();
  if (locked && !decision) throw formFed(table, t);
  overVersion(table, k, body.etag);
  if (method === 'DELETE') return { ok: true, environmentId: team, table, key: k, deleted: t.rows.delete(k), delta: 0 };
  t.rows.set(k, after); wrote(table, k);
  return { ok: true, environmentId: team, table, key: k, etag: version(table, k), size: 77, delta: 0, created: !now, updatedAt: '2026-12-25T06:00:00.000Z' };
}
function decide(installId, k, { decision }) {
  notPaused('ENV_SUSPENDED'); mayDecide();
  const { rows } = tables.reviews, v = rows.get(k), decidedAt = '2026-12-25T06:00:00.000Z', decidedBy = { via: 'account', email: `${me}@harbor.test`, userId: `u-${me}` };
  if (!v) throw refusal(404, 'That row is gone.', 'ROW_GONE');
  if (v.status !== 'pending') throw refusal(409, `Already ${v.status} on ${v.decidedAt}.`, 'ALREADY_DECIDED', { state: v.status, decidedAt: v.decidedAt, decidedBy: v.decidedBy });
  rows.set(k, { ...v, status: decision, decidedAt, decidedBy }); wrote('reviews', k);
  return { ok: true, environmentId: team, lane: 'live', decided: { installId, name: 'Reviews', table: 'reviews', key: k, status: decision, decidedAt, decidedBy, item: {} } };
}
async function answer(method, path, q, body) {
  if (path === '/tenant') return { ok: true, canManage: me === 'owner', canReadTeam: true, membership: { userId: `u-${me}`, role: me, status: 'ACTIVE' }, teams: [{ environmentId: team, organizationName: 'Harbor', role: me, own: true }], tenant: { environmentId: team, organizationName: 'Harbor', tier: 'user', phase, provisioned: true, limits: {}, usage: {} } };
  const at = /^\/environment\/(data|approvals)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(path);
  if (!at) throw refusal(404, `no such route here: ${method} ${path}`);
  const [, door, one = '', two = ''] = at.map(x => (x ? decodeURIComponent(x) : x));
  asked.push([method, door, one, two, q.get('limit')].filter(Boolean).join(' '));
  const held = one ? wait : null, ex = broken?.(method, door, one, two, q);
  // what is read is read when it is asked for; it only comes later
  const out = (async () => { if (ex) throw ex; if (door === 'data') return data(method, one, two, q, body); if (method === 'POST') return decide(one, two, body);
    return { ok: true, environmentId: team, lane: 'live', groups: [{ installId: 'inst-reviews', name: 'Reviews', table: 'reviews', intent: 'review', pending: 2, items: [], deciders: deciders.map(r => `${r}@harbor.test`), canDecide: deciders.includes(me) }], requests: [], studio: [], sharepoint: [], canDecide: true }; })();
  out.catch(() => {}); if (held) await held;
  return out;
}
const day = v => { const d = new Date(v); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
const deps = {
  escapeHtml: esc, friendlyError: (_ex, sentence) => sentence, fmtDate: day, fmtDay: day, isAdmin: () => false, cachedPing: () => ({ user: {} }), teamPicked() {},
  showError(id, text) { const el = document.getElementById(id); if (el) { el.textContent = text; el.hidden = !text; } },
  async apiFetch(address, { method = 'GET', body = '{}' } = {}) { const u = new URL(address); return answer(method, u.pathname.replace(/^.*?\/v1/, ''), u.searchParams, JSON.parse(body)); }
};
globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' });
bindEnvironmentActions(deps);

/* ---------- the page ---------- */

// the window: where a thing stands on the page, less how far the page is scrolled; the site's bar covers its first 85 pixels
let scrolled = 0; const moves = [];
window.scrollBy = ({ top, behavior }) => { assert.equal(behavior, 'instant'); scrolled += top; moves.push(top); };
const stands = of => { page.places = el => { if (el.matches('header')) return { bottom: 85 }; const top = of(el); return top === undefined ? {} : { top: top - scrolled, bottom: top - scrolled + 40 }; }; };
beforeEach(() => {
  [tables, me, phase, asked, broken, wait, deciders] = [TABLES(), 'owner', 'READY', [], null, null, ['owner', 'admin']];
  [order, orders, versions] = [null, [], new Map()];
  team = `env-${Number((team || 'env-0').slice(4)) + 1}`;
  page.places = null; page.byKeys = false; page.focused = null; moves.length = 0; scrolled = 0; localStorage.clear(); sessionStorage.clear();
});
async function environment(as = 'owner') { me = as; page.one('#acctMain').innerHTML = ''; await renderEnvironment(page.one('#acctMain'), deps); await page.settle(); }
/** The Environment page opened by this person, on this table's rows. */
async function open(table, as = 'owner', viewAs = '') { if (viewAs) localStorage.setItem('pragoptics_data_view', viewAs); await environment(as); asked.length = 0; await page.press(`#evData [data-env-action="data-open"][data-table="${table}"]`); }
/** The page opened by a link that names a table and a row. */
async function follow(table, row, as = 'owner') { sessionStorage.setItem('pragoptics_open_table', JSON.stringify({ table, row })); await environment(as); }
/** Holds every answer about one table or row until it is let go. */
const hold = () => { let go; wait = new Promise(r => { go = r; }); return async () => { wait = null; go(); await page.settle(); }; };
const card = () => page.one('#evData');
const act = (name, more = '') => card().querySelector(`[data-env-action="${name}"]${more}`);
const list = () => card().querySelector('.ev-labels');
const heads = () => list().querySelectorAll('thead th').map(words);
const trs = () => list().querySelectorAll('tbody > tr').filter(r => !r.dataset.under);
const cells = r => r.querySelectorAll('td').map(words);
const rowOf = name => { const r = trs().find(x => words(x.querySelector('.ev-label-main') || x) === name); if (!r) throw new Error(`${name} is not among the rows drawn`); return r; };
const cardsOf = () => list().querySelectorAll('.ev-label-card');
const factsOf = c => Object.fromEntries(c.querySelectorAll('dl > div').map(d => [words(d.querySelector('dt')), words(d.querySelector('dd'))]));
const eye = r => r.querySelector('button[data-env-action="data-row"]');
const head = () => card().querySelector('.ev-data-head');
const opened = () => card().querySelector('.ev-row-detail');
const nameOpen = () => words(head().querySelector('[data-row-name]'));
const tagOpen = () => { const t = head().querySelector('.acct-tag'); return t && `${words(t)} ${t.className.replace('acct-tag ', '')}`; };
const saidAt = () => { const p = opened()?.querySelector('[data-row-said]'); return p ? { text: words(p), bad: p.classList.contains('acct-error') } : null; };
const buttons = () => (opened()?.querySelectorAll('button') || []).map(b => words(b) || b.getAttribute('aria-label'));
const summary = () => words(card().querySelector('.ev-card-sum'));
const errors = () => card().querySelectorAll('.acct-error').map(words);

/* ---------- the list ---------- */

test('a table opens as the panel’s list: who, where it stands, when, then what was written, what became of its mail and who decided', async () => {
  await open('reviews'); assert.deepEqual(asked, ['GET data reviews 50']); assert.equal(summary(), 'reviews · 50 rows+');
  assert.equal(list().dataset.listView, 'list'); assert.ok(list().querySelector('.ev-label-scroll > table.ev-label-table'), 'the one table look');
  assert.deepEqual(heads(), ['Name', 'Status', 'When', 'Email', 'Rating', 'Title', 'Message', 'Mail', 'Decided by', 'Actions']);
  assert.deepEqual(cells(rowOf('Person 1')).slice(0, 9), ['Person 1', 'approveddecided Dec 1, 2026', 'Nov 2, 2026', 'person1@example.test', '5', 'Great tint job', 'No bubbles.', '—', 'pat@harbor.test']);
  assert.equal(cells(rowOf('Person 2'))[8], 'riley@harbor.test or sam@harbor.test, by mail', 'from an email: one of the people it went to');
  assert.deepEqual(cells(rowOf('Person 3')).filter((_, i) => [1, 7, 8].includes(i)), ['pending', 'team sent · submitter sent', '—']);
  assert.deepEqual(trs().slice(0, 3).map(r => r.querySelector('.acct-tag').className), ['acct-tag is-verified', 'acct-tag is-bad', 'acct-tag is-pending']);
  // a long text is one line in the table, whole in its tip
  assert.equal(rowOf('Person 3').querySelectorAll('td')[6].querySelector('[title]').getAttribute('title'), LONG);
  assert.equal(rowOf('Person 1').querySelector('td [title]'), null, 'a short one has no tip');
  // the whole row is the press, and its icon is the keyboard's way: a row that called itself a button hid its cells from a screen reader
  const r = rowOf('Person 1'); assert.equal(r.dataset.envAction, 'data-row'); assert.equal(r.getAttribute('role'), null); assert.equal(r.getAttribute('tabindex'), null); assert.equal(eye(r).getAttribute('aria-label'), 'Open this row');
});
test('a text of any length is cut in its cell and whole in the opened row, and a character of two is never cut in half', async () => {
  const at = n => `${'x'.repeat(n)}\u{1F600}${'y'.repeat(2000)}`; tables.contacts.rows.set('c-3', { name: at(119), email: 'long@example.test', note: at(299) });
  await open('contacts'); const [name, tip] = trs()[2].querySelectorAll('[title]');
  assert.equal(words(name), `${'x'.repeat(119)}…`); assert.equal(words(tip), `${'x'.repeat(299)}…`); assert.equal(tip.getAttribute('title').length, 1001); assert.ok(tip.getAttribute('title').isWellFormed());
  await page.press(eye(trs()[2])); assert.ok(words(opened()).includes('y'.repeat(2000))); assert.equal(nameOpen(), `${'x'.repeat(119)}…`);
});
test('a table that keeps a word of its own, one with no status, one with gaps and one of two kinds of rows are the same list', async () => {
  await open('breakins');
  assert.deepEqual(heads(), ['Title', 'Status', 'When', 'Lines', 'Actions']); assert.deepEqual(cells(rowOf('Side door')).slice(0, 4), ['Side door', 'open', 'Dec 3, 2026', '1 item']);
  assert.equal(rowOf('Side door').querySelector('.acct-tag').className, 'acct-tag is-quiet', 'a word the platform does not know has no color of its own');
  const other = async table => { await page.press(act('data-close')); await page.press(act('data-open', `[data-table="${table}"]`)); };
  await other('contacts'); assert.deepEqual(heads(), ['Name', 'When', 'Email', 'Actions']); assert.deepEqual(trs().map(r => cells(r).slice(0, 3)), [['Ana <b>Ruiz</b>', 'Dec 2, 2026', 'ana@example.test'], ['—', 'Dec 3, 2026', 'only@example.test']]);
  await page.press(eye(trs()[1])); assert.equal(nameOpen(), 'only@example.test', 'a row is called by its first field with something in it'); await page.press(act('data-row-back'));
  await other('mixed'); assert.deepEqual(heads(), ['Title', 'When', 'Actions']); assert.deepEqual(trs().map(r => cells(r)[0]), ['A record', 'A bare text']);
  await other('flags'); assert.deepEqual(heads(), ['Key', 'Status', 'When', 'Actions'], 'rows whose fields are all the platform’s own go by their key'); assert.deepEqual(cells(trs()[0]).slice(0, 2), ['f-1', 'on']);
});
/** A table of the person's own, with these rows, opened. */
const openOwn = async (rows, viewAs = '') => { tables.own = { policy: { ...OPEN }, owner: null, rows: new Map(rows.map((r, i) => [`o-${String(i).padStart(3, '0')}`, r])) }; await open('own', 'owner', viewAs); };
test('every field is a column, in the rows’ own order; numbers stand right under their heading, and a machine’s time reads as one', async () => {
  const at = '2026-12-23T19:21:36.483Z', said = new Date(at).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  await openOwn([{ sku: 'F-1', title: 'Film', price: 64.5, stock: 3, ref: '12', origin: 'Dallas', lane: 'I-45', due: '2026-12-30', synced: at }, { sku: 'F-2', title: 'Blade', price: 8, stock: 0, ref: '7' }]);
  assert.deepEqual(heads(), ['Title', 'When', 'Sku', 'Price', 'Stock', 'Ref', 'Origin', 'Lane', 'Due', 'Synced', 'Actions']);
  assert.deepEqual(cells(rowOf('Film')).slice(2, 10), ['F-1', '64.5', '3', '12', 'Dallas', 'I-45', '2026-12-30', said], 'a day typed on a form stays as it was typed');
  assert.deepEqual(list().querySelectorAll('th.adm-num').map(words), ['Price', 'Stock']); assert.deepEqual(rowOf('Blade').querySelectorAll('td.adm-num').map(words), ['8', '0'], 'a zero is a number, not a gap');
  assert.ok(list().querySelector('table.ev-data-rows'), 'no column of a table nobody has seen before is drawn quieter than the others');
});
test('what a row is called stands whole in its cell, on a second line when it needs one; only past 120 characters it is cut, the whole of it in its tip', async () => {
  const long = 'Ceramic window film, 35 percent, 60 inch by 100 foot roll, scratch resistant, for shops that cut by hand', most = 'x'.repeat(130);
  await openOwn([{ title: long, note: long }, { title: most }]); const [a, b] = trs().map(r => r.querySelector('.ev-label-main'));
  assert.equal(words(a), long); assert.equal(a.querySelector('[title]'), null, 'nothing is cut, so no bubble repeats it'); assert.equal(trs()[0].querySelectorAll('td [title]').length, 1, 'another text keeps to one line, with its tip');
  assert.equal(words(b), `${'x'.repeat(120)}…`); assert.equal(b.querySelector('[title]').getAttribute('title'), most);
});
test('a card shows a row’s first eight facts and says how many more it has; a table past forty fields says so under the rows', async () => {
  const many = (n, who = 'v') => Object.fromEntries(Array.from({ length: n }, (_, i) => [`fact_${i}`, `${who}${i}`]));
  await openOwn([{ name: 'Ana', ...many(12) }, { name: 'Bo', ...many(9, 'b') }], 'cards'); assert.deepEqual(Object.keys(factsOf(cardsOf()[0])), ['When', ...Array.from({ length: 8 }, (_, i) => `Fact ${i}`), 'More']); assert.equal(factsOf(cardsOf()[0]).More, '4 fields in the opened row');
  assert.equal(factsOf(cardsOf()[1]).More, '1 field in the opened row', 'counted on the row itself'); assert.doesNotMatch(words(card()), /left out/);
  await openOwn([{ name: 'Ana', ...many(8) }], 'cards'); assert.equal('More' in factsOf(cardsOf()[0]), false);
  await openOwn([{ name: 'Ana', ...many(44) }], 'table'); assert.equal(heads().length, 42); assert.match(words(card()), /5 more fields are in the opened row: the table shows the first 40\./);
  await page.press(eye(trs()[0])); assert.match(words(opened()), /Fact 43v43/); await page.press(act('data-row-back')); await page.press(act('data-view', '[data-value="visuals"]')); assert.doesNotMatch(words(card()), /the first 40/);
});
test('a card with too many facts shows the ones that tell rows apart: an id, or what reads the same on every row, waits in the opened row', async () => {
  const product = i => ({ supplier: '4f1c', shop: 'harbor.example.test', id: `gid://${i}`, productId: 81 + i, title: `Film ${i}`, handle: `film-${i}`, vendor: 'Harbor', type: i % 2 ? 'Film' : 'Tools', alt: `Roll ${i}`, tags: ['a'], image: `https://files.example.test/${i}.jpg` });
  await openOwn([product(1), product(2)], 'cards');
  // four tell the two apart; the other four places go to the first of the rest, and every fact stands in the row's own order
  assert.deepEqual(Object.keys(factsOf(cardsOf()[0])), ['When', 'Supplier', 'Shop', 'Id', 'Product id', 'Handle', 'Type', 'Alt', 'Image', 'More']);
  const few = i => ({ name: `Ana ${i}`, rating: '5', visit_id: 'v1', source: 'Website' }); await openOwn([few(1), few(2)], 'cards');
  assert.deepEqual(Object.keys(factsOf(cardsOf()[0])), ['When', 'Rating', 'Visit id', 'Source'], 'a row with few facts keeps every one, the same or not');
  const wide = i => ({ name: `Ana ${i}`, kind: 'Same', order_id: i, ...Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`fact_${n}`, `${n}-${i}`])) }); await openOwn([wide(1), wide(2)], 'cards');
  assert.deepEqual(Object.keys(factsOf(cardsOf()[1])), ['When', ...Array.from({ length: 8 }, (_, n) => `Fact ${n}`), 'More']); assert.equal(factsOf(cardsOf()[1]).More, '3 fields in the opened row');
  await openOwn([wide(1)], 'cards'); assert.deepEqual(Object.keys(factsOf(cardsOf()[0])).slice(0, 3), ['When', 'Kind', 'Fact 0'], 'one row alone has nothing to be told apart from: only its id waits');
  await page.press(act('data-view', '[data-value="table"]')); assert.equal(heads().length, 14, 'the table keeps every field, in the row’s own order');
});
test('a table of plain values names each one by its key', async () => {
  await open('settings');
  assert.deepEqual(heads(), ['Key', 'Value', 'When', 'Actions']); assert.deepEqual(trs().map(r => cells(r).slice(0, 2)), [['greeting', 'Welcome'], ['open_sundays', 'no'], ['tint_days', '4']]);
  await page.press(eye(rowOf('open_sundays'))); assert.equal(nameOpen(), 'open_sundays'); assert.equal(words(opened().querySelector('.ev-value-card')), 'no'); assert.equal(opened().querySelector('[data-text]').dataset.text, 'false');
});

test('Table, Cards or Visuals: the same rows, in the place and the look of every list’s own choice, kept in this browser', async () => {
  await open('reviews');
  const choice = () => list().querySelector('.ev-label-controls .ev-label-view').querySelectorAll('button');
  assert.deepEqual(choice().map(words), ['Table', 'Cards', 'Visuals']); assert.deepEqual(choice().map(b => b.getAttribute('aria-pressed')), ['true', 'false', 'false']);
  await page.press(choice()[1]);
  assert.equal(list().dataset.listView, 'cards'); assert.equal(cardsOf().length, 50); assert.equal(list().querySelector('table'), null);
  const c = cardsOf()[2];
  assert.equal(words(c.querySelector('strong')), 'Person 3'); assert.equal(c.querySelector('.ev-label-card-head .acct-tag').className, 'acct-tag is-pending');
  assert.deepEqual(factsOf(c), { When: 'Nov 4, 2026', Email: 'person3@example.test', Title: 'Great tint job', Rating: '5', Message: LONG, Mail: 'team sent · submitter sent', Decided: '—' });
  assert.deepEqual(c.querySelectorAll('.ev-fact-long').map(d => words(d.querySelector('dt'))), ['Email', 'Message', 'Mail'], 'what half a card cannot hold takes its whole width'); assert.equal(c.querySelector('[title]'), null, 'shown whole, it needs no tip');
  assert.equal(factsOf(cardsOf()[0]).Decided, 'Dec 1, 2026 by pat@harbor.test'); assert.equal(factsOf(cardsOf()[1]).Decided, 'Dec 1, 2026 by riley@harbor.test or sam@harbor.test, by mail');
  assert.equal(c.dataset.envAction, 'data-row', 'the whole card is the press too'); await page.press(c); assert.equal(nameOpen(), 'Person 3');
  await page.press(act('data-row-back')); assert.equal(cardsOf().length, 50);
  await page.press(choice()[2]); assert.ok(card().querySelector('.ev-vis')); assert.equal(card().querySelector('table'), null); assert.equal(act('data-more'), null); assert.match(words(card()), /Counts of the 50 rows loaded\./);
  assert.deepEqual(choice().map(b => b.getAttribute('aria-pressed')), ['false', 'false', 'true']); assert.equal(localStorage.getItem('pragoptics_data_view'), 'visuals'); assert.match(choice()[2].dataset.tip, /^Counts of the rows/);
  await page.press(choice()[0]); assert.equal(trs().length, 50);
  localStorage.setItem('pragoptics_data_view', 'grid'); await page.press(act('data-reload')); assert.equal(trs().length, 50, 'a choice this page does not know is the table');
});
test('Visuals counts every row once they are loaded; when the rest cannot be read it is said there', async () => {
  await open('reviews', 'owner', 'visuals'); asked.length = 0;
  broken = (m, d, t, k, q) => (q.get('after') ? refusal(503, 'The table could not be read just now.') : null); await page.press(act('data-load-all'));
  assert.deepEqual(errors(), ['The table could not be read just now.']); assert.match(words(card()), /Counts of the 50 rows loaded\./);
  broken = null; const go = hold(); act('data-load-all').click(); await page.settle(); assert.equal(act('data-load-all').getAttribute('aria-busy'), 'true'); assert.equal(act('data-reload').disabled, true); await go();
  assert.match(words(card()), /Counts of all 64 rows\./); assert.deepEqual(errors(), []); assert.equal(act('data-load-all'), null); assert.deepEqual(asked, ['GET data reviews 450', 'GET data reviews 450']);
});

test('the next rows come in under the ones there; when they cannot be read it is said at the button', async () => {
  await open('reviews'); assert.equal(trs().length, 50);
  const at = () => words(act('data-more').closest('.ev-rows-more'));
  broken = (m, d, t, k, q) => (q.get('after') ? refusal(503, 'The table could not be read just now.') : null);
  await page.press(act('data-more')); assert.equal(trs().length, 50); assert.equal(at(), 'Next 50 rowsThe table could not be read just now.');
  broken = null; const go = hold(); act('data-more').click(); await page.settle(); assert.equal(at(), 'Reading…'); assert.equal(act('data-reload').disabled, true, 'one read at a time'); await go();
  assert.equal(trs().length, 64); assert.equal(act('data-more'), null); assert.deepEqual(errors(), []); assert.equal(summary(), 'reviews · 64 rows');
});
test('Refresh keeps the rows on screen while it reads, and reads as many as were there', async () => {
  await open('reviews'); await page.press(act('data-more')); asked.length = 0;
  const go = hold(); tables.reviews.rows.delete(key(1)); act('data-reload').click(); await page.settle();
  assert.equal(trs().length, 64, 'still there'); assert.equal(act('data-reload').getAttribute('aria-busy'), 'true'); await go();
  assert.equal(trs().length, 63); assert.deepEqual(asked, ['GET data', 'GET data reviews 64'], 'one read of the list of tables, one of the rows'); assert.equal(act('data-reload').disabled, false);
  broken = (m, d, t) => (t ? refusal(503, 'The table could not be read just now.') : null); await page.press(act('data-reload'));
  assert.equal(trs().length, 63, 'a refresh that fails leaves them'); assert.deepEqual(errors(), ['The table could not be read just now.']);
  assert.ok(card().querySelector('.acct-error').previousElementSibling.classList.contains('ev-tbl-access'), 'right above them, under who sees them');
  broken = () => refusal(503, 'The table could not be read just now.'); await page.press(act('data-reload')); assert.deepEqual(errors(), ['The table could not be read just now.'], 'one reason for the rows and for the list of tables is said once');
  broken = (m, d, t) => (t ? null : refusal(503, 'The tables could not be listed just now.')); await page.press(act('data-reload')); assert.deepEqual(errors(), ['The tables could not be listed just now.']); assert.ok(card().querySelector('.acct-error').previousElementSibling.classList.contains('ev-tbl-access'));
  broken = null; me = 'member'; tables.reviews.policy.read = 'admin'; await page.press(act('data-reload'));
  assert.equal(list(), null, 'the rows this person may no longer read are gone from the page'); assert.match(errors()[0], /^Admins, an agent you let in, and the owner can see this table\. Your role is not among them\./); assert.doesNotMatch(words(card()), /This table is empty/);
});
test('more rows than one read brings are read again to the last one', async () => {
  tables.big = { policy: { ...OPEN }, owner: null, rows: new Map(Array.from({ length: 560 }, (_, i) => [`r-${String(i).padStart(4, '0')}`, { title: `Row ${i}` }])) };
  await open('big', 'owner', 'visuals'); await page.press(act('data-load-all')); assert.match(words(card()), /Counts of the first 500 rows\. The rest are not counted here\./);
  await page.press(list().querySelector('[data-value="table"]')); await page.press(act('data-more')); assert.equal(trs().length, 550); asked.length = 0;
  await page.press(act('data-reload')); assert.equal(trs().length, 550); assert.deepEqual(asked, ['GET data', 'GET data big 500', 'GET data big 50']);
});
test('the page’s own Refresh reads the open table again too, and the row that is open', async () => {
  await open('reviews'); await page.press(eye(rowOf('Person 3'))); asked.length = 0; tables.reviews.rows.set(key(3), review(3, 'rejected'));
  await page.press('[data-env-action="refresh"]'); assert.equal(nameOpen(), 'Person 3'); assert.equal(tagOpen(), 'rejected is-bad'); assert.deepEqual(asked.filter(a => /reviews/.test(a)), ['GET data reviews 50']);
  await follow('reviews', key(60)); asked.length = 0; tables.reviews.rows.set(key(60), review(60, 'approved')); await page.press('[data-env-action="refresh"]');
  assert.equal(tagOpen(), 'approved is-verified'); assert.deepEqual(asked.filter(a => /reviews/.test(a)), [`GET data reviews ${key(60)}`]);
});

/* ---------- a place on the page ---------- */

test('a row opens in place of the list with its head in view and the keyboard on Back; Back puts the page where it was', async () => {
  await open('reviews'); const frame = () => card().querySelector('.adm-table-scroll');
  frame().scrollLeft = 210; scrolled = 3000; stands(el => (el.id === 'evData' ? 400 : el.dataset.row === key(40) ? 3640 : undefined));
  await page.press(rowOf('Person 40'));
  assert.equal(nameOpen(), 'Person 40'); assert.equal(list(), null, 'the row stands in place of the list'); assert.equal(scrolled, 400 - 85 - 12, 'the card’s top comes up under the site’s bar'); assert.equal(document.activeElement, act('data-row-back'));
  await page.press(act('data-row-back')); assert.equal(scrolled, 3000, 'the row stands where it stood'); assert.equal(frame().scrollLeft, 210); assert.equal(document.activeElement, eye(rowOf('Person 40')));
});
test('a row opened with the card’s head in view moves nothing; its own small table starts at its left', async () => {
  await open('breakins'); card().querySelector('.adm-table-scroll').scrollLeft = 90; scrolled = 300; stands(el => (el.id === 'evData' ? 460 : 900));
  await page.press(eye(rowOf('Side door'))); assert.deepEqual(moves, []); assert.equal(opened().querySelector('.adm-table-scroll').scrollLeft, 0);
});
test('a table opened far down the list of tables comes up the same way, and All tables goes back to it', async () => {
  await environment(); page.byKeys = true; scrolled = 1500; stands(el => (el.id === 'evData' ? 200 : el.classList.contains('ev-tbl') ? 1900 : undefined));
  await page.press(act('data-open', '[data-table="settings"]')); assert.equal(scrolled, 200 - 85 - 12); assert.equal(document.activeElement, act('data-close'));
  await page.press(act('data-close')); assert.equal(scrolled, 1500); assert.equal(document.activeElement, act('data-open', '[data-table="settings"]'));
});
test('a redrawn card leaves its table where it was scrolled sideways, and the keyboard on the button it was on', async () => {
  await open('reviews'); card().querySelector('.adm-table-scroll').scrollLeft = 130; page.byKeys = true; await page.press(act('data-more'));
  assert.equal(card().querySelector('.adm-table-scroll').scrollLeft, 130); act('data-reload').focus(); await page.press(act('data-reload')); assert.equal(document.activeElement, act('data-reload'));
});

/* ---------- a link to a row ---------- */

test('a link to a row opens it wherever in the table it stands, with one read; Back reads the list then', async () => {
  stands(el => (el.id === 'evData' ? 1800 : undefined)); await follow('reviews', key(60));
  assert.equal(nameOpen(), 'Person 60'); assert.deepEqual(asked.filter(a => /reviews/.test(a)), [`GET data reviews ${key(60)}`]); assert.equal(scrolled, 1800 - 85 - 12);
  await page.press(act('data-row-back')); assert.equal(trs().length, 50); assert.equal(asked.at(-1), 'GET data reviews 50');
  // pressed with the card on the page already: the rows that are there stay for Back, and the row is read as it is now
  asked.length = 0; tables.reviews.rows.set(key(3), review(3, 'approved')); page.send('pragoptics:open-table', page.one('#evData'), { detail: { table: 'reviews', row: key(3) } }); await page.settle();
  assert.equal(nameOpen(), 'Person 3'); assert.equal(tagOpen(), 'approved is-verified'); assert.deepEqual(asked, [`GET data reviews ${key(3)}`]);
  await page.press(act('data-row-back')); assert.equal(trs().length, 50); assert.match(words(rowOf('Person 3')), /approved/); assert.equal(asked.length, 1);
});
test('a card that is pushed down while its row is read comes up again', async () => {
  let at = 700; stands(el => (el.id === 'evData' ? at : undefined)); sessionStorage.setItem('pragoptics_open_table', JSON.stringify({ table: 'reviews', row: key(60) }));
  const go = hold(); page.one('#acctMain').innerHTML = ''; const drawn = renderEnvironment(page.one('#acctMain'), deps); await page.settle(); assert.match(words(card()), /Reading the row…/); assert.equal(scrolled, 700 - 97);
  at = 1300; await go(); await drawn; assert.equal(nameOpen(), 'Person 60'); assert.equal(scrolled, 1300 - 97);
});
test('a link to a row that is gone opens the table and says so; one that cannot be read says why', async () => {
  await follow('reviews', 'sub-gone'); assert.equal(opened(), null); assert.equal(trs().length, 50); assert.deepEqual(errors(), ['That row is no longer in reviews.']);
  broken = (m, d, t, k) => (k ? refusal(503, 'The row could not be read just now.') : null); await follow('reviews', key(60)); assert.equal(trs().length, 50); assert.deepEqual(errors(), ['The row could not be read just now.']);
  // one that is on the page already stays open with the words at it
  page.send('pragoptics:open-table', page.one('#evData'), { detail: { table: 'reviews', row: key(3) } }); await page.settle(); assert.equal(nameOpen(), 'Person 3'); assert.deepEqual(saidAt(), { text: 'The row could not be read just now.', bad: true });
});
test('a link to a table this person may not read says who may, and reads nothing', async () => {
  stands(el => (el.id === 'evData' ? 1800 : undefined)); await follow('payroll', 'p-1', 'member');
  assert.equal(opened(), null); assert.equal(asked.some(a => /payroll/.test(a)), false); assert.match(errors()[0], /Admins, an agent you let in, and the owner/); assert.ok(act('data-open'), 'the list of tables'); assert.equal(scrolled, 1800 - 97);
});

/* ---------- a row opened ---------- */

test('an opened row: what was written first, then its presses, then the mail and the record', async () => {
  await open('reviews'); await page.press(eye(rowOf('Person 3')));
  const text = words(card()), order = ['Person 3', 'pending', 'Nov 4, 2026', key(3), 'person3@example.test', LONG.slice(0, 40), 'Approve', 'Reject', 'Mail', 'Sent to riley@harbor.test', 'Record', 'inst-reviews'].map(t => text.indexOf(t));
  assert.ok(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), order.join(' '));
  assert.deepEqual(buttons(), ['Approve', 'Reject', 'Copy as JSON', 'Remove this row']); assert.equal(tagOpen(), 'pending is-pending'); assert.ok(opened().querySelector('[data-text]').dataset.text.includes('"status": "pending"'));
  assert.equal(opened().querySelector('[data-env-action="data-row-back"]'), null); await page.press(act('data-row-back')); await page.press(eye(rowOf('Person 2')));
  assert.match(words(opened().querySelector('.ev-row-meta')), /decided Dec 1, 2026 through the mail sent to riley@harbor\.test, sam@harbor\.test/);
  // a machine's time reads as a person's, here as in the table, with the exact one in its tip
  const at = '2026-11-03T12:00:00.000Z', said = new Date(at).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const time = opened().querySelector(`[title="${at}"]`); assert.equal(words(time), said); assert.doesNotMatch(words(opened()), /T12:00:00/);
  await openOwn([{ name: 'Ana', due: '2026-12-30', lines: [{ what: 'Drill', took: at, due: '2026-12-31', qty: 2, each: 9.5, ref: '7' }, { what: 'Saw', qty: 0, ref: 8 }] }]); await page.press(eye(rowOf('Ana')));
  const lines = opened().querySelector('.ev-sub-table'); assert.deepEqual(lines.querySelectorAll('tbody tr').map(cells), [['Drill', said, '2026-12-31', '2', '9.5', '7'], ['Saw', '', '', '0', '', '8']]);
  assert.deepEqual(lines.querySelectorAll('th.adm-num').map(words), ['Qty', 'Each'], 'figures stand right, here as in the list'); assert.deepEqual(lines.querySelectorAll('td.adm-num').map(words), ['2', '9.5', '0', '']); assert.match(words(opened()), /Due2026-12-30/);
});
test('a decision is made on the open row and stays on it, on a row from a later page too', async () => {
  await open('reviews'); await page.press(act('data-more')); await page.press(eye(rowOf('Person 60'))); asked.length = 0; await page.press(act('data-approve'));
  assert.equal(nameOpen(), 'Person 60'); assert.equal(tagOpen(), 'approved is-verified'); assert.deepEqual(saidAt(), { text: 'Person 60 is approved.', bad: false });
  assert.match(words(opened().querySelector('.ev-row-meta')), /decided Dec 25, 2026 by owner@harbor\.test/); assert.deepEqual(asked, [`POST approvals inst-reviews ${key(60)}`], 'the answer says all that changed: nothing is read again'); assert.deepEqual(buttons(), ['Copy as JSON']);
  await page.press(act('data-row-back')); assert.equal(trs().length, 64, 'every page read stays'); assert.match(words(rowOf('Person 60')), /approved/); assert.equal(list().querySelector('[data-under]'), null, 'said once');
});
test('a row decided by someone else first, refused, or gone: said at the buttons, and the row as it stands now', async () => {
  await open('reviews'); await page.press(eye(rowOf('Person 3'))); asked.length = 0;
  tables.reviews.rows.set(key(3), review(3, 'rejected', { decidedBy: BY_MAIL }));
  await page.press(act('data-approve')); assert.deepEqual(saidAt(), { text: 'Already rejected on Dec 1, 2026.', bad: true }); assert.equal(tagOpen(), 'rejected is-bad'); assert.equal(act('data-approve'), null); assert.match(words(opened()), /through the mail sent to/);
  await page.press(act('data-row-back')); tables.reviews.rows.set(key(3), review(3, 'pending')); await page.press(act('data-reload')); await page.press(eye(rowOf('Person 3')));
  deciders = ['admin']; await page.press(act('data-reject')); assert.match(saidAt().text, /^Only the people named to decide for Reviews can do this\./); assert.equal(saidAt().bad, true); assert.equal(tagOpen(), 'pending is-pending'); assert.deepEqual(buttons(), ['Copy as JSON'], 'who decides is read again, and a press the service refuses is not offered twice');
  deciders = ['owner']; await open('reviews'); await page.press(eye(rowOf('Person 3'))); tables.reviews.rows.delete(key(3)); await page.press(act('data-approve'));
  assert.equal(opened(), null); assert.equal(trs().length, 49); assert.deepEqual(errors(), ['That row is no longer in reviews.']); assert.equal(list().querySelector('tr[data-under="said"]').previousElementSibling, rowOf('Person 2'));
  // two people in the same moment: the service has no more to say than that
  await open('reviews'); await page.press(eye(rowOf('Person 4'))); tables.reviews.rows.set(key(4), review(4, 'pending')); await page.press(act('data-row-back')); await page.press(act('data-reload')); await page.press(eye(rowOf('Person 4')));
  broken = (m) => { if (m !== 'POST') return null; tables.reviews.rows.set(key(4), review(4, 'rejected')); return refusal(409, 'Already decided a moment ago.', 'ALREADY_DECIDED'); }; await page.press(act('data-approve'));
  assert.deepEqual(saidAt(), { text: 'Already decided a moment ago.', bad: true }); assert.equal(tagOpen(), 'rejected is-bad');
  broken = m => (m === 'GET' ? null : refusal(500, '')); tables.reviews.rows.set(key(4), review(4, 'pending')); await page.press(act('data-row-back')); await page.press(act('data-reload')); await page.press(eye(rowOf('Person 4'))); await page.press(act('data-approve')); assert.deepEqual(saidAt(), { text: 'The row could not be marked approved.', bad: true });
});
test('a row with no form behind it is decided by writing its status, and a decision out holds every other press', async () => {
  await open('breakins'); await page.press(eye(rowOf('Van'))); asked.length = 0;
  const go = hold(); act('data-reject').click(); await page.settle();
  assert.equal(act('data-reject').getAttribute('aria-busy'), 'true'); assert.equal(act('data-approve').disabled, true); assert.equal(act('data-row-del-arm').disabled, true); assert.match(act('data-approve').dataset.tip, /^Waiting for the answer: Rejecting$/);
  await go(); assert.equal(tables.breakins.rows.get('b-2').status, 'rejected'); assert.deepEqual(asked, ['PUT data breakins b-2']); assert.deepEqual(saidAt(), { text: 'Van is rejected.', bad: false }); assert.equal(act('data-row-del-arm').disabled, false); assert.match(words(opened().querySelector('.ev-row-meta')), /77 B/);
});
test('gone back to the list before the answer comes: it is said under the row, and another row waits meanwhile', async () => {
  await open('reviews'); await page.press(eye(rowOf('Person 3'))); const go = hold(); act('data-approve').click(); await page.settle(); await page.press(act('data-row-back'));
  tables.reviews.rows.set(key(4), review(4, 'pending')); assert.match(words(rowOf('Person 3')), /pending/); await go();
  assert.match(words(rowOf('Person 3')), /approved/); const line = rowOf('Person 3').nextElementSibling; assert.equal(line.dataset.under, 'said'); assert.equal(words(line), 'Person 3 is approved.');
  await page.press(eye(rowOf('Person 5'))); await page.press(act('data-row-back')); assert.equal(list().querySelector('[data-under]'), null, 'said once');
  await open('breakins'); tables.breakins.rows.set('b-1', { title: 'Side door', status: 'pending' }); await page.press(act('data-reload')); await page.press(eye(rowOf('Van'))); const then = hold(); act('data-approve').click(); await page.settle(); await page.press(act('data-row-back')); await page.press(eye(rowOf('Side door')));
  assert.equal(act('data-approve').disabled, true); assert.equal(act('data-approve').dataset.tip, 'Waiting for the change to another row'); await then(); assert.equal(act('data-approve').disabled, false); assert.equal(saidAt(), null, 'what was said is about the other row');
  await page.press(act('data-row-back')); assert.equal(words(rowOf('Van').nextElementSibling), 'Van is approved.');
});
test('a read that was out when a row was decided does not bring back how it stood before', async () => {
  await open('reviews'); const first = hold(); act('data-reload').click(); await page.settle(); const reads = wait; wait = null; await page.press(eye(rowOf('Person 3'))); await page.press(act('data-approve')); assert.equal(tagOpen(), 'approved is-verified');
  wait = reads; await first(); assert.equal(tagOpen(), 'approved is-verified'); await page.press(act('data-row-back')); assert.match(words(rowOf('Person 3')), /approved/);
  // the same for the one row a link reads
  await open('reviews'); tables.reviews.rows.set(key(3), review(3, 'pending')); await page.press(act('data-reload')); const one = hold(), link = wait; page.send('pragoptics:open-table', page.one('#evData'), { detail: { table: 'reviews', row: key(3) } }); await page.settle(); wait = null;
  await page.press(act('data-reject')); wait = link; await one(); assert.equal(tagOpen(), 'rejected is-bad');
});
test('the next rows come in while a row is decided, and both stay', async () => {
  await open('reviews'); const more = hold(), out = wait; act('data-more').click(); await page.settle(); wait = null; await page.press(eye(rowOf('Person 3'))); await page.press(act('data-approve')); wait = out; await more();
  await page.press(act('data-row-back')); assert.equal(trs().length, 64); assert.match(words(rowOf('Person 3')), /approved/);
});

/* ---------- a row removed ---------- */

const typeDelete = async (text = 'DELETE') => { await page.press(act('data-row-del-arm')); page.type('#evRowDelete', text); };
test('the newest row stands first, page after page, and one that came in since stands first after a Refresh', async () => {
  order = 'newest'; await open('reviews');
  const names = () => trs().map(r => words(r.querySelector('.ev-label-main')));
  assert.deepEqual(names().slice(0, 2), ['Person 64', 'Person 63']);
  await page.press(act('data-more')); assert.deepEqual([names().length, names().at(-1)], [64, 'Person 1']);
  tables.reviews.rows.set(key(65), review(65, 'pending')); await page.press(act('data-reload'));
  assert.equal(names()[0], 'Person 65'); assert.deepEqual([...new Set(orders)], ['newest'], 'every read asks for it');
  assert.doesNotMatch(words(card()), /order of their keys/);
});
test('a table too long to sort by time says its rows come by their keys; one a form fills does not, its keys follow the time', async () => {
  order = 'key'; await open('contacts'); assert.match(words(card()), /This table is too long to sort by time, so its rows come in the order of their keys\./);
  await page.press(act('data-close')); await page.press('#evData [data-env-action="data-open"][data-table="reviews"]'); assert.doesNotMatch(words(card()), /order of their keys/);
});
test('a row changed by someone else after it was opened: a decision or a removal over the old one writes nothing, the row is read again, and the next press goes over what is on the screen', async () => {
  tables.breakins.rows.set('b-1', { title: 'Side door', status: 'pending' }); await open('breakins');
  await page.press(rowOf('Side door')); elsewhere('breakins', 'b-1', { title: 'Side door, forced', status: 'pending' });
  await page.press(act('data-approve'));
  assert.deepEqual(saidAt(), { text: 'This row changed after it was opened, so nothing was written. Look at it again, then decide.', bad: true });
  assert.deepEqual([nameOpen(), tables.breakins.rows.get('b-1').status], ['Side door, forced', 'pending']);
  await page.press(act('data-approve')); assert.equal(tables.breakins.rows.get('b-1').status, 'approved');
  // its own write is no change by someone else
  elsewhere('breakins', 'b-1', { title: 'Side door, repaired', status: 'approved' });
  const remove = async () => { await page.press(act('data-row-del-arm')); await page.type('#evRowDelete', 'DELETE'); await page.press(act('data-row-del-go')); };
  await remove(); assert.equal(saidAt().bad, true); assert.equal(nameOpen(), 'Side door, repaired'); assert.ok(tables.breakins.rows.has('b-1'));
  await remove(); assert.equal(tables.breakins.rows.has('b-1'), false);
});
test('a row this person decided is removed on the next press: the decision is their own, not a change by someone else', async () => {
  tables.reviews.policy.studioWrite = true; await open('reviews'); await page.press(rowOf('Person 3')); await page.press(act('data-approve')); assert.equal(saidAt().bad, false);
  await page.press(act('data-row-del-arm')); await page.type('#evRowDelete', 'DELETE'); await page.press(act('data-row-del-go'));
  assert.equal(tables.reviews.rows.has(key(3)), false);
});
test('a row is removed after DELETE is typed; the list stays where it was and says what went', async () => {
  await open('reviews'); scrolled = 500; stands(el => (el.id === 'evData' ? 400 : el.dataset.row === key(3) ? 1200 : el.dataset.rowSaid !== undefined ? 1190 : undefined));
  await page.press(eye(rowOf('Person 3'))); await page.press(act('data-row-del-arm'));
  assert.match(words(opened()), /Remove Person 3 for good\? Type DELETE to go ahead\./); assert.deepEqual(buttons(), ['Remove', 'Keep it'], 'the question stands alone'); assert.equal(document.activeElement.id, 'evRowDelete');
  page.type('#evRowDelete', 'delete'); await page.press(act('data-row-del-go')); assert.deepEqual(saidAt(), { text: 'Type DELETE in capitals to remove it.', bad: true }); assert.equal(page.one('#evRowDelete').value, 'delete', 'what is typed stays'); assert.equal(document.activeElement.id, 'evRowDelete');
  await page.press(act('data-row-del-cancel')); assert.deepEqual(buttons(), ['Approve', 'Reject', 'Copy as JSON', 'Remove this row']); assert.equal(document.activeElement, act('data-row-del-arm')); assert.equal(saidAt(), null);
  await page.press(act('data-row-del-arm')); assert.equal(page.one('#evRowDelete').value, ''); page.type('#evRowDelete', ' DELETE '); asked.length = 0; const go = hold(); await page.key('Enter');
  assert.equal(act('data-row-del-go').getAttribute('aria-busy'), 'true'); assert.equal(act('data-row-del-cancel').disabled, true); assert.equal(page.one('#evRowDelete').disabled, true); await go();
  assert.deepEqual(asked, [`DELETE data reviews ${key(3)}`], 'nothing is read again'); assert.equal(tables.reviews.rows.has(key(3)), false); assert.equal(trs().length, 49); assert.equal(summary(), 'reviews · 49 rows+');
  const line = list().querySelector('tr[data-under="said"]'); assert.equal(words(line), 'Person 3 is removed.'); assert.equal(line.previousElementSibling, rowOf('Person 2'), 'where the row stood'); assert.equal(scrolled, 490, 'the line stands where the row stood in the window'); assert.equal(document.activeElement, eye(rowOf('Person 4')));
  await page.press(eye(rowOf('Person 4'))); await page.press(act('data-row-back')); assert.equal(list().querySelector('[data-under]'), null, 'said once');
});
test('the first row, the last one there is, one already gone, and one a link opened', async () => {
  await open('settings'); const remove = async name => { await page.press(eye(rowOf(name))); await typeDelete(); await page.press(act('data-row-del-go')); }, over = () => words(card().querySelector('[data-row-said]'));
  await remove('greeting'); assert.equal(over(), 'greeting is removed.'); assert.equal(trs().length, 2); assert.equal(document.activeElement, eye(rowOf('open_sundays')));
  tables.settings.rows.delete('open_sundays'); await remove('open_sundays'); assert.equal(over(), 'open_sundays was already gone.');
  await remove('tint_days'); assert.equal(over(), 'tint_days is removed.'); assert.match(words(card()), /This table is empty\./); assert.equal(document.activeElement, act('data-close'));
  await follow('reviews', key(60)); await typeDelete(); await page.press(act('data-row-del-go')); assert.equal(over(), 'Person 60 is removed.'); assert.equal(trs().length, 50);
});
test('a removal that is refused says why at its row, and shows the row as it stands now', async () => {
  await open('reviews'); await page.press(eye(rowOf('Person 3'))); await typeDelete();
  tables.reviews.rows.set(key(3), review(3, 'approved')); await page.press(act('data-row-del-go'));
  assert.match(saidAt().text, /^This table is filled by Reviews on your website\./); assert.equal(saidAt().bad, true); assert.equal(tagOpen(), 'approved is-verified'); assert.equal(document.getElementById('evRowDelete'), null);
  await open('contacts'); await page.press(eye(trs()[0])); await typeDelete(); broken = m => (m === 'DELETE' ? refusal(500, '') : null); await page.press(act('data-row-del-go'));
  assert.deepEqual(saidAt(), { text: 'The row could not be removed.', bad: true }); assert.equal(page.one('#evRowDelete').value, 'DELETE', 'a failure leaves the question as it was, to press again');
  broken = null; tables.contacts.policy.formFed = true; tables.contacts.policy.studioWrite = false; tables.contacts.owner = { installId: 'inst-c', label: 'Contact form' }; await page.press(act('data-row-del-go'));
  assert.match(saidAt().text, /^This table is filled by Contact form/); assert.deepEqual(buttons(), ['Copy as JSON'], 'the table’s new lock is read with it'); assert.match(words(opened()), /To remove it, turn on/);
});

/* ---------- who may do what ---------- */

test('a decided row in a table a form fills: the owner is told which switch, anyone else that it is the owner’s', async () => {
  await open('reviews'); const label = words(card().querySelector('.ev-switch-text')); await page.press(eye(rowOf('Person 1')));
  assert.ok(words(opened()).includes(`To remove it, turn on “${label}” above the rows.`), 'by the switch’s own words'); assert.deepEqual(buttons(), ['Copy as JSON']);
  await page.press(act('data-row-back')); const box = card().querySelector('[data-policy-switch]'); box.checked = true; page.send('change', box); await page.settle(); assert.equal(tables.reviews.policy.studioWrite, true);
  await page.press(eye(rowOf('Person 1'))); assert.deepEqual(buttons(), ['Copy as JSON', 'Remove this row']); await typeDelete(); await page.press(act('data-row-del-go')); assert.equal(tables.reviews.rows.has(key(1)), false);
  tables.reviews.policy.studioWrite = false; await open('reviews', 'member'); await page.press(eye(rowOf('Person 2'))); assert.match(words(opened()), /Only the owner can let this row be removed\./);
});
test('nobody is shown a press the service refuses them', async () => {
  const see = async (table, who, as) => { await open(table, as); await page.press(eye(rowOf(who))); return buttons(); };
  assert.deepEqual(await see('reviews', 'Person 3', 'viewer'), ['Copy as JSON']); assert.deepEqual(await see('reviews', 'Person 1', 'viewer'), ['Copy as JSON']); assert.doesNotMatch(words(opened()), /Only the owner/, 'a viewer removes nothing anywhere');
  assert.deepEqual(await see('breakins', 'Van', 'member'), ['Copy as JSON']); assert.deepEqual(await see('breakins', 'Van', 'developer'), ['Approve', 'Reject', 'Copy as JSON', 'Remove this row']);
  // removing a review that waits is refusing it: the service asks for the same right as deciding it
  assert.deepEqual(await see('reviews', 'Person 3', 'member'), ['Copy as JSON']); assert.match(words(opened()), /You can see what waits here\. It is decided by owner@harbor\.test and admin@harbor\.test\./, 'and why not, in the words of the Approvals page');
  deciders = ['member']; assert.deepEqual(await see('reviews', 'Person 3', 'member'), ['Approve', 'Reject', 'Copy as JSON', 'Remove this row']); assert.doesNotMatch(words(opened()), /You can see what waits/);
  assert.deepEqual(await see('contacts', 'Ana <b>Ruiz</b>', 'member'), ['Copy as JSON', 'Remove this row']);
  phase = 'SUSPENDED'; deciders = ['owner']; assert.deepEqual(await see('reviews', 'Person 3', 'owner'), ['Copy as JSON'], 'a paused environment is read, not written'); assert.match(words(opened()), /This environment is paused: nothing in it can be changed\./);
  assert.deepEqual(await see('contacts', 'Ana <b>Ruiz</b>', 'owner'), ['Copy as JSON']); assert.doesNotMatch(words(opened()), /paused/, 'said where a decision is awaited');
});
test('the Studio’s icons stand in the head beside Reload, and only for who may build', async () => {
  await open('reviews'); const icons = () => head().querySelectorAll('button').map(b => words(b) || b.getAttribute('aria-label'));
  assert.deepEqual(icons(), ['All tables', 'Reload the rows', 'Build an app from this table', 'Use this table in a project']); await page.press(eye(rowOf('Person 1'))); assert.deepEqual(icons(), ['reviews']);
  await open('reviews', 'viewer'); assert.deepEqual(icons(), ['All tables', 'Reload the rows']);
});

/* ---------- another name for a table (2026-12-29) ---------- */

const pencil = () => head()?.querySelector('[data-env-action="data-name"]'), nameBox = () => card().querySelector('#evTableName'), lead = () => words(card()), LOG = n => ({ policy: { ...OPEN, read: 'admin' }, owner: null, rows: new Map(Array.from({ length: n }, (_, i) => [`k${String(i).padStart(3, '0')}`, { title: `Order ${i}` }])) });
test('the owner gives a table another name where it is open: the name is written the platform’s way, every row and who sees it come along, and the old name is gone from the list', async () => {
  tables.OrderLogMaster = LOG(104); await open('OrderLogMaster'); assert.equal(pencil().getAttribute('aria-label'), 'Rename this table'); await page.press(pencil()); assert.equal(nameBox().value, 'orderlogmaster', 'the platform’s way of writing it is there to take'); assert.equal(document.activeElement, nameBox()); assert.equal(pencil(), null);
  page.type(nameBox(), 'Order Log!'); page.send('change', nameBox()); assert.equal(nameBox().value, 'order-log'); asked.length = 0; await page.press(act('data-name-go')); await page.settle();
  assert.deepEqual(asked.filter(a => a.startsWith('PUT')), Array(3).fill('PUT data OrderLogMaster')); assert.equal(words(head().querySelector('.ev-name-cell')), 'order-log'); assert.match(lead(), /OrderLogMaster is called order-log now\. 104 rows came along\./); assert.equal(nameBox(), null); assert.equal(trs().length, 50); assert.equal(tables['order-log'].policy.read, 'admin');
  await page.press(act('data-close')); assert.ok(act('data-open', '[data-table="order-log"]')); assert.equal(act('data-open', '[data-table="OrderLogMaster"]'), null);
});
test('a name that is taken is refused in the service’s words and the table stays as it is; its own name, or Cancel, asks nothing; Enter is Rename', async () => {
  await open('contacts'); await page.press(pencil()); page.type(nameBox(), 'Settings'); await page.key('Enter', nameBox()); assert.deepEqual(errors(), ['There is a table called settings already. Choose another name.']); assert.equal(words(head().querySelector('.ev-name-cell')), 'contacts'); assert.equal(trs().length, 2); assert.equal(nameBox().value, 'settings', 'what was typed is still there to change'); assert.equal(act('data-name-go').disabled, false);
  await page.press(act('data-name-close')); assert.equal(nameBox(), null); asked.length = 0; await page.press(pencil()); await page.press(act('data-name-go')); assert.deepEqual(asked, []); assert.equal(nameBox(), null);
  await page.press(pencil()); page.type(nameBox(), '!!!'); await page.press(act('data-name-go')); assert.deepEqual(asked, []); assert.deepEqual(errors(), ['Give it a name: letters, digits, dots and dashes.']);
});
test('a rename that stopped halfway says so in the list and in the table, and is finished with one press', async () => {
  tables.Log = LOG(60); await open('Log'); let n = 0; broken = (m, d, t, k) => (m === 'PUT' && t === 'Log' && !k && ++n === 2 ? refusal(503, 'The storage is busy.') : null); await page.press(pencil()); await page.press(act('data-name-go')); assert.deepEqual(errors(), ['The storage is busy.']); broken = null;
  await page.press(act('data-close')); assert.match(words(act('data-open', '[data-table="Log"]').closest('.ev-tbl')), /on its way to the name log/); await page.press(act('data-open', '[data-table="Log"]')); assert.match(lead(), /on its way to the name log\. Some of its rows are there already\./); assert.equal(nameBox().disabled, true); assert.equal(act('data-name-close'), null);
  await page.press(act('data-name-go')); assert.equal(words(head().querySelector('.ev-name-cell')), 'log'); assert.equal(tables.log.rows.size, 60); assert.equal(tables.Log, undefined);
});
test('an admin and an agent rename too, where they may change the rows; a member does not, nor anybody in a paused environment, nor a table a module fills', async () => {
  for (const [who, there] of [['viewer', false], ['member', false], ['developer', false], ['admin', true], ['agent', true]]) { await open('contacts', who); assert.equal(!!pencil(), there, who); } await open('payroll', 'agent'); assert.equal(pencil(), null, 'only the owner changes its rows');
  await open('contacts', 'agent'); await page.press(pencil()); page.type(nameBox(), 'people'); await page.press(act('data-name-go')); assert.equal(words(head().querySelector('.ev-name-cell')), 'people'); await open('reviews'); assert.equal(pencil(), null); await open('people'); assert.ok(pencil()); phase = 'SUSPENDED'; await open('people'); assert.equal(pencil(), null);
});

test('a table left while it is read, and one that is empty', async () => {
  await environment(); const go = hold(); act('data-open', '[data-table="reviews"]').click(); await page.settle(); assert.match(words(card()), /Reading rows…/); act('data-close').click(); wait = null; await page.settle();
  await page.press(act('data-open', '[data-table="waitlist"]')); await go(); assert.match(words(card()), /This table is empty\./); assert.equal(list(), null); assert.equal(summary(), 'waitlist · 0 rows');
  broken = (m, d, t) => (t === 'settings' ? refusal(503, 'The table could not be read just now.') : null); await page.press(act('data-close')); await page.press(act('data-open', '[data-table="settings"]')); assert.deepEqual(errors(), ['The table could not be read just now.']); assert.doesNotMatch(words(card()), /empty/); assert.equal(summary(), 'settings');
  assert.ok(card().querySelector('.acct-error').previousElementSibling.classList.contains('ev-tbl-access'), 'the refusal stands where the rows would');
  broken = null; await page.press(act('data-reload')); assert.equal(trs().length, 3);
});

test('nothing of the old card look is left in the page or its styles', () => {
  for (const f of ['css/views/environment.css', 'css/views/account.css', 'css/views/admin.css', 'src/account/environment.js']) assert.doesNotMatch(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /adm-table--cards|ev-table-grid/, f);
});
