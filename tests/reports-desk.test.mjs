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

// CLOSING A MESSAGE FROM THE CONTACT FORM (2026-12-31, Cameron: "why are they not closing the reports"). The Support desk holds two kinds, and
// the server keeps them in two lists: every press said "support", so a visitor's message was never found and stayed open. Pressed here the way
// a person does, on the file's own functions, against a server that looks in the list it is told.
import { smallPage } from './small-page.mjs';
async function desk(kind, rows, { down = false } = {}) {
  const page = smallPage('<div id="main"></div>'), { busy, armed, btnLabel } = await import('../src/account/cards.js'), asked = [], lists = { support: new Map(), contact: new Map(), anomaly: new Map() };
  for (const r of rows) lists[r.kind].set(r.id, { ref: 'XX-1', status: 'OPEN', category: 'message', categoryLabel: 'Visitor message', summary: 'Hello', details: '', context: {}, email: 'someone@example.test', createdAt: '2026-11-15T19:16:00Z', ...r });
  const has = { SUPPORT: ['support', 'contact'], ANOMALY: ['anomaly'] }, escape = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const given = { document: page.document, escapeHtml: escape, fmtDate: v => v, ico: () => '<svg></svg>', busy, btnLabel, armConfirm: (b, w, go) => { if (armed(b, w)) go(); }, friendlyError: (e, w) => e.say || w,
    showError: (id, text) => { const p = page.document.getElementById(id); if (p) { p.textContent = text; p.hidden = !text; } }, ADMIN_SUPPORT_URL: 'SUPPORT', ADMIN_ANOMALIES_URL: 'ANOMALY', ADMIN_ANOMALY_PATCH_URL: 'PATCH', ADMIN_ANOMALY_ANALYZE_URL: 'READ',
    apiFetch: async (url, o) => {
      if (!o) { const [which, q] = url.split('?'), want = new URLSearchParams(q).get('status'); return { reports: has[which].flatMap(k => [...lists[k].values()]).filter(r => want === 'ALL' || r.status === want) }; }
      const b = JSON.parse(o.body); asked.push([url, b]); if (down) throw Object.assign(new Error('x'), { status: 503 });
      const row = lists[b.kind]?.get(b.id); if (!row) throw Object.assign(new Error('x'), { say: 'No request matches that id.' }); if (b.status) Object.assign(row, { status: b.status, note: b.note ?? row.note }); return { ok: true };
    } };
  const from = source.indexOf("let rpStatus = 'OPEN';"), to = source.indexOf('/* ---------- internal orders: the fulfillment desk');
  assert.ok(from > 0 && to > from); const it = new Function(...Object.keys(given), `${source.slice(from, to)}; return { renderReports, renderSupport, rpCloseReport, rpPatch, rpAnalyze };`)(...Object.values(given));
  page.one('#main').addEventListener('click', e => { const c = e.target.closest('[data-rp-close-report]'), o = e.target.closest('[data-rp-reopen]'), a = e.target.closest('[data-rp-analyze]'); if (c) it.rpCloseReport(c); else if (o) it.rpPatch(o, o.dataset.rpReopen, { status: 'OPEN' }); else if (a) it.rpAnalyze(a); });
  await (kind === 'support' ? it.renderSupport : it.renderReports)(page.one('#main')); await page.settle();
  const close = async id => { await page.press(`[data-rp-close-report="${id}"]`); await page.press(`[data-rp-close-report="${id}"]`); await page.settle(); };
  return { page, asked, lists, close, words: () => page.words(page.one('#main')) };
}
test('a message from the contact form closes on the Support desk like a request, and the desk says which one it was', async () => {
  const w = await desk('support', [{ kind: 'contact', id: 'm1', ref: 'CM-A546G7' }, { kind: 'support', id: 's1', ref: 'SR-BBBBBB' }]);
  await w.close('m1'); assert.deepEqual(w.asked[0], ['PATCH', { id: 'm1', kind: 'contact', status: 'CLOSED', note: '' }]); assert.equal(w.lists.contact.get('m1').status, 'CLOSED');
  assert.match(w.words(), /CM-A546G7 is closed\./); assert.equal(w.page.all('[data-rp-close-report]').length, 1, 'it is off the list, the other one stands');
  w.page.type('#rpNote-s1', 'Here is your answer.'); await w.close('s1'); assert.deepEqual(w.asked[1][1], { id: 's1', kind: 'support', status: 'CLOSED', note: 'Here is your answer.' }); assert.match(w.words(), /SR-BBBBBB is closed\. Your note goes to them by email\..*No open requests\./);
  const a = await desk('anomaly', [{ kind: 'anomaly', id: 'a1', ref: 'AR-CCCCCC' }]); await a.close('a1'); assert.equal(a.asked[0][1].kind, 'anomaly');
  const r = await desk('support', [{ kind: 'contact', id: 'm2' }]); await r.page.press('[data-rp-analyze="m2"]'); await r.page.settle(); assert.deepEqual(r.asked[0], ['READ', { id: 'm2', kind: 'contact' }]);
});
test('one that does not close says so in its own card, keeps its words and can be pressed again', async () => {
  const w = await desk('support', [{ kind: 'contact', id: 'm1' }], { down: true }); w.page.type('#rpNote-m1', 'My answer.'); await w.close('m1');
  const card = w.page.one('.rp-card'); assert.match(w.page.words(card.querySelector('.rp-fail')), /It was not closed\. Press again\./); assert.equal(card.querySelector('.rp-fail').hidden, false); assert.equal(w.page.one('#rpNote-m1').value, 'My answer.');
  assert.equal(w.page.one('[data-rp-close-report="m1"]').disabled, false); assert.match(w.page.words(w.page.one('[data-rp-close-report="m1"]')), /Close report/);
});
