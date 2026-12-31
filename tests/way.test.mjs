// THE WAY BETWEEN THE SITE AND THE STUDIO IS SEEN (PO-0276, 2026-12-30; src/runtime/way.js). Filmed that evening: into the Studio the page went out of focus, came back as if nothing had happened, and
// was gone; back out it stood empty for two to three seconds. The Studio's half has its own checks (tests/way-stage.test.mjs there), with the same numbers.
//
//   node --test tests/way.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replaceAll('\r\n', '\n'), source = read('src/runtime/way.js'), index = read('index.html'), css = read('css/components/way.css');
const CODE = 'x'.repeat(43);

/** The page before anything of it is drawn: an <html> with no body yet, the address, and what the tab keeps. */
function page(hash = '', { signedIn = false } = {}) {
  const ears = {}, clocks = [], pictures = []; let now = 0;
  class Node {
    constructor(tag) { this.tagName = tag.toUpperCase(); this.className = ''; this.children = []; this.attributes = {}; this.style = {}; this.offsetWidth = 1280; this.own = ''; this.parent = null; this.ears = {}; this.classList = { add: c => { this.className = (this.className + ' ' + c).trim(); } }; if (tag === 'dialog') this.showModal = () => { this.modal = true; }; }
    set textContent(v) { this.own = String(v); this.children = []; } get textContent() { return this.own + this.children.map(c => c.textContent).join(' '); }
    setAttribute(n, v) { this.attributes[n] = String(v); } getAttribute(n) { return this.attributes[n] ?? null; } removeAttribute(n) { delete this.attributes[n]; } addEventListener(n, f) { this.ears[n] = f; }
    appendChild(c) { c.parent = this; this.children.push(c); return c; } remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; } close() { this.modal = false; }
    all() { return this.children.flatMap(c => [c, ...c.all()]); } querySelector(sel) { return this.all().find(c => c.className.split(' ').includes(sel.slice(1))) || null; }
  }
  const html = new Node('html'), window = { addEventListener: (n, f) => { ears[n] = f; }, requestIdleCallback: f => f() };
  const context = { window, location: { hash }, document: { documentElement: html, body: null, createElement: t => new Node(t) }, sessionStorage: { getItem: k => signedIn && k === 'pragoptics_tokens' ? '{}' : null }, Image: class { set src(v) { pictures.push(v); } }, clearTimeout: i => { clocks[i] = null; }, setTimeout: (f, ms) => { clocks.push({ f, at: now + ms }); return clocks.length - 1; }, decodeURIComponent, String };
  vm.runInNewContext(source, context);
  const stage = () => html.all().find(n => n.className.split(' ')[0] === 'way') || null;
  return { way: window.pragWay, html, ears, pictures, context, stage, words: () => (stage() ? stage().all().filter(n => n.own).map(n => n.own).join(' | ') : ''), pass(ms) { now += ms; clocks.forEach((c, i) => { if (c && c.at <= now) { clocks[i] = null; c.f(); } }); } };
}

