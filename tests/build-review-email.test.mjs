import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
// the module as a plain script for the sandbox: every import line and every export keyword dropped (PO-0127: a
// rewrite that handled one form of export crashed the review-email test on load once its module gained another)
const asScript = (t) => t.replace(/^import\s[\s\S]*?;[ \t]*\r?\n/gm, "").replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, "").replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, "");
const source = fs.readFileSync(new URL('../src/account/buildsDesk.js', import.meta.url), 'utf8');
const runnable = asScript(source);
function desk() {
  const elements = new Map();
  const element = id => {
    if (elements.has(id)) return elements.get(id);
    const e = { id, innerHTML: '', hidden: false, textContent: '', listeners: {}, addEventListener(n, fn) { this.listeners[n] = fn; }, querySelectorAll: () => [], querySelector: () => null };
    elements.set(id, e); return e;
  };
  const button = element('send'); button.dataset = { id: 'pending001', buildAction: 'notify-review' };
  element('bqBody').querySelectorAll = () => [button];
  const requests = [], notices = [];
  const iconBtn = (data, icon, label, attrs) => `<button ${attrs} data-build-action="${data.build || ''}">${label}</button>`;
  const ctx = vm.createContext({ PRAG_API_BASE: 'https://api.example.test/api/v1', iconBtn, leadBtn: iconBtn, armed() {}, busy: () => () => {}, explainLink: () => '', CSS: { escape: x => x }, document: { getElementById: element } });
  vm.runInContext(runnable, ctx);
  const rows = [{ buildId: 'pending001', name: 'Apparel Designer', version: '1.0.1', status: 'pending' }, { buildId: 'published001', name: 'Prior', status: 'published' }];
  const deps = { escapeHtml: x => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'), apiFetch: async (url, options) => { requests.push({ url, options }); return options ? { ok: true, mailed: 1 } : { builds: rows, reviewEmail: true }; }, showError: (id, msg) => notices.push(msg), friendlyError: e => e.message };
  ctx.testDeps = deps;
  deps.fmtDate = () => 'Dec 1, 2026';
  vm.runInContext('D = testDeps', ctx);
  return { ctx, element, requests, notices, button, deps, rows };
}
test('review email action is only on pending operator rows, not customer My Builds or published rows', () => {
  const w = desk();
  const html = w.ctx.tableHtml(w.rows, { operator: true, reviewEmail: true });
  assert.equal((html.match(/data-build-action="notify-review"/g) || []).length, 1);
  assert.doesNotMatch(w.ctx.tableHtml(w.rows, { operator: false }), /data-build-action="notify-review"/);
  assert.doesNotMatch(w.ctx.tableHtml(w.rows, { operator: true }), /data-build-action="notify-review"/, 'old backend does not expose the new action before rollout');
});
test('send review email posts to the resend route and reports pending status without approving', async () => {
  const w = desk();
  await w.ctx.renderBuildsQueue(w.element('main'), w.deps);
  await w.button.listeners.click();
  const post = w.requests.filter(r => r.options);
  assert.equal(post.length, 1); assert.match(post[0].url, /\/admin\/builds\/pending001\/notify-review$/);
  assert.equal(post[0].options.method, 'POST');
  assert.match(w.element('bqNotice').textContent, /still awaiting review/);
  assert.equal(w.element('bqNotice').hidden, false);
});
