import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// the page, as far as the list controls touch it: one click listener, and the pressed control found by closest()
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
let onClick = null; const hosts = new Map();
globalThis.document = { addEventListener: (name, fn) => { if (name === 'click') onClick = fn; }, activeElement: null,
  querySelector: sel => { const m = /^\[data-list-host="(.+)"\]$/.exec(sel); return m ? hosts.get(m[1]) || null : null; } };
globalThis.CSS = { escape: s => String(s) };
const press = (list, action, value) => onClick({ target: { closest: sel => sel === '[data-list-action]' ? { dataset: { list, listAction: action, value } } : null }, preventDefault() {} });

const { listHost, watchList, keepSideways, keepKeyboard, showAsked, showSaid } = await import('../src/account/listControls.js');
const { listView, listFilter } = await import('../src/account/recordList.js');

test('a list drawn in its own host is redrawn there when its view or filter is pressed, with the choice remembered', () => {
  let draws = 0;
  const html = listHost('desk-orders', () => `<p>${++draws}: ${listView('desk-orders')} ${listFilter('desk-orders', 'open')}</p>`);
  assert.match(html, /^<div class="ev-list-host" data-list-host="desk-orders"><p>1: list open<\/p><\/div>$/);
  const host = { innerHTML: '', querySelector: () => null }; hosts.set('desk-orders', host);
  press('desk-orders', 'view', 'cards');
  assert.equal(host.innerHTML, '<p>2: cards open</p>');
  press('desk-orders', 'filter', 'closed');
  assert.equal(host.innerHTML, '<p>3: cards closed</p>');
  assert.equal(store.get('pragoptics_list_view_v1:desk-orders'), 'cards', 'List or Cards is kept by the browser');
});
test('a desk that paints itself is called instead; a press on a list nobody watches changes nothing and does not throw', () => {
  let painted = 0;
  watchList('desk-self', () => { painted++; });
  press('desk-self', 'view', 'cards'); press('desk-self', 'filter', 'x');
  assert.equal(painted, 2);
  assert.doesNotThrow(() => press('nobody', 'view', 'cards'));
  assert.doesNotThrow(() => onClick({ target: { closest: () => null } }));
  press('desk-self', 'view', 'sideways');
  assert.equal(listView('desk-self'), 'cards', 'only List or Cards is ever remembered');
});
test('a host name is escaped where it is written', () => {
  assert.doesNotMatch(listHost('a"b', () => ''), /data-list-host="a"b"/);
});

// 2026-12-24, in the local run at the width Cameron works at: the first press on Revoke redrew the keys from the table's
// left edge, and "Revoke?" and Keep it, in the last column, were out of sight.
// 2026-12-24: a quantity or an address typed into a row was gone the moment the person pressed a filter or Cards.
test('a press on a filter or a view keeps what is typed or picked in the rows', () => {
  let fields = [];
  const host = { set innerHTML(v) { fields = [{ id: 'mail-1', type: 'email', value: 'found@x.test' }, { id: 'tick-1', type: 'checkbox', checked: false, value: 'on' }]; }, querySelectorAll: sel => (/input\[id\]/.test(sel) ? fields : []) };
  const real = document.querySelector; document.querySelector = sel => (sel === '[data-list-host="typed-list"]' ? host : null);
  try {
    listHost('typed-list', () => '<rows>'); host.innerHTML = '<rows>'; const before = fields;
    fields[0].value = 'half@typ'; fields[1].checked = true;
    press('typed-list', 'filter', 'waiting');
    assert.notEqual(fields, before, 'the rows were drawn again'); assert.deepEqual([fields[0].value, fields[1].checked], ['half@typ', true]);
  } finally { document.querySelector = real; }
});
test('a repaint leaves each table where it was scrolled sideways, and a press that asks again shows its question', () => {
  const drawn = () => [{ scrollLeft: 0 }, { scrollLeft: 0 }]; let frames = drawn(); frames[1].scrollLeft = 640; const before = frames;
  const root = { querySelectorAll: sel => (sel === '.adm-table-scroll' ? frames : []) };
  keepSideways(root, () => { frames = drawn(); });
  assert.notEqual(frames, before, 'the tables were drawn again'); assert.deepEqual(frames.map(f => f.scrollLeft), [0, 640]);
  let painted = 0; keepSideways(null, () => { painted++; }); assert.equal(painted, 1, 'the paint always happens');
  // a table is found again by its list and its group: a license that ended took the first group with it, and the next one kept its place
  const table = (list, group, scrollLeft = 0) => ({ scrollLeft, closest: sel => (sel === '[data-list]' ? { dataset: { list } } : sel === '.ev-label-group' ? { getAttribute: () => group } : null) });
  frames = [table('licenses', 'Being set up', 90), table('licenses', 'Active', 300), table('mailboxes', 'Active', 40), { scrollLeft: 7 }];
  keepSideways(root, () => { frames = [table('licenses', 'Active'), table('licenses', 'Ending'), table('mailboxes', 'Active'), { scrollLeft: 0 }]; });
  assert.deepEqual(frames.map(f => f.scrollLeft), [300, 0, 40, 7]);
  const seen = []; const cell = { scrollIntoView: o => seen.push(o) }, asked = { closest: sel => (sel === 'td' ? cell : null), scrollIntoView: () => seen.push('the button') };
  showAsked({ querySelector: sel => (sel.split(', ').includes('.is-armed') ? asked : null) });
  assert.deepEqual(seen, [{ block: 'nearest', inline: 'nearest' }], 'the whole cell, so Keep it is in view too');
  showAsked({ querySelector: () => ({ closest: () => null, scrollIntoView: () => seen.push('the button') }) }); assert.equal(seen.at(-1), 'the button', 'on a card there is no cell');
  // a question on a line under the row: the line, which is as wide as the frame; its cell is as wide as the whole table and dragged the frame along
  const line = { scrollIntoView: () => seen.push('the line') }, under = { closest: sel => (sel === '.ev-subrow' ? line : cell), scrollIntoView: () => seen.push('the button') };
  showAsked({ querySelector: sel => (sel.split(', ').includes('.is-asking') ? under : null) }); assert.equal(seen.at(-1), 'the line');
  assert.doesNotThrow(() => { showAsked(null); showAsked({ querySelector: () => null }); });
});
test('a repaint leaves the keyboard where it was: in the same field after what is typed, on the same button for one who uses the keys, and back once a request is over', () => {
  const had = globalThis.document, body = {}; let drawn = [], at = body; const focused = [];
  const control = (kind, attrs = {}, more = {}) => ({ kind, attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })), id: attrs.id || '', type: attrs.type || '', value: attrs.value || '', keys: false,
    matches(sel) { return sel === ':focus-visible' ? this.keys : sel.split(', ').includes(this.kind); }, focus(o) { assert.deepEqual(o, { preventScroll: true }); at = this; focused.push(this); }, setSelectionRange(...r) { this.range = r; }, ...more });
  const root = { contains: el => drawn.includes(el), querySelector: sel => drawn.find(el => (sel.startsWith('#') ? '#' + el.id === sel : el.attributes.length && sel.split(/(?=\[)/).every(p => el.attributes.some(a => p === `[${a.name}="${a.value}"]`)))) || null };
  const paint = (...next) => keepKeyboard(root, () => { if (drawn.includes(at)) at = body; drawn = next; });
  globalThis.document = { get activeElement() { return at; }, body };
  try {
    // a number box: the same box, with the number still in it
    const box = v => control('input', { id: 'licQty-std', type: 'number', value: v }, { selectionStart: null });
    drawn = [box('8')]; at = drawn[0]; const again = box('8'); paint(again); assert.equal(at, again); assert.equal(again.value, '8');
    // a text field keeps its caret in the middle of the word
    drawn = [control('input', { id: 'name', value: 'harbor' }, { selectionStart: 2, selectionEnd: 4 })]; at = drawn[0]; const text = control('input', { id: 'name', value: 'harbor' }); paint(text); assert.equal(at, text); assert.deepEqual(text.range, [2, 4]);
    // while a request is out the box is disabled; it gets the keyboard back at the paint that enables it
    drawn = [box('8')]; at = drawn[0]; paint({ ...box('8'), disabled: true }); assert.equal(at, body); const free = box('8'); paint(free); assert.equal(at, free);
    // unless the person went somewhere else meanwhile
    drawn = [box('8')]; at = drawn[0]; paint({ ...box('8'), disabled: true }); const other = control('input', { id: 'search' }); at = other; paint(box('8')); assert.equal(at, other); at = body; paint(box('8')); assert.equal(at, body);
    // a button is found by what it does and on which row; its bubble and its question are not part of that
    const act = (line, more = {}) => control('button', { 'data-lic-action': 'open-seats', 'data-tip': 'Change', 'data-line': line, ...more });
    const pressed = act('std', { 'data-armed': '1' }); pressed.keys = true; drawn = [act('pbi'), pressed]; at = pressed; const same = act('std'); paint(act('pbi'), same); assert.equal(at, same);
    // a press with the pointer is not a person on the keys: no bubble opens over what the press drew
    drawn = [act('std')]; at = drawn[0]; const count = focused.length; paint(act('std')); assert.equal(focused.length, count);
    // the control is gone, or there was none: the paint still happens
    drawn = [box('8')]; at = drawn[0]; paint(); assert.deepEqual(drawn, []); let painted = 0; keepKeyboard(null, () => { painted++; }); assert.equal(painted, 1);
  } finally { globalThis.document = had; }
});
test('an answer out of sight is brought to the middle of the window; one that is in view, below the fixed header, stays where it is', () => {
  const was = [globalThis.document, globalThis.window]; let reduced = false;
  globalThis.document = { querySelector: sel => (sel === 'header' ? { getBoundingClientRect: () => ({ bottom: 118 }) } : null) }; globalThis.window = { innerHeight: 900, matchMedia: () => ({ matches: reduced }) };
  try {
    const moved = [], line = { scrollIntoView: o => moved.push(['line', o]) }, at = (top, bottom, inLine = true) => ({ getBoundingClientRect: () => ({ top, bottom }), closest: sel => (inLine && sel === '.ev-subrow' ? line : null), scrollIntoView: o => moved.push(['answer', o]) });
    showSaid(at(300, 340)); showSaid(at(118, 900)); assert.deepEqual(moved, []);
    for (const [top, bottom] of [[-300, -260], [100, 140], [880, 920], [2000, 2040]]) { moved.length = 0; showSaid(at(top, bottom)); assert.deepEqual(moved, [['line', { block: 'center', inline: 'nearest', behavior: 'smooth' }]], `${top}`); }
    // on a card there is no line; and a person who asked for less motion is taken there at once
    moved.length = 0; reduced = true; showSaid(at(2000, 2040, false)); assert.deepEqual(moved, [['answer', { block: 'center', inline: 'nearest', behavior: 'auto' }]]);
    assert.doesNotThrow(() => { showSaid(null); showSaid({}); });
  } finally { [globalThis.document, globalThis.window] = was; }
});
test('no button that is asking again carries a bubble: the pointer is on it, and the bubble covered Keep it (Cameron, 2026-12-07)', () => {
  const dir = new URL('../src/account/', import.meta.url); let found = 0;
  for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.js'))) for (const tag of fs.readFileSync(new URL(name, dir), 'utf8').match(/<button[^>]*is-armed[^>]*>/g) || []) { found++; assert.doesNotMatch(tag, /data-tip/, name + ': ' + tag); }
  assert.ok(found >= 8, 'the asking buttons were found: ' + found);
});
