// src/runtime/cardFields.js
//
// THE CARD FIELD STANDS OPEN (2026-12-30). Every page that takes a card draws Stripe's Payment Element with these options. Left unsaid, Stripe decides whether its fields show at once, and on a live
// account it folded them away behind a press on Card (docs.stripe.com/js/elements_object/create_payment_element, layout.defaultCollapsed, read 2026-12-30).
export const CARD_FIELDS = Object.freeze({ layout: Object.freeze({ type: 'tabs', defaultCollapsed: false }) });
