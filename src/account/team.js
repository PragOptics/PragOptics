// src/account/team.js
//
// The Team section of the account panel, and the operator's Tenants desk.
//
// Everything here talks to the tenant spine (v1/tenant/*): one login, many
// memberships. Team is membership metadata, and it renders on the public site
// by design; tenant DATA never does. The panel's shared helpers (the fetch
// that carries the session token and tears the session down on revocation,
// the error wording, escaping) arrive through `deps` from account.js, so this
// module carries no second copy of any of them.
//
// Every call names the team it means: `tenant=` on GETs and `tenant` in POST
// bodies when the person is looking at a team other than their own. The
// server decides what they may do; the controls here only hide what the
// server would refuse anyway.

import { PRAG_API_BASE } from '../runtime/config.js';
import { notifyLine, notifyCell } from './notifyWords.js';   // PO-0121: an environment's notices from PragOptics (Notify)
import { tierName, tierBadge } from '../components/tierCopy.js';
import { explainLink } from '../components/explainer.js';
import { cardHtml, iconBtn, leadBtn, ico, armed, busy, hold, stateLead, copyButton, initCards } from './cards.js';
import { accountSelection } from '../runtime/accountContext.js';
import { recordListHtml, listView } from './recordList.js';   // the Tenants desk and the team's two lists are drawn with the panel's shared list (2026-12-07; 2026-12-24)
import { watchList, keepSideways, keepKeyboard, keepTyped, showAsked, showSaid, sameControl, litWhileOpen, focusFirst } from './listControls.js';
import { putHtml } from './longList.js';   // a team of thousands: a press puts back only the rows that changed
import { MEMBERS_LIST, INVITES_LIST, membersListHtml, membersShown, memberStanding, invitesListHtml, invitesShown, inviteStanding } from './customerLists.js';
import { tenantBandwidthCell, tenantBandwidthLine, bandwidthResetButton, bandwidthResetDone } from './platformLists.js';   // the Tenants desk's bandwidth and its reset (2026-12-07)

const TENANT_URL = `${PRAG_API_BASE}/tenant`;
const SCOPES_URL = `${TENANT_URL}/scopes`;
const ADMIN_TENANTS_URL = `${PRAG_API_BASE}/admin/tenants`;
const PROVISION_URL = `${PRAG_API_BASE}/environment/provision`;
const REAL_ORDERS_URL = `${PRAG_API_BASE}/admin/real-orders`;
const TEAM_KEY = 'pragoptics_team_id';

const ROLE_HELP = {
  owner: 'Pays for the account. Final say on everything.',
  admin: 'Manages developers and members: invites, roles, seats. No billing.',
  developer: 'Publishes routes, builds and automations. Reads logs.',
  member: 'A seat: signs in and uses the apps and APIs.',
  viewer: 'Read only. No seat.'
};
const ROLE_RANK = { owner: 5, admin: 4, developer: 3, member: 2, viewer: 1, guest: 0 };

/* THE TEAM'S HISTORY IN WORDS (2026-09-23). The trail holds the team's own changes and, since Part 1, licensing, the
 * requests people send the owner, and the operator's work on the team's stuck items. Every action the backend writes
 * has its words here; an unknown one is spelled out rather than shown as its code. The platform's own entries and
 * the operator's name PragOptics, never an operator's address, and nothing here repeats a provider's own text. */
const ACTION_LABEL = {
  'invite.create': 'Invited', 'invite.accept': 'Joined', 'invite.revoke': 'Invite withdrawn',
  'member.patch': 'Changed', 'member.remove': 'Removed', 'member.leave': 'Left', 'tenant.rename': 'Renamed',
  'team.scopes.set': 'Changed what roles can do', 'agent.scopes.set': 'Changed what the agent can do', 'data.table.rename': 'Renamed a table',
  'requests.create': 'Asked the owner',
  'licensing.account.open': 'Opened the licensing account',
  'licensing.account.rename': 'Renamed the licensing account',
  'licensing.microsoft.set': 'Saved the Microsoft details',
  'licensing.tenant.found': 'Microsoft tenant found',
  'licensing.order': 'Ordered a license',
  'licensing.order.unanswered': 'License ordered, no answer yet',
  'licensing.order.refused': 'License order refused',
  'licensing.order.landed': 'License order confirmed',
  'licensing.marked.refused': 'License order marked refused',
  'licensing.attach': 'License confirmed',
  'licensing.enroll': 'Ordered the included mailboxes',
  'licensing.enroll.unanswered': 'Included mailboxes ordered, no answer yet',
  'licensing.enroll.refused': 'Included mailboxes refused',
  'licensing.mailbox.give': 'Gave a mailbox',
  'licensing.mailbox.release': 'Took back a mailbox',
  'licensing.license.assign': 'Assigned a license',
  'licensing.license.unassign': 'Took back a license',
  'licensing.license.sku': 'Learned whether a license has its own mailbox',
  'licensing.license.mailbox': 'Moved mailboxes for a license',
  'licensing.order.checked': 'A license order was checked with Microsoft',
  'licensing.included.quantity': 'Changed the included mailboxes',
  'licensing.quantity': 'Changed license seats',
  'licensing.quantity.refused': 'Seat change refused',
  'licensing.quantity.sent': 'Seat change sent to Microsoft',
  'licensing.quantity.applied': 'Seat change in effect',
  'licensing.quantity.moved': 'Fewer license seats moved to the next renewal',
  'licensing.raise.credited': 'Added license seats kept as a credit',
  'licensing.bill.lowered': 'Bill brought down to the license seats held',
  'licensing.bill.removed': 'License taken off the bill',
  'licensing.cancel': 'Set a license to end',
  'licensing.cancel.sent': 'License ending sent to Microsoft',
  'licensing.cancel.by-hand': 'License ending confirmed at Microsoft',
  'licensing.keep': 'Kept a license that was ending',
  'licensing.cancelled.provider': 'License cancelled',
  'licensing.ended.unpaid': 'Licenses ended: a payment failed',
  'licensing.ended.closed': 'Licenses ended with the account',
  'licensing.close.charged': 'Final bill charged for license commitments',
  'licensing.close.charge.failed': 'Final bill for license commitments not charged',
  'licensing.close.credited': 'Final bill kept as a credit',
  'licensing.tenant.handover': 'Microsoft tenant handed over',
  'licensing.plan.ended': 'Licenses ended with the plan',
  'licensing.plan.resumed': 'Licensing back with the plan',
  'licensing.billing.stop': 'Stopped a license charge',
  // the money plan (2026-09-24): nothing is credited any more (decision 37(9)); what a failed payment leaves owed
  // (decision 21); Microsoft price changes (37(11)); Education and Nonprofit approval (37(7))
  'licensing.raise.not-delivered': 'License seats charged and not added',
  'licensing.close.kept': 'Final bill kept toward closing',
  'licensing.close.charge.refused': 'Final bill not charged: the amount or the address changed',
  'licensing.refund': 'Refunded to the card',
  'licensing.reorder': 'Ordered again on the money already paid',
  'licensing.reorder.seats': 'License seats sent again on the money already paid',
  'licensing.debt.charged': 'Charged the rest of a license term',
  'licensing.debt.owed': 'The rest of a license term is owed',
  'licensing.debt.paid': 'Paid what was owed for a license',
  'licensing.debt.pay': 'Paid what was owed for licenses',
  'licensing.gap.billed': 'Dropped license seats billed for the days until Microsoft took the change',
  'licensing.quantity.amount-differs': 'A license seat charge differed from its quote',
  'licensing.invoice.not-finalized': 'A license charge waits for the billing address',
  'licensing.price.pending': 'Microsoft changed a license price',
  'licensing.price.withdrawn': 'A license price change was withdrawn',
  'licensing.price.moved': 'A license moved to its new price',
  'licensing.qualification.ask': 'Asked for Microsoft approval',
  'licensing.qualification.answer': 'Microsoft answered the approval',
  'domain.add': 'Added a domain', 'domain.verify': 'Verified a domain', 'domain.remove': 'Removed a domain',
  'domain.renewal': 'Changed a domain renewal', 'domain.bind': 'Connected a domain to the software', 'domain.unbind': 'Disconnected a domain', 'domain.attach': 'Attached a domain', 'domain.move-out': 'Unlocked a domain for transfer',
  'domain.link': 'Linked a domain', 'domain.unlink': 'Unlinked a domain', 'domain.register.retry': 'Tried a domain registration again',
  'connection.add': 'Added a connection', 'connection.remove': 'Removed a connection', 'connection.test': 'Tested a connection',
  'connection.authorize': 'Connection authorized', 'connection.webhook': 'Connection event',
  'environment.export': 'Exported the environment',
  'apikey.create': 'Made an API key', 'apikey.revoke': 'Revoked an API key', 'ai.budget': 'Changed the AI budget',
  'project.remove': 'Removed a project', 'site.import': 'Imported a site', 'site.publish': 'Published a site', 'site.remove': 'Took a site down',
  'supplier.sync': 'Synced supplier products', 'build.publish': 'Published a build', 'build.remove': 'Removed a build', 'build.done': 'A build finished'
};
// What a request to the owner was for (requests.create, requests.decide).
const REQUEST_KIND = { 'license.add': 'a new license', 'license.seats': 'a change of license seats', 'license.end': 'ending a license', 'mailbox.request': 'a mailbox' };
// What the operator worked on (needs-attention.<action>), in the customer's words.
const ATTENTION_KIND = {
  'order.stuck-paid': 'a paid license order', 'order.delayed': 'a license order', 'order.cancelled': 'a cancelled license order',
  'company.inactive': 'your licensing account', 'tenant.not-created': 'your Microsoft tenant', 'subscription.orphan': 'a license bill',
  'sweep.refused': 'a license change', 'plan.ended': 'licensing after the plan ended', 'pause.failed': 'pausing your environment',
  'license.mail-unknown': 'which license carries a mailbox',
  'order.refused': 'a license order', 'billing.failed': 'a license bill', 'sweep.failed': 'a license', 'kiosk.unlisted': 'the included mailboxes',
  'decrease.moved': 'fewer license seats', 'close.credit-failed': 'your final bill', 'tenant.handover': 'your Microsoft tenant',
  'microsoft.approval': 'your Microsoft 365 approval'
};
// Who acted, when it was not a person: the platform itself, or a connected service answering.
const ACTOR_NAME = { system: 'PragOptics', stripe: 'Stripe', shippo: 'Shippo', shopify: 'Shopify', twilio: 'Twilio', microsoft: 'Microsoft' };
// A provider's answer is written as connection.authorize whatever it was (Twilio, Shippo, Shopify, Microsoft 365): the
// entry's outcome picks the words, so a decline or a sign-in that ran out of time never reads "Connection authorized".
const AUTHORIZE_LABEL = {
  authorized: 'Connection authorized', declined: 'Connection declined', failed: 'Connection did not finish',
  expired: 'Connection not finished in time', 'approval-needed': "Connection waiting for an administrator's approval",
  'signed-in': 'Signed in, connection not finished yet', refused: 'Connection not kept: not the person who pressed Connect',
  approved: 'Approved for the organization'
};

// The roles the owner gives permissions to (2026-09-23). The owner holds every one and is never a row; a viewer holds none.
const SCOPE_ROLES = ['admin', 'developer', 'member'];
const ROLE_PLURAL = { admin: 'Admins', developer: 'Developers', member: 'Members', agent: 'Your agent' };
// Permissions the server's catalog carries that grant nothing yet: none since Pax8 Part 2 (2026-09-27), when "Manage
// domains and mail" gained its controls on the Licensing tab (connect the tenant, add domains, switch mail). A switch
// listed here stays off the card; what the server stores for it is sent back untouched on every save.
const LATER_SCOPES = new Set([]);

// Section state. The remembered team survives a panel re-entry within the tab.
// scopes: what each role can do, as GET v1/tenant/scopes answered: { catalog (the switches shown), all (every id the
// server knows), labels (id -> label, for the history), roles, canEdit }, or null. scopesFor: the team and role it was read for.
// scopesState: '' (not for this reader) | 'loading' | 'ready' | 'error' | 'absent' (the lane has no such route: no card).
// scopesBusy: 'role|scopeId' while that switch's save is out; scopesTarget: the state it is being saved to.
// scopesSaveError: { key, team, text, seen } for a save that failed, kept until the owner has seen it on that team.
// acting: { sel, word, status } while a Team request other than a switch is out (one change at a time).
const tm = {
  teamId: '', view: null, members: [], invites: [], roles: ['admin', 'developer', 'member', 'viewer'], audit: [], lastInvite: null,
  scopes: null, scopesFor: '', scopesState: '', scopesError: '', scopesBusy: '', scopesTarget: false, scopesSaved: '', scopesSaveError: null,
  acting: null,
  // what a press opened, one thing at a time on the tab: { what: 'cap' | 'suspend' | 'remove' | 'viewer' | 'withdraw', id: the
  // person or the invite whose row it stands under, own } or { what: 'rename' | 'leave', id: '' } under the team's name.
  // A change that ends someone's seat asks there first, in words (licensing L5d, 2026-09-24)
  open: null,
  // what the last press did, or why it was refused, said where the person pressed (2026-12-24): { card: 'team' | 'members' |
  // 'invites', id, beside, text, bad }; beside is the row next to it, for a row that is gone by the time the answer comes
  said: null
};
try { tm.teamId = sessionStorage.getItem(TEAM_KEY) || ''; } catch { /* fine */ }

