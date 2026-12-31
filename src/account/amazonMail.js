// src/account/amazonMail.js
//
// AMAZON, FOR THE PLATFORM OWNER, UNDER COST AND USAGE, EMAIL (costDesk.js; until 2026-12-31 on the Overview) (PO-0186; Cameron, 2026-12-25: "the overview that i would have to go to amazon for, from
// my own platform admin"). What Amazon's email service says of the platform's own email, asked when the page opens
// (GET v1/admin/amazon-mail): where it stands, how many went out against Amazon's own limit, how many arrived, how many bounced or
// were reported as spam against what Amazon allows, the last two weeks by day, each address that is not emailed any more with
// the reason, and who an email did not get through to for now. And the owner's presses: the switch between Amazon and Microsoft,
// Email it again, and an address typed in, which shows what became of each email to it. The server judges every one of them
// (backend auth/platformAmazon.js); this draws its answer and says what a press did.

import { esc } from '../ui/words.js';
import { iconBtn, leadBtn, armed, busy, ico } from './cards.js';
import { recordListHtml } from './recordList.js';
import { listHost, keepSideways, keepTyped, showSaid } from './listControls.js';
import { timeWords } from './notifyWords.js';

const NUM = 'ev-label-number adm-num';   // a figure column on the panel's shared list
const CONSOLE = 'https://us-east-2.console.aws.amazon.com/ses/home?region=us-east-2#/get-set-up';
const num = n => (Number(n) || 0).toLocaleString('en-US');
const pct = r => { const n = Number(r) || 0; return `${(n * 100).toFixed(n && n < 0.001 ? 3 : 2).replace(/\.?0+$/, '')}%`; };
/** "2026-12-28", the server's Central day, as "December 28". */
const dayWord = d => { const t = new Date(`${d}T12:00:00Z`); return Number.isNaN(t.getTime()) ? String(d || '') : t.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' }); };

/** Where it stands, in whole sentences, ending with which way the email goes now. Text, not HTML. */
export function standing(a) {
  const acct = a.account || {}, whose = a.dev ? "Dev's email" : "The platform's email";
  const microsoft = `${whose} goes through Microsoft.`;
  const starter = `Until Amazon says yes, it sends ${num(acct.day)} emails a day, and only to addresses confirmed with it.`;
  const now = a.on ? `${whose} goes through Amazon where these limits let it, and through Microsoft where they do not.` : microsoft;
  const lines = 'The five lines are on your Domains page, under pragoptics.com.';
  const out = {
    unread: () => `What Amazon says could not be read yet${a.readNote ? `: ${a.readNote}` : ''}. ${microsoft}`,
    domain: () => (a.on ? `Amazon no longer finds the DNS lines of mail.pragoptics.com, so it sends nothing. ${lines} Until they are back, ${whose.charAt(0).toLowerCase()}${whose.slice(1)} goes through Microsoft.` : `Amazon has not found the DNS lines of mail.pragoptics.com yet. ${lines} ${microsoft}`),
    ask: () => `Amazon has verified mail.pragoptics.com. What is left is its form in your Amazon account, Request production access. ${starter} ${now}`,
    asked: () => `Amazon has your request for production access and says it answers within four days. ${starter} ${now}`,
    denied: () => `Amazon said no to your request for production access. Its reason is in your Amazon account, under Support. ${now}`,
    ready: () => `Amazon has said yes: it takes ${acct.day < 0 ? 'any number of emails' : `${num(acct.day)} emails`} a day and ${num(acct.second)} a second. ${whose} goes through Microsoft until you press Send through Amazon.`,
    on: () => `${whose} has gone through Amazon since ${timeWords(a.onAt)}. What Amazon cannot take goes through Microsoft.`,
    down: () => `Amazon did not take an email just now${a.downWhy ? ` (${a.downWhy})` : ''}, so ${whose.charAt(0).toLowerCase()}${whose.slice(1)} goes through Microsoft. Amazon is tried again within a minute.`,
    stopped: () => `Amazon has stopped your account from sending. Its reason is in your Amazon account and in the email it sent you. ${microsoft}`
  }[a.step];
  const review = acct.status === 'PROBATION' && a.step !== 'stopped' ? ' Amazon has your account under review: it still sends, and its email to you says what it wants changed.' : '';
  return `${out ? out() : microsoft}${review}`;
}

/** The four figures, each against Amazon's own line for it. */
function tiles(a, statCard) {
  const acct = a.account, f = a.figures, line = a.lines || {}, few = Number(a.fewest) || 0, sent = Number(a.sent24) || 0, n = (a.stopped || []).length;
  const rate = (label, r, count, most) => (!f ? statCard('?', label, 'Could not be read just now.', '')
    : statCard(pct(r), label, `${f.sent ? `${num(count)} of ${num(f.sent)}. Amazon` : sent ? 'Amazon has not counted the latest ones yet. It' : 'Nothing has gone out yet. Amazon'} wants this under ${pct(most)}.`, f.sent >= few && r >= most / 2 ? 'amber' : ''));
  const ar = a.arrived;
  return [
    statCard(acct.day < 0 ? num(sent) : `${num(sent)} of ${num(acct.day)}`, 'Sent in the last 24 hours', `${acct.day < 0 ? 'Amazon sets no limit for a day.' : "Amazon's limit for a day."} It takes ${num(acct.second)} a second.`, acct.day > 0 && sent >= 0.7 * acct.day ? 'amber' : ''),
    ar && ar.sent ? statCard(pct(ar.delivered / ar.sent), 'Delivered, last two weeks', `${num(ar.delivered)} of ${num(ar.sent)} that Amazon keeps track of.${ar.later ? ` ${num(ar.later)} did not get through for now.` : ''}`, '')
      : statCard('?', 'Delivered, last two weeks', a.arrivedNote ? `Amazon did not answer that just now: ${a.arrivedNote}.` : 'Amazon has not counted any yet. It does so a few minutes after an email.', ''),
    rate('Bounced, last two weeks', f?.bouncedRate, f?.bounced, line.bounced),
    rate('Reported as spam, last two weeks', f?.reportedRate, f?.reported, line.reported),
    !acct.production ? statCard('0', 'Addresses not emailed', 'Amazon names the ones that bounce or report spam once it has said yes to your request.', '')
      : a.stoppedUnread ? statCard('?', 'Addresses not emailed', 'Could not be read just now.', '')
        : statCard(`${num(n)}${a.stoppedMore ? ' or more' : ''}`, 'Addresses not emailed', n ? 'Each bounced or reported an email as spam. Only a sign-in code they ask for still goes to them.' : 'An address that bounces or reports an email as spam is listed here with the reason, and is not emailed again.', '')
  ].join('');
}

const figure = (head, key) => ({ head, headCls: 'adm-num', cls: NUM, cell: r => esc(num(r[key])) });
const daysHtml = days => recordListHtml({ name: 'amazon-days', noun: 'days', title: r => esc(dayWord(r.day)),
  columns: [{ head: 'Day', card: false, cell: r => `<span class="ev-label-main">${esc(dayWord(r.day))}</span>` }, figure('Sent', 'sent'), figure('Bounced', 'bounced'), figure('Reported as spam', 'reported'), figure('Refused by Amazon', 'refused')],
  groups: [{ key: 'days', heading: 'The last two weeks, by day', rows: days }] });
const stoppedHtml = rows => recordListHtml({ name: 'amazon-stopped', noun: 'addresses', title: r => esc(r.address),
  columns: [{ head: 'Address', card: false, clip: true, tip: r => r.address, cell: r => `<span class="ev-label-main">${esc(r.address)}</span>` },
    { head: 'Why', wide: () => true, cell: r => esc(r.why) },
    { head: 'Since', cell: r => esc(timeWords(r.at)) }],
  under: r => [{ kind: 'words', html: saidBy(r) }],
  actions: r => iconBtn({ amz: 'again' }, 'send', `Email ${r.address} again`, `data-address="${esc(r.address)}"`),
  groups: [{ key: 'stopped', heading: 'Addresses the platform does not email any more', rows }] });

const saidBy = r => (r.words ? `<p class="ev-note">Their mail service said: ${esc(r.words)}</p>` : '');
const laterHtml = rows => recordListHtml({ name: 'amazon-later', noun: 'emails', title: r => esc(r.address),
  columns: [{ head: 'Address', card: false, clip: true, tip: r => r.address, cell: r => `<span class="ev-label-main">${esc(r.address)}</span>` }, { head: 'When', cell: r => esc(timeWords(r.at)) }],
  under: r => [{ kind: 'words', html: saidBy(r) }], groups: [{ key: 'later', heading: 'Did not get through for now. The next email to them still goes', rows }] });

/** What became of one email, in words. */
export function became(m) {
  if (m.state === 'arrived') return `Arrived${m.company ? ` at ${m.company}` : ''} on ${timeWords(m.when)}.`;
  return { gone: 'Did not arrive: their mail service says it cannot deliver to this address.', later: 'Did not get through for now.', delayed: 'On its way. Their mail service is putting it off, and Amazon keeps trying.',
    reported: 'Arrived, and they reported it as spam.', refused: 'Amazon refused it.', sent: 'On its way.' }[m.state] || 'Amazon has no details of it. They come a few minutes after an email.';
}
function foundHtml(f) {
  const held = f.stopped ? `<p>The platform does not email this address any more. ${esc(f.stopped)}</p>` : '';
  if (!f.total) return `${held}<p class="adm-empty">Nothing went to ${esc(f.address)} through Amazon in the last 30 days.</p>`;
  const many = f.total > f.emails.length ? `The newest ${num(f.emails.length)} of ${num(f.total)}` : `${num(f.total)} ${f.total === 1 ? 'email' : 'emails'}`;
  return `${held}<p class="adm-note">${esc(many)} to ${esc(f.address)} in the last 30 days.</p>${listHost('amazon-found', () => recordListHtml({ name: 'amazon-found', noun: 'emails', title: m => esc(m.subject || 'An email'),
    columns: [{ head: 'Sent', cell: m => esc(timeWords(m.at)) }, { head: 'What happened', wide: () => true, cell: m => `<span class="ev-label-main">${esc(became(m))}</span>` }, { head: 'Subject', card: false, cell: m => esc(m.subject) }],
    under: m => [{ kind: 'words', html: saidBy(m) }], groups: [{ key: 'found', rows: f.emails }] }))}`;
}
const findHtml = () => `<h4 class="adm-card-h">What happened to somebody's email</h4><p class="adm-note">Type an address. It shows the newest emails the platform sent there through Amazon in the last 30 days: arrived, or not and why.</p>
  <div class="adm-actions-row"><input class="adm-input" type="email" id="amzFindWho" placeholder="name@company.com" aria-label="Email address to look up" autocomplete="off" spellcheck="false">${leadBtn({ amz: 'find' }, 'search', 'Look it up')}</div>
  <div data-amz-found role="status"></div>`;

/** The card. `said` is what the last press did. */
export function amazonCardHtml(a, { statCard, said = '' }) {
  const press = a.on ? leadBtn({ amz: 'off' }, 'undo', 'Go back to Microsoft') : a.can ? leadBtn({ amz: 'on' }, 'send', 'Send through Amazon', '', 'btn-primary') : '';
  const link = ['ask', 'denied', 'stopped'].includes(a.step) || a.account?.status === 'PROBATION' ? `<a class="btn btn-sm btn-lead" href="${CONSOLE}" target="_blank" rel="noopener">${ico('external')}<span>Open your Amazon account</span></a>` : '';
  const asOf = !a.readAt ? '' : a.readNote ? `Amazon did not answer just now (${a.readNote}). This is what it said on ${timeWords(a.readAt)}.` : `As Amazon had it on ${timeWords(a.readAt)}.`;
  return `<div class="adm-card"><h3 class="adm-card-h">${a.dev ? 'Amazon on dev' : 'Amazon'}</h3><p class="adm-note">Amazon's email service, for the platform's own email: sign-in codes, invitations and billing. Free owners' notices and customers' own mailers stay with Microsoft.</p>
    <p data-amz-standing>${esc(standing(a))}</p>
    ${a.account ? `<div class="adm-stat-grid">${tiles(a, statCard)}</div>` : ''}
    ${press || link ? `<div class="adm-actions-row">${press}${link}</div>` : ''}<p role="status" data-amz-said${said ? '' : ' hidden'}>${esc(said)}</p>
    ${a.stopped?.length ? listHost('amazon-stopped', () => stoppedHtml(a.stopped)) : ''}${a.later?.length ? listHost('amazon-later', () => laterHtml(a.later)) : ''}${a.figures?.days?.length ? listHost('amazon-days', () => daysHtml(a.figures.days)) : ''}
    ${asOf ? `<p class="adm-note">${esc(asOf)}</p>` : ''}${a.account?.production ? findHtml() : ''}</div>`;
}

const allMail = a => (a.dev ? "all of dev's email" : 'every email of the platform');
const ASKS = { on: 'Send it all through Amazon?', off: 'Send it all through Microsoft?', again: 'Email it again?' };
const DID = { on: (_, a) => `Switched. Within a minute, ${allMail(a)} goes through Amazon.`, off: (_, a) => `Switched back. Within a minute, ${allMail(a)} goes through Microsoft.`, again: address => `${address} is emailed again from now on.` };

/** Reads and draws it into `host`, and answers its presses; onRead is told what Amazon answered, null when nothing came. A lane without the route, or anybody but the platform owner, sees nothing. */
export async function loadAmazonMail(host, { apiFetch, url, statCard, friendlyError, onRead = () => {} }) {
  if (!host) return;
  const draw = (a, said) => { keepSideways(host, () => keepTyped(host, () => { host.innerHTML = amazonCardHtml(a, { statCard, said }); })); if (said) showSaid(host.querySelector('[data-amz-said]')); };
  const plain = text => `<div class="adm-card"><h3 class="adm-card-h">Amazon</h3>${text}</div>`;
  host.innerHTML = plain('<p class="acct-loading">Asking Amazon…</p>');
  /** What became of the emails to the address in the box; Amazon answers about one a second. */
  async function look(btn) {
    const out = host.querySelector('[data-amz-found]'), who = String(host.querySelector('#amzFindWho')?.value || '').trim();
    if (!who.includes('@')) { out.innerHTML = '<p>Type an email address first.</p>'; return; }
    const done = busy(btn, 'Asking Amazon…');
    try { out.innerHTML = foundHtml((await apiFetch(url, { method: 'POST', body: JSON.stringify({ action: 'find', address: who }) })).found); }
    catch (ex) { out.innerHTML = `<p class="acct-error">${esc(friendlyError(ex, 'Amazon did not answer just now. Try again in a minute.'))}</p>`; }
    finally { done(); }
  }
  host.addEventListener('keydown', ev => {
    const btn = ev.key === 'Enter' && ev.target?.id === 'amzFindWho' ? host.querySelector('[data-amz-action="find"]') : null;
    if (btn && !btn.disabled) { ev.preventDefault(); look(btn); }
  });
  host.addEventListener('click', async ev => {
    const btn = ev.target.closest?.('[data-amz-action]');
    if (!btn || btn.disabled) return;
    ev.preventDefault();
    const action = btn.dataset.amzAction, address = btn.dataset.address || '';
    if (action === 'find') return void look(btn);
    if (!armed(btn, ASKS[action], { keep: 'Not now' })) return;
    const done = busy(btn, action === 'again' ? 'Asking Amazon…' : 'Switching…');
    try {
      const r = await apiFetch(url, { method: 'POST', body: JSON.stringify(action === 'again' ? { action, address } : { action }) });
      draw(r.amazon, DID[action](address, r.amazon));
    } catch (ex) {
      done();
      const line = host.querySelector('[data-amz-said]');
      if (line) { line.textContent = friendlyError(ex, 'Amazon did not take that just now. Nothing was changed.'); line.hidden = !line.textContent; line.classList.add('acct-error'); showSaid(line); }
    }
  });
  try { const { amazon } = await apiFetch(url); draw(amazon, ''); onRead(amazon); }
  catch (ex) { onRead(null); host.innerHTML = ex?.status === 404 || ex?.status === 403 ? '' : plain(`<p class="adm-empty">${esc(friendlyError(ex, 'What Amazon says could not be read just now.'))}</p>`); }
}
