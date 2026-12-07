import { esc } from '../ui/words.js';
import { iconBtn, ico } from './cards.js';
import { trackingWords } from './shippingTracking.js';
import { recordListHtml, viewFor, noteViewPressed } from './recordList.js';

const VIEW_KEY = 'pragoptics_shipping_labels_view_v1';
/** The Environment section's label list, by name, for the panel's width fitting; the platform's desk draws the same list as 'admin-labels'. */
export const LABEL_LIST = 'ship-labels';
export function labelView() {
  let stored = null;
  try { stored = localStorage.getItem(VIEW_KEY); } catch { /* no storage: the default */ }
  return viewFor(LABEL_LIST, stored);   // the stored choice, and the list's own width (recordList.js)
}
export function rememberLabelView(view) { if (!['list', 'cards'].includes(view)) return; noteViewPressed(LABEL_LIST, view); try { localStorage.setItem(VIEW_KEY, view); } catch {} }
export function labelGroups(labels = [], tracking = {}) {
  const active = [], history = [];
  for (const label of labels) {
    const status = String(label.status || '').toUpperCase();
    if (status === 'ERROR') continue;
    const delivery = String(tracking[label.transactionId]?.status || label.trackingStatus || '').toUpperCase();
    (label.storedOnly || ['REFUNDED', 'REFUNDPENDING'].includes(status) || ['DELIVERED', 'RETURNED'].includes(delivery) ? history : active).push(label);
  }
  return { active, history };
}
function labelState(status) { return ({ SUCCESS: 'Bought', REFUNDPENDING: 'Refund pending', REFUNDED: 'Refunded', REFUNDREJECTED: 'Refund declined', QUEUED: 'Finishing', WAITING: 'Finishing' })[String(status || '').toUpperCase()] || String(status || 'Pending'); }
/**
 * The label list. The Environment section's Shipping card draws a customer's labels with the defaults. The platform's
 * shop orders desk draws PragOptics' own with scope 'adm' (so every control is that desk's own data-adm-action and a
 * click never reaches the Environment section), canOpen false (a label there opens by its own link, see links),
 * canRefund false (the platform has no label refund route), canTrack as its backend reports, and orderOf.
 *   scope      whose handler the controls belong to: 'env' (data-env-action) or another desk's name
 *   canTrack   Check tracking is offered;  canOpen: Open the label PDF (the section fetches the file);  canRefund
 *   orderOf    label => the order it was bought for: adds an Order column
 *   links      label => HTML of link buttons placed with the row's actions (already escaped)
 */
export function shippingLabelsHtml({ labels, tracking = {}, filter = 'active', view = 'list', armed = '', formatDate = value => value, nextPage = null, loadingMore = false,
  canRefund = true, canTrack = true, canOpen = true, scope = 'env', orderOf = null, links = null } = {}) {
  // The list itself (filter, List or Cards, groups, table, cards) is the panel's shared one, recordList.js; it was
  // first built here. This function says what a label's columns, facts and actions are.
  if (labels == null) return recordListHtml({ loading: 'Loading labels…' });
  const groups = labelGroups(labels, tracking), total = groups.active.length + groups.history.length;
  const act = name => scope === 'env' ? name : { [scope]: name };
  const attr = `data-${esc(scope)}-action`;
  const isTest = label => label.test === true || label.isTest === true;
  const actions = label => {
    const id = `data-id="${esc(label.transactionId)}"`;
    const track = canTrack && (label.storedOnly ? label.canUseHistoricalActions === true : !!label.trackingNumber);
    const refund = canRefund && (label.storedOnly ? label.canUseHistoricalActions === true : label.status === 'SUCCESS');
    const refundButton = armed === label.transactionId
      ? `<button class="btn btn-sm btn-ico is-armed" type="button" ${attr}="ship-refund" ${id} aria-label="Refund? Press again to confirm." data-tip="Press again to confirm">${ico('trash')}<span>Refund?</span></button>${iconBtn(act('ship-refund-cancel'), 'x', 'Keep it', '', 'btn-arm-cancel')}`
      : iconBtn(act('ship-refund'), 'trash', 'Refund this label', id, 'is-risky');
    return `<span class="act-row">${track ? iconBtn(act('ship-track'), 'search', 'Check tracking', id) : ''}${canOpen && label.transactionId ? iconBtn(act('ship-label-open'), 'external', 'Open the label PDF', id) : ''}${links ? links(label) : ''}${refund ? refundButton : ''}</span>`;
  };
  const values = label => {
    const scan = tracking[label.transactionId];
    const delivery = scan?.status || label.trackingStatus;
    return { number: esc(scan?.trackingNumber || label.trackingNumber || (label.storedOnly ? '—' : 'Pending')),
      label: esc(label.storedOnly ? 'Stored PDF' : labelState(label.status)), delivery: esc(delivery ? trackingWords(delivery) : 'Not checked'),
      date: esc(label.createdAt ? formatDate(label.createdAt) : '—'), labelClass: label.status === 'SUCCESS' && !label.storedOnly ? 'is-verified' : /^REFUND/.test(label.status) ? 'is-quiet' : '' };
  };
  const columns = [
    { head: 'Tracking number', cls: 'ev-label-number', card: false, cell: label => `${values(label).number}${isTest(label) ? ' <span class="acct-tag">Test</span>' : ''}` },
    { head: 'Label', cell: label => { const v = values(label); return `<span class="acct-tag ${v.labelClass}">${v.label}</span>`; } },
    { head: 'Delivery', cell: label => `<span class="acct-tag">${values(label).delivery}</span>` },
    ...(orderOf ? [{ head: 'Order', cls: 'ev-label-number', cell: label => esc(orderOf(label) || '') || '<span class="adm-muted">—</span>' }] : []),
    { head: 'Date', cell: label => `${label.storedOnly ? 'PDF saved ' : ''}${values(label).date}`, cardLabel: label => label.storedOnly ? 'PDF saved' : 'Purchased', cardCell: label => values(label).date }
  ];
  const group = (key, heading) => ({ key, heading, rows: groups[key], empty: key === 'active' ? 'No active labels. Refunded and completed labels are in History.' : 'No refunded or completed labels.' });
  return recordListHtml({
    name: scope === 'adm' ? 'admin-labels' : LABEL_LIST, noun: 'labels', rootAttrs: `data-label-view="${view === 'cards' ? 'cards' : 'list'}"`,
    filterAction: act('ship-label-filter'), filter, filters: [{ value: 'active', text: 'Active', count: groups.active.length }, { value: 'history', text: 'History', count: groups.history.length }, { value: 'all', text: 'All', count: total }],
    viewAction: act('ship-label-view'), view,
    groups: filter === 'all' ? [group('active', 'Active labels'), group('history', 'Label history')] : filter === 'history' ? [group('history', 'Label history')] : [group('active', 'Active labels')],
    columns, title: label => values(label).number, marks: label => isTest(label) ? '<span class="acct-tag">Test</span>' : '', actions,
    more: nextPage ? `<div class="ev-key-row"><button type="button" class="btn btn-sm" ${attr}="ship-label-more" ${loadingMore ? 'disabled aria-busy="true"' : ''}>${loadingMore ? 'Loading…' : 'Load earlier labels'}</button><span class="acct-card-note">${total} labels loaded</span></div>` : ''
  });
}
