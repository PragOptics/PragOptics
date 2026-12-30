// ROWS FROM SOMEWHERE ELSE (PO-0213, 2026-12-26): a spreadsheet or a JSON file becomes rows of a table in the environment; a row that is there stays, the
// same file twice brings nothing twice, and what the service refuses is said in its words.  node --test tests/rows-in.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readRows, withKeys, tableWord, sameTable, bringRows, rowsInHtml, renameTable, nameHtml, deleteTable, dropHtml } from '../src/account/rowsIn.js';

test('a spreadsheet: its first row names the columns, quotes and line breaks inside a cell stay, numbers and yes or no are what they are, a leading zero stays a word', () => {
  const r = readRows('\uFEFFid,Name,Points,Zip,Active,Note\r\n1,"Buyer, Ann",1500,07302,true,"two\nlines, and ""quotes"""\r\n2,Bob,,77573,false,\r\n\r\n', 'members.csv');
  assert.deepEqual(r.columns, ['id', 'Name', 'Points', 'Zip', 'Active', 'Note']); assert.deepEqual(r.rows[0], { id: 1, Name: 'Buyer, Ann', Points: 1500, Zip: '07302', Active: true, Note: 'two\nlines, and "quotes"' }); assert.deepEqual(r.rows[1], { id: 2, Name: 'Bob', Zip: 77573, Active: false }); assert.equal(r.key, 'id');
});
test('a JSON file: a list, a list under a name, or rows with their own key and value; a file that is neither is said', () => {
  assert.deepEqual(readRows('[{"sku":"A","n":{"x":1}}]', 'x.json').rows, [{ sku: 'A', n: { x: 1 } }]); assert.equal(readRows('{"orders":[{"a":1},{"a":2}]}', 'x.json').rows.length, 2);
  const own = readRows('[{"key":"r1","value":{"status":"approved","fields":{"name":"Ann"}}}]', 'x.json'); assert.equal(own.own, true); assert.deepEqual(withKeys(own.rows, own), [{ key: 'r1', value: { status: 'approved', fields: { name: 'Ann' } } }]);
  assert.throws(() => readRows('{"a":1}', 'x.json'), /list of rows/); assert.throws(() => readRows('[1,2]', 'x.json'), /list of rows/); assert.throws(() => readRows('', 'x.csv'), /empty/); assert.throws(() => readRows('[{"a":', 'x.json'), /not complete/); assert.throws(() => readRows('only one line', 'x.csv'), /no rows/);
});
test('no column tells the rows apart: the whole row does; another file never meets the first one\'s keys, and the same file twice brings nothing twice', () => {
  const keys = rows => withKeys(rows, { key: '' }).map(r => r.key), a = keys([{ x: 1 }, { x: 2 }, { x: 1 }]), b = keys([{ x: 3 }, { x: 2 }]);
  assert.equal(new Set(a).size, 3); assert.equal(a[2], a[0] + '-2'); assert.equal(b[1], a[1]); assert.ok(!a.includes(b[0])); assert.deepEqual(keys([{ x: 1 }, { x: 2 }, { x: 1 }]), a); const many = keys(Array.from({ length: 20000 }, (_, i) => ({ i }))); assert.equal(new Set(many).size, 20000); assert.ok(many.every(k => !/-2$/.test(k)));
});
test('the service asks to wait: the same row is tried again after the wait it names, and only then it stops with its words', async () => {
  let n = 0; const waits = [], busy = () => Object.assign(new Error('x'), { status: 503, data: { error: 'The storage is busy.', retryAfter: 3 } }), wait = async ms => { waits.push(ms); };
  const ok = await bringRows([{ key: 'a', value: 1 }], { put: async () => { if (n++ < 2) throw busy(); }, wait }); assert.deepEqual([ok.written, ok.stopped, waits], [1, '', [3000, 3000]]);
  const no = await bringRows([{ key: 'a', value: 1 }, { key: 'b', value: 1 }], { put: async () => { throw busy(); }, wait, at: 1 }); assert.deepEqual([no.written, no.stopped], [0, 'The storage is busy.']);
});
test('each row gets a key the service takes: from the column chosen, else the whole row; two of the same are told, never one lost in silence', () => {
  const k = withKeys([{ id: 'ORD 1/a' }, { id: '#7' }, {}, { id: 'ORD 1/a' }], { key: 'id' }); assert.deepEqual([k[0].key, k[1].key, k[3].key], ['ORD-1-a', '7', 'ORD-1-a-2']); assert.match(k[2].key, /^row-[a-z0-9]{10,40}$/); assert.ok(withKeys([{ id: 'x'.repeat(400) }], { key: 'id' })[0].key.length <= 200);
  assert.deepEqual([tableWord(' My Orders 2026! '), tableWord('reviews'), tableWord('9lives'), tableWord('_hidden'), tableWord('')], ['my-orders-2026', 'reviews', 't-9lives', 'hidden', '']);
  // the platform writes every name the same way; a table that is here already in other capitals (three of Picante's, 2026-12-29) is that one, never a second beside it
  assert.deepEqual([tableWord('PicantePequinSalsaCoOrderLogMaster'), tableWord('Shipping & Delivery Log')], ['picantepequinsalsacoorderlogmaster', 'shipping-delivery-log']); assert.equal(sameTable(tableWord('PicantePequinSalsaCoOrderLogMaster'), [{ table: 'PicantePequinSalsaCoOrderLogMaster' }]), 'PicantePequinSalsaCoOrderLogMaster');
  assert.deepEqual([sameTable('Reviews', [{ table: 'reviews' }]), sameTable('Orders', [{ table: 'reviews' }]), sameTable('Orders', null)], ['reviews', 'Orders', 'Orders']);
});
test('the rows go in a few at a time; one already there stays; a row that is refused is named and the others go on; a refusal that would meet them all stops at once', async () => {
  const there = new Set(['a']), put = [], steps = []; const out = await bringRows(['a', 'b', 'c', 'd', 'e'].map(key => ({ key, value: { key } })), { known: there, put: async r => { put.push(r.key); if (r.key === 'c') throw Object.assign(new Error('Too large.'), { status: 413, data: { error: 'A row holds at most 1 MB.' } }); }, step: n => steps.push(n) });
  assert.deepEqual([out.written, out.there, out.failed], [3, 1, [{ key: 'c', why: 'A row holds at most 1 MB.' }]]); assert.ok(!put.includes('a')); assert.equal(steps.at(-1), 5);
  let n = 0; const stop = await bringRows(Array.from({ length: 50 }, (_, i) => ({ key: 'k' + i, value: {} })), { known: new Set(), put: async () => { n++; throw Object.assign(new Error('x'), { status: 409, data: { code: 'FORM_FED', error: 'A form fills this table.' } }); } }); assert.equal(stop.stopped, 'A form fills this table.'); assert.ok(n <= 4, 'not fifty times the same answer');
});
test('the file field is the site\'s own button, a keyboard reaches it, and it says which file is chosen', () => {
  const none = rowsInHtml({ open: true, tables: [] }), some = rowsInHtml({ open: true, tables: [], table: 'x', name: 'old orders.csv', rows: [{ a: 1 }], columns: ['a'], key: '' });
  assert.match(none, /<label class="btn btn-sm btn-lead btn-primary ev-rowsin-pick">[\s\S]*Choose a file[\s\S]*type="file"/); assert.doesNotMatch(none, /type="file"[^>]*hidden/); assert.match(some, /old orders\.csv/); assert.match(rowsInHtml({ open: true, tables: [], name: 'a.json', own: true, rows: [{ key: 'k', value: 1 }], columns: ['key'], key: 'key' }), /holds 1 row, with its own key\./); assert.match(some, /Choose another file/); assert.match(some, /btn-primary[^>]*data-env-action="rows-in-go"/); assert.doesNotMatch(some, /btn-primary ev-rowsin-pick/);
});
test('a file chosen in one environment never goes into another: moving away puts it down, at the look and at the press', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8'); assert.match(src, /if \(ev\.rowsIn && ev\.rowsIn\.place !== rowsPlace\(\)\) ev\.rowsIn = null;/); assert.match(src, /if \(s\.place !== rowsPlace\(\)\) \{ ev\.rowsIn = null; return paintData\(\); \}/); assert.match(src, /You moved to another environment\. Nothing more was written\./);
});
test('the panel says what it will do before it does it, and nothing of a file is written into the page as markup', () => {
  const h = rowsInHtml({ open: true, table: 'reviews', tables: ['reviews', 'submissions'], name: '<img src=x>.csv', rows: [{ id: 1, '<b>x</b>': 2 }], columns: ['id', '<b>x</b>'], key: 'id' }); assert.match(h, /Bring 1 row in/); assert.match(h, /stays as it is/); assert.doesNotMatch(h, /<img|<b>x/); assert.match(h, /<option value="id" selected/); assert.match(rowsInHtml({ open: true, tables: [] }), /type="file"/); assert.equal(rowsInHtml({ open: false }), '');
  assert.match(rowsInHtml({ open: true, tables: [], busy: true, done: 12, total: 40 }), /12 of 40/); assert.match(rowsInHtml({ open: true, table: 'reviews', tables: [], out: { written: 16, there: 0, failed: [] } }), /16 rows came into reviews\./);
  assert.match(rowsInHtml({ open: true, table: 'reviews', tables: [], out: { written: 0, there: 16, failed: [] } }), /Nothing new: the 16 rows of this file are in reviews already and stay as they are\./); assert.match(rowsInHtml({ open: true, table: 'reviews', tables: [], out: { written: 2, there: 1, failed: [] } }), /2 rows came into reviews\. 1 row was there already and stays as it is\./);
  assert.match(rowsInHtml({ open: true, table: 'r', tables: [], rows: [{ a: 1 }], columns: ['a'], key: '' }), /What tells rows apart[\s\S]*The whole row/);
});
test('another name for a table: the service is asked until every row has gone over, the count is said, and a page that moved on asks no more', async () => {
  const parts = [{ moved: 50, done: false }, { moved: 50, done: false }, { moved: 4, done: true, table: 'log' }], steps = []; assert.deepEqual(await renameTable({ ask: async () => parts.shift(), step: k => steps.push(k) }), { table: 'log', moved: 104 }); assert.deepEqual(steps, [50, 100, 104]);
  let n = 0; assert.equal(await renameTable({ ask: async () => (++n === 2 ? null : { moved: 1, done: false }) }), null); assert.equal(n, 2);
  n = 0; await assert.rejects(renameTable({ ask: async () => { n++; return { moved: 0, done: false }; } }), /not going over/); assert.ok(n < 10); await assert.rejects(renameTable({ ask: async () => { throw new Error('refused'); } }), /refused/);
});
test('the line that renames: what goes along is said before the press, a refusal is said in its own words, one that stopped halfway is finished and not begun again, and no name is markup', () => {
  const h = nameHtml({ to: 'log' }, 'Log'); assert.match(h, /value="log"/); assert.match(h, /aria-label="New name for Log"/); assert.match(h, /<span>Rename<\/span>/); assert.match(h, /Cancel/); assert.match(h, /who can see and change them, stay as they are/);
  assert.match(nameHtml({ to: 'log', busy: true, moved: 0 }, 'Log'), /disabled[\s\S]*Moving the rows…/); assert.match(nameHtml({ to: 'log', busy: true, moved: 1200 }, 'Log'), /1,200 rows moved so far/); assert.match(nameHtml({ to: 'log', error: 'There is a table called log already.' }, 'Log'), /role="alert">There is a table called log already\./);
  const half = nameHtml(null, 'Log', 'log'); assert.match(half, /Finish renaming/); assert.match(half, /on its way to the name log/); assert.doesNotMatch(half, /Cancel/); assert.match(half, /<input[^>]*disabled/); assert.doesNotMatch(nameHtml({ to: '"><img src=x>', error: '<b>' }, '<i>'), /<img|<b>|<i>/);
});
test('the name is written the platform\'s way as it is typed, and the list says which table is on its way', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8'), { tableLine } = await import('../src/account/dataPolicy.js');
  assert.match(src, /ev\.data\.naming\.to = t\.value = tableWord\(t\.value\)/);
  const policy = { read: 'viewer', write: 'member', formFed: false, studioWrite: true }; assert.match(tableLine({ table: 'Log', policy, renamingTo: 'log' }), /^on its way to the name log · Seen by/); assert.doesNotMatch(tableLine({ table: 'Log', policy }), /on its way/);
});

