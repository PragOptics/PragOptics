// Presentation of server-authorized access only; authorization stays in the API.
// shopify-free (2026-12-30, PO-0039): a Free account connects Shopify stores and suppliers and nothing else, with no end date.
// shopify-review: the same for one account and for a time, the answer of a backend from before that day.
export function connectionAccessMode(response) {
  const access = response?.access;
  if (access?.kind === 'shopify-free') return { kind: 'shopify-free' };
  return access?.kind === 'shopify-review' && Number.isFinite(Date.parse(access.expiresAt))
    ? { kind: 'shopify-review', expiresAt: access.expiresAt } : null;
}
export function connectionOptions(managed, credentials, access) {
  return ['shopify-free', 'shopify-review'].includes(access?.kind)
    ? { managed: managed.filter(([id]) => id === 'm:shopify'), credentials: [] }
    : { managed, credentials };
}
export function connectionAccessNote(access) {
  return access?.kind === 'shopify-review'
    ? 'Complimentary Shopify review access expires ' + new Date(access.expiresAt).toLocaleString() + '. Your billing plan remains Free. Other paid integrations are unavailable.' : '';
}
