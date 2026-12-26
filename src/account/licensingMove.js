// src/account/licensingMove.js
//
// A domain that sits in another Microsoft organization, moved with its mail (2026-12-26, PO-0201; backend
// functions/environmentLicensingMove.js, auth/domainMove.js). Microsoft keeps a domain in one organization at a time, so a
// business gets its own only once the other one lets it go. Both sides are on the Licensing tab, each on its own account:
//
//   THE BUSINESS, on the domain's row of its tenant card (moveRow): the domain says whose organization it is in, Ask for it with
//   its mail names the address each person has now, and from then on the row says where the move stands, until the domain is an
//   ordinary one of the team's.
//   THE ACCOUNT THAT HOLDS IT, on a card of its own at the top (askedForHtml): See what moves reads both organizations live
//   (every mailbox with what it holds, what stays, what is in the way and whose it is to do), then Let it go, which asks twice.
//   Let go, it starts by itself at the time the card names; Start now and Not yet stand until it has.
//
//     GET .../tenant/moves -> { moves }   GET .../tenant/moves/{host} -> { move }
//     POST .../tenant/moves/{host} { action: ask { people } | withdraw | letgo { at } | notyet | decline } -> { move }
//
// licensingTenant.js draws the row and loads the moves; licensing.js draws the card and routes the presses here.

import { esc } from '../ui/words.js';
import { armed } from './cards.js';
import { listHost } from './listControls.js';
import { recordListHtml } from './recordList.js';
import { timeWords } from './notifyWords.js';
import { LIC_URL, lc, st, url, call, cardHtml, errHtml, heroHtml, kept, noteHtml, reqIcon, reqLead, saidAtRow, send, sentence, setNote } from './licensingShared.js';

const num = n => Number(n || 0).toLocaleString('en-US');
const at = host => `${LIC_URL}/tenant/moves/${encodeURIComponent(host)}`;
const p = (words, cls = 'acct-card-note') => (words ? `<p class="${cls}">${esc(words)}</p>` : '');
const forHost = host => `data-host="${esc(host)}"`;
const MOVING = ['lowering', 'holding', 'leaving', 'proving', 'readying', 'making', 'settling', 'returning'];
const errKey = host => `move:${host}`;

/** Both sides' moves, as the service last wrote them; a backend without the route says nothing. */
export async function loadMoves() {
  try { lc.moves = (await st.D.apiFetch(url(`${LIC_URL}/tenant/moves`)))?.moves || []; }
  catch { lc.moves = []; }
}
const mine = (host, side) => (lc.moves || []).find(m => m.side === side && m.host === host) || null;
const take = m => { if (m?.host && m.side) lc.moves = [m, ...(lc.moves || []).filter(x => !(x.host === m.host && x.side === m.side))]; };

/** One of the team's own domains is in another organization or on its way: days, not minutes, so the tab does not keep reading for it. */
export const onItsWay = () => (lc.tn?.tenant?.domains || []).some(d => d.state === 'elsewhere' || d.moving);

/* ---------- the business: its domain's row ---------- */

const nameId = userId => `licMoveName-${String(userId).replace(/[^\w-]/g, '')}`;
/** The seats whose mailbox is not made yet: each keeps the address it has now, so it is asked for. */
const seatsToName = () => (lc.view?.seats || []).filter(s => (s.included && !s.mailbox?.address) || (s.licenses || []).some(l => l.mailbox === 'yes' && l.on === false && !l.address));
/** What stands in a person's box: the name that is saved for the mailbox, else the one they sign in with, to be written over. */
const nameNow = s => s.mailName || String(s.email || '').split('@')[0];
function namesHtml(host) {
  const seats = seatsToName();
  if (!seats.length) return p('Turn on mail and give each person their mailbox first, on this tab: everyone keeps the address they have now.', 'lic-hint');
  return `<p class="lic-hint">Everyone keeps the address they have now. Write it for each person:</p>${seats.map(s => {
    const id = nameId(s.userId);
    return `<label class="lic-k" for="${id}">${esc(s.email)}</label>
      <div class="lic-suffix"><input class="acct-input" id="${id}" type="text" data-keep value="${esc(kept(id, nameNow(s)))}" maxlength="64" spellcheck="false" autocapitalize="off" autocomplete="off"><span>@${esc(host)}</span></div>`;
  }).join('')}`;
}
/** What was in the old mailboxes, as far as it has come, for the side that reads it. */
function copyWords(m) {
  const holder = m.side === 'from', all = `${num(m.copied)} emails and other items`;
  const left = m.refused ? ` ${num(m.refused)} ${m.refused === 1 ? 'item' : 'items'} could not be copied and ${m.refused === 1 ? 'is' : 'are'} still in ${holder ? 'your organization' : 'the old mailbox'}.` : '';
  if (m.copiedAt) return `${holder ? `Everything in its mailboxes was copied to ${m.other} by` : 'Everything from the old mailboxes is here since'} ${timeWords(m.copiedAt)}: ${all}.${left}`;
  return `What was in the old mailboxes is being copied: ${num(m.copied)}${m.items ? ` of ${num(m.items)}` : ''} so far.${left}`;
}
/**
 * The row of a domain that is in another organization, or on its way: { state, actions, block }; `ordinary` when the row is a
 * plain one again and only has something said under it; null when this domain has nothing to do with a move.
 */
