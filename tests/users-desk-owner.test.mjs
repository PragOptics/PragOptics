// The Users desk follows the owner rule the API enforces (Cameron 2026-12-12, "close the role gaps now";
// PragOpticsBE functions/adminUsersPatch.js): dev lane access, like Admin and Agent, is the platform owner's alone to grant
// or remove, and the owner's own account is locked for every other Admin (its role, status, flags, phone freeze and second
// factor). The desk shows the lock instead of a Save that the API would refuse. Read from account.js userManageHtml.
//
//   node --test tests/users-desk-owner.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../src/account/account.js', import.meta.url), 'utf8');
const start = src.indexOf('function userManageHtml(u, { self })');
const desk = src.slice(start, src.indexOf('\nfunction ', start + 10));

test('the panel is found', () => { assert.ok(start > 0 && desk.length > 1000); });

test('dev lane access is locked for anyone but the owner, as Admin and Agent are', () => {
  assert.match(desk, /<input type="checkbox" id="umDev" \$\{u\.isDev \? 'checked' : ''\} \$\{!isOwner\(\) \? 'disabled' : ''\}> Dev lane access/);
  assert.ok(desk.includes("Only the platform owner grants or removes dev lane access"));
});

test("the owner's own account is locked for every other Admin: role, status, Save, phone and second factor", () => {
  assert.ok(desk.includes('const ownerRow = u.isOwner === true && !self && !isOwner();'));
  assert.ok(desk.includes("const ownerTitle = \"Only the platform owner changes the owner's account.\";"));
  assert.ok(desk.includes('const lock = self ? `disabled title="${lockTitle}"` : ownerRow ? `disabled title="${ownerTitle}"` : \'\';'), 'role and status follow the lock');
  assert.match(desk, /data-um-save \$\{ownerRow \? 'disabled' : ''\}/);
  assert.match(desk, /data-um-unfreeze \$\{ownerRow \? 'disabled' : ''\}/);
  assert.match(desk, /id="umResetReason"[^>]*\$\{self \|\| ownerRow \? 'disabled' : ''\}/);
  assert.match(desk, /data-um-2fa-reset \$\{self \? `disabled data-tip="\$\{lockTitle\}"` : ownerRow \? `disabled data-tip="\$\{ownerTitle\}"`/);
  assert.match(desk, /\$\{ownerRow \? `<p class="acct-modal-note">\$\{escapeHtml\(ownerTitle\)\}<\/p>` : ''\}/, 'and says why');
});
