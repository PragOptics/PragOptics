import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// THE DOMAINS PAGES (2026-12-22, PO-0166). Cameron that morning: the platform owner manages the platform's own domain "in
// the ui here on the platform", and every user manages theirs. Two modules draw it: dnsRecordsView.js (a name's records,
// one at a time: Add, Change, Remove, the question asked once before a record something depends on is touched) and
// domainsDesk.js (the platform owner's Domains page). The backend is the judge of every record and every switch
// (PragOpticsBE auth/dnsRecords.js, dnsHosting.js, platformDomains.js); these tests hold what the pages draw and say.

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
globalThis.CSS = { escape: s => String(s) };
const view = await import('../src/account/dnsRecordsView.js');
const desk = await import('../src/account/domainsDesk.js');
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const A = name => `domain-rec-${name}`;
const evil = '<img src=x onerror=1>';

const records = [
  { type: 'A', name: 'harbor-madeup.com', label: '@', content: '185.199.108.153', ttl: 3600, kind: 'website', carries: 'the website' },
  { type: 'MX', name: 'harbor-madeup.com', label: '@', content: 'harbor-madeup-com.mail.protection.outlook.com', priority: 0, ttl: 3600, kind: 'email', carries: 'the domain’s email' },
  { type: 'CNAME', name: 'selector1._domainkey.harbor-madeup.com', label: 'selector1._domainkey', content: 'selector1-harbor-madeup-com._domainkey.harbor.onmicrosoft.com', ttl: 1800, kind: 'email' },
  { type: 'TXT', name: '_pragoptics-verify.harbor-madeup.com', label: '_pragoptics-verify', content: '0ce6b56a2c6646b8e8a0', ttl: 300, kind: 'verification', locked: true },
  { type: 'TXT', name: 'note.harbor-madeup.com', label: 'note', content: evil, ttl: 90, kind: 'other' }
];
const data = { records, editable: true, live: true, where: 'Spaceship’s DNS', limits: { ttlMin: 60, ttlMax: 86400 }, kinds: view.KINDS };

test('a name’s records are one table in a scrolling frame: a record a row, its buttons in the pinned actions cell', () => {
  const html = view.recordsHtml({ host: 'harbor-madeup.com', data, A });
  assert.match(html, /<div class="adm-table-scroll ev-dom-recs">\s*<table class="adm-table adm-table--wrap ev-rec-table">/, 'the panel’s table, in a frame that scrolls sideways');
  assert.equal((html.match(/<tr(?: class="is-editing")?>\s*<td class="ev-rec-c-row"/g) || []).length, records.length);
  assert.match(html, /<th class="ev-rec-c-row">Row<\/th><th class="ev-rec-c-name">Name<\/th><th class="ev-rec-c-type">Type<\/th><th class="ev-rec-c-value">Value<\/th><th class="ev-rec-c-ttl">Lifetime<\/th><th class="ev-actions-head">/);
  // the apex is said by the domain's own name, an MX by its priority and its server, a lifetime in a person's words
  assert.match(html, /data-th="Name"><code>harbor-madeup\.com<\/code>/);
  assert.match(html, /data-th="Value" title="0 harbor-madeup-com\.mail\.protection\.outlook\.com"><code>0 harbor-madeup-com\.mail\.protection\.outlook\.com<\/code>/);
  assert.match(html, /data-th="Lifetime">1 hour<\/td>/); assert.match(html, /data-th="Lifetime">30 minutes<\/td>/); assert.match(html, /data-th="Lifetime">90 seconds<\/td>/);
  // Change and Remove on a record; a lock, and no button, on the proof record
  assert.equal((html.match(/data-env-action="domain-rec-change"/g) || []).length, 4);
  assert.equal((html.match(/data-env-action="domain-rec-remove"/g) || []).length, 4);
  assert.match(html, /class="ev-rec-lock"[^>]*aria-label="This record cannot be changed here"/);
  assert.match(html, /data-env-action="domain-rec-add"[^>]*>[\s\S]*?Add a record/);
  assert.match(html, /These are kept in Spaceship’s DNS and answer for harbor-madeup\.com now\./);
  // what a person typed is text, never markup
  assert.equal(html.includes(evil), false); assert.match(html, /&lt;img src=x onerror=1&gt;/);
});

