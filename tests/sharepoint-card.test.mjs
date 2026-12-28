// tests/sharepoint-card.test.mjs: the SharePoint card on the Environment tab (src/account/sharePointCard.js), PO-0141,
// 2026-12-17 and 2026-12-18. Built from the platform's own parts (the Licensing wizard's choice cards, checklist and labelled
// fields; the Shipping tracking's status block, progress strip and facts). Who sees what (Cameron 2026-12-18: "it doesn't
// mean they should see the ability to do this anyway, if they dont have the role"): the owner and roles with "Make and name
// SharePoint sites" get the controls; everyone else reads the sites, with nothing to press. The maker's own account owns a
// site; the owner's account and the Global Administrators become its admins; the owner adds another admin; a site gone
// from SharePoint can be taken off the list. Its explainer is docs/explain/sharepoint.md. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { setSharePointContext, resetSharePoint, loadSharePoint, sharePointHtml, sharePointAction, sharePointChange, makeSite } from '../src/account/sharePointCard.js';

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
const OWNER = { canManage: true, canApprove: true, isOwner: true, you: { ok: true, upn: 'support@bridgesindust.com' }, backups: ['cam@bridgesindust.com'] };
const MEMBER = { canManage: false, canApprove: false, isOwner: false, you: null, backups: [] };
const DEVELOPER = { canManage: true, canApprove: false, isOwner: false, you: { ok: true, upn: 'dev@bridgesindust.com' }, backups: ['support@bridgesindust.com', 'cam@bridgesindust.com'] };
const SITE = (o = {}) => ({ url: 'https://bridgesindustrial.sharepoint.com/sites/Ops', title: 'Ops', made: 'platform', status: 'ready', owner: 'support@bridgesindust.com', at: '2026-12-17', admins: ['cam@bridgesindust.com'], pending: [], ...o });
const CONTROLS = /data-env-action="sp-(preview|name|ask|add|admin|forget|approve|mode|kind)"/;

test('nothing shows on a lane that does not answer yet, or on the sandbox lane', async () => {
  assert.equal(await card({ error: Object.assign(new Error('nf'), { status: 404 }) }), '');
  assert.equal(await card({ lane: 'sandbox', answer: { check: READY, sites: [] } }), '');
});

test('a viewer sees no SharePoint card and no read is sent; a role the read refuses sees nothing, never an error (live since b5f6521: a viewer got "could not be read")', async () => {
  let asked = 0;
  resetSharePoint();
  setSharePointContext({ escapeHtml: esc, fmtDate: String, friendlyError: (_e, s) => s, apiFetch: async () => { asked += 1; return { check: READY, sites: [] }; } },
    { url: (p) => p, body: (o) => JSON.stringify(o), myRole: () => 'viewer', lane: () => 'live', view: () => ({}) });
  await loadSharePoint();
  assert.equal(sharePointHtml(), '');
  assert.equal(asked, 0, 'no read for a viewer');
  assert.equal(await card({ role: 'member', error: Object.assign(new Error('Your role does not allow that.'), { status: 403 }) }), '');
});

