// A STORE'S TEAM SITE SIGNS IN HERE (PO-0279, 2026-12-30): what its link may ask for, where it leads back to, and what stays behind in the tab.
//
//   node --test tests/team-site.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { teamSiteAsk, teamSiteReturn, pendingTeamSite, forgetWay, EXTRA_KEY, VISIT_KEY } from '../src/runtime/teamSite.js';

const b64 = v => Buffer.from(v).toString('base64url'), STORE = 'd66e3768-0dde-43a8-95ec-0613e214c9f7', NONCE = 'n'.repeat(43), CODE = 'c'.repeat(43), BACK = 'https://team.sample.example/', link = (more = {}) => new URLSearchParams({ start: 'team', environment: 'environment-a', store: STORE, nonce: NONCE, back: b64(BACK), ...more }).toString();
const answers = (status, body) => { const sent = []; return { sent, fetchImpl: async (u, init) => { sent.push([u, init]); if (status instanceof Error) throw status; return { ok: status < 400, status, json: async () => body }; } }; };

test('a link says which store, which page and which sign-in; any other link is left to its own way', () => {
  assert.deepEqual(teamSiteAsk(link()), { environment: 'environment-a', store: STORE, nonce: NONCE, back: BACK, host: 'team.sample.example', workLane: 'live', again: false }); assert.deepEqual([teamSiteAsk(link({ workLane: 'sandbox', again: '1' })).workLane, teamSiteAsk(link({ again: '1' })).again], ['sandbox', true]);
  for (const other of ['', 'start=store&store=a', 'project=x', null, { start: 'team' }]) assert.equal(teamSiteAsk(other), null);
  for (const bad of [{ back: '' }, { back: '%%%' }, { back: b64('http://team.sample.example/') }, { back: b64('javascript:alert(1)') }, { back: b64('https://a:b@team.sample.example/') }, { back: b64(BACK + '?x=1') }, { back: b64(BACK + '#x') }, { back: b64('https://team.sample.example') }, { nonce: 'short' }, { store: 'a/b' }, { environment: '' }]) assert.deepEqual(teamSiteAsk(link(bad)), { bad: true }, JSON.stringify(bad));
});
test('the platform makes the way back, for this person and this store; it leads to the page that asked and nowhere else', async () => {
  const a = answers(200, { ok: true, result: { url: BACK + '#team=' + CODE } }), ask = teamSiteAsk(link()); assert.equal(await teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: a.fetchImpl }), BACK + '#team=' + CODE);
  const [url, init] = a.sent[0]; assert.equal(url, `https://api.example/api/v1/environment/commerce/${STORE}/team.pass?tenant=environment-a&lane=live`); assert.equal(init.headers.Authorization, 'Bearer T'); assert.deepEqual(JSON.parse(init.body), { back: BACK, nonce: NONCE });
  for (const to of ['https://evil.example/#team=' + CODE, BACK + 'x#team=' + CODE, BACK + '#team=short', '', BACK]) await assert.rejects(teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: answers(200, { ok: true, result: { url: to } }).fetchImpl }), /could not be made/, to);
});
test('a refusal says what is wrong: another account is asked for only when that is the way on', async () => {
  const ask = teamSiteAsk(link()), of = (s, b) => teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: answers(s, b).fetchImpl }).then(() => null, e => [e.message, !!e.other]);
  assert.deepEqual(await of(403, { code: 'COMMERCE_ERROR', error: 'You are not a member of that team.' }), ['This account is not on the team of team.sample.example. Sign in with the account that was invited, or ask the owner of the store to invite you.', true]); assert.deepEqual(await of(401, {}), ['Your sign-in has ended. Sign in again to go on.', true]);
  assert.deepEqual(await of(403, { code: 'COMMERCE_TEAM_ADDRESS', error: 'A team site opens at a domain of its own.' }), ['A team site opens at a domain of its own.', false]); assert.deepEqual(await of(404, { code: 'COMMERCE_STORE_UNAVAILABLE', error: 'This store is unavailable.' }), ['This store is unavailable.', false]); assert.match((await of(500, { error: 'PRIVATE' }))[0], /could not be made just now/); assert.match((await of(new TypeError('x')))[0], /could not be made just now/);
});
test('a site for the team only leads here too: its link names no site, only the address it came from, and the platform finds it by that', async () => {
  const DOOR = 'https://team.sample.example/_team/in/L3BheS8', its = more => new URLSearchParams({ start: 'team', environment: 'environment-a', site: '1', nonce: NONCE, back: b64(DOOR), ...more }).toString(), ask = teamSiteAsk(its());
  assert.deepEqual(ask, { environment: 'environment-a', site: true, nonce: NONCE, back: DOOR, host: 'team.sample.example', workLane: 'live', again: false }); for (const bad of [{ site: '2' }, { site: '' }, { nonce: 'x' }, { environment: '../x' }, { back: b64(DOOR + '?a=1') }]) assert.deepEqual(teamSiteAsk(its(bad)), { bad: true }, JSON.stringify(bad));
  assert.equal(teamSiteAsk(its({ store: STORE })).store, STORE, 'a link that names a store is that store\'s');
  const a = answers(200, { ok: true, url: DOOR + '#team=' + CODE, expiresIn: 60 }); assert.equal(await teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: a.fetchImpl }), DOOR + '#team=' + CODE); assert.equal(a.sent[0][0], 'https://api.example/api/v1/environment/publish/pass?tenant=environment-a&lane=live'); assert.deepEqual(JSON.parse(a.sent[0][1].body), { back: DOOR, nonce: NONCE });
  for (const body of [{ ok: true, url: 'https://evil.example/#team=' + CODE }, { ok: true, result: { url: DOOR + '#team=' + CODE } }, { ok: true }]) await assert.rejects(teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: answers(200, body).fetchImpl }), /could not be made/);
  await assert.rejects(teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: answers(403, { error: 'You are not a member of that team.' }).fetchImpl }), e => e.other && /not on the team of team\.sample\.example\. .* ask whoever runs it to invite you\./.test(e.message)); await assert.rejects(teamSiteReturn({ ask, api: 'https://api.example/api/v1', token: 'T', fetchImpl: answers(404, { error: 'That site is not at this address any more.' }).fetchImpl }), /not at this address any more/);
  const t = tab({ answer: () => ({ ok: true, status: 200, json: async () => ({ ok: true, url: DOOR + '#team=' + CODE }) }) }); await t.land(its()); assert.deepEqual(t.went, [DOOR + '#team=' + CODE]);
});
test('the sign-in window says where one goes on to, and only while a team site waits for it', () => {
  const s = m => ({ getItem: k => m[k] ?? null }); assert.equal(pendingTeamSite(s({ pragoptics_return_to: 'software', [EXTRA_KEY]: link() })).host, 'team.sample.example'); assert.equal(pendingTeamSite(s({ pragoptics_return_to: 'environment', [EXTRA_KEY]: link() })), null); assert.equal(pendingTeamSite(s({ pragoptics_return_to: 'software', [EXTRA_KEY]: 'project=a' })), null); assert.equal(pendingTeamSite(s({})), null);
  assert.match(readFileSync(new URL('../views/modals/modals.view.html', import.meta.url), 'utf8'), /<p id="loginGoesOn" class="login-goes-on" hidden>You go on to <b><\/b> after this\.<\/p>/);
});

