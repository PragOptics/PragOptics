import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { shippoAuthorizationUrl, shippoConnectionWords, shippoCanBuy, shippoReturnWords } from '../src/account/shippoConnection.js';
import { esc } from '../src/ui/words.js';

const source = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const functions = ['isManagedShippo', 'isPastedShippo', 'shippoAccountChoice', 'decideShippoAccount', 'shippingAccounts',
  'activeShippo', 'shippingConnection', 'shippingScope', 'shippingHtml', 'shipAsked', 'getShippingRates',
  'buyShippingLabel', 'loadShippingLabels', 'refundShippingLabel', 'connectionQuotaUsed',
  'shippoSwitchSource', 'shippoSwitchScope', 'shippoSwitchHtml', 'startShippoConnect', 'handleProviderReturn', 'refreshShippoConnect'];
const handlers = functions.map(name => {
  const start = source.search(new RegExp('^(async )?function ' + name + '\\(', 'm'));
  assert.notEqual(start, -1, name);
  const line = source.slice(start, source.indexOf('\n', start));
  return line.endsWith('}') ? line : source.slice(start, source.indexOf('\n}', start) + 2);
}).join('\n');

function candidate() {
  return { id: 'new', provider: 'shippo', label: 'Shippo', status: 'PENDING', detail: {
    managed: 'shippo-connect', oauthStage: 'awaiting_confirmation', identityVerified: true,
    lastCheckSucceeded: true, confirmationId: 'decision-1', shippoAccountId: 'merchant-2',
    shippoAccountEmail: 'provider-owner@example.test', intendedEmail: 'provider-owner@example.test'
  } };
}
function confirmed(row) {
  return { ...row, status: 'ACTIVE', detail: { ...row.detail, confirmationId: '', oauthStage: 'connected',
    confirmedAccountId: row.detail.shippoAccountId, confirmedAccountEmail: row.detail.shippoAccountEmail } };
}
function fixture(rows, manage = true) {
  const ev = { teamId: 'shop', lane: 'live', connections: rows };
  const requests = [], notes = [], reads = [];
  const ctx = createContext({ ev, shippoAuthorizationUrl, shippoCanBuy, shippoConnectionWords, canManageConnections: () => manage,
    sessionVersion: () => 1, ENV_URL: '/environment', D: { escapeHtml: esc, showError() {}, apiFetch: async u => { reads.push(u); return { labels: [] }; } },
    url: (path, q) => path + '?' + new URLSearchParams(q), paintConnections() {}, loadConnections() {}, paintShipping() {}, storeConnected() {},
    rowNote: (...args) => notes.push(args), errText: e => e.message, post: async (p, b) => { requests.push({ p, b }); return ctx.answer; },
    cardHtml: ({body}) => body, shippingLabelsHtml: () => '<section>Existing labels</section>', shipInput: () => '',
    explainLink: () => '', stateLead: action => action, shipFromBilling: () => ({}), setTimeout, clearTimeout, shipArmTimer: null,
    shipNote() {}, shipState: () => ev.ship ||= { scope: ctx.shippingScope(), rates: null, picked: 'rate', labels: [] } });
  runInContext(handlers, ctx);
  const button = { isConnected: true, dataset: { id: 'new', confirmation: 'decision-1', account: 'merchant-2' } };
  return { ctx, ev, button, requests, notes, reads };
}

test('only a manager sees the exact provider choice; checkout stays closed on initial, legacy and changed identities', () => {
  const row = candidate(), f = fixture([row]);
  const choices = f.ctx.shippoAccountChoice(row, true);
  assert.match(choices, /provider-owner@example\.test/);
  assert.match(choices, /Use this account/);
  assert.match(choices, /Choose a different account/);
  assert.doesNotMatch(f.ctx.shippoAccountChoice(row, false), /<button/);
  assert.equal(shippoCanBuy(row), false);
  const legacy = { ...row, status: 'ACTIVE', detail: { ...row.detail, oauthStage: 'connected', confirmationId: '' } };
  assert.equal(f.ctx.shippoAccountChoice(legacy, true), '');
  for (const change of [{}, { confirmedAccountId: 'merchant-1' }, { confirmedAccountEmail: 'changed@example.test' },
    { historyOnly: true }, { oauthStage: 'awaiting_confirmation' }, { requiresAccountConfirmation: true }]) {
    const trusted = confirmed(row);
    assert.equal(shippoCanBuy({ ...trusted, detail: { ...trusted.detail, ...change } }), !Object.keys(change).length);
  }
});

