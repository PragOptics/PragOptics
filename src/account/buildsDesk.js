// src/account/buildsDesk.js
//
// THE BUILDS DESK (2026-09-21). Two sections of the account panel over the same registry:
//
//   My Builds (every customer): what this person published from the Studio, with its status: on
//   the board, awaiting review, or sent back with the operator's reason. GET v1/builds with the
//   session lists the person's own drafts and pending builds beside the public ones.
//
//   Builds (Internal, operators): the queue. Every build on the platform, pending first, with
//   Approve and Reject. GET v1/admin/builds; POST v1/admin/builds/{id}/approve | reject.
//
// A module that declares actions for the assistant is marked Assistant-ready, the same mark the
// public board and the Studio show.

import { PRAG_API_BASE } from '../runtime/config.js';
import { iconBtn, leadBtn, armed, busy } from './cards.js';
import { explainLink } from '../components/explainer.js';

const BUILDS_URL = `${PRAG_API_BASE}/builds`;
const ADMIN_BUILDS_URL = `${PRAG_API_BASE}/admin/builds`;

let D = null;

const TYPE_LABEL = { module: 'Module', template: 'Template', plugin: 'Plugin', automation: 'Automation', tool: 'Tool' };
const STATUS_LABEL = { published: 'On the board', pending: 'Awaiting review', rejected: 'Sent back', draft: 'Not finished', superseded: 'Replaced by a newer build' };
// the chain (2026-09-21): a finished build is a ready draft its builder proves on their own environment; Submit sends it
// for review, Retract takes a pending one back, Remove drops a draft or a sent-back build; the operator reads What changed
function statusLabel(b) { const s = String(b.status || 'draft'); return s === 'draft' && b.ready ? 'Draft, ready to submit' : (STATUS_LABEL[s] || s); }

function fmtSize(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}
// My Builds reads the public list's rows (decision 34: no manifest on a row; the list says assistantReady and, for the
// caller's own, settingsCount); the operator's queue reads v1/admin/builds, the full build with its manifest.
function assistantReady(b) { return b?.assistantReady === true || !!(b?.manifest && Array.isArray(b.manifest.actions) && b.manifest.actions.length); }
function buildIdOf(b) { return /^[A-Za-z0-9]{6,40}$/.test(String(b?.buildId || '')) ? String(b.buildId) : ''; }

function rowHtml(b, { operator = false, reviewEmail = false } = {}) {
  const e = D.escapeHtml;
  const status = String(b.status || 'draft');
  const settings = b.manifest && Array.isArray(b.manifest.settings) ? b.manifest.settings.length : (Number(b.settingsCount) || 0);
  return `
    <tr data-build-row="${e(buildIdOf(b))}">
      <td class="cell-ellip"><b>${e(b.name)}</b> <span class="adm-muted">v${e(b.version || '')}</span>
        ${b.summary ? `<div class="adm-muted">${e(b.summary)}</div>` : ''}
        <div class="adm-muted">${e(TYPE_LABEL[b.type] || 'Build')}${settings ? ` · ${settings} setting${settings === 1 ? '' : 's'}` : ''} · ${e(fmtSize(b.size))}${assistantReady(b) ? ' · <span class="acct-tag">Assistant-ready</span>' : ''}</div></td>
      <td class="cell-ellip">${e(b.handle || '')}</td>
      <td class="cell-tight"><span class="acct-tag${status === 'published' ? ' is-verified' : status === 'pending' ? ' is-pending' : status === 'rejected' ? ' is-bad' : ''}">${e(statusLabel(b))}</span>${b.revision ? ` <span class="adm-muted">rev ${e(String(b.revision))}</span>` : ''}
        ${status === 'rejected' && b.reason ? `<div class="adm-muted ev-wrap">${e(b.reason)}</div>` : ''}${Number(b.installs) ? `<div class="adm-muted">installed ${e(String(b.installs))} time${b.installs === 1 ? '' : 's'}</div>` : ''}</td>
      <td class="adm-muted cell-tight">${e(D.fmtDate(b.publishedAt || b.updatedAt || b.createdAt))}</td>
      <td class="cell-tight tm-actions ev-actions-cell"><span class="act-row">
        ${(() => { const at = `data-id="${e(buildIdOf(b))}" data-name="${e(b.name)}"`; return [
          !operator && ((status === 'draft' && b.ready) || status === 'rejected') ? leadBtn({ build: 'submit' }, 'upload', 'Submit for review', at, 'btn-primary') : '',
          status === 'pending' ? iconBtn({ build: 'diff' }, 'eye', 'What changed against the version on the board', at) : '',
          operator && (status === 'pending' || status === 'rejected') ? iconBtn({ build: 'approve' }, 'checkCircle', 'Approve: list it for everyone', at, 'btn-primary') : '',
          operator && status === 'pending' ? iconBtn({ build: 'reject' }, 'xCircle', 'Reject: send it back with a reason the builder reads', at, 'is-risky') : '',
          operator && reviewEmail && status === 'pending' ? iconBtn({ build: 'notify-review' }, 'mail', 'Send review email to the configured reviewers', at) : '',
          !operator && status === 'pending' ? iconBtn({ build: 'retract' }, 'undo', 'Retract the review request', at) : '',
          !operator && (status === 'draft' || status === 'rejected' || status === 'pending') ? iconBtn({ build: 'remove' }, 'trash', 'Remove this build and its files', at, 'is-risky') : ''
        ].join(''); })()}
      </span></td>
    </tr>
    <tr class="bd-diff-row" data-diff-for="${e(buildIdOf(b))}" hidden><td colspan="5" class="bd-diff-cell"></td></tr>
    <tr class="bd-reason-row" data-reason-for="${e(buildIdOf(b))}" hidden><td colspan="5">
      <div class="tm-inline-edit bd-reason">
        <input class="acct-input" type="text" maxlength="400" placeholder="Why it is sent back; the builder reads this" aria-label="Reason for sending it back" />
        <span class="act-row">${iconBtn({ build: 'reject-send' }, 'send', 'Send it back with this reason', `data-id="${e(buildIdOf(b))}"`, 'btn-primary')}${iconBtn({ build: 'reject-cancel' }, 'x', 'Cancel', `data-id="${e(buildIdOf(b))}"`)}</span>
      </div>
    </td></tr>`;
}

