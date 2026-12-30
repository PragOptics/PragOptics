// A GO-LIVE ON THE DOMAINS CARD (2026-12-29). The card said "this updates on its own" and nothing asked again until it was opened anew. The server
// finishes a go-live by itself now (PragOpticsBE auth/siteServe.js finishWaiting); while one is open and the card is on screen, the card asks every
// 15 seconds, for half an hour at most, so whoever waits sees it go live. A page in the background asks nothing.
const OPEN = new Set(['SERVE_PENDING', 'SERVE_FAILED']), up = v => String(v || '').toUpperCase();

/** Whether a name of these domains is still on its way to live: a domain, or the www beside it. */
export function liveOpen(domains) { return (Array.isArray(domains) ? domains : []).some(d => OPEN.has(up(d?.serve?.status)) || OPEN.has(up(d?.serve?.www?.status))); }

/** The question before a site goes live whose store takes test payments (the server's own words, code STORE_TEST_PAYMENTS), with its two answers. `lead(action, icon, words, attributes, look)` draws a button of the card. */
export function testPaymentsHtml({ words, host, esc, lead }) {
  return `<div class="ev-serve" role="alert"><p class="ev-serve-what">${esc(words)}</p></div><div class="act-row">${lead('domain-serve-not', 'x', 'Not yet', '', 'btn-primary')}${lead('domain-serve', 'globe', 'Put it live as it is', `data-host="${esc(host)}" data-anyway="1"`, '')}</div>`;
}

/** `ask` reads the domains again and hands them to see(); `onScreen` says whether the card still stands, `hidden` whether the page is in the background. */
export function createLiveWatch({ ask, onScreen, hidden = () => false, later = (f, ms) => setTimeout(f, ms), stop = t => clearTimeout(t), every = 15000, most = 120 }) {
  let timer = null, asked = 0;
  async function tick() {
    timer = null;
    if (!onScreen()) { asked = 0; return; }
    if (hidden()) { timer = later(tick, every); return; }
    asked += 1; await ask();
  }
  function see(domains) {
    if (timer !== null) { stop(timer); timer = null; }
    if (!liveOpen(domains)) { asked = 0; return false; }
    if (asked >= most) return false;
    timer = later(tick, every); return true;
  }
  return { see };
}
