import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// EVERY TABLE SCROLLS SIDEWAYS; NONE IS CRAMMED INTO ITS FRAME (Cameron, 2026-12-22: "every single row there with wrapped
// text. this is a problem across all tables in the front end ... its all in the breakpoints you have, because you are
// not making it a scrollable table. you are trying to ... cram evertying into a space it will never fit").
// Measured that morning in the local run at the width he works at (a 987px window, a 710px panel): the Users, Tenants,
// Domains and AI desk tables were not drawn at all (each list had been swapped for cards by its own measuring), every
// row of the Builds queue was wrapped, and values were cut at 195px to 256px so tables fitted. What made that:
// adm-table--wrap (cells wrap), a rule that stacked every such table in a panel of 640px or less, fitLists and
// fitConnections (a table wider than its frame drawn as cards), and narrow fixed widths on cells.
// These tests hold the rule in the files; the measuring of every drawn table at five widths is the local run's.

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const SHEETS = ['css/views/admin.css', 'css/views/account.css', 'css/views/team.css', 'css/views/environment.css'];
const noComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
// the innermost rules of the panel's stylesheets: [{ sheet, selector, body }]
const RULES = SHEETS.flatMap(sheet => [...noComments(read(sheet)).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ sheet, selector: m[1].trim().replace(/\s+/g, ' '), body: m[2].trim().replace(/\s+/g, ' ') })));
const rulesFor = re => RULES.filter(r => re.test(r.selector));
const says = (r, prop, value) => new RegExp(`(^|;)\\s*${prop}\\s*:\\s*${value}`).test(r.body);
// the selectors of one rule: split at the commas that are not inside :is(...) or :not(...)
const each = selector => selector.split(/,(?![^()]*\))/).map(s => s.trim());

