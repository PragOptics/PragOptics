/* THE SHAREPOINT CARD (PO-0141, 2026-12-17; the Environment tab, Cameron: "i choose environment, only because it is what
 * fits"; the mockup he approved, "YEA LIKE THAT", built from the platform's own parts: the Licensing wizard's choice cards,
 * checklist and labelled fields, and the Shipping tracking's status block, progress strip, facts grid and its window).
 * PragOptics makes a SharePoint site in the environment's own connected Microsoft tenant, as its tenant app, through
 * SharePoint's site manager, or works in a site the organization already has; it touches only those sites, never deletes.
 * Who presses what (the backend decides again, functions/environmentSharePoint.js):
 *   the tenant has not approved PragOptics for SharePoint, and this person can approve it (manage_domains_mail, the switch
 *     the Licensing tab's tenant approval needs): Approve first, in Microsoft's own window; nothing else until then;
 *   a role holding "Make and name SharePoint sites" in an approved tenant: makes or names a site at once;
 *   anyone else: asks the owner; the request waits on the owner's Approvals page with what it is for.
 * Shown on the live lane only, and only once the lane answers (v1/environment/sharepoint); a lane without it shows nothing.
 * Painted into #evSharePoint after Shipping (environment.js) and handed that tab's helpers (setSharePointContext). */
import { PRAG_API_BASE } from '../runtime/config.js';
import { ico, leadBtn, cardHtml, busy, openModal } from './cards.js';
import { countWord } from '../ui/words.js';

const ENV_URL = `${PRAG_API_BASE}/environment`;
let D = null;   // apiFetch, escapeHtml, fmtDate, friendlyError
let X = null;   // url, body, myRole, lane, view
let st = fresh();
let poll = null;
let modal = null;
function fresh() { return { data: null, hidden: true, note: '', noteBad: false, mode: 'new', kind: 'team', title: '', owner: '', address: '', adding: false, busy: '' }; }

export function setSharePointContext(deps, ctx) { D = deps; X = ctx; }
export function resetSharePoint() { st = fresh(); stopPoll(); }
const esc = (s) => D.escapeHtml(String(s ?? ''));
const errText = (ex, fallback) => (ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, fallback)));
function envName() { const t = X.view()?.tenant || {}; return String(t.displayName || t.name || t.businessName || '').trim(); }
const aliasOf = (title) => String(title || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 50);
const hostOf = () => String(st.data?.check?.host || '') || 'your-tenant.sharepoint.com';
const addressLine = () => `${hostOf()}/sites/${aliasOf(st.title) || 'YourSite'}`;
// a phone breaks the address after a slash, never inside a name
const addressHtml = () => esc(addressLine()).replaceAll('/', '/<wbr>');

export async function loadSharePoint() {
  if (X.lane() !== 'live') { st.hidden = true; return paintSharePoint(); }
  try {
    st.data = await D.apiFetch(X.url(`${ENV_URL}/sharepoint`, {}, 'live'));
    st.hidden = false;
    if (!st.owner) st.owner = String(st.data?.ownerHint || '');
    if (!st.title) st.title = envName();
  } catch (ex) {
    // a lane that does not answer this yet shows nothing; any other failure is said on the card
    st.hidden = ex?.status === 404;
    if (!st.hidden) { st.data = null; st.note = errText(ex, 'SharePoint could not be read.'); st.noteBad = true; }
  }
  paintSharePoint();
  const making = (st.data?.sites || []).some(s => s.status === 'provisioning');
  if (making && !poll) poll = setInterval(() => { if (!document.getElementById('evSharePoint')) return stopPoll(); void refreshMaking(); }, 5000);
  if (!making) stopPoll();
}
function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }
export function paintSharePoint() { const h = document.getElementById('evSharePoint'); if (h) h.innerHTML = sharePointHtml(); }

