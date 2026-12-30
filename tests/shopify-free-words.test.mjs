// What the site says of Shopify on the Free plan (2026-12-30, PO-0039). Shopify turned the app down because its part looked like something
// that is paid for outside Shopify. It is free on every plan since that day, so no page may still say that an account can be connected only on a paid plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the page behind "How connected accounts work" says that Shopify is on every plan, and how an order at a supplier is paid', () => {
  const page = read('docs/explain/connections.md');
  assert.doesNotMatch(page, /Free has no environment|Connected accounts are part of a paid plan|Each paid environment gets/);
  assert.match(page, /A Shopify store or supplier can be connected on every plan, Free included/);
  const part = page.slice(page.indexOf('## A Shopify supplier'), page.indexOf('## Microsoft 365'));
  // the words of the screens themselves, so the page and the panel cannot drift apart
  const panel = read('src/account/environment.js') + read('src/account/supplierOrders.js') + read('src/account/supplierOrderModal.js');
  for (const word of ['My supplier manages it', 'I manage this store', 'Sync products', 'New order', 'Prepare the order', 'Pay at their checkout']) { assert.ok(part.includes(word), 'the page names ' + word); assert.ok(panel.includes(word), 'the panel has ' + word); }
  assert.match(part, /own Shopify checkout/); assert.doesNotMatch(part, /write orders|Make the link for your supplier/);
});
test('that page can be opened from the card: its button is drawn only for a page the site has in its list', () => {
  // written on 2026-09-13 and never put into the list, so nobody could open it until 2026-12-30
  const list = read('src/components/explainer.js'); assert.match(list.slice(list.indexOf('const DOCS = {'), list.indexOf('\n};', list.indexOf('const DOCS = {'))), /\n  connections: +\{ title: 'Connected accounts' \}/);
  assert.match(read('src/account/environment.js'), /explainLink\('connections'/);
});
test('Billing on Free does not sell what Free already has', () => {
  const billing = read('src/account/account.js');
  assert.match(billing, /You are on Free\. A paid plan adds storage, bandwidth, environment variables and connected accounts other than Shopify\./);
  assert.match(read('docs/explain/plans.md'), /\*\*Free\*\* is a real plan[^\n]*Shopify/);
});
test('the supplier document says a draft is prepared and paid at the store\u2019s own checkout', () => {
  const doc = read('docs/PragOptics-Supplier-Data.md');
  assert.match(doc, /\*\*Version:\*\* 2026-12\.1/); assert.match(doc, /as a draft in the supplier's store/); assert.match(doc, /own Shopify checkout; BI is not part of that payment/);
  assert.doesNotMatch(doc, /Create the supplier order the retailer/);
});
