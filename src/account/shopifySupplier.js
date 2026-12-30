export const COLLECTIVE_HELP = 'https://help.shopify.com/en/manual/online-sales-channels/shopify-collective/retailers/discovery';

export function publicWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function supplierEmail(value) {
  const email = String(value || '').trim();
  return email.length <= 254 && !/[\u0000-\u001f\u007f]/.test(email) && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ? email : '';
}

const MAIL_REFUSALS = new Set(['TENANT_NOT_CONNECTED', 'NO_MAILER', 'NO_RECIPIENT', 'MAIL_SEND_NOT_ALLOWED', 'MAILBOX_GONE', 'MS_NOT_CONSENTED']);

export function supplierName(value) {
  const name = String(value || '').trim();
  return name.length <= 160 && !/[\u0000-\u001f\u007f]/.test(name) ? name : '';
}

export function supplierInquiryResponse(result, recipient, checked) {
  const status = result?.disposition;
  if (result?.submitted === true) {
    return { disposition: 'submitted', note: `Your environment’s mailer accepted the inquiry for ${recipient}. Delivery is unconfirmed. Check Sent Items and watch for a reply.`, error: '' };
  }
  if (status === 'refused') {
    return { disposition: 'refused', note: '', error: 'No inquiry was sent. Check the recipient and your environment’s mailer before trying again.' };
  }
  const prefix = checked ? 'This check sent no email. ' : '';
  if (status === 'absent') {
    return { disposition: 'absent', note: `${prefix}No send receipt was found. Check Sent Items before choosing to send again.`, error: '' };
  }
  return { disposition: status === 'pending' ? 'pending' : 'unknown', note: `${prefix}Sending is unconfirmed. Check Sent Items in your environment’s mailer before sending another inquiry.`, error: '' };
}

export function supplierInquiryFailure(error, checked) {
  const code = error?.data?.code;
  if (code === 'REQUEST_CHANGED') {
    return { disposition: 'refused', error: 'This request belongs to another inquiry. Review the recipient again to start a separate request.' };
  }
  if (checked) return { disposition: 'unknown', error: 'This check sent no email. The previous send is unconfirmed. Check Sent Items or check its status again.' };
  if (MAIL_REFUSALS.has(code) || error?.data?.disposition === 'refused' || [400, 401, 403, 404, 405, 422].includes(error?.status)) {
    const detail = error?.data?.error || ([404, 405].includes(error?.status)
      ? 'Sending is unavailable on this lane. Use the supplier’s published contact page or email.'
      : 'Check the recipient and your environment’s mailer.');
    return { disposition: 'refused', error: `No inquiry was sent. ${detail}` };
  }
  return { disposition: 'unknown', error: 'Sending is unconfirmed. Check Sent Items in your environment’s mailer or check the inquiry status.' };
}

export function supplierMatches(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const name = supplierName(row?.name);
    const storeUrl = publicWebUrl(row?.storeUrl);
    const productTitle = String(row?.productTitle || '').trim();
    const productUrl = publicWebUrl(row?.productUrl);
    if (!name || !storeUrl || !productTitle || !productUrl) return [];
    return [{
      name, storeUrl, productTitle, productUrl,
      contactUrl: publicWebUrl(row.contactUrl), contactEmail: supplierEmail(row.contactEmail),
      contactTopic: String(row.contactTopic || '').trim().slice(0, 120)
    }];
  });
}

export function supplierQuestion() {
  return 'Do you work with online dealers, and can you ship individual orders directly to our customers? If so, could you share your dealer terms and the right contact for getting started?';
}

/** What a backend from before 2026-12-30 did with an order: it put a finished one into the supplier's store. Since then an order is prepared and paid there (supplierOrders.js). */
export function supplierOrderResult(result) {
  const order = result.order || {};
  const reference = order.name || order.supplierOrderId;
  const status = order.status ? ` (${order.status})` : '';
  const placed = reference ? `Shopify placed order ${reference}${status}.` : `Shopify placed the order${status}.`;
  if (result.recorded === true) return `${placed} It was saved to supplier_orders.`;
  if (result.recorded === false) return `${placed} The local record could not be saved. Keep the Shopify order reference and do not place this order again.`;
  return `${placed} Local storage is unconfirmed. Check the Shopify order reference before taking any further action.`;
}

