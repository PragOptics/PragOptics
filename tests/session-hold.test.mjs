// THE IDLE PROMPT, AS DESIGNED (PO-0134). Cameron 2026-12-12: "after 30 minutes its the I'm Back to get a fresh token. if
// unanswered after 60 minutes, as soon as that fucking token expires, it fucking goes to the sign in / cancel ... this was
// designed months ago and fucking working". Claude's d4590d2 added a renewal when the prompt appears and an end at 60 idle
// minutes with the token still good; neither is the design, and both were taken out (the gate is the one that ran, 7535a45).
// The renewal follows the token itself (Cameron 2026-12-12: "WHY WOULD IT NOT BE WHAT THE TOKEN IS"): in the token's last ten
// minutes it is traded for a fresh one while the last click is within the token's own lifetime (its expiry minus its issue
// time, one hour today), so I'm Back gets a fresh token through that hour and a tab left longer lapses when its token runs
// out. It was 15 minutes, then 30 (7d44cba), both shorter than the token, so the token could die before 60 minutes.
//
//   node --test tests/session-hold.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as G from '../src/account/sessionGate.js';

const MIN = 60 * 1000;
function harness({ tokenExp }) {
  let t = 0, seq = 0;
  const timers = [], log = [];
  const setTimer = (fn, ms) => { const id = ++seq; timers.push({ id, at: t + Math.max(0, ms), fn }); return id; };
  const clearTimer = id => { const x = timers.find(y => y.id === id); if (x) x.off = true; };
  const run = until => { for (;;) { const due = timers.filter(x => !x.off && !x.done && x.at <= until).sort((a, b) => a.at - b.at)[0]; if (!due) break; t = due.at; due.done = true; due.fn(); } t = until; };
  const s = { present: true, exp: tokenExp };
  const gate = G.createSessionGate({
    now: () => t, setTimer, clearTimer,
    session: () => ({ present: s.present, valid: s.present && t < s.exp, expiresAt: s.exp, version: 1 }),
    refresh: async () => { if (!s.present || t >= s.exp) return { refreshed: false, reason: 'already-expired' }; s.exp = t + 60 * MIN; return { refreshed: true }; },
    pause: () => log.push(`I'm Back@${t / MIN}`),
    release: () => log.push(`resumed@${t / MIN}`),
    signIn: () => { log.push(`Sign In@${t / MIN}`); s.present = false; },
    retry: () => log.push(`retry@${t / MIN}`)
  });
  gate.changed();
  return { gate, run, log, s, set: v => { t = v; } };
}
const at = (h, word) => h.log.filter(x => x.startsWith(word));

test("after 30 minutes: Are you still there? with I'm Back", () => {
  const h = harness({ tokenExp: 50 * MIN });
  h.run(30 * MIN);
  assert.deepEqual(at(h, "I'm Back"), ["I'm Back@30"]);
  assert.equal(h.s.exp, 50 * MIN, 'the prompt renews nothing');
});

test("I'm Back gets a fresh token while the token is good", async () => {
  const h = harness({ tokenExp: 50 * MIN });
  h.run(40 * MIN); h.set(40 * MIN);
  await h.gate.resume();
  assert.deepEqual(at(h, 'resumed'), ['resumed@40']);
  assert.equal(h.s.exp, 100 * MIN);
});

test('unanswered: as soon as the token expires the card goes to Sign In, and not before', () => {
  const h = harness({ tokenExp: 75 * MIN });
  h.run(74 * MIN);
  assert.deepEqual(at(h, 'Sign In'), [], JSON.stringify(h.log));
  h.run(76 * MIN);
  assert.deepEqual(at(h, 'Sign In').length, 1, JSON.stringify(h.log));
});

// THE 30 MINUTES RUN FROM THE LAST CLICK (Cameron, 2026-12-25, sent straight to Sign In: "it never showed the im back"). The window
// getting focus, and the sign-in renewing itself, each started them over, so the sign-in's hour ran out first.
test("the window getting focus starts nothing over: I'm back comes 30 minutes after the last click, then Sign In when the token runs out", () => {
  const h = harness({ tokenExp: 60 * MIN });
  for (const m of [10, 20, 25, 29]) { h.run(m * MIN); h.gate.check(); }
  h.run(59 * MIN);
  assert.deepEqual(h.log, ["I'm Back@30"]);
  h.gate.check(); h.run(61 * MIN);
  assert.equal(at(h, 'Sign In').length, 1);
  assert.equal(at(h, "I'm Back").length, 1);
});

