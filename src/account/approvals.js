// src/account/approvals.js
//
// THE APPROVALS SECTION (2026-11-02; the definition _local/APPROVALS-MAIL-DEFINITION-2026-11-02.md). Cameron: "there
// is no approval process, or spot in the ui for an owner or team who would approve, to see pending approvals ... a
// general lump pool doesnt fix that. it needs to be something that scales and stays organized".
//
// One section, grouped and never pooled: a card per module whose rows wait (its name, its table, how many), newest
// first, each item drawn from its own fields (the install's labels, approvalGroups.js), with Approve, Reject and Open
// (the row on the Data card). Shown to the owner and to members whose role holds "Approve what shows on your site"
// (account.js hides it by scope); the server checks the scope again on every decision.
//
//   GET  v1/environment/approvals                       the groups, the owner's licensing-request count, canDecide
//   POST v1/environment/approvals/{installId}/{key}     { decision }  -> the decided row
//                                                        and `studio` (item 8, 2026-12-06): the access asked for and the changes sent
//                                                        for review in this work area, the caller's own and the ones they may decide
//   POST v1/environment/project-requests/{id}/approve | decline   approved access applies itself; an approved review saves itself
//                                                        when nobody saved since, else it waits for Studio to combine the two
//
// Nothing here names a customer's forms: an environment with ten moderating modules gets ten cards, one with none gets
// one line. Backend auth/approvals.js.

import { PRAG_API_BASE } from '../runtime/config.js';
import { explainLink } from '../components/explainer.js';
import { ico, leadBtn, iconBtn, cardHtml as sharedCard, initCards, stateLead } from './cards.js';
import { groupsOf, totals, itemLines, groupSummary, groupWords, cannotDecideWords, scopeWords } from './approvalGroups.js';
import { countWord, addressHtml } from '../ui/words.js';
import { accountSelection } from '../runtime/accountContext.js';

const URL_BASE = `${PRAG_API_BASE}/environment/approvals`;
const STUDIO_URL = `${PRAG_API_BASE}/environment/project-requests`;
const SHAREPOINT_URL = `${PRAG_API_BASE}/environment/sharepoint/requests`;
const OPEN_TABLE_KEY = 'pragoptics_open_table';

let D = null;
const ap = { groups: null, requests: 0, canDecide: false, err: '', note: '', busy: '', busyTo: '', loading: false, selection: null, studio: null };

function selectionNow() { try { return accountSelection(sessionStorage); } catch { return { team: 'own', workLane: 'live' }; } }
function sameSelection(a, b) { return a?.team === b?.team && a?.workLane === b?.workLane; }
function current(selection) { return ap.selection === selection && sameSelection(selection, selectionNow()) && !!document.getElementById('apBody'); }
function url(path, selection) { const u = new URL(path); if (selection.team !== 'own') u.searchParams.set('tenant', selection.team); u.searchParams.set('lane', selection.workLane); return u.toString(); }
function body(obj, selection) { return JSON.stringify({ ...(selection.team !== 'own' ? { tenant: selection.team } : {}), ...obj, lane: selection.workLane }); }
function card(o) { return sharedCard({ ...o, key: `approvals:${o.key}` }); }

export async function renderApprovals(main, deps) {
  D = deps;
  initCards();
  Object.assign(ap, { groups: null, requests: 0, canDecide: false, err: '', note: '', busy: '', busyTo: '', loading: false, selection: null, studio: null });
  main.innerHTML = `
    <header class="acct-sec-head has-explain"><h2 class="acct-sec-title">Approvals</h2>${explainLink('environment', 'What waits for a decision')}</header>
    <div id="apBody"><p class="acct-loading">Loading…</p></div>`;
  await load();
}

