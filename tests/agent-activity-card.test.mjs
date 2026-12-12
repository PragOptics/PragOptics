// PO-0124 (Cameron, 2026-12-11): Live Agents shows what agents did here, by session with each session's charge shared
// over its lines, free agent service by day, or as one timeline, from GET v1/environment/agent-activity. Read from
// liveAgents.js itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/account/liveAgents.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
function cardFn(activity, view = 'sessions') {
  const start = source.indexOf('function activityLineHtml(l, cost) {');
  assert.ok(start > 0, 'the card is in Live Agents');
  const code = source.slice(start, source.indexOf("\n/* ---------- the owner's roster of agents (admin) ---------- */", start));
  const money = (c) => `$${(Math.max(0, Math.round(Number(c) || 0)) / 100).toFixed(2)}`;
  return vm.runInNewContext(code + '; activityCard', { la: { activity, activityView: view }, D: { escapeHtml: esc }, when: (s) => String(s || ''), money, card: (o) => `${o.title}|${o.summary}|${o.body}` });
}
const sample = { ok: true,
  sessions: [{ agentEmail: 'cameron@example.com', startedAt: 'S', endedAt: 'E', minutes: 60, chargedCents: 3000, charged: true, shareCents: 1000, running: false,
    lines: [{ at: 'A', label: 'Published a site', target: 'shadyease.com', count: 1 }, { at: 'B', lastAt: 'C', label: 'Saved work in the Studio', count: 40 }] }],
  free: [{ day: '2026-12-10', lines: [{ at: 'D', label: 'Attached a domain', target: 'shadyease.com', count: 1 }] }],
  timeline: [{ at: 'A', label: 'Published a site', target: 'shadyease.com', charged: true, shareCents: 1000 }, { at: 'D', label: 'Attached a domain', charged: false, shareCents: 0 }],
  totals: { chargedCents: 3000, chargedLines: 2, freeLines: 1, lines: 3 } };

test('by session: who, when, minutes, the charge and its share per line; free agent service by day; the totals', () => {
  const html = cardFn(sample)();
  assert.match(html, /^What your agents did\|3 lines\|/);
  assert.match(html, /cameron@example\.com · S to E, 60 min · \$30\.00, about \$10\.00 a line/);
  assert.match(html, /Saved work in the Studio \(40 times\)/);
  assert.match(html, /Free agent service · 2026-12-10/);
  assert.match(html, /3 lines: \$30\.00 charged across 2, 1 free\./);
});

test('as a timeline: each line in order with its share, or free', () => {
  const html = cardFn(sample, 'timeline')();
  assert.match(html, /Published a site · shadyease\.com<\/span> · <span class="la-act-cost">about \$10\.00/);
  assert.match(html, /Attached a domain<\/span> · <span class="la-act-cost">free/);
});

test('nothing recorded yet, an answer that cannot be read, and a hostile label', () => {
  assert.match(cardFn({ ok: true, sessions: [], free: [], timeline: [], totals: { lines: 0 } })(), /No agent work is recorded here yet/);
  assert.match(cardFn(null)(), /could not be read just now/);
  const evil = { ...sample, timeline: [{ at: 'x', label: '<img src=x onerror=alert(1)>', charged: false }] };
  assert.doesNotMatch(cardFn(evil, 'timeline')(), /<img/);
});

test('wired: read with the rest, shown after the ledger for the owner and for an agent here, and the view switch', () => {
  assert.match(source, /D\.apiFetch\(tq\('\/environment\/agent-activity'\)\)/);
  assert.equal((source.match(/cards\.push\(activityCard\(\)\);/g) || []).length, 2);
  assert.match(source, /if \(a === 'activity-view'\) \{ la\.activityView = /);
});
