// THE IDLE PROMPT HOLDS THE SESSION IT OFFERS (PO-0134, Cameron 2026-12-12: "what should be the are your still there, with
// the Im Back, and it was Sign In ... i already raised this issue last week"). Read that day: the admin pane on
// pragoptics.com had lost its session when he came back. The site renewed a token only in its last ten minutes and only
// after input in the last 15 (bootstrap.js ACTIVE_WITHIN_MS), while "Are you still there?" appears at 30 idle minutes, so
// the token could run out before the prompt or under it while it still offered I'm back. Now, as in Studio: the prompt
// renews once as it appears and renewals go on through its 30-minute hold; at 60 idle minutes the card turns to Sign In by
// itself; a return to the tab shows that before any key; a new sign-in starts the clock again.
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
    hold: async () => { log.push(`hold@${t / MIN}`); if (s.present && t < s.exp) s.exp = t + 60 * MIN; return { refreshed: true }; },
    pause: () => log.push(`pause@${t / MIN}`),
    release: () => log.push(`release@${t / MIN}`),
    signIn: () => { log.push(`signIn@${t / MIN}`); s.present = false; },
    retry: () => log.push(`retry@${t / MIN}`)
  });
  gate.changed();
  return { gate, run, log, s, set: v => { t = v; } };
}

test('the hold is named: 30 minutes, after the 30-minute idle prompt', () => {
  assert.equal(G.IDLE_MS, 30 * MIN);
  assert.equal(G.HOLD_MS, 30 * MIN);
});

test("a token that would run out under the prompt is held, and I'm back resumes it", async () => {
  const h = harness({ tokenExp: 40 * MIN });
  h.run(30 * MIN);
  assert.ok(h.log.includes('pause@30') && h.log.includes('hold@30'), JSON.stringify(h.log));
  h.run(45 * MIN);
  assert.ok(!h.log.some(x => x.startsWith('signIn')), JSON.stringify(h.log));
  h.set(45 * MIN);
  await h.gate.resume();
  assert.ok(h.log.includes('release@45'), JSON.stringify(h.log));
});

test('at 60 idle minutes the card turns to Sign In by itself', () => {
  const h = harness({ tokenExp: 40 * MIN });
  h.run(60 * MIN);
  assert.ok(h.log.includes('signIn@60'), JSON.stringify(h.log));
});

test("a background tab whose timers slept shows Sign In on return, before a key counts as I'm back", () => {
  const h = harness({ tokenExp: 100 * MIN });
  h.set(70 * MIN);
  assert.equal(h.gate.check(), false);
  assert.ok(h.log.includes('signIn@70'), JSON.stringify(h.log));
});

test('input keeps the prompt away, and a new sign-in starts the clock again', () => {
  const h = harness({ tokenExp: 200 * MIN });
  h.set(20 * MIN); h.gate.activity();
  h.run(45 * MIN);
  assert.ok(!h.log.some(x => x.startsWith('pause')), JSON.stringify(h.log));
  h.run(110 * MIN);
  assert.ok(h.log.includes('pause@50') && h.log.includes('signIn@80'), 'input at 20: the prompt at 50, Sign In at 80: ' + JSON.stringify(h.log));
  h.s.present = true; h.s.exp = 300 * MIN;
  h.gate.changed({ renewal: false });
  h.run(125 * MIN);
  assert.equal(h.log.filter(x => x.startsWith('signIn')).length, 1, 'the fresh session is not ended at once: ' + JSON.stringify(h.log));
});

test('the site renews as the prompt appears and keeps renewing through the hold', () => {
  const idle = fs.readFileSync(new URL('../src/account/idleGate.js', import.meta.url), 'utf8');
  assert.match(idle, /hold:\s*\(\)\s*=>\s*window\.pragRefreshSession\?\.\(true\)/);
  assert.match(idle, /addEventListener\('pragoptics:session-changed',\s*e\s*=>\s*gate\.changed\(e\)\)/, 'a renewal does not restart the clock; a sign-in does');
  const boot = fs.readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8');
  assert.match(boot, /const ACTIVE_WITHIN_MS = IDLE_MS \+ HOLD_MS;/);
});
