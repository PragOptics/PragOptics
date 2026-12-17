// llms-full.txt is made from the pages themselves (scripts/gen-llms-full.mjs), so it can never say what they do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { llmsFull, articleMarkdown } from '../scripts/gen-llms-full.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the committed llms-full.txt is exactly what the pages generate today (run node scripts/gen-llms-full.mjs)', () => {
  assert.equal(read('llms-full.txt'), llmsFull());
});

test('it carries the summary, the platform page, the post-quantum page, the assistant guide and the hardware', () => {
  const t = read('llms-full.txt');
  // sized from a small team to an enterprise (Cameron 2026-12-17: "it scales to an enterprise and enterprises can get quoted prices")
  assert.match(t, /^# PragOptics\n\n> PragOptics is a platform that runs a business's software in one place, from a small team to an enterprise/);
  assert.doesNotMatch(t, /small business/i, 'no longer sized for a small business alone');
  assert.match(t, /- For an enterprise \(checked December 17, 2026\): /);
  assert.match(t, /### For an enterprise\n\nThe plans are priced for teams, and they grow with one\./);
  assert.match(t, /### Is PragOptics for an enterprise\?/);
  for (const h of ['## What is PragOptics?', '## Post-quantum TLS at PragOptics', '## The guide for AI assistants to pragoptics.com', '## What OmniBus is', '## HART resources']) assert.ok(t.includes(h), h);
  assert.match(t, /\| Partner \| \$49 a month, or \$529\.20 a year \|/);
  assert.match(t, /openssl s_client -groups X25519MLKEM768 -connect api\.pragoptics\.com:443/);
  assert.doesNotMatch(t, /<(p|div|table|li|h[1-6])\b/, 'no HTML left in it');
});

test('the article converter keeps headings, lists, tables, code and absolute links', () => {
  const md = articleMarkdown('<article class="prose"><h1>T</h1><p>A <strong>b</strong> <a href="/x/">c</a> <code>d</code>.</p><ul><li>one</li><li>two</li></ul><table><thead><tr><th>K</th><th>V</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr></tbody></table></article>');
  assert.equal(md, '## T\n\nA **b** [c](https://pragoptics.com/x/) `d`.\n\n- one\n- two\n\n| K | V |\n|---|---|\n| a | b |\n');
});
