// src/account/domainsDesk.js
//
// THE PLATFORM OWNER'S DOMAINS (2026-12-22). Cameron: "it still doesnt resolve me as the platform admin being able to
// manage it in the ui here on the platform, and you said nothing about all other users and their domains".
//
// Two things the platform owner had no page for. First, the platform's own name: the Domains card refuses it by design
// (no customer may claim one of the platform's names), so its records, its registration and its move could only be seen
// or changed on Spaceship's own site. Here each of the platform's names shows where it answers from, whether DNSSEC
// validates, what Spaceship says of its registration, its records one at a time (the same table as a customer's card,
// dnsRecordsView.js), the copy into Spaceship's DNS, the switch to Spaceship's nameservers and the switch back, and who
// did what. Second, every environment's domains in one list: whose each is, its state, who writes its records, its move,
// its registration, and what the registrar last said about a name the platform holds.
//
//   GET  v1/admin/domains?cursor=&limit=     -> { ok, domains, next, platform: { zones } }   (the first page carries platform)
//   POST v1/admin/domains/facts              { environmentId, host } -> { ok, missing, facts, concerns }
//   POST v1/admin/domains/platform/{step}    { zone, ... }   step: facts | records | record-add | record-change |
//                                            record-remove | copy | switch | switch-back
//
// Platform owner only: the section shows for isOwner and the backend checks isOwner again on every call. The list reads
// the platform's own tables; nothing is asked of Spaceship until a button asks. A step that changes what the internet
// reads (the switch, the switch back, a change to a record the platform runs on) comes back once as a question in the
// backend's own words (409 CONFIRM_NEEDED) and is made on the second press.

import { PRAG_API_BASE } from '../runtime/config.js';
import { esc } from '../ui/words.js';
import { iconBtn, leadBtn, stateLead, stateIcon } from './cards.js';
import { recordListHtml, listFilter } from './recordList.js';
import { nameDay, renewalStanding } from './domainFamilies.js';
import { listHost } from './listControls.js';
import { recordsHtml, readForm, readFormValues, recordOf, formValues } from './dnsRecordsView.js';

const URL = `${PRAG_API_BASE}/admin/domains`;
export const DOMAINS_LIST = 'admin-domains';

let D = null;   // deps from account.js: apiFetch, escapeHtml, friendlyError, fmtDate
/** The desk's state. zone[z] holds what a press on that name is doing; recs/recSt are its records table's. */
const dd = { loading: true, error: '', zones: [], platformError: '', domains: [], next: '', more: false, seq: 0, zone: {}, recs: {}, recSt: {}, rowBusy: {}, rowNote: {} };

const A = (name) => ({ dd: name });
const when = (iso) => (iso ? esc(D.fmtDate ? D.fmtDate(iso) : iso) : '');
const muted = (t) => `<span class="adm-muted">${esc(t)}</span>`;
const tag = (t, cls = '') => `<span class="acct-tag ${cls}">${esc(t)}</span>`;
const sub = (t) => (t ? `<span class="ev-label-sub">${esc(t)}</span>` : '');
const zs = (z) => (dd.zone[z] = dd.zone[z] || { busy: '', note: '', error: '', missing: [], copyOpen: false, file: '', names: '', ask: null });
const rs = (z) => (dd.recSt[z] = dd.recSt[z] || { form: null, ask: null, busy: '', busyI: -1, error: '', field: '', note: '' });
const errText = (ex, fallback) => (ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, fallback)));
const post = (path, payload) => D.apiFetch(`${URL}${path}`, { method: 'POST', body: JSON.stringify(payload) });

/* ---------- the words ---------- */

