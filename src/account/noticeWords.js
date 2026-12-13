// src/account/noticeWords.js
//
// FREE NOTICES, IN WORDS (PO-0121; Cameron 2026-12-08 and 2026-12-12): what the Mail card says to a Free owner about
// notices by email (from PragOptics, to them alone, at the address they signed up with, never from their own domain), and
// what the platform owner's Notifications desk says about each notice tenant. The server is the judge (auth/
// environmentMailers.js, auth/noticeTenants.js); these are its rules in words. Pure: data in, words and HTML out, escaped
// with the caller's escaper. No DOM, no fetch.

/** Why a notice was held, in words; the share is the environment's day. */
export function heldWords(reason, share = 20) {
  if (reason === 'environment-day') return `today's ${Number(share) || 0} were already sent`;
  if (reason === 'tenant-day') return "PragOptics' notice mail reached its limit for today";
  if (reason === 'no-notice-tenant') return 'the notice mailbox was not available';
  return 'it was held';
}

/** The Mail card's Notices part for a Free owner with no mailer of their own; '' for anyone else. */
export function noticesPartHtml(n, e, { busy = false } = {}) {
  if (!n || n.free !== true || n.ownMailer === true) return '';
  const share = Number(n.share) || 0;
  const head = '<h4 class="acct-card-sub ev-mail-sub">Notices by email</h4>';
  const what = '<p class="lic-hint">On the Free plan, your forms, approvals and other automations can email you, and only you, at the address you signed up with. Notices come from a PragOptics address, never from your own domain.</p>';
  const today = n.today == null ? '' : ` Today: ${Number(n.today) || 0} of ${share}.`;
  const state = n.on
    ? `<p class="ev-notice-state">On. Notices come from <code>${e(n.address)}</code>.${today}</p>`
    : '<p class="ev-notice-state">Off. Nothing is emailed to you; your forms still store every message.</p>';
  const dis = busy ? ' disabled' : '';
  const button = n.on
    ? `<button type="button" class="btn ghost sm" data-action="mail-notices-off"${dis}>Turn off</button>`
    : `<button type="button" class="btn sm" data-action="mail-notices-on"${dis}>Turn on</button>`;
  const held = Array.isArray(n.held) && n.held.length
    ? `<p class="lic-hint">Held, not emailed: ${n.held.slice(-5).reverse().map(h => `${e(h.subject || 'A notice')} (${e(heldWords(h.held, share))})`).join('; ')}.</p>`
    : '';
  return `${head}${what}${state}<p>${button}</p>${held}`;
}

/** A notice tenant's age in whole days, from Microsoft's record of when it was made. */
export function ageWords(createdDateTime, now = new Date()) {
  const t = Date.parse(createdDateTime || '');
  if (!Number.isFinite(t)) return 'age not read yet';
  const d = Math.floor((now.getTime() - t) / 86400000);
  return `${d} day${d === 1 ? '' : 's'} old`;
}

const plural = (n, one, many) => `${Number(n) || 0} ${Number(n) === 1 ? one : many}`;

/** The desk's columns for the notice tenants (recordList.js): every cell escaped here. */
export function noticeTenantColumns(e, now = new Date()) {
  return [
    { head: 'Tenant', cell: t => `<code>${e(t.tenantId)}</code>`, clip: true, tip: t => t.tenantId || '' },
    { head: 'Age', cell: t => `${e(ageWords(t.createdDateTime, now))}, ${Math.round((Number(t.share) || 0) * 100)}% of its limit` },
    { head: 'Today', cell: t => `${Number(t.today) || 0} of ${Number(t.stop) || 0} (stops at 90% of ${Number(t.fullLimit) || 0})` },
    { head: 'Licenses', cell: t => `${e(plural(t.licenses, 'license', 'licenses'))}, ${e(plural(t.mailboxes, 'owner mailbox', 'owner mailboxes'))}` },
    { head: 'Approvals', cell: t => `${t.graphConsentAt ? 'Graph app approved' : 'Graph app not approved'}; ${t.runtimeConsentAt ? 'Exchange runtime approved' : 'Exchange runtime not approved'}` },
    { head: 'Domain', cell: t => `${e(t.domain)} ${t.domainVerified ? 'verified' : 'not verified'}` },
    { head: 'State', cell: t => `${t.ready ? 'Ready for owner mailboxes' : 'Not ready'}${t.checkNote ? `<br><span class="adm-note">${e(t.checkNote)}</span>` : ''}` }
  ];
}

/** Each tenant's actions: Check, and Microsoft's two approval pages (Cameron's step 3), opened in a new tab. */
export function noticeTenantActions(e) {
  return t => [
    `<button type="button" class="btn sm" data-nt-action="check" data-value="${e(t.tenantId)}">Check</button>`,
    t.approvals?.graph ? `<a class="btn ghost sm" href="${e(t.approvals.graph)}" target="_blank" rel="noopener">Approve the Graph app</a>` : '',
    t.approvals?.runtime ? `<a class="btn ghost sm" href="${e(t.approvals.runtime)}" target="_blank" rel="noopener">Approve the Exchange runtime</a>` : ''
  ].filter(Boolean).join(' ');
}
