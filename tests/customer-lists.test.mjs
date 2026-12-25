import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { myOrderGroups, myOrdersHtml, memberGroups, keyGroups, keysListHtml, KEYS_LIST } from '../src/account/customerLists.js';

const h = {
  fmtDate: v => 'D:' + v, fmtDay: v => 'day:' + String(v).slice(5, 10), usd: c => '$' + (Number(c) / 100).toFixed(2),
  linesLabel: lines => (lines || []).map(l => `${l.label}${l.qty > 1 ? ` ×${l.qty}` : ''}`).join(', '),
  statusPill: s => `<span class="acct-tag">${String(s).toLowerCase()}</span>`, safeUrl: u => /^https:\/\//.test(String(u || '')) ? u : '',
  carrierWords: s => ({ TRANSIT: 'In transit', DELIVERED: 'Delivered' })[String(s).toUpperCase()] || s
};
const order = (id, status, extra = {}) => ({ orderId: id, status, createdAt: '2026-12-05T10:00:00Z', lines: [{ label: 'OmniBus', qty: 1 }], totalCents: 28249, taxCents: 2054, ...extra });
const orders = [
  order('o-delivered', 'DELIVERED', { trackingNumber: '9400111899223300112233', trackingUrl: 'https://carrier.example.test/d', tracking: { steps: [] }, shipmentStatus: 'DELIVERED', lastTrackUpdateAt: '2026-12-06T10:00:00Z' }),
  order('o-paid', 'PAID'),
  order('o-labeled', 'LABEL_PURCHASED', { trackingNumber: '1Z999AA10123456784' }),
  order('o-shipped', 'SHIPPED', { trackingNumber: '1Z999AA10123456799', trackingUrl: 'javascript:alert(1)', tracking: {}, shipmentStatus: 'TRANSIT' }),
  order('o-refunded', 'REFUNDED', { taxCents: 0 }),
  order('o-failed', 'PAYMENT_FAILED'),
  order('o-odd', 'SOMETHING_NEW')
];

