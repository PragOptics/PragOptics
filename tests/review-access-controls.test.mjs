import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
// the module as a plain script for the sandbox: every import line and every export keyword dropped (PO-0127: a
// rewrite that handled one form of export crashed the review-email test on load once its module gained another)
const asScript = (t) => t.replace(/^import\s[\s\S]*?;[ \t]*\r?\n/gm, "").replace(/^export\s*\{[^}]*\};?[ \t]*$/gm, "").replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, "");
const source = fs.readFileSync(new URL('../src/account/reviewAccessControls.js', import.meta.url), 'utf8');
const ctx = vm.createContext({ Date, Intl });
vm.runInContext(asScript(source), ctx);
const now = Date.parse('2026-12-01T18:00:00Z');
const user = { environmentId: 'own-environment', tier: 'free', status: 'ACTIVE' };
const esc = value => String(value || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
test('owner sees actual expiry, status and scope without inferring billing or other provider access', () => {
  const grant = { enabled: true, expiresAt: '2026-12-20T18:00:00Z', environmentId: user.environmentId, platform: 'live', lane: 'live' };
  const html = ctx.reviewAccessPanel({ user: { ...user, shopifyReviewAccess: grant }, owner: true, self: false, escapeHtml: esc, now });
  assert.match(html, /Active/); assert.match(html, /Scope: Shopify supplier connector/);
  assert.match(html, /Live platform/); assert.match(html, /own-environment/);
  assert.ok(html.includes(ctx.reviewExpiryInput(grant.expiresAt)));
  assert.equal(ctx.reviewAccessState(grant, Date.parse(grant.expiresAt)), 'Expired');
  assert.equal(ctx.reviewAccessState({ ...grant, enabled: false }, now), 'Revoked');
  assert.equal(ctx.reviewAccessState({ ...grant, expiresAt: 'bad' }, now), 'Invalid expiry');
});
test('controls remain owner-only, refuse self, and do not offer operator grants', () => {
  const base = { user, owner: true, self: false, escapeHtml: esc, now };
  assert.equal(ctx.reviewAccessPanel({ ...base, owner: false }), '');
  assert.equal(ctx.reviewAccessPanel({ ...base, self: true }), '');
  for (const flag of ['isOwner', 'isAdmin', 'isDev', 'isAgent']) assert.equal(ctx.reviewAccessPanel({ ...base, user: { ...user, [flag]: true } }), '');
  assert.match(ctx.reviewAccessPanel({ ...base, user: { ...user, isAdmin: true, shopifyReviewAccess: { enabled: true } } }), /Revoke review access/);
});
test('exact local date converts to UTC; expired/invalid/overlong grants fail before submission', () => {
  const args = { enabled: true, expiresAt: ctx.reviewExpiryInput(now + 5 * 86400000), environmentId: user.environmentId, reason: 'Provider certification', now };
  const patch = ctx.reviewAccessChange(args);
  assert.equal(Date.parse(patch.shopifyReviewAccess.expiresAt), now + 5 * 86400000);
  assert.equal(patch.shopifyReviewAccess.lane, 'live');
  assert.deepEqual(Object.keys(patch).sort(), ['reason', 'shopifyReviewAccess']);
  for (const expiresAt of ['', 'bad', new Date(now).toISOString(), new Date(now + 91 * 86400000).toISOString()]) assert.throws(() => ctx.reviewAccessChange({ ...args, expiresAt }));
  assert.throws(() => ctx.reviewAccessChange({ ...args, reason: '' }));
  assert.equal(ctx.reviewAccessChange({ ...args, enabled: false }).shopifyReviewAccess.enabled, false);
});
