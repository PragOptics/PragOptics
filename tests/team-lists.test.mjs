// The Team tab's two lists, Members and the invites (2026-12-24, PO-0044): drawn and pressed through the tab's own code on
// a small page (tests/small-page.mjs), over a stand-in for the service that keeps the team and answers in its shapes and
// its words (backend auth/tenantPolicy.js memberView, inviteView, tenantView; auth/tenantStore.js for each refusal).
// Where a person or an invite stands comes from one answer; a row is one line until its icon is pressed; what ends
// someone's seat asks first; and what a press did, or why it was refused, is said where it was pressed.

import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';
import { renderTeam, bindTeamActions } from '../src/account/team.js';
import { MEMBERS_LIST, INVITES_LIST, memberGroups, memberStanding, inviteStanding, invitesShown, membersShown } from '../src/account/customerLists.js';
import { FIRST_ROWS, rememberListFilter, rememberListView, rowsDrawn, toggleAllRows, recordListHtml } from '../src/account/recordList.js';
import { esc } from '../src/ui/words.js';

const DAY = 86400000, GB = 1024 ** 3, at = days => new Date(Date.now() + days * DAY).toISOString();
const PLAN = { apiCalls: 100000, storageBytes: 100 * GB };
const page = smallPage('<header></header><main id="acctMain"></main>');

/* ---------- the service ---------- */

const SEATED = ['owner', 'admin', 'developer', 'member'], ORDER = ['owner', 'admin', 'developer', 'member', 'viewer'];
const person = (name, role, more = {}) => ({ userId: `u-${name}`, email: `${name}@x.test`, role, status: 'ACTIVE', seat: SEATED.includes(role), allowance: {}, joinedAt: at(-90), updatedAt: at(-3), invitedBy: 'riley@x.test', suspendedByOwner: false, ...more });
const PEOPLE = () => [
  person('noa', 'member'), person('riley', 'owner', { invitedBy: '' }), person('vic', 'viewer'), person('sam', 'developer', { allowance: { apiCalls: 5000 } }), person('pat', 'admin'), person('ada', 'admin'),
  person('dee', 'member'), person('fay', 'member'), person('jo', 'member', { status: 'SUSPENDED', suspendedByOwner: true }), person('ned', 'member', { status: 'SUSPENDED' })
];
const invite = (inviteId, email, role, status, days) => ({ inviteId, email, role, status, seat: SEATED.includes(role), createdAt: at(days), expiresAt: at(days + 7), createdBy: 'riley@x.test' });
const INVITES = () => [
  invite('i-new', 'new.hire@x.test', 'member', 'PENDING', -1), invite('i-lead', 'lead@x.test', 'admin', 'PENDING', -2), invite('i-late', 'late@x.test', 'member', 'EXPIRED', -20),
  invite('i-gone', 'wrong@x.test', 'member', 'REVOKED', -30), invite('i-dee', 'dee@x.test', 'member', 'ACCEPTED', -90)
];
const refusal = (status, error, more = {}) => Object.assign(new Error(error), { status, data: { error, ...more } });
const WHO = { owner: 'u-riley', admin: 'u-ada', member: 'u-dee', viewer: 'u-vic' };

let team, me, platformOwner, sent, wait, broken, extraTeams;
/** One request, answered from the team as it stands now. */
async function answer({ method, path, body, tenant }) {
  if (method === 'POST' && wait) await wait;
  if (broken?.(method, path)) throw broken(method, path);
  const mine = team.people.find(p => p.userId === me), manage = ['owner', 'admin'].includes(mine?.role), who = team.people.find(p => p.userId === body.userId);
  const name = tenant && tenant !== 'env-1' ? extraTeams.find(t => t.environmentId === tenant)?.organizationName : team.name;
  if (path === '/tenant' && method === 'GET') {
    if (!mine) return { ok: true, tenant: null, membership: null, teams: [], teamsTruncated: false, needsTenant: true, needsSubscription: false, provisioning: false };
    const used = team.people.filter(p => p.seat).length, pending = team.invites.filter(i => i.status === 'PENDING' && i.seat).length;
    return {
      ok: true, canManage: manage, canReadTeam: mine.role !== 'viewer', membership: { ...mine, limits: PLAN }, scopes: [], teamsTruncated: false,
      teams: [{ environmentId: 'env-1', organizationName: team.name, role: mine.role, status: 'ACTIVE', own: true }, ...extraTeams],
      tenant: { environmentId: tenant || 'env-1', organizationName: name, tier: 'partner', phase: 'READY', provisioned: true, ownerEmail: 'riley@x.test', seats: { used, pending, limit: 14, available: Math.max(0, 14 - used - pending), over: 0 }, limits: PLAN }
    };
  }
  if (path === '/tenant/members' && method === 'GET') return { ok: true, members: structuredClone(team.people).map(p => ({ ...p, ...(platformOwner ? { isAgent: team.agents.has(p.userId) } : {}) })), invites: manage ? structuredClone(team.invites) : [], roles: ORDER, assignable: mine.role === 'owner' ? ['admin', 'developer', 'member', 'viewer'] : mine.role === 'admin' ? ['developer', 'member'] : [] };
  if (path === '/tenant/audit') return { ok: true, events: [] };
  if (path === '/tenant/scopes') throw refusal(404, 'Not found');
  if (path === '/environment/working') return { ok: true, copies: team.copies };
  if (path === '/tenant/members/patch') {
    if (!who) throw refusal(404, 'That person is not on the team.');
    if ('role' in body) Object.assign(who, { role: body.role, seat: SEATED.includes(body.role) });
    if ('status' in body) Object.assign(who, { status: body.status, suspendedByOwner: body.status === 'SUSPENDED' && mine.role === 'owner' });
    if ('allowance' in body) who.allowance = body.allowance;
    return { ok: true, member: structuredClone(who) };
  }
  if (path === '/tenant/members/remove') { team.people = team.people.filter(p => p !== who); return { ok: true, removed: body.userId }; }
  if (path === '/tenant/invites') {
    if (team.people.some(p => p.email === body.email)) throw refusal(409, 'That person is already on the team.');
    const made = invite(`i-${team.invites.length + 1}`, body.email, body.role, 'PENDING', 0); team.invites.unshift(made);
    return { ok: true, invite: structuredClone(made), link: 'https://pragoptics.test/?invite=one-time', emailed: true };
  }
  if (path === '/tenant/invites/revoke') { team.invites.find(i => i.inviteId === body.inviteId).status = 'REVOKED'; return { ok: true }; }
  if (path === '/tenant/rename') { if (!body.organizationName) throw refusal(400, 'Give the team a name between 1 and 80 characters.'); team.name = body.organizationName; return { ok: true, organizationName: team.name }; }
  if (path === '/tenant/leave') { team.people = team.people.filter(p => p.userId !== me); return { ok: true, left: 'env-1' }; }
  throw refusal(404, `no such route here: ${method} ${path}`);
}
const deps = {
  escapeHtml: esc, friendlyError: (_e, words) => words, fmtDate: iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }), isAdmin: () => platformOwner,
  cachedPing: () => ({ user: { isOwner: platformOwner } }), teamPicked() {}, grantAgent: async (userId, email, on) => { sent.push({ method: 'POST', path: 'agent flag', body: { userId, email, on } }); team.agents[on ? 'add' : 'delete'](userId); },
  showError(id, text) { const el = document.getElementById(id); if (el) { el.textContent = text; el.hidden = !text; } },
  async apiFetch(address, { method = 'GET', body = '{}' } = {}) {
    const u = new URL(address), call = { method, path: u.pathname.replace(/^.*?\/v1/, ''), body: JSON.parse(body), tenant: u.searchParams.get('tenant') || JSON.parse(body).tenant || '' };
    if (method !== 'GET') sent.push({ method, path: call.path, body: call.body });
    return answer(call);
  }
};
bindTeamActions(deps);

