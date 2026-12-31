// EVERY CARD FIELD OF THE SITE STANDS OPEN (2026-12-30; src/runtime/cardFields.js). Left unsaid, Stripe decides whether its fields show at once, and folded them away behind a press on Card on a live account.
//
//   node --test tests/card-fields.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CARD_FIELDS } from '../src/runtime/cardFields.js';
const src = new URL('../src/', import.meta.url), files = readdirSync(src, { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.js') && !f.startsWith('vendor/'));
test('Stripe is told that the fields show at once', () => { assert.deepEqual(CARD_FIELDS, { layout: { type: 'tabs', defaultCollapsed: false } }); assert.ok(Object.isFrozen(CARD_FIELDS) && Object.isFrozen(CARD_FIELDS.layout), 'one page cannot change it for the others'); });
test('no page draws a card field without it, and every page that uses it has it', () => {
  let drawn = 0;
  for (const f of files) {
    const text = readFileSync(new URL(f, src), 'utf8'); for (const m of text.matchAll(/\.create\(\s*(['"`])payment\1\s*([,)])\s*([\w.]*)/g)) { drawn++; assert.equal(m[2] + m[3], ',CARD_FIELDS', f); assert.match(text, /import \{ CARD_FIELDS \} from ['"][./]*runtime\/cardFields\.js['"];/, f); }
  }
  assert.equal(drawn, 7, 'plans, AI credit, a domain, its renewal, live agents, billing and the shop\'s checkout');
});