let D = null;   // deps from account.js: apiFetch, escapeHtml, friendlyError, showError, fmtDate, cachedPing, teamPicked

/** Keep the team in view for the tab, and tell the panel (its Licensing entry follows the role on this team). */
function remember() {
  try { tm.teamId ? sessionStorage.setItem(TEAM_KEY, tm.teamId) : sessionStorage.removeItem(TEAM_KEY); } catch { /* fine */ }
  try { D?.teamPicked?.(); } catch { /* the entry catches up on the next read */ }
}
function url(path, extra = {}) {
  const u = new URL(path);
  if (tm.teamId) u.searchParams.set('tenant', tm.teamId);
  for (const [k, v] of Object.entries(extra)) if (v != null && v !== '') u.searchParams.set(k, String(v));
  return u.toString();
}
function body(obj) { return JSON.stringify(tm.teamId ? { tenant: tm.teamId, ...obj } : obj); }
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function num(n) { const v = Number(n); return Number.isFinite(v) ? v.toLocaleString('en-US') : ''; }
function gb(bytes) {
  const v = Number(bytes);
  if (!Number.isFinite(v) || v <= 0) return '';
  const g = v / (1024 ** 3);
  return `${g >= 10 ? Math.round(g) : Math.round(g * 10) / 10} GB`;
}
function gbToBytes(g) { const v = Number(g); return Number.isFinite(v) && v > 0 ? Math.round(v * 1024 ** 3) : ''; }
/**
 * The roles this person may invite into or move someone into (decision 25, 2026-09-24): the owner every one; an admin
 * developer and member only, since making an admin or a viewer is the owner's. The server answers it with the member
 * list (GET v1/tenant/members `assignable`); a lane without it falls back to the same rule.
 */
function assignableFor(role) {
  if (Array.isArray(tm.assignable)) return tm.assignable;
  if (role === 'owner') return ['admin', 'developer', 'member', 'viewer'];
  if (role === 'admin') return ['developer', 'member'];
  return [];
}
/** May a manager with `actor` role act on a member holding `target` role? Mirrors the server's ladder. */
function canActOn(actor, target) {
  if (actor === 'owner') return target !== 'owner';
  if (actor === 'admin') return (ROLE_RANK[target] || 0) < ROLE_RANK.admin;
  return false;
}

/* ================================================================
   TEAM (every signed-in customer)
   ================================================================ */

export async function renderTeam(main, deps) {
  D = deps;
  // The team in view is the tab's pragoptics_team_id as it is now: the studio's door sets it after this module loaded
  // (runtime/bootstrap.js captureAccountReturn), and Environment and Licensing read it on every call. The copy read at
  // load would show the old team here. Storage that refuses keeps the one in memory.
  try { tm.teamId = sessionStorage.getItem(TEAM_KEY) || ''; } catch { /* the one in memory */ }
  tm.scopesSaved = '';
  if (!tm.acting) tm.open = null;
  // an answer that has been on the page goes; one that came while the person was away waits for them
  if (tm.said?.shown) tm.said = null;
  // a failed permission save the owner has already seen goes; one that failed while they were away waits for them
  if (tm.scopesSaveError?.seen) tm.scopesSaveError = null;
  main.innerHTML = `
    <header class="acct-sec-head has-explain"><h2 class="acct-sec-title">Team</h2>${explainLink('team', 'How teams, seats and roles work')}</header>
    <p class="acct-error" id="tmError" hidden></p>
    <p class="tm-status" id="tmStatus" role="status" aria-live="polite" hidden></p>
    <div id="tmBody"><p class="acct-loading">Loading…</p></div>
  `;
  await loadTeam();
}

async function fetchView() {
  try {
    return await D.apiFetch(url(TENANT_URL));
  } catch (ex) {
    // A remembered team this account can no longer open (left, removed):
    // forget it and fall back to the default team.
    if (tm.teamId && (ex?.status === 403 || ex?.status === 404)) { tm.teamId = ''; remember(); return D.apiFetch(url(TENANT_URL)); }
    throw ex;
  }
}

/** The team and role the permissions card was read for: a change to either reads it again. */
function scopesKey(view = tm.view) { return `${view?.tenant?.environmentId || ''}|${view?.membership?.role || ''}`; }

/**
 * Read the team in view and paint it. `keepScopes`: after a change on this tab (a role, a cap, an invite), the
 * permissions already on the card are kept when they were read for the same team and the same role of the reader;
 * nothing a member action does changes them, so they are not read again.
 */
async function loadTeam({ keepScopes = false } = {}) {
  const host = document.getElementById('tmBody');
  if (!host) return;
  D.showError('tmError', '');
  try {
    const view = await fetchView();
    tm.view = view;
    if (!view.tenant) { delete host.dataset.team; host.innerHTML = `${saidOnTop('team')}${emptyHtml(view)}`; applyLocks(); return; }
    // What each role can do: read by a member and above (the route's own floor); a viewer never gets the card.
    const readsScopes = (ROLE_RANK[view.membership?.role] || 0) >= ROLE_RANK.member;
    if (!readsScopes) { tm.scopes = null; tm.scopesFor = ''; tm.scopesState = ''; tm.scopesError = ''; }
    const reuse = keepScopes && tm.scopesState === 'ready' && !!tm.scopes && tm.scopesFor === scopesKey(view);
    // WHAT EACH PERSON IS WORKING ON (item 8, 2026-12-06): every working copy in the work area in view, read by the owner and by
    // whoever holds "See everyone's work in progress"; anyone else is refused at the door and the line stays away
    const workLane = (() => { try { return accountSelection(sessionStorage).workLane === 'sandbox' ? 'sandbox' : 'live'; } catch { return 'live'; } })();
    const [mem, audit, , work] = await Promise.all([
      view.canReadTeam ? D.apiFetch(url(`${TENANT_URL}/members`)) : Promise.resolve(null),
      view.canManage ? D.apiFetch(url(`${TENANT_URL}/audit`, { limit: 20 })).catch(() => null) : Promise.resolve(null),
      readsScopes && !reuse ? fetchScopes() : Promise.resolve(),
      readsScopes ? D.apiFetch(url(`${PRAG_API_BASE}/environment/working`, { all: 1, lane: workLane })).catch(() => null) : Promise.resolve(null)
    ]);
    tm.work = Array.isArray(work?.copies) ? work.copies : null;
    tm.workLane = workLane;
    // A support agent (role 'agent') is a service membership, not a team member: it is managed on the Live Agents page,
    // not here, so it never shows on the Team tab (where its role would render as a misleading, editable "Admin").
    tm.members = (mem?.members || []).filter(m => String(m.role || '').toLowerCase() !== 'agent');
    tm.invites = mem?.invites || [];
    if (Array.isArray(mem?.roles) && mem.roles.length) tm.roles = mem.roles;
    tm.assignable = Array.isArray(mem?.assignable) ? mem.assignable : null;
    tm.audit = audit?.events || [];
    paint();
  } catch (ex) {
    // a read that got no answer leaves a team that is already on the page as it was drawn, and says so
    if (host.dataset.team && !ex?.sessionInvalidated && !(ex?.status >= 400 && ex?.status < 500)) {
      D.showError('tmError', 'The team could not be read again, so what is below may be out of date. Reload the page to see it as it is now.');
      return;
    }
    // refused (left, removed, suspended), or never read: nothing of the team stays on the page
    delete host.dataset.team; host.innerHTML = ''; tm.view = null;
    if (ex?.status === 404 && !ex?.data?.needsTenant) {
      host.innerHTML = `<p class="acct-empty">The team routes are not on this lane yet. Deploy the backend that carries them, then reload.</p>`;
      return;
    }
    // A refusal here is written for the customer on the server ("You are not a member of that team",
    // "Your membership in this team is suspended"), so it is shown as is (2026-09-20, live: the
    // generic 403 sentence hid the reason).
    D.showError('tmError', (ex?.status === 403 && ex?.data?.error) || D.friendlyError(ex, 'Could not load your team.'));
  }
}

function paint() {
  const host = document.getElementById('tmBody');
  if (!host || !tm.view?.tenant) return;
  const v = tm.view, team = v.tenant.environmentId;
  if (tm.said) tm.said.at = saidPlace(tm.said);
  const draw = () => {
    putHtml(host, `
    ${switcherHtml(v)}
    ${summaryHtml(v)}
    ${v.canReadTeam ? membersHtml(v) : viewerNoteHtml()}
    <div id="tmScopes" class="tm-scopes-host">${scopesHtml()}</div>
    ${v.canManage ? inviteHtml(v) : ''}
    ${v.canManage ? activityHtml() : ''}
  `);
    // a change still out (this paint may be a return to the tab while it is) keeps its control turning and the rest waiting
    applyLocks();
  };
  // the same team drawn again: its lists stay where they were scrolled sideways, the keyboard where it was, and what is half
  // typed (an address to invite, a cap, a name) stays typed. Another team starts clean.
  if (host.dataset.team === team) keepSideways(host, () => keepKeyboard(host, () => keepTyped(host, draw)));
  else { host.dataset.team = team; draw(); }
  // the picker names the team that is drawn, also after a pick this account may not open
  const picker = document.getElementById('tmSwitch');
  if (picker) picker.value = tm.teamId || team;
  // an answer is brought into view the first time it is on the page: its row can have moved to another group, and one whose row
  // is not drawn is said at the top of the card
  if (tm.said && !tm.said.shown) {
    tm.said.shown = true;
    showSaid(host.querySelector('[data-said]'));
  }
}

/* ---------- what a press opened, and what it did (2026-12-24) ----------
 * As in Licensing: an icon in a list opens its question or its form on a line under its row, one at a time on the tab, and
 * stays lit while that is open; what the press did, or why it was refused, is said on the same line, not at the top of the
 * page. The team's own name and Leave open under the name the same way. */
function isOpen(what, id = '') { return tm.open?.what === what && tm.open.id === id; }
function openLine(what, id, control) {
  if (isOpen(what, id)) { closeLine(); return; }
  tm.open = { what, id, own: sameControl(control) }; tm.said = null;
  paint();
  const host = document.getElementById('tmBody');
  showAsked(host);
  // the keyboard lands in a form's field, in a question on the answer that changes nothing
  focusFirst(host, ['.is-asking input', '.is-asking [data-team-action="line-close"]', tm.open?.own]);
}
function closeLine() {
  const own = tm.open?.own;
  tm.open = null; paint();
  focusFirst(document.getElementById('tmBody'), [own]);
}
/** An icon that opens a line, drawn as open while it is. */
function opener(what, id, action, icon, label, attrs = '', cls = '') { return litWhileOpen(isOpen(what, id), iconBtn({ team: action }, icon, label, attrs, cls)); }
/** A question with its two answers: the one that does it, and the one that changes nothing. `html` is already escaped. */
function askHtml(html, yes, no) {
  return `<div class="ev-conn-needs">${html}</div><span class="act-row is-asking">${yes}${leadBtn({ team: 'line-close' }, 'x', no)}</span>`;
}
/** The rows of a card's list that are in view now, by id, in the order they are drawn. */
function shownIds(card) {
  return card === 'members' ? membersShown(people()).map(m => m.userId) : card === 'invites' ? invitesShown(tm.invites).map(i => i.inviteId) : [];
}
/** The row next to this one in the table: where the answer stands when the row itself is gone (a person removed, an invite withdrawn). On cards there is no such place. */
function besideOf(card, id) {
  if (!id || listView(card === 'members' ? MEMBERS_LIST : INVITES_LIST) === 'cards') return '';
  const ids = shownIds(card), at = ids.indexOf(id);
  return at < 0 ? '' : ids[at - 1] || ids[at + 1] || '';
}
/** The row an answer stands under, '' for the top of its card. */
function saidPlace(s) { const ids = shownIds(s.card); return [s.id, s.beside].find(x => x && ids.includes(x)) || ''; }
function saidHtml() { const s = tm.said; return `<p data-said class="${s.bad ? 'acct-error' : 'acct-card-note ev-note'}" role="${s.bad ? 'alert' : 'status'}">${D.escapeHtml(s.text)}</p>`; }
function saidUnder(card, id) { return tm.said?.card === card && tm.said.at && tm.said.at === id ? saidHtml() : ''; }
function saidOnTop(card) { return tm.said?.card === card && !tm.said.at ? saidHtml() : ''; }
/** Something wrong with what was typed, said where it was typed; nothing is sent, and the keyboard goes to the field. */
function refuse(card, id, text, fieldId) {
  tm.said = { card, id, text, bad: true };
  paint();
  document.getElementById(fieldId)?.focus();
}