/** The tab opened by this person, every list as it is on a first visit. */
async function open(as = 'owner', { filters = {}, views = {} } = {}) {
  me = WHO[as];
  for (const [name, first] of [[MEMBERS_LIST, 'all'], [INVITES_LIST, 'pending']]) { rememberListFilter(name, filters[name] || first); rememberListView(name, views[name] || 'list'); }
  const main = page.one('#acctMain'); main.innerHTML = '';
  await renderTeam(main, deps); await page.settle();
  sent.length = 0; page.broughtIntoView.length = 0;
}
beforeEach(async () => {
  team = { name: 'Harbor', people: PEOPLE(), invites: INVITES(), copies: [], agents: new Set() };
  [platformOwner, sent, wait, broken, extraTeams] = [false, [], null, null, []]; page.byKeys = false; sessionStorage.clear();
  // what an earlier test left open or said goes with a fresh look at the team, as it does for a person who changes teams
  await open(); const picker = document.createElement('select'); picker.id = 'tmSwitch'; page.body.append(picker); page.send('change', picker); await page.settle(); picker.remove(); sent.length = 0;
});

/* ---------- what is on the page ---------- */

const { words } = page;
/** A list as it is drawn: its groups by heading, each a list of rows with the lines that stand under them. */
function drawn(name) {
  const out = {};
  for (const g of page.all(`[data-list-view][data-list="${name}"] .ev-label-group`)) {
    const rows = [];
    for (const tr of g.querySelectorAll('tbody > tr')) { if (tr.dataset.under) rows.at(-1).under[tr.dataset.under] = tr; else rows.push({ tr, name: words(tr.querySelector('.ev-label-main')), under: {} }); }
    for (const card of g.querySelectorAll('.ev-label-card')) rows.push({ tr: card, name: words(card.querySelector('strong')), under: {} });
    out[g.getAttribute('aria-label')] = Object.assign(rows, { heads: g.querySelectorAll('thead th').map(words), heading: words(g.querySelector('h5')), at: g });
  }
  return out;
}
const names = g => (g || []).map(r => r.name.replace('@x.test', ''));
const row = (who, name = MEMBERS_LIST) => Object.values(drawn(name)).flat().find(r => r.name.startsWith(`${who}@x.test`));
const icons = r => r.tr.querySelectorAll('.act-row [data-team-action]').map(b => b.dataset.teamAction);
const button = (action, who) => page.one(`[data-team-action="${action}"]${who ? `[data-user="u-${who}"]` : ''}`);
const icon = (action, who) => row(who).tr.querySelector(`[data-team-action="${action}"]`);
const filters = name => page.all(`[data-list-action="filter"][data-list="${name}"]`).map(b => `${words(b)}${b.getAttribute('aria-pressed') === 'true' ? ' *' : ''}`);
/** What the last press is said to have done, and where: under which row, or at the top of which card. */
function said() {
  const all = page.all('[data-said]'); assert.ok(all.length <= 1, 'said once'); if (!all.length) return null;
  const line = all[0].closest('tr, .ev-label-card'), holder = line?.matches('tr') ? (() => { let p = line; while (p.dataset.under) p = p.previousElementSibling; return p; })() : line;
  return { text: words(all[0]), refused: all[0].classList.contains('acct-error'), under: holder ? words(holder.querySelector('.ev-label-main, strong')).replace(/@.*/, '') : '', card: all[0].closest('[data-card]')?.dataset.card || 'the team' };
}
const lines = () => page.all('.is-asking').length;

