// src/account/notifyWords.js
//
// NOTIFY AND PLATFORM MAIL, IN WORDS (PO-0121, PO-0137, PO-0106; Cameron 2026-12-13, "THE WHOLE PLAN"). What the Mail card
// tells an owner about notices from PragOptics (which way theirs go, where they come from, today against the day's share,
// what was held, a failed delivery), what the operator's Tenants desk says about each environment's Notify, the Overview's
// card of the mail tenants (the Microsoft tenants the platform owns that send: Notify for Free accounts' notices, Platform
// mail for the platform's own email), and the Licensing tab's lines for a domain that is not ready for mail yet. The
// server is the judge (auth/environmentMailers.js, auth/notifyOwners.js, auth/mailTenants.js, auth/mailReadiness.js);
// these are its answers in words. Pure: data in, words and HTML out, escaped with the caller's escaper. No DOM, no fetch.

const CENTRAL = 'America/Chicago';
/** A day in words, in US Central: "January 19, 2027". */
function dayWords(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { timeZone: CENTRAL, month: 'long', day: 'numeric', year: 'numeric' });
}
/** A day and time in words, in US Central: "December 20, 2026 at 8:05 AM Central". */
export function timeWords(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${dayWords(iso)} at ${d.toLocaleTimeString('en-US', { timeZone: CENTRAL, hour: 'numeric', minute: '2-digit' })} Central`;
}

/** Why an email was held, in words; the share is the account's day. */
export function heldWords(reason, share = 20) {
  if (reason === 'environment-day') return `today's ${Number(share) || 0} were already sent`;
  if (reason === 'notify-day') return 'PragOptics had reached its sending limit';
  if (reason === 'subscribed') return 'your own mailer sends your notices now, so it was not sent from PragOptics';
  if (reason === 'unconfirmed') return 'Microsoft never confirmed it took it, so it was not sent a second time';
  if (reason === 'bounced') return 'your address did not take the email before it';
  if (reason === 'no-mailer') return 'there is no mailer';
  return 'it was held';
}

/** Which way an account's notices go, from the route's answer; a route that does not say yet (before this build) reads a Free account with no mailer as Notify. */
function modeOf(n) {
  if (!n) return 'none';
  if (n.mode) return String(n.mode);
  return n.free === true && n.ownMailer !== true ? 'notify' : 'none';
}

/** The Mail card's part about notices from PragOptics: status only, no button. '' for an account its own mailer carries, or one with none. */
export function noticePartHtml(n, e) {
  const mode = modeOf(n);
  if (mode !== 'notify' && mode !== 'carry' && mode !== 'backup') return '';
  const share = Number(n.share) || 0, today = Number(n.today) || 0;
  const held = Array.isArray(n.held) && n.held.length
    ? `<p class="lic-hint">Held, not emailed: ${n.held.slice(-5).reverse().map(h => `${e(h.subject || 'An email')} (${e(heldWords(h.held, share))})`).join('; ')}.</p>`
    : '';
  if (mode === 'backup') {
    const until = dayWords(n.backupUntil);
    return `<h4 class="acct-card-sub ev-mail-sub">Email from PragOptics</h4><p class="lic-hint">Your notices go from your own mailer now. PragOptics keeps its address for you${until ? ` until ${e(until)}` : ' for 30 days'}, and uses it only for a notice your mailer could not send.</p>${held}`;
  }
  const head = mode === 'carry' ? '<h4 class="acct-card-sub ev-mail-sub">Email from PragOptics, until your mailer has sent its test</h4>' : '<h4 class="acct-card-sub ev-mail-sub">Email from PragOptics</h4>';
  const what = mode === 'carry'
    ? '<p class="lic-hint">Your forms, approvals and other automations still email you, and only you, from PragOptics. Send a test from your mailer below and your notices move to it; from then on they go from your own mailer only.</p>'
    : '<p class="lic-hint">On the Free plan, your forms, approvals and other automations email you, and only you, at the address you signed up with. They come from PragOptics, never from your own domain. To send from your own domain or to your team, subscribe and make a mailer.</p>';
  const state = n.address
    ? `<p class="ev-notice-state">They come from <code>${e(n.address)}</code>. Today: ${today} of ${share}.</p>`
    : `<p class="ev-notice-state">The address they come from shows here once the first one is sent.${today ? ` Today: ${today} of ${share}.` : ''}</p>`;
  const bounced = n.bounced === true
    ? '<p class="acct-card-note ev-note is-bad">Your address did not take the last email from PragOptics, so nothing is emailed to it for now; it is tried again a week after that email. If the address is wrong, change it on your profile.</p>'
    : '';
  return `${head}${what}${state}${bounced}${held}`;
}