export function moveRow(host, d, can) {
  const m = mine(host, 'to'), away = d?.state === 'elsewhere', holder = m?.other || d?.holder || 'another organization';
  if (!m && !away) return null;
  if (m && (m.step === 'copying' || m.step === 'done')) return m.openedAt ? { ordinary: true, block: p(copyWords(m), 'lic-hint') } : null;
  const look = reqIcon(`mv:${host}`, { lic: 'mv-again' }, 'refresh', `See where ${host} stands`, 'Looking…', forHost(host));
  const back = can && m?.can?.withdraw ? reqLead(`mv-back:${host}`, { lic: 'mv-withdraw' }, 'x', 'Take it back', 'Taking it back…', forHost(host)) : '';
  const askBtn = (label, cls = 'btn-primary', busy = 'Asking…') => (can ? reqLead(`mv-ask:${host}`, { lic: 'mv-ask' }, 'mail', label, busy, forHost(host), cls) : '');
  const box = (...x) => `<div class="lic-plan lic-move">${noteHtml(errKey(host))}${x.join('')}${errHtml(errKey(host))}</div>`, row = (...x) => (x.some(Boolean) ? `<div class="acct-actions-row">${x.join('')}</div>` : '');
  if (m && MOVING.includes(m.step)) return { state: 'on its way to your tenant', actions: look, block: box(p(m.words), p(sentence(m.why), 'lic-hint'), m.holdAt ? p(`Email to it has been waiting at its senders since ${timeWords(m.holdAt)}. It arrives when the domain does.`, 'lic-hint') : '') };
  if (m?.step === 'waiting') return { state: 'let go, not started yet', actions: look, block: box(p(`${holder} has let it go. ${m.trying && !(Date.parse(m.startAt) > Date.now()) ? 'PragOptics tries your organization first, and the move starts by itself as soon as that is through.' : `The move starts by itself on ${timeWords(m.startAt)}.`}`), p(sentence(m.why), 'lic-hint'), goodToKnow(m.notes), row(back)) };
  // what the other side's look found that is theirs to do
  const todo = (m?.needs || []).length ? `<div>${p(`${holder} had a look. Before it can move, on your side:`)}<ul class="lic-plan-list">${m.needs.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '';
  if (m?.step === 'asked') return { state: `asked for on ${timeWords(m.askedAt)}`, actions: look, block: box(p(`${m.told ? `${holder} has been emailed.` : `${holder} sees it on its own Licensing tab.`} Nothing changes until they let it go.`), todo, goodToKnow(m.notes), can ? namesHtml(host) : '', row(can && seatsToName().length ? askBtn('Save the addresses', '', 'Saving…') : '', back)) };
  if (m?.step === 'stopped') return { state: `in ${holder}'s Microsoft organization`, actions: look, block: box(p(`The move stopped, and everything is as it was. ${sentence(m.why)}`), todo, p(`${holder} can let it go again once that is out of the way.`, 'lic-hint'), row(back)) };
  // not on PragOptics, or nobody asked yet, or the other side said no
  if (!m && !d.holderHere) return { state: 'in another Microsoft organization', actions: can ? reqIcon(`tn-dom:${host}`, { lic: 'tn-dom-add' }, 'refresh', `Look again where ${host} is`, 'Looking…', forHost(host)) : '',
    block: box(p('Microsoft keeps a domain in one organization at a time, and the one that holds this domain is not on PragOptics. Its administrator removes the domain there: Microsoft 365 admin center, Settings, Domains. Then look again here.')) };
  return { state: `in ${holder}'s Microsoft organization`, actions: '', block: box(
    m?.step === 'declined' ? p(`${holder} did not let it go. You can ask again.`) : '',
    p(`Microsoft keeps a domain in one organization at a time. Ask for it, and ${holder} gets an email. Once they let it go, PragOptics brings it over with its mailboxes and everything in them. An email sent while it moves waits at its sender and arrives afterwards.`),
    can ? namesHtml(host) : p('The owner, or a role with Connect your Microsoft tenant and set up its mail, can ask for it.', 'lic-hint'), row(askBtn('Ask for it with its mail'))) };
}

