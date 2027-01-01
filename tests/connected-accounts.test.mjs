// Connected accounts, drawn by the page's own code (2026-12-24, PO-0044): the card's list is the panel's one list, an
// account's tag, its group and the card's count come from one rule, and what a row says stands under that row.
// The rows below are in the shapes the service stores (auth/connectionBroker.js view(), and each provider's own functions).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { shippoCanBuy, shippoConnectionWords } from '../src/account/shippoConnection.js';
import { isManagedPrintful, printfulConnectionWords } from '../src/account/printfulConnection.js';
import { microsoftWriteAccess } from '../src/account/microsoftWriteAccess.js';
import { googleStanding, googleIdentity, googleStep } from '../src/account/googleWalk.js';
import { supplierLinkCaption, supplierContactLine, shopifyManagedBy } from '../src/account/shopifySupplier.js';
import { connectionCounts, connectionsListHtml, CONNS_LIST } from '../src/account/customerLists.js';
import { ico, iconBtn, leadBtn, stateLead, stateIcon } from '../src/account/cards.js';
import { keepSideways, listHost } from '../src/account/listControls.js';
import { esc, countWord } from '../src/ui/words.js';

const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const slice = (from, to) => { const a = source.indexOf(from); assert.ok(a >= 0, 'found ' + from); const b = source.indexOf(to, a); assert.ok(b > a, 'found ' + to); return source.slice(a, b); };

/** The connections part of the page, whole, over the rows given: what it draws for this role. */
function page(rows, { role = 'owner', ev = {} } = {}) {
  const state = { connections: rows, connProviders: [], connDraft: {}, connArm: '', connRow: '', connAct: '', connBusy: false, connTesting: '', connConfirming: '', rowNote: null, shopifyLink: '', shopifyLinkId: '', shopifyContact: null, printfulStoreNaming: true, printfulNaming: '', lane: 'live', ...ev };
  const run = vm.runInNewContext(`${slice('const PROVIDER_ICON =', '\nfunction connectionsHtml()')}
    ({ rowsHtml: connRowsHtml, steps: connStepsHtml, actions: connActionsHtml, standing: connStanding, tag: connStatusTag, kind: connKindWords, identity: connIdentity, under: connUnderRow })`, {
    ev: state, D: { escapeHtml: esc, fmtDate: v => 'D:' + String(v).slice(0, 10), fmtDay: v => 'D:' + String(v).slice(0, 10) }, canManageConnections: () => ['owner', 'admin', 'agent'].includes(role), myRole: () => role, googleStanding, googleIdentity, googleStep, sessionVersion: () => 1,
    cap: s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1), joinWords: xs => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1)),
    isManagedPrintful, printfulConnectionWords, shippoConnectionWords, shippoCanBuy, shopifyManagedBy, supplierLinkCaption, supplierContactLine, microsoftWriteAccess, connectionsListHtml, connectionCounts, ico, iconBtn, leadBtn, stateLead, stateIcon
  });
  return { ...run, ev: state };
}

const day = '2026-12-02T10:00:00.000Z';
const row = (id, provider, status, detail = {}, more = {}) => ({ id, provider, status, label: `Label ${id}`, hint: '', lane: 'live', verifiedAt: day, lastError: '', fields: {}, detail, ...more });
const canBuy = { managed: 'shippo-connect', oauthStage: 'connected', oauthMode: 'discover', identityVerified: true, shippoAccountId: 'a1', confirmedAccountId: 'a1', shippoAccountEmail: 'ship@x.test', confirmedAccountEmail: 'ship@x.test', carrierAccounts: 3 };

