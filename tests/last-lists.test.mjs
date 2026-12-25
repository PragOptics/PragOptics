import test from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';
import { routingListHtml } from '../src/account/routingList.js';
import { modelsListHtml, budgetListHtml } from '../src/account/aiLists.js';
import { renderAi, bindEnvironmentActions } from '../src/account/environment.js';

// The panel's last three tables written by hand (2026-12-25, PO-0044): who hears about what, the models' prices, and where the
// AI spend goes, each as the one list every other table is.
const cap = s => s[0].toUpperCase() + s.slice(1), h2 = { cap, cents: n => `${n}¢`, dollars: n => `$${(n / 100).toFixed(2)}` };
const text = el => el.textContent.replace(/\s+/g, ' ').trim();
const draw = html => { const page = smallPage(`<div id="host">${html}</div>`); return { page, all: sel => page.all(sel), one: sel => page.one(sel) }; };

const EVENTS = [
  { key: 'order.paid', label: 'New order', detail: 'A shop order was paid', group: 'Orders', configured: true },
  { key: 'order.late', label: 'Late <order>', detail: 'Nothing shipped in three days', group: 'Orders', configured: false },
  { key: 'vault', label: 'Credential incident', detail: 'Reason and action', group: 'Security', ownerManaged: true, ownerRequired: true, canManage: true },
  { key: 'owner.only', label: 'Owner notice', detail: 'Fixed', group: 'Security', ownerOnly: true }
];
const checks = (attr, key, on, list = ['admin', 'developer'], off = false) => list.map(a => `<label><input type="checkbox" ${attr}="${key}|${a}" ${on.includes(a) ? 'checked' : ''} ${off ? 'disabled' : ''}> ${a}</label>`).join('');
const routing = (more = {}) => routingListHtml({ events: EVENTS, routes: { 'order.paid': { roles: ['admin', 'developer'], userIds: ['u1'], email: true, sms: true }, vault: { roles: ['developer'], userIds: [] } }, owner: true, sms: true,
  h: { checks, audiences: ['admin', 'developer', 'platform-owner'], person: id => (id === 'u1' ? 'sam@example.test' : id) }, ...more });

test('who hears about what: every notice under the part of the platform it is about, its roles and channels to tick', () => {
  const p = draw(routing()); assert.deepEqual(p.all('h5').map(text), ['Orders 2', 'Security 2']); assert.deepEqual(p.all('.ev-label-main').map(el => text(el).replace(/ default$/, '')), EVENTS.map(e => e.label));
  assert.deepEqual(p.all('thead')[0].querySelectorAll('th').map(text), ['Event', 'Roles', 'Channels', 'Actions']);
  assert.deepEqual(p.all('[data-nt-role]').filter(i => i.checked).map(i => i.dataset.ntRole), ['order.paid|admin', 'order.paid|developer', 'order.late|admin', 'vault|developer'], 'one never saved goes to Admin');
  assert.deepEqual(p.all('[data-nt-ch]').filter(i => i.checked).map(i => i.dataset.ntCh), ['order.paid|email', 'order.paid|sms', 'order.late|email']);
  assert.match(text(p.one('#host')), /Named teammates: sam@example\.test/); assert.equal(p.all('.acct-tag').filter(t => text(t) === 'default').length, 1, 'the one nobody saved'); assert.equal(p.all('[data-nt-test]').length, 4);
});

test('what the platform owner always gets is not to be unticked, and only the owner changes or tests it', () => {
  const mine = draw(routing()), other = draw(routing({ owner: false }));
  assert.match(text(mine.one('#host')), /Platform owner · always included/); assert.equal((text(mine.one('#host')).match(/Email · required/g) || []).length, 2); assert.equal(mine.all('[data-nt-role="vault|platform-owner"]').length, 0);
  assert.deepEqual(mine.all('[data-nt-ch]').filter(i => /^(vault|owner)/.test(i.dataset.ntCh)), []); assert.equal(mine.all('[data-nt-role="vault|developer"]')[0].disabled, false);
  assert.deepEqual(other.all('[data-nt-test]').map(b => b.dataset.ntTest), ['order.paid', 'order.late']); assert.equal(other.all('[data-nt-role="vault|developer"]')[0].disabled, true);
  assert.match(text(other.one('#host')), /managed by a platform owner/); assert.match(text(other.one('#host')), /Owner-managed/);
});