// THE BOARD BY STATE (2026-12-07, the panel's one list look): what waits for review first, then what is on the board,
// what was sent back and the drafts, each group with its count, in the label list's own frame (css ev-label-*). The rows
// are the ones this desk always drew: a build's row carries its diff and its send-back reason as rows under it, opened in
// place, so the table keeps its own row markup and handlers inside that frame.
const BUILD_STATES = [['pending', 'Awaiting review'], ['board', 'On the board'], ['rejected', 'Sent back'], ['draft', 'Drafts']];
export function buildGroups(rows) {
  const state = b => { const s = String(b?.status || 'draft'); return s === 'pending' || s === 'rejected' || s === 'draft' ? s : 'board'; };
  return BUILD_STATES.map(([key, heading]) => ({ key, heading, rows: (Array.isArray(rows) ? rows : []).filter(b => state(b) === key) })).filter(g => g.rows.length);
}
function tableHtml(rows, { operator = false, reviewEmail = false } = {}) {
  const e = D.escapeHtml;
  return `<div class="ev-labels bd-list">${buildGroups(rows).map(g => `
    <section class="ev-label-group" aria-label="${e(g.heading)}"><h5>${e(g.heading)} <span>${g.rows.length}</span></h5>
      <div class="adm-table-scroll ev-label-scroll">
        <table class="adm-table adm-table--wrap">
          <thead><tr><th>Build</th><th>Builder</th><th>Status</th><th>When</th><th class="ev-actions-head"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${g.rows.map(b => rowHtml(b, { operator, reviewEmail })).join('')}</tbody>
        </table>
      </div>
    </section>`).join('')}</div>`;
}

