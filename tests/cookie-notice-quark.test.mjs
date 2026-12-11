import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// 2026-12-11 (Cameron): signed in, pressing Got it on the storage notice opened Quark instead. Quark stands in the
// bottom-right corner above the notice's layer (quark.css), so wherever Got it ran under him he took the click. While
// Quark is shown, the notice sits above him.
const notice = readFileSync(new URL('../css/components/cookie-notice.css', import.meta.url), 'utf8');
const quark = readFileSync(new URL('../css/components/quark.css', import.meta.url), 'utf8');
test('the storage notice sits above Quark while he stands in the corner', () => {
  const rule = notice.match(/body:has\(\.quark-char:not\(\.quark-hidden\)\)\s*\.cn-host\s*\{([^}]*)\}/);
  assert.ok(rule, 'a rule moves the notice while Quark is shown');
  assert.match(rule[1], /bottom:\s*calc\(var\(--quark-corner-block[^;]*83px/, 'it clears his corner and his 83 px height');
  assert.match(quark, /\.quark-char\s*\{[^}]*height:\s*83px/, 'Quark is still 83 px tall; change both together');
});
