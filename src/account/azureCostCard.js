// src/account/azureCostCard.js
//
// WHAT THE PLATFORM COSTS AND BRINGS: FIVE CARDS OF THE SECTION COST AND USAGE (2026-12-31, PO-0281; costDesk.js). Cameron: "I DONT WANT TO HAVE TO ASK YOU, I WANT TO SEE IT
// IN MY PLATFORM FRONT END FROM MY ADMIN PANE"; "WHY IS THERE NO FORECAST THERE"; "STOP FUCKING WEAVING CURRENT COST INTO
// FORECAST COST". Until that day the card showed one sum and Azure's own names of its resource groups.
//
// FIVE CARDS:
//   Profit and loss       one table: his accounts as they are now, then nobody to a million paying customers, in three cases,
//                         the worst, the normal and the best; their results first, then every line of income and cost of the
//                         case he picks. It reads itself again while it is on screen ("IT NEEDS TO BE A LIVE FORCAST SO I CAN SEE
//                         THIS IN REAL TIME AND NEVER HAVE TO ASK FOR IT AGAIN").
//   Current               what Azure has counted since the first of the month, before tax: the sum, each part with what it is
//                         for, each day, and what Azure gave for nothing. No figure of the platform's own stands in it.
//   Forecast              what the platform works out and nobody has used or billed yet: this month whole and the next one
//                         whole, with tax and the day each bill comes, each part with its price a day and where that is from.
//   Background programs   what the server does by itself: whose work each is, how often, what it cost, its forecast, and the
//                         owner's switch. Turning one off says first what stops.
//   Free accounts         what all of them together cost the platform this month, against the one amount he sets.
// Current and Forecast never mix, in no sentence and in no table.
//
// The server counts and calculates (auth/profitLoss.js, auth/azureCostParts.js, auth/timedJobs.js, auth/freePlan.js); this file
// only draws: the website's code is public, so no price and no measure of the platform stands in it. The profit and loss is
// read once a minute while its tab is in view, and at once when the person comes back to it; the other cards are read when the
// section opens, on Refresh, and after a press.
//
//   profitHtml, currentHtml, forecastHtml, programsHtml, freeHtml   data in, HTML out (tested flat)
//   createAzureCostCard({ host, ... })                              the five on the page: load(refresh), and every press inside them

import { esc, money } from '../ui/words.js';
import { recordListHtml } from './recordList.js';
import { listHost, keepSideways, keepKeyboard, showAsked } from './listControls.js';
import { iconBtn, leadBtn, armed, busy } from './cards.js';

/* ---------- words ---------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const count = n => (Number(n) || 0).toLocaleString('en-US');
export const monthWord = m => MONTHS[Number(String(m || '').slice(5, 7)) - 1] || '';
/** "December 31" from "2026-12-31": a day of Azure's bill, the same day wherever it is read. */
export const dayWord = d => (/^\d{4}-\d{2}-\d{2}/.test(String(d || '')) ? `${monthWord(d)} ${Number(String(d).slice(8, 10))}` : '');
/** A moment in the reader's own time: "December 31, 8:43 AM". */
const momentWord = iso => { const t = new Date(iso); return Number.isNaN(t.getTime()) ? '' : `${MONTHS[t.getMonth()]} ${t.getDate()}, ${t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`; };
const signed = n => (Math.abs(n) < 0.005 ? money(0) : `${n > 0 ? '+' : ''}${money(n)}`);
const small = n => (n > 0 && n < 0.01 ? 'under $0.01' : money(n));
/** A price a day keeps three decimals, so that times the days it comes to the month beside it. */
const aDay = n => `$${(Number(n) || 0).toFixed(3)}`;
const spanWord = s => (s < 1 ? 'under a second' : s < 1.5 ? '1 second' : s < 90 ? `${count(Math.round(s))} seconds` : s < 5400 ? `${count(Math.round(s / 60))} minutes` : `${(s / 3600).toFixed(1)} hours`);
/** Amounts in cents that still add up to their sum: the cent that rounding leaves over goes to the part that lost the most. */
export function centsThatAddUp(values, sum) {
  const out = values.map(v => Math.floor(Math.round(v * 1e6) / 1e4)), left = Math.round(sum * 100) - out.reduce((a, b) => a + b, 0);
  values.map((v, i) => [Math.round(v * 1e6) / 1e4 - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, left)).forEach(([, i]) => { out[i] += 1; });
  return out.map(c => c / 100);
}
const NUM = 'adm-num', line = html => ({ kind: 'what', html: `<p class="adm-cost-what">${html}</p>` });

/* ---------- Profit and loss ---------- */

