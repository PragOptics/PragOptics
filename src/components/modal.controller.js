import { forgetWay } from '../runtime/teamSite.js';
export function initModalControls() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-modal-action]");
    if (!btn) return;

    switch (btn.dataset.modalAction) {
      case "agreement-open":
        window.openAgreementModal?.();
        break;

      case "agreement-close":
        window.closeAgreementModal?.();
        break;

      case "agreement-submit":
        window.submitAgreementAck?.();
        break;

      case "login-close":
        forgetWay(sessionStorage, { teamOnly: true });   // closed by hand: whoever signs in later stays on this site
        window.closeLoginModal?.();
        break;
    }
  });
}