// src/account/customerLists.js
//
// THE CUSTOMERS' LISTS (2026-12-07, Cameron: every table at the look of the Shippo label list, on both layers; this is
// the layer a customer and their team see). A person's purchases from PragOptics, the grouping of a team's people, and
// an environment's API keys and connected accounts, drawn with the panel's shared list (recordList.js). This file draws; it
// reads nothing. The
// formats and tags are the panel's own and arrive in `h`; the icon buttons are the panel's one copy in cards.js.

import { esc, dayHere } from '../ui/words.js';
import { recordListHtml, listFilter, rowsDrawn } from './recordList.js';
import { iconBtn, ico } from './cards.js';

/* the pieces a row is drawn with; the builds pages draw theirs with the same ones (buildsDesk.js) */
export const dash = '<span class="adm-muted">—</span>';
export const sub = text => (text ? `<span class="ev-label-sub">${esc(text)}</span>` : '');
/** A group with its rows' icons (icons(row) is '' where there is none to press): a group where no row has one has no actions column. */
export const withIcons = (group, icons) => ({ ...group, actions: group.rows.some(r => icons(r)) ? r => `<span class="act-row">${icons(r)}</span>` : null });

/* ---------- Shop purchases: what the person bought from PragOptics ---------- */

const ORDER_STATES = [['shipped', 'On the way'], ['preparing', 'Being prepared'], ['delivered', 'Delivered'], ['refunded', 'Refunded or returned'], ['unpaid', 'Payment not completed'], ['closed', 'Closed']];
function orderState(o) {
  const s = String(o?.status || '').toUpperCase();
  if (s === 'SHIPPED') return 'shipped';
  if (s === 'PAID' || s === 'LABEL_PURCHASED') return 'preparing';
  if (s === 'DELIVERED') return 'delivered';
  if (['REFUNDED', 'PARTIALLY_REFUNDED', 'RETURNED'].includes(s)) return 'refunded';
  if (['PENDING_PAYMENT', 'PAYMENT_FAILED'].includes(s)) return 'unpaid';
  return 'closed';   // a status this page does not know is never shown as on its way
}
/** The purchases by where each stands, what is moving first; a state with no purchase is left out. */
export function myOrderGroups(orders) {
  const list = Array.isArray(orders) ? orders : [];
  return ORDER_STATES.map(([key, heading]) => ({ key, heading, rows: list.filter(o => orderState(o) === key) })).filter(g => g.rows.length);
}
/** orders: GET v1/orders/mine; h: { fmtDate, fmtDay, usd, linesLabel, statusPill, safeUrl, carrierWords }. */
export function myOrdersHtml({ orders, view = '', h } = {}) {
  const list = Array.isArray(orders) ? orders : [];
  if (!list.length) return '<p class="acct-empty">No orders on this account yet.</p>';
  const number = o => { const url = h.safeUrl(o.trackingUrl); return url ? `<a class="acct-inline-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(o.trackingNumber)}</a>` : `<code>${esc(o.trackingNumber)}</code>`; };
  // the carrier's latest word under the number, and the journey (the map and the scans) one press away where the order carries it
  const tracking = o => {
    if (!o.trackingNumber) return dash;
    const word = o.shipmentStatus ? `${h.carrierWords(o.shipmentStatus)}${o.lastTrackUpdateAt ? ` · ${h.fmtDay(o.lastTrackUpdateAt)}` : ''}` : '';
    return `${number(o)}${sub(word)}`;
  };
  return recordListHtml({
    name: 'my-orders', noun: 'orders', view,
    columns: [
      { head: 'Date', card: false, cls: 'adm-muted', cell: o => esc(h.fmtDate(o.createdAt)) },
      { head: 'Items', cls: 'ev-label-fill', headCls: 'ev-label-fill', cell: o => `<span title="${esc(h.linesLabel(o.lines))}">${esc(h.linesLabel(o.lines))}</span>`, cardCell: o => esc(h.linesLabel(o.lines)) },
      { head: 'Total', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: o => `${esc(h.usd(o.totalCents))}${Number(o.taxCents) > 0 ? sub(`incl. ${h.usd(o.taxCents)} tax`) : ''}` },
      { head: 'Status', cell: o => h.statusPill(o.status) },
      { head: 'Tracking', cell: tracking }
    ],
    groups: myOrderGroups(list),
    title: o => esc(h.fmtDate(o.createdAt)),
    actions: o => `<span class="act-row">${o.trackingNumber && o.tracking ? `<button class="btn btn-sm" type="button" data-order-journey="${esc(o.orderId)}">View journey</button>` : ''}</span>`
  });
}