function emptyHtml(view) {
  const e = D.escapeHtml;
  if (view.provisioning) {
    return `
      <section class="acct-card">
        <h3 class="acct-card-h">Your environment is being set up.</h3>
        <p class="acct-card-note">Your team shows here the moment it exists, usually within a moment of signing in. Press Refresh.</p>
        <div class="acct-actions-row"><button class="btn btn-sm btn-lead" type="button" data-acct-section="team">${ico('refresh')}<span>Refresh</span></button></div>
      </section>`;
  }
  if (view.needsSubscription) {
    return `
      <section class="acct-card">
        <h3 class="acct-card-h">Your team starts with a plan.</h3>
        <div class="acct-actions-row"><button class="btn btn-sm btn-lead btn-primary" type="button" data-acct-action="subscribe">${ico('layers')}<span>See plans</span></button></div>
      </section>`;
  }
  const teams = view.teams || [];
  return `
    <section class="acct-card">
      <h3 class="acct-card-h">No team yet.</h3>
      <p class="acct-card-note">${teams.length ? 'Pick a team above.' : 'When a team owner invites you, the link in that email brings you here. Your own team comes with a plan.'}</p>
      ${e('')}
    </section>`;
}

function switcherHtml(v) {
  // An agent relationship (role 'agent') is NOT a team you belong to: it is a support case reached through the Live Agents
  // gate, never the team switcher. Keep it out of this dropdown so "their" environment never shows as one of your teams.
  const teams = (v.teams || []).filter(t => String(t.role || '').toLowerCase() !== 'agent');
  if (teams.length < 2) return '';
  const current = tm.teamId || v.tenant.environmentId;
  return `
    <div class="tm-switch">
      <label class="acct-label" for="tmSwitch">Team</label>
      <select class="adm-select" id="tmSwitch" aria-label="Which team to show">
        ${teams.map(t => `<option value="${D.escapeHtml(t.environmentId)}" ${t.environmentId === current ? 'selected' : ''}>${D.escapeHtml(t.organizationName || (t.own ? 'Your team' : 'Unnamed team'))} (${D.escapeHtml(t.role)}${t.own ? ', yours' : ''})</option>`).join('')}
      </select>
    </div>`;
}

function summaryHtml(v) {
  const e = D.escapeHtml;
  const t = v.tenant, me = v.membership || {};
  const s = t.seats || {};
  const limit = Math.max(1, Number(s.limit) || 1);
  const usedPct = Math.min(100, Math.round(100 * (Number(s.used) || 0) / limit));
  const pendPct = Math.min(100 - usedPct, Math.round(100 * (Number(s.pending) || 0) / limit));
  const isOwner = me.role === 'owner';
  const name = t.organizationName || '';
  const lim = me.limits || t.limits || {};
  return `
    <section class="acct-card tm-summary">
      <div class="tm-summary-head">
        <div class="tm-summary-id">
          <div class="tm-tags">${tierBadge(t.tier)}<span class="acct-tag">${e(cap(me.role))}</span>${t.provisioned ? '' : '<span class="acct-tag is-pending" title="No storage has been provisioned for this team yet. The software does that.">no storage yet</span>'}</div>
          <h3 class="acct-card-h tm-name">${e(name || (isOwner ? 'Your team' : 'Unnamed team'))}</h3>
          <p class="acct-card-note tm-owner">Owner ${e(t.ownerEmail || '')}. ${e(ROLE_HELP[me.role] || '')}</p>
        </div>
        <div class="tm-summary-actions act-row">
          ${isOwner ? (() => { const tip = ['partner', 'super'].includes(t.tier) ? 'Add seats on Billing, per seat per month' : 'More seats come with Partner and Super, on Billing'; return `<button class="btn btn-sm btn-ico" type="button" data-acct-section="subscription" aria-label="${e(tip)}" data-tip="${e(tip)}">${ico('userPlus')}</button>`; })() : ''}
          ${isOwner ? opener('rename', '', 'rename', 'edit', name ? 'Rename the team' : 'Name the team') : opener('leave', '', 'leave', 'logOut', 'Leave this team', '', 'is-risky')}
        </div>
      </div>
      ${isOwner && isOpen('rename') ? renameHtml(name) : ''}${!isOwner && isOpen('leave') ? leaveHtml(t, me) : ''}${saidOnTop('team')}
      <div class="tm-seats">
        <div class="tm-bar" role="img" aria-label="${e(`${s.used || 0} of ${limit} seats used`)}">
          <span class="tm-bar-used" style="width:${usedPct}%"></span><span class="tm-bar-pending" style="width:${pendPct}%"></span>
        </div>
        <p class="tm-seats-line">${e(String(s.used || 0))} of ${e(String(limit))} seat${limit === 1 ? '' : 's'} used${Number(s.pending) ? `, ${e(String(s.pending))} reserved by pending invite${s.pending === 1 ? '' : 's'}` : ''}. Viewers never use a seat.</p>
        ${Number(s.over) > 0 ? `<p class="acct-error tm-over">${e(String(s.over))} ${s.over === 1 ? 'person is' : 'people are'} in seats beyond what the plan carries. Nobody is removed, but no new seat can be filled until ${s.over === 1 ? 'one person moves to viewer or leaves the team' : `${e(String(s.over))} people move to viewer or leave the team`}${isOwner ? ', or you add seats on Billing' : ''}.</p>` : ''}
      </div>
      <dl class="tm-limits">
        <div><dt>Your API calls</dt><dd>${e(num(lim.apiCalls))} <span class="adm-muted">per month</span></dd></div>
        <div><dt>Your storage</dt><dd>${e(gb(lim.storageBytes))}</dd></div>
      </dl>
    </section>`;
}

/*
 * LICENSING L5d (2026-09-24): a seat's included mailbox belongs to the seat. Moving someone to viewer, removing them or
 * leaving ends the seat, and with it the mailbox and any license given to them; Microsoft keeps a mailbox's mail for 30
 * days after it ends, then deletes it ("Assign or unassign licenses for users", learn.microsoft.com). So each of the
 * three asks first in words, and sends nothing until its own button is pressed.
 */
const MAIL_KEPT = 'Once a mailbox ends, Microsoft keeps its mail for 30 days, then deletes it.';
function leaveHtml(t, me = {}) {
  const e = D.escapeHtml, name = t.organizationName || 'this team';
  const seated = me.role !== 'viewer' && me.seat !== false;
  return `
    <div class="tm-confirm-row" role="group" aria-label="${e(`Leave ${name}`)}">
      <p class="acct-card-note">${e(seated ? `Leave ${name}? Your seat ends, and with it your included mailbox and any license given to you. ${MAIL_KEPT}` : `Leave ${name}?`)}</p>
      <span class="act-row is-asking">
        ${leadBtn({ team: 'confirm-leave' }, 'logOut', 'Leave the team', '', 'is-danger')}
        ${leadBtn({ team: 'line-close' }, 'undo', 'Stay')}
      </span>
    </div>`;
}
function renameHtml(name) {
  return `
    <div class="tm-rename acct-add-row tm-inline-edit is-asking">
      <input class="acct-input" type="text" id="tmNameInput" maxlength="80" value="${D.escapeHtml(name)}" placeholder="Team name" autocomplete="organization" aria-label="Team name" />
      <span class="act-row">${iconBtn({ team: 'rename-save' }, 'check', 'Save the name', '', 'btn-primary')}${iconBtn({ team: 'line-close' }, 'x', 'Cancel')}</span>
    </div>`;
}

function viewerNoteHtml() {
  return `<section class="acct-card"><p class="acct-card-note">You are a viewer on this team: the summary above and what the team publishes are yours to use. The member list is for the team itself.</p></section>`;
}

function allowanceText(m) {
  const a = m.allowance || {};
  const parts = [];
  if (a.apiCalls) parts.push(`${num(a.apiCalls)} calls`);
  if (a.storageBytes) parts.push(gb(a.storageBytes));
  return parts.length ? parts.join(', ') : 'Plan limit';
}

/* ---------- the people (2026-12-24: the panel's one list, customerLists.js membersListHtml) ---------- */

/** The team's people in the order they are listed: the highest role first, then by address. */
function people() {
  return [...tm.members].sort((a, b) => (ROLE_RANK[b.role] || 0) - (ROLE_RANK[a.role] || 0) || String(a.email).localeCompare(String(b.email)));
}
function isMe(m) { return m.userId === tm.view?.membership?.userId; }
/** May the person looking change this one: never themselves or the owner, and an admin only the roles below admin. */
function mayChange(m) { return !!tm.view?.canManage && !isMe(m) && canActOn(tm.view.membership?.role, m.role); }
/** A suspension the owner made is the owner's to end, by restoring or by removing: the service refuses both to an admin. */
function ownersToEnd(m) { return !!m.suspendedByOwner && tm.view?.membership?.role !== 'owner'; }
/** The working copies a person has open in the work area in view (item 8, 2026-12-06). */
function workOf(m) { return (tm.work || []).filter(w => w.userId === m.userId); }

/** Their role: the picker for whoever may change it, else its tag. A pick that is being saved shows what was picked. */
function roleHtml(m) {
  const e = D.escapeHtml;
  if (!mayChange(m)) return `<span class="acct-tag ${m.role === 'owner' ? 'is-primary' : ''}">${e(cap(m.role))}</span>`;
  const give = assignableFor(tm.view.membership?.role), role = tm.acting?.role?.userId === m.userId ? tm.acting.role.to : m.role;
  return `<select class="adm-select tm-role" data-team-role="${e(m.userId)}" aria-label="Role for ${e(m.email)}">${tm.roles.filter(r => give.includes(r) || r === m.role).map(r => `<option value="${e(r)}"${r === role ? ' selected' : ''}${give.includes(r) ? '' : ' disabled'}>${e(cap(r))}</option>`).join('')}</select>`;
}
/** What may be done with a person: cap them, suspend or restore them, the agent role (the platform owner), remove them. Each that asks or needs a number opens under the row. */
function memberIcons(m) {
  if (!mayChange(m)) return '';
  const e = D.escapeHtml, who = `data-user="${e(m.userId)}" data-email="${e(m.email)}"`, suspended = memberStanding(m).state === 'suspended';
  return [
    opener('cap', m.userId, 'allow-edit', 'sliders', `Cap ${m.email} under the plan`, who),
    ownersToEnd(m) ? '' : suspended ? iconBtn({ team: 'restore' }, 'play', `Restore ${m.email}`, who) : opener('suspend', m.userId, 'suspend', 'pause', `Suspend ${m.email}`, who, 'is-risky'),
    isPlatformOwner() ? iconBtn({ team: m.isAgent ? 'agent-off' : 'agent-on' }, m.isAgent ? 'x' : 'badge', m.isAgent ? `Remove the agent role from ${m.email}` : `Make ${m.email} an agent`, who, m.isAgent ? 'is-on' : '') : '',
    ownersToEnd(m) ? '' : opener('remove', m.userId, 'remove', 'userMinus', `Remove ${m.email} from the team`, who, 'is-risky')
  ].join('');
}
/** What stands under a person: what they are working on, whose suspension it is, what an icon opened, and what the last press did. */
function underMember(m) {
  const e = D.escapeHtml, may = mayChange(m), who = `data-user="${e(m.userId)}" data-email="${e(m.email)}"`, name = `<strong>${e(m.email)}</strong>`, open = what => may && isOpen(what, m.userId);
  return [
    { kind: 'working', html: workingHtml(m) },
    { kind: 'whose', html: may && ownersToEnd(m) ? '<div class="ev-conn-needs">The owner suspended them, so only the owner can restore or remove them.</div>' : '' },
    { kind: 'cap', html: open('cap') ? capHtml(m, who) : '' },
    { kind: 'suspend', html: open('suspend') ? askHtml(`Suspend ${name}? They stay on the team${m.seat ? ' and keep their seat' : ''}, but can't use it until they are restored.`, leadBtn({ team: 'confirm-suspend' }, 'pause', 'Suspend', who, 'is-danger'), 'Leave them as they are') : '' },
    // a seat's included mailbox belongs to the seat (licensing L5d); a viewer holds no seat, so removing one ends no mailbox and no license
    { kind: 'remove', html: open('remove') ? askHtml(`Remove ${name} from the team? ${m.seat ? `Their seat ends, and with it their included mailbox and any license given to them. ${MAIL_KEPT}` : 'They hold no seat, so nothing else changes.'}`, leadBtn({ team: 'confirm-remove' }, 'userMinus', 'Remove from the team', who, 'is-danger'), 'Keep them') : '' },
    { kind: 'viewer', html: open('viewer') ? askHtml(`Move ${name} to viewer? A viewer has no seat, so the included mailbox and any license given to them end with the seat. ${MAIL_KEPT}`, leadBtn({ team: 'confirm-viewer' }, 'userMinus', 'Move to viewer', who, 'is-danger'), 'Keep the role') : '' },
    { kind: 'note', html: saidUnder('members', m.userId) }
  ];
}
function workingHtml(m) {
  const e = D.escapeHtml, theirs = workOf(m);
  if (!theirs.length) return '';
  return `<p class="tm-working">Working on ${theirs.slice(0, 3).map(w => `<strong>${e(w.name || w.projectId)}</strong> (${w.baseVersion ? `from version ${e(String(w.baseVersion))}` : 'not saved yet'}, ${e(D.fmtDate(w.updatedAt))})`).join('; ')}${theirs.length > 3 ? ` and ${theirs.length - 3} more` : ''}, in their own copy.</p>`;
}
function capHtml(m, who) {
  const e = D.escapeHtml, plan = tm.view?.tenant?.limits || {}, id = e(m.userId), has = m.allowance || {}, capped = !!(has.apiCalls || has.storageBytes);
  return `
    <div class="tm-cap is-asking" role="group" aria-label="${e(`Cap ${m.email} under the plan`)}">
      <div class="tm-edit-row">
        <label class="tm-field"><span class="acct-label">API calls a month</span>
          <input class="acct-input" type="number" id="tmAllowCalls-${id}" min="1" step="1" max="${e(String(plan.apiCalls || ''))}" value="${e(String(has.apiCalls || ''))}" placeholder="${e(num(plan.apiCalls))}" /></label>
        <label class="tm-field"><span class="acct-label">Storage, GB</span>
          <input class="acct-input" type="number" id="tmAllowGb-${id}" min="0.1" step="0.1" value="${e(has.storageBytes ? String(Math.round(has.storageBytes / 1024 ** 3 * 10) / 10) : '')}" placeholder="${e(gb(plan.storageBytes).replace(' GB', ''))}" /></label>
        <span class="act-row tm-edit-acts">${leadBtn({ team: 'allow-save' }, 'check', 'Save the cap', who, 'btn-primary')}${capped ? leadBtn({ team: 'allow-clear' }, 'undo', 'Back to the plan limit', who) : ''}${leadBtn({ team: 'line-close' }, 'x', 'Cancel')}</span>
      </div>
      <p class="tm-edit-note">A cap sits under the plan: up to ${e(num(plan.apiCalls))} calls a month and ${e(gb(plan.storageBytes))}. Blank means the plan limit.</p>
    </div>`;
}
/** Why a cap as typed cannot be saved, in words, with the field it is about; null when it can. The service refuses these by its fields' internal names, and a storage of 0 used to be sent as blank: the whole plan. */
function capProblem(userId) {
  const plan = tm.view?.tenant?.limits || {}, calls = document.getElementById(`tmAllowCalls-${userId}`), storage = document.getElementById(`tmAllowGb-${userId}`);
  const typed = f => !!f?.validity?.badInput || !!String(f?.value ?? '').trim();
  const n = Number(calls?.value), bytes = gbToBytes(storage?.value);
  if (typed(calls) && (calls.validity?.badInput || !Number.isInteger(n) || n < 1 || n > Number(plan.apiCalls))) return { field: calls.id, text: `API calls a month: a whole number from 1 to ${num(plan.apiCalls)}, or blank for the plan limit.` };
  if (typed(storage) && (storage.validity?.badInput || !bytes || bytes > Number(plan.storageBytes))) return { field: storage.id, text: `Storage: more than 0 and up to ${gb(plan.storageBytes)}, or blank for the plan limit.` };
  return null;
}
function capWords(a) { return [a?.apiCalls ? `${num(a.apiCalls)} API calls a month` : '', a?.storageBytes ? gb(a.storageBytes) : ''].filter(Boolean).join(' and '); }

