import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { connectionAccessMode, connectionOptions, connectionAccessNote } from '../src/account/connectionAccess.js';
import { heldSupplierLink } from '../src/account/shopifySupplier.js';
test('review controls expose only the managed Shopify flow, without credential entry', () => {
  const access = connectionAccessMode({ access: { kind: 'shopify-review', expiresAt: '2026-12-23T12:00:00Z', issuedBy: 'private-operator', reason: 'private-note' } });
  assert.deepEqual(connectionOptions([['m:stripe','Stripe'],['m:shopify','Shopify'],['m:google','Google']], [['shopify','Paste token']], access), { managed: [['m:shopify','Shopify']], credentials: [] });
  assert.doesNotMatch(JSON.stringify(access), /private-/);
  assert.match(connectionAccessNote(access), /billing plan remains Free/);
});
test('a Free account connects Shopify and nothing else, with no end date and no word of a plan beside it', () => {
  const access = connectionAccessMode({ access: { kind: 'shopify-free' } });
  assert.deepEqual(access, { kind: 'shopify-free' }); assert.equal(connectionAccessNote(access), '');
  assert.deepEqual(connectionOptions([['m:stripe','Stripe'],['m:shopify','Shopify']], [['twilio','Paste token']], access), { managed: [['m:shopify','Shopify']], credentials: [] });
});
test('ordinary accounts retain their controls and absent or malformed responses clear review presentation', () => {
  const managed = [['m:stripe','Stripe']], credentials = [['openai','OpenAI']];
  for (const response of [null, {}, {access:{kind:'unknown',expiresAt:'2026-12-23'}}, {access:{kind:'shopify-review',expiresAt:'invalid'}}]) {
    assert.equal(connectionAccessMode(response), null);
    assert.deepEqual(connectionOptions(managed, credentials, connectionAccessMode(response)), {managed, credentials});
  }
});

function connectionLoader(response, pick = '') {
  const source=fs.readFileSync(new URL('../src/account/environment.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const start=source.indexOf('async function loadConnections()');
  const code=source.slice(start,source.indexOf('\nfunction paint()',start));
  let checks=0,orders=0,current='review-env';
  const ev={teamId:current,lane:'live',connPick:pick,connDraft:{}};
  const load=vm.runInNewContext(code+'; loadConnections',{ev,D:{apiFetch:async()=>response},ENV_URL:'/environment',url:x=>x,teamId:()=>current,connectionAccessMode,heldSupplierLink,
    checkShopifySupplierMode:()=>{checks++;},setTimeout:()=>{},paintConnections:()=>{},paintShipping:()=>{},paintPayments:()=>{},loadShippingLabels:()=>{},paintDomains:()=>{},loadSupplierOrders:()=>{orders++;},openAskedDoor:()=>{}});
  return {load,ev,checks:()=>checks,orders:()=>orders,switchTeam:()=>{current='other-env';}};
}
test('the native initial connection load starts Shopify setup for an auto-selected review grant',async()=>{
  const f=connectionLoader({connections:[],providers:[],limit:20,access:{kind:'shopify-review',expiresAt:'2026-12-24T12:00:00Z'}});
  await f.load();assert.equal(f.ev.connPick,'m:shopify');assert.equal(f.checks(),1);
});
test('a Free account opens on the Shopify setup, and the list says whether an order is paid at the supplier\u2019s checkout',async()=>{
  const f=connectionLoader({connections:[],providers:[],limit:20,access:{kind:'shopify-free'},supplierCheckout:true});
  await f.load();assert.equal(f.ev.connPick,'m:shopify');assert.equal(f.checks(),1);assert.equal(f.ev.supplierCheckout,true);assert.equal(f.orders(),1);
  const before=connectionLoader({connections:[],providers:[]});await before.load();assert.equal(before.ev.supplierCheckout,false,'a backend from before says nothing about it');
});
test('ordinary provider selection is preserved and stale connection reads cannot start setup in another environment',async()=>{
  const paid=connectionLoader({connections:[],providers:[{id:'stripe'}]},'m:stripe');await paid.load();assert.equal(paid.ev.connPick,'m:stripe');assert.equal(paid.checks(),0);
  const stale=connectionLoader({connections:[],access:{kind:'shopify-review',expiresAt:'2026-12-24T12:00:00Z'}});const pending=stale.load();stale.switchTeam();await pending;assert.equal(stale.checks(),0);assert.equal(stale.ev.connPick,'');
});

// 2026-12-21, Cameron on live: a removed row's link stayed on the page alone, with its Copy button. Through the page's own
// list loader: a fresh read drops a held link whose row is not in the list, and keeps one whose row is there.
test('a fresh read of the list drops a held link whose row is gone and keeps one whose row is there', async () => {
  const link = 'https://api.pragoptics.com/api/v1/shopify/connect/go?state=x';
  const gone = connectionLoader({ connections: [{ id: 'c-2' }], providers: [], limit: 20 });
  gone.ev.shopifyLink = link; gone.ev.shopifyLinkId = 'c-1';
  await gone.load();
  assert.equal(gone.ev.shopifyLink, ''); assert.equal(gone.ev.shopifyLinkId, '');
  const there = connectionLoader({ connections: [{ id: 'c-1' }], providers: [], limit: 20 });
  there.ev.shopifyLink = link; there.ev.shopifyLinkId = 'c-1';
  await there.load();
  assert.equal(there.ev.shopifyLink, link); assert.equal(there.ev.shopifyLinkId, 'c-1');
});
// 2026-12-30: seen in the real page. The supplier had approved, the row said so, and the line above the list still read "The supplier
// still needs to approve in Shopify". What was said about a link goes with it; anything else that was said stays.
test('the line about a link leaves the page together with the link', async () => {
  const said = 'Supplier approval link created and ready to share. The supplier still needs to approve in Shopify.';
  const after = async (status, held) => { const f = connectionLoader({ connections: [{ id: 'c-1', status }], providers: [], limit: 20 }); f.ev.shopifyLink = held ? 'https://x' : ''; f.ev.shopifyLinkId = held; f.ev.connResult = said; await f.load(); return f.ev.connResult; };
  assert.equal(await after('ACTIVE', 'c-1'), '', 'approved: the row carries it now');
  assert.equal(await after('PENDING', 'c-1'), said, 'still waiting: it stays');
  assert.equal(await after('ACTIVE', ''), said, 'no link was held: the line is about something else');
});
