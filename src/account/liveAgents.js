// src/account/liveAgents.js
//
// LIVE AGENTS, NOT AI (2026-10-10). A real person from the PragOptics team builds a customer's environment with them.
// This section has two faces, drawn from what the viewer is:
//   - the customer (owner of the environment in view): request support, their prepaid balance and spend throttle, and
//     the ledger of what agents have charged. The first contact is free.
//   - an agent (the platform owner, or anyone holding the owner-only agent grant): the queue of requests to take, and,
//     when they are viewing a customer's environment they are an agent on, their live work session and their own price
//     for that customer (discount, free minutes, or a full waive).
// The switcher is the existing team picker: an agent's agent-memberships show there, so they pick a customer's
// environment and this section follows the team in view.
//
// Backend: GET/POST v1/support/requests (the queue, auth/agentSupport.js; POST on the plural collection to raise); GET v1/environment/agent-support and
// POST .../throttle /pricing /session /topup (the balance and sessions, auth/agentBilling.js).

import { PRAG_API_BASE } from '../runtime/config.js';
import { cardHtml as sharedCard, ico, leadBtn, iconBtn, openModal, initCards, armed } from './cards.js';
import { explainLink } from '../components/explainer.js';
import { avatarHtml } from './avatar.js';
import { ensureStripeJs } from '../runtime/stripeLoader.js';
import { stripeAppearance } from '../api/stripeAppearance.js';
import { cardErrorWords } from '../api/stripeWords.js';
import { activeCasesHtml, openCasesHtml, rosterHtml, casesSummary, caseGroups, HISTORY_STEP, ledgerHtml, LEDGER_LIST } from './agentCases.js';
import { listView, rememberListView, measureAgain } from './recordList.js';
import { listHost, watchList } from './listControls.js';

let D = null;
const la = { mode: 'customer', reqs: null, canSupport: false, mine: null, support: null, agents: null, busy: '', err: '', note: '', amount: '',
  // the desk's Active section: its filter, and the closed cases once the person has asked for History
  caseFilter: 'active', closed: null, closedErr: '', closedBusy: false, historyShown: HISTORY_STEP,
  // the agent's log (PO-0124): what agents did here, read with the rest; By session or Timeline
  activity: null, activityView: 'sessions' };

const TEAM_KEY = 'pragoptics_team_id';
function teamId() { try { return sessionStorage.getItem(TEAM_KEY) || ''; } catch { return ''; } }
function base() { return PRAG_API_BASE; }
/** A URL that names the team in view, as the Environment and Licensing reads do. */
function tq(path) { const t = teamId(); return t ? `${base()}${path}${path.includes('?') ? '&' : '?'}tenant=${encodeURIComponent(t)}` : `${base()}${path}`; }