const amount = (v, cents) => `${v < 0 ? '-' : ''}${Math.abs(v).toLocaleString('en-US', cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
/** What each case means, in one breath. */
const CASE_WORDS = {
  worst: d => `Every plan is used up to its last API call, gigabyte and page, each at the most it can cost${d.grace > 1 ? `, with the ${Math.round((d.grace - 1) * 100)} percent a plan still gives on top` : ''}. Every person is at work in the Studio 8 hours a day, 22 days a month. Every card is from abroad, and 3 of 200 payments are disputed and lost. What nobody pays for stands at its limit.`,
  normal: d => `Every customer uses what the busiest paying customer used in ${monthWord(d.normal?.month) || 'the last whole month'}, each thing by itself.`,
  best: () => 'Nobody uses anything: what stands there by itself, and what each customer costs without a click.'
};
/** d: the server's table in three cases (auth/profitLoss.js). The three results stand first, then the lines of the case that was picked. Its first column stays in view while the sizes scroll. */
export function profitHtml(d, { ui = {}, lane = 'live' } = {}) {
  const cols = d.columns, s = d.settings, shown = d.cases.find(c => c.key === ui.case) || d.cases[0], field = (id, label, value, max, hint) => `<label class="adm-ca-field" for="${id}"><span class="adm-ca-flabel">${esc(label)}</span><input class="adm-input adm-pl-in" id="${id}" data-cost-size type="number" min="0" max="${max}" step="any" inputmode="decimal" value="${esc(String(value ?? ''))}" placeholder="${esc(hint)}" ${ui.busy ? 'disabled' : ''}></label>`;
  const line = (r, name = r.name) => `<tr class="is-${esc(r.kind)}"><th scope="row">${esc(name)}</th>${r.values.map((v, i) => `<td${r.kind === 'result' ? ` class="${v < 0 ? 'is-minus' : 'is-plus'}"` : ''}>${esc(amount(v, cols[i].cents))}</td>`).join('')}</tr>`;
  const result = c => c.rows.find(r => r.kind === 'result'), even = c => `<strong>${c.even === null ? 'never' : count(c.even)}</strong> in the ${esc(c.name.toLowerCase())}`, [first, second, third] = d.cases;
  return `<p class="adm-note">A forecast in US dollars, for a month of 31 days. The first column is ${lane === 'dev' ? 'the test accounts of Dev' : 'your accounts as they are now'}, the others are sizes. Cents are left out from 10,000 customers up.</p>
    <p class="adm-note">In the black from so many paying customers on: ${even(first)}, ${even(second)}, ${even(third)}.</p>
    <div class="acct-seg adm-pl-cases" role="group" aria-label="The case whose lines stand in the table">${d.cases.map(c => `<button type="button" class="btn" data-cost-action="case" data-key="${esc(c.key)}" aria-pressed="${c === shown}">${esc(c.name)}</button>`).join('')}</div>
    <p class="adm-note"><strong>${esc(shown.name)}:</strong> ${esc(CASE_WORDS[shown.key]?.(d) || '')}</p>
    <div class="adm-table-scroll"><table class="adm-table adm-pl">
      <thead><tr><th scope="col">Paying customers</th>${cols.map(c => `<th scope="col">${c.key === 'now' ? `Now: ${count(c.paying)}` : count(c.paying)}</th>`).join('')}</tr></thead>
      <tbody>${d.cases.map(c => line(result(c), `${c.name}, profit or loss`)).join('')}
      <tr class="is-case"><th scope="row">${esc(shown.name)}, line by line</th>${cols.map(() => '<td></td>').join('')}</tr>
      ${shown.rows.map(r => line(r)).join('')}</tbody>
    </table></div>
    ${ui.canSet ? `<div class="adm-pl-set">${field('admPlPartner', `${d.plans.partner.name}, of 100 paying`, s.partner, 100, '0')}${field('admPlSuper', `${d.plans.super.name}, of 100 paying`, s.super, 100, '0')}${field('admPlYear', 'Pay by the year, of 100', s.yearly, 100, '0')}</div>` : ''}
    <p class="adm-note" role="status">${ui.busy ? 'Working it out…' : `Read at ${esc(momentWord(d.at))}${d.billAt ? `, Azure's bill read at ${esc(momentWord(d.billAt))}` : ''}. The table reads itself again every minute while you look at it.`}${d.complete === false ? ' Stripe did not give all subscriptions, so the first column may be too low.' : ''}</p>
    ${ui.said?.key === 'profit' ? `<p class="acct-error" role="status">${esc(ui.said.text)}</p>` : ''}
    <p class="adm-note">Not in it: AI calls on your own key, staff and support. Nothing limits these yet, so they are not in it either: what the visitors of a shop ask of the server, very many requests sent on purpose, and a rush of visitors to a website without a domain of its own.</p>`;
}

/* ---------- Current ---------- */

const TONES = [['fixed', 'Fixed prices'], ['server', 'Platform server, running time'], ['storage', 'Platform server, storage requests'], ['studio', 'Studio and FNM'], ['other', 'Everything else']];
/** Up to when Azure has counted: its days are UTC and its newest one is only partly in. */
const countedTo = d => (d.through ? new Date(Date.UTC(Number(d.month.slice(0, 4)), Number(d.month.slice(5, 7)) - 1, d.through, d.whole >= d.through ? 24 : d.hoursOfLast)).toISOString() : '');

/** Each day of the month as a column, fixed prices at the foot and what moves with use above them. */
function daysHtml(d) {
  const by = Array.from({ length: d.through }, (_, i) => Object.fromEntries(TONES.map(([tone]) => [tone, d.parts.filter(p => p.tone === tone).reduce((a, p) => a + (p.days[i] || 0), 0)])));
  const sums = by.map(t => Object.values(t).reduce((a, b) => a + b, 0)), most = Math.max(...sums, 0);
  if (!(most > 0)) return '';
  const step = [0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000].find(s => most / s <= 4) || most, top = Math.ceil(most / step) * step;
  const used = TONES.filter(([tone]) => by.some(t => t[tone] >= 0.005)), at = v => `${(v / top * 100).toFixed(2)}%`;
  const lines = Array.from({ length: Math.round(top / step) }, (_, i) => (i + 1) * step);
  return `<figure class="adm-cost-days">
      <figcaption class="adm-cost-sub">Each day of ${esc(monthWord(d.month))}</figcaption>
      <div class="adm-cost-plot">
        ${lines.map(v => `<span class="adm-cost-line" style="bottom:${at(v)}"><i>${esc(step < 1 ? money(v) : `$${count(v)}`)}</i></span>`).join('')}
        <ol class="adm-cost-cols" style="--days:${Number(d.daysInMonth) || 31}">${by.map((t, i) => {
    const partly = i + 1 > d.whole, tip = `${monthWord(d.month)} ${i + 1}${partly ? `, ${d.hoursOfLast} hours counted so far` : ''}: ${money(sums[i])}. ${used.filter(([tone]) => t[tone] >= 0.005).map(([tone, name]) => `${name} ${money(t[tone])}`).join('; ')}.`;
    return `<li class="adm-cost-day${partly ? ' is-partly' : ''}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${used.map(([tone]) => (t[tone] >= 0.005 ? `<span data-tone="${tone}" style="height:${at(t[tone])}"></span>` : '')).join('')}<b>${(i + 1) % 5 === 0 || i === 0 ? i + 1 : ''}</b></li>`;
  }).join('')}</ol>
      </div>
      <ul class="adm-cost-key">${used.map(([tone, name]) => `<li><span data-tone="${tone}"></span>${esc(name)}</li>`).join('')}</ul>
    </figure>`;
}
/** What Azure gives for nothing each month, and the day it was gone. */
function freeAmountsHtml(d) {
  if (!Array.isArray(d.free)) return '<p class="adm-note">Azure did not say how much of its free amounts is used. Refresh asks again.</p>';
  return `<div class="adm-cost-gifts"><h4 class="adm-cost-sub">What Azure gives for nothing each month</h4>${d.free.map(f => {
    const part = f.free ? Math.min(100, f.used / f.free * 100) : f.over ? 100 : 0, gone = f.over ? ` It was used up on ${dayWord(f.over)}.` : '';
    return `<div class="adm-cost-gift"><p><strong>${esc(f.name)}</strong> ${f.free ? `${count(f.free)} ${esc(f.unit)} are free, ${count(f.used)} are used.` : f.over ? 'Azure counts only what is past the free part.' : 'Still inside the free part.'}${esc(gone)}</p>
        <span class="adm-cost-bar${f.over ? ' is-over' : ''}" role="img" aria-label="${esc(f.free ? `${Math.round(f.used / f.free * 100)} percent used` : f.over ? 'used up' : 'not used up')}"><i style="width:${part.toFixed(1)}%"></i></span></div>`;
  }).join('')}</div>`;
}

export function currentHtml(d, { view = '', statCard }) {
  const month = monthWord(d.month), last = monthWord(d.lastMonth.month), cents = centsThatAddUp(d.parts.map(p => p.total), d.total);
  const all = Math.round(d.total * 100), fixed = Math.round(d.fixed * 100), rows = d.parts.map((p, i) => ({ ...p, shown: cents[i] }));
  const list = () => recordListHtml({
    name: 'admin-cost-current', noun: 'parts of the bill', view, cls: 'adm-cost-list',
    columns: [
      { head: 'Part', card: false, cell: p => `<span class="ev-label-main">${esc(p.name)}</span>${p.isNew ? ' <span class="acct-tag is-pending">new</span>' : ''}` },
      { head: 'Price', cell: p => (p.sum ? '' : p.kind === 'fixed' ? 'Fixed' : 'Moves with use') },
      { head: 'Used so far', headCls: NUM, cls: NUM, cell: p => esc(money(p.shown)) },
      { head: `Against ${last}, same days`, headCls: NUM, cls: NUM, cell: p => esc(signed(p.change)) }
    ],
    groups: [{ key: 'parts', rows: rows.length ? [...rows, { sum: true, name: 'All of it', shown: d.total, change: d.lastMonth.soFar - d.lastMonth.sameDays }] : [], empty: `Azure has counted nothing for ${month} yet.` }],
    title: p => esc(p.name), under: p => (p.what ? [line(esc(p.what))] : []), rowCls: p => (p.sum ? 'is-sum' : '')
  });
  return `<p class="adm-note">What Azure has counted${d.through ? ` from ${esc(month)} 1 to ${esc(momentWord(countedTo(d)))}, your time` : ` for ${esc(month)}`}. Azure adds these up some hours late. Before tax, as on Azure's own pages.</p>
    <div class="adm-stat-grid">
      ${statCard(money(d.total), `Used so far in ${month}`, d.budgetUsd ? `${Math.round(d.total / d.budgetUsd * 100)} percent of your $${count(d.budgetUsd)} budget` : '')}
      ${statCard(money(fixed / 100), 'Of it, fixed prices', 'the same with nobody on the platform')}
      ${statCard(money((all - fixed) / 100), 'Of it, moves with use', 'grows with what is done')}
      ${statCard(money(d.lastMonth.total), `${last}, whole month`, 'before tax')}
    </div>
    ${daysHtml(d)}
    ${view ? list() : listHost('admin-cost-current', list)}
    ${freeAmountsHtml(d)}`;
}

/* ---------- Forecast ---------- */

/** Where a part's price a day is from, so the month beside it can be worked out again by hand. */
function basisWords(p) {
  const how = p.basis === 'fixed' ? 'A fixed price.' : p.basis === 'worked-out' ? `${p.why} The price a day was worked out for that change; Azure's own count replaces it from ${dayWord(p.countedFrom)} on.`
    : p.from ? `The average of ${p.from === p.to ? dayWord(p.from) : `${dayWord(p.from)} to ${dayWord(p.to)}`}.` : 'Nothing counted yet.';
  return `${how}${p.free ? ` Azure gives ${money(p.free)} of it for nothing each month; that is taken off.` : ''}`;
}
export function forecastHtml(d, { view = '', statCard }) {
  const f = d.forecast, [a, b] = f.months, now = monthWord(a.month), next = monthWord(b.month), percent = `${Math.round(f.taxPercent * 10) / 10} percent`;
  const list = () => recordListHtml({
    name: 'admin-cost-forecast', noun: 'parts of the forecast', view, cls: 'adm-cost-list',
    columns: [
      { head: 'Part', card: false, cell: p => `<span class="ev-label-main">${esc(p.name)}</span>` },
      { head: 'A day', headCls: NUM, cls: NUM, cell: p => (p.sum ? '' : esc(aDay(p.aDay))) },
      { head: `${now}, whole month`, headCls: NUM, cls: NUM, cell: p => esc(money(p.months[0])) },
      { head: `${next}, whole month`, headCls: NUM, cls: NUM, cell: p => esc(money(p.months[1])) }
    ],
    groups: [{ key: 'parts', rows: f.parts.length ? [...f.parts, { sum: 'before', name: 'Before tax', months: [a.usd, b.usd] }, { sum: 'tax', name: `Tax, ${percent}`, months: [a.tax, b.tax] }, { sum: 'bill', name: 'The bill', months: [a.bill, b.bill] }] : [], empty: 'There is nothing to work a forecast out from yet.' }],
    title: p => esc(p.name), under: p => (p.sum ? [] : [line(esc(basisWords(p)))]), rowCls: p => (p.sum ? `is-sum is-${p.sum}` : '')
  });
  return `<p class="adm-note">Worked out by the platform. As it stands here, nothing of it has been used or billed. With tax of ${esc(percent)}, the rate on your Azure invoices for August to November 2026.</p>
    <div class="adm-stat-grid">
      ${statCard(money(a.bill), `${now}, the whole bill`, `with tax, comes around ${dayWord(a.billOn)}`)}
      ${statCard(money(b.bill), `${next}, the whole bill`, `with tax, comes around ${dayWord(b.billOn)}`)}
    </div>
    ${view ? list() : listHost('admin-cost-forecast', list)}
    <p class="adm-note">A whole month is the price a day times its days, less what Azure gives for nothing. For ${esc(now)}, the days Azure has already counted stand as they were counted.</p>`;
}

