import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { steady, showTop, placeOf } from '../src/account/steadyView.js';
import { keepSideways, keepKeyboard } from '../src/account/listControls.js';

// 2026-12-21 evening, on live (PO-0163): the Environment page's Projects section arrived late and opened above everything
// else; the rows under it moved about 330px and a press aimed at one of them missed. (The same evening the Connected
// accounts table was made to draw itself as cards when it was wider than its frame, PO-0161; Cameron's words of
// 2026-12-22 replaced that: the table scrolls sideways, tests/table-scroll.test.mjs.)
function page({ hostBottom, belowTop, grow, bar = 92 }) {
  let top = belowTop; const moves = [];
  const below = { isConnected: true, getBoundingClientRect: () => ({ top }) };
  const host = { isConnected: true, nextElementSibling: below, getBoundingClientRect: () => ({ bottom: hostBottom }) };
  const doc = { querySelector: sel => sel === 'header' ? { getBoundingClientRect: () => ({ bottom: bar }) } : null };
  const win = { scrollBy: o => { moves.push(o); top -= o.top; } };
  return { host, below, doc, win, moves, write: () => { top += grow; }, top: () => top };
}
// 2026-12-25, on a wide window: a page grew by 709px and the browser moved it by the same 709px, away from the card a link had
// just brought up. It held on to the side menu's foot, which stands at the end of the page and moves down as the page grows.
test('the browser never holds the page still by the side menu', () => {
  const css = fs.readFileSync(new URL('../css/views/admin.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), rule = name => css.match(new RegExp(`^\\.${name} \\{([^}]*)\\}`, 'm'))?.[1] || '';
  assert.match(fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8'), /<nav class="adm-side"/, 'the menu the page draws'); assert.match(rule('adm-side'), /overflow-anchor: none;/); assert.match(rule('adm-side-report'), /margin-top: auto;/, 'its foot still stands at the end');
});

// what a press just opened comes up by its top; what is well in view is left alone
test('the top of what opened comes under the bar, unless it is already in view', () => {
  const run = (top, opts) => { const moves = []; const el = { getBoundingClientRect: () => ({ top }) }; showTop(el, { doc: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 92 }) }) }, win: { innerHeight: 1000, scrollBy: o => moves.push(o) }, ...opts }); return moves; };
  assert.deepEqual(run(-400), [{ top: -504, left: 0, behavior: 'instant' }], 'past its top: back up to it'); assert.deepEqual(run(900), [{ top: 796, left: 0, behavior: 'instant' }], 'down the window: up to the bar');
  assert.deepEqual(run(92), []); assert.deepEqual(run(500), [], 'in the upper half already'); assert.equal(run(501).length, 1); assert.equal(run(91).length, 1, 'under the bar is out of sight');
  assert.deepEqual(run(200, { within: .2 }), []); assert.equal(run(201, { within: .2 }).length, 1, 'brought from elsewhere: nearer the bar'); assert.doesNotThrow(() => showTop(null));
});

test('coming back to a line puts it where it stood, its table as far sideways as it was', () => {
  const line = (top, frame) => ({ getBoundingClientRect: () => ({ top }), closest: sel => (sel === '.adm-table-scroll' ? frame : null) }); const moves = [], win = { scrollBy: o => moves.push(o) };
  const back = placeOf(line(430, { scrollLeft: 140 }), { win }), frame = { scrollLeft: 0 }; back(line(1290, frame));
  assert.equal(frame.scrollLeft, 140); assert.deepEqual(moves, [{ top: 860, left: 0, behavior: 'instant' }]);
  placeOf(line(430, null), { win })(line(430, null)); assert.equal(moves.length, 1, 'it stands there already: nothing moves'); assert.equal(placeOf(null), null);
});

test('a section that grows wholly above what is on screen does not move what is on screen', () => {
  const p = page({ hostBottom: -400, belowTop: -380, grow: 331 });
  assert.equal(steady(p.host, p.write, p), 331);
  assert.deepEqual(p.moves, [{ top: 331, left: 0, behavior: 'instant' }]);
  assert.equal(p.top(), -380, 'the row under it is where it was');
});
test('a section hidden only by the top bar counts as above; one that is in view is left to grow', () => {
  const under = page({ hostBottom: 60, belowTop: 70, grow: 120 });
  assert.equal(steady(under.host, under.write, under), 120);
  const seen = page({ hostBottom: 300, belowTop: 320, grow: 120 });
  assert.equal(steady(seen.host, seen.write, seen), 0);
  assert.deepEqual(seen.moves, []);
});
test('nothing is moved when nothing moved or when nothing follows, and the paint always happens', () => {
  const same = page({ hostBottom: -400, belowTop: -380, grow: 0 });
  assert.equal(steady(same.host, same.write, same), 0);
  assert.deepEqual(same.moves, []);
  const last = page({ hostBottom: -400, belowTop: -380, grow: 200 }); last.host.nextElementSibling = null;
  let wrote = false;
  assert.equal(steady(last.host, () => { wrote = true; }, last), 0);
  assert.equal(wrote, true);
  assert.equal(steady(null, () => { wrote = 'again'; }, last), 0);
  assert.equal(wrote, 'again');
});
const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => { const a = source.indexOf(from); assert.ok(a >= 0, 'found ' + from); const b = source.indexOf(to, a); assert.ok(b > a, 'found ' + to); return source.slice(a, b); };