/* ---------- Billing: what the account's sites served in each closed month ---------- */

export const MONTHS_LIST = 'bandwidth-months';
const figure = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
/**
 * Where a closed month stands, from the figures of GET v1/usage/bandwidth: its sites were paused in it, it went past the
 * allowance and they stayed up, it stayed within it, or it is still being counted (the first pass of a new month writes what
 * the closed one is held against).
 */
export function monthStanding(m) {
  if (m?.paused) return { state: 'paused', word: 'sites paused', tone: 'is-bad' };
  if (figure(m?.overageBytes) > 0) return { state: 'past', word: 'past allowance', tone: 'is-pending' };
  if (figure(m?.allowanceBytes) > 0) return { state: 'within', word: 'within allowance', tone: 'is-quiet' };
  return { state: 'open', word: 'being counted', tone: 'is-quiet' };
}
// how a month's charge was billed (backend auth/bandwidthPayg.js); a word this page does not know is left out
const CHARGED_HOW = { 'invoice-item': 'with the plan', invoice: 'invoiced', carried: 'on a later invoice' };
/**
 * rows: the history of that answer, newest first, at least one. free: a Free account is never charged (no pay as you go), so
 * its list has no Charged column, unless a month was charged before the move to Free or still waits to be. h: { month(ym), size(bytes), of(bytes)
 * for the allowance, cents }. What went past the allowance stands under what was served, so a charge is in view beside it.
 */
export function monthsListHtml({ rows, free = false, view = '', h } = {}) {
  const list = Array.isArray(rows) ? rows : [], tag = m => tagOf(monthStanding(m));
  const past = m => figure(m.overageBytes), held = m => figure(m.allowanceBytes), least = 0.05 * 1024 ** 3;   // sizes are shown to a tenth of a GB
  const num = { headCls: 'adm-num', cls: 'ev-label-number adm-num' };
  const against = m => (past(m) >= least ? `${h.size(past(m))} past ${h.of(held(m))}` : past(m) > 0 ? `just past ${h.of(held(m))}` : held(m) > 0 ? `of ${h.of(held(m))}` : '');
  const waits = m => figure(m.waitingCents);   // past the allowance with pay as you go on, and not billed yet
  const charged = m => (figure(m.chargedCents) > 0 ? `<span class="ev-label-main">${esc(h.cents(m.chargedCents))}</span>${sub(CHARGED_HOW[m.billing])}` : waits(m) > 0 ? `${esc(h.cents(waits(m)))}${sub('not charged yet')}` : monthStanding(m).state === 'open' ? dash : `<span class="adm-muted">${past(m) > 0 ? 'Not charged' : 'None'}</span>`);
  // the platform's reset of a month's count: when, and what it took out. An answer without the day still shows it in its figures:
  // more was served than the allowance and what is past it add up to
  const uncounted = m => held(m) > 0 && figure(m.bytes) - past(m) - held(m) >= least;
  const resetWords = m => {
    const on = dayHere(m.resetAt), out = figure(m.resetBytes);
    if (!on) return uncounted(m) ? 'Part of this month has not counted against the allowance.' : '';
    return `PragOptics reset this month's count on ${on}.${out >= least ? ` The ${h.size(out)} served before that doesn't count against the allowance.` : ''}`;
  };
  return recordListHtml({
    name: MONTHS_LIST, noun: 'months', view,
    columns: [
      { head: 'Month', card: false, cell: m => `<span class="ev-label-main">${esc(h.month(m.month))}</span>` },
      { head: 'Status', card: false, cell: tag },
      { head: 'Served', ...num, cell: m => `${esc(h.size(m.bytes))}${sub(against(m))}` },
      ...(!free || list.some(m => figure(m.chargedCents) > 0 || waits(m) > 0) ? [{ head: 'Charged', ...num, cell: charged }] : [])
    ],
    groups: [{ key: 'months', heading: '', rows: list }],
    title: m => esc(h.month(m.month)), marks: tag,
    under: m => { const text = resetWords(m); return [{ kind: 'uncounted', html: text ? `<p class="ev-note">${esc(text)}</p>` : '' }]; }
  });
}

