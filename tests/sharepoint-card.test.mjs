// tests/sharepoint-card.test.mjs: the SharePoint card on the Environment tab (src/account/sharePointCard.js), PO-0141,
// 2026-12-17. The mockup Cameron approved ("YEA LIKE THAT") was built from the platform's own parts; the card uses the
// same ones: the Licensing wizard's choice cards, checklist and labelled fields, and the Shipping tracking's status block,
// progress strip and facts. It shows nothing on a lane that does not answer, and on the sandbox lane; it never offers a
// delete; the owner (or a role with the switch) presses, anyone else asks the owner. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { setSharePointContext, resetSharePoint, loadSharePoint, sharePointHtml } from '../src/account/sharePointCard.js';

globalThis.document = globalThis.document || { getElementById: () => null };
const esc = (x) => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
async function card({ answer, error, lane = 'live', role = 'owner' } = {}) {
  resetSharePoint();
  setSharePointContext({ escapeHtml: esc, fmtDate: (d) => String(d || ''), friendlyError: (_e, s) => s, apiFetch: async () => { if (error) throw error; return answer; } },
    { url: (p) => p, body: (o) => JSON.stringify(o), myRole: () => role, lane: () => lane, view: () => ({ tenant: { name: 'Bridges Industrial Scheduling' } }) });
  await loadSharePoint();
  return sharePointHtml();
}
const READY = { tenant: true, approved: true, host: 'bridgesindustrial.sharepoint.com' };

test('nothing shows on a lane that does not answer yet, or on the sandbox lane', async () => {
  assert.equal(await card({ error: Object.assign(new Error('nf'), { status: 404 }) }), '');
  assert.equal(await card({ lane: 'sandbox', answer: { check: READY, sites: [] } }), '');
});

test('no tenant yet: the checklist and the way to Licensing, where a tenant is connected', async () => {
  const html = await card({ answer: { check: { tenant: false, approved: false, host: '' }, sites: [], canManage: true, isOwner: true } });
  assert.match(html, /class="lic-wiz-steps"/);
  assert.match(html, /Your Microsoft tenant is connected/);
  assert.match(html, /data-env-action="sp-licensing"[^>]*>[\s\S]*Open Licensing/);
});

test('ready to pick a site: the Licensing choice cards, the labelled fields, the address it will have, one primary press', async () => {
  const html = await card({ answer: { check: READY, sites: [], canManage: true, isOwner: true, ownerHint: 'cam@bridgesindust.com' } });
  assert.match(html, /class="ev-dom-choose"[\s\S]*Make a new site[\s\S]*Use a site we have/);
  assert.match(html, /id="spTitle"[^>]*value="Bridges Industrial Scheduling"/);
  assert.match(html, /<span class="ev-code sp-addr" id="spAddrHint">bridgesindustrial\.sharepoint\.com\/<wbr>sites\/<wbr>BridgesIndustrialScheduling<\/span><\/p>/, "breaks only after a slash (sp-addr lifts ev-code's break-all), no full stop left alone");
  assert.match(html, /id="spOwner"[^>]*value="cam@bridgesindust\.com"/);
  assert.match(html, /data-env-action="sp-preview"[\s\S]*Show me what will be made/);
  assert.match(html, /It only ever adds: nothing in SharePoint is deleted\./);
});