/* ---------- Background programs ---------- */

const everyWord = minutes => ({ 60: 'every hour', 360: 'every 6 hours', 1440: 'once a day' })[minutes] || `every ${minutes} minutes`;
function runsWord(p, clock) {
  if (p.every) return everyWord(p.every);
  const at = (p.at || []).map(t => clock(t));
  return !at.length ? '' : at.length === 1 ? `every day at ${at[0]}` : at.length > 4 ? `from ${at[0]}, up to ${at.length} tries` : `${at.length} times a day`;
}
/** ui: { canSet, busy, asking, said: { key, text, bad } } ; clock: "03:10" UTC to the reader's time. */
export function programsHtml(j, { view = '', ui = {}, clock = t => `${t} UTC`, lane = 'live' }) {
  const month = monthWord(j.month), next = monthWord(j.next.month), by = side => j.jobs.filter(p => p.side === side).sort((a, b) => (b.expected?.usd || 0) - (a.expected?.usd || 0) || a.name.localeCompare(b.name));
  const pace = p => {
    const own = runsWord(p, clock);
    if (!p.paces.length || !ui.canSet) return esc(p.pace && !p.off ? `at most ${everyWord(p.pace)}` : own);
    return `<select class="adm-select adm-cost-pace" data-cost-pace="${esc(p.key)}" aria-label="How often: ${esc(p.name)}" ${p.off || ui.busy ? 'disabled' : ''}><option value="0" ${p.pace ? '' : 'selected'}>${esc(own)}</option>${p.paces.map(m => `<option value="${m}" ${p.pace === m ? 'selected' : ''}>${esc(everyWord(m))}</option>`).join('')}</select>`;
  };
  const toggle = p => {
    const working = ui.busy === p.key, word = working ? 'Saving…' : p.off ? 'Off' : 'On';
    if (!ui.canSet) return `<span class="act-row"><span class="acct-tag ${p.off ? 'is-bad' : 'is-verified'}">${word}</span></span>`;
    return `<span class="act-row"><button class="btn ev-switch" type="button" role="switch" aria-checked="${!p.off}" aria-label="${esc(p.name)}" data-cost-action="program" data-key="${esc(p.key)}" data-tip="${esc(p.off ? 'Turn it on. It starts at its next time.' : 'Turn it off. It says first what stops.')}" ${ui.busy ? 'disabled' : ''} ${working ? 'aria-busy="true"' : ''}><span class="ev-switch-track" aria-hidden="true"><span class="ev-switch-thumb"></span></span><span class="ev-switch-text">${word}</span></button></span>`;
  };
  const under = p => [
    line(esc(p.what)),
    { kind: 'failed', html: p.failed ? `<p class="acct-error">${count(p.failed)} of its runs in ${esc(month)} did not work.${p.last?.error ? ` The last one, ${esc(momentWord(p.last.at))}: ${esc(p.last.error)}` : ''}</p>` : '' },
    { kind: 'off', html: ui.asking === p.key ? `<p class="ev-note is-asking"><strong>If you turn it off:</strong> ${esc(p.whenOff)}</p><div class="act-row">${leadBtn({ cost: 'program-off' }, 'power', 'Turn it off', `data-key="${esc(p.key)}"`, 'is-danger')}<button class="btn btn-sm" type="button" data-cost-action="program-keep">Keep it on</button></div>` : p.off ? `<p class="ev-note"><strong>It is off.</strong> ${esc(p.whenOff)}</p>` : '' },
    { kind: 'said', html: ui.said?.key === p.key ? `<p class="${ui.said.bad ? 'acct-error' : 'ev-note'}" role="status">${esc(ui.said.text)}</p>` : '' }
  ];
  const list = () => recordListHtml({
    name: 'admin-cost-programs', noun: 'background programs', view, cls: 'adm-cost-list',
    columns: [
      { head: 'Program', card: false, cell: p => `<span class="ev-label-main">${esc(p.name)}</span>` },
      { head: 'Runs', cell: pace },
      { head: `${month} so far`, cell: p => esc(p.starts ? `${count(p.starts)} ${p.starts === 1 ? 'run' : 'runs'}, ${spanWord(p.seconds)}` : 'not run yet') },
      { head: 'Cost so far', headCls: NUM, cls: NUM, cell: p => esc(small(p.usd)) },
      { head: `${next}, forecast`, headCls: NUM, cls: NUM, cell: p => esc(p.expected ? small(p.expected.usd) : 'not known yet') }
    ],
    groups: [{ key: 'customers', heading: 'Work for customers\' environments', rows: by('customers') }, { key: 'platform', heading: 'Work for the platform itself', rows: by('platform') }].filter(g => g.rows.length),
    title: p => esc(p.name), actions: toggle, under
  });
  const side = lane === 'dev' ? ['Dev', 'Live'] : ['Live', 'Dev'];
  return `<p class="adm-note">What the server does by itself, with nobody pressing anything. The cost is inside "Platform server" of the Azure bill; here it is each program's running time at Azure's price. ${j.countedFrom ? `Runs are counted since ${esc(momentWord(j.countedFrom))}.` : ''} These are the programs of ${side[0]}; ${side[1]} runs its own, seen and set there.</p>
    ${view ? list() : listHost('admin-cost-programs', list)}
    <p class="adm-note">Two timers start all of them, ${count(j.strikesADay)} times a day over the three copies of the server. By themselves the timers come to ${esc(money(j.timers.usd))} in ${esc(next)} (forecast). Programs that start together share the server's time, so the list comes to more than the bill does.</p>`;
}