function cents(n) { return Math.max(0, Math.round(Number(n) || 0)); }
function money(c) { return `$${(cents(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function rateWord(c) { return `${money(c)}/hr`; }
function when(s) { try { return D.fmtDate ? D.fmtDate(s) : new Date(s).toLocaleString(); } catch { return ''; } }
function card(o) { return sharedCard({ ...o, key: 'liveagents:' + o.key }); }

/** A ring: filled to `pct` (0..100), the balance remaining as a slice of what was loaded. */
function ringHtml(pct, done) {
  const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  return `<span class="su-ring la-ring ${done ? 'is-done' : ''}" aria-hidden="true"><svg viewBox="0 0 36 36" focusable="false"><circle class="su-ring-track" cx="18" cy="18" r="15"/><circle class="su-ring-fill" cx="18" cy="18" r="15" pathLength="100" style="stroke-dashoffset:${100 - p}"/></svg></span>`;
}

/* ---------- reads ---------- */

// The CUSTOMER side (a subscriber's own account): request a live hand, the balance, the ledger.
export async function renderLiveAgents(main, deps) { return mount(main, deps, 'customer', 'Live Agents'); }
// The AGENT DESK (internal, the roster): the queue of requests to take, and the work on a customer's environment.
export async function renderAgentDesk(main, deps) { return mount(main, deps, 'desk', 'Agents'); }

async function mount(main, deps, mode, title) {
  D = deps;
  la.mode = mode;
  initCards();
  la.err = '';
  main.innerHTML = `
    <header class="acct-sec-head has-explain"><h2 class="acct-sec-title">${title}</h2>${explain()}</header>
    <p class="acct-error" id="laError" hidden></p>
    <div id="laBody"><p class="acct-loading">Loading…</p></div>`;
  await load();
}

// Three levels, three deliberately different explainers:
//   user  (live-agents):  what bringing a live person in means, and the relationship you control.
//   agent (agent-desk):   what being an agent is, taking cases, and getting paid.
//   owner (agent-admin):  running the whole program, the roster and every case across the platform.
function explainKey() { return la.mode === 'desk' ? (isPlatformOwner() ? 'agent-admin' : 'agent-desk') : 'live-agents'; }
function explainLabel() {
  if (la.mode !== 'desk') return 'How it works';
  return isPlatformOwner() ? 'Running live agents' : 'How being an agent works';
}
function explain(label, key) { try { return explainLink(key || explainKey(), label || explainLabel()); } catch { return ''; } }

async function load() {
  try {
    const ownerDesk = la.mode === 'desk' && isPlatformOwner();
    const [reqs, support, agents, activity] = await Promise.all([
      D.apiFetch(`${base()}/support/requests`).catch(() => null),
      D.apiFetch(tq('/environment/agent-support')).catch(() => null),
      ownerDesk ? D.apiFetch(`${base()}/support/agents`).catch(() => null) : Promise.resolve(null),
      D.apiFetch(tq('/environment/agent-activity')).catch(() => null)
    ]);
    la.activity = activity && activity.ok !== false ? activity : null;   // null when it cannot be read here (or before the backend that serves it)
    la.reqs = reqs || null;
    la.mine = reqs && reqs.mine !== undefined ? reqs.mine : null;
    la.canSupport = !!(reqs && reqs.canSupport);
    la.support = support && support.ok !== false ? support : null;   // null when the viewer cannot read billing here
    la.agents = ownerDesk ? await resolveRoster(agents) : null;
    la.err = '';
    la.closed = null; la.closedErr = '';
  } catch (e) { la.err = D.friendlyError ? D.friendlyError(e) : 'Could not load Live Agents.'; }
  paint();
  setErr(la.err || '');
  if (la.mode === 'desk' && la.caseFilter !== 'active') void loadClosed();
}

/** The owner's roster. Prefer GET /support/agents (carries earnings), but fall back to the already-deployed admin Users
 *  list filtered to the agent flag, so the roster shows without waiting on a backend deploy. */
async function resolveRoster(agents) {
  if (agents && agents.ok !== false && Array.isArray(agents.agents)) return agents.agents;
  const u = await D.apiFetch(`${base()}/admin/users`).catch(() => null);
  if (u && Array.isArray(u.users)) {
    return u.users.filter(x => x.isAgent === true).map(x => ({ userId: x.userId, email: x.email, environmentId: x.environmentId || '' }));
  }
  return [];
}

/* ---------- paint ---------- */

// the three lists answer to their own width (listControls.js fitLists): this is how one is redrawn the other way
for (const list of ['agent-active', 'agent-requests', 'agent-roster']) watchList(list, () => paint());
function paint() {
  const host = document.getElementById('laBody');
  if (!host) return;
  const cards = [];
  let lead;
  if (la.mode === 'desk') {
    // the internal agent page, gated by the agent flag (isOwner or isAgent). Two faces:
    //   - the platform owner (isOwner): manages it all, every request across the platform.
    //   - an agent: their own work, scoped to them by their flag.
    const owner = isPlatformOwner();
    if (la.support && la.support.me) {
      // on a customer's environment you are an agent on: the session, the price, the ledger
      lead = `You are working in ${D.escapeHtml(currentEnvName() || 'a customer environment')}. Start a session to log your time, set your price for this customer, and your work shows in the ledger below.`;
      cards.push(myWorkCard());
      cards.push(ledgerCard());
      cards.push(activityCard());
    } else if (owner) {
      // the OWNER'S ADMIN PANEL: the whole program. Every agent on the roster, and every request across the platform.
      lead = 'Your live agents, end to end. Every agent you have put on the roster, and every request across the platform. Take a request yourself, or hand it to an agent.';
      cards.push(activeCard());
      cards.push(queueCard());
      cards.push(agentsCard());
    } else {
      // an agent's own desk: the open cases they may answer, scoped to them; plus how they get paid
      lead = 'Your agent desk: the cases agents are working on, and the open cases you can take.';
      cards.push(activeCard());
      cards.push(queueCard());
    }
  } else if (la.support && (la.support.youOwn !== undefined ? la.support.youOwn : !teamId())) {
    // the OWNER of the environment in view (their own, however it was selected): ask for a live hand, balance, ledger
    // (youOwn comes from the backend; the !teamId() fallback keeps it working before that deploy lands)
    lead = 'A real person, not an AI. Bring a live human from the PragOptics team into your environment to build it with you.';
    cards.push(requestCard());
    const prop = proposalsCard();
    if (prop) cards.push(prop);
    cards.push(balanceCard());
    cards.push(ledgerCard());
    cards.push(activityCard());
  } else {
    // a member viewing a team they are part of: agent support for that team is its OWNER's to request, not theirs
    lead = 'Agent support for this team is the owner\'s to request. Switch to your own team at the top of the panel to ask for a live hand on your environment.';
  }
  // a paint redraws the control the person was on (a filter, List or Cards): the keyboard goes back to the same control
  const was = host.contains(document.activeElement) ? document.activeElement.dataset : null;
  const again = was?.laAction ? `[data-la-action="${CSS.escape(was.laAction)}"]${was.value ? `[data-value="${CSS.escape(was.value)}"]` : ''}${was.env ? `[data-env="${CSS.escape(was.env)}"]` : ''}` : '';
  host.innerHTML = `<p class="acct-card-note la-lead">${lead}</p><div class="ev-cards">${cards.join('')}</div>`;
  if (again) { try { host.querySelector(again)?.focus({ preventScroll: true }); } catch { /* focus is a courtesy */ } }
  initCards();
  startClock();
  startHeartbeat();
}

// THE AGENT ACCESS WINDOW heartbeat: while an agent is present on a customer's environment (the work card is up), beat
// every few minutes so the short server-side window stays open. Leave the page and the beats stop, so the window lapses
// and the agent is booted out, which is the customer's "they cannot linger" guarantee. Beat interval is under the window.
let hbTimer = null;
/** Stop the beats (and the clock tick). Called by the panel when the person leaves the work card for another section,
 *  because these timers are module-level and would otherwise keep beating from a page the agent is no longer looking at,
 *  which would hold the access window open and defeat the anti-linger (found 2026-10-11). */
export function stopLiveAgentsTimers() {
  if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
}
function startHeartbeat() {
  if (hbTimer) { clearInterval(hbTimer); hbTimer = null; }
  if (la.mode !== 'desk' || !(la.support && la.support.me)) return;
  const beat = () => { try { D.apiFetch(tq('/environment/agent-support/heartbeat'), { method: 'POST', body: '{}' }).catch(() => {}); } catch { /* ignore */ } };
  beat();                                 // at once, so opening the environment re-opens a lapsed window before any Start
  hbTimer = setInterval(beat, 300000);   // then every 5 minutes; the window is 15
}

// The work clock: a live ticking elapsed time while a session runs. Start is the clock, not the access gate; access is the
// door (taking the case). It stops itself when the element is gone (a repaint without a running session).
let clockTimer = null;
function startClock() {
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  const tick = () => {
    const el = document.getElementById('laClock');
    if (!el) { if (clockTimer) { clearInterval(clockTimer); clockTimer = null; } return; }
    const since = Date.parse(el.dataset.since || '');
    const s = Number.isFinite(since) ? Math.max(0, Math.floor((Date.now() - since) / 1000)) : 0;
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    el.textContent = (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(sec).padStart(2, '0')}`;
  };
  if (!document.getElementById('laClock')) return;
  tick();
  clockTimer = setInterval(tick, 1000);
}