// Through the page's own painter: the table is painted and nothing measures it or marks its frame, however wide it is.
test('Connected accounts is painted as its table and nothing marks its frame, however wide the table is', () => {
  const classes = new Set(['adm-table-scroll']);
  const scroll = { clientWidth: 474, scrollWidth: 840 };
  const frame = { isConnected: true, clientWidth: 474, querySelector: sel => sel === '.adm-table-scroll' ? scroll : null,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), toggle: (c, on) => { on ? classes.add(c) : classes.delete(c); } } };
  const host = { innerHTML: '', nextElementSibling: null };
  const document = { getElementById: id => id === 'evConnections' ? host : null, querySelector: sel => /#evConnections/.test(sel) ? frame : null };
  const context = { document, steady, keepSideways, keepKeyboard, connectionsHtml: () => '<table>', ResizeObserver: function () { throw new Error('nothing watches the frame'); } };
  const paint = vm.runInNewContext(slice('function paintConnections()', '\nfunction paintArchive()') + '; paintConnections', context);
  paint();
  assert.equal(host.innerHTML, '<table>');
  assert.deepEqual([...classes], ['adm-table-scroll'], 'wider than its frame: still its table, it scrolls sideways');
});

// Through the page's own loader: the Projects card holds its place from the first moment, before its list is read.
test('the Projects section is on the page at once, in the frame it will keep, and fills in when its list arrives', async () => {
  const host = { isConnected: true, innerHTML: '<p>Loading projects…</p>', nextElementSibling: null, onclick: null, textContent: '' };
  let answer; const reads = [];
  const context = { ev: { teamId: 'env1', lane: 'live', view: { tenant: { environmentId: 'env1' } } }, document: { getElementById: id => id === 'evStudioProjects' ? host : null },
    sessionVersion: () => 1, teamId: () => 'env1', laneChoice: () => 'live', canWrite: () => true, sharedCard: o => o, url: u => u, ENV_URL: '/environment', window: {}, steady,
    projectsCard: model => model.projects === null ? (model.loading ? 'FRAME:loading' : 'FRAME:blank') : 'FRAME:' + model.projects.length + ' projects',
    D: { apiFetch: u => { reads.push(u); return u.endsWith('/projects') ? new Promise(resolve => { answer = resolve; }) : Promise.resolve(null); } } };
  const load = vm.runInNewContext(slice('async function loadStudioProjects(', '\nasync function loadDomains(') + '; loadStudioProjects', context);
  const done = load();
  assert.equal(host.innerHTML, 'FRAME:loading', 'the frame is there before any answer');
  assert.ok(reads.includes('/environment/projects'));
  answer({ environmentId: 'env1', lane: 'live', projects: [] });
  await done;
  assert.equal(host.innerHTML, 'FRAME:0 projects');
});

// Cameron, 2026-12-29: "i can now no longer open the projects from the front end into the studio". The card's own press, with the site's own session number.
test('the Projects card opens a project after I\u2019m back, and a press on a page that is out of date is never silent', async () => {
  const privacy = await import('../src/account/sessionPrivacy.js'); globalThis.window ??= new EventTarget(); const kid = () => ({ addEventListener() {}, focus() {} }), was = globalThis.document; globalThis.MutationObserver ??= class { observe() {} disconnect() {} };
  globalThis.document = { body: { children: [], appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } }, querySelectorAll: () => [], activeElement: null, createElement: () => ({ querySelector: kid, setAttribute() {}, hasAttribute: () => false, addEventListener() {}, close() {}, remove() {}, contains: () => false }) };
  const host = { isConnected: true, innerHTML: '', nextElementSibling: null, onclick: null, textContent: '' }, line = { hidden: true, textContent: '' }, opened = []; let lane = 'live', reads = 0;
  const context = { ev: { teamId: 'env1', lane: 'live', view: { tenant: { environmentId: 'env1' } } }, document: { getElementById: id => id === 'evStudioProjects' ? host : id === 'evError' ? line : null }, load: async () => { reads++; line.hidden = true; }, sessionVersion: privacy.sessionVersion, teamId: () => 'env1', laneChoice: () => lane, canWrite: () => true, sharedCard: o => o, url: u => u, ENV_URL: '/environment',
    window: { pragSessionActive: () => true, pragOpenStudio: x => opened.push(x) }, steady, projectsCard: () => 'CARD', D: { showError: (id, words) => { line.textContent = words; line.hidden = !words; }, apiFetch: async u => u.endsWith('/projects') ? { environmentId: 'env1', lane: 'live', projects: [{ id: 'site-one' }], truncated: false } : { environmentId: 'env1', lane: 'live', state: { workspaces: { index: [{ id: 'ws-one' }], recs: { 'ws-one': { members: ['site-one'] } } } } } } };
  await vm.runInNewContext(slice('async function refreshAll()', '\nasync function provision(') + slice('async function loadStudioProjects(', '\nasync function loadDomains(') + '; loadStudioProjects', context)();
  const press = async action => { const n = opened.length; host.onclick({ target: { closest: () => ({ dataset: { homeAction: action, id: action === 'open-workspace' ? 'ws-one' : 'site-one', editor: 'site-one' } }) } }); await new Promise(r => setTimeout(r, 5)); return opened.length - n; };
  assert.equal(await press('open-workspace'), 1); privacy.coverSession(() => {}, () => {}); assert.equal(await press('open-workspace'), 0, 'covered'); privacy.uncoverSession({ same: true }); reads = 0; line.hidden = true;
  for (const action of ['open-workspace', 'open-project', 'open-studio', 'start-project']) assert.equal(await press(action), 1, action + ' after I\u2019m back'); assert.equal(reads, 0); assert.equal(line.hidden, true);
  lane = 'sandbox'; assert.equal(await press('open-project'), 0); assert.equal(reads, 1, 'the page is read again'); assert.equal(line.hidden, false); assert.match(line.textContent, /out of date, so that press did nothing.*press once more/); globalThis.document = was;
});
