// src/account/agentCases.js
//
// THE AGENTS DESK'S LISTS (2026-12-07, Cameron: "there is no Active or Ongoing drop down in the agents desk"). What is
// going on with live-agent support, drawn with the panel's shared list (recordList.js):
//   - Active: every case an agent holds, who holds it and for how long, with History (the closed cases) one filter away;
//   - Requests: the cases waiting for an agent, the longest wait first;
//   - the roster (the platform owner's): each agent, the cases they hold, what they earned and are owed.
// All three are drawn from reads the desk already makes: GET v1/support/requests returns the live queue with each
// case's holder and times, and GET v1/support/agents the roster. History is the same route with ?status=CLOSED and is
// read only when the person asks for it (liveAgents.js). This file draws; it reads nothing and holds no state.
//
// The door into a customer's environment is the holder's alone (2026-10-12): the platform owner sees every case here
// and gets a door only onto a case they took themselves.

import { esc } from '../ui/words.js';
import { iconBtn, leadBtn } from './cards.js';
import { recordListHtml } from './recordList.js';

export const HISTORY_STEP = 50;

/** How long since a moment, in its largest whole unit: "under a minute", "12 minutes", "5 hours", "3 days". '' when the moment is not a date. */
export function spanWords(from, now = Date.now()) {
  const start = Date.parse(from || '');
  if (!Number.isFinite(start)) return '';
  const minutes = Math.max(0, Math.floor((now - start) / 60000));
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  return `${Math.floor(hours / 24)} days`;
}

/** The live queue as two lists: waiting for an agent (the longest wait first) and held by an agent (the viewer's own first, then the latest taken). */
export function caseGroups(queue, me = '') {
  const open = [], active = [];
  for (const c of Array.isArray(queue) ? queue : []) { if (c?.status === 'OPEN') open.push(c); else if (c?.status === 'TAKEN') active.push(c); }
  open.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const mine = c => !!me && String(c.takenBy || '') === String(me);
  active.sort((a, b) => (mine(b) - mine(a)) || String(b.takenAt || '').localeCompare(String(a.takenAt || '')));
  return { open, active };
}

/** The words on the two card heads, readable while the cards are folded. */
export function casesSummary(queue) {
  const { open, active } = caseGroups(queue);
  return { active: active.length ? `${active.length} in progress` : 'none in progress', open: open.length ? `${open.length} open` : 'none open' };
}

const sub = text => text ? `<span class="ev-label-sub">${esc(text)}</span>` : '';
const envCell = c => `<span class="ev-label-main">${esc(c.environmentName || c.organizationName || c.environmentId)}</span>${c.organizationName && c.organizationName !== c.environmentName ? sub(c.organizationName) : ''}`;
const noteCell = c => c.note ? `<span title="${esc(c.note)}">${esc(c.note)}</span>` : '<span class="adm-muted">No note</span>';
// the request is the one long text: its column takes the width the others leave and clips (the full text is its tooltip, and the card shows all of it)
const noteColumn = { head: 'Request', cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: noteCell, cardCell: c => c.note ? esc(c.note) : '<span class="adm-muted">No note</span>' };
const whenCell = (at, formatDate, tail = '') => at ? `${esc(formatDate(at))}${sub(tail)}` : '<span class="adm-muted">Not recorded</span>';
const tag = (text, cls) => `<span class="acct-tag ${cls}">${text}</span>`;

/**
 * The Active section. queue: the live queue; closed: the closed cases once read (null until then); closedError: why
 * that read failed; filter: 'active' | 'history' | 'all'; me: the viewer's user id; historyShown: how many closed
 * cases are drawn so far.
 */