/** The viewer is looking at their OWN environment (no team override), so the balance is theirs to manage. */
function isEnvOwnerView() { return !teamId(); }

/* ---------- the customer's own request ---------- */

function requestCard() {
  const e = D.escapeHtml;
  const m = la.mine;
  const status = m && m.status ? String(m.status) : 'NONE';
  const taken = status === 'TAKEN';
  const open = status === 'OPEN';
  const body = `
    ${status === 'NONE' || status === 'CLOSED' ? `
      <p class="acct-card-note">Need a hand building or fixing your environment? Ask a live agent to come in and work on it with you. Your first contact is free.</p>
      <div class="la-req-row">
        <input class="acct-input" id="laNote" maxlength="500" placeholder="What do you need help with? (optional)" value="${e(la.note || '')}" />
        ${leadBtn({ la: 'request' }, 'message', 'Request agent support', la.busy === 'request' ? 'disabled' : '', 'btn-primary')}
      </div>` : ''}
    ${open ? `
      <p class="la-status"><span class="la-dot is-open"></span> Your request is in. The owner and the agent roster can see it; someone will pick it up.</p>
      ${m.note ? `<p class="acct-card-note">"${e(m.note)}"</p>` : ''}
      <div class="ev-dom-actions">${leadBtn({ la: 'withdraw' }, 'x', 'Withdraw request')}</div>` : ''}
    ${taken ? `
      <div class="la-helper">
        <span class="la-helper-av">${avatarHtml({ avatar: m.takenByAvatar, email: m.takenByEmail }, 44)}</span>
        <div>
          <p class="la-status"><span class="la-dot is-live"></span> ${e(m.takenByEmail || 'An agent')} is helping with your environment.</p>
          <p class="acct-card-note">End their access any time with Mark it done below. What they do shows in the ledger.</p>
        </div>
      </div>
      <div class="ev-dom-actions">${leadBtn({ la: 'withdraw' }, 'check', 'Mark it done')}</div>` : ''}`;
  return card({ key: 'request', icon: 'message', title: 'Agent support', summary: open ? 'requested' : taken ? 'an agent is helping' : 'ready', body });
}

/* ---------- the customer accepts an agent's proposed rate ---------- */

