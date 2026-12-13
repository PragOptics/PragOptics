// src/account/noticeTenantsDesk.js
//
// THE NOTICE TENANTS, ON THE NOTIFICATIONS DESK (PO-0121; Cameron 2026-12-08: "from the platform's admin page he adds the
// next tenant and manages them all", with mail usage against each tenant's limit on the desk). The platform owner only:
// account.js mounts it for isOwner(), and the routes refuse anyone else. GET v1/admin/notice-tenants draws the list; Add
// posts a tenant id and its own notify subdomain; Check reads a tenant from Microsoft. Each tenant's two approval pages
// (Cameron's step 3) open Microsoft in a new tab, and Microsoft's answer comes back to this section with notice=approved
// or notice=declined in the address, said once at the top. Drawn by recordList.js; the words are noticeWords.js.
import { PRAG_API_BASE } from '../runtime/config.js';
import { recordListHtml } from './recordList.js';
import { noticeTenantColumns, noticeTenantActions } from './noticeWords.js';

const URL = `${PRAG_API_BASE}/admin/notice-tenants`;
let D = null, host = null, flash = '', flashBad = false;
const e = (s) => D.escapeHtml(String(s ?? ''));

/** Microsoft's answer to an approval page, from the address the callback sent the owner back to. */
function returnedOutcome() {
  try { return new URLSearchParams(String(location.hash || '').split('?')[1] || '').get('notice') || ''; } catch { return ''; }
}

function draw(d) {
  const warn = d.warn ? '<p class="adm-error" role="status">A notice tenant\'s day reached half of its full limit. Add the next notice tenant now: a new tenant needs 60 days to reach its full limit.</p>' : '';
  const note = flash ? `<p class="${flashBad ? 'adm-error' : 'na-flash'}" role="status">${e(flash)}</p>` : '';
  const list = recordListHtml({
    noun: 'notice tenants',
    groups: [{ key: 'all', heading: 'Notice tenants', rows: Array.isArray(d.tenants) ? d.tenants : [], empty: 'No notice tenant yet. Add the first once it exists at Microsoft with its license.' }],
    columns: noticeTenantColumns(e), title: t => `<code>${e(t.domain)}</code>`, actions: noticeTenantActions(e)
  });
  const add = '<form class="nt-add" data-nt-add><label>Tenant id <input name="tenantId" required autocomplete="off" placeholder="00000000-0000-0000-0000-000000000000"></label> '
    + '<label>Its notify domain <input name="domain" required autocomplete="off" placeholder="notify.pragoptics.com"></label> <button type="submit" class="btn sm">Add</button></form>';
  host.innerHTML = `<h3 class="adm-sub">Free owners' notices</h3>${note}${warn}${list}${add}`;
}

async function refresh() {
  try { draw(await D.apiFetch(URL)); }
  catch (ex) {
    host.innerHTML = `<h3 class="adm-sub">Free owners' notices</h3><p class="adm-empty">${ex?.status === 404
      ? 'The notice tenant routes are not on this lane yet. Deploy the backend that carries them, then reload.'
      : e(D.friendlyError(ex, 'Could not read the notice tenants.'))}</p>`;
  }
}

/** The Notifications desk's notice tenants block (the platform owner's). */
export async function renderNoticeTenantsBlock(el, deps) {
  if (!el) return;
  D = deps; host = el;
  const back = returnedOutcome();
  if (back === 'approved') { flash = 'Approved at Microsoft. Press Check on that tenant to read it.'; flashBad = false; }
  else if (back === 'declined') { flash = 'Microsoft did not finish the approval. Open the approval page again.'; flashBad = true; }
  host.innerHTML = '<p class="adm-note">Loading…</p>';
  if (!host.dataset.ntBound) {
    host.dataset.ntBound = '1';
    host.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-nt-action="check"]');
      if (!b) return;
      b.disabled = true; b.textContent = 'Checking…';
      try {
        const r = await D.apiFetch(`${URL}/${encodeURIComponent(b.dataset.value)}/check`, { method: 'POST' });
        const t = r?.tenant || {};
        flash = t.ready ? `Checked: ${t.domain} is ready for owner mailboxes.` : `Checked: ${t.checkNote || 'not ready yet.'}`; flashBad = !t.ready;
      } catch (ex) { flash = ex?.data?.error || D.friendlyError(ex, 'The check did not finish.'); flashBad = true; }
      await refresh();
    });
    host.addEventListener('submit', async (ev) => {
      const f = ev.target.closest('[data-nt-add]');
      if (!f) return;
      ev.preventDefault();
      const tenantId = String(f.elements.tenantId.value || '').trim(), domain = String(f.elements.domain.value || '').trim();
      const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Adding…';
      try { await D.apiFetch(URL, { method: 'POST', body: JSON.stringify({ tenantId, domain }) }); flash = `Added ${domain}. Approve both apps there, then press Check.`; flashBad = false; }
      catch (ex) { flash = ex?.data?.error || D.friendlyError(ex, 'The tenant was not added.'); flashBad = true; }
      await refresh();
    });
  }
  await refresh();
}
