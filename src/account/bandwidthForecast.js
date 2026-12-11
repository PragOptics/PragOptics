// src/account/bandwidthForecast.js
//
// THE BANDWIDTH FORECAST, DRAWN (2026-12-07). Cameron: "the user should undestand this and have a live cost analysis that
// is predictive against their build to anticipate when their site would stop"; "i always assume the worst, but so should
// you"; and "misleading information could be horrible and unforgiveable, so disclaiming it is also valuable".
//
// The figures are the backend's (PragOpticsBE auth/bandwidthForecast.js forecastOf, carried by GET v1/usage/bandwidth
// and by the tenant view's bandwidth.forecast): this file only words them. The worst case leads (a full visit: every photo
// loaded and every video played), the best case follows (a visit that only opens the first screen), then the date the site
// would pause at this month's pace, the month's visits on this plan and the plan above beside it, and one line saying what
// the figures are not, with the explainer (docs/explain/bandwidth-forecast.md) one press away. The Bandwidth card draws it
// whole; the Environment page's line under "Bandwidth this month" keeps the worst case, the pace and the plan above.
//
// The owner's request (auth/bandwidthReset.js): Free or paid, one a month, which PragOptics approves; no owner resets by
// their own press (Cameron, 2026-12-07). resetHtml words what the month allows and what became of the request; the card's
// handler (bandwidth.js) presses.

import { esc } from '../ui/words.js';
import { leadBtn } from './cards.js';

const MB = 1024 * 1024, GB = 1024 * MB;
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const PLAN_NAMES = { free: 'Free', user: 'User', partner: 'Partner', super: 'Super' };
const planWords = (tier) => `the ${PLAN_NAMES[String(tier || '').toLowerCase()] || String(tier || '')} plan`;

/** Bytes as the card says them: MB under a GB (one decimal under 10 MB), GB with up to two decimals. */
export function sizeWords(bytes) {
  const n = Math.max(0, num(bytes));
  if (n < GB) { const m = n / MB; return `${m < 10 ? Math.round(m * 10) / 10 : Math.round(m)} MB`; }
  return `${Number((n / GB).toFixed(2))} GB`;
}
/** Cents as the card says them: under a dollar in cents (0.84¢), a dollar and up in dollars. */
export function centsWords(c) {
  const v = Math.max(0, num(c));
  return v >= 100 ? `$${(v / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${Number(v.toFixed(2))}¢`;
}
function dayWords(iso) { const t = Date.parse(iso); return Number.isNaN(t) ? '' : new Date(t).toLocaleString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }); }
function firstOfNext(at) { const d = new Date(at); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toLocaleString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }); }
const count = (n) => Math.max(0, Math.floor(num(n))).toLocaleString('en-US');
const line = (html, cls = '') => `<p class="acct-card-note bw-line${cls ? ` ${cls}` : ''}">${html}</p>`;
const EXPLAIN = '<button type="button" class="explain-link" data-explain="bandwidth-forecast">How this forecast works</button>';

/**
 * f: one forecast from the backend (worst, best, pace, next, payg, paused, tier); label: the site's name to head it;
 * compact: the Environment page's line (the worst case, the pace, the plan above, the link). Empty for no forecast.
 */
