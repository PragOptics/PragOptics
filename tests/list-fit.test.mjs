import test from 'node:test';
import assert from 'node:assert/strict';

// A LIST ANSWERS TO ITS OWN WIDTH (2026-12-07, Cameron: "you constantly dont consider the future when you make shit, or
// break points"). Measured in the local run at the Browser pane's own width (a 1066px window, the list's frame near
// 740px): the tables on Users, Tenants, Agents, Builds queue, Shop orders, Catalog, the AI desk and Warranty were all
// wider than their frame, by 9 to 205px, with their last columns under the pinned actions. Only a phone-width window
// chose cards. Now a list whose table cannot fit its frame shows its cards and goes back when it can.

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
// the page, as far as the fitting touches it: the lists that are drawn, each with its frames
let roots = [];
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: sel => /ev-labels/.test(sel) ? roots : [] };
globalThis.CSS = { escape: s => String(s) };

const { recordListHtml, listView, rememberListView, noteTooNarrow, clearTooNarrow, widthNeeded, viewFor } = await import('../src/account/recordList.js');
const { fitStep, fitLists, watchList, FIT_ROOM } = await import('../src/account/listControls.js');
const { labelView, rememberLabelView } = await import('../src/account/shippingLabels.js');

test('what one list does about its width: cards when a table is wider than its frame, the table again only with room to spare', () => {
  // the Agents desk as measured: a frame 739px wide inside a list 741px wide, a table that needs 908px
  assert.deepEqual(fitStep({ view: 'list', rootWidth: 741, frames: [{ scrollWidth: 908, clientWidth: 739 }] }), { narrow: 910 });
  assert.equal(fitStep({ view: 'list', rootWidth: 1042, frames: [{ scrollWidth: 1040, clientWidth: 1040 }] }), null, 'a table that fits is left alone');
  assert.equal(fitStep({ view: 'list', rootWidth: 741, frames: [{ scrollWidth: 740, clientWidth: 739 }] }), null, 'a pixel of rounding is not an overflow');
  assert.equal(fitStep({ view: 'list', rootWidth: 0, frames: [{ scrollWidth: 908, clientWidth: 0 }] }), null, 'a list in a closed card cannot be measured');
  assert.deepEqual(fitStep({ view: 'list', rootWidth: 741, frames: [{ scrollWidth: 700, clientWidth: 739 }, { scrollWidth: 960, clientWidth: 739 }] }), { narrow: 962 }, 'the widest group decides');
  assert.equal(fitStep({ view: 'list', rootWidth: 741, tableAnyway: true, frames: [{ scrollWidth: 908, clientWidth: 739 }] }), null, 'the person pressed List: the table scrolls');
  assert.deepEqual(fitStep({ view: 'list', rootWidth: 1042, needed: 910, frames: [{ scrollWidth: 908, clientWidth: 1040 }] }), { fits: true }, 'a table that fits again forgets it was too narrow');
  assert.equal(fitStep({ view: 'cards', rootWidth: 910 + FIT_ROOM - 1, needed: 910 }), null, 'not at the edge: cards and a table make the page different heights');
  assert.deepEqual(fitStep({ view: 'cards', rootWidth: 910 + FIT_ROOM, needed: 910 }), { wide: true });
  assert.equal(fitStep({ view: 'cards', rootWidth: 2000, needed: 0 }), null, 'cards the person chose are not a width question');
});

