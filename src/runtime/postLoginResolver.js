// src/runtime/postLoginResolver.js

/**
 * Whether a sign-in that would open the plans opens the account instead, because the person stays on Free.
 *   kept on the account     "Stay on Free", pressed once in any browser (ping.user.staysFree, 2026-12-30, PO-0039); also over a plan that was
 *                           started and never paid, which until then opened the plans at every sign-in
 *   details with no plan    noPlan (2026-12-23): there is nothing to finish
 *   this browser's own      the choice as it was kept until 2026-12-30, for an account with no billing profile
 * A payment being made, a canceled plan's page and a person who asks for the plans (force) are never passed over.
 */
export function staysOnFree({ ping, decision, force = false, chosenHere = false }) {
  if (force || decision?.mode !== "wizard" || Number(decision.wizardStep) !== 1 || decision.banner) return false;
  const bp = ping?.billingProfile;
  const unpaid = String(bp?.status || "").toUpperCase() === "PENDING_SUBSCRIPTION" && !bp?.stripeSubscriptionId;
  if (ping?.user?.staysFree === true && (!bp || unpaid)) return true;
  return bp?.noPlan === true || (!bp && chosenHere);
}

export function resolvePostLoginUI({ ping }) {
  if (!ping) {
    return {
      mode: "none"
    };
  }

  const billingStatus = String(ping?.billingProfile?.status || "").toUpperCase();
  const needsBillingSetup = ping?.needsBillingSetup === true;

  if (!ping.billingProfile || needsBillingSetup) {
    return {
      mode: "wizard",
      wizardStep: 1,
      banner: null,
      dna: null
    };
  }

  switch (billingStatus) {
    case "PAYMENT_PENDING":
      return {
        mode: "wizard",
        wizardStep: 5,
        banner: null,
        dna: {
          speed: "fast",
          title: "Finalizing subscription…",
          subtitle: "Confirming with Stripe…"
        }
      };

    case "CANCELED":
      return {
        mode: "wizard",
        wizardStep: 1,
        banner: "canceled",
        dna: null
      };

    case "PENDING_PROFILE":
    case "PENDING_SUBSCRIPTION":
      return {
        mode: "wizard",
        wizardStep: 1,
        banner: null,
        dna: null
      };

    case "ACTIVE":
      // Subscription is the front end's final step. Environment provisioning
      // and account management live in the PragOptics software, so an active
      // subscriber always resolves to the console regardless of provisioning
      // state (ping.needsProvisioning is intentionally ignored here).
      return {
        mode: "console"
      };

    case "PAST_DUE":
      // A past-due account keeps its console access (the card problem is fixable
      // from Billing), but it lands with a banner pointing at the fix instead of
      // silently working until the next failed renewal.
      return {
        mode: "console",
        banner: "past-due"
      };

    default:
      // An unrecognized status on an account that ALREADY has a billing
      // profile must not be forced back through setup: the wizard's
      // checkout-session call would refuse the state that sent it there, a
      // closed loop with no exit. A profile in an unknown state resolves to
      // the console; only an account with no profile at all sets up.
      return ping.billingProfile
        ? { mode: "console" }
        : { mode: "wizard", wizardStep: 1, banner: null, dna: null };
  }
}