function proposalsCard() {
  const e = D.escapeHtml;
  const rates = Array.isArray(la.support?.agentRates) ? la.support.agentRates : [];
  const pending = rates.filter(r => !r.waived && !r.accepted && cents(r.rateCents) > 0);
  if (!pending.length) return '';
  const rows = pending.map(r => `
    <div class="la-qrow">
      <div class="la-qrow-main">
        <span class="la-dot is-open"></span>
        <div>
          <p class="la-qrow-t">${e(r.agentEmail || 'An agent')}</p>
          <p class="acct-card-note">Proposes ${rateWord(r.rateCents)}. Nothing is charged until you accept, and your first contact is free.</p>
        </div>
      </div>
      <div class="la-qrow-act">${leadBtn({ la: 'accept-rate' }, 'check', 'Accept this rate', `data-agent="${e(r.agentUserId)}"`, 'btn-primary')}</div>
    </div>`).join('');
  return card({ key: 'proposals', icon: 'dollar', title: 'A rate to accept', summary: `${pending.length} proposed`, body: `<p class="acct-card-note">An agent set a rate for helping you. You are never charged a rate you did not accept; if they change it, billing stops until you accept the new one.</p>${rows}` });
}

/* ---------- the balance ---------- */

function balanceCard() {
  const e = D.escapeHtml;
  const s = la.support || {};
  const bal = cents(s.balanceCents);
  const entries = Array.isArray(s.entries) ? s.entries : [];
  const loaded = entries.filter(x => x.kind === 'topup').reduce((a, x) => a + cents(x.amountCents), 0);
  const spent = Math.max(0, loaded - bal);
  const pct = loaded > 0 ? (bal / loaded) * 100 : 0;
  const throttle = cents(s.throttleCents);
  const body = `
    <div class="la-bal">
      ${ringHtml(pct, bal > 0 && spent === 0)}
      <div class="la-bal-main">
        <p class="la-bal-fig">${money(bal)} <span class="la-bal-sub">available</span></p>
        <p class="acct-card-note">${loaded > 0 ? `${money(spent)} of ${money(loaded)} used.` : 'No funds added yet. Your first contact is free; add a balance when you want paid help beyond that.'}</p>
      </div>
    </div>
    <p class="acct-card-note">An agent's time draws from this balance at their rate. It can never go below zero, so you are never surprised by a bill. The owner is ${rateWord(15000)}, an agent is ${rateWord(7500)}. Whoever takes your request shows you their rate before any billable time.</p>
    <div class="la-throttle">
      <label class="acct-label" for="laThrottle">Spend cap (optional)</label>
      <div class="la-req-row">
        <input class="acct-input" id="laThrottle" inputmode="numeric" placeholder="No cap" value="${throttle ? (throttle / 100).toFixed(2) : ''}" />
        ${iconBtn({ la: 'throttle' }, 'sliders', 'Set the spend cap', '', '')}
      </div>
      <p class="acct-card-note">The most you want drawn toward agents. Leave blank for no cap beyond the balance itself.</p>
    </div>
    <div class="ev-dom-actions act-row">${leadBtn({ la: 'topup' }, 'plus', 'Add to balance', '', 'btn-primary')}</div>`;
  return card({ key: 'balance', icon: 'dollar', title: 'Your support balance', summary: money(bal), body });
}

/* ---------- the ledger ---------- */

// The ledger is the panel's list (agentCases.js ledgerHtml): All, Agent time or Top-ups with their counts, List or Cards.
// It runs its own controls (listControls.js) and is redrawn in its own host from the lines this section already read.
function ledgerCard() {
  const entries = Array.isArray(la.support?.entries) ? la.support.entries : [];
  const body = listHost(LEDGER_LIST, () => ledgerHtml({ entries, formatDate: when }));
  return card({ key: 'ledger', icon: 'list', title: 'Ledger', summary: `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`, body });
}

