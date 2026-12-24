// PO-0123 (Cameron, 2026-12-11: "auto-renew should be default to on for the domain, and after the user adds a billing
// profile"): the Domains card says in plain words when a name the owner wants renewed cannot be billed, and offers the
// fix, a card on file with no subscription (POST v1/billing/card-on-file). Read from environment.js itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function renewCardHtml(ev) {
  const start = source.indexOf('function renewCardHtml(host, r) {');
  assert.ok(start > 0, 'renewCardHtml is in the Domains card');
  const code = source.slice(start, source.indexOf('\nconst renewCards', start));
  // only what the file itself gives the function: until 2026-12-23 this test handed it an `e` the file does not have, and a
  // Free owner's whole Environment page answered "e is not defined" on the live site from December 11
  return vm.runInNewContext(code + '; renewCardHtml', { ev, D: { escapeHtml: esc, fmtDate: () => 'November 5, 2026' } });
}

test('a name nothing can bill says so, with Add a card for renewals once billing details exist', () => {
  const html = renewCardHtml({ billingProfile: true })('bridgesindust.com', { expiresAt: '2026-11-05T00:00:00Z' });
  assert.match(html, /No card is on file to renew bridgesindust\.com, so it ends November 5, 2026\./);
  assert.match(html, /no subscription is needed/);
  assert.match(html, /data-env-action="domain-card" data-host="bridgesindust\.com">Add a card for renewals</);
  assert.match(html, /data-env-action="domain-card-save" data-host="bridgesindust\.com">Save the card</);
});

test('without billing details the press opens the Billing details card first', () => {
  const html = renewCardHtml({ billingProfile: false })('bridgesindust.com', { expiresAt: '2026-11-05T00:00:00Z' });
  assert.match(html, /href="#account\?section=subscription&amp;card=details">Open billing details</);
  assert.doesNotMatch(html, /domain-card/);
});

test('a hostile name is escaped wherever it lands', () => {
  const html = renewCardHtml({ billingProfile: true })('x"><img src=x onerror=alert(1)>.com', {});
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /so it ends the end of its term\./, 'a name with no term still reads as a sentence');
});

test('the line shows only for the owner, with renewal on, when the backend says nothing can bill it; the presses reach the card-only route', () => {
  assert.match(source, /\$\{owner && r\.autoRenew && ev\.planRenews === false \? renewCardHtml\(d\.host, r\) : ''\}/);
  assert.match(source, /if \(a === 'domain-card'\) return void startRenewCard\(/);
  assert.match(source, /if \(a === 'domain-card-save'\) return void saveRenewCard\(/);
  assert.match(source, /if \(a === 'domain-card-cancel'\) return void cancelRenewCard\(/);
  assert.match(source, /\$\{PRAG_API_BASE\}\/billing\/card-on-file/);
  assert.match(source, /ctx\.stripe\.confirmSetup\(/);
  assert.match(source, /ev\.cardOnFile = d\.cardOnFile === true; ev\.billingProfile = d\.billingProfile === true;/);
});
