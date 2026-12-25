// src/account/dataRows.js
//
// THE ROWS OF A DATA TABLE (2026-12-25, PO-0044; Cameron, 2026-11-02: "opening a table should open the rows so i can click in
// each to view the submissions. we are talking agnostic data table structure", and "i want both, with table view as the
// default"). The rows as the panel's one list (recordList.js), as a table or as cards, and one row opened. The columns come
// from the rows themselves (dataColumns.js), so a table nobody has seen before reads the same way.
//
// What a person looks for first stands first: what the row is called, where it stands, when. Then its other fields, what
// became of its mail, and who decided it. A text is one line in the table, with the whole of it in its tip; the opened row
// has everything.
//
// Pure: rows in, HTML out. environment.js reads the rows, keeps them and answers the presses.

import { esc, countWord } from '../ui/words.js';
import { recordListHtml } from './recordList.js';
import { iconBtn, stateLead, waitingWord } from './cards.js';
import { dash, sub, tagOf } from './customerLists.js';
import { innerOf, isField, whenOf, statusOf, labelOf, cellText, headlineOf } from './dataColumns.js';
import { mailShort, mailLines } from './rowMail.js';

/** TABLE, CARDS OR VISUALS (Cameron, 2026-11-03: "table + cards + visuals/analytics atop any data, first-class"). */
export const ROW_VIEWS = [['table', 'Table'], ['cards', 'Cards'], ['visuals', 'Visuals', 'Counts of the rows: by status, by mail, over time, by a field']];

/* ---------- a row's facts ---------- */

const TONE = { approved: 'is-verified', pending: 'is-pending', rejected: 'is-bad' };
/** Where a row stands: its own word, in color for the three the platform decides by; a word of the table's own is quiet. Null when the row carries none. */
export function rowStanding(row) { const word = statusOf(row); return word ? { word, tone: TONE[word] || 'is-quiet' } : null; }
const tag = row => { const s = rowStanding(row); return s ? tagOf(s) : ''; };

/** A text cut to n characters, never inside one that takes two. */
function cut(text, n) {
  if (text.length <= n) return text;
  const last = text.charCodeAt(n - 1);
  return `${text.slice(0, last >= 0xD800 && last <= 0xDBFF ? n - 1 : n).trimEnd()}…`;
}
const NAME = 120;   // a name longer than this is cut
/** What a row is called: its first field with something in it; a plain value has no fields and goes by its key. */
export function rowName(row, shape) { return cut(innerOf(row) ? headlineOf(row, shape) : String(row?.key || ''), NAME); }

/** When a row was decided and by whom (the service's decidedAt and decidedBy; older rows have only a moment), or null. */
function decisionOf(row) {
  const v = row?.value, at = v && typeof v === 'object' && ['approved', 'rejected'].includes(statusOf(row)) ? v.decidedAt || v.moderatedAt : '';
  if (!at) return null;
  const by = v.decidedBy && typeof v.decidedBy === 'object' ? v.decidedBy : {};
  return { at, byMail: by.via === 'mail', to: by.via === 'mail' && Array.isArray(by.to) ? by.to.map(String) : [], email: String(by.email || '') };
}
/** Who decided: an account by its address; from an email, one of the people it was sent to. */
const deciderWords = d => (d.byMail ? `${d.to.join(' or ') || 'the team'}, by mail` : d.email);

/* ---------- the list ---------- */