test('confirm submits the displayed grant once and requires a matching confirmed response', async () => {
  const row = candidate(), f = fixture([row]);
  f.ctx.answer = { ok: true, connection: confirmed(row) };
  await f.ctx.decideShippoAccount(f.button, 'confirm');
  assert.deepEqual({ ...f.requests[0].b }, { id: 'new', decision: 'confirm', confirmationId: 'decision-1', shippoAccountId: 'merchant-2' });
  assert.equal(f.requests[0].p, '/environment/connections/shippo/refresh');
  assert.match(f.notes.at(-1)[1], /confirmed for new labels/);
  f.ctx.answer = { ok: true, connection: { ...row, status: 'ACTIVE' } };
  await f.ctx.decideShippoAccount(f.button, 'confirm');
  assert.equal(f.notes.at(-1)[2], true);
  const denied = fixture([row], false);
  await denied.ctx.decideShippoAccount(denied.button, 'confirm');
  f.button.dataset.confirmation = 'previous-attempt';
  await f.ctx.decideShippoAccount(f.button, 'reject');
  assert.equal(denied.requests.length, 0);
  assert.equal(f.requests.length, 2);
});

test('rejection preserves a legacy grant for history or returns a new candidate to a separate authorization step', async () => {
  for (const old of [false, true]) {
    const row = candidate();
    if (old) row.status = 'ACTIVE';
    const f = fixture([row]);
    f.ctx.answer = { ok: true, connection: { ...row, detail: { ...row.detail, oauthStage: 'account_rejected', historyOnly: old, confirmationId: '' } } };
    await f.ctx.decideShippoAccount(f.button, 'reject');
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].b.decision, 'reject');
    assert.equal(shippoConnectionWords(f.ctx.answer.connection).canAuthorize, !old);
    assert.equal(f.notes.at(-1)[2], undefined);
  }
  const unknown = candidate();
  Object.assign(unknown.detail, { oauthStage: 'verifying', identityVerified: false, shippoAccountId: '', shippoAccountEmail: '' });
  const f = fixture([unknown]);
  assert.doesNotMatch(f.ctx.shippoAccountChoice(unknown, true), /Use this account/);
  assert.match(f.ctx.shippoAccountChoice(unknown, true), /Choose a different account/);
});

test('legacy and historical accounts retain their own labels and refund target while paid controls stay closed', async () => {
  const current = confirmed(candidate()), archived = { ...current, id: 'original', detail: { ...current.detail, historyOnly: true } };
  const f = fixture([archived, current]);
  assert.equal(f.ctx.activeShippo().id, 'new');
  assert.equal(f.ctx.connectionQuotaUsed(), 1);
  f.ev.connUsed = 4;
  assert.equal(f.ctx.connectionQuotaUsed(), 4);
  assert.match(f.ctx.shippingHtml(), /ship-rates/);
  f.ev.shippingViewId = 'original'; f.ev.ship = null;
  const history = f.ctx.shippingHtml();
  assert.match(history, /Existing labels/);
  assert.doesNotMatch(history, /ship-buy|ship-rates/);
  await f.ctx.loadShippingLabels();
  assert.match(f.reads[0], /connectionId=original/);
  await f.ctx.buyShippingLabel();
  await f.ctx.getShippingRates();
  assert.equal(f.requests.length, 0);
  f.ev.shipArm = 'old-label';
  f.ctx.answer = { status: 'requested' };
  f.ev.ship.labels = [{ transactionId: 'old-label', storedOnly: true, canUseHistoricalActions: false }];
  await f.ctx.refundShippingLabel('old-label');
  assert.equal(f.requests.length, 0);
  f.ev.ship.labels[0].canUseHistoricalActions = true;
  await f.ctx.refundShippingLabel('old-label');
  assert.deepEqual({ ...f.requests[0].b }, { connectionId: 'original', transactionId: 'old-label' });
});

// A label is paid for the moment it is bought. The prices on screen belong to the addresses and the parcel they were asked for; with a changed form the button bought the
// label for the old address (seen on live, 2026-12-29).
test('a label is bought only for the addresses and the parcel its price was asked for', async () => {
  const f = fixture([confirmed(candidate())]), form = { fromV: { street1: '1 Dock St', zip: '77573' }, toV: { street1: '965 Mission St', zip: '94103' }, parcel: { weight: '2' } }, said = [];
  f.ctx.shippingScope = () => 'shop:live'; f.ev.ship = { scope: 'shop:live', rates: null, picked: '', labels: [] };
  f.ctx.readShipForm = () => Object.assign(f.ev.ship, structuredClone(form)); f.ctx.shipNote = text => said.push(text);
  f.ctx.answer = { rates: [{ id: 'rate-1', amount: '8.71' }], shipmentId: 'shipment-1' };
  await f.ctx.getShippingRates(); assert.equal(f.ev.ship.picked, 'rate-1');
  form.toV.zip = '10001';
  await f.ctx.buyShippingLabel();
  assert.deepEqual(f.requests.map(r => r.p), ['/environment/shipping/rates']);
  assert.equal(f.ev.ship.rates, null); assert.match(said.at(-1), /Get rates again/);
  await f.ctx.getShippingRates(); await f.ctx.buyShippingLabel();
  assert.deepEqual(f.requests.map(r => r.p.split('/').pop()), ['rates', 'rates', 'label']);
  assert.equal(f.requests.at(-1).b.rateId, 'rate-1');
});

