// What the owner lets the agent of an open request do (PO-0292, 2026-12-31): the Team tab's card, drawn and pressed
// through the tab's own code on a small page (tests/small-page.mjs), over a stand-in for the service that answers in the
// shapes of the backend's auth/teamScopes.js (read, write, writeAgent). The agent's switches stand first, are saved for
// that one agent, and are gone with the request; the roles' switches are saved as before. The request card says
// beforehand what an agent can do and leads here.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { smallPage } from './small-page.mjs';
import { renderTeam, bindTeamActions } from '../src/account/team.js';

const page = smallPage('<header></header><main id="acctMain"></main>');
const CATALOG = [
  { id: 'accept_agreements', label: 'Accept agreements', description: 'Can accept the Microsoft Customer Agreement for your business.', agent: false },
  { id: 'publish_sites', label: 'Publish sites and apps', description: 'Can put a saved version of a site or app live at its address.' },
  { id: 'expense_inventory', label: 'Expense out inventory', description: "Can take products out of your store's inventory as an expense, with the reason." },
  { id: 'refund_orders', label: 'Give money back', description: "Can refund an order to the customer's card through your Stripe account, and write down a refund you made another way. This moves your money." }
];
const refusal = (status, error, more = {}) => Object.assign(new Error(error), { status, data: { error, ...more } });
let role, agents, roles, sent, asked, refuse, audit;
async function answer({ method, path, body, query }) {
  if (path === '/tenant' && method === 'GET') return { ok: true, canManage: ['owner', 'admin'].includes(role), canReadTeam: true, membership: { userId: 'u-me', email: 'me@x.test', role, status: 'ACTIVE', limits: {} }, scopes: [], teamsTruncated: false, teams: [{ environmentId: 'env-1', organizationName: 'Acme', role, status: 'ACTIVE', own: true }], tenant: { environmentId: 'env-1', organizationName: 'Acme', tier: 'partner', phase: 'READY', provisioned: true, ownerEmail: 'me@x.test', seats: { used: 1, pending: 0, limit: 5, available: 4, over: 0 }, limits: {} } };
  if (path === '/tenant/members') return { ok: true, members: [], invites: [], roles: ['admin', 'developer', 'member', 'viewer'], assignable: [] };
  if (path === '/tenant/audit') return { ok: true, events: audit };
  if (path === '/tenant/scopes' && method === 'GET') { asked.push(query.get('agents')); return { ok: true, roles, catalog: CATALOG, canEdit: role === 'owner', role, mine: [], ...(['owner', 'admin'].includes(role) && query.get('agents') === '1' ? { agents } : {}) }; }
  if (path === '/tenant/scopes' && method === 'PUT') {
    sent.push(body); if (refuse) throw refuse;
    if (body.agent) { agents = agents.map(a => (a.userId === body.agent.userId ? { ...a, scopes: CATALOG.map(s => s.id).filter(id => body.agent.scopes.includes(id)) } : a)); return { ok: true, agents, changed: { agent: {} } }; }
    roles = { ...roles, ...body.roles }; return { ok: true, roles, changed: {} };
  }
  return { ok: true };
}
const D = {
  escapeHtml: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  apiFetch: async (u, { method = 'GET', body = '{}' } = {}) => { const at = new URL(u); return answer({ method, path: at.pathname.replace(/^.*\/v1/, ''), body: JSON.parse(body), query: at.searchParams }); },
  showError() {}, friendlyError: (ex, words) => words || ex.message, fmtDate: d => String(d), cachedPing: () => ({ user: { id: 'u-me' } }), toast() {}
};
const settle = async () => { for (let i = 0; i < 6; i += 1) await new Promise(r => setTimeout(r, 0)); };
const main = () => page.document.getElementById('acctMain');
async function team(as = 'owner') { role = as; main().innerHTML = ''; await renderTeam(main(), D); await settle(); return main().querySelector('#tmScopes'); }
const block = host => host.querySelector('.tm-scope-role.is-agent'), sw = (id, agent = 'u-agent') => main().querySelector(`[data-team-action="scope"][data-agent="${agent}"][data-scope="${id}"]`);
/** Pressed as a person does: turning on asks once, and the second press gives it. */
bindTeamActions(D);
const press = async b => { assert.ok(b && !b.disabled, 'nothing to press'); b.click(); await settle(); };
beforeEach(() => { agents = [{ userId: 'u-agent', email: 'agent@help.test', since: '2026-12-31T20:00:00Z', scopes: ['publish_sites'] }]; roles = { admin: ['refund_orders'], developer: [], member: [] }; sent = []; asked = []; refuse = null; audit = []; });

