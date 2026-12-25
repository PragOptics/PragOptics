// src/ui/words.js
//
// THE PLATFORM'S FORMATTERS (2026-09-24), one copy for the whole site: the HTML escape, an amount of money, a date the
// way the backend and its emails write it, and a count with its noun. Every section imports them from here instead of
// declaring its own; licensingShared.js re-exports them for the Licensing tab's modules. A copy that drifts (a date read
// in the reader's own time zone, so "Sending started" near midnight UTC named another day) is what this file prevents.

/** Text made safe to put inside HTML, attribute values included. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** "$46.80" from dollars. */
/** "$1,845.00", "-$5.00": one way every dollar amount reads (2026-12-11; was "$1845.00"). */
export function money(n) {
  const v = Number(n || 0);
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "$46.80" from cents. */
export function cents(c) { return money((Number(c) || 0) / 100); }

/** "October 22, 2026", read in UTC like the server's own words, so a date is the same day wherever it is read. */
export function dayWord(iso) {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '';
}

/** "December 9, 2026", the day it was for the person reading: for the moment somebody asked, approved or sent something. A
 *  request made at 9:26 PM in Texas read the next day's date, because dayWord reads every time in UTC (2026-12-25). A day a
 *  term or a period ends on stays with dayWord. */
export function dayHere(iso) {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
}

/** An address (a web address, a host, an email address, a site's name written as one word) made safe for HTML, which a
 *  phone may break after a dot, a slash or an @, or between the words of a name written together
 *  (Bridges|Industrial|Scheduling), and never inside a word: a narrow column otherwise splits
 *  "bridgesindustrial.sharepoint.c|om" (the Approvals page on a phone, 2026-12-18), and one long address in a sentence
 *  pushed the SharePoint window 91 pixels wider than a phone (measured at 375 pixels with enterprise-length names).
 *  For addresses and names only: running text keeps its words whole ("SharePoint" never splits). */
export function addressHtml(s) { return esc(s).replace(/([./@])/g, '$1<wbr>').replace(/([a-z])(?=[A-Z])/g, '$1<wbr>'); }

/** "1 owner", "3 owners". */
export function countWord(n, one, many) { return `${n} ${n === 1 ? one : many}`; }
