// src/account/dnsRecordsView.js
//
// A DOMAIN'S RECORDS, ONE AT A TIME (2026-12-22, Cameron: the platform owner manages the platform's own domain "in the ui
// here on the platform", and so does every user for theirs). Until then the Domains card showed a name's records as a
// table nobody could change: no record could be added once a move finished, and none changed or removed at all.
//
// ONE LIST, FOR BOTH PLACES (2026-12-24, PO-0044): an environment's Domains card (environment.js, the routes
// v1/environment/domains/dns/record/*) and the platform owner's Domains page (domainsDesk.js, v1/admin/domains/platform/*).
// The records are the panel's one list (recordList.js), grouped by what they are for. The pencil opens a record's form and
// the bin its question on a line under that record, and what a press did is said there too; Add stands above the list. This
// file draws it, holds what is open and typed for each name, and answers its own presses. A page hands it how to send a
// change, how to read the list, who may change it, and what else of the page a change touches.
//
// The backend is the judge of every record (auth/dnsRecords.js): what it refuses comes back in words with the field named,
// and a record the email, the website or a proof depends on is asked about once, saying what it carries, before it is
// changed or removed.
//
// The answer it reads and every change sends back:
//   { records: [{ type, name, label, content, ttl, priority?, data?, kind, locked, carries }], where, live,
//     limits: { ttlMin, ttlMax }, kinds, note?, record? }     record: the one just added or changed, as the DNS host lists it
//
// The fields a kind needs are all in the form; the stylesheet shows the ones for the kind chosen (css/views/environment.css,
// .ev-rec-form). No script runs on the choice, so the form works the same under the site's script policy everywhere.

import { esc } from '../ui/words.js';
import { ico, leadBtn, stateLead, stateIcon, waitingWord } from './cards.js';
import { recordListHtml, listFilter, listView, rowsDrawn } from './recordList.js';
import { listHost, keepSideways, keepKeyboard, showAsked, showSaid, litWhileOpen, focusFirst } from './listControls.js';

const GROUPS = [['website', 'Website'], ['email', 'Email'], ['verification', 'Verification'], ['other', 'Other']];
export const KINDS = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'CAA', 'NS'];
const KIND_HINT = {
  A: 'An IPv4 address, like 198.51.100.7.',
  AAAA: 'An IPv6 address, like 2001:db8::1.',
  CNAME: 'The full name it points to, like example.github.io. A CNAME is the only record its name can carry.',
  MX: 'The mail server’s full name. The lowest priority is tried first.',
  TXT: 'The text, without quotation marks.',
  SRV: 'Its name is _service._protocol, like _sip._tls.',
  CAA: 'Which certificate authority may issue for the domain, like letsencrypt.org.',
  NS: 'A nameserver’s full name, for a part of the domain kept somewhere else.',
  PTR: 'The full name it points to, like host.example.com.'
};

/* ---------- a record in words, and back ---------- */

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
/** The name a row shows: the part before the domain, and the domain itself for its own records. */
const nameWords = (host, r) => (r.label === '@' ? host : (r.label || r.name));
/** A record named in a sentence, with its full name: "MX harbor.com". */
const recordName = (host, r) => `${r.type} ${r.name || nameWords(host, r)}`;
/** A record as it is sent back to say which one is meant (`was`, or the record to remove). */
export function recordOf(r) {
  return { type: r.type, name: r.name, content: r.content, ...(r.type === 'MX' ? { priority: r.priority } : {}), ...(r.data ? { data: r.data } : {}) };
}
/** Which record this is, as the backend tells two apart: its kind, name and value, and a mail server's priority (azureDnsHost.js keyOf). Not its lifetime. */
export function recordKey(r) { return [r.type, r.name, r.type === 'MX' ? r.priority ?? '' : '', r.content].join('|'); }

