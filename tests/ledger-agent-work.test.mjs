// PO-0124 corrected (Cameron, 2026-12-12: "there is a what your agents did and still ledger. why are you duplicating
// features ... all my comments about this ... were all me talking about the damn ledger"): what agents did lives in the
// Ledger, not in a second card. Each agent-time line carries the changes recorded in it and the cost per change; work
// with no clock running is a Free service line for its day; Each change lists every recorded change in order with its
// share of the charge. Read from agentCases.js ledgerHtml with the summary GET v1/environment/agent-activity answers,
// and from liveAgents.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ledgerHtml, ledgerSummary } from '../src/account/agentCases.js';

const fmt = (v) => String(v || '');
const entries = [
  { id: 'e1', kind: 'session', at: '2026-12-11T20:00:00Z', agentUserId: 'a1', agentEmail: 'cam@example.com', startedAt: '2026-12-11T19:00:00Z',
    endedAt: '2026-12-11T20:00:00Z', minutes: 60, amountCents: -3000, effectiveRateCents: 3000 },
  { id: 't1', kind: 'topup', at: '2026-12-10T10:00:00Z', amountCents: 5000, source: 'card' },
];
const activity = { ok: true,
  sessions: [{ key: 'a1@2026-12-11T19:00:00Z', agentEmail: 'cam@example.com', startedAt: '2026-12-11T19:00:00Z', endedAt: '2026-12-11T20:00:00Z',
    minutes: 60, chargedCents: 3000, charged: true, shareCents: 1000, running: false,
    lines: [{ at: 'A', label: 'Published a site', target: 'bridgesindust.com', count: 1 }, { at: 'B', label: 'Saved work in the Studio', count: 40 },
      { at: 'C', label: 'Changed a page', count: 1 }] }],
  free: [{ day: '2026-12-09', lines: [{ at: 'D', agentEmail: 'cam@example.com', label: 'Attached a domain', target: 'bridgesindust.com', count: 1 }] }],
  timeline: [{ at: 'A', agentEmail: 'cam@example.com', label: 'Published a site', target: 'bridgesindust.com', count: 1, charged: true, shareCents: 1000 },
    { at: 'B', agentEmail: 'cam@example.com', label: 'Saved work in the Studio', count: 40, charged: true, shareCents: 1000 },
    { at: 'D', agentEmail: 'cam@example.com', label: 'Attached a domain', target: 'bridgesindust.com', count: 1, charged: false, shareCents: 0 }],
  totals: { chargedCents: 3000, chargedLines: 2, freeLines: 1, lines: 3 } };

test('an agent-time line carries the changes recorded in it and the cost per change', () => {
  const html = ledgerHtml({ entries, activity, filter: 'time', formatDate: fmt });
  assert.match(html, /60 min, at \$30\.00\/hr · 3 changes, about \$10\.00 each/);
});

test('work with no clock running is a Free service line for its day, beside the charges and top-ups in All', () => {
  const free = ledgerHtml({ entries, activity, filter: 'free', formatDate: fmt });
  assert.match(free, /Free agent service · 1 change/);
  assert.match(free, /2026-12-09/);
  const all = ledgerHtml({ entries, activity, filter: 'all', formatDate: fmt });
  assert.match(all, /Free agent service · 1 change/);
  assert.match(all, /60 min, at \$30\.00\/hr/);
  assert.match(all, /Free service/, 'the Free service choice is offered');
  assert.match(all, /Each change/, 'the Each change choice is offered');
});

test('Each change lists every recorded change in order with its share of the charge, or free', () => {
  const html = ledgerHtml({ entries, activity, filter: 'changes', formatDate: fmt });
  assert.ok(html.indexOf('Published a site · bridgesindust.com') < html.indexOf('Attached a domain · bridgesindust.com'), 'in order');
  assert.match(html, /Saved work in the Studio \(40 times\)/);
  assert.match(html, /about \$10\.00/);
  assert.match(html, />Free</);
});

test('with no agent record the Ledger reads as it did', () => {
  const html = ledgerHtml({ entries, filter: 'time', formatDate: fmt });
  assert.match(html, /60 min, at \$30\.00\/hr/);
  assert.doesNotMatch(html, /changes, about/);
  assert.doesNotMatch(html, /Each change/);
});

test('Live Agents has one Ledger with the agent record in it, and no second card for agent work', () => {
  const src = fs.readFileSync(new URL('../src/account/liveAgents.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /What your agents did/);
  assert.doesNotMatch(src, /activityCard/);
  assert.match(src, /ledgerHtml\(\{ entries, activity: la\.activity/);
});

test('a hostile label or address from the record is escaped', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const bad = { ...activity, timeline: [{ at: 'A', agentEmail: evil, label: evil, target: evil, count: 1, charged: false }],
    free: [{ day: '2026-12-09', lines: [{ at: 'D', agentEmail: evil, label: evil, count: 1 }] }] };
  assert.doesNotMatch(ledgerHtml({ entries, activity: bad, filter: 'changes', formatDate: fmt }), /<img src=x/);
  assert.doesNotMatch(ledgerHtml({ entries, activity: bad, filter: 'free', formatDate: fmt }), /<img src=x/);
});

// Cameron 2026-12-12 ("why does ledger show 0 entries"): the card's header counted only the paid lines (charges and
// top-ups) while the list beneath it held a Free service line with 11 changes. Claude's 7074efb moved agent work into
// the list and left the header counting the old way. The header now counts what All counts, and the changes.
test('the Ledger header counts what All counts, and the changes', () => {
  assert.equal(typeof ledgerSummary, 'function', 'agentCases.js names the Ledger header');
  const eleven = Array.from({ length: 11 }, (_, i) => ({ at: `2026-12-12T1${i % 10}:00:00Z`, agentEmail: 'cam@example.com', label: 'Changed a module', count: 1, charged: false, shareCents: 0 }));
  const robbie = { ok: true, sessions: [], free: [{ day: '2026-12-12', lines: eleven }], timeline: eleven, totals: { chargedCents: 0, chargedLines: 0, freeLines: 11, lines: 11 } };
  assert.equal(ledgerSummary({ entries: [], activity: robbie }), '1 entry · 11 changes', 'the pane on 2026-12-12: one Free service line, eleven changes');
  const html = ledgerHtml({ entries: [], activity: robbie, filter: 'all', view: 'list', formatDate: fmt });
  assert.ok(html.includes('All (1)') && html.includes('Each change (11)'), 'and the All and Each change tabs count the same');
  assert.equal(ledgerSummary({ entries, activity }), '3 entries · 3 changes', 'a charge, a top-up and a Free service line');
  assert.equal(ledgerSummary({ entries: [], activity: null }), '0 entries', 'with no agent record it reads as it did');
  assert.equal(ledgerSummary({ entries: entries.slice(0, 1), activity: null }), '1 entry');
  const src = fs.readFileSync(new URL('../src/account/liveAgents.js', import.meta.url), 'utf8');
  assert.match(src, /title: 'Ledger', summary: ledgerSummary\(\{ entries, activity: la\.activity \}\)/, 'the Ledger card shows that count');
});
