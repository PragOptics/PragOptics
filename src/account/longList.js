// src/account/longList.js
//
// A LONG LIST DRAWN AGAIN PUTS BACK ONLY WHAT CHANGED (2026-12-25). A desk draws itself as one text and puts it on the page
// at every press. With all 2,000 people of a team shown that text is 5.4 million letters: measured, half a second to put it
// on the page and most of another to lay it out, for a press that changed one row.
//
// putHtml(host, html) stands in for host.innerHTML = html. Below LONG rows it is that. From LONG rows the longest table
// stays where it is: a row whose text reads as it did keeps its element, one that changed is put new, and everything around
// the table is put new, as before. The page then reads letter for letter as a whole drawing would give it, and a role picked
// or a box ticked and not saved goes back to what the text says. What a script did to a row since (a control it disabled) is
// that script's to undo, as team.js applyLocks does.

/** The rows from which a table is kept. Under it a whole drawing is as quick. */
export const LONG = 200;
const TABLE = '<table', BODY = '<tbody>', END = '</tbody>';
const drawn = new WeakMap();   // host -> its long table as last put: the texts, and the table's element

/** The text cut at its longest table: what stands before its rows, the rows one by one, what stands after. Null when none is long. */
function cut(html) {
  let from = -1, to = -1;
  for (let at = html.indexOf(BODY); at >= 0;) {
    const end = html.indexOf(END, at);
    if (end < 0) return null;
    if (end - at > to - from) { from = at + BODY.length; to = end; }
    at = html.indexOf(BODY, end);
  }
  if (from < 0) return null;
  // a table inside a row cuts it in pieces that don't end as a row does: such a list is put whole
  const rows = html.slice(from, to).split(/(?=<tr[ >])/);
  if (rows.length < LONG || !rows.every(r => r.startsWith('<tr') && r.endsWith('</tr>'))) return null;
  const before = html.slice(0, from);
  return { before, head: before.slice(before.lastIndexOf(TABLE)), nth: before.split(TABLE).length - 2, rows, after: html.slice(to) };
}
const made = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
/** An element and what it stands in, up to the root. */
const upTo = (el, root) => { const up = []; for (let e = el; e && e !== root; e = e.parentElement) up.push(e); return up; };

/** The element takes the attributes of its new drawing, and the new drawing's neighbours in place of its own. */
function around(el, now) {
  for (const a of [...el.attributes]) if (!now.hasAttribute(a.name)) el.removeAttribute(a.name);
  for (const a of [...now.attributes]) if (el.getAttribute(a.name) !== a.value) el.setAttribute(a.name, a.value);
  const theirs = [...now.parentNode.childNodes], at = theirs.indexOf(now);
  for (const n of [...el.parentNode.childNodes]) if (n !== el) n.remove();
  el.before(...theirs.slice(0, at)); el.after(...theirs.slice(at + 1));
}
/** What a person picked, ticked or typed in a kept row goes back to what the row's text says. */
function asDrawn(body) {
  for (const f of body.querySelectorAll('select, input, textarea')) {
    if (f.tagName === 'SELECT') {
      if (f.selectedOptions[0]?.defaultSelected) continue;
      const all = [...f.options], own = all.find(o => o.defaultSelected) || all.find(o => !o.disabled);
      if (own) f.value = own.value;
    } else if (f.type === 'checkbox' || f.type === 'radio') { if (f.checked !== f.defaultChecked) f.checked = f.defaultChecked; }
    else if (f.value !== f.defaultValue) f.value = f.defaultValue;
  }
}

/** The new text over the last one, the long table kept. False, with nothing touched, when it cannot be. */
function over(host, was, next) {
  const table = was.table, body = table?.querySelector('tbody');
  // other columns, or something else drew here since
  if (was.head !== next.head || !body || !host.contains(table) || body.children.length !== was.rows.length) return false;
  const shell = made(next.before + next.after), old = upTo(table, host), now = upTo(shell.querySelectorAll('table')[next.nth], shell);
  if (old.length !== now.length || old.some((el, i) => el.tagName !== now[i].tagName)) return false;

  // the rows that read the same at the start and at the end stay; between them each is looked for by its text
  const els = [...body.children], a = was.rows, b = next.rows, most = Math.min(a.length, b.length);
  let top = 0, tail = 0;
  while (top < most && a[top] === b[top]) top++;
  while (tail < most - top && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const left = new Map();
  for (let i = top; i < a.length - tail; i++) { if (left.has(a[i])) left.get(a[i]).push(els[i]); else left.set(a[i], [els[i]]); }
  const middle = b.slice(top, b.length - tail).map(text => left.get(text)?.shift() || text);
  const texts = middle.filter(x => typeof x === 'string'), fresh = [...made(texts.join('')).children];
  if (fresh.length !== texts.length) return false;

  for (const gone of left.values()) for (const el of gone) el.remove();
  for (let i = middle.length - 1, ref = els[a.length - tail] || null; i >= 0; i--) {
    const el = typeof middle[i] === 'string' ? fresh.pop() : middle[i];
    if (el.parentNode !== body || el.nextElementSibling !== ref) { if (ref) ref.before(el); else body.append(el); }
    ref = el;
  }
  asDrawn(body);
  for (let i = old.length - 1; i >= 0; i--) around(old[i], now[i]);
  next.table = table;
  return true;
}

/** host.innerHTML = html, a long table of it kept where it stands and only its changed rows put new. */
export function putHtml(host, html) {
  const next = cut(html), was = drawn.get(host);
  drawn.delete(host);
  if (!next || !was || !over(host, was, next)) {
    host.innerHTML = html;
    if (next) next.table = host.querySelectorAll('table')[next.nth];
  }
  if (next) drawn.set(host, next);
}