async function load() {
  if (!document.getElementById('apBody')) return;
  const selection = selectionNow();
  if (!sameSelection(ap.selection, selection)) { ap.groups = []; ap.note = ''; }
  ap.selection = selection;
  ap.loading = true; ap.err = '';
  try {
    const d = await D.apiFetch(url(URL_BASE, selection));
    if (!current(selection)) return;
    // Studio work (item 8) rides on the same read, so the page stays one read per team and work area
    ap.studio = d && Array.isArray(d.studio) ? d.studio : [];
    // SharePoint requests (PO-0141) ride on it too: the owner decides them here
    ap.sharepoint = d && Array.isArray(d.sharepoint) ? d.sharepoint : [];
    // the head's flag: the environment's rule, or any group this person may decide (a form's own approvers, 2026-11-03)
    ap.groups = groupsOf(d); ap.requests = Number(d && d.requests) || 0; ap.canDecide = !!(d && d.canDecide) || ap.groups.some(g => g.canDecide);
  } catch (ex) {
    if (!current(selection)) return;
    if (!ap.groups) ap.groups = [];
    ap.err = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'The approvals could not be read.'));
  }
  ap.loading = false;
  paint();
}

function paint() {
  const host = document.getElementById('apBody');
  if (!host) return;
  const e = D.escapeHtml;
  const groups = ap.groups || [];
  const t = totals(groups);
  // Studio work and SharePoint requests (PO-0141) count with the module rows, so the head never says nothing waits above
  // them (before 2026-12-17 it counted module rows only)
  const waiting = t.waiting + [...(ap.studio || []), ...(ap.sharepoint || [])].filter(r => r.status === 'PENDING').length;
  const head = `
    <section class="acct-card ev-summary ap-head">
      <div class="ev-head">
        <div class="ev-id">
          <div class="ev-tags">${waiting ? `<span class="acct-tag is-pending">${e(`${waiting}${t.more ? '+' : ''} waiting`)}</span>` : '<span class="acct-tag is-verified">nothing waiting</span>'}${ap.canDecide ? '' : '<span class="acct-tag">read only</span>'}</div>
          <h3 class="acct-card-h ev-name">What waits for your decision</h3>
          <p class="ev-owner adm-muted">${ap.selection?.workLane === 'sandbox' ? 'Sandbox work area · approvals here do not affect Live.' : 'Live work area · approved submissions can appear on your site.'}</p>
          <p class="ev-owner adm-muted">${ap.canDecide ? 'A review or another submission that must be approved before it shows on your site. Approve shows it; Reject keeps it off. Each module says who decides it. A request to work on a project, changes sent for review from Studio, and a request for a SharePoint site wait here too.' : 'You can see what waits. Each module says who decides it; the owner can name you there, or give your role "Approve what shows on your site" on the Team tab.'}</p>
        </div>
        <div class="ev-actions">${stateLead({ ap: 'refresh' }, 'refresh', 'Refresh', { out: ap.loading, busyWord: 'Reading…' })}</div>
      </div>
    </section>`;
  const err = ap.err ? `<p class="acct-error" role="alert">${e(ap.err)}</p>` : '';
  const note = ap.note ? `<p class="acct-card-note ev-note" role="status">${e(ap.note)}</p>` : '';
  const requests = ap.requests ? `<p class="acct-card-note ap-link">${e(countWord(ap.requests, 'licensing request waits', 'licensing requests wait'))} for you too: <a class="acct-inline-link" href="#account?section=licensing" data-acct-section="licensing">Licensing, Requests for you</a>.</p>` : '';
  let cards;
  const studio = studioCard() + sharePointRequestsCard();
  if (!groups.length) cards = studio || `<p class="acct-empty">Nothing is waiting for you. A module that holds its submissions for approval lists them here the moment one arrives. So does a request to work on a project, changes sent for review from Studio, or a request for a SharePoint site.</p>`;
  else cards = studio + groups.map(groupCard).join('');
  host.innerHTML = `${head}${err}${note}${requests}<div class="ev-cards">${cards}</div>`;
}