export async function readShopifySupplierMode(apiBase, request = fetch) {
  try {
    const response = await request(`${apiBase}/shopify/catalog/profile`, { cache: 'no-store', credentials: 'omit' });
    if (response.status === 404) return 'legacy';
    if (!response.ok) return 'unavailable';
    const result = await response.json();
    const capability = result?.ucp?.capabilities?.['dev.shopify.catalog.global'];
    return Array.isArray(capability) && capability.length ? 'current' : 'unavailable';
  } catch { return 'unavailable'; }
}

export function shopifyStartFields(mode, value) {
  if (mode === 'legacy') {
    const shop = String(value || '').trim();
    return shop ? { shop } : null;
  }
  if (mode !== 'current') return null;
  const label = supplierName(value);
  return label && label.length <= 60 ? { label } : null;
}

export function shopifyOnboardingUrl(mode, response) {
  return mode === 'legacy' ? response.directUrl || response.url : response.url;
}

export function newSupplierSearch() {
  return { query: '', matches: null, selected: null, busy: '', note: '', error: '', attempt: null, recipientDraft: null, approval: false, approvalDraft: null };
}

export function shopifyDiscoveryHtml(state, { e, stateLead, copy, waiting }) {
  const note = (text) => text ? `<p class="acct-card-note ev-note">${e(text)}</p>` : '';
  const error = state.error ? `<p class="acct-error" role="alert">${e(state.error)}</p>` : '';
  const disabled = state.busy || waiting ? 'disabled' : '';
  const button = (action, icon, label, busyWord, extra = '') => stateLead(`conn-shopify-${action}`, icon, label, {
    out: state.busy === action, busyWord, waiting: waiting || (state.busy && state.busy !== action ? 'Wait for the current request' : '')
  }, extra, 'btn-primary');
  const link = (url, label) => `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)}</a>`;
  const back = (label) => `<button class="ev-back" type="button" data-env-action="conn-shopify-discovery-back" ${disabled}>${label}</button>`;
  const result = state.selected;
  if (result) {
    const attempt = state.attempt;
    const canReview = !attempt || attempt.disposition === 'absent' || attempt.disposition === 'refused';
    const contact = result.contactUrl || result.contactEmail
      ? `<p class="acct-card-note ev-note">${result.contactUrl ? link(result.contactUrl, 'Open supplier contact page') : ''}${result.contactUrl && result.contactEmail ? ' · ' : ''}${result.contactEmail ? e(result.contactEmail) : ''}</p>`
      : note('No supplier-published contact was found. Confirm a business address with the supplier before sending an inquiry.');
    const inquiry = canReview ? `
      <label for="evSupplierInquiryEmail">Recipient for the dealership inquiry</label>
      <div class="ev-key-row">
        <input id="evSupplierInquiryEmail" class="acct-input" type="email" autocomplete="off" maxlength="254" ${disabled} value="${e(state.recipientDraft ?? attempt?.recipient ?? result.contactEmail)}">
        ${button('review-inquiry', 'check', 'Review inquiry email', '')}
      </div>` : attempt.disposition === 'review' ? `
      ${note(`Send a dealership inquiry to ${attempt.recipient} from this environment’s mailer?`)}
      ${button('send-inquiry', 'send', 'Send inquiry', 'Sending inquiry…')}
      <button class="ev-back" type="button" data-env-action="conn-shopify-edit-inquiry" ${disabled}>Change recipient</button>`
      : attempt.disposition === 'submitted' ? ''
      : button('check-inquiry', 'check', 'Check inquiry status', 'Checking inquiry…');
    // the address the link goes to, found for the person (2026-12-21): theirs to change or clear before the one press
    const to = supplierApprovalRecipient(state);
    const approval = state.approval ? `
      <label for="evSupplierApprovalEmail">Email the approval link to</label>
      <div class="ev-key-row">
        <input id="evSupplierApprovalEmail" class="acct-input" type="email" autocomplete="off" maxlength="254" placeholder="supplier@email.com" ${disabled} value="${e(state.approvalDraft ?? to)}">
        ${button('create-approval', 'send', to ? 'Create link and email it' : 'Create approval link', to ? 'Creating and emailing…' : 'Creating approval link…')}
      </div>
      ${note(to ? `PragOptics emails the link to this address, ${to === result.contactEmail ? 'the address this business publishes on its contact page' : 'the address you wrote to'}. Change it if someone else approves for the store, or clear it to only create the link.`
        : 'No published email was found for this business. Enter the store administrator’s email and PragOptics emails them the link, or leave it empty and copy the link from the row.')}
      ${note('The supplier signs in to Shopify, reviews access, and approves in their own store.')}`
      : `<button class="ev-back" type="button" data-env-action="conn-shopify-agreed" ${disabled}>We already have a dealership or fulfillment agreement</button>`;
    return `<div class="ev-supplier-details">
      <p class="acct-card-note ev-note"><b>${e(result.name)}</b> · ${link(result.productUrl, result.productTitle)} · ${link(result.storeUrl, 'Seller website')}</p>
      ${note('Ask this business whether it accepts online dealers and ships individual orders to your customers.')}
      ${contact}
      ${result.contactUrl && result.contactTopic ? note(`Choose “${result.contactTopic}” on the contact form.`) : ''}
      ${note(supplierQuestion())}
      <div class="ev-key-row">${copy(supplierQuestion())}</div>
      ${inquiry}
      ${approval}
      ${error}${state.note ? `<p class="acct-card-note ev-note" role="status">${e(state.note)}</p>` : ''}
      ${back('Back to supplier results')}</div>`;
  }
  const matches = state.matches === null ? '' : state.matches.length
    ? `<ul class="ev-supplier-results">${state.matches.map((item, index) => `<li>
        <div class="ev-supplier-offer"><b>${e(item.name)}</b>${link(item.productUrl, item.productTitle)}${link(item.storeUrl, new URL(item.storeUrl).hostname)}</div>
        ${button('select-supplier', 'check', 'Choose this business', '', `data-match="${index}"`)}
      </li>`).join('')}</ul>`
    : note('No matching Shopify sellers found. Try another brand or product, or enter the business name if you already know who will approve.');
  return `
    <label for="evSupplierQuery">Which brand or product would you like to sell?</label>
    <div class="ev-key-row">
      <input class="acct-input" id="evSupplierQuery" type="search" maxlength="120" ${disabled} value="${e(state.query)}">
      ${button('search', 'search', 'Find Shopify sellers', 'Looking up sellers…')}
    </div>
    ${error}${matches}
    ${note('Use Shopify Collective separately if your retailer store and the supplier are eligible. Connect with suppliers inside Shopify.')}
    ${link(COLLECTIVE_HELP, 'How to find suppliers in Shopify Collective')}
    ${back('I know the business name')}`;
}

