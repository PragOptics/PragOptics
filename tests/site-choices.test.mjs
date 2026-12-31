// WHICH WEBSITE STANDS FIRST AT A DOMAIN (PO-0279, 2026-12-30): with a team site beside the public website, one press on Put it live must not put a sign-in where the customers come.
//
//   node --test tests/site-choices.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteChoices, isTeamSite, forTeam } from '../src/account/siteChoices.js';

const shop = { slug: 'salsa', project: 'site-shop' }, team = { slug: 'salsa-team', project: 'team-d66e37680dde43a8' }, old = { slug: 'old', project: 'site-old' }, root = { slug: 'root' }, left = { slug: 'first-site' }, of = (list, host) => siteChoices(list, host).map(s => s.slug);
test('at the shop\'s own name and its www the public website stands first, whichever was published last; at a name under it the team site does', () => {
  for (const list of [[team, shop, old], [shop, team, old]]) { for (const host of ['salsa.example', 'www.salsa.example', 'SALSA.example.']) assert.deepEqual(of(list, host), ['salsa', 'old', 'salsa-team'], host); for (const host of ['team.salsa.example', 'desk.salsa.example']) assert.deepEqual(of(list, host), ['salsa-team', 'salsa', 'old'], host); }
});
test('without a team site nothing changes: the last published stands first, and a leftover without a project is not offered', () => { assert.deepEqual(of([old, shop, left, root], 'salsa.example'), ['old', 'salsa', 'root']); assert.deepEqual(of([old, shop], 'desk.salsa.example'), ['old', 'salsa']); assert.deepEqual(siteChoices(null, 'x.example'), []); });
test('a site that is online for the team only stands where a team site stands, never first where the customers come', () => {
  const own = { slug: 'handbook', project: 'site-handbook', team: true }; assert.deepEqual(of([own, shop, old], 'salsa.example'), ['salsa', 'old', 'handbook']); assert.deepEqual(of([shop, own], 'team.salsa.example'), ['handbook', 'salsa']); assert.ok(forTeam(own) && !forTeam(shop) && !forTeam(team) && !forTeam(null) && !forTeam({ team: 'yes' }));
});
test('a team site is known by its project, and the Domains card uses this order and calls it a team site', () => {
  assert.ok(isTeamSite(team)); for (const no of [shop, root, { project: 'team-' }, { project: 'teamwork' }, { project: 'site-team-1' }, null]) assert.ok(!isTeamSite(no)); const card = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8'); assert.match(card, /const facts = siteChoices\(ev\.sites, d\.host\)\.map\(siteFacts\)/); assert.match(card, /kind: forTeam\(x\) \? 'for your team only' : isTeamSite\(x\) \? 'team site' : siteKindWord\(info\.kind\)/);
});