/** Every state the service stores, with the group a person must find it in and the word its tag must carry. */
const STATES = [
  ['a pasted key that works', row('key', 'openai', 'ACTIVE', {}, { hint: '9f2c' }), 'connected', 'verified'],
  ['a pasted key its provider refuses', row('keybad', 'openai', 'REJECTED', {}, { lastError: 'OpenAI refused the key.' }), 'off', 'rejected'],
  ['a pasted Microsoft credential: nothing reads through it', row('mskey', 'microsoft', 'ACTIVE', {}), 'waiting', 'not used'],
  ['GitHub, the app installed', row('gh', 'github', 'ACTIVE', { managed: 'github-app', login: 'harbor', installationId: '5' }), 'connected', 'connected'],
  ['GitHub, started and never finished', row('gh1', 'github', 'PENDING', { managed: 'github-app', nonce: 'n' }), 'waiting', 'not installed yet'],
  ['GitHub, declined there', row('gh2', 'github', 'PENDING', { managed: 'github-app', declined: true }, { lastError: 'You did not finish installing the PragOptics app at GitHub. Nothing was connected.' }), 'waiting', 'declined'],
  ['GitHub, not confirmed', row('gh3', 'github', 'PENDING', { managed: 'github-app', failed: true }, { lastError: 'GitHub did not confirm the installation: timeout' }), 'waiting', 'not installed yet'],
  ['GitHub, the installation on hold', row('gh4', 'github', 'PENDING', { managed: 'github-app', login: 'harbor', installationId: '5' }, { lastError: 'The installation is suspended at GitHub.' }), 'off', 'suspended'],
  ['GitHub, the app removed there', row('gh5', 'github', 'REJECTED', { managed: 'github-app', uninstalled: true, installationId: '5' }, { lastError: 'The PragOptics app was removed from this GitHub account.' }), 'off', 'removed at GitHub'],
  ['Google, connected', row('go', 'google', 'ACTIVE', { managed: 'google-oauth', email: 'o@x.test', projectId: 'p-1' }), 'connected', 'connected'],
  ['Google, not signed in', row('go1', 'google', 'PENDING', { managed: 'google-oauth', email: '', projectId: '' }), 'waiting', 'waiting for you at Google'],
  ['Google, signed in and not set up yet', row('go2', 'google', 'PENDING', { managed: 'google-oauth', email: 'o@x.test', projectId: '' }), 'waiting', 'not finished'],
  ['Google, a payment method is missing there', row('go5', 'google', 'PENDING', { managed: 'google-oauth', email: 'o@x.test', setup: { stage: 'billing', stop: { kind: 'billing' }, made: true, name: 'PragOptics assistants' } }), 'waiting', 'needs a payment method'],
  ['Google, its credit used up', row('go6', 'google', 'ACTIVE', { managed: 'google-oauth', email: 'o@x.test', projectId: 'p-1', setup: { stage: 'answer', stop: { kind: 'credit' } } }, { lastError: 'Google wants its first credit.' }), 'off', 'not answering'],
  ['Google, declined', row('go3', 'google', 'PENDING', { managed: 'google-oauth', declined: true }, { lastError: 'You declined at Google. Nothing was connected.' }), 'waiting', 'declined'],
  ['Google, the permission ended', row('go4', 'google', 'REJECTED', { managed: 'google-oauth', email: 'o@x.test', disconnected: true }, { lastError: "Google no longer accepts this connection's permission." }), 'off', 'disconnected'],
  ['Shopify, approved', row('sh', 'shopify', 'ACTIVE', { managed: 'shopify-supplier', name: 'Harbor', shop: 'harbor.myshopify.com', productCount: 4 }), 'connected', 'connected'],
  ['Shopify, the supplier has not answered', row('sh1', 'shopify', 'PENDING', { managed: 'shopify-supplier', shop: 'harbor.myshopify.com' }), 'waiting', 'waiting for the supplier'],
  ['Shopify, your own store', row('sh2', 'shopify', 'PENDING', { managed: 'shopify-supplier', managedBy: 'self', shop: 'mine.myshopify.com' }), 'waiting', 'waiting for your approval'],
  ['Shopify, disconnected', row('sh3', 'shopify', 'REJECTED', { managed: 'shopify-supplier', disconnected: true }, { lastError: 'The supplier removed PragOptics.' }), 'off', 'disconnected'],
  ['Shippo, able to buy labels', row('sp', 'shippo', 'ACTIVE', canBuy), 'connected', 'connected'],
  ['Shippo, the account not confirmed', row('sp1', 'shippo', 'ACTIVE', { ...canBuy, confirmedAccountId: '', requiresAccountConfirmation: true }), 'waiting', 'confirmation needed'],
  ['Shippo, the authorization failed', row('sp2', 'shippo', 'PENDING', { managed: 'shippo-connect', oauthStage: 'failed', failed: true }, { lastError: 'Shippo refused the code.' }), 'waiting', 'authorization failed'],
  ['Shippo, kept for its labels', row('sp3', 'shippo', 'ACTIVE', { ...canBuy, historyOnly: true }), 'history', 'label history only'],
  ['Stripe, payments and payouts', row('st', 'stripe', 'ACTIVE', { managed: 'stripe-connect', chargesEnabled: true, payoutsEnabled: true }), 'connected', 'active'],
  ['Stripe, payments only', row('st1', 'stripe', 'ACTIVE', { managed: 'stripe-connect', chargesEnabled: true, payoutsEnabled: false, due: ['external_account'] }), 'connected', 'payments on'],
  ['Stripe, something is asked for', row('st2', 'stripe', 'PENDING', { managed: 'stripe-connect', due: ['external_account'] }), 'waiting', 'action needed'],
  ['Stripe, in review', row('st3', 'stripe', 'PENDING', { managed: 'stripe-connect', detailsSubmitted: true }), 'waiting', 'in review'],
  ['Stripe, setup left halfway', row('st4', 'stripe', 'PENDING', { managed: 'stripe-connect' }), 'waiting', 'setup incomplete'],
  ['Stripe, rejected there', row('st5', 'stripe', 'REJECTED', { managed: 'stripe-connect' }, { lastError: 'Stripe rejected this account (rejected.fraud).' }), 'off', 'rejected'],
  ['Twilio, authorized', row('tw', 'twilio', 'ACTIVE', { managed: 'twilio-connect', friendlyName: 'Shop', accountSid: 'AC1', type: 'Full' }), 'connected', 'connected'],
  ['Twilio, not authorized yet', row('tw1', 'twilio', 'PENDING', { managed: 'twilio-connect' }), 'waiting', 'not authorized'],
  ['Twilio, suspended there', row('tw2', 'twilio', 'PENDING', { managed: 'twilio-connect', accountSid: 'AC1', status: 'suspended' }, { lastError: 'Twilio suspended this account.' }), 'off', 'suspended'],
  ['Printful, connected', row('pf', 'printful', 'ACTIVE', { managed: 'printful-connect', storeId: '9', storeName: 'Shop' }), 'connected', 'connected'],
  ['Printful, waiting', row('pf1', 'printful', 'PENDING', { managed: 'printful-connect' }), 'waiting', 'waiting for authorization'],
  ['Printful, disconnected', row('pf2', 'printful', 'REJECTED', { managed: 'printful-connect', disconnected: true }, { lastError: 'Printful no longer accepts it.' }), 'off', 'disconnected'],
  ['Microsoft 365, connected', row('ms', 'microsoft', 'ACTIVE', { managed: 'microsoft-connect', org: 'Harbor', account: 'o@x.test' }), 'connected', 'connected'],
  ['Microsoft 365, its administrator must approve', row('ms1', 'microsoft', 'PENDING', { managed: 'microsoft-connect', needsApproval: true }), 'waiting', 'needs your Microsoft administrator'],
  ['Microsoft 365, PragOptics is approving', row('ms2', 'microsoft', 'PENDING', { managed: 'microsoft-connect', needsApproval: true, platformApproving: true }), 'waiting', 'PragOptics is approving'],
  ['Microsoft 365, the permission ended', row('ms3', 'microsoft', 'REJECTED', { managed: 'microsoft-connect', disconnected: true }, { lastError: 'Sign in again.' }), 'off', 'disconnected'],
  ['any provider, after the account closed', row('cl', 'stripe', 'CLOSED', { managed: 'stripe-connect' }), 'closed', 'deleted when the account closed'],
  ['a standing this page does not know', row('un', 'openai', 'HELD', {}), 'waiting', 'held']
];

