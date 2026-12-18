// tests/start-guard.test.mjs: the start guard (src/runtime/startGuard.js) and its watch (src/runtime/startWatch.js),
// 2026-12-17. Cameron: "it should be capable of handling any issue that your shitty unrefined browser throws at it, and it
// needs to not negatively affect what anyone else sees in a live browser". In the pane, GitHub Pages or the pane answered
// 503 for one file of the start (src/wizard/forms.controller.js) and pragoptics.com stayed empty. Before the start
// finishes, the guard recovers from the start failing to load (its module graph), from one of the site's own
// stylesheets failing to load, and from the start itself failing (the watch: bootstrap.js's own evaluation, every
// awaited step included): it reloads the page once, and on a second failure within a minute, or in a browser that keeps
// no session storage, it shows a plain notice with a Reload button instead, never a loop. Once the start has finished it
// never acts. It reads no clock to decide, so a slow connection is never taken for a failure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const GUARD = new URL('../src/runtime/startGuard.js', import.meta.url);
const WATCH = new URL('../src/runtime/startWatch.js', import.meta.url);
const INDEX = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ORIGIN = 'https://pragoptics.com';

function page({ storage = 'ok', now = 1_000_000 } = {}) {
  const store = new Map();
  const sessionStorage = storage === 'ok' ? { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
    : { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const made = [];
  const el = (tag) => { const n = { tagName: tag.toUpperCase(), children: [], style: {}, attrs: {}, listeners: {}, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); return c; }, addEventListener(t, f) { this.listeners[t] = f; } }; made.push(n); return n; };
  const main = el('main'); main.firstChild = null; main.insertBefore = function (c) { this.children.unshift(c); return c; };
  const document = { readyState: 'complete', getElementById: (id) => (id === 'main' ? main : made.find((n) => n.id === id) || null), createElement: el, body: main, addEventListener() {} };
  let reloads = 0, handler = null;
  const window = { sessionStorage, addEventListener: (type, fn, capture) => { if (type === 'error' && capture === true) handler = fn; } };
  const location = { href: `${ORIGIN}/#account?section=environment`, origin: ORIGIN, reload: () => { reloads += 1; } };
  const context = { window, document, location, URL, Date: { now: () => now }, Number, String };
  vm.createContext(context);
  vm.runInContext(readFileSync(GUARD, 'utf8'), context);
  const fire = (target) => handler({ target });
  const startScript = { tagName: 'SCRIPT', type: 'module', src: `${ORIGIN}/src/runtime/bootstrap.js` };
  const sheet = (href) => ({ tagName: 'LINK', rel: 'stylesheet', href });
  const settle = () => new Promise((r) => setImmediate(r));
  return { store, main, fire, startScript, sheet, settle, guard: window.__pragStartGuard, reloads: () => reloads, setNow: (n) => { now = n; } };
}

test('index.html loads the guard in <head> before every stylesheet and module, and the watch as a module right after the start', () => {
  assert.ok(existsSync(GUARD) && existsSync(WATCH));
  const at = (s) => INDEX.indexOf(s);
  assert.match(INDEX.slice(0, at('</head>')), /<script src="\.\/src\/runtime\/startGuard\.js"><\/script>/, 'a classic external script: the policy allows no inline script');
  assert.ok(at('src/runtime/startGuard.js') < at('rel="stylesheet"') && at('src/runtime/startGuard.js') < at('type="module"'));
  assert.match(INDEX, /<script type="module" src="\.\/src\/runtime\/bootstrap\.js"><\/script>\s*<script type="module" src="\.\/src\/runtime\/startWatch\.js"><\/script>/);
});