test('not approved: the owner approves in Microsoft\'s window; someone without the switch asks the owner', async () => {
  const owner = await card({ answer: { check: { ...READY, approved: false }, sites: [], canManage: true, canApprove: true, isOwner: true } });
  assert.match(owner, /data-env-action="sp-approve"[\s\S]*Approve PragOptics for SharePoint/);
  const member = await card({ role: 'member', answer: { check: { ...READY, approved: false }, sites: [], canManage: false, canApprove: false, isOwner: false } });
  assert.doesNotMatch(member, /data-env-action="sp-approve"/);
  assert.match(member, /data-env-action="sp-ask"[\s\S]*Ask the owner to make it/);
  assert.match(member, /lands on the owner's Approvals page/);
});

test('a site being made, then ready: the Shipping status block, its strip and its facts; Open and Add; never a delete', async () => {
  const making = await card({ answer: { check: READY, sites: [{ url: 'https://bridgesindustrial.sharepoint.com/sites/Ops', title: 'Ops', made: 'platform', status: 'provisioning', owner: 'cam@bridgesindust.com', at: '2026-12-17' }], canManage: true, isOwner: true } });
  assert.match(making, /class="shipment-status"[\s\S]*Making the site/);
  assert.match(making, /class="shipment-progress"/);
  const ready = await card({ answer: { check: READY, sites: [{ url: 'https://bridgesindustrial.sharepoint.com/sites/Ops', title: 'Ops', made: 'platform', status: 'ready', owner: 'cam@bridgesindust.com', at: '2026-12-17' }], canManage: true, isOwner: true } });
  assert.match(ready, /<h4>Ready<\/h4>/);
  assert.match(ready, /class="shipment-facts"[\s\S]*\/sites\/Ops[\s\S]*Made by PragOptics/);
  assert.match(ready, /<div class="is-wide"><dt>Address<\/dt>[\s\S]*<div class="is-wide"><dt>Owner<\/dt>/, "on a phone the address and the owner take the whole row");
  assert.match(ready, /href="https:\/\/bridgesindustrial\.sharepoint\.com\/sites\/Ops" target="_blank" rel="noopener noreferrer"/);
  assert.match(ready, /data-env-action="sp-add"/);
  for (const html of [making, ready]) assert.doesNotMatch(html, /delete|remove|trash/i);
});

test('before the tenant approves SharePoint, whoever can approve it is shown only that: no form, no other press', async () => {
  const html = await card({ answer: { check: { ...READY, approved: false }, sites: [], canManage: true, canApprove: true, isOwner: true } });
  assert.match(html, /data-env-action="sp-approve"[\s\S]*Approve PragOptics for SharePoint/);
  assert.doesNotMatch(html, /data-env-action="sp-(preview|ask|name)"/);
  assert.doesNotMatch(html, /class="ev-dom-choose"/);
});

test('the SharePoint switch without the approving one, before approval, asks the owner instead of a press that would fail', async () => {
  const html = await card({ role: 'developer', answer: { check: { ...READY, approved: false }, sites: [], canManage: true, canApprove: false, isOwner: false } });
  assert.doesNotMatch(html, /data-env-action="sp-(preview|approve)"/);
  assert.match(html, /data-env-action="sp-ask"[\s\S]*Ask the owner to make it/);
});

test('a member who picks a site the organization already has asks the owner for it; never a form with no press', async () => {
  await card({ role: 'member', answer: { check: READY, sites: [], canManage: false, canApprove: false, isOwner: false } });
  const { sharePointAction } = await import('../src/account/sharePointCard.js');
  sharePointAction('sp-mode', { dataset: { mode: 'existing' } });
  const html = sharePointHtml();
  assert.match(html, /id="spAddress"/);
  assert.match(html, /data-env-action="sp-name"[\s\S]*Ask the owner to use it/);
});

test('leaving a field never repaints the card (the next click would land on a replaced button); the address follows the name in place', async () => {
  await card({ answer: { check: READY, sites: [], canManage: true, canApprove: true, isOwner: true } });
  const { sharePointChange } = await import('../src/account/sharePointCard.js');
  let painted = 0;
  const host = { set innerHTML(_v) { painted += 1; }, get innerHTML() { return ''; } };
  const els = { evSharePoint: host, spTitle: { id: 'spTitle', value: 'Field Ops' }, spOwner: { id: 'spOwner', value: 'cam@bridgesindust.com' }, spAddrHint: { innerHTML: '' } };
  const keep = globalThis.document;
  globalThis.document = { getElementById: (id) => els[id] || null };
  try {
    assert.equal(sharePointChange({ target: els.spTitle }), true);
    assert.equal(painted, 0, 'no repaint');
    assert.equal(els.spAddrHint.innerHTML, 'bridgesindustrial.sharepoint.com/<wbr>sites/<wbr>FieldOps');
  } finally { globalThis.document = keep; }
});
