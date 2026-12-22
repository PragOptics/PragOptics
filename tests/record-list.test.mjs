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
// Until 2026-12-22 a phone-width window opened every list as Cards. Cameron that day: "you are not making it a scrollable
// table". A list is its table at every width, scrolling sideways, until the person presses Cards.
test('on a narrow screen a list opens as its table too; Cards is only the person\'s own choice', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  globalThis.matchMedia = query => ({ matches: /max-width: 640px/.test(query) });
  try {
    assert.equal(listView('agent-active'), 'list'); assert.equal(labelView(), 'list');
    rememberListView('agent-active', 'cards'); rememberLabelView('cards');
    assert.equal(listView('agent-active'), 'cards'); assert.equal(labelView(), 'cards');
    rememberListView('agent-active', 'list'); rememberLabelView('list');
    assert.equal(listView('agent-active'), 'list'); assert.equal(labelView(), 'list');
  } finally { delete globalThis.matchMedia; }
  store.clear(); assert.equal(listView('agent-active'), 'list'); assert.equal(labelView(), 'list');
});

// A NAMED LIST RUNS ITS OWN CONTROLS (2026-12-07, the pass that brings every table in the panel onto this list): a desk
// names its list and the list's filter and List or Cards carry data-list-action, answered once for the whole panel by
// listControls.js, so a desk writes its columns and nothing else.
test('a named list carries its own filter and view controls and reads its own remembered choices', async () => {
  const { recordListHtml: draw, rememberListFilter, listFilter } = await import('../src/account/recordList.js');
  const rows = [{ id: 'a', state: 'open' }, { id: 'b', state: 'done' }];
  const make = () => draw({ name: 'test-named', noun: 'things', filters: [{ value: 'open', text: 'Open', count: 1 }, { value: 'done', text: 'Done', count: 1 }],
    columns: [{ head: 'Id', cell: r => r.id }], groups: [{ key: 'g', heading: 'Things', rows: rows.filter(r => r.state === listFilter('test-named', 'open')) }], title: r => r.id });
  let html = make();
  assert.match(html, /data-list-action="filter" data-list="test-named" data-value="open" aria-pressed="true"/);
  assert.match(html, /data-list-action="filter" data-list="test-named" data-value="done" aria-pressed="false"/);
  assert.match(html, /data-list-action="view" data-list="test-named" data-value="list" aria-pressed="true"/);
  assert.match(html, /data-list-action="view" data-list="test-named" data-value="cards" aria-pressed="false"/);
  assert.ok(html.includes('<td>a</td>') && !html.includes('<td>b</td>'));
  rememberListFilter('test-named', 'done');
  html = make();
  assert.match(html, /data-list-action="filter" data-list="test-named" data-value="done" aria-pressed="true"/);
  assert.ok(html.includes('<td>b</td>') && !html.includes('<td>a</td>'));
  assert.equal(listFilter('never-set', 'open'), 'open', 'a list nobody has filtered answers its first state');
  assert.doesNotMatch(draw({ name: 'x"y', columns: [{ head: 'Id', cell: r => r.id }], groups: [{ key: 'g', rows }] }), /data-list="x"y"/, 'the name is escaped');
});
test('a fact can be for the card only, as a column can be for the table only', async () => {
  const { recordListHtml: draw } = await import('../src/account/recordList.js');
  const rows = [{ name: 'Alpha', email: 'a@example.test' }];
  const columns = [{ head: 'Name', card: false, cell: r => `${r.name} <small>${r.email}</small>` }, { head: 'Email', table: false, cell: r => r.email }];
  const table = draw({ columns, groups: [{ key: 'g', rows }] });
  assert.ok(table.includes('>Name</th>') && !table.includes('>Email</th>') && table.includes('<small>a@example.test</small>'));
  assert.equal((table.match(/<td/g) || []).length, 1);
  const cards = draw({ view: 'cards', viewAction: { la: 'v' }, columns, groups: [{ key: 'g', rows }], title: r => r.name });
  assert.ok(cards.includes('<dt>Email</dt>') && !cards.includes('<dt>Name</dt>'));
});
test('a column that clips carries its whole text for the tooltip, in the table only', async () => {
  const { recordListHtml: draw } = await import('../src/account/recordList.js');
  const rows = [{ email: 'a.very.long.address@a-long-domain.example.test' }];
  const columns = [{ head: 'Email', clip: true, tip: r => r.email, cell: r => r.email }, { head: 'Odd', clip: true, tip: () => 'say "hi" <now>', cell: () => 'x' }];
  const html = draw({ columns, groups: [{ key: 'g', rows }] });
  assert.match(html, /<td class="ev-label-clip" title="a\.very\.long\.address@a-long-domain\.example\.test">/);
  assert.match(html, /title="say &quot;hi&quot; &lt;now&gt;"/);
  const cards = draw({ name: 'clip-cards', view: 'cards', viewAction: { la: 'v' }, columns, groups: [{ key: 'g', rows }], title: r => r.email });
  assert.doesNotMatch(cards, /ev-label-clip/, 'a card has the room: nothing is clipped there');
});
