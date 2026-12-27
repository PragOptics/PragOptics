import { esc as escapeHtml } from '../ui/words.js';
import { recordListHtml } from './recordList.js';
import { listHost } from './listControls.js';

const NUM = 'ev-label-number adm-num';   // a figure column on the panel's shared list
const priceCell = label => `<code>${escapeHtml(label)}</code>`;

// Stripe's API keeps two-decimal amounts for ISK and UGX. The other listed
// zero-decimal currencies are already in whole units (docs.stripe.com/currencies).
const whole = new Set('BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '));
const thousandths = new Set('BHD JOD KWD OMR TND'.split(' '));
function stripeMoney(minor, currency) {
  const scale = whole.has(currency) ? 1 : thousandths.has(currency) ? 1000 : 100;
  const digits = Math.log10(scale);
  return new Intl.NumberFormat('en-US', { style:'currency', currency, currencyDisplay:'code',
    minimumFractionDigits: digits, maximumFractionDigits: digits }).format(minor / scale);
}

/** `plain`: inside a card of its own already (an environment's Payments card, paymentsCard.js): a heading and no second frame. */
export function subscriptionReportHtml(report, legacyCounts, { plain = false } = {}) {
  const title = plain ? '<h4 class="ev-ship-h">Subscriptions in force</h4>' : '<h3 class="adm-card-h">Subscriptions in force</h3>', box = plain ? '<div>' : '<div class="adm-card">';
  if (!report) {
    const legacy = Object.entries(legacyCounts || {}).map(([key, value]) => ({ key, value }));
    return `${box}${title}<p class="adm-note">Partial: only prices with lookup keys are counted, in US dollars; Stripe's currency and billing cycle are not checked here.</p>
      ${legacy.length ? listHost('admin-subscriptions', () => recordListHtml({
        name: 'admin-subscriptions', noun: 'prices',
        columns: [
          { head: 'Price', card: false, cell: r => priceCell(r.key) },
          { head: 'Units', headCls: 'adm-num', cls: NUM, cell: r => escapeHtml(String(r.value.count)) },
          { head: 'Legacy monthly estimate', headCls: 'adm-num', cls: NUM, cell: r => (Number.isFinite(r.value.runRateCents) ? escapeHtml(stripeMoney(r.value.runRateCents, 'USD')) : 'Unavailable') }
        ],
        groups: [{ key: 'prices', rows: legacy }], title: r => priceCell(r.key)
      })) : ''}</div>`;
  }
  const partial = report.warnings.length > 0;
  const rateOf = row => {
    let rate = row.pricedItems > 0 ? stripeMoney(row.monthlyMinor, row.currency) : 'Not estimated';
    if (row.pricedItems > 0 && row.unpricedItems > 0) rate += ' + unestimated items';
    return rate;
  };
  const rows = report.rows.length;
  return `${box}${title}
    ${partial ? '<p class="adm-note" role="status">Partial Stripe read. Counts and amounts below cover only the subscriptions and items retrieved.</p>' : ''}
    ${rows ? `${listHost('admin-subscriptions', () => recordListHtml({
        name: 'admin-subscriptions', noun: 'prices',
        columns: [
          { head: 'Price', card: false, cell: row => priceCell(row.label) },
          { head: 'Subscriptions', headCls: 'adm-num', cls: NUM, cell: row => escapeHtml(String(row.subscriptions)) },
          { head: 'Units', headCls: 'adm-num', cls: NUM, cell: row => escapeHtml(String(row.units ?? '—')) },
          { head: 'Gross monthly equivalent', headCls: 'adm-num', cls: NUM, cell: row => escapeHtml(rateOf(row)) }
        ],
        groups: [{ key: 'prices', rows: report.rows }], title: row => priceCell(row.label)
      }))}
      <p class="adm-note">An active subscription can carry several prices. Amounts use listed recurring prices before discounts, taxes and fees. Daily and weekly prices use an average calendar month. Usage-based and other indeterminate amounts are excluded from the estimate.</p>`
    : `<p class="adm-empty">${partial ? 'No price rows could be verified.' : 'No active subscriptions.'}</p>`}
  </div>`;
}
