// src/account/domainFamilies.js
//
// ONE CONTAINER PER DOMAIN FAMILY (Cameron 2026-11-02: "i see two cards, with two domains, that are the same domain
// name or family ... anything around it, a subdomain, or anything should be under one container, that nests the
// specifics under"). The Domains card used to draw one card per connected name, so bridgesindust.com and
// www.bridgesindust.com read as two domains. To a person they are one domain, and www is expected to just work.
//
// A family is the shortest connected name every other name in it ends with: www.bridgesindust.com and
// shop.bridgesindust.com nest under bridgesindust.com. A name whose parent is not connected is its own family
// (shop.example.com alone stays shop.example.com). No public-suffix list is consulted: the rows themselves say
// what the family is, which is also what the person connected.
//
// Pure: rows in, families out. environment.js draws them.

const S = v => String(v == null ? '' : v).trim().toLowerCase().replace(/\.$/, '');

/** True when `host` is `parent` or a name under it (a.b.c under b.c, never b.c under a.b.c, never xb.c under b.c). */
export function isUnder(host, parent) {
  const h = S(host), p = S(parent);
  return !!h && !!p && (h === p || h.endsWith('.' + p));
}

/** The connected name that is `host`'s family head: the shortest connected name it sits under (itself when none). */
export function familyHeadOf(host, hosts) {
  const h = S(host);
  let head = h;
  for (const other of hosts || []) {
    const o = S(other);
    if (o !== h && isUnder(h, o) && o.length < head.length) head = o;
  }
  return head;
}

/**
 * Group domain rows into families: [{ host, primary, names, rows }], in the order the heads first appear.
 *   host     the family's name (the apex when it is connected)
 *   primary  the row named `host` when it is connected, else the first row of the family
 *   names    the other rows, shortest name first
 *   rows     every row of the family, primary first
 */
export function familiesOf(rows) {
  const list = (rows || []).filter(r => r && r.host);
  const hosts = list.map(r => r.host);
  const byHead = new Map();
  for (const r of list) {
    const head = familyHeadOf(r.host, hosts);
    if (!byHead.has(head)) byHead.set(head, []);
    byHead.get(head).push(r);
  }
  const out = [];
  for (const [host, members] of byHead) {
    const primary = members.find(r => S(r.host) === host) || members[0];
    const names = members.filter(r => r !== primary).sort((a, b) => S(a.host).length - S(b.host).length || S(a.host).localeCompare(S(b.host)));
    out.push({ host, primary, names, rows: [primary, ...names] });
  }
  return out;
}

/** The names of a family that serve a website right now (the row's own serve, and a companion www a row carries). */
export function liveHostsOf(family) {
  const out = [];
  for (const r of family.rows || []) {
    const s = r && r.serve;
    if (s && s.status === 'SERVING') {
      out.push(S(r.host));
      if (s.www && s.www.status === 'SERVING' && s.www.host) out.push(S(s.www.host));
    }
  }
  return [...new Set(out)];
}

/** The sites a family's names serve, each with its own names: a team's site under the same domain is not the website. [{ site, team, hosts }] */
export function sitesLiveOf(family) {
  const by = new Map();
  for (const r of family.rows || []) {
    const s = r && r.serve;
    if (!s || s.status !== 'SERVING') continue;
    const key = `${s.team === true ? 'team' : ''}|${S(s.site)}`;
    if (!by.has(key)) by.set(key, { site: S(s.site), team: s.team === true, hosts: [] });
    const at = by.get(key).hosts;
    for (const h of [S(r.host), s.www && s.www.status === 'SERVING' ? S(s.www.host) : '']) if (h && !at.includes(h)) at.push(h);
  }
  return [...by.values()];
}

/** The family's state in one word each: verified (all), partly verified (some), or the first row's state; live when any name serves. */
export function familyState(family) {
  const rows = family.rows || [];
  const verified = rows.filter(r => String(r.status || '').toUpperCase() === 'VERIFIED').length;
  return {
    verified: verified === rows.length && rows.length > 0,
    partly: verified > 0 && verified < rows.length,
    failed: rows.some(r => String(r.status || '').toUpperCase() === 'FAILED'),
    live: liveHostsOf(family).length > 0
  };
}

/** "a and b", "a, b and c". */
export function listWords(items) {
  const a = (items || []).filter(Boolean);
  if (a.length <= 1) return a.join('');
  return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
}

/** The software buttons on a domain row by its binding state (2026-12-11, Cameron: the card drives a Disconnect, not
 *  Claude): Connect when not connected; while the certificate is pending (Check) or after a failed connect (Try again),
 *  Disconnect sits beside it so whoever pressed Connect can take it back; once connected, Disconnect alone. */