test('texts wait until the platform can send them', () => {
  const p = draw(routing({ sms: false })), of = kind => p.all('[data-nt-ch]').filter(i => i.dataset.ntCh.endsWith(`|${kind}`));
  assert.ok(of('sms').every(i => i.disabled)); assert.ok(of('email').every(i => !i.disabled));
});

test('a test of a notice answers under its own line, and no second one goes out before it', () => {
  const out = draw(routing({ said: { key: 'order.late', text: 'Sending the test…', out: true } })); assert.ok(out.all('[data-nt-test]').every(b => b.disabled)); assert.deepEqual(out.all('tr[data-under="said"]').map(text), ['Sending the test…'], 'under that one and no other');
  const bad = draw(routing({ said: { key: 'order.late', text: 'Not sent <b>', bad: true } })); assert.equal(text(bad.one('.acct-error')), 'Not sent <b>'); assert.ok(bad.all('[data-nt-test]').every(b => !b.disabled));
});

test('as cards: a notice says what it is about, and everything stays to be ticked', () => {
  const p = draw(routing({ view: 'cards' })); assert.equal(p.all('.ev-label-card').length, 4); assert.equal(p.all('[data-nt-role]').length, 6); assert.match(text(p.all('.ev-label-card')[0]), /What it is ?A shop order was paid/);
});

const LANES = [{ lane: 'fast', model: 'model-small', priceCents: .4 }, { lane: 'smart', model: 'model-<big>', priceCents: 3 }];
test('the models: runs, price and spend stand right; on platform credit the runs of an own account are left out', () => {
  const byLane = { fast: { calls: 1200, ownCalls: 200, spendMicro: 50000, ownMicro: 20000 } }, h = { ...h2, perAnswer: l => `${l.priceCents}¢` };
  const p = draw(modelsListHtml({ lanes: LANES, byLane, defaultLane: 'smart', onOwn: false, h })), cells = r => r.querySelectorAll('td').map(text);
  assert.deepEqual(p.all('tbody tr').map(cells), [['Fastmodel-small', '1,000', '0.4¢', '$0.03'], ['Smart defaultmodel-<big>', '0', '3¢', '$0.00']]); assert.deepEqual(p.all('th.adm-num').map(text), ['Runs', 'Per answer', 'Spent']);
  assert.equal(cells(draw(modelsListHtml({ lanes: LANES, byLane, defaultLane: 'smart', onOwn: true, h })).all('tbody tr')[0])[1], '1,200');
});

const BUDGET = { installs: [{ installId: 'i-1', name: 'Front <desk>', module: 'assistant', lane: 'smart', model: 'model-<big>', effort: 'low', capMonth: 500, shareCents: 250, projectedAnswers: 83, limitedBy: 'share', answers: 12, spentCents: 36 }],
  lanes: LANES, efforts: ['low', 'high'], studio: { remainderCents: 750.4, spentCents: 5 } };
test('where the AI spend goes: a line for each assistant with its fields, and the Studio last with nothing to save', () => {
  const p = draw(budgetListHtml({ budget: BUDGET, manage: true, h: h2 })), rows = p.all('tbody tr'); assert.equal(rows.length, 2); assert.deepEqual(p.all('[data-budget-row]').map(r => r.dataset.budgetRow), ['i-1']);
  assert.deepEqual(p.all('[data-budget-row] [data-budget-field]').map(f => [f.dataset.budgetField, f.value]), [['lane', 'smart'], ['effort', 'low'], ['cap_month', '500'], ['share_cents', '250']]);
  assert.ok(p.all('[data-budget-field]').every(f => f.id && /Front <desk>/.test(f.getAttribute('aria-label'))), 'each named, so what is typed outlives a redraw'); assert.equal(new Set(p.all('[data-budget-field]').map(f => f.id)).size, 4);
  assert.match(text(rows[0]), /83by share.*12 · \$0\.36/); assert.match(text(rows[1]), /^The Studio.*750 ¢/); assert.ok(p.all('th.adm-num').map(text).includes('Share'));
});