/* ---------- Free accounts ---------- */

export function freeHtml(f, { ui = {} } = {}) {
  const used = money(f.usedCents / 100), most = money(f.ceilingCents / 100), part = f.ceilingCents > 0 ? Math.min(100, f.usedCents / f.ceilingCents * 100) : 100;
  const share = Math.floor(f.incomeCents * f.percent / 100), of = [['Scanned pages and AI calls', `${count(f.pages)} ${Number(f.pages) === 1 ? 'page' : 'pages'}, ${count(f.calls)} ${Number(f.calls) === 1 ? 'call' : 'calls'}`, f.pagesAndAiCents], ['API calls', count(f.apiCalls), f.apiCents], ['Stored data', `${Number(f.storedGb || 0).toFixed(2)} GB`, f.storedCents], ['Website traffic', `${Number(f.trafficGb || 0).toFixed(2)} GB`, f.trafficCents]];
  return `<p class="adm-note">Free accounts pay nothing. In ${esc(monthWord(f.month))} all of them together have cost you <strong>${esc(used)}</strong> of the <strong>${esc(most)}</strong> they may cost.</p>
    <span class="adm-cost-bar${f.full ? ' is-over' : ''}" role="img" aria-label="${Math.round(part)} percent of the amount used"><i style="width:${part.toFixed(1)}%"></i></span>
    <div class="adm-table-scroll"><table class="adm-table"><thead><tr><th>Under their accounts</th><th class="adm-num">Used</th><th class="adm-num">Cost</th></tr></thead><tbody>${of.map(([name, much, cents]) => `<tr><td>${esc(name)}</td><td class="adm-num">${esc(much)}</td><td class="adm-num">${esc(small((Number(cents) || 0) / 100))}</td></tr>`).join('')}</tbody></table></div>
    <p class="adm-note"><strong>The limit:</strong> ${esc(money(f.floorCents / 100))} a month, or ${esc(String(f.percent))} percent of the month's income once that is more. Your income is ${esc(money(f.incomeCents / 100))} a month, ${esc(String(f.percent))} percent of it is ${esc(money(share / 100))}, so the limit is ${esc(most)}.</p>
    <p class="adm-note">${f.full ? `The limit is reached. All of this has stopped for Free accounts until ${esc(f.startsAgain)}.` : `At the limit all of this stops for Free accounts until ${esc(f.startsAgain)}.`} They can still sign in and subscribe, and paid plans notice nothing. The Studio and FNM open without an account, so they are not in it.${f.countedAt ? ` API calls and stored data are added up every hour, last ${esc(momentWord(f.countedAt))}.` : ' API calls and stored data are added up every hour; the first time is still to come.'}</p>
    ${f.resetAt ? `<p class="adm-note">You reset it on ${esc(momentWord(f.resetAt))}. Since then they have cost ${esc(used)}, in the whole month ${esc(money((Number(f.monthCents) || 0) / 100))}.</p>` : ''}
    ${ui.canSet ? `<div class="adm-actions-row adm-cost-amount"><label class="adm-ca-field" for="admFreeAmount"><span class="adm-ca-flabel">At least, a month</span><span class="adm-ca-amt"><span class="adm-ca-amt-sign">$</span><input class="adm-input adm-ca-amtin" id="admFreeAmount" type="number" min="0" step="1" inputmode="decimal" value="${esc(String(f.floorCents / 100))}"></span></label><label class="adm-ca-field" for="admFreePercent"><span class="adm-ca-flabel">Percent of the income</span><input class="adm-input adm-ca-amtin" id="admFreePercent" type="number" min="0" max="100" step="1" inputmode="decimal" value="${esc(String(f.percent))}"></label>${leadBtn({ cost: 'free-save' }, 'check', 'Save')}${leadBtn({ cost: 'free-reset' }, 'undo', f.full ? 'Reset: let them go on' : 'Reset', `data-tip="${esc(`Starts the count again at $0.00. If Free accounts are stopped, they go on at once, and may cost up to ${most} more this month.`)}"`, f.full ? 'btn-primary' : '')}</div>` : ''}
    ${ui.said?.key === 'free' ? `<p class="${ui.said.bad ? 'acct-error' : 'adm-note'}" role="status">${esc(ui.said.text)}</p>` : ''}`;
}