/* STUDIO WORK (item 8, 2026-12-06): a person on the team asks for access to a project, or sends changes for review because
 * they may not save. The owner decides, and so does whoever the owner delegated (access: "Choose who opens each project";
 * a review: whoever may save that project). Approving access applies it at once; approving a review saves it when nobody
 * saved since, and otherwise says to combine the two in Studio, where the review waits on Studio's Home. */
function studioCard() {
  const e = D.escapeHtml;
  const list = (ap.studio || []).filter(r => r.status === 'PENDING');
  if (!list.length) return '';
  const what = r => r.kind === 'project.access'
    ? `${r.requestedBy.email || 'Someone'} asks for ${r.payload.level} access to ${r.payload.name ? `“${r.payload.name}”` : 'a project'}`
    : `${r.requestedBy.email || 'Someone'} sent changes to ${r.payload.name ? `“${r.payload.name}”` : 'a project'} for review`;
  const items = list.map(r => {
    const busy = ap.busy === `studio|${r.id}`;
    const acts = r.canDecide ? `
      ${stateLead({ ap: 'studio-approve' }, 'check', r.kind === 'project.review' ? 'Approve and save' : 'Approve', { out: busy && ap.busyTo === 'approved', busyWord: 'Approving…' }, `data-req="${e(r.id)}"`)}
      ${stateLead({ ap: 'studio-decline' }, 'x', 'Decline', { out: busy && ap.busyTo === 'declined', busyWord: 'Declining…' }, `data-req="${e(r.id)}"`)}` : '<span class="lic-hint">Waiting for a decision. You get an email.</span>';
    return `<li class="ap-item" data-req-row="${e(r.id)}"><div class="ap-item-head"><p class="ap-item-t">${e(what(r))}</p><p class="ap-item-meta"><span class="adm-muted">${e(D.fmtDate(r.createdAt))}</span></p></div>
      ${r.payload.note ? `<p class="adm-muted">“${e(r.payload.note)}”</p>` : ''}<div class="act-row ap-acts">${acts}</div></li>`;
  }).join('');
  const deciding = list.filter(r => r.canDecide).length;
  return card({ key: 'studio-work', icon: 'bell', title: 'Studio work', summary: e(`${countWord(list.length, 'request', 'requests')}${deciding ? `, ${deciding} for you to decide` : ''}`), open: true,
    body: `<p class="ap-group-words adm-muted">Access to a project, and changes sent for review by people who cannot save. Approved access is in place at once; approved changes are saved into the environment.</p><ul class="ap-list">${items}</ul>` });
}
/* SHAREPOINT (PO-0141, 2026-12-17): someone who may not make a SharePoint site, or name one the organization already
 * has, asked on the Environment tab's SharePoint card. The owner decides here: approving makes the site, or reads the named
 * one and lets PragOptics work in it, in the environment's own Microsoft tenant. Nothing in SharePoint is deleted. The
 * person who asked sees their own as waiting. Backend: functions/environmentSharePoint.js, the queue's own decide. */
