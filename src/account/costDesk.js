// src/account/costDesk.js
//
// COST AND USAGE, ONE SECTION (2026-12-31, PO-0281). Cameron: "i dont want the live table where it is, i want cost and usage all
// in one section, you have shit scattered across the front end in the overview page." Until that day nine cards of it stood on
// the Overview, among the accounts and the integrations, and what AI costs had a page of its own.
//
// At the top stand nine figures, one for each thing that costs or is used. Each is the way into its part, and the part opens
// under them; the others stay out of sight. The Overview shows the same nine figures, each leading here (overviewDesk.js):
//   Profit and loss       the live table at every size
//   Azure bill, current   what Azure has counted, by part and by day
//   Cost alert            the budget a month and the levels he is emailed at
//   Azure bill, forecast  this month whole and the next one whole, with tax
//   Background programs   what the server does by itself, its price, and the switch
//   API calls             the month's calls of all accounts, who makes the most, and who is near the limit
//   Free accounts         what they cost together, against the amount he allows
//   AI                    what customers' answers cost and brought in, the monthly stop, who uses it, the models' prices
//   Email                 what goes out through Amazon and Microsoft, against their limits (the platform owner's)
//
// Current and forecast never share a figure ("STOP WEAVING CURRENT COST INTO FORECAST COST"). Everything is read once when the
// section opens; the profit and loss again every minute while it is in view (azureCostCard.js). The address names the open part,
// so a reload and a link come back to it.
//
//   costFigure(key, data)          one figure in words; pure, tested flat
//   renderCostDesk(main, deps)     the section

import { esc, money } from '../ui/words.js';
import { ico } from './cards.js';
import { aiMoneyShort } from './adminAiDesk.js';
import { createAzureCostCard, monthWord, dayWord } from './azureCostCard.js';

/** key, name, icon, and the hosts of the cards that make up the part, in their order. */
export const COST_PARTS = [
  { key: 'profit', name: 'Profit and loss', icon: 'dollar', hosts: ['data-cost-place="profit"'] },
  { key: 'azure', name: 'Azure bill, current', icon: 'card', hosts: ['data-cost-place="current"'] },
  { key: 'alert', name: 'Cost alert', icon: 'bell', hosts: ['id="admCostAlertBlock"'] },
  { key: 'forecast', name: 'Azure bill, forecast', icon: 'clock', hosts: ['data-cost-place="forecast"'] },
  { key: 'programs', name: 'Background programs', icon: 'refresh', hosts: ['data-cost-place="programs"'] },
  { key: 'calls', name: 'API calls', icon: 'activity', hosts: ['id="admUsageBlock"'] },
  { key: 'free', name: 'Free accounts', icon: 'users', hosts: ['data-cost-place="free"'] },
  { key: 'ai', name: 'AI', icon: 'sparkles', hosts: ['id="admAiBody"'] },
  { key: 'email', name: 'Email', icon: 'mail', owner: true, hosts: ['id="admMailTenantsBlock"', 'id="admAmazonMailBlock"'] }
];

const count = n => (Number(n) || 0).toLocaleString('en-US');
const FIGURES = {
  profit(d) {
    const now = key => d.cases.find(c => c.key === key).rows.find(r => r.kind === 'result').values[0], worst = now('worst'), normal = now('normal');
    return { value: money(worst), sub: `a month now in the worst case; ${money(normal)} in the normal case`, warn: worst < 0 };
  },
  azure(d) {
    const share = d.budgetUsd ? Math.round(d.total / d.budgetUsd * 100) : 0;
    return { value: money(d.total), sub: `so far in ${monthWord(d.month)}, before tax${share >= 80 ? `; ${share} percent of your $${count(d.budgetUsd)}` : ''}`, warn: share >= 100 };
  },
  /** The owner's budget and when he is emailed; a level already passed this month is said. */
  alert(d) {
    const a = d.alert, levels = [...a.thresholds].map(Number).sort((x, y) => x - y), told = Math.max(0, ...(a.firedBands || []).map(Number)), next = levels.find(l => l > told);
    return { value: a.amountUsd ? `$${count(a.amountUsd)}` : 'No budget', sub: !a.enabled ? 'alerts are off' : told ? `emailed you at ${told} percent; ${next ? `next at ${next} percent` : 'that was the last level'}` : `emails you at ${levels.join(', ')} percent`, warn: !a.enabled || told >= 100 };
  },
  forecast(d) { const m = d.forecast?.months?.[0]; return m ? { value: money(m.bill), sub: `${monthWord(m.month)}'s bill with tax, around ${dayWord(m.billOn)}` } : null; },
  programs(d) {
    const on = d.jobs.filter(j => !j.off).length, failed = d.jobs.filter(j => j.failed).length;
    return { value: `${on} of ${d.jobs.length} on`, sub: failed ? `${failed} failed at least once in ${monthWord(d.month)}` : `none failed in ${monthWord(d.month)}`, warn: failed > 0 };
  },
  calls(d) {
    const near = Number(d.nearBaseCap) || 0;
    return { value: count(d.totals.apiCalls), sub: `in ${monthWord(d.month)}; ${near ? `${count(near)} ${near === 1 ? 'account' : 'accounts'}` : 'no account'} near ${near > 1 ? 'their' : 'its'} limit`, warn: near > 0 };
  },
  free(d) { return { value: money(d.usedCents / 100), sub: d.full ? `the limit of ${money(d.ceilingCents / 100)} is reached: all are stopped until ${d.startsAgain}` : `${d.resetAt ? 'since your reset' : `in ${monthWord(d.month)}`}, of the ${money(d.ceilingCents / 100)} you allow`, warn: !!d.full }; },
  ai(d) {
    const m = d.money || {}, cost = m.costCents ?? d.cap?.totalCents;
    return cost == null ? null : { value: aiMoneyShort(cost), sub: `cost in ${monthWord(d.month)}; ${aiMoneyShort(m.revenueCents)} charged`, warn: Number(m.marginCents) < 0 };
  },
  /** d: { amazon, microsoft }, the emails of the last 24 hours on each way; null where it was not read. */
  email(d) {
    const ways = [['Amazon', d.amazon], ['Microsoft', d.microsoft]], read = ways.filter(([, n]) => n != null), not = ways.filter(([, n]) => n == null);
    return !read.length ? null : { value: count(read.reduce((a, [, n]) => a + n, 0)), sub: `in the last 24 hours: ${read.map(([w, n]) => `${count(n)} ${w}`).join(', ')}${not.length ? `; ${not[0][0]} not read` : ''}` };
  }
};
/** One figure: { value, sub, warn }, or null when the answer holds none. */
export function costFigure(key, data) { try { return data ? FIGURES[key](data) : null; } catch { return null; } }

