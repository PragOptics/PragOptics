import test from 'node:test';
import assert from 'node:assert/strict';
import { caseGroups, spanWords, activeCasesHtml, openCasesHtml, rosterHtml, casesSummary } from '../src/account/agentCases.js';

const NOW = Date.parse('2026-12-07T12:00:00Z');
const queue = [
  { environmentId: 'env-open-new', environmentName: 'Newer Co', status: 'OPEN', note: 'second', requesterEmail: 'b@example.test', createdAt: '2026-12-07T09:00:00Z' },
  { environmentId: 'env-open-old', environmentName: 'Older Co', status: 'OPEN', note: '', requesterEmail: 'a@example.test', createdAt: '2026-12-04T12:00:00Z' },
  { environmentId: 'env-theirs', environmentName: 'Theirs Co', organizationName: 'Theirs LLC', status: 'TAKEN', note: 'catalog', requesterEmail: 'c@example.test', createdAt: '2026-12-01T00:00:00Z', takenBy: 'u-agent', takenByEmail: 'agent@example.test', takenAt: '2026-12-02T12:00:00Z' },
  { environmentId: 'env-mine', environmentName: 'Mine Co', status: 'TAKEN', note: 'domain', requesterEmail: 'd@example.test', createdAt: '2026-12-05T00:00:00Z', takenBy: 'u-me', takenByEmail: 'me@example.test', takenAt: '2026-12-07T10:30:00Z' }
];
const closed = [{ environmentId: 'env-done', environmentName: 'Done Co', status: 'CLOSED', note: 'shop', requesterEmail: 'e@example.test', takenBy: 'u-agent', takenByEmail: 'agent@example.test', takenAt: '2026-11-10T00:00:00Z', closedAt: '2026-11-14T00:00:00Z' }];
const fmt = v => 'D:' + v;
const opts = extra => ({ queue, me: 'u-me', formatDate: fmt, now: NOW, ...extra });

