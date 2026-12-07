import test from 'node:test';
import assert from 'node:assert/strict';
import { adminLabelsHtml, printQueueHtml, createAdminShipping } from '../src/account/adminShipping.js';

const labels = [
  { transactionId: 'tx-live', trackingNumber: 'LIVE-NUMBER', status: 'SUCCESS', trackingStatus: 'TRANSIT', createdAt: '2026-12-04', orderId: 'ord-12345678-rest', trackingUrl: 'https://carrier.example.test/t/LIVE', labelUrl: 'https://labels.example.test/live.pdf' },
  { transactionId: 'tx-test', trackingNumber: 'TEST-NUMBER', status: 'SUCCESS', createdAt: '2026-12-05', isTest: true, orderId: '', trackingUrl: 'javascript:alert(1)', labelUrl: 'http://not-https.example.test/x.pdf' },
  { transactionId: 'tx-refunded', trackingNumber: 'REFUNDED-NUMBER', status: 'REFUNDED', createdAt: '2026-11-20' },
  { transactionId: 'tx-done', trackingNumber: 'DELIVERED-NUMBER', status: 'SUCCESS', trackingStatus: 'DELIVERED', createdAt: '2026-11-10' },
  { transactionId: 'tx-error', trackingNumber: 'FAILED-PURCHASE', status: 'ERROR' }
];
const fmt = v => 'D:' + v;