test('a sign-in that was given up leaves nothing noted: the next page that opens signed in goes where its address says', () => {
  const box = m => ({ m: new Map(Object.entries(m)), getItem(k) { return this.m.get(k) ?? null; }, removeItem(k) { this.m.delete(k); } }), team = box({ pragoptics_return_to: 'software', [EXTRA_KEY]: link(), [VISIT_KEY]: '1', cart: 'x' }); assert.ok(forgetWay(team)); assert.deepEqual([...team.m.keys()], ['cart']);
  const studio = box({ pragoptics_return_to: 'software', [EXTRA_KEY]: 'project=a' }); assert.equal(forgetWay(studio, { teamOnly: true }), false, 'closing the window forgets a team site only'); assert.ok(forgetWay(studio)); const other = box({ pragoptics_return_to: 'environment' }); assert.equal(forgetWay(other), false); assert.equal(other.m.size, 1, 'a way inside this site stays');
  const boot = readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'); assert.match(boot, /forgetWay\(sessionStorage\);[^\n]*\n\s*applyPostLoginResolution\(\{ ping: storedPing \}\);/); assert.match(readFileSync(new URL('../src/components/modal.controller.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), /case "login-close":\n\s*forgetWay\(sessionStorage, \{ teamOnly: true \}\);/);
});