test('the card carries its explainer, like every card: the (i) opens docs/explain/sharepoint.md', async () => {
  const html = await card({ answer: { check: READY, sites: [], ...OWNER } });
  assert.match(html, /data-explain="sharepoint"/);
  const md = new URL('../docs/explain/sharepoint.md', import.meta.url);
  assert.ok(existsSync(md));
  const text = readFileSync(md, 'utf8');
  assert.match(text, /^# SharePoint sites/);
  assert.match(text, /## Who does what/);
  assert.doesNotMatch(text, /—/, 'no em dashes in site copy');
});

test('no tenant yet: the checklist, and the way to Licensing only for someone who can act there', async () => {
  const owner = await card({ answer: { check: { tenant: false, approved: false, host: '' }, sites: [], ...OWNER } });
  assert.match(owner, /class="lic-wiz-steps"/);
  assert.match(owner, /data-env-action="sp-licensing"[^>]*>[\s\S]*Open Licensing/);
  const member = await card({ role: 'member', answer: { check: { tenant: false, approved: false, host: '' }, sites: [], ...MEMBER } });
  assert.doesNotMatch(member, /data-env-action="sp-licensing"/);
});

test('ready to make a site: the choice cards, the name and the address it will have, your own account as owner, the admins it will get; no owner box', async () => {
  const html = await card({ answer: { check: READY, sites: [], ...OWNER } });
  assert.match(html, /class="ev-dom-choose"[\s\S]*Make a new site[\s\S]*Use a site we have/);
  assert.match(html, /id="spTitle"[^>]*value="Bridges Industrial Scheduling"/);
  assert.match(html, /<span class="ev-code sp-addr" id="spAddrHint">bridgesindustrial\.<wbr>sharepoint\.<wbr>com\/<wbr>sites\/<wbr>Bridges<wbr>Industrial<wbr>Scheduling<\/span><\/p>/, 'breaks only after a dot or a slash, or between the words of the name');
  assert.match(html, /<dt>Owner<\/dt><dd>You, support@<wbr>bridgesindust\.<wbr>com<\/dd>/);
  assert.match(html, /<dt>Also admins, once it is ready<\/dt><dd>cam@<wbr>bridgesindust\.<wbr>com<\/dd>/);
  assert.doesNotMatch(html, /id="spOwner"/, 'the owner is the maker, never typed');
  assert.match(html, /data-env-action="sp-preview"[\s\S]*Show me what will be made/);
});

test('before the tenant approves SharePoint: whoever can approve sees only that; anyone else sees nothing to press', async () => {
  const owner = await card({ answer: { check: { ...READY, approved: false }, sites: [], ...OWNER } });
  assert.match(owner, /data-env-action="sp-approve"[\s\S]*Approve PragOptics for SharePoint/);
  assert.doesNotMatch(owner, /data-env-action="sp-(preview|name|ask|mode)"/);
  for (const who of [MEMBER, DEVELOPER]) {
    const html = await card({ role: 'member', answer: { check: { ...READY, approved: false }, sites: [], ...who } });
    assert.doesNotMatch(html, CONTROLS, 'no controls');
    assert.match(html, /has not approved PragOptics for SharePoint yet/);
  }
});

test('a member without the role reads the sites and opens them, with nothing to press: no form, no ask, no add, no admin, no take off', async () => {
  const none = await card({ role: 'member', answer: { check: READY, sites: [], ...MEMBER } });
  assert.doesNotMatch(none, CONTROLS);
  const html = await card({ role: 'member', answer: { check: READY, sites: [SITE()], ...MEMBER } });
  assert.doesNotMatch(html, CONTROLS);
  assert.match(html, /href="https:\/\/bridgesindustrial\.sharepoint\.com\/sites\/Ops" target="_blank" rel="noopener noreferrer"/);
});

test('a role holder whose account is not ready is told why and where to fix it; nothing to make yet', async () => {
  const html = await card({ role: 'developer', answer: { check: READY, sites: [], ...DEVELOPER, you: { ok: false, code: 'SP_ACCOUNT_OFF', upn: 'dev@bridgesindust.com', why: 'Sign-in is turned off for dev@bridgesindust.com in Microsoft. Your tenant\'s administrator turns it on in the Microsoft 365 admin center.' } } });
  assert.match(html, /class="acct-error">Sign-in is turned off for dev@<wbr>bridgesindust\.<wbr>com in Microsoft\. Your tenant's administrator turns it on in the Microsoft 365 admin center\.</, 'the address breaks, the sentence never does');
  assert.match(html, /data-env-action="sp-licensing"/);
  assert.doesNotMatch(html, /data-env-action="sp-preview"/);
});

test('a site being made, then ready: the Shipping parts; its owner and admins; Open; the owner alone adds an admin; never a delete on these views', async () => {
  const making = await card({ answer: { check: READY, sites: [SITE({ status: 'provisioning', admins: [], pending: ['cam@bridgesindust.com'] })], ...OWNER } });
  assert.match(making, /class="shipment-status"[\s\S]*Making the site/);
  assert.match(making, /class="shipment-progress sp-progress"/);
  const ready = await card({ answer: { check: READY, sites: [SITE({ pending: ['support2@bridgesindust.com'] })], ...OWNER } });
  assert.match(ready, /<h4>Ready<\/h4>/);
  assert.match(ready, /<dt>Owner<\/dt><dd>support@<wbr>bridgesindust\.<wbr>com<\/dd>/);
  // one admin per line; the ones not added are their own fact, never a run-on line (Cameron 2026-12-18: "a fucking jumbled ass sentence with no structure")
  assert.match(ready, /<dt>Admins<\/dt><dd>cam@<wbr>bridgesindust\.<wbr>com<\/dd>/);
  assert.match(ready, /<dt>Admins not added yet<\/dt><dd>support2@<wbr>bridgesindust\.<wbr>com<\/dd>/, 'a ready site\'s waiting admins were not added');
  assert.match(ready, /<ol class="shipment-progress sp-progress"/, 'the two steps span the card');
  assert.match(ready, /<div class="is-wide"><dt>Address<\/dt>[\s\S]*<div class="is-wide"><dt>Owner<\/dt>/, 'on a phone the long facts take the whole row');
  assert.match(ready, /id="spAdmin"[\s\S]*data-env-action="sp-admin"[^>]*data-url="https:\/\/bridgesindustrial\.sharepoint\.com\/sites\/Ops"/);
  const dev = await card({ role: 'developer', answer: { check: READY, sites: [SITE()], ...DEVELOPER } });
  assert.doesNotMatch(dev, /data-env-action="sp-admin"/, 'adding an admin is the owner\'s');
  assert.match(dev, /data-env-action="sp-add"/);
  for (const html of [making, ready]) assert.doesNotMatch(html, /delete|remove|trash/i);
});

test('a site gone from SharePoint shows as gone; a role holder takes it off the list (asked twice); a member cannot', async () => {
  const html = await card({ answer: { check: READY, sites: [SITE({ status: 'not-found', pending: ['it@bridgesindust.com'] })], ...OWNER } });
  assert.match(html, /<h4>Gone from SharePoint<\/h4>/);
  assert.match(html, /<dt>Admins never added<\/dt><dd>it@<wbr>bridgesindust\.<wbr>com<\/dd>/, 'a gone site never gets its waiting admins');
  assert.match(html, /data-env-action="sp-forget"[^>]*data-url="https:\/\/bridgesindustrial\.sharepoint\.com\/sites\/Ops"[\s\S]*Take it off this list/);
  assert.match(html, /touches only PragOptics: nothing is sent to SharePoint/);
  const member = await card({ role: 'member', answer: { check: READY, sites: [SITE({ status: 'not-found' })], ...MEMBER } });
  assert.match(member, /Gone from SharePoint/);
  assert.doesNotMatch(member, CONTROLS);
});

test('leaving a field never repaints the card (the next click would land on a replaced button); the address follows the name in place', async () => {
  await card({ answer: { check: READY, sites: [], ...OWNER } });
  let painted = 0;
  const host = { set innerHTML(_v) { painted += 1; }, get innerHTML() { return ''; } };
  const els = { evSharePoint: host, spTitle: { id: 'spTitle', value: 'Field Ops' }, spAddrHint: { innerHTML: '' } };
  const keep = globalThis.document;
  globalThis.document = { getElementById: (id) => els[id] || null };
  try {
    assert.equal(sharePointChange({ target: els.spTitle }), true);
    assert.equal(painted, 0, 'no repaint');
    assert.equal(els.spAddrHint.innerHTML, 'bridgesindustrial.<wbr>sharepoint.<wbr>com/<wbr>sites/<wbr>Field<wbr>Ops');
    // emptying the name empties it: it kept the last name, and the window would have made that site (the live check, 2026-12-18)
    els.spTitle.value = '';
    sharePointChange({ target: els.spTitle });
    assert.equal(els.spAddrHint.innerHTML, 'bridgesindustrial.<wbr>sharepoint.<wbr>com/<wbr>sites/<wbr>Your<wbr>Site');
  } finally { globalThis.document = keep; }
  assert.equal(sharePointAction('not-ours', {}), false);
});

test('a long address or name never breaks inside a word on a phone, and never pushes the window wider: the window before the one press (2026-12-18, measured at 375 pixels with enterprise-length names)', async () => {
  await card({ answer: { check: READY, sites: [], ...OWNER } });
  const { previewHtml } = await import('../src/account/sharePointCard.js');
  const html = previewHtml({ title: 'Bridges Industrial Services Scheduling and Dispatch', url: 'https://bridgesindustrialservices.sharepoint.com/sites/BridgesIndustrialServicesSchedulingandDispatch', kind: 'team', owner: 'operations.manager@bridgesindustrialservices.com', admins: ['it.administrator@bridgesindustrialservices.com'] });
  assert.match(html, /<p>Owned by operations\.<wbr>manager@<wbr>bridgesindustrialservices\.<wbr>com\. Nothing that exists is changed or deleted\.<\/p>/);
  assert.match(html, /<dt>Address<\/dt><dd>\/<wbr>sites\/<wbr>Bridges<wbr>Industrial<wbr>Services<wbr>Schedulingand<wbr>Dispatch<\/dd>/);
  assert.match(html, /<dt>Also admins, once it is ready<\/dt><dd>it\.<wbr>administrator@<wbr>bridgesindustrialservices\.<wbr>com<\/dd>/);
  const two = previewHtml({ title: 'Ops', url: 'https://x.sharepoint.com/sites/Ops', kind: 'team', owner: 'a@x.com', admins: ['b@x.com', 'c@x.com'] });
  assert.match(two, /<dd>b@<wbr>x\.<wbr>com<br>c@<wbr>x\.<wbr>com<\/dd>/, 'one admin per line');
});

test('the fact titles and the step labels are not faint: full text colour, semibold, in both the SharePoint card and the Shipping window that share them (Cameron 2026-12-18: "so faint its dismissible visually"); the SharePoint card\'s two steps span its width', () => {
  const css = readFileSync(new URL('../css/views/environment.css', import.meta.url), 'utf8');
  assert.match(css, /\.shipment-facts dt \{ color: var\(--ink\); font-weight: 600;/);
  assert.match(css, /\.shipment-progress \.is-complete \{ color: var\(--ink\); font-weight: 600; \}/);
  assert.match(css, /\.shipment-progress\.sp-progress \{ grid-template-columns: minmax\(0, 1fr\) 26px; \}/);
});

test('every site has its own row, the newest open with its details; pressing a row opens it; adding a site keeps the rows and opens the form below them (Cameron 2026-12-18: "WHERE IS THE SITE I ALREADY MADE")', async () => {
  const OLD = SITE({ url: 'https://bridgesindustrial.sharepoint.com/sites/Old', title: 'Old', at: '2026-12-17' });
  const NEW = SITE({ url: 'https://bridgesindustrial.sharepoint.com/sites/Ops', title: 'Ops', at: '2026-12-18' });
  const html = await card({ answer: { check: READY, sites: [OLD, NEW], ...OWNER } });
  assert.equal((html.match(/class="lic-item /g) || []).length, 2, 'one row per site');
  assert.match(html, /<div class="lic-item ">[\s\S]*?data-env-action="sp-open" data-url="https:\/\/bridgesindustrial\.sharepoint\.com\/sites\/Old"[\s\S]*?<span class="lic-item-name">Old<\/span>[\s\S]*?Details/);
  assert.match(html, /<div class="lic-item is-open">[\s\S]*?<span class="lic-item-name">Ops<\/span>[\s\S]*?Hide details[\s\S]*?<h4>Ready<\/h4>/, 'the newest open');
  assert.match(html, /<span class="lic-state is-verified">Ready<\/span>/);
  sharePointAction('sp-open', { dataset: { url: OLD.url } });
  const after = sharePointHtml();
  assert.match(after, /<div class="lic-item is-open">[\s\S]*?<span class="lic-item-name">Old<\/span>/, 'pressing a row opens it');
  assert.equal((after.match(/class="lic-item is-open"/g) || []).length, 1, 'one open at a time');
  sharePointAction('sp-add', {});
  const adding = sharePointHtml();
  assert.equal((adding.match(/class="lic-item /g) || []).length, 2, 'the rows stay while adding');
  assert.match(adding, /class="lic-list"[\s\S]*id="spTitle"/, 'the form below the rows');
});

test('a site being made, and one gone from SharePoint, are rows marked by the platform\'s own state tags', async () => {
  const making = await card({ answer: { check: READY, sites: [SITE({ status: 'provisioning' })], ...OWNER } });
  assert.match(making, /<span class="lic-state is-pending">Being made<\/span>[\s\S]*Making the site/);
  const gone = await card({ answer: { check: READY, sites: [SITE({ status: 'not-found' })], ...OWNER } });
  assert.match(gone, /<span class="lic-state is-bad">Gone from SharePoint<\/span>/);
});

test('found on the live walk of 2026-12-18: the address follows the name as it is typed; a site made says when it is ready; the next form starts with no name; naming a site already on the list says so', async () => {
  // the Environment tab hands typing to the card, not only leaving the field (the address read .../sites/YourSite while the name was typed)
  const env = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8');
  assert.match(env, /addEventListener\('input', \(e\) => \{\s*(\/\/[^\n]*\s*)?if \(sharePointChange\(e\)\) return;/);
  const ctx = (apiFetch) => setSharePointContext({ escapeHtml: esc, fmtDate: String, friendlyError: (_e, s) => s, apiFetch },
    { url: (p) => p, body: (o) => JSON.stringify(o), myRole: () => 'owner', lane: () => 'live', view: () => ({ tenant: { name: 'Bridges Industrial Scheduling' } }) });
  // a site SharePoint made ready at once: the card said "SharePoint is making the site." under two Ready sites
  const sites = [SITE()];
  resetSharePoint();
  ctx(async (_url, o) => { if (o?.method === 'POST') { sites.push(SITE({ url: 'https://bridgesindustrial.sharepoint.com/sites/WalkTest', title: 'Walk Test' })); return { ok: true, site: sites[1] }; } return { check: READY, sites: [...sites], ...OWNER }; });
  await loadSharePoint();
  await makeSite();
  const after = sharePointHtml();
  assert.match(after, /Made\. The site is ready\./);
  assert.doesNotMatch(after, /SharePoint is making the site/);
  // the next Add a site starts with no name (it offered the name of the site just made, which would collide)
  sharePointAction('sp-add', {});
  assert.match(sharePointHtml(), /id="spTitle" type="text" maxlength="120" value=""/);
  // naming a site already on the list: it said "Read and added", though nothing was read or added
  const listed = SITE();
  resetSharePoint();
  ctx(async (_url, o) => (o?.method === 'POST' ? { ok: true, site: listed } : { check: READY, sites: [listed], ...OWNER }));
  await loadSharePoint();
  sharePointAction('sp-name', {});
  for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0));
  assert.match(sharePointHtml(), /That site is already on this list\./);
});

// WHAT MICROSOFT ANSWERED, FOR THE PLATFORM'S OWN PEOPLE (Cameron, 2026-12-27: a customer's card read "Microsoft could not be read right now" and nothing said why:
// "why is that erroring, if you dont know add the shit needed"). The backend sends Microsoft's own line (providerSaid) to an Agent and to the platform's owner only;
// the card shows it under the plain sentence when it is there, and shows nothing more when it is not.
test('the card that could not be read shows what Microsoft answered when the backend sends it, and only then', async () => {
  const refused = (more = {}) => Object.assign(new Error('502'), { status: 502, data: { error: 'Microsoft could not be read right now. Try again in a moment.', code: 'MS_UNAVAILABLE', ...more } });
  const staff = await card({ error: refused({ providerSaid: 'AADSTS000000: An example <of> an answer.' }), role: 'agent' });
  assert.match(staff, /could not be read/); assert.match(staff, /Microsoft could not be read right now\. Try again in a moment\./);
  assert.match(staff, /What Microsoft answered, shown to an Agent and to PragOptics only: AADSTS000000: An example &lt;of&gt; an answer\./);
  const customer = await card({ error: refused(), role: 'owner' }); assert.match(customer, /Microsoft could not be read right now/); assert.doesNotMatch(customer, /What Microsoft answered|AADSTS/);
  const fine = await card({ answer: { check: READY, sites: [], ...OWNER } }); assert.doesNotMatch(fine, /What Microsoft answered/, 'a card that reads again carries no old answer');
});

// A TENANT WITH NO SHAREPOINT (Cameron, 2026-12-27; a customer's tenant holds a mailbox license only and her card read a red "Microsoft could not be read right now. Try
// again in a moment." on every load: "THE CARD SHOULD BE MORE INTUITIVE IN THE ERROR MESSAGE ... AND IT SHOULD STEER TOWARD WHAT SHE OR WHOEVER IT IS, WOULD NEED WHEN THEY
// RUN INTO AN ISSUE, STOP OBFUSCATING THIS FUCKING PLATFORM"). The backend now answers the fact (check.sharePoint false); the card says it, says what adds SharePoint, and
// gives the way there. No red error, nothing to approve, nothing to make.
test('a tenant with no SharePoint: the card says so, says what adds it, and opens Licensing; no error, no approval, no site controls', async () => {
  const NONE = { tenant: true, approved: false, host: '', sharePoint: false };
  const owner = await card({ answer: { check: NONE, sites: [], ...OWNER, you: null, backups: [] } });
  assert.match(owner, /your tenant has no SharePoint/); assert.match(owner, /Your Microsoft tenant has no SharePoint yet\. SharePoint comes with a Microsoft 365 license that includes it\. Buy one on the Licensing tab\. When your tenant has SharePoint, this card shows the next step\./);
  assert.match(owner, /data-env-action="sp-licensing"[^>]*>(?:<[^>]+>|\s)*Open Licensing/); assert.match(owner, /Your tenant has SharePoint/);
  assert.doesNotMatch(owner, /acct-error|could not be read|Try again|Approve PragOptics for SharePoint|sp-approve|sp-make|Make a new site/);
  const member = await card({ answer: { check: NONE, sites: [], ...MEMBER }, role: 'member' });
  assert.match(member, /The owner buys one on the Licensing tab\./); assert.doesNotMatch(member, /sp-licensing|Buy one on the Licensing tab|acct-error/);
  const agent = await card({ answer: { check: NONE, sites: [], canManage: true, canApprove: true, isOwner: false, you: null, backups: [] }, role: 'agent' });
  assert.match(agent, /The owner buys one on the Licensing tab\./); assert.match(agent, /sp-licensing/, 'an Agent can open Licensing, where they ask the owner');
});
