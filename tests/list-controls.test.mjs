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

const { listHost, watchList, keepSideways, showAsked } = await import('../src/account/listControls.js');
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
  const seen = []; const cell = { scrollIntoView: o => seen.push(o) }, asked = { closest: sel => (sel === 'td' ? cell : null), scrollIntoView: () => seen.push('the button') };
  showAsked({ querySelector: sel => (sel === '.is-armed' ? asked : null) });
  assert.deepEqual(seen, [{ block: 'nearest', inline: 'nearest' }], 'the whole cell, so Keep it is in view too');
  showAsked({ querySelector: () => ({ closest: () => null, scrollIntoView: () => seen.push('the button') }) }); assert.equal(seen.at(-1), 'the button', 'on a card there is no cell');
  assert.doesNotThrow(() => { showAsked(null); showAsked({ querySelector: () => null }); });
});
test('no button that is asking again carries a bubble: the pointer is on it, and the bubble covered Keep it (Cameron, 2026-12-07)', () => {
  const dir = new URL('../src/account/', import.meta.url); let found = 0;
  for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.js'))) for (const tag of fs.readFileSync(new URL(name, dir), 'utf8').match(/<button[^>]*is-armed[^>]*>/g) || []) { found++; assert.doesNotMatch(tag, /data-tip/, name + ': ' + tag); }
  assert.ok(found >= 8, 'the asking buttons were found: ' + found);
});
