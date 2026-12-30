// src/account/rowsIn.js
//
// ROWS FROM SOMEWHERE ELSE (PO-0213, 2026-12-26): the Data card's "Bring rows in". A spreadsheet saved as CSV or a JSON file becomes rows of a table in the
// environment in view, through the service's own door for one row (PUT v1/environment/data/{table}/{key}), so every rule of that door holds: who may write, a
// table a form fills, the storage of the plan. What is there stays: a row whose key is already in the table is not written, so the same file twice brings
// nothing twice. Nothing is sent before the person has seen what the file holds and pressed.
import { ico, leadBtn } from './cards.js';

const S = v => String(v ?? ''), esc = v => S(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => new Intl.NumberFormat('en-US').format(v || 0), rowsWord = v => `${n(v)} ${v === 1 ? 'row' : 'rows'}`;
const KEYS = ['id', 'key', 'rowkey', 'number', 'order_number', 'ordernumber', 'sku', 'email'];

function csvRows(text) {
  const out = []; let row = [], cell = '', quoted = false, was = false;
  const end = () => { row.push({ v: cell, was }); cell = ''; was = false; }, line = () => { end(); if (row.some(c => c.was || c.v.trim())) out.push(row); row = []; };
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; } else if (c === '"' && !cell.trim()) { quoted = true; was = true; cell = ''; } else if (c === ',') end(); else if (c === '\n') line(); else if (c !== '\r') cell += c; }
  line(); return out;
}
/** A cell as what it is: a number or a yes or no when it was not in quotes and would read back the same (07302 stays a word). */
function valueOf(c) { const t = c.v.trim(); if (c.was) return c.v; if (t === '') return undefined; if (/^(true|false)$/i.test(t)) return /^t/i.test(t); if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(t) && Number.isFinite(Number(t))) return Number(t); return t; }

