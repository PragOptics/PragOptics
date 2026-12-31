// src/shop/checkout.js
// Real checkout: review -> details -> shipping rates -> card payment.
//
// Amounts are decorative here; the backend re-prices every line and fetches
// the shipping rate itself, so nothing this file sends can change what Stripe
// charges. Payment is Stripe Elements against a PaymentIntent minted by
// POST /orders/checkout, and the order only becomes PAID when the Stripe
// webhook says so.
//
// Gating: full checkout runs when SHOP_LIVE is on, or always on the dev lane
// so it can be tested end to end against sandbox Stripe before launch.

import { lines, subtotal, removeItem, subscribe } from './cart.js';
import { CARD_FIELDS } from '../runtime/cardFields.js';
import { formatPrice, ALL_PRODUCTS, SHOP_LIVE } from './products.js';
import { submitLaunchInterest, warmLaunchAlerts, looksLikeEmail } from './launchInterest.js';   // the sign-up lands on the platform (2026-11-15)
import { LANE, PRAG_API_BASE, ORDERS_CLAIM_LIVE } from '../runtime/config.js';
import { accessToken } from '../runtime/session.js';
import { sessionVersion } from '../account/sessionPrivacy.js';
import { tierCardsHtml, bindTierCards, loadPublicPrices } from '../components/tierCards.js';
import { stripeAppearance } from '../api/stripeAppearance.js';
import { ensureStripeJs } from '../runtime/stripeLoader.js';

const CHECKOUT_ENABLED = SHOP_LIVE || LANE === 'dev';

let $view, $host;

// Flow state. Contact and address survive Back/retry; everything else resets
// each time the customer enters checkout.
const state = {
  step: 'details',              // details | rates | payment | done
  contact: { email: '', name: '' },
  address: { street1: '', street2: '', city: '', state: '', zip: '' },
  rates: [],
  rateId: null,
  order: null,                  // { orderId, clientSecret, breakdown }
  busy: false,
  error: '',
  // Warranty case redemption rides THIS checkout (Cameron, 2026-09-07): the
  // customer identifies the registration on the warranty page, then the
  // summary, details, live rates and payment are the ones every order uses.
  // The differences live behind this object: one covered line, the registered
  // email fixed, /warranty/redeem mints the PaymentIntent instead of
  // /orders/checkout, free shipping never applies, and the confirmation shows
  // the new card code once the webhook engages the redemption.
  redemption: null,             // { code, email, productId, productName, registrationId }
  redemptionId: '',
  newCode: '',
  redemptionArmed: false
};

// The lines this checkout is for: the cart, or the single covered case of a
// redemption. Every step reads through here so neither path special-cases.
function currentLines() {
  const r = state.redemption;
  if (r) {
    return [{
      product: { name: `${r.productName} case` }, variant: { name: 'warranty replacement' },
      productId: `${r.productId}-case`, variantId: null, qty: 1,
      unitCents: 0, lineCents: 0, isRedemption: true
    }];
  }
  return lines();
}

// Guest order tracking. The footer link and the /#track short link land here;
// the order number plus the checkout email fetch the customer projection.
let track = null;
let trackingPopup = null;

function clearTrackingVisit() {
  trackingPopup?.close(); trackingPopup = null;
  if (!track) return;
  track.request?.abort();
  track = null;
  state.step = 'details';
  $host?.replaceChildren();
}

window.pragTrackOrder = () => {
  clearTrackingVisit();
  if (!$view || $view.classList.contains('hidden')) return;
  track = { session: sessionVersion(), orderId: '', email: '', request: null, error: '', result: null };
  state.step = 'track';
  render();
};

// The carrier's own word, as the track webhook recorded it.
const CARRIER_STATUS = {
  PRE_TRANSIT: 'Label created, waiting for the carrier', TRANSIT: 'In transit', DELIVERED: 'Delivered',
  RETURNED: 'Returned to sender', FAILURE: 'Delivery problem, contact support', UNKNOWN: 'No carrier update yet'
};
const TRACK_STATUS = {
  PENDING_PAYMENT: 'Payment not completed', PAYMENT_FAILED: 'Payment failed',
  PAID: 'Paid, preparing shipment', LABEL_PURCHASED: 'Label printed, awaiting pickup',
  SHIPPED: 'Shipped', DELIVERED: 'Delivered', RETURNED: 'Returned to sender',
  PARTIALLY_REFUNDED: 'Partially refunded', REFUNDED: 'Refunded'
};