test('a sign-in that renews itself starts nothing over either', () => {
  const h = harness({ tokenExp: 30 * MIN });
  h.run(25 * MIN); h.s.exp = 85 * MIN; h.gate.changed();
  h.run(60 * MIN);
  assert.deepEqual(h.log, ["I'm Back@30"]);
});

test("a click starts the 30 minutes again, and so do I'm back and a new sign-in", async () => {
  const h = harness({ tokenExp: 500 * MIN });
  h.run(20 * MIN); assert.equal(h.gate.activity(), true);
  h.run(49 * MIN); assert.deepEqual(h.log, []);
  h.run(50 * MIN); assert.deepEqual(h.log, ["I'm Back@50"]);
  h.run(55 * MIN); await h.gate.resume();
  h.run(84 * MIN); assert.deepEqual(h.log, ["I'm Back@50", 'resumed@55']);
  h.run(85 * MIN); assert.deepEqual(h.log, ["I'm Back@50", 'resumed@55', "I'm Back@85"]);
  // signed out, and signed in again much later: that sign-in has its own 30 minutes
  h.s.present = false; h.gate.changed(); h.gate.activity();
  h.run(200 * MIN); h.s.present = true; h.s.exp = 400 * MIN; h.gate.changed();
  h.run(229 * MIN); assert.equal(at(h, "I'm Back").length, 2);
  h.run(230 * MIN); assert.equal(at(h, "I'm Back").at(-1), "I'm Back@230");
});

test("a window that slept past the 30 minutes shows I'm back the moment it wakes, and the click that wakes it does nothing else", () => {
  const h = harness({ tokenExp: 60 * MIN });
  h.set(45 * MIN); h.gate.check();
  assert.deepEqual(h.log, ["I'm Back@45"]);
  const c = harness({ tokenExp: 60 * MIN });
  c.set(45 * MIN); assert.equal(c.gate.activity(), false);
  assert.deepEqual(c.log, ["I'm Back@45"]);
});

test("the site renews while the last click is within the token's own lifetime, read from the token (its expiry minus its issue time)", () => {
  const boot = fs.readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8');
  const line = boot.split(/\r?\n/).find(l => l.trim().startsWith('function accessTokenLifetimeMs('));
  assert.ok(line, 'bootstrap.js reads the lifetime from the token');
  const lifetime = new Function(line.trim() + '; return accessTokenLifetimeMs;')();
  const tok = claims => ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');
  assert.equal(lifetime(tok({ iat: 1000, exp: 4600 })), 3600 * 1000, 'a one-hour token');
  assert.equal(lifetime(tok({ exp: 4600 })), 0, 'no issue time: nothing to read');
  assert.match(boot, /Date\.now\(\) - lastActivityAt > \(accessTokenLifetimeMs\(tokens\.access_token\) \|\| ACTIVE_WITHIN_MS\)/, 'the renewal waits on the token\'s lifetime; 30 minutes only for a token without an issue time');
});