function sharePointRequestsCard() {
  const e = D.escapeHtml;
  const list = (ap.sharepoint || []).filter(r => r.status === 'PENDING');
  if (!list.length) return '';
  // a phone breaks an address after a dot, a slash or an @, never inside a word (the card does the same; src/ui/words.js)
  const what = r => r.kind === 'sharepoint.named'
    ? `${addressHtml(r.requestedBy.email || 'Someone')} asks that PragOptics may work in ${addressHtml(r.payload.address)}`
    : `${addressHtml(r.requestedBy.email || 'Someone')} ${e(`asks for the SharePoint site “${r.payload.title}”, a ${r.payload.siteKind === 'communication' ? 'communication' : 'team'} site their own account will own`)}`;
  const items = list.map(r => {
    const busy = ap.busy === `sharepoint|${r.id}`;
    const acts = r.canDecide ? `
      ${stateLead({ ap: 'sharepoint-approve' }, 'check', r.kind === 'sharepoint.named' ? 'Approve' : 'Approve and make it', { out: busy && ap.busyTo === 'approved', busyWord: 'Approving…' }, `data-req="${e(r.id)}"`)}
      ${stateLead({ ap: 'sharepoint-decline' }, 'x', 'Decline', { out: busy && ap.busyTo === 'declined', busyWord: 'Declining…' }, `data-req="${e(r.id)}"`)}` : '<span class="lic-hint">Waiting for the owner. You get an email.</span>';
    return `<li class="ap-item" data-req-row="${e(r.id)}"><div class="ap-item-head"><p class="ap-item-t">${what(r)}</p><p class="ap-item-meta"><span class="adm-muted">${e(D.fmtDate(r.createdAt))}</span></p></div><div class="act-row ap-acts">${acts}</div></li>`;
  }).join('');
  const deciding = list.filter(r => r.canDecide).length;
  return card({ key: 'sharepoint-requests', icon: 'layers', title: 'SharePoint', summary: e(`${countWord(list.length, 'request', 'requests')}${deciding ? `, ${deciding} for you to decide` : ''}`), open: true,
    body: `<p class="ap-group-words adm-muted">A new site in your Microsoft tenant, or a site you already have that PragOptics may work in, asked for by someone on your team. Nothing in SharePoint is deleted.</p><ul class="ap-list">${items}</ul>` });
}
async function decideSharePoint(id, approve) {
  if (!id || ap.busy || ap.loading) return;
  const selection = ap.selection;
  if (!current(selection)) { ap.err = 'The selected environment or work area changed. Refresh before deciding.'; paint(); return; }
  const req = (ap.sharepoint || []).find(r => r.id === id);
  ap.busy = `sharepoint|${id}`; ap.busyTo = approve ? 'approved' : 'declined'; ap.err = ''; ap.note = ''; paint();
  let why = '';
  try {
    await D.apiFetch(url(`${SHAREPOINT_URL}/${encodeURIComponent(id)}/${approve ? 'approve' : 'decline'}`, selection), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body({}, selection) });
    if (!current(selection)) return;
    ap.note = !approve ? 'Declined. They are told by email.'
      : req && req.kind === 'sharepoint.named' ? 'Approved. PragOptics may now work in that site; they are told by email.'
      : 'Approved. SharePoint is making the site; the SharePoint card on the Environment tab shows it. They are told by email.';
  } catch (ex) {
    if (!current(selection)) return;
    why = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'The request could not be decided.'));
  }
  ap.busy = ''; ap.busyTo = '';
  await readAfterDecision(selection, why);
}
/** After every decision the list reads again. load() clears the page's error before it reads, so why a decision did not
 *  go through (a row already decided, a review to combine in Studio, SharePoint to approve first) is said again after it,
 *  in the same scope; before 2026-12-17 the read wiped it before it could be seen (module rows and Studio work alike). */
async function readAfterDecision(selection, why) {
  await load();
  if (why && sameSelection(selection, ap.selection) && current(ap.selection)) { ap.err = why; paint(); }
}
async function decideStudio(id, approve) {
  if (!id || ap.busy || ap.loading) return;
  const selection = ap.selection;
  if (!current(selection)) { ap.err = 'The selected environment or work area changed. Refresh before deciding.'; paint(); return; }
  const req = (ap.studio || []).find(r => r.id === id);
  ap.busy = `studio|${id}`; ap.busyTo = approve ? 'approved' : 'declined'; ap.err = ''; ap.note = ''; paint();
  let why = '';
  try {
    const d = await D.apiFetch(url(`${STUDIO_URL}/${encodeURIComponent(id)}/${approve ? 'approve' : 'decline'}`, selection), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body({}, selection) });
    if (!current(selection)) return;
    const r = d && d.request;
    ap.note = !approve ? 'Declined. They are told by email.'
      : req && req.kind === 'project.access' ? `Approved. ${req.requestedBy.email || 'They'} can open it now.`
      : `Approved and saved as version ${r && r.result && r.result.quantity ? r.result.quantity : 'the next version'}.`;
  } catch (ex) {
    if (!current(selection)) return;
    why = ex?.sessionInvalidated ? '' : (ex?.data?.code === 'REVIEW_NEEDS_STUDIO' ? `${ex.data.error} In Studio it waits on Home under Waiting for you.` : (ex?.data?.error || D.friendlyError(ex, 'The request could not be decided.')));
  }
  ap.busy = ''; ap.busyTo = '';
  await readAfterDecision(selection, why);
}