/* ---------- the page itself ---------- */
const source = readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'), piece = head => { const at = source.indexOf(head), end = source.indexOf('\n    }\n', at) + 6; assert.ok(at > 0 && end > at, head); return source.slice(at, end); };
function tab({ signedIn = true, answer = () => ({ ok: true, status: 200, json: async () => ({ ok: true, result: { url: BACK + '#team=' + CODE } }) }), kept = {} } = {}) {
  const box = new Map(Object.entries({ ...(signedIn ? { pragoptics_tokens: '{"access_token":"T"}' } : {}), ...kept })), went = [], said = [], asked = []; let studio = 0;
  const stage = [], c = { openingStudio: false, window: { pragWay: { show: (way, words) => stage.push(words.say), end: () => stage.push('gone') } }, PRAG_API_BASE: 'https://api.example/api/v1', STUDIO_URL: 'https://studio.example', sessionStorage: { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) }, accessToken: () => (box.has('pragoptics_tokens') ? 'T' : ''), isSessionActive: () => box.has('pragoptics_tokens'), forgetSession: () => box.delete('pragoptics_tokens'),
    showStatusModal: m => said.push(m.message), openLoginModal: m => asked.push(m), setTimeout: f => f(), history: { replaceState() {} }, location: { hash: '', pathname: '/', search: '', replace: u => went.push(u), assign: u => { studio++; went.push(u); } }, teamSiteAsk, teamSiteReturn: o => teamSiteReturn({ ...o, fetchImpl: async () => answer() }), EXTRA_KEY, VISIT_KEY, String, encodeURIComponent };
  vm.createContext(c); vm.runInContext([piece('async function goToTeamSite('), piece('function askForTeamSite('), piece('function landOnSoftware('), 'async function goToSoftware(url, extra) { const team = teamSiteAsk(extra); if (team) return goToTeamSite(team, extra); throw new Error("the Studio"); }'].join('\n'), c);
  return { c, box, went, said, asked, stage, async land(q) { c.location.hash = '#software?' + q; c.landOnSoftware(); await new Promise(r => setTimeout(r, 5)); } };
}
test('signed in already, one goes straight back, and stays signed in here', async () => { const t = tab(); await t.land(link()); assert.deepEqual(t.went, [BACK + '#team=' + CODE]); assert.ok(t.box.has('pragoptics_tokens')); assert.deepEqual([t.asked, t.said], [[], []]); assert.deepEqual(t.stage, ['Going on to team.sample.example'], 'said until the page has left'); });
test('the page says where it is going from its first frame, and never that the Studio opens', () => {
  const way = readFileSync(new URL('../src/runtime/way.js', import.meta.url), 'utf8'), words = (hash, kept = true) => { const said = [], html = { setAttribute() {}, removeAttribute() {}, appendChild() {} }, el = () => ({ setAttribute() {}, appendChild(c) { if (c.className === 'way-say') said.push(c.textContent); }, classList: { add() {} }, addEventListener() {} }); vm.runInNewContext(way, { window: { addEventListener() {} }, location: { hash }, document: { documentElement: html, body: null, createElement: el }, sessionStorage: { getItem: k => (kept && k === 'pragoptics_tokens' ? '{}' : null) }, setTimeout: () => 0, clearTimeout() {}, Image: class {} }); return said; };
  assert.deepEqual(words('#software?' + link()), ['Going on to your team site']); assert.deepEqual(words('#software?' + link({ again: '1' })), []); assert.deepEqual(words('#software?' + link(), false), []); assert.deepEqual(words('#software?start=store&store=a'), ['Opening the Studio']);
});
test('signed out, the sign-in is asked for, leads back by itself, and leaves no session of the platform behind in that tab', async () => {
  const t = tab({ signedIn: false }); await t.land(link()); assert.deepEqual([t.asked, t.went], [['login'], []]); assert.equal(t.box.get('pragoptics_return_to'), 'software'); const extra = t.box.get(EXTRA_KEY); assert.equal(extra, link()); assert.equal(pendingTeamSite(t.c.sessionStorage).host, 'team.sample.example');
  t.box.set('pragoptics_tokens', '{"access_token":"T"}'); await t.c.goToSoftware('https://studio.example', extra); assert.deepEqual(t.went, [BACK + '#team=' + CODE]); assert.ok(!t.box.has('pragoptics_tokens'), 'the tablet of a counter keeps no account'); assert.ok(!t.box.has(VISIT_KEY));
});
test('after Sign Out at the team site the next person says who they are, also in a tab that was signed in', async () => { const t = tab(); await t.land(link({ again: '1' })); assert.deepEqual([t.asked, t.went, t.box.has('pragoptics_tokens')], [['login'], [], false]); });
test('an account that is not on the team is told so and may be changed; a link with a part missing opens nothing', async () => {
  const t = tab({ answer: () => ({ ok: false, status: 403, json: async () => ({ code: 'COMMERCE_ERROR' }) }) }); await t.land(link()); assert.deepEqual([t.went, t.asked, t.box.has('pragoptics_tokens')], [[], ['login'], false]); assert.match(t.said[0], /not on the team of team\.sample\.example/); assert.equal(t.stage.at(-1), 'gone', 'the wait is over when there is something to read');
  const b = tab(); await b.land(link({ nonce: 'x' })); assert.deepEqual([b.went, b.asked], [[], []]); assert.match(b.said[0], /not complete/); const away = tab({ answer: () => ({ ok: false, status: 503, json: async () => ({}) }) }); await away.land(link()); assert.deepEqual([away.went, away.asked, away.box.has('pragoptics_tokens')], [[], [], true]); assert.match(away.said[0], /could not be made just now/);
});
