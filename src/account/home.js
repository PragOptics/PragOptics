// src/account/home.js
//
// THE ENVIRONMENT HOME (2026-10-12, Cameron: "projects or what the studio is capable of opening and working on, so
// users have an organized space"). One page per environment, the first thing the panel and the switch land on: what
// this environment holds, each with the way in. Its projects, with Open in the studio; its published sites; its
// domains; its connected accounts; its team. Every list is a read the sections already make (the backend holds them
// all); this page gathers them and sends you to the section that works on each. It follows the team in view like the
// Environment and Licensing tabs (the tenant pick), so a switch changes everything here at once.
//
// Reads: GET v1/environment/projects, GET v1/environment/publish, GET v1/environment/domains, GET v1/environment/connections
// (a paid-plan feature: Free answers 403 UPGRADE_REQUIRED and the card says so), GET v1/tenant/members (member and above;
// a viewer's card says the list is for members). Each card stands on its own read: one that fails says so on its card
// and the others paint.

import { connectionAccessMode } from './connectionAccess.js';
import { PRAG_API_BASE } from '../runtime/config.js';
import { cardHtml as sharedCard, ico, leadBtn, initCards } from './cards.js';
import { explainLink } from '../components/explainer.js';
import { groupsOf, countsLine } from './approvalGroups.js';
import { renderWaitingCard } from './envArrivalsBlock.js';   // Waiting on you: the decisions and the submissions nobody acted on, one card (2026-11-15)
import { accountSelection } from '../runtime/accountContext.js';
import { sessionVersion } from './sessionPrivacy.js';

let D = null;
let loadGeneration = 0;
const hm = { projectsComplete: false, projects: null, sites: null, domains: null, connections: null, connectionAccess: null, members: null, data: null, files: null, errs: {} };

