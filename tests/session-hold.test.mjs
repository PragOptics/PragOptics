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