/* ---------- the account that holds it: a card of its own ---------- */

/** What the look found that nobody has to do anything about, and somebody may want to decide on. */
const goodToKnow = notes => ((notes || []).length ? `<div class="lic-plan"><p class="acct-card-note">Good to know:</p><ul class="lic-plan-list">${notes.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '');
/** Who opens a shared mailbox today, and what becomes of that: the ones who move along open it there too. */
function openedBy(b) {
  if (b.kind !== 'shared') return 'its person';
  if (!b.openedBy || b.openedBy === 'unread') return 'not read just now';
  const along = b.openedBy.along || [], stays = b.openedBy.stays || [];
  return [along.length ? `${along.join(', ')}${stays.length ? '.' : ''}` : '', stays.length ? `${stays.join(', ')} ${stays.length === 1 ? 'stays' : 'stay'} with you and cannot open it there.` : ''].filter(Boolean).join(' ') || 'nobody';
}

function lookHtml(m, look) {
  const boxes = look.mailboxes || [], stays = look.stays || [];
  const address = { head: 'Address', card: false, clip: true, tip: r => r.address, cell: r => `<span class="ev-label-main">${esc(r.address || r.name)}</span>` };
  const inTheWay = (look.blocks || []).map(b => `<li>${b.side === 'from' ? '' : `<strong>For ${esc(m.other)}:</strong> `}${esc(b.words)}</li>`).join('');
  const starts = look.startAt && Date.parse(look.startAt) - Date.now() > 10 * 60000
    ? `Once you let it go, it starts by itself on ${timeWords(look.startAt)}${boxes.length ? ', late in the evening, when the fewest emails are written' : ''}.${look.settledAt ? ' Its DNS has been in the new place for two days then, so no email sent on the old way comes back to its sender.' : ''}`
    : 'Once you let it go, it starts within a few minutes.';
  // one list, two groups with columns of their own: the List and Cards switch stands there once
  const groups = [
    { key: 'moves', heading: 'What moves, with everything in it', rows: boxes, columns: [address, { head: 'Kind', cell: b => (b.kind === 'shared' ? 'Shared mailbox' : "A person's mailbox") }, { head: 'Holds', cell: b => esc(`${b.size}, ${num(b.items)} ${Number(b.items) === 1 ? 'item' : 'items'}`) }, { head: 'Also answers to', cell: b => esc((b.others || []).join(', ') || 'nothing else') }, { head: 'Opened by', cell: b => esc(openedBy(b)) }] },
    { key: 'stays', heading: 'What stays with you', rows: stays, columns: [address, { head: 'Why', wide: () => true, cell: r => esc(r.why) }] }
  ].filter(g => g.rows.length);
  return `${groups.length ? listHost('move-mailboxes', () => recordListHtml({ name: 'move-mailboxes', noun: 'mailboxes', title: r => esc(r.address || r.name), groups })) : ''}
    ${!boxes.length ? p('No mailbox is on it. The domain moves by itself.') : p('What is in a mailbox moves: its emails, calendar, contacts, tasks and notes. Its settings do not: rules, signatures, automatic replies and who a calendar is shared with are set again in the new one. The items are Microsoft\'s own count, hidden entries of its own included; the copy counts what you see in the folders, so its number is lower.')}
    ${boxes.length ? p('Anything in your organization that sends email as one of these addresses, such as a Power Automate flow or a printer, can no longer do so once the domain has left. Give it another sender before then.') : ''}
    ${inTheWay ? `<div class="lic-plan"><p class="acct-card-note">Before it can move:</p><ul class="lic-plan-list">${inTheWay}</ul></div>` : p(starts)}
    ${goodToKnow(look.notes)}`;
}
function cardOf(m) {
  const look = lc.moveLook?.[m.host] || null, host = m.host, key = errKey(host), can = m.can || {};
  const btn = (k, action, icon, label, busy, cls = '') => reqLead(`mv-${k}:${host}`, { lic: action }, icon, label, busy, forHost(host), cls);
  const no = can.decline ? btn('no', 'mv-decline', 'x', 'No', 'Saying no…') : '';
  let line = '', body = '', actions = '', open = true, brief = 'waits for your answer';
  if (can.letGo) {
    line = m.step === 'stopped' ? `The move stopped, and everything is as it was. ${sentence(m.why)}` : m.step === 'declined' ? 'You said no. You can still let it go.' : 'It is in your Microsoft organization. Nothing changes until you let it go.';
    body = look ? lookHtml(m, look) : p(`${m.other} has a Microsoft organization of its own now and wants its domain there, with its mail. See first what would move and what stays with you.`);
    const ready = look && !(look.blocks || []).length;
    actions = `${btn('look', 'mv-look', 'eye', look ? 'Look again' : 'See what moves', 'Reading both organizations, up to a minute…', ready ? '' : 'btn-primary')}${ready ? btn('go', 'mv-letgo', 'check', 'Let it go', 'Letting it go…', 'btn-primary is-risky') : ''}${no}`;
    open = m.step !== 'declined'; if (!open) brief = 'you said no'; else if (m.step === 'stopped') brief = 'stopped, nothing changed';
  } else if (m.step === 'waiting') {
    brief = 'let go'; line = can.startNow ? `You let it go. It starts by itself on ${timeWords(m.startAt)}.` : m.trying ? `You let it go. PragOptics tries ${m.other}'s organization first, and the move starts by itself as soon as that is through.` : 'You let it go. It starts within a few minutes.';
    body = `${p(sentence(m.why), 'lic-hint')}${teamsHtml(m)}${can.startNow ? p(m.settledAt ? `You can start it now. What that risks: an email from a mail server that still uses the old DNS comes back to its sender. By ${timeWords(m.settledAt)} no server does any more.` : 'You can start it now. It only waits for the evening, when the fewest emails are written.', 'lic-hint') : ''}`;
    actions = `${can.startNow ? btn('now', 'mv-now', 'play', 'Start now', 'Starting…') : ''}${can.notYet ? btn('notyet', 'mv-notyet', 'undo', 'Not yet', 'Taking it back…') : ''}`;
  } else if (MOVING.includes(m.step)) {
    brief = 'on its way'; line = m.words; body = `${p(sentence(m.why), 'lic-hint')}${teamsHtml(m)}${m.holdAt ? p(`Email to it has been waiting at its senders since ${timeWords(m.holdAt)}. None of it is lost.`, 'lic-hint') : ''}`;
    actions = btn('again', 'mv-again', 'refresh', 'See where it stands', 'Looking…');
  } else {
    open = !m.copiedAt && !!m.openedAt; brief = open ? 'being copied' : 'moved';
    line = m.openedAt ? copyWords(m) : `It is in ${m.other}'s organization since ${timeWords(m.doneAt)}.`;
    body = p(m.openedAt && !m.copiedAt ? 'Leave the old accounts and their licenses as they are until everything has been copied.' : "The old accounts are still in your organization with everything in them, under its own name. When nobody needs them any more, take their licenses off in the Microsoft 365 admin center.");
    actions = m.copiedAt || !m.openedAt ? '' : btn('again', 'mv-again', 'refresh', 'See where it stands', 'Looking…');
  }
  return cardHtml({ key: `move:${host}`, icon: 'globe', title: can.letGo || m.step === 'waiting' ? `${esc(m.other)} asks for ${esc(host)}` : `${esc(host)} moves to ${esc(m.other)}`, summary: esc(brief), open, startOpen: open,   // the one card the tab leads with while there is something to answer or to follow
    body: `${noteHtml(key)}${heroHtml({ title: esc(host), line: esc(line) })}${body}${errHtml(key)}${actions ? `<div class="acct-actions-row">${actions}</div>` : ''}` });
}
/** For the holder, once it has let the domain go: whether the license with Teams may go already (Microsoft changes a Teams address only while it is on). */
const teamsHtml = m => (!m.teams?.who ? '' : p(m.teams.offAt
  ? `The Teams address of ${m.teams.who} is off ${m.host} since ${timeWords(m.teams.offAt)}. The license with Teams may go now. A mailbox still needs a license for email until everything has been copied.`
  : `The Teams address of ${m.teams.who} is being taken off ${m.host}. Keep the license with Teams until this card says it is off.`));