function membersHtml(v) {
  const e = D.escapeHtml, rows = people(), suspended = rows.filter(m => memberStanding(m).state === 'suspended').length, working = rows.filter(m => workOf(m).length).length;
  const summary = [`${num(rows.length)} ${rows.length === 1 ? 'person' : 'people'}`, suspended ? `${num(suspended)} suspended` : '', working ? `${num(working)} working in ${tm.workLane === 'sandbox' ? 'Sandbox' : 'Live'}` : ''].filter(Boolean).join(', ');
  return cardHtml({ key: 'team:members', icon: 'users', title: 'Members', summary: e(summary), open: true, body: `
      ${saidOnTop('members')}
      ${membersListHtml({ rows, h: { note: m => [isMe(m) ? 'you' : '', isPlatformOwner() && m.isAgent ? 'agent' : ''].filter(Boolean).join(' · '), role: roleHtml, allowance: allowanceText, actions: memberIcons, under: underMember } })}
      ${v.canManage ? `<p class="acct-card-note ev-dom-door">Change a role from the list, cap a member under the plan, suspend or remove. The owner is never changed here.${v.membership?.role === 'owner' ? '' : ' Only the owner makes someone an admin or a viewer, and changes, suspends or removes an admin.'}</p>` : ''}` });
}

/* ---------- the invites ---------- */

/** An admin withdraws only the invites an admin could send (tenantStore revokeInvite): the owner's are the owner's. */
function mayWithdraw(i) { return inviteStanding(i).state === 'pending' && assignableFor(tm.view?.membership?.role).includes(i.role); }
function inviteIcons(i) {
  return mayWithdraw(i) ? opener('withdraw', i.inviteId, 'revoke', 'xCircle', `Withdraw the invite to ${i.email}`, `data-invite="${D.escapeHtml(i.inviteId)}" data-email="${D.escapeHtml(i.email)}"`, 'is-risky') : '';
}
function underInvite(i) {
  const e = D.escapeHtml, waiting = inviteStanding(i).state === 'pending';
  return [
    { kind: 'whose', html: waiting && !mayWithdraw(i) ? '<div class="ev-conn-needs">Only the owner withdraws an invite for an admin or a viewer.</div>' : '' },
    { kind: 'withdraw', html: mayWithdraw(i) && isOpen('withdraw', i.inviteId) ? askHtml(`Withdraw the invite to <strong>${e(i.email)}</strong>? Its link stops working${i.seat ? ', and the seat held for them is open again' : ''}.`, leadBtn({ team: 'confirm-withdraw' }, 'xCircle', 'Withdraw it', `data-invite="${e(i.inviteId)}" data-email="${e(i.email)}"`, 'is-danger'), 'Leave it') : '' },
    { kind: 'note', html: saidUnder('invites', i.inviteId) }
  ];
}

function inviteHtml(v) {
  const e = D.escapeHtml;
  const s = v.tenant.seats || {};
  const open = Math.max(0, Number(s.available) || 0);
  const pending = tm.invites.filter(i => inviteStanding(i).state === 'pending').length;
  const myRole = v.membership?.role || '';
  const give = assignableFor(myRole);
  const isOwner = myRole === 'owner';
  return cardHtml({ key: 'team:invite', icon: 'userPlus', title: 'Invite someone', summary: e(open ? `${open} seat${open === 1 ? '' : 's'} open${pending ? ` · ${pending} pending` : ''}` : (pending ? `no seats open · ${pending} pending` : 'no seats open')), body: `
    <section class="tm-invite-card">
      <p class="acct-card-note ev-note">They get an email with a one-time link that works for seven days, and they must sign in with the address you invite. ${open ? `${e(String(open))} seat${open === 1 ? '' : 's'} open.` : (isOwner ? 'No seats open: invite as a viewer, free a seat, or add seats.' : 'No seats open: free a seat, or ask the owner for more seats.')}${isOwner ? '' : ' Only the owner invites admins and viewers.'}</p>
      <div class="tm-invite-row">
        <input class="acct-input tm-invite-email" type="email" id="tmInviteEmail" placeholder="name@company.com" autocomplete="off" spellcheck="false" aria-label="Email to invite" />
        <select class="adm-select tm-invite-role" id="tmInviteRole" aria-label="Role for the invite">
          ${tm.roles.filter(r => give.includes(r)).map(r => `<option value="${e(r)}" ${r === 'member' ? 'selected' : ''}>${e(cap(r))}</option>`).join('')}
        </select>
        ${leadBtn({ team: 'invite' }, 'send', 'Invite', '', 'btn-primary tm-invite-send')}
      </div>
      ${saidOnTop('invites')}
      ${tm.lastInvite ? inviteResultHtml(tm.lastInvite) : ''}
      <div class="tm-invites">${invitesListHtml({ rows: tm.invites, h: { fmtDate: D.fmtDate, role: i => cap(i.role), actions: inviteIcons, under: underInvite } })}</div>
    </section>` });
}

function inviteResultHtml(r) {
  const e = D.escapeHtml;
  const mail = r.emailed === true ? (r.waiting ? 'The email waits its turn and goes by itself.' : 'Emailed.') : r.emailed === 'suppressed' ? 'Email suppressed on this lane; share the link yourself.' : 'The email did not go out; share the link yourself.';
  return `
    <div class="tm-invite-result">
      <p><b>Invite sent to ${e(r.invite?.email || '')}</b> as ${e(r.invite?.role || '')}. ${e(mail)} The link works once and expires ${e(D.fmtDate(r.invite?.expiresAt))}.</p>
      <div class="acct-add-row tm-inline-edit">
        <input class="acct-input tm-link" type="text" readonly value="${e(r.link || '')}" aria-label="Invite link" />
        ${iconBtn({ team: 'copy-link' }, 'copy', 'Copy the link', `data-link="${e(r.link || '')}"`)}
      </div>
    </div>`;
}

/** A permission's label for the history: the catalog the card read, else its id spelled out. */
function scopeWord(id) { return tm.scopes?.labels?.[id] || cap(String(id || '').replace(/[_-]+/g, ' ')); }
function countWord(n) { const v = Number(n); return Number.isFinite(v) ? num(v) : ''; }

/** The words for one history entry: { label, actor, detail }. Only fields known to be safe for the team are read. */
function describeEvent(ev) {
  const d = ev.detail && typeof ev.detail === 'object' ? ev.detail : {};
  const a = String(ev.action || '');
  const actorRaw = String(ev.actor || '');
  const out = { label: ACTION_LABEL[a] || cap(a.replace(/[._-]+/g, ' ').trim()) || 'Changed', actor: ACTOR_NAME[actorRaw.toLowerCase()] || actorRaw, detail: '' };
  if (a.startsWith('needs-attention.')) {
    // the operator settled (or worked on) one of this team's stuck items; the operator's note stays on the operator's desk
    out.label = d.resolved === true ? 'Settled by PragOptics' : 'Worked on by PragOptics';
    out.actor = '';
    out.detail = ATTENTION_KIND[d.kind] || 'a licensing issue';
    return out;
  }
  if (a === 'requests.create') { out.detail = `for ${REQUEST_KIND[d.kind] || 'a change'}`; return out; }
  if (a === 'requests.decide') {
    const st = String(d.status || '').toUpperCase();
    out.label = st === 'APPROVED' ? 'Approved a request' : st === 'DECLINED' ? 'Declined a request' : st === 'FAILED' ? 'Approved a request that did not go through' : 'Answered a request';
    out.detail = `for ${REQUEST_KIND[d.kind] || 'a change'}`;
    return out;
  }
  if (a === 'agent.scopes.set') {
    const words = (list, lead) => (Array.isArray(list) && list.length ? [`${lead} ${list.map(scopeWord).join(', ')}`] : []);
    out.detail = [...words(d.changed?.gave, 'turned on:'), ...words(d.changed?.took, 'turned off:')].join('; ');
    return out;
  }
  if (a === 'team.scopes.set') {
    const parts = [];
    for (const r of SCOPE_ROLES) {
      const c = d.changed?.[r];
      if (!c) continue;
      if (Array.isArray(c.gave) && c.gave.length) parts.push(`gave ${ROLE_PLURAL[r]}: ${c.gave.map(scopeWord).join(', ')}`);
      if (Array.isArray(c.took) && c.took.length) parts.push(`took from ${ROLE_PLURAL[r]}: ${c.took.map(scopeWord).join(', ')}`);
    }
    out.detail = parts.join('; ');
    return out;
  }
  if (a.startsWith('licensing.')) {
    // a lower count that missed Microsoft's window: dates, not counts (older rows carried them as from and to)
    if (a === 'licensing.quantity.moved') {
      const at = d.toDate || (typeof d.to === 'string' ? d.to : '');
      const n = Number(d.quantity);
      out.detail = [Number.isFinite(n) && n > 0 ? `to ${countWord(n)} license seat${n === 1 ? '' : 's'}` : '', at ? `on ${D.fmtDate(at)}` : ''].filter(Boolean).join(' ');
      return out;
    }
    if (d.from != null && d.to != null && /quantity/.test(a) && Number.isFinite(Number(d.from)) && Number.isFinite(Number(d.to))) out.detail = `from ${countWord(d.from)} to ${countWord(d.to)}`;
    else if (d.quantity != null && /quantity/.test(a)) out.detail = `to ${countWord(d.quantity)}`;
    else if (a === 'licensing.cancel' && d.cancelAt) out.detail = `on ${D.fmtDate(d.cancelAt)}`;
    return out;
  }
  if (a.startsWith('domain.')) { out.detail = String(d.host || ''); return out; }
  if (a === 'connection.authorize') {
    const o = String(d.outcome || 'authorized');
    // a sign-in past its ten minutes: outcome expired, or failed with why expired (the Microsoft 365 door writes the latter)
    const expired = o === 'expired' || d.why === 'expired';
    // the Microsoft administrator's approval page (step approve) is an approval, not the connection itself
    out.label = expired ? (d.step === 'approve' ? 'Approval not finished in time' : AUTHORIZE_LABEL.expired)
      : d.step === 'approve' && o === 'declined' ? 'Approval declined'
        : d.step === 'approve' && o === 'failed' ? 'Approval did not finish'
          : o === 'approved' && d.by === 'platform' ? 'Approved by PragOptics'
            : AUTHORIZE_LABEL[o] || ACTION_LABEL[a];
    out.detail = d.provider ? cap(String(d.provider)) : '';
    // the provider answering for itself is named once, as the detail ("Connection declined Microsoft", not "... Microsoft Microsoft")
    if (out.actor && out.actor === out.detail) out.actor = '';
    return out;
  }
  if (a.startsWith('connection.')) { out.detail = d.provider ? cap(String(d.provider)) : ''; return out; }
  if (d.role && typeof d.role === 'object') out.detail = `role ${d.role.from} to ${d.role.to}`;
  else if (d.status && typeof d.status === 'object') out.detail = `${String(d.status.from).toLowerCase()} to ${String(d.status.to).toLowerCase()}`;
  else if (d.allowance) { const al = d.allowance; const p = []; if (al.apiCalls) p.push(`${num(al.apiCalls)} calls`); if (al.storageBytes) p.push(gb(al.storageBytes)); out.detail = p.length ? `cap ${p.join(', ')}` : 'cap cleared'; }
  else if (a === 'tenant.rename' || a === 'data.table.rename') out.detail = `"${d.from || ''}" to "${d.to || ''}"`;
  else if (typeof d.role === 'string') out.detail = `as ${d.role}`;
  return out;
}

