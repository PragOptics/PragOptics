/* THE SHAREPOINT CARD (PO-0141, 2026-12-17; the Environment tab, Cameron: "i choose environment, only because it is what
 * fits"; the mockup he approved, "YEA LIKE THAT", built from the platform's own parts: the Licensing wizard's choice cards,
 * checklist and labelled fields, and the Shipping tracking's status block, progress strip, facts grid and its window).
 * PragOptics makes a SharePoint site in the environment's own connected Microsoft tenant, as its tenant app, through
 * SharePoint's site manager, or works in a site the organization already has; it touches only those sites, never deletes.
 * Who sees what (2026-12-18, Cameron: "it doesn't mean they should see the ability to do this anyway, if they dont have the
 * role"; the backend decides again, functions/environmentSharePoint.js):
 *   the tenant has not approved PragOptics for SharePoint: whoever can approve it (manage_domains_mail, the switch the
 *     Licensing tab's tenant approval needs) sees only Approve, in Microsoft's own window;
 *   the owner and roles holding "Make and name SharePoint sites": make or name a site; their own account in the tenant owns
 *     a site they make, and the owner's account and the tenant's Global Administrators become its admins once it is ready;
 *     an account that is missing, signed out or without SharePoint is said, with where to fix it (the Licensing tab);
 *   the owner alone: Add an admin to a site on the card (a forgotten password, a person who left);
 *   everyone else from member up: the sites, read only, no controls; a request that goes around the card waits on the
 *     owner's Approvals; a viewer: no card (the read is for members and above).
 * A site gone from SharePoint shows as gone, with Take it off this list (PragOptics' own record only).
 * Shown on the live lane only, and only once the lane answers (v1/environment/sharepoint); a lane without it shows nothing.
 * Its explainer: docs/explain/sharepoint.md. Painted into #evSharePoint after Shipping (environment.js) and handed that
 * tab's helpers (setSharePointContext). */
import { PRAG_API_BASE } from '../runtime/config.js';
import { ico, leadBtn, cardHtml, busy, openModal, armed } from './cards.js';
import { explainLink } from '../components/explainer.js';
import { countWord, addressHtml as breakable } from '../ui/words.js';

const ENV_URL = `${PRAG_API_BASE}/environment`;
let D = null;   // apiFetch, escapeHtml, fmtDate, friendlyError
let X = null;   // url, body, myRole, lane, view
let st = fresh();
let poll = null;
let modal = null;
function fresh() { return { data: null, hidden: true, note: '', noteBad: false, said: '', mode: 'new', kind: 'team', title: '', address: '', admin: '', adding: false, busy: '', checked: [], open: '' }; }

export function setSharePointContext(deps, ctx) { D = deps; X = ctx; }
export function resetSharePoint() { st = fresh(); stopPoll(); }
const esc = (s) => D.escapeHtml(String(s ?? ''));
const errText = (ex, fallback) => (ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, fallback)));
function envName() { const t = X.view()?.tenant || {}; return String(t.displayName || t.name || t.businessName || '').trim(); }
const aliasOf = (title) => String(title || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 50);
const hostOf = () => String(st.data?.check?.host || '') || 'your-tenant.sharepoint.com';
const addressLine = () => `${hostOf()}/sites/${aliasOf(st.title) || 'YourSite'}`;
// a phone breaks the address after a dot or a slash, never inside a name
const addressHtml = () => breakable(addressLine());
const gone = (s) => s && (s.status === 'not-found' || s.status === 'error');
// the open row: the one pressed, else the newest; 'none' once the person closed it
const openSite = (sites) => (st.open === 'none' ? null : sites.find(s => s.url === st.open) || sites[sites.length - 1] || null);
// a site's state on its row, in the platform's one tag (css/views/account.css .lic-state)
const STATE = { ready: ['is-verified', 'Ready'], provisioning: ['is-pending', 'Being made'], 'not-found': ['is-bad', 'Gone from SharePoint'], error: ['is-bad', 'Gone from SharePoint'] };