test('a copy that does not answer yet says so; a name nobody may change here has no buttons and no actions column', () => {
  const copy = view.recordsHtml({ host: 'harbor-madeup.com', data: { ...data, live: false }, A });
  assert.match(copy, /These are a copy kept in Spaceship’s DNS\. It does not answer for harbor-madeup\.com yet; a change here changes the copy\./);
  const readOnly = view.recordsHtml({ host: 'harbor-madeup.com', data: { ...data, editable: false }, A });
  assert.doesNotMatch(readOnly, /ev-actions-head|ev-actions-cell|domain-rec-(add|change|remove)/);
  assert.match(view.recordsHtml({ host: 'x.test', data: { records: [], editable: true }, A }), /<td colspan="6">No records yet\.<\/td>/);
  assert.equal(view.recordsHtml({ host: 'x.test', data: null, A }), '');
});

test('the question the backend asks once is shown with its second press; an error stays with the form and names its field', () => {
  const ask = view.recordsHtml({ host: 'harbor-madeup.com', data, A, st: { ask: { verb: 'remove', i: 1, words: 'This record carries the domain’s email. Removing it stops mail for harbor-madeup.com.' } } });
  assert.match(ask, /class="ev-rec-ask"/); assert.match(ask, /Removing it stops mail for harbor-madeup\.com\./);
  assert.match(ask, /data-env-action="domain-rec-remove-confirm"[^>]*data-i="1"[^>]*>[\s\S]*?Remove it/, 'the second press, for that record');
  assert.match(ask, /data-env-action="domain-rec-ask-close"[^>]*>[\s\S]*?Keep it/);
  assert.match(view.recordsHtml({ host: 'harbor-madeup.com', data, A, st: { ask: { verb: 'change', i: 0, words: 'It carries the website.' } } }), /data-env-action="domain-rec-change-confirm"[^>]*>[\s\S]*?Save the change/);
  assert.doesNotMatch(ask, />\s*Add a record\s*</, 'nothing else is offered while a question is open');
  const form = view.recordsHtml({ host: 'harbor-madeup.com', data, A, st: { form: { mode: 'add', v: { ...view.formValues(null, data.limits), type: 'A', name: 'shop', content: 'not-an-address' } }, error: 'An A record holds an IPv4 address, like 198.51.100.7.', field: 'content' } });
  assert.match(form, /class="ev-rec-form"/); assert.match(form, /An A record holds an IPv4 address/);
  assert.match(form, /name="content"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*name="content"/);
});

test('a record is sent back as itself, a form starts from the record, and a lifetime offered is inside the DNS host’s range', () => {
  assert.deepEqual(view.recordOf(records[1]), { type: 'MX', name: 'harbor-madeup.com', content: 'harbor-madeup-com.mail.protection.outlook.com', priority: 0 });
  assert.deepEqual(view.recordOf(records[0]), { type: 'A', name: 'harbor-madeup.com', content: '185.199.108.153' });
  const v = view.formValues(records[1], data.limits);
  assert.equal(v.type, 'MX'); assert.equal(v.name, '@'); assert.equal(v.priority, '0'); assert.equal(v.ttl, 3600);
  assert.equal(view.formValues(null, { ttlMax: 1800 }).ttl, 1800, 'a new record’s lifetime is inside the host’s own range');
  assert.deepEqual(view.lifetimeChoices({ ttlMin: 60, ttlMax: 86400 }, 90), [90, 300, 1800, 3600, 14400, 43200, 86400], 'the record’s own lifetime stays offered');
  assert.deepEqual(view.lifetimeChoices({ ttlMin: 1200, ttlMax: 3600 }, 0), [1800, 3600]);
  assert.equal(view.lifetimeWords(86400), '1 day'); assert.equal(view.lifetimeWords(172800), '2 days'); assert.equal(view.lifetimeWords(1), '1 second');
});

