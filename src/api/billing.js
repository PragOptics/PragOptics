// src/api/billing.js

import { fetchJson } from "../api/client.js";
import { CARD_FIELDS } from "../runtime/cardFields.js";
import { getPricingSelection } from "../wizard/index.js";
import { stripeAppearance } from "./stripeAppearance.js";
import { ensureStripeJs } from "../runtime/stripeLoader.js";
import { busy } from "../account/cards.js";
import { cardErrorWords } from "./stripeWords.js";

export async function handleBillingProfile({
  e,
  getStoredTokens,
  pragopticsToken,
  buildRequestedSubscription,
  BILLING_PROFILE_URL,
  CHECKOUT_SESSION_URL,
  PING_URL,
  setDnaMode,
  gotoStep4,
  gotoStep5,
  pollUntilResolved,
  startPaymentStep
}) {
  e.preventDefault();

  const stored = getStoredTokens();
  const accessToken = stored?.access_token || pragopticsToken;
  if (!accessToken) {
    alert("Please sign in first.");
    return;
  }

  const firstName = document.getElementById("bpFirstName")?.value?.trim();
  const lastName  = document.getElementById("bpLastName")?.value?.trim();
  if (!firstName || !lastName) {
    alert("Enter first and last name.");
    return;
  }

  const customerName = `${firstName} ${lastName}`;

  // The plan step's selection, verbatim. This used to hardcode subType
  // "user", so choosing Partner still subscribed the customer to the user
  // plan; the tier now follows what the cards actually show.
  const sel = getPricingSelection();
  if (!sel?.subType) {
    alert("Pick a plan first.");
    return;
  }

  const requestedSubscription = buildRequestedSubscription({
    subType: sel.subType,
    cadence: sel.cadence,
    addons: sel.addons
  });

  const payload = {
    customerName,
    // decision 24: optional; invoices are made out to it when given (the server checks it, at most 150 characters)
    businessName: String(document.getElementById("bpBusinessName")?.value || "").replace(/\s+/g, " ").trim(),
    primaryEmail: document.getElementById("bpEmail")?.value?.trim(),
    phone: document.getElementById("bpPhone")?.value?.trim() || "",
    addressLine1: document.getElementById("bpAddr1")?.value?.trim(),
    addressLine2: document.getElementById("bpAddr2")?.value?.trim() || "",
    city: document.getElementById("bpCity")?.value?.trim(),
    state: (document.getElementById("bpState")?.value || "").trim(),
    postalCode: document.getElementById("bpPostal")?.value?.trim(),
    country: document.getElementById("bpCountry")?.value?.trim(),
    requestedSubscription
  };

  await fetchJson(BILLING_PROFILE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(payload)
  });

  await startPaymentStep({
    accessToken,
    CHECKOUT_SESSION_URL,
    PING_URL,
    getStoredTokens,
    setDnaMode,
    gotoStep4,
    gotoStep5,
    pollUntilResolved
  });
}


export async function startPaymentStep({
  accessToken,
  CHECKOUT_SESSION_URL,
  PING_URL,
  getStoredTokens,
  setDnaMode,
  gotoStep4,
  gotoStep5,
  pollUntilResolved
}) {
  let csResp;

  try {
    csResp = await fetchJson(CHECKOUT_SESSION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({})
    });
  } catch (err) {
    if (err?.status === 409) {
      setDnaMode("fast", "Finalizing subscription…", "Creating subscription…");
      await pollUntilResolved();
      return;
    }
    if (err?.status === 503) {
      // The backend returns 503 (retryable) when the billing profile row cannot
      // be read or keeps changing. It used to surface nothing; give the customer
      // a clear, honest message so they retry instead of staring at a dead step.
      const e = new Error("Payment setup is busy right now. Wait a moment and try the payment step again.");
      e.status = 503;
      throw e;
    }
    throw err;
  }

  const clientSecret =
    csResp?.paymentIntentClientSecret || csResp?.clientSecret;
  if (!clientSecret) throw new Error("Missing Stripe client secret.");

  const key = window.STRIPE_PUBLISHABLE_KEY || "";
  if (!key) throw new Error("Stripe publishable key not configured.");

  await ensureStripeJs();
  const stripe = window.Stripe(key);
  // The element follows the site theme (light element on the light theme).
  const elements = stripe.elements({ clientSecret, appearance: stripeAppearance() });

  document.getElementById("payment-element").innerHTML = "";
  const paymentEl = elements.create("payment", CARD_FIELDS);
  paymentEl.mount("#payment-element");

  document.getElementById("payNowBtn").disabled = false;
  document.getElementById("payNowBtn").onclick = async (ev) => {
    const btn = ev?.currentTarget || document.getElementById("payNowBtn");
    if (btn?.disabled) return;
    const msg = document.getElementById("payMsg");
    msg.textContent = "Saving payment method…";
    // standing rule c: the button waits for Stripe's answer, saying so, and Back waits with it (a second press would
    // confirm the same card twice)
    const done = busy(btn, "Saving your card…", { hold: [...document.querySelectorAll("#step4 [data-wizard-nav]")], why: "Wait for your card being saved" });

    let error = null;
    try {
      ({ error } = await stripe.confirmSetup({
        elements,
        confirmParams: {
          return_url: `${location.origin}${location.pathname}?post=subscribe`
        },
        redirect: "if_required"
      }));
    } catch (ex) {
      error = ex;
    } finally {
      done();
    }

    if (error) {
      // the site's own sentence, never Stripe's text or a browser's ("Failed to fetch")
      msg.textContent = cardErrorWords(error, { doing: "save" });
      return;
    }

    setDnaMode("fast", "Payment method saved…", "Creating subscription…");
    setTimeout(
      () =>
        gotoStep5(),
      250
    );

    await pollUntilResolved();
  };

  gotoStep4();
}


export async function pollUntilResolved({
  PING_URL,
  getStoredTokens,
  pragopticsToken,
  setDnaMode,
  onResolved
}) {
  const stored = getStoredTokens();
  const accessToken = stored?.access_token || pragopticsToken;
  if (!accessToken) return;

  const started = Date.now();
  const TIMEOUT = 60000;
  // A profile can still read PAST_DUE or CANCELED from a PREVIOUS attempt for
  // the first seconds after a re-subscribe (the activation moves it on once
  // the subscription exists). Only treat those as a real problem once the
  // activation has had time to land.
  const SETTLE_MS = 8000;

  while (Date.now() - started < TIMEOUT) {
    await new Promise(r => setTimeout(r, 1500));

    const ping = await fetchJson(PING_URL, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    sessionStorage.setItem("pragoptics_ping", JSON.stringify(ping));
    const status =
      (ping?.billingProfile?.status || "").toUpperCase();

    if (status === "ACTIVE") {
      setDnaMode("lock", "Activated ✅", "Launching console…");
      onResolved(ping);
      return;
    }

    // The bank asked for extra authentication on the first charge: the
    // account panel's Billing section carries the "Finish authentication"
    // link, so send the customer there instead of leaving "Still working…".
    if (ping?.billingProfile?.paymentActionRequired === true) {
      setDnaMode(
        "idle",
        "Authentication needed",
        "Your bank needs one more step. Open Billing in your account to finish."
      );
      onResolved(ping);
      return;
    }

    if ((status === "PAST_DUE" || status === "CANCELED") && Date.now() - started >= SETTLE_MS) {
      setDnaMode(
        "idle",
        "Subscription issue",
        "Please review billing."
      );
      onResolved(ping);
      return;
    }
  }

  setDnaMode(
    "idle",
    "Still working…",
    "You can safely refresh."
  );
  
}
