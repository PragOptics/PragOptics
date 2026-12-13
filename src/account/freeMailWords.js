// src/account/freeMailWords.js
//
// FREE MAIL, IN WORDS (PO-0121; Cameron 2026-12-08, 2026-12-12 and 2026-12-13): what the Mail card tells a Free owner about
// the email their automations send them (from PragOptics, to them alone, at the address they signed up with, never from their
// own domain, with no switch and no waiting), what the operator's Tenants desk says about each Free environment's mail, and
// the Overview's card of the Free mailers (the Microsoft tenants the platform owns that send it). The server is the judge
// (auth/environmentMailers.js, auth/freeMailboxes.js, auth/freeMailers.js); these are its answers in words. Pure: data in,
// words and HTML out, escaped with the caller's escaper. No DOM, no fetch.

/** Why an email was held, in words; the share is the account's day. */
export function heldWords(reason, share = 20) {
  if (reason === 'environment-day') return `today's ${Number(share) || 0} were already sent`;
  if (reason === 'free-mailer-day') return "PragOptics' Free mail reached its limit for today";
  if (reason === 'no-free-mailer') return 'no PragOptics mailbox was available';
  if (reason === 'subscribed') return 'your account subscribed, so it was not sent from PragOptics';
  if (reason === 'no-mailer') return 'there is no mailer';
  return 'it was held';
}

/** The Mail card's part for a Free owner with no mailer of their own: where their email comes from, today, what was held; '' for anyone else. No button: it works without one. */
export function freeMailPartHtml(n, e) {
  if (!n || n.free !== true || n.ownMailer === true) return '';
  const share = Number(n.share) || 0;
  const head = '<h4 class="acct-card-sub ev-mail-sub">Email from PragOptics</h4>';
  const what = '<p class="lic-hint">On the Free plan, your forms, approvals and other automations email you, and only you, at the address you signed up with. It comes from a PragOptics address, never from your own domain. To send from your own domain or to your team, subscribe and make a mailer.</p>';
  const today = Number(n.today) || 0;
  const state = n.address
    ? `<p class="ev-notice-state">It comes from <code>${e(n.address)}</code>. Today: ${today} of ${share}.</p>`
    : `<p class="ev-notice-state">Your PragOptics address is made the first time something needs to email you.${today ? ` Today: ${today} of ${share}.` : ''}</p>`;
  const held = Array.isArray(n.held) && n.held.length
    ? `<p class="lic-hint">Held, not emailed: ${n.held.slice(-5).reverse().map(h => `${e(h.subject || 'An email')} (${e(heldWords(h.held, share))})`).join('; ')}.</p>`
    : '';
  return `${head}${what}${state}${held}`;
}

const freeTier = (tier) => ['free', '', 'none'].includes(String(tier || '').toLowerCase());
/** The words for an environment's Free mail on the Tenants desk, from its row (adminTenants freeMail); '' for a paid one with no mailbox. */
function freeMailWords(t) {
  const f = t && t.freeMail;
  if (!f || (!f.address && !freeTier(t.tier))) return '';
  if (!f.address) return 'Free mail: no mailbox yet';
  const held = Number(f.held) || 0;
  return `Free mail ${Number(f.today) || 0} of ${Number(f.share) || 0} today${held ? `, ${held} held` : ''}`;
}
/** The Tenants table's line under the plan: today out of the day's share and how many were held, the mailbox in its tooltip. */
export function freeMailLine(t, e) {
  const w = freeMailWords(t);
  if (!w) return '';
  return `<span class="ev-label-sub"${t.freeMail.address ? ` title="${e(t.freeMail.address)}"` : ''}>${e(w)}</span>`;
}
/** The Tenants cards' Free mail fact: the mailbox itself, then today and what was held; a paid environment says so. */
export function freeMailCell(t, e) {
  const w = freeMailWords(t);
  if (!w) return t && freeTier(t.tier) ? 'Not read yet' : 'Not on the Free plan';
  return t.freeMail.address ? `<code>${e(t.freeMail.address)}</code><br>${e(w)}` : e(w);
}

/** The Overview's card of the Free mailers, for the platform owner: each one's day against its stop, its state, its owner mailboxes. statCard escapes what it is given. */
export function freeMailersCardHtml(d, { statCard }) {
  const list = Array.isArray(d && d.freeMailers) ? d.freeMailers : [];
  const head = '<h3 class="adm-card-h">Free mailers</h3><p class="adm-note">The Microsoft tenants the platform owns that send Free accounts\' email to their owners. Each stops at 90% of Microsoft\'s limit for its age; Needs attention says when to create the next.</p>';
  if (!list.length) return `<div class="adm-card">${head}<p class="adm-empty">None yet. Create the first from its item in Needs attention; until then nothing is emailed to Free owners.</p></div>`;
  const cards = list.map(f => {
    const share = Number(f.share) || 0, full = Number(f.fullLimit) || 0, boxes = Number(f.mailboxes) || 0;
    const limit = share < 1 ? `${Math.round(share * 100)}% of its ${full.toLocaleString('en-US')} limit while it is new` : `its full limit of ${full.toLocaleString('en-US')}`;
    return statCard(f.today == null ? '?' : `${f.today} of ${f.stop}`, `Free mailer ${f.n}: today`, `${f.ready ? 'Ready' : f.state}. ${f.domain}, ${boxes} owner mailbox${boxes === 1 ? '' : 'es'}, ${limit}.`, f.ready ? '' : 'amber');
  }).join('');
  return `<div class="adm-card">${head}<div class="adm-stat-grid">${cards}</div></div>`;
}