/** What changed in a build against the one it replaces, rendered under its row (the chain, 2026-09-21). */
function diffHtml(d) {
  const e = D.escapeHtml, m = d.manifest || {};
  const list = (arr) => arr.length ? arr.map(x => `<code>${e(String(x))}</code>`).join(', ') : '<span class="adm-muted">none</span>';
  const changed = (arr, key) => arr.length ? arr.map(c => `<code>${e(String(c[key]))}</code> <span class="adm-muted">(${e(Object.keys(c.to || {}).filter(k => JSON.stringify((c.from || {})[k]) !== JSON.stringify((c.to || {})[k])).join(', ') || 'changed')})</span>`).join(', ') : '<span class="adm-muted">none</span>';
  const files = (d.files || []).map(f => `<tr><td><code>${e(f.path)}</code></td><td>${e(f.change)}</td><td class="adm-num">${e(fmtSize(f.size[0] || 0))} \u2192 ${e(fmtSize(f.size[1] || 0))}</td></tr>`).join('');
  const text = Object.entries(d.text || {}).map(([path, td]) => td.tooLarge
    ? `<p class="adm-muted">${e(path)}: too large to show line by line (${e(String(td.linesA))} \u2192 ${e(String(td.linesB))} lines).</p>`
    : `<details><summary><code>${e(path)}</code>: +${e(String(td.added))} \u2212${e(String(td.removed))} lines</summary><pre class="bd-diff">${(td.hunks || []).map(h => h.lines.map(l => `<span class="${l[0] === '+' ? 'is-add' : l[0] === '-' ? 'is-del' : ''}">${e(l)}</span>`).join('\n')).join('\n\u2026\n')}</pre></details>`).join('');
  return `
    <div class="bd-diff-box">
      <p class="adm-note">${d.against ? `Revision ${e(String(d.revision))}, against v${e(d.against.version)} on the board since ${e(D.fmtDate(d.against.publishedAt))}${Number(d.against.installs) ? `, installed ${e(String(d.against.installs))} time${d.against.installs === 1 ? '' : 's'}` : ''}. Version ${e(m.version?.from || '')} \u2192 ${e(m.version?.to || '')}.` : 'The first build of this module: nothing to compare against.'}</p>
      ${m.name ? `<p class="adm-note">Name: ${e(m.name.from)} \u2192 ${e(m.name.to)}</p>` : ''}${m.summary ? `<p class="adm-note">Summary: ${e(m.summary.from)} \u2192 ${e(m.summary.to)}</p>` : ''}
      <p class="adm-note"><b>Settings</b> added ${list(m.settings?.added || [])}; removed ${list(m.settings?.removed || [])}; changed ${changed(m.settings?.changed || [], 'key')}.</p>
      <p class="adm-note"><b>Actions</b> added ${list(m.actions?.added || [])}; removed ${list(m.actions?.removed || [])}; changed ${changed(m.actions?.changed || [], 'name')}. <b>Doors</b> added ${list(m.doors?.added || [])}; removed ${list(m.doors?.removed || [])}.</p>
      <div class="adm-table-scroll ev-label-scroll"><table class="adm-table adm-table--wrap"><thead><tr><th>File</th><th>Change</th><th class="adm-num">Size</th></tr></thead><tbody>${files}</tbody></table></div>
      ${text}
    </div>`;
}
async function toggleDiff(btn, host) {
  const id = btn.dataset.id;
  const row = host.querySelector(`[data-diff-for="${CSS.escape(id)}"]`);
  if (!row) return;
  if (btn.disabled) return;
  if (!row.hidden) { row.hidden = true; return; }
  const cell = row.querySelector('.bd-diff-cell');
  const done = busy(btn, 'Reading the changes…');
  cell.innerHTML = '<p class="adm-note">Reading the changes\u2026</p>'; row.hidden = false;
  try { const d = await D.apiFetch(`${BUILDS_URL}/${encodeURIComponent(id)}/diff`); cell.innerHTML = diffHtml(d); }
  catch (ex) { cell.innerHTML = `<p class="adm-error">${D.escapeHtml(D.friendlyError(ex, 'Could not read the changes.'))}</p>`; }
  finally { done(); }
}

/** Internal: every build, pending first, with Approve and Reject. */
export async function renderBuildsQueue(main, deps) {
  D = deps;
  main.innerHTML = `
    <header class="adm-sec-head"><h2 class="adm-sec-title">Builds ${explainLink('builds-review', 'How the board works')}</h2><div class="ev-actions">${iconBtn({ builds: 'refresh' }, 'refresh', 'Refresh', 'id="bqRefresh"')}</div></header>
    <p class="adm-error" id="bqError" hidden></p>
    <p class="adm-note" id="bqNotice" role="status" hidden></p>
    <div id="bqBody"><p class="adm-note">Loading…</p></div>
  `;
  const host = document.getElementById('bqBody');
  document.getElementById('bqRefresh')?.addEventListener('click', (ev) => {
    const btn = ev.currentTarget;
    if (btn.disabled) return;
    host.innerHTML = '<p class="adm-note">Loading…</p>';
    const done = busy(btn, 'Loading…');
    load().finally(done);
  });
  const load = async () => {
    try {
      const d = await D.apiFetch(ADMIN_BUILDS_URL);
      const rows = d.builds || [];
      if (!rows.length) { host.innerHTML = `<p class="adm-empty">Nothing published yet. Publish a web app as a module from the Studio's Export menu.</p>`; return; }
      const pending = rows.filter(b => b.status === 'pending').length;
      host.innerHTML = `${pending ? `<p class="adm-note"><b>${pending}</b> awaiting review.</p>` : ''}${tableHtml(rows, { operator: true, reviewEmail: d.reviewEmail === true })}`;
      host.querySelectorAll('[data-build-action]').forEach(btn => btn.addEventListener('click', async () => {
        const id = btn.dataset.id, verb0 = btn.dataset.buildAction;
        if (verb0 === 'diff') return void toggleDiff(btn, host);
        const reasonRow = host.querySelector(`[data-reason-for="${CSS.escape(id)}"]`);
        if (verb0 === 'reject') { if (reasonRow) { reasonRow.hidden = false; reasonRow.querySelector('input')?.focus(); } return; }
        if (verb0 === 'reject-cancel') { if (reasonRow) reasonRow.hidden = true; return; }
        const verb = verb0 === 'reject-send' ? 'reject' : verb0;
        const reason = verb === 'reject' ? String(reasonRow?.querySelector('input')?.value || '').trim() : '';
        if (verb === 'reject' && !reason) { D.showError('bqError', 'Give the builder a reason; they read it.'); reasonRow?.querySelector('input')?.focus(); return; }
        if (btn.disabled) return;
        D.showError('bqError', '');
        const notice = document.getElementById('bqNotice');
        if (notice) notice.hidden = true;
        const done = busy(btn, verb === 'notify-review' ? 'Sending review email…' : verb === 'reject' ? 'Sending it back…' : 'Approving…');
        try {
          await D.apiFetch(`${ADMIN_BUILDS_URL}/${encodeURIComponent(id)}/${verb}`, { method: 'POST', body: JSON.stringify(verb === 'reject' ? { reason } : {}) });
          if (verb === 'notify-review' && notice) { notice.textContent = 'Review email sent through the configured notification route. The module is still awaiting review.'; notice.hidden = false; }
          await load();
        } catch (ex) { D.showError('bqError', D.friendlyError(ex, `Could not ${verb} it.`)); }
        finally { done(); }
      }));
    } catch (ex) {
      host.innerHTML = '';
      if (ex?.status === 404) { host.innerHTML = `<p class="adm-empty">The builds routes are not on this lane yet.</p>`; return; }
      D.showError('bqError', D.friendlyError(ex, 'Could not load the builds.'));
    }
  };
  await load();
}

