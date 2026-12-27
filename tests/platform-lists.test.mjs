import test from 'node:test';
import assert from 'node:assert/strict';
import { adminUsersHtml, userGroups, topConsumersHtml, costGroupsHtml, chargesHtml, payoutsHtml, warrantyCodesHtml, catalogPlansHtml, catalogGoodsHtml, tenantBandwidth, bandwidthWords, tenantBandwidthCell, tenantBandwidthLine, bandwidthResetButton, bandwidthResetDone } from '../src/account/platformLists.js';
import { iconBtn } from '../src/account/cards.js';

// the panel's own helpers, as account.js passes them; simple stand-ins here
const h = {
  fmtDate: v => 'D:' + v, usd: c => '$' + (Number(c) / 100).toFixed(2), money: n => '$' + Number(n).toFixed(2), nFmt: n => String(n),
  tierPill: t => `<span class="tier">${t}</span>`, statusPill: s => `<span class="status">${s}</span>`, roleLabel: r => 'Role ' + r,
  safeUrl: u => /^https:\/\//.test(String(u || '')) ? u : '', manageButton: u => `<button data-adm-action="user-manage" data-user="${u.userId}">Manage</button>`,
  copyIdButton: u => `<button data-adm-action="user-copy-id" data-user="${u.userId}">Copy</button>`, reviewLine: u => u.review ? 'Shopify review grant · active' : ''
};
const heads = html => [...html.matchAll(/<th(?:\s[^>]*)?>(?:<span[^>]*>)?([^<]*)/g)].map(m => m[1]);
const evil = '<img src=x onerror=1>';

