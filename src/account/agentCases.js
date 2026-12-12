// src/account/agentCases.js
//
// THE AGENTS DESK'S LISTS (2026-12-07, Cameron: "there is no Active or Ongoing drop down in the agents desk"). What is
// going on with live-agent support, drawn with the panel's shared list (recordList.js):
//   - Active: every case an agent holds, who holds it and for how long, with History (the closed cases) one filter away;
//   - Requests: the cases waiting for an agent, the longest wait first;
//   - the roster (the platform owner's): each agent, the cases they hold, what they earned and are owed.
// A held case also says what is going on in it once the queue read carries its work (the backend's withWork, deployed
// after 2026-12-07): the agent on the clock, the time logged, what was billed, the customer's balance, the rate's state.
// All three are drawn from reads the desk already makes: GET v1/support/requests returns the live queue with each
// case's holder and times, and GET v1/support/agents the roster. History is the same route with ?status=CLOSED and is
// read only when the person asks for it (liveAgents.js). This file draws; it reads nothing and holds no state.
//
// The door into a customer's environment is the holder's alone (2026-10-12): the platform owner sees every case here
// and gets a door only onto a case they took themselves.

import { esc } from '../ui/words.js';
import { iconBtn, leadBtn } from './cards.js';
import { recordListHtml, listFilter } from './recordList.js';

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
  const clocked = active.filter(c => c.work?.onClockSince).length;
  return { active: active.length ? `${active.length} in progress${clocked ? `, ${clocked} on the clock` : ''}` : 'none in progress', open: open.length ? `${open.length} open` : 'none open' };
}

const sub = text => text ? `<span class="ev-label-sub">${esc(text)}</span>` : '';
const envCell = c => `<span class="ev-label-main">${esc(c.environmentName || c.organizationName || c.environmentId)}</span>${c.organizationName && c.organizationName !== c.environmentName ? sub(c.organizationName) : ''}`;
const noteCell = c => c.note ? `<span title="${esc(c.note)}">${esc(c.note)}</span>` : '<span class="adm-muted">No note</span>';
// THE TABLE FITS ITS PAGE (2026-12-07): two-line cells, as the label list's are. The request is the one long text: its
// column takes the width the others leave and clips (the full text is its tooltip), with who asked under it. A card has
// the room and keeps the requester as its own fact.
const requestColumn = { head: 'Request', cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: c => `${noteCell(c)}${sub(c.requesterEmail || 'Requester not recorded')}`, cardCell: c => c.note ? esc(c.note) : '<span class="adm-muted">No note</span>' };
const customerFact = { head: 'Customer', table: false, cell: c => esc(c.requesterEmail || '') || '<span class="adm-muted">Not recorded</span>' };
const whenCell = (at, formatDate, tail = '') => at ? `${esc(formatDate(at))}${sub(tail)}` : '<span class="adm-muted">Not recorded</span>';
const tag = (text, cls) => `<span class="acct-tag ${cls}">${text}</span>`;
const muted = text => `<span class="adm-muted">${esc(text)}</span>`;

