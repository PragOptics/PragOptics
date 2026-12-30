import { openModal } from './cards.js';
import { supplierOrderReview } from './supplierOrderReview.js';

// One reviewed order component for direct use and Quark navigation. It never owns authority.
// paysAtCheckout (2026-12-30, PO-0039): the order is prepared in the supplier's store and paid at that store's own Shopify checkout. Without it the
// backend is one from before that day, which puts a finished order into the store, and the words say that. address is the person's own: the order goes
// to their customer, so it is offered and never filled in by itself.
export function openSupplierOrderReview({ supplier, choices, address, valid, onPlace, onError, onClose = () => {}, escape, paysAtCheckout = false }) {
  const e = escape, stillHere = valid;
  const supplierName = supplier.detail?.name || supplier.label || supplier.detail?.shop || 'Supplier';
  const price = (cents, currency) => currency + ' ' + (cents / 100).toFixed(2);
  const addressFields = [['name','Recipient'],['street1','Street'],['street2','Apt or suite'],['city','City'],['state','State or province'],['zip','ZIP or postal code'],['country','Country code'],['phone','Phone (optional)']];
  const ownAddress = !!(address?.street1 && address.city && address.zip);
  // two fields side by side (the panel's own form grid), so the whole order is in view without scrolling the window
  const picker = () => (supplier.detail?.shop ? '<p class="acct-modal-note">Their Shopify store: ' + e(supplier.detail.shop) + '</p>' : '') +
    '<div class="ev-reg-form ev-order-what"><div><label class="acct-label" for="evSupplierOrderVariant">Product and variant</label><select class="acct-input" id="evSupplierOrderVariant"><option value="">Choose a product variant</option>' +
    choices.map(choice => '<option value="' + e(choice.variantId) + '">' + e(choice.productTitle + (choice.variantTitle && choice.variantTitle !== 'Default Title' ? ' · ' + choice.variantTitle : '') + (choice.sku ? ' · ' + choice.sku : '') + ' · ' + price(choice.unitCents, choice.currency)) + '</option>').join('') + '</select></div>' +
    '<div><label class="acct-label" for="evSupplierOrderQuantity">Quantity</label><input class="acct-input" id="evSupplierOrderQuantity" type="number" min="1" max="10000" step="1" value="1"></div></div>' +
    '<label class="acct-check"><input type="checkbox" id="evSupplierOrderShip" checked><span>Send it to this address, your customer’s. A physical product needs one.</span></label>' +
    '<div class="ev-reg-form">' + addressFields.map(([key,title]) => '<div><label class="acct-label" for="evSupplierShip-' + key + '">' + title + '</label><input class="acct-input" id="evSupplierShip-' + key + '" autocomplete="off" value=""></div>').join('') + '</div>' +
    (ownAddress ? '<div class="ev-key-row"><button class="btn btn-sm" type="button" data-shopify-order="mine">Use my own address</button></div>' : '') +
    '<p class="acct-modal-note acct-modal-hint">' + (paysAtCheckout ? 'Shipping and any tax are worked out at their Shopify checkout, where you pay.' : 'Catalog estimate only. The supplier’s fulfillment and billing terms apply. No order is placed by opening this review.') + '</p>' +
    '<p class="acct-error" role="alert" id="evSupplierOrderReviewError" hidden></p><div class="acct-modal-actions"><button class="btn btn-sm" type="button" data-shopify-order="cancel">Cancel</button><button class="btn btn-sm btn-primary" type="button" data-shopify-order="review">Review the order</button></div>';
  let draft = null, formSnapshot = null;
  let modal;
  const close = () => { modal.close(); onClose(); };
  modal = openModal('evConfirmShopifyOrder',
    '<div class="acct-modal-mask" data-shopify-order="cancel"></div><div class="acct-modal is-wide" role="dialog" aria-modal="true" aria-labelledby="evShopifyOrderTitle"><h3 class="acct-modal-h" id="evShopifyOrderTitle">New order at ' + e(supplierName) + '</h3><div id="evSupplierOrderReviewBody">' + picker() + '</div></div>', {
      focus: '#evSupplierOrderVariant',
      onKey: event => { if (event.key === 'Escape') close(); },
      onClick: event => {
        const action = event.target.closest('[data-shopify-order]')?.dataset.shopifyOrder;
        if (action === 'cancel') return close();
        if (action === 'mine') { for (const [key] of addressFields) document.getElementById('evSupplierShip-' + key).value = address[key] || ''; document.getElementById('evSupplierOrderShip').checked = true; return; }
        if (!['review','back','confirm'].includes(action)) return;
        if (!stillHere()) { close(); onError('The environment, lane or supplier changed. Review the order again. No order was placed.'); return; }
        const bodyEl = document.getElementById('evSupplierOrderReviewBody');
        if (action === 'back') { draft = null; bodyEl.innerHTML = picker(); if (formSnapshot) { document.getElementById('evSupplierOrderVariant').value = formSnapshot.variantId; document.getElementById('evSupplierOrderQuantity').value = formSnapshot.quantity; document.getElementById('evSupplierOrderShip').checked = formSnapshot.includeAddress; for (const [key] of addressFields) document.getElementById('evSupplierShip-' + key).value = formSnapshot.address[key]; } document.getElementById('evSupplierOrderVariant')?.focus(); return; }
        if (action === 'review') {
          formSnapshot = { variantId: document.getElementById('evSupplierOrderVariant').value, quantity: document.getElementById('evSupplierOrderQuantity').value, includeAddress: document.getElementById('evSupplierOrderShip').checked, address: Object.fromEntries(addressFields.map(([key]) => [key, document.getElementById('evSupplierShip-' + key).value])) };
          try {
            const shipTo = document.getElementById('evSupplierOrderShip').checked ? Object.fromEntries(addressFields.map(([key]) => [key, document.getElementById('evSupplierShip-' + key).value])) : null;
            draft = supplierOrderReview(choices, document.getElementById('evSupplierOrderVariant').value, document.getElementById('evSupplierOrderQuantity').value, shipTo);
            const summary = draft.summary;
            bodyEl.innerHTML = '<p class="acct-modal-note">' + (paysAtCheckout ? 'Prepare this order at <b>' : 'Place this order with <b>') + e(supplierName) + '</b>?</p><p>' + e(summary.productTitle) + (summary.variantTitle ? ' · ' + e(summary.variantTitle) : '') + (summary.sku ? ' · SKU ' + e(summary.sku) : '') + '</p><p>Quantity: <b>' + summary.qty + '</b></p><p>' + (paysAtCheckout ? 'Price' : 'Catalog estimate') + ': <b>' + e(price(summary.totalCents, summary.currency)) + '</b>' + (paysAtCheckout ? ', before shipping and any tax' : '') + '</p>' +
              (draft.shipTo ? '<p>Ship to: ' + e([draft.shipTo.name,draft.shipTo.street1,draft.shipTo.street2,draft.shipTo.city,draft.shipTo.state,draft.shipTo.zip,draft.shipTo.country,draft.shipTo.phone].filter(Boolean).join(', ')) + '</p>' : '<p>No shipping address included. A physical product will be refused before submission.</p>') +
              '<p class="acct-modal-note">' + (paysAtCheckout ? 'PragOptics prepares the order in the supplier’s Shopify store and shows you the way to their own Shopify checkout. You pay them there and they send it. Nothing is charged before that.' : 'This creates a real supplier order. Your supplier can fulfill it and bill you under your agreement. This does not run the PragOptics Hardware Shop checkout.') + '</p><div class="acct-modal-actions"><button class="btn btn-sm" type="button" data-shopify-order="back">Back</button><button class="btn btn-sm" type="button" data-shopify-order="cancel">Cancel</button>' + (paysAtCheckout ? '<button class="btn btn-sm btn-primary" type="button" data-shopify-order="confirm">Prepare the order</button>' : '<button class="btn btn-sm btn-primary" type="button" data-shopify-order="confirm">Place selected supplier order</button>') + '</div>';
            bodyEl.querySelector('[data-shopify-order="back"]')?.focus();
          } catch (error) { const said = document.getElementById('evSupplierOrderReviewError'); said.textContent = error.message; said.hidden = false; }
          return;
        }
        if (action === 'confirm' && draft) { const reviewed = draft; draft = null; modal.close(); void onPlace(reviewed); }
      }
    });
  return modal;
}
