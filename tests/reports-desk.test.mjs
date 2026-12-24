// The staff Reports and Support desks when their read fails: the desk says so. Until 2026-12-23 the sentence used a word
// declared only where the read had succeeded, so a failed read left the desk at "Loading…" for good.
// Run with: node --test tests/reports-desk.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('a read that fails is said on the desk, in the words of the desk that is open', async () => {
  const at = source.indexOf('async function loadReports() {');
  assert.ok(at > 0);
  const code = source.slice(at, source.indexOf('\n}\n', at) + 2);
  for (const [kind, words] of [['support', 'Could not load requests.'], ['anomaly', 'Could not load reports.']]) {
    const body = { innerHTML: 'Loading…' };
    // only what the file itself declares for the function
    await vm.runInNewContext(code + '; loadReports()', {
      document: { getElementById: () => body }, showError() {}, rpKind: kind, rpStatus: 'OPEN', ADMIN_SUPPORT_URL: '/s', ADMIN_ANOMALIES_URL: '/a', encodeURIComponent, rpCardHtml: () => '',
      apiFetch: async () => { throw Object.assign(new Error('down'), { status: 503 }); }, escapeHtml: (s) => s, friendlyError: (ex, fallback) => fallback
    });
    assert.equal(body.innerHTML, `<p class="adm-empty">${words}</p>`);
  }
});