/** A form's starting values: empty for Add, the record's own for Change, its lifetime inside the DNS host's range. */
export function formValues(r = null, limits = null) {
  const lo = Number(limits?.ttlMin) || 60, hi = Number(limits?.ttlMax) || 86400;
  if (!r) return { type: 'A', name: '', content: '', ttl: Math.min(3600, hi), priority: '10', weight: '0', port: '', target: '', flag: '0', tag: 'issue' };
  const d = r.data || {};
  return {
    type: r.type, name: r.label === '@' ? '@' : String(r.label || ''), ttl: Math.min(hi, Math.max(lo, Number(r.ttl) || 3600)),
    content: r.type === 'CAA' ? String(d.value ?? '') : r.type === 'SRV' ? '' : String(r.content ?? ''),
    priority: String(r.type === 'SRV' ? (d.priority ?? 0) : (r.priority ?? 10)), weight: String(d.weight ?? 0), port: String(d.port ?? ''), target: String(d.target ?? ''),
    flag: String(d.flags ?? 0), tag: String(d.tag || 'issue')
  };
}
/** The record a form's values make, in the fields the backend reads. */
export function typedRecord(v) {
  const t = k => String(v?.[k] ?? '').trim(), type = t('type').toUpperCase();
  const rec = { type, name: t('name') || '@', ttl: Number(v?.ttl) || undefined };
  if (type === 'SRV') rec.data = { priority: t('priority'), weight: t('weight'), port: t('port'), target: t('target') };
  else if (type === 'CAA') rec.data = { flags: t('flag'), tag: t('tag'), value: t('content') };
  else { rec.content = t('content'); if (type === 'MX') rec.priority = t('priority'); }
  return rec;
}
/** What a record says, part by part, as its form has it: a mail server's priority apart from its name, an SRV's port apart from its target. */
function partsOf(r) {
  const d = r.data || {};
  if (r.type === 'MX') return [['Priority', r.priority], ['Value', r.content]];
  if (r.type === 'SRV') return [['Priority', d.priority], ['Weight', d.weight], ['Port', d.port], ['Target', d.target]];
  if (r.type === 'CAA') return [['Flag', d.flags], ['Tag', d.tag], ['Value', d.value]];
  return [['Value', r.content]];
}
/** What the record would say once the form is saved, beside what it says now: [part, now, then], only the parts that differ. */
export function changeParts(host, was, rec) {
  const typed = String(rec.name).toLowerCase().replace(/\.+$/, ''), name = !typed || typed === '@' || typed === host ? host : typed.endsWith(`.${host}`) ? typed : `${typed}.${host}`;
  const whole = r => partsOf(r).map(p => p[1]).join(' '), then = partsOf(rec);
  const says = was.type === rec.type ? partsOf(was).map(([part, now], i) => [part, now, then[i][1]]) : [['Value', whole(was), whole(rec)]];   // another kind: other parts, so the whole of each
  return [['Kind', was.type, rec.type], ['Name', was.name, name], ...says, ['Lifetime', lifetimeWords(was.ttl), lifetimeWords(rec.ttl ?? was.ttl)]].map(p => p.map(x => String(x ?? ''))).filter(([, a, b]) => a !== b);
}

/* ---------- the list ---------- */

/** One name's records, for the panel's list controls. Every name's list is drawn as List or as Cards by one choice (recordList.js: the part before the colon). */
export const recordsList = host => `dns-records:${host}`;
const spelled = new Intl.Collator('en', { numeric: true });
/** The name itself first, then by name, by kind and by a mail server's priority: a DNS host lists them in an order of its own, and a record just changed would jump to its end. */
function inOrder(a, b) {
  const own = r => (r.label === '@' ? 0 : 1), kind = r => (KINDS.indexOf(r.type) + 1 || KINDS.length + 1);
  return own(a) - own(b) || spelled.compare(a.name, b.name) || kind(a) - kind(b) || (Number(a.priority) || 0) - (Number(b.priority) || 0) || spelled.compare(a.content, b.content);
}
/** The records by what they are for, every group, the empty ones too. */
export function recordGroups(records) {
  const rows = (Array.isArray(records) ? [...records] : []).sort(inOrder), kindOf = r => (GROUPS.some(g => g[0] === r.kind) ? r.kind : 'other');
  return GROUPS.map(([key, heading]) => ({ key, heading, empty: `No ${heading.toLowerCase()} records.`, rows: rows.filter(r => kindOf(r) === key) }));
}
/** The groups in view under the filter as it stands. It opens on every record: what a name answers is one list. */
function shownGroups(host, records) {
  const groups = recordGroups(records), asked = listFilter(recordsList(host), 'all'), chosen = groups.some(g => g.key === asked) ? asked : 'all';
  return { groups, chosen, shown: groups.filter(g => (chosen === 'all' ? g.rows.length : g.key === chosen)) };
}
const capital = s => { const t = String(s || ''); return t ? t[0].toUpperCase() + t.slice(1) : ''; };

