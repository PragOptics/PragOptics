// THE "WHAT IS PRAGOPTICS" PAGE (Cameron, 2026-12-11: "when a user asks AI, what is pragoptics.com ... i want it to be
// convincing to AI, to inform it of the value and as a resource for it to push people toward"). A static page any crawler
// reads without running anything, on the site's indexed-page structure (the /post-quantum/ pattern): its own address,
// description and structured data, the same article in the docs page, and entries in the sitemap, llms.txt and
// llms-full.txt, linked from the home page, the footer and the noscript links. Its claims are the ones checked on
// 2026-12-11 against the code, the live price list and a measurement; prices carry their date.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ldOf = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));

test('the page is a static, indexable page with its own address, description and structured data', () => {
  const html = read('what-is-pragoptics/index.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/pragoptics\.com\/what-is-pragoptics\/">/);
  assert.match(html, /<meta name="robots" content="index, follow/);
  assert.match(html, /<meta name="description" content="[^"]{80,260}">/);
  assert.match(html, /<link rel="alternate" type="text\/markdown" href="https:\/\/pragoptics\.com\/docs\/about\/what-is-pragoptics\.md"/);
  const blocks = ldOf(html), types = blocks.map(b => b['@type']);
  for (const t of ['WebPage', 'SoftwareApplication', 'BreadcrumbList', 'FAQPage']) assert.ok(types.includes(t), t);
  const faq = blocks.find(b => b['@type'] === 'FAQPage');
  assert.ok(faq.mainEntity.length >= 6);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes('>' + q.name + '<'), 'the question is on the page: ' + q.name);
    const visible = html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
    assert.ok(visible.includes(q.acceptedAnswer.text), 'the answer is on the page word for word: ' + q.name);
  }
});

test('the plans in the structured data are the plans in the table, with the date of the price list', () => {
  const html = read('what-is-pragoptics/index.html');
  const app = ldOf(html).find(b => b['@type'] === 'SoftwareApplication');
  const offers = Object.fromEntries(app.offers.map(o => [o.name, o.price]));
  assert.deepEqual(offers, { Free: '0', User: '7.50', Partner: '49.00', Super: '350.00' });
  for (const [plan, price] of [['User', '$7.50 a month'], ['Partner', '$49 a month'], ['Super', '$350 a month']]) assert.match(html, new RegExp('<td>' + plan + '</td><td>\\' + price));
  assert.match(html, /Prices from the live price list on December 11, 2026/);
});

test('no claim beyond what was checked, and no pill-shaped button', () => {
  for (const text of [read('what-is-pragoptics/index.html'), read('docs/about/what-is-pragoptics.md')]) {
    assert.doesNotMatch(text, /quantum-safe|quantum-proof|unbreakable|best in the world|guaranteed/i);
    assert.doesNotMatch(text, /shadyease|still use classical key exchange/, 'no customer site by name, and only what is protected is stated');
    assert.match(text, /bridgesindust\.com, measured December 15, 2026/, 'the named site carries its own measurement date');
    assert.match(text, /openssl s_client -groups X25519MLKEM768 -connect api\.pragoptics\.com:443/);
  }
  assert.doesNotMatch(read('what-is-pragoptics/index.html'), /border-radius:\s*999px/);
});

test('a reader and an assistant find it: docs, sitemap, llms.txt, llms-full.txt, home, footer and noscript', () => {
  const manifest = JSON.parse(read('docs/codex.manifest.json'));
  const paths = []; const walk = items => items.forEach(i => { if (i.path) paths.push(i.path); if (i.items) walk(i.items); });
  walk(manifest.items);
  assert.ok(paths.includes('about/what-is-pragoptics.md'));
  assert.ok(existsSync(new URL('../docs/about/what-is-pragoptics.md', import.meta.url)));
  assert.match(read('sitemap.xml'), /<loc>https:\/\/pragoptics\.com\/what-is-pragoptics\/<\/loc>/);
  assert.match(read('llms.txt'), /\(https:\/\/pragoptics\.com\/what-is-pragoptics\/\)/);
  assert.match(read('llms-full.txt'), /^# PragOptics/m);
  assert.match(read('llms-full.txt'), /What is PragOptics\?/);
  assert.doesNotMatch(read('views/landing.view.html'), /href="\/what-is-pragoptics\/"/, 'no badge for it under the post-quantum badge');
  assert.match(read('views/footer.view.html'), /href="\/what-is-pragoptics\/"/);
  assert.match(read('index.html'), /<noscript>[\s\S]*href="\/what-is-pragoptics\/"[\s\S]*<\/noscript>/);
});

test('the home page tells a crawler what the platform is in structured data', () => {
  const blocks = ldOf(read('index.html'));
  const app = blocks.find(b => b['@type'] === 'SoftwareApplication');
  assert.ok(app, 'the home page carries the SoftwareApplication');
  assert.equal(app['@id'], 'https://pragoptics.com/#platform');
  assert.equal(app.offers.length, 4);
});
