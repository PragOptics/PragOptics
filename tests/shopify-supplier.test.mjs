import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { supplierLinkResult, supplierLinkCaption, shopifyManagedBy, heldSupplierLink, supplierContactFor, supplierApprovalRecipient, supplierInviteResult, supplierContactLine, waitingSupplier, supplierLinkEnded, COLLECTIVE_HELP, newSupplierSearch, shopifyDiscoveryHtml, supplierEmail, supplierMatches, supplierName, supplierInquiryResponse, supplierInquiryFailure, supplierOrderResult, readShopifySupplierMode, shopifyStartFields, shopifyOnboardingUrl } from '../src/account/shopifySupplier.js';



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
  assert.match(page, /connDoorBtn\(c, 'conn-shopify-show', 'link', shopifyManagedBy\(c\) === 'self' \? 'Approval link' : 'Supplier link', 'Getting the link…', 'Show this connection’s current link, to copy or send'/);
  assert.match(page, /connDoorBtn\(c, 'conn-shopify-link', 'refresh', 'New link', 'Making the link…', 'A fresh link for your supplier; the old one stops working'/);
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
  assert.match(page, /say\('waiting', 'waiting for your approval'/);
  // an own-store row never borrows the supplier's words: its identity, the line after coming back from Shopify, its removal
  assert.match(page, /\[d\.shop, shopifyManagedBy\(c\) === 'self' \? 'waiting for your approval' : 'waiting for the supplier'\]/);
  assert.match(page, /words: \(\) => 'Back from Shopify\. Checking the connection…'/);
  assert.match(page, /shopifyManagedBy\(c\) === 'self' \? ' The store itself is still yours\.' : " The supplier's store is still theirs\."/);
  assert.doesNotMatch(page, /Could not check that supplier/);
  assert.match(page, /PragOptics emails them this link/);
  assert.doesNotMatch(page, /send it from your mailer|from your own mailer/);
  assert.match(page, /kind: 'remove-confirm', html: manage && ev\.connArm === c\.id \? connRemoveQuestion\(c\) : ''/, 'its own line under its own row (tests/connected-accounts.test.mjs draws it)');
  assert.match(page, /class="btn btn-sm is-danger" type="button" data-env-action="conn-remove" data-confirm="1"/, 'only the line\u2019s own Remove removes, and it wears the site\u2019s danger look');
  assert.match(page, /if \(btn\?\.dataset\.confirm !== '1'\) \{/, 'the trash only asks; pressed again it takes the question away');
  assert.doesNotMatch(page, /connArmTimer/);
  assert.match(page, /'Its link stops working\. Nothing was connected yet\.'/, 'a waiting row is not told an approval and products end');
  assert.doesNotMatch(page, /ev\.connArm === c\.id \? `\s*<span class="act-row">/, 'the armed state no longer replaces the row of buttons');
  assert.doesNotMatch(page, /connArmTimer = setTimeout/, 'nothing undoes the confirmation by itself');
});

// 2026-12-21, Cameron: "WE NEED TO BE GETTING THE FUCKING CONTACT INFORMATION FOR THE USER, IF ITS NOT THEIR STORE". The search
// already read a store's own published address; it went only into the dealership question and never reached the invitation.
test('the supplier\u2019s published address is found for the person and carried into the invitation', () => {
  const [match] = supplierMatches([evidence]);
  const source = new URL(match.storeUrl).hostname.replace(/^www\./, '');
  // a business named by hand: the Shopify seller of that same name, its own published address, and where it was found
  assert.deepEqual(supplierContactFor(` ${match.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')} `, [match]), { email: match.contactEmail, source });
  assert.equal(supplierContactFor('Another Apiary', [match]), null, 'a different business is never offered');
  assert.equal(supplierContactFor(match.name, [{ ...match, contactEmail: '' }]), null, 'no published address: none is guessed');
  assert.equal(supplierContactFor('', [match]), null);
  assert.equal(supplierContactLine({ state: 'looking' }), 'Looking up this business\u2019s published email\u2026');
  assert.equal(supplierContactLine({ state: 'found', source }), `Found on ${source}\u2019s contact page. Check it is the right business, then press Email it to them.`);
  assert.equal(supplierContactLine({ state: 'none' }), 'No published email was found for this business.', 'the line under it already says what to do');
  assert.equal(supplierContactLine(null), '');
  // a business chosen from the search: the address already written to, else the published one
  const state = newSupplierSearch();
  state.selected = match;
  assert.equal(supplierApprovalRecipient(state), match.contactEmail);
  state.attempt = { recipient: 'dealer-desk@example.com', disposition: 'submitted' };
  assert.equal(supplierApprovalRecipient(state), 'dealer-desk@example.com');
  state.attempt.disposition = 'review';
  assert.equal(supplierApprovalRecipient(state), match.contactEmail, 'an address only reviewed, never written to, is not used');
  // the agreement step shows the address, the person's to change or clear, and one press makes the link and emails it
  state.attempt = null; state.approval = true;
  let html = render(state);
  assert.ok(html.includes(`id="evSupplierApprovalEmail" class="acct-input" type="email" autocomplete="off" maxlength="254" placeholder="supplier@email.com"  value="${match.contactEmail}"`), html);
  assert.match(html, /Create link and email it/);
  assert.match(html, /the address this business publishes on its contact page/);
  state.approvalDraft = '';
  assert.ok(render(state).includes('value=""'), 'a cleared box stays cleared');
  state.approvalDraft = null; state.selected = { ...match, contactEmail: '' };
  html = render(state);
  assert.match(html, /Create approval link/);
  assert.match(html, /No published email was found for this business\./);
  assert.match(html, /supplier signs in to Shopify, reviews access, and approves in their own store/);
  // what the page says afterwards: the backend's own sentence, never the environment's mailer
  assert.equal(supplierInviteResult({ emailed: true, emailNote: 'PragOptics emailed the link to a@b.example.' }, 'a@b.example'), 'PragOptics emailed the link to a@b.example. Waiting for the supplier to approve in Shopify.');
  assert.equal(supplierInviteResult({ emailed: true }, 'a@b.example'), 'PragOptics emailed the link to a@b.example. Waiting for the supplier to approve in Shopify.');
  assert.equal(supplierInviteResult({ emailed: false, emailNote: 'The email is unavailable right now, so the link was not sent. Copy it and send it yourself.' }, 'a@b.example'), 'The email is unavailable right now, so the link was not sent. Copy it and send it yourself.');
  assert.equal(supplierInviteResult({ emailed: false }, 'a@b.example'), 'The link was not emailed. Copy it and send it yourself.');
  assert.match(supplierInviteResult({}, ''), /^Supplier approval link created and ready to share\./);
});

// 2026-12-21, Cameron: "ANYTHING YOU ADDED VISUALLY, BETTER BE PERFECT CSS". At a 1050px window the list scrolls sideways and
// a row's own lines (the Remove question, the link and its Copy button) ran off the right edge.
test('a row\u2019s own lines stay inside the visible width, and the page looks the address up and words the invitation as PragOptics\u2019', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').split('\r\n').join('\n');
  const css = readFileSync(new URL('../css/views/environment.css', import.meta.url), 'utf8').split('\r\n').join('\n');
  // the table's own frame scrolls sideways and is the measure for a row's line (the panel's rule for every table since
  // 2026-12-22, css/views/admin.css; from 2026-12-21 this table had a frame of its own that also drew it as cards)
  // (since 2026-12-24 the table is the panel's one list; tests/connected-accounts.test.mjs draws its rows and their lines)
  assert.match(page, /return connectionsListHtml\(\{ rows: ev\.connections \|\| \[\]/);
  assert.doesNotMatch(page, /ev-conn-frame/);
  assert.match(readFileSync(new URL('../css/views/admin.css', import.meta.url), 'utf8'), /\.adm-table-scroll \{[^}]*container: tframe \/ inline-size;/);
  assert.match(css, /\.adm-table \.ev-subrow, \.adm-table td > \.ev-row-note \{ position: sticky; left: 12px; box-sizing: border-box; width: calc\(100cqi - 26px\); max-width: 100%; white-space: normal; \}/);
  // what an account still needs is the row's own line, not a second line squeezed into the Identity column
  const list = readFileSync(new URL('../src/account/recordList.js', import.meta.url), 'utf8');
  assert.match(list, /<tr class="ev-note-row" data-under="\$\{esc\(u\.kind\)\}"><td colspan="\$\{cols\.length \+ \(acts \? 1 : 0\)\}"><div class="ev-subrow">\$\{u\.html\}<\/div>/, 'every line under a row, in every list, is as wide as the frame');
  for (const kind of ['needs', 'remove-confirm', 'shopify-link']) assert.match(page, new RegExp(`\\{ kind: '${kind}', html: `));
  assert.doesNotMatch(page, /is-risky is-armed/, 'the trash keeps its own look while the question is open');
  // New link sits with the link it replaces, not in the row, where it pushed the trash off the right edge at 1440px
  assert.match(page, /<div class="ev-key-row">\$\{connDoorBtn\(c, 'conn-shopify-link', 'refresh', 'New link'/);
  assert.doesNotMatch(page, /to copy or send', ''\) \+ connDoorBtn\(c, 'conn-shopify-link'/);
  // the table stays a table in both views and scrolls sideways: every cell keeps to one line (tests/table-scroll.test.mjs)
  assert.doesNotMatch(css, /is-stacked/);
  assert.doesNotMatch(page, /submitted to your mailer|no mailer set up for this environment/);
  assert.match(page, /ev\.connResult = supplierInviteResult\(d, sendTo\);/);
  assert.match(page, /post\(`\$\{SHOPIFY_URL\}\/start`, \{ label: state\.selected\.name, managedBy: 'supplier', \.\.\.\(sendTo \? \{ sendTo \} : \{\}\) \}\)/);
  assert.match(page, /void findSupplierContact\(ev\.shopifyLinkId, fields\.label\);/, 'a supplier named by hand is looked up when its link is made');
  assert.match(page, /supplierContactFor\(name, supplierMatches\(/);
  // the lookup runs whenever a supplier's link is shown, also after a reload (seen on live: it ran only right after Shopify was picked
  // from the Connect list), and a search that could not run says nothing rather than "none was found"
  assert.match(page, /if \(!id \|\| !name \|\| ev\.shopifyContact\?\.id === id\) return;/);
  assert.match(page, /\} catch \{ mine\.state = 'off'; \}/);
  assert.equal(supplierContactLine({ state: 'off' }), '');
});

// 2026-12-21, Cameron, looking at his own page: "there is what appears to be a stale link in the ui right now as we speak". After the
// row whose link box was open had been removed, its link stayed on the page by itself with a Copy button, over "Nothing
// connected yet.": the page still held the link, and a held link with no row in the list was shown alone.
test('a link whose connection is gone is never left on the page', async () => {
  const link = 'https://api.pragoptics.com/api/v1/shopify/connect/go?state=x';
  assert.deepEqual(heldSupplierLink(link, 'c-1', [{ id: 'c-2' }]), { link: '', id: '' }, 'the list was read and the row is not in it');
  assert.deepEqual(heldSupplierLink(link, 'c-1', []), { link: '', id: '' });
  assert.deepEqual(heldSupplierLink(link, 'c-1', [{ id: 'c-2' }, { id: 'c-1' }]), { link, id: 'c-1' }, 'a link whose row is there stays');
  assert.deepEqual(heldSupplierLink('', '', []), { link: '', id: '' });
  // seen on live 2026-12-30: the supplier had approved, the row said connected, and the used link still stood under it with Email it to them
  assert.deepEqual(heldSupplierLink(link, 'c-1', [{ id: 'c-1', status: 'PENDING' }]), { link, id: 'c-1' }, 'it waits for the supplier: the link is good');
  for (const status of ['ACTIVE', 'REJECTED', 'CLOSED']) assert.deepEqual(heldSupplierLink(link, 'c-1', [{ id: 'c-1', status }]), { link: '', id: '' }, status + ': the link was used or has ended');
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').split('\r\n').join('\n');
  assert.match(page, /ev\.connections = d\.connections \|\| \[\];\n[^\n]*\n[^\n]*\n    \(\{ link: ev\.shopifyLink, id: ev\.shopifyLinkId \} = heldSupplierLink\(ev\.shopifyLink, ev\.shopifyLinkId, ev\.connections\)\);/, 'every fresh read of the list drops a held link whose row is gone');
  assert.match(page, /await post\(`\$\{ENV_URL\}\/connections\/remove`, \{ id \}\); ev\.connArm = ''; if \(ev\.shopifyLinkId === id\) \{ ev\.shopifyLink = ''; ev\.shopifyLinkId = ''; \}/, 'a removed row takes its shown link with it');
});

// 2026-12-21 evening, on live: after the own-store approval returned from Shopify, the line above the list stayed on
// "Back from Shopify. Checking the connection…" although the row under it already read connected. Through the page's
// own return handler: the row carries the answer, so the progress line leaves; a check that failed is said, not left waiting.
function shopifyReturnPage(refresh) {
  const source = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const from = source.indexOf('const PROVIDER_RETURN = {'), to = source.indexOf('\nasync function removeConnection(', from);
  assert.ok(from > 0 && to > from, 'the return handler is where the test reads it');
  const ev = { connections: [{ id: 'row-1' }], connResult: '', rowNote: null };
  const lines = [];
  const nothing = async () => {};
  const context = { ev, window: {}, readProviderReturn: () => ({ provider: 'shopify', id: 'row-1', outcome: 'connected', ticket: '' }),
    paintConnections: () => { lines.push(ev.connResult); }, refreshShopifyConnect: id => refresh(ev, id),
    refreshPrintfulConnect: nothing, refreshTwilioConnect: nothing, refreshShippoConnect: nothing, refreshStripeConnect: nothing, refreshMicrosoftConnect: nothing,
    shippoReturnWords: () => '', shippoCanBuy: () => false, confirmMicrosoftConnect: nothing, googleReturn: nothing, githubAppReturn: nothing, msApproving: () => false };
  const handle = vm.runInNewContext(source.slice(from, to) + '; handleProviderReturn', context);
  return { handle, ev, lines };
}
// 2026-12-30, seen on live: the supplier approved in another tab, and the customer's page went on saying "waiting for the supplier"
// until somebody pressed the check, though its own line says the row reads connected once they approve.
function returning({ rows, link = 'c-1', hidden = false, typed = false }) {
  const source = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const at = source.indexOf('async function supplierMayHaveApproved() {'); assert.ok(at > 0);
  const ev = { shopifyLinkId: link, connections: [{ id: 'c-1', status: 'PENDING', label: 'Hive' }], connBusy: false, connTesting: '', rowNote: null }; let reads = 0;
  const context = { ev, document: { hidden, getElementById: () => ({ querySelectorAll: () => (typed ? [{ value: 'a@b.co', defaultValue: '' }] : [{ value: 'x', defaultValue: 'x' }]) }) }, paintConnections: () => {},
    loadConnections: async () => { reads++; ev.connections = rows; ev.shopifyLinkId = ''; }, rowNote: (id, text) => { ev.rowNote = { id, text }; } };
  return { back: vm.runInNewContext(source.slice(at, source.indexOf('\n}', at) + 2) + '; supplierMayHaveApproved', context), ev, reads: () => reads };
}
test('back on the page with a supplier\u2019s link open, the list is read once, and an approval is said on its row', async () => {
  const yes = returning({ rows: [{ id: 'c-1', status: 'ACTIVE', label: 'Hive', detail: { name: 'Hive & Hollow' } }] }); await yes.back();
  assert.equal(yes.reads(), 1); assert.equal(yes.ev.rowNote.text, 'Hive & Hollow approved. The store is connected.');
  await yes.back(); assert.equal(yes.reads(), 1, 'nothing waits any more, nothing is asked');
  const not = returning({ rows: [{ id: 'c-1', status: 'PENDING', label: 'Hive' }] }); await not.back(); assert.equal(not.reads(), 1); assert.equal(not.ev.rowNote, null);
  for (const quiet of [{ link: '' }, { hidden: true }, { typed: true }]) { const q = returning({ rows: [], ...quiet }); await q.back(); assert.equal(q.reads(), 0, JSON.stringify(quiet)); }
});
test('back from Shopify, the checking line leaves once the row carries the answer', async () => {
  const page = shopifyReturnPage(async (ev, id) => { ev.rowNote = { id, text: 'pragoptics-test-supplier is connected as your own store.' }; });
  await page.handle();
  assert.equal(page.lines[0], 'Back from Shopify. Checking the connection…', 'the line says it is checking while it checks');
  assert.equal(page.ev.connResult, '', 'and is gone when the row has the answer');
  assert.equal(page.lines.at(-1), '', 'the list was painted again without it');
});
test('back from Shopify, a check that could not be made is said, and a newer line is left alone', async () => {
  const failed = shopifyReturnPage(async () => {});
  await failed.handle();
  assert.equal(failed.ev.connResult, 'Back from Shopify. The connection could not be checked just now. Press Check status on its row.');
  const newer = shopifyReturnPage(async (ev) => { ev.connResult = 'Something the person did since.'; });
  await newer.handle();
  assert.equal(newer.ev.connResult, 'Something the person did since.');
});