test('the agent of an open request stands first on the card, with the switches an agent can have and the words that they end with the request', async () => {
  const host = await team(), b = block(host); assert.ok(b, host.textContent.slice(0, 300)); assert.deepEqual(asked, ['1']); assert.equal(host.querySelector('.tm-scopes').firstElementChild, b, 'first');
  assert.match(b.textContent, /Your agent, agent@help\.test/); assert.match(b.textContent, /1 of 3 on/); assert.match(b.textContent, /until you close the request\. A new request starts without what you added\./); assert.doesNotMatch(b.textContent, /Accept agreements/, 'that one stays with the customer');
  assert.equal(sw('publish_sites').getAttribute('aria-checked'), 'true'); assert.equal(sw('refund_orders').getAttribute('aria-checked'), 'false'); assert.equal(host.querySelectorAll('.tm-scope-role').length, 4); const ids = [...host.querySelectorAll('[id]')].map(x => x.id); assert.equal(new Set(ids).size, ids.length, 'no two things share a name');
});
test('turning on giving money back asks once, is saved for that agent and nobody else, and shows what the service then holds; turning off saves at once', async () => {
  await team(); await press(sw('refund_orders')); assert.deepEqual(sent, [], 'the first press asks'); assert.match(sw('refund_orders').textContent, /Let your agent: Can refund an order to the customer's card/); await press(sw('refund_orders'));
  assert.deepEqual(sent, [{ agent: { userId: 'u-agent', scopes: ['publish_sites', 'refund_orders'] } }]); assert.equal(sw('refund_orders').getAttribute('aria-checked'), 'true'); assert.match(sw('refund_orders').textContent, /Saved/); assert.match(block(main()).textContent, /2 of 3 on/);
  await press(sw('publish_sites')); assert.deepEqual(sent[1], { agent: { userId: 'u-agent', scopes: ['refund_orders'] } }); assert.equal(sw('publish_sites').getAttribute('aria-checked'), 'false'); assert.deepEqual(roles, { admin: ['refund_orders'], developer: [], member: [] });
});
test('a refusal stands under the switch that was pressed, and nothing is shown as changed', async () => {
  await team(); refuse = refusal(409, 'This agent is not working for you any more.', { code: 'AGENT_GONE' }); await press(sw('refund_orders')); await press(sw('refund_orders'));
  assert.equal(sw('refund_orders').getAttribute('aria-checked'), 'false'); assert.match(sw('refund_orders').closest('.tm-scope').textContent, /This agent is not working for you any more\./); assert.equal(main().querySelectorAll('.tm-scope-err').length, 1);
});
test('the roles\' switches are saved as before, all three together, with an agent there or not', async () => {
  await team(); const b = () => main().querySelector('[data-team-action="scope"][data-role="member"][data-scope="refund_orders"]'); await press(b()); await press(b()); assert.deepEqual(sent, [{ roles: { admin: ['refund_orders'], developer: [], member: ['refund_orders'] } }]); assert.equal(b().getAttribute('aria-checked'), 'true');
  agents = []; const host = await team(); assert.equal(block(host), null); assert.equal(host.querySelectorAll('.tm-scope-role').length, 3); assert.match(main().textContent, /2 turned on/);
});
test('an administrator reads what the agent may do and changes nothing; a member does not see the agent at all; the history says what was turned on', async () => {
  let host = await team('admin'); assert.ok(block(host)); assert.equal(host.querySelector('[data-team-action="scope"]'), null); host = await team('member'); assert.equal(block(host), null);
  audit = [{ at: '2026-12-31T21:00:00Z', action: 'agent.scopes.set', actorEmail: 'me@x.test', targetEmail: 'agent@help.test', detail: { changed: { gave: ['refund_orders'], took: ['publish_sites'] } } }]; await team(); assert.match(main().textContent, /Changed what the agent can do/); assert.match(main().textContent, /turned on: Give money back; turned off: Publish sites and apps/);
});
test('the request says beforehand what an agent can do and what waits for the owner, and leads from the open case to the switches', () => {
  const src = fs.readFileSync(new URL('../src/account/liveAgents.js', import.meta.url), 'utf8'), account = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
  assert.match(src, /Giving your customers’ money back[^<]*stay off until you turn them on, on the Team tab/); assert.match(src, /what you turned on ends with it, and a new request starts without it/); assert.match(src, /data-acct-section="team" data-acct-card="roles"/); assert.match(account, /team: \{[^}]*roles: 'tmScopes'/);
});