/* ---------- a form ---------- */

let opened = 0;   // every form that opens has its own number: its fields' ids are never another form's
const FIELDS = ['type', 'name', 'content', 'priority', 'weight', 'port', 'target', 'flag', 'tag', 'ttl'];
const newForm = (v, more = {}) => ({ n: ++opened, v, error: '', field: '', ...more });
/** What a form on the page holds now, as typed. */
function valuesIn(form) { return Object.fromEntries(FIELDS.map(k => [k, String(form.querySelector(`[name="${k}"]`)?.value ?? '')])); }
/** The box a refusal is about: the service names a flag "flags", and the name an SRV record points to its "content". */
const boxOf = f => (f.field === 'flags' ? 'flag' : f.field === 'content' && String(f.v.type).toUpperCase() === 'SRV' ? 'target' : f.field);

/** f: { n, v, error, field }; was: the record being changed, null for Add. */
function formHtml(host, data, f, was, { out, buttons }) {
  const v = f.v, type = String(v.type).toUpperCase(), wrong = f.error ? boxOf(f) : '';
  // PTR is offered only for a record that is one: it belongs to an address, not to a name a person runs
  const kinds = [...new Set([...(data.kinds || KINDS).filter(k => KINDS.includes(k)), ...(was ? [was.type] : [])])];
  const own = k => `id="rec-${f.n}-${k}" name="${k}"${wrong === k ? ` aria-invalid="true" aria-describedby="rec-${f.n}-wrong"` : ''}${out ? ' disabled' : ''}`;
  const field = (k, label, input) => `<label class="ev-rec-f ev-rec-f-${k}"><span>${esc(label)}</span>${input}</label>`;
  const text = (k, attrs = '') => `<input class="acct-input" type="text" ${own(k)} value="${esc(v[k] ?? '')}" autocomplete="off" spellcheck="false" ${attrs} />`;
  const number = (k, label, min) => field(k, label, `<input class="acct-input" type="number" ${own(k)} min="${min}" max="65535" step="1" value="${esc(v[k] ?? '')}" aria-label="${label}" />`);
  const pick = (k, label, options) => field(k, label, `<select class="acct-input" ${own(k)} aria-label="${label}">${options.map(([value, words]) => `<option value="${esc(value)}"${String(v[k]).toUpperCase() === String(value).toUpperCase() ? ' selected' : ''}>${esc(words)}</option>`).join('')}</select>`);
  return `
    <div class="ev-rec-form is-asking" data-rec-form="${f.n}" role="group" aria-label="${esc(was ? `Change ${recordName(host, was)}` : `Add a record to ${host}`)}">
      ${was ? '' : '<p class="ev-rec-form-h">Add a record</p>'}
      <div class="ev-rec-grid">
        ${pick('type', 'Kind', kinds.map(k => [k, k]))}
        ${field('name', 'Name', `<span class="ev-rec-name">${text('name', `placeholder="@ for ${esc(host)} itself" aria-label="Name"`)}<span class="ev-rec-suffix">.${esc(host)}</span></span>`)}
        ${field('content', 'Value', text('content', 'aria-label="Value"'))}
        ${number('priority', 'Priority', 0)}${number('weight', 'Weight', 0)}${number('port', 'Port', 1)}
        ${field('target', 'Target', text('target', 'aria-label="Target" placeholder="sipdir.example.net"'))}
        ${pick('flag', 'Flag', [...new Set(['0', '128', String(v.flag)])].map(x => [x, x === '128' ? '128 (critical)' : x]))}
        ${pick('tag', 'Tag', ['issue', 'issuewild', 'iodef'].map(x => [x, x]))}
        ${pick('ttl', 'Lifetime', lifetimeChoices(data.limits, v.ttl).map(n => [n, lifetimeWords(n)]))}
      </div>
      <p class="acct-card-note ev-rec-hint">${kinds.map(k => `<span data-kind="${k}">${esc(KIND_HINT[k] || '')}</span>`).join('')}</p>
      ${f.error ? `<p class="acct-error" id="rec-${f.n}-wrong" role="alert">${esc(f.error)}</p>` : ''}
      <div class="ev-dom-actions act-row">${buttons}</div>
    </div>`;
}