function activityHtml() {
  const e = D.escapeHtml;
  if (!tm.audit.length) return '';
  return cardHtml({ key: 'team:activity', icon: 'activity', title: 'Activity', summary: e(`${tm.audit.length} recent`), body: `
    <section class="tm-activity-card">
      <ul class="tm-activity">
        ${tm.audit.map(ev => {
          const w = describeEvent(ev);
          const target = String(ev.target || '');
          return `
          <li>
            <span class="adm-muted tm-act-when">${e(D.fmtDate(ev.at))}</span>
            <span class="tm-act-what"><b>${e(w.label)}</b>${w.actor ? ` ${e(w.actor)}` : ''}${target && target !== String(ev.actor || '') ? ` <span class="adm-muted">to</span> ${e(target)}` : ''}${w.detail ? ` <span class="adm-muted">${e(w.detail)}</span>` : ''}</span>
          </li>`;
        }).join('')}
      </ul>
    </section>` });
}

/* ---------- what each role can do (2026-09-23) ----------
 * The owner gives each role (Admin, Developer, Member) the permissions the server's catalog names. The owner holds every
 * one of them and is never a row; a viewer holds none and never sees this card. GET v1/tenant/scopes answers
 * { roles, catalog, canEdit }; PUT v1/tenant/scopes { roles } (owner only) answers { roles }. Turning a switch ON asks
 * once, naming what it gives (the panel's armed confirm); turning one OFF saves at once. Everyone else who reads Team
 * sees the same card read-only, with their own role marked. */

const A_ROLE = { admin: 'an Admin', developer: 'a Developer', member: 'a Member' };

function scopeCatalog(list) {
  return (Array.isArray(list) ? list : [])
    .filter(s => s && typeof s.id === 'string' && s.id)
    .map(s => ({ id: s.id, label: String(s.label || s.id), description: String(s.description || ''), agent: s.agent !== false }));
}
/** The agents of open requests with what each may do, as the server answers the owner and administrators (PO-0292). */
function scopeAgents(list, catalog) {
  const ids = new Set(catalog.map(s => s.id));
  return (Array.isArray(list) ? list : []).filter(x => x && x.userId)
    .map(x => ({ userId: String(x.userId), email: String(x.email || ''), since: x.since || null, scopes: (Array.isArray(x.scopes) ? x.scopes : []).filter(id => ids.has(id)) }));
}
function scopeRoles(roles, catalog) {
  const ids = new Set(catalog.map(s => s.id));
  const out = {};
  for (const r of SCOPE_ROLES) out[r] = [...new Set(Array.isArray(roles?.[r]) ? roles[r] : [])].filter(id => ids.has(id));
  return out;
}
/** The one-time question a switch asks before it gives a role a permission: "Let Admins: Can ask you to buy a license, ...?" */
function scopeAsk(role, s) {
  const d = s.description.trim();
  const first = (d.match(/^(.*?[^.\s])\.(?:\s|$)/)?.[1] || d.replace(/\.+$/, '') || s.label).trim();
  return `Let ${role === 'agent' ? 'your agent' : ROLE_PLURAL[role]}: ${first}?`;
}
// whose switch it is: a role's, or ("agent:<user id>") the one agent's who works on an open request
const holderKey = (role, agent = '') => (agent ? `${role}:${agent}` : role);
function scopeDomId(holder, id) { return `tmSc-${holder}-${id}`.replace(/[^a-z0-9_-]/gi, '-'); }
function scopeBtn(role, id, agent = '') { return document.querySelector(`[data-team-action="scope"][data-role="${CSS.escape(role)}"][data-agent="${CSS.escape(agent)}"][data-scope="${CSS.escape(id)}"]`); }
/** What stands turned on for a role, or for that agent. */
function scopesHeld(sc, role, agent = '') { return (agent ? sc?.agents?.find(x => x.userId === agent)?.scopes : sc?.roles?.[role]) || []; }

/** The permissions a role holds that the card shows (a later one the server stores is left out of the counts). */
function shownOf(sc, role) {
  const ids = new Set(sc.catalog.map(s => s.id));
  return (sc.roles[role] || []).filter(id => ids.has(id));
}

/** Read what each role can do. Never throws: the card carries its own error and Try again, and the rest of Team loads. */
async function fetchScopes() {
  try {
    const r = await D.apiFetch(url(SCOPES_URL, { agents: 1 }));
    const all = scopeCatalog(r?.catalog);
    const catalog = all.filter(s => !LATER_SCOPES.has(s.id));
    const role = tm.view?.membership?.role;
    tm.scopes = {
      catalog, all, labels: Object.fromEntries(all.map(s => [s.id, s.label])),
      // every id the server stores is kept (a later permission included), so a save sends back what it did not change
      roles: scopeRoles(r?.roles, all), agents: scopeAgents(r?.agents, all),
      canEdit: typeof r?.canEdit === 'boolean' ? r.canEdit : role === 'owner'
    };
    tm.scopesFor = scopesKey();
    tm.scopesState = catalog.length ? 'ready' : 'absent';
    tm.scopesError = '';
  } catch (ex) {
    tm.scopes = null; tm.scopesFor = '';
    // a lane without the route: the card stays away until the backend that carries it is deployed
    if (ex?.status === 404) { tm.scopesState = 'absent'; tm.scopesError = ''; return; }
    tm.scopesState = 'error';
    tm.scopesError = ex?.sessionInvalidated ? '' : ((ex?.status === 403 && ex?.data?.error) || D.friendlyError(ex, 'Could not read what each role can do.'));
  }
}

function paintScopes() {
  const host = document.getElementById('tmScopes');
  if (host) host.innerHTML = scopesHtml();
}

/** One permission's switch for one role: a real switch for the owner, a marked state for everyone else. */
function scopeSwitchHtml(role, s, on, edit, agent = '') {
  const e = D.escapeHtml;
  const plural = ROLE_PLURAL[role], holder = holderKey(role, agent);
  const track = '<span class="tm-sw-track" aria-hidden="true"><span class="tm-sw-thumb"></span></span>';
  if (!edit) {
    return `<span class="tm-sw is-static ${on ? 'is-on' : ''}" role="img" aria-label="${e(on ? `${plural} can do this` : `${plural} cannot do this`)}" data-tip="${e(on ? `On: ${plural} can do this. Only the owner changes it.` : `Off: ${plural} cannot do this. Only the owner changes it.`)}"><span class="tm-sw-word">${on ? 'On' : 'Off'}</span>${track}</span>`;
  }
  const key = `${holder}|${s.id}`;
  const saving = tm.scopesBusy === key;
  // one change at a time on the tab: another switch's save, or a member change, holds this one
  const waiting = teamBusy() && !saving;
  const shown = saving ? tm.scopesTarget : on;
  const word = saving ? 'Saving…' : tm.scopesSaved === key ? 'Saved' : (on ? 'On' : 'Off');
  const tip = saving ? 'Saving…'
    : waiting ? WAIT_TIP
    : on ? `On: ${plural} can do this. Press to turn it off; it saves at once.`
    : `Off: ${plural} cannot do this. Press to give it to them; it asks you first.`;
  return `<button class="btn tm-sw ${shown ? 'is-on' : ''} ${saving ? 'is-saving' : ''}" type="button" role="switch" aria-checked="${shown ? 'true' : 'false'}" data-team-action="scope" data-role="${e(role)}" data-agent="${e(agent)}" data-scope="${e(s.id)}" aria-label="${e(`${plural}: ${s.label}${saving ? '. Saving…' : ''}`)}" aria-describedby="${e(scopeDomId(holder, s.id))}-d" data-tip="${e(tip)}" ${saving ? 'aria-busy="true"' : ''} ${teamBusy() ? 'disabled' : ''}><span class="tm-sw-word">${e(word)}</span>${track}</button>`;
}

/** One block of switches: a role's, or the agent's of an open request (`agent`), which end with the request. */
function scopeRoleHtml(role, sc, mine, agent = null) {
  const e = D.escapeHtml, who = agent?.userId || '', holder = holderKey(role, who);
  const list = agent ? sc.catalog.filter(s => s.agent) : sc.catalog, ids = new Set(list.map(s => s.id));
  const have = scopesHeld(sc, role, who).filter(id => ids.has(id));
  const isMine = role === mine;
  // a failed save shows on the team it was made for; once painted it counts as seen (renderTeam lets it go then)
  const err = tm.scopesSaveError && tm.scopesSaveError.team === tm.teamId ? tm.scopesSaveError : null;
  return `
    <div class="tm-scope-role ${isMine ? 'is-mine' : ''} ${agent ? 'is-agent' : ''}" role="group" aria-labelledby="${e(scopeDomId(holder, 'head'))}">
      <div class="tm-scope-role-head">
        <h4 class="tm-scope-role-h" id="${e(scopeDomId(holder, 'head'))}">${e(agent ? `Your agent${agent.email ? `, ${agent.email}` : ''}` : cap(role))}</h4>
        ${isMine ? '<span class="acct-tag is-primary">Your role</span>' : ''}
        <span class="adm-muted tm-scope-count">${e(String(have.length))} of ${e(String(list.length))} on</span>
      </div>
      <p class="tm-scope-role-note">${e(agent ? 'The person from PragOptics who works on your request. What is on here stays on until you close the request. A new request starts without what you added.' : ROLE_HELP[role] || '')}</p>
      <ul class="tm-scope-list">
        ${list.map(s => {
          const on = have.includes(s.id);
          const id = scopeDomId(holder, s.id);
          return `
          <li class="tm-scope ${on ? 'is-on' : ''}">
            <span class="tm-scope-label" id="${e(id)}-l">${e(s.label)}${isMine && on ? ' <span class="acct-tag is-verified">You can</span>' : ''}</span>
            <div class="tm-scope-ctl">${scopeSwitchHtml(role, s, on, sc.canEdit, who)}</div>
            <span class="tm-scope-desc" id="${e(id)}-d">${e(s.description)}</span>
            ${err && err.key === `${holder}|${s.id}` ? ((err.seen = true), `<p class="acct-error tm-scope-err" role="alert">${e(err.text)}</p>`) : ''}
          </li>`;
        }).join('')}
      </ul>
    </div>`;
}

function scopesHtml() {
  const e = D.escapeHtml;
  const st = tm.scopesState;
  if (!st || st === 'absent') return '';
  const title = 'What each role can do';
  if (st !== 'ready' || !tm.scopes) {
    if (st === 'error' && !tm.scopesError) return '';   // the session ended; the panel has already said why
    const reading = st === 'loading';
    return cardHtml({ key: 'team:scopes', icon: 'shield', title, summary: reading ? 'reading' : 'not read', body: `
      ${reading ? '' : `<p class="acct-error tm-scopes-error">${e(tm.scopesError)}</p>`}
      <div class="acct-actions-row tm-scopes-retry">${stateLead({ team: 'scopes-retry' }, 'refresh', 'Try again', { out: reading, busyWord: 'Reading…' }, '', reading ? '' : 'btn-primary')}</div>` });
  }
  const sc = tm.scopes;
  const me = tm.view?.membership?.role || '';
  const mine = SCOPE_ROLES.includes(me) ? me : '';
  const total = SCOPE_ROLES.reduce((n, r) => n + shownOf(sc, r).length, 0);
  const summary = sc.canEdit
    ? [total ? `${total} turned on` : 'all off: only you', sc.agents.length ? 'your agent' : ''].filter(Boolean).join(', and ')
    : mine ? `your role: ${shownOf(sc, mine).length} of ${sc.catalog.length}` : '';
  const lead = me === 'owner'
    ? (sc.canEdit
      ? 'You are the owner and can always do all of this. Each switch gives one role one permission. Viewers never get any.'
      : 'You are the owner and can always do all of this. The switches cannot be changed on this account right now.')
    : 'The owner can always do all of this and decides what each role can do. Viewers never get any.';
  let yours = '';
  if (mine) {
    const labels = sc.catalog.filter(s => sc.roles[mine].includes(s.id)).map(s => s.label);
    yours = labels.length
      ? `As ${A_ROLE[mine]} you can: ${labels.join('; ')}.`
      : `As ${A_ROLE[mine]} you have none of these. Ask the owner if you need one.`;
  }
  return cardHtml({ key: 'team:scopes', icon: 'shield', title, summary: e(summary), body: `
    <p class="acct-card-note tm-scopes-lead ev-note">${e(lead)}</p>
    ${yours ? `<p class="tm-scopes-yours">${ico(shownOf(sc, mine).length ? 'checkCircle' : 'info')}<span>${e(yours)}</span></p>` : ''}
    <div class="tm-scopes">${sc.agents.map(x => scopeRoleHtml('agent', sc, mine, x)).join('')}${SCOPE_ROLES.map(r => scopeRoleHtml(r, sc, mine)).join('')}</div>` });
}

