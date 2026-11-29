import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { shippoConnectionWords, shippoCanBuy, shippoReturnWords } from '../src/account/shippoConnection.js';
import { esc } from '../src/ui/words.js';

const source = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const functions = ['isManagedShippo', 'shippoAccountChoice', 'decideShippoAccount', 'shippingAccounts',
  'activeShippo', 'shippingConnection', 'shippingScope', 'shippingHtml', 'getShippingRates',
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
  const ctx = createContext({ ev, shippoCanBuy, shippoConnectionWords, canManageConnections: () => manage,
    sessionVersion: () => 1, ENV_URL: '/environment', D: { escapeHtml: esc, showError() {}, apiFetch: async u => { reads.push(u); return { labels: [] }; } },
    url: (path, q) => path + '?' + new URLSearchParams(q), paintConnections() {}, loadConnections() {}, paintShipping() {},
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
  assert.match(choices, /provider-owner@example\.test · merchant-2/);
  assert.match(choices, /Use this Shippo account/);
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
  assert.doesNotMatch(f.ctx.shippoAccountChoice(unknown, true), /Use this Shippo account/);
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
  const email = { value: '', reportValidity() { return this.value.includes('@'); } };
  function button() {
    const scope = ctx.shippoSwitchScope(ctx.shippoSwitchSource());
    const panel = {dataset:{shippoSwitch:scope}, querySelector: selector => selector === '[data-shippo-email]' ? email : null};
    return {isConnected:true, closest: () => panel};
  }
  const html = () => ctx.shippoSwitchHtml(ctx.shippoSwitchSource());
  return {...f,navigations,stored,email,button,html};
}

test('one explicit click opens Shippo for the typed email for either an existing account or signup', async () => {
  for (const kind of ['existing','new']) {
    const f=setup();
    assert.match(f.html(), /type="email" data-shippo-email required/);
    assert.match(f.html(), /conn-shippo-existing/);
    assert.match(f.html(), /conn-shippo-new/);
    assert.doesNotMatch(f.html(), /data-shippo-email[^>]*value=|Review your Shippo account|conn-shippo-resume|href=|checkbox/);
    await f.ctx.startShippoConnect(f.button(),kind);
    assert.equal(f.ev.shippoIntent,undefined);
    assert.equal(f.requests.length,0);
    f.email.value='Shipping@Example.test';
    f.ctx.answer = {ok:true,intentBound:true,intendedEmail:'SHIPPING@example.test',url:'https://provider.example/authorize',connection:{id:'scoped'}};
    await f.ctx.startShippoConnect(f.button(),kind);
    assert.equal(f.requests.length,1);
    assert.deepEqual({...f.requests[0].b},{intendedEmail:'shipping@example.test'});
    assert.deepEqual(f.navigations,[f.ctx.answer.url]);
  }
});

test('wrong warm account, older rollout, rejected history and context changes cannot silently resume', async () => {
  const mismatch=candidate();
  Object.assign(mismatch.detail,{oauthStage:'account_mismatch',intendedEmail:'chosen@example.test',returnedEmail:'warm@example.test'});
  for (const reply of [{}, {intentBound:true,intendedEmail:'warm@example.test'}]) {
    const f=setup([mismatch]);
    assert.match(f.html(),/chosen@example\.test.*warm@example\.test.*neither account/);
    assert.doesNotMatch(f.html(),/data-shippo-email[^>]*value=|conn-shippo-resume/);
    assert.match(f.html(),/sign out at Shippo/);
    for (const path of ['login','join']) assert.ok(f.html().includes(`href="https://apps.goshippo.com/${path}" target="_blank" rel="noopener noreferrer"`));
    f.email.value='chosen@example.test';
    f.ctx.answer={ok:true,url:'https://provider.example/should-not-open',...reply};
    await f.ctx.startShippoConnect(f.button(),'existing');
    assert.deepEqual(f.navigations,[]); assert.deepEqual(f.stored,[]);
    assert.match(f.ev.connResult,/Authorization is paused/);
  }
  const history=confirmed(candidate()); Object.assign(history.detail,{historyOnly:true,oauthStage:'account_rejected'});
  const f=setup([history]); assert.match(f.html(),/declined the previous billing account/);
  f.email.value='new@example.test';
  const fromOriginal=f.button(); f.ev.lane='sandbox';
  assert.doesNotMatch(f.html(),/new@example\.test/);
  await f.ctx.startShippoConnect(fromOriginal,'new');
  assert.equal(f.requests.length,0);
});

test('a bounded secure storage wait keeps the selected email and exposes only a deliberate retry', async () => {
  const f=setup();
  f.email.value='ship@example.test';
  const preparing=candidate();
  Object.assign(preparing.detail,{oauthStage:'preparing_storage',intendedEmail:'',identityVerified:false});
  f.ctx.post=async () => {throw Object.assign(new Error(),{data:{code:'SHIPPO_STORAGE_PREPARING',retryAfter:5}});};
  f.ctx.loadConnections=async () => {f.ev.connections=[preparing];};
  await f.ctx.startShippoConnect(f.button(),'existing');
  assert.match(f.ev.connResult,/Retry secure setup in 5 seconds/);
  assert.match(f.html(),/Retry secure setup/);
  assert.match(f.html(),/value="ship@example\.test"/);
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
    if (stage === 'awaiting_confirmation') assert.match(f.ctx.shippoAccountChoice(row, true), /Use this Shippo account/);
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
