import test from 'node:test';
import assert from 'node:assert/strict';
import { supplierLinkResult, supplierLinkCaption, shopifyManagedBy, waitingSupplier, supplierLinkEnded, COLLECTIVE_HELP, newSupplierSearch, shopifyDiscoveryHtml, supplierEmail, supplierMatches, supplierName, supplierInquiryResponse, supplierInquiryFailure, supplierOrderResult, readShopifySupplierMode, shopifyStartFields, shopifyOnboardingUrl } from '../src/account/shopifySupplier.js';



test('supplier name and recipient validation match server limits', () => {
  assert.equal(supplierName('  Cedar Hive Supply  '), 'Cedar Hive Supply');
  assert.equal(supplierName(''), '');
  assert.equal(supplierName('x'.repeat(160)).length, 160);
  assert.equal(supplierName('x'.repeat(161)), '');
  assert.equal(supplierName('Cedar\nHive Supply'), '');
  assert.equal(supplierEmail('one@example.com; another@example.com'), '');
  assert.equal(supplierEmail('user@localhost'), '');
  assert.equal(supplierEmail('owner\u0000@example.com'), '');
  assert.equal(supplierEmail('buyer+dealer@example.com'), 'buyer+dealer@example.com');
});

test('known mail refusals and receipt status distinguish absence, sending and delivery', () => {
  for (const code of ['NO_MAILER', 'TENANT_NOT_CONNECTED', 'MAILBOX_GONE']) {
    const response = supplierInquiryFailure({ status: 409, data: { code, error: 'Check the environment mailer.' } }, false);
    assert.equal(response.disposition, 'refused');
    assert.match(response.error, /No inquiry was sent.*Check the environment mailer/);
  }
  assert.equal(supplierInquiryFailure({ status: 409 }, false).disposition, 'unknown');
  assert.equal(supplierInquiryFailure({ status: 409, data: { code: 'NO_MAILER' } }, true).disposition, 'unknown');
  assert.match(supplierInquiryFailure({ status: 404 }, true).error, /previous send is unconfirmed/);
  assert.deepEqual(supplierInquiryResponse({ disposition: 'absent' }, '', true).disposition, 'absent');
  assert.match(supplierInquiryResponse({ disposition: 'pending' }, '', true).note, /This check sent no email.*Sending is unconfirmed/);
  assert.match(supplierInquiryResponse({ submitted: true }, 'agent@example.com', true).note, /mailer accepted.*agent@example\.com.*Delivery is unconfirmed/);
});