const freeTier = (tier) => ['free', '', 'none'].includes(String(tier || '').toLowerCase());
/** The words for an environment's Notify on the Tenants desk, from its row (adminTenants notify); '' for one Notify does not carry. */
function notifyWords(t) {
  const f = t && t.notify;
  if (!f) return '';
  const mode = String(f.mode || '');
  if (mode === 'backup') return 'Notify kept as a backup';
  if (mode !== 'notify' && mode !== 'carry') return '';
  if (!f.address) return 'Notify: nothing sent yet';
  const held = Number(f.held) || 0;
  const name = `Notify${Number(f.notify) > 1 ? ` ${Number(f.notify)}` : ''}`;
  const count = `${Number(f.today) || 0} of ${Number(f.share) || 0} today${held ? `, ${held} held` : ''}${f.bouncedAt ? ', address bounced' : ''}`;
  return mode === 'carry' ? `${name}, carried over until its mailer is proven: ${count}` : `${name} ${count}`;
}
/** The Tenants table's line under the plan: today out of the day's share and how many were held, the sender in its tooltip. */
export function notifyLine(t, e) {
  const w = notifyWords(t);
  if (!w) return '';
  return `<span class="ev-label-sub"${t.notify.address ? ` title="${e(t.notify.address)}"` : ''}>${e(w)}</span>`;
}
/** The Tenants cards' Notify fact: the sender, then today and what was held; an environment Notify does not carry says why. */
export function notifyCell(t, e) {
  const w = notifyWords(t);
  if (w) return t.notify.address ? `<code>${e(t.notify.address)}</code><br>${e(w)}` : e(w);
  const mode = String(t?.notify?.mode || '');
  if (mode === 'own') return 'Its own mailer';
  if (mode === 'none') return 'None';
  return t && t.notify ? 'None' : 'Not read yet';
}

/** The tile of the platform's own emails that wait now: null is a line that could not be read, and undefined a server without one. */
function lineTile(line, statCard) {
  if (line === undefined) return '';
  const tile = (n, hint, tone) => statCard(n, 'Platform email waiting', hint, tone);
  if (!line) return tile('?', 'Could not be read just now.', '');
  const n = Number(line.waiting) || 0, codes = Number(line.codes) || 0, since = timeWords(line.oldestAt);
  if (!n) return tile(0, 'One that cannot go right away waits here and goes by itself, sign-in codes first.', '');
  if (n === 1) return tile(1, `${codes ? 'A sign-in code, since' : 'Since'} ${since}. It goes by itself.`, 'amber');
  const first = !codes ? '' : codes === 1 ? '1 is a sign-in code, which goes first. ' : `${codes.toLocaleString('en-US')} are sign-in codes, which go first. `;
  return tile(`${n.toLocaleString('en-US')}${line.more ? ' or more' : ''}`, `${first}The oldest since ${since}. They go by themselves.`, 'amber');
}