test('ended and missing grants can select their saved PDFs without claiming the purchasing slot', async () => {
  for (const status of ['PENDING', 'REJECTED']) {
    const historical = candidate();
    historical.status = status;
    historical.detail.historyOnly = true;
    const f = fixture([historical]);
    assert.equal(f.ctx.activeShippo(), undefined);
    assert.equal(f.ctx.connectionQuotaUsed(), 0);
    assert.equal(f.ctx.shippingConnection().id, historical.id);
    assert.doesNotMatch(f.ctx.shippingHtml(), /ship-buy|ship-rates/);
    await f.ctx.loadShippingLabels();
    assert.equal(f.reads.length, 1);
  }
  const pending = fixture([candidate()]);
  assert.equal(pending.ctx.shippingHtml(), '');
  await pending.ctx.loadShippingLabels();
  assert.equal(pending.reads.length, 0);
});

function setup(rows = []) {
  const f = fixture(rows), {ctx} = f;
  const navigations = [], stored = [];
  ctx.window = { location: {assign: value => navigations.push(value)} };
  ctx.sessionStorage = {setItem: (...args) => stored.push(args)};
  function button(candidateRow) {
    const scope = ctx.shippoSwitchScope(candidateRow || ctx.shippoSwitchSource());
    const dataset = candidateRow ? { id: candidateRow.id, confirmation: candidateRow.detail.confirmationId, account: candidateRow.detail.shippoAccountId } : {};
    return {isConnected:true, dataset, closest: () => ({dataset:{shippoSwitch:scope}})};
  }
  const html = () => ctx.shippoSwitchHtml(ctx.shippoSwitchSource());
  return {...f,navigations,stored,button,html};
}

test('Connect Shippo discovers a provider account directly, without asking for an email', async () => {
  const f = setup();
  assert.match(f.html(), /Connect Shippo/);
  assert.doesNotMatch(f.html(), /<input|conn-shippo-new|href=/);
  f.ctx.answer = {discoveryBound:true,mode:'discover',url:'https://goshippo.com/oauth/authorize?state=discovery',connection:{id:'scoped'}};
  await f.ctx.startShippoConnect(f.button(),'discover');
  assert.equal(f.requests.length,1);
  assert.deepEqual({...f.requests[0].b},{mode:'discover'});
  assert.deepEqual(f.navigations,[f.ctx.answer.url]);
});

function detectedAccount() {
  const row = candidate();
  delete row.detail.intendedEmail;
  row.detail.oauthMode = 'discover';
  return row;
}

test('a detected merchant exposes a provider-verified email and Use this account confirms directly', async () => {
  const row = detectedAccount(), f = setup([row]);
  const html = f.ctx.shippoAccountChoice(row, true);
  assert.match(html, /Shippo identified <strong>provider-owner@example\.test/);
  assert.match(html, /Use this account/);
  assert.match(html, /Create a new account/);
  assert.doesNotMatch(html, /Choose a different|type="email"/);
  assert.equal(shippoCanBuy(row), false);
  f.ctx.answer = {ok:true, connection:confirmed(row)};
  await f.ctx.decideShippoAccount(f.button(row), 'confirm');
  assert.equal(f.requests.length, 1);
  assert.deepEqual({...f.requests[0].b}, {id:row.id, decision:'confirm', confirmationId:'decision-1', shippoAccountId:'merchant-2'});
  assert.deepEqual(f.navigations, []);
  assert.equal(shippoCanBuy(f.ctx.answer.connection), true);
  assert.equal(shippoConnectionWords({...row,detail:{...row.detail,identityVerified:false}}).canCreateNew, false);
  assert.equal(f.ctx.shippoAccountChoice(confirmed(row), true), '');
});