test('the base table: a cell is one line, the table has no squeezed minimum, and its frame scrolls sideways', () => {
  const frame = RULES.find(r => r.selector === '.adm-table-scroll' && says(r, 'overflow-x', 'auto'));
  assert.ok(frame, 'the frame scrolls sideways');
  assert.ok(says(frame, 'container', 'tframe / inline-size'), 'the frame is the measure for a row line and for the pinned actions');
  assert.ok(RULES.some(r => r.selector === '.adm-table tbody td' && says(r, 'white-space', 'nowrap')), 'a cell is one line');
  assert.ok(RULES.some(r => r.selector === '.adm-table thead th' && says(r, 'white-space', 'nowrap')), 'a heading is one line');
  assert.ok(RULES.some(r => r.selector === '.adm-table tbody td[colspan]' && says(r, 'white-space', 'normal')), 'a line across the table is a sentence');
  assert.ok(RULES.some(r => /\.adm-table \.adm-rowline/.test(r.selector) && says(r, 'position', 'sticky') && /width:\s*calc\(100cqi/.test(r.body)), 'a row line is as wide as the frame and pinned in view');
});

test('no rule lets the cells of a table wrap', () => {
  // a rule that names a table, its rows or its cells and sets white-space to normal: only a line across the table
  // (colspan, a row line), a table the person chose to see as cards, or a card of the list may
  const allowed = /\[colspan\]|adm-rowline|ev-subrow|ev-row-note|adm-table--cards|ev-label-cards|ev-label-card\b/;
  const wraps = rulesFor(/\.adm-table|\.ev-label-table|\.ev-table\b|\.nt-table|\.ev-budget|\.ev-rows/)
    .filter(r => says(r, 'white-space', '(normal|pre-wrap|pre-line)') && !each(r.selector).every(s => allowed.test(s)));
  assert.deepEqual(wraps.map(r => `${r.sheet}: ${r.selector}`), []);
  assert.equal(RULES.some(r => /adm-table--wrap tbody td$/.test(r.selector) && says(r, 'white-space', 'normal')), false, 'adm-table--wrap wraps nothing');
});

test('no rule turns a table into stacked blocks or cards by width, hides a column, or fixes a squeezed layout', () => {
  const tableParts = /(\.adm-table(--wrap)?|\.ev-label-table|\.ev-table|\.nt-table)\b[^,]*\b(thead|tbody|tr|td|th)\b|\.adm-table--wrap\s*$|\.adm-table--wrap\s*,/;
  const byChoice = /adm-table--cards/;   // the Data rows' own Table or Cards control (2026-11-02, "i want both")
  const restyled = RULES.filter(r => tableParts.test(r.selector) && !each(r.selector).every(s => byChoice.test(s)) && says(r, 'display', '(block|grid|flex|none|contents)'));
  assert.deepEqual(restyled.map(r => `${r.sheet}: ${r.selector} { ${r.body.slice(0, 60)} }`), []);
  const text = SHEETS.map(s => noComments(read(s))).join('\n');
  assert.equal(/is-stacked/.test(text), false, 'no stacked state');
  assert.equal(/\.adm-table-scroll:has\(> \.adm-table--wrap\)/.test(text), false, 'no table gives up its scroll');
});

test('the actions column stays in view in every table of the panel, and scrolls with the rest only in a narrow frame', () => {
  const pin = RULES.find(r => /#accountView \.adm-table th\.ev-actions-head/.test(r.selector) && /#accountView \.adm-table td\.ev-actions-cell/.test(r.selector) && says(r, 'position', 'sticky'));
  assert.ok(pin && says(pin, 'right', '0'), 'pinned to the right edge of the frame');
  // 2026-12-24: the column stands on the table's own solid ground, under the heading's and the hover's tints: it is its row
  const head = RULES.find(r => r.selector === '#accountView .adm-table th.ev-actions-head'), hover = RULES.find(r => r.selector === '#accountView .adm-table tbody tr:hover td.ev-actions-cell');
  const tintOf = r => /--ev-pin-tint:\s*([^;]+);/.exec(r.body)[1].trim(), fillOf = selector => RULES.filter(r => r.selector === selector).map(r => /(?:^|;)\s*background:\s*([^;]+);/.exec(r.body)?.[1].trim()).find(Boolean);
  assert.equal(tintOf(pin), 'transparent'); assert.equal(tintOf(head), fillOf('.adm-table thead th')); assert.equal(tintOf(hover), fillOf('.adm-table tbody tr:hover td'));
  assert.match(pin.body, /background: linear-gradient\(var\(--ev-pin-tint\), var\(--ev-pin-tint\)\), linear-gradient\(var\(--ev-pin-veil\), var\(--ev-pin-veil\)\), var\(--card-ground\);/); assert.match(pin.body, /--ev-pin-veil: var\(--page-veil\);/); assert.equal(fillOf('.adm-table-scroll'), 'var(--card-ground)', 'one ground for the table and the column over it');
  const tokens = noComments(read('css/tokens.css')); assert.deepEqual([...tokens.matchAll(/--card-ground:\s*([^;]+);/g)].map(m => /^#[0-9a-f]{6}$/.test(m[1])), [true, true], 'solid in the dark and in the light');
  // the page's veil lies over the rows and under the column: the same veil on both, and none in the light, where the layer is not drawn
  const veils = [...tokens.matchAll(/--page-veil:\s*([^;]+);/g)].map(m => m[1]); assert.equal(veils.length, 2); assert.equal(veils[1], 'transparent');
  assert.match(noComments(read('css/effects/starfield.css')), /\.global-darken\{[^}]*background:var\(--page-veil\);/); assert.match(read('css/theme-light.css'), /\.global-darken\{ display: none; \}/);
  assert.deepEqual(RULES.filter(r => /thead th\b|ev-actions-(head|cell)/.test(r.selector) && /(^|;)\s*opacity/.test(r.body)).map(r => r.selector), [], 'a see-through heading let the headings under it show');
  // a table that scrolls shows the column's edge
  assert.match(pin.body, /box-shadow:[^;]+var\(--ev-pin-edge, transparent\)/);
  const admin = noComments(read('css/views/admin.css'));
  const scrolls = /@keyframes admTableScrolls \{ from, to \{([^}]+)\}/.exec(admin)[1];
  assert.equal(scrolls.trim(), '--ev-pin-edge: var(--ink);');
  assert.match(admin, /@supports \(animation-timeline: scroll\(\)\) \{\s*\.adm-table-scroll \{ animation: admTableScrolls linear both; animation-timeline: scroll\(self inline\); \}/);
  assert.match(admin, /@supports not \(animation-timeline: scroll\(\)\) \{\s*\.adm-table-scroll \{ --ev-pin-edge: var\(--ink\); \}/, 'a browser that cannot tell shows it always');
  // the only exceptions: a frame of 36rem for a table written by hand, of 30rem for the panel's one list, whose column holds icons alone
  const still = [...admin.matchAll(/@container tframe \(max-width: (\d+)rem\)\s*\{\s*([^{}]+?)\s*\{ position: static;([^}]*)\}/g)].map(m => [m[1], m[2], m[3]]);
  assert.deepEqual(still.map(s => s.slice(0, 2)), [
    ['36', '#accountView .adm-table:not(.ev-label-table) th.ev-actions-head, #accountView .adm-table:not(.ev-label-table) td.ev-actions-cell'],
    ['30', '#accountView .adm-table th.ev-actions-head, #accountView .adm-table td.ev-actions-cell']]);
  for (const s of still) assert.equal(s[2].trim(), '--ev-pin-edge: transparent; --ev-pin-veil: transparent;', 'not pinned, it is under the page’s veil like the rest of its row: a veil of its own darkened it twice');
  assert.equal((admin.match(/ev-actions-cell \{ position: static;/g) || []).length, 2);
});

// 2026-12-24: "a code is one line in a table" also held on a row's own line, so a supplier's link ran past its box and its Copy
// button stood outside the frame.
test('a code is one line in a cell and wraps on a line across the table', () => {
  const cell = RULES.find(r => r.selector === '.adm-table:not(.adm-table--cards) .ev-code'), line = RULES.find(r => r.selector === '.adm-table:not(.adm-table--cards) tbody td[colspan] .ev-code');
  assert.ok(cell && says(cell, 'white-space', 'nowrap')); assert.ok(line && says(line, 'white-space', 'normal') && says(line, 'max-width', '100%') && says(line, 'min-width', '0'));
  assert.ok(RULES.indexOf(line) > RULES.indexOf(cell));
});

test('a value is cut only past the table\'s cap, never to a narrow fixed width', () => {
  assert.ok(RULES.some(r => r.selector === '.adm-table' && /--cell-cap:\s*26rem/.test(r.body) && /--value-cap:\s*40rem/.test(r.body)), 'a sentence up to 26rem, a single value up to 40rem');
  for (const sel of [/\.ev-label-table \.ev-label-sub$/, /td\.ev-label-fill/, /td\.ev-label-clip/, /\.adm-table td\.cell-ellip/]) {
    const hit = RULES.filter(r => sel.test(r.selector) && /max-width/.test(r.body) && !/\.adm-orders-list/.test(r.selector));   // the ledger's columns are fixed: below
    assert.ok(hit.length, `a cap for ${sel}`);
    for (const r of hit) assert.match(r.body, /max-width:\s*var\(--(cell|value)-cap/, `${r.sheet}: ${r.selector}`);
  }
  // a code is one line in a table (the code chip's own rule breaks it anywhere, which let a column shrink to three letters)
  assert.ok(RULES.some(r => r.selector === '.adm-table:not(.adm-table--cards) .ev-code' && says(r, 'white-space', 'nowrap') && says(r, 'word-break', 'normal')));
});

test('the shop orders ledger keeps every column at every width and is as wide as its fixed columns need', () => {
  const admin = noComments(read('css/views/admin.css'));
  assert.doesNotMatch(admin, /\.od-cost\s*\{[^}]*display:\s*none/, 'the Fee and Label columns are never hidden');
  const ledger = RULES.find(r => r.selector === '#accountView .adm-orders-list .ev-label-table' && says(r, 'table-layout', 'fixed'));
  assert.ok(ledger, 'fixed columns, so the stages line up');
  const min = Number((/min-width:\s*([\d.]+)rem/.exec(ledger.body) || [])[1]);
  // the widths the rules give the fixed columns (every column but the customer), in rem
  const widths = RULES.filter(r => /#accountView \.adm-orders-list \.ev-label-table th/.test(r.selector) && /width:\s*[\d.]+rem/.test(r.body))
    .reduce((sum, r) => sum + each(r.selector).length * Number(/width:\s*([\d.]+)rem/.exec(r.body)[1]), 0);
  assert.ok(widths > 50, `the fixed columns add up (${widths}rem)`);
  assert.ok(min >= widths + 16, `the ledger's minimum (${min}rem) leaves the customer 16rem beside ${widths}rem of fixed columns`);
});

// ---- the shared list ----
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
globalThis.CSS = { escape: s => String(s) };
globalThis.matchMedia = () => ({ matches: true });   // a phone-width window: it changes nothing now
const list = await import('../src/account/recordList.js');
const controls = await import('../src/account/listControls.js');
const { labelView, rememberLabelView } = await import('../src/account/shippingLabels.js');
const columns = [{ head: 'Name', cell: r => r.name }], groups = [{ rows: [{ name: 'a' }] }];

test('a list is its table until the person presses Cards, at any width', () => {
  assert.equal(list.listView('scroll-a'), 'list', 'nothing chosen: the table, on a phone-width window too');
  assert.match(list.recordListHtml({ name: 'scroll-a', columns, groups }), /<div class="adm-table-scroll ev-label-scroll"><table class="adm-table ev-label-table">/);
  list.rememberListView('scroll-a', 'cards'); assert.equal(list.listView('scroll-a'), 'cards');
  assert.match(list.recordListHtml({ name: 'scroll-a', columns, groups }), /class="ev-label-cards"/);
  list.rememberListView('scroll-a', 'list'); assert.equal(list.listView('scroll-a'), 'list');
  assert.equal(list.viewFor('cards'), 'cards'); assert.equal(list.viewFor('list'), 'list'); assert.equal(list.viewFor(null), 'list');
  assert.equal(labelView(), 'list'); rememberLabelView('cards'); assert.equal(labelView(), 'cards'); rememberLabelView('list'); assert.equal(labelView(), 'list');
});

test('nothing measures a list or the connected accounts table to swap it for cards', () => {
  for (const gone of ['noteTooNarrow', 'clearTooNarrow', 'measureAgain', 'widthNeeded', 'wantsTableAnyway', 'noteViewPressed', 'defaultListView']) assert.equal(gone in list, false, `recordList.js no longer has ${gone}`);
  for (const gone of ['fitLists', 'fitStep', 'FIT_ROOM']) assert.equal(gone in controls, false, `listControls.js no longer has ${gone}`);
  assert.doesNotMatch(list.recordListHtml({ name: 'scroll-b', columns, groups }), /data-view-fit/);
  const code = ['src/account/listControls.js', 'src/account/recordList.js', 'src/account/environment.js'].map(p => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).join('\n');
  assert.doesNotMatch(code, /fitConnections\s*\(|classList\.toggle\('is-stacked'|ResizeObserver|MutationObserver\(lookSoon\)/);
});

test('every table written by hand in the panel sits in a frame that scrolls sideways', () => {
  const files = fs.readdirSync(new URL('../src/account/', import.meta.url)).filter(f => f.endsWith('.js'));
  const bare = [];
  for (const f of files) {
    const src = read('src/account/' + f);
    for (const m of src.matchAll(/<table class="adm-table/g)) {
      const before = src.slice(Math.max(0, m.index - 220), m.index);
      if (!/adm-table-scroll[^"]*">\s*(<[a-z]+[^>]*>\s*)*$/.test(before) && !/adm-table-scroll/.test(before.slice(-120))) bare.push(`${f} at ${src.slice(0, m.index).split('\n').length}`);
    }
  }
  assert.deepEqual(bare, []);
});

// 2026-12-24: a rule for the headings over figures was there and lost to the headings' own "left" by one class: on every list
// with figures the heading stood left and its figures right
test('a heading over a column of figures stands right, with them', () => {
  const weight = sel => [(sel.match(/#[\w-]+/g) || []).length, (sel.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) || []).length, (sel.replace(/[#.:][\w-]+|\[[^\]]*\]/g, '').match(/[a-z][\w-]*/gi) || []).length];
  const heads = RULES.flatMap(r => r.selector.split(',').map(sel => ({ sel: sel.trim(), align: /(?:^|;)\s*text-align:\s*([a-z]+)/.exec(r.body)?.[1] }))).filter(r => r.align && /\bth\b/.test(r.sel) && !/\.adm-table--cards/.test(r.sel));
  const right = heads.filter(r => /\.adm-num/.test(r.sel)), left = heads.filter(r => !/\.adm-num/.test(r.sel) && /\.adm-table\b/.test(r.sel));
  assert.ok(right.length && right.every(r => r.align === 'right')); assert.ok(left.length);
  const over = (a, b) => (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) > 0;
  for (const l of left) assert.ok(right.some(r => over(weight(r.sel), weight(l.sel))), `${l.sel} outweighs the figures' heading`);
});
