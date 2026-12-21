// Routing a handoff to a lane grants no access: that lane must redeem the code
// and verify the resulting account before the frontend accepts the session.
export const SESSION_LANE_KEY = 'pragoptics_session_lane';
export const LANE_SIGNIN_KEY = 'pragoptics_lane_signin_v1';
export const LANE_HANDOFF_KEY = 'pragoptics_lane_handoff_v1';
export const LANE_VERIFIER_KEY = 'pragoptics_lane_handoff_verifier_v1';
export const DEV_ENTRY_KEY = 'pragoptics_dev_entry_v1';
const SESSION_NOTICE_KEY = 'pragoptics_session_return_v1';

export function clearLaneRouting(session, legacy) {
  for (const key of [SESSION_LANE_KEY, LANE_SIGNIN_KEY, LANE_HANDOFF_KEY, LANE_VERIFIER_KEY, DEV_ENTRY_KEY]) {
    try { session?.removeItem(key); } catch { /* preserve customer work */ }
  }
  try { legacy?.removeItem('pragoptics_lane_override'); } catch { /* preserve customer work */ }
}

export function returnExpiredDevToLive({ lane, host, reason, session, legacy, navigate }) {
  clearLaneRouting(session, legacy);
  if (lane !== 'dev' || !['pragoptics.com', 'www.pragoptics.com'].includes(host)) return false;
  try { session?.setItem(SESSION_NOTICE_KEY, reason === 'suspended' ? 'suspended' : 'expired'); } catch { /* sign-in remains available */ }
  navigate('/#account');
  return true;
}

export function consumeSessionReturnNotice(session) {
  try { const reason = session?.getItem(SESSION_NOTICE_KEY); session?.removeItem(SESSION_NOTICE_KEY); return ['expired', 'suspended'].includes(reason) ? reason : null; }
  catch { return null; }
}

export function parseStudioHandoff(hash) {
  if (!String(hash || '').startsWith('#handoff=')) return null;
  const params = new URLSearchParams(String(hash).slice(1));
  const code = params.get('handoff');
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(code || '')) return null;
  const to = params.get('to') || 'account';
  return { code, to: /^account(\?|$)/.test(to) ? to : 'account', lane: ['dev', 'live'].includes(params.get('lane')) ? params.get('lane') : null };
}

// A Studio-opened tab keeps its opener disowned. On a later click only that
// Studio origin and tab identifier can ask this document to reload a handoff.
export function bindStudioReturnTab(studioOrigin) {
  const key = 'pragoptics_studio_return_tab';
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  let tabId;
  try {
    if (parseStudioHandoff(location.hash)) {
      tabId = new URLSearchParams(location.hash.slice(1)).get('studioTab');
      if (uuid.test(tabId)) sessionStorage.setItem(key, tabId);
      else sessionStorage.removeItem(key);
    } else tabId = sessionStorage.getItem(key);
  } catch { return; }
  if (!uuid.test(tabId)) return;
  window.addEventListener('message', event => {
    const port = event.ports[0];
    if (event.origin !== studioOrigin || event.data?.type !== 'pragoptics.studio.account-return' || event.data.tabId !== tabId || !port) return;
    const timer = setTimeout(() => port.close(), 6000);
    port.onmessage = ({data}) => {
      clearTimeout(timer);
      try {
        const handoff = typeof data === 'string' && parseStudioHandoff(data);
        if (!handoff?.lane || new URLSearchParams(data.slice(1)).get('studioTab') !== tabId) return;
        // Re-enter normal startup so the incoming lane, redemption and account
        // checks all run again, including when this window already shows an account.
        history.replaceState(null, '', '/' + data);
        port.postMessage('opening');
        location.reload();
      } finally { port.close(); }
    };
    port.postMessage('ready');
  });
}

// Routing belongs to a tab, like its session. A fresh tab must not inherit
// another account's dev switch through localStorage. Migrate existing signed-in
// tabs once, preferring the lane verified by their last account response.
// The address is not read here (2026-12-21): a transfer link's lane word used to
// choose the lane for that load, so /#handoff=<any 32 letters>&lane=dev put a
// signed-out visitor's tab on Dev. Dev is the lane of a tab only when this tab
// holds a Dev session, or the marks the operator's lane switch leaves (lane.js).
export function sessionRoutingLane({ session, legacy } = {}) {
  try {
    const token = JSON.parse(session?.getItem('pragoptics_tokens') || 'null')?.access_token;
    const raw = JSON.parse(session?.getItem('pragoptics_ping') || 'null')?.deployment?.lane;
    const pinned = session?.getItem(SESSION_LANE_KEY);
    if (pinned === 'live') return pinned;
    const entering = session?.getItem(DEV_ENTRY_KEY) === '1' || session?.getItem(LANE_SIGNIN_KEY) === '1' || (session?.getItem(LANE_HANDOFF_KEY) && session?.getItem(LANE_VERIFIER_KEY));
    if (pinned === 'dev' && ((token && raw === 'dev') || entering)) return pinned;
    if (pinned === 'dev') session?.removeItem(SESSION_LANE_KEY);
    if (!token) return null;
    let lane = raw === 'dev' ? 'dev' : ['live', 'blue', 'green'].includes(raw) ? 'live' : null;
    if (!lane) {
      const old = legacy?.getItem('pragoptics_lane_override');
      if (['dev', 'live'].includes(old)) lane = old;
    }
    if (lane) session?.setItem(SESSION_LANE_KEY, lane);
    return lane;
  } catch { return null; }
}

async function verifiedAccount({ apiBase, tokens, fetcher, signal, expectedLane }) {
  const pingRes = await fetcher(`${apiBase}/ping`, { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal });
  if (!pingRes.ok) throw Object.assign(new Error('Account verification failed.'), { code: `HANDOFF_PING_${pingRes.status}` });
  const ping = await pingRes.json();
  if (!ping?.user) throw Object.assign(new Error('Account verification failed.'), { code: 'HANDOFF_ACCOUNT_MISSING' });
  const rawLane = ping.deployment?.lane;
  const actualLane = rawLane === 'dev' ? 'dev' : ['live', 'blue', 'green'].includes(rawLane) ? 'live' : null;
  if (expectedLane && actualLane !== expectedLane) throw Object.assign(new Error('The account response did not verify the selected platform lane.'), { code: 'HANDOFF_LANE_MISMATCH' });
  return { tokens, ping };
}

// lane: when the transfer is redeemed on a lane other than the page's own, the
// account answer must come from that lane before the session is accepted.
export async function redeemStudioSession({ apiBase, code, lane = null, fetcher = fetch }) {
  const signal = AbortSignal.timeout(20000);
  const res = await fetcher(`${apiBase}/auth/software/redeem`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }), signal
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.tokens?.access_token) throw Object.assign(new Error('Session transfer failed.'), { code: `HANDOFF_REDEEM_${res.status}` });
  return verifiedAccount({ apiBase, tokens: data.tokens, fetcher, signal, ...(lane ? { expectedLane: lane } : {}) });
}

export async function redeemLaneSession({ apiBase, token, verifier, code, lane, fetcher = fetch }) {
  const signal = AbortSignal.timeout(20000);
  const res = await fetcher(`${apiBase}/auth/lane/redeem`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, verifier, code }), signal
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.tokens?.access_token) throw Object.assign(new Error(typeof data.error === 'string' ? data.error.slice(0, 300) : 'The platform could not complete the lane switch.'), { code: `LANE_REDEEM_${res.status}` });
  return verifiedAccount({ apiBase, tokens: data.tokens, fetcher, signal, expectedLane: lane });
}
