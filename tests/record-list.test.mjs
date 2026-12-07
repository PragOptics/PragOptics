import test from 'node:test';
import assert from 'node:assert/strict';
import { recordListHtml, listView, rememberListView } from '../src/account/recordList.js';
import { labelView, rememberLabelView } from '../src/account/shippingLabels.js';

const rows = [{ id: 'a', name: 'Alpha', state: 'Waiting' }, { id: 'b', name: 'Beta', state: 'Active' }];
const base = () => ({
  noun: 'cases', filterAction: { la: 'case-filter' }, viewAction: { la: 'case-view' },
  filters: [{ value: 'active', text: 'Active', count: 1 }, { value: 'history', text: 'History' }, { value: 'all', text: 'All', count: 2 }], filter: 'active',
  columns: [{ head: 'Environment', cell: r => r.name, card: false }, { head: 'Case', cell: r => `<span class="acct-tag">${r.state}</span>` }, { head: 'When', cell: () => 'Dec 7', cardLabel: r => r.state === 'Active' ? 'Taken' : 'Asked' }],
  title: r => r.name, marks: r => r.id === 'b' ? '<span class="acct-tag">You</span>' : '', actions: r => `<button data-id="${r.id}">Open</button>`,
  groups: [{ key: 'active', heading: 'Active cases', rows: [rows[1]], empty: 'No active cases.' }, { key: 'open', heading: 'Waiting for an agent', rows: [], empty: 'Nobody is waiting.' }]
});

test('the list draws its filter with counts, the List or Cards choice, and each group with its count or its empty line', () => {
  const html = recordListHtml(base());
  for (const text of ['aria-label="Filter cases"', 'aria-label="Cases view"', 'Active (1)', 'All (2)', '>History<', 'data-la-action="case-filter"', 'data-la-action="case-view"', 'data-value="cards"']) assert.ok(html.includes(text), text);
  assert.match(html, /data-value="active" aria-pressed="true"/); assert.match(html, /data-value="history" aria-pressed="false"/);
  assert.match(html, /data-value="list" aria-pressed="true"/);
  assert.match(html, /<h5>Active cases <span>1<\/span><\/h5>/);
  assert.match(html, /<h5>Waiting for an agent<\/h5><p class="acct-empty">Nobody is waiting\.<\/p>/);
});
test('List draws a table whose last column holds the actions; Cards draws the same rows, facts and actions as cards', () => {
  const list = recordListHtml(base());
  assert.match(list, /<table class="adm-table ev-label-table">/); assert.doesNotMatch(list, /<article/);
  assert.match(list, /<th>Environment<\/th><th>Case<\/th><th>When<\/th><th class="ev-actions-head">/);
  assert.match(list, /<td class="ev-actions-cell"><button data-id="b">Open<\/button><\/td>/);
  const cards = recordListHtml({ ...base(), view: 'cards' });
  assert.doesNotMatch(cards, /<table/); assert.match(cards, /<article class="ev-label-card">/);
  assert.match(cards, /<div class="ev-label-card-head"><strong>Beta<\/strong><span class="acct-tag">You<\/span><\/div>/);
  assert.doesNotMatch(cards, /<header|<footer/, 'the site pins any header element to the top of the page: a card\'s head and foot are plain blocks');
  assert.match(cards, /<dt>Case<\/dt><dd><span class="acct-tag">Active<\/span><\/dd>/);
  assert.match(cards, /<dt>Taken<\/dt><dd>Dec 7<\/dd>/, 'a fact can name itself from its row');
  assert.doesNotMatch(cards, /<dt>Environment<\/dt>/, 'the column that is the card\'s title is not repeated as a fact');
  assert.match(cards, /<div class="ev-label-card-foot"><button data-id="b">Open<\/button><\/div>/);
  assert.match(cards, /data-value="cards" aria-pressed="true"/);
});
test('a list with no filter, no view choice and no actions draws none of them, and never a cards view', () => {
  const html = recordListHtml({ noun: 'entries', view: 'cards', columns: base().columns, groups: [{ key: 'all', heading: '', rows }] });
  assert.doesNotMatch(html, /ev-label-controls|ev-actions-cell|ev-actions-head|<article|<h5>/);
  assert.equal((html.match(/<tr>/g) || []).length, 3);
});
test('a group can bring its own columns and actions; text under the groups follows them', () => {
  const html = recordListHtml({ ...base(), filter: 'all', groups: [
    { key: 'history', heading: 'Case history', rows: [rows[0]], columns: [{ head: 'Environment', cell: r => r.name }, { head: 'Closed', cell: () => 'Dec 1' }], actions: null }
  ], more: '<p class="acct-card-note">50 shown</p>' });
  assert.match(html, /<th>Environment<\/th><th>Closed<\/th><\/tr>/); assert.doesNotMatch(html, /ev-actions-cell/);
  assert.ok(html.indexOf('50 shown') > html.indexOf('Case history'));
});
test('a loading line stands in for the whole list', () => {
  assert.equal(recordListHtml({ ...base(), loading: 'Loading <cases>…' }), '<p class="acct-loading">Loading &lt;cases&gt;…</p>');
});
test('the List or Cards choice is remembered per list and stays usable without storage', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(listView('agent-cases'), 'list');
  rememberListView('agent-cases', 'cards'); assert.equal(listView('agent-cases'), 'cards'); assert.equal(listView('roster'), 'list');
  rememberListView('agent-cases', 'grid'); assert.equal(listView('agent-cases'), 'cards', 'only list and cards are kept');
  globalThis.localStorage = { getItem() { throw new Error('Unavailable'); }, setItem() { throw new Error('Unavailable'); } };
  assert.equal(listView('agent-cases'), 'list'); rememberListView('agent-cases', 'cards');
});
test('on a screen too narrow for a table a list opens as Cards until the person chooses; their choice of List is kept there too', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  globalThis.matchMedia = query => ({ matches: /max-width: 640px/.test(query) });
  try {
    assert.equal(listView('agent-active'), 'cards'); assert.equal(labelView(), 'cards');
    rememberListView('agent-active', 'list'); rememberLabelView('list');
    assert.equal(listView('agent-active'), 'list'); assert.equal(labelView(), 'list');
  } finally { delete globalThis.matchMedia; }
  store.clear(); assert.equal(listView('agent-active'), 'list'); assert.equal(labelView(), 'list');
});
