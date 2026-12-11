import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
// 2026-12-11: a time the platform keeps in UTC is shown in each viewer's own time zone, never one zone for everyone
// (Cameron: "central time is my time. it doesn't mean the user is on central time").
const source = readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
function fn(name) { const a = source.indexOf(`function ${name}(`); assert.ok(a >= 0, `${name} is defined`); return source.slice(a, source.indexOf('\n}', a) + 2); }
test('a UTC clock time reads in the viewer\'s time zone, on today\'s date so daylight saving is right', () => {
  process.env.TZ = 'America/Chicago';
  const ctx = {}; vm.createContext(ctx); vm.runInContext(fn('utcClockToLocal') + '\nthis.f = utcClockToLocal;', ctx);
  const winter = ctx.f('03:25', new Date(Date.UTC(2026, 11, 11, 12, 0)));
  const summer = ctx.f('03:25', new Date(Date.UTC(2026, 6, 11, 12, 0)));
  assert.match(winter, /^9:25\s?PM$/, winter);
  assert.match(summer, /^10:25\s?PM$/, summer);
  assert.equal(ctx.f('bad'), 'bad', 'an unreadable value is shown as it came');
  process.env.TZ = 'Europe/London';
  const london = ctx.f('03:25', new Date(Date.UTC(2026, 11, 11, 12, 0)));
  assert.match(london, /^3:25\s?AM$/, `a viewer in London sees their own time, not Chicago's: ${london}`);
});
