// A bubble whose control was redrawn away is closed (2026-12-24: "Getting the link…" stood beside the link that had arrived).
import test from 'node:test';
import assert from 'node:assert/strict';

test('a bubble closes when the control it stands on is redrawn away, and nothing is watched while none is open', async () => {
  const heard = {}, classes = () => { const s = new Set(); return { add: c => s.add(c), remove: c => s.delete(c), toggle: (c, on) => (on ? s.add(c) : s.delete(c)), contains: c => s.has(c) }; };
  let watching = 0, changed = null, bubble = null;
  globalThis.MutationObserver = class { constructor(fn) { changed = fn; } observe() { watching = 1; } disconnect() { watching = 0; } };
  const el = () => ({ classList: classes(), style: {}, setAttribute() {}, append() {}, offsetWidth: 80, offsetHeight: 20 });
  globalThis.window = { addEventListener() {} };
  globalThis.document = { documentElement: { classList: classes(), clientWidth: 900, clientHeight: 700 }, body: { appendChild: b => { bubble = b; } }, createElement: el, addEventListener: (type, fn) => { (heard[type] ||= []).push(fn); } };
  const { initTooltips } = await import('../src/components/tooltip.js');
  initTooltips();
  const button = { isConnected: true, hasAttribute: a => a === 'data-tip', getAttribute: a => (a === 'data-tip' ? 'Getting the link…' : ''), getBoundingClientRect: () => ({ top: 100, bottom: 130, left: 50, width: 90, height: 30 }), contains: () => false, closest() { return this; } };
  assert.equal(watching, 0);
  heard.pointerover.forEach(fn => fn({ pointerType: 'mouse', target: button }));
  assert.ok(bubble.classList.contains('is-shown')); assert.equal(watching, 1);
  changed(); assert.ok(bubble.classList.contains('is-shown'), 'a change elsewhere on the page leaves it');
  button.isConnected = false; changed();
  assert.equal(bubble.classList.contains('is-shown'), false); assert.equal(watching, 0);
});