// Old cached imports remain inert; interpretation is server-side.
export const shopifyIntent = () => '';
export const supplierSearchPhrase = () => '';

// A waiting supplier connection's link (2026-12-21, PO-0145 and PO-0146). On live that day a link once made could only
// be seen again by making a fresh one, which stopped the old, and with two waiting rows of one name nothing said which
// row a shown link belonged to.
/** What the page says after asking for a waiting connection's link. `shown` is the backend saying it read the current
 *  link and changed nothing; a backend from before that day makes a fresh link instead, and the page says that. */
export function supplierLinkResult(response) {
  return response?.shown === true ? 'This is this connection\u2019s current link. Nothing was changed.'
    : 'Fresh approval link created. Send this link to the supplier. The old link no longer works.';
}
/** Which path made a Shopify row (2026-12-21, Cameron: "ONE FOR I MANAGE THIS, ONE FOR THE SUPPLIER MANAGES IT, THOSE ARE TWO
 *  TOTALLY DIFFERNT THINGS"): self, the person's own store, or supplier. A row from before that day carries none. */
export function shopifyManagedBy(c) { return c?.detail?.managedBy === 'self' ? 'self' : 'supplier'; }
/** The words over a shown link: the row it belongs to, and which path made it. */
export function supplierLinkCaption(label, managedBy = 'supplier') {
  const name = String(label || '').trim() || 'this connection';
  return managedBy === 'self' ? `Approval link for ${name}, your own store` : `Supplier link for ${name}`;
}
/** The published address of a business the person named by hand (2026-12-21, Cameron: "WE NEED TO BE GETTING THE FUCKING CONTACT
 *  INFORMATION FOR THE USER, IF ITS NOT THEIR STORE"): among the Shopify sellers found for that name, the one whose own
 *  name is the same (letters and digits compared) and whose contact page publishes an email. Null when there is none: an
 *  address is never guessed. */
