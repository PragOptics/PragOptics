// tests/view-loader.test.mjs: one view's HTML into its host (src/runtime/viewLoader.js), 2026-12-17. The start
// (bootstrap.js) waits on all sixteen views; one passing failure of the host or the network used to stop it with the
// page half built. A failure that is the host's or the network's (no answer, 408, 429, 5xx) is tried twice more; a 404
// is the site's own and fails at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadView } from '../src/runtime/viewLoader.js';

function host() { const mount = { innerHTML: '' }; globalThis.document = { getElementById: (id) => (id === 'view-landing' ? mount : null) }; return mount; }
const answer = (status, body = '<section>landing</section>') => ({ ok: status >= 200 && status < 300, status, text: async () => body });
function sequence(...steps) {
  const seen = [];
  const fetchImpl = async (path, init) => { seen.push([path, init?.cache]); const s = steps[Math.min(seen.length - 1, steps.length - 1)]; if (s instanceof Error) throw s; return answer(s); };
  return { seen, fetchImpl };
}

test('a passing 503 is tried again and the view mounts', async () => {
  const mount = host(), waits = [];
  const s = sequence(503, 200);
  await loadView('/views/landing.view.html', 'view-landing', { fetchImpl: s.fetchImpl, wait: async (ms) => { waits.push(ms); } });
  assert.equal(mount.innerHTML, '<section>landing</section>');
  assert.deepEqual(s.seen, [['/views/landing.view.html', 'no-store'], ['/views/landing.view.html', 'no-store']]);
  assert.deepEqual(waits, [400]);
});

test('no answer at all, twice, then the view: mounted on the third try', async () => {
  const mount = host(), waits = [];
  const s = sequence(new TypeError('Failed to fetch'), new TypeError('Failed to fetch'), 200);
  await loadView('/views/landing.view.html', 'view-landing', { fetchImpl: s.fetchImpl, wait: async (ms) => { waits.push(ms); } });
  assert.equal(mount.innerHTML, '<section>landing</section>');
  assert.deepEqual(waits, [400, 1200]);
});

test('three passing failures in a row fail the view, as before, after three tries', async () => {
  host();
  const s = sequence(503, 502, 504);
  await assert.rejects(loadView('/views/landing.view.html', 'view-landing', { fetchImpl: s.fetchImpl, wait: async () => {} }), /Failed to load \/views\/landing\.view\.html/);
  assert.equal(s.seen.length, 3);
});

test('a 404 is the site\'s own: it fails at once, never tried again', async () => {
  host();
  const s = sequence(404, 200);
  await assert.rejects(loadView('/views/landing.view.html', 'view-landing', { fetchImpl: s.fetchImpl, wait: async () => {} }), /Failed to load/);
  assert.equal(s.seen.length, 1);
});

test('a view with no host on the page is not fetched', async () => {
  host();
  const s = sequence(200);
  await loadView('/views/other.view.html', 'view-other', { fetchImpl: s.fetchImpl, wait: async () => {} });
  assert.equal(s.seen.length, 0);
});