// ---- the parts the approved mockup used --------------------------------------------------------------------------
const pick = (on, icon, title, desc, action, attrs = '') => `<button class="ev-dom-pick ${on ? 'is-on' : ''}" type="button" data-env-action="${action}" ${attrs} aria-pressed="${on}"><span class="ev-dom-pick-ico">${ico(icon, 20)}</span><span class="ev-dom-pick-t">${esc(title)}</span><span class="ev-dom-pick-d">${esc(desc)}</span></button>`;
const checklist = (items) => `<ul class="lic-wiz-steps" aria-label="What is ready">${items.map(([label, ok]) => `<li class="lic-wiz-step ${ok ? 'is-done' : ''}">${ok ? ico('check', 14) : '<span class="lic-wiz-dot" aria-hidden="true"></span>'}<span>${esc(label)}</span></li>`).join('')}</ul>`;
const STEPS = ['Site made', 'Ready'];
const progress = (at) => `<ol class="shipment-progress" aria-label="Progress">${STEPS.map((s, i) => `<li class="${i < at ? 'is-complete' : i === at ? 'is-current' : ''}" ${i === at ? 'aria-current="step"' : ''}><span>${i < at ? '✓' : i + 1}</span>${esc(s)}</li>`).join('')}</ol>`;
const statusBlock = (icon, eyebrow, title, line, tag) => `<div class="shipment-status"><span class="shipment-status-icon">${ico(icon)}</span><div><span class="shipment-eyebrow">${esc(eyebrow)}</span><h4>${esc(title)}</h4><p>${esc(line)}</p></div><span class="shipment-status-tag">${esc(tag)}</span></div>`;
const pathOf = (url) => { try { return new URL(url).pathname; } catch { return String(url || ''); } };