// the read is for members and above (functions/environmentSharePoint.js, minRole member); a viewer or guest is not sent one
const READS = new Set(['owner', 'admin', 'agent', 'developer', 'member']);

const MAKING = 'SharePoint is making the site.';

export async function loadSharePoint() {
  if (X.lane() !== 'live' || !READS.has(String(X.myRole() || '').toLowerCase())) { st.hidden = true; return paintSharePoint(); }
  try {
    st.data = await D.apiFetch(X.url(`${ENV_URL}/sharepoint`, {}, 'live'));
    st.hidden = false; st.said = '';
    // the business's name is offered for the first site only: once there are sites, it could be one of theirs
    if (!st.title && !(st.data?.sites || []).length) st.title = envName();
    // a site made ready at once, or one that has finished: the card says so, never "is making" under a Ready site
    if (st.note === MAKING && !(st.data?.sites || []).some(s => s.status === 'provisioning')) say('Made. The site is ready.');
  } catch (ex) {
    // a lane that does not answer this yet, or a role the read refuses, shows nothing; any other failure is said on the card
    st.hidden = ex?.status === 404 || ex?.status === 403;
    // WHAT MICROSOFT ANSWERED (2026-12-27): the backend sends it (providerSaid) to an Agent and to the platform's owner only, because nothing else keeps it; the customer never gets it
    if (!st.hidden) { st.data = null; st.note = errText(ex, 'SharePoint could not be read.'); st.noteBad = true; st.said = ex?.sessionInvalidated ? '' : String(ex?.data?.providerSaid || ''); }
  }
  paintSharePoint();
  const sites = st.data?.sites || [];
  const making = sites.some(s => s.status === 'provisioning');
  if (making && !poll) poll = setInterval(() => { if (!document.getElementById('evSharePoint')) return stopPoll(); void refreshMaking(); }, 5000);
  if (!making) stopPoll();
  // the open site is read once, so one deleted in SharePoint shows as gone
  readOnce(openSite(sites));
}
function readOnce(s) {
  if (s && s.status === 'ready' && st.data?.check?.approved && !st.checked.includes(s.url)) { st.checked.push(s.url); void checkShown(s); }
}
function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }
export function paintSharePoint() { const h = document.getElementById('evSharePoint'); if (h) h.innerHTML = sharePointHtml(); }

// ---- the parts the approved mockup used --------------------------------------------------------------------------
const pick = (on, icon, title, desc, action, attrs = '') => `<button class="ev-dom-pick ${on ? 'is-on' : ''}" type="button" data-env-action="${action}" ${attrs} aria-pressed="${on}"><span class="ev-dom-pick-ico">${ico(icon, 20)}</span><span class="ev-dom-pick-t">${esc(title)}</span><span class="ev-dom-pick-d">${esc(desc)}</span></button>`;
const checklist = (items) => `<ul class="lic-wiz-steps" aria-label="What is ready">${items.map(([label, ok]) => `<li class="lic-wiz-step ${ok ? 'is-done' : ''}">${ok ? ico('check', 14) : '<span class="lic-wiz-dot" aria-hidden="true"></span>'}<span>${esc(label)}</span></li>`).join('')}</ul>`;
const STEPS = ['Site made', 'Ready'];
const progress = (at) => `<ol class="shipment-progress sp-progress" aria-label="Progress">${STEPS.map((s, i) => `<li class="${i < at ? 'is-complete' : i === at ? 'is-current' : ''}" ${i === at ? 'aria-current="step"' : ''}><span>${i < at ? '✓' : i + 1}</span>${esc(s)}</li>`).join('')}</ol>`;
// line: plain words, or { html } when it carries an address (made breakable with addressHtml)
const statusBlock = (icon, eyebrow, title, line, tag) => `<div class="shipment-status"><span class="shipment-status-icon">${ico(icon)}</span><div><span class="shipment-eyebrow">${esc(eyebrow)}</span><h4>${esc(title)}</h4><p>${line && typeof line === 'object' ? line.html : esc(line)}</p></div><span class="shipment-status-tag">${esc(tag)}</span></div>`;
const pathOf = (url) => { try { return new URL(url).pathname; } catch { return String(url || ''); } };
// addresses and names break after a dot, a slash or an @ on a phone, never inside a word (src/ui/words.js addressHtml)
// one person per line, never a run-on list (Cameron 2026-12-18: "a fucking jumbled ass sentence with no structure")
const people = (list) => (list && list.length ? list.map(breakable).join('<br>') : 'None yet');
// a sentence that names a person's address: the sentence is escaped as words, only the address made breakable
const saying = (words, upn) => (upn ? esc(words).split(esc(upn)).join(breakable(upn)) : esc(words));
const card = (summary, body) => cardHtml({ key: 'sharepoint', icon: 'layers', title: 'SharePoint', summary, explain: explainLink('sharepoint', 'How SharePoint sites work'), body });