function trackHtml() {
  const o = track.result;
  const result = o ? `
    <div class="co-confirm co-track-result">
      <h2 class="co-h2">${escapeHtml(TRACK_STATUS[String(o.status).toUpperCase()] || o.status)}</h2>
      <p class="muted">Order <code>${escapeHtml(o.orderId)}</code>${o.paidAt ? `, paid ${escapeHtml(new Date(o.paidAt).toLocaleDateString())}` : ''}.</p>
      <div class="co-breakdown co-track-lines">
        ${(o.lines || []).map(l => `<div class="co-sumrow"><span>${escapeHtml(l.label || l.productId)}${Number(l.qty) > 1 ? ` x${l.qty}` : ''}</span><span>${formatPrice(l.cents)}</span></div>`).join('')}
        ${o.shippingCents ? `<div class="co-sumrow"><span>Shipping</span><span>${formatPrice(o.shippingCents)}</span></div>` : '<div class="co-sumrow"><span>Shipping</span><span>Free</span></div>'}
        ${o.taxCents ? `<div class="co-sumrow"><span>Sales tax</span><span>${formatPrice(o.taxCents)}</span></div>` : ''}
        <div class="co-sumrow co-sumrow-total"><span>Total</span><span>${formatPrice(o.totalCents)}</span></div>
        ${o.refundedCents ? `<div class="co-sumrow"><span>Refunded</span><span>${formatPrice(o.refundedCents)}</span></div>` : ''}
      </div>
      ${o.trackingNumber && o.tracking ? '<button type="button" class="ph-btn ph-btn-ghost" data-customer-tracking>View shipment journey</button>' : ''}
      ${o.trackingNumber
        ? `<p>Tracking: ${/^https:\/\//.test(o.trackingUrl || '') ? `<a class="acct-inline-link" href="${escapeHtml(o.trackingUrl)}" target="_blank" rel="noopener">${escapeHtml(o.trackingNumber)}</a>` : `<code>${escapeHtml(o.trackingNumber)}</code>`}${o.shipCarrier ? ` <span class="muted">${escapeHtml(o.shipCarrier)} ${escapeHtml(o.shipService || '')}</span>` : ''}</p>
           ${o.shipmentStatus ? `<p class="muted co-note">Carrier status: ${escapeHtml(CARRIER_STATUS[String(o.shipmentStatus).toUpperCase()] || o.shipmentStatus)}${o.lastTrackUpdateAt ? `, updated ${escapeHtml(new Date(o.lastTrackUpdateAt).toLocaleString())}` : ''}.${o.shipmentStatusDetail ? ` ${escapeHtml(o.shipmentStatusDetail)}` : ''}</p>` : ''}`
        : '<p class="muted">No tracking yet. It appears here and in your email the moment the label is printed.</p>'}
      <p class="muted co-note">Questions about this order: <a class="acct-inline-link" href="mailto:support@bridgesindust.com" data-open-contact data-about="Order ${escapeHtml(o.orderId || o.id || '')}">write to us</a>. Returns follow the <a href="#" class="acct-inline-link" data-legal="returns">returns policy</a>.</p>
    </div>` : '';
  return `
    <form class="co-form co-track" id="coTrackForm" autocomplete="off" novalidate>
      <h2 class="co-h2">Track an order</h2>
      <p class="muted co-note">Your order number is in the confirmation email. Enter it with the email you used at checkout.</p>
      <div class="co-field">
        <label for="co-track-id">Order number</label>
        <input id="co-track-id" name="orderId" type="text" required autocomplete="off" spellcheck="false" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" value="${escapeHtml(track.orderId)}">
      </div>
      <div class="co-field">
        <label for="co-track-email">Email</label>
        <input id="co-track-email" name="email" type="email" required autocomplete="off" placeholder="you@company.com" value="${escapeHtml(track.email)}">
      </div>
      ${track.error ? `<div class="co-error" role="alert">${escapeHtml(track.error)}</div>` : ''}
      <div class="co-actions">
        <button class="ph-btn" type="submit" ${track.request ? 'disabled' : ''}>${track.request ? 'Looking…' : 'Find my order'}</button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-nav="shop">Back to shop</button>
      </div>
    </form>
    ${result}
  `;
}

async function submitTrack() {
  if (!track || track.request) return;
  const visit = track;
  track.orderId = (document.getElementById('co-track-id')?.value || '').trim();
  track.email = (document.getElementById('co-track-email')?.value || '').trim();
  track.error = ''; track.result = null;
  if (!track.orderId || !track.email) { track.error = 'Enter the order number and the email you used.'; render(); return; }
  visit.request = new AbortController();
  render();
  try {
    const res = await fetch(`${PRAG_API_BASE}/orders/lookup`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: visit.request.signal,
      body: JSON.stringify({ orderId: visit.orderId, email: visit.email })
    });
    const data = await res.json().catch(() => ({}));
    if (track !== visit) return;
    if (!res.ok) throw new Error(data.error || (res.status === 404 ? 'No order with that number under that email.' : `Lookup failed (${res.status}).`));
    visit.result = data.order || null;
  } catch (ex) {
    if (track === visit) visit.error = ex?.message || 'The lookup did not go through. Try again.';
  } finally {
    if (track === visit) {
      visit.request = null;
      render();
    }
  }
}

window.pragStartRedemptionCheckout = (ctx) => {
  state.redemption = {
    code: String(ctx.code || ''), email: String(ctx.email || ''),
    productId: String(ctx.productId || 'omnisource'),
    productName: String(ctx.productName || 'OmniSource'),
    registrationId: String(ctx.registrationId || '')
  };
  state.redemptionArmed = true;
  state.contact.email = state.redemption.email;
  window.setAppMode?.('checkout');
};

let stripe = null;              // Stripe.js instance, created on first payment step
let elements = null;            // Stripe Elements bound to the current clientSecret

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// Network-level failures surface as TypeError("Failed to fetch"), which means
// nothing to a customer. Backend messages pass through as-is.
function friendlyError(err, fallback) {
  const m = err?.message || '';
  if (err instanceof TypeError || /fetch/i.test(m)) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return m || fallback;
}

function getAccessToken() {
  return accessToken() || null;
}

function pingEmail() {
  try {
    const p = JSON.parse(sessionStorage.getItem('pragoptics_ping') || 'null');
    return p?.user?.email || '';
  } catch { return ''; }
}

// Physical = ships now. Donations never ship; a preorder is a deposit whose
// shipping rides on the balance at fulfillment (mirrors the backend).
function physicalLines(ls) {
  return ls.filter(l => !l.isDonation && !l.isPreorder);
}

// Free shipping: physical subtotal at or above the threshold ships free with
// the lowest-cost service in the quote. Faster services stay full price. The
// display here MIRRORS the rule; the server decides it authoritatively from
// its own re-quote at checkout.
const FREE_SHIPPING_MIN_CENTS = 5000; // $50
function physicalSubtotalCents(ls) {
  return physicalLines(ls).reduce((n, l) => n + (l.lineCents || 0), 0);
}
function freeShipEligible(ls) {
  if (state.redemption) return false;   // the customer pays carriage on a replacement
  return physicalSubtotalCents(ls) >= FREE_SHIPPING_MIN_CENTS;
}

// Cart lines in the backend's wire shape.
function wireLines(ls) {
  return ls.map(l => ({
    productId: l.productId,
    variantId: l.variantId,
    qty: l.qty,
    ...(l.isDonation ? { donationCents: l.unitCents } : {})
  }));
}

// After a successful payment, remove exactly the lines that were on the paid
// order (snapshotted when the order was created). Anything the customer added
// to the cart afterwards survives.
function consumeOrderedLines() {
  for (const l of state.orderedLines || []) {
    removeItem(l.productId, l.variantId);
  }
  state.orderedLines = [];
}

/* ======================================================
   SHARED FRAGMENTS
   ====================================================== */