const LONG = 40;   // past this a text can be cut in its cell: it has a tip
const HALF = 18;   // past this it does not fit half a card: it takes the card's whole width, and short facts stand two in a line
const FACTS = 8;   // a card is a glance: this many of a row's other fields, then how many more the opened row has
/** A machine's own time (it names its zone) as a person writes one; a day or a time someone typed stays as it was typed. */
const isStamp = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[\d:.]*(Z|[+-]\d{2}:?\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
const MOMENT = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const wordsOf = v => (isStamp(v) ? MOMENT.format(new Date(v)) : cellText(v));
const tipped = (t, n) => `<span title="${esc(cut(t, 1000))}">${esc(cut(t, n))}</span>`;
const text = t => (!t ? dash : t.length > LONG ? tipped(t, 300) : esc(t));
/** A column of one text: one line in the table, cut past the cell's cap; on a card as many lines as it needs. */
const field = (head, of, more = {}) => ({ head, cls: 'ev-label-fill', cell: r => text(of(r)), cardCell: r => (of(r) ? esc(cut(of(r), 300)) : dash), wide: r => of(r).length > HALF, ...more });

const isId = key => /^id$|_id$|[a-z]Id$/.test(key);
/** The fields a card shows, in the rows' own order: all of them while they are few; else the ones that tell these rows apart first, before an id or what reads the same on every row. */
function onCards(fields, rows) {
  if (fields.length <= FACTS) return fields;
  const tells = c => !isId(c.key) && (rows.length < 2 || new Set(rows.map(r => cellText((innerOf(r) || {})[c.key]))).size > 1);
  const telling = new Set(fields.filter(tells)), kept = new Set([...telling, ...fields.filter(c => !telling.has(c))].slice(0, FACTS));
  return fields.filter(c => kept.has(c));
}

/**
 * rows, and their shape (dataColumns.js rowShape); view: a value of ROW_VIEWS, with the counts as `visuals` HTML; said: what the
 * last press on a row did, { key, after, html }: under the row it is about, or under the one that stood before a row now gone;
 * more: HTML under the rows (the next page); fmtDate: a day as the panel writes it.
 */
export function rowsListHtml({ rows, shape, view, visuals = '', said = null, more = '', fmtDate }) {
  // plain values, and rows whose fields are all the platform's own, have no field to be called by: the key names them
  const [first, ...others] = shape.columns, byKey = !first;
  const of = key => r => wordsOf((innerOf(r) || {})[key]);
  // what a card leaves to the opened row, counted on the row itself
  const onCard = new Set([first, ...onCards(others, rows)].map(c => c?.key));
  const left = r => { const inner = innerOf(r) || {}; return Object.keys(inner).filter(k => !onCard.has(k) && inner[k] != null && inner[k] !== '' && isField(r, k)).length; };
  const day = at => (at ? esc(fmtDate(at)) : dash);
  const name = r => (byKey ? String(r.key) : innerOf(r) ? of(first.key)(r) : cellText(r.value));
  const columns = [
    field(byKey ? 'Key' : first.label, name, { card: false, cell: r => (name(r) ? `<span class="ev-label-main">${name(r).length > NAME ? tipped(name(r), NAME) : esc(name(r))}</span>` : dash) }),
    ...(shape.status ? [{ head: 'Status', card: false, cell: r => { const d = decisionOf(r); return tag(r) ? `${tag(r)}${d ? sub(`decided ${fmtDate(d.at)}`) : ''}` : dash; } }] : []),
    ...(shape.plain ? [field('Value', r => cellText(r.value))] : []),
    ...(shape.when ? [{ head: 'When', cell: r => day(whenOf(r)) }] : []),
    ...others.map(c => field(c.label, of(c.key), { ...(c.number ? { cls: 'ev-label-number adm-num', headCls: 'adm-num' } : {}), card: onCard.has(c.key) })),
    ...(rows.some(left) ? [{ head: 'More', table: false, cell: r => (left(r) ? esc(`${countWord(left(r), 'field', 'fields')} in the opened row`) : dash) }] : []),
    ...(shape.mail ? [field('Mail', r => mailShort(r.value))] : []),
    // on a card the tag has no line of its own: the day stands here with who
    ...(rows.some(decisionOf) ? [field('Decided by', r => { const d = decisionOf(r); return d ? deciderWords(d) : ''; }, {
      cardLabel: 'Decided', cardCell: r => { const d = decisionOf(r); return d ? [day(d.at), deciderWords(d) && esc(`by ${deciderWords(d)}`)].filter(Boolean).join(' ') : dash; }, wide: r => !!decisionOf(r) })] : [])
  ];
  return recordListHtml({
    noun: 'rows', views: ROW_VIEWS, view, viewAction: 'data-view', columns, tableCls: 'ev-data-rows',
    more: `${visuals}${view === 'table' && shape.more ? `<p class="acct-card-note ev-note">${countWord(shape.more, 'more field is', 'more fields are')} in the opened row: the table shows the first ${shape.columns.length}.</p>` : ''}${more}`,
    groups: visuals ? [] : [{ rows }],
    title: r => esc(rowName(r, shape)), marks: tag,
    // the whole row is the press (Cameron, 2026-11-02: "so i can click in each"); the icon is the same press for the keyboard
    rowCls: () => 'ev-row', rowAttrs: r => `data-env-action="data-row" data-key="${esc(r.key)}" data-row="${esc(r.key)}"`,
    actions: r => `<span class="act-row">${iconBtn('data-row', 'eye', 'Open this row', `data-key="${esc(r.key)}"`)}</span>`,
    under: r => [{ kind: 'said', html: said && (said.key === r.key || said.after === r.key) ? said.html : '' }]
  });
}

/* ---------- one row opened ---------- */

function isImageUrl(v, k = '') { return typeof v === 'string' && /^https?:\/\//i.test(v) && (/\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(v) || /image|photo|thumbnail|picture/i.test(String(k))); }
/** A single value as text; a machine's time reads as a person's, with the exact one in its tip. */
const plainHtml = (v, cls = '') => `<span${cls ? ` class="${cls}"` : ''}${isStamp(v) ? ` title="${esc(v)}"` : ''}>${esc(wordsOf(v))}</span>`;
function isUrl(v) { return typeof v === 'string' && /^https?:\/\/\S+$/i.test(v) && v.length < 2000; }
/**
 * A stored value as a card (2026-09-19, Cameron: not JSON). An object is a
 * list of labeled fields; a nested object indents; an array of objects is a
 * small table (a product's variants); an array of plain values is a row of
 * chips; an image address shows the image; an address is a link. Copy still
 * gives the JSON.
 */
export function valueCardHtml(v, depth = 0) {
  if (v == null || v === '') return '<span class="adm-muted">empty</span>';
  if (typeof v !== 'object') return isImageUrl(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener" aria-label="Open this image in a new tab"><img class="ev-thumb" src="${esc(v)}" alt=""></a>` : isUrl(v) ? `<a class="ev-link" href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : plainHtml(v, 'ev-val-text');
  if (Array.isArray(v)) {
    if (!v.length) return '<span class="adm-muted">none</span>';
    if (v.every(x => x && typeof x === 'object' && !Array.isArray(x))) {
      const keys = [...new Set(v.flatMap(x => Object.keys(x)))].filter(k => !/^(id)$/i.test(k) || v.every(x => Object.keys(x).length <= 2)).slice(0, 8);
      const figures = k => (v.every(x => x[k] == null || typeof x[k] === 'number') ? ' class="adm-num"' : '');
      return `<div class="adm-table-scroll ev-sub-table"><table class="adm-table adm-table--wrap ev-table"><thead><tr>${keys.map(k => `<th${figures(k)}>${esc(labelOf(k))}</th>`).join('')}</tr></thead><tbody>${v.slice(0, 50).map(x => `<tr>${keys.map(k => `<td${figures(k)} data-th="${esc(labelOf(k))}">${typeof x[k] === 'object' && x[k] !== null ? valueCardHtml(x[k], depth + 1) : x[k] == null ? '' : plainHtml(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${v.length > 50 ? `<p class="adm-muted lic-desc">and ${v.length - 50} more</p>` : ''}`;
    }
    return `<span class="ev-chips">${v.slice(0, 40).map(x => `<span class="acct-tag">${esc(typeof x === 'object' ? JSON.stringify(x) : String(x))}</span>`).join('')}</span>`;
  }
  const entries = Object.entries(v);
  if (!entries.length) return '<span class="adm-muted">empty</span>';
  // an image field leads the card
  const imgKey = entries.find(([k, x]) => isImageUrl(x, k))?.[0];
  const rows = entries.filter(([k]) => k !== imgKey).map(([k, x]) => `<div class="ev-kv-row"><dt class="ev-kv-k">${esc(labelOf(k))}</dt><dd class="ev-kv-v">${valueCardHtml(x, depth + 1)}</dd></div>`).join('');
  return `<div class="ev-kv ${depth ? 'is-nested' : ''}">${imgKey ? `<a class="ev-kv-img" href="${esc(v[imgKey])}" target="_blank" rel="noopener"><img class="ev-thumb is-lead" src="${esc(v[imgKey])}" alt="${esc(String(v.imageAlt || v.alt || v.title || ''))}"></a>` : ''}<dl class="ev-kv-list">${rows}</dl></div>`;
}

const OUT = { approved: 'Approving…', rejected: 'Rejecting…', removed: 'Removing…' };
/** What a press did, or why it was refused, as a line of its own. */
export const saidHtml = said => `<p class="${said.bad ? 'acct-error' : 'acct-card-note ev-note'}" role="${said.bad ? 'alert' : 'status'}" data-row-said>${esc(said.text)}</p>`;
/**
 * What may be pressed on an opened row. may: { decide, remove, why }, as the service will answer this person; sent: { key, what },
 * the one change that is out on this table; asking: the removal's question stands in place of the buttons; said: { text, bad }.
 */
export function rowActsHtml({ row, name, may, sent = null, asking = false, said = null }) {
  const key = `data-key="${esc(row.key)}"`, own = sent && sent.key === row.key ? sent.what : '';
  const how = what => ({ out: own === what, busyWord: OUT[what], waiting: sent && own !== what ? own ? waitingWord(OUT[own]) : 'Waiting for the change to another row' : '' });
  const answer = said ? saidHtml(said) : '';
  if (asking) {
    return `<div class="ev-row-acts"><label class="ev-row-ask" for="evRowDelete">Remove <strong>${esc(name)}</strong> for good? Type DELETE to go ahead.</label>
      <span class="act-row"><input id="evRowDelete" class="acct-input ev-del-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"${sent ? ' disabled' : ''}>${stateLead('data-row-del-go', 'trash', 'Remove', how('removed'), key, 'is-danger')}${stateLead('data-row-del-cancel', 'x', 'Keep it', how('kept'))}</span>${answer}</div>`;
  }
  const remove = how('ask');
  return `<div class="ev-row-acts"><span class="act-row">${may.decide
    ? stateLead('data-approve', 'check', 'Approve', how('approved'), `${key} data-tip="Show it: the row's status becomes approved"`, 'btn-primary') + stateLead('data-reject', 'x', 'Reject', how('rejected'), `${key} data-tip="Keep it out of sight: the row's status becomes rejected"`, 'is-risky') : ''}${
    iconBtn('domain-copy', 'copy', 'Copy as JSON', `data-text="${esc(typeof row.value === 'string' ? row.value : JSON.stringify(row.value, null, 2) ?? '')}"`)}${
    may.remove ? iconBtn('data-row-del-arm', 'trash', remove.waiting || 'Remove this row', `${key}${remove.waiting ? ' disabled' : ''}`, 'is-risky') : ''}</span>${answer}${may.why ? `<p class="acct-card-note ev-note">${esc(may.why)}</p>` : ''}</div>`;
}

/** One row opened: when, who decided it, its key; what was written; `acts` (rowActsHtml); then its mail and the platform's own record of it. */
export function rowDetailHtml({ row, acts, fmtDate, bytes }) {
  const when = whenOf(row), d = decisionOf(row), inner = innerOf(row);
  const decided = d ? `decided ${fmtDate(d.at)}${d.byMail ? ` through the mail sent to ${d.to.join(', ') || 'the team'}` : d.email ? ` by ${d.email}` : ''}` : '';
  // a submission leads with what the person wrote (its fields); the platform's own record keys (id, install, lane, via,
  // origin, address) follow under one muted heading, so the read is the message first and the bookkeeping second
  const isSub = inner && inner !== row.value;
  const rest = isSub ? Object.fromEntries(Object.entries(row.value).filter(([k]) => k !== 'fields' && k !== 'mail' && k !== 'mailHeld')) : null;
  // what became of the row's mail (rowMail.js): the team's, the submitter's, from which mailer; nothing when the row says nothing
  const mail = mailLines(row.value);
  return `
    <div class="ev-row-detail">
      <p class="ev-row-meta adm-muted">${when ? `<span>${esc(fmtDate(when))}</span>` : ''}${decided ? `<span>${esc(decided)}</span>` : ''}<code>${esc(row.key)}</code>${row.size != null ? `<span>${esc(bytes(row.size))}</span>` : ''}</p>
      <div class="ev-value-card">${valueCardHtml(isSub ? inner : row.value)}</div>
      ${acts}
      ${mail.length ? `<p class="hm-group ev-row-rest">Mail</p><dl class="ev-row-mail">${mail.map(l => `<div><dt>${esc(l.label)}</dt><dd>${esc(l.text)}${l.at ? ` <span class="adm-muted">${esc(fmtDate(l.at))}</span>` : ''}</dd></div>`).join('')}</dl>` : ''}
      ${isSub ? `<p class="hm-group ev-row-rest">Record</p><div class="ev-value-card is-rest">${valueCardHtml(rest)}</div>` : ''}
    </div>`;
}
