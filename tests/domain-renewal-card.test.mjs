// PO-0123 (Cameron, 2026-12-11: "auto-renew should be default to on for the domain, and after the user adds a billing
// profile"): the Domains card says in plain words when a name the owner wants renewed cannot be billed, and offers the
// fix, a card on file with no subscription (POST v1/billing/card-on-file). Read from environment.js itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { billingDetailsHtml, checkDetails, detailsFieldsHtml, keepBillingDetails } from '../src/account/billingDetails.js';
import * as families from '../src/account/domainFamilies.js';
import { resolvePostLoginUI, staysOnFree } from '../src/runtime/postLoginResolver.js';

const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const accountJs = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const fmtDate = vm.runInThisContext(`(${/^function fmtDate\([\s\S]*?^}/m.exec(accountJs)[0]})`);   // the site's own date words
const money = (c) => `$${(c / 100).toFixed(2)}`;
/** The renewal's own functions, cut out of the file and run with only what the file itself gives them: until 2026-12-23 this test handed one of them an `e` the file does not have, and a Free owner's whole Environment page answered "e is not defined" on the live site from December 11. */
function renewal(ev, { role = 'owner', tier = 'free' } = {}) {
  const start = source.indexOf('/** What a name held here says of its registration');
  assert.ok(start > 0, 'the renewal lines are in the Domains card');
  const code = source.slice(start, source.indexOf('\nconst renewCards', start));
  return vm.runInNewContext(code + '; ({ registrarHtml, ownerRenewalHtml, renewCardHtml })', {
    ev, D: { escapeHtml: esc, fmtDate, cachedPing: () => ({ user: { tier } }) }, detailsFieldsHtml, money, myRole: () => role, canManageDomains: () => ['owner', 'admin', 'agent'].includes(role),
    nameDay: families.nameDay, renewalStanding: families.renewalStanding, renewalWords: families.renewalWords, iconBtn: (k) => `<i data-icon="${k}"></i>`
  });
}
const renewCardHtml = (ev) => (host, r) => renewal(ev).renewCardHtml(host, r, families.renewalStanding({ autoRenew: true, ...r }, { planRenews: false }));
const HELD = { provider: 'spaceship', autoRenew: true, renewalCents: 1088, expiresAt: '2099-01-25T02:35:35.000Z', renewal: { state: null, chargeAt: '2098-12-25T02:35:35.000Z', keepUntil: '2099-02-24T02:35:35.000Z' } };
const drawn = (r, ev = {}, who = {}) => renewal({ planRenews: true, cardOnFile: true, billingProfile: true, ...ev }, who).registrarHtml({ host: 'held.com', registrar: { ...HELD, ...r, renewal: { ...HELD.renewal, ...(r.renewal || {}) } } }, () => '<i data-icon="transfer"></i>');
const textOf = (html) => html.replace(/<label[\s\S]*?<\/label>/g, ' [the yearly choice] ').replace(/<div class="ev-renew-card"[\s\S]*?<\/div><\/div>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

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
  // every place a name's end is written: the owner's card and the platform's Domains page
  const desk = fs.readFileSync(new URL('../src/account/domainsDesk.js', import.meta.url), 'utf8');
  assert.match(desk, /fact\('Expires', f\.expiresAt \? esc\(nameDay\(f\.expiresAt\)\)/);
  for (const [name, text] of [['environment.js', source], ['domainsDesk.js', desk]]) assert.doesNotMatch(text, /(?:fmtDate|when)\([a-z]\.expiresAt\)/, name);
});

test('a name nothing can bill says so, with Add a card for renewals once billing details exist', () => {
  const html = renewCardHtml({ billingProfile: true })('bridgesindust.com', { expiresAt: '2099-11-05T00:00:00Z' });
  assert.match(html, /No card is on file to renew bridgesindust\.com, so it ends Nov 5, 2099\./);
  assert.match(html, /no subscription is needed/);
  assert.match(html, /data-env-action="domain-card" data-host="bridgesindust\.com">Add a card for renewals</);
  assert.match(html, /data-env-action="domain-card-save" data-host="bridgesindust\.com">Save the card</);
});