function lineHtml(l) {
  const p = l.product;
  const v = l.variant;
  const unit = l.isRedemption ? 'Covered' : l.unitCents != null ? formatPrice(l.unitCents) : 'Reserve';
  const total = l.isRedemption ? 'Covered' : l.lineCents != null ? formatPrice(l.lineCents) : 'Reserve';
  return `
    <div class="co-line">
      <div class="co-line-name">
        <strong>${escapeHtml(p.name)}</strong>
        ${l.isDonation ? '<span class="muted"> · donation ♥</span>' : v ? `<span class="muted"> · ${escapeHtml(v.name)}</span>` : ''}
      </div>
      <div class="co-line-qty">× ${l.qty}</div>
      <div class="co-line-price muted">${escapeHtml(unit)}</div>
      <div class="co-line-total">${escapeHtml(total)}</div>
    </div>
  `;
}

function summaryHtml(ls) {
  const sub = state.redemption ? 0 : subtotal();
  const subLabel = sub == null ? 'Pricing at checkout' : formatPrice(sub);
  const hasPreorder = ls.some(l => l.isPreorder);
  const shippingLine = state.order
    ? `<div class="co-sumrow"><span>Shipping</span><span>${state.order.breakdown.freeShipping ? 'Free' : formatPrice(state.order.breakdown.shippingCents)}</span></div>`
    : physicalLines(ls).length
      ? `<div class="co-sumrow muted"><span>Shipping</span><span>${freeShipEligible(ls) ? 'free at the lowest rate' : 'calculated next'}</span></div>`
      : '';
  const taxLine = state.order && Number(state.order.breakdown.taxCents) > 0
    ? `<div class="co-sumrow"><span>Sales tax</span><span>${formatPrice(state.order.breakdown.taxCents)}</span></div>`
    : '';
  const totalLabel = state.order ? formatPrice(state.order.breakdown.totalCents) : subLabel;
  return `
    <section class="co-summary">
      <h2 class="co-h2">${state.redemption ? 'Your replacement' : 'Your order'}</h2>
      ${state.redemption ? `<p class="muted co-note">Lifetime case warranty on code <strong>${escapeHtml(state.redemption.code)}</strong>. The case is covered; you pay shipping only. A new printed warranty card ships inside it.</p>` : ''}
      <div class="co-lines">${ls.map(lineHtml).join('')}</div>
      ${shippingLine}
      ${taxLine}
      <div class="co-totals">
        <span class="co-totals-lbl">${state.order ? 'Total' : 'Subtotal'}</span>
        <span class="co-totals-val">${escapeHtml(totalLabel)}</span>
      </div>
      ${hasPreorder ? `<p class="muted co-note">Preorder deposits reserve your unit. The balance, plus shipping, is due when it ships, and the deposit is fully refundable until then.</p>` : ''}
    </section>
  `;
}

function stepperHtml(ls) {
  const needsShipping = physicalLines(ls).length > 0;
  const steps = needsShipping
    ? [['details', 'Details'], ['rates', 'Shipping'], ['payment', 'Payment']]
    : [['details', 'Details'], ['payment', 'Payment']];
  const idx = steps.findIndex(s => s[0] === state.step);
  return `
    <ol class="co-steps" aria-label="Checkout progress">
      ${steps.map(([id, label], i) => `
        <li class="co-step ${i < idx ? 'is-done' : ''} ${id === state.step ? 'is-current' : ''}">
          <span class="co-step-dot">${i < idx ? '✓' : i + 1}</span>${label}
        </li>
      `).join('')}
    </ol>
  `;
}

function errorHtml() {
  return state.error
    ? `<div class="co-error" role="alert">${escapeHtml(state.error)}</div>`
    : '';
}

/* ======================================================
   STEP: DETAILS
   ====================================================== */

function detailsHtml(ls) {
  const needsShipping = physicalLines(ls).length > 0;
  const signedIn = !!getAccessToken();
  const email = state.contact.email || pingEmail();
  return `
    <form class="co-form" id="coDetailsForm" novalidate>
      ${stepperHtml(ls)}
      <h2 class="co-h2">${state.redemption ? 'Where should the case ship?' : needsShipping ? 'Contact and shipping' : 'Your details'}</h2>

      ${signedIn ? `
        <div class="co-signedin">
          <span class="co-signedin-icon" aria-hidden="true">✓</span>
          <span>Signed in: this order will link to your PragOptics account.</span>
        </div>
      ` : `
        <div class="co-signin-prompt">
          <span>Already have a PragOptics account?</span>
          <button class="co-signin-link" type="button" data-co-signin>Sign in</button>
        </div>
      `}

      <div class="co-field">
        <label for="co-email">Email <span class="req">*</span></label>
        <input id="co-email" name="email" type="email" required autocomplete="email"
               placeholder="you@company.com" value="${escapeHtml(email)}" ${state.redemption ? 'readonly aria-describedby="co-email-fixed"' : ''}>
        ${state.redemption ? '<p class="muted co-note" id="co-email-fixed">The email your warranty is registered under; the new card code goes there too.</p>' : ''}
      </div>
      <div class="co-field">
        <label for="co-name">Name <span class="req">*</span></label>
        <input id="co-name" name="name" type="text" required autocomplete="name"
               placeholder="Full name" value="${escapeHtml(state.contact.name)}">
      </div>

      ${needsShipping ? `
        <div class="co-field">
          <label for="co-street1">Street address <span class="req">*</span></label>
          <input id="co-street1" name="street1" type="text" required autocomplete="address-line1"
                 placeholder="Street address" value="${escapeHtml(state.address.street1)}">
        </div>
        <div class="co-field">
          <label for="co-street2">Apt, suite, unit <span class="muted">(optional)</span></label>
          <input id="co-street2" name="street2" type="text" autocomplete="address-line2"
                 placeholder="Apt, suite, unit" value="${escapeHtml(state.address.street2)}">
        </div>
        <div class="co-field-row">
          <div class="co-field">
            <label for="co-city">City <span class="req">*</span></label>
            <input id="co-city" name="city" type="text" required autocomplete="address-level2"
                   placeholder="City" value="${escapeHtml(state.address.city)}">
          </div>
          <div class="co-field co-field-sm">
            <label for="co-state">State <span class="req">*</span></label>
            <input id="co-state" name="state" type="text" required autocomplete="address-level1"
                   maxlength="2" placeholder="TX" value="${escapeHtml(state.address.state)}">
          </div>
          <div class="co-field co-field-sm">
            <label for="co-zip">ZIP <span class="req">*</span></label>
            <input id="co-zip" name="zip" type="text" required autocomplete="postal-code"
                   inputmode="numeric" placeholder="77001" value="${escapeHtml(state.address.zip)}">
          </div>
        </div>
        <p class="muted co-note">US shipping for now. International is coming; email support@bridgesindust.com and we will quote it by hand. <a href="#" data-legal="shipping">Shipping policy</a></p>
      ` : ''}

      ${errorHtml()}

      <div class="co-actions">
        <button class="ph-btn" type="submit" ${state.busy ? 'disabled' : ''}>
          ${state.busy ? 'Working…' : needsShipping ? 'Get shipping rates' : 'Continue to payment'}
        </button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-cancel>${state.redemption ? 'Back to warranty' : 'Back to shop'}</button>
      </div>
      <p class="co-privacy muted">
        We use your details to process this order and keep you updated on it.
        See our <a href="/docs/#doc=PragOptics-Privacy.md">privacy policy</a>.
      </p>
    </form>
  `;
}