export function sharePointHtml() {
  if (st.hidden && !st.note) return '';
  const noteHtml = st.note ? `<p class="${st.noteBad ? 'acct-error' : 'acct-card-note'} ev-row-note" aria-live="polite">${esc(st.note)}</p>` : '';
  const d = st.data;
  if (!d) return cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary: st.note ? 'could not be read' : 'loading', body: noteHtml || '<p class="acct-loading">Reading SharePoint…</p>' });
  const check = d.check || {}, sites = Array.isArray(d.sites) ? d.sites : [];
  const direct = !!d.canManage && !!check.approved;          // makes or names at once
  const approveFirst = !check.approved && !!d.canApprove;     // approves the tenant before anything else
  const making = sites.find(s => s.status === 'provisioning');
  const lead = `<p class="acct-card-note ev-dom-lead ev-note">Your app's lists and data in your own SharePoint. PragOptics makes a site for you, or works in one you already have. It only ever adds: nothing in SharePoint is deleted.</p>`;
  const ready = checklist([['Your Microsoft tenant is connected', !!check.tenant], ['Your tenant approved PragOptics for SharePoint', !!check.approved], ['A site to work in', sites.some(s => s.status === 'ready')]]);

  // not connected: the one place that connects a tenant is the Licensing tab
  if (!check.tenant) {
    return cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary: 'connect your Microsoft tenant first', body: `${lead}${ready}<p class="acct-card-note">Connect your Microsoft tenant on the Licensing tab, and this card picks it up by itself.</p><div class="ev-key-row">${leadBtn('sp-licensing', 'external', 'Open Licensing', '', 'btn-primary')}</div>${noteHtml}` });
  }
  // a site being made: the Shipping status block and its strip
  if (making && !st.adding) {
    return cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary: `making ${esc(making.title || pathOf(making.url))}`, body: `${statusBlock('refresh', String(making.title || '').toUpperCase(), 'Making the site', 'SharePoint is making it now. You can leave this page; it keeps going.', 'Working')}${progress(0)}${noteHtml}` });
  }
  // sites on the list: the latest one ready, the facts, Open and Add
  if (sites.length && !st.adding) {
    const last = sites[sites.length - 1];
    const facts = `<dl class="shipment-facts"><div class="is-wide"><dt>Address</dt><dd>${esc(pathOf(last.url))}</dd></div><div class="is-wide"><dt>Owner</dt><dd>${esc(last.owner || 'Not recorded')}</dd></div><div><dt>How it got here</dt><dd>${last.made === 'platform' ? 'Made by PragOptics' : 'Named by you'}</dd></div><div><dt>Since</dt><dd>${esc(D.fmtDate(last.at) || '')}</dd></div></dl>`;
    const others = sites.length > 1 ? `<p class="acct-card-note">${esc(countWord(sites.length, 'site', 'sites'))} PragOptics may work in: ${sites.map(s => esc(s.title || pathOf(s.url))).join(', ')}.</p>` : '';
    const open = `<a class="btn btn-sm btn-lead btn-primary" href="${esc(last.url)}" target="_blank" rel="noopener noreferrer">${ico('external')}<span>Open the site</span></a>`;
    return cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary: esc(countWord(sites.length, 'site', 'sites')), body: `${statusBlock('checkCircle', String(last.title || '').toUpperCase(), 'Ready', 'Push your app\'s lists and data into it from the studio\'s Push to SharePoint.', 'Ready')}${progress(2)}${facts}${others}<div class="ev-key-row">${open}${leadBtn('sp-add', 'plus', 'Add a site')}</div>${noteHtml}` });
  }
  const back = st.adding ? leadBtn('sp-cancel-add', 'x', 'Not now') : '';
  // the tenant first: whoever can approve it does that before anything else, in Microsoft's own window
  if (approveFirst) {
    const approve = leadBtn('sp-approve', 'shield', st.busy === 'approve' ? 'Opening Microsoft…' : 'Approve PragOptics for SharePoint', st.busy ? 'disabled' : '', 'btn-primary');
    return cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary: 'approve it once to begin', body: `${lead}${ready}<p class="acct-card-note">Approve PragOptics for SharePoint once, in Microsoft's own window. Nothing else in your tenant changes. Then make a site here, or name one you already have.</p><div class="ev-key-row">${approve}${back}</div>${noteHtml}` });
  }
  // the choice and the form (the Licensing wizard's parts)
  const asks = !direct;
  const why = !asks ? '' : !check.approved
    ? '<p class="acct-card-note">Your tenant has not approved PragOptics for SharePoint yet, and only the owner can approve it. Ask below: the request lands on the owner\'s Approvals page with what it is for, and they approve both.</p>'
    : '<p class="acct-card-note">The owner, or a role they allow, makes and names sites. Ask below: the request lands on the owner\'s Approvals page with what it is for.</p>';
  const choose = `<div class="ev-dom-choose" role="group" aria-label="Which site">${pick(st.mode === 'new', 'plus', 'Make a new site', 'PragOptics makes the site in your tenant, with the owner you name. About a minute.', 'sp-mode', 'data-mode="new"')}${pick(st.mode === 'existing', 'link', 'Use a site we have', 'Paste the site\'s address. PragOptics reads it first and shows you what is there before anything is added.', 'sp-mode', 'data-mode="existing"')}</div>`;
  const form = st.mode === 'existing' ? `
    <div class="lic-wiz-form"><div class="lic-wiz-field">
      <label class="acct-label" for="spAddress">Site address</label>
      <input class="acct-input" id="spAddress" type="url" inputmode="url" value="${esc(st.address)}" placeholder="https://${esc(hostOf())}/sites/Operations" autocomplete="off">
      <p class="lic-hint">Paste it from your browser. Only a site in your own tenant can be named.</p>
    </div></div>` : `
    <div class="lic-wiz-form">
      <div class="lic-wiz-field">
        <label class="acct-label" for="spTitle">Site name</label>
        <input class="acct-input" id="spTitle" type="text" maxlength="120" value="${esc(st.title)}" placeholder="Your app's name" autocomplete="off">
        <p class="lic-hint">Its address will be <span class="ev-code sp-addr" id="spAddrHint">${addressHtml()}</span></p>
      </div>
      <div class="ev-dom-choose" role="group" aria-label="Kind of site">${pick(st.kind === 'team', 'users', 'Team site', 'Lists and files for a team.', 'sp-kind', 'data-kind="team"')}${pick(st.kind === 'communication', 'globe', 'Communication site', 'Pages many people read.', 'sp-kind', 'data-kind="communication"')}</div>
      <div class="lic-wiz-field">
        <label class="acct-label" for="spOwner">Owner</label>
        <input class="acct-input" id="spOwner" type="email" value="${esc(st.owner)}" placeholder="you@yourbusiness.com" autocomplete="off">
        <p class="lic-hint">An account in your Microsoft tenant. It owns the site.</p>
      </div>
    </div>`;
  const off = st.busy ? 'disabled' : '';
  const go = st.mode === 'existing'
    ? leadBtn('sp-name', asks ? 'send' : 'search', st.busy === 'name' ? (asks ? 'Asking…' : 'Reading the site…') : (asks ? 'Ask the owner to use it' : 'Read this site'), off, 'btn-primary')
    : asks ? leadBtn('sp-ask', 'send', st.busy === 'ask' ? 'Asking…' : 'Ask the owner to make it', off, 'btn-primary')
      : leadBtn('sp-preview', 'eye', st.busy === 'preview' ? 'Checking…' : 'Show me what will be made', off, 'btn-primary');
  const summary = !check.approved ? 'waiting on the owner' : asks ? 'ask the owner for a site' : 'your tenant is ready';
  return cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary, body: `${lead}${ready}${why}${choose}${form}<div class="ev-key-row">${go}${back}</div>${noteHtml}` });
}

