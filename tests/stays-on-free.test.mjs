// "Stay on Free" is the account's own choice (2026-12-30, PO-0039): kept on the account and told with every sign-in, so no
// browser opens it on the plans again. Until that day it was one browser's, and an account in which a plan had been started
// was opened on the plans at every sign-in whatever was pressed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resolvePostLoginUI, staysOnFree } from '../src/runtime/postLoginResolver.js';

const lands = (ping, more = {}) => staysOnFree({ ping, decision: resolvePostLoginUI({ ping }), ...more });
const free = (user = {}, billingProfile) => ({ user: { userId: 'u', tier: 'free', ...user }, ...(billingProfile ? { billingProfile } : {}), needsBillingSetup: billingProfile?.noPlan !== true });

test('an account that chose to stay on Free opens on itself in any browser, also over a plan started and never paid', () => {
  assert.equal(lands(free()), false, 'nobody has chosen yet: the plans, as before');
  assert.equal(lands(free({ staysFree: true })), true);
  const started = { status: 'PENDING_SUBSCRIPTION', requestedSubscription: { subType: 'partner' } };
  assert.equal(lands(free({}, started)), false); assert.equal(lands(free({ staysFree: true }, started)), true);
});
test('the person who asks for the plans gets them, and what is really open is never hidden', () => {
  const kept = { staysFree: true };
  assert.equal(lands(free(kept), { force: true }), false);
  for (const bp of [{ status: 'PAYMENT_PENDING' }, { status: 'CANCELED' }, { status: 'PENDING_SUBSCRIPTION', stripeSubscriptionId: 'sub_1' }]) {
    const ping = { ...free(kept, bp), needsBillingSetup: bp.status !== 'PAYMENT_PENDING' }; assert.equal(lands(ping), false, bp.status);
  }
  assert.equal(lands({ user: kept, billingProfile: { status: 'ACTIVE' }, needsBillingSetup: false }), false, 'a subscriber lands as a subscriber');
});
test('what stood before stands: details with no plan, and the choice one browser still holds', () => {
  assert.equal(lands(free({}, { status: 'PENDING_SUBSCRIPTION', noPlan: true })), true);
  assert.equal(lands(free(), { chosenHere: true }), true);
  assert.equal(lands(free({}, { status: 'PENDING_SUBSCRIPTION' }), { chosenHere: true }), false);
});

const boot = readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
function keeper(ping, fail = false) {
  const start = boot.indexOf('    async function keepFreeOnAccount('), end = boot.indexOf('\n    }\n', start) + 6, sent = [], stored = {};
  assert.ok(start > 0 && end > start);
  const context = { PRAG_API_BASE: 'https://api.example/api/v1', getStoredTokens: () => ({ access_token: 't' }), lastPing: null, sessionStorage: { setItem: (k, v) => { stored[k] = v; } },
    fetchJson: async (u, o) => { sent.push([u, o.method, JSON.parse(o.body)]); if (fail) throw new Error('an older backend'); return { ok: true, staysFree: true, planSetAside: !!ping.billingProfile }; } };
  vm.createContext(context);
  return { run: vm.runInContext(boot.slice(start, end) + '; keepFreeOnAccount', context), sent, stored };
}
test('the press is written on the account, and a backend that does not know it changes nothing', async () => {
  const ping = free(), k = keeper(ping); await k.run(ping);
  assert.deepEqual(k.sent, [['https://api.example/api/v1/account/preferences', 'POST', { staysFree: true }]]);
  assert.equal(ping.user.staysFree, true); assert.equal(JSON.parse(k.stored.pragoptics_ping).user.staysFree, true);
  const started = free({}, { status: 'PENDING_SUBSCRIPTION', requestedSubscription: { subType: 'partner' } }), s = keeper(started); await s.run(started);
  assert.equal(started.billingProfile.noPlan, true); assert.equal(started.billingProfile.requestedSubscription, null, 'the plan that was never paid is set aside');
  const old = free(), o = keeper(old, true); await o.run(old); assert.equal(old.user.staysFree, undefined);
});
test('Stay on Free writes it, and a browser that held the choice before hands it to the account at its next sign-in', () => {
  const press = boot.slice(boot.indexOf('function continueWithFree() {'), boot.indexOf('\n    }\n', boot.indexOf('function continueWithFree() {')));
  assert.match(press, /keepFreeOnAccount\(ping\);/);
  const landing = boot.slice(boot.indexOf('  if (staysOnFree({'), boot.indexOf('  if (decision.mode === "wizard") {'));
  assert.match(landing, /force, chosenHere: readFreeContinue\(ping\)/); assert.match(landing, /ping\?\.user\?\.staysFree === false && readFreeContinue\(ping\)\) void keepFreeOnAccount\(ping\);/); assert.match(landing, /enterConsole\(\);/);
});

// 2026-12-30, seen on live in the review account: Stay on Free pressed from Billing, over a plan that was started and never paid. The plan was set
// aside, but the account opened in the same moment, read the plan before that, and Billing went on saying "Finish subscribing" until the next visit.
test('over a plan that was started, the account opens after the choice is kept, and nobody waits on an answer that does not come', async () => {
  const at = boot.indexOf('function continueWithFree() {'); assert.ok(at > 0); const from = boot.lastIndexOf('\n', at) + 1, code = boot.slice(from, boot.indexOf('\n    }', from) + 6);
  const run = async (billingProfile, answers) => {
    const said = [], button = { disabled: false }; let release;
    const go = vm.runInNewContext(code + '; continueWithFree', { cachedPing: () => ({ user: {}, billingProfile }), writeFreeContinue: () => {}, setWizardMenuVisible: () => {}, document: { querySelector: () => button },
      keepFreeOnAccount: () => new Promise(done => { release = () => { said.push('kept'); done(); }; }), enterConsole: () => said.push('opened'), setTimeout: (f, ms) => { if (!answers) { assert.ok(ms <= 3000); said.push('waited'); f(); } } });
    const pressed = go(); await new Promise(r => setImmediate(r)); const held = button.disabled; if (answers) { release(); } await pressed; return { said, held, after: button.disabled };
  };
  assert.deepEqual(await run({ requestedSubscription: { subType: 'partner' } }, true), { said: ['kept', 'opened'], held: true, after: false });
  assert.deepEqual((await run({ requestedSubscription: { subType: 'partner' } }, false)).said, ['waited', 'opened']);
  assert.equal((await run(null, true)).said[0], 'opened', 'with no plan started there is nothing to wait for');
});
