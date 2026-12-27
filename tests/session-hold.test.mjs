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