// ---- the window before the one press (the Shipping tracking window's parts) ----------------------------------------
export function previewHtml(p) {
  const kindWord = p.kind === 'communication' ? 'COMMUNICATION SITE' : 'TEAM SITE';
  return `<div class="acct-modal-mask" data-sp-modal="close"></div><div class="modal-card shipment-dialog" role="dialog" aria-modal="true" aria-labelledby="spPreviewTitle"><div class="modal-head"><h3 class="modal-title" id="spPreviewTitle">Before PragOptics makes the site</h3><button class="modal-close" type="button" aria-label="Close" data-sp-modal="close">✕</button></div><div class="modal-body shipment-body">
    ${statusBlock('layers', `NEW SITE · ${kindWord}`, p.title, `Owned by ${p.owner}. Nothing that exists is changed or deleted.`, 'Ready')}
    <dl class="shipment-facts"><div class="is-wide"><dt>Address</dt><dd>${esc(pathOf(p.url))}</dd></div><div><dt>Kind</dt><dd>${p.kind === 'communication' ? 'Communication site' : 'Team site'}</dd></div><div class="is-wide"><dt>Owner</dt><dd>${esc(p.owner)}</dd></div><div><dt>Made by</dt><dd>SharePoint's own site manager</dd></div></dl>
    <p class="acct-card-note">After it is made, push your app's lists and data into it from the studio's Push to SharePoint.</p>
  </div><div class="modal-foot shipment-foot"><button type="button" class="btn" data-sp-modal="close">${ico('x')}<span>Not yet</span></button><button type="button" class="btn btn-primary" data-sp-modal="make">${ico('check')}<span>Make the site</span></button></div></div>`;
}
function closeModal() { try { modal?.close(); } catch { /* already closed */ } modal = null; }

// ---- the presses -----------------------------------------------------------------------------------------------------
function readForm() {
  const v = (id) => String(document.getElementById(id)?.value || '').trim();
  if (st.mode === 'existing') st.address = v('spAddress'); else { st.title = v('spTitle') || st.title; st.owner = v('spOwner') || st.owner; }
}
const post = (path, payload) => D.apiFetch(X.url(`${ENV_URL}/sharepoint${path}`, {}, 'live'), { method: 'POST', body: X.body(payload, 'live') });
function say(text, bad = false) { st.note = text; st.noteBad = bad; }
const ASKED = 'Asked. The request is on the owner\'s Approvals page with what it is for; this card moves on once they approve it.';

