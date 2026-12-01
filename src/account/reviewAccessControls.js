// Presentation and input validation for the EXISTING temporary reviewer grant.
// Authority, supported capabilities and expiry remain server-enforced.
export function reviewAccessState(grant, now = Date.now()) {
  if (!grant) return 'Not granted';
  if (!grant.enabled) return 'Revoked';
  const expiry = Date.parse(grant.expiresAt);
  if (!Number.isFinite(expiry)) return 'Invalid expiry';
  return expiry <= now ? 'Expired' : 'Active';
}

export function reviewExpiryInput(value) {
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function reviewExpiryWords(value) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : 'No valid expiry';
}

export function reviewAccessPanel({ user, owner, self, escapeHtml: esc, platform, now = Date.now() }) {
  const grant = user.shopifyReviewAccess;
  const eligible = !user.isOwner && !user.isAdmin && !user.isDev && !user.isAgent &&
    String(user.tier || 'free').toLowerCase() === 'free' && user.environmentId && (!user.status || user.status === 'ACTIVE');
  if (!owner || self || (!eligible && !grant)) return '';
  const status = reviewAccessState(grant, now);
  const selected = grant?.enabled && Date.parse(grant.expiresAt) > now ? grant.expiresAt : now + 30 * 86400000;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lane = (grant?.platform || platform) === 'dev' ? 'Development platform' : 'Live platform';
  return `<section class="um-sec" data-review-access>
    <div class="um-sec-h">Temporary reviewer access</div>
    <p class="acct-modal-note">Scope: Shopify supplier connector. For a separate review customer's own environment. This grants no other paid integration or platform role; billing stays Free and MFA stays required.</p>
    <p class="um-note"><strong>${esc(status)}</strong>${grant?.expiresAt ? ' · Access ends ' + esc(reviewExpiryWords(grant.expiresAt)) : ''}</p>
    <p class="acct-modal-note">${esc(lane)} · ${esc(grant?.lane || 'live')} environment<br>Environment: ${esc(grant?.environmentId || user.environmentId || 'None')}</p>
    ${eligible ? `<label class="um-field"><span class="adm-label">Access ends (${esc(zone)})</span><input class="adm-input" id="umReviewExpires" type="datetime-local" step="60" min="${reviewExpiryInput(now)}" max="${reviewExpiryInput(now + 90 * 86400000)}" value="${reviewExpiryInput(selected)}"></label><p class="acct-modal-note">Choose the exact end date and time, up to 90 days from now. The server stops this access automatically at expiry.</p>` : '<p class="acct-modal-note">This account is no longer eligible for a grant or renewal. Existing access can be revoked.</p>'}
    <label class="um-field"><span class="adm-label">Reason</span><input class="adm-input" id="umShopifyReason" type="text" maxlength="500" value="Isolated provider review"></label>
    <div class="um-actions">
      ${eligible ? '<button class="btn btn-sm btn-lead" type="button" data-um-shopify-review="grant">Save review expiry</button>' : ''}
      ${grant?.enabled ? '<button class="btn btn-sm btn-lead is-danger" type="button" data-um-shopify-review="revoke">Revoke review access</button>' : ''}
    </div>
  </section>`;
}

export function reviewAccessChange({ enabled, expiresAt, environmentId, reason, now = Date.now() }) {
  const note = String(reason || '').trim();
  if (note.length < 8 || note.length > 500) throw new Error('Enter a reason of 8 to 500 characters.');
  if (!enabled) return { shopifyReviewAccess: { enabled: false }, reason: note };
  const until = new Date(expiresAt).getTime();
  if (!Number.isFinite(until) || until <= now || until - now > 90 * 86400000) throw new Error('Choose an expiry after now and within the next 90 days.');
  return { shopifyReviewAccess: { enabled: true, environmentId, lane: 'live', expiresAt: new Date(until).toISOString() }, reason: note };
}
