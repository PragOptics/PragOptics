// src/account/dataColumns.js
//
// A TABLE'S ROWS AS A TABLE (Cameron 2026-11-02: "our data doesnt show up as tables, its all blobs that have to be
// expanded ... opening a table should open the rows so i can click in each to view the submissions. we are talking
// agnostic data table structure"). The Data card used to list each row as a key and a one-line peek of its value
// ("{ id, installId, module, name, ... }"), which hid what a submission says until each row was expanded by hand.
//
// This reads the rows and decides the columns from the rows themselves: the fields a submission carries
// (value.fields when the row is a module submission, else the value's own keys), first the one a row is called by, then
// the others in the order the rows keep them (a form's own order); plus When (value.at, else the row's updatedAt) and
// Status when any row has one. Nothing is specific to one form: a new table reads the same way.
//
// Every field is a column since 2026-12-25. Until then five were, picked by the alphabet, from when a table had to fit its
// frame: a supplier's product showed its currency and its handle and never said there was more. A table keeps its columns and
// scrolls sideways in its frame now (Cameron, 2026-12-22).
//
// Pure: rows in, a shape out. environment.js renders it.

/** What a row is called by: the first of these it carries, else its first field. */
const NAMES = ['name', 'full_name', 'email', 'title', 'subject', 'company', 'business'];
/** Past this many the table leaves the least carried fields to the opened row, and says how many (shape.more). */
const MAX_COLUMNS = 40;

// THE PLATFORM'S OWN KEYS, which are no fields of the row. mail and mailHeld (2026-11-02) are the row's mail outcome, read by
// rowMail.js into its own column and lines; decidedAt / decidedBy (2026-11-02) are the decision's own marks.
const FORM_OWN = new Set(['text_ok', 'hp']);   // among a form's answers: the consent box's mark, and the trap for robots
const MARKS = new Set(['mailHeld', 'decidedAt', 'decidedBy', 'moderatedAt']);
const RECORD_OWN = new Set([...FORM_OWN, ...MARKS, 'id', 'installId', 'module', 'lane', 'via', 'origin', 'at', 'status', 'fields', 'mail']);
const isMoment = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
/**
 * Whether a key of a row is one of its fields, for the Table's columns and for what the Visuals count by. It depends on whose
 * the row is (2026-12-25: a freight quote's "origin" was hidden with the platform's): among a form's answers every key is a
 * field but the form's own two; a record a module wrote names its install, and the rest of its envelope is the platform's; on
 * a value someone stored, only what has a column of its own is left out.
 */
export function isField(row, key) {
  const v = row.value;
  if (innerOf(row) !== v) return !FORM_OWN.has(key);
  if (v.installId) return !RECORD_OWN.has(key);
  if (key === 'at') return !isMoment(v.at);
  if (key === 'status') return typeof v.status !== 'string';
  if (key === 'mail') return !v.mail || typeof v.mail !== 'object';
  return !MARKS.has(key);
}

/** The object whose keys are the row's columns: a submission's fields, else the stored value itself. */
export function innerOf(row) {
  const v = row && row.value;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  if (v.fields && typeof v.fields === 'object' && !Array.isArray(v.fields)) return v.fields;
  return v;
}

/** The row's moment: a submission's `at`, else when the row was last written. */
export function whenOf(row) {
  const v = row && row.value;
  return (v && typeof v === 'object' && isMoment(v.at) && v.at) || (row && row.updatedAt) || '';
}

/** The row's status word when the value carries one (pending, approved, rejected), else ''. */
export function statusOf(row) {
  const v = row && row.value;
  return v && typeof v === 'object' && typeof v.status === 'string' ? v.status : '';
}

/** A field's name as a label: productId -> Product id, image_alt -> Image alt. */
export function labelOf(k) {
  const s = String(k).replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** One cell's text: a string as itself, a number or boolean in words, an object or array by its size. */
export function cellText(v) {
  if (v == null || v === '') return '';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) return v.length ? `${v.length} ${v.length === 1 ? 'item' : 'items'}` : '';
  const keys = Object.keys(v);
  return keys.length ? `${keys.length} ${keys.length === 1 ? 'field' : 'fields'}` : '';
}

/**
 * The columns for these rows: [{ key, label, number? }], number when every value of it is one; how many fields more there are
 * than MAX_COLUMNS; whether a When, a Status and a Mail column apply; and whether the rows are plain values (no object to read
 * columns from).
 */
export function rowShape(rows) {
  const list = rows || [];
  const count = new Map(), words = new Set(), order = [];
  let objects = 0;
  for (const r of list) {
    const inner = innerOf(r);
    if (!inner) continue;
    objects++;
    let at = -1;
    for (const k of Object.keys(inner)) {
      if (!isField(r, k)) continue;
      // as the rows keep them: a field that other rows lack stands after the one it follows here
      const i = order.indexOf(k);
      if (i >= 0) at = i; else order.splice(++at, 0, k);
      const v = inner[k];
      if (v == null || v === '') continue;
      count.set(k, (count.get(k) || 0) + 1);
      if (typeof v !== 'number') words.add(k);
    }
  }
  const first = NAMES.find(k => count.has(k)), all = [...(first ? [first] : []), ...order.filter(k => count.has(k) && k !== first)];
  // the one a row is called by, then the most carried
  const kept = new Set([...all.slice(0, 1), ...all.slice(1).sort((a, b) => count.get(b) - count.get(a))].slice(0, MAX_COLUMNS));
  return {
    plain: objects === 0,
    columns: all.filter(k => kept.has(k)).map(key => ({ key, label: labelOf(key), ...(words.has(key) ? {} : { number: true }) })),
    more: Math.max(0, all.length - MAX_COLUMNS),
    when: list.some(r => !!whenOf(r)),
    status: list.some(r => !!statusOf(r)),
    // a Mail column when any row says what became of its mail (rowMail.js: record.mail, or the older mailHeld)
    mail: list.some(r => { const v = r && r.value; return !!(v && typeof v === 'object' && ((v.mail && typeof v.mail === 'object') || v.mailHeld)); })
  };
}

/** The row's headline for its detail view: what it is called by, else its first field with something in it, else its key. */
export function headlineOf(row, shape) {
  const inner = innerOf(row);
  if (inner) {
    for (const k of [...NAMES, ...((shape && shape.columns) || []).map(c => c.key)]) { const t = cellText(inner[k]); if (t) return t; }
  }
  if (row && row.value != null && typeof row.value !== 'object') return String(row.value);
  return String((row && row.key) || '');
}