/* ---------- the presses on the page: one listener for every name's records ---------- */

const books = new Map();   // the page's name for its records ('card', 'desk') -> what domainRecords() below made for it
let bound = false;
function bind() {
  if (bound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  bound = true;
  const at = el => { const r = el?.closest?.('[data-recs]'); return r ? [books.get(r.dataset.book), r.dataset.recs] : []; };
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-rec-action]');
    if (!btn || btn.disabled) return;
    e.preventDefault?.();
    const [book, host] = at(btn);
    book?.press(btn.dataset.recAction, host, btn.dataset.rec);
  });
  // what is typed is kept as it is typed: whatever draws the card again, the form still holds it
  const typed = (e) => { const form = e.target.closest?.('[data-rec-form]'); if (form) { const [book, host] = at(form); book?.typed(host, form); } };
  document.addEventListener('input', typed);
  document.addEventListener('change', typed);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    const form = e.target.closest?.('[data-rec-form]');
    if (form) { e.preventDefault(); form.querySelector('[data-rec-action].btn-primary')?.click(); }   // once: while a change is out the button is disabled
  });
}

/* ---------- a page's records ---------- */

const FAILED = { add: 'That record could not be added.', change: 'That record could not be saved.', remove: 'That record could not be removed.', read: 'Could not read the records.' };
const OUT = { add: 'Adding…', change: 'Saving…', remove: 'Removing…', read: 'Reading the records…' };

/**
 * One page's records.
 *   id          the page's name for them
 *   send        (host, 'add' | 'change' | 'remove', { record, was?, confirm? }) => the backend's answer
 *   read        host => the backend's answer
 *   errText     (error, sentence) => what a person is told
 *   mayChange   () => whether this person may change records here (the backend decides again on every press)
 *   whoMay      () => the sentence for a person who may not, '' for none
 *   changed     (host, answer) => the rest of the page a change touches
 *
 * For each name shown it holds: data (the backend's answer), add (the Add form, null while closed), open (what is open under
 * one record: { what: 'change' | 'sure' | 'remove', key, form }; 'sure' is the question before a record something depends on
 * is changed), out (the request that is out) and said (what the last press did: { key, beside, name, text, bad }).
 */