/* ---------- where each stands ---------- */

test('where a person stands is one answer: only a suspended person is anything but active', () => {
  assert.deepEqual(memberStanding(person('a', 'member')), { state: 'active', word: 'active', tone: 'is-verified' });
  assert.deepEqual(memberStanding(person('a', 'member', { status: 'suspended' })), { state: 'suspended', word: 'suspended', tone: 'is-pending' });
  assert.equal(memberStanding(person('a', 'member', { status: 'HELD' })).state, 'active', 'the service lets in everyone but the suspended');
  assert.deepEqual(memberGroups([person('a', 'member')]).map(g => g.heading), ['Active'], 'a group with nobody in it is left out');
  assert.deepEqual(memberGroups(null), []);
});

test('where an invite stands is one answer: waiting, or past and how; a status this page does not know is never waiting', () => {
  for (const [status, state, word] of [['PENDING', 'pending', 'pending'], ['ACCEPTED', 'past', 'accepted'], ['EXPIRED', 'past', 'expired'], ['REVOKED', 'past', 'withdrawn'], ['HELD', 'past', 'held'], [undefined, 'past', 'closed']]) {
    const s = inviteStanding({ status }); assert.deepEqual([s.state, s.word], [state, word], String(status));
  }
});

/* ---------- the people, for each role ---------- */

test('the owner sees the people by standing, the highest role first, and may act on everyone but the owner', async () => {
  const g = drawn(MEMBERS_LIST);
  assert.deepEqual(Object.values(g).map(x => x.heading), ['Active 8', 'Suspended 2']);
  assert.deepEqual(names(g.Active), ['riley', 'ada', 'pat', 'sam', 'dee', 'fay', 'noa', 'vic']); assert.deepEqual(names(g.Suspended), ['jo', 'ned']);
  assert.deepEqual(g.Active.heads, ['Person', 'Role', 'Status', 'Allowance', 'Actions']);
  assert.deepEqual(icons(row('riley')), [], 'nothing is done to the owner here'); assert.equal(words(row('riley').tr.querySelector('.ev-label-sub')), 'you');
  assert.deepEqual(icons(row('ada')), ['allow-edit', 'suspend', 'remove']); assert.deepEqual(icons(row('jo')), ['allow-edit', 'restore', 'remove'], 'the owner ends a suspension of their own');
  assert.equal(words(page.one('[data-card="team:members"] .ev-card-sum')), '10 people, 2 suspended');
  assert.match(words(row('sam').tr), /5,000 calls$/); assert.match(words(row('dee').tr), /Plan limit$/); assert.equal(words(row('vic').tr.querySelector('.ev-label-sub')), 'no seat');
  assert.deepEqual(filters(MEMBERS_LIST), ['Active (8)', 'Suspended (2)', 'All (10) *'], 'it opens on everyone');
});

test('with nobody suspended there is nothing to filter, and a filter chosen before does not hide anyone', async () => {
  team.people = PEOPLE().filter(p => p.status === 'ACTIVE');
  await open('owner', { filters: { [MEMBERS_LIST]: 'suspended' } });
  assert.deepEqual(filters(MEMBERS_LIST), []); assert.equal(Object.values(drawn(MEMBERS_LIST)).flat().length, 8);
});

test('an admin acts on developers, members and viewers, and never on what is the owner\'s to end', async () => {
  await open('admin');
  for (const who of ['riley', 'ada', 'pat']) { assert.deepEqual(icons(row(who)), [], who); assert.equal(row(who).tr.querySelector('select'), null, who); }
  assert.deepEqual(icons(row('dee')), ['allow-edit', 'suspend', 'remove']); assert.deepEqual(icons(row('ned')), ['allow-edit', 'restore', 'remove'], 'an admin suspended them');
  assert.deepEqual(icons(row('jo')), ['allow-edit'], 'the service refuses an admin both Restore and Remove here'); assert.equal(words(row('jo').under.whose), 'The owner suspended them, so only the owner can restore or remove them.');
  assert.equal(row('ned').under.whose, undefined);
  const roles = row('dee').tr.querySelector('select').options; assert.deepEqual(roles.map(o => o.value), ['developer', 'member']);
  const vic = row('vic').tr.querySelector('select').options; assert.deepEqual(vic.map(o => [o.value, o.disabled]), [['developer', false], ['member', false], ['viewer', true]], 'the role they hold is shown, and not one an admin gives');
});

test('a member reads the list with nothing to press, and no column for it; a viewer reads no list', async () => {
  await open('member');
  assert.deepEqual(drawn(MEMBERS_LIST).Active.heads, ['Person', 'Role', 'Status', 'Allowance']); assert.equal(page.all('[data-card="team:members"] [data-team-action], [data-card="team:members"] select').length, 0);
  assert.equal(page.all('[data-card="team:invite"]').length, 0);
  await open('viewer');
  assert.equal(page.all(`[data-list="${MEMBERS_LIST}"]`).length, 0); assert.match(words(page.one('#tmBody')), /You are a viewer on this team/);
});