const users = [
  { userId: 'u-1aaaaaaaaaaa', email: 'ann@example.test', tier: 'professional', status: 'ACTIVE', role: 'admin', isAdmin: true, isDev: true, createdAt: '2026-10-01T10:00:00Z' },
  { userId: 'u-2bbbbbbbbbbb', email: 'bob@example.test', tier: 'free', status: 'SUSPENDED', role: 'viewer', phoneChangesFrozen: true, createdAt: '2026-11-02T10:00:00Z' },
  { userId: 'u-3ccccccccccc', email: 'cy@example.test', tier: 'free', status: 'ACTIVE', role: '', isAgent: true, canPublishModules: true, review: true, createdAt: '2026-11-20T10:00:00Z' },
  { userId: 'u-4dddddddddddd', email: 'done@example.test', tier: 'free', status: 'CLOSED', createdAt: '2026-09-02T10:00:00Z' },
  { userId: '', email: '', tier: 'free', status: 'PENDING' }
];
test('Users are grouped by the state of the account, each with its count; an empty state is left out', () => {
  assert.deepEqual(userGroups(users).map(g => [g.heading, g.rows.length]), [['Active', 2], ['Suspended', 1], ['Closed', 1], ['Other', 1]]);
  assert.deepEqual(userGroups([users[0]]).map(g => g.heading), ['Active']);
  for (const view of ['list', 'cards']) {
    const html = adminUsersHtml({ users, view, h });
    for (const text of ['ann@example.test', 'u-1aaaaa', 'Role admin', 'admin</span>', 'dev</span>', 'module publisher', 'agent</span>', 'phone paused', 'Oct 1, 2026', 'Shopify review grant · active', 'data-adm-action="user-manage" data-user="u-2bbbbbbbbbbb"', 'data-adm-action="user-copy-id" data-user="u-1aaaaaaaaaaa"', 'data-list="admin-users"']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.equal(html.includes('<table'), view === 'list');
  }
  const list = adminUsersHtml({ users, view: 'list', h });
  assert.deepEqual(heads(list).slice(0, 7), ['Email', 'Account id', 'Tier', 'Role', 'Flags', 'Joined', 'Actions']);
  assert.match(list, /Active <span>2<\/span>/); assert.match(list, /Suspended <span>1<\/span>/);
  assert.match(adminUsersHtml({ users, view: 'cards', h }), /<span class="status">SUSPENDED<\/span>/, 'a card carries its state');
  assert.equal(adminUsersHtml({ users: [], h }), '<p class="adm-empty">No users match this view.</p>');
  assert.doesNotMatch(adminUsersHtml({ users: [{ userId: 'x"y', email: evil, status: evil, role: evil }], h: { ...h, statusPill: () => '', roleLabel: r => r } }), /<img/);
});

test('Overview: the top consumers and the Azure spend by resource group are lists', () => {
  const top = topConsumersHtml({ rows: [{ email: 'big@example.test', tier: 'enterprise', apiCalls: 90210, apiPctOfBase: 91 }, { email: 'small@example.test', tier: 'free', apiCalls: 12, apiPctOfBase: 3 }], h });
  assert.deepEqual(heads(top), ['Account', 'Tier', 'API calls', '% of base']);
  assert.match(top, /class="[^"]*adm-money-neg[^"]*">91%/); assert.doesNotMatch(top, /adm-money-neg[^"]*">3%/);
  assert.match(top, /data-list="admin-top-consumers"/);
  const cost = costGroupsHtml({ rows: [{ name: 'rg-pragoptics-live', cost: 81.5 }, { name: evil, cost: 2 }], h });
  assert.deepEqual(heads(cost), ['Resource group', 'Cost']);
  assert.ok(cost.includes('$81.50') && cost.includes('rg-pragoptics-live') && !cost.includes('<img'));
});

const charges = [
  { createdAt: '2026-12-06T10:00:00Z', amountCents: 28249, status: 'succeeded', email: 'a@example.test', receiptUrl: 'https://pay.example.test/r/1' },
  { createdAt: '2026-12-05T10:00:00Z', amountCents: 9800, status: 'succeeded', refunded: true, email: 'b@example.test', receiptUrl: 'javascript:alert(1)' },
  { createdAt: '2026-12-04T10:00:00Z', amountCents: 500, status: 'failed', email: '' }
];
test('Payments: charges filter by what happened to them, with counts; a receipt is linked only by https', () => {
  for (const view of ['list', 'cards']) {
    const all = chargesHtml({ charges, filter: 'all', view, h });
    for (const text of ['All (3)', 'Succeeded (1)', 'Refunded (1)', 'Other (1)', '$282.49', '-$98.00', 'a@example.test', 'refunded', 'failed', 'D:2026-12-06T10:00:00Z']) assert.ok(all.includes(text), `${view}: ${text}`);
    assert.equal((all.match(/>Receipt<\/a>/g) || []).length, 1); assert.doesNotMatch(all, /javascript:/);
  }
  assert.ok(!chargesHtml({ charges, filter: 'refunded', h }).includes('$282.49'));
  assert.ok(chargesHtml({ charges, filter: 'refunded', h }).includes('-$98.00'));
  assert.match(chargesHtml({ charges: [], h }), /No charges yet\./);
  assert.match(chargesHtml({ charges, filter: 'all', h }), /class="[^"]*adm-money-pos[^"]*">\$282\.49/);
});
test('Payments: payouts on the way come before those paid, each group with its count', () => {
  const html = payoutsHtml({ payouts: [{ createdAt: '2026-12-01', arrivalAt: '2026-12-03', amountCents: 50000, status: 'paid' }, { createdAt: '2026-12-06', arrivalAt: '2026-12-09', amountCents: 12000, status: 'in_transit' }], h });
  assert.ok(html.indexOf('On the way') < html.indexOf('Paid <span>1</span>'));
  assert.match(html, /On the way <span>1<\/span>/); assert.ok(html.includes('$500.00') && html.includes('in transit'));
  assert.match(payoutsHtml({ payouts: [], h }), /No payouts yet\./);
});

test('Warranty: the code inventory groups Available and Claimed, and says who claimed', () => {
  const codes = [{ code: 'AAAA-1111', status: 'AVAILABLE', productId: '', issuedAt: '2026-11-01T00:00:00Z' }, { code: 'BBBB-2222', status: 'CLAIMED', productId: 'omnibus', issuedAt: '2026-10-01T00:00:00Z', claimedByEmail: 'owner@example.test' }];
  for (const view of ['list', 'cards']) {
    const html = warrantyCodesHtml({ codes, view });
    for (const text of ['AAAA-1111', 'BBBB-2222', 'Any', 'omnibus', 'Nov 1, 2026', 'owner@example.test', 'Available <span>1</span>', 'Claimed <span>1</span>']) assert.ok(html.includes(text), `${view}: ${text}`);
  }
  assert.equal(warrantyCodesHtml({ codes: [] }), '<p class="adm-empty">No codes in this view.</p>');
});

test('Catalog: plans by lookup key, and the physical goods grouped Active then Retired', () => {
  const plans = catalogPlansHtml({ rows: [{ lookupKey: 'po.pro.monthly', interval: 'month', amount: 4900 }, { lookupKey: 'po.addon.x', interval: '', amount: '' }] });
  assert.deepEqual(heads(plans), ['Lookup key', 'Interval', 'Amount']);
  assert.ok(plans.includes('<code>po.pro.monthly</code>') && plans.includes('$49.00'));
  const goods = [{ name: 'OmniBus', sku: 'omnibus', variant: 'std', nickname: 'Standard', amount: 24900, taxCode: 'txcd_99999999', physical: true, costCents: 9100, lookupKey: 'po.goods.omnibus.std', active: true },
    { name: '', sku: 'leads', variant: 'v1', amount: null, taxCode: '', physical: false, costCents: null, lookupKey: 'po.goods.leads.v1', active: false, retiredAt: '2026-11-01' }];
  for (const view of ['list', 'cards']) {
    const html = catalogGoodsHtml({ goods, view, h });
    for (const text of ['OmniBus', 'leads', 'Standard', '$249.00', '$91.00', 'txcd_99999999', 'general goods by default', 'po.goods.leads.v1', 'Active <span>1</span>', 'Retired <span>1</span>']) assert.ok(html.includes(text), `${view}: ${text}`);
  }
  assert.match(catalogGoodsHtml({ goods: [], h }), /No goods rows yet\./);
});

// The desks whose tables live in their own modules: the AI desk, Payments' subscriptions and the Builds board.
test('the AI desk, the subscriptions in force and the Builds board are drawn in the shared list\'s frame', async () => {
  const { adminAiDeskHtml } = await import('../src/account/adminAiDesk.js');
  const ai = adminAiDeskHtml({ month: '2026-12', provider: { configured: true, name: 'Provider', defaultLane: 'large', lanes: [{ lane: 'large', model: 'model-large', inputUsdPerMillion: 3, outputUsdPerMillion: 15, exchangeCents: 1.35 }] },
    money: { markupPercent: 25 }, cap: {}, rows: [{ email: 'a@example.test', tier: 'partner', usedCents: 1240, costCents: 990, marginCents: 250, balanceCents: 500, calls: 220, ownCalls: 3, ownCostCents: 12 }] },
    { statCard: (v, l) => `<div>${v} ${l}</div>`, tierPill: t => `<span>${t}</span>`, platformLane: 'dev' });
  for (const text of ['data-list="admin-ai-models"', 'data-list="admin-ai-accounts"', 'model-large', 'a@example.test', '>$12.40</span>', '>$9.90</span>', '>Credit left</th>', '>$0.12</span>']) assert.ok(ai.includes(text), text);
  const { subscriptionReportHtml } = await import('../src/account/subscriptionReport.js');
  const subs = subscriptionReportHtml({ warnings: [], rows: [{ label: 'po.pro.monthly', subscriptions: 9, units: 9, pricedItems: 9, unpricedItems: 0, monthlyMinor: 44100, currency: 'USD' }] }, null);
  for (const text of ['data-list="admin-subscriptions"', '<code>po.pro.monthly</code>', 'USD', '441.00', '>Gross monthly equivalent</th>']) assert.ok(subs.includes(text), text);
  const { buildGroups } = await import('../src/account/buildsDesk.js');
  const groups = buildGroups([{ buildId: 'a', status: 'draft' }, { buildId: 'b', status: 'superseded' }, { buildId: 'c', status: 'pending' }, { buildId: 'd', status: 'rejected' }, { buildId: 'e', status: 'published' }, { buildId: 'f' }], { operator: true });
  assert.deepEqual(groups.map(g => [g.heading, g.rows.length]), [['Awaiting review', 1], ['On the board', 1], ['Sent back', 1], ['Drafts', 2], ['Replaced', 1]], 'what waits for review leads; a build with no status is a draft; one that a newer build replaced is not on the board');
  assert.deepEqual(buildGroups([]), []);
});

// the Tenants desk's bandwidth (2026-12-07, Cameron: "i need a bandwidth reset for users that i can reset for them from the
// admin panel"): the month's figure against the allowance with the pause, and Reset bandwidth for the platform admin
const MB = 1024 * 1024, GB = 1024 * MB;
const month = '2026-12';
const paused = { environmentId: '30bfc5b5-3b6b-469d', organizationName: 'Harbor <b>Tint</b>', phase: 'READY', bandwidth: { usedBytes: 1084647014, limitBytes: GB, month, paused: true } };
test('the Tenants desk shows this month\'s bandwidth against the allowance, in MB under a GB, with the pause; a figure from an earlier month is not this month\'s', () => {
  assert.equal(bandwidthWords(0), '0 MB'); assert.equal(bandwidthWords(5.5 * MB), '5.5 MB'); assert.equal(bandwidthWords(742 * MB), '742 MB');
  assert.equal(bandwidthWords(1084647014), '1.01 GB'); assert.equal(bandwidthWords(GB), '1 GB'); assert.equal(bandwidthWords(12.5 * GB), '13 GB');
  assert.deepEqual(tenantBandwidth(paused, month), { used: 1084647014, limit: GB, paused: true });
  assert.deepEqual(tenantBandwidth({ bandwidth: { usedBytes: 9 * GB, limitBytes: GB, month: '2026-11' } }, month), { used: 0, limit: GB, paused: false }, 'the pass has not turned the month yet');
  const cell = tenantBandwidthCell(paused, { month });
  for (const text of ['1.01 GB / 1 GB', '101% this month', '>paused<']) assert.ok(cell.includes(text), text);
  assert.ok(tenantBandwidthCell({ bandwidth: { usedBytes: 200 * MB, limitBytes: GB, month } }, { month }).includes('200 MB / 1 GB'));
  assert.doesNotMatch(tenantBandwidthCell({ bandwidth: { usedBytes: 200 * MB, limitBytes: GB, month } }, { month }), /paused/);
  assert.equal(tenantBandwidthCell({}, { month }), '<span class="adm-muted">—</span>', 'an environment with no bandwidth read yet');
  // the table's line under Storage (a column of its own did not fit a 1400px window): labelled, with the pause; none before the environment runs
  const line = tenantBandwidthLine(paused, { month });
  assert.ok(line.includes('bandwidth 1.01 GB / 1 GB') && line.includes('>paused<'), line);
  assert.equal(tenantBandwidthLine({ ...paused, phase: 'PROVISIONING' }, { month }), '');
  assert.equal(tenantBandwidthLine({ phase: 'READY', bandwidth: { usedBytes: 5 * GB, limitBytes: GB, month: '2026-11' } }, { month }), '<span class="ev-label-sub">bandwidth 0 MB / 1 GB</span>', 'a figure from an earlier month is not this month\'s');
});
test('Reset bandwidth is offered to the platform admin only, on a READY environment with something to reset; it names the environment, asks first and says what came back', () => {
  const btn = bandwidthResetButton(paused, { month, admin: true, iconBtn });
  assert.match(btn, /data-tenant-action="bandwidth-reset"/); assert.match(btn, /data-env="30bfc5b5-3b6b-469d"/); assert.match(btn, /data-paused="1"/);
  assert.ok(btn.includes('data-name="Harbor &lt;b&gt;Tint&lt;/b&gt;"'), 'the name escaped'); assert.doesNotMatch(btn, /<b>Tint/);
  assert.match(btn, /aria-label="Reset this month&#39;s bandwidth for Harbor &lt;b&gt;Tint&lt;\/b&gt;: it counts from now and its paused sites come back; the plan and its allowance stay as they are"/);
  assert.equal(bandwidthResetButton(paused, { month, admin: false, iconBtn }), '', 'an operations reader sees the figure, not the button');
  assert.equal(bandwidthResetButton({ ...paused, phase: 'SUSPENDED' }, { month, admin: true, iconBtn }), '');
  assert.equal(bandwidthResetButton({ ...paused, bandwidth: { usedBytes: 0, limitBytes: GB, month, paused: false } }, { month, admin: true, iconBtn }), '', 'nothing to reset');
  assert.match(bandwidthResetButton({ ...paused, bandwidth: { usedBytes: 300 * MB, limitBytes: GB, month } }, { month, admin: true, iconBtn }), /it counts from now; the plan/);
  // a name ending in s reads as it should (seen in the local run 2026-12-07: "Lakeside Awnings's")
  assert.equal(bandwidthResetDone({ bytesBefore: 1084647014, resumed: true, back: ['live'] }, 'Lakeside Awnings'), 'The bandwidth of Lakeside Awnings counts from now. 1.01 GB had counted this month before the reset. Its live sites are being served again.');
  assert.equal(bandwidthResetDone({ bytesBefore: 300 * MB, resumed: false, back: [] }, 'Harbor'), 'The bandwidth of Harbor counts from now. 300 MB had counted this month before the reset.');
  assert.equal(bandwidthResetDone({ bytesBefore: 2 * GB, resumed: true, back: [], note: 'The account metric could not be read at the reset, so its last reading stands: boom' }, 'Harbor'), 'The bandwidth of Harbor counts from now. 2 GB had counted this month before the reset. The pause is lifted; no site came back, because none was set aside or its lane is held for the community standards. The account metric could not be read at the reset, so its last reading stands: boom');
});