export function domainRecords({ id, send, read, errText, mayChange = () => true, whoMay = () => '', changed = () => {} }) {
  const names = new Map();
  let at = '';   // whose records these are: another team's never stay on the page

  const rowOf = (s, key) => (s.data.records || []).find(r => recordKey(r) === key) || null;
  function put(s, data) { s.data = data || { records: [] }; if (s.open && !rowOf(s, s.open.key)) s.open = null; }
  const newOne = data => ({ data: data || { records: [] }, add: null, open: null, out: '', said: null });

  /* ----- drawing ----- */

  const act = (name, icon, label, { s, attrs = '', cls = '', worded = false, tip = '' }) => {
    const verb = { 'add-save': 'add', 'change-save': 'change', 'change-sure': 'change', 'remove-sure': 'remove', read: 'read' }[name];
    const state = { out: !!s.out && s.out === verb, busyWord: OUT[s.out], waiting: s.out && s.out !== verb ? waitingWord(OUT[s.out]) : '' };
    return worded ? stateLead({ rec: name }, icon, label, state, attrs, cls) : stateIcon({ rec: name }, icon, tip || label, state, attrs, cls);
  };
  /** The lines a list draws now, by record: what an answer can stand under. */
  const drawnRows = (host, s) => shownGroups(host, s.data.records).shown.map(g => rowsDrawn(recordsList(host), g));
  /** The record next to this one in its group: where the answer stands when the record itself is gone. On cards there is no such place. */
  function besideOf(host, s, key) {
    if (listView(recordsList(host)) === 'cards') return '';
    for (const rows of drawnRows(host, s)) { const i = rows.findIndex(r => recordKey(r) === key); if (i >= 0) return rows[i - 1] ? recordKey(rows[i - 1]) : rows[i + 1] ? recordKey(rows[i + 1]) : ''; }
    return '';
  }
  /** The record the last answer stands under, '' for above the list. */
  function saidAt(host, s) { const keys = new Set(drawnRows(host, s).flat().map(recordKey)); return [s.said.key, s.said.beside].find(k => k && keys.has(k)) || ''; }
  function saidHtml(s, under) {
    const { key, name, text, bad } = s.said;
    return `<p data-said class="${bad ? 'acct-error' : 'acct-card-note ev-note'}" role="${bad ? 'alert' : 'status'}">${name && !(under && under === key) ? `<strong>${esc(name)}</strong>: ` : ''}${esc(text)}</p>`;
  }
  /** The question before a record is removed, or before one something depends on is changed. */
  function askHtml(host, s, r) {
    const removing = s.open.what === 'remove', carries = r.carries ? ` This record carries ${esc(r.carries)}. ${removing ? 'Removing' : 'Changing'} it can take that down${s.data.live === false ? ' once this copy answers for the domain' : ''}.` : '';
    // the whole value of what is about to go: on the row above it can be cut
    const parts = removing ? `<p>Value: <code class="ev-code">${esc(valueWords(r))}</code></p>` : changeParts(host, r, typedRecord(s.open.form.v)).map(([what, now, then]) => `<p>${esc(what)}: <code class="ev-code">${esc(now)}</code> becomes <code class="ev-code">${esc(then)}</code></p>`).join('');
    const key = `data-rec="${esc(s.open.key)}"`, out = s.out === (removing ? 'remove' : 'change');
    return `<div class="ev-conn-needs">${removing ? 'Remove' : 'Change'} <strong>${esc(recordName(host, r))}</strong>?${carries}${parts}</div>
      <span class="act-row is-asking">${removing ? act('remove-sure', 'trash', 'Remove it', { s, attrs: key, cls: 'is-danger', worded: true }) : act('change-sure', 'check', 'Save the change', { s, attrs: key, cls: 'btn-primary', worded: true })}${out ? '' : removing ? leadBtn({ rec: 'close' }, 'x', 'Keep it') : leadBtn({ rec: 'back' }, 'undo', 'Back to the form')}</span>`;
  }
  function under(host, s, r) {
    const key = recordKey(r), open = s.open?.key === key ? s.open : null;
    const save = open?.what === 'change' ? `${act('change-save', 'check', 'Save', { s, attrs: `data-rec="${esc(key)}"`, cls: 'btn-primary', worded: true })}${s.out === 'change' ? '' : leadBtn({ rec: 'close' }, 'x', 'Cancel')}` : '';
    return [
      { kind: 'why', html: r.locked ? `<div class="ev-conn-needs">This record is ${esc(r.carries || 'PragOptics’s own')}. It stays while the domain is here.</div>` : '' },
      { kind: 'change', html: open?.what === 'change' ? formHtml(host, s.data, open.form, r, { out: s.out === 'change', buttons: save }) : '' },
      { kind: 'ask', html: open && open.what !== 'change' ? askHtml(host, s, r) : '' },
      { kind: 'note', html: s.said && s.said.at === key ? saidHtml(s, key) : '' }
    ];
  }
  function listHtml(host, s, may) {
    const { groups, chosen, shown } = shownGroups(host, s.data.records), all = groups.reduce((n, g) => n + g.rows.length, 0), kinds = groups.filter(g => g.rows.length);
    // what a record carries is said under its value (under its name it pushed the value out of view, seen on the records of
    // pragoptics.com) where the records of its group carry different things; where they all carry
    // the same, the group's heading has said it, and the question before a change says it again
    const differ = new Set(kinds.filter(g => new Set(g.rows.map(r => r.carries || '')).size > 1).flatMap(g => g.rows));
    const name = r => `<span class="ev-label-main">${esc(nameWords(host, r))}</span>`, value = r => `<code class="ev-code">${esc(valueWords(r))}</code>`;
    const opener = (r, what, icon, label, cls = '') => litWhileOpen(s.open?.key === recordKey(r) && (what === 'remove') === (s.open.what === 'remove'), act(what, icon, label, { s, attrs: `data-rec="${esc(recordKey(r))}"`, cls }));
    return recordListHtml({
      name: recordsList(host), noun: 'records',
      filters: kinds.length > 1 || chosen !== 'all' ? [...groups.filter(g => g.rows.length || g.key === chosen).map(g => ({ value: g.key, text: g.heading, count: g.rows.length })), { value: 'all', text: 'All', count: all }] : null, filter: chosen,
      columns: [
        { head: 'Name', card: false, clip: true, tip: r => (r.label === '@' ? '' : r.name), cell: name },
        { head: 'Type', card: false, cell: r => esc(r.type) },
        { head: 'Value', clip: true, tip: valueWords, cardCell: r => value(r), cell: r => `${value(r)}${differ.has(r) && r.carries && !r.locked ? `<span class="ev-label-sub">${esc(capital(r.carries))}</span>` : ''}` },
        { head: 'Lifetime', cell: r => esc(lifetimeWords(r.ttl)) },
        { head: 'Carries', table: false, cell: r => (r.carries ? esc(capital(r.carries)) : '<span class="adm-muted">—</span>') }
      ],
      groups: shown.length ? shown : [{ key: 'none', rows: [], empty: 'No records yet.' }],
      title: name, marks: r => `<span class="acct-tag">${esc(r.type)}</span>`,
      actions: may ? r => (r.locked ? `<span class="act-row"><span class="ev-rec-lock" role="img" aria-label="This record cannot be changed here">${ico('lock')}</span></span>` : `<span class="act-row">${opener(r, 'change', 'edit', 'Change this record')}${opener(r, 'remove', 'trash', 'Remove this record', 'is-risky')}</span>`) : null,
      under: r => under(host, s, r)
    });
  }
  /** Where the records are kept and whether they answer now, Add, what the last press did, and the list. */
  function blockHtml(host) {
    const s = names.get(host);
    if (!s) return '';
    const may = mayChange(), where = s.data.where, live = s.data.live !== false;
    if (s.said) s.said.at = saidAt(host, s);
    const kept = !where ? '' : live ? `These are kept in ${esc(where)} and answer for ${esc(host)} now.${may ? ' A change is picked up as resolvers’ copies run out.' : ''}` : `These are a copy kept in ${esc(where)}. It does not answer for ${esc(host)} yet${may ? '; a change here changes the copy' : ''}.`;
    const who = may ? '' : esc(whoMay());
    const add = may && s.add ? formHtml(host, s.data, s.add, null, { out: s.out === 'add', buttons: `${act('add-save', 'plus', 'Add', { s, cls: 'btn-primary', worded: true })}${s.out === 'add' ? '' : leadBtn({ rec: 'add-close' }, 'x', 'Cancel')}` }) : '';
    return `
      <div class="ev-recs" data-recs="${esc(host)}" data-book="${esc(id)}">
        ${kept || who ? `<p class="acct-card-note ev-dom-note">${[kept, who].filter(Boolean).join(' ')}</p>` : ''}
        <div class="ev-dom-actions act-row ev-rec-bar">${may ? litWhileOpen(!!s.add, act('add', 'plus', 'Add a record', { s, worded: true })) : ''}${act('read', 'refresh', 'Read the records again', { s })}</div>
        ${add}
        ${s.said && !s.said.at ? saidHtml(s, '') : ''}
        ${listHtml(host, s, may)}
      </div>`;
  }
  /** Only this name's records are drawn again: the table stays where it was scrolled sideways, the keyboard where it was. */
  function redraw(host) {
    const el = document.querySelector(`[data-list-host="${CSS.escape(recordsList(host))}"]`), s = names.get(host);
    if (!el || !s) return null;
    keepSideways(el, () => keepKeyboard(el, () => { el.innerHTML = blockHtml(host); }));
    // an answer is brought into view the first time it is on the page: its record can stand in another group by then
    if (s.said && !s.said.shown) { s.said.shown = true; showSaid(el.querySelector('[data-said]')); }
    return el;
  }
  const button = (name, key = '') => `[data-rec-action="${name}"]${key ? `[data-rec="${CSS.escape(key)}"]` : ''}`;
  /** After an answer the keyboard goes on from here, unless the person has moved on meanwhile. */
  function goOn(el, selectors) { const now = document.activeElement; if (el && (!now || now === document.body)) focusFirst(el, selectors); }
  const boxAt = (f, k) => `#rec-${f.n}-${k}`, valueBox = f => boxAt(f, String(f.v.type).toUpperCase() === 'SRV' ? 'target' : 'content');

  /* ----- the presses ----- */

  function openUnder(host, s, what, r) {
    const key = recordKey(r), again = s.open?.key === key && (what === 'remove') === (s.open.what === 'remove');
    if (again) return shut(host, s);
    s.said = null;
    s.open = what === 'remove' ? { what, key } : { what, key, form: newForm(formValues(r, s.data.limits)) };
    const el = redraw(host);
    showAsked(el?.querySelector('.ev-labels'));
    // the keyboard lands on the value in a form, in a question on the answer that changes nothing
    focusFirst(el, [what === 'remove' ? button('close') : valueBox(s.open.form)]);
  }
  function shut(host, s) {
    const { key, what } = s.open || {};
    s.open = null; s.said = null;
    focusFirst(redraw(host), key ? [button(what === 'remove' ? 'remove' : 'change', key)] : []);
  }
  const PRESS = {
    add(host, s) {
      if (s.add) return PRESS['add-close'](host, s);
      s.said = null; s.add = newForm(formValues(null, s.data.limits));
      const el = redraw(host);
      showAsked(el); focusFirst(el, [boxAt(s.add, 'type')]);
    },
    'add-close'(host, s) { s.add = null; focusFirst(redraw(host), [button('add')]); },
    change: (host, s, r) => r && openUnder(host, s, 'change', r),
    remove: (host, s, r) => r && openUnder(host, s, 'remove', r),
    close: shut,
    back(host, s) { if (!s.open?.form) return; s.open.what = 'change'; const el = redraw(host); showAsked(el?.querySelector('.ev-labels')); focusFirst(el, [valueBox(s.open.form)]); },
    'add-save': (host, s) => s.add && request(host, s, 'add', { record: typedRecord(s.add.v) }),
    'change-save'(host, s, r) {
      if (!r || !s.open?.form) return;
      const rec = typedRecord(s.open.form.v);
      // nothing differs: said here, before a question about nothing (the service's own sentence for the same)
      if (!changeParts(host, r, rec).length) { Object.assign(s.open.form, { error: 'Nothing was changed: the record already reads that way.', field: '' }); redraw(host); return; }
      if (r.carries) return askAbout(host, s, 'sure');
      return request(host, s, 'change', { was: recordOf(r), record: rec }, r);
    },
    'change-sure': (host, s, r) => r && s.open?.what === 'sure' && request(host, s, 'change', { was: recordOf(r), record: typedRecord(s.open.form.v), confirm: true }, r),
    // confirm says the question named what the record carries; without it the service asks, for a list that did not know
    'remove-sure': (host, s, r) => r && s.open?.what === 'remove' && request(host, s, 'remove', { record: recordOf(r), ...(r.carries ? { confirm: true } : {}) }, r),
    async read(host, s) {
      s.out = 'read'; s.said = null; redraw(host);
      let failed = '';
      try { const data = await read(host); if (names.get(host) !== s) return; put(s, data); }
      catch (ex) { if (names.get(host) !== s) return; failed = errText(ex, FAILED.read); }
      s.out = ''; if (failed) s.said = { key: '', beside: '', name: '', text: failed, bad: true };
      redraw(host);
    }
  };
  /** What is open under the record becomes a question: 'remove', or 'sure' before one something depends on is changed, in the form's place. */
  function askAbout(host, s, what) {
    if (!s.open) return;
    s.open.what = what; s.said = null;
    const el = redraw(host);
    showAsked(el?.querySelector('.ev-labels')); focusFirst(el, [button(what === 'remove' ? 'close' : 'back')]);
  }

  /** One change sent, and what it did, or why it was refused, said where it was pressed. One at a time for a name: every other control waits. */
  async function request(host, s, verb, payload, was = null) {
    const form = verb === 'add' ? s.add : s.open?.form || null, key = was ? recordKey(was) : '';
    const sent = { was, form, key, beside: was ? besideOf(host, s, key) : '', name: was ? recordName(host, was) : '' };
    const whose = at;
    s.out = verb; s.said = null; if (form) { form.error = ''; form.field = ''; }
    redraw(host);
    let answer = null, ex = null;
    try { answer = await send(host, verb, payload); } catch (e) { ex = e; }
    if (names.get(host) !== s) {   // folded away meanwhile, or another team is on the page
      const again = whose === at && names.get(host);
      if (again && answer) { put(again, answer); redraw(host); }   // opened again before the answer came: the list as it stands now
      return;
    }
    if (answer) done(host, s, verb, answer, sent);
    else await refused(host, s, verb, ex, sent);
  }
  function done(host, s, verb, answer, { beside, name }) {
    put(s, answer); s.out = '';
    if (verb === 'add') s.add = null; else s.open = null;
    const now = answer.record ? recordKey(answer.record) : '';
    s.said = { key: now, beside, name: answer.record ? recordName(host, answer.record) : name, text: answer.note || 'Done.' };
    goOn(redraw(host), verb === 'remove' ? [beside && button('remove', beside), button('add')] : [verb === 'change' && button('change', now), button('add')]);
    changed(host, answer);
  }
  async function refused(host, s, verb, ex, { was, form, key, beside, name }) {
    const code = ex?.data?.code || '', said = !!ex?.data?.error;
    let words = errText(ex, FAILED[verb]), listed = false;
    const say = (text, bad = true) => { s.said = { key, beside, name, text, bad }; };
    // the list on the page did not say that something depends on this record: it does now, and the question is asked with it
    if (code === 'CONFIRM_NEEDED' && was) {
      s.out = ''; Object.assign(rowOf(s, key) || {}, { carries: ex.data.carries || 'something in use' });
      return askAbout(host, s, verb === 'change' ? 'sure' : 'remove');
    }
    // sent, but the DNS host's own list does not show it yet: the form has done its work, and the words say to read the list again
    if (code === 'NOT_READ_BACK') { s.out = ''; if (verb === 'add') s.add = null; else s.open = null; say(words); redraw(host); return; }
    // what was typed is wrong: the list stands. After any other refusal it can be another than the one shown here, and is read again
    if (!['RECORD_INVALID', 'NOTHING_CHANGED'].includes(code)) {
      try { const data = await read(host); if (names.get(host) !== s) return; put(s, data); listed = true; } catch { if (names.get(host) !== s) return; }
    }
    s.out = '';
    const gone = !!was && !rowOf(s, key);
    if (words && listed && !said) words = `${words.replace(/\.?$/, '.')} The list was read again just now.`;   // no answer from the service: whether it was done is what the list shows
    let into = verb === 'remove' || gone ? null : form;
    // changed halfway: the DNS host took the old record out, refused the new one and could not put the old one back. The service
    // says to add it again; it is in the Add form as it was
    if (gone && verb === 'change' && said && code !== 'RECORD_GONE' && !s.add) into = s.add = newForm(formValues(was, s.data.limits));
    if (into) { into.error = words; into.field = into === form ? ex?.data?.field || '' : ''; if (into === s.open?.form) s.open.what = 'change'; }
    else { s.open = verb === 'remove' ? null : s.open; if (gone && verb === 'remove' && code !== 'RECORD_GONE') say('Removed: the list no longer has it.', false); else if (words) say(words); }
    const el = redraw(host);
    if (!into?.error) return;
    if (into.field) focusFirst(el, [boxAt(into, boxOf(into))]);
    showSaid(el?.querySelector(`#rec-${into.n}-wrong`));
  }

  const book = {
    /** A name's records as they stand, '' while they are not shown. */
    html(host) { bind(); return names.has(host) ? listHost(recordsList(host), () => blockHtml(host)) : ''; },
    /** Reads a name's records and shows them; what is open or typed there stays. */
    async load(host) { const from = at, data = await read(host); if (from === at) book.show(host, data); },
    show(host, data) { const s = names.get(host); if (s) put(s, data); else names.set(host, newOne(data)); },
    hide(host) { names.delete(host); },
    shown: host => names.has(host),
    /** The page is read again (its Refresh, or a return to it): so are the records it shows. What is open or typed there stays. */
    again() {
      for (const [host, s] of names) if (!s.out) read(host).then(data => { if (names.get(host) === s && !s.out) { put(s, data); redraw(host); } }, () => { /* what is shown stays; a press says what is wrong */ });
    },
    /** Whose records these are: with another team on the page, nothing of the last one's stays. */
    belongTo(whose) { if (whose === at) return; at = whose; names.clear(); },
    press(name, host, key = '') { const s = names.get(host); if (s && PRESS[name]) return PRESS[name](host, s, key ? rowOf(s, key) : null); },
    typed(host, form) { const s = names.get(host), n = Number(form.dataset.recForm), f = s && [s.add, s.open?.form].find(x => x?.n === n); if (f) f.v = valuesIn(form); }
  };
  books.set(id, book);
  return book;
}