/** One card for each domain somebody asks this account for, and for each that has left it lately. */
export function askedForHtml() {
  const lately = m => m.step !== 'done' || Date.now() - Date.parse(m.doneAt || 0) < 30 * 86400000;
  return (lc.moves || []).filter(m => m.side === 'from' && lately(m)).map(cardOf).join('');
}

/* ---------- the presses ---------- */

/** One press: its answer stands on the card and is brought into view, also when the card is shorter after it. */
const press = (host, k, word, body, fallback, said) => { saidAtRow(errKey(host), host); return send(`mv-${k}:${host}`, word, async () => {
  try {
    const r = await call(at(host), 'POST', body);
    if (r?.move?.step === 'withdrawn') lc.moves = (lc.moves || []).filter(m => !(m.host === host && m.side === 'to')); else take(r?.move);
    setNote(errKey(host), typeof said === 'function' ? said(r?.move || {}) : said);
  } catch (ex) { if (Array.isArray(ex?.data?.blocks)) lc.moveLook = { ...lc.moveLook, [host]: { ...(lc.moveLook?.[host] || {}), blocks: ex.data.blocks } }; throw ex; }
}, { errKey: errKey(host), fallback }); };

/** Handles a data-lic-action of a move; false when it is not one. */
export function moveAction(a, btn) {
  if (!String(a).startsWith('mv-')) return false;
  const host = String(btn.dataset.host || '');
  if (!host || lc.busy) return true;
  if (a === 'mv-ask') {
    const people = {};
    for (const s of seatsToName()) { const id = nameId(s.userId), name = String(kept(id, nameNow(s))).trim().toLowerCase().replace(/@.*$/, ''); if (name) people[`${name}@${host}`] = s.userId; }
    const again = mine(host, 'to')?.step === 'asked';
    press(host, 'ask', again ? 'Saving…' : 'Asking…', { action: 'ask', people }, again ? 'The addresses could not be saved.' : 'It could not be asked for.', again ? 'The addresses are saved.' : `You asked for ${host}.`);
  } else if (a === 'mv-withdraw') { if (armed(btn, 'Take it back?', { keep: 'Keep asking' })) press(host, 'back', 'Taking it back…', { action: 'withdraw' }, 'It could not be taken back.', 'You took it back. Nothing was changed.');
  } else if (a === 'mv-look') send(`mv-look:${host}`, 'Reading both organizations, up to a minute…', async () => { const r = await st.D.apiFetch(url(at(host))); lc.moveLook = { ...lc.moveLook, [host]: r?.move || {} }; take(r?.move && { ...mine(host, 'from'), ...r.move, side: 'from' }); }, { errKey: errKey(host), fallback: 'The two organizations could not be read right now. Try again in a minute.' });
  else if (a === 'mv-letgo') { if (armed(btn, 'Let it go?', { keep: 'Keep it for now' })) press(host, 'go', 'Letting it go…', { action: 'letgo' }, 'It could not be let go.', m => `${m.other} sees on its own page that you let it go.`);
  } else if (a === 'mv-now') { if (armed(btn, 'Start now?', { keep: 'Wait for its time' })) press(host, 'now', 'Starting…', { action: 'letgo', at: 'now' }, 'It could not be started.', 'Its start is now.');
  } else if (a === 'mv-notyet') press(host, 'notyet', 'Taking it back…', { action: 'notyet' }, 'It could not be taken back.', 'Taken back. Nothing was changed.');
  else if (a === 'mv-decline') { if (armed(btn, 'Say no?', { keep: 'Leave it open' })) press(host, 'no', 'Saying no…', { action: 'decline' }, 'That could not be said.', m => `${m.other} sees your answer on its own page.`);
  } else if (a === 'mv-again') send(btn.dataset.licKey || `mv:${host}`, 'Looking…', async () => { await loadMoves(); if (!mine(host, 'from')) await st.load(); }, { errKey: errKey(host), fallback: 'It could not be read right now.' });
  else return false;
  return true;
}