test('a page that comes from the Studio says so in its first frame, before there is a body: a ring and words, for the section it opens', () => {
  const p = page(`#handoff=${CODE}&lane=live&to=${encodeURIComponent('account?section=environment&team=own')}`); assert.ok(p.stage()); assert.equal(p.stage().getAttribute('data-way'), 'account'); assert.equal(p.words(), 'Opening your environment | Carrying your sign-in over…'); assert.ok(p.stage().querySelector('.way-ring')); assert.equal(p.html.getAttribute('data-way'), 'account'); assert.equal(p.stage().tagName, 'DIV', 'the sign-in, if it is needed, opens over it');
  assert.equal(page(`#handoff=${CODE}&to=${encodeURIComponent('account?section=home')}`).words(), 'Opening your account | Carrying your sign-in over…'); assert.equal(page(`#handoff=${CODE}`).words(), 'Opening your account | Carrying your sign-in over…');
});
test('the account loaded again, or opened by a link, has the same ring when somebody is signed in; every other page opens as it is', () => {
  assert.equal(page('#account?section=environment', { signedIn: true }).words(), 'Opening your environment | Reading it from the platform…'); assert.equal(page('#account', { signedIn: true }).words(), 'Opening your account | Reading it from the platform…');
  for (const h of ['', '#', '#warranty', '#accounting', '#mode=shop', '#join/abc']) assert.equal(page(h, { signedIn: true }).stage(), null, h); assert.equal(page('#account?section=environment').stage(), null, 'signed out there is a question to answer, not a wait');
  assert.equal(page('#software?project=a', { signedIn: true }).stage().getAttribute('data-way'), 'studio', 'an address that leads on to the Studio shows the Studio\'s picture at once'); assert.equal(page('#software').stage(), null);
});
test('Open in the studio: the Studio\'s own picture and words from the press, over every window, and no key takes them away', () => {
  const p = page('', { signedIn: true }); p.context.document.body = p.html; p.way.show('studio', { step: 'Carrying your sign-in over…' }); const s = p.stage(); assert.equal(s.tagName, 'DIALOG'); assert.equal(s.modal, true); assert.equal(p.words(), 'Opening the Studio | Carrying your sign-in over…'); const img = s.all().find(n => n.tagName === 'IMG'); assert.equal(img.src, 'https://studio.pragoptics.com/assets/splash.webp'); assert.deepEqual([img.width, img.height], [1024, 450], 'its room is there before it is');
  let held = false; s.ears.cancel({ preventDefault() { held = true; } }); assert.ok(held); p.way.show('studio', { step: 'Again' }); assert.equal(p.html.all().filter(n => n.className === 'way').length, 1); assert.equal(p.words(), 'Opening the Studio | Again');
});
test('it goes when there is something to see, when the browser brings the page back as it was left, and at the latest after forty seconds; a long wait is said', () => {
  const p = page('#account', { signedIn: true }); p.way.end(); assert.equal(p.html.getAttribute('data-way'), null, 'the page under it is itself again at once'); assert.match(p.stage().className, /is-going/); assert.equal(p.stage().style.width, '1280px', 'and what still stands does not move when the scrollbar comes back'); p.pass(180); assert.equal(p.stage(), null); p.way.end(); assert.equal(p.way.up(), false, 'to say it twice changes nothing');
  const back = page('', { signedIn: true }); back.way.show('studio'); back.ears.pageshow({ persisted: false }); assert.ok(back.way.up()); back.ears.pageshow({ persisted: true }); assert.equal(back.way.up(), false);
  const slow = page('#account', { signedIn: true }); slow.pass(11999); assert.match(slow.words(), /Reading it from the platform…/); slow.pass(1); assert.match(slow.words(), /This takes longer than usual\. Still working on it…/); slow.pass(27999); assert.ok(slow.way.up()); slow.pass(1); assert.equal(slow.way.up(), false);
});
test('the picture is fetched once, ahead of the press', () => { const p = page('#account', { signedIn: true }); assert.deepEqual(p.pictures, []); p.way.ready(); p.way.ready(); assert.deepEqual(p.pictures, ['https://studio.pragoptics.com/assets/splash.webp']); });
test('index.html starts it in <head>, after the theme and the start guard and before every stylesheet and module, and its look is linked', () => {
  const head = index.slice(0, index.indexOf('</head>')), at = s => { const i = head.indexOf(s); assert.ok(i >= 0, s); return i; }, own = at('<script src="./src/runtime/way.js"></script>'); assert.ok(at('themeBoot.js') < own); assert.ok(at('startGuard.js"></script>') < own); assert.ok(own < at('rel="stylesheet"')); assert.ok(own < at('type="module"')); at('href="./css/components/way.css"');
});
test('ONE PLACE IN THE WINDOW: the same numbers as the Studio\'s own opening stage (its app/css/wb-ui.css .opening), on the same palette', () => {
  for (const x of ['--art-w:min(560px, 86vw)', 'padding-top:max(92px, calc(50dvh - var(--art-w) * .2197 - 90px))', 'padding-top:max(92px, calc(50dvh - 96px))', 'gap:10px', 'background:radial-gradient(1200px 700px at 50% 30%, var(--panel-deep-a) 0%, var(--bg-deep) 60%)', 'margin-top:24px; font-size:19px; font-weight:600; line-height:1.3', 'font-size:15px; line-height:1.4', 'width:46px; height:46px']) assert.ok(css.includes(x), x);
  assert.match(css, /z-index:9990;/, 'under the sign-in and every other window (10000 and up)'); assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
});
test('whoever has something to show takes it away: each section of the account, the sign-in, the notice of a start that failed', () => {
  const account = read('src/account/account.js'); assert.match(account, /function wayDone\(id\) \{ if \(id !== 'home' && id !== 'environment'\) window\.pragWay\?\.end\(\); window\.pragWay\?\.ready\(\); \}/); assert.equal(account.match(/paintSection\(id, main\);\s*wayDone\(id\);/g).length, 2, 'after the paint of a section, the agent\'s portal too');
  const env = read('src/account/environment.js'), load = env.slice(env.indexOf('async function loadNow()'), env.indexOf('function captureResourceRead')); assert.equal(load.match(/window\.pragWay\?\.end\(\)/g).length, 3, 'read, empty or refused'); assert.ok(load.indexOf('paint();') < load.indexOf('window.pragWay?.end();   // the Environment stands')); assert.match(read('src/account/home.js'), /paint\(\);\n  globalThis\.window\?\.pragWay\?\.end\(\);/);
  assert.match(read('src/ui/login.modal.js'), /export function openLoginModal\(mode = "login"\) \{\n  window\.pragWay\?\.end\(\);/); assert.match(read('src/runtime/startGuard.js'), /function notice\(\) \{\n    if \(window\.pragWay\) window\.pragWay\.end\(\);/);
});
test('every other wait of the site turns a ring in the middle of the page, never while the stage stands, and a waiting line has one too', () => {
  const veil = read('css/components/dna-loader.css'); assert.match(veil, /body\.is-processing::before \{[^}]*left: calc\(50% - 23px\);[^}]*top: calc\(50% - 23px\);[^}]*animation: waySpin/); assert.match(css, /html\[data-way\] body\.is-processing::after, html\[data-way\] body\.is-processing::before\{ content:none; \}/); assert.match(read('css/views/admin.css'), /\.acct-loading::before \{[^}]*animation: waySpin/); assert.match(css, /@keyframes waySpin/);
});