export function forecastHtml(f, { label = '', compact = false } = {}) {
  if (!f || !f.worst || !f.best) return '';
  const head = label ? `<strong class="bw-fc-site">${esc(label)}:</strong> ` : '';
  const out = [];
  // the Environment page's line (2026-12-11): one sentence, the plan above, the link; the card below keeps every figure
  if (compact && !f.paused) {
    const left = num(f.worst.left);
    const pace = f.pace ? (f.pace.thisMonth ? `, pausing ${esc(dayWords(f.pace.pauseAt))} at this pace` : ', enough for the month at this pace') : '';
    out.push(`${head}<strong>About ${esc(count(f.worst.left))} more full visit${left === 1 ? '' : 's'} this month${pace}.</strong>`);
    if (f.next) out.push(`On ${esc(planWords(f.next.tier))}, about ${esc(count(f.next.worst.perMonth))} a month.`);
    return `<div class="bw-forecast is-compact">${out.map((t) => line(t)).join('')}${line(`Estimates. ${EXPLAIN}`, 'bw-fc-note')}</div>`;
  }
  if (f.paused) {
    const when = f.pace && dayWords(f.pace.pauseAt);
    out.push(`${head}<strong>Paused${when ? ` on ${esc(when)}` : ''}: no visits are served until the month turns or the bandwidth is reset.</strong>`);
  } else {
    out.push(`${head}<strong>At worst, about ${esc(count(f.worst.left))} more full visit${num(f.worst.left) === 1 ? '' : 's'} this month</strong>: a full visit is ${esc(sizeWords(f.worst.visitBytes))}, every photo loaded and every video played.`);
  }
  if (!compact && !f.paused) out.push(`At best, about ${esc(count(f.best.left))} visits that only open the first screen (${esc(sizeWords(f.best.visitBytes))} each).`);
  if (!f.paused && f.pace) out.push(f.pace.thisMonth ? `At this month's pace it pauses on ${esc(dayWords(f.pace.pauseAt))}.` : 'At this month\'s pace it lasts the month.');
  // the month on this plan, and the same site on the plan above: where subscribing (or the next plan) pays
  const month = `Your plan carries about ${esc(count(f.worst.perMonth))} full visits a month`;
  out.push(f.next ? `${month}; ${esc(planWords(f.next.tier))} carries about ${esc(count(f.next.worst.perMonth))}.` : `${month}.`);
  if (!compact && f.payg) out.push(`With pay as you go, each full visit past the allowance costs about ${esc(centsWords(f.payg.worstCents))}.`);
  const note = compact ? `Estimates, not a promise. ${EXPLAIN}` : `Estimates from the site's published files, not a promise: a real visit can download less, or more when photos and videos are opened again, and the figures can be a few hours behind what was served. ${EXPLAIN}`;
  return `<div class="bw-forecast${compact ? ' is-compact' : ''}">${out.map((t) => line(t)).join('')}${line(note, 'bw-fc-note')}</div>`;
}

/**
 * reset: the backend's { kind: "self" | "request", canAct, available, usedAt?, request? }; at: now; busy: a press is out.
 * Empty when there is nothing to say (nothing counted yet on Free).
 */
export function resetHtml(reset, { at = new Date(), busy = false } = {}) {
  if (!reset || typeof reset !== 'object') return '';
  const dis = busy ? ' disabled aria-busy="true"' : '';
  const next = firstOfNext(at);
  if (reset.kind === 'request') {
    const r = reset.request;
    if (r) {
      // the dates are the only words that come from the answer: escaped; the rest is this file's own
      const words = {
        pending: `You asked on ${esc(dayWords(r.at))}. PragOptics has not decided yet; you hear by email.`,
        approved: `PragOptics approved your request on ${esc(dayWords(r.decidedAt || r.at))}: this month counts from then.`,
        declined: `PragOptics did not approve this month's request. You can ask again on ${esc(next)}.`,
        expired: 'This month\'s request closed when the month turned.'
      }[String(r.status || 'pending')] || `You asked on ${esc(dayWords(r.at))}.`;
      return line(words);
    }
    if (!reset.canAct) return reset.available ? line('The account owner can ask PragOptics for a reset once a month.') : '';
    if (!reset.available) return '';
    return `${line('Once a month you can ask PragOptics to reset this month\'s bandwidth. It is reset as soon as PragOptics approves it, and you hear by email either way.')}
      <div class="acct-actions-row">${leadBtn({ acct: 'bw-ask' }, 'send', 'Ask for a reset', dis)}</div>`;
  }
  return '';
}