test('what a person is working on stands under them, never in a column that pushes the others out of sight', async () => {
  const copy = (who, name, baseVersion) => ({ userId: `u-${who}`, projectId: `p-${name}`, name, baseVersion, updatedAt: '2026-12-22T12:00:00Z' });
  team.copies = [copy('sam', 'Shop <b>new</b>', 14), copy('dee', 'A', 0), copy('dee', 'B', 2), copy('dee', 'C', 3), copy('dee', 'D', 4), copy('dee', 'E', 5)];
  await open();
  assert.equal(words(row('sam').under.working), 'Working on Shop <b>new</b> (from version 14, Dec 22, 2026), in their own copy.');
  assert.match(words(row('dee').under.working), /^Working on A \(not saved yet, .*; B .*; C .* and 2 more, in their own copy\.$/);
  assert.match(words(page.one('[data-card="team:members"] .ev-card-sum')), /, 2 working in Live$/); assert.equal(row('fay').under.working, undefined);
});

/* ---------- one line open at a time ---------- */

test('an icon opens its line under its own row, stays lit without a bubble, and a second press closes it', async () => {
  await page.press(icon('suspend', 'dee'));
  assert.equal(lines(), 1); assert.match(words(row('dee').under.suspend), /^Suspend dee@x\.test\? They stay on the team and keep their seat, but can't use it until they are restored\./);
  const lit = icon('suspend', 'dee'); assert.ok(lit.classList.contains('is-on')); assert.equal(lit.getAttribute('aria-expanded'), 'true'); assert.equal(lit.getAttribute('data-tip'), null, 'a bubble would cover the question'); assert.ok(lit.getAttribute('aria-label'));
  assert.equal(icon('suspend', 'fay').getAttribute('aria-expanded'), 'false'); assert.ok(icon('suspend', 'fay').getAttribute('data-tip'));
  assert.equal(words(document.activeElement), 'Leave them as they are', 'the keyboard is on the answer that changes nothing');
  assert.ok(page.broughtIntoView.some(b => b.el.closest('tr') === row('dee').under.suspend), 'the question is brought into view');
  await page.press(icon('suspend', 'dee'));
  assert.equal(lines(), 0); assert.equal(document.activeElement, icon('suspend', 'dee'), 'the keyboard is back on the icon'); assert.deepEqual(sent, []);
});

test('opening another line closes the one before it, on the same person, on another, or on the team\'s own card', async () => {
  await page.press(icon('allow-edit', 'dee')); assert.equal(document.activeElement.id, 'tmAllowCalls-u-dee', 'a form takes the keyboard in its first field');
  await page.press(icon('remove', 'dee')); assert.deepEqual(Object.keys(row('dee').under), ['remove']);
  await page.press(icon('remove', 'fay')); assert.deepEqual(Object.keys(row('dee').under), []); assert.deepEqual(Object.keys(row('fay').under), ['remove']);
  await page.press('[data-team-action="rename"]'); assert.equal(lines(), 1); assert.equal(document.activeElement.id, 'tmNameInput');
  await page.press('[data-team-action="revoke"][data-invite="i-new"]'); assert.equal(lines(), 1); assert.ok(row('new.hire', INVITES_LIST).under.withdraw);
  await page.press('[data-team-action="line-close"]'); assert.equal(lines(), 0); assert.equal(document.activeElement.dataset.invite, 'i-new'); assert.deepEqual(sent, []);
});

/* ---------- what ends a seat asks first ---------- */

test('suspend, remove, a move to viewer and a withdrawal each ask first and send one request when their own button is pressed', async () => {
  const cases = [
    ['suspend', () => page.press(icon('suspend', 'dee')), 'confirm-suspend', '/tenant/members/patch', { userId: 'u-dee', status: 'SUSPENDED' }, "dee@x.test is suspended: they can't use the team until they are restored."],
    ['remove', () => page.press(icon('remove', 'dee')), 'confirm-remove', '/tenant/members/remove', { userId: 'u-dee' }, 'dee@x.test is removed from the team. Their seat is open.'],
    ['viewer', () => page.pick('[data-team-role="u-dee"]', 'viewer'), 'confirm-viewer', '/tenant/members/patch', { userId: 'u-dee', role: 'viewer' }, 'dee@x.test is a Viewer now. Their seat is open.'],
    ['withdraw', () => page.press('[data-team-action="revoke"][data-invite="i-new"]'), 'confirm-withdraw', '/tenant/invites/revoke', { inviteId: 'i-new' }, 'The invite to new.hire@x.test is withdrawn: its link no longer works.']
  ];
  for (const [what, ask, yes, path, body, words] of cases) {
    Object.assign(team, { people: PEOPLE(), invites: INVITES() }); await open();
    await ask(); assert.deepEqual(sent, [], `${what}: nothing is sent by the first press`); assert.equal(lines(), 1, what);
    await page.press(button(yes)); assert.deepEqual(sent, [{ method: 'POST', path, body }], what); assert.equal(said().text, words, what); assert.equal(lines(), 0, `${what}: its line is closed`);
  }
});

test('the question names what goes with the seat, and says so only of someone who holds one', async () => {
  await page.press(icon('remove', 'dee')); assert.match(words(row('dee').under.remove), /Their seat ends, and with it their included mailbox and any license given to them\. Once a mailbox ends, Microsoft keeps its mail for 30 days, then deletes it\./);
  await page.press(icon('remove', 'vic')); assert.match(words(row('vic').under.remove), /They hold no seat, so nothing else changes\./);
  await page.press(button('confirm-remove')); assert.equal(said().text, 'vic@x.test is removed from the team.', 'a viewer frees no seat');
  await page.press(icon('suspend', 'dee')); await page.press(button('confirm-suspend')); await page.press(icon('restore', 'dee'));
  assert.deepEqual(sent.at(-1).body, { userId: 'u-dee', status: 'ACTIVE' }, 'Restore ends nothing: it is sent at once'); assert.equal(said().text, 'dee@x.test can use the team again.');
});

test('a role is sent at once, the one they hold sends nothing, and a pick of viewer goes back until it is confirmed', async () => {
  await page.pick('[data-team-role="u-dee"]', 'member'); assert.deepEqual(sent, []);
  await page.pick('[data-team-role="u-dee"]', 'developer'); assert.deepEqual(sent, [{ method: 'POST', path: '/tenant/members/patch', body: { userId: 'u-dee', role: 'developer' } }]); assert.deepEqual(said(), { text: 'dee@x.test is a Developer now.', refused: false, under: 'dee', card: 'team:members' });
  await page.pick('[data-team-role="u-dee"]', 'viewer'); assert.equal(page.one('[data-team-role="u-dee"]').value, 'developer', 'they are a developer until it is confirmed'); assert.equal(sent.length, 1);
  await page.pick('[data-team-role="u-dee"]', 'viewer'); assert.equal(lines(), 1, 'picked again, it still asks');
});

/* ---------- the answer stands where the press was ---------- */

test('the answer is under the person, also when they moved to the other group, and is brought into view', async () => {
  page.places = el => (el.dataset?.said !== undefined ? { top: 1500, bottom: 1530 } : {});
  await page.press(icon('suspend', 'dee')); page.broughtIntoView.length = 0; await page.press(button('confirm-suspend'));
  assert.deepEqual(names(drawn(MEMBERS_LIST).Suspended), ['dee', 'jo', 'ned']); assert.equal(said().under, 'dee'); assert.ok(page.broughtIntoView.some(b => b.el.querySelector('[data-said]')), 'below the window it is brought in');
  page.places = null;
  await open(); assert.equal(said(), null, 'once seen, it is not said again the next time the tab opens');
});

test('with the row gone the answer stands beside where it was, and on cards at the top of the card', async () => {
  await page.press(icon('remove', 'fay')); await page.press(button('confirm-remove')); assert.deepEqual([said().under, row('fay')], ['dee', undefined]);
  await page.press(icon('remove', 'ada')); await page.press(button('confirm-remove')); assert.equal(said().under, 'riley');
  await open('owner', { views: { [MEMBERS_LIST]: 'cards' } });
  await page.press(icon('remove', 'noa')); assert.equal(lines(), 1); await page.press(button('confirm-remove')); assert.deepEqual([said().under, said().card], ['', 'team:members']);
});

test('under a filter that no longer shows the person, the answer is still said', async () => {
  await open('owner', { filters: { [MEMBERS_LIST]: 'suspended' } });
  await page.press(icon('restore', 'ned')); assert.deepEqual(names(drawn(MEMBERS_LIST).Suspended), ['jo']); assert.deepEqual([said().text, said().under], ['ned@x.test can use the team again.', 'jo']);
  await page.press(icon('restore', 'jo')); assert.equal(filters(MEMBERS_LIST).length, 0, 'nobody is suspended: everyone is shown'); assert.equal(said().under, 'jo');
});

test('a refusal is said under the row in the service\'s own words, with the form and what was typed as they were', async () => {
  broken = (m, p) => (p === '/tenant/members/patch' ? refusal(403, 'Your role cannot change that person\'s status.') : null);
  await page.press(icon('suspend', 'dee')); await page.press(button('confirm-suspend')); assert.deepEqual(said(), { text: "Your role cannot change that person's status.", refused: true, under: 'dee', card: 'team:members' }); assert.equal(lines(), 1, 'the question is still there');
  await page.press(icon('allow-edit', 'sam')); assert.equal(said(), null, 'the next press clears it'); page.type('#tmAllowCalls-u-sam', '6000'); await page.press(button('allow-save'));
  assert.equal(said().refused, true); assert.equal(page.one('#tmAllowCalls-u-sam').value, '6000');
  broken = (m, p) => (p === '/tenant/members/patch' ? new Error('no answer') : null); await page.press(button('allow-save')); assert.equal(said().text, 'That change did not go through.', 'an answer that never came has words of its own');
});

/* ---------- the cap ---------- */

test('a cap that cannot be is refused where it was typed, and nothing is sent', async () => {
  const calls = 'API calls a month: a whole number from 1 to 100,000, or blank for the plan limit.', storage = 'Storage: more than 0 and up to 100 GB, or blank for the plan limit.';
  await page.press(icon('allow-edit', 'dee'));
  for (const [box, typed, sentence] of [['Calls', '0', calls], ['Calls', '-5', calls], ['Calls', '1.5', calls], ['Calls', '100001', calls], ['Calls', null, calls], ['Gb', '0', storage], ['Gb', '-1', storage], ['Gb', '100.5', storage], ['Gb', null, storage]]) {
    page.type('#tmAllowCalls-u-dee', ''); page.type('#tmAllowGb-u-dee', '');
    const id = `tmAllow${box}-u-dee`; page.type(`#${id}`, typed ?? 'ten', { letters: typed === null }); await page.press(button('allow-save'));
    assert.deepEqual([said()?.text, said()?.refused, said()?.under], [sentence, true, 'dee'], `${box} ${typed}`); assert.equal(document.activeElement.id, id, 'the keyboard is in the box it is about'); if (typed) assert.equal(page.one(`#${id}`).value, typed, 'as typed');
  }
  assert.deepEqual(sent, [], 'a storage of 0 used to be sent as blank, which gives the whole plan');
});

test('a cap is sent as typed and said as the service answers it; blank and the button both go back to the plan', async () => {
  await page.press(icon('allow-edit', 'dee')); assert.equal(page.all('[data-team-action="allow-clear"]').length, 0, 'someone with no cap has none to take off');
  page.type('#tmAllowCalls-u-dee', '5000'); page.type('#tmAllowGb-u-dee', '3.5'); await page.key('Enter');
  assert.deepEqual(sent, [{ method: 'POST', path: '/tenant/members/patch', body: { userId: 'u-dee', allowance: { apiCalls: 5000, storageBytes: 3.5 * GB } } }]); assert.equal(said().text, 'dee@x.test is capped at 5,000 API calls a month and 3.5 GB.'); assert.equal(lines(), 0);
  await page.press(icon('allow-edit', 'dee')); assert.deepEqual([page.one('#tmAllowCalls-u-dee').value, page.one('#tmAllowGb-u-dee').value], ['5000', '3.5']);
  await page.press(button('allow-clear')); assert.deepEqual(sent.at(-1).body, { userId: 'u-dee', allowance: {} }); assert.equal(said().text, 'dee@x.test is back on the plan limit.');
  await page.press(icon('allow-edit', 'sam')); page.type('#tmAllowCalls-u-sam', ''); await page.press(button('allow-save')); assert.deepEqual(sent.at(-1).body, { userId: 'u-sam', allowance: {} }); assert.equal(said().text, 'sam@x.test is on the plan limit.');
});

/* ---------- one change at a time ---------- */

test('while a change is out nothing else is sent, the control says what it is doing, and what is typed meanwhile stays', async () => {
  let go; wait = new Promise(r => { go = r; });
  await page.press(icon('suspend', 'dee')); await page.press(button('confirm-suspend'));
  assert.equal(words(button('confirm-suspend')), 'Suspending…'); assert.equal(button('confirm-suspend').disabled, true); assert.equal(words(page.one('#tmStatus')), 'Suspending dee@x.test…');
  assert.equal(icon('restore', 'ned').disabled, true); assert.equal(page.one('[data-team-role="u-fay"]').disabled, true); page.send('click', icon('restore', 'ned')); await page.settle(); assert.equal(sent.length, 1);
  page.type('#tmInviteEmail', 'half.typed@x'); go(); wait = null; await page.settle();
  assert.equal(said().under, 'dee'); assert.equal(page.one('#tmInviteEmail').value, 'half.typed@x'); assert.equal(page.one('#tmStatus').hidden, true); assert.equal(icon('restore', 'ned').disabled, false);
  await page.press('[data-team-action="invite"]'); assert.deepEqual(sent.at(-1).body, { email: 'half.typed@x', role: 'member' });
});

/* ---------- the invites ---------- */

test('the invites open on those waiting; past ones are behind the filter, said in words, with nothing left to press', async () => {
  let g = drawn(INVITES_LIST); assert.deepEqual(Object.values(g).map(x => x.heading), ['Pending 2']); assert.deepEqual(names(g.Pending), ['new.hire', 'lead']); assert.deepEqual(filters(INVITES_LIST), ['Pending (2) *', 'Past (3)', 'All (5)']);
  assert.deepEqual(g.Pending.heads, ['Invited', 'Role', 'Status', 'Sent', 'Expires', 'Actions']);
  await page.press(`[data-list-action="filter"][data-list="${INVITES_LIST}"][data-value="past"]`); g = drawn(INVITES_LIST);
  assert.deepEqual(g.Past.map(r => words(r.tr.querySelectorAll('td')[2])), ['expired', 'withdrawn', 'accepted']); assert.deepEqual(g.Past.heads, ['Invited', 'Role', 'Status', 'Sent', 'Expires'], 'no column for what nobody can press');
  assert.deepEqual(g.Past.map(r => words(r.tr.querySelectorAll('td')[4]) !== '-' && /\d{4}/.test(words(r.tr.querySelectorAll('td')[4]))), [true, false, false], 'the day the link stops is of use only on one that waits or ran out');
  team.invites = INVITES().slice(0, 1); await open('owner', { filters: { [INVITES_LIST]: 'past' } }); assert.deepEqual([filters(INVITES_LIST), names(drawn(INVITES_LIST).Pending)], [[], ['new.hire']], 'with none past there is no filter, and no choice of before hides the one that waits');
  team.invites = []; await open(); assert.match(words(page.one('.tm-invites')), /^No invites sent yet\.$/);
});

test('an admin withdraws only an invite an admin could send, and the row says whose the other one is', async () => {
  await open('admin');
  assert.deepEqual([icons(row('new.hire', INVITES_LIST)), icons(row('lead', INVITES_LIST))], [['revoke'], []]); assert.equal(words(row('lead', INVITES_LIST).under.whose), 'Only the owner withdraws an invite for an admin or a viewer.'); assert.equal(row('new.hire', INVITES_LIST).under.whose, undefined);
  assert.deepEqual(page.one('#tmInviteRole').options.map(o => o.value), ['developer', 'member']);
});

test('an invite is refused under its form with the address kept; one that is sent empties the form and shows its link', async () => {
  await page.press('[data-team-action="invite"]'); assert.deepEqual([said().text, said().card, sent.length, document.activeElement.id], ['Enter an email address.', 'team:invite', 0, 'tmInviteEmail']);
  page.type('#tmInviteEmail', 'dee@x.test'); await page.key('Enter'); assert.deepEqual([said().text, said().refused], ['That person is already on the team.', true]); assert.equal(page.one('#tmInviteEmail').value, 'dee@x.test');
  await page.pick('#tmInviteRole', 'developer'); page.type('#tmInviteEmail', 'kim@x.test'); await page.key('Enter');
  assert.deepEqual(sent.at(-1).body, { email: 'kim@x.test', role: 'developer' }); assert.equal(said(), null, 'the box with the link says it'); assert.match(words(page.one('.tm-invite-result')), /^Invite sent to kim@x\.test as developer\. Emailed\. The link works once and expires /); assert.equal(page.one('.tm-link').value, 'https://pragoptics.test/?invite=one-time');
  assert.deepEqual([page.one('#tmInviteEmail').value, page.one('#tmInviteRole').value], ['', 'member']); assert.deepEqual(names(drawn(INVITES_LIST).Pending), ['kim', 'new.hire', 'lead']);
  const made = team.invites[0].inviteId; await page.press(`[data-team-action="revoke"][data-invite="${made}"]`); await page.press(button('confirm-withdraw')); assert.equal(page.all('.tm-invite-result').length, 0, 'a link that no longer works is not left standing');
});

test('an address typed while an invite is being sent stays in the box', async () => {
  let go; wait = new Promise(r => { go = r; }); page.type('#tmInviteEmail', 'kim@x.test'); await page.press('[data-team-action="invite"]'); page.type('#tmInviteEmail', 'lou@x.test'); go(); wait = null; await page.settle();
  assert.match(words(page.one('.tm-invite-result')), /kim@x\.test/); assert.equal(page.one('#tmInviteEmail').value, 'lou@x.test');
});

test('a withdrawn invite\'s answer stands where it was, and follows it when past ones are in view', async () => {
  await page.press('[data-team-action="revoke"][data-invite="i-new"]'); assert.match(words(row('new.hire', INVITES_LIST).under.withdraw), /Its link stops working, and the seat held for them is open again\./); await page.press(button('confirm-withdraw'));
  assert.deepEqual([names(drawn(INVITES_LIST).Pending), said().under], [['lead'], 'lead']);
  team.invites = INVITES(); await open('owner', { filters: { [INVITES_LIST]: 'all' } }); await page.press('[data-team-action="revoke"][data-invite="i-new"]'); await page.press(button('confirm-withdraw')); assert.equal(said().under, 'new.hire');
  await page.press('[data-team-action="revoke"][data-invite="i-lead"]'); await page.press(button('confirm-withdraw')); assert.match(words(drawn(INVITES_LIST).Pending.at), /No invite is waiting\./);
});

/* ---------- the team's own card ---------- */

test('the name is changed in place: Enter saves it, a refusal keeps the box, and the answer stands under the name', async () => {
  await page.press('[data-team-action="rename"]'); assert.equal(page.one('#tmNameInput').value, 'Harbor'); page.type('#tmNameInput', '  '); await page.key('Enter');
  assert.deepEqual([said().text, said().refused, said().card, lines()], ['Give the team a name between 1 and 80 characters.', true, 'the team', 1]);
  page.type('#tmNameInput', 'Harbor & Co'); await page.key('Enter'); assert.deepEqual(sent.at(-1).body, { organizationName: 'Harbor & Co' }); assert.deepEqual([said().text, said().refused, lines(), words(page.one('.tm-name'))], ['The team is named Harbor & Co.', false, 0, 'Harbor & Co']);
});

test('leaving asks first, in words, and what is left says which team it was', async () => {
  await open('member'); assert.equal(page.all('[data-team-action="rename"]').length, 0);
  await page.press('[data-team-action="leave"]'); assert.match(words(page.one('.tm-confirm-row')), /^Leave Harbor\? Your seat ends, and with it your included mailbox/); assert.equal(words(document.activeElement), 'Stay'); assert.deepEqual(sent, []);
  await page.press('[data-team-action="line-close"]'); assert.equal(lines(), 0); await page.press('[data-team-action="leave"]'); await page.press(button('confirm-leave'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/tenant/leave', body: {} }]); assert.match(words(page.one('#tmBody')), /^You left Harbor\. No team yet\./);
  await open('viewer'); await page.press('[data-team-action="leave"]'); assert.equal(words(page.one('.tm-confirm-row p')), 'Leave Harbor?', 'a viewer has no seat to lose');
});

test('the platform owner gives and takes the agent role here, and nobody else is shown it', async () => {
  assert.equal(page.all('[data-team-action="agent-on"]').length, 0);
  platformOwner = true; await open(); await page.press(icon('agent-on', 'dee')); assert.deepEqual(sent, [{ method: 'POST', path: 'agent flag', body: { userId: 'u-dee', email: 'dee@x.test', on: true } }]); assert.deepEqual([said().text, words(row('dee').tr.querySelector('.ev-label-sub'))], ['dee@x.test is an agent now.', 'agent']);
  await page.press(icon('agent-off', 'dee')); assert.equal(sent.at(-1).body.on, false); assert.equal(said().text, 'dee@x.test is no longer an agent.');
});

/* ---------- reading the team again ---------- */

test('a team that cannot be read again stays on the page and says so; one this person may no longer read does not', async () => {
  const reading = e => { broken = (m, p) => (p === '/tenant' && m === 'GET' ? e : null); };
  reading(Object.assign(new Error('gateway'), { status: 502 })); await page.press(icon('restore', 'ned'));
  assert.equal(words(page.one('#tmError')), 'The team could not be read again, so what is below may be out of date. Reload the page to see it as it is now.'); assert.ok(row('dee')); assert.equal(said().text, 'ned@x.test can use the team again.', 'what the press did is still said'); assert.equal(icon('suspend', 'dee').disabled, false, 'and the page is not left waiting');
  reading(refusal(403, 'Your membership in this team is suspended.')); await page.press(icon('restore', 'jo')); assert.equal(words(page.one('#tmError')), 'Your membership in this team is suspended.'); assert.equal(words(page.one('#tmBody')), '', 'nothing of the team stays');
});

test('another team starts clean: nothing typed, opened or said on the last one comes along', async () => {
  extraTeams = [{ environmentId: 'env-2', organizationName: 'Dock', role: 'admin', status: 'ACTIVE', own: false }]; await open();
  await page.press(icon('restore', 'ned')); await page.press(icon('allow-edit', 'dee')); page.type('#tmInviteEmail', 'half@x'); assert.equal(page.one('#tmSwitch').value, 'env-1');
  await page.pick('#tmSwitch', 'env-2'); assert.equal(words(page.one('.tm-name')), 'Dock'); assert.deepEqual([page.one('#tmInviteEmail').value, lines(), said(), page.one('#tmSwitch').value], ['', 0, null, 'env-2']); assert.equal(sessionStorage.getItem('pragoptics_team_id'), 'env-2');
});

/* ---------- a long list ---------- */

test('a group of more than a hundred opens on its first hundred, counts everyone, and goes on where the person is', async () => {
  team.people = [...PEOPLE(), ...Array.from({ length: 240 }, (_, i) => person(`p${String(i + 1).padStart(3, '0')}`, 'member'))]; await open();
  const active = () => drawn(MEMBERS_LIST).Active, all = 8 + 240, more = () => page.one('[data-list-action="rows"][data-value="active"]');
  assert.deepEqual([active().length, active().heading, filters(MEMBERS_LIST)[0]], [FIRST_ROWS, `Active ${all}`, `Active (${all})`]); assert.equal(words(more()), `Show all ${all}`); assert.match(words(more().parentElement), /The first 100 are shown$/); assert.equal(page.all('[data-list-action="rows"]').length, 1, 'the two suspended need no such button');
  await page.press(more()); assert.equal(active().length, all); assert.deepEqual([words(more()), more().getAttribute('aria-expanded')], ['Show the first 100', 'true']); assert.ok(active()[FIRST_ROWS].tr.contains(document.activeElement), 'the keyboard is on the first person who was not there');
  await page.press(more()); assert.equal(active().length, FIRST_ROWS); assert.equal(document.activeElement, more());
});

test('with everyone of a long team shown a press leaves the other rows where they are, held while a change is out and free after it', async () => {
  team.people = [...PEOPLE(), ...Array.from({ length: 240 }, (_, i) => person(`p${String(i + 1).padStart(3, '0')}`, 'member'))]; await open(); await page.press('[data-list-action="rows"][data-value="active"]');
  const stands = () => new Map(drawn(MEMBERS_LIST).Active.map(r => [r.name.replace('@x.test', ''), r.tr])), was = stands(), others = () => [...stands()].filter(([name, tr]) => was.get(name) !== tr).map(([name]) => name);
  await page.press(icon('suspend', 'p050')); assert.deepEqual(others(), ['p050']); assert.ok(row('p050').under.suspend);
  await page.pick('[data-team-role="u-p120"]', 'viewer'); assert.equal(lines(), 1); assert.equal(page.one('[data-team-role="u-p120"]').value, 'member', 'a role picked is not shown as theirs until it is confirmed');
  let go; wait = new Promise(r => { go = r; });
  await page.press(icon('suspend', 'p051')); await page.press(button('confirm-suspend')); assert.equal(page.one('[data-team-role="u-p200"]').disabled, true);
  go(); wait = null; await page.settle();
  assert.deepEqual([said().under, filters(MEMBERS_LIST).slice(0, 2)], ['p051', ['Active (247)', 'Suspended (3)']]); assert.equal(page.all('#tmBody [data-team-role][disabled]').length, 0); assert.equal(icon('suspend', 'p200').disabled, false);
  assert.deepEqual(others(), ['p050'], 'the 246 others were never drawn again');
  await page.press('[data-list-action="rows"][data-value="active"]');   // folded again for the next test
});

test('someone past the first hundred still gets an answer, said where it can be seen', async () => {
  team.people = [...PEOPLE(), ...Array.from({ length: 240 }, (_, i) => person(`p${String(i + 1).padStart(3, '0')}`, 'member'))]; await open();
  assert.equal(membersShown(team.people).length, FIRST_ROWS + 2, 'the page looks for a row only among those that are drawn');
  await page.press(icon('restore', 'ned')); assert.equal(row('ned').under.note === undefined, false, 'ned comes before p001: in view');
  team.people.find(p => p.userId === 'u-p200').status = 'SUSPENDED'; await open(); await page.press(icon('restore', 'p200')); assert.equal(row('p200'), undefined); assert.deepEqual([said().text, said().under], ['p200@x.test can use the team again.', 'jo'], 'beside where the row was');
});

test('only a list that runs its own controls is cut: one drawn by its desk, or a group with no key, shows every row', () => {
  const rows = Array.from({ length: 150 }, (_, i) => ({ i })), columns = [{ head: 'N', cell: r => String(r.i) }], count = html => (html.match(/<tr/g) || []).length - 1;
  assert.equal(count(recordListHtml({ name: 'cut-1', columns, groups: [{ key: 'a', heading: 'A', rows }] })), FIRST_ROWS); assert.equal(count(recordListHtml({ name: 'cut-1', columns, groups: [{ heading: 'A', rows }] })), 150);
  assert.equal(count(recordListHtml({ columns, groups: [{ key: 'a', heading: 'A', rows }] })), 150); assert.equal(count(recordListHtml({ name: 'cut-1', viewAction: 'my-view', columns, groups: [{ key: 'a', heading: 'A', rows }] })), 150);
  const g = { key: 'a', rows }; assert.equal(rowsDrawn('cut-2', g).length, FIRST_ROWS); toggleAllRows('cut-2', 'a'); assert.equal(rowsDrawn('cut-2', g).length, 150); assert.equal(rowsDrawn('cut-3', g).length, FIRST_ROWS, 'one list\'s choice is its own'); toggleAllRows('cut-2', 'a'); assert.equal(rowsDrawn('cut-2', g).length, FIRST_ROWS);
  assert.equal(rowsDrawn('cut-2', { key: 'a', rows: rows.slice(0, FIRST_ROWS) }).length, FIRST_ROWS);
  assert.equal(invitesShown(Array.from({ length: 130 }, (_, i) => invite(`i${i}`, `a${i}@x.test`, 'member', 'PENDING', -1))).length, FIRST_ROWS);
});