/** The owner pressed a switch. On: asks once, then saves. Off: saves at once. One save at a time; every switch waits for it. */
async function saveScope(btn) {
  const sc = tm.scopes;
  if (!sc?.canEdit || teamBusy() || btn.disabled) return;
  const role = btn.dataset.role, agent = btn.dataset.agent || '', id = btn.dataset.scope;
  const s = sc.catalog.find(x => x.id === id);
  if (!s || (agent ? role !== 'agent' || !sc.agents.some(x => x.userId === agent) : !SCOPE_ROLES.includes(role))) return;
  const held = scopesHeld(sc, role, agent), on = held.includes(id);
  if (!on && !armed(btn, scopeAsk(role, s), { keep: 'Leave it off', ms: 12000 })) return;
  const next = on ? held.filter(x => x !== id) : [...held, id];
  const roles = agent ? null : Object.fromEntries(SCOPE_ROLES.map(r => [r, r === role ? next : sc.roles[r]]));
  const key = `${holderKey(role, agent)}|${id}`, team = tm.teamId;
  tm.scopesBusy = key; tm.scopesTarget = !on; tm.scopesSaved = ''; tm.scopesSaveError = null;
  // the switch says Saving…; the other switches, the member controls and the team picker wait until the answer
  paintScopes(); applyLocks();
  try {
    const r = await D.apiFetch(url(SCOPES_URL), { method: 'PUT', body: body(agent ? { agent: { userId: agent, scopes: next } } : { roles }) });
    // the team may have been re-read while the save was out: the answer lands on what the card shows now, and only
    // when the card still shows the team it was saved for
    if (tm.scopes && tm.teamId === team) {
      const known = tm.scopes.all || tm.scopes.catalog;
      if (agent) tm.scopes.agents = Array.isArray(r?.agents) ? scopeAgents(r.agents, known) : tm.scopes.agents.map(x => (x.userId === agent ? { ...x, scopes: next } : x));
      else tm.scopes.roles = scopeRoles(r?.roles && typeof r.roles === 'object' ? r.roles : roles, known);
      tm.scopesSaved = key;
    }
  } catch (ex) {
    // the server's sentence names the reason (only the owner, an unknown permission); a dropped session says nothing
    // here. The error is kept for the team it was made on: an owner who left the tab before the answer sees it on return.
    if (!ex?.sessionInvalidated) tm.scopesSaveError = { key, team, seen: false, text: ex?.data?.error || D.friendlyError(ex, on ? 'It was not turned off. Nothing changed.' : 'It was not turned on. Nothing changed.') };
  } finally {
    tm.scopesBusy = '';
  }
  paintScopes(); applyLocks();
  // the switch was redrawn under the keyboard: give its focus back, unless the person has moved on
  if (!document.activeElement || document.activeElement === document.body) scopeBtn(role, id, agent)?.focus({ preventScroll: true });
  if (tm.scopesSaved === key) {
    setTimeout(() => {
      if (tm.scopesSaved !== key) return;
      tm.scopesSaved = '';
      const b = scopeBtn(role, id, agent), w = b?.querySelector(':scope > .tm-sw-word');
      if (w && b.dataset.armed !== '1' && !tm.scopesBusy) w.textContent = scopesHeld(tm.scopes, role, agent).includes(id) ? 'On' : 'Off';
    }, 1600);
  }
}

async function retryScopes() {
  if (tm.scopesState === 'loading') return;
  tm.scopesState = 'loading'; tm.scopesError = '';
  paintScopes();
  await fetchScopes();
  paintScopes();
}

/* ---------- actions ---------- */

async function post(path, payload) {
  D.showError('tmError', '');
  return D.apiFetch(url(path), { method: 'POST', body: body(payload) });
}

/* ---------- one change at a time, and every request says what it is doing (2026-09-23) ----------
 * A Team request (a member's role, status, cap or removal, an invite or its withdrawal, the team's name, leaving, a
 * permission switch) holds the tab until its answer. The control that sent it is disabled, its icon turns into the
 * refresh and spins, and its word (on an icon button, its tip and its label for screen readers) says what it is
 * doing; a role picker gets a turning "Saving…" beside it. Every other control that sends a request, and the team
 * picker, is disabled with the tip "Wait for the change being saved". The line under the heading says it in words,
 * for a phone that has no hover. When the answer comes the team is read again and painted, and what the press did, or why
 * it was refused, stands where it was made: under the row, under the team's name, or under the invite form. */
const REQUEST_ACTIONS = new Set(['rename-save', 'invite', 'restore', 'allow-clear', 'allow-save', 'confirm-suspend', 'confirm-leave', 'confirm-remove', 'confirm-viewer', 'confirm-withdraw', 'agent-on', 'agent-off']);
/** The platform owner, the only one who grants or removes the agent role (also gated on the backend). */
function isPlatformOwner() { try { return D.cachedPing?.()?.user?.isOwner === true; } catch { return false; } }
const WAIT_TIP = 'Wait for the change being saved';

function teamBusy() { return !!(tm.acting || tm.scopesBusy); }
/** A selector that finds the same control again after the tab is painted anew. */
function selectorOf(el) {
  if (!el) return '';
  if (el.dataset.teamRole) return `[data-team-role="${CSS.escape(el.dataset.teamRole)}"]`;
  let s = `[data-team-action="${CSS.escape(el.dataset.teamAction || '')}"]`;
  if (el.dataset.user) s += `[data-user="${CSS.escape(el.dataset.user)}"]`;
  if (el.dataset.invite) s += `[data-invite="${CSS.escape(el.dataset.invite)}"]`;
  return s;
}
// The panel's one busy helper does the marking (cards.js busy() and hold()); the tab only remembers, per control,
// what to call to put it back, so a repaint while a change is out marks the fresh controls again.
/** The control whose request is out: disabled, turning, saying what it is doing. */
function markBusy(el, word) {
  if (el._tmDone) return;
  release(el);
  el._tmDone = busy(el, word);
}
/** A control that sends a request, while another request is out: disabled, the tip saying why. */
function lockEl(el) {
  if (el._tmDone || el._tmRelease) return;
  el._tmRelease = hold([el], WAIT_TIP);
}
/** Back as it was: its icon, its word, enabled unless it was disabled before. */
function release(el) {
  if (el._tmDone) { el._tmDone(); el._tmDone = null; }
  if (el._tmRelease) { el._tmRelease(); el._tmRelease = null; }
}
/** Put every request control of the tab in the state the requests out call for, and say it under the heading. */
function applyLocks() {
  const waiting = teamBusy();
  const status = document.getElementById('tmStatus');
  if (status) {
    const text = tm.acting?.status || (tm.scopesBusy ? `Saving what ${ROLE_PLURAL[tm.scopesBusy.split('|')[0]] || 'that role'} can do…` : '');
    if (text) { status.innerHTML = `${ico('refresh')}<span></span>`; status.lastElementChild.textContent = text; }
    else status.textContent = '';
    status.hidden = !text;
  }
  const root = document.getElementById('tmBody');
  if (!root) return;
  const active = tm.acting?.sel ? root.querySelector(tm.acting.sel) : null;
  for (const el of root.querySelectorAll('[data-team-action], [data-team-role], #tmSwitch')) {
    const a = el.dataset.teamAction;
    if (a !== undefined && !REQUEST_ACTIONS.has(a)) continue;   // the switches paint their own state; editors open and close freely
    if (el === active) markBusy(el, tm.acting.word);
    else if (waiting) lockEl(el);
    else release(el);
  }
}

/**
 * Send one Team change and read the team again. `el` is the control that sent it and `word` what it says while the
 * request is out ("Removing…"); `status` is the sentence under the heading. fn answers what to say once it is done: it is
 * said on `card`, under the row `id` ('' for the top of the card), and so is a refusal. The server's sentences on a refusal
 * are written for the team manager (seats, the ladder, a bad address) and win over the generic wording.
 */
async function act(fn, { card = 'members', id = '', el = null, word = 'Saving…', status = '', role = null, fallback = 'That change did not go through.' } = {}) {
  if (teamBusy()) return;
  const from = tm.open, beside = besideOf(card, id);
  tm.said = null;
  tm.acting = { sel: selectorOf(el), word, status: status || word, role };
  paint();
  let said = null;
  try {
    const text = await fn();
    if (text) said = { card, id, beside, text };
    if (tm.open === from) tm.open = null;   // the line it was sent from closes; one opened meanwhile stays
  } catch (ex) {
    const text = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, fallback));
    if (text) said = { card, id, beside, text, bad: true };
  }
  try { tm.said = said; await loadTeam({ keepScopes: true }); }
  finally { tm.acting = null; if (tm.view?.tenant) paint(); else applyLocks(); }
}

/** The invite link to the clipboard (cards.js copyButton); where the browser refuses, its field is selected for the keyboard. */
function copyLink(btn) {
  return copyButton(btn, btn.dataset.link || '', { select: () => btn.closest('.acct-add-row')?.querySelector('input') });
}

// Confirms: the shared armed() in cards.js (the icon opens into its question; a second press acts).

/* THE TEAM TAB'S ACTIONS (2026-09-24): one handler per data-team-action, each given the control pressed and the person
 * its row names ({ userId, who }), looked up by the one click listener in bindTeamActions. A request control's handler
 * goes through act() (one change at a time; the control busy and the others held, THE BUTTON RULE in cards.js). */
const TEAM_ACTIONS = {
  scope: (btn) => saveScope(btn),
  'scopes-retry': () => retryScopes(),
  // an icon opens its line (a second press closes it); line-close is Cancel, Stay, Keep them: nothing changes
  rename: (btn) => openLine('rename', '', btn),
  leave: (btn) => openLine('leave', '', btn),
  suspend: (btn, { userId }) => openLine('suspend', userId, btn),
  remove: (btn, { userId }) => openLine('remove', userId, btn),
  'allow-edit': (btn, { userId }) => openLine('cap', userId, btn),
  revoke: (btn) => openLine('withdraw', btn.dataset.invite || '', btn),
  'line-close': () => closeLine(),
  'rename-save': (btn) => {
    const name = (document.getElementById('tmNameInput')?.value || '').trim();
    return act(async () => { const r = await post(`${TENANT_URL}/rename`, { organizationName: name }); return `The team is named ${r?.organizationName || name}.`; },
      { card: 'team', el: btn, word: 'Saving the name…', status: 'Saving the team name…' });
  },
  'confirm-leave': (btn) => {
    const name = tm.view?.tenant?.organizationName || 'the team';
    return act(async () => { await post(`${TENANT_URL}/leave`, {}); tm.teamId = ''; tm.lastInvite = null; remember(); return `You left ${name}.`; },
      { card: 'team', el: btn, word: 'Leaving…', status: `Leaving ${name}…` });
  },
  'confirm-suspend': (btn, { userId, who }) => act(async () => { await post(`${TENANT_URL}/members/patch`, { userId, status: 'SUSPENDED' }); return `${who} is suspended: they can't use the team until they are restored.`; },
    { id: userId, el: btn, word: 'Suspending…', status: `Suspending ${who}…` }),
  restore: (btn, { userId, who }) => act(async () => { await post(`${TENANT_URL}/members/patch`, { userId, status: 'ACTIVE' }); return `${who} can use the team again.`; },
    { id: userId, el: btn, word: 'Restoring…', status: `Restoring ${who}…` }),
  'confirm-remove': (btn, { userId, who }) => {
    const seat = tm.members.find(m => m.userId === userId)?.seat;
    return act(async () => { await post(`${TENANT_URL}/members/remove`, { userId }); return `${who} is removed from the team.${seat ? ' Their seat is open.' : ''}`; },
      { id: userId, el: btn, word: 'Removing…', status: `Removing ${who} from the team…` });
  },
  'confirm-viewer': (btn, { userId, who }) => act(async () => { await post(`${TENANT_URL}/members/patch`, { userId, role: 'viewer' }); return `${who} is a Viewer now. Their seat is open.`; },
    { id: userId, el: btn, word: 'Moving…', status: `Changing the role of ${who} to Viewer…` }),
  // the platform owner grants or removes the agent role from the team (the admin users patch, owner-gated on the backend)
  'agent-on': (btn, { userId, who }) => act(async () => { await D.grantAgent(userId, who, true); return `${who} is an agent now.`; },
    { id: userId, el: btn, word: 'Making agent…', status: `Making ${who} an agent…` }),
  'agent-off': (btn, { userId, who }) => act(async () => { await D.grantAgent(userId, who, false); return `${who} is no longer an agent.`; },
    { id: userId, el: btn, word: 'Removing…', status: `Removing the agent role from ${who}…` }),
  'allow-clear': (btn, { userId, who }) => act(async () => { await post(`${TENANT_URL}/members/patch`, { userId, allowance: {} }); return `${who} is back on the plan limit.`; },
    { id: userId, el: btn, word: 'Clearing the cap…', status: `Putting ${who} back on the plan limit…` }),
  'allow-save': (btn, { userId, who }) => {
    const wrong = capProblem(userId);
    if (wrong) { refuse('members', userId, wrong.text, wrong.field); return; }
    const calls = (document.getElementById(`tmAllowCalls-${userId}`)?.value || '').trim(), storage = (document.getElementById(`tmAllowGb-${userId}`)?.value || '').trim();
    const allowance = {};
    if (calls) allowance.apiCalls = Number(calls);
    if (storage) allowance.storageBytes = gbToBytes(storage);
    return act(async () => {
      // the cap that is said is the one the service answers with
      const r = await post(`${TENANT_URL}/members/patch`, { userId, allowance }), now = capWords(r?.member?.allowance || allowance);
      return now ? `${who} is capped at ${now}.` : `${who} is on the plan limit.`;
    }, { id: userId, el: btn, word: 'Saving the cap…', status: `Saving the cap for ${who}…` });
  },
  invite: (btn) => {
    const box = document.getElementById('tmInviteEmail'), email = (box?.value || '').trim();
    const role = document.getElementById('tmInviteRole')?.value || 'member';
    if (!email) { refuse('invites', '', 'Enter an email address.', 'tmInviteEmail'); return; }
    return act(async () => {
      tm.lastInvite = await post(`${TENANT_URL}/invites`, { email, role });
      // sent: the form is empty for the next one, unless another address is already typed
      const now = document.getElementById('tmInviteEmail'), picked = document.getElementById('tmInviteRole');
      if (now && now.value.trim() === email) { now.value = ''; if (picked) picked.value = 'member'; }
    }, { card: 'invites', fallback: 'The invite could not be sent.', el: btn, word: 'Sending…', status: `Sending the invite to ${email}…` });
  },
  'confirm-withdraw': (btn, { who }) => {
    const inviteId = btn.dataset.invite || '';
    return act(async () => {
      await post(`${TENANT_URL}/invites/revoke`, { inviteId });
      if (tm.lastInvite?.invite?.inviteId === inviteId) tm.lastInvite = null;
      return `The invite to ${who} is withdrawn: its link no longer works.`;
    }, { card: 'invites', id: inviteId, el: btn, word: 'Withdrawing…', status: `Withdrawing the invite to ${who}…` });
  },
  'copy-link': (btn) => copyLink(btn)
};

