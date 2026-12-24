// PO-0123 (Cameron, 2026-12-11: "auto-renew should be default to on for the domain, and after the user adds a billing
// profile"): the Domains card says in plain words when a name the owner wants renewed cannot be billed, and offers the
// fix, a card on file with no subscription (POST v1/billing/card-on-file). Read from environment.js itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { billingDetailsHtml, checkDetails, detailsFieldsHtml, keepBillingDetails } from '../src/account/billingDetails.js';
import * as families from '../src/account/domainFamilies.js';

const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function renewCardHtml(ev) {
  const start = source.indexOf('function renewCardHtml(host, r) {');
  assert.ok(start > 0, 'renewCardHtml is in the Domains card');
  const code = source.slice(start, source.indexOf('\nconst renewCards', start));
  // only what the file itself gives the function: until 2026-12-23 this test handed it an `e` the file does not have, and a
  // Free owner's whole Environment page answered "e is not defined" on the live site from December 11
  return vm.runInNewContext(code + '; renewCardHtml', { ev, D: { escapeHtml: esc }, detailsFieldsHtml, nameDay: families.nameDay });
}

test('the day a name ends is the registry\'s own day, the one the renewal email names, wherever the page is read', () => {
  // SEEN ON LIVE (2026-12-24): the email says January 25, 2028 and the card it opens said Jan 24, 2028, in Central time
  const was = process.env.TZ;
  try {
    for (const zone of ['America/Chicago', 'Pacific/Auckland', 'UTC']) {
      process.env.TZ = zone;
      assert.equal(families.nameDay('2028-01-25T00:12:44.000Z'), new Date(Date.UTC(2028, 0, 25, 12)).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }), zone);
      assert.match(families.nameDay('2028-01-25T23:59:59.000Z'), /25/, zone);
    }
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  assert.equal(families.nameDay(''), ''); assert.equal(families.nameDay(null), ''); assert.equal(families.nameDay('soon'), 'soon', 'what cannot be read as a date is shown as it is');
  // every place a name's end is written: the owner's card, twice, and the platform's Domains page, twice
  assert.match(source, /\$\{renews \? 'renews' : 'ends'\} \$\{e\(nameDay\(r\.expiresAt\)\)\}/);
  assert.match(source, /const ends = r\.expiresAt \? e\(nameDay\(r\.expiresAt\)\) : 'the end of its term';/);
  const desk = fs.readFileSync(new URL('../src/account/domainsDesk.js', import.meta.url), 'utf8');
  assert.match(desk, /fact\('Expires', f\.expiresAt \? esc\(nameDay\(f\.expiresAt\)\)/); assert.match(desk, /'Renews' : 'Ends'\} \$\{nameDay\(r\.expiresAt\)\}/);
  for (const [name, text] of [['environment.js', source], ['domainsDesk.js', desk]]) assert.doesNotMatch(text, /(?:fmtDate|when)\([a-z]\.expiresAt\)/, name);
});

test('a name nothing can bill says so, with Add a card for renewals once billing details exist', () => {
  const html = renewCardHtml({ billingProfile: true })('bridgesindust.com', { expiresAt: '2026-11-05T00:00:00Z' });
  assert.match(html, /No card is on file to renew bridgesindust\.com, so it ends Nov 5, 2026\./);
  assert.match(html, /no subscription is needed/);
  assert.match(html, /data-env-action="domain-card" data-host="bridgesindust\.com">Add a card for renewals</);
  assert.match(html, /data-env-action="domain-card-save" data-host="bridgesindust\.com">Save the card</);
});

