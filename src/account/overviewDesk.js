// src/account/overviewDesk.js
//
// THE OVERVIEW: THE WHOLE PLATFORM ON ONE PAGE (2026-12-31). Cameron: "the cost should be in there, what you have on the cost
// overview"; "you have nothing that loads when i click on cards in overview". Three groups of figures: what the platform costs and
// how much it is used, what waits for him, and the accounts. Every figure is a button that opens the page it was read from; the
// cost figures open their own part of Cost and usage (costDesk.js), and are the same figures as there, never a second count.
//
//   accountFigure(id, answer)              one figure in words; pure, tested flat
//   renderOverviewFigures(host, deps)      the groups; deps: { apiFetch, base, owner, interest, onUsers }
//
// Each figure is read on its own: one that cannot be read says so, and the others stand.

import { esc } from '../ui/words.js';
import { ico } from './cards.js';
import { COST_PARTS, costFigure } from './costDesk.js';

const count = n => (Number(n) || 0).toLocaleString('en-US');
const list = (d, key) => { if (!Array.isArray(d?.[key])) throw new Error(`no ${key}`); return d[key]; };
const of = (n, more, one, many, none) => ({ value: `${count(n)}${more ? '+' : ''}`, sub: n ? (n === 1 ? one : many) : none, warn: n > 0 });

const FIGURES = {
  /** A closed account is no user: the server lists every account ever made, the closed ones too. */
  users(d) {
    const open = list(d, 'users').filter(u => String(u.status || '').toUpperCase() !== 'CLOSED'), paying = open.filter(u => !['', 'none', 'free'].includes(String(u.tier || '').toLowerCase())).length;
    return { value: `${count(open.length)}${d.truncated ? '+' : ''}`, sub: `${count(paying)} paying, ${count(open.length - paying)} Free` };
  },
  tenants(d) { const n = list(d, 'tenants').length; return { value: `${count(n)}${d.truncated ? '+' : ''}`, sub: n === 1 ? 'customer environment' : 'customer environments' }; },
  codes(d) { const n = list(d.available, 'codes').length, m = list(d.claimed, 'codes').length; return { value: `${count(n)}${d.available.truncated ? '+' : ''}`, sub: `free to use, ${count(m)}${d.claimed.truncated ? '+' : ''} claimed` }; },
  interest(n) { return n == null ? null : { value: count(n), sub: 'waiting for a product' }; },
  attention(d) { return of(list(d, 'items').length, false, 'item is open', 'items are open', 'nothing is open'); },
  support(d) { return of(list(d, 'reports').length, d.truncated, 'request is open', 'requests are open', 'no request is open'); },
  reports(d) { return of(list(d, 'reports').length, d.truncated, 'problem report is open', 'problem reports are open', 'no problem report is open'); },
  builds(d) { return of(list(d, 'builds').filter(b => b.status === 'pending').length, false, 'waits for your review', 'wait for your review', 'none waits for review'); },
  orders(d) { return of(list(d, 'orders').length, d.truncated, 'is paid and has no label yet', 'are paid and have no label yet', 'none waits for a label'); }
};
/** One figure: { value, sub, warn }, or null when the answer holds none. */
export function accountFigure(id, answer) { try { return FIGURES[id](answer); } catch { return null; } }

const WAITING = [
  { id: 'attention', name: 'Needs attention', icon: 'alert', section: 'attention', url: '/admin/needs-attention?status=OPEN' },
  { id: 'support', name: 'Support', icon: 'help', section: 'support', url: '/admin/support?status=OPEN&limit=200' },
  { id: 'reports', name: 'Anomalies', icon: 'activity', section: 'reports', url: '/admin/anomalies?status=OPEN&limit=200' },
  { id: 'builds', name: 'Builds queue', icon: 'box', section: 'buildsqueue', url: '/admin/builds' },
  { id: 'orders', name: 'Shop orders', icon: 'truck', section: 'shiporders', url: '/admin/orders?status=PAID&limit=1000' }
];
const ACCOUNTS = [
  { id: 'users', name: 'Users', icon: 'users', section: 'users' },
  { id: 'tenants', name: 'Environments', icon: 'building', section: 'tenants', url: '/admin/tenants' },
  { id: 'codes', name: 'Warranty codes', icon: 'tag', section: 'warranty' },
  { id: 'interest', name: 'Launch interest', icon: 'bell', section: 'catalog' }
];

