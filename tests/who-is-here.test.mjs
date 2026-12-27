// WHO IS HERE (PO-0216, 2026-12-26; Cameron, inside a customer's environment: "we have this owner section, and that is supposed to refer to me because i am the
// platform owner"). In the rail and in the line over the page the platform's owner is called that, an agent an agent, and neither is mistaken for the
// environment's own owner. Read from the panel's source: its shell is not exported.
//
//   node --test tests/who-is-here.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
test('inside a customer\'s environment the rail and the line over the page say Platform owner for him and Agent for a support agent', () => {
  const shell = s.slice(s.indexOf('function agentShellHtml()'), s.indexOf('function agentShellHtml()') + 2600), line = s.slice(s.indexOf('function envInView()'), s.indexOf('function envInView()') + 500);
  assert.match(shell, /isOwner\(\) \? 'Platform owner' : 'Agent'/); assert.match(shell, /\$\{escapeHtml\(who\)\}, in their environment/); assert.match(line, /role: isOwner\(\) \? 'platform' : 'agent'/); assert.match(s, /ROLE_WORDS = \{ platform: 'Platform owner', owner: 'Owner'/); assert.match(s, /agent: 'Live Agent'/);
});
