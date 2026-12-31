import {accountSelection,captureAccountSelection,tableRequest} from './accountContext.js';
import {closePrivateModals,uncoverSession,sessionChanged} from '../account/sessionPrivacy.js';
let idlePrivacyGate = null;
    /*bootsrap.js*/
    
    import { initDnaSwirl, registerLegacyGlobals } from './router.js';
    import { logout, accessToken, forgetSession } from './session.js';
    import { teamSiteAsk, teamSiteReturn, forgetWay, EXTRA_KEY, VISIT_KEY } from './teamSite.js';
    import { openLoginModal, closeLoginModal } from '../ui/login.modal.js';
    import { submitNativeLogin } from '../auth/native.js';
    import { initStarfield } from '../components/starfield.js';
    import { initAgreementModal } from '../components/agreement.modal.js';
    import { fetchJsonWithDna as fetchJson } from '../api/apiWithDna.js';
    import { initLandingExpanders } from '../components/landing.expanders.js';
    import { initDropdownMenu } from '../components/dropdown.js';
    import { toggleViewerMode, setOutput } from '../components/responseViewer.js';
    import { setAppMode, ensureWizardVisibleAndBranded } from '../runtime/appRouter.js';
    import { formatPhone, gotoStep1, gotoStep2, gotoStep3, gotoStep4, gotoStep5, syncWizardAuthIndicator, initPostLoginWizard, buildRequestedSubscription, endFinalizeVeil } from "../wizard/index.js";
    import { handleBillingProfile, startPaymentStep, pollUntilResolved } from "../api/billing.js";
    import { setDnaMode } from "../components/dnaController.js";
    import { showStatusModal, hideStatusModal } from "../components/statusModal.js";
    import { redeemStudioSession, redeemLaneSession, parseStudioHandoff, bindStudioReturnTab, clearLaneRouting, returnExpiredDevToLive, consumeSessionReturnNotice, SESSION_LANE_KEY } from './studioHandoff.js';
    import { promptForCode } from "../auth/twoFactorFlow.js";
    import { initHeaderMenu } from '../components/header.menu.js';
    import { initWizardNavigation } from '../wizard/wizard.controller.js';
    import { initConsoleController } from '../components/console.controller.js';
    import { initWizardForms } from '../wizard/forms.controller.js';
    import { initModalControls } from '../components/modal.controller.js';
    import { loadView } from './viewLoader.js';
    import { setHelixSpeedMul } from '../components/dna_swirl.speed.controller.js';
    import { resolvePostLoginUI, staysOnFree } from "../runtime/postLoginResolver.js";
    import { initFooter, wireContactLinks } from '../components/footer.js';
    import { initCookieNotice } from '../components/cookieNotice.js';
    import { initLegalViewer } from '../components/legalViewer.js';
    import { initExplainer } from '../components/explainer.js';
    import { initTooltips } from '../components/tooltip.js';
    import { syncUserTheme } from './userTheme.js';
    import { initBrochureViewer } from '../components/brochureViewer.js';
    import { renderHardwareGallery } from '../shop/gallery.js';
    import { renderFeaturedProducts } from '../shop/featured.js';
    import { mountTierCards } from '../components/tierCards.js';
    import { renderSoftwareGallery } from '../shop/software.js';
    import { openProductModal, closeProductModal, initProductModal } from '../shop/product-modal.js';
    import { openCart, closeCart, initCartDrawer } from '../shop/cart-drawer.js';
    import { addItem as cartAddItem } from '../shop/cart.js';
    import * as checkout from '../shop/checkout.js';
    import { initWarrantyView, onWarrantyEnter } from '../warranty/warranty.js';
    import { initBuildsView, onBuildsEnter } from '../builds/builds.js';
    import { initAdminView, onAdminEnter, refreshAdminNav } from '../admin/admin.js';
    import { initAccountView, onAccountEnter, presetAccountSection } from '../account/account.js';
    import { createIdleGate } from '../account/idleGate.js';
    import { dueForRenewal } from '../account/sessionGate.js';
    import { busy } from '../account/cards.js';
    import { initJoinView, onJoinEnter } from '../team/join.js';
    import initQuark from '../assistant/quark.js';
    import { PRAG_API_BASE, LANE, STUDIO_URL, apiBaseOf } from "./config.js";
    import { consumeLaneSigninFlag, consumeLaneVerifier, consumeLaneHandoff } from './lane.js';

    bindStudioReturnTab(new URL(STUDIO_URL, location.origin).origin);

    // routePostLogin is now a thin forwarder only
    function routePostLoginForward({ ping }) {
      applyPostLoginResolution({ ping });
      uncoverSession();
    }
    
    
    // Every view mounts into its own host and none reads another, so these
    // load in parallel. They used to be 14 sequential awaits, each waiting on
    // the last, which put roughly 1.5s of pure round-trip latency in front of
    // first paint.
    await Promise.all([
      loadView('/views/header.view.html', 'view-header'),
      loadView('/views/background.view.html', 'view-bg'),
      loadView('/views/landing.view.html', 'view-landing'),
      loadView('/views/wizard.view.html', 'view-wizard'),
      loadView('/views/console.view.html', 'view-console'),
      loadView('/views/shop.view.html', 'view-shop'),
      loadView('/views/software.view.html', 'view-software'),
      loadView('/views/checkout.view.html', 'view-checkout'),
      loadView('/views/warranty.view.html', 'view-warranty'),
      loadView('/views/builds.view.html', 'view-builds'),
      loadView('/views/admin.view.html', 'view-admin'),
      loadView('/views/account.view.html', 'view-account'),
      loadView('/views/join.view.html', 'view-join'),
      loadView('/views/modals/modals.view.html', 'view-modals'),
      loadView('/views/legal.view.html', 'view-legal'),
      loadView('/views/footer.view.html', 'view-footer')
    ]);

    // background exists now, so the starfield can bind to its canvas
    requestAnimationFrame(() => {
      initStarfield({
        canvasId: "bg-stars",
        starCount: 160
      });
    });
    initLegalViewer({
      termsPath: "/docs/PragOptics-Subscriber-Agreement.md",
      privacyPath: "/docs/PragOptics-Privacy.md",
      licensePath: "/docs/omni-LICENSE.md"
    });

    initBrochureViewer({ src: "/docs/brochure-view.html" });

    // The "How it works" pop-outs: one text link per complex surface, a short
    // human-written explainer from /docs/explain/ in the legal viewer's frame.
    initExplainer();
    // One smart tooltip for the whole site: a floating bubble that flips above
    // or below by where the anchor sits and clamps to the edges, so nothing is
    // cut off near a screen edge (src/components/tooltip.js).
    initTooltips();
    // A page that loads with a session already in it: the account's theme
    // and the footer toggle's absence apply at once (src/runtime/userTheme.js).
    syncUserTheme();

    initFooter();
    const sessionReturnNotice = consumeSessionReturnNotice(sessionStorage);
    if (sessionReturnNotice) setTimeout(() => showStatusModal({
      mode: sessionReturnNotice === 'suspended' ? 'error' : 'info',
      message: sessionReturnNotice === 'suspended' ? 'This account is suspended. Contact support@bridgesindust.com.' : 'Your session has expired. Please sign in again.'
    }), 100);
    // Every "write to us" link on the page opens the Contact form instead of the visitor's mail app (2026-11-15; components/contactForm.js).
    wireContactLinks();
    initCookieNotice();

    initHeaderMenu();

    // Shop: render the hardware + software galleries into their view shells,
    // wire the detail modal, cart drawer, and checkout page.  Exposing the
    // three action handlers on window lets header.menu.js dispatch to them
    // without needing to import the modules.
    renderHardwareGallery('shopGallery');
    renderFeaturedProducts('featuredProducts');
    // The plans section on the landing: Free plus the priced tiers, public prices.
    mountTierCards('landingPlanCards', { heading: '', sub: '' });
    renderSoftwareGallery('softwareGallery');
    initProductModal();
    initCartDrawer();
    checkout.initCheckoutView();
    initWarrantyView();
    initBuildsView();
    initAdminView();
    initAccountView();
    initJoinView();
    window.openProductModal  = openProductModal;
    window.closeProductModal = closeProductModal;
    window.openCart          = openCart;
    window.closeCart         = closeCart;
    window.addToCart         = (pid, variant) => cartAddItem(pid, variant || null, 1);
    window.onEnterMode       = (mode) => {
      if (mode !== 'wizard') endFinalizeVeil();
      if (mode === 'checkout') checkout.onCheckoutEnter();
      else checkout.onCheckoutLeave?.();
      if (mode === 'warranty') onWarrantyEnter();
      if (mode === 'builds') onBuildsEnter();
      if (mode === 'admin') onAdminEnter();
      if (mode === 'account') onAccountEnter();
      if (mode === 'join') onJoinEnter();
    };

    // Quark — the front-end assistant: only signed in. A docked chat on the Profile Home tab, the character in the corner elsewhere. It wraps
    // the onEnterMode hook just above (chaining, never replacing it) and places itself for the view
    // showing now. It reads the platform's own capability knowledge to guide a launch in plain words.
    initQuark();

    const _mountSwirl = () => {
      // one frame later ensures layout metrics exist
      requestAnimationFrame(() => initDnaSwirl?.());
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _mountSwirl, { once: true });
    } else {
      _mountSwirl();
    }

    initWizardNavigation();

    initLandingExpanders();

    initWizardForms();

    initModalControls();

        // snapshot wizard DOM so we can restore it if anything ever wipes platformFlow
    const __flow = document.getElementById("platformFlow");
    if (__flow && !window.__wizardFlowMarkup) {
      window.__wizardFlowMarkup = __flow.innerHTML;
    }


    /* ===========================
       CONFIG
       =========================== */
    // PRAG_API_BASE comes from ./config.js (lane switch: dev vs live)
    const PING_URL        = `${PRAG_API_BASE}/ping`;
    const AUTH_URL        = `${PRAG_API_BASE}/auth`;
    const BILLING_PROFILE_URL  = `${PRAG_API_BASE}/billing/profile`;
    const CHECKOUT_SESSION_URL = `${PRAG_API_BASE}/billing/checkout-session`;
    const AGREEMENT_MD_URL = "/docs/PragOptics-Subscriber-Agreement.md";
    const STRIPE_PORTAL_LOGIN_URL = "https://billing.stripe.com/p/login/4gM00beIf91O1Kzc3DdjO00";


    initConsoleController({
      apiBase: PRAG_API_BASE,
      getStoredTokens
    });

    /* ===========================
       CONTINUE WITH FREE
       =========================== */
    // Free is a real destination, not a wizard failure. A signed-in owner
    // with no billing profile who chose "Continue with Free" lands in the
    // console on later loads instead of being marched back to step 1. The
    // choice is keyed per user so a shared browser never inherits another
    // account's answer, and a storage failure reads as "not chosen": the
    // wizard is the safe default. Declared ahead of the rehydrate below,
    // which already resolves a stored ping.
    let lastPing = null;

    function freeContinueKey(ping) {
      return 'pragoptics_free_continue_v1:' + (ping?.user?.userId || '');
    }

    function readFreeContinue(ping) {
      try { return localStorage.getItem(freeContinueKey(ping)) === '1'; }
      catch { return false; }
    }

    function writeFreeContinue(ping) {
      try { localStorage.setItem(freeContinueKey(ping), '1'); }
      catch { /* storage blocked: the choice holds for this page only */ }
    }

    // And kept with the account since 2026-12-30 (PO-0039), so another browser does not open it on the plans again. A press that
    // could not be written there still holds in this browser, and the next sign-in here writes it (applyPostLoginResolution).
    async function keepFreeOnAccount(ping) {
      const token = getStoredTokens()?.access_token;
      if (!token || !ping?.user) return;
      try {
        const kept = await fetchJson(`${PRAG_API_BASE}/account/preferences`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ staysFree: true }) });
        ping.user.staysFree = true;
        // a plan that was started and never paid was set aside with it (the backend says so): nothing is left to finish
        if (kept?.planSetAside && ping.billingProfile) { ping.billingProfile.requestedSubscription = null; ping.billingProfile.noPlan = true; }
        sessionStorage.setItem('pragoptics_ping', JSON.stringify(ping));
      } catch { /* a backend from before that day, or no answer: this browser holds it */ }
    }

    function cachedPing() {
      try {
        const p = JSON.parse(sessionStorage.getItem('pragoptics_ping') || 'null');
        if (p) return p;
      } catch { /* fall through to the last ping this page resolved */ }
      return lastPing;
    }

    // The signed-in landing, shared by every resolved sign-in (an active
    // subscriber, a Free owner who continued): the account panel on Profile
    // (Cameron, 2026-09-15; it was the API console before). The console is
    // authenticated in the same breath, so it is ready when the user goes
    // there from the menu. The past-due bar renders on any view.
    function enterConsole(banner = null) {
      const flow = document.getElementById("platformFlow");
      if (flow) {
        flow.style.display = "none";
      }
      window.setConsoleAuthenticated?.();
      // a section the address bar names (/#account?section=licensing) is where this lands, not Profile first
      let wanted = "profile";
      try { if (/^#account/i.test(String(location.hash || ""))) wanted = new URLSearchParams(String(location.hash).split("?")[1] || "").get("section") || "profile"; } catch { /* Profile */ }
      presetAccountSection(wanted);
      setAppMode("account");
      renderConsoleBanner(banner);
    }

    // A slim, dismissible notice on console landing. Today it carries only the
    // past-due nudge: a customer whose renewal failed lands working but is told,
    // with a one-click route to Billing, instead of finding out at the next
    // failed charge. A bottom bar, so it never fights the fixed site header.
    function renderConsoleBanner(kind) {
      document.getElementById("pragConsoleBanner")?.remove();
      if (kind !== "past-due") return;
      const bar = document.createElement("div");
      bar.id = "pragConsoleBanner";
      bar.setAttribute("role", "status");
      bar.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:1200;display:flex;gap:12px;align-items:center;" +
        "justify-content:center;flex-wrap:wrap;padding:10px 16px;background:color-mix(in srgb, var(--danger) 16%, transparent);" +
        "border-top:1px solid color-mix(in srgb, var(--danger) 45%, transparent);color:var(--danger-text);font:600 0.85rem system-ui,sans-serif;";
      const msg = document.createElement("span");
      msg.textContent = "Your last payment did not go through. Update your payment method to keep your subscription active.";
      const manage = document.createElement("button");
      manage.type = "button";
      manage.textContent = "Manage billing";
      manage.style.cssText =
        "cursor:pointer;border:1px solid color-mix(in srgb, var(--danger) 60%, transparent);background:color-mix(in srgb, var(--danger) 20%, transparent);" +
        "color:var(--danger-text);border-radius:8px;padding:5px 12px;font:inherit;";
      manage.onclick = () => {
        document.getElementById("pragConsoleBanner")?.remove();
        window.presetAccountSection?.("subscription");
        window.setAppMode?.("account");
      };
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.setAttribute("aria-label", "Dismiss");
      dismiss.textContent = "✕";
      dismiss.style.cssText = "cursor:pointer;border:none;background:transparent;color:var(--danger-text);font:inherit;";
      dismiss.onclick = () => document.getElementById("pragConsoleBanner")?.remove();
      bar.append(msg, manage, dismiss);
      document.body.appendChild(bar);
    }

    async function continueWithFree() {
      const ping = cachedPing();
      writeFreeContinue(ping);
      const kept = keepFreeOnAccount(ping);
      // A plan that was started is set aside by that call, and the account's pages read the plan when they open: they open after the answer, or Billing
      // goes on saying "Finish subscribing" until the next visit (2026-12-30, seen on live). Nobody waits longer than three seconds for it.
      if (ping?.billingProfile?.requestedSubscription) {
        const button = document.querySelector('#wizardView [data-wizard-action="continue-free"]');
        if (button) button.disabled = true;
        await Promise.race([kept, new Promise((go) => setTimeout(go, 3000))]);
        if (button) button.disabled = false;
      }
      // The wizard menu entry stays: a plan is one click away from the same
      // menu, and that route forces the wizard open regardless of this choice.
      setWizardMenuVisible(true);
      enterConsole();
    }

    // A tab opened by the studio's door inherits a COPY of the opener tab's session storage, every origin's,
    // and the opener was this site's own tab before it became the studio: its old token rides along and, once
    // expired, drew "Your session has expired" over a tab that was about to be signed in by the code in the
    // hash (Cameron, 2026-09-20). A handoff in the hash means a fresh session is coming: the inherited one goes first.
    if (/^#handoff=/.test(String(location.hash || ""))) {
      try { sessionStorage.removeItem("pragoptics_tokens"); sessionStorage.removeItem("pragoptics_ping"); } catch { /* nothing inherited */ }
    }

    // A provider's or Microsoft's answer in the address is kept BEFORE the rehydrate below enters the panel: that entry
    // rewrites the address to #account?section=<id>, and the answer (Microsoft's confirm ticket with it) was gone before
    // routeToAccountOnLoad read it (captureAccountReturn says how).
    captureAccountReturn();

    // ✅ Rehydrate API console auth state from stored ping/token
    try {
      const storedTokens = getStoredTokens();
      const storedPing = JSON.parse(
        sessionStorage.getItem("pragoptics_ping") || "null"
      );

      if (storedTokens?.access_token && storedPing) {
        window.setConsoleAuthenticated?.();
        forgetWay(sessionStorage);   // a page that opens signed in goes where its address says, not where a sign-in that was given up wanted to go (runtime/teamSite.js)
        applyPostLoginResolution({ ping: storedPing });
      }
    } catch {
      // noop – console will remain unauthenticated
    }
    /* ===========================
       STATE
       =========================== */
    let pragopticsToken = null;
    // ✅ wizard lifecycle guard (authoritative)
    window.__wizardInit = false;


// ✅ authRouter contract: bootstrap owns token persistence
function setToken(tokens, {renewal=false} = {}) {
  if (!renewal) closePrivateModals();
  pragopticsToken = tokens?.access_token || null;

  if (tokens) {
    sessionStorage.setItem(
      "pragoptics_tokens",
      JSON.stringify(tokens)
    );
  } else {
    sessionStorage.removeItem("pragoptics_tokens");
  }
  sessionChanged({renewal});
}
    /* ===========================
       NAV / ENTRY
       =========================== */
    const navLaunchBtn = document.getElementById("navLaunch");
    if (navLaunchBtn) {
      navLaunchBtn.addEventListener("click", openAgreementModal);
    }
    /* ===========================
       DROPDOWN MENU (same behavior as devconsole)
       =========================== */
       initDropdownMenu();

    // Mark which lane this browser is on so lane-specific UI can react in CSS.
    // Public signup is a LIVE-only path; on dev the entry points are hidden
    // (and the route is refused server-side regardless).
    try { document.documentElement.setAttribute('data-lane', LANE); } catch {}




    /* ===========================
       TOKENS
       =========================== */
    function getStoredTokens() {
      try { return JSON.parse(sessionStorage.getItem("pragoptics_tokens") || "null"); }
      catch { return null; }
    }

    function isAccessTokenValid() {
      try {
        const raw = sessionStorage.getItem("pragoptics_tokens");
        if (!raw) return false;

        const { access_token } = JSON.parse(raw);
        if (!access_token) return false;

        const parts = access_token.split(".");
        if (parts.length < 2) return false;

        // base64url -> base64 (+ padding)
        let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        while (b64.length % 4) b64 += "=";

        const payload = JSON.parse(atob(b64));
        const now = Math.floor(Date.now() / 1000);

        return Number(payload.exp) > now;
      } catch {
        return false;
      }
    }

    function isSessionActive() {
      return !!getStoredTokens()?.access_token && isAccessTokenValid();
    }

    /* ===========================
       SLIDING SESSION
       A token lives one hour. In its last ten minutes, if the person has
       clicked or typed within the token's own lifetime (its expiry minus its
       issue time; 30 minutes for a token without an issue time), the app
       trades it for a fresh one (POST v1/auth/refresh re-reads the account row
       and refuses past the absolute session age), so "Are you still there?"
       offers I'm Back through that hour and a tab left longer lapses when its
       token runs out (PO-0134, Cameron 2026-12-12: "WHY WOULD IT NOT BE WHAT
       THE TOKEN IS"; it was 15 minutes, then 30, both shorter than the token). A lane
       without the route answers 404 once and the app stops asking for the
       rest of this session. Any other failure changes nothing: the next
       real request decides, exactly as before.
       =========================== */
    const REFRESH_URL = `${PRAG_API_BASE}/auth/refresh`;
    const REFRESH_WINDOW_S = 600;
    const ACTIVE_WITHIN_MS = 30 * 60 * 1000;
    let lastActivityAt = Date.now();
    let refreshUnsupported = false;
    let refreshInFlight = null;   // { token, promise }: the renewal under way; whoever asks meanwhile for the same token gets ITS answer
    const REFRESH_TIMEOUT_MS = 20000;   // an answer that never comes ends here, so nothing waits on it for ever
    for (const ev of ["pointerdown", "keydown", "touchstart"]) {
      window.addEventListener(ev, () => { lastActivityAt = Date.now(); void renewAtUse(); }, { passive: true, capture: true });
    }
    function accessTokenExp(token) {
      try {
        const parts = String(token || "").split(".");
        if (parts.length < 2) return 0;
        let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        while (b64.length % 4) b64 += "=";
        return Number(JSON.parse(atob(b64)).exp) || 0;
      } catch { return 0; }
    }
    function accessTokenLifetimeMs(token) { try { let b64 = String(token || "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); while (b64.length % 4) b64 += "="; const claims = JSON.parse(atob(b64)); const ms = (Number(claims.exp) - Number(claims.iat)) * 1000; return ms > 0 ? ms : 0; } catch { return 0; } }
    /** At a click or a key once the token is ten minutes old (sessionGate.js dueForRenewal), so that I'm back has its hour from about the last one. */
    async function renewAtUse() { const t = getStoredTokens()?.access_token; if (!t || ageReached === t || !dueForRenewal({ left: accessTokenExp(t) * 1000 - Date.now(), life: accessTokenLifetimeMs(t), used: true })) return; await maybeRefreshSession("used"); }
    let ageReached = "";   // the token the service would not renew any more: its sign-in is twelve hours old; it is good until it runs out
    // `force` skips the window and activity gates (an explicit extend, or a proof on dev); "used" is a click or a key, and an answer that never came changes nothing then.
    // A RENEWAL ALREADY UNDER WAY ANSWERS FOR EVERYONE WHO ASKS MEANWHILE (Cameron, 2026-12-27: "THE IM BACK IS BROKEN AND THE TRY AGAIN DOESNT WORK"). A press on I'm back
    // is itself a press: the listener above starts the renewal at use a moment before the button asks for its own. The button's was answered "busy", which the window showed
    // as "Your session could not be verified", and Try again met the same until the first answer had come (Claude's 5bd2158 of that morning, never run together with a press).
    // As the Studio does (PragOpticsUI app/src/api/auth.js), the second asker for the same token gets the answer of the one under way.
    async function maybeRefreshSession(force = false) {
      if (refreshUnsupported) return { refreshed: false, reason: "unsupported" };
      const tokens = getStoredTokens();
      if (!tokens?.access_token) return { refreshed: false, reason: "no-session" };
      if (refreshInFlight?.token === tokens.access_token) return refreshInFlight.promise;
      const left = accessTokenExp(tokens.access_token) - Math.floor(Date.now() / 1000);
      if (left <= 0) { invalidateSession("expired"); openLoginModal("login"); return { refreshed: false, reason: "already-expired" }; }
      if (!force && ageReached === tokens.access_token) return { refreshed: false, reason: "maximum-age" };
      if (!force && left > REFRESH_WINDOW_S) return { refreshed: false, reason: "not-yet", secondsLeft: left };
      if (!force && Date.now() - lastActivityAt > (accessTokenLifetimeMs(tokens.access_token) || ACTIVE_WITHIN_MS)) return { refreshed: false, reason: "idle" };
      const request = { token: tokens.access_token, promise: renewSession(tokens, force) };
      refreshInFlight = request;
      try { return await request.promise; }
      finally { if (refreshInFlight === request) refreshInFlight = null; }
    }
    async function renewSession(tokens, force) {
      try {
        const res = await fetch(REFRESH_URL, { method: "POST", headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS) });
        if (res.status === 404) { refreshUnsupported = true; return { refreshed: false, reason: "unsupported" }; }
        const data = await res.json().catch(() => ({}));
        if (getStoredTokens()?.access_token !== tokens.access_token) return { refreshed:false, reason:'session-changed' };
        if (res.ok && data?.tokens?.access_token) {
          setToken({ ...tokens, ...data.tokens }, {renewal:true});
          return { refreshed: true, secondsLeft: accessTokenExp(data.tokens.access_token) - Math.floor(Date.now() / 1000) };
        }
        if (res.status === 401 && data?.code === "SESSION_MAX_AGE" && force !== true) { ageReached = tokens.access_token; return { refreshed: false, reason: "maximum-age" }; }
        if (res.status === 401 && data?.code === "SESSION_MAX_AGE") return { refreshed: false, reason: "maximum-age" };
        if (res.status === 401 || res.status === 403) { invalidateSession("expired"); openLoginModal("login"); return { refreshed: false, reason: `http-${res.status}` }; }
        if (force !== "used") idlePrivacyGate?.pause();
        return { refreshed: false, reason: `http-${res.status}` };
      } catch {
        if (force !== "used") idlePrivacyGate?.pause();
        return { refreshed: false, reason: "network" };
      }
    }
    setInterval(() => { maybeRefreshSession(); }, 60 * 1000);
    window.addEventListener("focus", () => { maybeRefreshSession(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) maybeRefreshSession(); });
    window.pragRefreshSession = maybeRefreshSession;

    function getWizardMenuEl() {
      return document.getElementById("navWizard");
    }

    function setWizardMenuVisible(on) {
      const el = getWizardMenuEl();
      if (!el) return;
      el.classList.toggle("hidden", !on);
    }

    function invalidateSession(reason = "expired") {
    closePrivateModals();
    // Clear all privileged UI
    clearAllWizardSurfaces();
    setWizardMenuVisible(false);

    // Reset auth indicator explicitly
    const indicator = document.getElementById("authIndicator");
    if (indicator) indicator.classList.remove("signed-in");

    // Restore landing CTAs (Get Started) and the plans section
    document.querySelectorAll(".hero .cta").forEach(el => {
      el.classList.remove("hidden");
    });
    setTimeout(() => window.syncLandingPlans?.(), 0);

    // Reset stored auth (frontend-only; backend remains authoritative). The
    // cached ping goes with it: a stale payload made the landing plan cards
    // read "Your plan" for a visitor whose session had merely expired.
    sessionStorage.removeItem("pragoptics_tokens");
    sessionStorage.removeItem("pragoptics_ping");
    clearLaneRouting(sessionStorage, localStorage);
    sessionChanged();

    // Drop any lane override too, so an expired session on the dev lane returns
    // this browser to its host default (live on pragoptics.com) on next load,
    // rather than stranding it on the sandbox. localStorage cart/queues stay.
    try { localStorage.removeItem("pragoptics_lane_override"); } catch {}

    // The token is gone, so Login must come back and Logout/Admin must go.
    // logout() reloads the page and boot handles it, but expiry does not
    // reload, so refresh the nav here too.
    refreshAdminNav();

    // Return app to safe baseline
    setAppMode("landing");
    uncoverSession();
    if (returnExpiredDevToLive({ lane: LANE, host: location.hostname, reason, session: sessionStorage, legacy: localStorage, navigate: target => window.location.replace(target) })) return true;

    // User feedback (once per action)
    //
    // "suspended" is the operator suspending an account that is ALREADY signed
    // in. The backend refuses every authenticated call the moment the status
    // flips (auth/getUser.js blocks the status and the patch bumps the session
    // epoch), but the console used to just fill with per-section "not
    // available" tiles. Say it once, in the same words sign-in uses, and put
    // the user back on the landing page signed out.
    if (reason === "suspended") {
      showStatusModal({
        mode: "error",
        message: "This account is suspended. Contact support@bridgesindust.com."
      });
    } else if (reason === "expired") {
      showStatusModal({
        mode: "info",
        message: "Your session has expired. Please sign in again."
      });
    }
  }

    function updateWizardMenuFromPing(ping) {
      // expired token → wizard is meaningless
      if (!isSessionActive()) {
        setWizardMenuVisible(false);
        return { mode: "expired" };
      }

      const decision = resolvePostLoginUI({ ping });
      const needsWizard = decision.mode === "wizard";

      setWizardMenuVisible(needsWizard);
      return decision;
    }

    // make it available to all view controllers
    window.isAccessTokenValid = isAccessTokenValid;
    window.invalidateSession = invalidateSession;
    // Make a dormant session honest: after 30 min idle, a signed-in tab shows "Are you still there?" and resumes with a forced
    // session refresh (window.pragRefreshSession) or sign-in — the front-end twin of the studio's idle gate (Cameron 2026-11-18).
    try { idlePrivacyGate = createIdleGate(); idlePrivacyGate.start(); } catch (e) { invalidateSession('signin'); openLoginModal('login'); }
    // The session's state is settled here: the account's theme and the footer
    // toggle's absence follow it (src/runtime/userTheme.js).
    syncUserTheme();

    /* ===========================
       AGREEMENT MODAL
       =========================== */
       
      const agreement = initAgreementModal({ agreementUrl: AGREEMENT_MD_URL }) || {};
      const openAgreementModal  = agreement.openAgreementModal  || (() => {});
      const closeAgreementModal = agreement.closeAgreementModal || (() => {});
      const submitAgreementAck  = agreement.submitAgreementAck  || (() => {});


    /* ===========================
       LOGIN + CALLBACK
       =========================== */

/* Sign-in is the modal on this page: openLoginModal -> submitNativeLogin.
   launchLogin used to redirect the browser to the CIAM authorize URL and take
   the session back through ?authResult=. Both halves of that flow are gone. */
function launchLogin() {
  openLoginModal();
}


// force: an explicit "open the wizard" from the menu. It bypasses the
// Continue-with-Free gate so that route always mounts the wizard.
function applyPostLoginResolution({ ping, force = false }) {
  if (!isSessionActive()) {
    invalidateSession("expired");
    return;
  }

  if (ping) lastPing = ping;

  // Internal-only nav follows the freshly resolved identity.
  refreshAdminNav();
  window.syncLandingPlans?.();


  const decision = updateWizardMenuFromPing(ping);
  const token = getStoredTokens()?.access_token;

  // A sign-in that started on the warranty page goes back there (warranty.js
  // sets the flag right before opening the modal) instead of landing in the
  // console or the wizard. One shot; the menu keeps its wizard entry.
  if (!force) {
    let back = "";
    try { back = sessionStorage.getItem("pragoptics_return_to") || ""; sessionStorage.removeItem("pragoptics_return_to"); } catch { back = ""; }
    if (back === "warranty") {
      clearBillingLandingOnly();
      setAppMode("warranty");
      window.dispatchEvent(new CustomEvent("pragoptics:warranty-resume"));
      return;
    }
    // A sign-in that started on a team invite goes back to the invite, with
    // the token still stashed, so accepting is one click away.
    if (back === "join") {
      clearBillingLandingOnly();
      setAppMode("join");
      window.dispatchEvent(new CustomEvent("pragoptics:join-resume"));
      return;
    }
    // A sign-in that started on the Builds board (its Sign in, decision 34: a build opens only signed in) goes back to
    // the board, where the rows now open (builds.js onBuildsEnter, from onEnterMode).
    if (back === "builds-board") {
      clearBillingLandingOnly();
      setAppMode("builds");
      return;
    }
    // A provider sent the customer back (Stripe's setup) while the session had
    // lapsed: the sign-in lands on the Environment section, where the card
    // reads the stashed return and catches up.
    // A card link (2026-09-16) or a provider's return: the sign-in lands on the
    // account section it named; the card itself is kept in pragoptics_open_card
    // and consumed once that section renders.
    // The software (2026-09-16): a sign-in that started from it goes straight to it when the lane hosts it.
    if (back === "software") {
      let extra = "";
      try { extra = sessionStorage.getItem("pragoptics_software_extra") || ""; sessionStorage.removeItem("pragoptics_software_extra"); } catch { extra = ""; }
      (window.pragGoToSoftware || location.assign.bind(location))(STUDIO_URL, extra);
      return;
    }
    if (["profile", "products", "subscription", "team", "environment", "orders", "builds"].includes(back)) {
      clearBillingLandingOnly();
      presetAccountSection(back);
      setAppMode("account");
      return;
    }
  }

  // Always start by cleaning secondary UI
  clearBillingLandingOnly();

  // A person who stays on Free goes to the account, not back to step 1; what is really open (a payment, a canceled plan's
  // page) always wins: staysOnFree in postLoginResolver.js says when. The wizard menu entry stays visible
  // (updateWizardMenuFromPing just set it).
  if (staysOnFree({ ping, decision, force, chosenHere: readFreeContinue(ping) })) {
    // a choice only this browser holds is handed to the account (a backend that keeps it says false until then)
    if (ping?.user?.staysFree === false && readFreeContinue(ping)) void keepFreeOnAccount(ping);
    enterConsole();
    return;
  }

  if (decision.mode === "wizard") {
    ensureWizardStepsPresent();

    setAppMode("wizard");

    showWizardFlow();

    // ✅ single, deterministic init gate
    if (!window.__wizardInit) {
      initPostLoginWizard(token, ping);
      window.__wizardInit = true;
    }
    
    syncWizardAuthIndicator();

    ensureWizardVisibleAndBranded(ping, {
      title: "PragOptics™ Billing",
      hint:
        decision.banner === "canceled"
          ? "Your subscription was canceled. Restart billing anytime."
          : decision.urgent
          ? "Payment action required."
          : "Manage your subscription and billing details.",
      hasTokens: !!token
    });

    if (decision.banner === "canceled") {
      showCanceledBanner();
    }

    if (decision.wizardStep) {
  const step = Number(decision.wizardStep);

  if (step === 1) gotoStep1();
  else if (step === 2) gotoStep2();
  else if (step === 3) gotoStep3();
  else if (step === 4) gotoStep4();
  else if (step === 5) gotoStep5();
}

    if (decision.dna) {
      setDnaMode(
        decision.dna.speed,
        decision.dna.title,
        decision.dna.subtitle
      );
    }

    return;
  }


  if (decision.mode === "billingLanding") {
    // Billing is managed natively in the account panel now; the old
    // read-only billing landing surface is gone.
    presetAccountSection('subscription');
    setAppMode('account');
    return;
  }

  if (decision.mode === "console") {
    enterConsole(decision.banner);
    return;
  }
}

window.applyPostLoginResolution = applyPostLoginResolution;



  /* Removed: handlePragOpticsCallback().

     It ran on every page load, read an authResult parameter out of the URL,
     and called setToken() with whatever tokens that JSON contained. Nothing
     checked where the value came from, and it was dug out of three different
     places in the query string, so it was hard NOT to trigger.

     Anyone could therefore hand a customer a link to this site carrying their
     own access token and have the browser adopt it as the session. The
     customer sees a normal signed-in page and keeps working - billing address,
     phone, warranty registration - into an account that belongs to the
     attacker, who reads it at leisure. Classic session fixation.

     It existed to receive the CIAM redirect. That flow is gone; the login
     modal posts credentials and gets a token in the response body, which
     never puts a session in a URL. */


    /* ===========================
       DEV CONSOLE FUNCTIONS
       =========================== */

    async function callPragOpticsAuth() {
      try {
        const stored = getStoredTokens();
        const accessToken = stored?.access_token;
        const data = await fetchJson(AUTH_URL, { headers: accessToken ? { Authorization:`Bearer ${accessToken}` } : {} });
        setOutput({ endpoint: "/auth", response: data });
      } catch (e) {
        setOutput({ endpoint: "/auth", error: e.message || String(e) });
      }
    }

    async function callPragOpticsPing() {
      try {
        const stored = getStoredTokens();
        const accessToken = stored?.access_token;
        const data = await fetchJson(PING_URL, { headers: accessToken ? { Authorization:`Bearer ${accessToken}` } : {} });
        setOutput({ endpoint: "/ping", response: data });
      } catch (e) {
        setOutput({ endpoint: "/ping", error: e.message || String(e) });
      }
    }




      // ===========================
      // LANDING CTA GATING
      // ===========================

    function isUserLoggedIn() {
      try {
        const tokens = getStoredTokens();
        return !!tokens?.access_token;
      } catch {
        return false;
      }
    }


    if (isUserLoggedIn()) {
      document.querySelectorAll(".hero .cta").forEach(el => {
        el.classList.add("hidden");
      });
    }

    // The signup entries share one rule: the landing plans section and the
    // menu's Get Started are for visitors, hidden once signed in, and hidden on
    // the dev lane, which has no signup.
    window.syncLandingPlans = () => {
      const off = (LANE === "dev") || isUserLoggedIn();
      document.getElementById("landingPlans")?.classList.toggle("hidden", off);
      document.getElementById("navGetStarted")?.classList.toggle("hidden", off);
    };
    window.syncLandingPlans();

    /* ===========================
       BOOT
       =========================== */

    setAppMode("landing");

    // Deep-link support: codex/app links use "/#mode=shop" etc. Parse the hash
    // on load and route to that surface so those links land correctly instead
    // of always showing landing.
    // One Studio opening at a time (goToSoftware, further down). Declared HERE, above the router that runs while the page loads: declared beside its function,
    // it did not exist yet when a signed-in person loaded a /#software address, and the Studio never opened ("Cannot access 'openingStudio' before
    // initialization", from 2026-12-05 until it was seen on live on 2026-12-27 with the address of a shop's counter).
    let openingStudio = false;
    (function routeFromHash() {
      // THE DOOR BACK FROM THE STUDIO (2026-09-20): the studio's account panel opens this site in a new tab, which
      // has no session (sessionStorage is per tab), so the studio mints the same one-time code the site mints for it
      // and lands here as /#handoff=<code>&to=account?section=environment. The code is redeemed once on this lane,
      // the session stored exactly as a sign-in stores it, and the tab lands on the section asked for.
      const hm = parseStudioHandoff(location.hash);
      if (hm) { redeemStudioHandoff(hm.code, hm.to, hm.lane); return; }
      const m = String(location.hash || "").match(/mode=(landing|console|shop|software|checkout|warranty|builds|admin)/);
      if (m) setAppMode(m[1]);
      // Warranty-card short link: /#warranty (with optional &device=)
      else if (/^#warranty/i.test(String(location.hash || ""))) setAppMode("warranty");
      // Ownership-transfer short link: /#transfer (same page, transfer mode)
      else if (/^#transfer/i.test(String(location.hash || ""))) setAppMode("warranty");
      // Redemption short link: /#redeem (same page, redeem mode; used by the
      // replacement-card email)
      else if (/^#redeem/i.test(String(location.hash || ""))) setAppMode("warranty");
      // Team invite link (the invite email): /#join/<token>
      else if (/^#join/i.test(String(location.hash || ""))) { setAppMode("join"); setTimeout(() => window.pragJoin?.(), 50); }
      // Guest order tracking short link (the confirmation email): /#track
      else if (/^#track/i.test(String(location.hash || ""))) { setAppMode("checkout"); window.pragTrackOrder(); }
      // Report a site or an account (2026-09-24, the community standards): /#report opens the form over the landing, signed in or not
      else if (/^#report/i.test(String(location.hash || ""))) import("../components/footer.js").then((m) => m.openReportSite()).catch(() => {});
      // The account panel: /#account (and a provider's return, /?connect=stripe&id=...#account).
      // Signed in, it opens the panel; signed out, the sign-in modal opens and the
      // sign-in lands on the section the return needs.
      else if (/^#account/i.test(String(location.hash || ""))) routeToAccountOnLoad();
      // The software (2026-09-16): /#software sends a signed-in account straight to it once it is hosted (ping.software.url); signed out, the sign-in lands there.
      else if (/^#software/i.test(String(location.hash || ""))) landOnSoftware();
    })();

    // A TRANSFER LINK NEVER CHOOSES THE LANE (2026-12-21). Cameron's rule: a tab reaches Dev only through the
    // operator's lane switch. Until that day the link's own lane word chose this load's backend before anything was
    // proven, so /#handoff=<any 32 letters>&lane=dev put a signed-out visitor's tab on Dev and, when the code did not
    // redeem, opened the Dev sign-in on pragoptics.com. Now the page stays on its own lane, as the Studio does with
    // its link: the code is redeemed on the lane the link names, and only a session that lane itself has answered
    // for is stored, with the lane beside it, and the tab reloaded onto it (every module read its backend at load).
    // A code that does not redeem changes nothing, and the page says so on the lane it was on.
    async function redeemStudioHandoff(code, to, lane) {
      try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the hash is read once */ }
      const dest = /^account(\?|$)/.test(to) ? to : "account";
      const other = (lane === 'dev' || lane === 'live') && lane !== LANE ? lane : null;
      let failure = '';
      try {
        const { tokens, ping } = await redeemStudioSession({ apiBase: other ? apiBaseOf(other) : PRAG_API_BASE, code, lane: other });
        if (other) {
          const stored = [["pragoptics_ping", JSON.stringify(ping)], ["pragoptics_tokens", JSON.stringify(tokens)], [SESSION_LANE_KEY, other]];
          try { for (const [key, value] of stored) sessionStorage.setItem(key, value); }
          catch (error) { for (const [key] of stored) { try { sessionStorage.removeItem(key); } catch { /* nothing was kept */ } } throw error; }
          window.location.replace("/#" + dest);
          window.location.reload();
          return;
        }
        sessionStorage.setItem("pragoptics_ping", JSON.stringify(ping));
        setToken(tokens);
        lastPing = ping;
        syncUserTheme();
        window.setConsoleAuthenticated?.();
        refreshAdminNav();
        window.syncLandingPlans?.();
        uncoverSession();
      } catch (error) {
        failure = `Studio could not transfer your session. Sign in to continue on the ${LANE} platform. (${error.code || 'HANDOFF_UNAVAILABLE'})`;
        window.pragWay?.end();
      }
      location.hash = "#" + dest;
      routeToAccountOnLoad();
      if (failure) setTimeout(() => showStatusModal({ mode: 'error', message: failure }), 80);
    }

    // The session carried into the studio's origin by a one-time code (auth/softwareHandoff.js). The site composes the
    // address itself from STUDIO_URL and adds this lane's API base and name, so the studio redeems the code on the lane
    // the person is signed in on and talks to that lane after. The plain address when the mint fails (the studio asks for a sign-in).
    async function goToSoftware(url, extra = "") {
      const team = teamSiteAsk(extra); if (team) return goToTeamSite(team, extra);   // a store's team site, not the Studio (PO-0279, runtime/teamSite.js)
      const base = String(url || STUDIO_URL).replace(/\/+$/, "");
      const more = /^[A-Za-z0-9_=&-]{1,240}$/.test(String(extra || "")) ? String(extra) : "";
      const selection = accountSelection(sessionStorage), token = accessToken();
      // WHO SIGNED IN AND WHEN (the token's sub and sat): a renewal trades the token for a fresh one and keeps both. The opening used to compare the tokens themselves, so a
      // sign-in that renewed itself during the press (since 2026-12-27 a press renews one older than ten minutes) was taken for another account, and the first press on
      // Open in the studio answered "Your account or environment changed".
      const signIn = (t) => { try { let p = String(t || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); while (p.length % 4) p += '='; const c = JSON.parse(atob(p)); return `${c.sub}|${c.sat}`; } catch { return String(t || ''); } };
      const params = new URLSearchParams(more);
      if (extra && typeof extra === 'object') {
        const { resource, name, environment, workspace, project } = extra;
        const refuse = message => showStatusModal({ mode: 'error', message });   // a press that cannot go through says why (2026-12-29)
        if (!token || !isSessionActive()) return refuse('Your sign-in has ended. Sign in again, then open the Studio.');
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(environment || '')) return refuse('The Studio was not told which environment to open. Refresh this page, then press it again.');
        if (extra.from === 'home') params.set('from', 'home');
        if (['new','home'].includes(extra.start)) params.set('start', extra.start);
        // one store's own screens (PO-0235): the Store card names the store it shows
        else if (extra.start === 'store') { if (!/^[A-Za-z0-9_-]{1,64}$/.test(extra.store || '')) return refuse('This store could not be opened from here. Open Studio home, then Commerce studio.'); params.set('start', 'store'); params.set('store', extra.store); if (/^(catalog|settings|page)$/.test(extra.tab || '')) params.set('tab', extra.tab); }
        else if (workspace || project) {
          const id = workspace || project;
          if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return refuse('This project could not be opened from here. Open it from Studio home.');
          params.set(workspace ? 'workspace' : 'project', id);
          if (workspace && /^[A-Za-z0-9_-]{1,64}$/.test(extra.editor || '')) params.set('editor', extra.editor);
        } else {
          if (!['file', 'table'].includes(resource) || typeof name !== 'string' || !name || name.length > 255) return refuse('This file or table could not be opened from here. Open it from Studio home.');
          if (resource === 'table' && extra.purpose === 'build-app') params.set('purpose', 'build-app');
          params.set('resource', resource);
          params.set('item', name);
        }
        params.set('environment', environment);
      }
      // The address of one shop's counter names its own environment and work area (PO-0222, 2026-12-27): a cashier who also
      // works elsewhere lands in that shop, whatever this tab had chosen before. The Studio and the API still check the person.
      // So does the address of its desk when it is a link (2026-12-30: the word Team on a shop's website leads to its orders); the Store card's button, which hands over an object, keeps the work area it was pressed in.
      const named = params.get('start') === 'counter' || (params.get('start') === 'store' && typeof extra === 'string');
      const shop = named && /^[A-Za-z0-9_-]{1,64}$/.test(params.get('environment') || '') ? { team: params.get('environment'), workLane: params.get('workLane') === 'sandbox' ? 'sandbox' : 'live' } : selection;
      params.set('team', shop.team); params.set('workLane', shop.workLane);
      let target = `${base}/#${params}`;
      const way = window.pragWay;   // the Studio's opening picture, from this press until the page has left (runtime/way.js, PO-0276)
      if (token && isSessionActive()) {
        if (openingStudio) return;
        openingStudio = true;
        way?.show('studio', { step: 'Carrying your sign-in over…' });
        try {
          const res = await fetch(`${PRAG_API_BASE}/auth/software/handoff`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000) });
          const d = await res.json().catch(() => ({}));
          if (!res.ok || !/^[A-Za-z0-9_-]{32,64}$/.test(d.code || '')) throw new Error(`Studio session transfer failed (HTTP ${res.status}). Try Open Studio again.`);
          const current = accountSelection(sessionStorage);
          if (signIn(accessToken()) !== signIn(token) || current.team !== selection.team || current.workLane !== selection.workLane) throw new Error('Your account or environment changed. Open Studio again.');
          target = `${base}/#handoff=${encodeURIComponent(d.code)}&api=${encodeURIComponent(PRAG_API_BASE)}&lane=${encodeURIComponent(LANE)}&${params}`;
        } catch (error) {
          way?.end();
          showStatusModal({ mode: 'error', message: error.name === 'TimeoutError' ? 'Studio did not answer in time. Try Open Studio again.' : error.message });
          return;
        } finally {
          openingStudio = false;
        }
      } else way?.show('studio');
      location.assign(target);
    }
    /* BACK TO A STORE'S TEAM SITE, SIGNED IN (PO-0279, 2026-12-30; runtime/teamSite.js). A sign-in that was made for it alone (VISIT_KEY) leaves nothing behind here: on the tablet of a shop's counter nobody finds the
     * whole account open one page back. Whoever was signed in in this tab before stays so, and is asked who they are only when the team site says so (Sign Out was pressed there). */
    async function goToTeamSite(ask, extra) {
      const forVisit = () => { try { return sessionStorage.getItem(VISIT_KEY) === '1'; } catch { return false; } }, over = () => { try { sessionStorage.removeItem(VISIT_KEY); } catch { /* it ends with the tab */ } };
      if (ask.bad) return showStatusModal({ mode: 'error', message: 'This link to a team site is not complete. Open the team site again, then press Sign In.' });
      const token = accessToken(); if (!token || !isSessionActive()) return askForTeamSite(extra);
      const way = window.pragWay; if (openingStudio) return; openingStudio = true; way?.show('account', { say: `Going on to ${ask.host}`, step: 'Carrying your sign-in over…' });
      try { const back = await teamSiteReturn({ ask, api: PRAG_API_BASE, token }); if (forVisit()) { over(); forgetSession(); } location.replace(back); }
      catch (error) { way?.end(); if (error.other) { over(); forgetSession(); askForTeamSite(extra); } showStatusModal({ mode: 'error', message: error.message }); }
      finally { openingStudio = false; }
    }
    function askForTeamSite(extra) {
      try { sessionStorage.setItem('pragoptics_return_to', 'software'); sessionStorage.setItem(EXTRA_KEY, extra); sessionStorage.setItem(VISIT_KEY, '1'); } catch { /* the sign-in still opens; it lands on the account after */ }
      setTimeout(() => { openLoginModal('login'); }, 50);
    }
    window.pragGoToSoftware = goToSoftware;
    window.pragOpenStudio = (extra) => routeToSoftwareOnLoad(extra);
    window.pragSessionActive = () => isSessionActive();   // the shop's studio door asks before choosing the handoff

    // Open Studio (2026-10-13, Cameron: navigate, do not enforce sign-in): the studio is a no-account tool, so the
    // button always opens it. Signed in, goToSoftware carries the session by a one-time handoff; signed out, the
    // handoff mint fails and it opens the plain studio address. Sign-in is never forced here (it used to open the
    // login modal for a signed-out click).
    function routeToSoftwareOnLoad(extra = "") {
      goToSoftware(STUDIO_URL, extra);
    }

    // The /#software LANDING (the studio's own Sign in button sends a signed-out person here; Cameron, 2026-11-13: "it just
    // keeps taking me back to the studio"): signed in, the session is carried into the studio by the handoff; signed out,
    // the sign-in opens HERE and lands in the studio after (back === "software" above), instead of bouncing the person
    // straight back to the plain studio with no sign-in, which was a loop no one could leave. The site's own Open Studio
    // button is untouched: it still navigates without a sign-in (his ruling of 2026-10-13, routeToSoftwareOnLoad).
    // An "install=<buildId>" riding in the address (/#software?install=...) is kept for the landing after the sign-in.
    function landOnSoftware() {
      let extra = "";
      try { const q = String(location.hash || "").replace(/^#software\??/i, ""); if (/^[A-Za-z0-9_=&-]{1,240}$/.test(q)) extra = q; } catch { extra = ""; }
      let long = ""; try { long = String(location.hash || "").replace(/^#software\??/i, ""); } catch { long = ""; }
      const team = long.length <= 900 && teamSiteAsk(long);   // it carries the way back, so it is longer than the Studio's own words
      if (team) {
        try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the address keeps the hash */ }
        if (team.again) forgetSession();   // Sign Out was pressed there: whoever comes now says who they are
        void goToTeamSite(team, long); return;
      }
      if (isSessionActive()) { goToSoftware(STUDIO_URL, extra); return; }
      try {
        sessionStorage.setItem("pragoptics_return_to", "software");
        if (extra) sessionStorage.setItem("pragoptics_software_extra", extra);
        else sessionStorage.removeItem("pragoptics_software_extra");
      } catch { /* the sign-in still opens; it lands on the account after */ }
      try { history.replaceState(null, "", location.pathname + location.search); } catch { /* the address keeps the hash */ }
      setTimeout(() => { openLoginModal("login"); }, 50);
    }

    /**
     * The answers that come back in the address, kept in sessionStorage for the section that reads them, and taken out
     * of the address at once (2026-09-24 walk). A load with a live session enters the panel from the rehydrate, before
     * routeFromHash runs, and the panel rewrites the address to #account?section=<id> (account.js showSection); read
     * after that, every one of these was gone, and Microsoft's sign-in was never finished. So this runs first (above the
     * rehydrate) and again from routeToAccountOnLoad (a studio handoff sets the address later); a second run finds nothing.
     *   /#account?connect=stripe|twilio|shippo|microsoft&id=<row>&outcome=...  -> pragoptics_connect_return (environment.js
     *     handleProviderReturn). Microsoft's finished sign-in comes back as outcome=confirm with a one-use ticket that only
     *     the signed-in person who pressed Connect can post (environment.js confirmMicrosoftConnect): the ticket is kept
     *     with that return only, so it survives signing in first. The address becomes #account?section=environment, so
     *     the rehydrate's landing (enterConsole) and the sign-in both open Environment, and the ticket is not left on screen.
     *   /#account?section=licensing&tenant=<outcome>&why=...  -> pragoptics_tenant_return (licensingTenant.js)
     *   /#account?section=attention&approval=microsoft&outcome=...[&emailed=1|0]  -> pragoptics_approval_return (the desk)
     *   /#account?...&team=<environment id>|own  -> pragoptics_team_id (the studio's door names the team its calls reach;
     *     own is the person's own environment, no team picked). The tab's own copy was carried over when the studio
     *     opened it (stale, or none), so the door's team is set before any section reads it. A team this account cannot
     *     open is forgotten by the section's own read (team.js fetchView, environment.js fetchView, account.js ensureTeamRole).
     * Nothing is taken out of the address when sessionStorage refuses it: the address still carries it then.
     */
    function captureAccountReturn() {
      const hash = String(location.hash || "");
      if (!/^#account/i.test(hash)) return;
      let q;
      try { q = new URLSearchParams(hash.split("?")[1] || ""); } catch { return; }
      let took = false;
      try {
        took = captureAccountSelection(q, sessionStorage) || took;
      } catch { /* the tab's own team stays, and the address still names the door's */ }
      try {
        if (q.get("tenant")) {
          sessionStorage.setItem("pragoptics_tenant_return", JSON.stringify({ outcome: q.get("tenant"), why: q.get("why") || "" }));
          q.delete("tenant"); q.delete("why"); took = true;
        }
      } catch { /* the card reads the tenant live anyway */ }
      try {
        // the mail runtime's approval (licensingExchange.js): /#account?section=licensing&exchange=<outcome>&why=...
        if (q.get("exchange")) {
          sessionStorage.setItem("pragoptics_exchange_return", JSON.stringify({ outcome: q.get("exchange"), why: q.get("why") || "" }));
          q.delete("exchange"); q.delete("why"); took = true;
        }
      } catch { /* the card reads the runtime's state live anyway */ }
      try {
        // the desk's Microsoft pages: Approve at Microsoft (approval=microsoft), Connect this tenant (approval=tenant), a mail
        // tenant's sign-in (approval=mail) and the mail runtime's approval for a customer's tenant (approval=exchange)
        const approval = q.get("approval");
        if (approval === "microsoft" || approval === "tenant" || approval === "mail" || approval === "exchange") {
          const emailed = q.get("emailed");
          sessionStorage.setItem("pragoptics_approval_return", JSON.stringify({ kind: approval, outcome: q.get("outcome") || "", ...(emailed === "1" || emailed === "0" ? { emailed: emailed === "1" } : {}) }));
          q.delete("approval"); q.delete("outcome"); q.delete("emailed"); took = true;
        }
      } catch { /* the desk still lists where the item stands */ }
      try {
        const provider = q.get("connect") || "", id = q.get("id") || "";
        if (["stripe", "twilio", "shippo", "printful", "shopify", "microsoft", "google", "github"].includes(provider) && id) {
          const outcome = q.get("outcome") || "return";
          const ticket = provider === "microsoft" && outcome === "confirm" ? String(q.get("ticket") || "") : "";
          sessionStorage.setItem("pragoptics_connect_return", JSON.stringify({ provider, id, outcome, ...(ticket ? { ticket } : {}) }));
          q.delete("connect"); q.delete("id"); q.delete("outcome"); q.delete("ticket");
          if (!q.get("section")) q.set("section", "environment");
          took = true;
        }
      } catch { /* the address still carries it */ }
      // A card link (the studio's "Open Connected accounts" door when its one-time code could not be made): the card and
      // its row are kept here too, before the rehydrate's entry rewrites the address to #account?section=<id> and the
      // section consumes pragoptics_open_card. The address keeps them (routeToAccountOnLoad reads the same ones).
      try {
        const card = q.get("card") || "";
        if (card) sessionStorage.setItem("pragoptics_open_card", JSON.stringify({ section: q.get("section") || "", card, row: q.get("row") || "" }));
        // a table and its row (2026-11-10, the AI Agent's mail links a record and the report): the note the Data card consumes (environment.js loadTables)
        if (card === "data" && q.get("table")) sessionStorage.setItem("pragoptics_open_table", JSON.stringify(tableRequest(q)));
      } catch { /* routeToAccountOnLoad keeps it from the address */ }
      if (!took) return;
      const rest = q.toString();
      try { history.replaceState(null, "", `#account${rest ? `?${rest}` : ""}`); } catch { /* read from the kept copy either way */ }
    }

    function routeToAccountOnLoad() {
      // a provider's return, a tenant answer, the desk's approval answer or the studio door's team: kept, and the address
      // left naming the section (the handoff sets the address after the first capture ran)
      captureAccountReturn();
      let provider = "", section = "", card = "", row = "", selectedTable = null;
      // The return rides in the hash (/#account?connect=stripe&id=...): the site strips a query string on load and keeps the hash.
      // A card link (2026-09-16, the software's "one button"): /#account?section=environment&card=domains&row=stripe opens that section and scrolls to that card.
      try { const q = new URLSearchParams(String(location.hash || "").split("?")[1] || ""); provider = q.get("connect") || ""; section = q.get("section") || ""; card = q.get("card") || ""; row = q.get("row") || ""; selectedTable = tableRequest(q); } catch { /* no params */ }
      // Microsoft 365 (2026-09-23): the sign-in and the administrator's approval both come back as connect=microsoft.
      // Kept by captureAccountReturn, a return reads section=environment here; one still in the address (sessionStorage
      // refused it) lands on Environment below, where handleProviderReturn reads it from the address.
      const fromProvider = provider === "stripe" || provider === "twilio" || provider === "shippo" || provider === "shopify" || provider === "microsoft" || provider === "google" || provider === "github";
      if (section || card) {
        // only a named card is kept: an address the panel already rewrote to its bare section must not overwrite the card
        // captureAccountReturn kept before that (a section with no card opens no card either way)
        if (card) { try { sessionStorage.setItem("pragoptics_open_card", JSON.stringify({ section, card, row })); } catch { /* the section still opens */ } }
        if (card === "data" && selectedTable) { try { sessionStorage.setItem("pragoptics_open_table", JSON.stringify(selectedTable)); } catch { /* the card still opens */ } }
        else {
          // a card kept for another section (a link never finished) does not open later on its own
          try { const kept = JSON.parse(sessionStorage.getItem("pragoptics_open_card") || "null"); if (kept && kept.section !== section) sessionStorage.removeItem("pragoptics_open_card"); } catch { /* nothing kept */ }
        }
        if (isSessionActive()) { presetAccountSection(section || "profile"); setAppMode("account"); return; }
        try { sessionStorage.setItem("pragoptics_return_to", section || "profile"); } catch { /* falls back to Profile after sign-in */ }
        setTimeout(() => { openLoginModal("login"); }, 50);
        return;
      }
      if (isSessionActive()) {
        presetAccountSection(fromProvider ? "environment" : "profile");
        setAppMode("account");
        return;
      }
      if (fromProvider) {
        try { sessionStorage.setItem("pragoptics_return_to", "environment"); } catch { /* falls back to Profile after sign-in */ }
        setTimeout(() => { openLoginModal("login"); }, 50);
      }
    }

    // A SEAMLESS lane switch just landed: redeem the one-time handoff token for
    // a fresh session on THIS lane - no password. Falls back to sign-in if the
    // token is stale/rejected.
    const __handoff = consumeLaneHandoff();
    const __verifier = consumeLaneVerifier();
    if (__handoff) {
      (async () => {
        try {
          // The target lane requires a code from ITS authenticator before it
          // redeems a handoff, so a compromise of one lane can never mint a
          // session on the other. Ask for it up front: the handoff is single
          // use and is burned by the redeem call, so a wrong or missing code
          // costs a fresh switch rather than a retry.
          const code = await promptForCode({
            title: `Confirm it's you on ${LANE === 'dev' ? 'Dev' : 'Live'}`,
            sub: `Use the authenticator for your ${LANE} PragOptics account. The single-use transfer expires after 60 seconds.`
          });
          if (!code) throw Object.assign(new Error('The lane switch was canceled.'), { code: 'LANE_SWITCH_CANCELED' });
          // The verifier proves this is the browser that started the switch;
          // the target lane refuses the token without it.
          const { tokens, ping } = await redeemLaneSession({ apiBase: PRAG_API_BASE, token: __handoff, verifier: __verifier, code, lane: LANE });
          sessionStorage.setItem("pragoptics_ping", JSON.stringify(ping));
          setToken(tokens);
          lastPing = ping;
          syncUserTheme();
          // the sign-in box opened for the signed-out page while the handoff was redeemed: the session is live now, so
          // it closes here instead of sitting over the panel with the last lane's fields filled (2026-10-05, Cameron)
          closeLoginModal();
          window.setConsoleAuthenticated?.();
          refreshAdminNav();
          window.syncLandingPlans?.();
          uncoverSession();
          applyPostLoginResolution({ ping });
        } catch (error) {
          // Handoff failed: fall back to a plain sign-in on this lane.
          openLoginModal("login");
          const message = `Could not complete the switch to ${LANE}: ${error.message || 'Session transfer failed.'} Sign in on this lane to continue. (${error.code || 'LANE_SWITCH_UNAVAILABLE'})`;
          const errorBox = document.getElementById('loginError');
          if (errorBox) { errorBox.textContent = message; errorBox.hidden = false; }
          else showStatusModal({ mode: 'error', message });
        }
      })();
    }
    // A FALLBACK lane switch landed (no handoff): open sign-in for a fresh
    // session on THIS lane.
    else if (consumeLaneSigninFlag()) {
      setTimeout(() => openLoginModal("login"), 400);
    }

    // The lane flag lives in the header and sign-in portal; Live stays unlabelled.


    /* ===========================
       BILLING
       =========================== */

    function showCanceledBanner() {
  const host = document.getElementById("platformFlow");
  if (!host) return;

    if (host.querySelector("#billingCanceledBanner")) return;

  const banner = document.createElement("div");
  banner.id = "billingCanceledBanner";
  banner.className = "login-panel";
  banner.style.borderColor = "color-mix(in srgb, var(--danger) 45%, transparent)";
  banner.innerHTML = `
    <strong>Subscription canceled</strong>
    <div class="hint" style="margin-top:6px;">
      Your previous subscription was canceled. You can restart billing at any time.
    </div>
  `;

  host.prepend(banner);
}

    /* Environment provisioning happens in the PragOptics software, not here.
       The front-end wizard ends at the subscription payment step; active
       subscribers resolve straight to the console. */

   async function openBillingFromMenu() {
    if (!isSessionActive()) {
      invalidateSession("expired");
      return;
    }

    // Gate billing behind authentication
    const token = getStoredTokens()?.access_token;
    if (!token) {
      showStatusModal({
        mode: "info",
        message: "Please sign in or click Get Started to access billing."
      });
      return;
    }

    // Refresh the ping so the panel opens on current state, then manage
    // billing NATIVELY in the account panel. The wizard exists only for the
    // first run (no billing profile yet); everything after that - plan,
    // add-ons, card, invoices, cancel - lives on the Billing section.
    try {
      const ping = await fetchJson(PING_URL, {
        headers: { Authorization: `Bearer ${token}` }
      });
      sessionStorage.setItem("pragoptics_ping", JSON.stringify(ping));
      syncUserTheme();

      if (!ping?.billingProfile) {
        // Nothing to manage yet: run first-time setup. force: the owner asked
        // for Billing, so an earlier "Continue with Free" must not swallow it.
        window.__wizardInit = false;
        applyPostLoginResolution({ ping, force: true });
        return;
      }
    } catch { /* stale ping is still enough to open the panel */ }

    presetAccountSection('subscription');
    setAppMode('account');
  }

  async function openWizardFromMenu() { 
    if (!isSessionActive()) {
      invalidateSession("expired");
      return;
    }


    const token = getStoredTokens()?.access_token;
    if (!token) {
      showStatusModal({
        mode: "info",
        message: "Please sign in to continue setup."
      });
      return;
    }

    let ping;
    try {
      ping = await fetchJson(PING_URL, {
        headers: { Authorization: `Bearer ${token}` }
      });
      sessionStorage.setItem("pragoptics_ping", JSON.stringify(ping));
      syncUserTheme();
    } catch (e) {
      showStatusModal({
        mode: "error",
        message: e?.message || "Unable to check setup status."
      });
      return;
    }

    const decision = updateWizardMenuFromPing(ping);

    // If nothing is required, hide button and notify.
    if (decision.mode === "console" || decision.mode === "none") {
      setWizardMenuVisible(false);
      showStatusModal({
        mode: "success",
        message: "You're all set."
      });
      return;
    }

    // Otherwise launch the billing wizard (the only front-end wizard). force:
    // an explicit menu open always mounts it, "Continue with Free" or not.
    applyPostLoginResolution({ ping, force: true });
  }


    function redirectToStripePortalWithDna(status, ping) {
  const isUrgent = String(status).toUpperCase() === "PAST_DUE";

  ensureWizardVisibleAndBranded(ping, {
    title: "PragOptics™ Billing",
    hint: isUrgent ? "Payment issue detected. Opening Stripe portal…" : "Opening Stripe billing portal…",
    hasTokens: !!getStoredTokens()?.access_token
  });

  gotoStep5();

  setDnaMode(
    isUrgent ? "fast" : "idle",
    isUrgent ? "Redirecting to update payment method…" : "Preparing billing management…",
    "Launching Stripe portal…"
  );

  // Make sure we do NOT hide the flow container
  const flow = document.getElementById("platformFlow");
  if (flow) flow.style.display = "block";

  setTimeout(() => {
    window.location.href = STRIPE_PORTAL_LOGIN_URL;
  }, 5000);
}

function resetForLanding() {
  clearBillingLandingOnly();
  const flow = document.getElementById("platformFlow");
  if (!flow) return;
  flow.style.display = "block";
}

function clearBillingLandingOnly() {
  clearAllWizardSurfaces();
}

function clearAllWizardSurfaces() {
  // Remove any stray billing landing cards that may exist outside #platformFlow
  document.querySelectorAll(".billing-landing").forEach(el => el.remove());

  // Remove banner wherever it ended up
  document.querySelectorAll("#billingCanceledBanner").forEach(el => el.remove());

  // The past-due bar is fixed to the body, outside #platformFlow, so clearing
  // the flow never reached it: suspending a past-due account left "Your last
  // payment did not go through" pinned to the signed-out landing page.
  document.querySelectorAll("#pragConsoleBanner").forEach(el => el.remove());

  const flow = document.getElementById("platformFlow");
  if (!flow) return;

  // Reset the shared container completely
  flow.innerHTML = "";
  flow.style.display = "block";
}

function ensureWizardStepsPresent() {
  const flow = document.getElementById("platformFlow");
  if (!flow) return;

  // if wizard steps were wiped, restore them AND allow rebind
  if (!flow.querySelector("#step1") && window.__wizardFlowMarkup) {
    flow.innerHTML = window.__wizardFlowMarkup;

    // wizard DOM is new again → allow rebind
    flow.__wizardBound = false;
    window.__wizardInit = false;
  }
}

function showWizardFlow() {
  const flow = document.getElementById("platformFlow");
  if (!flow) return;
  flow.style.display = "block";   // ✅ DO NOT clear innerHTML
}

/* THE WIZARD'S REQUEST BUTTONS (standing rule c, 2026-09-23): Create Billing Profile and Refresh Status are disabled
 * while their request is out, say what they are doing, and come back with their label on the answer, a refusal
 * included (the panel's one helper, src/account/cards.js busy()). A refusal is said in the server's own sentence;
 * a page of markup or a long provider text is never shown, a plain sentence stands in for it. Save Payment Method is
 * held the same way where it is wired (src/api/billing.js startPaymentStep). */
function wizardErrorText(err, fallback) {
  if (err instanceof TypeError) return "Could not reach PragOptics. Check that you are online, then try again.";
  const m = String(err?.message || "").trim();
  return m && m.length <= 300 && !/[<>]/.test(m) && !/^\d{3}\b/.test(m) ? m : fallback;
}

async function handleBillingProfileSubmit(e) {
  const form = e?.target?.closest?.("#billingProfileForm") || document.getElementById("billingProfileForm");
  const btn = e?.submitter || form?.querySelector('button[type="submit"]') || null;
  if (btn?.disabled) { e?.preventDefault?.(); return; }
  // Back waits too: leaving the step while the profile is being created would strand its answer
  const done = busy(btn, "Creating your billing profile…", { hold: form ? [...form.querySelectorAll("[data-wizard-nav]")] : [], why: "Wait for your billing profile being created" });
  try {
    await handleBillingProfile({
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
      pollUntilResolved: pollUntilResolvedSubmit,
      startPaymentStep
    });
  } catch (err) {
    showStatusModal({ mode: "error", message: wizardErrorText(err, "Your billing profile could not be created. Nothing was charged; try again in a moment.") });
  } finally {
    done();
  }
}

let wizardPoll = null;   // the one status check out, shared by every caller
function pollUntilResolvedSubmit() {
  if (wizardPoll) return wizardPoll;
  const btn = document.querySelector('[data-wizard-action="poll"]');
  const done = busy(btn, "Checking your subscription…");
  wizardPoll = pollUntilResolved({
    PING_URL,
    getStoredTokens,
    pragopticsToken,
    setDnaMode,
    onResolved: (ping) => {
      // a paid plan just settled: the panel offers the team's mail once (2026-09-23, the ruling of 2026-09-22:
      // the owner turns mail on deliberately; the wizard offers it once)
      try {
        const paid = ["user", "partner", "super"].includes(String(ping?.user?.tier || "").toLowerCase());
        if (paid && String(ping?.billingProfile?.status || "").toUpperCase() === "ACTIVE") sessionStorage.setItem("pragoptics_offer_mail", "1");
      } catch { /* the Licensing tab still carries Turn on mail */ }
      applyPostLoginResolution({ ping });
      window.setConsoleAuthenticated?.();
    }
  }).catch((err) => {
    setDnaMode("idle", "Could not check your subscription", wizardErrorText(err, "Press Refresh Status to check again."));
  }).finally(() => {
    wizardPoll = null;
    done();
  });
  return wizardPoll;
}



    // Expose only the handlers referenced by inline onclick="..." in index.html
// Landing-page links that used to carry inline onclick handlers. The site's
// Content Security Policy allows no inline script, so they carry data-nav.
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[data-nav]");
  if (!a) return;
  e.preventDefault();
  const to = a.dataset.nav;
  if (to === "transfer") { location.hash = "transfer"; window.setAppMode?.("warranty"); return; }
  window.setAppMode?.(to);
});

registerLegacyGlobals({
  setToken,
  // menu + navigation
  setAppMode,
  
  // dna helix speed control (debug + orchestration)
  setHelixSpeedMul,


  // agreement modal
  openAgreementModal,
  closeAgreementModal,
  submitAgreementAck,
  openLoginModal,
  closeLoginModal,
  submitNativeLogin,

  routePostLogin: routePostLoginForward,

  // auth / api
  startPragOpticsLogin: launchLogin,   // opens the login modal; no redirect
  logout,
  // Any module holding a token can end the session cleanly: the account console
  // calls this when the API says the account was suspended or the session was
  // revoked mid-session.
  invalidateSession,
  callPragOpticsPing,
  callPragOpticsAuth,

  // billing menu entry
  openBillingFromMenu,
  openWizardFromMenu,
  continueWithFree,

  // console UX
  toggleViewerMode,

  // wizard (inline handlers)
  gotoStep1,
  gotoStep2,
  gotoStep3,
  gotoStep4,
  gotoStep5,
  handleBillingProfile: handleBillingProfileSubmit,
  pollUntilResolved: pollUntilResolvedSubmit,
  formatPhone
});