test('a span of time is said in its largest whole unit', () => {
  assert.equal(spanWords('2026-12-07T11:59:40Z', NOW), 'under a minute');
  assert.equal(spanWords('2026-12-07T11:59:00Z', NOW), '1 minute');
  assert.equal(spanWords('2026-12-07T10:30:00Z', NOW), '1 hour');
  assert.equal(spanWords('2026-12-05T13:00:00Z', NOW), '47 hours');
  assert.equal(spanWords('2026-12-02T12:00:00Z', NOW), '5 days');
  assert.equal(spanWords('', NOW), ''); assert.equal(spanWords('not a date', NOW), '');
});
test('cases split into those waiting for an agent and those an agent holds; the longest wait is first, the viewer\'s own cases lead', () => {
  const g = caseGroups(queue, 'u-me');
  assert.deepEqual(g.open.map(c => c.environmentId), ['env-open-old', 'env-open-new']);
  assert.deepEqual(g.active.map(c => c.environmentId), ['env-mine', 'env-theirs']);
  assert.deepEqual(caseGroups(null), { open: [], active: [] });
});
test('the Active section lists every case an agent holds, who holds it and for how long; a waiting case is not in it', () => {
  for (const view of ['list', 'cards']) {
    const html = activeCasesHtml(opts({ view }));
    for (const text of ['Active (2)', 'Mine Co', 'Theirs Co', 'Theirs LLC', 'agent@example.test', 'me@example.test', 'for 5 days', 'for 1 hour', 'D:2026-12-02T12:00:00Z', 'catalog', 'c@example.test']) assert.ok(html.includes(text), `${view}: ${text}`);
    // the table says "Active cases" once in its heading; a card stands alone, so each carries the state
    assert.equal(html.includes('In progress'), view === 'cards', view);
    assert.doesNotMatch(html, /Older Co|Newer Co|Done Co/);
    assert.equal(html.includes('<table'), view === 'list'); assert.equal(html.includes('<article'), view === 'cards');
    assert.equal((html.match(/>You<\/span>/g) || []).length, 1, 'the viewer\'s own case is marked');
  }
});
test('only the agent who holds a case gets the door into that environment', () => {
  for (const view of ['list', 'cards']) {
    const html = activeCasesHtml(opts({ view }));
    assert.equal((html.match(/data-la-action="open-env"/g) || []).length, 1);
    assert.match(html, /data-la-action="open-env"[^>]*data-env="env-mine"/);
    assert.doesNotMatch(activeCasesHtml(opts({ view, me: 'u-owner', owner: true })), /data-la-action="open-env"/, 'the platform owner sees every case and is given no door onto one another agent holds');
  }
});
test('History is read, never assumed: no count and a loading line until the closed cases arrive; a failed read says so', () => {
  const waiting = activeCasesHtml(opts({ filter: 'history' }));
  assert.match(waiting, />History<\/button>/); assert.match(waiting, /Reading the closed cases/); assert.doesNotMatch(waiting, /Mine Co|No closed cases/);
  const failed = activeCasesHtml(opts({ filter: 'history', closedError: 'Could not read the closed cases.' }));
  assert.match(failed, /Could not read the closed cases\./); assert.doesNotMatch(failed, /No closed cases/);
  const read = activeCasesHtml(opts({ filter: 'history', closed }));
  for (const text of ['History (1)', 'Done Co', 'Closed', 'D:2026-11-14T00:00:00Z', 'Case history']) assert.ok(read.includes(text), text);
  assert.doesNotMatch(read, /open-env/);
  assert.match(activeCasesHtml(opts({ filter: 'history', closed: [] })), /No closed cases yet\./);
  const all = activeCasesHtml(opts({ filter: 'all', closed }));
  assert.ok(all.indexOf('Active cases') < all.indexOf('Case history')); assert.match(all, /All \(3\)/);
});
test('a long history is shown a page at a time, with how many are shown', () => {
  const many = Array.from({ length: 120 }, (_, i) => ({ ...closed[0], environmentId: 'env-' + i, environmentName: 'Closed ' + i, closedAt: `2026-11-${String(1 + (i % 28)).padStart(2, '0')}T00:00:00Z` }));
  const first = activeCasesHtml(opts({ filter: 'history', closed: many }));
  assert.equal((first.match(/<tr>/g) || []).length, 51); assert.match(first, /History \(120\)/); assert.match(first, /data-la-action="history-more"/); assert.match(first, /50 of 120 shown/);
  const all = activeCasesHtml(opts({ filter: 'history', closed: many, historyShown: 150 }));
  assert.equal((all.match(/<tr>/g) || []).length, 121); assert.doesNotMatch(all, /history-more/);
});
test('Requests lists the cases waiting, how long each has waited, and Take it; a take that is out disables its own button only', () => {
  for (const view of ['list', 'cards']) {
    const html = openCasesHtml(opts({ view, busy: 'take:env-open-old' }));
    for (const text of ['Older Co', 'Newer Co', 'waiting 3 days', 'waiting 3 hours', 'a@example.test', 'Waiting']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.ok(html.indexOf('Older Co') < html.indexOf('Newer Co'));
    assert.doesNotMatch(html, /Mine Co|Theirs Co/);
    assert.equal((html.match(/data-la-action="take"/g) || []).length, 2);
    assert.match(html, /data-la-action="take"[^>]*disabled[^>]*data-env="env-open-old"/); assert.doesNotMatch(html, /disabled[^>]*data-env="env-open-new"/);
  }
  assert.match(openCasesHtml(opts({ queue: [], owner: true })), /No open requests\./);
  assert.match(openCasesHtml(opts({ queue: [] })), /No open cases right now\./);
});
test('every field of a case is escaped in both sections and both views', () => {
  const evil = '<img src=x onerror=1>';
  const q = [{ environmentId: 'e"1', environmentName: evil, organizationName: evil + '2', status: 'TAKEN', note: evil, requesterEmail: evil, takenBy: 'u-me', takenByEmail: evil, takenAt: '2026-12-07T10:30:00Z' }, { environmentId: 'e"2', environmentName: evil, status: 'OPEN', note: evil, requesterEmail: evil, createdAt: '2026-12-07T10:30:00Z' }];
  for (const view of ['list', 'cards']) for (const html of [activeCasesHtml(opts({ queue: q, view, filter: 'all', closed: [{ ...q[0], status: 'CLOSED', closedAt: 'x' }] })), openCasesHtml(opts({ queue: q, view })), rosterHtml({ agents: [{ userId: 'u"1', email: evil, earnings: {} }], queue: q, view })]) {
    assert.doesNotMatch(html, /<img/); assert.match(html, /&lt;img/); assert.doesNotMatch(html, /data-(env|user)="e?u?"[12]"/);
  }
});
test('the roster says how many cases each agent holds, counted from the same queue, with what they earned and are owed', () => {
  const agents = [{ userId: 'u-agent', email: 'agent@example.test', earnings: { earnedCents: 184500, owedCents: 64500 } }, { userId: 'u-idle', email: 'idle@example.test', earnings: { earnedCents: 0, owedCents: 0 } }];
  for (const view of ['list', 'cards']) {
    const html = rosterHtml({ agents, queue, view });
    for (const text of ['agent@example.test', 'idle@example.test', '$1,845.00', '$645.00', 'Theirs Co', 'No active case', 'data-la-action="revoke-agent"', 'data-user="u-agent"']) assert.ok(html.includes(text), `${view}: ${text}`);
  }
  assert.match(rosterHtml({ agents: [], queue }), /No agents yet\./);
});
test('the card heads say the counts while folded', () => {
  assert.deepEqual(casesSummary(queue), { active: '2 in progress', open: '2 open' });
  assert.deepEqual(casesSummary([]), { active: 'none in progress', open: 'none open' });
});

// WHAT IS GOING ON IN A HELD CASE (2026-12-07): the queue read carries each held case's work once the backend says it
// (functions/supportRequests.js withWork). Until then, and for a case whose work was not read, the list says nothing made up.
const work = (extra = {}) => ({ onClockSince: null, sessions: 0, minutes: 0, chargedCents: 0, lastSessionAt: null, balanceCents: 0, rateCents: 7500, rateAccepted: true, waived: false, ...extra });
const withWork = (mine, theirs) => queue.map(c => c.environmentId === 'env-mine' ? { ...c, work: mine } : c.environmentId === 'env-theirs' && theirs ? { ...c, work: theirs } : c);
test('a held case says what is going on in it: on the clock or the time logged, what was billed, the balance left, the rate', () => {
  const q = withWork(work({ onClockSince: '2026-12-07T11:15:00Z', sessions: 2, minutes: 90, chargedCents: 10125, lastSessionAt: '2026-12-06T18:00:00Z', balanceCents: 19875 }), work({ rateAccepted: false }));
  for (const view of ['list', 'cards']) {
    const html = activeCasesHtml(opts({ queue: q, view }));
    for (const text of ['On the clock', 'for 45 minutes', '1 h 30 min', '2 sessions', '$101.25', 'balance $198.75', 'No time logged', 'Rate not accepted']) assert.ok(html.includes(text), `${view}: ${text}`);
  }
  const list = activeCasesHtml(opts({ queue: q }));
  assert.ok(list.includes('>Work</th>') && list.includes('>Billed</th>'));
  assert.equal(casesSummary(q).active, '2 in progress, 1 on the clock');
  const free = activeCasesHtml(opts({ queue: withWork(work({ sessions: 1, minutes: 40, lastSessionAt: '2026-12-06T18:00:00Z', waived: true })) }));
  assert.ok(free.includes('40 min') && free.includes('1 session') && free.includes('Waived') && !free.includes('Rate not accepted'));
});
test('until the backend says a case\'s work the list is as it was; a case whose work was not read says so beside those that were', () => {
  const before = activeCasesHtml(opts());
  assert.ok(!before.includes('>Work</th>') && !before.includes('>Billed</th>') && !before.includes('Not read'));
  assert.equal(casesSummary(queue).active, '2 in progress');
  const partial = activeCasesHtml(opts({ queue: withWork(work({ sessions: 1, minutes: 60, chargedCents: 7500, balanceCents: 2500 })) }));
  assert.ok(partial.includes('>Work</th>') && partial.includes('Not read'), 'the other held case was past the bound or its read failed');
});
test('the roster says which agent is on the clock, and on what', () => {
  const q = withWork(work({ onClockSince: '2026-12-07T11:15:00Z' }));
  const html = rosterHtml({ agents: [{ userId: 'u-me', email: 'me@example.test', earnings: {} }, { userId: 'u-agent', email: 'agent@example.test', earnings: {} }], queue: q });
  assert.equal((html.match(/On the clock/g) || []).length, 1);
  assert.match(html, /On the clock<\/span>[^<]*<span class="ev-label-sub">Mine Co/);
});
test('the table fits its page: the requester sits under the request, the time taken under the agent, and a long address clips with the whole of it in the tooltip', () => {
  const html = activeCasesHtml(opts());
  const heads = [...html.matchAll(/<th(?:\s[^>]*)?>(?:<span[^>]*>)?([^<]*)/g)].map(m => m[1]);
  assert.deepEqual(heads, ['Environment', 'Request', 'Agent', 'Actions'], 'four columns before the backend says a case\'s work');
  assert.match(html, /domain<\/span><span class="ev-label-sub">d@example\.test<\/span>/);
  assert.match(html, /<td class="ev-label-clip" title="me@example\.test">/);
  assert.match(html, /<span class="ev-label-sub">for 1 hour, since D:2026-12-07T10:30:00Z<\/span>/);
  const withWorkHeads = [...activeCasesHtml(opts({ queue: withWork(work()) })).matchAll(/<th(?:\s[^>]*)?>(?:<span[^>]*>)?([^<]*)/g)].map(m => m[1]);
  assert.deepEqual(withWorkHeads, ['Environment', 'Request', 'Agent', 'Work', 'Billed', 'Actions']);
  // THE SIX COLUMNS FIT A LAPTOP (2026-12-07): the sentence under Work and under Billed may take two lines of its own
  // (environment.css, td.ev-label-wrap), so neither column pushes the other under the pinned actions at a 1400px window
  assert.equal((activeCasesHtml(opts({ queue: withWork(work()) })).match(/<td class="ev-label-wrap"/g) || []).length, 4, 'Work and Billed, for each of the two held cases');
  const requests = openCasesHtml(opts());
  assert.deepEqual([...requests.matchAll(/<th(?:\s[^>]*)?>(?:<span[^>]*>)?([^<]*)/g)].map(m => m[1]), ['Environment', 'Request', 'Requested', 'Actions']);
  assert.match(requests, /<span class="ev-label-sub">a@example\.test<\/span>/);
  const history = activeCasesHtml(opts({ filter: 'history', closed }));
  assert.deepEqual([...history.matchAll(/<th(?:\s[^>]*)?>(?:<span[^>]*>)?([^<]*)/g)].map(m => m[1]), ['Environment', 'Request', 'Agent', 'Closed']);
  // a card has the room: it keeps each fact on its own line
  const card = activeCasesHtml(opts({ view: 'cards' }));
  for (const fact of ['<dt>Customer</dt>', '<dt>Request</dt>', '<dt>Agent</dt>', '<dt>Taken</dt>']) assert.ok(card.includes(fact), fact);
});

// THE LEDGER (the customer's Live Agents section and an agent's work on a customer's environment): what was added and what
// an agent's time drew, on the panel's list. Rows as GET v1/environment/agent-support answers them (auth/agentBilling.js entryView).
const ledger = [
  { id: 'L3', kind: 'session', at: '2026-12-06T12:00:00Z', agentEmail: 'owner@example.test', minutes: 60, amountCents: -15000, effectiveRateCents: 15000, reason: 'charged' },
  { id: 'L2', kind: 'session', at: '2026-12-04T16:00:00Z', agentEmail: 'agent@example.test', minutes: 50, amountCents: -5625, effectiveRateCents: 6750, discountPercent: 10, reason: 'charged' },
  { id: 'L1', kind: 'session', at: '2026-12-03T17:10:00Z', agentEmail: 'agent@example.test', minutes: 40, amountCents: 0, firstContact: true },
  { id: 'L0', kind: 'topup', at: '2026-11-28T15:00:00Z', amountCents: 20000, source: 'card' }
];
test('the ledger lists what was added and what agent time drew, with the sign on the amount; it filters to agent time or top-ups', async () => {
  const { ledgerHtml } = await import('../src/account/agentCases.js');
  for (const view of ['list', 'cards']) {
    const html = ledgerHtml({ entries: ledger, view, filter: 'all', formatDate: fmt });
    for (const text of ['All (4)', 'Agent time (3)', 'Top-ups (1)', '+$200.00', '-$150.00', '-$56.25', 'First contact, free', '50 min, at $67.50/hr, 10% off', 'owner@example.test', 'Top-up', 'D:2026-12-06T12:00:00Z']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.equal(html.includes('<table'), view === 'list');
  }
  const time = ledgerHtml({ entries: ledger, filter: 'time', formatDate: fmt });
  assert.ok(!time.includes('+$200.00') && time.includes('-$150.00'));
  const tops = ledgerHtml({ entries: ledger, filter: 'topups', formatDate: fmt });
  assert.ok(tops.includes('+$200.00') && !tops.includes('-$150.00'));
  assert.match(ledgerHtml({ entries: [], formatDate: fmt }), /Nothing yet\./);
  assert.match(ledgerHtml({ entries: ledger, filter: 'all', formatDate: fmt }), /data-list-action="filter" data-list="agent-ledger"/, 'the list runs its own controls');
  const evil = '<img src=x onerror=1>';
  assert.doesNotMatch(ledgerHtml({ entries: [{ kind: 'session', at: evil, agentEmail: evil, minutes: 5, amountCents: -1, reason: evil }], filter: 'all', formatDate: v => v }), /<img/);
});