// ---- the sites, one row each (the Licensing card's rows): its name and state; pressed, its details (Cameron 2026-12-18:
// "WHERE IS THE SITE I ALREADY MADE", when the card showed only the newest site, and the Add a site form hid it) --------
function sitesHtml(sites, can, owner) {
  const open = openSite(sites);
  return `<div class="lic-list">${[...sites].reverse().map(s => siteRowHtml(s, !!open && open.url === s.url, can, owner)).join('')}</div>`;
}
function siteRowHtml(s, isOpen, can, owner) {
  const [cls, word] = STATE[s.status] || STATE.ready;
  return `
    <div class="lic-item ${isOpen ? 'is-open' : ''}">
      <button class="lic-item-head" type="button" data-env-action="sp-open" data-url="${esc(s.url)}" aria-expanded="${isOpen}">
        <span class="lic-item-name">${esc(s.title || pathOf(s.url))}</span>
        <span class="lic-item-meta"><span class="lic-state ${cls}">${esc(word)}</span></span>
        <span class="lic-item-cue">${isOpen ? 'Hide details' : 'Details'}${ico('chevron', 14)}</span>
      </button>
      ${isOpen ? `<div class="lic-item-body">${siteBodyHtml(s, can, owner)}</div>` : ''}
    </div>`;
}
// one site's details: the Shipping status block and strip, its facts, and what this person may do with it
function siteBodyHtml(s, can, owner) {
  const kind = s.kind === 'communication' ? 'COMMUNICATION SITE' : s.kind === 'team' ? 'TEAM SITE' : 'SITE';
  if (s.status === 'provisioning') return `${statusBlock('refresh', kind, 'Making the site', 'SharePoint is making it now. You can leave this page; it keeps going.', 'Working')}${progress(0)}`;
  // admins one per line; the ones still waiting are their own fact: on a ready site they were not added yet (tried again,
  // then Needs Attention has them); a gone site's never were
  const waiting = (s.pending || []).length ? `<div class="is-wide"><dt>${s.status === 'ready' ? 'Admins not added yet' : 'Admins never added'}</dt><dd>${people(s.pending)}</dd></div>` : '';
  const facts = `<dl class="shipment-facts"><div class="is-wide"><dt>Address</dt><dd>${breakable(pathOf(s.url))}</dd></div><div class="is-wide"><dt>Owner</dt><dd>${s.owner ? breakable(s.owner) : 'Not recorded'}</dd></div><div class="is-wide"><dt>Admins</dt><dd>${people(s.admins)}</dd></div>${waiting}<div><dt>How it got here</dt><dd>${s.made === 'platform' ? 'Made by PragOptics' : 'Named by you'}</dd></div><div><dt>Since</dt><dd>${esc(D.fmtDate(s.at) || '')}</dd></div></dl>`;
  if (gone(s)) {
    const forget = can ? leadBtn('sp-forget', 'trash', st.busy === 'forget' ? 'Taking it off…' : 'Take it off this list', `data-url="${esc(s.url)}" ${st.busy ? 'disabled' : ''}`) : '';
    return `${statusBlock('alert', kind, 'Gone from SharePoint', 'SharePoint no longer has this site. Taking it off this list touches only PragOptics: nothing is sent to SharePoint.', 'Gone')}${facts}${forget ? `<div class="ev-key-row">${forget}</div>` : ''}`;
  }
  const open = `<a class="btn btn-sm btn-lead btn-primary" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${ico('external')}<span>Open the site</span></a>`;
  const addAdmin = owner ? `
      <div class="lic-wiz-form"><div class="lic-wiz-field">
        <label class="acct-label" for="spAdmin">Add an admin</label>
        <input class="acct-input" id="spAdmin" type="email" value="${esc(st.admin)}" placeholder="name@yourbusiness.com" autocomplete="off">
        <p class="lic-hint">An account in your Microsoft tenant, for a forgotten password or a person who left. They become an admin of this site.</p>
      </div></div>
      <div class="ev-key-row">${leadBtn('sp-admin', 'users', st.busy === 'admin' ? 'Adding…' : 'Add an admin', `data-url="${esc(s.url)}" ${st.busy ? 'disabled' : ''}`)}</div>` : '';
  return `${statusBlock('checkCircle', kind, 'Ready', 'Push your app\'s lists and data into it from the studio\'s Push to SharePoint.', 'Ready')}${progress(2)}${facts}<div class="ev-key-row">${open}</div>${addAdmin}`;
}