/**
 * The Overview's card of the mail tenants, for the platform owner: what each one sent in its last 24 hours against its stop
 * (Microsoft counts a tenant over a sliding 24 hours, not a calendar day), where it sends from and its state, and the
 * mailbox the platform sent from before. On dev (`d.dev`) it is what dev itself sends from Platform mail. Both say how many
 * of the platform's own emails wait in its line (`d.line`, PO-0181). A Notify sends from each Free owner's own mailbox and shows how many it holds;
 * Platform mail sends from its one no-reply mailbox. statCard escapes what it is given; `e` escapes the rest.
 */
export function mailTenantsCardHtml(d, { statCard, e }) {
  const list = Array.isArray(d && d.tenants) ? d.tenants : [];
  const waits = lineTile(d && d.line, statCard), grid = (tiles) => (tiles ? `<div class="adm-stat-grid">${tiles}</div>` : '');
  if (d && d.dev) {
    const cards = list.map(f => statCard(f.last24 == null ? '?' : `${f.last24} of ${f.stop}`, `${f.name}: last 24 hours`, `Sending from ${f.sender}, up to ${f.minute} a minute.`, '')).join('');
    return `<div class="adm-card"><h3 class="adm-card-h">Platform mail on dev</h3><p class="adm-note">Dev sends its email from the same address as live, on a count of its own. It has no Notify and no old mailbox behind it: an email that cannot go right away waits and goes by itself.</p>${cards ? '' : '<p class="adm-empty">Microsoft did not name the tenant dev sends from, so dev sends no email now.</p>'}${grid(cards + waits)}</div>`;
  }
  const old = (d && d.old) || {};
  const head = '<h3 class="adm-card-h">Notify and Platform mail</h3><p class="adm-note">The Microsoft tenants the platform owns that send email. Notify sends Free accounts\' notices to their owners, each from the owner\'s own mailbox; Platform mail sends the platform\'s own email. Each sends only once the platform has verified its SPF, DKIM and DMARC, and stops at 90% of Microsoft\'s limit for its age over any 24 hours. DNSSEC on pragoptics.com holds no mail: if the registry shows it off, Needs attention says so, and closes that by itself once it is on. Needs attention also says when to create the next.</p>';
  const was = e(old.address || 'no-reply@pragoptics.com');
  const oldLine = old.retiredAt
    ? `<p class="adm-note">The mailbox the platform sent from before, ${was} in the Bridges Industrial tenant, was retired on ${e(dayWords(old.retiredAt))}; the platform never sends from it.</p>`
    : old.lastUsedAt ? `<p class="adm-note">${was}, the mailbox the platform sent from before, last sent on ${e(timeWords(old.lastUsedAt))}.</p>` : '';
  if (!list.length) return `<div class="adm-card">${head}<p class="adm-empty">None yet. Create Notify from its item in Needs attention when it appears; until then nothing is emailed to Free owners, and the platform's own email goes from ${was} as it always has.</p>${grid(waits)}${oldLine}</div>`;
  const cards = list.map(f => {
    const share = Number(f.share) || 0, full = Number(f.fullLimit) || 0;
    const limit = share < 1 ? `at ${Math.round(share * 100)}% of its ${full.toLocaleString('en-US')} limit while it is new` : `at its full limit of ${full.toLocaleString('en-US')}`;
    const boxes = Number(f.mailboxes) || 0;
    const from = f.kind === 'notify' || !f.sender
      ? `each Free owner's own mailbox on ${f.domain} (${boxes} made)`
      : f.sender;
    const hint = f.ready ? `Sending from ${from}, ${limit}.` : `Not sending yet: ${f.state}. ${from}, ${limit}.`;
    return statCard(f.last24 == null ? '?' : `${f.last24} of ${f.stop}`, `${f.name}: last 24 hours`, hint, f.ready ? '' : 'amber');
  }).join('');
  const reports = String((list.find(f => f.reports) || {}).reports || '');
  const reportsLine = reports ? `<p class="adm-note">DMARC reports arrive at ${e(reports)}: each mail company's daily list of who sent email as pragoptics.com, and whether it passed.</p>` : '';
  return `<div class="adm-card">${head}${grid(cards + waits)}${reportsLine}${oldLine}</div>`;
}

