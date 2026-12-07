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
    for (const text of ['Active (2)', 'Mine Co', 'Theirs Co', 'Theirs LLC', 'agent@example.test', 'me@example.test', 'In progress', 'for 5 days', 'for 1 hour', 'D:2026-12-02T12:00:00Z', 'catalog', 'c@example.test']) assert.ok(html.includes(text), `${view}: ${text}`);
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
    for (const text of ['agent@example.test', 'idle@example.test', '$1845.00', '$645.00', 'Theirs Co', 'No active case', 'data-la-action="revoke-agent"', 'data-user="u-agent"']) assert.ok(html.includes(text), `${view}: ${text}`);
  }
  assert.match(rosterHtml({ agents: [], queue }), /No agents yet\./);
});
test('the card heads say the counts while folded', () => {
  assert.deepEqual(casesSummary(queue), { active: '2 in progress', open: '2 open' });
  assert.deepEqual(casesSummary([]), { active: 'none in progress', open: 'none open' });
});