export function sharePointHtml() {
  if (st.hidden && !st.note) return '';
  const noteHtml = st.note ? `<p class="${st.noteBad ? 'acct-error' : 'acct-card-note'} ev-row-note" aria-live="polite">${esc(st.note)}</p>` : '';
  const d = st.data;
  const saidHtml = st.said ? `<p class="acct-card-note ev-row-note">What Microsoft answered, shown to an Agent and to PragOptics only: ${esc(st.said)}</p>` : '';
  if (!d) return card(st.note ? 'could not be read' : 'loading', noteHtml ? noteHtml + saidHtml : '<p class="acct-loading">Reading SharePoint…</p>');
  const check = d.check || {}, sites = Array.isArray(d.sites) ? d.sites : [];
  const can = !!d.canManage, owner = !!d.isOwner;
  const making = sites.find(s => s.status === 'provisioning');
  const lead = `<p class="acct-card-note ev-dom-lead ev-note">Your app's lists and data in your own SharePoint. PragOptics makes a site for you, or works in one you already have. It only ever adds: nothing in SharePoint is deleted.</p>`;
  const ready = checklist([['Your Microsoft tenant is connected', !!check.tenant], ['Your tenant approved PragOptics for SharePoint', !!check.approved], ['A site to work in', sites.some(s => s.status === 'ready')]]);
  const list = sites.length ? sitesHtml(sites, can, owner) : '';
  const summary = esc(making ? `making ${making.title || pathOf(making.url)}` : countWord(sites.length, 'site', 'sites'));
  // the first time, the card says what it is for; once there are sites, the rows say it
  const intro = sites.length ? list : `${lead}${ready}`;

  // not connected: the one place that connects a tenant is the Licensing tab
  if (!check.tenant) {
    const go = can || d.canApprove ? `<div class="ev-key-row">${leadBtn('sp-licensing', 'external', 'Open Licensing', '', 'btn-primary')}</div>` : '';
    return card('connect your Microsoft tenant first', `${lead}${ready}<p class="acct-card-note">Connect your Microsoft tenant on the Licensing tab, and this card picks it up by itself.</p>${go}${noteHtml}`);
  }
  // THE TENANT HAS NO SHAREPOINT (Cameron, 2026-12-27: a customer's tenant holds a mailbox license only, and this card read a red "Microsoft could not be read right now"
  // on every load. "THE CARD SHOULD BE MORE INTUITIVE IN THE ERROR MESSAGE ... AND IT SHOULD STEER TOWARD WHAT SHE OR WHOEVER IT IS, WOULD NEED"). The backend answers the
  // fact (check.sharePoint false, from Microsoft's own refusal); the card says it, says what adds SharePoint, and gives the way there. Never an error.
  if (check.sharePoint === false) {
    const steps = checklist([['Your Microsoft tenant is connected', true], ['Your tenant has SharePoint', false], ['Your tenant approved PragOptics for SharePoint', false], ['A site to work in', false]]);
    const go = can || d.canApprove || owner ? `<div class="ev-key-row">${leadBtn('sp-licensing', 'external', 'Open Licensing', '', 'btn-primary')}</div>` : '';
    return card('your tenant has no SharePoint', `${lead}${steps}<p class="acct-card-note">Your Microsoft tenant has no SharePoint yet. SharePoint comes with a Microsoft 365 license that includes it. ${owner ? 'Buy one on the Licensing tab.' : 'The owner buys one on the Licensing tab.'} When your tenant has SharePoint, this card shows the next step.</p>${go}${list}${noteHtml}`);
  }
  // the tenant first: whoever can approve it does that before anything else, in Microsoft's own window
  if (!check.approved) {
    if (d.canApprove) {
      const approve = leadBtn('sp-approve', 'shield', st.busy === 'approve' ? 'Opening Microsoft…' : 'Approve PragOptics for SharePoint', st.busy ? 'disabled' : '', 'btn-primary');
      return card('approve it once to begin', `${lead}${ready}<p class="acct-card-note">Approve PragOptics for SharePoint once, in Microsoft's own window. Nothing else in your tenant changes. Then make a site here, or name one you already have.</p><div class="ev-key-row">${approve}</div>${noteHtml}`);
    }
    return card('waiting on the owner', `${lead}${ready}<p class="acct-card-note">Your tenant has not approved PragOptics for SharePoint yet.</p>${list}${noteHtml}`);
  }
  // sites on the list: one row each, and Add a site under them
  if (sites.length && !st.adding) return card(summary, `${list}${can ? `<div class="ev-key-row">${leadBtn('sp-add', 'plus', 'Add a site')}</div>` : ''}${noteHtml}`);
  // no site yet, for someone without the right: nothing to press
  if (!can) return card('no sites yet', `${lead}${ready}${noteHtml}`);
  const back = st.adding ? leadBtn('sp-cancel-add', 'x', 'Not now') : '';
  // the maker's own account owns the site: missing, signed out or without SharePoint, they are told where to fix it
  const you = d.you || {};
  if (st.mode !== 'existing' && you.ok === false) {
    const choose0 = `<div class="ev-dom-choose" role="group" aria-label="Which site">${pick(true, 'plus', 'Make a new site', 'Your own account in your Microsoft tenant owns it.', 'sp-mode', 'data-mode="new"')}${pick(false, 'link', 'Use a site we have', 'Paste the site\'s address. PragOptics reads it first.', 'sp-mode', 'data-mode="existing"')}</div>`;
    return card(sites.length ? summary : 'your account is not ready', `${intro}${choose0}<p class="acct-error">${saying(you.why || 'Your account in your Microsoft tenant is not ready to own a site.', you.upn)}</p><div class="ev-key-row">${leadBtn('sp-licensing', 'external', 'Open Licensing', '', 'btn-primary')}${back}</div>${noteHtml}`);
  }
  // the choice and the form (the Licensing wizard's parts)
  const choose = `<div class="ev-dom-choose" role="group" aria-label="Which site">${pick(st.mode === 'new', 'plus', 'Make a new site', 'PragOptics makes the site in your tenant; your own account owns it. About a minute.', 'sp-mode', 'data-mode="new"')}${pick(st.mode === 'existing', 'link', 'Use a site we have', 'Paste the site\'s address. PragOptics reads it first and shows you what is there before anything is added.', 'sp-mode', 'data-mode="existing"')}</div>`;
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
      <dl class="shipment-facts"><div class="is-wide"><dt>Owner</dt><dd>You, ${breakable(you.upn || '')}</dd></div><div class="is-wide"><dt>Also admins, once it is ready</dt><dd>${people(d.backups)}</dd></div></dl>
    </div>`;
  const off = st.busy ? 'disabled' : '';
  const go = st.mode === 'existing'
    ? leadBtn('sp-name', 'search', st.busy === 'name' ? 'Reading the site…' : 'Read this site', off, 'btn-primary')
    : leadBtn('sp-preview', 'eye', st.busy === 'preview' ? 'Checking…' : 'Show me what will be made', off, 'btn-primary');
  return card(sites.length ? summary : 'your tenant is ready', `${intro}${choose}${form}<div class="ev-key-row">${go}${back}</div>${noteHtml}`);
}

// ---- the window before the one press (the Shipping tracking window's parts) ----------------------------------------
export function previewHtml(p) {
  const kindWord = p.kind === 'communication' ? 'COMMUNICATION SITE' : 'TEAM SITE';
  return `<div class="acct-modal-mask" data-sp-modal="close"></div><div class="modal-card shipment-dialog" role="dialog" aria-modal="true" aria-labelledby="spPreviewTitle"><div class="modal-head"><h3 class="modal-title" id="spPreviewTitle">Before PragOptics makes the site</h3><button class="modal-close" type="button" aria-label="Close" data-sp-modal="close">✕</button></div><div class="modal-body shipment-body">
    ${statusBlock('layers', `NEW SITE · ${kindWord}`, p.title, { html: `Owned by ${breakable(p.owner)}. Nothing that exists is changed or deleted.` }, 'Ready')}
    <dl class="shipment-facts"><div class="is-wide"><dt>Address</dt><dd>${breakable(pathOf(p.url))}</dd></div><div><dt>Kind</dt><dd>${p.kind === 'communication' ? 'Communication site' : 'Team site'}</dd></div><div class="is-wide"><dt>Owner</dt><dd>${breakable(p.owner)}</dd></div><div class="is-wide"><dt>Also admins, once it is ready</dt><dd>${people(p.admins)}</dd></div><div><dt>Made by</dt><dd>SharePoint's own site manager</dd></div></dl>
    <p class="acct-card-note">After it is made, push your app's lists and data into it from the studio's Push to SharePoint.</p>
  </div><div class="modal-foot shipment-foot"><button type="button" class="btn" data-sp-modal="close">${ico('x')}<span>Not yet</span></button><button type="button" class="btn btn-primary" data-sp-modal="make">${ico('check')}<span>Make the site</span></button></div></div>`;
}
function closeModal() { try { modal?.close(); } catch { /* already closed */ } modal = null; }

// ---- the presses -----------------------------------------------------------------------------------------------------
function readForm() {
  const v = (id) => String(document.getElementById(id)?.value || '').trim();
  // a field on the card is read as it is, empty too: emptying the name kept the last one, and the window would have made
  // that site (the live check, 2026-12-18)
  for (const [id, key] of [['spAddress', 'address'], ['spTitle', 'title'], ['spAdmin', 'admin']]) if (document.getElementById(id)) st[key] = v(id);
}
const post = (path, payload) => D.apiFetch(X.url(`${ENV_URL}/sharepoint${path}`, {}, 'live'), { method: 'POST', body: X.body(payload, 'live') });
function say(text, bad = false) { st.note = text; st.noteBad = bad; }

async function previewSite() {
  readForm(); st.busy = 'preview'; say(''); paintSharePoint();
  try {
    const r = await post('/preview', { title: st.title, kind: st.kind });
    st.busy = ''; paintSharePoint();
    modal = openModal('evSharePointPreview', previewHtml(r.preview), { focus: '[data-sp-modal="close"]', onClick: (ev) => { const a = ev.target.closest('[data-sp-modal]')?.dataset.spModal; if (a === 'close') closeModal(); if (a === 'make') void makeSite(); }, onKey: (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); closeModal(); } } });
  } catch (ex) { st.busy = ''; say(errText(ex, 'The site could not be checked.'), true); paintSharePoint(); }
}
/** The window's Make the site (exported for its test). */
export async function makeSite() {
  const done = modal ? busy(modal.$('[data-sp-modal="make"]'), 'Making…') : () => {};
  try {
    await post('/sites', { title: st.title, kind: st.kind });
    // the next Add a site starts with no name: the one just made would collide
    closeModal(); st.adding = false; st.open = ''; st.title = ''; say(MAKING);
    await loadSharePoint();
  } catch (ex) { done(); closeModal(); say(errText(ex, 'The site could not be made.'), true); paintSharePoint(); }
}
async function nameSite() {
  readForm(); st.busy = 'name'; say(''); paintSharePoint();
  try {
    // a site already on the list is answered as it is, with nothing read or added: said so (the live walk, 2026-12-18)
    const before = new Set((st.data?.sites || []).map(s => s.url));
    const r = await post('/named', { address: st.address });
    const already = !!r?.site && before.has(r.site.url);
    st.busy = ''; st.adding = false; st.open = r?.site?.url || ''; st.address = '';
    say(already ? 'That site is already on this list.' : 'Read and added. PragOptics may now work in that site.');
    await loadSharePoint(); return;
  } catch (ex) { st.busy = ''; say(errText(ex, 'That site could not be read.'), true); }
  paintSharePoint();
}
async function addAdmin(url) {
  readForm(); st.busy = 'admin'; say(''); paintSharePoint();
  try {
    const r = await post('/admins', { url, email: st.admin });
    st.busy = ''; say(`Added. ${String(st.admin || '').trim()} is an admin of the site now.`); st.admin = '';
    const sites = st.data?.sites || [];
    const i = sites.findIndex(s => s.url === r?.site?.url);
    if (i >= 0) sites[i] = r.site;
  } catch (ex) { st.busy = ''; say(errText(ex, 'That person could not be added.'), true); }
  paintSharePoint();
}
async function forget(url) {
  st.busy = 'forget'; say(''); paintSharePoint();
  try { await post('/forget', { url }); st.busy = ''; st.open = ''; say('Taken off this list. PragOptics may no longer work in that site; nothing was sent to SharePoint.'); await loadSharePoint(); return; }
  catch (ex) { st.busy = ''; say(errText(ex, 'The site could not be taken off the list.'), true); }
  paintSharePoint();
}
async function refreshMaking() {
  const s = (st.data?.sites || []).find(x => x.status === 'provisioning');
  if (!s) return stopPoll();
  try { await D.apiFetch(X.url(`${ENV_URL}/sharepoint/status`, { url: s.url }, 'live')); } catch { /* the next tick tries again */ }
  await loadSharePoint();
}
async function checkShown(site) {
  try {
    const r = await D.apiFetch(X.url(`${ENV_URL}/sharepoint/status`, { url: site.url }, 'live'));
    const sites = st.data?.sites || [];
    const i = sites.findIndex(s => s.url === site.url);
    if (i >= 0 && r?.site && r.site.status !== sites[i].status) { sites[i] = r.site; paintSharePoint(); }
  } catch { /* the next load reads it again */ }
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
  if (a === 'sp-name') { void nameSite(); return true; }
  if (a === 'sp-admin') { void addAdmin(btn?.dataset?.url || ''); return true; }
  if (a === 'sp-forget') { if (armed(btn, 'Take it off?')) void forget(btn?.dataset?.url || ''); return true; }
  if (a === 'sp-open') {
    // a row pressed opens its details and closes the other; pressed again, it closes
    const url = btn?.dataset?.url || '', sites = st.data?.sites || [], cur = openSite(sites);
    st.open = cur && cur.url === url ? 'none' : url;
    paintSharePoint();
    if (st.open === url) readOnce(sites.find(s => s.url === url));
    return true;
  }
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
  if (id !== 'spTitle' && id !== 'spAddress' && id !== 'spAdmin') return false;
  readForm();
  const hint = document.getElementById('spAddrHint');
  if (hint) hint.innerHTML = addressHtml();
  return true;
}