/** Who writes a name's records, in a person's words. */
export function recordsWords(d) {
  const m = d.dns?.managed, p = String(d.dns?.provider || '').toLowerCase();
  const at = p === 'spaceship' ? 'Spaceship' : p === 'azure' ? 'Azure DNS' : p === 'godaddy' ? 'GoDaddy' : p === 'cloudflare' ? 'Cloudflare' : p;
  if (m === 'platform') return `PragOptics, at ${at || 'its DNS host'}`;
  if (m === 'connection') return `PragOptics, in their ${at || 'registrar'} account`;
  return 'The customer, at their own DNS host';
}
/** Where a name's move stands. */
export function moveWords(d) {
  const h = d.hosted;
  if (!h) return '';
  const p = String(h.phase || '').toUpperCase();
  const from = h.dnsHost ? ` from ${h.dnsHost}` : '';
  if (p === 'REVIEW') return `Copied${from}, not switched`;
  if (p === 'SWITCHING') return `Switching${from}`;
  if (p === 'MANAGED') return `Moved${from}`;
  if (p === 'MOVED') return 'Answers from somewhere else now';
  return p;
}
/** What is wrong with a held name as the registrar last read it: [] when nothing is, or when it was never read. */
export function concernWords(facts) {
  const out = [];
  if (!facts) return out;
  const c = facts.concerns || [];
  if (c.includes('missing') || facts.missing) out.push('Not in the platform’s Spaceship account');
  if (c.includes('suspended')) out.push(`Suspended at Spaceship${(facts.suspensions || []).length ? ` (${facts.suspensions.join(', ')})` : ''}`);
  if (c.includes('lifecycle')) out.push(`Spaceship lists it as ${facts.lifecycle}`);
  if (c.includes('verification')) out.push('Registrant not verified');
  if (c.includes('lock')) out.push('Transfer lock is off');
  if (c.includes('expiry')) out.push('Expires soon with auto-renew off');
  return out;
}
/** Whether a held name renews or ends, and why (2026-12-24): the registrar's own switch as the platform last had it, whatever its owner ticked; a paid year renews either way. Plain text. */
export function renewalNote(r) {
  if (!r?.expiresAt) return '';
  const said = r.renewal, on = renewalStanding(r).paid || (typeof said?.autoRenew === 'boolean' ? said.autoRenew : r.autoRenew === true);
  return `${on ? 'Renews' : 'Ends'} ${nameDay(r.expiresAt)}${said?.whyWords && !said.error ? `: ${said.whyWords}` : ''}`;
}
/** A change to auto-renew the registrar did not take: how it still is, how it should be, and what the registrar answered. */
export function switchWords(renewal) {
  const said = String(renewal?.error || '').replace(/\.$/, ''), on = renewal?.autoRenew;
  if (!said) return '';
  return `${typeof on === 'boolean' ? `Auto-renew is still ${on ? 'on' : 'off'} and should be ${on ? 'off' : 'on'}` : 'Auto-renew was not set'}: ${said}`;
}
/** A list row needs a look: the registrar said something is wrong or did not take a change to its auto-renew, its proof record is gone, or its move has an error. */
export function needsLook(d) {
  return concernWords(d.registrar?.facts).length > 0 || !!d.registrar?.renewal?.error || d.status === 'FAILED' || !!d.hosted?.lastError || String(d.hosted?.phase || '') === 'MOVED';
}
export function listGroups(domains, filter) {
  const all = domains || [];
  const held = all.filter(d => d.registrar?.provider === 'spaceship');
  const moving = all.filter(d => d.hosted && ['REVIEW', 'SWITCHING'].includes(String(d.hosted.phase || '').toUpperCase()));
  const look = all.filter(needsLook);
  const filters = [{ value: 'all', text: 'All', count: all.length }, { value: 'held', text: 'Held at Spaceship', count: held.length }, { value: 'moving', text: 'Moving', count: moving.length }, { value: 'look', text: 'Needs a look', count: look.length }];
  const rows = filter === 'held' ? held : filter === 'moving' ? moving : filter === 'look' ? look : all;
  return { filters, rows };
}

/* ---------- the platform's own names ---------- */

/** The platform switched this name to Spaceship's nameservers and has not switched it back since (the times are the backend's, ISO text). */
export function switchedNow(z) {
  return !!z?.switchedAt && (!z.switchedBackAt || String(z.switchedBackAt) < String(z.switchedAt));
}