/* EACH GROUP SAYS WHAT IT IS AND WHO DECIDES IT (2026-11-03, the plan D4, D5): the module's intent word and the people
 * the server names as its deciders (the form's own approvers, else the owner and the roles that may approve). Approve
 * and Reject show only to a person who may decide THIS group; everyone else reads who may. */
function groupCard(g) {
  const e = D.escapeHtml;
  const who = groupWords(g);
  const lead = `${who ? `<p class="ap-group-words adm-muted">${e(who)}</p>` : ''}${g.canDecide ? '' : `<p class="lic-hint">${e(cannotDecideWords(g))}</p>`}`;
  const items = g.items.length ? `<ul class="ap-list">${g.items.map(i => itemHtml(g, i)).join('')}</ul>` : '<p class="acct-empty">Nothing waiting here.</p>';
  const more = g.more ? '<p class="lic-hint">The newest 50 are shown; decide these and the next ones follow.</p>' : '';
  return card({ key: g.installId, icon: 'bell', title: g.name, summary: e(groupSummary(g)), open: g.pending > 0, body: `${lead}${items}${more}` });
}

function itemHtml(g, item) {
  const e = D.escapeHtml;
  const { lines, hidden } = itemLines(item, { max: 4 });
  const busy = ap.busy === `${g.installId}|${item.key}`;
  const decide = g.canDecide ? `
      ${stateLead({ ap: 'approve' }, 'check', 'Approve', { out: busy && ap.busyTo === 'approved', busyWord: 'Approving…', waiting: ap.busy && !busy ? 'Waiting for the other decision' : (busy ? 'Waiting for this one' : '') }, `data-install="${e(g.installId)}" data-key="${e(item.key)}" data-tip="Show it on your site"`, 'btn-primary')}
      ${stateLead({ ap: 'reject' }, 'x', 'Reject', { out: busy && ap.busyTo === 'rejected', busyWord: 'Rejecting…', waiting: ap.busy && !busy ? 'Waiting for the other decision' : (busy ? 'Waiting for this one' : '') }, `data-install="${e(g.installId)}" data-key="${e(item.key)}" data-tip="Keep it off your site"`, 'is-risky')}` : '';
  const open = iconBtn({ ap: 'open' }, 'external', 'Open the row on the Data card', `data-table="${e(g.table)}" data-key="${e(item.key)}"`);
  const when = item.at ? `<span class="adm-muted">${e(D.fmtDate(item.at))}</span>` : '';
  const where = item.host ? `<span class="adm-muted">${e(item.host)}</span>` : '';
  return `
    <li class="ap-item" data-row="${e(item.key)}">
      <div class="ap-item-head"><p class="ap-item-t">${e(item.headline || `A ${g.name.toLowerCase()}`)}</p><p class="ap-item-meta">${when}${where}${item.via === 'assistant' ? '<span class="acct-tag">by the assistant</span>' : ''}</p></div>
      ${lines.length ? `<dl class="ap-fields">${lines.map(l => `<div><dt>${e(l.label)}</dt><dd>${e(l.text)}</dd></div>`).join('')}</dl>` : ''}
      ${hidden ? `<p class="lic-hint">${e(countWord(hidden, 'more field', 'more fields'))} on the row.</p>` : ''}
      <div class="act-row ap-acts">${decide}${open}</div>
    </li>`;
}