/* ======================================================
   STEP: RATES
   ====================================================== */

function ratesHtml(ls) {
  const free = freeShipEligible(ls);
  return `
    <form class="co-form" id="coRatesForm" novalidate>
      ${stepperHtml(ls)}
      <h2 class="co-h2">Choose shipping</h2>
      <p class="muted co-note">Live rates to ${escapeHtml(state.address.city)}, ${escapeHtml(state.address.state)} ${escapeHtml(state.address.zip)}.${free
        ? ' Your order is $50 or more, so the lowest-cost service ships free; faster services are yours at their listed price.' : ''}</p>

      <div class="co-rates" role="radiogroup" aria-label="Shipping options">
        ${state.rates.map((r, i) => `
          <label class="co-rate ${state.rateId === r.id ? 'is-selected' : ''}">
            <input type="radio" name="rate" value="${escapeHtml(r.id)}" ${state.rateId === r.id || (!state.rateId && i === 0) ? 'checked' : ''}>
            <span class="co-rate-main">
              <strong>${escapeHtml(r.carrier)} ${escapeHtml(r.service)}</strong>
              <span class="muted">${r.estDays != null ? `about ${r.estDays} day${r.estDays === 1 ? '' : 's'}` : 'transit time varies'}</span>
            </span>
            <span class="co-rate-price">${free && i === 0
              ? `<s class="muted">${formatPrice(Math.round(r.amount * 100))}</s><span class="co-free">Free</span>`
              : formatPrice(Math.round(r.amount * 100))}</span>
          </label>
        `).join('')}
      </div>

      ${errorHtml()}

      <div class="co-actions">
        <button class="ph-btn" type="submit" ${state.busy ? 'disabled' : ''}>
          ${state.busy ? 'Working…' : 'Continue to payment'}
        </button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-back>Back</button>
      </div>
    </form>
  `;
}

/* ======================================================
   STEP: PAYMENT
   ====================================================== */

function paymentHtml(ls) {
  const bd = state.order.breakdown;
  return `
    <div class="co-form" id="coPaymentPane">
      ${stepperHtml(ls)}
      <h2 class="co-h2">Payment</h2>

      ${state.order.linked === false && !!getAccessToken()
        ? `<p class="muted co-note">Your sign-in expired while checking out, so this order will not appear in your account's Orders section. Your receipt and tracking arrive by email either way.</p>`
        : ''}
      <div class="co-breakdown">
        <div class="co-sumrow"><span>Items</span><span>${formatPrice(bd.goodsCents)}</span></div>
        ${bd.shippingCents ? `<div class="co-sumrow"><span>Shipping</span><span>${formatPrice(bd.shippingCents)}</span></div>`
          : bd.freeShipping ? `<div class="co-sumrow"><span>Shipping</span><span>Free</span></div>` : ''}
        ${Number(bd.taxCents) > 0 ? `<div class="co-sumrow"><span>Sales tax</span><span>${formatPrice(bd.taxCents)}</span></div>` : ''}
        <div class="co-sumrow co-sumrow-total"><span>Total</span><span>${formatPrice(bd.totalCents)}</span></div>
      </div>

      <div id="coPaymentEl" class="co-payment-el"><!-- Stripe Payment Element mounts here --></div>

      ${errorHtml()}

      <div class="co-actions">
        <button class="ph-btn" type="button" id="coPayBtn" ${state.busy ? 'disabled' : ''}>
          ${state.busy ? 'Processing…' : `Pay ${formatPrice(bd.totalCents)}`}
        </button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-back ${state.busy ? 'disabled' : ''}>Back</button>
      </div>
      <p class="co-privacy muted">
        Payment is processed by Stripe. Card details never touch PragOptics servers.
      </p>
    </div>
  `;
}

async function mountPaymentElement() {
  const holder = document.getElementById('coPaymentEl');
  if (!holder || !state.order?.clientSecret) return;
  // Stripe.js arrives here, on demand: a visitor who never pays never loads it.
  try { await ensureStripeJs(); } catch { /* handled below */ }
  if (typeof window.Stripe !== 'function') {
    // Step back rather than re-rendering the payment step: render() on the
    // payment step calls this function, so erroring in place would recurse.
    state.error = 'Payment library failed to load. Refresh and try again.';
    state.order = null;
    elements = null;
    state.step = state.rates.length ? 'rates' : 'details';
    render();
    return;
  }
  if (!stripe) stripe = window.Stripe(window.STRIPE_PUBLISHABLE_KEY);
  // The element follows the site theme (one appearance for every Element).
  elements = stripe.elements({ clientSecret: state.order.clientSecret, appearance: stripeAppearance() });
  elements.create('payment', CARD_FIELDS).mount(holder);
}

async function submitPayment() {
  if (state.busy || !stripe || !elements) return;
  state.busy = true; state.error = '';
  const btn = document.getElementById('coPayBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Processing…'; }

  // confirmPayment can throw (not just resolve with .error); a throw must
  // never strand busy=true or the payment step deadlocks.
  let error, paymentIntent;
  try {
    ({ error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: window.location.origin + window.location.pathname },
      redirect: 'if_required'
    }));
  } catch (err) {
    error = { message: friendlyError(err, 'Payment failed. Try again.') };
  } finally {
    state.busy = false;
  }

  if (error) {
    // render() re-creates the payment step and remounts the element itself;
    // calling mountPaymentElement() here as well would double-mount it.
    state.error = error.message || 'Payment failed. Try another card.';
    render();
    return;
  }
  if (paymentIntent && (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')) {
    state.step = 'done';
    state.processing = paymentIntent.status === 'processing';
    if (state.redemption) {
      // Nothing to take out of the cart; the webhook engages the redemption
      // and mints the new card code, which the confirmation waits for.
      render();
      pollRedemption();
      return;
    }
    // Remove exactly what was ordered. clear() would also wipe anything the
    // customer added to the cart after this order was created.
    consumeOrderedLines();
    render();
    return;
  }
  state.error = 'Payment did not complete. Try again.';
  render();
}

/* ======================================================
   STEP: DONE
   ====================================================== */

// After a redemption settles, the webhook engages it and mints the new card
// code. Poll a few times; the email carries it regardless.
async function pollRedemption() {
  const r = state.redemption; const id = state.redemptionId;
  if (!r || !id) return;
  for (let i = 0; i < 8; i++) {
    await new Promise(res => setTimeout(res, 2000));
    if (state.step !== 'done' || state.redemptionId !== id) return;
    try {
      const token = getAccessToken();
      const res = await fetch(`${PRAG_API_BASE}/warranty/redemption?id=${encodeURIComponent(id)}&email=${encodeURIComponent(r.email)}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.status === 'ENGAGED' && data.newCode) { state.newCode = data.newCode; render(); return; }
    } catch { /* keep polling */ }
  }
}