// ---- the platform owner's page ----
const domains = [
  { host: 'shadyease.com', status: 'VERIFIED', dns: { managed: 'platform', provider: 'spaceship' }, registrar: { provider: 'spaceship', facts: { concerns: [] } } },
  { host: 'loe-life.com', status: 'VERIFIED', dns: { managed: 'self' }, registrar: { provider: 'spaceship', facts: { concerns: ['lock', 'verification'] } }, hosted: { phase: 'REVIEW', dnsHost: 'Microsoft 365' } },
  { host: 'cedar-madeup.org', status: 'VERIFIED', dns: { managed: 'connection', provider: 'godaddy' } },
  { host: 'gone-madeup.com', status: 'FAILED', dns: { managed: 'self' } },
  { host: 'moved-madeup.com', status: 'VERIFIED', dns: { managed: 'platform', provider: 'azure' }, hosted: { phase: 'MOVED' } }
];
test('the owner’s list says who writes each name’s records, where a move stands, and what Spaceship last said is wrong', () => {
  assert.equal(desk.recordsWords(domains[0]), 'PragOptics, at Spaceship');
  assert.equal(desk.recordsWords(domains[1]), 'The customer, at their own DNS host');
  assert.equal(desk.recordsWords(domains[2]), 'PragOptics, in their GoDaddy account');
  assert.equal(desk.recordsWords(domains[4]), 'PragOptics, at Azure DNS');
  assert.equal(desk.moveWords(domains[1]), 'Copied from Microsoft 365, not switched'); assert.equal(desk.moveWords(domains[0]), '');
  assert.equal(desk.moveWords({ hosted: { phase: 'SWITCHING' } }), 'Switching'); assert.equal(desk.moveWords({ hosted: { phase: 'MANAGED', dnsHost: 'Cloudflare' } }), 'Moved from Cloudflare');
  assert.deepEqual(desk.concernWords(domains[1].registrar.facts), ['Registrant not verified', 'Transfer lock is off']);
  assert.deepEqual(desk.concernWords({ concerns: ['suspended'], suspensions: ['clientHold'] }), ['Suspended at Spaceship (clientHold)']);
  assert.deepEqual(desk.concernWords(null), [], 'a name never read at the registrar says nothing');
});
// 2026-12-24 (Cameron: paid, it stays on and renews; not paid, it goes off): the list said Renews for every owner's yes, card or none
test('the owner’s list says whether a held name renews or ends by the registrar’s own switch, and why', () => {
  const say = (renewal, r = {}) => desk.renewalNote({ provider: 'spaceship', expiresAt: '2099-01-25T02:35:35.000Z', autoRenew: true, renewal, ...r });
  assert.equal(say({ autoRenew: true, state: null, whyWords: 'its owner has a card on file and the charge is not due yet' }), 'Renews Jan 25, 2099: its owner has a card on file and the charge is not due yet');
  assert.equal(say({ autoRenew: false, state: null, whyWords: 'its owner has no card on file' }), 'Ends Jan 25, 2099: its owner has no card on file');
  assert.equal(say({ autoRenew: false, state: 'paid', whyWords: '' }), 'Renews Jan 25, 2099', 'a paid year is renewed whatever the switch says');
  assert.equal(say(undefined), 'Renews Jan 25, 2099'); assert.equal(say({ autoRenew: null, state: null, whyWords: '' }, { autoRenew: false }), 'Ends Jan 25, 2099', 'not read yet: the owner’s choice');
  assert.equal(say({ autoRenew: true, state: null }, { expiresAt: '' }), '');
  const stuck = { host: 'stuck.com', status: 'VERIFIED', registrar: { provider: 'spaceship', facts: { concerns: [] }, renewal: { autoRenew: true, error: 'Spaceship left auto-renew on for stuck.com.' } } };
  assert.equal(desk.needsLook(stuck), true, 'a change the registrar did not take needs a look');
  assert.equal(desk.switchWords(stuck.registrar.renewal), 'Auto-renew is still on and should be off: Spaceship left auto-renew on for stuck.com');
  assert.equal(desk.switchWords({ autoRenew: false, error: 'Spaceship did not answer.' }), 'Auto-renew is still off and should be on: Spaceship did not answer');
  assert.equal(desk.switchWords({ autoRenew: null, error: 'Spaceship did not answer.' }), 'Auto-renew was not set: Spaceship did not answer'); assert.equal(desk.switchWords({ autoRenew: true, error: '' }), ''); assert.equal(desk.switchWords(null), '');
  assert.equal(say({ autoRenew: true, state: null, error: 'Spaceship did not answer.', whyWords: 'its owner has a card on file and the charge is not due yet' }), 'Renews Jan 25, 2099', 'the reason kept is the old one: not said beside a change that was not taken');
  assert.deepEqual(desk.concernWords({ concerns: ['autorenew'] }), [], 'on is no longer wrong by itself');
});
test('the list’s filters: all, held at Spaceship, moving, and the ones that need a look', () => {
  const all = desk.listGroups(domains, 'all');
  assert.deepEqual(all.filters.map(f => [f.text, f.count]), [['All', 5], ['Held at Spaceship', 2], ['Moving', 1], ['Needs a look', 3]]);
  assert.equal(all.rows.length, 5);
  assert.deepEqual(desk.listGroups(domains, 'held').rows.map(d => d.host), ['shadyease.com', 'loe-life.com']);
  assert.deepEqual(desk.listGroups(domains, 'moving').rows.map(d => d.host), ['loe-life.com']);
  assert.deepEqual(desk.listGroups(domains, 'look').rows.map(d => d.host), ['loe-life.com', 'gone-madeup.com', 'moved-madeup.com']);
  assert.equal(desk.needsLook(domains[0]), false);
});
test('the platform’s own name shows its nameservers and DNSSEC as the registry has them and says whose word it is; nothing of resolvers', () => {
  // 2026-12-22, seen on live: after pragoptics.com was switched the card went on showing the old nameservers under
  // "Answers from" with the tag "Switched, the internet is picking it up", read from a public resolver's remembered copy.
  const src = read('src/account/domainsDesk.js');
  assert.match(src, /fact\('Nameservers', from\)/);
  assert.match(src, /z\.nameServersFrom === 'registry' \? 'As the registry has them'/);
  assert.match(src, /'As Spaceship last answered; the registry was not read'/);
  assert.doesNotMatch(src, /fact\('Answers from'|picking it up/);
  // the quieter line under the value has its own style, and the value stays whole
  assert.match(read('css/views/environment.css'), /\.dd-facts \.dd-sub \{[^}]*display: block/);
  // the explanation page and the mail card say the same
  const doc = read('docs/explain/domains.md');
  assert.match(doc, /as the registry itself has them, the moment they change/);
  // the renewal, as it is since 2026-12-24
  assert.match(doc, /## Renewing it each year/); assert.match(doc, /No subscription is needed/); assert.doesNotMatch(doc, /without an active subscription|the registrar never renews it on its own/);
  assert.doesNotMatch(doc, /two days after a switch|look at it at Spaceship before a switch/);
  assert.match(read('src/account/notifyWords.js'), /if the registry shows it off, Needs attention says so/);
});

test('Switch back is offered only while the platform’s own switch stands', () => {
  // seen in the local run, 2026-12-22: after Switch back, "Switch to Spaceship's nameservers" and "Switch back" stood side by side
  assert.equal(desk.switchedNow({}), false);
  assert.equal(desk.switchedNow({ switchedAt: '2026-12-22T15:00:00.000Z' }), true);
  assert.equal(desk.switchedNow({ switchedAt: '2026-12-22T15:00:00.000Z', switchedBackAt: '2026-12-22T16:00:00.000Z' }), false, 'switched back since');
  assert.equal(desk.switchedNow({ switchedAt: '2026-12-23T09:00:00.000Z', switchedBackAt: '2026-12-22T16:00:00.000Z' }), true, 'switched again after a switch back');
  const src = read('src/account/domainsDesk.js');
  assert.match(src, /const canBack = switched && \(z\.previousNameServers \|\| \[\]\)\.length >= 2;/);
  assert.match(src, /\$\{onSpaceship \|\| switched \|\| s\.ask \? '' : stateLead\(A\('switch'\)/, 'never both buttons');
});

// ---- where the pages are, and who sees them ----
test('the Domains page is the platform owner’s, and Detach is a Live Agent’s on a name attached from the platform’s account', () => {
  const account = read('src/account/account.js');
  assert.match(account, /\{ id: 'domains',\s+label: 'Domains' \}/);
  const env = read('src/account/environment.js');
  assert.match(env, /d\.registrar\?\.attached && myRole\(\) === 'agent' \? twoStep\('detach', 'logOut', 'Detach: take this domain off this environment\. It stays in the registrar account with its auto-renew turned off; nothing else about it changes\.', 'Detach it\?'\)/);
  assert.match(env, /await post\(`\$\{ENV_URL\}\/domains\/remove`, \{ host, detach: true \}\);/);
  // the X is the panel's cancel: it is not the mark of an action that takes a domain off an environment
  assert.doesNotMatch(env, /twoStep\('detach', 'x'/);
});

test('the records table follows the panel’s rule: no fixed widths, no hidden column, a value cut only past the value cap', () => {
  const css = read('css/views/environment.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /\.ev-rec-table[^{]*\{[^}]*table-layout:\s*fixed/);
  assert.doesNotMatch(css, /\.ev-rec-c-row\s*\{[^}]*display:\s*none/);
  assert.doesNotMatch(css, /\.ev-rec-table th\.[a-z-]+\s*\{[^}]*width:/);
  assert.match(css, /\.ev-rec-table td\.ev-rec-c-value \{ max-width: var\(--value-cap\); overflow: hidden; text-overflow: ellipsis; \}/);
});
