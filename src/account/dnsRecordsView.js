// src/account/dnsRecordsView.js
//
// A DOMAIN'S RECORDS, ONE AT A TIME (2026-12-22, Cameron: the platform owner manages the platform's own domain "in the ui
// here on the platform", and so does every user for theirs). Until now the Domains card showed a name's records as a
// table nobody could change: no record could be added once a move finished, and none changed or removed at all.
//
// This file draws the table with Add, Change and Remove, and reads the form back. It draws only: the caller owns the
// reads, the presses and the state, so the same table serves an environment's Domains card (environment.js, the routes
// v1/environment/domains/dns/record/*) and the platform owner's Domains page (domainsDesk.js, v1/admin/domains/platform/*).
// The backend is the judge of every record (auth/dnsRecords.js): what it refuses comes back in words with the field
// named, and a record the email, the website or a proof depends on comes back once as a question (409 CONFIRM_NEEDED)
// before it is changed or removed.
//
//   data   the backend's answer: { records: [{ type, name, label, content, ttl, priority?, data?, kind, locked, carries }],
//          counts, editable, where, live, limits: { ttlMin, ttlMax }, kinds }
//   st     the caller's state for this name:
//          { form: null | { mode: 'add' | 'change', i?, v: { type, name, content, ttl, priority, weight, port, target, flag, tag } },
//            ask: null | { verb: 'change' | 'remove', i, words },   a change the backend asked about once
//            busy: '' | 'add' | 'change' | 'remove', busyI: number, error: '', field: '', note: '' }
//   A      name -> the action a control carries: a string for the Environment section ('domain-rec-add'), or an object
//          such as { dom: 'rec-add' } for another section's own listener (cards.js iconBtn)
//
// The fields a kind needs are all in the form; the stylesheet shows the ones for the kind chosen (css/views/environment.css,
// .ev-rec-form). No script runs on the choice, so the form works the same under the site's script policy everywhere.

import { esc } from '../ui/words.js';
import { ico, iconBtn, leadBtn, stateLead, stateIcon } from './cards.js';

const ROW_WORD = { website: 'Website', email: 'Email', verification: 'Verification', other: 'Other' };
export const KINDS = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA', 'NS'];
const KIND_HINT = {
  A: 'An IPv4 address, like 198.51.100.7.',
  AAAA: 'An IPv6 address, like 2001:db8::1.',
  CNAME: 'The full name it points to, like example.github.io. A CNAME is the only record its name can carry.',
  MX: 'The mail server’s full name. The lowest priority is tried first.',
  TXT: 'The text, without quotation marks.',
  SRV: 'Its name is _service._protocol, like _sip._tls.',
  CAA: 'Which certificate authority may issue for the domain, like letsencrypt.org.',
  NS: 'A nameserver’s full name, for a part of the domain kept somewhere else.'
};

