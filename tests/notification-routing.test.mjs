import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { routingListHtml } from '../src/account/routingList.js';
const source = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
function desk(owner = true) {
  const ev = { key: 'security.vault_audit', label: 'Credential-storage incident', detail: 'Reason, impact and action', ownerManaged: true, ownerRequired: true, canManage: owner };
  const ctx = vm.createContext({
    routingListHtml, ROUTING_LIST: 'notify-routing', ntState: { events: [ev], audiences: ['admin', 'developer', 'platform-owner', 'security-desk', 'viewer'], customRoles: [{ key: 'security-desk', label: 'Security desk' }], members: [], routes: { [ev.key]: { roles: ['platform-owner', 'security-desk'], userIds: [], email: true, sms: false, ownerApproved: true } } },
    escapeHtml: x => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    roleLabel: x => x, isOwner: () => owner, ico: () => '', paintNotify() {}, ntNotice: { roles: [] }, cache: {}
  });
  vm.runInContext(source.slice(source.indexOf('const NT_AUDIENCE_LABEL'), source.indexOf('function ntRolesCardHtml')), ctx);
  vm.runInContext(source.slice(source.indexOf('function ntApplyRoles'), source.indexOf('async function ntRoleAdd')), ctx);
  return { ctx, ev };
}
test('the owner gets additional platform team roles, a mandatory owner email and no customer audience', () => {
  const { ctx } = desk();
  const html = ctx.ntRoutingHtml();
  assert.match(html, /Platform owner · always included/);
  assert.match(html, /Email · required/);
  assert.match(html, /data-nt-role="security.vault_audit\|security-desk" checked/);
  assert.doesNotMatch(html, /data-nt-role="security.vault_audit\|(viewer|platform-owner)"/);
  assert.doesNotMatch(html, /data-nt-ch=/);
  assert.match(html, /Operator access is granted separately/);
});
test('non-owner operators see the owner-managed setting without editable recipients or a send button', () => {
  const { ctx } = desk(false);
  const html = ctx.ntRoutingHtml();
  assert.match(html, /managed by a platform owner/);
  assert.ok([...html.matchAll(/<input[^>]+>/g)].every(([input]) => input.includes('disabled')));
  assert.doesNotMatch(html, /data-nt-test=/);
});
test('adding a custom role preserves the required owner audience and approved routing', () => {
  const { ctx } = desk();
  ctx.ntApplyRoles({ custom: [{ key: 'security-desk', label: 'Security desk' }, { key: 'shipping', label: 'Shipping' }] });
  assert.ok(ctx.ntState.audiences.includes('platform-owner'));
  assert.ok(ctx.ntState.noticeAudiences.includes('platform-owner'));
  assert.ok(ctx.ntState.routes['security.vault_audit'].roles.includes('platform-owner'));
  assert.equal(ctx.ntState.routes['security.vault_audit'].ownerApproved, true);
});
