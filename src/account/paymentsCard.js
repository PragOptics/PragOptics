/* THE PAYMENTS CARD (PO-0219, 2026-12-27). Cameron: "there is no point either in her not getting the same, or any other user the same ui that i get for my platform for their shit, like how i can
 * see my stripe info or shipping tracking"; and when it had been built for shops only: "did you make the ui for users environments that have connected thier accounts follow my fornt end".
 * An environment with a Stripe account connected, with a store or without one, sees that account as the platform's owner sees the platform's on his Payments page: the balances, the active
 * subscriptions, the mode, the subscriptions in force, the recent charges and the payouts, drawn by that page's own lists (platformLists.js, subscriptionReport.js).
 *
 * It reads when the card is opened and when Read it again is pressed, never before, and it changes nothing: money moves in Stripe, and a store's refund is made on its order (storeCard.js). */
import { PRAG_API_BASE } from '../runtime/config.js';
import { esc } from '../ui/words.js';
import { cardHtml, iconBtn, isOpen } from './cards.js';
import { listHost } from './listControls.js';
import { chargesHtml, payoutsHtml } from './platformLists.js';
import { subscriptionReportHtml } from './subscriptionReport.js';

const CARD = 'environment:payments', PAYMENTS = `${PRAG_API_BASE}/environment/payments/overview`;
let D = null;   // apiFetch, fmtDate, friendlyError
let X = null;   // url(path, extra), scope() (changes with the session, the team and the lane), accounts(): the lane's connected Stripe accounts as [{ id, name, mode }]
let st = fresh();
function fresh() { return { id: '', view: null, note: '', busy: false }; }
export function setPaymentsContext(deps, ctx) { D = deps; X = ctx; }
export function resetPayments() { st = fresh(); }

const money = (minor, currency) => { try { const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD' }); return f.format(Number(minor || 0) / 10 ** f.resolvedOptions().maximumFractionDigits); } catch { return String(minor); } };
const stat = (n, label, cls = '') => `<div class="adm-stat-card${cls ? ` adm-stat-${cls}` : ''}"><span class="adm-stat-n">${esc(String(n))}</span><span class="adm-stat-l">${esc(label)}</span></div>`;
/** Stripe's own figures, part for part as on the owner's Payments page. A part the key may not read is said and the others are shown. */
export function paymentsBodyHtml(d, h) {
  const sum = list => (list || []).map(b => money(b.amountCents, b.currency)).join(' · ') || money(0, 'USD');
  return `<div class="adm-stat-grid">${stat(d.balance ? sum(d.balance.available) : '—', 'Available balance')}${stat(d.balance ? sum(d.balance.pending) : '—', 'Pending balance')}${stat(d.activeSubscriptions ?? '—', 'Active subscriptions')}${stat(d.mode === 'test' ? 'TEST' : d.mode === 'live' ? 'LIVE' : '—', 'Stripe mode', d.mode === 'test' ? 'amber' : d.mode === 'live' ? 'teal' : '')}</div>
    ${(d.notes || []).map(n => `<p class="acct-card-note">${esc(n)}</p>`).join('')}
    ${d.subscriptionReport ? subscriptionReportHtml(d.subscriptionReport, null, { plain: true }) : ''}
    ${d.payments ? `<h4 class="ev-ship-h">Recent charges</h4>${listHost('admin-charges', () => chargesHtml({ charges: d.payments, h, first: 8 }))}` : ''}
    ${d.payouts ? `<h4 class="ev-ship-h">Payouts</h4>${listHost('admin-payouts', () => payoutsHtml({ payouts: d.payouts, h }))}` : ''}
    <p class="acct-card-note">Read from Stripe a moment ago, and read-only by design: money moves in your Stripe account. A refund for a store's order is made on that order, in the Store card.</p>`;
}

const helpers = () => ({ fmtDate: D.fmtDate, usd: c => money(c, 'USD'), safeUrl: u => (/^https:\/\//.test(String(u || '')) ? u : '') });
const accountsNow = () => X?.accounts?.() || [];
/** The account somebody chose; until then the one that takes real money. A shop begins on Stripe's sandbox, so its live account is the later one (2026-12-30). */
const shownOf = accounts => accounts.find(a => a.id === st.id) || accounts.find(a => a.mode === 'live') || accounts[0];
const named = (name, mode) => [name, mode === 'test' ? 'test mode' : mode === 'live' ? 'live' : ''].filter(Boolean).join(' · ');
export function paymentsHtml() {
  const accounts = accountsNow(); if (!accounts.length) return '';
  const shown = shownOf(accounts), mode = st.view?.mode || shown.mode;
  const pick = accounts.length > 1 ? `<select class="acct-input acct-select" id="evPayPick" aria-label="Which Stripe account">${accounts.map(a => `<option value="${esc(a.id)}"${a.id === shown.id ? ' selected' : ''}>${esc(named(a.name, a.mode))}</option>`).join('')}</select>` : '';
  const inside = st.view ? paymentsBodyHtml(st.view, helpers()) : st.note ? `<p class="acct-error">${esc(st.note)}</p>` : '<p class="acct-loading">Loading from Stripe…</p>';
  return cardHtml({ key: CARD, open: false, icon: 'card', title: 'Payments', summary: esc(named(shown.name, mode)),
    body: `<div class="act-row ev-key-row" role="group" aria-label="Stripe account">${pick}${iconBtn('pay-refresh', 'refresh', st.busy ? 'Reading Stripe…' : 'Read it again', st.busy ? 'disabled' : '')}</div>${inside}` });
}
export function paintPayments() { const el = document.getElementById('evPayments'); if (el) el.innerHTML = paymentsHtml(); }

async function load() {
  const accounts = accountsNow(); if (st.busy || !accounts.length) return;
  const at = X.scope(), mine = st, id = shownOf(accounts).id; st.busy = true; st.note = ''; paintPayments();
  try { const d = await D.apiFetch(X.url(PAYMENTS, { connectionId: id })); if (st !== mine || X.scope() !== at) return; st.view = d; st.id = id; }
  catch (ex) { if (st !== mine || X.scope() !== at) return; st.view = null; st.note = ex?.sessionInvalidated ? '' : ex?.status === 403 ? 'The owner or an admin sees the money.' : ex?.data?.error || D.friendlyError(ex, 'Stripe could not be read. Try again in a moment.'); }
  st.busy = false; paintPayments();
}
/** The accounts are known once the connections are read: the card is drawn then, and read only if it stands open. */
export async function loadPayments() { paintPayments(); if (accountsNow().length && isOpen(CARD, false) && !st.view) await load(); }
/** A press in the card. True when it was one of its own. */
export function paymentsAction(a) { if (a !== 'pay-refresh') return false; void load(); return true; }
export function paymentsChange(e) { if (e.target?.id !== 'evPayPick') return false; st.id = e.target.value; st.view = null; st.note = ''; paintPayments(); void load(); return true; }
/** The card was opened: what it shows is read now, not before. */
export function paymentsToggled(target) { if (target?.closest?.(`[data-card-toggle="${CARD}"], [data-card-head="${CARD}"]`)) setTimeout(() => { if (isOpen(CARD, false)) paymentsOpened(); }, 0); }
export function paymentsOpened() { if (!st.view && !st.busy) void load(); }
