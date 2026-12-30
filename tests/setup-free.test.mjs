// An account that chose to stay on Free is not told of a plan by its setup card (2026-12-30, PO-0039). Seen on live that day in
// the account of Shopify's reviewers: right under the title it read "Required ... 1 more with a plan ... Next: A paid plan". Since
// then the backend's list has nothing that costs money among the required steps for such an account and says so (staysFree).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/account/setup.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const from = source.indexOf('function sectionOf(link) {'), to = source.indexOf('\n/**\n * One step of the stepper');
assert.ok(from > 0 && to > from);
const D = { escapeHtml: s => String(s) }, ringHtml = (d, t) => `[${d}/${t}]`, ico = () => '', SECTION_ALIAS = { billing: 'subscription' }, SECTIONS = new Set(['profile', 'subscription', 'environment']), ID = 'acctSetup';
const { tally, rowHtml } = vm.runInNewContext(source.slice(from, to) + '; ({ tally, rowHtml })', { D, ringHtml, ico, SECTION_ALIAS, SECTIONS, ID });
const card = d => { const t = tally(d); return rowHtml(d, false, t, t.required.done >= t.required.total, false).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
const step = (id, state, optional = false, title = id) => ({ id, title, state, optional, why: '', needs: '', link: { section: 'billing' } });
const free = (staysFree, plan) => ({ staysFree, groups: [{ id: 'a', steps: [step('profile.name', 'done'), plan, step('environment.ready', 'done'), step('environment.sandbox', 'off', true), step('connections.stripe', 'off', true), step('connections.shopify', 'open', true, 'A Shopify supplier')] }] });

test('an account that stays on Free is set up, and no plan is mentioned to it', () => {
  const words = card(free(true, step('billing.plan', 'done', false, 'Your plan')));
  assert.match(words, /Your account is set up/); assert.match(words, /3 of 3 done/); assert.match(words, /Next: A Shopify supplier/); assert.doesNotMatch(words, /with a plan|on your plan|paid plan/);
});
test('an account that has not chosen yet, and a subscriber, read what they read before', () => {
  assert.match(card(free(undefined, step('billing.plan', 'next', false, 'A paid plan'))), /2 of 3 done .*Next: A paid plan .*2 more with a plan/);
  assert.match(card(free(false, step('billing.plan', 'done', false, 'A paid plan'))), /2 more not on your plan/);
});