test('the view a list is drawn in follows its width until the person says otherwise', () => {
  assert.equal(listView('fit-a'), 'list');
  noteTooNarrow('fit-a', 910); assert.equal(widthNeeded('fit-a'), 910);
  assert.equal(listView('fit-a'), 'cards', 'too narrow for its table: cards');
  clearTooNarrow('fit-a'); assert.equal(listView('fit-a'), 'list'); assert.equal(widthNeeded('fit-a'), 0);
  // a List chosen earlier, on a wider screen, still gives way
  rememberListView('fit-a', 'list'); noteTooNarrow('fit-a', 910);
  assert.equal(listView('fit-a'), 'cards');
  // a press on List while it is too narrow asks for the scrolling table, for this page
  rememberListView('fit-a', 'list'); assert.equal(listView('fit-a'), 'list');
  rememberListView('fit-a', 'cards'); assert.equal(listView('fit-a'), 'cards');
  rememberListView('fit-a', 'list'); assert.equal(listView('fit-a'), 'list');
  clearTooNarrow('fit-a'); noteTooNarrow('fit-a', 910);
  assert.equal(listView('fit-a'), 'cards', 'once it has fitted again, the width decides again');
  // cards the person chose stay cards at any width
  rememberListView('fit-a', 'cards'); clearTooNarrow('fit-a'); assert.equal(listView('fit-a'), 'cards');
  // a list that keeps its own stored choice (the Environment's labels) asks the same question
  assert.equal(viewFor('fit-own', null), 'list'); noteTooNarrow('fit-own', 800);
  assert.equal(viewFor('fit-own', null), 'cards'); assert.equal(viewFor('fit-own', 'list'), 'cards'); assert.equal(viewFor('', 'list'), 'list');
  store.clear(); assert.equal(labelView(), 'list');
  noteTooNarrow('ship-labels', 700); assert.equal(labelView(), 'cards');
  rememberLabelView('list'); assert.equal(labelView(), 'list', 'List pressed while narrow: the table');
  clearTooNarrow('ship-labels'); store.clear();
});

test('a named list with a List or Cards control says so on its root; a table-only list and an unnamed list do not', () => {
  const columns = [{ head: 'Name', cell: r => r.name }], groups = [{ key: 'a', rows: [{ name: 'Alpha' }] }];
  const own = recordListHtml({ name: 'fit-b', columns, groups });
  assert.match(own, /^<div class="ev-labels " data-list-view="list" data-list="fit-b" data-view-fit="1" >/);
  const theirs = recordListHtml({ name: 'fit-"c', viewAction: { la: 'x-view' }, view: 'cards', columns, groups });
  assert.match(theirs, /data-list-view="cards" data-list="fit-&quot;c" data-view-fit="1"/, 'a list that runs its own control is found by its name too, and the name is escaped');
  assert.ok(theirs.includes('data-la-action="x-view"') && !theirs.includes('data-list-action'), 'it keeps its own control');
  assert.doesNotMatch(recordListHtml({ viewAction: { la: 'x-view' }, columns, groups }), /data-view-fit|data-list=/);
});

test('the lists on the page are looked at: one too narrow is redrawn as cards once, and as a table again when it has the room', () => {
  const root = { isConnected: true, dataset: { list: 'fit-d', listView: 'list' }, clientWidth: 741, querySelectorAll: () => [{ scrollWidth: 908, clientWidth: 739 }] };
  const unwatched = { isConnected: true, dataset: { list: 'fit-nobody', listView: 'list' }, clientWidth: 741, querySelectorAll: () => [{ scrollWidth: 908, clientWidth: 739 }] };
  roots = [unwatched, root];
  let painted = 0;
  watchList('fit-d', () => { painted++; root.dataset.listView = listView('fit-d'); });
  fitLists();
  assert.equal(painted, 1); assert.equal(root.dataset.listView, 'cards'); assert.equal(widthNeeded('fit-d'), 910);
  assert.equal(widthNeeded('fit-nobody'), 0, 'a list nobody can redraw is left as it is');
  fitLists(); assert.equal(painted, 1, 'nothing changed: no second redraw');
  root.clientWidth = 910 + FIT_ROOM; fitLists();
  assert.equal(painted, 2); assert.equal(root.dataset.listView, 'list'); assert.equal(widthNeeded('fit-d'), 0);
  // a painter that keeps drawing the table whatever the width is not asked again and again
  root.clientWidth = 741; let stubborn = 0;
  watchList('fit-d', () => { stubborn++; });
  fitLists(); fitLists(); fitLists();
  assert.equal(stubborn, 1);
  // a list taken off the page is not measured
  clearTooNarrow('fit-d'); root.isConnected = false; fitLists(); assert.equal(widthNeeded('fit-d'), 0);
  roots = [];
});
