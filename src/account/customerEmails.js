// src/account/customerEmails.js
//
// SEND ANY CUSTOMER EMAIL TO YOURSELF (2026-12-24, Cameron: "test it in full. that way there were no issues or surprises",
// "i dont have the activity to hit all cases"). A card on the operator's Notifications desk with a button for one email of every
// design the platform sends a customer. A press sends that email, with made-up details, to the person who pressed it and to nobody else
// (functions/adminNotifications.js, POST /admin/notifications/test { email }; the emails are auth/emailSamples.js), and the
// line under the buttons says which mailer carried it, or why it did not go.
//
//   Send all of them asks once more, then goes down the list one after another, as far apart as the lane allows
//   (customerEmails.gapMs, the server's). It goes on past one that did not go and names it at the end. Pressing it while it
//   runs stops it, and so does leaving the desk.

import { PRAG_API_BASE } from '../runtime/config.js';
import { ico, leadBtn, armed, busy, btnLabel, hold } from './cards.js';
import { countWord } from '../ui/words.js';
import { explainLink } from '../components/explainer.js';

const TEST_URL = `${PRAG_API_BASE}/admin/notifications/test`;

let D = null;        // deps: apiFetch, escapeHtml, friendlyError
let host = null, desk = null;
let run = null;      // { stop } while the whole list is being sent
const e = (s) => D.escapeHtml(String(s ?? ''));

const LOOK = { sent: ['check', 'is-sent'], unsent: ['x', 'is-unsent'], '': ['send', ''] };

/** The card: the emails of one kind under their name, a button each. */
export function customerEmailsHtml(data, esc) {
  const groups = new Map();
  for (const m of data.emails) groups.set(m.group, [...(groups.get(m.group) || []), m]);
  return `
    <div class="adm-card" id="ceCard">
      <h3 class="adm-card-h">Customer emails ${explainLink('notify-routing', 'How this works')}</h3>
      <p class="adm-note">Press one and it is sent to you, at <b>${esc(data.to)}</b>, with made-up details. Its subject says Test. Nobody else gets it.</p>
      ${[...groups].map(([group, list]) => `
      <div class="ce-group" role="group" aria-label="${esc(group)}">
        <span class="na-k">${esc(group)}</span>
        <div class="nt-chips">${list.map(m => `<button class="btn btn-sm btn-lead ce-one" type="button" data-ce-one="${esc(m.key)}">${ico('send')}<span>${esc(m.label)}</span></button>`).join('')}</div>
      </div>`).join('')}
      <div class="adm-actions-row ce-all">${leadBtn({ ce: 'all' }, 'send', `Send all ${data.emails.length} to me`, '', 'btn-primary')}</div>
      <p class="muted nt-result" id="ceResult" role="status" hidden></p>
    </div>`;
}

const words = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** The emails that wait in the platform's line (PO-0181): not sent yet, and nobody has to press again. '' for none. */
const waitWords = (n) => (n ? ` ${n} more email${n === 1 ? ' waits its turn and goes by itself' : 's wait their turn and go by themselves'}.` : '');

/** What a Test or a notice of the desk did, as the server counts it: `mailed` includes the emails that wait. */
export function wentWords(res) {
  const wait = Number(res.waiting) || 0, mailed = Math.max(0, (Number(res.mailed) || 0) - wait), texted = Number(res.texted) || 0;
  return `${mailed} email${mailed === 1 ? '' : 's'}, ${texted} text${texted === 1 ? '' : 's'}${res.from ? `, from ${res.from}` : ''}.${waitWords(wait)}`;
}

/** What one press did. */
export function oneLine(mail, r) {
  const name = `${mail.group}, ${mail.label}`;
  if (r.sent && r.waiting) return `${name} waits its turn and goes to you by itself.`;
  return r.sent ? `${name}: sent to you${r.from ? ` from ${r.from}` : ''}.` : `${name} was not sent: ${String(r.reason || 'no reason was given').replace(/\.?$/, '.')}`;
}

/** What the whole list did: how many went and which mailer carried them; each one that did not go, by name. */
export function allLine(done, total, stopped = false) {
  const sent = done.filter(x => x.r.sent && !x.r.waiting), wait = done.filter(x => x.r.sent && x.r.waiting), not = done.filter(x => !x.r.sent), from = [...new Set(sent.map(x => x.r.from).filter(Boolean))];
  const head = !not.length && !stopped && sent.length === total ? `All ${total} were sent to you` : `${stopped ? 'Stopped: ' : ''}${sent.length} of ${total} ${sent.length === 1 ? 'was' : 'were'} sent to you`;
  return `${head}${from.length ? ` from ${words(from)}` : ''}.${waitWords(wait.length)}${not.length ? ` Not sent: ${not.map(x => `${x.mail.group}, ${x.mail.label} (${x.r.reason || 'no reason was given'})`).join('; ')}.` : ''}`;
}