// THE HOUR STARTS AT THE LAST CLICK, AND TWELVE HOURS ARE SAID (2026-12-27, Cameron pressed I'm back within the hour and was sent to Sign In). The token was
// traded only in its last ten minutes, which a tab in the background may never get to run, so its hour could be over minutes after the last click.
test('a click or a key trades a token older than ten minutes, so I\'m back has its time even in a tab that was put in the background', () => {
  assert.equal(G.dueForRenewal({ left: 49 * MIN, life: 60 * MIN, idle: 0, used: true }), true);
  assert.equal(G.dueForRenewal({ left: 51 * MIN, life: 60 * MIN, idle: 0, used: true }), false, 'a young one is left alone: no call at every click');
  assert.equal(G.dueForRenewal({ left: 49 * MIN, life: 60 * MIN, idle: 0 }), false, 'on its own only in the last ten minutes');
  assert.equal(G.dueForRenewal({ left: 9 * MIN, life: 60 * MIN, idle: 55 * MIN }), true);
  assert.equal(G.dueForRenewal({ left: 9 * MIN, life: 60 * MIN, idle: 61 * MIN }), false, 'nobody here for the token\'s own hour');
  assert.equal(G.dueForRenewal({ left: 0, life: 60 * MIN, idle: 0, used: true }), false);
});
test('once the twelve hours of a sign-in are over the card offers Sign In with the reason, never an I\'m back that cannot work', () => {
  const said = []; let t0 = 0; const timers = []; const gate = G.createSessionGate({ now: () => t0, setTimer: (fn, ms) => { timers.push({ fn, at: t0 + ms }); return timers.length; }, clearTimer: () => {}, session: () => ({ present: true, valid: true, expiresAt: 800 * MIN, endsAt: 720 * MIN, version: 1 }), refresh: async () => ({}), pause: () => said.push('back'), release: () => {}, retry: () => {}, signIn: (why) => said.push(why) });
  gate.changed(); t0 = 731 * MIN; gate.check(); assert.deepEqual(said, ['maximum-age']);
  assert.match(G.signInAgainWords('maximum-age', { startedAt: Date.UTC(2026, 11, 26, 18, 35) }), /^You signed in .+\. A sign-in lasts 12 hours, so sign in again to go on\.$/); assert.match(G.signInAgainWords('expired'), /an hour/);
});