test('every state the service stores is in the right group with its own word, and nothing unfinished ever reads verified or connected', () => {
  const p = page(STATES.map(s => s[1]));
  for (const [what, c, state, word] of STATES) {
    const got = p.standing(c); assert.deepEqual([got.state, got.word], [state, word], what);
    const tag = p.tag(c); assert.ok(tag.includes(`>${word}</span>`), `${what}: ${tag}`);
    // the colour never contradicts the group; two waiting states are red because something went wrong or is asked for
    const colour = /acct-tag is-(\w+)/.exec(tag)[1];
    const red = ['action needed', 'authorization failed'].includes(word);
    assert.equal(colour, red ? 'bad' : { connected: 'verified', waiting: 'pending', off: 'bad', history: 'quiet', closed: 'quiet' }[state], what);
  }
});

test('an account that is not connected says why under its row, whoever its provider is', () => {
  const p = page(STATES.map(s => s[1]));
  for (const [what, c, state] of STATES) {
    if (state === 'connected' || state === 'closed') continue;
    const said = p.under(c).filter(u => u.html).map(u => u.html).join(' ');
    assert.ok(said, `${what}: something is said under it`);
    if (c.lastError) assert.equal(said.split(esc(c.lastError)).length - 1, 1, `${what}: the reason, once`);
  }
  assert.equal([...p.under(STATES[0][1])].filter(u => u.html).length, 0, 'a working account with no step of its own has nothing under it');
});