function redemptionDoneHtml() {
  const r = state.redemption;
  return `
    <div class="co-confirm">
      <div class="co-check" aria-hidden="true">✓</div>
      <h1 class="co-title">${state.processing ? 'Payment processing' : 'Redemption engaged'}</h1>
      <p>Your replacement <strong>${escapeHtml(r.productName)}</strong> case is on its way, with a new printed warranty card inside.</p>
      ${state.newCode
        ? `<p class="muted">Your new warranty card code. Register it when the case arrives; that keeps your lifetime coverage active for the next redemption.</p>
           <p><code class="co-code">${escapeHtml(state.newCode)}</code></p>
           <p class="muted">We emailed it to <strong>${escapeHtml(r.email)}</strong> too.</p>`
        : `<p class="muted">Your new card code is being minted; it arrives by email at <strong>${escapeHtml(r.email)}</strong> and will show here in a moment.</p>`}
      <p class="muted">One case redemption per year. Your next one unlocks a year from today.</p>
      <div class="co-empty-actions">
        <button class="ph-btn" type="button" data-co-nav="warranty">Back to warranty</button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-nav="landing">Back to home</button>
      </div>
    </div>
    <div class="co-plans">
      ${tierCardsHtml({ heading: 'Add the platform', sub: 'Optional and cancels anytime. Your warranty never depends on it. Free is one of the plans.' })}
    </div>
  `;
}

// The gallery under the redemption confirmation prices itself from the public
// route for a visitor; one request, then one repaint when the numbers land.
let plansPriced = false;

function doneHtml() {
  if (state.redemption) return redemptionDoneHtml();
  const orderId = state.order?.orderId || '';
  const linked = state.order?.linked === true;
  const signedIn = !!getAccessToken();
  const canClaim = state.order?.linked === false && (LANE !== 'live' || ORDERS_CLAIM_LIVE);
  return `
    <div class="co-confirm">
      <div class="co-check" aria-hidden="true">✓</div>
      <h1 class="co-title">${state.processing ? 'Payment processing' : 'Order confirmed'}</h1>
      <p>
        ${state.processing
          ? `Your payment is processing. We'll email <strong>${escapeHtml(state.contact.email)}</strong> as soon as it settles.`
          : `Thanks! A confirmation is on its way to <strong>${escapeHtml(state.contact.email)}</strong>.`}
      </p>
      ${orderId
        ? `<p class="muted">Your order number. Keep it to track or link this order:</p>
           <p><code style="word-break:break-all;">${escapeHtml(orderId)}</code></p>`
        : ''}
      ${linked
        ? '<p class="muted">This order is saved under Shop purchases in the account used at checkout.</p>'
        : ''}
      ${!linked || !signedIn
        ? '<p class="muted"><a href="#track" class="acct-inline-link" data-track-order>Track order</a> with your order number and checkout email.</p>'
        : ''}
      ${canClaim
        ? `<p class="muted">To add this order to Shop purchases, use an account with
           <strong>${escapeHtml(state.contact.email)}</strong> verified, then choose Link a guest order.</p>`
        : ''}
      <div class="co-empty-actions">
        ${signedIn && (linked || canClaim)
          ? '<button class="ph-btn" type="button" data-co-nav="order-to-account">Open Shop purchases</button>'
          : ''}
        ${!signedIn && canClaim
          ? '<button class="ph-btn" type="button" data-co-nav="account-for-order">Create an account to link this order</button>'
          : ''}
        <button class="ph-btn ph-btn-ghost" type="button" data-co-nav="shop">Keep shopping</button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-nav="landing">Back to home</button>
      </div>
    </div>
  `;
}

// Order-confirmation actions. A guest starts an account through the same
// agreement -> signup path as everywhere else, with the order's email stashed
// for the signup form AND the order number stashed so the Orders section can
// prefill the explicit claim. Guest orders are no longer auto-claimed by email
// (that leaked order metadata to recycled or mistyped addresses); linking is
// order-number-gated. A signed-in buyer's order is already theirs.
window.pragAccountForOrder = () => {
  try {
    sessionStorage.setItem('pragoptics_signup_prefill_email', state.contact.email || '');
    if (state.order?.orderId) sessionStorage.setItem('pragoptics_claim_order_id', state.order.orderId);
  } catch { /* fine */ }
  window.setAppMode?.('landing');
  setTimeout(() => { window.openAgreementModal?.(); }, 250);
};
window.pragOrderToAccount = () => {
  window.presetAccountSection?.('orders');
  window.setAppMode?.('account');
};

/* ======================================================
   API CALLS
   ====================================================== */

async function fetchRates() {
  const ls = currentLines();
  const res = await fetch(`${PRAG_API_BASE}/shipping/rates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: {
        name: state.contact.name,
        street1: state.address.street1,
        street2: state.address.street2,
        city: state.address.city,
        state: state.address.state,
        zip: state.address.zip,
        country: 'US',
        email: state.contact.email
      },
      items: physicalLines(ls).map(l => ({ id: l.productId, qty: l.qty }))
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not get shipping rates.');
  if (!Array.isArray(data.rates) || !data.rates.length) {
    throw new Error('No shipping rates for that address. Check it and try again.');
  }
  return data.rates;
}