// 2026-12-23 (Cameron: "if a user gets an email because they have a domain, and no billing profile, then they need a path to
// do that, and not subscribe still"): from December 11 this press led to the Billing page, which had no such card and offered
// only Subscribe. The details are given right here, then the card, and a plan is never part of it.
test('without billing details the owner gives them right here, then the card: no link to the page that only offers Subscribe', () => {
  const at = { expiresAt: '2099-11-05T00:00:00Z' };
  const html = renewCardHtml({ billingProfile: false })('bridgesindust.com', at);
  assert.match(html, /Auto-renew is off for bridgesindust\.com until you add a billing profile, so it ends Nov 5, 2099\./);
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

test('once the card is there, an owner with no plan sees what the name renews on, the day it is charged, and changes the card right there', () => {
  const on = (ev, tier, r = {}) => drawn(r, ev, { tier }).html;
  const html = on({}, 'free');
  // the charge comes with the night after 2:35 AM UTC on December 25: that is December 24 in Texas and December 25 in London
  const zone = process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    process.env.TZ = 'America/Chicago'; assert.match(on({}, 'free'), /held\.com renews on your card on file\. It is charged about Dec 24, 2098\./, 'the day on the reader\'s own clock, from the backend\'s own time, so it moves when the rule does');
    assert.match(on({}, 'free'), /renews Jan 25, 2099/, 'the end of the name stays the registry\'s day');
    process.env.TZ = 'Europe/London'; assert.match(on({}, 'free'), /It is charged about Dec 25, 2098\./);
  } finally { process.env.TZ = zone; }
  assert.match(on({}, 'free', { renewal: { chargeAt: '' } }), /It is charged about a month before that date\./, 'a lane that does not say the day yet');
  assert.match(html, /data-env-action="domain-card" data-host="held\.com">Change the card</);
  assert.match(html, /<div class="ev-renew-card" data-renew-card="held\.com" hidden><div data-renew-el><\/div>/);
  // with a plan the card is changed on Billing, and with no card there is nothing to change
  assert.doesNotMatch(on({}, 'user'), /on your card on file|Change the card/);
  assert.doesNotMatch(on({ cardOnFile: false }, 'free'), /on your card on file|Change the card/);
  // an address Stripe cannot place on the way to a new card opens the details here too
  const details = on({ renewFor: 'held.com', renewTyped: { city: 'Houston' }, renewError: 'Say so.' }, 'free');
  assert.match(details, /id="rnCity"[^>]*value="Houston"/); assert.match(details, /Say so\./); assert.match(details, /data-env-action="domain-details-save" data-host="held\.com"/); assert.doesNotMatch(details, /Change the card/);
  assert.match(on({ renewSaved: true }, 'free'), /Card saved\./);
  assert.doesNotMatch(on({ renewSaved: true }, 'free'), /Change the card/);
});

// 2026-12-24 (Cameron: paid, the name stays on and renews; not paid, it goes off): the line used to say "renews" for a plan
// whatever this year's payment was.
test('the name\'s own line says what will happen to it, by the backend\'s word on this year', () => {
  const now = Date.parse('2027-12-30T00:00:00Z'), say = (r, o = {}) => families.renewalWords({ expiresAt: '2028-01-25T02:35:35.000Z', autoRenew: true, renewalCents: 1088, ...r }, { planRenews: true, owner: true, money, now, ...o });
  const st = (state) => ({ renewal: { state } }), later = { now: Date.parse('2028-02-01T00:00:00Z') };
  assert.equal(say({}), 'renews Jan 25, 2028 · $10.88 a year');
  assert.equal(say(st('paid')), 'renews Jan 25, 2028 · $10.88 a year · the next year is paid');
  assert.equal(say({ ...st('paid'), autoRenew: false }), 'renews Jan 25, 2028 · $10.88 a year · the next year is paid, and it ends after that', 'a year already paid for renews');
  assert.equal(say(st('unpaid')), 'ends Jan 25, 2028 unless its renewal is paid');
  assert.equal(say(st('owed')), 'renewed until Jan 25, 2028, and that year is not paid');
  for (const x of [st('refunded'), st('voided'), { autoRenew: false }]) assert.equal(say(x), 'ends Jan 25, 2028');
  assert.equal(say({}, { planRenews: false }), 'ends Jan 25, 2028');
  assert.equal(say({}, { planRenews: false, owner: false }), 'ends Jan 25, 2028 · auto-renew is off until its owner adds a billing profile and a card');
  assert.equal(say({ expiresAt: '' }), '$10.88 a year'); assert.equal(say({ renewal: undefined }), 'renews Jan 25, 2028 · $10.88 a year', 'a lane without the word yet');
  assert.equal(say(st('unpaid'), later), 'ended Jan 25, 2028, and its renewal is not paid'); assert.equal(say(st('ended'), later), 'ended Jan 25, 2028'); assert.equal(say(st('paid'), later), 'the next year is paid, and it is being renewed now');
  assert.equal(say({}, { ...later, planRenews: false }), 'ended Jan 25, 2028');
});

test('billed and not paid: its owner reads how much, what happens, and both ways to pay; with a plan the card is changed on Billing', () => {
  const due = { renewal: { state: 'unpaid', cents: 1088, totalCents: 1178 } }, free = drawn(due);
  assert.equal(textOf(free.html), 'Registered at Spaceship through PragOptics · ends Jan 25, 2099 unless its renewal is paid [the yearly choice] The renewal of held.com, $11.78, is not paid, so it ends Jan 25, 2099. It renews as soon as it is paid. Pay it with the button in the email we sent you, or put another card on here and that card pays it. To let it end instead, turn renewal off and the invoice is canceled. Change the card');
  const plan = drawn(due, {}, { tier: 'user' }).html; assert.match(plan, /put another card on your <a href="#account\?section=subscription"[^>]*>Billing page<\/a> and that card pays it/); assert.doesNotMatch(plan, /domain-card/);
  assert.match(drawn(due, { cardOnFile: false }, { tier: 'user' }).html, /data-env-action="domain-card" data-host="held\.com">Add a card</, 'a plan with no card at all has it here');
  const owed = textOf(drawn({ renewal: { state: 'owed', totalCents: 1178 } }).html);
  assert.match(owed, /held\.com was renewed until Jan 25, 2099, and that year, \$11\.78, is not paid\. It does not renew again until it is paid\. Pay it/); assert.doesNotMatch(owed, /let it end/);
  const past = textOf(drawn({ ...due, expiresAt: '2020-01-25T00:00:00Z', renewal: { ...due.renewal, keepUntil: '2020-02-24T00:00:00Z' } }).html);
  assert.match(past, /held\.com ended Jan 25, 2020 and its renewal, \$11\.78, is not paid\. Its website and email can stop within days\. It can be kept until about Feb 24, 2020\./);
  assert.match(drawn(due, { renewSaved: true }).html, /Card saved\./); assert.doesNotMatch(drawn(due, { renewSaved: true }).html, /Change the card/);
  assert.equal(textOf(drawn(due, {}, { role: 'agent' }).html), 'Registered at Spaceship through PragOptics · ends Jan 25, 2099 unless its renewal is paid', 'anybody else reads where it stands, with no form');
});

test('nothing on file, close to the end or past it: the charge is the next night, and the words say so', () => {
  const none = { planRenews: false, cardOnFile: false }, soon = { renewal: { chargeAt: '2020-01-01T00:00:00Z' } };
  assert.match(textOf(drawn({}, none).html), /No card is on file to renew held\.com, so it ends Jan 25, 2099\. Add a card for renewals; no subscription is needed\. Nothing is charged today: the card is charged about Dec 2[45], 2098\./);
  assert.match(textOf(drawn(soon, none).html), /no subscription is needed\. The next year is charged to it within a day\./);
  assert.match(textOf(drawn(soon, { ...none, billingProfile: false }).html), /No subscription is needed, and the next year is charged to your card within a day\./);
  assert.match(textOf(drawn({ expiresAt: '2020-01-25T00:00:00Z', renewal: { chargeAt: '2019-12-25T00:00:00Z', keepUntil: '2020-02-24T00:00:00Z' } }, none).html), /so it ended Jan 25, 2020 and can be kept until about Feb 24, 2020\./);
});

test('refunded or canceled: it ends, and how to renew it after all; not renewed in time: nothing here can', () => {
  assert.match(textOf(drawn({ renewal: { state: 'refunded' } }).html), /\[the yearly choice\] Its renewal was refunded, so it ends Jan 25, 2099\. To renew it after all, turn renewal off and on again\.$/);
  assert.match(textOf(drawn({ renewal: { state: 'voided' } }).html), /Its renewal invoice was canceled, so it ends/);
  assert.doesNotMatch(textOf(drawn({ autoRenew: false, renewal: { state: 'refunded' } }).html), /renew it after all/, 'its owner has turned it off');
  assert.equal(textOf(drawn({ expiresAt: '2020-01-25T00:00:00Z', renewal: { state: 'ended' } }).html), 'Registered at Spaceship through PragOptics · ended Jan 25, 2020 It was not renewed in time, so it can no longer be kept here.');
});

test('a name Spaceship no longer lists says so and offers Remove: no renewal, no Transfer, nothing to switch', () => {
  const gone = drawn({ facts: { missing: true } });
  assert.equal(textOf(gone.html), 'This domain is no longer at Spaceship under PragOptics, so it is not renewed here. Remove takes it off this card.'); assert.equal(gone.transfer, '');
  assert.equal(textOf(drawn({ facts: { missing: true } }, {}, { role: 'member' }).html), 'This domain is no longer at Spaceship under PragOptics, so it is not renewed here.');
  assert.match(drawn({}).transfer, /transfer/); assert.equal(drawn({}, {}, { role: 'admin' }).transfer, '', 'only its owner and the Live Agent transfer a name out');
  assert.match(source, /d\.registrar\.provider === 'spaceship' && !d\.registrar\.facts\?\.missing \? '' : /, 'and Remove is on the row only then');
  assert.match(source, /d\.registrar\?\.facts\?\.missing \? '<span class="acct-tag is-bad">no longer held here<\/span>'/); assert.match(source, /const keepsRecords = d => !d\.hosted && !d\.registrar\?\.facts\?\.missing && dnsManagedBy\(d\) === 'platform'/, 'nor records the platform no longer holds');
});

test('a name with other names under it is one card, and that card carries the renewal too', () => {
  const body = source.slice(source.indexOf('function domainFamilyHtml(fam) {'), source.indexOf('/* The family\'s rows now, for its actions. */'));
  assert.match(body, /const reg = registrarHtml\(p, /); assert.match(body, /\$\{sentence\}\$\{reg\.html\}\$\{list\}/); assert.match(body, /\$\{openBtn\}\$\{reg\.transfer\}/);
  assert.equal(renewal({}).registrarHtml({ host: 'own.com' }, () => 'x').html, '', 'a name at the customer\'s own registrar has none');
});

test('another card for an unpaid year: the card waits for the payment, then says paid, or that it is not', () => {
  const body = source.slice(source.indexOf('async function saveRenewCard('), source.indexOf('async function setRenewal('));
  assert.match(body, /if \(ev\.cardOnFile && !unpaidNow\(\)\)/); assert.match(body, /is paid for another year\./); assert.match(body, /is not paid yet\. If its bank declined it, try another card\./);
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
  // the owner reads it in the lines with the way to do it; anyone else on the name's own line
  const none = { planRenews: false, cardOnFile: false };
  assert.match(drawn({}, none).html, /Renew automatically each year, once a card is on file</); assert.match(drawn({}).html, /Renew automatically each year</);
  assert.equal(textOf(drawn({ noCardToldAt: '2026-12-25T18:00:00Z' }, none, { role: 'agent' }).html), 'Registered at Spaceship through PragOptics · ends Jan 25, 2099 · auto-renew is off until its owner adds a billing profile and a card Its owner was emailed about it on Dec 25, 2026.');
});

test('an account with details and no plan is never marched to the plan wizard at sign-in, and Subscribe still opens it', () => {
  const boot = fs.readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(boot, /if \(staysOnFree\(\{ ping, decision, force, chosenHere: readFreeContinue\(ping\) \}\)\) \{/);
  const ping = { user: {}, billingProfile: { status: 'PENDING_SUBSCRIPTION', noPlan: true } }, decision = resolvePostLoginUI({ ping });
  assert.equal(staysOnFree({ ping, decision }), true); assert.equal(staysOnFree({ ping, decision, force: true }), false);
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
  assert.match(drawn({}, { planRenews: false, cardOnFile: false }).html, /Add a card for renewals/); assert.doesNotMatch(drawn({ autoRenew: false }, { planRenews: false, cardOnFile: false }).html, /Add a card/); assert.doesNotMatch(drawn({}).html, /Add a card/);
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