/** Approve or reject one item: the server decides under the scope and the row's version; the list reads again. */
async function decide(installId, key, decision) {
  if (!installId || !key || ap.busy || ap.loading) return;
  const selection = ap.selection;
  if (!current(selection)) { ap.groups = []; ap.err = 'The selected environment or work area changed. Refresh before deciding.'; paint(); return; }
  ap.busy = `${installId}|${key}`; ap.busyTo = decision; ap.err = ''; ap.note = ''; paint();
  let why = '';
  try {
    const d = await D.apiFetch(url(`${URL_BASE}/${encodeURIComponent(installId)}/${encodeURIComponent(key)}`, selection), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body({ decision }, selection) });
    if (!current(selection)) return;
    const item = d && d.decided && d.decided.item;
    ap.note = `${item && item.headline ? item.headline : 'It'} is ${decision}${decision === 'approved' ? ' and shows on your site' : ' and stays off your site'}.`;
  } catch (ex) {
    if (!current(selection)) return;
    const code = ex?.data?.code;
    why = ex?.sessionInvalidated ? ''
      : code === 'ALREADY_DECIDED' ? `Already ${ex.data.state || 'decided'}${ex.data.decidedAt ? ` on ${D.fmtDate(ex.data.decidedAt)}` : ''}; the list reads again.`
      // the server's own words first: a form that names who decides says so, and the Team tab would not change that
      : code === 'SCOPE_REQUIRED' ? scopeWords(ex.data)
      : (ex?.data?.error || D.friendlyError(ex, `The row could not be ${decision}.`));
  }
  ap.busy = ''; ap.busyTo = '';
  await readAfterDecision(selection, why);
}

/** Open the row on the Data card: the Environment section opens the table and the row (environment.js reads the note). */
function openRow(table, key) {
  if (!current(ap.selection)) { ap.groups = []; ap.err = 'The selected environment or work area changed. Refresh before opening a row.'; paint(); return; }
  try { sessionStorage.setItem(OPEN_TABLE_KEY, JSON.stringify({ table, row: key })); } catch { /* the Data card still opens */ }
  try { sessionStorage.setItem('pragoptics_open_card', JSON.stringify({ section: 'environment', card: 'data', row: '' })); } catch { /* fine */ }
  location.hash = '#account?section=environment&card=data';
}

export function bindApprovalsActions(deps) {
  if (bindApprovalsActions._bound) return;
  bindApprovalsActions._bound = true;
  D = D || deps;
  // any link that names a table (data-open-table, a row too with data-open-row) leaves the note the Data card reads, then goes on
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-open-table]');
    if (!a) return;
    const detail = { table: String(a.dataset.openTable || ''), row: String(a.dataset.openRow || '') };
    try { sessionStorage.setItem(OPEN_TABLE_KEY, JSON.stringify(detail)); } catch { /* the card still opens */ }
    // the Data card already on the page opens the table now (environment.js listens); a card not yet painted reads the note when it loads (2026-11-03)
    try { document.dispatchEvent(new CustomEvent('pragoptics:open-table', { detail })); } catch { /* the note stands */ }
  }, true);
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-ap-action]');
    if (!btn || btn.disabled) return;
    ev.preventDefault();
    const a = btn.dataset.apAction;
    if (a === 'refresh') return void load();
    if (a === 'approve') return void decide(btn.dataset.install || '', btn.dataset.key || '', 'approved');
    if (a === 'reject') return void decide(btn.dataset.install || '', btn.dataset.key || '', 'rejected');
    if (a === 'open') return void openRow(btn.dataset.table || '', btn.dataset.key || '');
    if (a === 'studio-approve') return void decideStudio(btn.dataset.req || '', true);
    if (a === 'studio-decline') return void decideStudio(btn.dataset.req || '', false);
    if (a === 'sharepoint-approve') return void decideSharePoint(btn.dataset.req || '', true);
    if (a === 'sharepoint-decline') return void decideSharePoint(btn.dataset.req || '', false);
  });
}
