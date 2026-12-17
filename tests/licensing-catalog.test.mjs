// tests/licensing-catalog.test.mjs: the Licenses card on the Licensing tab (src/account/licensingCatalog.js), PO-0142
// (2026-12-17). Cameron: "the sorting and filtering and view of licenses is so vague and there is not cost on the cards
// that display and i have not clicked one to expand it to see if that is even something we added, because it has no
// indications on the front end of this." Every row shows a price (the server's fromMonthly from its price index, or the
// row's own offers once read), every row shows that it opens, the kinds cover the whole Microsoft catalog (and only the
// kinds the catalog holds are offered), and the list sorts by price. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogHtml } from '../src/account/licensingCatalog.js';
import { lc, st } from '../src/account/licensingShared.js';

const esc = (x) => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
st.D = { escapeHtml: esc, friendlyError: (_e, s) => s };

const ITEMS = [
  { id: 'p-exo', name: 'Exchange Online (Plan 1)', segment: 'commercial', fromMonthly: 4 },
  { id: 'p-bp', name: 'Microsoft 365 Business Premium', segment: 'commercial', fromMonthly: 22 },
  { id: 'p-o3', name: 'Office 365 E3 (no Teams)', segment: 'commercial', fromMonthly: null },
  { id: 'p-d365', name: 'Dynamics 365 Sales Enterprise', segment: 'commercial', fromMonthly: 105 },
  { id: 'p-pbi', name: 'Power BI Pro', segment: 'commercial', fromMonthly: 14 },
  { id: 'p-w11', name: 'Windows 11 Enterprise E3', segment: 'commercial' },
  { id: 'p-prj', name: 'Project Plan 3', segment: 'commercial', fromMonthly: 30 },
  { id: 'p-sql', name: 'SQL Server 2022 Standard', segment: 'commercial' }
];
function view(over = {}) {
  lc.view = { eligible: true, catalog: ITEMS, permissions: { isOwner: true, canBuy: true }, account: null, microsoft: {}, ...over };
  lc.prices = {}; lc.requires = {}; lc.add = null;
  lc.cat = { q: '', kind: 'all', aud: 'business', sort: 'az', shown: 50, open: '', ...(over.cat || {}) };
}
const rows = (html) => [...html.matchAll(/<div class="lic-item[^"]*">([\s\S]*?)<\/button>/g)].map(m => m[1]);
const names = (html) => [...html.matchAll(/<span class="lic-item-name">([^<]*)<\/span>/g)].map(m => m[1]);
const rowOf = (html, name) => rows(html).find(r => r.includes(`>${name}<`)) || '';

test('every row shows a price: the server\'s lowest a month, the row\'s own offers once read, else that opening shows it', () => {
  view();
  let html = catalogHtml();
  assert.match(rowOf(html, 'Exchange Online (Plan 1)'), /from \$4\.00 a month/);
  assert.match(rowOf(html, 'Dynamics 365 Sales Enterprise'), /from \$105\.00 a month/);
  assert.match(rowOf(html, 'Office 365 E3 (no Teams)'), /Open to see the price/, 'none kept yet: the row says where the price is');
  lc.prices['p-exo'] = [{ billingTerm: 'Annual', commitmentMonths: 12, list: 36, available: true }];
  html = catalogHtml();
  assert.match(rowOf(html, 'Exchange Online (Plan 1)'), /from \$3\.00 a month/, 'the offers this environment read win');
});

test('every row shows that it opens: a Details sign with a chevron, Hide details once open', () => {
  view();
  let html = catalogHtml();
  for (const r of rows(html)) { assert.match(r, /<span class="lic-item-cue">Details<svg class="ev-ico"/); assert.match(r, /<polyline points="6 9 12 15 18 9"\/>/); }
  view({ cat: { open: 'p-bp' } });
  html = catalogHtml();
  assert.match(rowOf(html, 'Microsoft 365 Business Premium'), /<span class="lic-item-cue">Hide details<svg/);
  assert.match(html, /data-product="p-bp" aria-expanded="true"/);
});

test('the kinds cover the whole catalog, only the kinds it holds are offered, and "(no Teams)" is not a Teams license', () => {
  view();
  const html = catalogHtml();
  const kinds = [...html.matchAll(/data-lic-action="cat-kind" data-kind="([a-z0-9-]+)"/g)].map(m => m[1]);
  assert.deepEqual(kinds, ['all', 'mail', 'm365', 'o365', 'power', 'dynamics', 'projectvisio', 'windows', 'server']);
  assert.match(rowOf(html, 'Office 365 E3 (no Teams)'), /<span class="lic-tag">Office 365<\/span>/);
  assert.match(rowOf(html, 'Dynamics 365 Sales Enterprise'), /<span class="lic-tag">Dynamics 365<\/span>/);
  assert.match(rowOf(html, 'Power BI Pro'), /<span class="lic-tag">Power Platform<\/span>/);
  assert.match(rowOf(html, 'SQL Server 2022 Standard'), /<span class="lic-tag">Servers and SQL<\/span>/);
  view({ cat: { kind: 'dynamics' } });
  assert.deepEqual(names(catalogHtml()), ['Dynamics 365 Sales Enterprise']);
});

test('the list sorts by price, lowest or highest first; a license without a price yet comes last either way', () => {
  view({ cat: { sort: 'price-low' } });
  let html = catalogHtml();
  assert.match(html, /<option value="price-low" selected>Price, lowest first<\/option>/);
  assert.deepEqual(names(html), ['Exchange Online (Plan 1)', 'Power BI Pro', 'Microsoft 365 Business Premium', 'Project Plan 3', 'Dynamics 365 Sales Enterprise', 'Office 365 E3 (no Teams)', 'SQL Server 2022 Standard', 'Windows 11 Enterprise E3']);
  view({ cat: { sort: 'price-high' } });
  html = catalogHtml();
  assert.deepEqual(names(html), ['Dynamics 365 Sales Enterprise', 'Project Plan 3', 'Microsoft 365 Business Premium', 'Power BI Pro', 'Exchange Online (Plan 1)', 'Office 365 E3 (no Teams)', 'SQL Server 2022 Standard', 'Windows 11 Enterprise E3']);
});