const tileHtml = p => `<button class="cu-tile" type="button" role="tab" id="cuTab-${p.key}" aria-selected="false" aria-controls="cuPart-${p.key}" data-cu-part="${p.key}"><span class="cu-tile-h">${ico(p.icon, 14)}<span>${esc(p.name)}</span></span> <strong class="cu-tile-v">…</strong> <span class="cu-tile-s">Reading…</span></button>`;
const partHtml = p => `<div role="tabpanel" id="cuPart-${p.key}" aria-labelledby="cuTab-${p.key}" data-cu-panel="${p.key}" hidden>${p.hosts.map(h => `<div ${h}><p class="acct-loading">Reading…</p></div>`).join('')}</div>`;

/**
 * deps: { apiFetch, statCard, friendlyError, clock, canSet, lane, urls, owner, start, onPart, calls, ai, alert, tenants, amazon }
 *   owner                                  the platform owner, who alone has the part Email
 *   start, onPart                          the part to open first, and what is told when another one opens (the address)
 *   calls, ai, alert, tenants, amazon      the panel's own readers: each draws its card into its host and answers what it read
 */
export function renderCostDesk(main, deps) {
  const parts = COST_PARTS.filter(p => !p.owner || deps.owner), sent = { amazon: null, microsoft: null };
  main.innerHTML = `<header class="adm-sec-head"><h2 class="adm-sec-title">Cost and usage</h2></header>
    <div data-cost-desk>
      <div class="cu-tiles" role="tablist" aria-label="Cost and usage">${parts.map(tileHtml).join('')}</div>
      ${parts.map(partHtml).join('')}
    </div>`;
  const desk = main.querySelector('[data-cost-desk]'), tileOf = key => desk.querySelector(`[data-cu-part="${key}"]`);
  const show = key => {
    for (const p of parts) {
      const on = p.key === key, t = tileOf(p.key);
      t.setAttribute('aria-selected', String(on)); t.classList.toggle('is-on', on);
      desk.querySelector(`[data-cu-panel="${p.key}"]`).hidden = !on;
    }
  };
  const open = key => { show(key); deps.onPart?.(key); };
  const figure = (key, data) => {
    const t = tileOf(key), f = costFigure(key, data);
    if (!t) return;
    t.querySelector('.cu-tile-v').textContent = f ? f.value : '?';
    t.querySelector('.cu-tile-s').textContent = f ? f.sub : 'could not be read just now';
    t.classList.toggle('is-warn', !!f?.warn);
  };
  show(parts.some(p => p.key === deps.start) ? deps.start : 'profit');
  desk.addEventListener('click', e => { const t = e.target.closest?.('[data-cu-part]'); if (t) open(t.dataset.cuPart); });
  // the arrow keys go along the figures, as along any row of tabs
  desk.addEventListener('keydown', e => {
    const t = e.target.closest?.('[data-cu-part]'), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!t || !step) return;
    e.preventDefault();
    const next = parts[(parts.findIndex(p => p.key === t.dataset.cuPart) + step + parts.length) % parts.length].key;
    open(next); tileOf(next).focus();
  });
  const read = async (key, ask) => { let d = null; try { d = await ask(); } catch { /* its card says what went wrong */ } figure(key, d); };
  const email = async () => {
    const [tenants] = await Promise.all([deps.tenants(), deps.amazon(a => { sent.amazon = a?.sent24 ?? null; figure('email', sent); })]), list = tenants?.tenants;
    sent.microsoft = Array.isArray(list) && list.every(x => x.last24 != null) ? list.reduce((a, x) => a + Number(x.last24), 0) : null;
    return sent;
  };
  const cards = createAzureCostCard({
    host: desk, apiFetch: deps.apiFetch, statCard: deps.statCard, friendlyError: deps.friendlyError, clock: deps.clock, canSet: deps.canSet, lane: deps.lane, urls: deps.urls,
    onRead: (what, d) => { if (what !== 'bill') return figure(what, d); for (const key of ['azure', 'forecast']) figure(key, d?.ok === false ? null : d); }
  });
  return Promise.all([cards.load(), read('alert', deps.alert), read('calls', deps.calls), read('ai', deps.ai), ...(deps.owner ? [read('email', email)] : [])]);
}