/* ---------- what agents did (PO-0124) ---------- */
// Cameron, 2026-12-11: "a clean, human readable audit trail" of everything an agent does here, with its cost. Clocked
// sessions grouped with their minutes and charge (the charge shared across the session's lines), free agent service by
// day, or the same lines as one timeline in order. From GET v1/environment/agent-activity (auth/agentActivity.js).
// Every value from the answer is escaped.
function activityLineHtml(l, cost) {
  const esc = (s) => D.escapeHtml(String(s ?? ''));
  const n = Math.max(1, Number(l.count) || 1);
  const at = n > 1 && l.lastAt && l.lastAt !== l.at ? `${when(l.at)} to ${when(l.lastAt)}` : when(l.at);
  return `<li class="la-act-line"><span class="la-act-when">${esc(at)}</span> · <span class="la-act-what">${esc(l.label || 'A change')}${l.target ? ` · ${esc(l.target)}` : ''}${n > 1 ? ` (${n} times)` : ''}</span>${cost ? ` · <span class="la-act-cost">${esc(cost)}</span>` : ''}</li>`;
}
function activityCard() {
  const esc = (s) => D.escapeHtml(String(s ?? ''));
  const a = la.activity;
  if (!a) return card({ key: 'activity', icon: 'list', title: 'What your agents did', summary: '', body: '<p class="acct-card-note">The record of agent work could not be read just now.</p>' });
  const tot = a.totals || {};
  const lines = Number(tot.lines) || 0;
  if (!lines) return card({ key: 'activity', icon: 'list', title: 'What your agents did', summary: 'Nothing yet', body: '<p class="acct-card-note">No agent work is recorded here yet. Each change an agent makes here shows in this list, with what it cost.</p>' });
  const view = la.activityView === 'timeline' ? 'timeline' : 'sessions';
  const tabs = `<div class="acct-actions-row" role="tablist">${['sessions', 'timeline'].map((v) => `<button class="btn btn-sm ${view === v ? 'is-on' : ''}" type="button" role="tab" aria-selected="${view === v}" data-la-action="activity-view" data-value="${v}">${v === 'sessions' ? 'By session' : 'Timeline'}</button>`).join('')}</div>`;
  const sums = `<p class="acct-card-note">${lines} ${lines === 1 ? 'line' : 'lines'}: ${esc(money(tot.chargedCents))} charged across ${Number(tot.chargedLines) || 0}, ${Number(tot.freeLines) || 0} free.</p>`;
  let body;
  if (view === 'timeline') {
    body = `<ul class="la-act-lines">${(a.timeline || []).map((l) => activityLineHtml(l, l.running ? 'clock running' : l.charged ? `about ${money(l.shareCents)}` : 'free')).join('')}</ul>`;
  } else {
    const sessions = (a.sessions || []).map((s) => {
      const who = s.agentEmail || 'An agent';
      const span = s.running ? `since ${when(s.startedAt)}, clock running` : `${when(s.startedAt)} to ${when(s.endedAt)}, ${Number(s.minutes) || 0} min`;
      const cost = s.running ? 'not charged yet' : s.charged ? `${money(s.chargedCents)}, about ${money(s.shareCents)} a line` : 'free';
      return `<section class="la-act-group"><h4 class="la-act-head">${esc(who)} · ${esc(span)} · ${esc(cost)}</h4><ul class="la-act-lines">${(s.lines || []).map((l) => activityLineHtml(l, '')).join('')}</ul></section>`;
    }).join('');
    const free = (a.free || []).map((d) => `<section class="la-act-group"><h4 class="la-act-head">Free agent service · ${esc(d.day)}</h4><ul class="la-act-lines">${(d.lines || []).map((l) => activityLineHtml(l, '')).join('')}</ul></section>`).join('');
    body = sessions + free;
  }
  return card({ key: 'activity', icon: 'list', title: 'What your agents did', summary: `${lines} ${lines === 1 ? 'line' : 'lines'}`, body: tabs + sums + body });
}

/* ---------- the owner's roster of agents (admin) ---------- */

function agentsCard() {
  const list = Array.isArray(la.agents) ? la.agents : [];
  const body = `
    <p class="acct-card-note">The people you have put on the agent roster, the cases each holds now, and what each has earned. The badge is yours to grant or remove; an agent keeps no seat.</p>
    ${rosterHtml({ agents: list, queue: la.reqs?.queue, view: listView('agent-roster') })}`;
  return card({ key: 'roster', icon: 'users', title: 'Your agents', summary: `${list.length} on roster`, body });
}

/* ---------- what is going on: the cases agents hold, and the requests waiting (agentCases.js draws them) ---------- */

// ACTIVE (2026-12-07, Cameron: the desk had "the most limited visibility of what is going on"). Every case an agent
// holds, who holds it and for how long, drawn from the queue read the desk already makes; History is the closed cases,
// read once when the person asks for them. The section starts open: it is what the desk is for.
function activeCard() {
  const owner = isPlatformOwner();
  const body = `
    <p class="acct-card-note">${owner ? 'Every case an agent holds across the platform: who has it, and for how long. History keeps the closed cases.' : 'Cases agents are working on now. Yours opens its environment. Closed cases are under History.'}</p>
    ${activeCasesHtml({ queue: la.reqs?.queue, closed: la.closed, closedError: la.closedErr, filter: la.caseFilter, view: listView('agent-active'), me: myId(), formatDate: when, historyShown: la.historyShown })}`;
  return card({ key: 'active', icon: 'activity', title: 'Active', summary: casesSummary(la.reqs?.queue).active, body, startOpen: true });
}

function queueCard() {
  const owner = isPlatformOwner();
  const waiting = caseGroups(la.reqs?.queue).open.length;
  const body = `
    <p class="acct-card-note">${owner ? 'Every request for a live hand across the platform, the longest wait first. Take one to join that environment as an agent, then switch to it to work.' : 'The longest wait first. Take one to join that environment, then switch to it at the top of the panel to work.'}</p>
    ${openCasesHtml({ queue: la.reqs?.queue, view: listView('agent-requests'), busy: la.busy, owner, me: myId(), formatDate: when })}`;
  // a request that waits on an agent shows itself; with nothing waiting the section stays a folded line that says so
  return card({ key: 'queue', icon: 'bell', title: owner ? 'Requests across the platform' : 'Open cases', summary: casesSummary(la.reqs?.queue).open, body, startOpen: waiting > 0 });
}