test('the platform label list is the customer label list: Active and History with counts, List or Cards; its controls belong to the platform desk, never to the Environment section', () => {
  for (const view of ['list', 'cards']) {
    const html = adminLabelsHtml({ labels, view, filter: 'all', canTrack: true, formatDate: fmt });
    for (const text of ['Active (2)', 'History (2)', 'All (4)', 'Active labels', 'Label history', 'LIVE-NUMBER', 'REFUNDED-NUMBER', 'DELIVERED-NUMBER', 'In transit', 'Delivered', 'Refunded', 'Bought', 'D:2026-12-04', 'data-adm-action="ship-label-filter"', 'data-adm-action="ship-label-view"']) assert.ok(html.includes(text), `${view}: ${text}`);
    assert.doesNotMatch(html, /data-env-action/, 'a click here must never reach the Environment section\'s handler');
    assert.doesNotMatch(html, /FAILED-PURCHASE/, 'a failed purchase is not a label');
    assert.equal(html.includes('<table'), view === 'list'); assert.equal(html.includes('<article'), view === 'cards');
  }
  assert.doesNotMatch(adminLabelsHtml({ labels, formatDate: fmt }), /REFUNDED-NUMBER|DELIVERED-NUMBER/, 'the default is the active labels');
});
test('a label says the order it was bought for and when it is a test label', () => {
  for (const view of ['list', 'cards']) {
    const html = adminLabelsHtml({ labels, view, formatDate: fmt });
    assert.match(html, /ord-1234/); assert.doesNotMatch(html, /ord-12345678-rest/, 'the order id is cut to its first eight characters');
    assert.match(html, />Test<\/span>/);
    assert.match(html, /Order/);
  }
});
test('Check tracking is offered only when the backend says it reads tracking; there is no refund control', () => {
  for (const view of ['list', 'cards']) {
    assert.doesNotMatch(adminLabelsHtml({ labels, view, formatDate: fmt }), /ship-track|Check tracking/);
    const html = adminLabelsHtml({ labels, view, canTrack: true, formatDate: fmt });
    assert.equal((html.match(/data-adm-action="ship-track"/g) || []).length, 2); assert.match(html, /data-adm-action="ship-track"[^>]*data-id="tx-live"/);
    assert.doesNotMatch(html, /ship-refund|ship-label-open/, 'the platform has no label refund route, and a label opens by its own link');
  }
});
test('the label PDF and the carrier page open by link, and only an https link is drawn', () => {
  for (const view of ['list', 'cards']) {
    const html = adminLabelsHtml({ labels, view, formatDate: fmt });
    assert.match(html, /<a class="btn btn-sm btn-ico" href="https:\/\/labels\.example\.test\/live\.pdf" target="_blank" rel="noopener"[^>]*aria-label="Open the label PDF"/);
    assert.match(html, /href="https:\/\/carrier\.example\.test\/t\/LIVE" target="_blank" rel="noopener"[^>]*aria-label="Open the carrier tracking page"/);
    assert.doesNotMatch(html, /javascript:|not-https/);
    assert.equal((html.match(/<a class="btn/g) || []).length, 2);
  }
});
test('a label read that failed says so, and a first paint says it is loading', () => {
  assert.match(adminLabelsHtml({ labels: null, error: 'Could not reach the labels endpoint.' }), /Could not reach the labels endpoint\./);
  assert.match(adminLabelsHtml({ labels: null }), /Loading labels/);
  assert.match(adminLabelsHtml({ labels: [], formatDate: fmt }), /No active labels/);
});
test('the print queue separates the labels waiting for the print agent from those printed, and says who printed each', () => {
  const jobs = [
    { jobId: 'job-waiting-1', trackingNumber: 'WAIT-1', state: 'PENDING', createdAt: '2026-12-06', labelUrl: 'https://labels.example.test/w1.pdf' },
    { jobId: 'job-printed-1', trackingNumber: 'DONE-1', state: 'PRINTED', createdAt: '2026-12-01', printedBy: 'bench-printer' },
    { jobId: 'job-noid-0123456789', trackingNumber: '', state: 'PENDING', createdAt: '2026-12-07' }
  ];
  for (const view of ['list', 'cards']) {
    const waiting = printQueueHtml({ jobs, view, formatDate: fmt });
    for (const text of ['Waiting (2)', 'Printed (1)', 'All (3)', 'WAIT-1', 'job-noid-0', 'Waiting to print', 'data-adm-action="pq-filter"', 'data-adm-action="pq-view"', 'https://labels.example.test/w1.pdf']) assert.ok(waiting.includes(text), `${view}: ${text}`);
    assert.doesNotMatch(waiting, /DONE-1|data-env-action/);
    const printed = printQueueHtml({ jobs, view, filter: 'printed', formatDate: fmt });
    assert.match(printed, /DONE-1/); assert.match(printed, /bench-printer/); assert.match(printed, />Printed<\/span>/); assert.doesNotMatch(printed, /WAIT-1/);
    const all = printQueueHtml({ jobs, view, filter: 'all', formatDate: fmt });
    assert.ok(all.indexOf('Waiting for the print agent') < all.indexOf('Printed labels'));
  }
  assert.match(printQueueHtml({ jobs: [], formatDate: fmt }), /The queue is clear\./);
  assert.match(printQueueHtml({ jobs: null, error: 'Could not reach the print queue endpoint.' }), /Could not reach the print queue endpoint\./);
});
test('every field from Shippo and the print queue is escaped', () => {
  const evil = '<img src=x onerror=1>';
  for (const view of ['list', 'cards']) {
    const a = adminLabelsHtml({ labels: [{ transactionId: 't"1', trackingNumber: evil, status: evil, trackingStatus: evil, orderId: evil, createdAt: evil, labelUrl: 'https://x.example.test/"><img>' }], view, canTrack: true, formatDate: v => v });
    const q = printQueueHtml({ jobs: [{ jobId: evil, trackingNumber: evil, state: evil, printedBy: evil, createdAt: evil }], view, filter: 'all', formatDate: v => v });
    for (const html of [a, q]) { assert.doesNotMatch(html, /<img/); assert.match(html, /&lt;img/); }
    assert.doesNotMatch(a, /data-id="t"1"/);
  }
});
test('the desk reads the labels and the queue once, repaints on a filter without reading again, and keeps the tracking result on the row', async () => {
  const calls = []; const host = { isConnected: true, innerHTML: '' };
  const desk = createAdminShipping({
    apiFetch: async (url) => { calls.push(url); if (url.includes('labels')) return { ok: true, canTrack: true, labels }; return { jobs: [] }; },
    fmtDate: fmt, friendlyError: (e, f) => f, labelsUrl: '/admin/shipping/labels', queueUrl: '/admin/print-queue', trackUrl: '/admin/shipping/track'
  });
  await desk.load(host);
  assert.equal(calls.length, 2); assert.match(host.innerHTML, /LIVE-NUMBER/); assert.match(host.innerHTML, /data-adm-action="ship-track"/);
  assert.ok(desk.handles('ship-label-filter')); assert.ok(desk.handles('pq-view')); assert.ok(!desk.handles('order-refund'));
  desk.handle('ship-label-filter', { dataset: { value: 'history' } });
  assert.equal(calls.length, 2, 'a filter is a repaint, not a read'); assert.match(host.innerHTML, /REFUNDED-NUMBER/); assert.doesNotMatch(host.innerHTML, /LIVE-NUMBER/);
  desk.handle('ship-label-filter', { dataset: { value: 'bogus' } });
  assert.match(host.innerHTML, /REFUNDED-NUMBER/, 'an unknown filter value changes nothing');
  desk.noteTracking('tx-live', { status: 'DELIVERED', trackingNumber: 'LIVE-NUMBER' });
  desk.handle('ship-label-filter', { dataset: { value: 'all' } });
  assert.equal((host.innerHTML.match(/Delivered/g) || []).length >= 2, true, 'a checked label shows what the carrier said');
});
test('a desk whose reads fail says which one failed and still draws the other', async () => {
  const host = { isConnected: true, innerHTML: '' };
  const desk = createAdminShipping({ apiFetch: async (url) => { if (url.includes('labels')) throw new Error('down'); return { jobs: [{ jobId: 'j1', trackingNumber: 'Q-1', state: 'PENDING' }] }; }, fmtDate: fmt, friendlyError: (e, f) => f, labelsUrl: '/labels', queueUrl: '/queue', trackUrl: '/track' });
  await desk.load(host);
  assert.match(host.innerHTML, /Could not reach the labels endpoint\./); assert.match(host.innerHTML, /Q-1/);
});
