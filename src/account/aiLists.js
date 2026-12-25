// src/account/aiLists.js
//
// THE AI CARD'S TWO LISTS (2026-12-25, PO-0044): what each model costs and has spent, and where the AI spend goes, one line per
// assistant with its model, effort, monthly answers and share (2026-09-21, Cameron's ruling). Both are the panel's one list
// (recordList.js). A field carries an id, so what is typed outlives a redraw; environment.js reads the fields when they are saved.
//
// Pure: the service's answer in, HTML out. h: { cap, cents, dollars }, the words the card uses.

import { esc } from '../ui/words.js';
import { recordListHtml } from './recordList.js';
import { sub } from './customerLists.js';

// one List or Cards choice for the two of them (recordList.js viewName)
export const MODELS_LIST = 'ai:models';
export const BUDGET_LIST = 'ai:budget';
const count = n => Number(n || 0).toLocaleString('en-US');
const NUM = { cls: 'ev-label-number adm-num', headCls: 'adm-num' };

/** onOwn: the environment's own connected account answers; h also has perAnswer(model), HTML. */
export function modelsListHtml({ lanes, byLane = {}, defaultLane, onOwn, h }) {
  // on platform credit only the platform's runs and charges show: the own account's share of the model is kept
  // apart by the meter (2026-12-17: 15 own Google calls had shown as runs of the platform's fast model)
  const used = l => { const t = byLane[l.lane] || {}; return onOwn ? t : { calls: Math.max(0, (t.calls || 0) - (t.ownCalls || 0)), spendMicro: Math.max(0, (t.spendMicro || 0) - (t.ownMicro || 0)) }; };
  const byDefault = l => (l.lane === defaultLane ? ' <span class="acct-tag is-primary">default</span>' : '');
  return recordListHtml({
    name: MODELS_LIST, noun: 'models', tableCls: 'ev-ai-list', groups: [{ rows: lanes }], title: l => esc(h.cap(l.lane)), marks: byDefault,
    columns: [
      { head: 'Model', cell: l => `<span class="ev-label-main">${esc(h.cap(l.lane))}</span>${byDefault(l)}${sub(l.model)}`, cardCell: l => esc(l.model) },
      { head: 'Runs', ...NUM, cell: l => esc(count(used(l).calls || 0)) },
      { head: 'Per answer', ...NUM, cell: h.perAnswer },
      { head: 'Spent', ...NUM, cell: l => esc(h.dollars((used(l).spendMicro || 0) / 10000)) }
    ]
  });
}

/** budget: the service's answer (installs, lanes, efforts, own, studio); manage: this person may change the rows; busy: they are being saved. */
export function budgetListHtml({ budget, manage, busy = false, h }) {
  const { own, lanes = [], efforts = [], studio } = budget, installs = budget.installs || [];
  const attrs = (r, field, label) => `id="evBudget-${esc(r.installId)}-${field}" data-budget-field="${field}" aria-label="${esc(`${label}, ${r.name}`)}"${busy ? ' disabled' : ''}`;
  const pick = (r, field, label, value, options) => `<select class="acct-input ev-budget-in" ${attrs(r, field, label)}>${options.map(([v, text]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
  const box = (r, field, label, value, min) => `<input class="acct-input ev-budget-in ev-budget-num" type="number" min="${min}" step="1" value="${esc(String(value ?? ''))}" ${attrs(r, field, label)}>`;
  const price = l => l.priceCents ?? l.exchangeCents, laneText = l => `${h.cap(l.lane)} · ${l.model}${price(l) != null ? ` · ${h.cents(price(l))}` : ''}`;
  // the Studio is the last line: it takes what the assistants leave, and there is nothing of it to save
  const last = studio ? { studio: true } : null, of = (row, building) => r => (r.studio ? building : row(r)), quiet = text => `<span class="adm-muted">${text}</span>`;
  const name = r => (r.studio ? 'The Studio' : r.name), what = r => (r.studio ? 'your own building, the rest of the credit' : r.module);
  const columns = [
    { head: 'Assistant', cell: r => `<span class="ev-label-main ev-lines">${esc(name(r))}</span><span class="ev-label-sub ev-lines">${esc(what(r))}</span>`, cardLabel: r => (r.studio ? 'What it is' : 'Module'), cardCell: r => esc(what(r)), wide: r => !!r.studio },
    { head: 'Model', cell: of(r => (manage ? pick(r, 'lane', 'Model', r.lane, lanes.map(l => [l.lane, laneText(l)])) : `${esc(h.cap(r.lane))}${sub(r.model)}`), quiet('any')), wide: r => manage && !r.studio },
    { head: 'Effort', cell: of(r => (manage ? pick(r, 'effort', 'Effort', r.effort, efforts.map(x => [x, h.cap(x)])) : esc(h.cap(r.effort))), quiet('picked per call')) },
    { head: 'Answers a month', ...NUM, cell: of(r => (manage ? box(r, 'cap_month', 'Answers a month', r.capMonth, 1) : esc(count(r.capMonth))), quiet('no cap')) },
    ...(own ? [] : [{ head: 'Share', ...NUM, cell: of(r => `${manage ? box(r, 'share_cents', 'Share in cents', r.shareCents, 0) : esc(count(r.shareCents))}${quiet(' ¢')}`, `${esc(count(Math.round(studio?.remainderCents || 0)))}${quiet(' ¢')}`) }]),
    { head: 'Buys', ...NUM, cell: of(r => `${esc(count(r.projectedAnswers))}${r.limitedBy === 'share' ? '<span class="ev-label-sub" title="The share at this model’s price, under the answer cap">by share</span>' : ''}`, quiet('—')) },
    { head: 'This month', ...NUM, cell: of(r => `${esc(count(r.answers))}${own ? '' : ` · ${esc(h.dollars(r.spentCents))}`}`, esc(h.dollars(studio?.spentCents))) }
  ];
  return recordListHtml({
    name: BUDGET_LIST, noun: 'assistants', tableCls: 'ev-ai-list ev-budget', columns, title: r => esc(name(r)), rowAttrs: r => (r.studio ? '' : `data-budget-row="${esc(r.installId)}"`),
    groups: installs.length ? [{ rows: [...installs, last].filter(Boolean) }] : [{ rows: [], empty: 'No assistant is installed on this lane yet. Install one from the Studio and its row appears here.' }, ...(last ? [{ rows: [last] }] : [])]
  });
}