export function activeCasesHtml({ queue, closed = null, closedError = '', filter = 'active', view = 'list', me = '', formatDate = v => v, now = Date.now(), historyShown = HISTORY_STEP } = {}) {
  const { active } = caseGroups(queue, me);
  const mine = c => !!me && String(c.takenBy || '') === String(me);
  const history = Array.isArray(closed) ? [...closed].sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || ''))) : null;
  const agentCell = c => `${esc(c.takenByEmail || 'An agent')}${mine(c) ? ` ${tag('You', 'is-primary')}` : ''}`;
  const columns = [
    { head: 'Environment', card: false, cell: envCell },
    { head: 'Customer', cell: c => esc(c.requesterEmail || '') || '<span class="adm-muted">Not recorded</span>' },
    noteColumn,
    { head: 'Case', cell: () => tag('In progress', 'is-verified') },
    { head: 'Agent', cell: agentCell, cardCell: c => esc(c.takenByEmail || 'An agent') },   // a card carries its "You" mark in its head
    { head: 'Taken', cell: c => whenCell(c.takenAt, formatDate, c.takenAt ? `for ${spanWords(c.takenAt, now)}` : '') }
  ];
  const historyColumns = [
    columns[0], columns[1], columns[2],
    { head: 'Case', cell: () => tag('Closed', 'is-quiet') },
    { head: 'Agent', cell: c => c.takenByEmail ? esc(c.takenByEmail) : '<span class="adm-muted">Never taken</span>' },
    { head: 'Closed', cell: c => whenCell(c.closedAt, formatDate) }
  ];
  const activeGroup = { key: 'active', heading: 'Active cases', rows: active, empty: 'No case is in progress. A request an agent takes appears here.' };
  const shown = history ? history.slice(0, Math.max(HISTORY_STEP, Number(historyShown) || 0)) : [];
  const historyGroup = { key: 'history', heading: 'Case history', rows: shown, columns: historyColumns, actions: null,
    empty: closedError || (history ? 'No closed cases yet.' : 'Reading the closed cases…') };
  const more = history && filter !== 'active' && shown.length < history.length
    ? `<div class="ev-key-row"><button type="button" class="btn btn-sm" data-la-action="history-more">Show earlier cases</button><span class="acct-card-note">${shown.length} of ${history.length} shown</span></div>` : '';
  return recordListHtml({
    noun: 'cases', filterAction: { la: 'case-filter' }, filter: ['history', 'all'].includes(filter) ? filter : 'active',
    filters: [{ value: 'active', text: 'Active', count: active.length }, { value: 'history', text: 'History', count: history ? history.length : null }, { value: 'all', text: 'All', count: history ? active.length + history.length : null }],
    viewAction: { la: 'active-view' }, view, columns,
    groups: filter === 'all' ? [activeGroup, historyGroup] : filter === 'history' ? [historyGroup] : [activeGroup],
    title: envCell, marks: c => mine(c) ? tag('You', 'is-primary') : '',
    actions: c => `<span class="act-row">${mine(c) && c.status === 'TAKEN' ? iconBtn({ la: 'open-env' }, 'external', 'Open this environment', `data-env="${esc(c.environmentId)}"`) : ''}</span>`,
    more
  });
}

/** The Requests section: the cases waiting for an agent. busy is the desk's 'take:<environmentId>' while that take is out. */
export function openCasesHtml({ queue, view = 'list', busy = '', owner = false, me = '', formatDate = v => v, now = Date.now() } = {}) {
  const { open } = caseGroups(queue, me);
  return recordListHtml({
    noun: 'requests', viewAction: { la: 'requests-view' }, view,
    columns: [
      { head: 'Environment', card: false, cell: envCell },
      { head: 'Customer', cell: c => esc(c.requesterEmail || '') || '<span class="adm-muted">Not recorded</span>' },
      noteColumn,
      { head: 'Case', cell: () => tag('Waiting', 'is-pending') },
      { head: 'Requested', cell: c => whenCell(c.createdAt, formatDate, c.createdAt ? `waiting ${spanWords(c.createdAt, now)}` : '') }
    ],
    groups: [{ key: 'open', heading: 'Waiting for an agent', rows: open, empty: owner ? 'No open requests.' : 'No open cases right now.' }],
    title: envCell,
    actions: c => `<span class="act-row">${leadBtn({ la: 'take' }, 'check', 'Take it', `${busy === 'take:' + c.environmentId ? 'disabled' : ''} data-env="${esc(c.environmentId)}"`, 'btn-primary')}</span>`
  });
}

/** The platform owner's roster. agents: [{ userId, email, earnings: { earnedCents, owedCents } }]; the active cases are counted from the same queue. */
export function rosterHtml({ agents, queue, view = 'list' } = {}) {
  const list = Array.isArray(agents) ? agents : [];
  const { active } = caseGroups(queue);
  const cents = n => Math.max(0, Math.round(Number(n) || 0));
  const money = n => `$${(cents(n) / 100).toFixed(2)}`;
  const held = a => active.filter(c => String(c.takenBy || '') === String(a.userId || ''));
  const heldCell = a => { const cases = held(a); return cases.length ? `${cases.length} ${cases.length === 1 ? 'case' : 'cases'}${sub(cases.map(c => c.environmentName || c.organizationName || c.environmentId).join(', '))}` : '<span class="adm-muted">No active case</span>'; };
  return recordListHtml({
    noun: 'agents', viewAction: { la: 'roster-view' }, view,
    columns: [
      { head: 'Agent', card: false, cell: a => `<span class="ev-label-main">${esc(a.email || a.userId)}</span>` },
      { head: 'Active cases', cell: heldCell },
      { head: 'Earned', cls: 'ev-label-number', cell: a => money(a.earnings?.earnedCents) },
      { head: 'Owed', cls: 'ev-label-number', cell: a => { const owed = cents(a.earnings?.owedCents); return owed ? `<strong>${money(owed)}</strong>` : `<span class="adm-muted">${money(0)}</span>`; } }
    ],
    groups: [{ key: 'roster', heading: 'On the roster', rows: list, empty: 'No agents yet. Grant the agent badge from a person\'s row on the Team tab or the Users desk, and they appear here.' }],
    title: a => esc(a.email || a.userId),
    actions: a => `<span class="act-row">${iconBtn({ la: 'revoke-agent' }, 'x', 'Remove the agent badge', `data-user="${esc(a.userId)}" data-email="${esc(a.email || '')}"`, 'is-risky')}</span>`
  });
}