/* ---------- Team: the people, and the invites sent ---------- */

/** The Team section's two lists, by name, for the panel's list controls (listControls.js). */
export const MEMBERS_LIST = 'team-members', INVITES_LIST = 'team-invites';
export const tagOf = s => `<span class="acct-tag ${s.tone}">${esc(s.word)}</span>`;
/** Where a person stands on the team, said once: their group, their tag, the card's count. The service turns away a suspended person and nobody else on the team (resolveTenantContext). */
export function memberStanding(m) {
  return String(m?.status || '').toUpperCase() === 'SUSPENDED' ? { state: 'suspended', word: 'suspended', tone: 'is-pending' } : { state: 'active', word: 'active', tone: 'is-verified' };
}
/** A team's people by standing: those who can work, then those suspended; a group with nobody is left out. */
export function memberGroups(members) {
  const list = Array.isArray(members) ? members : [];
  return [['active', 'Active'], ['suspended', 'Suspended']].map(([key, heading]) => ({ key, heading, rows: list.filter(m => memberStanding(m).state === key) })).filter(g => g.rows.length);
}
/** The filter the people stand on: everyone, until one of the two states is chosen; with nobody suspended there is nothing to choose. */
function memberFilter(groups, filter = '') {
  const asked = filter || listFilter(MEMBERS_LIST, 'all');
  return groups.some(g => g.key === 'suspended') && groups.some(g => g.key === asked) ? asked : 'all';
}
/** The people in view under the filter as it stands, in the order they are drawn: a press on one who is not in view is answered elsewhere. */
export function membersShown(members, filter = '') {
  const groups = memberGroups(members), chosen = memberFilter(groups, filter);
  return groups.filter(g => chosen === 'all' || g.key === chosen).flatMap(g => rowsDrawn(MEMBERS_LIST, g));
}
/**
 * rows: the people of GET v1/tenant/members in the order they are shown. h is the Team section's own: note(m) the quieter words
 * beside a person (text), role(m) their role or the picker that changes it (already escaped), allowance(m) (text), the icons a
 * person may press on them (none: '', and a group where nobody has one has no actions column), and under.
 */
export function membersListHtml({ rows, filter = '', view = '', h } = {}) {
  const list = Array.isArray(rows) ? rows : [], groups = memberGroups(list), chosen = memberFilter(groups, filter);
  return recordListHtml({
    name: MEMBERS_LIST, noun: 'people', view,
    filters: groups.some(g => g.key === 'suspended') ? [...groups.map(g => ({ value: g.key, text: g.heading, count: g.rows.length })), { value: 'all', text: 'All', count: list.length }] : null, filter: chosen,
    columns: [
      { head: 'Person', card: false, clip: true, tip: m => m.email, cell: m => `<span class="ev-label-main">${esc(m.email)}</span>${sub(h.note(m))}` },
      { head: 'Role', cell: h.role },
      { head: 'Status', card: false, cell: m => `${tagOf(memberStanding(m))}${m.seat ? '' : sub('no seat')}` },
      { head: 'Seat', table: false, cell: m => (m.seat ? 'Has a seat' : 'No seat') },
      { head: 'Allowance', cls: 'ev-label-fill', cell: m => esc(h.allowance(m)) }
    ],
    groups: groups.filter(g => chosen === 'all' || g.key === chosen).map(g => withIcons(g, h.actions)),
    title: m => `${esc(m.email)}${h.note(m) ? ` <span class="adm-muted">(${esc(h.note(m))})</span>` : ''}`, marks: m => tagOf(memberStanding(m)), under: h.under
  });
}