const TEAM_KEY = 'pragoptics_team_id';
function teamId() { try { return sessionStorage.getItem(TEAM_KEY) || ''; } catch { return ''; } }
/** A URL that names the team in view, as the Environment and Licensing reads do. */
function tq(path) {
  const params = new URLSearchParams();
  const team = teamId(); if (team) params.set('tenant', team);
  if (/^\/environment\/(projects|studio|publish|data|files|connections|approvals)(?:[/?]|$)/.test(path)) params.set('lane', accountSelection(sessionStorage).workLane);
  return `${PRAG_API_BASE}${path}${params.size ? (path.includes('?') ? '&' : '?') + params : ''}`;
}
function card(o) { return sharedCard({ ...o, key: 'home:' + o.key }); }
function when(s, deps = D) { try { return s && deps.fmtDate ? deps.fmtDate(s) : (s ? new Date(s).toLocaleDateString() : ''); } catch { return ''; } }
function count(n, one, many) { const k = Number(n) || 0; return `${k} ${k === 1 ? one : many}`; }
function sizeWord(bytes) { const b = Number(bytes) || 0; return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`; }
function hostOnly(u) { return String(u || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''); }
function kindWord(k) { return ({ website: 'website', webapp: 'web app', notebook: 'notebook', table: 'table', gallery: 'gallery', board: 'board' }[String(k || '').toLowerCase()]) || (k || 'project'); }

/** The button that opens a section (the panel's nav handler reads data-acct-section anywhere). */
function goBtn(section, label, cardKey = '') {
  return `<button class="btn btn-sm btn-lead" type="button" data-acct-section="${section}" ${cardKey ? `data-acct-card="${cardKey}"` : ''}>${ico('external')}<span>${D.escapeHtml(label)}</span></button>`;
}
function errLine(key) { const m = hm.errs[key]; return m ? `<p class="acct-error">${D.escapeHtml(m)}</p>` : ''; }

/* ---------- the page ---------- */

export async function renderHome(main, deps) {
  D = deps;
  initCards();
  main.innerHTML = `
    <header class="acct-sec-head"><h2 class="acct-sec-title">Home ${explainLink('home', 'How the Home page works')}</h2></header>
    <div id="hmBody"><p class="acct-loading">Loading…</p></div>`;
  await load();
}

async function load() {
  const generation = ++loadGeneration, session = sessionVersion(), selection = accountSelection(sessionStorage);
  const deps = D, errs = {};
  hm.removeArm = '';
  const read = async (key, path) => {
    try { return await deps.apiFetch(tq(path)); }
    catch (ex) {
      // the one paid-plan refusal reads as what it is, every other failure in the desk's words
      if (ex?.status === 403 && (ex?.data?.code === 'UPGRADE_REQUIRED' || /paid plan/i.test(ex?.message || ''))) { errs[key] = 'upgrade'; return null; }
      if (ex?.status === 403 && key === 'members') { errs[key] = 'members'; return null; }
      errs[key] = deps.friendlyError(ex, 'This could not be read.');
      return null;
    }
  };
  const [projectIndex, s, d, c, m, dt, fl, ap, studio, view] = await Promise.all([
    read('projects', '/environment/projects'),
    read('sites', '/environment/publish'),
    read('domains', '/environment/domains'),
    read('connections', '/environment/connections'),
    read('members', '/tenant/members'),
    read('data', '/environment/data'),
    read('files', '/environment/files?limit=200'),
    // what waits for a decision (2026-11-02, approvals): a line on Home only when something does
    read('approvals', '/environment/approvals'), read('workspace', '/environment/studio'), read('tenant', '/tenant')
  ]);
  const current = accountSelection(sessionStorage);
  if (generation !== loadGeneration || session !== sessionVersion() || current.team !== selection.team || current.workLane !== selection.workLane) return;
  hm.errs = errs;
  const target = selection.team === 'own' ? view?.tenant?.environmentId || projectIndex?.environmentId : selection.team;
  const p = projectIndex?.environmentId === target && projectIndex?.lane === selection.workLane ? projectIndex : null;
  if (projectIndex && !p) errs.projects = 'Could not verify the projects in this work area.';
  hm.environment = target;
  hm.createAllowed = view?.tenant?.environmentId === hm.environment && (!p?.environmentId || p.environmentId === hm.environment) &&
    view?.tenant?.phase === 'READY' && ['owner','admin','developer','member','agent'].includes(view.membership?.role);
  hm.sandbox = selection.workLane === 'sandbox';
  hm.workspaces = studio?.environmentId && studio.environmentId === hm.environment && studio.lane === selection.workLane ? studio.state?.workspaces : null;
  hm.projects = Array.isArray(p?.projects) ? p.projects : null; hm.projectsComplete = Array.isArray(p?.projects) && p.truncated !== true && !p.nextCursor && (p.truncated === false || p.projects.length < 500); hm.sites = s?.sites || null; hm.domains = d?.domains || null;
  hm.connections = c?.connections || null; hm.connectionAccess = connectionAccessMode(c); hm.members = m?.members || null;
  hm.data = dt?.tables || null; hm.files = fl?.items || null;
  hm.approvals = ap ? groupsOf(ap) : null;
  // Studio work waiting (item 8, 2026-12-06) rides on the approvals read: the access asked for and the changes sent for review
  hm.studioRequests = Array.isArray(ap?.studio) ? ap.studio : null;
  paint();
  globalThis.window?.pragWay?.end();   // Home stands: the ring of a page on its way goes (runtime/way.js)
}

function paint() {
  const body = document.getElementById('hmBody');
  if (!body) return;
  // ONE CARD for what waits on the team (2026-11-15, Cameron: clean, not a hodge podge): the Approvals line and the submissions to acknowledge, together; nothing when nothing waits
  body.innerHTML = `<p class="acct-card-note">Environment work area: <strong>${accountSelection(sessionStorage).workLane === 'sandbox' ? 'Sandbox' : 'Live'}</strong>. <button class="btn btn-sm" type="button" data-acct-section="environment">Manage environment</button></p><div id="hmWaiting"></div>${projectsCard()}${glanceRow()}${cleanupSection()}`;
  renderWaitingCard(document.getElementById('hmWaiting'), D, { url: (p) => tq(p), decisionsHtml: approvalsLine() });
}

/** "2 waiting in Reviews" with the way to the Approvals section; nothing at all when nothing waits (the definition's decision 6). */
function approvalsLine() {
  const line = countsLine(hm.approvals || []);
  if (!line) return '';
  const e = D.escapeHtml;
  return `<button class="hm-approvals" type="button" data-acct-section="approvals">${ico('bell')}<span class="hm-approvals-t">Approvals</span><span class="hm-approvals-s">${e(line)}</span><span class="hm-approvals-go">Decide</span></button>`;
}

// A compact "at a glance" row: the environment's data, files, domain, team and connections as small
// tiles that lead into their section -- the OVERVIEW, not the detail. The detail lives on the
// Environment tab, so Home stops repeating it as a stack of equal cards.
function glanceRow() {
  const e = D.escapeHtml;
  const tile = (icon, label, value, sub, section, cardKey) => `<button class="hm-tile" type="button" data-acct-section="${e(section)}"${cardKey ? ` data-acct-card="${e(cardKey)}"` : ''}><span class="hm-tile-h">${ico(icon, 15)} ${e(label)}</span><span class="hm-tile-v">${value}</span><span class="hm-tile-s">${e(sub)}</span></button>`;
  const dataN = hm.data ? hm.data.length : null;
  const filesN = hm.files ? hm.files.length : null;
  const dom = (hm.domains || [])[0];
  const teamN = hm.members ? hm.members.length : null;
  const connUp = hm.errs.connections === 'upgrade';
  const connN = hm.connections ? hm.connections.length : null;
  const tiles = [
    tile('database', 'Data', dataN != null ? String(dataN) : '–', dataN != null ? (dataN === 1 ? 'table' : 'tables') : (hm.errs.data ? 'couldn’t load' : ''), 'environment', 'data'),
    tile('folder', 'Files', filesN != null ? String(filesN) : '–', filesN != null ? (filesN === 1 ? 'file' : 'files') : (hm.errs.files ? 'couldn’t load' : ''), 'environment', 'files'),
    tile('globe', accountSelection(sessionStorage).workLane === 'sandbox' ? 'Live domain' : 'Domain', dom ? e(dom.host) : (hm.domains ? 'none yet' : '–'), dom ? (String(dom.status || '').toUpperCase() === 'VERIFIED' ? 'verified' : String(dom.status || '').toLowerCase()) : '', 'environment', 'domains'),
    tile('users', 'Team', teamN != null ? String(teamN) : '–', teamN != null ? (teamN === 1 ? 'person' : 'people') : (hm.errs.members === 'members' ? 'members only' : ''), 'team'),
    tile('plug', 'Connected', connUp ? 'paid' : (connN != null ? String(connN) : '–'), connUp ? 'plans' : hm.connectionAccess?.expiresAt ? 'Shopify review · expires ' + when(hm.connectionAccess.expiresAt) : (connN != null ? (connN === 1 ? 'account' : 'accounts') : ''), connUp ? 'subscription' : 'environment', connUp ? '' : 'connections')
  ].join('');
  return `<p class="hm-glance-h">At a glance</p><div class="hm-glance">${tiles}</div>`;
}

// A missing project link is a review item, never evidence that a public site is disposable.
function cleanupSection() {
  const e = D.escapeHtml;
  if (!hm.sites?.length) return '';
  // nothing to review until the whole project list is read: the Projects card already says it could not load (2026-12-11)
  if (!hm.projectsComplete) return '';
  const projIds = new Set(hm.projects.map(p => p.id));
  const orphans = (hm.sites || []).filter(s => !s.project || !projIds.has(s.project));
  if (!orphans.length) return '';
  const rows = orphans.map(s => {
    const armed = hm.removeArm === s.slug;
    const act = armed
      ? `<button class="btn btn-sm is-risky" type="button" data-home-action="remove-site" data-slug="${e(s.slug)}">${ico('trash')}<span>Remove for good?</span></button><button class="btn btn-sm" type="button" data-home-action="remove-cancel">${ico('x')}<span>Keep</span></button>`
      : `<button class="btn btn-sm is-risky" type="button" data-home-action="remove-arm" data-slug="${e(s.slug)}">${ico('trash')}<span>Remove</span></button>`;
    const address = /^https?:\/\//i.test(String(s.address || '')) ? `<a class="btn btn-sm" href="${e(s.address)}" target="_blank" rel="noopener">Open site</a>` : '';
    return `<div class="hm-row hm-row-sub"><div class="hm-row-main"><p class="hm-row-t">${e(s.slug || 'site')} <span class="acct-tag">${s.project ? 'no project here' : 'published independently'}</span></p><p class="hm-row-s adm-muted">${s.team === true ? 'For the team only' : 'Public site'}${s.publishedAt ? ` · ${e(when(s.publishedAt))}` : ''}${s.files != null ? ` · ${e(count(s.files, 'file', 'files'))}` : ''}.</p></div><div class="hm-row-act act-row">${address}${act}</div></div>`;
  }).join('');
  return `<p class="hm-glance-h">Published sites to review</p><p class="adm-note">No Studio project here builds these live sites. Open one to see what it is before you remove it.</p><div class="hm-list">${rows}</div>`;
}

async function removeSite(slug) {
  if (!slug) return;
  try { await D.apiFetch(tq(`/environment/publish/${encodeURIComponent(slug)}`), { method: 'DELETE' }); hm.errs.sites = ''; }
  catch (ex) { hm.errs.sites = D.friendlyError(ex, 'Could not remove it.'); }
  await load();
}

/* ---------- the cards ---------- */

export function projectsCard(model = hm, deps = D, renderCard = card) {
  const e = deps.escapeHtml, list = model.projects || [];
  // Join each project to its published site (site.project === project.id) and to a serving domain.
  const siteOf = {};
  const teamOf = {};   // the same project can be online for everyone and, under a name of its own, for the team only (PO-0282)
  for (const s of (model.sites || [])) { const by = s && s.team === true ? teamOf : siteOf; if (s && s.project && !by[s.project]) by[s.project] = s; }
  const liveHostOf = {};
  for (const d of (model.domains || [])) { const sv = d && d.serve; if (sv && sv.status === 'SERVING' && sv.site) liveHostOf[sv.site] = d.host; }
  // Names are labels, not identities. Distinct projects remain visible even
  // when they share a name; actual version history belongs to each project.
  const names = new Map();
  for (const project of list) { const key=String(project.name || '').trim().toLowerCase(); names.set(key,(names.get(key)||0)+1); }
  const identity = project => names.get(String(project.name || '').trim().toLowerCase()) > 1 ? ` · ${String(project.id || '').slice(0,8)}` : '';
  const isSite = p => String(p.kind || '').toLowerCase() === 'website';
  const stateLine = p => { const own = teamOf[p.id], h = own ? liveHostOf[own.slug] : '', team = own ? `${ico('lock', 13)} For your team ${h ? `at <a href="https://${e(h)}" target="_blank" rel="noopener">${e(h)}</a>` : '<span class="adm-muted">· no address yet</span>'}` : ''; return own && !siteOf[p.id] ? team : openLine(p) + (team ? `<br>${team}` : ''); };
  const openLine = (p) => {
    const site = siteOf[p.id], host = site ? liveHostOf[site.slug] : '';
    const latest = Number(p.version);
    const savedLater = site && Date.parse(p.updatedAt) > Date.parse(site.publishedAt);
    const release = (latest > 0 ? ` · Account draft v${latest}` : '') + (savedLater ? ' · Saved after the last publication' : '');
    if (site && model.sandbox) return 'Published in Sandbox' + release;
    if (site && host) return `${ico('globe', 13)} Public at <a href="https://${e(host)}" target="_blank" rel="noopener">${e(host)}</a>` + release;
    if (site && model.domains == null) return 'Public site · domain status unavailable' + release;
    if (!site && model.sites == null) return 'Publication status unavailable';
    if (site) return `${ico('globe', 13)} Public site <span class="adm-muted">· no connected domain</span>` + release;
    return `<span class="adm-muted">Draft · unpublished</span>` + release;
  };
  // WHO (item 8, 2026-12-06): who saved each project last, who is working on it in their own copy, and whether only the
  // people it names open it. The saver is a member's address cut to its name; an id the team no longer holds is left out.
  const nameOf = id => { const mm = (model.members || []).find(x => x.userId === id); return mm ? String(mm.email || '').split('@')[0] : ''; };
  const peopleLine = p => {
    const bits = [];
    const saver = p.updatedBy ? nameOf(p.updatedBy) : '';
    if (saver) bits.push(`saved by ${e(saver)}`);
    const w = Array.isArray(p.working) ? p.working : [];
    if (w.length) bits.push(`${e(w.slice(0, 3).map(x => String(x.email || 'someone').split('@')[0]).join(', '))}${w.length > 3 ? ` and ${w.length - 3} more` : ''} working on it`);
    if (p.access === 'people') bits.push('only the people it names');
    return bits.length ? ` · <span class="hm-who">${bits.join(' · ')}</span>` : '';
  };
  const openIcon = (p) => `<button class="btn btn-sm btn-lead" type="button" data-home-action="open-project" data-id="${e(p.id)}" data-tip="Open this project in Studio" aria-label="Open ${e(p.name || p.id)} in the studio">${ico('external')}<span>Open project</span></button>`;
  const partRow = p => {
    const status = isSite(p) || p.kind === 'webapp' ? stateLine(p) : '';
    return `<div class="hm-part"><div class="hm-part-info"><span class="hm-part-n">${ico(isSite(p) ? 'globe' : 'box', 14)} ${e(p.name || p.id)} <span class="adm-muted">${e(kindWord(p.kind))}${e(identity(p))}</span></span>${status ? `<p class="hm-row-s">${status}</p>` : ''}</div>${openIcon(p)}</div>`;
  };
  const graph = model.workspaces, byId = new Map(list.map(p => [p.id, p])), grouped = new Set();
  const groups = [];
  for (const w of Array.isArray(graph?.index) ? graph.index : []) {
    const ids = graph.recs?.[w.id]?.members;
    if (!Array.isArray(ids) || !/^[A-Za-z0-9_-]{1,64}$/.test(w.id)) continue;
    const members = [...new Set(ids)].map(id => byId.get(id)).filter(Boolean);
    if (!members.length) continue;
    members.forEach(p => grouped.add(p.id));
    groups.push({ workspace: w, members, face: members.find(isSite) || members.find(p => p.kind === 'webapp') || members[0] });
  }
  const primarySites = list.filter(p => isSite(p) && !grouped.has(p.id));
  const parts = list.filter(p => !isSite(p) && !grouped.has(p.id));
  const newest = (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  primarySites.sort(newest); parts.sort(newest);
  // Keep projects separate unless Studio has an actual connection between them.
  model.openWs = model.openWs || new Set();
  const wsRow = (w) => {
    // the tag already says website project; the line starts with what changed (2026-12-11)
    const meta = [w.version != null ? `v${w.version}` : '', w.updatedAt ? `updated ${when(w.updatedAt, deps)}` : ''].filter(Boolean).join(' · ');
    return `
    <div class="hm-ws">
      <div class="hm-ws-head">
        <div class="hm-row-main">
          <p class="hm-row-t">${e(w.name || w.id)}${e(identity(w))} <span class="acct-tag is-primary">website project</span></p>
          <p class="hm-row-s">${meta ? `${e(meta)} · ` : ''}${stateLine(w)}${peopleLine(w)}</p>
        </div>
        <div class="hm-row-act">${leadBtn({ home: 'open-project' }, 'external', 'Open in the studio', `data-id="${e(w.id)}"`, 'btn-primary')}</div>
      </div>
    </div>`;
  };
  const partsDrawer = (id, label, sub, arr) => {
    const open = model.openWs.has(id);
    return `
    <div class="hm-ws${open ? ' is-open' : ''}">
      <div class="hm-ws-head">
        <button class="hm-ws-toggle" type="button" data-home-action="toggle-ws" data-id="${e(id)}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Collapse' : 'Expand'} ${e(label)}">${ico('chevron', 16)}</button>
        <div class="hm-row-main"><p class="hm-row-t">${e(label)} <span class="adm-muted">${arr.length}</span></p><p class="hm-row-s adm-muted">${e(sub)}</p></div>
      </div>
      ${open ? `<div class="hm-parts">${arr.map(partRow).join('')}</div>` : ''}
    </div>`;
  };
  const connected = groups.map(({ workspace, members, face }) => {
    const id = workspace.id, open = model.openWs.has(id), label = workspace.name || face.name;
    return `<div class="hm-ws${open ? ' is-open' : ''}"><div class="hm-ws-head">
      <button class="hm-ws-toggle" type="button" data-home-action="toggle-ws" data-id="${e(id)}" aria-expanded="${open}" aria-label="Show projects in ${e(label)}">${ico('chevron', 16)}</button>
      <div class="hm-row-main"><p class="hm-row-t">${e(label)} <span class="acct-tag is-primary">connected workspace</span></p>
      <p class="hm-row-s">${count(members.length, 'project', 'projects')}${(isSite(face) || face.kind === 'webapp') ? ' · ' + stateLine(face) : ''}${peopleLine({ working: members.flatMap(x => Array.isArray(x.working) ? x.working : []).filter((x, i, a) => a.findIndex(y => y.userId === x.userId) === i), access: members.some(x => x.access === 'people') ? 'people' : 'team' })}</p></div>
      <div class="hm-row-act">${leadBtn({ home: 'open-workspace' }, 'external', 'Open in the studio', `data-id="${e(id)}" data-editor="${e(face.id)}"`, 'btn-primary')}</div></div>
      ${open ? `<div class="hm-parts">${members.map(partRow).join('')}</div>` : ''}</div>`;
  }).join('');
  // THE OWNER'S SUMMARY (item 8): how many people are working, on how many projects, and the requests waiting for this person
  const workers = new Set(); let worked = 0;
  for (const p of list) { const w = Array.isArray(p.working) ? p.working : []; if (w.length) worked += 1; w.forEach(x => workers.add(x.userId)); }
  const waiting = (model.studioRequests || []).filter(r => r.status === 'PENDING' && r.canDecide).length;
  const pulse = (workers.size || waiting) ? `<p class="acct-card-note hm-pulse">${workers.size ? `${count(workers.size, 'person', 'people')} working on ${count(worked, 'project', 'projects')}, each in their own copy` : ''}${workers.size && waiting ? ' · ' : ''}${waiting ? `<a class="acct-inline-link" href="#account?section=approvals">${count(waiting, 'request', 'requests')} waiting for you</a>` : ''}</p>` : '';
  const tree = connected + primarySites.map(w => wsRow(w)).join('') + (parts.length
    ? partsDrawer('__parts__', 'Other projects', 'Web apps, notebooks, tables and the rest.', parts) : '');
  const body = `
    <div class="acct-actions-row act-row">${model.environment && model.createAllowed !== false ? leadBtn({ home: 'start-project' }, 'plus', 'Start a project', '', 'btn-primary') : ''}${leadBtn({ home: 'open-studio' }, 'external', 'Studio home')}</div>
    ${pulse}
    ${model.errs.projects ? `<p class="acct-error">${e(model.errs.projects)}</p>` : ''}
    ${model.projects === null ? (model.loading && !model.errs.projects ? '<p class="acct-empty" role="status">Loading projects…</p>' : '') : (list.length ? `${tree}` : '<p class="acct-empty">Your saved projects will appear here.</p>')}
    ${model.projects && !model.projectsComplete ? '<p class="acct-card-note">Showing the available projects. This is not the full inventory.</p>' : ''}`;
  const summary = model.projects ? `${model.projectsComplete ? '' : 'Showing '}${count(list.filter(isSite).length, 'website', 'websites')}${parts.length ? ` · ${count(parts.length, 'other project', 'other projects')}` : ''}` : (model.errs.projects ? 'couldn’t load' : '');
  // Projects is what a person signs in to work on: the section starts open in both views (2026-12-07). The folds
  // inside it (a connected workspace's projects, Other projects) stay closed until the person opens them.
  return renderCard({ key: 'projects', icon: 'box', title: 'Projects', summary, body, startOpen: true });
}

function sitesCard() {
  const e = D.escapeHtml, list = hm.sites || [];
  const projIds = new Set((hm.projects || []).map(p => p.id));
  // a site from a current project now shows on that project above; here, only the ones that do NOT
  // (an imported site, the root site, a project since deleted), so nothing is hidden and nothing doubles
  const orphans = list.filter(s => !s.project || !projIds.has(s.project));
  const rows = orphans.map(s => `
    <div class="hm-row hm-row-sub">
      <div class="hm-row-main">
        <p class="hm-row-t">${e(s.slug || 'site')} <span class="acct-tag">not from a project</span></p>
        <p class="hm-row-s">${s.address ? `<a href="${e(s.address)}" target="_blank" rel="noopener">${e(hostOnly(s.address))}</a>` : ''}${s.publishedAt ? ` · published ${e(when(s.publishedAt))}` : ''}${s.files != null ? ` · ${e(count(s.files, 'file', 'files'))}` : ''}</p>
        <p class="hm-row-s adm-muted">This ${s.team === true ? 'site for the team' : 'public site'} has no matching project in the available list. Review its address and purpose in Studio.</p>
      </div>
    </div>`).join('');
  const body = `
    ${errLine('sites')}
    ${hm.sites === null && !hm.errs.sites
      ? ''
      : (orphans.length
        ? `<div class="hm-list">${rows}</div>`
        : (list.length
          ? `<p class="acct-empty">All ${count(list.length, 'published site', 'published sites')} ${list.length === 1 ? 'is' : 'are'} shown on ${list.length === 1 ? 'its project' : 'their projects'} above.</p>`
          : '<p class="acct-empty">Nothing published yet. Publish from the studio and it appears here.</p>'))}
    <div class="acct-actions-row act-row">${goBtn('environment', 'Open Environment', 'files')}</div>`;
  return card({ key: 'sites', icon: 'globe', title: 'Published sites', summary: hm.sites ? count(list.length, 'site', 'sites') : (hm.errs.sites ? 'couldn’t load' : ''), body });
}

function dataCard() {
  const e = D.escapeHtml, list = hm.data || [];
  const nameOf = t => (typeof t === 'string' ? t : (t && (t.name || t.table)) || '');
  const rows = list.map(t => `
    <div class="hm-row"><div class="hm-row-main"><p class="hm-row-t">${e(nameOf(t))}</p>${t && t.count != null ? `<p class="hm-row-s">${e(count(t.count, 'row', 'rows'))}</p>` : ''}</div></div>`).join('');
  const body = `
    ${errLine('data')}
    ${hm.data === null && !hm.errs.data ? '' : (list.length ? `<div class="hm-list">${rows}</div>` : '<p class="acct-empty">No tables yet. A table you build in the Studio, or a connected supplier’s products, lands here.</p>')}
    <div class="acct-actions-row act-row">${goBtn('environment', 'Open Data', 'data')}</div>`;
  return card({ key: 'data', icon: 'database', title: 'Data', summary: hm.data ? count(list.length, 'table', 'tables') : (hm.errs.data ? 'couldn’t load' : ''), body });
}

function filesCard() {
  const e = D.escapeHtml, list = hm.files || [];
  const baseName = n => { const s = String(n || '').replace(/\/+$/, ''); const i = s.lastIndexOf('/'); return i >= 0 ? s.slice(i + 1) : s; };
  const rows = list.slice(0, 8).map(f => `
    <div class="hm-row"><div class="hm-row-main"><p class="hm-row-t" title="${e(f.name || '')}">${e(baseName(f.name))}</p><p class="hm-row-s">${f.size != null ? e(sizeWord(f.size)) : ''}${f.lastModified ? ` · ${e(when(f.lastModified))}` : ''}</p></div></div>`).join('');
  const body = `
    <p class="acct-card-note">The files this environment holds: what your projects read, and what you have uploaded.</p>
    ${errLine('files')}
    ${hm.files === null && !hm.errs.files ? '' : (list.length ? `<div class="hm-list">${rows}${list.length > 8 ? `<p class="acct-card-note">and ${list.length - 8} more</p>` : ''}</div>` : '<p class="acct-empty">No files yet.</p>')}
    <div class="acct-actions-row act-row">${goBtn('environment', 'Open Files', 'files')}</div>`;
  return card({ key: 'files', icon: 'folder', title: 'Files', summary: hm.files ? count(list.length, 'file', 'files') : (hm.errs.files ? 'couldn’t load' : ''), body });
}

function domainsCard() {
  const e = D.escapeHtml, list = hm.domains || [];
  const word = (d) => d.binding?.status === 'BOUND' ? 'serving' : (String(d.status || '').toUpperCase() === 'VERIFIED' ? 'verified' : String(d.status || 'pending').toLowerCase());
  const rows = list.map(d => `
    <div class="hm-row">
      <div class="hm-row-main"><p class="hm-row-t">${e(d.host || '')}</p><p class="hm-row-s">${e(word(d))}${d.managed || d.dnsManaged ? ' · DNS run by PragOptics' : ''}</p></div>
    </div>`).join('');
  const body = `
    <p class="acct-card-note">The names this environment owns or has connected.</p>
    ${errLine('domains')}
    ${hm.domains === null && !hm.errs.domains ? '' : (list.length ? `<div class="hm-list">${rows}</div>` : '<p class="acct-empty">No domain yet. Your own domain comes before licensing and mail.</p>')}
    <div class="acct-actions-row act-row">${goBtn('environment', 'Open Domains', 'domains')}</div>`;
  return card({ key: 'domains', icon: 'globe', title: 'Domains', summary: hm.domains ? count(list.length, 'domain', 'domains') : (hm.errs.domains ? 'couldn’t load' : ''), body });
}

function connectionsCard() {
  const e = D.escapeHtml, list = hm.connections || [];
  const upgrade = hm.errs.connections === 'upgrade';
  const rows = list.map(c => `
    <div class="hm-row">
      <div class="hm-row-main"><p class="hm-row-t">${e(c.label || c.provider || '')}</p><p class="hm-row-s">${e([c.provider, c.status].filter(Boolean).join(' · '))}</p></div>
    </div>`).join('');
  const body = `
    <p class="acct-card-note">${hm.connectionAccess ? 'The Shopify stores and suppliers this environment is connected to.' : 'The accounts this environment is connected to: payments, shipping, messaging, Microsoft 365, a registrar.'}</p>
    ${upgrade ? '<p class="acct-card-note">Connected accounts are part of a paid plan.</p>' : errLine('connections')}
    ${hm.connections === null ? '' : (list.length ? `<div class="hm-list">${rows}</div>` : '<p class="acct-empty">Nothing connected yet.</p>')}
    <div class="acct-actions-row act-row">${upgrade ? goBtn('subscription', 'See the plans') : goBtn('environment', 'Open Connected accounts', 'connections')}</div>`;
  return card({ key: 'connections', icon: 'plug', title: 'Connected accounts', summary: hm.connections ? count(list.length, 'connection', 'connections') : (upgrade ? 'paid plans' : (hm.errs.connections ? 'couldn’t load' : '')), body });
}

function teamCard() {
  const e = D.escapeHtml, list = hm.members || [];
  const forMembers = hm.errs.members === 'members';
  const rows = list.slice(0, 8).map(m => `
    <div class="hm-row">
      <div class="hm-row-main"><p class="hm-row-t">${e(m.email || '')}</p><p class="hm-row-s">${e(String(m.role || '').replace(/^\w/, ch => ch.toUpperCase()))}${m.status && String(m.status).toUpperCase() !== 'ACTIVE' ? ` · ${e(String(m.status).toLowerCase())}` : ''}</p></div>
    </div>`).join('');
  const body = `
    <p class="acct-card-note">Who works in this environment and what each may do.</p>
    ${forMembers ? '<p class="acct-card-note">The member list is for members and above.</p>' : errLine('members')}
    ${hm.members === null ? '' : (list.length ? `<div class="hm-list">${rows}${list.length > 8 ? `<p class="acct-card-note">and ${list.length - 8} more</p>` : ''}</div>` : '<p class="acct-empty">Just you so far.</p>')}
    <div class="acct-actions-row act-row">${goBtn('team', 'Open Team')}</div>`;
  return card({ key: 'team', icon: 'users', title: 'Team', summary: hm.members ? count(list.length, 'person', 'people') : (forMembers ? 'members only' : (hm.errs.members ? 'couldn’t load' : '')), body });
}

/* ---------- actions ---------- */

export function bindHomeActions(deps) {
  D = deps;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-home-action]');
    if (!btn || btn.closest('#evStudioProjects')) return;
    const a = btn.dataset.homeAction;
    // the studio, through the one-time handoff the site already makes (runtime/bootstrap.js goToSoftware); a project id
    // rides along as project=<id> for the studio to open that project (the studio reads it from the same fragment)
    if (a === 'toggle-older') { e.preventDefault(); hm.showOlder = !hm.showOlder; paint(); return; }
    if (a === 'toggle-ws') { e.preventDefault(); const id = String(btn.dataset.id || ''); hm.openWs = hm.openWs || new Set(); hm.openWs.has(id) ? hm.openWs.delete(id) : hm.openWs.add(id); paint(); return; }
    if (a === 'remove-arm') { e.preventDefault(); hm.removeArm = String(btn.dataset.slug || ''); paint(); return; }
    if (a === 'remove-cancel') { e.preventDefault(); hm.removeArm = ''; paint(); return; }
    if (a === 'remove-site') { e.preventDefault(); const slug = String(btn.dataset.slug || ''); hm.removeArm = ''; removeSite(slug); return; }
    if (a === 'start-project' && hm.createAllowed && hm.environment) { e.preventDefault(); window.pragOpenStudio?.({ start: 'new', environment: hm.environment, from: 'home' }); return; }
    if (a === 'open-studio') { e.preventDefault(); window.pragOpenStudio?.(hm.environment ? {start:'home', environment:hm.environment, from:'home'} : ''); return; }
    if (a === 'open-workspace' && hm.workspaces?.recs?.[btn.dataset.id]?.members && hm.environment) {
      e.preventDefault(); window.pragOpenStudio?.({ workspace: btn.dataset.id, editor: btn.dataset.editor, environment: hm.environment, from: 'home' }); return;
    }
    if (a === 'open-project') { e.preventDefault(); const id = String(btn.dataset.id || ''); if (id && hm.environment) window.pragOpenStudio?.({project: id, environment: hm.environment, from: 'home'}); }
  });
}