// THE PRESS ON I'M BACK, AS THE PAGE REALLY TAKES IT (Cameron, 2026-12-27: "THE IM BACK IS BROKEN AND THE TRY AGAIN DOESNT WORK"). Until this check the gate was only ever
// run against a stand-in for the renewal; the site's own renewal (src/runtime/bootstrap.js) was never run together with a press. A press is two things on the page: the
// pointer going down, which starts the renewal at use for a token older than ten minutes, and then the button's own check. The second found the first under way and was
// answered "busy", which the window showed as "Your session could not be verified", and Try again met the same until the first answer had come.
// Here the site's own functions are lifted from its file and run with the real gate; only the network and the token store are stood in.
function siteRenewal({ answer }) {
  const src = fs.readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const lift = name => { const start = src.search(new RegExp('^    (async )?function ' + name + '\\(', 'm')); assert.notEqual(start, -1, name); const line = src.slice(start, src.indexOf('\n', start)); return line.trimEnd().endsWith('}') ? line : src.slice(start, src.indexOf('\n    }', start) + 6); };
  const jwt = (iat, exp) => 'x.' + Buffer.from(JSON.stringify({ iat, exp, sat: iat })).toString('base64url') + '.y';
  const now = Math.floor(Date.now() / 1000), store = { tokens: { access_token: jwt(now - 31 * 60, now + 29 * 60) } }, calls = [], log = [];
  const fetchFake = (url, o = {}) => { const call = { url, token: o.headers.Authorization, signal: o.signal }; calls.push(call); return new Promise((resolve, reject) => { call.resolve = resolve; o.signal?.addEventListener?.('abort', () => reject(new Error('aborted'))); const a = answer(calls.length); if (a) resolve(a); }); };
  const ok = () => ({ ok: true, status: 200, json: async () => ({ tokens: { access_token: jwt(Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000) + 3600) } }) });
  const run = new Function('ctx', `with (ctx) { let lastActivityAt = Date.now(), refreshUnsupported = false, refreshInFlight = ${/let refreshInFlight = ([^;]+);/.exec(src)[1]}, ageReached = "";
    ${['accessTokenExp', 'accessTokenLifetimeMs', 'renewAtUse', 'maybeRefreshSession'].map(lift).join('\n')}
    ${/^    async function renewSession\(/m.test(src) ? lift('renewSession') : ''}
    return { maybeRefreshSession, renewAtUse }; }`);
  const site = run({ getStoredTokens: () => store.tokens, setToken: v => { store.tokens = v; }, fetch: fetchFake, dueForRenewal: G.dueForRenewal, invalidateSession: () => log.push('invalidated'), openLoginModal: () => log.push('login'), idlePrivacyGate: { pause: () => log.push('paused again') },
    REFRESH_URL: 'https://api.example.test/auth/refresh', REFRESH_WINDOW_S: 600, ACTIVE_WITHIN_MS: 30 * MIN, REFRESH_TIMEOUT_MS: 40, atob: s => Buffer.from(s, 'base64').toString('binary'), AbortSignal, Date, Math, Number, String, JSON });
  const exp = () => { try { return JSON.parse(Buffer.from(store.tokens.access_token.split('.')[1], 'base64url').toString()).exp * 1000; } catch { return 0; } };
  let covered = true;
  const gate = G.createSessionGate({ session: () => ({ present: !!store.tokens, valid: Date.now() < exp(), expiresAt: exp(), version: 1 }), refresh: () => site.maybeRefreshSession(true),
    pause: () => { covered = true; log.push('covered'); }, release: () => { covered = false; log.push('released'); }, signIn: why => log.push('sign in: ' + why), retry: reason => log.push('retry: ' + (reason || '')) });
  gate.changed(); gate.lock();   // the 30 minutes are over: the window is up
  /** One press of the window's button, as the page takes it: the pointer goes down (the renewal at use), then the button's own check. */
  const press = () => { void site.renewAtUse(); return gate.resume(); };
  return { press, calls, log, ok, isCovered: () => covered, settle: () => new Promise(r => setTimeout(r, 20)), stop: () => gate.stop() };   // stop: the gate's own 30-minute timer would keep this file running
}
test("I'm back lets the person back in although the same press started a renewal of its own: one renewal answers for both", { timeout: 4000 }, async (t) => {
  const s = siteRenewal({ answer: () => null }); t.after(() => s.stop());           // the answer is still on its way while the button asks
  assert.deepEqual(s.log, ['covered']);
  const pressed = s.press(); await s.settle();
  assert.equal(s.calls.length, 1, 'one renewal is asked of the service, not two'); assert.deepEqual(s.log, ['covered'], 'nothing is said while the answer is on its way: no "could not be verified"');
  s.calls[0].resolve(s.ok()); await pressed; await s.settle();
  assert.deepEqual(s.log, ['covered', 'released']); assert.equal(s.isCovered(), false);
});
test('a renewal whose answer never comes ends by itself, the window says the service could not be reached, and Try again asks afresh and lets the person in', { timeout: 4000 }, async (t) => {
  const s = siteRenewal({ answer: n => (n === 1 ? null : undefined) }); t.after(() => s.stop());
  const first = s.press(); await first; await s.settle();   // REFRESH_TIMEOUT_MS is 40 ms here
  assert.deepEqual(s.log, ['covered', 'retry: network']); assert.equal(s.isCovered(), true);
  const again = s.press(); await s.settle(); assert.equal(s.calls.length, 2, 'Try again is not held up by the first one'); s.calls[1].resolve(s.ok()); await again; await s.settle();
  assert.deepEqual(s.log, ['covered', 'retry: network', 'released']);
});
test('the window says what happened and what to do, by what the check of the sign-in met', () => {
  assert.equal(G.sessionUnverifiedWords('network'), 'PragOptics could not be reached to check your sign-in. Your work stays covered. Check your connection, then press Try again.');
  assert.equal(G.sessionUnverifiedWords('http-502'), 'PragOptics did not answer the check of your sign-in (status 502). Your work stays covered. Press Try again in a moment.');
  assert.equal(G.sessionUnverifiedWords('http-429'), 'Your sign-in was checked too often in the last minute. Your work stays covered. Wait a minute, then press Try again.');
  assert.equal(G.sessionUnverifiedWords(''), 'Your sign-in could not be checked just now. Your work stays covered. Press Try again.');
  const cover = fs.readFileSync(new URL('../src/account/sessionPrivacy.js', import.meta.url), 'utf8'); assert.match(cover, /retrySessionCover\(reason/); assert.doesNotMatch(cover, /could not be verified\. Your work stays covered\. Check your connection and try again/);
});