function factsHtml(z) {
  const f = z.facts;
  const fact = (label, value) => `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  // THE AUTHORITIES (2026-12-22): the nameservers are the registry's own record, or Spaceship's own answer as last kept
  // when the registry was not read; DNSSEC is the registry's record. Never what a public resolver remembers: on the day
  // pragoptics.com was switched this card went on showing the old nameservers from a resolver's copy.
  const ns = (z.nameServers || []).filter(Boolean);
  const whose = z.nameServersFrom === 'registry' ? 'As the registry has them' : z.nameServersFrom === 'registrar' ? 'As Spaceship last answered; the registry was not read' : '';
  const from = ns.length
    ? `${esc(ns.join(', '))}${whose ? `<span class="dd-sub">${esc(whose)}${z.nameServersFrom === 'registry' && z.nameServersChangedAt ? `, last changed ${when(z.nameServersChangedAt)}` : ''}</span>` : ''}`
    : z.answersFromSpaceship === true ? esc('Spaceship’s own') : muted('Not read');
  const sec = z.dnssec === true ? 'On' : z.dnssec === false ? 'Off' : null;
  const rows = [
    fact('Nameservers', from),
    fact('DNSSEC', sec ? esc(sec) : muted(z.nameServersFrom === 'registrar' ? 'Not read: the registry did not answer' : 'Not read')),
    fact('Records kept in', esc(z.where || 'Spaceship’s DNS'))
  ];
  if (f && !f.missing) {
    rows.push(
      fact('Expires', f.expiresAt ? esc(nameDay(f.expiresAt)) : muted('Not said')),
      fact('Spaceship’s auto-renew', esc(f.autoRenew ? 'On' : 'Off')),
      fact('Transfer lock', esc(f.locked ? 'On' : 'Off')),
      fact('Registrant', esc(f.verification === 'success' ? 'Verified' : f.verification ? `Not verified (${f.verification})` : 'Not said')),
      fact('Suspended', esc((f.suspensions || []).length ? f.suspensions.join(', ') : 'No'))
    );
  }
  const read = f ? `<p class="adm-note dd-read">Spaceship’s read of its registration: ${z.factsAt ? when(z.factsAt) : 'time not kept'}.</p>` : '<p class="adm-note dd-read">Its registration has not been read from Spaceship yet.</p>';
  const wrong = concernWords(f);
  return `<dl class="dd-facts">${rows.join('')}</dl>${read}${wrong.length ? `<p class="adm-error dd-wrong" role="alert">${esc(wrong.join('. '))}.</p>` : ''}`;
}
function historyHtml(z) {
  const h = z.history || [];
  if (!h.length) return '';
  const word = { copy: 'Copied its records', switch: 'Switched its nameservers', 'switch-back': 'Switched back', 'record-add': 'Added a record', 'record-change': 'Changed a record', 'record-remove': 'Removed a record' };
  return `<details class="ev-dom-details dd-history"><summary class="adm-muted">What was done (${h.length})</summary><ul>${h.map(x => `<li><b>${esc(word[x.action] || x.action)}</b> ${when(x.at)} by ${esc(x.by || 'the platform owner')}${x.note ? `<span class="dd-history-note">${esc(x.note)}</span>` : ''}</li>`).join('')}</ul></details>`;
}
function zoneHtml(z) {
  const name = z.zone, s = zs(name);
  const out = (k) => s.busy === k;
  const waiting = s.busy ? 'Wait for the request that is out' : '';
  const w = (k) => (s.busy && !out(k) ? waiting : '');
  const shown = !!dd.recs[name];
  const onSpaceship = z.answersFromSpaceship === true;
  // the platform switched it and has not switched it back since: the buttons go by what the platform did as well as by
  // where the name is now, so Switch and Switch back never stand side by side (seen in the local run 2026-12-22)
  const switched = switchedNow(z);
  const canBack = switched && (z.previousNameServers || []).length >= 2;
  const attrs = `data-zone="${esc(name)}"`;
  const copyBox = s.copyOpen ? `
      <div class="ev-rec-form dd-copy">
        <p class="ev-rec-form-h">Copy its records into Spaceship’s DNS</p>
        <p class="acct-card-note">What the internet answers for ${esc(name)} today is copied. Paste the DNS records file from where it lives now (from Microsoft 365, the file its DNS records page gives), and type any other names it carries, one per line. Nothing is switched by a copy.</p>
        <textarea class="acct-input ev-dom-zonefile" rows="4" data-dd-field="file" ${attrs} placeholder="A zone file, or Microsoft 365’s DNS records file (optional)" aria-label="A records file">${esc(s.file)}</textarea>
        <textarea class="acct-input ev-dom-names" rows="2" data-dd-field="names" ${attrs} placeholder="Names, one per line (optional)" aria-label="Names to look up">${esc(s.names)}</textarea>
        <div class="ev-dom-actions act-row">${stateLead(A('copy'), 'copy', 'Copy into Spaceship’s DNS', { out: out('copy'), busyWord: 'Copying…', waiting: w('copy') }, attrs, 'btn-primary')}${out('copy') ? '' : leadBtn(A('copy-close'), 'x', 'Cancel', attrs)}</div>
      </div>` : '';
  const ask = s.ask ? `
      <div class="ev-rec-ask" role="alert">
        <p>${esc(s.ask.words)}</p>
        <div class="ev-dom-actions act-row">${stateLead(A(s.ask.step === 'switch-back' ? 'switch-back-go' : 'switch-go'), s.ask.step === 'switch-back' ? 'undo' : 'zap', s.ask.step === 'switch-back' ? 'Switch back' : 'Switch', { out: out(s.ask.step), busyWord: 'Switching…' }, attrs, 'btn-primary')}${out(s.ask.step) ? '' : leadBtn(A('ask-close'), 'x', 'Keep it', attrs)}</div>
      </div>` : '';
  const missing = (s.missing || []).length ? `<ul class="dd-missing">${s.missing.map(m => `<li><code>${esc(m.type)}</code> <code>${esc(m.name)}</code> <code>${esc(m.content || '')}</code>${m.error ? ` ${esc(m.error)}` : ''}</li>`).join('')}</ul>` : '';
  return `
    <article class="adm-card dd-zone" data-dd-zone="${esc(name)}">
      <h3 class="adm-card-h">${esc(name)} ${onSpaceship ? tag('On Spaceship’s nameservers') : z.answersFromSpaceship === false ? tag('Not switched', 'is-warn') : ''}</h3>
      ${factsHtml(z)}
      <div class="ev-dom-actions act-row">
        ${stateLead(A('facts'), 'refresh', 'Check at Spaceship', { out: out('facts'), busyWord: 'Reading…', waiting: w('facts') }, attrs)}
        ${stateLead(A('records'), shown ? 'eye' : 'list', shown ? 'Hide the records' : 'Show the records', { out: out('records'), busyWord: 'Reading the records…', waiting: w('records') }, attrs)}
        ${s.copyOpen ? '' : stateLead(A('copy-open'), 'copy', 'Copy its records', { out: false, waiting }, attrs)}
        ${onSpaceship || switched || s.ask ? '' : stateLead(A('switch'), 'zap', 'Switch to Spaceship’s nameservers', { out: out('switch'), busyWord: 'Checking the copy…', waiting: w('switch') }, attrs)}
        ${canBack && !s.ask ? stateLead(A('switch-back'), 'undo', 'Switch back', { out: out('switch-back'), busyWord: 'Checking…', waiting: w('switch-back') }, `${attrs} data-tip="${esc(`To the nameservers it had: ${z.previousNameServers.join(', ')}`)}"`) : ''}
      </div>
      ${s.error ? `<p class="adm-error" role="alert">${esc(s.error)}</p>${missing}` : ''}
      ${s.note ? `<p class="adm-note dd-done" role="status">${esc(s.note)}</p>` : ''}
      ${ask}${copyBox}
      ${shown ? recordsHtml({ host: name, data: dd.recs[name], st: rs(name), A: (a) => A(`rec-${a}`) }) : ''}
      ${historyHtml(z)}
    </article>`;
}
function platformHtml() {
  if (dd.platformError) return `<p class="adm-error">${esc(dd.platformError)}</p>`;
  if (!dd.zones.length) return '<p class="adm-empty">The platform has no name of its own set up on this lane.</p>';
  return dd.zones.map(zoneHtml).join('');
}

/* ---------- every environment's domains ---------- */

function listHtml() {
  const filter = listFilter(DOMAINS_LIST, 'all');
  const { filters, rows } = listGroups(dd.domains, filter);
  const more = dd.next ? `<div class="ev-dom-actions act-row dd-more">${stateLead(A('more'), 'plus', 'Load more', { out: dd.more, busyWord: 'Reading…' })}</div>` : '';
  const stateTag = (d) => (d.status === 'VERIFIED' ? tag('Verified') : d.status === 'FAILED' ? tag('Proof record gone', 'is-bad') : tag('Not verified yet', 'is-warn'));
  const reg = (d) => {
    const r = d.registrar;
    if (!r) return muted('At the customer’s own registrar');
    const where = r.provider === 'spaceship' ? 'Spaceship' : r.provider === 'azure' ? 'Azure' : r.provider;
    return `${esc(`Held at ${where}`)}${d.attached ? ` ${tag('attached')}` : ''}${sub(renewalNote(r))}`;
  };
  const said = (d) => {
    const r = d.registrar;
    if (!r || r.provider !== 'spaceship') return muted('—');
    const note = dd.rowNote[`${d.environmentId}|${d.host}`];
    if (!r.facts) return `${muted('Not read yet')}${note ? sub(note) : ''}`;
    const wrong = [...concernWords(r.facts), switchWords(r.renewal)].filter(Boolean);
    return `${wrong.length ? `<span class="dd-wrong-cell">${esc(wrong.join('. '))}</span>` : esc('Nothing wrong')}${sub(`Read ${r.factsAt ? (D.fmtDate ? D.fmtDate(r.factsAt) : r.factsAt) : ''}`)}${note ? sub(note) : ''}`;
  };
  const uses = (d) => [d.binding === 'BOUND' ? 'The Studio' : '', d.serve === 'SERVING' ? 'A website' : '', d.mail ? 'Mail' : ''].filter(Boolean).join(', ');
  return recordListHtml({
    name: DOMAINS_LIST, noun: 'domains', filters, filter,
    columns: [
      { head: 'Domain', card: false, cell: d => `<strong>${esc(d.host)}</strong> ${stateTag(d)}` },
      { head: 'Environment', clip: true, tip: d => `${d.environment || ''} ${d.ownerEmail || ''} ${d.environmentId}`, cell: d => `${d.environment ? esc(d.environment) : muted('Unnamed')}${sub(d.ownerEmail || d.environmentId)}` },
      { head: 'Records written by', cell: d => `${esc(recordsWords(d))}${sub([moveWords(d), d.hosted?.lastError || ''].filter(Boolean).join('. '))}` },
      { head: 'Registration', cell: reg },
      { head: 'At the registrar', cell: said },
      { head: 'Carries', cell: d => (uses(d) ? esc(uses(d)) : muted('Nothing yet')) }
    ],
    groups: [{ key: 'all', rows, empty: dd.domains.length ? 'No domain in this state.' : 'No environment has a domain yet.' }],
    title: d => esc(d.host), marks: stateTag,
    actions: d => `<div class="act-row">${d.registrar?.provider === 'spaceship' ? stateIcon(A('row-facts'), 'refresh', 'Check at Spaceship', { out: dd.rowBusy[`${d.environmentId}|${d.host}`] === true, busyWord: 'Reading…' }, `data-env="${esc(d.environmentId)}" data-host="${esc(d.host)}"`) : ''}</div>`,
    more
  });
}

/* ---------- paint and read ---------- */

function paint() {
  const p = document.getElementById('ddPlatform'), l = document.getElementById('ddList');
  if (p) p.innerHTML = dd.loading && !dd.zones.length ? '<p class="adm-note">Loading…</p>' : platformHtml();
  if (l) l.innerHTML = dd.loading && !dd.domains.length ? '<p class="adm-note">Loading…</p>' : listHost(DOMAINS_LIST, listHtml);
  const er = document.getElementById('ddError');
  if (er) { er.hidden = !dd.error; er.textContent = dd.error; }
}
async function load({ more = false } = {}) {
  const seq = ++dd.seq;
  if (more) dd.more = true; else { dd.loading = true; dd.error = ''; }
  paint();
  try {
    const d = await D.apiFetch(`${URL}?limit=100${more && dd.next ? `&cursor=${encodeURIComponent(dd.next)}` : ''}`);
    if (seq !== dd.seq) return;
    dd.domains = more ? [...dd.domains, ...(d.domains || [])] : (d.domains || []);
    dd.next = String(d.next || '');
    if (!more) { dd.zones = d.platform?.zones || []; dd.platformError = d.platform?.error || ''; }
  } catch (ex) {
    if (seq !== dd.seq) return;
    dd.error = ex?.status === 404 ? 'The Domains desk is not on this lane yet. Deploy the backend that carries it, then reload.' : errText(ex, 'Could not read the domains.');
  }
  dd.loading = false; dd.more = false;
  paint();
}
/** One of the platform's names read again after a step, without reading the whole list. */
async function reloadZones() {
  try { const d = await D.apiFetch(`${URL}?limit=1`); dd.zones = d.platform?.zones || dd.zones; dd.platformError = d.platform?.error || ''; } catch { /* the page keeps what it has; the step's own words stand */ }
}

/* ---------- the presses ---------- */

async function zoneStep(zone, step, payload = {}) {
  const s = zs(zone);
  s.busy = step; s.error = ''; s.note = ''; s.missing = []; paint();
  try {
    const r = await post(`/platform/${step}`, { zone, ...payload });
    s.ask = null;
    if (step === 'facts') { const z = dd.zones.find(x => x.zone === zone); if (z) { z.facts = r.facts; z.factsAt = r.facts?.readAt || z.factsAt; } s.note = 'Read from Spaceship just now.'; }
    else if (step === 'records') dd.recs[zone] = r;
    else if (step === 'copy') { dd.recs[zone] = r; s.copyOpen = false; s.file = ''; s.names = ''; s.note = r.note || ''; s.missing = r.missing || []; if (s.missing.length) s.error = `${s.missing.length} record${s.missing.length === 1 ? '' : 's'} could not be copied:`; await reloadZones(); }
    else { s.note = r.note || ''; await reloadZones(); }
  } catch (ex) {
    const code = ex?.data?.code || '';
    if (code === 'CONFIRM_NEEDED') s.ask = { step, words: ex.data.error };
    else { s.ask = null; s.error = errText(ex, 'That could not be done.'); s.missing = Array.isArray(ex?.data?.missing) ? ex.data.missing : []; }
  }
  s.busy = ''; paint();
}
async function recStep(zone, name, btn) {
  const data = dd.recs[zone];
  if (!data) return;
  const st = rs(zone);
  const i = btn.dataset.i === undefined ? -1 : Number(btn.dataset.i);
  const row = i >= 0 ? (data.records || [])[i] : null;
  const clear = () => { st.error = ''; st.field = ''; st.note = ''; };
  const askWords = (verb) => `This record carries ${row.carries}. ${verb === 'remove' ? 'Removing' : 'Changing'} it can take that down${data.live === false ? ' once this copy answers for the domain' : ''}.`;
  if (name === 'add') { clear(); st.ask = null; st.form = { mode: 'add', v: formValues(null, data.limits) }; return paint(); }
  if (name === 'change') { if (!row) return; clear(); st.ask = null; st.form = { mode: 'change', i, v: formValues(row, data.limits) }; return paint(); }
  if (name === 'form-close') { clear(); st.form = null; return paint(); }
  if (name === 'ask-close') { st.ask = null; return paint(); }
  if (name === 'remove') {
    if (!row) return;
    clear(); st.form = null;
    st.ask = { verb: 'remove', i, was: recordOf(row), words: row.carries ? askWords('remove') : `Remove ${row.type} ${row.label === '@' ? zone : row.label}?` };
    return paint();
  }
  let step = '', verb = '', payload = null;
  if (name === 'add-save') {
    const rec = readForm(document, zone); if (!rec) return;
    st.form.v = readFormValues(document, zone) || st.form.v;
    step = 'record-add'; verb = 'add'; payload = { record: rec };
  } else if (name === 'change-save') {
    const rec = readForm(document, zone); if (!rec || !row) return;
    st.form.v = readFormValues(document, zone) || st.form.v;
    if (row.carries) { clear(); st.ask = { verb: 'change', i, was: recordOf(row), record: rec, words: askWords('change') }; return paint(); }
    step = 'record-change'; verb = 'change'; payload = { was: recordOf(row), record: rec };
  } else if (name === 'change-confirm' && st.ask) { step = 'record-change'; verb = 'change'; payload = { was: st.ask.was, record: st.ask.record, confirm: true }; }
  else if (name === 'remove-confirm' && st.ask) { step = 'record-remove'; verb = 'remove'; payload = { record: st.ask.was, confirm: true }; }
  else return;
  clear(); st.busy = verb; st.busyI = i; paint();
  try {
    const r = await post(`/platform/${step}`, { zone, ...payload });
    dd.recs[zone] = r; st.form = null; st.ask = null; st.note = r.note || '';
  } catch (ex) {
    const code = ex?.data?.code || '';
    if (code === 'CONFIRM_NEEDED' && verb !== 'add') st.ask = { verb, i, was: payload.was || payload.record, record: payload.record, words: ex.data.error };
    else {
      st.error = errText(ex, 'That record could not be saved.'); st.field = ex?.data?.field || '';
      st.ask = null;
      if (code === 'RECORD_GONE') { st.form = null; try { dd.recs[zone] = await post('/platform/records', { zone }); } catch { /* the words above stand */ } }
    }
  }
  st.busy = ''; st.busyI = -1;
  paint();
  if (verb) reloadZones().then(paint);   // the name's history carries the step
}
async function rowFacts(environmentId, host) {
  const key = `${environmentId}|${host}`;
  dd.rowBusy[key] = true; dd.rowNote[key] = ''; paint();
  try {
    const r = await post('/facts', { environmentId, host });
    const d = dd.domains.find(x => x.environmentId === environmentId && x.host === host);
    if (d && d.registrar) { d.registrar.facts = r.missing ? { missing: true, concerns: ['missing'] } : r.facts; d.registrar.factsAt = new Date().toISOString(); }
  } catch (ex) { dd.rowNote[key] = errText(ex, 'Could not read it at Spaceship.'); }
  dd.rowBusy[key] = false; paint();
}

let bound = false;
function bindOnce() {
  if (bound) return;
  bound = true;
  // what is typed in a copy box is kept as it is typed, so a repaint never empties it
  document.addEventListener('input', (ev) => {
    const t = ev.target?.closest?.('[data-dd-field]');
    if (t) zs(String(t.dataset.zone || ''))[t.dataset.ddField] = String(t.value || '');
  });
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest?.('[data-dd-action]');
    if (!btn || btn.disabled || !document.getElementById('ddPlatform')) return;
    ev.preventDefault();
    const a = btn.dataset.ddAction, zone = btn.dataset.zone || btn.dataset.host || '';
    if (a === 'refresh') return void load();
    if (a === 'more') return void load({ more: true });
    if (a === 'row-facts') return void rowFacts(btn.dataset.env || '', btn.dataset.host || '');
    if (a.startsWith('rec-')) return void recStep(zone, a.slice(4), btn);
    const s = zs(zone);
    if (a === 'facts') return void zoneStep(zone, 'facts');
    if (a === 'records') { if (dd.recs[zone]) { delete dd.recs[zone]; return paint(); } return void zoneStep(zone, 'records'); }
    if (a === 'copy-open') { s.copyOpen = true; s.error = ''; s.note = ''; return paint(); }
    if (a === 'copy-close') { s.copyOpen = false; return paint(); }
    if (a === 'copy') return void zoneStep(zone, 'copy', { zoneFile: s.file, names: s.names.split(/\r?\n/).map(x => x.trim()).filter(Boolean) });
    if (a === 'ask-close') { s.ask = null; return paint(); }
    // the first press asks the backend, which answers with its own question; the second press says it was asked
    if (a === 'switch') return void zoneStep(zone, 'switch');
    if (a === 'switch-go') return void zoneStep(zone, 'switch', { confirm: true });
    if (a === 'switch-back') return void zoneStep(zone, 'switch-back');
    if (a === 'switch-back-go') return void zoneStep(zone, 'switch-back', { confirm: true });
  });
}

export async function renderDomainsDesk(main, deps) {
  D = deps;
  bindOnce();
  main.innerHTML = `
    <div class="dd-desk">
      <header class="adm-sec-head">
        <h2 class="adm-sec-title">Domains</h2>
        <div class="ev-actions">${iconBtn(A('refresh'), 'refresh', 'Refresh')}</div>
      </header>
      <p class="adm-error" id="ddError" hidden></p>
      <h3 class="dd-h">The platform’s own names</h3>
      <p class="adm-note">These are the names the platform itself answers at. No environment can add one of them to its Domains card, so they are run from here: their registration at Spaceship, their records, and where they answer from.</p>
      <div id="ddPlatform"><p class="adm-note">Loading…</p></div>
      <h3 class="dd-h">Every environment’s domains</h3>
      <p class="adm-note">Each domain on an environment’s Domains card, read from the platform’s own records. For a name the platform holds at Spaceship, “At the registrar” is what Spaceship last said, read each night; Check at Spaceship reads it now.</p>
      <div id="ddList"><p class="adm-note">Loading…</p></div>
    </div>`;
  await load();
}