test('Create a new account replaces the displayed ticket and opens Shippo signup with the bound authorization as next', async () => {
  const row = detectedAccount(), f = setup([row]);
  const started = { ...row, detail: {managed:'shippo-connect',oauthMode:'new',oauthStage:'authorizing'} };
  const grant = 'https://goshippo.com/oauth/authorize?state=new&response_type=code';
  const signupUrl = 'https://apps.goshippo.com/join?next=' + encodeURIComponent(grant);
  f.ctx.answer = {discoveryBound:true, mode:'new', url:grant, signupUrl, connection:started};
  const stale = f.button(row);
  stale.dataset.confirmation = 'superseded';
  await f.ctx.startShippoConnect(stale, 'new');
  assert.equal(f.requests.length, 0);
  await f.ctx.startShippoConnect(f.button(row), 'new');
  assert.deepEqual({...f.requests[0].b}, {mode:'new', id:row.id, confirmationId:'decision-1', shippoAccountId:'merchant-2'});
  assert.deepEqual(f.navigations, [signupUrl]);
  assert.equal(f.stored.length, 1);
  assert.equal(new URL(f.navigations[0]).searchParams.get('next'), grant);
});

test('a repeated excluded account cannot be confirmed and retries only in new-account mode', async () => {
  const row = detectedAccount();
  Object.assign(row.detail, {oauthMode:'new',oauthStage:'account_mismatch',returnedEmail:'previous@example.test',identityVerified:false,confirmationId:''});
  const f = setup([row]);
  assert.equal(f.ctx.shippoAccountChoice(row, true), '');
  assert.equal(shippoCanBuy(row), false);
  assert.match(f.html(), /previous@example\.test/);
  assert.match(f.html(), /conn-shippo-new/);
  const started = {...row,detail:{...row.detail,oauthStage:'authorizing'}};
  const grant = 'https://goshippo.com/oauth/authorize?state=retry';
  const signupUrl = 'https://apps.goshippo.com/join?next=' + encodeURIComponent(grant);
  f.ctx.answer = {discoveryBound:true,mode:'new',url:grant,signupUrl,connection:started};
  await f.ctx.startShippoConnect(f.button(), 'new');
  assert.equal(f.requests.length, 1);
  assert.deepEqual({...f.requests[0].b}, {mode:'new'});
  assert.deepEqual(f.navigations, [signupUrl]);
});

test('new-account navigation requires the official signup and the same bound Shippo authorization URL', async () => {
  const grant = 'https://goshippo.com/oauth/authorize?state=current';
  for (const signupUrl of [undefined, grant, 'https://apps.goshippo.com/join',
    'https://unrelated.example/join?next=' + encodeURIComponent(grant),
    'https://apps.goshippo.com/join?next=' + encodeURIComponent(grant + '-previous'),
    'https://apps.goshippo.com/join?next=' + encodeURIComponent(grant) + '&next=other']) {
    const row=detectedAccount(), f=setup([row]);
    f.ctx.answer = {discoveryBound:true, mode:'new', url:grant, signupUrl, connection:row};
    await f.ctx.startShippoConnect(f.button(row), 'new');
    assert.deepEqual(f.navigations, []);
    assert.deepEqual(f.stored, []);
  }
});

test('an older or wrong-mode server cannot redirect and a stale environment cannot start discovery', async () => {
  const mismatch=candidate();
  Object.assign(mismatch.detail,{oauthStage:'account_mismatch',intendedEmail:'chosen@example.test',returnedEmail:'warm@example.test'});
  for (const reply of [{}, {intentBound:true}, {discoveryBound:true, mode:'new'}]) {
    const f=setup([mismatch]);
    assert.match(f.html(),/warm@example\.test.*did not connect/);
    f.ctx.answer={ok:true,url:'https://provider.example/should-not-open',...reply};
    await f.ctx.startShippoConnect(f.button(),'discover');
    assert.deepEqual(f.navigations,[]); assert.deepEqual(f.stored,[]);
    assert.match(f.ev.connResult,/account discovery is unavailable/);
  }
  const history=confirmed(candidate()); Object.assign(history.detail,{historyOnly:true,oauthStage:'account_rejected'});
  const f=setup([history]); assert.match(f.html(),/Connect Shippo/);
  const fromOriginal=f.button(); f.ev.lane='sandbox';
  assert.doesNotMatch(f.html(),/new@example\.test/);
  await f.ctx.startShippoConnect(fromOriginal,'discover');
  assert.equal(f.requests.length,0);
});