/**
 * The whole list, one after another. `send(mail)` answers what one press did and never throws, except to end the run (the
 * session ended, or the server refuses any more); `rest(ms)` is the wait between two; `going()` false stops it.
 */
export async function sendAll(data, { send, rest, going, step = () => {}, now = Date.now }) {
  const done = [];
  for (const [i, mail] of data.emails.entries()) {
    if (!going()) break;
    const at = now();
    done.push({ mail, r: await send(mail) });
    step(done);
    if (i < data.emails.length - 1 && going()) await rest(Math.max(0, Number(data.gapMs || 0) - (now() - at)));
  }
  return done;
}

const buttonOf = (key) => host?.querySelector(`[data-ce-one="${CSS.escape(key)}"]`);
function mark(key, state) {
  const b = buttonOf(key), [icon, cls] = LOOK[state] || LOOK[''];
  if (!b) return;
  b.classList.remove('is-sent', 'is-unsent'); if (cls) b.classList.add(cls);
  const svg = b.querySelector('svg'); if (svg) svg.outerHTML = ico(icon);
}
function say(text) { const p = host?.querySelector('#ceResult'); if (p) { p.hidden = !text; p.textContent = text; } }

/** One email sent; its button says how it went. A refusal of every press (the session, the hour's count) is thrown on. */
async function press(mail) {
  const b = buttonOf(mail.key), done = busy(b, mail.label);
  let r;
  try { r = await D.apiFetch(TEST_URL, { method: 'POST', body: JSON.stringify({ email: mail.key }) }); }
  catch (ex) { if (ex?.sessionInvalidated || [401, 403, 429].includes(ex?.status)) throw ex; r = { sent: false, reason: D.friendlyError(ex, 'The server could not send it') }; }
  finally { done(); }
  mark(mail.key, r.sent ? 'sent' : 'unsent');
  return r;
}

async function one(key) {
  const mail = desk.emails.find(m => m.key === key);
  if (!mail || run) return;
  try { say(oneLine(mail, await press(mail))); }
  catch (ex) { if (!ex?.sessionInvalidated) say(D.friendlyError(ex, 'The email could not be sent.')); }
}

async function all(btn) {
  if (run) { run.stop = true; btnLabel(btn, 'Stopping…'); return; }
  if (!armed(btn, `Confirm: ${countWord(desk.emails.length, 'email', 'emails')} to you`)) return;
  const mine = run = { stop: false }, here = host, total = desk.emails.length, word = btnLabel(btn);
  const release = hold([...here.querySelectorAll('[data-ce-one]')], 'Wait: the whole list is being sent');
  const going = () => !mine.stop && here.isConnected;
  for (const m of desk.emails) mark(m.key, '');
  btnLabel(btn, `Stop (0 of ${total})`); say('');
  let sent = [], failed = '';
  try {
    await sendAll(desk, {
      send: press, going,
      step: (list) => { sent = list; if (!mine.stop) btnLabel(btn, `Stop (${list.length} of ${total})`); },
      // the wait ends at once when it is stopped or the desk is left
      rest: async (ms) => { const until = Date.now() + ms; while (going() && Date.now() < until) await new Promise(ok => setTimeout(ok, Math.min(250, until - Date.now()))); }
    });
  } catch (ex) { if (!ex?.sessionInvalidated) failed = D.friendlyError(ex, 'The rest could not be sent.'); }
  finally { release(); btnLabel(btn, word); if (run === mine) run = null; }
  if (here.isConnected) say(`${allLine(sent, total, mine.stop || !!failed)}${failed ? ` ${failed}` : ''}`);
}

/** Paints the card into `el` from the desk's own read (its `customerEmails`); nothing when this lane or this person has none. */
export function renderCustomerEmails(el, deps, data) {
  if (!el) return;
  D = deps; host = el; desk = data; run = null;
  if (!data?.emails?.length) { el.innerHTML = ''; return; }
  el.innerHTML = customerEmailsHtml(data, e);
  if (el.dataset.ceBound) return;
  el.dataset.ceBound = '1';
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest?.('[data-ce-one], [data-ce-action="all"]');
    if (!b || b.disabled) return;
    ev.preventDefault();
    if (b.dataset.ceOne) one(b.dataset.ceOne); else all(b);
  });
}
