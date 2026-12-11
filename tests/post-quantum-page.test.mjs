// THE POST-QUANTUM PAGE (Cameron, 2026-12-07: "i want this on the pragoptics.com site ... on the docs page so a reader could
// view it ... part of my SEO, VSO, LLM, or ANYTHING READING/ INDEXING"). It follows the site's indexed-page structure (the
// /hart/ hub): a static page a crawler reads without running anything, the same article in the docs page (Codex), and
// entries in the sitemap and llms.txt. Its claim is what was measured on 2026-12-07 and no more.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the page is a static, indexable article with its own address, description and structured data', () => {
  const html = read('post-quantum/index.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/pragoptics\.com\/post-quantum\/">/);
  assert.match(html, /<meta name="robots" content="index, follow/);
  assert.match(html, /<meta name="description" content="[^"]{80,170}">/, 'a description a search result can show whole');
  assert.match(html, /<meta property="og:url" content="https:\/\/pragoptics\.com\/post-quantum\/">/);
  assert.match(html, /<link rel="alternate" type="text\/markdown" href="https:\/\/pragoptics\.com\/docs\/security\/post-quantum\.md"/);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const types = blocks.map(b => b['@type']);
  for (const t of ['TechArticle', 'BreadcrumbList', 'FAQPage']) assert.ok(types.includes(t), t);
  // every question in the structured data is on the page, word for word, as Google's guidelines require
  const faq = blocks.find(b => b['@type'] === 'FAQPage');
  assert.ok(faq.mainEntity.length >= 5);
  for (const q of faq.mainEntity) assert.ok(html.includes('>' + q.name + '<'), q.name);
});

test('the claim is the measured one: the site, the API and a customer domain on the hybrid exchange, Studio and storage addresses not yet, and no "quantum-safe"', () => {
  const html = read('post-quantum/index.html'), md = read('docs/security/post-quantum.md');
  for (const text of [html, md]) {
    assert.match(text, /X25519MLKEM768/);
    assert.match(text, /openssl s_client -groups X25519MLKEM768 -connect api\.pragoptics\.com:443/);
    assert.match(text, /studio\.pragoptics\.com/, 'the host that is not on it is named');
    assert.match(text, /FIPS 203/);
    assert.match(text, /Measured again December 11, 2026/, "the second measurement carries its date");
    assert.match(text, /shadyease\.com/, "a customer site on its own domain is named as measured");
    assert.match(text, /web\.core\.windows\.net/, "the storage address that is not on it yet is named");
    assert.doesNotMatch(text.replace(/(we do not|do not|never) (call|say)[^.]*\./gi, ''), /quantum-safe|quantum-proof|unbreakable/i, 'no claim beyond the measurement');
  }
  assert.doesNotMatch(html, /border-radius:\s*999px/, 'no pill-shaped button of its own');
});

test('a reader finds it: the docs page lists it, the sitemap and llms.txt name it, the home page and footer link it', () => {
  const manifest = JSON.parse(read('docs/codex.manifest.json'));
  const paths = []; const walk = items => items.forEach(i => { if (i.path) paths.push(i.path); if (i.items) walk(i.items); });
  walk(manifest.items);
  assert.ok(paths.includes('security/post-quantum.md'));
  assert.ok(existsSync(new URL('../docs/security/post-quantum.md', import.meta.url)));
  assert.match(read('sitemap.xml'), /<loc>https:\/\/pragoptics\.com\/post-quantum\/<\/loc>/);
  assert.match(read('llms.txt'), /\(https:\/\/pragoptics\.com\/post-quantum\/\)/);
  assert.match(read('views/landing.view.html'), /href="\/post-quantum\/"/);
  assert.match(read('views/footer.view.html'), /href="\/post-quantum\/"/);
  assert.match(read('index.html'), /<noscript>[\s\S]*href="\/post-quantum\/"[\s\S]*<\/noscript>/, 'a crawler that runs no script still finds it from the home page');
});
