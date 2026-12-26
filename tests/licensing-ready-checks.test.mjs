// DKIM is looked at after 60 seconds, after five minutes, then every hour until it is proven, and nobody waits in front of it (Cameron, 2026-12-09).
// The hours are the service's, in a pass it has anyway (2026-12-13: no timer of its own). The first two are the open page's.

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { watchReady } from '../src/account/licensingTenant.js';
import { lc, st } from '../src/account/licensingShared.js';
import { esc } from '../src/ui/words.js';

globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
let open = true; globalThis.document = { getElementById: id => (id === 'licBody' && open ? {} : null), querySelector: () => null, addEventListener() {} };
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

test('while the tab is open a domain that is not ready for mail is asked about after 60 seconds and after five minutes, and not again by the page', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-26T16:00:00Z') });
  try {
    const asked = []; let domains = [{ host: 'harbor.test', state: 'verified', mailAt: 'x', mailReady: { ready: false, why: 'written', records: [] } }, { host: 'done.test', state: 'verified', mailAt: 'x', mailReady: { ready: true } }, { host: 'away.test', state: 'elsewhere' }, { host: 'moves.test', state: 'verified', mailAt: 'x', moving: true, mailReady: { ready: false } }, { host: 'plain.test', state: 'verified', mailReady: null }];
    st.D = { escapeHtml: esc, friendlyError: (_e, w) => w, cachedPing: () => ({}), apiFetch: async (u, o = {}) => { const p = new URL(u).pathname.split('/licensing')[1]; if (o.method === 'POST') { asked.push([new Date().toISOString().slice(11, 19), p]); return { ok: true, mailReady: { ready: false } }; } return { tenant: { configured: true, connected: true, tenantId: 't', domains } }; } };
    const view = can => ({ eligible: true, mailDomains: ['harbor.test'], seats: [], microsoft: { tenantId: 't' }, permissions: { isOwner: can, canManageDomainsMail: can } });
    const look = async () => { lc.tn = { tenant: { configured: true, connected: true, tenantId: 't', domains } }; watchReady(); };
    Object.assign(lc, { busy: '', busyWord: '', draft: {}, err: {}, links: {}, notes: {}, moves: [], tnPlan: {}, view: view(true) }); st.paint = () => {}; st.load = look; await look();
    const go = async ms => { for (let t = 0; t < ms; t += 1000) { mock.timers.tick(1000); await settle(); } };
    await go(59000); assert.deepEqual(asked, []); await go(2000); assert.equal(asked.length, 1); assert.match(asked[0][1], /\/tenant\/domains\/harbor\.test\/mail\/ready$/);
    await go(238000); assert.equal(asked.length, 1); await go(3000); assert.equal(asked.length, 2, asked.map(a => a[0]).join()); assert.ok(asked.every(a => /harbor/.test(a[1]))); await go(3 * 3600000 / 20); assert.equal(asked.length, 2, 'the hours are the service\'s');
    // a press is under way: it waits for it; the tab was left: nothing is asked; a role that may not: nothing either
    asked.length = 0; domains = [{ ...domains[0], host: 'new.test' }]; await look(); lc.busy = 'something'; await go(65000); assert.equal(asked.length, 0); lc.busy = ''; await go(3000); assert.equal(asked.length, 1);
    asked.length = 0; domains = [{ ...domains[0], host: 'left.test' }]; await look(); open = false; await go(400000); assert.equal(asked.length, 0); open = true;
    domains = [{ ...domains[0], host: 'role.test' }]; lc.view = view(false); await look(); await go(400000); assert.equal(asked.length, 0);
    // a domain whose proof Microsoft has not seen yet is checked in the same rhythm, by what its own button asks; one shown as planned only is not
    asked.length = 0; domains = [{ host: 'proof.test', state: 'verifying', txt: { type: 'TXT', name: 'proof.test', value: 'MS=1' }, written: true }, { host: 'plan.test', state: 'planned', planned: 'Would add it.' }]; lc.view = view(true); await look(); await go(400000);
    assert.deepEqual(asked.map(a => a[1]), ['/tenant/domains/proof.test/verify', '/tenant/domains/proof.test/verify']);
    asked.length = 0; domains = [{ host: 'next.test', state: 'verified', mailAt: 'x', mailReady: { ready: false, why: 'written', records: [] } }];
    // ready meanwhile: over; not ready again later is a new beginning
    lc.view = view(true); domains = [{ ...domains[0], host: 'soon.test' }]; await look(); domains = [{ ...domains[0], mailReady: { ready: true } }]; await look(); await go(400000); assert.equal(asked.length, 0);

  } finally { mock.timers.reset(); }
});
