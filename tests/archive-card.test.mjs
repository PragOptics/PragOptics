import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ARCHIVE_PARTS, archivedWords } from '../src/account/archiveParts.js';

// THE ARCHIVE CARD (2026-12-30, PO-0255): a shop's orders and customers go along, and the card says what went, what was left out, and where people's data may go.
test('the card offers the store beside the rest, and every part it offers is one the server knows', () => {
  assert.deepEqual(ARCHIVE_PARTS.map(p => p[0]), ['projects', 'stores', 'tables', 'files', 'modules', 'connections']); assert.ok(ARCHIVE_PARTS.every(p => p.length === 4 && p.every(x => typeof x === 'string' && x)));
  const icons = fs.readFileSync(new URL('../src/account/cards.js', import.meta.url), 'utf8'); for (const [, icon] of ARCHIVE_PARTS) assert.match(icons, new RegExp('\\b' + icon + ':'), icon + ' is an icon of the platform');
});
test('one run in words: the store with its records, and the files that did not fit, which nobody would look for', () => {
  assert.equal(archivedWords({ projects: 4, stores: 1, storeRows: 390, tables: 1, rows: 16, files: 155, filesSkipped: 2 }), '4 projects, 1 store with 390 records, 16 table rows, 155 files; 2 files were left out, over 5 MB or past 60 MB in all');
  assert.equal(archivedWords({ projects: 1, rows: 1, files: 1, filesSkipped: 1 }), '1 project, 1 table row, 1 file; 1 file was left out, over 5 MB or past 60 MB in all'); assert.equal(archivedWords({ stores: 2, storeRows: 12345 }), '0 projects, 2 stores with 12,345 records, 0 table rows, 0 files'); assert.equal(archivedWords(null), '0 projects, 0 table rows, 0 files');
});
test('the card uses these words in both places and says that people\'s data go to a private repository only', () => {
  const s = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8'); assert.equal(s.split('archivedWords(').length - 1, 2); assert.match(s, /goes to a private repository only/); assert.doesNotMatch(s, /^const ARCHIVE_PARTS/m);
});
