import { esc } from '../ui/words.js';
import { recordListHtml } from './recordList.js';
import { listHost } from './listControls.js';
const NUM = 'ev-label-number adm-num';   // a figure column on the panel's shared list

// Small AI amounts retain their recorded micro-dollar precision. A failed read
// is unavailable, never an invented zero or an apparently free answer.
export function aiMoney(value) {
  if (value == null || !Number.isFinite(Number(value))) return 'Unavailable';
  const dollars = Number(value) / 100;
  return dollars.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 6 });
}
const count = value => value == null ? 'Unavailable' : Number(value).toLocaleString('en-US');

/** The same amount as a person reads it: dollars and cents; below a cent as much of it as says something. The whole figure is its tip. */
export function aiMoneyShort(value) {
  if (value == null || !Number.isFinite(Number(value))) return 'Unavailable';
  const dollars = Number(value) / 100, small = dollars !== 0 && Math.abs(dollars) < 0.01;
  return dollars.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: small ? 5 : 2 });
}
const amount = value => `<span title="${esc(aiMoney(value))}">${esc(aiMoneyShort(value))}</span>`;
/** One answer's price keeps four decimals: a cent would hide the difference between what it costs and what is charged. */
const each = value => (value == null || !Number.isFinite(Number(value)) ? 'Unavailable' : `<span title="${esc(aiMoney(value))}">${esc((Number(value) / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 }))}</span>`);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = m => { const x = /^(\d{4})-(\d{2})$/.exec(String(m || '')); return x ? `${MONTHS[Number(x[2]) - 1] || ''} ${x[1]}` : String(m || ''); };

/**
 * WHAT AI COSTS AND BRINGS, a part of Cost and usage (costDesk.js; until 2026-12-31 a page of its own, the AI desk) (made over 2026-12-26, PO-0215; Cameron: "that has no logo or icon, and the whole page is shit"). In the order the platform's owner asks: what came
 * in, what it cost and what stays; how near the monthly stop is; who uses it; what each model costs; and how it is counted, folded at the end.
 */
