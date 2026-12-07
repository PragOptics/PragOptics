import test from 'node:test';
import assert from 'node:assert/strict';

// the page, as far as the list controls touch it: one click listener, and the pressed control found by closest()
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
let onClick = null; const hosts = new Map();
globalThis.document = { addEventListener: (name, fn) => { if (name === 'click') onClick = fn; }, activeElement: null,
  querySelector: sel => { const m = /^\[data-list-host="(.+)"\]$/.exec(sel); return m ? hosts.get(m[1]) || null : null; } };
globalThis.CSS = { escape: s => String(s) };
const press = (list, action, value) => onClick({ target: { closest: sel => sel === '[data-list-action]' ? { dataset: { list, listAction: action, value } } : null }, preventDefault() {} });

const { listHost, watchList } = await import('../src/account/listControls.js');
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