/**
 * The Licensing tab's lines under a domain whose mail is switched and that is not ready for mail yet (PO-0106): what it waits
 * on, each record to add with its own Copy, and Check. '' when it is ready, or when the server says nothing about readiness.
 * `checkBtn(host)` and `copyBtn(id)` are the page's own buttons; `can` is whether this person may manage domains and mail.
 */
export function mailReadyHtml(host, r, { e, can, checkBtn, copyBtn }) {
  if (!r || r.ready === true) return '';
  const id = (i) => `licReady-${String(host).replace(/[^a-z0-9]/gi, '-')}-${i}`;
  const why = r.why ? `<p class="lic-hint">${e(r.why)}</p>` : '<p class="lic-hint">PragOptics is turning on DKIM and checking DMARC for this domain. A mailbox can be made on it once that is done.</p>';
  const records = (Array.isArray(r.records) ? r.records : []).map((x, i) => `
        <div class="lic-txt">
          <p class="lic-hint"><span class="ev-code">${e(x.type)}</span> <code>${e(x.name)}</code></p>
          <div class="lic-pw-row"><input class="acct-input ev-code" id="${e(id(i))}" type="text" readonly value="${e(x.target || x.value || '')}" autocomplete="off" spellcheck="false">${copyBtn(id(i))}</div>
        </div>`).join('');
  return `${why}${records}${can ? `<div class="acct-actions-row">${checkBtn(host)}</div>` : ''}`;
}

const PROTECTIONS = [['spf', 'SPF'], ['dkim', 'DKIM'], ['dmarc', 'DMARC'], ['dnssec', 'DNSSEC']];
/**
 * A domain's four protections, for its owner's own page (PO-0200; Cameron, 2026-12-25), as the server read them
 * (auth/mailReadiness.js protections): each with where it stands, then what there is to do for the ones that are not right,
 * where the DMARC reports go and when it was read. DKIM is PragOptics' own to turn on and mail never waits for DNSSEC, so
 * neither is shown as a fault. `check` is the button that reads them again. '' for a server that does not say yet.
 */
export function protectHtml(p, e, check = '') {
  if (!p) return '';
  const tag = ([k, name]) => {
    const x = p[k] || { state: 'unread' }, policy = k === 'dmarc' && x.state === 'on' ? (x.policy === 'none' ? ', only watching' : x.policy ? `, ${x.policy}` : '') : '';
    const words = x.state === 'on' ? `on${policy}` : x.state === 'unread' ? 'not read' : k === 'spf' || k === 'dmarc' ? 'to fix' : 'not on yet';
    return `<span class="acct-tag ${x.state === 'on' ? (x.why ? 'is-pending' : 'is-verified') : x.state === 'unread' ? '' : k === 'spf' || k === 'dmarc' ? 'is-bad' : 'is-pending'}">${e(`${name} ${words}`)}</span>`;
  };
  const todo = PROTECTIONS.filter(([k]) => p[k]?.why).map(([k, name]) => `<p class="lic-hint"><strong>${name}:</strong> ${e(p[k].why)}</p>`).join('');
  const reports = (p.dmarc?.reports || []).filter(Boolean);
  return `<div class="lic-protect">${PROTECTIONS.map(tag).join(' ')}${check}</div>${todo}<p class="lic-hint">${reports.length ? `DMARC reports go to ${e(reports.join(', '))}. ` : ''}Read on ${e(timeWords(p.at))}.</p>`;
}

/** The seat check's sentence for seats that wait for a domain (PO-0106): never a license shortage. '' for none. */
export function seatWaitWords(n) {
  const k = Number(n) || 0;
  if (!k) return '';
  return `${k} ${k === 1 ? 'seat waits' : 'seats wait'} for a domain of yours to be ready for mail (Your domains, above)`;
}