async function createOrder() {
  const ls = currentLines();
  const needsShipping = physicalLines(ls).length > 0;
  const headers = { 'Content-Type': 'application/json' };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // The backend never trusts a rate id: it re-quotes from the order's own
  // address and matches the chosen carrier + service by name.
  const chosen = state.rates.find(r => r.id === state.rateId);

  // A redemption mints its PaymentIntent from the warranty route: the code
  // and the registered email are the proof of ownership, the server
  // re-checks the one-per-year clock, and the order carries shipping only.
  if (state.redemption) {
    const r = state.redemption;
    const res = await fetch(`${PRAG_API_BASE}/warranty/redeem`, {
      method: 'POST', headers,
      body: JSON.stringify({
        code: r.code, email: r.email,
        shipTo: { name: state.contact.name, street1: state.address.street1, street2: state.address.street2, city: state.address.city, state: state.address.state, zip: state.address.zip, country: 'US' },
        rate: { carrier: chosen?.carrier || '', service: chosen?.service || '' }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not start the redemption.');
    state.redemptionId = data.redemptionId || '';
    state.orderedLines = [];
    return { orderId: data.orderId, clientSecret: data.clientSecret, breakdown: data.breakdown || { goodsCents: 0, shippingCents: 0, taxCents: 0, totalCents: 0 }, linked: true };
  }

  const res = await fetch(`${PRAG_API_BASE}/orders/checkout`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      email: state.contact.email,
      name: state.contact.name,
      lines: wireLines(ls),
      ...(needsShipping ? {
        shipTo: {
          name: state.contact.name,
          street1: state.address.street1,
          street2: state.address.street2,
          city: state.address.city,
          state: state.address.state,
          zip: state.address.zip,
          country: 'US'
        },
        rate: {
          carrier: chosen?.carrier || '',
          service: chosen?.service || '',
          // The price this customer was SHOWN, echoed so the server can
          // refuse a silent upcharge if the live quote drifted; and whether
          // this option displayed as the free one.
          amountCents: chosen ? Math.round(chosen.amount * 100) : null,
          expectFree: freeShipEligible(ls) && chosen?.id === state.rates[0]?.id
        }
      } : {})
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not start checkout.');

  // Snapshot what this order covers, so success removes exactly these lines.
  state.orderedLines = ls.map(l => ({ productId: l.productId, variantId: l.variantId }));
  return data;
}

/* ======================================================
   LEGACY: notify-me + empty cart + gated fallback
   ====================================================== */

function emptyHtml() {
  return `
    <div class="co-empty">
      <h1 class="co-title">Your cart is empty</h1>
      <p class="muted">Add a product to your cart and come back to check out.</p>
      <div class="co-empty-actions">
        <button class="ph-btn" type="button" data-co-nav="shop">Open the Hardware Shop</button>
      </div>
    </div>
  `;
}

function notifyHtml(product) {
  const name = product?.name || 'this product';
  return `
    <div class="co-grid">
      <section class="co-summary">
        <h2 class="co-h2">Notify me at launch</h2>
        <div class="co-notify-hero">
          <h3>${escapeHtml(name)}</h3>
          <p>${escapeHtml(product?.subtitle || 'We will email you the moment this ships.')}</p>
        </div>
        <p class="muted co-note">
          No charge, no commitment. We only email you when this specific product
          is ready. Unsubscribe with one click any time.
        </p>
      </section>
      <form class="co-form" id="notifyForm" novalidate>
        <h2 class="co-h2">Get on the list</h2>
        <input type="hidden" name="productId" value="${escapeHtml(product?.id || '')}">
        <div class="co-field">
          <label for="co-email">Email <span class="req">*</span></label>
          <input id="co-email" name="email" type="email" required autocomplete="email" placeholder="you@company.com">
        </div>
        <div class="co-field">
          <label for="co-name">Name <span class="muted">(optional)</span></label>
          <input id="co-name" name="name" type="text" autocomplete="name" placeholder="Full name">
        </div>
        <div class="co-pot" aria-hidden="true"><label for="co-website">Leave this field empty</label><input id="co-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
        <p class="acct-error" id="coNotifyError" hidden></p>
        <div class="co-actions">
          <button class="ph-btn" type="submit">Notify me at launch</button>
          <button class="ph-btn ph-btn-ghost" type="button" data-co-cancel>Back</button>
        </div>
        <p class="co-privacy muted">
          We only use your email to notify you when this product launches.
          See our <a href="/docs/#doc=PragOptics-Privacy.md">privacy policy</a>.
        </p>
      </form>
    </div>
  `;
}

function notifyConfirmationHtml(email) {
  return `
    <div class="co-confirm">
      <div class="co-check" aria-hidden="true">✓</div>
      <h1 class="co-title">You're on the list</h1>
      <p>Thanks! We'll email <strong>${escapeHtml(email)}</strong> the moment it ships.</p>
      <div class="co-empty-actions">
        <button class="ph-btn" type="button" data-co-nav="shop">Keep shopping</button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-nav="landing">Back to home</button>
      </div>
    </div>
  `;
}

function checkoutSoonHtml() {
  return `
    <section class="co-form co-soon">
      <h2 class="co-h2">Checkout opens soon</h2>
      <p class="muted co-note">
        Online ordering is in its final buildout. Your cart is saved on this
        device, so everything here will be waiting the day checkout opens.
      </p>
      <div class="co-actions">
        <button class="ph-btn" type="button" disabled>Checkout coming soon</button>
        <button class="ph-btn ph-btn-ghost" type="button" data-co-cancel>Back to shop</button>
      </div>
    </section>
  `;
}

function readNotifyIntent() {
  try { return localStorage.getItem('pragoptics_notify_intent_v1') || null; }
  catch { return null; }
}

function clearNotifyIntent() {
  try { localStorage.removeItem('pragoptics_notify_intent_v1'); } catch {}
}

/* ======================================================
   RENDER
   ====================================================== */

function setHeader(kicker, title, sub) {
  const k = document.getElementById('coKicker'); if (k) k.textContent = kicker;
  const t = document.getElementById('coTitle');  if (t) t.textContent = title;
  const s = document.getElementById('coSub');    if (s) s.textContent = sub;
}

function render() {
  if (!$host) return;
  const ls = currentLines();

  if (state.step === 'done') {
    if (state.redemption) setHeader('Warranty redemption', 'Engaged.', 'Your replacement case is on its way.');
    else setHeader('Checkout', 'All set.', 'Your order is in.');
    $host.innerHTML = doneHtml();
    if (state.redemption) {
      bindTierCards($host);
      if (!plansPriced) {
        plansPriced = true;
        loadPublicPrices().then(rows => { if (rows.length && state.step === 'done' && state.redemption) render(); });
      }
    }
    return;
  }

  if (state.step === 'track') {
    setHeader('Orders', 'Track an order.', 'Your order number and the email you used at checkout.');
    $host.innerHTML = trackHtml();
    return;
  }

  // Notify-me flow (Software Shop "Notify me" buttons) takes precedence when
  // the cart is empty, so users don't land on a confusing empty-cart page.
  if (!ls.length) {
    const intent = readNotifyIntent();
    if (intent) {
      const product = ALL_PRODUCTS.find(p => p.id === intent);
      setHeader('Get notified',
                `Launch alert for ${product?.name || 'this product'}.`,
                'One click. No charge. We email you the moment it ships.');
      $host.innerHTML = notifyHtml(product);
      warmLaunchAlerts();
      return;
    }
    setHeader('Checkout', 'Nothing here yet.',
              'Add a product to your cart and come back to check out.');
    $host.innerHTML = emptyHtml();
    return;
  }

  if (!CHECKOUT_ENABLED) {
    setHeader('Checkout', 'Review your order.',
              'Checkout opens soon. Your cart is saved on this device.');
    $host.innerHTML = `<div class="co-grid">${summaryHtml(ls)}${checkoutSoonHtml()}</div>`;
    return;
  }

  if (state.redemption) {
    setHeader('Warranty redemption', 'Your replacement case.',
              state.step === 'payment' ? 'One more step: shipping payment.' : 'Where it ships and how. The case itself is covered.');
  } else {
    setHeader('Checkout', 'Review your order.',
              state.step === 'payment' ? 'One more step: payment.' : 'Confirm your items and details to place your order.');
  }
  const right =
    state.step === 'rates' ? ratesHtml(ls) :
    state.step === 'payment' ? paymentHtml(ls) :
    detailsHtml(ls);
  $host.innerHTML = `<div class="co-grid">${summaryHtml(ls)}${right}</div>`;

  if (state.step === 'payment') mountPaymentElement();
}

/* ======================================================
   EVENTS
   ====================================================== */

function readDetailsForm(form) {
  state.contact.email = form.email.value.trim();
  state.contact.name = form.name.value.trim();
  if (form.street1) {
    state.address.street1 = form.street1.value.trim();
    state.address.street2 = form.street2.value.trim();
    state.address.city = form.city.value.trim();
    state.address.state = form.state.value.trim().toUpperCase();
    state.address.zip = form.zip.value.trim();
  }
}

function bindOnce() {
  if (bindOnce._bound) return;
  bindOnce._bound = true;
  window.addEventListener('pragoptics:session-changed', () => {
    if (track && track.session !== sessionVersion()) window.pragTrackOrder();
  });
  window.addEventListener('pagehide', () => {
    if (track) window.pragTrackOrder();
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-customer-tracking]')) {
      e.preventDefault();
      const visit = track;
      if (!visit?.result) return;
      void import('../account/shippingTracking.js').then(({openShipmentTracking}) => {
        if (track !== visit) return;
        trackingPopup = openShipmentTracking({isCurrent:()=>track===visit, read:async()=>{
          const res=await fetch(`${PRAG_API_BASE}/orders/lookup`,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({orderId:visit.orderId,email:visit.email,tracking:true})});
          const data=await res.json();if(!res.ok)throw new Error(data.error||'Tracking could not be read.');return data.order.tracking;
        }});
      }).catch(()=>{ if(track===visit){visit.error='Tracking could not open. Try again.';render();} });
      return;
    }
    // Confirmation and empty-state navigation (no inline onclick: CSP).
    const nav = e.target.closest('[data-co-nav]');
    if (nav) {
      e.preventDefault();
      const to = nav.dataset.coNav;
      if (to === 'order-to-account') return void window.pragOrderToAccount?.();
      if (to === 'account-for-order') return void window.pragAccountForOrder?.();
      window.setAppMode?.(to);
      return;
    }
    if (e.target.closest('[data-co-cancel]')) {
      e.preventDefault();
      if (state.redemption) { state.redemption = null; state.redemptionId = ''; window.setAppMode?.('warranty'); return; }
      const wasNotify = !!readNotifyIntent();
      clearNotifyIntent();
      window.setAppMode?.(wasNotify ? 'software' : 'shop');
      return;
    }
    if (e.target.closest('[data-co-back]')) {
      e.preventDefault();
      if (state.busy) return;
      state.error = '';
      // From payment, a physical order goes back to rates, otherwise details.
      // The order/PI is abandoned server-side, which is harmless; a new one is
      // minted on the next pass.
      if (state.step === 'payment') {
        state.order = null;
        elements = null;
        state.step = state.rates.length ? 'rates' : 'details';
      } else if (state.step === 'rates') {
        state.step = 'details';
      }
      render();
      return;
    }
    if (e.target.closest('#coPayBtn')) {
      e.preventDefault();
      submitPayment();
      return;
    }
    if (e.target.closest('[data-track-order]')) {
      e.preventDefault();
      window.setAppMode?.('checkout');
      window.pragTrackOrder();
      return;
    }
    if (e.target.closest('[data-co-signin]')) {
      e.preventDefault();
      window.openLoginModal?.();
    }
  });

  document.addEventListener('change', (e) => {
    const radio = e.target.closest('#coRatesForm input[name="rate"]');
    if (radio) {
      state.rateId = radio.value;
      document.querySelectorAll('.co-rate').forEach(el =>
        el.classList.toggle('is-selected', el.contains(radio)));
    }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.closest('#coTrackForm')) { e.preventDefault(); submitTrack(); return; }
    // Notify-me form (Software Shop path) --------------------------------
    const notifyForm = e.target.closest('#notifyForm');
    if (notifyForm) {
      e.preventDefault();
      const email = notifyForm.email.value.trim();
      if (!looksLikeEmail(email)) {
        notifyForm.email.setCustomValidity('Enter a valid email.');
        notifyForm.email.reportValidity();
        return;
      }
      notifyForm.email.setCustomValidity('');
      const productId = notifyForm.productId.value;
      const product = ALL_PRODUCTS.find(p => p.id === productId) || { id: productId, name: productId };
      const errEl = notifyForm.querySelector('#coNotifyError');
      const button = notifyForm.querySelector('button[type=submit]');
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
      if (button) { button.disabled = true; button.textContent = 'Sending…'; }
      try {
        // THE PLATFORM'S OWN FORMS DOOR (2026-11-15): the sign-up is a row in the Launch alerts table of the PragOptics environment,
        // the team mailed by the environment's mailer, the visitor confirmed; the browser keeps nothing
        await submitLaunchInterest({ product, email, name: notifyForm.name.value.trim(), page: location.hash || location.pathname, hp: notifyForm.website ? notifyForm.website.value : '' });
      } catch (err) {
        if (button) { button.disabled = false; button.textContent = 'Notify me at launch'; }
        if (errEl) { errEl.textContent = err.words || 'That did not go through. Try again.'; errEl.hidden = false; }
        return;
      }
      clearNotifyIntent();
      if ($host) $host.innerHTML = notifyConfirmationHtml(email);
      return;
    }

    // Details step -------------------------------------------------------
    const detailsForm = e.target.closest('#coDetailsForm');
    if (detailsForm) {
      e.preventDefault();
      if (state.busy) return;
      // Clear any custom validity from a previous attempt FIRST: a stale
      // message makes reportValidity() fail forever and deadlocks the form.
      detailsForm.email.setCustomValidity('');
      if (!detailsForm.reportValidity()) return;
      readDetailsForm(detailsForm);
      if (!/^\S+@\S+\.\S+$/.test(state.contact.email)) {
        detailsForm.email.setCustomValidity('Enter a valid email.');
        detailsForm.email.reportValidity();
        return;
      }

      const needsShipping = physicalLines(currentLines()).length > 0;
      state.busy = true; state.error = ''; render();
      try {
        if (needsShipping) {
          state.rates = await fetchRates();
          state.rateId = state.rates[0]?.id || null;
          state.step = 'rates';
        } else {
          state.order = await createOrder();
          state.step = 'payment';
        }
      } catch (err) {
        state.error = friendlyError(err, 'Something went wrong. Try again.');
      }
      state.busy = false;
      render();
      return;
    }

    // Rates step ---------------------------------------------------------
    const ratesForm = e.target.closest('#coRatesForm');
    if (ratesForm) {
      e.preventDefault();
      if (state.busy) return;
      const chosen = ratesForm.querySelector('input[name="rate"]:checked');
      state.rateId = chosen ? chosen.value : state.rateId;
      if (!state.rateId) { state.error = 'Pick a shipping option.'; render(); return; }

      state.busy = true; state.error = ''; render();
      try {
        state.order = await createOrder();
        state.step = 'payment';
      } catch (err) {
        state.error = friendlyError(err, 'Something went wrong. Try again.');
      }
      state.busy = false;
      render();
      return;
    }
  });
}

/* ======================================================
   PUBLIC API
   ====================================================== */

export function initCheckoutView() {
  $view = document.getElementById('checkoutView');
  $host = document.getElementById('checkoutBody');
  if (!$view) return;
  bindOnce();
  // React to cart edits (drawer) while checkout is visible. On the details
  // step just re-render. Past it, the quoted rates and any minted order no
  // longer match the cart, so drop them and return to details - EXCEPT while
  // busy (a charge may be in flight; its snapshot settles it) or when done
  // (our own post-payment line removal fires this subscription).
  subscribe(() => {
    if ($view.classList.contains('hidden')) return;
    if (state.redemption) return;   // the cart is not what this pass is for
    if (state.step === 'details') { render(); return; }
    if (state.step === 'rates' || state.step === 'payment') {
      if (state.busy) return;
      state.order = null;
      state.rates = [];
      state.rateId = null;
      elements = null;
      state.step = 'details';
      state.error = 'Your cart changed. Review it and continue again.';
      render();
    }
  });
}

export function onCheckoutLeave() {
  clearTrackingVisit();
}

/** Hook: called by appRouter when switching to checkout mode. */
export function onCheckoutEnter() {
  clearTrackingVisit();
  // Fresh pass every entry: any prior PI is stale, but contact/address stick
  // around so a returning customer never retypes. A redemption is only in
  // play when the warranty page just armed it; any other entry is the cart.
  if (!state.redemptionArmed) { state.redemption = null; state.redemptionId = ''; }
  state.redemptionArmed = false;
  state.newCode = '';
  state.step = 'details';
  state.order = null;
  state.rates = [];
  state.rateId = null;
  state.busy = false;
  state.error = '';
  elements = null;
  render();
}