/** A lifetime in the words a person uses: 300 -> "5 minutes". */
export function lifetimeWords(ttl) {
  const n = Number(ttl) || 0;
  if (n > 0 && n % 86400 === 0) return `${n / 86400} day${n === 86400 ? '' : 's'}`;
  if (n > 0 && n % 3600 === 0) return `${n / 3600} hour${n === 3600 ? '' : 's'}`;
  if (n > 0 && n % 60 === 0) return `${n / 60} minute${n === 60 ? '' : 's'}`;
  return `${n} second${n === 1 ? '' : 's'}`;
}
/** The lifetimes offered, inside the DNS host's own range, with the record's present one kept when it is another. */
export function lifetimeChoices(limits, current) {
  const lo = Number(limits?.ttlMin) || 60, hi = Number(limits?.ttlMax) || 86400;
  const base = [300, 1800, 3600, 14400, 43200, 86400].filter(n => n >= lo && n <= hi);
  const cur = Number(current) || 0;
  if (cur >= lo && cur <= hi && !base.includes(cur)) base.push(cur);
  return base.sort((a, b) => a - b);
}
/** What a record's value column says. */
export function valueWords(r) {
  if (r.type === 'MX') return `${r.priority ?? ''} ${r.content}`.trim();
  return String(r.content ?? '');
}
/** A record as it is sent back to say which one is meant (`was`, or the record to remove). */
export function recordOf(r) {
  return { type: r.type, name: r.name, content: r.content, ...(r.type === 'MX' ? { priority: r.priority } : {}), ...(r.data ? { data: r.data } : {}) };
}
/** A form's starting values: empty for Add, the record's own for Change. */
export function formValues(r = null, limits = null) {
  if (!r) return { type: 'A', name: '', content: '', ttl: Math.min(3600, Number(limits?.ttlMax) || 3600), priority: '10', weight: '0', port: '', target: '', flag: '0', tag: 'issue' };
  const d = r.data || {};
  return {
    type: r.type, name: r.label === '@' ? '@' : String(r.label || ''), ttl: Number(r.ttl) || 3600,
    content: r.type === 'CAA' ? String(d.value ?? '') : r.type === 'SRV' ? '' : String(r.content ?? ''),
    priority: String(r.type === 'SRV' ? (d.priority ?? 0) : (r.priority ?? 10)), weight: String(d.weight ?? 0), port: String(d.port ?? ''), target: String(d.target ?? ''),
    flag: String(d.flags ?? 0), tag: String(d.tag || 'issue')
  };
}
/** The record a form holds, in the fields the backend reads. `root` is the element the form was drawn into. */
export function readForm(root, host) {
  const f = root?.querySelector?.(`[data-rec-form="${cssEscape(host)}"]`);
  if (!f) return null;
  const val = (n) => String(f.querySelector(`[name="${n}"]`)?.value ?? '').trim();
  const type = val('type').toUpperCase();
  const rec = { type, name: val('name') || '@', ttl: Number(val('ttl')) || undefined };
  if (type === 'SRV') rec.data = { priority: val('priority'), weight: val('weight'), port: val('port'), target: val('target') };
  else if (type === 'CAA') rec.data = { flags: val('flag'), tag: val('tag'), value: val('content') };
  else { rec.content = val('content'); if (type === 'MX') rec.priority = val('priority'); }
  return rec;
}
/** The form's values as typed, kept so a repaint (an error, a question) does not empty what the person wrote. */
export function readFormValues(root, host) {
  const f = root?.querySelector?.(`[data-rec-form="${cssEscape(host)}"]`);
  if (!f) return null;
  const val = (n) => String(f.querySelector(`[name="${n}"]`)?.value ?? '');
  return { type: val('type'), name: val('name'), content: val('content'), ttl: Number(val('ttl')) || 3600, priority: val('priority'), weight: val('weight'), port: val('port'), target: val('target'), flag: val('flag'), tag: val('tag') };
}
function cssEscape(s) { return String(s).replace(/["\\]/g, '\\$&'); }

function formHtml({ host, data, st, A }) {
  const f = st.form;
  if (!f) return '';
  const v = f.v || formValues(null, data.limits);
  const changing = f.mode === 'change';
  const row = changing ? (data.records || [])[f.i] : null;
  const kinds = (data.kinds || KINDS).filter(k => KINDS.includes(k));
  const out = st.busy === f.mode;
  const bad = (name) => (st.field === name ? ' aria-invalid="true"' : '');
  const field = (name, label, input, cls = '') => `<label class="ev-rec-f ev-rec-f-${name} ${cls}"><span>${esc(label)}</span>${input}</label>`;
  const text = (name, value, attrs = '') => `<input class="acct-input"${bad(name)} type="text" name="${name}" value="${esc(value ?? '')}" autocomplete="off" spellcheck="false" ${attrs} />`;
  const ttls = lifetimeChoices(data.limits, v.ttl);
  return `
    <div class="ev-rec-form" data-rec-form="${esc(host)}" role="group" aria-label="${changing ? 'Change a record' : 'Add a record'}">
      <p class="ev-rec-form-h">${changing && row ? `Change ${esc(row.type)} ${esc(row.label === '@' ? host : row.label)}` : 'Add a record'}</p>
      <div class="ev-rec-grid">
        ${field('type', 'Kind', `<select class="acct-input"${bad('type')} name="type" aria-label="Kind of record">${kinds.map(k => `<option value="${k}" ${k === String(v.type).toUpperCase() ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}
        ${field('name', 'Name', `<span class="ev-rec-name">${text('name', v.name, `placeholder="@ for ${esc(host)} itself" aria-label="Name"`)}<span class="ev-rec-suffix">.${esc(host)}</span></span>`)}
        ${field('content', 'Value', text('content', v.content, 'aria-label="Value"'))}
        ${field('priority', 'Priority', `<input class="acct-input"${bad('priority')} type="number" name="priority" min="0" max="65535" step="1" value="${esc(v.priority ?? '')}" aria-label="Priority" />`)}
        ${field('weight', 'Weight', `<input class="acct-input"${bad('weight')} type="number" name="weight" min="0" max="65535" step="1" value="${esc(v.weight ?? '')}" aria-label="Weight" />`)}
        ${field('port', 'Port', `<input class="acct-input"${bad('port')} type="number" name="port" min="1" max="65535" step="1" value="${esc(v.port ?? '')}" aria-label="Port" />`)}
        ${field('target', 'Target', text('target', v.target, 'aria-label="Target" placeholder="sipdir.example.net"'))}
        ${field('flag', 'Flag', `<select class="acct-input"${bad('flags')} name="flag" aria-label="Flag"><option value="0" ${String(v.flag) === '0' ? 'selected' : ''}>0</option><option value="128" ${String(v.flag) === '128' ? 'selected' : ''}>128 (critical)</option></select>`)}
        ${field('tag', 'Tag', `<select class="acct-input"${bad('tag')} name="tag" aria-label="Tag">${['issue', 'issuewild', 'iodef'].map(t => `<option value="${t}" ${t === v.tag ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
        ${field('ttl', 'Lifetime', `<select class="acct-input"${bad('ttl')} name="ttl" aria-label="Lifetime">${ttls.map(n => `<option value="${n}" ${Number(v.ttl) === n ? 'selected' : ''}>${esc(lifetimeWords(n))}</option>`).join('')}</select>`)}
      </div>
      <p class="acct-card-note ev-rec-hint">${kinds.map(k => `<span data-kind="${k}">${esc(KIND_HINT[k] || '')}</span>`).join('')}</p>
      ${st.error ? `<p class="acct-error ev-dom-note" role="alert">${esc(st.error)}</p>` : ''}
      <div class="ev-dom-actions act-row">
        ${stateLead(A(changing ? 'change-save' : 'add-save'), changing ? 'check' : 'plus', changing ? 'Save' : 'Add', { out, busyWord: changing ? 'Saving…' : 'Adding…' }, `data-host="${esc(host)}"${changing ? ` data-i="${f.i}"` : ''}`, 'btn-primary')}
        ${out ? '' : leadBtn(A('form-close'), 'x', 'Cancel', `data-host="${esc(host)}"`)}
      </div>
    </div>`;
}

/** The question the backend asked once before a change to a record something depends on. */
function askHtml({ host, st, A }) {
  const a = st.ask;
  if (!a) return '';
  const out = st.busy === a.verb;
  return `
    <div class="ev-rec-ask" role="alert">
      <p>${esc(a.words)}</p>
      <div class="ev-dom-actions act-row">
        ${stateLead(A(a.verb === 'remove' ? 'remove-confirm' : 'change-confirm'), a.verb === 'remove' ? 'trash' : 'check', a.verb === 'remove' ? 'Remove it' : 'Save the change', { out, busyWord: a.verb === 'remove' ? 'Removing…' : 'Saving…' }, `data-host="${esc(host)}" data-i="${a.i}"`, 'btn-primary')}
        ${out ? '' : leadBtn(A('ask-close'), 'x', 'Keep it', `data-host="${esc(host)}"`)}
      </div>
    </div>`;
}

/**
 * The name's records with their actions, the form when one is open, and the question when the backend asked one.
 * `showKind` adds the Website / Email / Verification / Other column the Domains card has always carried.
 */
export function recordsHtml({ host, data, st = {}, A, showKind = true }) {
  if (!data) return '';
  const rows = data.records || [];
  const editable = data.editable !== false;
  const busyRow = (i, verb) => st.busy === verb && st.busyI === i;
  const any = !!st.busy;
  const waiting = any ? 'Wait for the change being made' : '';
  const tr = (r, i) => {
    const acts = !editable ? ''
      : r.locked
        ? `<span class="ev-rec-lock" data-tip="${esc('PragOptics reads this record to know the domain is yours. It stays while the domain is here.')}" aria-label="This record cannot be changed here" tabindex="0">${ico('lock')}</span>`
        : `${stateIcon(A('change'), 'edit', 'Change this record', { out: false, waiting }, `data-host="${esc(host)}" data-i="${i}"`)}${stateIcon(A('remove'), 'trash', 'Remove this record', { out: busyRow(i, 'remove'), busyWord: 'Removing…', waiting: any && !busyRow(i, 'remove') ? waiting : '' }, `data-host="${esc(host)}" data-i="${i}"`)}`;
    return `<tr${st.form?.mode === 'change' && st.form.i === i ? ' class="is-editing"' : ''}>
      ${showKind ? `<td class="ev-rec-c-row" data-th="Row"${r.carries ? ` title="${esc(`Carries ${r.carries}`)}"` : ''}>${esc(ROW_WORD[r.kind] || 'Other')}</td>` : ''}
      <td class="ev-rec-c-name" data-th="Name"><code>${esc(r.label === '@' ? host : (r.label || r.name))}</code></td>
      <td class="ev-rec-c-type" data-th="Type"><code>${esc(r.type)}</code></td>
      <td class="ev-rec-c-value" data-th="Value" title="${esc(valueWords(r))}"><code>${esc(valueWords(r))}</code></td>
      <td class="ev-rec-c-ttl" data-th="Lifetime">${esc(lifetimeWords(r.ttl))}</td>
      ${editable ? `<td class="ev-actions-cell"><div class="act-row">${acts}</div></td>` : ''}
    </tr>`;
  };
  const cols = (showKind ? 5 : 4) + (editable ? 1 : 0);
  const where = data.where
    ? `<p class="acct-card-note ev-dom-note">${data.live === false ? `These are a copy kept in ${esc(data.where)}. It does not answer for ${esc(host)} yet; a change here changes the copy.` : `These are kept in ${esc(data.where)} and answer for ${esc(host)} now. A change is picked up as resolvers’ copies run out.`}</p>` : '';
  return `
    <div class="ev-recs" data-recs="${esc(host)}">
      <div class="adm-table-scroll ev-dom-recs">
        <table class="adm-table adm-table--wrap ev-rec-table">
          <thead><tr>${showKind ? '<th class="ev-rec-c-row">Row</th>' : ''}<th class="ev-rec-c-name">Name</th><th class="ev-rec-c-type">Type</th><th class="ev-rec-c-value">Value</th><th class="ev-rec-c-ttl">Lifetime</th>${editable ? '<th class="ev-actions-head"><span class="sr-only">Actions</span></th>' : ''}</tr></thead>
          <tbody>${rows.map(tr).join('') || `<tr><td colspan="${cols}">No records yet.</td></tr>`}</tbody>
        </table>
      </div>
      ${where}
      ${st.note ? `<p class="acct-card-note ev-dom-note ev-rec-done" role="status">${esc(st.note)}</p>` : ''}
      ${!st.form && st.error ? `<p class="acct-error ev-dom-note" role="alert">${esc(st.error)}</p>` : ''}
      ${askHtml({ host, st, A })}
      ${st.ask ? '' : formHtml({ host, data, st, A })}
      ${editable && !st.form && !st.ask ? `<div class="ev-dom-actions act-row">${stateLead(A('add'), 'plus', 'Add a record', { out: false, waiting }, `data-host="${esc(host)}"`)}</div>` : ''}
    </div>`;
}
