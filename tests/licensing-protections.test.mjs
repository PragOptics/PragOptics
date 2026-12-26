// A domain's four protections on its owner's own page (PO-0200; Cameron, 2026-12-25: what a customer has to do shows on the
// customer's own account): SPF, DKIM, DMARC and DNSSEC, each with where it stands and what there is to do, as the backend's
// auth/mailReadiness.js protections() answers them. Drawn by the tenant card itself, pressed through its own action.

import test from 'node:test';
import assert from 'node:assert/strict';
import { protectHtml } from '../src/account/notifyWords.js';
import { tenantAction, tenantConnectedHtml } from '../src/account/licensingTenant.js';
import { lc, st } from '../src/account/licensingShared.js';
import { esc } from '../src/ui/words.js';

globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.document = { getElementById: () => null, querySelector: () => null, addEventListener() {} };
const words = html => html.replace(/<(svg|details)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replace(/\s+/g, ' ').trim();
const ON = { state: 'on', why: '' }, all = (o = {}) => ({ at: '2026-12-26T16:00:00Z', spf: ON, dkim: ON, dmarc: { ...ON, policy: 'quarantine', reports: ['dmarc@harbor.test'] }, dnssec: ON, ...o });

test('each protection says whether it is on, with the policy and where the reports go; what is missing says what there is to do, and a wait is no fault', () => {
  const good = protectHtml(all(), esc); assert.match(words(good), /^SPF on DKIM on DMARC on, quarantine DNSSEC on DMARC reports go to dmarc@harbor\.test\. Read on December 26, 2026 at 10:00 AM Central\.$/); assert.doesNotMatch(good, /is-bad|is-pending/);
  const later = protectHtml(all({ dnssec: { state: 'off', why: 'Spaceship signs it by itself. Nothing to do, and mail does not wait for it.' } }), esc); assert.match(words(later), /DNSSEC not on yet .*DNSSEC: Spaceship signs it by itself\. Nothing to do, and mail does not wait for it\./); assert.doesNotMatch(later, /is-bad/, 'mail does not wait for it, so it is not a fault');
  const bad = protectHtml(all({ spf: { state: 'off', why: 'There is no SPF record.' }, dmarc: { state: 'on', why: 'It only watches (p=none).', policy: 'none', reports: [] } }), esc); assert.match(words(bad), /SPF to fix .*DMARC on, only watching/); assert.match(words(bad), /SPF: There is no SPF record\. DMARC: It only watches \(p=none\)\./); assert.match(bad, /is-bad/); assert.doesNotMatch(words(bad), /reports go to/);
  assert.match(words(protectHtml(all({ dkim: { state: 'unread', why: '' } }), esc)), /DKIM not read/); assert.equal(protectHtml(null, esc), '', 'a server that does not say yet: nothing'); assert.equal(protectHtml(undefined, esc), '');
  assert.doesNotMatch(protectHtml(all({ spf: { state: 'off', why: '<img src=x>' }, dmarc: { ...ON, policy: '<img src=y>', reports: ['<img src=z>'] } }), esc), /<img/);
});

test('on the domain\'s own row, ready for mail or not, with Check, which reads them again', async () => {
  const posts = []; const draw = (d, can = true) => { Object.assign(lc, { busy: '', busyWord: '', draft: {}, err: {}, links: {}, notes: {}, moves: [], tnPlan: {}, tn: { tenant: { configured: true, connected: true, tenantId: 't', orgName: 'Harbor', domains: [{ host: 'harbor.test', state: 'verified', mailAt: '2026-12-01T00:00:00Z', ...d }] } }, view: { eligible: true, mailDomains: ['harbor.test'], seats: [], microsoft: { tenantId: 't' }, permissions: { isOwner: can, canManageDomainsMail: can } } }); return tenantConnectedHtml(); };
  st.D = { escapeHtml: esc, friendlyError: (_e, w) => w, cachedPing: () => ({}), apiFetch: async (u, o = {}) => { posts.push([o.method || 'GET', new URL(u).pathname.split('/licensing')[1]]); return { ok: true, ready: true, why: '', records: [] }; } }; st.paint = () => {}; st.load = async () => { posts.push(['load']); };
  const ready = draw({ mailReady: { ready: true, at: '2026-12-02T00:00:00Z' }, protect: all() }); assert.match(words(ready), /ready for mail since .* SPF on DKIM on DMARC on, quarantine DNSSEC on/); assert.match(ready, /data-lic-action="tn-mail-ready"[^>]*data-host="harbor\.test"/);
  tenantAction('tn-mail-ready', { dataset: { host: 'harbor.test' } }); for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); assert.deepEqual(posts.map(p => p[0]), ['POST', 'load']); assert.match(posts[0][1], /harbor\.test/); assert.match(words(draw({ mailReady: { ready: true, at: 'x' }, protect: all() })), /SPF on/);
  const waiting = draw({ mailReady: { ready: false, why: 'PragOptics is turning on DKIM.', records: [] }, protect: all({ dkim: { state: 'off', why: 'PragOptics is turning it on.' } }) }); assert.match(words(waiting), /DKIM not on yet/); assert.equal((waiting.match(/data-lic-action="tn-mail-ready"/g) || []).length, 1, 'one Check, not two');
  assert.doesNotMatch(draw({ mailReady: { ready: true, at: 'x' }, protect: all() }, false), /tn-mail-ready/); assert.doesNotMatch(words(draw({ mailReady: { ready: true, at: 'x' } })), /SPF/);
});
