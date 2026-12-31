// src/account/ordersRemove.js
//
// ORDERS TAKEN OFF THE SHOP'S DESK (Cameron, 2026-12-31: "THE SHOP ORDERS FOR PRAGOPTICS, ARE ALL TEST ORDERS I WANT REMOVED"; the
// server's half is POST /admin/orders/remove). The platform owner alone: one order from its row, or all the desk shows from the line
// above the list. The first press asks; then the button says that it works, and the line says how many went, which stayed and why,
// and what had been paid on them, because removing moves no money. Put back stands beside it as long as the desk is open.
import { esc } from '../ui/words.js';
import { leadBtn, iconBtn, armed, busy } from './cards.js';

const AT_ONCE = 200;   // orders in one call to the server (auth/orderRemove.js MOST)
const orders = n => `${n.toLocaleString('en-US')} order${n === 1 ? '' : 's'}`;

/** The button on an order's own row. */
export const removeOrderBtn = id => iconBtn({ adm: 'order-remove' }, 'trash', 'Remove this order from the shop', `data-order="${esc(id)}"`, 'is-danger');

/**
 * deps: place() the element the line stands in; shown() the orders on the desk; owner(); paid(order) cents taken and not given back;
 * usd(cents); reload() reads the desk again; apiFetch, url, friendlyError from the panel.
 */
export function createOrdersRemove({ place, shown, owner, paid, usd, reload, apiFetch, url, friendlyError }) {
  let said = null;   // { text, bad, back: [ids] }: what the last press came to
  const ACTIONS = new Set(['order-remove', 'orders-remove-all', 'orders-put-back']);

  function draw() {
    const el = place(); if (!el) return;
    const n = owner() ? shown().length : 0;
    const words = said ? `<p class="od-remove-said${said.bad ? ' is-bad' : ''}" role="status">${esc(said.text)}</p>` : '';
    const back = said?.back?.length ? leadBtn({ adm: 'orders-put-back' }, 'undo', said.back.length === 1 ? 'Put it back' : 'Put them back') : '';
    const all = n > 1 ? leadBtn({ adm: 'orders-remove-all' }, 'trash', `Remove all ${n.toLocaleString('en-US')}`, 'data-tip="Takes every order below off this desk, its totals and the buyers\' purchases. No money moves."', 'is-danger') : '';
    el.innerHTML = words || back || all ? `<div class="od-remove">${words}<span class="act-row">${back}${all}</span></div>` : '';
  }

  /** What came of it, in one line: how many, what stayed and why, and the money that was paid on them. */
  function wordsFor(done, refused, cents, back) {
    const parts = [];
    if (done.length) parts.push(back ? `${orders(done.length)} ${done.length === 1 ? 'is' : 'are'} back.` : `${orders(done.length)} removed.`);
    if (done.length && !back && cents) parts.push(`${usd(cents)} was paid on ${done.length === 1 ? 'it' : 'them'} and is not refunded by this.`);
    if (refused.length) parts.push(`${orders(refused.length)} stayed. ${[...new Set(refused.map(r => String(r.why || '')))].filter(Boolean).join(' ')}`);
    return parts.join(' ').trim() || 'Nothing changed.';
  }

  async function send(btn, ids, back) {
    const done = busy(btn, back ? 'Putting back…' : 'Removing…'), was = new Map(shown().map(o => [o.orderId, o])), gone = [], stayed = [];
    let failed = '';
    try {
      for (let i = 0; i < ids.length; i += AT_ONCE) {
        const r = await apiFetch(url, { method: 'POST', body: JSON.stringify({ orderIds: ids.slice(i, i + AT_ONCE), ...(back ? { back: true } : {}) }) });
        gone.push(...(r.done || [])); stayed.push(...(r.refused || []));
      }
    } catch (ex) { failed = friendlyError(ex, back ? 'They were not put back. Press again.' : 'That did not work. Press again.'); }
    const cents = gone.reduce((n, id) => n + (was.has(id) ? paid(was.get(id)) : 0), 0);
    const text = [gone.length || stayed.length || !failed ? wordsFor(gone, stayed, cents, back) : '', failed].filter(Boolean).join(' ');
    // what can be put back: what went now, or what is left of it when putting back did not reach everything
    said = { text, bad: !!failed || (!gone.length && stayed.length > 0), back: back ? ids.filter(id => !gone.includes(id) && !stayed.some(r => r.id === id)) : gone };
    done();
    await reload(); draw();
  }

  return {
    draw, handles: action => ACTIONS.has(action), forget() { said = null; },
    async handle(action, btn) {
      if (!owner()) return;
      if (action === 'orders-put-back') { if (said?.back?.length) await send(btn, said.back, true); return; }
      const ids = action === 'order-remove' ? [btn.dataset.order].filter(Boolean) : shown().map(o => o.orderId);
      if (!ids.length || !armed(btn, ids.length === 1 ? 'Remove this order?' : `Remove all ${orders(ids.length)}?`, { keep: ids.length === 1 ? 'Keep it' : 'Keep them' })) return;
      await send(btn, ids, false);
    }
  };
}
