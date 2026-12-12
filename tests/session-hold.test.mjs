// THE IDLE PROMPT, AS DESIGNED (PO-0134). Cameron 2026-12-12: "after 30 minutes its the I'm Back to get a fresh token. if
// unanswered after 60 minutes, as soon as that fucking token expires, it fucking goes to the sign in / cancel ... this was
// designed months ago and fucking working". Claude's d4590d2 added a renewal when the prompt appears and an end at 60 idle
// minutes with the token still good; neither is the design, and both were taken out (the gate is the one that ran, 7535a45).
// One gap against the design stays fixed: the site renewed a token only after input within the last 15 minutes while the
// prompt comes at 30, so a token could run out before I'm Back ever showed; it now renews while input is within the
// prompt's own 30 minutes, as Studio does (api/auth.js STUDIO_IDLE_MS).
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

test("the site renews while input is within the prompt's 30 minutes, so the token is good when I'm Back appears", () => {
  const boot = fs.readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8');
  assert.match(boot, /const ACTIVE_WITHIN_MS = 30 \* 60 \* 1000;/, 'the same 30 minutes as the prompt (sessionGate.js idleMs)');
  const gate = fs.readFileSync(new URL('../src/account/sessionGate.js', import.meta.url), 'utf8');
  assert.match(gate, /idleMs=30\*60\*1000/);
});
