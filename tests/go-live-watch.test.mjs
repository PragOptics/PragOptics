import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLiveWatch, liveOpen } from '../src/account/goLiveWatch.js';

// The Domains card while a domain goes live (2026-12-29): it asks again by itself, only while something is open and somebody can see it.
const d = (status, www) => [{ host: 'harbor-madeup.com', serve: status ? { status, www: www ? { host: 'www.harbor-madeup.com', status: www } : null } : null }];
function world(answers, { most = 120 } = {}) {
  const w = { asked: 0, screen: true, hidden: false, due: null, stopped: 0 }; let i = 0;
  const watch = createLiveWatch({ ask: async () => { w.asked++; watch.see(answers[Math.min(i++, answers.length - 1)]); }, onScreen: () => w.screen, hidden: () => w.hidden, later: (f, ms) => (w.due = { f, ms }), stop: () => { w.stopped++; w.due = null; }, most });
  w.watch = watch; w.tick = async () => { const t = w.due; assert.ok(t, 'nothing is waiting'); w.due = null; await t.f(); return t.ms; }; return w;
}
test('a name still on its way is asked about every 15 seconds until both names are live, then it rests', async () => {
  const w = world([d('SERVE_PENDING', 'SERVE_PENDING'), d('SERVING', 'SERVE_PENDING'), d('SERVING', 'SERVING')]); assert.equal(w.watch.see(d('SERVE_PENDING')), true);
  assert.equal(await w.tick(), 15000); await w.tick(); await w.tick(); assert.equal(w.asked, 3); assert.equal(w.due, null, 'live: nothing is asked any more'); for (const x of [d('SERVING', 'SERVING'), d(''), [], null, undefined, [null]]) { assert.equal(liveOpen(x), false); assert.equal(w.watch.see(x), false); }
  assert.equal(liveOpen(d('SERVE_FAILED')), true, 'the server tries that one again by itself, so the card looks again too');
});
test('a card that was left asks nothing more, a page in the background waits without asking, and two answers never make two watches', async () => {
  const w = world([d('SERVE_PENDING')]); w.watch.see(d('SERVE_PENDING')); w.hidden = true; await w.tick(); assert.equal(w.asked, 0); assert.ok(w.due); w.hidden = false; await w.tick(); assert.equal(w.asked, 1); w.watch.see(d('SERVE_PENDING')); assert.equal(w.stopped, 1); w.screen = false; await w.tick(); assert.equal(w.asked, 1); assert.equal(w.due, null);
});
test('it does not ask for ever', async () => { const w = world([d('SERVE_PENDING')], { most: 3 }); w.watch.see(d('SERVE_PENDING')); for (let i = 0; i < 3; i++) await w.tick(); assert.equal(w.asked, 3); assert.equal(w.due, null); });
test('the card is wired to it and says what is true: it shows it once it is live, and closing the page stops nothing', () => {
  const s = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), load = s.slice(s.indexOf('async function loadDomains('), s.indexOf('async function loadDomains(') + 3200); assert.match(load, /paintDomains\(\);\n  liveWatch\.see\(ev\.domains\);/); assert.match(s, /createLiveWatch\(\{ ask: \(\) => loadDomains\(\), onScreen: \(\) => !!document\.getElementById\('evDomains'\), hidden: \(\) => document\.hidden \}\)/);
  assert.doesNotMatch(s, /this updates on its own/); assert.match(s, /This card shows it as soon as it is live, and closing the page stops nothing\./);
});
test('a store on test payments: the card asks in the server’s own words, Not yet stands first, and only a second press goes on', async () => {
  const { testPaymentsHtml } = await import('../src/account/goLiveWatch.js'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), lead = (a, icon, words, attrs, cls) => `<button data-env-action="${a}" class="${cls}" ${attrs}>${words}</button>`;
  const html = testPaymentsHtml({ words: 'The store <b>Salsa</b> takes test payments only', host: 'ex.com', esc, lead }); assert.match(html, /role="alert"/); assert.match(html, /&lt;b&gt;Salsa/); assert.ok(html.indexOf('Not yet') < html.indexOf('Put it live as it is')); assert.match(html, /data-env-action="domain-serve-not" class="btn-primary"/); assert.match(html, /data-env-action="domain-serve" class="" data-host="ex\.com" data-anyway="1"/);
  const s = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'); assert.match(s, /ex\?\.data\?\.code === 'STORE_TEST_PAYMENTS'\) ev\.serveAsk = /); assert.match(s, /\.\.\.\(anyway \? \{ testPayments: 'ok' \} : \{\}\)/); assert.match(s, /serveDomain\(btn\.dataset\.host \|\| '', btn\.dataset\.anyway === '1'\)/); assert.match(s, /a === 'domain-serve-not'\) \{ ev\.serveAsk = null;/);
});