/* The Tenants desk's row actions (operators): Repair, and the community standards (2026-09-24), the operator's window for
 * this environment, which reloads the desk after an action; the row's button waits while the window's code loads. */
const TENANT_ACTIONS = {
  repair: (tb) => repairTenant(tb),
  'real-orders': (tb) => toggleRealOrders(tb),
  'licensing-reset': (tb) => resetLicensing(tb),
  'bandwidth-reset': (tb) => resetBandwidth(tb),
  conduct: (tb) => {
    const done = busy(tb, 'Opening…');
    import('./conductDesk.js')
      .then(m => m.openConduct({ environmentId: tb.dataset.env, deps: D, onChange: () => { const main = document.getElementById('acctMain'); if (main && document.getElementById('tnBody')) renderTenants(main, D); } }))
      .catch(() => D.showError('tnError', 'Could not open Community standards. Reload and try again.'))
      .finally(() => done());
  }
};
const handlerOf = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null);

export function bindTeamActions(deps) {
  if (bindTeamActions._bound) return;
  bindTeamActions._bound = true;
  D = D || deps;
  // a press on a list's filter, or on List or Cards, draws the team again with what is typed and what is open as it was
  watchList(MEMBERS_LIST, paint); watchList(INVITES_LIST, paint);

  document.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tenant-action]');
    if (tb) {
      e.preventDefault();
      if (!tb.disabled) handlerOf(TENANT_ACTIONS, tb.dataset.tenantAction)?.(tb);
      return;
    }
    const btn = e.target.closest('[data-team-action]');
    if (!btn) return;
    e.preventDefault();
    const a = btn.dataset.teamAction;
    const run = handlerOf(TEAM_ACTIONS, a);
    if (!run) return;
    // one change at a time: a request control pressed while another is out does nothing (it is disabled, saying why)
    if (REQUEST_ACTIONS.has(a) && (teamBusy() || btn.disabled)) return;
    run(btn, { userId: btn.dataset.user || '', who: btn.dataset.email || 'this person' });
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'tmSwitch') {
      // the picker is disabled while a change is out; should a change still arrive, the team in view stays
      if (teamBusy()) { e.target.value = tm.teamId || tm.view?.tenant?.environmentId || e.target.value; return; }
      tm.teamId = e.target.value || '';
      tm.lastInvite = null; tm.open = null; tm.said = null; tm.scopesSaved = '';
      if (tm.scopesSaveError?.seen) tm.scopesSaveError = null;
      remember();
      // the picker waits for the team it names, saying so (the tab paints the team anew on the answer)
      const done = busy(e.target, 'Loading the team…');
      loadTeam().finally(done);
      return;
    }
    const sel = e.target.closest?.('[data-team-role]');
    if (sel) {
      const userId = sel.dataset.teamRole, to = sel.value, m = tm.members.find(x => x.userId === userId);
      if (!m) return;
      if (teamBusy()) { sel.value = m.role; return; }
      if (to === m.role) return;
      // licensing L5d: a seat role moved to viewer loses its seat and mailbox; the picker goes back and the row asks first
      if (to === 'viewer') { if (isOpen('viewer', userId)) paint(); else openLine('viewer', userId, sel); return; }
      act(async () => { const r = await post(`${TENANT_URL}/members/patch`, { userId, role: to }); return `${m.email} is ${A_ROLE[r?.member?.role] || A_ROLE[to]} now.`; },
        { id: userId, el: sel, word: 'Saving…', status: `Changing the role of ${m.email} to ${cap(to)}…`, role: { userId, to } });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    // Enter in a box presses its own button, once: a second one while the request is out does nothing (the button is disabled)
    const press = a => { e.preventDefault(); document.querySelector(`#tmBody [data-team-action="${a}"]`)?.click(); };
    if (e.target.id === 'tmInviteEmail') press('invite');
    else if (e.target.id === 'tmNameInput') press('rename-save');
    else if (e.target.matches?.('.tm-cap input')) press('allow-save');
  });
}

/* ================================================================
   TENANTS (operators only; the server re-checks every call)
   ================================================================ */

/** The desk's storage cell: used against the allowance when provisioned, else the phase. */
function storageCell(t) {
  const e = D.escapeHtml;
  const phase = String(t.phase || (t.provisioned ? 'READY' : '')).toUpperCase();
  const s = t.storage || {};
  if (phase === 'READY') {
    const dn = Number(t.domains?.count || 0);
    return `<span class="adm-num">${e(gb(s.usedBytes) || '0 GB')} / ${e(gb(s.limitBytes) || gb(t.limits?.storageBytes) || '')}</span><div class="adm-muted">ready${dn ? `, ${e(String(dn))} domain${dn === 1 ? '' : 's'}` : ''}</div>`;
  }
  if (phase === 'PROVISIONING') return `<span class="acct-tag is-pending">provisioning</span>${t.provisionNote ? `<div class="adm-muted cell-ellip" title="${e(t.provisionNote)}">${e(t.provisionNote)}</div>` : ''}`;
  if (phase === 'SUSPENDED') return `<span class="acct-tag is-bad">suspended</span><div class="adm-muted">${e(gb(s.usedBytes) || '0 GB')} held</div>`;
  return '<span class="acct-tag">team only</span>';
}
/** Repair makes sense for a paid, active owner whose environment is not READY. */
function repairable(t) {
  return String(t.tier || 'free') !== 'free'
    && String(t.phase || (t.provisioned ? 'READY' : '')).toUpperCase() !== 'READY'
    && String(t.ownerStatus || 'ACTIVE').toUpperCase() === 'ACTIVE'
    && !!t.ownerUserId;
}
async function repairTenant(btn) {
  const name = btn.dataset.name || 'this team';
  if (!armed(btn, 'Run it?', { keep: 'Do not run it' })) return;
  D.showError('tnError', '');
  const done = busy(btn, `Running provisioning for ${name}…`);
  try {
    const r = await D.apiFetch(PROVISION_URL, { method: 'POST', body: JSON.stringify({ userId: btn.dataset.user }) });
    const main = document.getElementById('acctMain');
    if (main) await renderTenants(main, D);
    if (r.status !== 'READY') D.showError('tnError', `${name}: ${r.note || r.nextAction?.message || r.status}`);
  } catch (ex) {
    D.showError('tnError', ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Provisioning did not run.')));
  } finally { done(); }
}

/* THE REAL ORDERS SWITCH (Part 1 close-out, 2026-09-24; backend auth/realOrders.js, v1/admin/real-orders). The dev lane
 * runs Pax8 in test mode: every order is validated and nothing is placed at Microsoft. To prove the first real order
 * without flipping the whole lane, the operator arms ONE environment from this desk: its orders are placed and charged at
 * Microsoft, every other environment stays in test mode, and the live lane is untouched (there every order is already
 * real, so the desk shows no switch). The button asks in words, naming the environment and that Pax8 bills PragOptics,
 * and acts on the second press (cards.js armed()); the server takes the environment id twice and refuses a mismatch, a
 * second armed environment, and any lane but dev. Off asks its own question. A subscriber never sees any of this. */
function tnFlash(text) {
  const el = document.getElementById('tnFlash');
  if (!el) return;
  el.textContent = text || '';
  el.hidden = !text;
}
/** The line above the desk on the dev lane: the lane's note, and which environment is armed now, if any. */
function tenantLineHtml(t) {
  const m = t.microsoft;
  if (!m) return '';
  const e = D.escapeHtml;
  const state = m.connected ? 'connected' : m.madeByPlatform ? (m.tenantId ? 'made; waiting for the owner to connect' : 'ordered; waiting for Microsoft') : (m.tenantId ? 'not connected' : 'named');
  const cls = m.connected ? 'is-verified' : 'is-pending';
  const mode = m.connected && m.accessMode ? ` <span class="acct-tag ${m.accessMode === 'app' ? 'is-verified' : 'is-bad'}" title="${m.accessMode === 'app' ? "App consent: an app-only token on the customer's permanent consent; it does not expire with GDAP" : 'On-behalf-of: the removed partner path; reconnect this tenant through the wizard'}">access: ${e(m.accessMode)}</span>` : '';
  return `<div class="adm-muted tn-ms"><span class="acct-tag ${cls}">tenant: ${e(state)}</span>${mode} <span class="ev-code">${e(m.name)}</span></div>`;
}

function realOrdersLineHtml(d, rows) {
  const ro = d?.realOrders;
  if (!ro?.available) return '';
  const e = D.escapeHtml;
  const on = rows.find(t => t.realOrders?.armed);
  // the panel's own card (2026-09-28): the armed environment in the summary, the lane's note and the facts in the body
  const body = `
    <p class="acct-card-note">${e(ro.note || '')}</p>
    ${on ? `
    <div class="lic-facts">
      <div class="lic-fact"><span class="lic-k">Armed now</span><span class="lic-v">${e(on.organizationName || on.ownerEmail || 'Unnamed')} <span class="ev-code">${e(String(on.environmentId).slice(0, 8))}</span></span></div>
      ${on.realOrders.armedBy ? `<div class="lic-fact"><span class="lic-k">By</span><span class="lic-v">${e(on.realOrders.armedBy)}</span></div>` : ''}
      ${on.realOrders.armedAt ? `<div class="lic-fact"><span class="lic-k">Since</span><span class="lic-v">${e(D.fmtDate(on.realOrders.armedAt))}</span></div>` : ''}
    </div>
    <p class="lic-hint">Turn it off from its row when the proof is done.</p>` : '<p class="lic-hint">No environment is armed. The dollar switch on a row arms it.</p>'}`;
  return `<div class="ev-cards tn-desk-cards">${cardHtml({ key: 'tenants:real-orders', icon: 'dollar', title: 'Real orders', summary: e(on ? `armed: ${on.organizationName || on.ownerEmail || 'Unnamed'}` : 'no environment armed'), body, open: false })}</div>`;
}
/** The row's switch, on the dev lane only: the button that turns real orders on for this environment, or off again. */
function realOrdersBtnHtml(t, available) {
  if (!available) return '';
  const e = D.escapeHtml;
  const on = !!t.realOrders?.armed;
  const name = t.organizationName || t.ownerEmail || 'this environment';
  // money, so a dollar sign, on and off (Cameron, 2026-09-28); the armed state is told by the red is-danger look and the row's tag
  return iconBtn({ tenant: 'real-orders' }, 'dollar',
    on ? `Real orders are on for ${name}: turn them off` : `Turn on real orders for ${name}: its orders are placed at Pax8 and billed to PragOptics`,
    `data-env="${e(t.environmentId)}" data-name="${e(name)}" data-real="${on ? '1' : '0'}"`, on ? 'is-danger' : '');
}
/** The row's Start licensing over (2026-10-05): the wizard starts at step one on the same account; the server refuses while a real Pax8 subscription is live. */
function licensingResetBtnHtml(t) {
  if (!t.microsoft) return '';
  const e = D.escapeHtml;
  const name = t.organizationName || t.ownerEmail || 'this environment';
  return iconBtn({ tenant: 'licensing-reset' }, 'undo',
    `Start licensing over for ${name}: clears its licensing account link, agreement, tenant name and test-lane lines so the wizard starts at step one; refused while a real Pax8 subscription is live`,
    `data-env="${e(t.environmentId)}" data-name="${e(name)}"`, 'is-risky');
}
async function resetLicensing(btn) {
  const id = String(btn.dataset.env || ''), name = btn.dataset.name || 'this environment';
  if (!armed(btn, `Start licensing over for ${name}? Its licensing account link, agreement, tenant name and test-lane lines are cleared; a real Pax8 subscription stops it.`)) return;
  D.showError('tnError', ''); tnFlash('');
  const others = [...document.querySelectorAll('#tnBody button')].filter(b => b !== btn);
  const done = busy(btn, `Starting licensing over for ${name}…`, { hold: others, why: 'Wait for the licensing reset to finish' });
  try {
    const d = await D.apiFetch(`${ADMIN_TENANTS_URL}/licensing/reset`, { method: 'POST', body: JSON.stringify({ environmentId: id, expectEnvironmentId: id }) });
    const r = d?.result || {};
    const main = document.getElementById('acctMain');
    if (main && document.getElementById('tnBody')) await renderTenants(main, D);
    tnFlash(`${name} starts licensing over: ${r.linesCanceled || 0} test-lane line${r.linesCanceled === 1 ? '' : 's'} ended, ${r.billItemsRemoved || 0} off the bill, ${r.itemsClosed || 0} desk item${r.itemsClosed === 1 ? '' : 's'} closed. Its wizard begins at step one.`);
  } catch (ex) {
    D.showError('tnError', ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Licensing was not reset. Nothing changed.')));
  } finally { done(); }
}
/* RESET BANDWIDTH (2026-12-07, Cameron: "i need a bandwidth reset for users that i can reset for them from the admin
 * panel"; backend auth/bandwidthReset.js). The platform admin's press on a row: this month counts from now, the notices
 * start over, and a site paused for bandwidth comes back at once (never a lane held for the community standards). The
 * plan and its allowance stay as they are. Two presses, the environment named twice to the server, as Start licensing over. */
async function resetBandwidth(btn) {
  const id = String(btn.dataset.env || ''), name = btn.dataset.name || 'this environment';
  if (!armed(btn, btn.dataset.paused === '1' ? `Reset this month's bandwidth for ${name}? It counts from now and its paused sites come back.` : `Reset this month's bandwidth for ${name}? It counts from now.`)) return;
  D.showError('tnError', ''); tnFlash('');
  const others = [...document.querySelectorAll('#tnBody button')].filter(b => b !== btn);
  const done = busy(btn, `Resetting the bandwidth of ${name}…`, { hold: others, why: 'Wait for the bandwidth reset to finish' });
  try {
    const d = await D.apiFetch(`${ADMIN_TENANTS_URL}/bandwidth/reset`, { method: 'POST', body: JSON.stringify({ environmentId: id, expectEnvironmentId: id }) });
    const main = document.getElementById('acctMain');
    if (main && document.getElementById('tnBody')) await renderTenants(main, D);
    tnFlash(bandwidthResetDone(d?.result || {}, name));
  } catch (ex) {
    D.showError('tnError', ex?.sessionInvalidated ? '' : ex?.status === 404 && !ex?.data?.code
      ? 'The bandwidth reset is not on this lane yet. Deploy the backend that carries it, then press it again.'
      : (ex?.data?.error || D.friendlyError(ex, 'The bandwidth was not reset. Nothing changed.')));
  } finally { done(); }
}
async function toggleRealOrders(btn) {
  const id = String(btn.dataset.env || ''), name = btn.dataset.name || 'this environment';
  // data-real is the switch's own state: cards.js armed() uses data-armed for its press-again state, and the two clashed
  // (every confirmed press read "already on" and turned real orders OFF; seen on the pane 2026-09-28)
  const on = btn.dataset.real !== '1';
  // two presses: the first opens the question, naming the environment and the charge; the second acts
  if (!armed(btn, on ? `Real orders for ${name}? Pax8 bills PragOptics for what it orders.` : `Turn off real orders for ${name}?`)) return;
  D.showError('tnError', ''); tnFlash('');
  const others = [...document.querySelectorAll('#tnBody button')].filter(b => b !== btn);
  const done = busy(btn, on ? `Turning on real orders for ${name}…` : `Turning off real orders for ${name}…`, { hold: others, why: 'Wait for the real orders change to finish' });
  try {
    // the environment is named twice on purpose: the server refuses an id that does not match itself
    const d = await D.apiFetch(`${REAL_ORDERS_URL}/${on ? 'on' : 'off'}`, { method: 'POST', body: JSON.stringify(on ? { environmentId: id, expectEnvironmentId: id } : { environmentId: id }) });
    const nowOn = !!d?.view?.armed;
    const main = document.getElementById('acctMain');
    if (main && document.getElementById('tnBody')) await renderTenants(main, D);
    tnFlash(nowOn
      ? `${name} now places real orders through Pax8, and Pax8 bills PragOptics for them. Every other environment stays in test mode. Turn it off when the proof is done.`
      : `${name} is back in test mode: nothing is ordered at Microsoft.`);
  } catch (ex) {
    D.showError('tnError', ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, on ? 'Real orders were not turned on. Nothing changed.' : 'Real orders were not turned off. Nothing changed.')));
  } finally { done(); }
}