const INVITE_WORDS = { PENDING: ['pending', 'pending', 'is-pending'], ACCEPTED: ['past', 'accepted', 'is-verified'], EXPIRED: ['past', 'expired', 'is-quiet'], REVOKED: ['past', 'withdrawn', 'is-quiet'] };
/** Where an invite stands (the service's inviteState): waiting for the person, or over and how. A status this page does not know is never shown as waiting. */
export function inviteStanding(i) {
  const s = String(i?.status || '').toUpperCase(), [state, word, tone] = INVITE_WORDS[s] || ['past', s.toLowerCase() || 'closed', 'is-quiet'];
  return { state, word, tone };
}
export function inviteGroups(invites) {
  const list = Array.isArray(invites) ? invites : [];
  return [['pending', 'Pending', 'No invite is waiting.'], ['past', 'Past', 'No past invites.']].map(([key, heading, empty]) => ({ key, heading, empty, rows: list.filter(i => inviteStanding(i).state === key) }));
}
function inviteFilter(groups, filter = '') {
  const asked = filter || listFilter(INVITES_LIST, 'pending');
  return groups[1].rows.length && ['pending', 'past', 'all'].includes(asked) ? asked : 'pending';
}
/** The invites in view under the filter as it stands, in the order they are drawn. */
export function invitesShown(invites, filter = '') {
  const groups = inviteGroups(invites), chosen = inviteFilter(groups, filter);
  return groups.filter(g => chosen === 'all' || g.key === chosen).flatMap(g => rowsDrawn(INVITES_LIST, g));
}
/**
 * rows: the invites of GET v1/tenant/members (an owner or admin gets them), newest first. The list opens on the ones that are
 * waiting; the filter is there once one is past. h: { fmtDate, role(i) (text), actions(i), under(i) }.
 */
export function invitesListHtml({ rows, filter = '', view = '', h } = {}) {
  const list = Array.isArray(rows) ? rows : [], groups = inviteGroups(list), chosen = inviteFilter(groups, filter);
  if (!list.length) return '<p class="acct-empty">No invites sent yet.</p>';
  const past = i => inviteStanding(i).state === 'past';
  return recordListHtml({
    name: INVITES_LIST, noun: 'invites', view,
    filters: groups[1].rows.length ? [...groups.map(g => ({ value: g.key, text: g.heading, count: g.rows.length })), { value: 'all', text: 'All', count: list.length }] : null, filter: chosen,
    columns: [
      { head: 'Invited', card: false, clip: true, tip: i => i.email, cell: i => `<span class="ev-label-main">${esc(i.email)}</span>` },
      { head: 'Role', cell: i => `<span class="acct-tag">${esc(h.role(i))}</span>` },
      { head: 'Status', card: false, cell: i => tagOf(inviteStanding(i)) },
      { head: 'Sent', cls: 'adm-muted', cell: i => (i.createdAt ? esc(h.fmtDate(i.createdAt)) : dash) },
      // the day its link stops working: of no use on one that was accepted or withdrawn before it
      { head: 'Expires', cls: 'ev-label-fill', cell: i => (i.expiresAt && ['pending', 'expired'].includes(inviteStanding(i).word) ? esc(h.fmtDate(i.expiresAt)) : dash) }
    ],
    groups: groups.filter(g => chosen === 'all' || g.key === chosen).map(g => withIcons(g, h.actions)),
    title: i => esc(i.email), marks: i => tagOf(inviteStanding(i)), under: h.under, rowCls: i => (past(i) ? 'ev-muted-row' : '')
  });
}

/* ---------- Environment: API keys ---------- */

/** The Environment section's API keys, by name, for the panel's list controls (listControls.js). */
export const KEYS_LIST = 'env-keys';
/**
 * The keys by standing: active, then revoked. The service refuses a call with any key whose status is not ACTIVE
 * (apiKeyStore.js verify), so a status this page does not know is listed with the revoked keys, never as active.
 */
export function keyGroups(keys) {
  const list = Array.isArray(keys) ? keys : [];
  const active = k => String(k?.status || '').toUpperCase() === 'ACTIVE';
  return [{ key: 'active', heading: 'Active keys', rows: list.filter(active), empty: 'No active keys.' }, { key: 'revoked', heading: 'Revoked keys', rows: list.filter(k => !active(k)), empty: 'No revoked keys.' }];
}
/**
 * keys: GET /environment/keys (null while it loads); me: the signed-in member's userId; canManage: the member may revoke
 * anyone's key (an owner or admin), otherwise only their own; armed: the keyId whose Revoke was pressed once and asks
 * again; h: { fmtDate }. The revoke controls are the Environment section's own data-env-action names.
 */