test('a customer\'s purchases are grouped by where each stands: on the way first, then being prepared, delivered, refunded, unpaid', () => {
  assert.deepEqual(myOrderGroups(orders).map(g => [g.heading, g.rows.length]), [['On the way', 1], ['Being prepared', 2], ['Delivered', 1], ['Refunded or returned', 1], ['Payment not completed', 1], ['Closed', 1]]);
  assert.deepEqual(myOrderGroups([orders[1]]).map(g => g.heading), ['Being prepared']);
  assert.deepEqual(myOrderGroups(null), []);
});
test('each purchase shows its items, total with tax, status and tracking, in List and in Cards; the journey opens from its own order', () => {
  for (const view of ['list', 'cards']) {
    const html = myOrdersHtml({ orders, view, h });
    for (const text of ['OmniBus', '$282.49', 'incl. $20.54 tax', 'D:2026-12-05T10:00:00Z', 'On the way <span>1</span>', 'Being prepared <span>2</span>', '9400111899223300112233', 'In transit', 'Delivered · day:12-06', 'data-order-journey="o-delivered"', 'data-order-journey="o-shipped"', 'data-list="my-orders"']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.equal((html.match(/data-order-journey=/g) || []).length, 2, 'only an order that carries a journey');
    assert.match(html, /<a class="acct-inline-link" href="https:\/\/carrier\.example\.test\/d"/); assert.doesNotMatch(html, /javascript:/);
    assert.equal(html.includes('<table'), view === 'list');
  }
  assert.equal(myOrdersHtml({ orders: [], h }), '<p class="acct-empty">No orders on this account yet.</p>');
  const evil = '<img src=x onerror=1>';
  assert.doesNotMatch(myOrdersHtml({ orders: [order('x"y', 'SHIPPED', { trackingNumber: evil, shipmentStatus: evil, lines: [{ label: evil, qty: 1 }] })], h }), /<img|data-order-journey="x"y"/);
});
test('a team\'s people are grouped by standing: those who can work, then those suspended', () => {
  const people = [{ userId: 'a', status: 'ACTIVE' }, { userId: 'b', status: 'SUSPENDED' }, { userId: 'c', status: 'active' }, { userId: 'd' }];
  assert.deepEqual(memberGroups(people).map(g => [g.heading, g.rows.map(m => m.userId)]), [['Active', ['a', 'c', 'd']], ['Suspended', ['b']]]);
  assert.deepEqual(memberGroups([people[0]]).map(g => g.heading), ['Active']);
  assert.deepEqual(memberGroups([]), []);
});

// the fields GET /environment/keys returns (PragOpticsBE v1/*/src/auth/apiKeyStore.js view())
const key = (id, status, extra = {}) => ({ keyId: id, prefix: `po_live_${id}`, label: `Key ${id}`, scopes: ['read', 'write'], createdBy: 'u-me', createdByEmail: 'me@example.test', status, createdAt: '2026-12-01T10:00:00Z', lastUsedAt: null, ...extra });
const keys = [
  key('k1', 'ACTIVE', { lastUsedAt: '2026-12-06T10:00:00Z' }),
  key('k2', 'ACTIVE', { createdBy: 'u-other', createdByEmail: 'someone.else@example.test', scopes: ['read'] }),
  key('k3', 'REVOKED'),
  key('k4', 'SOMETHING_NEW')
];
const kh = { fmtDate: v => 'D:' + v };
const revokes = html => (html.match(/data-env-action="key-revoke"/g) || []).length;

test('an environment\'s API keys are grouped: the active ones, then the revoked; a key the service does not call active refuses calls, so it is never shown as active', () => {
  assert.deepEqual(keyGroups(keys).map(g => [g.heading, g.rows.map(k => k.keyId)]), [['Active keys', ['k1', 'k2']], ['Revoked keys', ['k3', 'k4']]]);
  assert.deepEqual(keyGroups([keys[2]]).map(g => [g.heading, g.rows.length]), [['Active keys', 0], ['Revoked keys', 1]]);
  assert.deepEqual(keyGroups(null).map(g => g.rows.length), [0, 0]);
});
test('each key shows its label, prefix, scopes, who made it and when it was last used, in List and in Cards; Revoke only where the person may revoke', () => {
  for (const view of ['list', 'cards']) {
    const html = keysListHtml({ keys, me: 'u-me', canManage: false, filter: 'all', view, h: kh });
    for (const text of ['Key k1', 'po_live_k1_…', '>read<', '>write<', 'me@example.test', '(you)', 'someone.else@example.test', 'D:2026-12-06T10:00:00Z', 'never', 'Active keys <span>2</span>', 'Revoked keys <span>2</span>', `data-list="${KEYS_LIST}"`, 'Active (2)', 'Revoked (2)', 'All (4)']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.equal(revokes(html), 1, `${view}: a member revokes only their own active key`);
    assert.equal(html.includes('<table'), view === 'list');
  }
  assert.equal(revokes(keysListHtml({ keys, me: 'u-me', canManage: true, filter: 'all', view: 'list', h: kh })), 2, 'a manager revokes any active key, never a revoked one');
  const armed = keysListHtml({ keys, me: 'u-me', canManage: true, armed: 'k2', filter: 'all', view: 'list', h: kh });
  assert.match(armed, /class="btn btn-sm btn-ico is-armed" type="button" data-env-action="key-revoke" data-key="k2"/);
  assert.ok(armed.includes('<span>Revoke?</span>') && armed.includes('data-env-action="key-arm-cancel"'), 'the armed key asks once more and offers Keep it');
  assert.doesNotMatch(/<button[^>]*is-armed[^>]*>/.exec(armed)[0], /data-tip/, 'no bubble over Keep it while it asks');
  assert.match(armed, /data-key="k1"[^>]*aria-label="Revoke this key: every call with it stops"|aria-label="Revoke this key: every call with it stops"[^>]*data-key="k1"/, 'what a revoke does is said before the first press');
  assert.doesNotMatch(keysListHtml({ keys, me: 'u-me', filter: 'active', view: 'list', h: kh }), /Revoked keys|po_live_k3/);
  assert.doesNotMatch(keysListHtml({ keys, me: 'u-me', filter: 'revoked', view: 'list', h: kh }), /Active keys|po_live_k1/);
  assert.match(keysListHtml({ keys: [keys[2]], me: 'u-me', filter: 'active', view: 'list', h: kh }), /No active keys\./);
  assert.equal(keysListHtml({ keys: [], me: 'u-me', h: kh }), '<p class="acct-empty">No keys yet.</p>');
  assert.equal(keysListHtml({ keys: null, me: 'u-me', h: kh }), '<p class="acct-loading">Loading keys…</p>');
  const evil = '<img src=x onerror=1>';
  for (const view of ['list', 'cards']) assert.doesNotMatch(keysListHtml({ keys: [key('x"y', 'ACTIVE', { label: evil, createdByEmail: evil, scopes: [evil], prefix: evil })], me: 'u-me', filter: 'all', view, h: kh }), /<img|data-key="x"y"/);
});

// The page's own handlers, cut out of environment.js: a press on Revoke or Keep it, and the six seconds running out, must
// not rewrite the card, or a label being typed above the list is lost (2026-12-24).
test('a press on Revoke redraws the list alone, the second press revokes, and Keep it or six seconds let it go', async () => {
  const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const slice = (from, to) => { const a = source.indexOf(from); assert.ok(a >= 0, 'found ' + from); const b = source.indexOf(to, a); assert.ok(b > a, 'found ' + to); return source.slice(a, b); };
  let cardPaints = 0, timer = null; const posted = [], focused = [], kept = [], shown = [];
  const host = { innerHTML: '' }, card = { set innerHTML(v) { cardPaints++; } };
  const ev = { keys: keys.map(k => ({ ...k })), keyArm: '', madeKey: null, view: { membership: { userId: 'u-me' } } };
  const run = vm.runInNewContext(`${slice('function paintKeys(', '\nfunction ')}
    ${slice('function keyRowsHtml()', '\nfunction madeKeyHtml')}
    ${slice('let keyArmTimer = null;', '\nasync function copyKey')}
    ({ revokeKey, cancel(a) { ${slice("if (a === 'key-arm-cancel')", '\n')} } })`, {
    ev, KEYS_LIST, keysListHtml, keepSideways: (root, paint) => { kept.push(root === host); paint(); }, showAsked: root => shown.push(root === host && /is-armed/.test(host.innerHTML)), keysHtml: () => '', canManageKeys: () => false, D: { fmtDate: kh.fmtDate, showError() {} }, ENV_URL: '/environment', errText: x => String(x), busy: () => () => {},
    post: async (u, b) => { posted.push([u, b.keyId]); }, loadKeys: async () => { ev.keys = ev.keys.map(k => (k.keyId === posted.at(-1)[1] ? { ...k, status: 'REVOKED' } : k)); cardPaints++; },
    CSS: { escape: v => v }, setTimeout: (fn, ms) => { timer = { fn, ms }; return 1; }, clearTimeout: () => { timer = null; },
    document: { getElementById: id => (id === 'evKeys' ? card : null), querySelector: sel => (sel === `[data-list-host="${KEYS_LIST}"]` ? host : { focus: () => focused.push(sel) }) }
  });
  await run.revokeKey('k1', 'Key k1');
  assert.match(host.innerHTML, /is-armed/); assert.equal(cardPaints, 0, 'the card above the list is untouched'); assert.deepEqual(posted, []);
  assert.match(focused.at(-1), /key-revoke.*k1/, 'the keyboard stays on the button that asks');
  assert.deepEqual([kept, shown], [[true], [true]], 'the table stays where it was scrolled, and the question is brought into view');
  timer.fn(); assert.doesNotMatch(host.innerHTML, /is-armed/); assert.equal(cardPaints, 0);
  await run.revokeKey('k1', 'Key k1'); run.cancel('key-arm-cancel');
  assert.doesNotMatch(host.innerHTML, /is-armed/); assert.equal(cardPaints, 0); assert.deepEqual(posted, []); assert.equal(ev.keyArm, '');
  await run.revokeKey('k1', 'Key k1'); await run.revokeKey('k1', 'Key k1');
  assert.deepEqual(posted, [['/environment/keys/revoke', 'k1']]); assert.equal(ev.keys.find(k => k.keyId === 'k1').status, 'REVOKED');
});

// The whole card, drawn by the page's own code for each person who can open it, and for each answer the read can give.
test('the API keys card: a manager, a member and a viewer each see their own; a read that failed is never shown as no keys', async () => {
  const source = fs.readFileSync(new URL('../src/account/environment.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const slice = (from, to) => { const a = source.indexOf(from); assert.ok(a >= 0, 'found ' + from); const b = source.indexOf(to, a); assert.ok(b > a, 'found ' + to); return source.slice(a, b); };
  const cards = await import('../src/account/cards.js'), controls = await import('../src/account/listControls.js'), words = await import('../src/ui/words.js');
  const inputs = new Map(); let html = '';
  // the card's own inputs are replaced on every redraw, as in a browser: a value lives only as long as the markup it was in
  const card = { set innerHTML(v) { html = v; inputs.clear(); if (/id="evKeyLabel"/.test(v)) { inputs.set('evKeyLabel', { value: '' }); inputs.set('evScopeRead', { checked: true }); inputs.set('evScopeWrite', { checked: true }); } } };
  let answer = null, role = 'owner';
  const ev = { keys: null, keyArm: '', madeKey: null, view: { membership: { userId: 'u-me' } } };
  const page = vm.runInNewContext(`${slice('async function loadKeys(', '\nasync function loadConnections')}
    ${slice('function paintKeys(', '\n/* The Connected accounts')}
    ${slice('function keysHtml()', '\n/* ---------- shipping')}
    ({ loadKeys, paintKeys })`, {
    ev, KEYS_LIST, keysListHtml, cardHtml: c => `<h4>${c.title}</h4><p class="sum">${c.summary}</p>${c.body}`, explainLink: () => '', countWord: words.countWord, leadBtn: cards.leadBtn, iconBtn: cards.iconBtn, ico: cards.ico, listHost: controls.listHost, keepSideways: controls.keepSideways, showAsked: controls.showAsked,
    canWrite: () => role !== 'viewer', canManageKeys: () => role === 'owner', ENV_URL: '/environment', url: u => u,
    D: { escapeHtml: v => String(v).replace(/</g, '&lt;'), fmtDate: kh.fmtDate, showError() {}, friendlyError: (x, w) => w, apiFetch: async () => { if (answer instanceof Error) throw answer; return answer; } },
    document: { getElementById: id => (id === 'evKeys' ? card : inputs.get(id) || null), querySelector: () => null }
  });
  page.paintKeys(); assert.match(html, /<p class="sum">loading<\/p>/); assert.match(html, /Loading keys…/);
  answer = { keys }; await page.loadKeys(); assert.match(html, /<p class="sum">2 active keys<\/p>/); assert.equal(revokes(html), 2, 'an owner may revoke every active key');
  role = 'member'; await page.loadKeys(); assert.equal(revokes(html), 1, 'a member only their own');
  // a label half typed and a box turned off stay through a redraw; a key just made starts them over
  inputs.get('evKeyLabel').value = 'Night backup'; inputs.get('evScopeWrite').checked = false; await page.loadKeys();
  assert.deepEqual([inputs.get('evKeyLabel').value, inputs.get('evScopeRead').checked, inputs.get('evScopeWrite').checked], ['Night backup', true, false]);
  await page.loadKeys(true); assert.deepEqual([inputs.get('evKeyLabel').value, inputs.get('evScopeWrite').checked], ['', true]);
  answer = Object.assign(new Error('x'), { data: { error: 'The <keys> could not be read.' } }); await page.loadKeys();
  assert.match(html, /<p class="sum">could not be read<\/p>/); assert.match(html, /<p class="acct-error">The &lt;keys> could not be read\.<\/p>/); assert.doesNotMatch(html, /No keys yet|data-list-host/);
  answer = { keys: [] }; await page.loadKeys(); assert.match(html, /<p class="sum">none yet<\/p>/); assert.match(html, /No keys yet\./); assert.doesNotMatch(html, /could not be read/);
  role = 'viewer'; answer = new Error('never asked'); await page.loadKeys(); assert.match(html, /seat members only/); assert.doesNotMatch(html, /key-make|key-revoke|could not/);
});
