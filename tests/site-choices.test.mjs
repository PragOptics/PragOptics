// WHICH WEBSITE STANDS FIRST AT A DOMAIN (PO-0279, 2026-12-30): with a team site beside the public website, one press on Put it live must not put a sign-in where the customers come.
//
//   node --test tests/site-choices.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteChoices, isTeamSite, forTeam } from '../src/account/siteChoices.js';

const shop = { slug: 'corner', project: 'site-shop' }, team = { slug: 'corner-team', project: 'team-0123456789abcdef' }, old = { slug: 'old', project: 'site-old' }, root = { slug: 'root' }, left = { slug: 'first-site' }, of = (list, host) => siteChoices(list, host).map(s => s.slug);
test('at the shop\'s own name and its www the public website stands first, whichever was published last; at a name under it the team site does', () => {
  for (const list of [[team, shop, old], [shop, team, old]]) { for (const host of ['corner.example', 'www.corner.example', 'CORNER.example.']) assert.deepEqual(of(list, host), ['corner', 'old', 'corner-team'], host); for (const host of ['team.corner.example', 'desk.corner.example']) assert.deepEqual(of(list, host), ['corner-team', 'corner', 'old'], host); }
});
test('without a team site nothing changes: the last published stands first, and a leftover without a project is not offered', () => { assert.deepEqual(of([old, shop, left, root], 'corner.example'), ['old', 'corner', 'root']); assert.deepEqual(of([old, shop], 'desk.corner.example'), ['old', 'corner']); assert.deepEqual(siteChoices(null, 'x.example'), []); });
test('a site that is online for the team only stands where a team site stands, never first where the customers come', () => {
  const own = { slug: 'handbook', project: 'site-handbook', team: true }; assert.deepEqual(of([own, shop, old], 'corner.example'), ['corner', 'old', 'handbook']); assert.deepEqual(of([shop, own], 'team.corner.example'), ['handbook', 'corner']); assert.ok(forTeam(own) && !forTeam(shop) && !forTeam(team) && !forTeam(null) && !forTeam({ team: 'yes' }));
});
test('a team site is known by its project, and the Domains card uses this order and calls it a team site', () => {
  assert.ok(isTeamSite(team)); for (const no of [shop, root, { project: 'team-' }, { project: 'teamwork' }, { project: 'site-team-1' }, null]) assert.ok(!isTeamSite(no)); const card = readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8'); assert.match(card, /const facts = siteChoices\(ev\.sites, d\.host\)\.map\(siteFacts\)/); assert.match(card, /kind: forTeam\(x\) \? 'for your team only' : isTeamSite\(x\) \? 'team site' : siteKindWord\(info\.kind\)/);
});