test('a Shopify order placement can succeed while local storage fails', () => {
  const order = { name: '#1001', status: 'UNFULFILLED' };
  assert.match(supplierOrderResult({ order, recorded: false }), /Shopify placed order #1001.*local record could not be saved.*do not place this order again/);
  assert.match(supplierOrderResult({ order, recorded: true }), /saved to supplier_orders/);
  assert.match(supplierOrderResult({ order }), /Local storage is unconfirmed/);
});

test('the existing catalog profile distinguishes old Shopify lanes from current and unavailable lanes', async () => {
  const base = 'https://lane.example/api/v1';
  const expectedUrl = base + '/shopify/catalog/profile';
  const current = await readShopifySupplierMode(base, async (url, options) => {
    assert.equal(url, expectedUrl);
    assert.equal(options.credentials, 'omit');
    return new Response(JSON.stringify({ ucp: { capabilities: { 'dev.shopify.catalog.global': [{ version: 'fixture' }] } } }));
  });
  assert.equal(current, 'current');
  assert.equal(await readShopifySupplierMode(base, async () => new Response(null, { status: 404 })), 'legacy');
  assert.equal(await readShopifySupplierMode(base, async () => new Response(null, { status: 503 })), 'unavailable');
  assert.equal(await readShopifySupplierMode(base, async () => new Response('{}')), 'unavailable');
});

test('only a legacy lane uses the Shopify store address and direct authorization URL', () => {
  assert.deepEqual(shopifyStartFields('current', 'Cedar Fixture Supply'), { label: 'Cedar Fixture Supply' });
  assert.deepEqual(shopifyStartFields('legacy', ' cedar-fixture.myshopify.com '), { shop: 'cedar-fixture.myshopify.com' });
  assert.equal(shopifyStartFields('legacy', ''), null);
  assert.equal(shopifyStartFields('checking', 'Cedar Fixture Supply'), null);
  const response = { directUrl: 'https://store.example/authorize', url: 'https://lane.example/approval' };
  assert.equal(shopifyOnboardingUrl('current', response), response.url);
  assert.equal(shopifyOnboardingUrl('legacy', response), response.directUrl);
  assert.equal(shopifyOnboardingUrl('legacy', { ...response, directUrl: '' }), response.url);
});

const evidence = {
  name: 'Example Apiary <Supply>', storeUrl: 'https://supplier.example',
  productTitle: 'Wooden Hive', productUrl: 'https://supplier.example/products/hive',
  contactUrl: 'https://supplier.example/contact', contactEmail: 'dealer@supplier.example',
  contactTopic: 'Dealer applications'
};
const e = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
function render(state) {
  return shopifyDiscoveryHtml(state, {
    e, copy: (value) => `<button data-value="${e(value)}">Copy question</button>`,
    stateLead: (action, _icon, label) => `<button data-action="${action}">${label}</button>`
  });
}



test('discovery separates seller evidence and supplier-published contact', () => {
  assert.equal(supplierEmail(' dealer@supplier.example '), 'dealer@supplier.example');
  assert.equal(supplierEmail('dealer@supplier.example, unwanted@example.net'), '');
  assert.deepEqual(supplierMatches([{ ...evidence, productUrl: 'javascript:alert(1)' }]), []);
  const [match] = supplierMatches([{ ...evidence, contactUrl: 'https://user:password@supplier.example/contact' }]);
  assert.equal(match.contactUrl, '');
  assert.equal(match.contactEmail, evidence.contactEmail);
  const state = newSupplierSearch();
  state.matches = supplierMatches([evidence]);
  const html = render(state);
  assert.match(html, /Example Apiary &lt;Supply&gt;/);
  assert.match(html, /Wooden Hive/);
  assert.ok(html.includes(COLLECTIVE_HELP));
  assert.match(html, /I know the business name/);
  assert.doesNotMatch(html, /myshopify\.com|store address/i);
  assert.doesNotMatch(html, /send-inquiry|create-approval/);
});

test('inquiry review displays the explicit recipient and an unknown send only offers a status check', () => {
  const state = newSupplierSearch();
  state.selected = supplierMatches([evidence])[0];
  let html = render(state);
  assert.match(html, /Open supplier contact page/);
  assert.match(html, /Dealer applications/);
  assert.match(html, /Review inquiry email/);
  assert.doesNotMatch(html, /conn-shopify-send-inquiry|conn-shopify-create-approval/);
  state.attempt = { recipient: 'designated@example.com', disposition: 'review' };
  html = render(state);
  assert.match(html, /designated@example\.com/);
  assert.match(html, /conn-shopify-send-inquiry/);
  state.attempt.disposition = 'unknown';
  html = render(state);
  assert.match(html, /conn-shopify-check-inquiry/);
  assert.doesNotMatch(html, /conn-shopify-send-inquiry/);
});

test('separate supplier approval requires the agreement step', () => {
  const state = newSupplierSearch();
  state.selected = supplierMatches([evidence])[0];
  assert.doesNotMatch(render(state), /conn-shopify-create-approval/);
  state.approval = true;
  assert.match(render(state), /conn-shopify-create-approval/);
  assert.match(render(state), /supplier signs in to Shopify, reviews access, and approves in their own store/);
});

// The Shopify connection walk on live, 2026-12-21 (PO-0145, PO-0146). A link once made could only be seen again by
// pressing Supplier link, which made a fresh one and stopped the old; and with two waiting rows of one name and one
// link on the page nothing said which row the link belonged to. Cameron: "THE FACT THAT YOU CANT SEE THE ORIGNAL LINK
// IS A FUCKING PROBLEM" and "I HAVE TWO SHOPIFY CONNECTED ACCOUNTS, AND A VISIBLE LINK, NO FUCKING CLUE WHAT IS WHAT".
test('a waiting supplier connection shows its current link, says so when a fresh one was made instead, and names the row a link belongs to', () => {
  assert.equal(supplierLinkResult({ shown: true, url: 'https://api.pragoptics.com/x' }), 'This is this connection\u2019s current link. Nothing was changed.');
  assert.match(supplierLinkResult({ url: 'https://api.pragoptics.com/x' }), /^Fresh approval link created\..*The old link no longer works\.$/, 'a backend from before that day makes a fresh one, and the page says so');
  assert.equal(supplierLinkCaption('  Cedar Hive Supply '), 'Supplier link for Cedar Hive Supply');
  assert.equal(supplierLinkCaption(''), 'Supplier link for this connection');
  assert.equal(supplierLinkCaption('Cedar Hive Supply', 'self'), 'Approval link for Cedar Hive Supply, your own store');
  assert.equal(shopifyManagedBy({ detail: { managedBy: 'self' } }), 'self');
  assert.equal(shopifyManagedBy({ detail: {} }), 'supplier', 'a row from before carries none and is a supplier\u2019s');
  assert.equal(shopifyManagedBy(null), 'supplier');
  assert.deepEqual(waitingSupplier({ data: { code: 'ALREADY_WAITING', connection: { id: 'c-1', label: 'Cedar Hive Supply' } } }), { id: 'c-1', label: 'Cedar Hive Supply' });
  assert.equal(waitingSupplier({ data: { code: 'ALREADY_WAITING' } }), null);
  assert.equal(waitingSupplier({ data: { code: 'LIMIT', connection: { id: 'c-1' } } }), null);
  assert.equal(waitingSupplier(null), null);
  assert.equal(supplierLinkEnded({ data: { code: 'INVITE_LAPSED' } }), true);
  assert.equal(supplierLinkEnded({ data: { code: 'NOT_FOUND' } }), false);
});
test('Connected accounts offers the current link and a new link as two separate controls, and the shown link names its row', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8');
  assert.match(page, /doorBtn\('conn-shopify-show', 'link', shopifyManagedBy\(c\) === 'self' \? 'Approval link' : 'Supplier link', 'Getting the link…', 'Show this connection’s current link, to copy or send'/);
  assert.match(page, /doorBtn\('conn-shopify-link', 'refresh', 'New link', 'Making the link…', 'A fresh link for your supplier; the old one stops working'/);
  assert.match(page, /if \(a === 'conn-shopify-show'\) return void shopifyShowLink\(btn\.dataset\.id \|\| ''\);/);
  assert.match(page, /post\(`\$\{SHOPIFY_URL\}\/start`, \{ id, show: true \}\)/, 'the read asks for the current link and nothing else');
  assert.match(page, /<p class="acct-card-note ev-link-for">\$\{e\(supplierLinkCaption\(c\.label, shopifyManagedBy\(c\)\)\)\}<\/p>/, 'the link sits under its own name and path');
  assert.match(page, /waitingSupplier\(ex\)/, 'a name that is already waiting is told, with that row and its link');
});

// 2026-12-21, Cameron: "ONE FOR I MANAGE THIS, ONE FOR THE SUPPLIER MANAGES IT, THOSE ARE TWO TOTALLY DIFFERNT THINGS" and, on
// Remove, "THE UI CHANGES AROUND ONCE YOU CLICK THE FUCKING BUTTON": each path is sent and shown as its own, the invitation
// is emailed by PragOptics, and Remove confirms on a line of its own under the row and stays until answered.
test('each Shopify path is sent and shown as its own, and Remove confirms on its own line with nothing moving or undoing itself', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8');
  assert.match(page, /post\(`\$\{SHOPIFY_URL\}\/start`, \{ \.\.\.fields, managedBy: 'self' \}\)/);
  assert.match(page, /post\(`\$\{SHOPIFY_URL\}\/start`, \{ \.\.\.fields, managedBy: 'supplier' \}\)/);
  assert.match(page, /isManagedShopify\(c\) \? \(shopifyManagedBy\(c\) === 'self' \? 'your store' : 'supplier'\)/);
  assert.match(page, />waiting for your approval</);
  assert.match(page, /PragOptics emails them this link/);
  assert.doesNotMatch(page, /send it from your mailer|from your own mailer/);
  assert.match(page, /data-row="remove-confirm"/);
  assert.match(page, /'Its link stops working\. Nothing was connected yet\.'/, 'a waiting row is not told an approval and products end');
  assert.doesNotMatch(page, /ev\.connArm === c\.id \? `\s*<span class="act-row">/, 'the armed state no longer replaces the row of buttons');
  assert.doesNotMatch(page, /connArmTimer = setTimeout/, 'nothing undoes the confirmation by itself');
});