const usd = c => `$${(Math.max(0, Math.round(Number(c) || 0)) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Logged time in hours and minutes: "40 min", "1 h 30 min", "2 h". */
export function minutesWords(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0)), h = Math.floor(m / 60), rest = m % 60;
  return h ? `${h} h${rest ? ` ${rest} min` : ''}` : `${m} min`;
}
/* A held case's work, as the queue read carries it (c.work; absent before the backend says it, and for a case past its bound). */
function workCell(c, formatDate, now) {
  const w = c.work;
  if (!w) return muted('Not read');
  if (w.onClockSince) return `${tag('On the clock', 'is-verified')}${sub(`for ${spanWords(w.onClockSince, now)}${w.sessions ? `; ${minutesWords(w.minutes)} in ${w.sessions} ${w.sessions === 1 ? 'session' : 'sessions'} before` : ''}`)}`;
  if (!w.sessions) return muted('No time logged');
  return `<span class="ev-label-number">${esc(minutesWords(w.minutes))}</span>${sub(`${w.sessions} ${w.sessions === 1 ? 'session' : 'sessions'}${w.lastSessionAt ? `, last ${formatDate(w.lastSessionAt)}` : ''}`)}`;
}
function billedCell(c) {
  const w = c.work;
  if (!w) return muted('Not read');
  // the rate's state sits on the second line with the balance: beside the figure it made the column too wide for its page
  const rate = w.waived ? 'Waived' : w.rateAccepted ? '' : 'Rate not accepted';
  const why = w.waived ? 'This agent works this customer free.' : w.rateAccepted ? '' : 'The customer has not accepted this agent\'s rate yet, so no billable time can start.';
  return `<span class="ev-label-number"${why ? ` title="${esc(why)}"` : ''}>${usd(w.chargedCents)}</span>${sub(`${rate ? `${rate}, ` : ''}balance ${usd(w.balanceCents)}`)}`;
}

/**
 * The Active section. queue: the live queue; closed: the closed cases once read (null until then); closedError: why
 * that read failed; filter: 'active' | 'history' | 'all'; me: the viewer's user id; historyShown: how many closed
 * cases are drawn so far.
 */
export function activeCasesHtml({ queue, closed = null, closedError = '', filter = 'active', view = 'list', me = '', formatDate = v => v, now = Date.now(), historyShown = HISTORY_STEP } = {}) {
  const { active } = caseGroups(queue, me);
  const mine = c => !!me && String(c.takenBy || '') === String(me);
  const history = Array.isArray(closed) ? [...closed].sort((a, b) => String(b.closedAt || '').localeCompare(String(a.closedAt || ''))) : null;
  // who holds it, with how long under the address (an address can be long: it clips, whole in its tooltip)
  const agentCell = c => `${esc(c.takenByEmail || 'An agent')}${mine(c) ? ` ${tag('You', 'is-primary')}` : ''}${sub(c.takenAt ? `for ${spanWords(c.takenAt, now)}, since ${formatDate(c.takenAt)}` : '')}`;
  const columns = [
    { head: 'Environment', card: false, cell: envCell },
    requestColumn, customerFact,
    { head: 'Agent', clip: true, tip: c => c.takenByEmail || '', cell: agentCell, cardCell: c => esc(c.takenByEmail || 'An agent') },   // a card carries its "You" mark in its head
    { head: 'Taken', table: false, cell: c => whenCell(c.takenAt, formatDate, c.takenAt ? `for ${spanWords(c.takenAt, now)}` : '') },
    // what is going on in the case, once the read carries it for any held case
    ...(active.some(c => c.work) ? [{ head: 'Work', cls: 'ev-label-wrap', cell: c => workCell(c, formatDate, now) }, { head: 'Billed', cls: 'ev-label-wrap', cell: billedCell }] : [])
  ];
  const historyColumns = [
    columns[0], requestColumn, customerFact,
    { head: 'Agent', clip: true, tip: c => c.takenByEmail || '', cell: c => c.takenByEmail ? `${esc(c.takenByEmail)}${sub(c.takenAt ? `taken ${formatDate(c.takenAt)}` : '')}` : muted('Never taken'), cardCell: c => c.takenByEmail ? esc(c.takenByEmail) : muted('Never taken') },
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
    name: 'agent-active', viewAction: { la: 'active-view' }, view, columns,
    groups: filter === 'all' ? [activeGroup, historyGroup] : filter === 'history' ? [historyGroup] : [activeGroup],
    // the table says the state once, in its group's heading; a card stands alone, so each carries it
    title: envCell, marks: c => `${c.status === 'CLOSED' ? tag('Closed', 'is-quiet') : tag('In progress', 'is-verified')}${mine(c) ? tag('You', 'is-primary') : ''}`,
    actions: c => `<span class="act-row">${mine(c) && c.status === 'TAKEN' ? iconBtn({ la: 'open-env' }, 'external', 'Open this environment', `data-env="${esc(c.environmentId)}"`) : ''}</span>`,
    more
  });
}

/** The Requests section: the cases waiting for an agent. busy is the desk's 'take:<environmentId>' while that take is out. */
export function openCasesHtml({ queue, view = 'list', busy = '', owner = false, me = '', formatDate = v => v, now = Date.now() } = {}) {
  const { open } = caseGroups(queue, me);
  return recordListHtml({
    name: 'agent-requests', noun: 'requests', viewAction: { la: 'requests-view' }, view,
    columns: [
      { head: 'Environment', card: false, cell: envCell },
      requestColumn, customerFact,
      { head: 'Requested', cell: c => whenCell(c.createdAt, formatDate, c.createdAt ? `waiting ${spanWords(c.createdAt, now)}` : '') }
    ],
    groups: [{ key: 'open', heading: 'Waiting for an agent', rows: open, empty: owner ? 'No open requests.' : 'No open cases right now.' }],
    title: envCell, marks: () => tag('Waiting', 'is-pending'),
    actions: c => `<span class="act-row">${leadBtn({ la: 'take' }, 'check', 'Take it', `${busy === 'take:' + c.environmentId ? 'disabled' : ''} data-env="${esc(c.environmentId)}"`, 'btn-primary')}</span>`
  });
}

/* ---------- the ledger: what was added to a support balance, and what agent time drew from it ---------- */

/** What one line of agent time was charged as: "50 min, at $67.50/hr, 10% off". */
function ledgerDetail(x) {
  if (x.firstContact) return 'First contact, free';
  if (x.waived) return `${x.minutes} min, waived`;
  const bits = [`${x.minutes} min`];
  if (x.reason === 'free-minutes') bits.push('free'); else bits.push(`at ${usd(x.effectiveRateCents)}/hr`);
  if (x.discountPercent) bits.push(`${x.discountPercent}% off`);
  if (x.freeMinutesApplied) bits.push(`${x.freeMinutesApplied} free min`);
  if (x.reason === 'charged-capped') bits.push('capped at balance');
  return bits.join(', ');
}
export const LEDGER_LIST = 'agent-ledger';

// The Ledger's lines as ledgerHtml and the card's header both count them: the paid lines (charges, top-ups), the Free
// service lines worked out from what agents did, and every recorded change.
function ledgerParts({ entries, activity }) {
  const all = Array.isArray(entries) ? entries : [];
  const act = activity && typeof activity === 'object' ? activity : null;
  const freeRows = (act && Array.isArray(act.free) ? act.free : []).map(d => ({ kind: 'free', at: d.day, lines: Array.isArray(d.lines) ? d.lines : [] }));
  const changes = (act && Array.isArray(act.timeline) ? act.timeline : []).map(l => ({ ...l, kind: 'change' }));
  return { all, act, freeRows, changes };
}

/**
 * The Ledger card's header (Cameron 2026-12-12, "why does ledger show 0 entries"): what All counts, the paid lines and
 * the Free service lines, and the changes Each change lists. It counted the paid lines alone, so a Ledger holding a Free
 * service line with 11 changes read "0 entries".
 */
export function ledgerSummary({ entries, activity = null } = {}) {
  const { all, act, freeRows, changes } = ledgerParts({ entries, activity });
  const lines = all.length + freeRows.length;
  const words = `${lines} ${lines === 1 ? 'entry' : 'entries'}`;
  return act && changes.length ? `${words} · ${changes.length} ${changes.length === 1 ? 'change' : 'changes'}` : words;
}
/**
 * entries: the ledger lines GET v1/environment/agent-support answers, newest first. A charge is stored negative; the
 * sign shown comes from the kind of line (found on the first real charge, 2026-10-11). filter and view: the list's own
 * remembered choices unless the caller says them.
 *
 * activity: what agents did here, the summary GET v1/environment/agent-activity answers (auth/agentActivity.js), or
 * null. It lives in the Ledger (PO-0124, Cameron 2026-12-12: "all my comments about this ... were all me talking about
 * the damn ledger"): an agent-time line carries the changes recorded in its session and the cost per change (the
 * session's charge averaged over them, as Cameron asked); work with no clock running is a Free service line for its day;
 * Each change lists every recorded change in order with its share. Without it the Ledger reads exactly as it did.
 */
export function ledgerHtml({ entries, activity = null, filter = '', view = '', formatDate = v => v } = {}) {
  const { all, act, freeRows, changes } = ledgerParts({ entries, activity });
  const top = x => x.kind === 'topup';
  const sessions = new Map((act && Array.isArray(act.sessions) ? act.sessions : []).map(s => [String(s.key || ''), s]));
  const sessionOf = x => !top(x) && x.startedAt ? sessions.get(`${x.agentUserId || ''}@${x.startedAt}`) || null : null;
  const asked = filter || listFilter(LEDGER_LIST, 'all');
  const chosen = ['time', 'topups', ...(act ? ['free', 'changes'] : [])].includes(asked) ? asked : 'all';
  const newestFirst = (a, b) => String(b.at || '').localeCompare(String(a.at || ''));
  const rows = chosen === 'time' ? all.filter(x => !top(x)) : chosen === 'topups' ? all.filter(top)
    : chosen === 'free' ? freeRows : chosen === 'changes' ? changes : freeRows.length ? [...all, ...freeRows].sort(newestFirst) : all;
  const counted = n => `${n} ${n === 1 ? 'change' : 'changes'}`;
  const share = c => usd(Math.round(Number(c) || 0));
  const who = x => top(x) ? 'Top-up'
    : x.kind === 'free' ? [...new Set(x.lines.map(l => l && l.agentEmail).filter(Boolean))].join(', ') || 'Agent' : x.agentEmail || 'Agent';
  const detail = x => {
    if (top(x)) return x.source ? 'Card' : 'Added';
    if (x.kind === 'free') return `Free agent service · ${counted(x.lines.length)}`;
    if (x.kind === 'change') { const n = Math.max(1, Number(x.count) || 1); return `${x.label || 'A change'}${x.target ? ` · ${x.target}` : ''}${n > 1 ? ` (${n} times)` : ''}`; }
    const s = sessionOf(x), n = s && Array.isArray(s.lines) ? s.lines.length : 0;
    return ledgerDetail(x) + (n ? ` · ${counted(n)}${s.charged ? `, about ${share(s.shareCents)} each` : ''}` : '');
  };
  const amount = x => {
    if (x.kind === 'free') return '<span class="la-amt is-free">Free</span>';
    if (x.kind === 'change') return `<span class="la-amt ${x.charged ? 'is-minus' : 'is-free'}">${x.running ? 'Clock running' : x.charged ? `about ${share(x.shareCents)}` : 'Free'}</span>`;
    const amt = Math.abs(Math.round(Number(x.amountCents) || 0)); return `<span class="la-amt ${top(x) ? 'is-plus' : amt ? 'is-minus' : 'is-free'}">${top(x) ? '+' : amt ? '-' : ''}${usd(amt)}</span>`;
  };
  const heading = { time: 'Agent time', topups: 'Top-ups', free: 'Free service', changes: 'Each change' }[chosen] || 'Everything';
  const empty = !all.length && !freeRows.length && !changes.length ? 'Nothing yet. A top-up, or an agent\'s logged time, appears here.'
    : chosen === 'changes' ? 'No agent change is recorded here yet.' : chosen === 'free' ? 'No free agent work is recorded here yet.' : 'Nothing in this view.';
  return recordListHtml({
    name: LEDGER_LIST, noun: 'ledger lines', filter: chosen, view,
    filters: [{ value: 'all', text: 'All', count: all.length + freeRows.length }, { value: 'time', text: 'Agent time', count: all.filter(x => !top(x)).length },
      ...(act ? [{ value: 'free', text: 'Free service', count: freeRows.length }] : []), { value: 'topups', text: 'Top-ups', count: all.filter(top).length },
      ...(act ? [{ value: 'changes', text: 'Each change', count: changes.length }] : [])],
    columns: [
      { head: 'When', card: false, cell: x => esc(formatDate(x.at)) },
      { head: 'Who', clip: true, tip: x => top(x) ? '' : who(x), cell: x => esc(who(x)) },
      { head: 'Detail', cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: x => esc(detail(x)) },
      { head: 'Amount', cls: 'ev-label-number', cell: amount }
    ],
    groups: [{ key: 'ledger', heading, rows, empty }],
    title: x => esc(formatDate(x.at))
  });
}

/** The platform owner's roster. agents: [{ userId, email, earnings: { earnedCents, owedCents } }]; the active cases are counted from the same queue. */
export function rosterHtml({ agents, queue, view = 'list' } = {}) {
  const list = Array.isArray(agents) ? agents : [];
  const { active } = caseGroups(queue);
  const cents = n => Math.max(0, Math.round(Number(n) || 0));
  const money = n => `$${(cents(n) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const held = a => active.filter(c => String(c.takenBy || '') === String(a.userId || ''));
  const nameOf = c => c.environmentName || c.organizationName || c.environmentId;
  const heldCell = a => {
    const cases = held(a), clocked = cases.filter(c => c.work?.onClockSince), count = `${cases.length} ${cases.length === 1 ? 'case' : 'cases'}`;
    if (!cases.length) return '<span class="adm-muted">No active case</span>';
    // on the clock is said first, with the environment the clock is running on
    if (clocked.length) return `${tag('On the clock', 'is-verified')}${sub(`${clocked.map(nameOf).join(', ')}${cases.length > clocked.length ? `; also holds ${cases.filter(c => !c.work?.onClockSince).map(nameOf).join(', ')}` : ''}`)}`;
    return `${count}${sub(cases.map(nameOf).join(', '))}`;
  };
  return recordListHtml({
    name: 'agent-roster', noun: 'agents', viewAction: { la: 'roster-view' }, view,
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