/* ---------- on the page ---------- */

const CARDS = [['profit', 'Profit and loss, live'], ['current', 'Azure bill, current'], ['forecast', 'Azure bill, forecast'], ['programs', 'Background programs'], ['free', 'Free accounts']];
/**
 * host: holds one element [data-cost-place="<card>"] for each card; apiFetch(url, options); urls: { profit, parts, jobs, free };
 * canSet: the platform owner; clock(hh:mm UTC); onRead('profit' | 'bill' | 'programs' | 'free', answer or null): told after each reading.
 */
const AGAIN_MS = 60 * 1000;
export function createAzureCostCard({ host, apiFetch, urls, statCard, friendlyError, clock, canSet = false, lane = 'live', onRead = () => {} }) {
  const ui = { canSet, busy: '', asking: '', said: null }, got = {};
  for (const [key, title] of CARDS) host.querySelector(`[data-cost-place="${key}"]`).innerHTML = `<section class="adm-card adm-cost" data-cost-card="${key}"><div class="adm-cost-head"><h3 class="adm-card-h">${esc(title)}</h3>${key === 'current' ? iconBtn({ cost: 'refresh' }, 'refresh', 'Read Azure again') : ''}</div><div data-cost-body="${key}"><p class="acct-loading">Reading…</p></div></section>`;
  const body = key => host.querySelector(`[data-cost-body="${key}"]`);
  const paint = (key, html) => { const b = body(key); if (b) keepSideways(b, () => keepKeyboard(b, () => { b.innerHTML = html; })); };
  const refused = (key, ex, word) => paint(key, `<p class="adm-note">${esc(friendlyError(ex, word))}</p>`);
  const draw = {
    profit() { paint('profit', profitHtml(got.profit, { ui, lane })); },
    bill() {
      const d = got.bill;
      if (d.ok === false) { for (const key of ['current', 'forecast']) paint(key, `<p class="adm-note">${esc(d.message || d.lastQueryError?.message || 'Azure has not said what it costs yet.')}</p>`); return; }
      const late = d.lastQueryError ? `<p class="acct-error" role="status">${esc(d.lastQueryError.message || 'Azure did not answer the last question.')}${d.lastQueryError.providerStatus ? ` Azure's answer was ${esc(String(d.lastQueryError.providerStatus))}.` : ''}${d.lastQueryError.retryAfterAt ? ` It can be asked again at ${esc(momentWord(d.lastQueryError.retryAfterAt))}.` : ''}</p>` : '';
      paint('current', `${late}${currentHtml(d, { statCard })}<p class="adm-note">Read from Azure ${esc(momentWord(d.asOf))}, your time.</p>`);
      paint('forecast', d.forecast ? forecastHtml(d, { statCard }) : '<p class="adm-note">The forecast comes with the next reading of Azure. Press Read Azure again.</p>');
    },
    programs() { paint('programs', programsHtml(got.programs, { ui, clock, lane })); },
    free() { paint('free', freeHtml(got.free, { ui })); }
  };
  const read = async (what, url, cards, word) => {
    try { got[what] = await apiFetch(url); draw[what](); onRead(what, got[what]); }
    catch (ex) { for (const key of cards) refused(key, ex, word); onRead(what, null); }
  };
  const load = refresh => Promise.all([
    read('profit', urls.profit, ['profit'], 'The profit and loss could not be read.'),
    read('bill', refresh ? `${urls.parts}?refresh=1` : urls.parts, ['current', 'forecast'], 'What Azure costs could not be read.'),
    read('programs', urls.jobs, ['programs'], 'The background programs could not be read.'),
    read('free', urls.free, ['free'], 'What Free accounts cost could not be read.')
  ]);
  // the profit and loss again, only while somebody looks at it and nothing is being typed or sent there; a reading that fails
  // leaves the last one standing
  let readAt = Date.now();
  const again = async () => {
    if (!host.isConnected) { clearInterval(timer); document.removeEventListener('visibilitychange', back); return; }
    if (document.visibilityState !== 'visible' || !got.profit || ui.busy || Date.now() - readAt < AGAIN_MS - 1000 || document.activeElement?.matches?.('[data-cost-size]')) return;
    readAt = Date.now();
    try { got.profit = await apiFetch(urls.profit); onRead('profit', got.profit); if (!ui.busy) draw.profit(); } catch { /* the next minute asks again */ }
  };
  const back = () => { again(); }, timer = setInterval(again, AGAIN_MS);
  timer?.unref?.();
  document.addEventListener('visibilitychange', back);
  const program = key => got.programs.jobs.find(p => p.key === key);
  /** One setting sent: the row says so while it is on its way, and afterwards what holds now. */
  async function set(key, body, done) {
    Object.assign(ui, { busy: key, asking: '', said: null }); draw.programs();
    try { got.programs = await apiFetch(urls.jobs, { method: 'POST', body: JSON.stringify({ key, ...body }) }); onRead('programs', got.programs); ui.said = { key, text: done }; }
    catch (ex) { ui.said = { key, bad: true, text: friendlyError(ex, 'That was not saved. The program runs as before.') }; }
    ui.busy = ''; draw.programs();
  }
  host.addEventListener('click', async e => {
    const btn = e.target.closest?.('[data-cost-action]');
    if (!btn || btn.disabled) return;
    const what = btn.dataset.costAction, key = btn.dataset.key || '';
    if (what === 'case') { ui.case = key; draw.profit(); host.querySelector(`[data-cost-action="case"][data-key="${key}"]`)?.focus?.({ preventScroll: true }); return; }
    if (what === 'refresh') { const done = busy(btn, 'Reading Azure…'); await load(true); done(); return; }
    if (what === 'program') {
      if (program(key).off) { set(key, { off: false, pace: program(key).pace }, 'It is on. It starts at its next time.'); return; }
      Object.assign(ui, { asking: ui.asking === key ? '' : key, said: null }); draw.programs(); showAsked(host); return;
    }
    if (what === 'program-keep') { ui.asking = ''; draw.programs(); return; }
    if (what === 'program-off') { set(key, { off: true, pace: program(key).pace }, 'It is off since now.'); return; }
    if (what === 'free-reset') {
      if (!armed(btn, got.free.full ? 'Let all Free accounts go on?' : 'Start the count again at $0.00?', { keep: 'Not now' })) return;
      const done = busy(btn, 'Resetting…');
      try {
        got.free = await apiFetch(urls.free, { method: 'POST', body: JSON.stringify({ reset: true }) }); onRead('free', got.free);
        const { back = 0, left = 0 } = got.free.sites || {};
        ui.said = { key: 'free', text: `Reset. Free accounts go on, up to ${money(got.free.ceilingCents / 100)} more this month.${left ? ' Their paused websites are all back within the hour.' : back ? ` ${count(back)} paused ${back === 1 ? 'website is' : 'websites are'} back.` : ''}` };
      } catch (ex) { ui.said = { key: 'free', bad: true, text: friendlyError(ex, 'It was not reset. Everything stands as before.') }; }
      done(); draw.free(); return;
    }
    if (what === 'free-save') {
      const text = String(host.querySelector('#admFreeAmount')?.value ?? '').trim(), dollars = Number(text), part = String(host.querySelector('#admFreePercent')?.value ?? '').trim();
      if (!text || !Number.isFinite(dollars) || dollars < 0) { ui.said = { key: 'free', bad: true, text: 'Give an amount in dollars, 0 or more.' }; draw.free(); return; }
      if (!part || !(Number(part) >= 0 && Number(part) <= 100)) { ui.said = { key: 'free', bad: true, text: 'Give the percentage as a number from 0 to 100.' }; draw.free(); return; }
      const done = busy(btn, 'Saving…');
      try { got.free = await apiFetch(urls.free, { method: 'POST', body: JSON.stringify({ ceilingUsd: dollars, percent: Number(part) }) }); onRead('free', got.free); ui.said = { key: 'free', text: `Saved. The limit is ${money(got.free.ceilingCents / 100)} a month now.` }; }
      catch (ex) { ui.said = { key: 'free', bad: true, text: friendlyError(ex, 'The amount was not saved.') }; }
      done(); draw.free();
    }
  });
  host.addEventListener('change', async e => {
    if (e.target.closest?.('[data-cost-size]')) {
      const v = id => String(host.querySelector(id)?.value ?? '').trim();
      Object.assign(ui, { busy: 'profit', said: null });
      const body = { partner: v('#admPlPartner') || 0, super: v('#admPlSuper') || 0, yearly: v('#admPlYear') || 0 };
      draw.profit();
      try { got.profit = await apiFetch(urls.profit, { method: 'POST', body: JSON.stringify(body) }); onRead('profit', got.profit); readAt = Date.now(); }
      catch (ex) { ui.said = { key: 'profit', bad: true, text: friendlyError(ex, 'That was not saved. The table stands as before.') }; }
      ui.busy = ''; draw.profit(); return;
    }
    const pick = e.target.closest?.('[data-cost-pace]');
    if (!pick) return;
    const pace = Number(pick.value) || 0;
    set(pick.dataset.costPace, { off: false, pace }, pace ? `It runs ${everyWord(pace)} now. It does the same work, later.` : 'It runs at its own times again.');
  });
  return { load };
}