export function keysListHtml({ keys, me = '', canManage = false, armed = '', filter = '', view = '', h } = {}) {
  if (keys == null) return recordListHtml({ loading: 'Loading keys…' });
  const list = Array.isArray(keys) ? keys : [];
  if (!list.length) return '<p class="acct-empty">No keys yet.</p>';
  const [active, revoked] = keyGroups(list);
  const asked = filter || listFilter(KEYS_LIST, 'active'), chosen = ['active', 'revoked', 'all'].includes(asked) ? asked : 'active';
  const mine = k => !!k.createdBy && k.createdBy === me;
  const actions = k => {
    if (!(String(k.status || '').toUpperCase() === 'ACTIVE' && (mine(k) || canManage))) return '<span class="act-row"></span>';
    const id = `data-key="${esc(k.keyId)}" data-label="${esc(k.label || k.prefix)}"`;
    // no tip on the pressed button: the pointer is on it the moment it changes, and a bubble there covers Keep it (cards.js armed())
    return armed === k.keyId
      ? `<span class="act-row"><button class="btn btn-sm btn-ico is-armed" type="button" data-env-action="key-revoke" ${id} aria-label="Revoke? Every call with it stops. Press again to confirm.">${ico('trash')}<span>Revoke?</span></button>${iconBtn('key-arm-cancel', 'x', 'Keep it', '', 'btn-arm-cancel')}</span>`
      : `<span class="act-row">${iconBtn('key-revoke', 'trash', 'Revoke this key: every call with it stops', id, 'is-risky')}</span>`;
  };
  const label = k => esc(k.label || 'Unlabelled');
  const columns = [
    { head: 'Label', card: false, clip: true, tip: k => k.label || 'Unlabelled', cell: k => `<span class="ev-label-main">${label(k)}</span>` },
    { head: 'Key', cell: k => `<code class="ev-prefix">${esc(k.prefix)}_…</code>` },
    { head: 'Scopes', cell: k => (k.scopes || []).map(s => `<span class="acct-tag">${esc(s)}</span>`).join(' ') || dash },
    { head: 'Made by', clip: true, tip: k => k.createdByEmail || '', cell: k => (k.createdByEmail || mine(k) ? `${esc(k.createdByEmail || '')}${mine(k) ? ' <span class="adm-muted">(you)</span>' : ''}` : dash) },
    { head: 'Last used', cls: 'adm-muted', cell: k => (k.lastUsedAt ? esc(h.fmtDate(k.lastUsedAt)) : 'never') }
  ];
  // a revoked key says the day it stopped working (2026-12-25)
  revoked.columns = [...columns, { head: 'Revoked', cls: 'adm-muted', cell: k => (k.revokedAt ? esc(h.fmtDate(k.revokedAt)) : dash) }];
  return recordListHtml({
    name: KEYS_LIST, noun: 'keys', view,
    filters: [{ value: 'active', text: 'Active', count: active.rows.length }, { value: 'revoked', text: 'Revoked', count: revoked.rows.length }, { value: 'all', text: 'All', count: list.length }], filter: chosen,
    columns,
    groups: chosen === 'all' ? [active, revoked] : chosen === 'revoked' ? [revoked] : [active],
    title: label, marks: k => (String(k.status || '').toUpperCase() === 'ACTIVE' ? '<span class="acct-tag is-verified">active</span>' : `<span class="acct-tag">${esc(String(k.status || 'revoked').toLowerCase())}</span>`),
    actions
  });
}

/* ---------- Environment: connected accounts ---------- */

/** The Environment section's connected accounts, by name, for the panel's list controls (listControls.js). */
export const CONNS_LIST = 'env-connections';
// what needs a person first; then what works; then what is kept as a record
const CONN_STATES = [['off', 'Not working', 'not working'], ['waiting', 'Waiting', 'waiting'], ['connected', 'Connected', 'connected'], ['history', 'History only', 'history only'], ['closed', 'Deleted', 'deleted']];
/** The accounts by where each stands. stateOf(row) is the page's own rule and answers one of the keys above. */
export function connectionGroups(rows, stateOf) {
  const list = Array.isArray(rows) ? rows : [];
  return CONN_STATES.map(([key, heading]) => ({ key, heading, rows: list.filter(c => stateOf(c) === key), empty: 'No account is in this state now.' }));
}
/** The card's one line, from the same groups as the list: "2 connected, 1 waiting". The connected count is said even at none. */
export function connectionCounts(rows, stateOf) {
  const n = Object.fromEntries(connectionGroups(rows, stateOf).map(g => [g.key, g.rows.length]));
  const said = ['connected', 'waiting', 'off', 'history', 'closed'].filter(k => k === 'connected' ? n.connected || !n.closed : n[k]);
  return said.map(k => `${n[k]} ${CONN_STATES.find(s => s[0] === k)[2]}`).join(', ');
}
/**
 * rows: GET /environment/connections, at least one. h is the page's own: fmtDate, and for a row its mark (the provider's tag),
 * kind (words), identity and status (already escaped), its actions, and under (what stands under it, recordList.js).
 * The list opens on every account: one that waits or stopped working is never behind a filter.
 */