test('on an account of your own there is no share; a person who may not change them reads the rows; while they are saved they rest', () => {
  const own = draw(budgetListHtml({ budget: { ...BUDGET, own: { provider: 'openai' }, studio: null }, manage: true, h: h2 })); assert.equal(own.all('[data-budget-field="share_cents"]').length, 0);
  assert.doesNotMatch(text(own.one('thead')), /Share/); assert.doesNotMatch(text(own.one('tbody')), /\$0\.36/);
  const read = draw(budgetListHtml({ budget: BUDGET, manage: false, h: h2 })); assert.equal(read.all('[data-budget-field]').length, 0); assert.match(text(read.all('tbody tr')[0]), /Smart ?model-<big> ?Low ?500 ?250 ¢/);
  assert.ok(draw(budgetListHtml({ budget: BUDGET, manage: true, busy: true, h: h2 })).all('[data-budget-field]').every(f => f.disabled));
});

test('Save on the page itself: a refusal is said by the button and what was typed stays; a saved budget says so and draws what the service kept', async () => {
  const page = smallPage('<main id="acctMain"></main>'), sent = [], waiting = []; let refuse = true;
  const deps = { escapeHtml: String, friendlyError: (ex, words) => ex?.data?.error || words, fmtDate: String, fmtDay: String, isAdmin: () => false, cachedPing: () => ({ user: {} }), teamPicked() {}, showError() {},
    async apiFetch(address, o = {}) {
      const at = new URL(address).pathname;
      if (at.endsWith('/tenant')) return { ok: true, canManage: true, canReadTeam: true, membership: { userId: 'u1', role: 'owner', status: 'ACTIVE' }, teams: [{ environmentId: 'env-1', organizationName: 'Harbor', role: 'owner', own: true }], tenant: { environmentId: 'env-1', phase: 'READY', organizationName: 'Harbor', role: 'owner' } };
      if (at.endsWith('/environment/ai')) return { ok: true, enabled: true, provider: { configured: true }, source: 'platform', balance: { balanceCents: 1000 }, month: {}, defaultLane: 'smart', lanes: LANES, byLane: {} };
      if (at.endsWith('/ai/budget') && o.method === 'PUT') {
        sent.push(JSON.parse(o.body).installs); waiting.push(text(page.one('#evAi')));
        if (refuse) throw Object.assign(new Error('no'), { status: 400, data: { error: 'The shares add up to 90.00 dollars. Lower one.' } });
        return { ok: true, ...BUDGET, installs: [{ ...BUDGET.installs[0], shareCents: 300 }] };
      }
      if (at.endsWith('/ai/budget')) return { ok: true, ...BUDGET };
      return { ok: true, agents: [] };
    } };
  bindEnvironmentActions(deps); await renderAi(page.one('#acctMain'), deps); await page.settle(); await page.settle();
  const share = () => page.one('[data-budget-field="share_cents"]'), save = () => page.one('[data-env-action="budget-save"]');
  await page.type('#evBudget-i-1-share_cents', '9000'); await page.press(save()); await page.settle();
  assert.equal(share().value, '9000'); assert.equal(Number(sent[0][0].share_cents), 9000); assert.match(text(page.one('#evAi')), /Save the rows ?The shares add up to 90\.00 dollars\. Lower one\./);
  refuse = false; await page.type('#evBudget-i-1-share_cents', '300'); await page.press(save()); await page.settle();
  assert.equal(share().value, '300'); assert.match(text(page.one('#evBudgetStatus')), /^Saved\.$/); assert.doesNotMatch(text(page.one('#evAi')), /Lower one/);
  assert.match(waiting[1], /Saving…/); assert.doesNotMatch(waiting[1], /Lower one/, 'the old refusal goes with the next press');
});

test('no assistant yet: the line says how one gets here, and the Studio still stands', () => {
  const p = draw(budgetListHtml({ budget: { ...BUDGET, installs: [] }, manage: true, h: h2 })); assert.match(text(p.one('.acct-empty')), /No assistant is installed on this lane yet/); assert.match(text(p.one('tbody')), /The Studio/);
});
