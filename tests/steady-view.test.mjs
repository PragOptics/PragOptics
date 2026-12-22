import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { steady, tooWide } from '../src/account/steadyView.js';

// 2026-12-21 evening, on live (PO-0163): the Environment page's Projects section arrived late and opened above everything
// else; the rows under it moved about 330px and a press aimed at one of them missed. And the Connected accounts table at
// a 1440px window showed the name or the buttons, never both (PO-0161).
function page({ hostBottom, belowTop, grow, bar = 92 }) {
  let top = belowTop; const moves = [];
  const below = { isConnected: true, getBoundingClientRect: () => ({ top }) };
  const host = { isConnected: true, nextElementSibling: below, getBoundingClientRect: () => ({ bottom: hostBottom }) };
  const doc = { querySelector: sel => sel === 'header' ? { getBoundingClientRect: () => ({ bottom: bar }) } : null };
  const win = { scrollBy: o => { moves.push(o); top -= o.top; } };
  return { host, below, doc, win, moves, write: () => { top += grow; }, top: () => top };
}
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
test('a table wider than its frame is told from one that fits, and a folded one is not measured', () => {
  assert.equal(tooWide({ clientWidth: 474, scrollWidth: 840 }), true);
  assert.equal(tooWide({ clientWidth: 964, scrollWidth: 964 }), false);
  assert.equal(tooWide({ clientWidth: 964, scrollWidth: 965 }), false, 'a rounding pixel is not an overflow');
  assert.equal(tooWide({ clientWidth: 0, scrollWidth: 0 }), false);
  assert.equal(tooWide(null), false);
});

const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => { const a = source.indexOf(from); assert.ok(a >= 0, 'found ' + from); const b = source.indexOf(to, a); assert.ok(b > a, 'found ' + to); return source.slice(a, b); };

// Through the page's own painter: the table is measured after each paint and its frame is marked when it cannot fit.
test('Connected accounts marks its frame when the table cannot fit, and unmarks it when it can', () => {
  const classes = new Set(['ev-conn-frame']);
  const scroll = { clientWidth: 474, scrollWidth: 840 };
  const frame = { isConnected: true, clientWidth: 474, querySelector: sel => sel === '.adm-table-scroll' ? scroll : null,
    classList: { remove: c => classes.delete(c), toggle: (c, on) => { on ? classes.add(c) : classes.delete(c); } } };
  const host = { innerHTML: '', nextElementSibling: null };
  const document = { getElementById: id => id === 'evConnections' ? host : null, querySelector: sel => sel === '#evConnections .ev-conn-frame' ? frame : null };
  const context = { document, tooWide, steady, connectionsHtml: () => '<table>', ResizeObserver: undefined };
  const paint = vm.runInNewContext(slice('function paintConnections()', '\nfunction paintArchive()') + '; paintConnections', context);
  paint();
  assert.equal(host.innerHTML, '<table>');
  assert.equal(classes.has('is-stacked'), true, 'too wide: drawn as cards');
  scroll.scrollWidth = 474; paint();
  assert.equal(classes.has('is-stacked'), false, 'it fits: a table again');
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