export function connectionsListHtml({ rows, stateOf, filter = '', view = '', h } = {}) {
  const list = Array.isArray(rows) ? rows : [], groups = connectionGroups(list, stateOf);
  const asked = filter || listFilter(CONNS_LIST, 'all'), chosen = CONN_STATES.some(s => s[0] === asked) ? asked : 'all';
  const name = c => `${h.mark(c)} ${esc(c.label)}`;
  return recordListHtml({
    name: CONNS_LIST, noun: 'accounts', view,
    filters: [...groups.filter(g => g.rows.length || g.key === chosen).map(g => ({ value: g.key, text: g.heading, count: g.rows.length })), { value: 'all', text: 'All', count: list.length }], filter: chosen,
    columns: [
      { head: 'Account', clip: true, tip: c => c.label, cell: c => `<span class="ev-label-main">${name(c)}</span>${sub(h.kind(c))}`, cardLabel: 'Kind', cardCell: c => esc(h.kind(c)) },
      { head: 'Status', card: false, cell: h.status },
      { head: 'Identity', cls: 'ev-label-fill adm-muted', cell: c => { const who = h.identity(c); return who ? `<span title="${who}">${who}</span>` : dash; }, cardCell: c => h.identity(c) || dash },
      { head: 'Checked', cls: 'adm-muted', cell: c => (c.verifiedAt ? esc(h.fmtDate(c.verifiedAt)) : 'never') }
    ],
    groups: chosen === 'all' ? groups.filter(g => g.rows.length) : groups.filter(g => g.key === chosen),
    title: name, marks: h.status, actions: h.actions, under: h.under,
    rowCls: c => (stateOf(c) === 'off' ? 'ev-muted-row' : ''),
    rowAttrs: c => `data-row="${esc(c.provider)}"`   // another card's link opens this card at the account's row
  });
}

/* ---------- Licensing: the licenses a team bought ---------- */

/** The Licensing section's bought licenses, by name, for the panel's list controls. */
export const LICENSES_LIST = 'lic-licenses';
const LICENSE_STATES = [['setup', 'Being set up'], ['active', 'Active'], ['ending', 'Ending'], ['past', 'Past']];
/** The licenses by where each stands (stateOf is the page's one answer, licenseStanding(l).state). */
export function licenseGroups(rows, stateOf) {
  const list = Array.isArray(rows) ? rows : [];
  return LICENSE_STATES.map(([key, heading]) => ({ key, heading, rows: list.filter(l => stateOf(l) === key) }));
}
/** The filter the list stands on: the one chosen, else the licenses held now; with none held now, everything. */
function licenseFilter(groups, filter = '') {
  const past = groups.find(g => g.key === 'past').rows.length, now = groups.some(g => g.key !== 'past' && g.rows.length);
  const asked = filter || listFilter(LICENSES_LIST, '');
  return !past ? 'now' : ['now', 'past', 'all'].includes(asked) ? asked : now ? 'now' : 'all';
}
const licenseGroupsShown = (groups, chosen) => groups.filter(g => chosen === 'all' || (g.key === 'past') === (chosen === 'past'));
/** The licenses in view under the filter as it stands: a press on one that is not in view is answered at the top of the card. */
export function licensesShown(rows, stateOf, filter = '') {
  const groups = licenseGroups(rows, stateOf);
  return licenseGroupsShown(groups, licenseFilter(groups, filter)).flatMap(g => rowsDrawn(LICENSES_LIST, g));
}
/**
 * rows: the bought licenses of GET /environment/licensing, at least one. h is the page's own: name(l), and for a license its
 * status and price (already escaped), the icons a person may press on it (none: '', and a group where no license has one has
 * no actions column), and under (what stands under it, recordList.js). The filter is there once a license is past: before that
 * everything is in view.
 */