const tile = (key, name, icon, section, card = '') => `<button class="cu-tile" type="button" data-acct-section="${esc(section)}"${card ? ` data-acct-card="${esc(card)}"` : ''} data-ov="${esc(key)}"><span class="cu-tile-h">${ico(icon, 14)}<span>${esc(name)}</span></span> <strong class="cu-tile-v">…</strong> <span class="cu-tile-s">Reading…</span></button>`;
const group = (title, tiles) => `<section class="ov-group"><h3 class="ov-h">${esc(title)}</h3><div class="cu-tiles">${tiles.join('')}</div></section>`;

export function renderOverviewFigures(host, { apiFetch, base, owner = false, codesUrl, interest, onUsers = () => {} }) {
  const parts = COST_PARTS.filter(p => !p.owner || owner);
  host.innerHTML = `<div class="ov" data-cost-desk>${group('Cost and usage', parts.map(p => tile(`cost-${p.key}`, p.name, p.icon, 'costs', p.key)))}${group('Waiting for you', WAITING.map(t => tile(t.id, t.name, t.icon, t.section)))}${group('Accounts', ACCOUNTS.map(t => tile(t.id, t.name, t.icon, t.section)))}</div>`;
  const put = (key, f) => {
    const t = host.querySelector(`[data-ov="${key}"]`);
    if (!t) return;
    t.querySelector('.cu-tile-v').textContent = f ? f.value : '?';
    t.querySelector('.cu-tile-s').textContent = f ? f.sub : 'could not be read just now';
    t.classList.toggle('is-warn', !!f?.warn);
  };
  const ask = path => apiFetch(`${base}${path}`), read = async (keys, get, draw) => { let d = null; try { d = await get(); } catch { /* its figure says so */ } for (const key of keys) put(key, d == null ? null : draw(key, d)); };
  const cost = (keys, get) => read(keys.map(k => `cost-${k}`), get, (key, d) => costFigure(key.slice(5), d));
  return Promise.all([
    cost(['profit'], () => ask('/admin/profit-loss')),
    cost(['azure', 'forecast'], async () => { const d = await ask('/admin/costs/parts'); return d?.ok === false ? null : d; }),
    cost(['alert'], () => ask('/admin/costs/alert')), cost(['programs'], () => ask('/admin/jobs')), cost(['free'], () => ask('/admin/free-plan')),
    cost(['calls'], () => ask('/admin/usage/overview')), cost(['ai'], () => ask('/admin/ai/usage')),
    ...(owner ? [cost(['email'], async () => {
      const [t, a] = await Promise.all([ask('/admin/mail-tenants').catch(() => null), ask('/admin/amazon-mail').catch(() => null)]), l = t?.tenants;
      return { amazon: a?.amazon?.sent24 ?? null, microsoft: Array.isArray(l) && l.every(x => x.last24 != null) ? l.reduce((n, x) => n + Number(x.last24), 0) : null };
    })] : []),
    ...WAITING.map(t => read([t.id], () => ask(t.url), accountFigure)),
    read(['users'], async () => { const d = await ask('/admin/users?limit=1000'); onUsers(d); return d; }, accountFigure),
    read(['tenants'], () => ask('/admin/tenants'), accountFigure),
    read(['codes'], async () => { const [available, claimed] = await Promise.all(['AVAILABLE', 'CLAIMED'].map(s => apiFetch(`${codesUrl}?status=${s}&limit=1000`))); return { available, claimed }; }, accountFigure),
    read(['interest'], interest, accountFigure)
  ]);
}
