/**
 * WHICH WEBSITE STANDS FIRST AT A DOMAIN (PO-0279, 2026-12-30). The Domains card offers every published website for a name, and the one published last stood on top. Since a store can have a team site beside its public
 * website (its desk and Point of Sale behind a sign-in, made in the Studio), that order could put a sign-in where the customers come, with one press. Now the public websites stand first at the domain itself and at its
 * www, and a team site stands first at any other name under it, the place it is made for. The rest keeps its order, and a team site is called one.
 * A website or app that is online for the team only (PO-0282, 2026-12-31: `team` on its row, made with the Studio's Put it online for your team) keeps the same place, and says so: nobody else opens it wherever it stands.
 */
import { goesLiveAt } from './domainFamilies.js';
/** A store's team site: its project is called after its store (the Studio's commerce/modules.js teamSiteId). */
export const isTeamSite = site => /^team-[a-z0-9]{6,20}$/.test(String(site?.project || ''));
export const forTeam = site => site?.team === true;
export function siteChoices(sites, host) {
  const itself = goesLiveAt(host).length > 1, late = s => Number((isTeamSite(s) || forTeam(s)) === itself);
  return (sites || []).filter(s => s && (s.project || s.slug === 'root')).map((s, i) => [s, i]).sort((a, b) => late(a[0]) - late(b[0]) || a[1] - b[1]).map(([s]) => s);
}