test('the watch hands the start itself to the guard, the same module the page starts, with no clock', () => {
  const src = readFileSync(WATCH, 'utf8');
  assert.match(src, /window\.__pragStartGuard\?\.watch\(import\(['"]\.\/bootstrap\.js['"]\)\)/);
  assert.doesNotMatch(src, /setTimeout|setInterval|Date\.now/);
});

test('every stylesheet of the site that index.html links exists, so the guard never reloads a page for a link that is simply wrong', () => {
  const hrefs = [...INDEX.matchAll(/<link rel="stylesheet" href="\.\/([^"?]+)(?:\?[^"]*)?">/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 10);
  for (const h of hrefs) assert.ok(existsSync(new URL(`../${h}`, import.meta.url)), h);
});

test('the start failing to load reloads the page once; a second failure within a minute shows the notice instead; after a minute it reloads again', () => {
  const p = page();
  p.fire(p.startScript);
  assert.equal(p.reloads(), 1);
  assert.equal(p.store.get('pragoptics_start_retry'), '1000000');
  const q = page(); q.store.set('pragoptics_start_retry', '1000000');
  q.setNow(1_030_000); q.fire(q.startScript);
  assert.equal(q.reloads(), 0, 'never a second automatic reload inside the minute');
  const box = q.main.children[0];
  assert.deepEqual([box.id, box.attrs.role, box.className], ['startFailed', 'alert', 'acct-card']);
  assert.equal(box.children[0].className, 'acct-error');
  assert.equal(box.children[0].textContent, 'PragOptics did not finish loading. Reload the page to try again.');
  assert.deepEqual([box.children[1].className, box.children[1].textContent], ['btn btn-primary', 'Reload']);
  box.children[1].listeners.click();
  assert.equal(q.reloads(), 1, 'the person reloads by the button');
  const r = page(); r.store.set('pragoptics_start_retry', '1000000'); r.setNow(1_061_001); r.fire(r.startScript);
  assert.equal(r.reloads(), 1);
});

test('one of the site\'s own stylesheets failing to load reloads once; another site\'s stylesheet is left alone', () => {
  const p = page();
  p.fire(p.sheet(`${ORIGIN}/css/views/environment.css`));
  assert.equal(p.reloads(), 1);
  const q = page();
  q.fire(q.sheet('https://fonts.example.net/css2?family=Inter'));
  assert.equal(q.reloads(), 0);
  assert.equal(q.main.children.length, 0);
});

test('the start itself failing (a view the start needs, or its own code) reloads once, then shows the notice', async () => {
  const p = page();
  p.guard.watch(Promise.reject(new Error('Failed to load /views/landing.view.html')));
  await p.settle();
  assert.equal(p.reloads(), 1);
  const q = page(); q.store.set('pragoptics_start_retry', '1000000'); q.setNow(1_010_000);
  q.guard.watch(Promise.reject(new Error('Failed to load /views/landing.view.html')));
  await q.settle();
  assert.equal(q.reloads(), 0);
  assert.equal(q.main.children[0].id, 'startFailed');
});

test('once the start has finished the guard never acts again: a later failure is the page\'s own to handle', async () => {
  const p = page();
  p.guard.watch(Promise.resolve({}));
  await p.settle();
  p.fire(p.startScript);
  p.fire(p.sheet(`${ORIGIN}/css/views/account.css`));
  assert.equal(p.reloads(), 0);
  assert.equal(p.main.children.length, 0, 'what the visitor sees is untouched');
});

test('a browser that keeps no session storage gets the notice, never an automatic reload (no loop)', () => {
  const p = page({ storage: 'denied' });
  p.fire(p.startScript);
  assert.equal(p.reloads(), 0);
  assert.equal(p.main.children[0].id, 'startFailed');
  p.fire(p.startScript);
  assert.equal(p.main.children.filter((c) => c.id === 'startFailed').length, 1, 'one notice, never two');
});

test('anything else failing is left alone: another script, an image, an error inside the app', () => {
  const p = page();
  p.fire({ tagName: 'SCRIPT', type: 'module', src: `${ORIGIN}/src/runtime/stripeKey.js` });
  p.fire({ tagName: 'SCRIPT', type: '', src: `${ORIGIN}/src/runtime/bootstrap.js` });
  p.fire({ tagName: 'IMG', src: `${ORIGIN}/images/logo.png` });
  p.fire({});
  p.fire(null);
  assert.equal(p.reloads(), 0);
  assert.equal(p.main.children.length, 0);
});