export function adminAiDeskHtml(d, { statCard, tierPill, platformLane }) {
  const cap = d.cap || {}, p = d.provider || {}, m = d.money || {}, usage = d.usage || {}, updated = d.scope === 'customer-ai-passthrough';
  const ownCalls = usage.ownCalls ?? (d.rows || []).reduce((sum, row) => sum + (Number(row.ownCalls) || 0), 0), markup = d.pricing?.markupPercent ?? m.markupPercent ?? m.marginPercent, kept = m.grossMarginPercent;
  const cost = m.costCents ?? cap.totalCents, hasCap = Number(cap.capCents) > 0, pct = Number(cap.percent) || 0, rows = d.rows || [], lane = d.platform || platformLane, who = p.configured ? p.name || 'the provider' : 'the provider', most = Math.max(1e-9, ...rows.map(r => Number(r.usedCents) || 0));
  const models = d.pricing?.lanes || (p.lanes || []).map(x => ({ ...x, estimatedCostCents: x.exchangeCents, estimatedChargeCents: markup == null ? null : x.exchangeCents * (1 + markup / 100) }));
  const warn = words => `<p class="acct-error" role="status">${words}</p>`;
  return `<div class="ai-desk">
    <p class="ai-desk-when"><span class="acct-tag ${lane === 'dev' ? '' : 'is-primary'}">${lane === 'dev' ? 'Dev platform' : 'Live platform'}</span> ${esc(monthName(d.month))} so far. What customers' answers brought in and cost.</p>
    <div class="adm-stat-grid ai-desk-sums">
      ${statCard(aiMoneyShort(m.revenueCents), 'Charged to customers', 'Answers paid with PragOptics credit')}
      ${statCard(aiMoneyShort(cost), `Cost at ${who}`, usage.trialEstimatedCostCents ? `Estimated; ${aiMoneyShort(usage.trialEstimatedCostCents)} of it free trials` : 'Estimated from the tokens used')}
      ${statCard(aiMoneyShort(m.marginCents), 'Stays with PragOptics', kept == null ? 'Charged less cost' : `${Math.round(Number(kept))}% of what was charged`, Number(m.marginCents) < 0 ? 'amber' : '')}
      ${statCard(aiMoneyShort(m.outstandingCents), 'Credit customers hold', m.outstandingComplete === false ? 'Not every balance could be read' : `In ${count(m.outstandingOwners)} ${Number(m.outstandingOwners) === 1 ? 'account' : 'accounts'}, not used yet`)}
    </div>
    ${cap.totalsAvailable === false ? warn('The month\'s totals could not be read, so these sums are not confirmed.') : ''}
    ${m.outstandingComplete === false ? warn('Not every customer\'s credit could be read. One that was not read is not counted as zero.') : !updated ? '<p class="adm-note">This lane\'s service does not yet say what customers hold who used nothing this month.</p>' : ''}
    ${Number(m.overdrawnCents) > 0 ? warn(`Overdrawn: ${esc(aiMoneyShort(m.overdrawnCents))} in ${esc(count(m.overdrawnOwners))} accounts. Look at how their credit was settled.`) : ''}
    <div class="adm-card ai-desk-stop">
      <div><h3 class="adm-card-h">Monthly stop</h3><p>${hasCap ? `${amount(cap.totalCents)} of ${amount(cap.capCents)} used. At the stop, no new answer is paid by PragOptics.` : 'No stop is set: answers paid by PragOptics go on without a limit.'}${cap.warned80 ? ' <span class="acct-tag">80% notice sent</span>' : ''}</p></div>
      ${hasCap ? `<div class="use-row ev-meter" role="img" aria-label="${esc(pct)}% of the monthly stop used"><div class="use-track"><div class="use-fill ${pct >= 95 ? 'is-hot' : pct >= 70 ? 'is-warn' : ''}" style="width:${Math.max(1, Math.min(100, pct))}%"></div></div><span class="use-val">${esc(pct)}%</span></div>` : '<span class="acct-tag">no stop</span>'}
      <p class="ai-desk-answers"><strong>${esc(count(usage.platformCalls ?? cap.totalCalls))}</strong> answers through PragOptics${usage.trialCalls ? ` (${esc(count(usage.trialCalls))} free trials)` : ''} <span aria-hidden="true">·</span> <strong>${esc(count(ownCalls))}</strong> through customers' own AI accounts${usage.ownComplete === false ? ', as far as they could be read' : ''}</p>
    </div>
    <div class="adm-card">
      <h3 class="adm-card-h">Who uses it</h3>
      ${rows.length ? listHost('admin-ai-accounts', () => recordListHtml({
        name: 'admin-ai-accounts', noun: 'accounts',
        columns: [
          { head: 'Account', card: false, clip: true, tip: row => row.email || row.userId || '', cell: row => `<span class="ev-label-main">${esc(row.email || row.userId)}</span><span class="ai-share" aria-hidden="true"><i style="width:${Math.round(100 * (Number(row.usedCents) || 0) / most)}%"></i></span>` },
          { head: 'Plan', cell: row => row.tier ? tierPill(row.tier) : 'Unavailable' },
          { head: 'Charged', headCls: 'adm-num', cls: NUM, cell: row => `${amount(row.usedCents)}<span class="ev-label-sub">cost ${amount(row.costCents)}</span>`, cardCell: row => amount(row.usedCents) },
          { head: 'Cost', table: false, cell: row => amount(row.costCents) },
          { head: 'Stays', headCls: 'adm-num', cls: NUM, cell: row => amount(row.marginCents) },
          { head: 'Credit left', headCls: 'adm-num', cls: NUM, cell: row => `${amount(row.balanceCents)}${Number(row.overdrawnCents) > 0 ? `<div class="acct-error">Overdrawn ${esc(aiMoneyShort(row.overdrawnCents))}</div>` : ''}` },
          { head: 'Answers', headCls: 'adm-num', cls: NUM, cell: row => esc(count(row.calls)) },
          { head: 'Own account', cardLabel: 'Answers through their own AI account', headCls: 'adm-num', cls: NUM, cell: row => `${esc(count(row.ownCalls || 0))}${row.ownCalls ? `<span class="ev-label-sub">about ${amount(row.ownCostCents || 0)}</span>` : ''}`, cardCell: row => esc(count(row.ownCalls || 0)) }
        ],
        groups: [{ key: 'accounts', rows }], title: row => esc(row.email || row.userId)
      })) : '<p class="adm-empty">Nobody has used it this month.</p>'}
      ${d.truncated ? `<p class="adm-note">${esc(count(d.shown ?? rows.length))} accounts are shown; the list is not complete. The sums above are.</p>` : ''}
    </div>
    <div class="adm-card">
      <h3 class="adm-card-h">Models and prices</h3>
      <p class="adm-note">${esc(p.configured ? p.name : 'No provider is set up')}${p.defaultLane ? `, ${esc(p.defaultLane)} unless a customer picks another` : ''}. Customers pay the provider's price${markup == null ? '; the markup could not be read' : ` plus ${esc(markup)}%`}.</p>
      ${models.length ? listHost('admin-ai-models', () => recordListHtml({
        name: 'admin-ai-models', noun: 'models',
        columns: [
          { head: 'Model', card: false, cell: x => `<span class="ev-label-main">${esc(x.lane)}</span>${x.lane === p.defaultLane ? ' <span class="acct-tag is-primary">default</span>' : ''}<span class="ev-label-sub">${esc(x.model)}</span>` },
          { head: 'Name', table: false, cell: x => `<code>${esc(x.model)}</code>` },
          { head: 'Million tokens in', headCls: 'adm-num', cls: NUM, cell: x => x.inputUsdPerMillion == null ? 'Unavailable' : amount(x.inputUsdPerMillion * 100) },
          { head: 'Million tokens out', headCls: 'adm-num', cls: NUM, cell: x => x.outputUsdPerMillion == null ? 'Unavailable' : amount(x.outputUsdPerMillion * 100) },
          { head: 'One answer costs', headCls: 'adm-num', cls: NUM, cell: x => each(x.estimatedCostCents) },
          { head: 'and is charged', cardLabel: 'One answer is charged', headCls: 'adm-num', cls: NUM, cell: x => each(x.estimatedChargeCents) }
        ],
        groups: [{ key: 'models', rows: models }], title: x => esc(x.lane), marks: x => x.lane === p.defaultLane ? '<span class="acct-tag is-primary">default</span>' : ''
      })) : ''}
    </div>
    <details class="adm-card ai-desk-how"><summary>How this is counted</summary>
      <ul>
        <li>What it cost is estimated: the tokens each answer used, at the provider's list price. It is not the provider's invoice.</li>
        <li>Charged is what answers took from PragOptics credit, not what customers paid to top it up. What stays is before card fees and other running costs.</li>
        <li>The monthly stop looks at the cost recorded so far; an answer already on its way can go a little past it. Credit and free trials are checked on their own.</li>
        <li>One answer here means ${esc(count(d.pricing?.example?.inputTokens ?? 2000))} tokens in and ${esc(count(d.pricing?.example?.outputTokens ?? 500))} out. A free trial takes no credit.</li>
        <li>Answers through a customer's own AI account are paid by them to their provider. PragOptics' own AI for reports and support is not in these sums.</li>
      </ul>
    </details>
  </div>`;
}
