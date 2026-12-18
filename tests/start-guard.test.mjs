// tests/start-guard.test.mjs: the start guard (src/runtime/startGuard.js, 2026-12-17). On 2026-12-17 GitHub Pages answered
// 503 for one file of the app's module graph (src/wizard/forms.controller.js) right after a deploy, and pragoptics.com
// stayed empty with only "Skip to content": a failed module graph runs nothing. The guard, a classic script loaded in
// <head> before the modules, reloads the page once when the start script's graph fails, and on a second failure within a
// minute (or in a browser that keeps no session storage) shows a plain notice with a Reload button, never a loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const GUARD = new URL('../src/runtime/startGuard.js', import.meta.url);
const INDEX = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function page({ storage = 'ok', now = 1_000_000 } = {}) {
  const store = new Map();
  const sessionStorage = storage === 'ok' ? { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
    : { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const made = [];
  const el = (tag) => { const n = { tagName: tag.toUpperCase(), children: [], style: {}, attrs: {}, listeners: {}, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); return c; }, addEventListener(t, f) { this.listeners[t] = f; } }; made.push(n); return n; };
  const main = el('main'); main.firstChild = null; main.insertBefore = function (c) { this.children.unshift(c); return c; };
  const byId = { main };
  const document = { readyState: 'complete', getElementById: (id) => byId[id] || (made.find((n) => n.id === id) || null), createElement: el, body: main, addEventListener() {} };
  let reloads = 0, handler = null;
  const window = { sessionStorage, addEventListener: (type, fn, capture) => { if (type === 'error' && capture === true) handler = fn; } };
  const context = { window, document, location: { reload: () => { reloads += 1; } }, Date: { now: () => now }, Number, String };
  vm.createContext(context);
  vm.runInContext(readFileSync(GUARD, 'utf8'), context);
  const failStart = () => handler({ target: { tagName: 'SCRIPT', type: 'module', src: 'https://pragoptics.com/src/runtime/bootstrap.js' } });
  return { store, main, made, failStart, handler: () => handler, reloads: () => reloads, setNow: (n) => { now = n; } };
}

test('the guard exists and index.html loads it in <head> as a classic script file, before any module script (the policy allows no inline script)', () => {
  assert.ok(existsSync(GUARD), 'src/runtime/startGuard.js');
  const head = INDEX.slice(0, INDEX.indexOf('</head>'));
  assert.match(head, /<script src="\.\/src\/runtime\/startGuard\.js"><\/script>/);
  const guardAt = INDEX.indexOf('src/runtime/startGuard.js'), firstModule = INDEX.indexOf('type="module"');
  assert.ok(guardAt > 0 && guardAt < firstModule, 'before the first module script');
});

test('the start script failing to load reloads the page once, and the guard remembers it in the session', () => {
  const p = page();
  p.failStart();
  assert.equal(p.reloads(), 1);
  assert.equal(p.store.get('pragoptics_start_retry'), '1000000');
});

test('a second failure within a minute shows a plain notice with a Reload button instead of reloading again', () => {
  const p = page();
  p.failStart();
  p.setNow(1_030_000);
  p.failStart();
  assert.equal(p.reloads(), 1, 'never a second automatic reload inside the minute');
  const box = p.main.children[0];
  assert.equal(box.id, 'startFailed');
  assert.equal(box.attrs.role, 'alert');
  assert.equal(box.className, 'acct-card');
  assert.equal(box.children[0].className, 'acct-error');
  assert.equal(box.children[0].textContent, 'PragOptics did not finish loading. Reload the page to try again.');
  const button = box.children[1];
  assert.equal(button.className, 'btn btn-primary');
  assert.equal(button.textContent, 'Reload');
  button.listeners.click();
  assert.equal(p.reloads(), 2, 'the person reloads by the button');
  p.failStart();
  assert.equal(p.main.children.filter((c) => c.id === 'startFailed').length, 1, 'one notice, never two');
});

test('after a minute a new failure reloads once again', () => {
  const p = page();
  p.failStart();
  p.setNow(1_000_000 + 61_000);
  p.failStart();
  assert.equal(p.reloads(), 2);
});

test('a browser that keeps no session storage gets the notice, never an automatic reload (no loop)', () => {
  const p = page({ storage: 'denied' });
  p.failStart();
  assert.equal(p.reloads(), 0);
  assert.equal(p.main.children[0].id, 'startFailed');
});

test('another script failing, or an error inside the app itself, is left alone', () => {
  const p = page();
  p.handler()({ target: { tagName: 'SCRIPT', type: 'module', src: 'https://pragoptics.com/src/runtime/stripeKey.js' } });
  p.handler()({ target: { tagName: 'SCRIPT', type: '', src: 'https://pragoptics.com/src/runtime/bootstrap.js' } });
  p.handler()({ target: { tagName: 'IMG', src: 'https://pragoptics.com/images/logo.png' } });
  p.handler()({ target: {}, message: 'TypeError in the app' });
  assert.equal(p.reloads(), 0);
  assert.equal(p.main.children.length, 0);
});