/**
 * A customer's own builds, with their status. The page is painted once; the list is read into it by load(), and the
 * refresh stays the same control the whole time: disabled and saying "Loading…" while the read is out (cards.js
 * busy()), its label back on the answer, so a second press never starts a second read. An action on a build reads the
 * list again the same way.
 */
export async function renderMyBuilds(main, deps) {
  D = deps;
  main.innerHTML = `
    <header class="acct-sec-head"><h2 class="acct-sec-title">My Builds ${explainLink('my-builds', 'How this works')}</h2><div class="ev-actions">${iconBtn({ builds: 'refresh' }, 'refresh', 'Refresh', 'id="mbRefresh"')}</div></header>
    <p class="acct-error" id="mbError" hidden></p>
    <div id="mbBody"><p class="acct-loading">Loading…</p></div>
  `;
  const host = document.getElementById('mbBody');
  const refresh = document.getElementById('mbRefresh');
  const load = async () => {
    if (!host.isConnected) return;
    const done = busy(refresh, 'Loading…');
    try {
      const me = D.cachedPing()?.user;
      const d = await D.apiFetch(BUILDS_URL);
      if (!host.isConnected) return;
      // the list marks the caller's own rows (mine); publisherUserId is how a list from before decision 34 said it
      const mine = (d.builds || []).filter(b => b.mine === true || (me && (String(b.publisherUserId || '') === String(me.userId || me.rowKey || me.id || '') || b.status !== 'published')));
      if (!mine.length) { host.innerHTML = `<p class="acct-empty">Nothing yet. In the Studio, open a web app and choose Export, Publish as a module.</p>`; return; }
      host.innerHTML = tableHtml(mine);
      // the builder's own chain: Submit for review, Retract, Remove, What changed
      host.querySelectorAll('[data-build-action]').forEach(btn => btn.addEventListener('click', async () => {
        const id = btn.dataset.id, verb = btn.dataset.buildAction;
        if (verb === 'diff') return void toggleDiff(btn, host);
        if (verb === 'remove' && !armed(btn, 'Remove?')) return;
        if (btn.disabled) return;
        D.showError('mbError', '');
        const doneAct = busy(btn, { submit: 'Submitting for review…', retract: 'Retracting…', remove: 'Removing…' }[verb] || 'Working…', { hold: [refresh], why: 'Wait for the change to the build to finish' });
        try {
          if (verb === 'remove') await D.apiFetch(`${BUILDS_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' });
          else await D.apiFetch(`${BUILDS_URL}/${encodeURIComponent(id)}/${verb}`, { method: 'POST', body: '{}' });
          doneAct();
          await load();
        } catch (ex) { D.showError('mbError', D.friendlyError(ex, `Could not ${verb} it.`)); }
        finally { doneAct(); }
      }));
    } catch (ex) {
      if (!host.isConnected) return;
      host.innerHTML = '';
      D.showError('mbError', D.friendlyError(ex, 'Could not load your builds.'));
    } finally { done(); }
  };
  refresh?.addEventListener('click', (ev) => {
    if (ev.currentTarget.disabled) return;
    D.showError('mbError', '');
    load();
  });
  await load();
}