export function licensesListHtml({ rows, stateOf, filter = '', view = '', h } = {}) {
  const groups = licenseGroups(rows, stateOf), chosen = licenseFilter(groups, filter), count = key => licenseGroupsShown(groups, key).reduce((n, g) => n + g.rows.length, 0);
  const shown = licenseGroupsShown(groups, chosen).filter(g => g.rows.length).map(g => withIcons(g, h.actions));
  const given = l => (stateOf(l) === 'past' ? dash : `${(l.holders || []).length} of ${esc(String(l.quantity))}`);
  return recordListHtml({
    name: LICENSES_LIST, noun: 'licenses', view,
    filters: groups.find(g => g.key === 'past').rows.length ? [['now', 'Current'], ['past', 'Past'], ['all', 'All']].map(([value, text]) => ({ value, text, count: count(value) })) : null, filter: chosen,
    columns: [
      { head: 'License', clip: true, tip: h.name, cell: l => `<span class="ev-label-main">${esc(h.name(l))}</span>${sub(l.sku)}`, cardLabel: 'SKU', cardCell: l => esc(l.sku) || dash },
      { head: 'Status', card: false, cell: h.status },
      { head: 'License seats', cls: 'ev-label-number', cell: l => esc(String(l.quantity)) },
      { head: 'Given to', cls: 'ev-label-number', cell: given },
      { head: 'Price', cls: 'ev-label-fill', cell: h.price }
    ],
    groups: shown.length ? shown : [{ key: 'none', heading: '', rows: [], empty: chosen === 'past' ? 'No past licenses.' : 'No license is held now.' }],
    title: l => esc(h.name(l)), marks: h.status, under: h.under,
    rowCls: l => (stateOf(l) === 'past' ? 'ev-muted-row' : '')
  });
}

/* ---------- Licensing: the mailbox of each team seat ---------- */

export const MAILBOXES_LIST = 'lic-mailboxes';
// [state, heading]; where a team seat stands is licensing.js mailboxStanding(s).state
const MAILBOX_STATES = [['waiting', 'Not ready yet'], ['with', 'With a mailbox'], ['without', 'No mailbox']];
export function mailboxGroups(rows, stateOf) {
  const list = Array.isArray(rows) ? rows : [];
  return MAILBOX_STATES.map(([key, heading]) => ({ key, heading, rows: list.filter(s => stateOf(s) === key), empty: 'No team seat is in this state now.' }));
}
function mailboxFilter(filter = '') { const asked = filter || listFilter(MAILBOXES_LIST, 'all'); return MAILBOX_STATES.some(s => s[0] === asked) ? asked : 'all'; }
/** The team seats in view under the filter as it stands: a press on one that is not in view is answered at the top of the card. */
export function mailboxesShown(rows, stateOf, filter = '') { const chosen = mailboxFilter(filter); return mailboxGroups(rows, stateOf).filter(g => chosen === 'all' || g.key === chosen).flatMap(g => rowsDrawn(MAILBOXES_LIST, g)); }
/**
 * rows: the team seats of GET /environment/licensing, at least one, the person looking first. h: person(s) and its quieter
 * line, status, box (the address, or why there is none yet) and licenses (all already escaped), the icon a person may press
 * on it (none: '') and under. The list opens on every team seat, the ones that are not ready first.
 */
export function mailboxesListHtml({ rows, stateOf, filter = '', view = '', h } = {}) {
  const list = Array.isArray(rows) ? rows : [], groups = mailboxGroups(list, stateOf), chosen = mailboxFilter(filter);
  const held = list.some(s => (s.licenses || []).length);
  return recordListHtml({
    name: MAILBOXES_LIST, noun: 'team seats', view,
    filters: [...groups.filter(g => g.rows.length || g.key === chosen).map(g => ({ value: g.key, text: g.heading, count: g.rows.length })), { value: 'all', text: 'All', count: list.length }], filter: chosen,
    columns: [
      { head: 'Person', clip: true, tip: s => s.email, cell: s => `<span class="ev-label-main">${h.person(s)}</span>${h.role(s)}`, cardLabel: 'Role', cardCell: h.role },
      { head: 'Status', card: false, cell: h.status },
      { head: 'Mailbox', cls: held ? '' : 'ev-label-fill', cell: h.box },
      ...(held ? [{ head: 'Licenses', cls: 'ev-label-fill', cell: s => h.licenses(s) || dash }] : [])
    ],
    groups: (chosen === 'all' ? groups.filter(g => g.rows.length) : groups.filter(g => g.key === chosen)).map(g => withIcons(g, h.actions)),
    title: h.person, marks: h.status, under: h.under
  });
}
