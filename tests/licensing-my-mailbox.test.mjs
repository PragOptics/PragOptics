// My mailbox, the person's own card (decision 17): what it says before the first password is shown, while there is still time to get ready.

import test from 'node:test';
import assert from 'node:assert/strict';
import { myMailboxHtml } from '../src/account/licensingTenant.js';
import { lc, st } from '../src/account/licensingShared.js';
import { esc } from '../src/ui/words.js';

globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document = { getElementById: () => null, querySelector: () => null, addEventListener() {} };
const words = html => html.replace(/<[^>]+>/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ');

test('the first password: shown once, and Microsoft may ask for a second step, so its app is wanted on the phone before', () => {
  st.D = { escapeHtml: esc, friendlyError: (_e, w) => w, cachedPing: () => ({}) };
  const mine = { seat: true, connected: true, state: 'ready', hasMailbox: true, address: 'dee@harbor.test', firstPasswordWaiting: true };
  Object.assign(lc, { busy: '', busyWord: '', draft: {}, err: {}, links: {}, notes: {}, view: { eligible: true, account: {}, permissions: { isOwner: true } }, tn: { mine, tenant: { connected: true, tenantId: 't', domains: [] } } });
  assert.match(words(myMailboxHtml()), /Your first password is ready\. It is shown once, then deleted, so have somewhere safe to keep it\. Microsoft may ask you for a second step when you sign in, so have its Authenticator app on your phone\./);
  lc.tn.mine = { ...mine, firstPasswordWaiting: false }; assert.doesNotMatch(words(myMailboxHtml()), /Authenticator/, 'only while there is a first sign-in to come');
});
