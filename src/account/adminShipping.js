// src/account/adminShipping.js
//
// THE PLATFORM'S OWN SHIPPING, on the PragOptics shop orders desk (2026-12-07, Cameron: the platform-level shipping
// should be as good as the one a customer gets when they connect Shippo). These are the labels PragOptics buys for its
// own shop orders on PragOptics' Shippo account, and the queue its print agent works through. They are drawn with the
// same label list a customer's Shipping card uses (shippingLabels.js) and open the same tracking viewer
// (shippingTracking.js). What stays separate is whose account and whose door: a customer's labels come from their own
// connected Shippo account through v1/environment/shipping/*, an environment door; these come from the platform's
// account through v1/admin/shipping/* and v1/admin/print-queue, the operator desk's door.
//
// Reads: GET v1/admin/shipping/labels and GET v1/admin/print-queue, once each when the desk opens. A filter or a view
// change repaints what was read. Check tracking is one GET v1/admin/shipping/track per press, offered only when the
// labels answer says canTrack (a backend without that route is not offered the button).

import { esc } from '../ui/words.js';
import { ico } from './cards.js';
import { shippingLabelsHtml } from './shippingLabels.js';
import { recordListHtml, listView, rememberListView } from './recordList.js';
import { watchList } from './listControls.js';
import { openShipmentTracking } from './shippingTracking.js';