test('a bounded secure storage wait exposes a deliberate retry', async () => {
  const f=setup();
  const preparing=candidate();
  Object.assign(preparing.detail,{oauthStage:'preparing_storage',intendedEmail:'',identityVerified:false});
  f.ctx.post=async () => {throw Object.assign(new Error(),{data:{code:'SHIPPO_STORAGE_PREPARING',retryAfter:5}});};
  f.ctx.loadConnections=async () => {f.ev.connections=[preparing];};
  await f.ctx.startShippoConnect(f.button(),'discover');
  assert.match(f.ev.connResult,/Retry secure setup in 5 seconds/);
  assert.match(f.html(),/Retry secure setup/);
  assert.doesNotMatch(f.html(),/<input/);
  assert.deepEqual(f.navigations,[]); assert.deepEqual(f.stored,[]);
  assert.equal(shippoConnectionWords(preparing).canCheck,false);
  const legacy=candidate(); delete legacy.detail.intendedEmail;
  assert.equal(shippoConnectionWords(legacy).canConfirm,false);
  assert.equal(shippoConnectionWords(legacy).canReject,true);
});

test('Shippo returns use the saved connection immediately and recover a transient verification only once', async () => {
  for (const stage of ['connected', 'verifying', 'processing', 'account_mismatch', 'awaiting_confirmation', 'failed']) {
    const row = stage === 'connected' ? confirmed(candidate()) : candidate();
    row.detail.oauthStage = stage;
    const f = fixture([row]);
    let checks = 0;
    f.ctx.providerReturnSeen = false;
    f.ctx.readProviderReturn = () => ({ provider: 'shippo', id: row.id, outcome: 'return' });
    f.ctx.PROVIDER_RETURN = { shippo: { words: shippoReturnWords, refresh: async () => {
      checks++;
      f.ev.connections = [confirmed(row)];
    } } };
    await f.ctx.handleProviderReturn();
    await f.ctx.handleProviderReturn();
    const recovered = ['verifying', 'processing'].includes(stage);
    assert.equal(checks, recovered ? 1 : 0, stage);
    assert.equal(f.ev.connResult, '', stage);
    if (recovered || stage === 'connected') assert.equal(shippoConnectionWords(f.ev.connections[0]).label, 'Connected');
    if (stage === 'awaiting_confirmation') assert.match(f.ctx.shippoAccountChoice(row, true), /Use this account/);
  }
});

test('manual Check status reads the saved row without starting new authorization after a mismatch', async () => {
  const row = candidate();
  row.detail.oauthStage = 'account_mismatch';
  const f = fixture([row]);
  let reads = 0;
  f.ctx.loadConnections = async () => { reads++; };
  await f.ctx.refreshShippoConnect(row.id);
  assert.equal(reads, 1);
  assert.equal(f.requests.length, 0);
  f.ev.connections = [confirmed(row)];
  f.ctx.answer = { connection: f.ev.connections[0] };
  await f.ctx.refreshShippoConnect(row.id);
  assert.equal(reads, 2);
  assert.equal(f.requests.length, 1);
  assert.deepEqual({ ...f.requests[0].b }, { id: row.id });
});

// WHOSE ADDRESS STANDS UNDER "SHIP FROM" (Cameron, 2026-12-27, as the Agent in a customer's environment connected to her own Shippo; the form showed his own name, address and
// phone: "read the pane, tell me why im seeing this. on a users account that is connected to their shippo?"). The form was filled from the billing address of whoever is
// signed in. That is right only for the owner in their own environment; an Agent or a team member in someone else's gets an empty form, never their own address.
test('Ship from is filled from the billing address only for the owner of the environment on screen; an Agent or a team member starts empty', () => {
  const lift = name => { const start = source.search(new RegExp('^function ' + name + '\\(', 'm')); assert.notEqual(start, -1, name); const line = source.slice(start, source.indexOf('\n', start)); return line.endsWith('}') ? line : source.slice(start, source.indexOf('\n}', start) + 2); };
  const billingProfile = { customerName: 'The Signed-in Person', addressLine1: '1 Their Own Street', city: 'Their Town', state: 'TX', postalCode: '70000', phone: '+1 555 0100' };
  const as = role => { const ctx = createContext({ ev: { view: role ? { membership: { role } } : null }, D: { cachedPing: () => ({ billingProfile }) } }); runInContext(lift('myRole') + '\n' + lift('shipFromBilling'), ctx); return runInContext('shipFromBilling()', ctx); };
  assert.deepEqual({ ...as('owner') }, { name: 'The Signed-in Person', street1: '1 Their Own Street', city: 'Their Town', state: 'TX', zip: '70000', phone: '+1 555 0100' });
  for (const role of ['agent', 'admin', 'member', 'developer', 'viewer', '']) assert.deepEqual({ ...as(role) }, { name: '', street1: '', city: '', state: '', zip: '', phone: '' }, role || 'no membership read yet');
});