export async function renderTenants(main, deps) {
  D = deps;
  const e = D.escapeHtml;
  main.innerHTML = `
    <header class="adm-sec-head">
      <h2 class="adm-sec-title">Tenants ${explainLink('tenants', 'How this desk works')}</h2>
      <div class="adm-toolbar">
        <select class="adm-select" id="tnStatus" aria-label="Which environments to show" title="A closed account's environment stays paused for the retention window, then the nightly purge removes it">
          <option value="">Open environments</option>
          <option value="CLOSED">Closed</option>
          <option value="ALL">All</option>
        </select>
      </div>
    </header>
    <p class="adm-error" id="tnError" hidden></p>
    <p class="na-flash" id="tnFlash" role="status" aria-live="polite" hidden></p>
    <div id="tnBody"><p class="adm-note">Loading…</p></div>
  `;
  const host = document.getElementById('tnBody');
  try {
    const d = await D.apiFetch(ADMIN_TENANTS_URL);
    const rows = d.tenants || [];
    if (!rows.length) { host.innerHTML = `<p class="adm-empty">No tenants yet. The first paying owner to open Team creates one.</p>`; return; }
    const realOrdersOn = !!d.realOrders?.available;
    // a closed account's environment stays paused for the retention window, then the purge removes it; the desk reads open
    // environments by default and keeps the closed ones under their own filter, as the Users desk does (2026-10-04)
    const isClosed = (t) => String(t.ownerStatus || '').toUpperCase() === 'CLOSED';
    const pick = (mode) => mode === 'ALL' ? rows : mode === 'CLOSED' ? rows.filter(isClosed) : rows.filter(t => !isClosed(t));
    // the row's hold tag: a community-standards hold, or the sites a closing took down (never called a hold)
    const holdTag = (t) => {
      const c = t.conduct || {};
      if (!(c.held || c.sitesHeld?.live || c.sitesHeld?.sandbox)) return '';
      if (c.held) return '<div><span class="acct-tag is-bad" title="Suspended for the community standards">held</span></div>';
      if (isClosed(t)) return '<div><span class="acct-tag is-pending" title="Its published sites came down when the account closed">sites down</span></div>';
      return '<div><span class="acct-tag is-bad" title="Sites taken down for the community standards">held</span></div>';
    };
    // THE TENANTS ARE THE PANEL'S LIST (2026-12-07, recordList.js): open environments, then the closed ones when the desk
    // shows them, each group with its count, List or Cards, the desk's own buttons in view. Every tag, figure and button
    // is the one the plain table carried; a hold now sits with the team's name, where it is read first.
    const month = new Date().toISOString().slice(0, 7);   // the bandwidth month is the calendar month, UTC (backend egressWatch.js)
    const marksOf = (t) => `${t.realOrders?.armed ? '<span class="acct-tag is-bad" title="Real orders are on: this environment\'s orders are placed at Pax8 and billed to PragOptics">real orders</span>' : ''}${holdTag(t).replace(/^<div>|<\/div>$/g, '')}`;
    const tableHtml = (list, mode) => !list.length
      ? `<p class="adm-empty">${mode === 'CLOSED' ? 'No closed environments.' : 'No open environments.'}</p>`
      : `${recordListHtml({
        name: 'admin-tenants', noun: 'environments',
        columns: [
          // the team's name is the one long text: its column takes the width the others leave and clips, whole in its tooltip
          { head: 'Team', card: false, cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: t => `<span class="ev-label-main" title="${e(t.organizationName || 'Unnamed')} (${e(t.environmentId)})">${e(t.organizationName || 'Unnamed')}</span> ${marksOf(t)}<span class="ev-label-sub"><code>${e(String(t.environmentId).slice(0, 8))}</code> · since ${e(D.fmtDate(t.createdAt))}</span>${tenantLineHtml(t)}` },
          { head: 'Environment id', table: false, cell: t => `<code>${e(String(t.environmentId).slice(0, 8))}</code>` },
          { head: 'Owner', clip: true, tip: t => t.ownerEmail || '', cell: t => `${e(t.ownerEmail || '')}${t.ownerStatus && t.ownerStatus !== 'ACTIVE' ? ` <span class="acct-tag is-pending">${e(String(t.ownerStatus).toLowerCase())}</span>` : ''}` },
          // an environment's Notify (PO-0121) under its plan in the table, its own fact on the cards: the sender, today, held
          { head: 'Plan', cell: t => `${tierBadge(t.tier)}${notifyLine(t, e)}`, cardCell: t => tierBadge(t.tier) },
          { head: 'Notify', table: false, cell: t => notifyCell(t, e) },
          // this month's bandwidth against the allowance, and the pause (2026-12-07): a line under Storage in the table (a column
          // of its own did not fit a 1400px window), its own fact on the cards
          { head: 'Storage', cls: 'ev-label-wrap', cell: t => `${storageCell(t)}${tenantBandwidthLine(t, { month })}`, cardCell: t => storageCell(t) },
          { head: 'Bandwidth', table: false, cell: t => tenantBandwidthCell(t, { month }) },
          { head: 'Seats', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: t => `${e(String(t.seats?.used ?? 0))} / ${e(String(t.seats?.limit ?? 0))}${Number(t.seats?.pending) ? `<span class="ev-label-sub">+${e(String(t.seats.pending))} pending</span>` : ''}` },
          { head: 'Members', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: t => `${e(String(t.members ?? 0))}${Number(t.viewers) ? `<span class="ev-label-sub">${e(String(t.viewers))} viewer${t.viewers === 1 ? '' : 's'}</span>` : ''}` },
          { head: 'Created', table: false, cell: t => e(D.fmtDate(t.createdAt)) }   // in the table it sits under the team's name, so the columns fit the page
        ],
        groups: [{ key: 'open', heading: 'Open', rows: list.filter(t => !isClosed(t)) }, { key: 'closed', heading: 'Closed', rows: list.filter(isClosed) }].filter(g => g.rows.length),
        title: t => e(t.organizationName || 'Unnamed'), marks: marksOf,
        actions: t => `<span class="act-row">${repairable(t) ? iconBtn({ tenant: 'repair' }, 'tool', 'Repair: run provisioning', `data-user="${e(t.ownerUserId)}" data-name="${e(t.organizationName || t.ownerEmail || 'this team')}"`) : ''}${iconBtn({ tenant: 'conduct' }, 'shield', 'Community standards', `data-env="${e(t.environmentId)}"`)}${realOrdersBtnHtml(t, realOrdersOn)}${bandwidthResetButton(t, { month, admin: !!D.isAdmin?.(), iconBtn })}${licensingResetBtnHtml(t)}</span>`
      })}
      ${d.truncated ? `<p class="adm-note">Showing the first ${rows.length}.</p>` : ''}`;
    const sel = document.getElementById('tnStatus');
    const mode = () => String(sel?.value || '');
    host.innerHTML = `${realOrdersLineHtml(d, rows)}<div id="tnTable">${tableHtml(pick(mode()), mode())}</div>`;
    watchList('admin-tenants', () => { const t = document.getElementById('tnTable'); if (t) t.innerHTML = tableHtml(pick(mode()), mode()); });
    if (sel && !sel.dataset.bound) {
      sel.dataset.bound = '1';
      sel.addEventListener('change', () => { const t = document.getElementById('tnTable'); if (t) t.innerHTML = tableHtml(pick(mode()), mode()); });
    }
  } catch (ex) {
    host.innerHTML = '';
    if (ex?.status === 404) { host.innerHTML = `<p class="adm-empty">The tenant routes are not on this lane yet. Deploy the backend that carries them, then reload.</p>`; return; }
    D.showError('tnError', D.friendlyError(ex, 'Could not load tenants.'));
  }
}