export function supplierContactFor(name, matches) {
  const plain = (value) => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const wanted = plain(name);
  if (!wanted) return null;
  const hit = (Array.isArray(matches) ? matches : []).find((m) => m?.contactEmail && plain(m.name) === wanted);
  if (!hit) return null;
  let source = '';
  try { source = new URL(hit.storeUrl).hostname.replace(/^www\./, ''); } catch { return null; }
  return { email: hit.contactEmail, source };
}
/** The address an approval link goes to for a business chosen from the search: the one the person already wrote to
 *  (a dealership inquiry that was sent), else the one the business publishes. */
export function supplierApprovalRecipient(state) {
  const written = state?.attempt?.disposition === 'submitted' ? supplierEmail(state.attempt.recipient) : '';
  return written || supplierEmail(state?.selected?.contactEmail) || '';
}
/** What the page says after an invitation was made: the backend's own sentence about the email when one was asked for. */
export function supplierInviteResult(reply, sendTo) {
  if (!sendTo) return 'Supplier approval link created and ready to share. The supplier still needs to approve in Shopify.';
  return reply?.emailed === true
    ? `${reply.emailNote || `PragOptics emailed the link to ${sendTo}.`} Waiting for the supplier to approve in Shopify.`
    : reply?.emailNote || 'The link was not emailed. Copy it and send it yourself.';
}
/** The line under a supplier link's email box: where its address was found, or that none was. */
export function supplierContactLine(contact) {
  if (contact?.state === 'looking') return 'Looking up this business’s published email…';
  if (contact?.state === 'found') return `Found on ${contact.source}’s contact page. Check it is the right business, then press Email it to them.`;
  if (contact?.state === 'none') return 'No published email was found for this business.';
  return '';
}
/** The link the page is holding, after the list has been read again: kept while its row is in the list, dropped when the row
 *  is gone. A link with no row is a dead link (2026-12-21: a removed row's link stayed on the page alone, with Copy). */
export function heldSupplierLink(link, id, rows) {
  // and dropped once it was used: a connected store's link opens nothing any more (2026-12-30, seen on live). A row that names no state is taken as waiting.
  const there = !!link && !!id && (Array.isArray(rows) ? rows : []).some((row) => row?.id === id && String(row.status || 'PENDING') === 'PENDING');
  return there ? { link, id } : { link: '', id: '' };
}
/** A start refused because a connection of that name is already waiting: that row, or null. */
export function waitingSupplier(error) {
  const row = error?.data?.code === 'ALREADY_WAITING' ? error.data.connection : null;
  return row?.id ? { id: String(row.id), label: String(row.label || '') } : null;
}
/** The link asked for has run out its 30 days. */
export function supplierLinkEnded(error) { return error?.data?.code === 'INVITE_LAPSED'; }