export function connectButtonsFor(bindStatus) {
  const s = String(bindStatus || "UNBOUND").toUpperCase();
  if (s === "BOUND") return { lead: "", disconnect: true };
  if (s === "BINDING") return { lead: "Check", disconnect: true };
  if (s === "BIND_FAILED") return { lead: "Try again", disconnect: true };
  return { lead: "Connect", disconnect: false };
}

/** The names a website goes live at on this row: the name and its www companion (the backend's companionOf: an apex
 *  brings www, www brings the apex, any other subdomain stands alone). A two-label name is read as the apex. */
export function goesLiveAt(host) {
  const h = String(host || "").trim().toLowerCase().replace(/\.+$/, "");
  if (!h) return [];
  if (h.startsWith("www.") && h.split(".").length >= 3) return [h, h.slice(4)];
  if (h.split(".").length === 2) return [h, `www.${h}`];
  return [h];
}

/** A failed go-live in plain words (2026-12-11, Cameron: Azure's raw sentence on the card). The common case, Azure looking
 *  before the new address is published, says so; Azure's own sentence stays under the line for whoever reads it. */
export function plainDomainError(raw, host) {
  const s = String(raw || "");
  const h = String(host || "This name");
  if (/points to empty|must point to|Missing one DNS record|no DNS record|record (is )?not found/i.test(s)) return `${h}’s new address isn’t showing on the internet yet. This usually takes a few minutes.`;
  if (/certificate/i.test(s)) return `Azure hasn’t issued the certificate for ${h} yet.`;
  return "Going live didn’t finish.";
}

/**
 * The day a name's registration ends, as its registry counts it (UTC): the day the renewal email names. In the viewer's own time a name
 * that ends just after midnight UTC read a day early anywhere west of Greenwich (seen on live, 2026-12-24).
 */
export function nameDay(iso) {
  const at = Date.parse(iso || "");
  return Number.isNaN(at) ? String(iso || "") : new Date(at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

/**
 * Where a held name's renewal stands (2026-12-24). `r.renewal` is the backend's own word on it (auth/domainAutoRenew.js
 * renewalView): this year is paid; unpaid (billed, and not paid); owed (the registrar renewed it before it was paid);
 * ended, refunded or voided (given up for this term); or nothing is due yet. `planRenews` false: nothing is on file to
 * charge. A lane that does not send the word yet is read by the owner's choice alone.
 */
export function renewalStanding(r, { planRenews = null, now = Date.now() } = {}) {
  const state = String(r?.renewal?.state || ""), paid = state === "paid", unpaid = state === "unpaid" || state === "owed";
  const given = ["ended", "refunded", "voided"].includes(state), gone = r?.facts?.missing === true;
  const on = r?.autoRenew === true && !paid && !unpaid && !given && !gone;
  return { state, paid, unpaid, given, gone, past: Date.parse(r?.expiresAt || "") < now, renews: !gone && (paid || (on && planRenews !== false)), needsCard: on && planRenews === false };
}

/** The words after "Registered through PragOptics": when the name renews or ends, its price, and what stands in the way. Plain text: the caller escapes it. */
export function renewalWords(r, { planRenews = null, owner = false, money = String, now = Date.now() } = {}) {
  const s = renewalStanding(r, { planRenews, now }), day = r.expiresAt ? nameDay(r.expiresAt) : "", out = [];
  if (s.paid && s.past) return "the next year is paid, and it is being renewed now";
  if (s.state === "owed") out.push(`renewed${day ? ` until ${day}` : ""}, and that year is not paid`);
  else if (day) out.push(`${s.past ? "ended" : s.renews ? "renews" : "ends"} ${day}${!s.unpaid ? "" : s.past ? ", and its renewal is not paid" : " unless its renewal is paid"}`);
  if (s.renews && !s.past && Number.isInteger(r.renewalCents)) out.push(`${money(r.renewalCents)} a year`);
  if (s.paid) out.push(`the next year is paid${r.autoRenew ? "" : ", and it ends after that"}`);
  if (!owner && s.needsCard) out.push("auto-renew is off until its owner adds a billing profile and a card");
  return out.join(" \u00b7 ");
}

/** What a domain row is used for (2026-12-11, Cameron: "the Studio creates websites, and anything else"): something the
 *  environment published, OR the Studio itself at that name, one at a time. "studio" once Connect has run (pending,
 *  connected or failed); "website" once something published is going live, live or failed; "none" for a fresh name. */
export function domainUseOf(row) {
  const bs = String(row?.binding?.status || "UNBOUND").toUpperCase();
  if (bs === "BINDING" || bs === "BOUND" || bs === "BIND_FAILED") return "studio";
  if (row?.serve && row.serve.status) return "website";
  return "none";
}