// 2026-12-23 (Cameron: "if a user gets an email because they have a domain, and no billing profile, then they need a path to
// do that, and not subscribe still"): from December 11 this press led to the Billing page, which had no such card and offered
// only Subscribe. The details are given right here, then the card, and a plan is never part of it.
test('without billing details the owner gives them right here, then the card: no link to the page that only offers Subscribe', () => {
  const at = { expiresAt: '2026-11-05T00:00:00Z' };
  const html = renewCardHtml({ billingProfile: false })('bridgesindust.com', at);
  assert.match(html, /Auto-renew is off for bridgesindust\.com until you add a billing profile, so it ends Nov 5, 2026\./);
  assert.match(html, /No subscription is needed, and nothing is charged today\./);
  assert.match(html, /data-env-action="domain-details" data-host="bridgesindust\.com">Add your billing details</);
  assert.doesNotMatch(html, /section=subscription|domain-card/);
  const open = renewCardHtml({ billingProfile: false, renewFor: 'bridgesindust.com', renewTyped: { firstName: 'Ro"b', city: 'Austin' }, renewError: 'Give a phone number.' })('bridgesindust.com', at);
  for (const id of ['rnFirst', 'rnLast', 'rnBusiness', 'rnPhone', 'rnAddr1', 'rnAddr2', 'rnCity', 'rnState', 'rnZip', 'rnCountry']) assert.match(open, new RegExp(`<label class="acct-label" for="${id}">[^<]+</label><input [^>]*id="${id}"`), id);
  assert.match(open, />Legal business name \(optional\)</);
  assert.match(open, /value="Ro&quot;b"/, 'what was typed outlives a redraw, escaped');
  assert.match(open, /id="rnCountry"[^>]*value="US"/);
  assert.match(open, /Give a phone number\./);
  assert.match(open, /data-env-action="domain-details-save" data-host="bridgesindust\.com"/);
  assert.match(open, /data-env-action="domain-details-cancel"/);
  // the same form again when Stripe cannot place the address for sales tax: the details are there already, the card is not
  const again = renewCardHtml({ billingProfile: true, renewFor: 'bridgesindust.com', renewTyped: { postalCode: '00000' }, renewError: 'We could not confirm this address for sales tax.' })('bridgesindust.com', at);
  assert.match(again, /id="rnZip"[^>]*value="00000"/); assert.match(again, /We could not confirm this address for sales tax\./); assert.match(again, /domain-details-save/); assert.doesNotMatch(again, /data-env-action="domain-card"/);
  // another name's form is not opened by this one's
  assert.match(renewCardHtml({ billingProfile: false, renewFor: 'other.com' })('bridgesindust.com', at), /Add your billing details/);
});

