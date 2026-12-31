/**
 * A STORE'S TEAM SITE SIGNS IN HERE (PO-0279, 2026-12-30). Cameron: "her team site should serve as the point of sale, and all the store operations ... so it can go under a subdomain and be second site to her website". The team site
 * stands on the shop's own address and knows nobody. Its Sign In leads here, to the one place where passwords and passkeys are asked for (/#software?start=team&environment=..&store=..&nonce=..&back=..), and from here the person goes
 * back with a code that the platform made for that store, that page and that one sign-in (backend auth/teamSite.js). The session of this site never leaves it.
 *
 * A SITE FOR THE TEAM ONLY (PO-0282, 2026-12-31) leads here the same way: a website or app that only the people of an environment open (backend auth/teamHost.js). Its link says site=1 in place of a store; which site it is, the
 * platform knows by the address the person comes from, so the link tells nobody more than that address.
 *
 *   teamSiteAsk(extra)          what such a link asks for, null when it is another kind of link, { bad: true } when a part of it is not what it has to be
 *   teamSiteReturn(...)         the address to go back to, made by the platform; anything else than the page that asked is refused
 *   pendingTeamSite(session)    the team site a sign-in was begun for, for the line in the sign-in window that says where one goes on to
 *   forgetWay(session)          a sign-in that was begun to go on somewhere (the Studio, a team site) and was not finished is over: its note goes. It stayed in the tab, and the next page that opened there with a live
 *                               sign-in was sent on to the Studio, whatever its address said (seen on live, 2026-12-30)
 */
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/, WORD = /^[A-Za-z0-9_-]{32,64}$/;
export const EXTRA_KEY = 'pragoptics_software_extra', VISIT_KEY = 'pragoptics_team_visit';
const plain = v => { try { const b = String(v || '').replace(/-/g, '+').replace(/_/g, '/'); return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(b), c => c.charCodeAt(0))); } catch { return ''; } };

export function teamSiteAsk(extra) {
  const q = new URLSearchParams(typeof extra === 'string' ? extra : ''); if (q.get('start') !== 'team') return null;
  const back = plain(q.get('back')), [environment, store, nonce] = ['environment', 'store', 'nonce'].map(k => q.get(k) || ''); let to = null; try { to = new URL(back); } catch { /* no address */ }
  const site = q.get('site') === '1' && !store;
  if (!to || to.protocol !== 'https:' || to.href !== back || to.username || to.password || to.search || to.hash || !ID.test(environment) || !(site || ID.test(store)) || !WORD.test(nonce)) return { bad: true };
  return { environment, ...(site ? { site } : { store }), nonce, back, host: to.host, workLane: q.get('workLane') === 'sandbox' ? 'sandbox' : 'live', again: q.get('again') === '1' };
}
export function pendingTeamSite(session) { try { return session.getItem('pragoptics_return_to') === 'software' ? teamSiteAsk(session.getItem(EXTRA_KEY) || '') : null; } catch { return null; } }

export function forgetWay(session, { teamOnly = false } = {}) {
  try { if (session.getItem('pragoptics_return_to') !== 'software' || (teamOnly && !pendingTeamSite(session))) return false; for (const k of ['pragoptics_return_to', EXTRA_KEY, VISIT_KEY]) session.removeItem(k); return true; } catch { return false; }
}

/** Throws with words a person can act on; `other` is true when another account is the way on. */
export async function teamSiteReturn({ ask, api, token, fetchImpl = fetch }) {
  const at = `${api}/environment/${ask.site ? 'publish/pass' : `commerce/${encodeURIComponent(ask.store)}/team.pass`}?tenant=${encodeURIComponent(ask.environment)}&lane=${ask.workLane}`; let res;
  try { res = await fetchImpl(at, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ back: ask.back, nonce: ask.nonce }), signal: AbortSignal.timeout(20000) }); }
  catch { throw new Error(`The way to ${ask.host} could not be made just now. Open it again and press Sign In.`); }
  const d = await res.json().catch(() => ({})), url = String((ask.site ? d?.url : d?.result?.url) || '');
  if (res.ok && d?.ok && url.startsWith(ask.back + '#team=') && WORD.test(url.slice(ask.back.length + 6))) return url;
  if (res.status === 403 && !/^(COMMERCE_TEAM_ADDRESS|UPGRADE_REQUIRED|CONDUCT_HOLD)$/.test(d?.code || '')) throw Object.assign(new Error(`This account is not on the team of ${ask.host}. Sign in with the account that was invited, or ask ${ask.site ? 'whoever runs it' : 'the owner of the store'} to invite you.`), { other: true });
  if (res.status === 401) throw Object.assign(new Error('Your sign-in has ended. Sign in again to go on.'), { other: true });
  throw new Error(res.status < 500 && typeof d?.error === 'string' && d.error ? d.error : `The way to ${ask.host} could not be made just now. Open it again and press Sign In.`);
}