async function previewSite() {
  readForm(); st.busy = 'preview'; say(''); paintSharePoint();
  try {
    const r = await post('/preview', { title: st.title, kind: st.kind, owner: st.owner });
    st.busy = ''; paintSharePoint();
    modal = openModal('evSharePointPreview', previewHtml(r.preview), { focus: '[data-sp-modal="close"]', onClick: (ev) => { const a = ev.target.closest('[data-sp-modal]')?.dataset.spModal; if (a === 'close') closeModal(); if (a === 'make') void makeSite(); }, onKey: (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeModal(); } } });
  } catch (ex) { st.busy = ''; say(errText(ex, 'The site could not be checked.'), true); paintSharePoint(); }
}
async function makeSite() {
  const done = modal ? busy(modal.$('[data-sp-modal="make"]'), 'Making…') : () => {};
  try {
    const r = await post('/sites', { title: st.title, kind: st.kind, owner: st.owner });
    closeModal(); st.adding = false; say(r?.request ? ASKED : 'SharePoint is making the site.');
    await loadSharePoint();
  } catch (ex) { done(); closeModal(); say(errText(ex, 'The site could not be made.'), true); paintSharePoint(); }
}
async function askOwner() {
  readForm(); st.busy = 'ask'; say(''); paintSharePoint();
  try { const r = await post('/sites', { title: st.title, kind: st.kind, owner: st.owner }); st.busy = ''; say(r?.site ? 'SharePoint is making the site.' : ASKED); if (r?.site) { st.adding = false; await loadSharePoint(); return; } }
  catch (ex) { st.busy = ''; say(errText(ex, 'The owner could not be asked.'), true); }
  paintSharePoint();
}
async function nameSite() {
  readForm(); st.busy = 'name'; say(''); paintSharePoint();
  try {
    const r = await post('/named', { address: st.address });
    st.busy = '';
    if (r?.site) { st.adding = false; say('Read and added. PragOptics may now work in that site.'); await loadSharePoint(); return; }
    say(ASKED);
  } catch (ex) { st.busy = ''; say(errText(ex, 'That site could not be read.'), true); }
  paintSharePoint();
}
async function refreshMaking() {
  const s = (st.data?.sites || []).find(x => x.status === 'provisioning');
  if (!s) return stopPoll();
  try { await D.apiFetch(X.url(`${ENV_URL}/sharepoint/status`, { url: s.url }, 'live')); } catch { /* the next tick tries again */ }
  await loadSharePoint();
}
async function approve() {
  st.busy = 'approve'; paintSharePoint();
  try {
    // the same approval the Licensing tab's "Approve again" opens (one approval of everything PragOptics asks for)
    const d = await D.apiFetch(X.url(`${ENV_URL}/licensing/tenant/connect`, {}, 'live'), { method: 'POST', body: X.body({}, 'live') });
    if (!d || typeof d.url !== 'string' || !/^https:\/\/login\.microsoftonline\.com\//.test(d.url)) throw new Error('Microsoft\'s page could not be opened.');
    location.assign(d.url);
  } catch (ex) { st.busy = ''; say(errText(ex, 'Microsoft\'s page could not be opened.'), true); paintSharePoint(); }
}

/** Handles a data-env-action this card owns; false when it is not one of them. */
export function sharePointAction(a, btn) {
  if (!String(a || '').startsWith('sp-')) return false;
  if (a === 'sp-mode') { readForm(); st.mode = btn?.dataset?.mode === 'existing' ? 'existing' : 'new'; say(''); paintSharePoint(); return true; }
  if (a === 'sp-kind') { readForm(); st.kind = btn?.dataset?.kind === 'communication' ? 'communication' : 'team'; paintSharePoint(); return true; }
  if (a === 'sp-preview') { void previewSite(); return true; }
  if (a === 'sp-ask') { void askOwner(); return true; }
  if (a === 'sp-name') { void nameSite(); return true; }
  if (a === 'sp-add') { st.adding = true; say(''); paintSharePoint(); return true; }
  if (a === 'sp-cancel-add') { st.adding = false; say(''); paintSharePoint(); return true; }
  if (a === 'sp-approve') { void approve(); return true; }
  if (a === 'sp-licensing') { location.hash = '#account?section=licensing'; return true; }
  return true;
}
/** Keeps what was typed. Never repaints the card: a repaint here would replace the button the next click lands on. The
 *  site's address line follows the name in place. */
export function sharePointChange(e) {
  const id = e?.target?.id;
  if (id !== 'spTitle' && id !== 'spOwner' && id !== 'spAddress') return false;
  readForm();
  const hint = document.getElementById('spAddrHint');
  if (hint) hint.innerHTML = addressHtml();
  return true;
}