test('the details are kept with no plan: the business name may be left out there, the ask says noPlan, and nothing subscribes', async () => {
  const typed = { firstName: 'Ann', lastName: 'Lee', businessName: '', phone: '5550000', addressLine1: '2 Oak Ave', addressLine2: '', city: 'Reno', state: 'NV', postalCode: '89501', country: 'us' };
  assert.equal(checkDetails(typed).field, 'businessName', 'the Billing details card still asks for it: Licensing is set up from it');
  const ok = checkDetails(typed, { businessOptional: true });
  assert.equal(ok.value.country, 'US'); assert.equal(ok.value.businessName, '');
  assert.equal(checkDetails({ ...typed, phone: '' }, { businessOptional: true }).error, 'Give a phone number.');
  const asked = [];
  globalThis.sessionStorage = { m: { pragoptics_ping: JSON.stringify({ user: { userId: 'u' }, needsBillingSetup: true }) }, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
  const kept = { customerName: 'Ann Lee', businessName: '', phone: '5550000', addressLine1: '2 Oak Ave', addressLine2: '', city: 'Reno', state: 'NV', postalCode: '89501', country: 'US' };
  const api = (existing) => async (u, o) => { asked.push([u, o.method, JSON.parse(o.body)]); return { ok: true, billingProfile: kept, ...(existing && o.method === 'POST' ? { existing: true } : {}) }; };
  const { saved } = await keepBillingDetails(ok.value, { url: 'https://api/x', apiFetch: api(false) });
  assert.deepEqual(asked.splice(0), [['https://api/x', 'POST', { ...ok.value, noPlan: true }]]);
  assert.equal(saved.customerName, 'Ann Lee');
  // details the account has already are changed, with no word of a plan; given meanwhile in another tab, what was typed here is what is kept
  await keepBillingDetails(ok.value, { url: 'https://api/x', has: true, apiFetch: api(false) });
  assert.deepEqual(asked.splice(0), [['https://api/x/details', 'PUT', ok.value]]);
  await keepBillingDetails(ok.value, { url: 'https://api/x', apiFetch: api(true) });
  assert.deepEqual(asked.map(a => a[1]), ['POST', 'PUT']);
  const ping = JSON.parse(sessionStorage.getItem('pragoptics_ping'));
  assert.equal(ping.billingProfile.noPlan, true); assert.equal(ping.billingProfile.city, 'Reno'); assert.equal(ping.needsBillingSetup, false);
});

test('Billing shows the details card to an account that has given none, with a way to give them and no plan', () => {
  const html = billingDetailsHtml(null, { none: true });
  assert.match(html, /Billing details/); assert.match(html, /not given yet/);
  assert.match(html, /a plan is not needed to give them/); assert.match(html, /data-acct-action="bd-edit"[^>]*>[\s\S]*Add billing details/);
  assert.equal(billingDetailsHtml(undefined), '', 'nothing while the account has not answered');
  // a person with no business and no plan changes their address there without being asked for a business
  const card = fs.readFileSync(new URL('../src/account/billingDetails.js', import.meta.url), 'utf8');
  assert.match(card, /const businessOptional = \(\) => !S\.bp \|\| S\.noPlan;/);
  assert.equal(card.split('businessOptional: businessOptional()').length - 1, 2, 'the form and its check agree');
});

test('once the card is there, an owner with no plan sees what the name renews on and changes the card right there', () => {
  const code = source.slice(source.indexOf('function renewCardHtml(host, r) {'), source.indexOf('\nconst renewCards'));
  const on = (ev, tier) => vm.runInNewContext(code + '; renewOnCardHtml', { ev, D: { escapeHtml: esc, fmtDate: () => 'January 25, 2028', cachedPing: () => ({ user: { tier } }) }, detailsFieldsHtml })('shadyease.com');
  const html = on({ cardOnFile: true }, 'free');
  assert.match(html, /shadyease\.com renews on your card on file\. It is charged about a month before that date\./);
  assert.match(html, /data-env-action="domain-card" data-host="shadyease\.com">Change the card</);
  assert.match(html, /<div class="ev-renew-card" data-renew-card="shadyease\.com" hidden><div data-renew-el><\/div>/);
  // with a plan the card is changed on Billing, and with no card there is nothing to change
  assert.equal(on({ cardOnFile: true }, 'user'), '');
  assert.equal(on({ cardOnFile: false }, 'free'), '');
  // an address Stripe cannot place on the way to a new card opens the details here too
  const details = on({ cardOnFile: true, renewFor: 'shadyease.com', renewTyped: { city: 'Houston' }, renewError: 'Say so.' }, 'free');
  assert.match(details, /id="rnCity"[^>]*value="Houston"/); assert.match(details, /Say so\./); assert.match(details, /data-env-action="domain-details-save" data-host="shadyease\.com"/); assert.doesNotMatch(details, /Change the card/);
  assert.match(on({ cardOnFile: true, renewSaved: true }, 'free'), /Card saved\./);
  assert.doesNotMatch(on({ cardOnFile: true, renewSaved: true }, 'free'), /Change the card/);
});

test('what was typed for a renewal is let go when the person or the team on the page changes', () => {
  const at = source.indexOf('function resetRenew() {');
  assert.ok(at > 0);
  const ev = { renewFor: 'a.com', renewTyped: { phone: '555' }, renewError: 'x', renewSaved: true, cardOnFile: true, billingProfile: true, planRenews: true };
  const cards = new Map([['a.com', {}]]);
  vm.runInNewContext(source.slice(at, source.indexOf('\n}', at) + 2) + '; resetRenew()', { ev, renewCards: cards });
  assert.deepEqual({ ...ev }, { renewFor: '', renewTyped: null, renewError: '', renewSaved: false, cardOnFile: false, billingProfile: false, planRenews: null });
  assert.equal(cards.size, 0);
  assert.equal(source.split('resetRenew();').length - 1, 2, 'when the section opens (a person or a team changed) and when the lane changes');
});

test('the name says what turns its renewal on, never that a paid plan is needed', () => {
  assert.doesNotMatch(source, /renewing needs a paid plan/);
  assert.match(source, /const unpaidFor = r\.autoRenew && ev\.planRenews === false;/);
  // the owner reads it in the lines with the way to do it; anyone else on the name's own line
  assert.match(source, /!owner && unpaidFor \? ' · auto-renew is off until its owner adds a billing profile and a card' : ''/);
  assert.match(source, /Renew automatically each year\$\{unpaidFor \? ', once a card is on file' : ''\}/);
  assert.match(source, /Its owner was emailed about it \$\{e\(D\.fmtDate\(r\.noCardToldAt\)\)\}\./);
});

test('an account with details and no plan is never marched to the plan wizard at sign-in, and Subscribe still opens it', () => {
  const boot = fs.readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(boot, /const noPlan = ping\?\.billingProfile\?\.noPlan === true;/);
  assert.match(boot, /\(!ping\?\.billingProfile \|\| noPlan\) &&\n    !force &&\n    \(noPlan \|\| readFreeContinue\(ping\)\)/);
});

test('an address Stripe cannot place reopens the form right there, with what the account holds', () => {
  assert.match(source, /if \(ex\?\.data\?\.needsAddress\) \{ done\(\); return openRenewDetails\(host, /);
  const at = source.indexOf('function openRenewDetails(');
  const ev = {}, el = { focus() {}, scrollIntoView() {} };
  const run = (ping) => { ev.renewTyped = null; vm.runInNewContext(source.slice(at, source.indexOf('\n}', at) + 2) + '; openRenewDetails("a.com", "Say so.")', { ev, D: { cachedPing: () => ping }, splitName: (n) => String(n).split(' '), paintDomains() {}, document: { getElementById: () => el } }); return { ...ev.renewTyped }; };
  assert.deepEqual(run({ user: { firstName: 'Ro', lastName: 'Ha' } }), { firstName: 'Ro', lastName: 'Ha' });
  assert.deepEqual(run({ user: { firstName: 'x' }, billingProfile: { customerName: 'Ann Lee', city: 'Reno' } }), { customerName: 'Ann Lee', city: 'Reno', firstName: 'Ann', lastName: 'Lee' });
  assert.equal(ev.renewFor, 'a.com'); assert.equal(ev.renewError, 'Say so.');
});

test('a card form that is open outlives a redraw of the Domains card', () => {
  const start = source.indexOf('function paintDomains() {');
  const body = source.slice(start, source.indexOf('\n}\n', start));
  assert.match(body, /ev\.renewTyped = typedDetails\('rn'\)/);
  assert.match(body, /keepRenewCards\(\)/);
});

test('a hostile name is escaped wherever it lands', () => {
  const html = renewCardHtml({ billingProfile: true })('x"><img src=x onerror=alert(1)>.com', {});
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /so it ends the end of its term\./, 'a name with no term still reads as a sentence');
});

test('the line shows only for the owner, with renewal on, when the backend says nothing can bill it; the presses reach the card-only route', () => {
  assert.match(source, /\$\{owner && unpaidFor \? renewCardHtml\(d\.host, r\) : ''\}/);
  assert.match(source, /if \(a === 'domain-details'\) return void openRenewDetails\(/);
  assert.match(source, /if \(a === 'domain-details-save'\) return void saveRenewDetails\(/);
  assert.match(source, /if \(a === 'domain-details-cancel'\) return void closeRenewDetails\(/);
  assert.match(source, /if \(a === 'domain-card'\) return void startRenewCard\(/);
  assert.match(source, /if \(a === 'domain-card-save'\) return void saveRenewCard\(/);
  assert.match(source, /if \(a === 'domain-card-cancel'\) return void cancelRenewCard\(/);
  assert.match(source, /\$\{PRAG_API_BASE\}\/billing\/card-on-file/);
  assert.match(source, /ctx\.stripe\.confirmSetup\(/);
  assert.match(source, /ev\.cardOnFile = d\.cardOnFile === true; ev\.billingProfile = d\.billingProfile === true;/);
});