/** The closed cases, read once when History or All is chosen (one read on a click; nothing on arrival, nothing on a timer). */
async function loadClosed() {
  if (la.closedBusy) return;
  la.closedBusy = true; la.closedErr = '';
  try {
    const r = await D.apiFetch(`${base()}/support/requests?status=CLOSED`);
    la.closed = Array.isArray(r?.queue) ? r.queue : [];
  } catch (e) {
    la.closed = null; la.closedErr = D.friendlyError ? D.friendlyError(e, 'Could not read the closed cases.') : 'Could not read the closed cases.';
  } finally { la.closedBusy = false; }
  paint();
}

/* ---------- the agent's own work on a customer's environment ---------- */

function myWorkCard() {
  const e = D.escapeHtml;
  const me = la.support.me || {};
  const p = me.pricing || {};
  const active = la.support.active;
  const working = active && String(active.agentUserId) === String(myId());
  const eff = effRate(me.baseRateCents, p);
  const fee = me.isOwner ? 100 : Number(me.feePercent || 20);
  const keepPerHr = me.isOwner ? 0 : Math.round(eff * (100 - fee) / 100);
  const earn = me.earnings || {};
  const envName = currentEnvName();
  const accRate = cents(p.acceptedRateCents);
  const consent = p.waived
    ? '<p class="acct-card-note la-ok">Waived: you work this customer for free, so no acceptance is needed.</p>'
    : p.accepted
      ? `<p class="acct-card-note la-ok">The customer accepted ${rateWord(accRate)}. You can run billable sessions.</p>`
      : `<p class="acct-card-note la-warn">Your rate of ${rateWord(cents(p.rateCents) || eff || me.baseRateCents)} is proposed. The customer must accept it before you can bill. You can still do the free first contact, or waive your fee.</p>`;
  const body = `
    <p class="acct-card-note">You are an agent on ${envName ? `<strong>${e(envName)}</strong>` : 'this environment'}. Your rate here is ${rateWord(me.baseRateCents)}${p.waived ? ', currently waived (free)' : p.discountPercent ? `, with ${p.discountPercent}% off (${rateWord(eff)})` : ''}.</p>
    ${consent}
    ${me.isOwner ? '' : `<p class="acct-card-note">You keep ${100 - fee}% of what you charge here; the platform's fee is ${fee}%. At ${rateWord(eff)} that is ${rateWord(keepPerHr)} to you. ${explain('How you get paid', 'agent-pay')}</p>`}
    ${!me.isOwner && earn.earnedCents !== undefined ? `<p class="acct-card-note">Across your customers: earned ${money(earn.earnedCents)}, owed to you ${money(earn.owedCents)}.</p>` : ''}
    <div class="la-session">
      ${working
        ? `<p class="la-status"><span class="la-dot is-live"></span> On the clock , <span id="laClock" class="la-clock" data-since="${e(active.startedAt)}">0:00</span>.</p>${leadBtn({ la: 'session-stop' }, 'stop', 'Stop and log time', la.busy === 'session' ? 'disabled' : '', 'btn-primary')}`
        : leadBtn({ la: 'session-start' }, 'play', 'Start working', la.busy === 'session' ? 'disabled' : '', 'btn-primary')}
    </div>
    <div class="la-price">
      <p class="su-kicker">Your price for this customer</p>
      <div class="la-price-grid">
        <label class="acct-label">Discount %<input class="acct-input" id="laDiscount" inputmode="numeric" value="${Number(p.discountPercent) || ''}" placeholder="0" ${p.waived ? 'disabled' : ''} /></label>
        <label class="acct-label">Free minutes<input class="acct-input" id="laFree" inputmode="numeric" value="${Number(p.freeMinutes) || ''}" placeholder="0" /></label>
        <label class="acct-check"><input type="checkbox" id="laWaive" ${p.waived ? 'checked' : ''} /> Waive my fee (free)</label>
      </div>
      <div class="ev-dom-actions">${leadBtn({ la: 'pricing' }, 'check', 'Save my price', la.busy === 'pricing' ? 'disabled' : '', '')}</div>
      <p class="acct-card-note">A discount is up to 50%. To work free, waive the fee. The customer sees your rate before any billable time.</p>
    </div>`;
  return card({ key: 'mywork', icon: 'tool', title: envName ? `Your work on ${envName}` : 'Your work here', summary: working ? 'working' : 'ready', body });
}
function myId() { try { return String(D.cachedPing?.()?.user?.userId || ''); } catch { return ''; } }
function isPlatformOwner() { try { return D.cachedPing?.()?.user?.isOwner === true; } catch { return false; } }
/** The customer environment the agent is currently working in (the picked team), named from the queue, never a bare id. */
function currentEnvName() {
  const id = teamId();
  if (!id) return '';
  const q = Array.isArray(la.reqs?.queue) ? la.reqs.queue : [];
  const hit = q.find(x => String(x.environmentId) === String(id));
  return (hit && (hit.environmentName || hit.requesterEmail)) || id;
}
function effRate(base, p) { return p.waived ? 0 : Math.round((Number(base) || 0) * (100 - (Number(p.discountPercent) || 0)) / 100); }

/* ---------- actions ---------- */

export function bindLiveAgentsActions(deps) {
  if (bindLiveAgentsActions._bound) return;
  bindLiveAgentsActions._bound = true;
  D = D || deps;
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-la-action]');
    if (!btn) return;
    const a = btn.dataset.laAction;
    const env = btn.dataset.env || '';
    e.preventDefault();
    try {
      if (a === 'request') return void await doRequest();
      // Closing the door is guarded: the first press arms it with a clear warning and a timer, the second confirms.
      if (a === 'withdraw') { if (!armed(btn, 'End this support request?', { keep: 'Keep it open', ms: 6000 })) return; return void await doClose(); }
      if (a === 'take') return void await doTake(env, btn);
      if (a === 'revoke-agent') { if (!armed(btn, 'Remove the agent badge from this person?', { keep: 'Keep it', ms: 6000 })) return; return void await doRevokeAgent(btn.dataset.user || '', btn.dataset.email || ''); }
      if (a === 'accept-rate') return void await doAcceptRate(btn.dataset.agent || '');
      if (a === 'open-env') return void openEnv(env);
      if (a === 'activity-view') { la.activityView = btn.dataset.value === 'timeline' ? 'timeline' : 'sessions'; return void paint(); }
      if (a === 'case-filter' || a === 'history-more' || /^(active|requests|roster)-view$/.test(a)) return void listControl(a, btn.dataset.value || '');
      if (a === 'throttle') return void await doThrottle();
      if (a === 'topup') return void await doTopup();
      if (a === 'session-start') return void await doSession('start');
      if (a === 'session-stop') return void await doSession('stop');
      if (a === 'pricing') return void await doPricing();
    } catch (err) { setErr(D.friendlyError ? D.friendlyError(err) : 'That did not work.'); }
  });
}

/** The Active, Requests and roster lists' own controls: the filter, List or Cards, and more of the history. They change what is drawn, never a record. */
function listControl(action, value) {
  if (action === 'history-more') la.historyShown += HISTORY_STEP;
  else if (action === 'case-filter') {
    la.caseFilter = ['history', 'all'].includes(value) ? value : 'active';
    measureAgain('agent-active');   // History has other columns than Active: its table may fit where the other did not
    if (la.caseFilter !== 'active' && la.closed === null) void loadClosed();
  } else rememberListView(`agent-${action.replace(/-view$/, '')}`, value);
  paint();
}

function setErr(m) { const el = document.getElementById('laError'); if (el) { el.textContent = m || ''; el.hidden = !m; } }
function val(id) { const el = document.getElementById(id); return el ? el.value : ''; }
function checked(id) { const el = document.getElementById(id); return !!(el && el.checked); }

async function doRequest() {
  la.note = val('laNote'); la.busy = 'request'; paint();
  try { await D.apiFetch(`${base()}/support/requests`, { method: 'POST', body: JSON.stringify({ note: la.note }) }); la.note = ''; }
  finally { la.busy = ''; }
  await load();
}
async function doClose() {
  const envId = la.mine?.environmentId || teamId() || '';
  await D.apiFetch(`${base()}/support/requests/${encodeURIComponent(envId)}/close`, { method: 'POST', body: '{}' });
  await load();
}
async function doTake(env, btn) {
  la.busy = 'take:' + env; paint();
  try { await D.apiFetch(`${base()}/support/requests/${encodeURIComponent(env)}/take`, { method: 'POST', body: '{}' }); }
  finally { la.busy = ''; }
  await load();
}
async function doRevokeAgent(userId, email) {
  if (!userId || typeof D.grantAgent !== 'function') return;
  await D.grantAgent(userId, email, false);
  await load();
}
async function doAcceptRate(agentId) {
  if (!agentId) return;
  await D.apiFetch(tq('/environment/agent-support/pricing/accept'), { method: 'POST', body: JSON.stringify({ agentUserId: agentId }) });
  await load();
}
async function doThrottle() {
  const raw = String(val('laThrottle') || '').trim();
  const dollars = raw === '' ? 0 : Number(raw);
  if (!Number.isFinite(dollars) || dollars < 0) return setErr('Enter a dollar amount, or leave blank for no cap.');
  await D.apiFetch(tq('/environment/agent-support/throttle'), { method: 'POST', body: JSON.stringify({ throttleCents: Math.round(dollars * 100) }) });
  await load();
}
async function doSession(action) {
  la.busy = 'session'; paint();
  try { await D.apiFetch(tq('/environment/agent-support/session'), { method: 'POST', body: JSON.stringify({ action }) }); }
  finally { la.busy = ''; }
  await load();
}
async function doPricing() {
  const body = { waived: checked('laWaive') };
  const d = String(val('laDiscount') || '').trim(); if (d !== '') body.discountPercent = Number(d);
  const f = String(val('laFree') || '').trim(); if (f !== '') body.freeMinutes = Number(f);
  la.busy = 'pricing'; paint();
  try { await D.apiFetch(tq('/environment/agent-support/pricing'), { method: 'POST', body: JSON.stringify(body) }); }
  finally { la.busy = ''; }
  await load();
}
/** Enter the customer's environment through the AGENT PORTAL: a deliberate, scoped mode, not a team switch in your account. */
function openEnv(env) {
  if (!env) return;
  const q = Array.isArray(la.reqs?.queue) ? la.reqs.queue : [];
  const name = q.find(x => String(x.environmentId) === String(env))?.environmentName || env;
  if (typeof D.enterAgentEnv === 'function') { D.enterAgentEnv(env, name); return; }
  // fallback for an older shell: set the pick and open the desk
  try { sessionStorage.setItem(TEAM_KEY, env); } catch { /* the pick is not remembered; the view still changes */ }
  try { document.querySelector(`[data-acct-section="${la.mode === 'desk' ? 'agentdesk' : 'liveagents'}"]`)?.click(); } catch { /* ignore */ }
  load();
}
/** Add to balance: a one-time Stripe charge on the owner's card (the site's Payment Element, as the domain order uses).
 *  POST .../topup opens the PaymentIntent; Stripe's webhook credits the balance a moment after it confirms. */
async function doTopup() {
  let stripe = null, elements = null, amountCents = 0;
  const m = openModal('laTopup', `
    <div class="acct-modal"><div class="acct-modal-card la-topup">
      <h3>Add to your support balance</h3>
      <p class="acct-card-note">A one-time charge to your card. Only an agent's logged time draws from it, and it can never go below zero. $5 to $5,000.</p>
      <p class="acct-error" id="laTopupErr" hidden></p>
      <div id="laTopupStep1">
        <label class="acct-label" for="laTopupAmt">Amount (USD)</label>
        <div class="la-req-row">
          <input class="acct-input" id="laTopupAmt" inputmode="decimal" placeholder="50.00" />
          <button class="btn btn-sm btn-primary" type="button" data-topup="continue">Continue</button>
        </div>
      </div>
      <div id="laTopupStep2" hidden>
        <div id="laTopupPayEl"></div>
        <div class="ev-dom-actions act-row">
          <button class="btn btn-sm" type="button" data-close>Cancel</button>
          <button class="btn btn-sm btn-primary" type="button" data-topup="pay">Pay</button>
        </div>
      </div>
    </div></div>`, { onClick: async (ev) => {
      if (ev.target.closest('[data-close]')) return void m.close();
      const b = ev.target.closest('[data-topup]'); if (!b) return;
      const err = (t) => { const el = m.host.querySelector('#laTopupErr'); if (el) { el.textContent = t || ''; el.hidden = !t; } };
      if (b.dataset.topup === 'continue') {
        const dollars = Number(String(m.host.querySelector('#laTopupAmt')?.value || '').replace(/[$,\s]/g, ''));
        if (!Number.isFinite(dollars) || dollars < 5 || dollars > 5000) return err('Enter an amount from $5 to $5,000.');
        amountCents = Math.round(dollars * 100);
        b.disabled = true; err('');
        try {
          const data = await D.apiFetch(tq('/environment/agent-support/topup'), { method: 'POST', body: JSON.stringify({ amountCents }) });
          await ensureStripeJs().catch(() => null);
          stripe = window.Stripe?.(window.STRIPE_PUBLISHABLE_KEY);
          if (!stripe) throw new Error('Stripe is not available right now.');
          elements = stripe.elements({ clientSecret: data.clientSecret, appearance: stripeAppearance() });
          elements.create('payment').mount(m.host.querySelector('#laTopupPayEl'));
          m.host.querySelector('#laTopupStep1').hidden = true;
          const s2 = m.host.querySelector('#laTopupStep2'); s2.hidden = false;
          const pay = s2.querySelector('[data-topup="pay"]'); if (pay) pay.textContent = `Pay ${money(amountCents)}`;
        } catch (ex) { b.disabled = false; err(D.friendlyError ? D.friendlyError(ex) : 'Could not start the top-up.'); }
        return;
      }
      if (b.dataset.topup === 'pay') {
        if (!stripe || !elements) return;
        b.disabled = true; err('');
        try {
          const { error, paymentIntent } = await stripe.confirmPayment({
            elements, confirmParams: { return_url: `${location.origin}${location.pathname}#account?section=liveagents` }, redirect: 'if_required'
          });
          // the site's own sentence for what Stripe answered, never Stripe's own text
          if (error) throw Object.assign(new Error(cardErrorWords(error, { doing: 'pay' })), { plain: true });
          if (paymentIntent && !['succeeded', 'processing'].includes(paymentIntent.status)) throw Object.assign(new Error('The payment did not go through. Try again, or use another card.'), { plain: true });
          m.close();
          // Stripe's webhook credits the balance a moment after it confirms: read again until it lands
          const before = cents(la.support?.balanceCents);
          for (let i = 0; i < 5; i++) { await new Promise(r => setTimeout(r, 1500)); await load(); if (cents(la.support?.balanceCents) > before) break; }
        } catch (ex) { b.disabled = false; err(ex?.plain ? ex.message : cardErrorWords(ex, { doing: 'pay' })); }
      }
    } });
}