/** The rows a file holds: { rows, columns, key, own }. `own`: the file names each row's key and value itself. Thrown in words when it holds none. */
export function readRows(text, name = '') {
  const t = S(text).replace(/^\uFEFF/, ''); if (!t.trim()) throw new Error('That file is empty.');
  let rows;
  if (/^\s*[[{]/.test(t)) {
    let j; try { j = JSON.parse(t); } catch { throw new Error('That JSON file is not complete.'); }
    const list = Array.isArray(j) ? j : Object.values(j || {}).filter(Array.isArray)[0]; if (!list || !list.length || !list.every(x => x && typeof x === 'object' && !Array.isArray(x))) throw new Error('That file holds no list of rows.'); rows = list;
  } else {
    const lines = csvRows(t), head = (lines.shift() || []).map((c, i) => c.v.trim() || `column ${i + 1}`); if (!lines.length) throw new Error('There are no rows under the first line. The first line names the columns.');
    rows = lines.map(l => { const o = {}; l.forEach((c, i) => { const v = valueOf(c); if (v !== undefined && head[i] !== undefined) o[head[i]] = v; }); return o; });
  }
  const own = rows.every(r => typeof r.key === 'string' && r.key && 'value' in r && Object.keys(r).length === 2), columns = own ? ['key'] : [...new Set(rows.slice(0, 500).flatMap(r => Object.keys(r)))];
  return { rows, columns, own, key: own ? 'key' : columns.find(c => KEYS.includes(c.toLowerCase().replace(/[\s-]/g, '_'))) || '' };
}
/** A short mark of what a row holds: the same row has the same one, in any file. Two hashes of 53 bits, so a million rows do not meet by chance. */
function markOf(row) {
  const t = JSON.stringify(row) || ''; return [0, 7919].map(seed => { let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }).join('');
}
/** Each row with a key the service takes, from the column chosen, else from the whole row; the second of two the same gets a number of its own. */
export function withKeys(rows, { key = '', own = false } = {}) {
  const used = new Map(); return rows.map(r => { const said = S(own ? r.key : key ? r[key] : '').trim().replace(/[^A-Za-z0-9_.:@+-]+/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 190), base = said || `row-${markOf(r)}`, k = used.get(base) || 0; used.set(base, k + 1); return { key: k ? `${base}-${k + 1}` : base, value: own ? r.value : r }; });
}
/** A table's name as the platform writes it: small letters, digits, dots, dashes; it starts with a letter (Cameron, 2026-12-29: "im fine with normalizing table names in our platform"). */
export function tableWord(v) { const t = S(v).trim().toLowerCase().replace(/[^a-z0-9_.-]+/g, '-').replace(/^[-_.]+|[-_.]+$/g, '').slice(0, 60); return t && !/^[a-z]/.test(t) ? `t-${t}` : t; }

/** The table that is meant: one that is here already under the same letters, whatever its capitals, else the name given. */
export const sameTable = (word, tables) => (tables || []).find(t => S(t.table).toLowerCase() === S(word).toLowerCase())?.table || word;

const WAITS = 5;   // a service that says "wait" is asked again this many times for one row
const rest = ms => new Promise(r => setTimeout(r, ms));
/** Sends them, four at a time. `known`: the keys already there. Answers { written, there, failed: [{ key, why }], stopped }. */
export async function bringRows(rows, { put, known = new Set(), step = () => {}, at = 4, wait = rest }) {
  const out = { written: 0, there: 0, failed: [], stopped: '' }, todo = rows.filter(r => { if (known.has(r.key)) { out.there++; return false; } return true; }); let i = 0, done = out.there; if (done) step(done);
  await Promise.all(Array.from({ length: at }, async () => {
    while (i < todo.length && !out.stopped) {
      const r = todo[i++];
      try { for (let k = 0; ; k++) { try { await put(r); break; } catch (e) { if (![429, 503].includes(Number(e?.status)) || k >= WAITS || out.stopped) throw e; await wait(Math.min(60, Number(e?.data?.retryAfter) || 2 ** k) * 1000); } } out.written++; }
      catch (e) { const why = S(e?.data?.error || e?.message || 'The service did not take it.'), all = [401, 402, 403, 409, 429, 503, 507].includes(Number(e?.status)) || /STORAGE|FORM_FED|SUSPENDED/i.test(S(e?.data?.code)); if (all) { out.stopped = why; return; } out.failed.push({ key: r.key, why }); }
      step(++done);
    }
  }));
  return out;
}

/** What came of it: what is new, and what was there and stays. */
function outWords({ out }, word) {
  if (!out.written && out.there && !out.failed.length) return out.there === 1 ? `Nothing new: the row of this file is in ${word} already and stays as it is.` : `Nothing new: the ${rowsWord(out.there)} of this file are in ${word} already and stay as they are.`;
  return `${rowsWord(out.written)} came into ${word}.${out.there ? ` ${rowsWord(out.there)} ${out.there === 1 ? 'was there already and stays as it is' : 'were there already and stay as they are'}.` : ''}`;
}
/** The panel over the tables. */
export function rowsInHtml(s = {}) {
  if (!s.open) return '';
  const word = esc(s.table || ''), done = s.out && !s.out.stopped;
  const said = s.error ? `<p class="acct-error" role="alert">${esc(s.error)}</p>` : s.busy ? `<p class="acct-card-note ev-note" role="status">${n(s.done)} of ${n(s.total)} rows…</p>`
    : s.out ? `<p class="${s.out.stopped ? 'acct-error' : 'acct-card-note ev-note'}" role="status">${s.out.stopped ? `${esc(s.out.stopped)} ${s.out.written ? `${rowsWord(s.out.written)} went in before that.` : 'Nothing was written.'}` : outWords(s, word)}</p>${s.out.failed.slice(0, 20).map(f => `<p class="acct-error">${esc(f.key)}: ${esc(f.why)}</p>`).join('')}${s.out.failed.length > 20 ? `<p class="acct-error">and ${n(s.out.failed.length - 20)} more</p>` : ''}` : '';
  const holds = s.rows && !s.out ? `<p class="acct-card-note">${esc(s.name || 'The file')} holds ${rowsWord(s.rows.length)}${s.own ? (s.rows.length === 1 ? ', with its own key' : ', each with its own key') : ` with ${esc(s.columns.slice(0, 8).join(', '))}${s.columns.length > 8 ? ` and ${s.columns.length - 8} more` : ''}`}.</p>` : '';
  const pick = done ? '' : `<label class="btn btn-sm btn-lead ${s.rows ? '' : 'btn-primary '}ev-rowsin-pick">${ico('upload')}<span>${s.rows ? 'Choose another file' : 'Choose a file'}</span><input type="file" accept=".csv,.json,text/csv,application/json" data-rows-file aria-label="The file with the rows" ${s.busy ? 'disabled' : ''}></label>`;
  return `<section class="ev-rowsin" data-rows-in aria-label="Bring rows in">
    <p class="acct-card-note">A spreadsheet saved as CSV, or a JSON file, becomes rows of a table here. A row that is in the table already stays as it is, so the same file twice brings nothing twice.</p>
    ${done ? '' : `${holds}
    ${s.rows ? `<div class="ev-rowsin-form">
      <label class="ev-access-pick"><span>Table</span><input class="acct-input" type="text" list="evRowsTables" data-rows-table value="${word}" placeholder="orders" maxlength="60" autocomplete="off" ${s.busy ? 'disabled' : ''}><datalist id="evRowsTables">${(s.tables || []).map(t => `<option value="${esc(t)}"></option>`).join('')}</datalist></label>
      ${s.rows && !s.own ? `<label class="ev-access-pick"><span>What tells rows apart</span><select class="acct-input acct-select" data-rows-key ${s.busy ? 'disabled' : ''}><option value=""${s.key ? '' : ' selected'}>The whole row</option>${s.columns.slice(0, 100).map(c => `<option value="${esc(c)}"${c === s.key ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>` : ''}
    </div>` : ''}`}
    ${said}
    <div class="act-row">${s.rows && !done ? leadBtn('rows-in-go', 'upload', s.busy ? 'Bringing them in…' : `Bring ${rowsWord(s.rows.length)} in`, s.busy || !s.table ? 'disabled' : '', 'btn-primary') : ''}${pick}<button class="btn btn-sm" type="button" data-env-action="rows-in-close" ${s.busy ? 'disabled' : ''}>${done ? 'Done' : 'Cancel'}</button></div>
  </section>`;
}
/* ANOTHER NAME FOR A TABLE (2026-12-29, Cameron: "fix the three you imported"): the service takes the rows over a part at a time and says when it is done. */
/** Asks until every row has gone over. `step`: how many have. Answers { table, moved }, or null when the page moved on (ask answered nothing). */
export async function renameTable({ ask, step = () => {} }) {
  for (let moved = 0, still = 0; ;) {
    const d = await ask(); if (!d) return null; moved += Number(d.moved) || 0; step(moved); if (d.done) return { table: S(d.table), moved };
    still = d.moved ? 0 : still + 1; if (still > 5) throw new Error('The rows are not going over. Try again.');
  }
}
/** The line under an open table's name. `s`: { to, busy, moved, error }; `going`: the name it is on its way to already, when a rename stopped halfway. */
export function nameHtml(s, table, going = '') {
  const to = esc(going || s?.to || '');
  return `<div class="ev-table-name" data-table-name>
    <div class="acct-add-row"><input class="acct-input" type="text" id="evTableName" data-table-name-to value="${to}" maxlength="60" autocomplete="off" spellcheck="false" aria-label="New name for ${esc(table)}" ${s?.busy || going ? 'disabled' : ''}>
      ${leadBtn('data-name-go', 'check', s?.busy ? 'Renaming…' : going ? 'Finish renaming' : 'Rename', s?.busy ? 'disabled' : '', 'btn-primary')}${going ? '' : `<button class="btn btn-sm" type="button" data-env-action="data-name-close" ${s?.busy ? 'disabled' : ''}>Cancel</button>`}</div>
    ${s?.error ? `<p class="acct-error" role="alert">${esc(s.error)}</p>` : s?.busy ? `<p class="acct-card-note ev-note" role="status">${s.moved ? `${rowsWord(s.moved)} moved so far…` : 'Moving the rows…'}</p>`
    : `<p class="acct-card-note ev-note">${going ? `This table is on its way to the name ${to}. Some of its rows are there already.` : 'The rows, and who can see and change them, stay as they are. Whatever still writes to the old name starts a new table.'}</p>`}
  </div>`;
}
/** The open table goes (2026-12-29): asked again until the platform says that every row is gone. null when the person moved on meanwhile. */
export async function deleteTable({ ask, step = () => {} }) {
  for (let gone = 0, still = 0; ;) {
    const d = await ask(); if (!d) return null; gone += Number(d.deleted) || 0; step(gone); if (d.done) return { table: S(d.table), deleted: gone };
    still = d.deleted ? 0 : still + 1; if (still > 5) throw new Error('The rows are not going. Try again.');
  }
}
/** The question under an open table's name. `s`: { busy, gone, error }; `going`: a delete that stopped halfway. */
export function dropHtml(s, table, going = false) {
  return `<div class="ev-table-name" data-table-drop>
    <p class="acct-card-note">${going ? `<b>${esc(table)}</b> is being deleted. Some of its rows are gone already.` : `Delete <b>${esc(table)}</b> with every row in it, on Live and Sandbox? It cannot be brought back.`}</p>
    <div class="acct-add-row">${leadBtn('data-drop-go', 'trash', s?.busy ? 'Deleting…' : going ? 'Finish deleting' : 'Delete the table', s?.busy ? 'disabled' : '', 'btn-danger')}${going ? '' : `<button class="btn btn-sm" type="button" data-env-action="data-drop-close" ${s?.busy ? 'disabled' : ''}>Keep it</button>`}</div>
    ${s?.error ? `<p class="acct-error" role="alert">${esc(s.error)}</p>` : s?.busy ? `<p class="acct-card-note ev-note" role="status">${s.gone ? `${rowsWord(s.gone)} deleted so far…` : 'Deleting the rows…'}</p>` : ''}
  </div>`;
}
/** The button that opens it, for a person who may write. */
export const rowsInButton = () => leadBtn('rows-in', 'upload', 'Bring rows in', '');
export { ico };