/** Only an https address is ever drawn as a link. */
function httpsUrl(u) { const s = String(u || ''); return /^https:\/\/[^\s"'<>`]+$/i.test(s) ? s : ''; }
function linkBtn(url, icon, label) {
  const href = httpsUrl(url);
  return href ? `<a class="btn btn-sm btn-ico" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(label)}" data-tip="${esc(label)}">${ico(icon)}</a>` : '';
}

/** The platform's labels, as the customer label list draws them. */
export function adminLabelsHtml({ labels, error = '', tracking = {}, filter = 'active', view = 'list', canTrack = false, formatDate = v => v } = {}) {
  if (labels == null && error) return `<p class="adm-empty">${esc(error)}</p>`;
  return shippingLabelsHtml({
    labels, tracking, filter, view, formatDate, scope: 'adm', canTrack, canOpen: false, canRefund: false,
    orderOf: label => String(label.orderId || '').slice(0, 8),
    links: label => linkBtn(label.labelUrl, 'external', 'Open the label PDF') + linkBtn(label.trackingUrl, 'globe', 'Open the carrier tracking page')
  });
}

const QUEUE_FILTERS = ['waiting', 'printed', 'all'];
function jobState(state) { const s = String(state || '').toUpperCase(); return s === 'PENDING' ? ['Waiting to print', 'is-pending'] : s === 'PRINTED' ? ['Printed', 'is-verified'] : [String(state || 'Unknown'), '']; }

/** The print queue: the labels waiting for the print agent on the bench network, and those it has printed. */
export function printQueueHtml({ jobs, error = '', filter = 'waiting', view = 'list', formatDate = v => v } = {}) {
  if (jobs == null) return error ? `<p class="adm-empty">${esc(error)}</p>` : recordListHtml({ loading: 'Loading the print queue…' });
  const waiting = jobs.filter(j => String(j.state || '').toUpperCase() === 'PENDING'), printed = jobs.filter(j => String(j.state || '').toUpperCase() !== 'PENDING');
  const number = j => esc(j.trackingNumber || String(j.jobId || '').slice(0, 10));
  const group = { waiting: { key: 'waiting', heading: 'Waiting for the print agent', rows: waiting, empty: 'The queue is clear. A label queues here when it is bought; the print agent on your network prints and acknowledges it.' },
    printed: { key: 'printed', heading: 'Printed labels', rows: printed, empty: 'Nothing has been printed yet.' } };
  const chosen = QUEUE_FILTERS.includes(filter) ? filter : 'waiting';
  return recordListHtml({
    noun: 'print jobs', filterAction: { adm: 'pq-filter' }, filter: chosen,
    filters: [{ value: 'waiting', text: 'Waiting', count: waiting.length }, { value: 'printed', text: 'Printed', count: printed.length }, { value: 'all', text: 'All', count: jobs.length }],
    name: 'admin-print-queue', viewAction: { adm: 'pq-view' }, view,
    columns: [
      { head: 'Tracking number', cls: 'ev-label-number', card: false, cell: number },
      { head: 'Print', cell: j => { const [word, cls] = jobState(j.state); return `<span class="acct-tag ${cls}">${esc(word)}</span>`; } },
      { head: 'Printed by', cell: j => j.printedBy ? esc(j.printedBy) : '<span class="adm-muted">—</span>' },
      { head: 'Queued', cell: j => j.createdAt ? esc(formatDate(j.createdAt)) : '<span class="adm-muted">—</span>' }
    ],
    groups: chosen === 'all' ? [group.waiting, group.printed] : [group[chosen]],
    title: number,
    actions: j => `<span class="act-row">${linkBtn(j.labelUrl, 'external', 'Open the label PDF')}</span>`
  });
}

/**
 * The desk's two lists with their state. apiFetch, fmtDate and friendlyError are the panel's own; the three URLs are
 * the platform routes. load(host) reads once and paints; handle(action, button) answers the lists' own controls.
 */
export function createAdminShipping({ apiFetch, fmtDate = v => v, friendlyError = (e, fallback) => fallback, labelsUrl, queueUrl, trackUrl }) {
  const st = { labels: null, labelsError: '', canTrack: false, jobs: null, jobsError: '', filter: 'active', queueFilter: 'waiting', tracking: {} };
  let host = null, run = 0;
  const ACTIONS = new Set(['ship-label-filter', 'ship-label-view', 'ship-track', 'pq-filter', 'pq-view']);

  // both lists' own controls (listControls.js): this is how one is redrawn after a press on its filter or its view
  watchList('admin-labels', () => paint()); watchList('admin-print-queue', () => paint());
  function paint() {
    if (!host || host.isConnected === false) return;
    const waiting = (st.jobs || []).filter(j => String(j.state || '').toUpperCase() === 'PENDING').length;
    host.innerHTML = `
      <div class="adm-card adm-ship-card">
        <h3 class="adm-card-h">Shipping labels</h3>
        <p class="adm-note">The labels PragOptics bought for its own shop orders, on PragOptics' Shippo account.</p>
        ${adminLabelsHtml({ labels: st.labels, error: st.labelsError, tracking: st.tracking, filter: st.filter, view: listView('admin-labels'), canTrack: st.canTrack, formatDate: fmtDate })}
      </div>
      <div class="adm-card adm-ship-card">
        <h3 class="adm-card-h">Print queue</h3>
        ${st.jobs ? `<p class="adm-note">${waiting ? `${waiting} ${waiting === 1 ? 'label is' : 'labels are'} waiting for the print agent.` : 'Nothing is waiting for the print agent.'}</p>` : ''}
        ${printQueueHtml({ jobs: st.jobs, error: st.jobsError, filter: st.queueFilter, view: listView('admin-print-queue'), formatDate: fmtDate })}
      </div>`;
  }

  async function load(el) {
    host = el; const mine = ++run;
    st.labels = null; st.jobs = null; st.labelsError = ''; st.jobsError = '';
    paint();
    const [labels, queue] = await Promise.all([
      apiFetch(`${labelsUrl}?limit=50`).catch(() => null),
      apiFetch(`${queueUrl}?limit=50`).catch(() => null)
    ]);
    if (mine !== run) return;   // the desk was opened again while these were out
    st.labels = Array.isArray(labels?.labels) ? labels.labels : null;
    st.labelsError = st.labels ? '' : 'Could not reach the labels endpoint.';
    st.canTrack = labels?.canTrack === true && !!trackUrl;
    st.jobs = Array.isArray(queue?.jobs) ? queue.jobs : null;
    st.jobsError = st.jobs ? '' : 'Could not reach the print queue endpoint.';
    paint();
  }

  /** What the carrier said about one label, kept so the row shows it and it moves to History once delivered. */
  function noteTracking(transactionId, data) { st.tracking[transactionId] = data; }

  function track(transactionId) {
    if (!transactionId || !st.canTrack) return;
    const mine = run;
    openShipmentTracking({
      isCurrent: () => mine === run && !!host && host.isConnected !== false,
      onClose: () => { try { host.querySelector(`[data-adm-action="ship-track"][data-id="${CSS.escape(transactionId)}"]`)?.focus(); } catch { /* focus is a courtesy */ } },
      read: () => apiFetch(`${trackUrl}?transactionId=${encodeURIComponent(transactionId)}`),
      errorText: error => friendlyError(error, 'Could not get the tracking status.'),
      onResult: data => { if (mine !== run) return; noteTracking(transactionId, data); paint(); }
    });
  }

  function handle(action, btn) {
    const value = btn?.dataset?.value || '';
    if (action === 'ship-label-filter') { if (!['active', 'history', 'all'].includes(value)) return; st.filter = value; }
    else if (action === 'ship-label-view') { if (!['list', 'cards'].includes(value)) return; rememberListView('admin-labels', value); }
    else if (action === 'pq-filter') { if (!QUEUE_FILTERS.includes(value)) return; st.queueFilter = value; }
    else if (action === 'pq-view') { if (!['list', 'cards'].includes(value)) return; rememberListView('admin-print-queue', value); }
    else if (action === 'ship-track') return void track(btn?.dataset?.id || '');
    else return;
    paint();
    // the control was redrawn: the keyboard goes back to it
    try { host.querySelector?.(`[data-adm-action="${action}"][data-value="${CSS.escape(value)}"]`)?.focus({ preventScroll: true }); } catch { /* focus is a courtesy */ }
  }

  return { load, handle, handles: action => ACTIONS.has(action), noteTracking };
}