test('the accounts are one list: what stopped working first, then what waits, then what works; a filter for each with its count, and one line that counts the same way', () => {
  const rows = [STATES[0][1], row('w1', 'github', 'PENDING', { managed: 'github-app' }), row('b1', 'openai', 'REJECTED', {}, { lastError: 'Refused.' }), row('h1', 'shippo', 'ACTIVE', { ...canBuy, historyOnly: true }), row('w2', 'google', 'PENDING', { managed: 'google-oauth' })];
  const p = page(rows), html = p.rowsHtml();
  assert.deepEqual([...html.matchAll(/<h5>([^<]+) <span>(\d+)<\/span><\/h5>/g)].map(m => `${m[1]} ${m[2]}`), ['Not working 1', 'Waiting 2', 'Connected 1', 'History only 1']);
  const filters = /<div class="ev-label-filter"[^>]*>(.*?)<\/div>/s.exec(html)[1];
  assert.deepEqual([...filters.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(m => m[1]), ['Not working (1)', 'Waiting (2)', 'Connected (1)', 'History only (1)', 'All (5)']);
  assert.match(filters, new RegExp(`data-list="${CONNS_LIST}"`), 'the panel\'s one handler answers them');
  const stateOf = c => p.standing(c).state;
  assert.equal(connectionCounts(rows, stateOf), '1 connected, 2 waiting, 1 not working, 1 history only');
  assert.equal(connectionCounts([rows[1]], stateOf), '0 connected, 1 waiting', 'nothing connected is said too');
  assert.equal(connectionCounts([row('c', 'stripe', 'CLOSED')], stateOf), '1 deleted', 'after the account closed nothing is called waiting');
  const h = { fmtDate: v => v, kind: () => 'k', identity: () => '', status: () => '', actions: () => '', mark: () => '' };
  const one = connectionsListHtml({ rows, stateOf, filter: 'waiting', h });
  assert.equal((one.match(/data-row="/g) || []).length, 2); assert.doesNotMatch(one, /Label key|Label b1/);
  assert.match(connectionsListHtml({ rows: [rows[0]], stateOf, filter: 'off', h }), /No account is in this state now\./, 'a filter whose last account moved on says so and stays on its button');
  assert.equal((connectionsListHtml({ rows, stateOf, filter: 'nonsense', h }).match(/data-row="/g) || []).length, 5);
});

test('a row keeps its columns, its worded buttons and its place for a link from another card; a card shows the same facts and lines', () => {
  const c = STATES.find(s => s[0].startsWith('Stripe, something'))[1], p = page([c]);
  const table = p.rowsHtml();
  assert.match(table, /<table class="adm-table ev-label-table">/, 'the panel\'s one table, with no exception of its own');
  assert.deepEqual([...table.matchAll(/<th[^>]*>(?:<span class="sr-only">)?([^<]+)/g)].map(m => m[1]), ['Account', 'Status', 'Identity', 'Checked', 'Actions']);
  assert.match(table, /<tr data-row="stripe">/);
  assert.match(table, /<tr class="ev-note-row" data-under="needs"><td colspan="5"><div class="ev-subrow"><div class="ev-conn-needs">Stripe needs a bank account for payouts\./);
  assert.match(table, /D:2026-12-02/); assert.match(table, /Stripe · via PragOptics/);
  const cards = connectionsListHtml({ rows: [c], stateOf: x => p.standing(x).state, view: 'cards', h: { fmtDate: v => v, kind: p.kind, identity: p.identity, status: p.tag, actions: () => '<span class="act-row"><button>x</button></span>', under: p.under, mark: () => '' } });
  assert.match(cards, /<article class="ev-label-card" data-row="stripe">/); assert.match(cards, /<div class="ev-label-card-under" data-under="needs"><div class="ev-conn-needs">Stripe needs/);
  assert.doesNotMatch(cards, /<t[rd][ >]/, 'no table piece is left inside a card');
  assert.match(cards, /<dt>Kind<\/dt><dd>Stripe · via PragOptics<\/dd>/); assert.ok(cards.indexOf('ev-label-card-under') < cards.indexOf('ev-label-card-foot'), 'the line stands above the buttons');
});

test('the step an account needs stands on the line under its row, beside the sentence that asks for it; its actions column holds icons and no words', () => {
  const p = page(STATES.map(s => s[1])), step = what => { const c = STATES.find(s => s[0] === what)[1]; return [...p.steps(c).matchAll(/data-env-action="([\w-]+)"[^>]*>.*?<span>([^<]+)<\/span>/g)].map(m => `${m[1]}|${m[2]}`); };
  assert.deepEqual(step('Stripe, something is asked for'), ['conn-stripe-continue|Continue setup']);
  assert.deepEqual(step('Microsoft 365, its administrator must approve'), ['conn-microsoft-approve|Approve for my organization', 'conn-microsoft-start|Sign in at Microsoft']);
  assert.deepEqual(step('GitHub, started and never finished'), ['conn-github-app-start|Install on GitHub']);
  for (const what of ['Google, signed in and not set up yet', 'Google, a payment method is missing there', 'Google, its credit used up']) assert.deepEqual(step(what), ['conn-google-walk|Go on']);
  assert.deepEqual(step('Google, connected'), []);
  assert.deepEqual(step('Google, not signed in'), ['conn-google-start|Sign in at Google']);
  assert.deepEqual(step('Shopify, the supplier has not answered'), ['conn-shopify-show|Supplier link']);
  assert.deepEqual(step('Shopify, approved'), ['conn-shopify-sync|Sync products', 'conn-shopify-testorder|New order']);
  assert.deepEqual(step('Twilio, not authorized yet'), ['conn-twilio-start|Authorize at Twilio']);
  assert.deepEqual(step('Printful, waiting').slice(0, 1), ['conn-printful-start|Authorize at Printful']);
  for (const [what, c, state] of STATES) {
    const icons = p.actions(c), buttons = (icons.match(/<button/g) || []).length;
    assert.equal(buttons, state === 'closed' ? 0 : c.provider === 'printful' ? 3 : 2, `${what}: its check and its removal, and the name of a store that can have one`); assert.doesNotMatch(icons, /<span>/, `${what}: no worded button in the actions column`);
    const line = p.under(c).find(u => u.kind === 'needs'); assert.ok(line.html.includes(p.steps(c)), `${what}: its steps are on its line`);
  }
  assert.match(page([STATES.find(s => s[0].startsWith('Microsoft 365, its'))[1]]).rowsHtml(), /data-under="needs"><td colspan="5"><div class="ev-subrow"><div class="ev-conn-needs">.*?<\/div><span class="act-row">.*?Approve for my organization/s);
});

test('only the owner, an admin or the agent get buttons; a member and a viewer read the same rows without one', () => {
  const rows = STATES.map(s => s[1]);
  for (const role of ['owner', 'admin', 'agent']) {
    const html = page(rows, { role }).rowsHtml();
    assert.equal((html.match(/data-env-action="conn-remove"/g) || []).length, rows.length - 1, `${role}: every row but the deleted one`);
  }
  for (const role of ['member', 'viewer']) {
    const p = page(rows, { role }), html = p.rowsHtml(); assert.doesNotMatch(html, /data-env-action="conn-/, role); assert.equal((html.match(/<tr data-row|<tr class="ev-muted-row" data-row/g) || []).length, rows.length);
    assert.doesNotMatch(html, /ev-actions-(head|cell)/, `${role}: no empty column stands over the others`); assert.match(html, /<td colspan="4">/); assert.doesNotMatch(html, /colspan="5"/);
    for (const [what, c, state] of STATES) assert.equal(p.under(c).some(u => /The owner or an admin takes care of this/.test(u.html)), ['waiting', 'off'].includes(state), `${role}: ${what}`);
  }
  assert.doesNotMatch(page(rows).rowsHtml(), /takes care of this/, 'the owner has the button itself');
});

test('a row says how the account is connected: a pasted key by its last letters, a sign-in by whose door it came through', () => {
  const p = page(STATES.map(s => s[1])), kind = what => p.kind(STATES.find(s => s[0] === what)[1]);
  assert.equal(kind('a pasted key that works'), 'OpenAI · key ••••9f2c'); assert.equal(kind('Google, connected'), 'Google · via PragOptics', 'a Google sign-in has no key'); assert.equal(kind('GitHub, the app installed'), 'GitHub · via PragOptics');
  assert.equal(kind('Shopify, approved'), 'Shopify · supplier'); assert.equal(kind('Shopify, your own store'), 'Shopify · your store');
  assert.match(p.actions(STATES.find(s => s[0] === 'Google, connected')[1]), /aria-label="Check status"/); assert.match(p.actions(STATES[0][1]), /aria-label="Test the credential"/);
});

test('Remove asks on a line of its own under its own row, and only that line removes', () => {
  const rows = [STATES[0][1], row('gh', 'github', 'ACTIVE', { managed: 'github-app', login: 'harbor' })];
  const html = page(rows, { ev: { connArm: 'gh' } }).rowsHtml();
  assert.equal((html.match(/data-under="remove-confirm"/g) || []).length, 1);
  assert.match(html, /data-under="remove-confirm"><td colspan="5"><div class="ev-subrow"><p class="acct-card-note ev-row-note">Remove <b>Label gh<\/b>\?/);
  assert.equal((html.match(/data-confirm="1"/g) || []).length, 1); assert.match(html, /data-env-action="conn-remove-cancel">Keep it/);
  assert.equal((html.match(/is-armed/g) || []).length, 0, 'the trash keeps its own look while the question is open');
  const trash = id => new RegExp(`<button[^>]*aria-label="Remove this connection"[^>]*data-id="${id}"[^>]*>`).exec(html)[0];
  assert.doesNotMatch(trash('gh'), /data-tip/, 'no bubble over the question it opened'); assert.match(trash('key'), /data-tip="Remove this connection"/);
  assert.doesNotMatch(page(rows, { role: 'member', ev: { connArm: 'gh' } }).rowsHtml(), /remove-confirm/);
});

test('a supplier\'s link, a result and a store name each stand under the row they are about, in both views', () => {
  const store = STATES.find(s => s[0].includes('has not answered'))[1], key = STATES[0][1];
  const html = page([key, store], { ev: { shopifyLink: 'https://api.pragoptics.com/x?a=1&b=2', shopifyLinkId: 'sh1', rowNote: { id: 'key', text: 'OpenAI answered.', error: false } } }).rowsHtml();
  const at = (id, kind) => { const start = html.indexOf(`Label ${id}`), end = html.indexOf('data-row="', start); const part = html.slice(start, end < 0 ? undefined : end); return part.includes(`data-under="${kind}"`); };
  assert.ok(at('sh1', 'shopify-link')); assert.ok(!at('key', 'shopify-link')); assert.ok(at('key', 'note')); assert.ok(!at('sh1', 'note'));
  assert.match(html, /<code class="ev-code">https:\/\/api\.pragoptics\.com\/x\?a=1&amp;b=2<\/code>/); assert.match(html, /id="evShopInvite-sh1"/); assert.match(html, /<span>New link<\/span>/);
  const other = row('sh9', 'shopify', 'PENDING', { managed: 'shopify-supplier', shop: 'other.myshopify.com' });
  assert.equal((page([store, other], { ev: { shopifyLink: 'https://x.test/a', shopifyLinkId: 'sh9' } }).rowsHtml().match(/data-under="shopify-link"/g) || []).length, 1, 'a link shown stands under its own account only');
  const naming = row('pf', 'printful', 'ACTIVE', { managed: 'printful-connect', storeId: '9', storeName: 'Old name', requestedStoreName: 'New name' });
  assert.match(page([naming]).rowsHtml(), /data-under="printful-name">.*Chosen name: <b>New name<\/b>/s);
});

// Cameron, 2026-12-29: "just like you added a change store name, instead of making a proper button on the row for the item that it affects and making it an svg button"
test('the name of a Printful store is an icon in its own row, and the check of Shippo says that it repairs', () => {
  const pf = row('pf', 'printful', 'ACTIVE', { managed: 'printful-connect', storeId: '9', storeName: 'A', requestedStoreName: 'A' }), p = page([pf]), acts = p.actions(pf);
  assert.match(acts, /data-env-action="conn-printful-refresh".*data-env-action="conn-printful-name"[^>]*aria-label="Change store name"[^>]*>\s*<svg.*data-env-action="conn-remove"/s, 'between its check and its removal'); assert.equal(p.steps(pf), '', 'and no worded button under the row'); assert.ok(!p.rowsHtml().includes('data-under="needs"'));
  assert.match(page([row('n', 'printful', 'ACTIVE', { managed: 'printful-connect', storeName: 'A' })]).actions(row('n', 'printful', 'ACTIVE', { managed: 'printful-connect', storeName: 'A' })), /aria-label="Name store"/); assert.doesNotMatch(page([pf], { ev: { printfulStoreNaming: false } }).actions(pf), /conn-printful-name/); assert.match(page([pf], { ev: { connBusy: true } }).actions(pf), /data-env-action="conn-printful-name"[^>]*disabled/);
  const sh = row('sh', 'shippo', 'ACTIVE', canBuy); assert.match(page([sh]).actions(sh), /data-env-action="conn-shippo-refresh"[^>]*aria-label="Check with Shippo, and bring the connection back if it was put away"/); assert.match(page([STATES[0][1]]).actions(STATES[0][1]), /aria-label="Test the credential"/);
});

test('an identity the provider gave is safe in the cell and in its tip, and an account with none says so', () => {
  const c = row('x', 'github', 'ACTIVE', { login: 'a"><img src=x onerror=1>' }), html = page([c]).rowsHtml();
  assert.doesNotMatch(html, /<img/); assert.match(html, /title="@a&quot;&gt;&lt;img/);
  assert.match(page([row('y', 'openai', 'ACTIVE')]).rowsHtml(), /<td class="ev-label-fill adm-muted"><span class="adm-muted">—<\/span><\/td>/);
  assert.equal(page([]).identity(row('t', 'twilio', 'PENDING', { managed: 'twilio-connect' })), 'not yet authorized', 'a Twilio account nobody authorized is not an empty cell');
});

// PO-0258, 2026-12-29: the publishable key was asked for in the store's settings only, so nobody gave it, and Cameron's test order went to Stripe's own page
test('Stripe is connected with both of its keys in one form: the second one says that it is optional, only the first is asked for when it is empty, and the row says when both are there', () => {
  const form = vm.runInNewContext(`${slice('function connFieldWords(f)', '\nfunction printfulNameStepHtml(c)')}; connFieldsHtml(p)`, { D: { escapeHtml: esc }, ev: { connDraft: {} }, p: { id: 'stripe', label: 'Stripe', fields: [{ key: 'secretKey', label: 'Secret key', secret: true, hint: 'sk_…' }, { key: 'publishableKey', label: 'Publishable key', secret: false, optional: true, hint: 'pk_…' }] } });
  assert.match(form, /Secret key<\/span>/); assert.match(form, /Publishable key \(optional\)<\/span>/); assert.match(form, /type="password" data-conn-field="secretKey"/); assert.match(form, /type="text" data-conn-field="publishableKey"/);
  const missing = new Function('p', 'fields', slice('  const missing = p.fields.find(', '\n') + '\n return missing;'), p = { fields: [{ key: 'secretKey' }, { key: 'publishableKey', optional: true }] }; assert.equal(missing(p, { secretKey: 'sk_live_x', publishableKey: '' }), undefined); assert.equal(missing(p, { secretKey: '', publishableKey: 'pk_live_x' }).key, 'secretKey');
  const said = detail => page([]).identity(row('st', 'stripe', 'ACTIVE', detail)); assert.equal(said({ accountId: 'acct_1', mode: 'live', publishableKey: 'pk_live_x' }), 'acct_1 · live · both keys'); assert.equal(said({ accountId: 'acct_1', mode: 'test' }), 'acct_1 · test');
});

// Cameron, 2026-12-29, of this form: "looks fucked up and is not properly aligned, the fields were not symmetrical and proper"
test('every box of a connection is level with the one beside it: its name stays on one line, an example that fits stands in the box, and what explains it stands below', () => {
  const draw = p => vm.runInNewContext(`${slice('function connFieldWords(f)', '\nfunction printfulNameStepHtml(c)')}; connFieldsHtml(p)`, { D: { escapeHtml: esc }, ev: { connDraft: {} }, p });
  const stripe = draw({ label: 'Stripe', fields: [{ key: 'secretKey', label: 'Secret key', secret: true, hint: 'sk_live_… or sk_test_… (a restricted rk_ key works too)' }, { key: 'publishableKey', label: 'Publishable key, so customers type their card on your own page', optional: true, hint: 'pk_live_… or pk_test_…, beside the secret key at Stripe' }] });
  assert.deepEqual([...stripe.matchAll(/field-label">([^<]*)</g)].map(m => m[1]), ['Secret key', 'Publishable key (optional)', 'Name this connection']); assert.deepEqual([...stripe.matchAll(/placeholder="([^"]*)"/g)].map(m => m[1]), ['sk_live_… or sk_test_…', 'pk_live_… or pk_test_…', 'e.g. Shop SMS']);
  assert.match(stripe, /id="evConnSays-secretKey"><b>Secret key:<\/b> A restricted rk_ key works too\.<\/p>/); assert.match(stripe, /id="evConnSays-publishableKey"><b>Publishable key:<\/b> So customers type their card on your own page\. Beside the secret key at Stripe\.<\/p>/); assert.match(stripe, /aria-describedby="evConnSays-publishableKey"/);
  assert.match(stripe, /class="ev-conn-field is-whole">\s*<span class="ev-conn-field-label">Name this connection/, 'two keys: the name has the line under them to itself');
  const one = draw({ label: 'GoDaddy', fields: [{ key: 'pat', label: 'Personal access token', secret: true, hint: 'developer.godaddy.com, Personal Access Tokens: a token with only domains.domain:read' }] }); assert.doesNotMatch(one, /is-whole/); assert.match(one, /placeholder=""/); assert.match(one, /<b>Personal access token:<\/b> developer\.godaddy\.com, Personal Access Tokens: a token with only domains\.domain:read\.<\/p>/, 'a hint that does not fit is never cut off in the box');
  assert.match(draw({ label: 'Twilio', fields: [{ key: 'a', label: 'Account SID', hint: 'Starts with AC, 34 characters' }] }), /placeholder="Starts with AC, 34 characters"/); assert.doesNotMatch(draw({ label: 'T', fields: [{ key: 'a', label: 'Auth token', secret: true }] }), /evConnSays|undefined/);
  const css = fs.readFileSync(new URL('../css/views/environment.css', import.meta.url), 'utf8'); assert.match(css, /\.ev-conn-fields \{[^}]*repeat\(2, minmax\(0, 1fr\)\)[^}]*align-items: end/); assert.match(css, /\.ev-conn-field\.is-whole \{ grid-column: 1 \/ -1; \}/); assert.match(css, /#evConnections \.ev-label-table :is\(th\.ev-actions-head, td\.ev-actions-cell\) \{ padding-left: 4px; text-align: right; \}/);
});