// A TABLE GOES (2026-12-29, Cameron: "then the old tables dont have to exist"): there was a button for a row and none for a table.
test('a table is deleted in parts until the platform says it is gone; one that does not move is said, and a page left meanwhile hears nothing', async () => {
  const parts = [{ deleted: 100, done: false }, { deleted: 0, done: false }, { deleted: 4, done: true, table: 'log' }], steps = []; assert.deepEqual(await deleteTable({ ask: async () => parts.shift(), step: k => steps.push(k) }), { table: 'log', deleted: 104 }); assert.deepEqual(steps, [100, 100, 104]);
  assert.equal(await deleteTable({ ask: async () => null }), null); let n = 0; await assert.rejects(deleteTable({ ask: async () => { n++; return { deleted: 0, done: false }; } }), /not going/); assert.ok(n < 10);
});
test('the question names the table, says that it is every row on both lanes and for good, and offers to keep it', () => {
  const h = dropHtml({}, 'old-log'); assert.match(h, /Delete <b>old-log<\/b> with every row in it, on Live and Sandbox\? It cannot be brought back/); assert.match(h, /data-env-action="data-drop-go"/); assert.match(h, /Delete the table/); assert.match(h, /data-env-action="data-drop-close"[^>]*>Keep it/);
  const busy = dropHtml({ busy: true, gone: 1200 }, 'old-log'); assert.match(busy, /disabled[\s\S]*Keep it/); assert.match(busy, /1,200 rows deleted so far/); assert.match(dropHtml({ error: 'Reviews keeps its rows in this table.' }, 'x'), /role="alert">Reviews keeps/); assert.doesNotMatch(dropHtml({ error: '<img src=x>' }, '<img src=y>'), /<img/);
  const half = dropHtml(null, 'old-log', true); assert.match(half, /Finish deleting/); assert.doesNotMatch(half, /Keep it/);
});
test('the page: the button stands beside the pencil for whoever may rename, the press sends the table\u2019s own name, and the list says what went', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), at = src.indexOf('async function dropTable()'), body = src.slice(at, src.indexOf('\n}\n', at) + 2), { default: vm } = await import('node:vm');
  const sent = [], ev = { data: { table: 'old-log', dropping: {} }, tables: [{ table: 'old-log' }] }; let scope = true, reads = 0, answers = [{ deleted: 100, done: false }, { deleted: 4, done: true, table: 'old-log' }], may = true;
  const drop = vm.runInNewContext(body + '; dropTable', { ev, currentTable: () => ev.tables.find(t => t.table === ev.data.table) || null, mayRename: () => may, captureResourceRead: () => () => scope, paintData() {}, deleteTable, D: { apiFetch: async (u, o) => { sent.push([u, o.method, o.body]); const a = answers.shift(); if (a instanceof Error) throw a; return a; }, friendlyError: (e, w) => w }, url: u => u, tableUrl: t => '/data/' + t, body: o => JSON.stringify(o), noTable: () => ({ table: '', said: null }), readTables: async () => { reads++; ev.tables = ev.tables.filter(t => answers.length); }, countWord: (n, a, b) => n + ' ' + (n === 1 ? a : b) });
  await drop(); assert.deepEqual(sent, [['/data/old-log', 'DELETE', '{"confirm":"old-log"}'], ['/data/old-log', 'DELETE', '{"confirm":"old-log"}']]); assert.equal(ev.data.table, ''); assert.equal(ev.data.said.text, 'old-log is deleted, with all 104 rows.'); assert.equal(reads, 1);
  sent.length = 0; ev.data = { table: 'kept', dropping: {} }; ev.tables = [{ table: 'kept' }]; answers = [Object.assign(new Error('x'), { status: 409, data: { error: 'Reviews keeps its rows in this table.' } })]; await drop(); assert.equal(ev.data.table, 'kept'); assert.equal(ev.data.dropping.error, 'Reviews keeps its rows in this table.'); assert.equal(ev.data.dropping.busy, false);
  may = false; sent.length = 0; answers = [{ deleted: 1, done: true, table: 'kept' }]; await drop(); assert.equal(sent.length, 0); may = true; ev.data.dropping = null; await drop(); assert.equal(sent.length, 0, 'without the question nothing is sent');
  assert.match(src, /mayRename\(\) && !going && !leaving \? iconBtn\('data-drop', 'trash', o\.dropping \? 'Keep this table' : 'Delete this table'/, 'it stays under the mouse while the question stands'); assert.match(src, /replace\(o\.dropping \? \/ data-tip=/, 'and its tip does not lie over the question'); assert.match(src, /a === 'data-drop-go'\) void dropTable\(\)/);
});
