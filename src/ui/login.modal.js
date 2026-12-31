import {closePrivateModals} from '../account/sessionPrivacy.js';
import {accessToken} from '../runtime/session.js';
// ui/login.modal.js

import { PRAG_API_BASE, LANE } from "../runtime/config.js";
import { showDevelopmentIndicators, signInTitle } from '../components/platformLaneBadge.js';
import { pendingTeamSite } from '../runtime/teamSite.js';
import { getAgreementAck } from "../runtime/state.js";
import { finalizeAuth } from "../auth/twoFactorFlow.js";
import { hasActiveMfa } from './mfaLayer.js';

let isBound = false;

/* ======================================================
   MODAL OPEN / CLOSE
   ====================================================== */

export function openLoginModal(mode = "login") {
  window.pragWay?.end();   // the page has a question: the stage of a page on its way goes (runtime/way.js)
  if (hasActiveMfa()) return;
  if (accessToken() && typeof window.isAccessTokenValid === 'function' && !window.isAccessTokenValid()) {
    if (window.invalidateSession?.('signin') === true) return;
  }
  showDevelopmentIndicators(LANE);
  closePrivateModals();
  const modal = document.getElementById("loginModal");
  const mask  = document.getElementById("loginMask");
  if (!modal || !mask) return;

  modal.dataset.act = mode;
  // begun at a store's team site: the window says where one goes on to (PO-0279, runtime/teamSite.js)
  const goesOn = modal.querySelector("#loginGoesOn"), team = pendingTeamSite(sessionStorage);
  if (goesOn) { goesOn.hidden = !team?.host; goesOn.querySelector("b").textContent = team?.host || ""; }

  modal.classList.add("is-open");
  mask.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");

  bindLoginModal(modal);

  // reset UI/state every time modal opens (without rebinding listeners)
  modal.__loginRefresh?.();

  // A guest who just placed an order can start an account from the order
  // confirmation; the checkout stashes the email they bought with, and it is
  // consumed here exactly once so the form opens with it already in place.
  if (mode === "signup") {
    try {
      const pre = sessionStorage.getItem("pragoptics_signup_prefill_email");
      if (pre) {
        sessionStorage.removeItem("pragoptics_signup_prefill_email");
        const emailEl = modal.querySelector("#loginEmail");
        if (emailEl && !emailEl.value) emailEl.value = pre;
      }
    } catch { /* storage blocked: the user types it */ }
  }

  requestAnimationFrame(() => {
    if (!hasActiveMfa()) modal.querySelector("#loginEmail")?.focus();
  });
}

export function closeLoginModal() {
  const modal = document.getElementById("loginModal");
  const mask  = document.getElementById("loginMask");
  if (!modal || !mask) return;

  modal.classList.remove("is-open");
  mask.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");

  // allow clean rebind on reopen
}

/* ======================================================
   CORE BIND (SCOPED + DETERMINISTIC)
   ====================================================== */

function bindLoginModal(modal) {
  if (isBound) return;
  isBound = true;

  const form   = modal.querySelector("#loginForm");
  const email  = modal.querySelector("#loginEmail");
  const pwd    = modal.querySelector("#loginPassword");
  const pwd2   = modal.querySelector("#loginPasswordConfirm");
  const pwdField  = pwd?.closest(".form-field");
  const pwd2Field = pwd2?.closest(".form-field");
  const error  = modal.querySelector("#loginError");
  const error2  = modal.querySelector("#codeError");
  const rules  = modal.querySelector("#passwordRules");
  const meter  = modal.querySelector("#passwordStrength");
  const bar    = meter?.querySelector(".pw-strength-bar");
  const title = document.getElementById("loginTitle");

  const phoneBlock = modal.querySelector("#loginPhoneBlock");
  const phoneInput = modal.querySelector("#loginPhone");

  const codeBlock  = modal.querySelector("#loginCodeBlock");
  const codeInput  = modal.querySelector("#loginCode");
  const requestCodeBtn = modal.querySelector("#requestCodeBtn");

  const forgotBtn  = modal.querySelector("#forgotPasswordBtn");
  const backBtn    = modal.querySelector("#backToSignInBtn");
  const submitBtn  = modal.querySelector("#loginSubmitBtn");

  if (!form || !email || !pwd || !pwd2 || !error || !rules || !meter || !bar || !submitBtn || !forgotBtn || !backBtn) {
    console.error("[login] Modal DOM contract violated");
    return;
  }

  let codeState = "idle"; // 'idle' | 'requested'
  const codeBtnLabel = () => requestCodeBtn?.querySelector("span") || requestCodeBtn;

  resetUI();

  applyMode(currentMode());

  // allow openLoginModal() to reset state without rebinding events
  modal.__loginRefresh = () => {
    resetUI();
    applyMode(currentMode());
  };

  /* ======================================================
     CODE STATE (signup/reset): idle -> requested -> verified (^ let codeState = "idle"; ^)
     ====================================================== */

  function digitsOnly10(raw) {
    return String(raw || "").replace(/\D/g, "").slice(0, 10);
  }

  function formatUSPhone(raw) {
    const d = digitsOnly10(raw);
    if (d.length <= 3) return d;
    if (d.length <= 6) return `(${d.slice(0,3)}) ${d.slice(3)}`;
    return `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`;
  }


  function setEnabled(el, on) {
    if (!el) return;
    el.disabled = !on;
  }

  function setCodeBtnText(txt) {
    const node = codeBtnLabel();
    if (node) node.textContent = txt;
  }

  function isCodeValid() {
    // The backend mints 6-digit numeric codes (crypto.randomInt padded);
    // letters were never valid.
    const v = (codeInput?.value || "").trim();
    return /^\d{6}$/.test(v);
  }

  function applyCodeState() {
    const mode = currentMode();
    const isLogin = mode === "login";
    // hard guarantee: login submit is always clickable
    if (isLogin) setEnabled(submitBtn, true);

    // code flow only exists in signup/reset
    if (isLogin) {
      codeState = "idle";
      if (codeInput) codeInput.value = "";
      setCodeBtnText("Request Code");
      setEnabled(codeInput, false);
      setEnabled(requestCodeBtn, false);
      // login mode passwords stay enabled
      setEnabled(pwd, true);
      setEnabled(pwd2, false); // confirm hidden anyway, but keep consistent with setReq()
      setEnabled(submitBtn, true);
      // login mode: identity inputs are editable
      setEnabled(email, true);
      setEnabled(phoneInput, true);
      // login mode: force visibility state
      show(pwdField, true);
      show(pwd2Field, false); // confirm must NEVER be visible in login
      return;
    }

    // password sections are visible in login mode
    const canShowPassword = isLogin || codeState === "requested";
    show(pwdField, canShowPassword);
    show(pwd2Field, isLogin ? false : canShowPassword); // confirm never shown in login

    // signup/reset: show block, but gate behavior by state
    setEnabled(requestCodeBtn, true);

    if (codeState === "idle") {
      // user must request a code before typing one
      if (codeInput) codeInput.value = "";
      setEnabled(codeInput, false);
      setCodeBtnText("Request Code");

      // lock password section until code verified
      setEnabled(pwd, false);
      setEnabled(pwd2, false);
      setEnabled(submitBtn, false);
      // before requesting a code, identity inputs are editable
      setEnabled(email, true);
      setEnabled(phoneInput, true);
    }

    if (codeState === "requested") {
      setEnabled(codeInput, true);
      setCodeBtnText("Code Sent");

      // request-code is single-shot
      setEnabled(requestCodeBtn, false);
      requestCodeBtn.disabled = true;

      // unlock password section + submit (server validates code on submit)
      setEnabled(pwd, true);
      setEnabled(pwd2, true);
      setEnabled(submitBtn, true);

      // lock identity inputs after requesting a code
      setEnabled(email, false);
      setEnabled(phoneInput, false);

      // Put the cursor in the verification-code box: the code just went out and
      // that is the next thing to type. This runs in a rAF and used to focus the
      // password field, which stole focus back from the code input after a
      // request, so the cursor always jumped past the code box.
      requestAnimationFrame(() => codeInput?.focus());
    }
  }

  /* ======================================================
     PURE PASSWORD LOGIC
     ====================================================== */

  function analyzePassword(value) {
    const res = {
      length: value.length >= 12,
      upper:  /[A-Z]/.test(value),
      lower:  /[a-z]/.test(value),
      number: /[0-9]/.test(value),
      symbol: /[^A-Za-z0-9]/.test(value)
    };

    res.score = Object.values(res).filter(Boolean).length;
    return res;
  }

  function updateStrength(res) {
  const score = Math.max(0, Math.min(5, res.score)); // defensive
  const pct = score * 20; // 0,20,40,60,80,100

  bar.style.width = pct + "%";

  bar.dataset.level =
    score === 0 ? "none"   :
    score <= 2  ? "weak"   :
    score <= 3  ? "medium" :
    score === 4 ? "strong" :
                  "valid";
}

  function updateRules(res) {
    rules.querySelectorAll("li").forEach(li => {
      const key = li.dataset.rule;
      li.classList.toggle("ok", !!res[key]);
    });
  }

  function passwordsMatch() {
    // Strict: an empty confirm field is NOT a match. The live-input handlers
    // below guard on pwd2.value first so this does not nag before the person
    // has started typing the confirm; the submit gate needs the honest answer,
    // because an empty confirm used to return true here and let a signup
    // through on the first field's password alone.
    return pwd.value === pwd2.value;
  }

  function showError(msg) {
    error.textContent = msg;
    error.classList.remove("hidden");
  }

  function clearError() {
    error.textContent = "";
    error.classList.add("hidden");
  }

    function showError2(msg) {
    error2.textContent = msg;
    error2.classList.remove("hidden");
  }

  function clearError2() {
    error2.textContent = "";
    error2.classList.add("hidden");
  }

  function show(el, on) {
    if (!el) return;
    el.classList.toggle("hidden", !on);
  }

  function setReq(el, on) {
    if (!el) return;
    el.required = !!on;
    el.disabled = !on && (el.tagName === "INPUT");
  }

  function currentMode() {
    return modal.dataset.act || "login";
  }

  function applyMode(mode) {
    modal.dataset.act = mode;

    // Titles + submit label
    if (title) {
      title.textContent = signInTitle(mode, LANE);
    }

    submitBtn.textContent =
      mode === "login" ? "Sign in" :
      mode === "signup" ? "Create account" :
      "Reset password";

    // Login: email+password only
    const isLogin = mode === "login";
    const isSignup = mode === "signup";
    const isReset = mode === "reset";

    // Password creation UI only in signup/reset
    show(meter, !isLogin);
    show(rules, !isLogin);

    // Code entry exists in signup/reset. The mobile-number block is SIGNUP
    // ONLY: the number is stored with the new account and verified later from
    // the profile. Codes always go by email, so reset never asks for a phone.
    show(phoneBlock, isSignup);
    show(codeBlock, !isLogin);

    // The delivery hint must tell the truth per mode.
    const codeHint = modal.querySelector("#codeHint");
    if (codeHint) {
      codeHint.textContent = isReset
        ? "We will email a one-time code to the address on your account."
        : "We will email you a one-time code.";
    }

    // Buttons swap
    show(forgotBtn, isLogin);
    show(backBtn, !isLogin);

    // Required rules
    setReq(pwd2, !isLogin);     // confirm required in signup/reset
    setReq(phoneInput, false);  // always optional; verified later in the profile
    setReq(codeInput, false); // require code in signup/reset

    // For login, don’t enforce strength rules
    if (isLogin) {
      clearError();
      clearError2();
    }

    // reset code flow when switching modes
    codeState = isLogin ? "idle" : "idle";
    applyCodeState();
  }

  function resetUI() {
  delete modal.dataset.requestId;

  // Clear the identity/verification inputs too, not just the passwords. These
  // persisted across a modal reopen, so a second signup attempt started with
  // the previous address already in the field: a click landed the cursor
  // mid-string and produced a mangled address. A reopened form must be blank.
  if (email) email.value = "";
  if (codeInput) codeInput.value = "";
  if (phoneInput) phoneInput.value = "";

  pwd.value = "";
  pwd2.value = "";
  modal.querySelectorAll(".pw-toggle").forEach(btn => {
    btn.dataset.state = "hidden";
    btn.setAttribute("aria-label", "Show password");
  });

  if (pwd) pwd.type = "password";
  if (pwd2) pwd2.type = "password";

  clearError();
  clearError2();
  bar.style.width = "0%";
  bar.dataset.level = "none";
  rules.querySelectorAll("li").forEach(li => li.classList.remove("ok"));
}

  /* ======================================================
     EVENTS — LIVE, NO SUBMIT REQUIRED
     ====================================================== */

  codeInput?.addEventListener("input", () => {
    if (currentMode() === "login") return;
    if (codeState !== "requested") return;
    if (isCodeValid()) clearError2();

    // no verify step — do NOT re-enable requestCodeBtn here
  });


  phoneInput?.addEventListener("input", () => {
    // keep cursor-friendly: sanitize + format
    const d = digitsOnly10(phoneInput.value);
    phoneInput.value = formatUSPhone(d);
  });

  pwd.addEventListener("input", () => {
    const res = analyzePassword(pwd.value);
    updateStrength(res);
    updateRules(res);

    if (pwd2.value && !passwordsMatch()) {
      showError("Passwords do not match.");
    } else {
      clearError();
    }
  });

  pwd2.addEventListener("input", () => {
    if (pwd2.value && !passwordsMatch()) {
      showError("Passwords do not match.");
    } else {
      clearError();
    }
  });

  form.addEventListener("submit", async (e) => {
    const mode = currentMode();

    // LOGIN: no strength gates, just hand off to existing login handler
    if (mode === "login") {
      e.preventDefault();

      clearError();
      clearError2();

      const emailVal = email.value.trim();
      const pwdVal = pwd.value;

      if (!emailVal) {
        showError2("Enter your email.");
        email.focus();
        return;
      }

      if (!email.checkValidity()) {
        showError2("Enter a valid email address.");
        email.focus();
        return;
      }

      if (!pwdVal) {
        showError2("Enter your password.");
        pwd.focus();
        return;
      }

      if (typeof globalThis.submitNativeLogin === "function") {
        // submitNativeLogin expects the event; it already calls preventDefault,
        // but we already did above, which is fine.
        showError2();
        return globalThis.submitNativeLogin(e);
      }

      showError2("Login handler not available.");
    
      return;
    }

    // SIGNUP / RESET: enforce strong password + match + require code
    const res = analyzePassword(pwd.value);

    if (res.score < 5) {
      e.preventDefault();
      showError("Password does not meet security requirements.");
      pwd.focus();
      return;
    }

    if (!pwd2.value) {
      e.preventDefault();
      showError("Re-enter your password in the confirm field.");
      pwd2.focus();
      return;
    }

    if (!passwordsMatch()) {
      e.preventDefault();
      showError("Passwords do not match.");
      pwd2.focus();
      return;
    }

    const codeVal = codeInput?.value?.trim() || "";
    if (!codeVal) {
      e.preventDefault();
      showError2("Enter the verification code.");
      codeInput?.focus();
      return;
    }

    // Hook point: call endpoint by mode
    e.preventDefault();
    clearError();
    clearError2();

    const emailVal  = email.value.trim();
    const pwdVal    = pwd.value;
    const pwd2Val   = pwd2.value;
    const phoneVal  = phoneInput?.value?.trim() || "";
    const requestId = modal.dataset.requestId || "";

    if (!requestId) {
      showError2("Request a verification code first.");
      return;
    }


    if (mode === "signup") {
      // The backend refuses signup without the agreement acknowledgement.
      // Catch it HERE, before the request, and route the user straight into
      // the agreement modal instead of letting the submit dead-end on a 400.
      if (!getAgreementAck()) {
        showError2("Read and accept the Subscriber Agreement to continue.");
        if (typeof globalThis.openAgreementModal === "function") {
          closeLoginModal();
          globalThis.openAgreementModal();
        }
        return;
      }
      try {
        const resp = await globalThis.pragSignup?.({
          email: emailVal,
          password: pwdVal,
          confirmPassword: pwd2Val,
          requestId,
          verificationCode: codeVal,
          // Email-only signup: the phone is stored on the account and
          // verified later from the profile, never texted here.
          smsOptIn: false,
          phone: phoneVal
        });

        // A new account always owes 2FA enrollment. finalizeAuth opens the
        // enrollment modal from the returned enrollment_token and only writes a
        // session once the authenticator is confirmed. It also still handles a
        // plain access_token, so this stays correct if signup ever returns one.
        closeLoginModal();
        await finalizeAuth(resp, { email: emailVal });
        return;

      } catch (e) {
        showError2(e?.message || "Signup failed.");
        return;
      }
    }

    if (mode === "reset") {
      try {
        const resp = await globalThis.pragResetPassword?.({
          email: emailVal,
          password: pwdVal,
          confirmPassword: pwd2Val,
          requestId,
          verificationCode: codeVal
        });

        // Reset successful → close modal and return user to login
        closeLoginModal();

        // Reopen login cleanly so user can sign in with new password
        openLoginModal("login");

        return;
      } catch (e) {
        showError2(e?.message || "Password reset failed.");
        return;
      }
    }
  });

  forgotBtn.addEventListener("click", () => {
    applyMode("reset");
  });

  backBtn.addEventListener("click", () => {
    applyMode("login");
  });



  /* ======================================================
     PASSWORD VISIBILITY TOGGLES
     ====================================================== */

  // ======================================================
// PASSWORD VISIBILITY (delegated - survives reopen)
// ======================================================
    modal.addEventListener("click", (e) => {
      const btn = e.target.closest(".pw-toggle");
      if (!btn) return;

      const wrap = btn.closest(".password-wrap");
      const input = wrap?.querySelector("input");
      if (!input) return;

      const visible = btn.dataset.state === "visible";
      input.type = visible ? "password" : "text";
      btn.dataset.state = visible ? "hidden" : "visible";
      btn.setAttribute("aria-label", visible ? "Show password" : "Hide password");
    });


  requestCodeBtn?.addEventListener("click", async () => {
    const mode = currentMode();
    if (mode === "login") return;

    const emailVal = email.value.trim();
    if (!emailVal) { showError2("Enter your email first."); email.focus(); return; }

    // native email validity (novalidate doesn't disable this check)
    if (!email.checkValidity()) {
      showError2("Enter a valid email address.");
      email.focus();
      return;
    }

    // Codes go by email only. On signup the typed mobile number rides along
    // so it is stored on the new account (verified later from the profile);
    // on reset the backend delivers to the account's own address and ignores
    // any phone in the request, so never send one.
    const phoneVal = mode === "signup" ? (phoneInput?.value?.trim() || "") : "";

    clearError2();

    // PHASE A: Request Code (single‑shot)
    if (codeState === "idle") {
      setEnabled(requestCodeBtn, false);
      setCodeBtnText("Sending…");

      try {
        // call native auth layer (wired in native.js)
        const resp = await globalThis.pragRequestCode?.({
          email: emailVal,
          purpose: mode,                    // "signup" | "reset"
          channel: "email",
          smsOptIn: false,
          phone: phoneVal
        });

        // store requestId for later submit (signup/reset)
        modal.dataset.requestId = resp?.requestId || "";

        // advance state
        codeState = "requested";
        applyCodeState();

        // allow user to type code
        setEnabled(codeInput, true);
        codeInput?.focus();
      } catch (e) {
        showError2(e?.message || "Failed to send verification code.");
        setCodeBtnText("Request Code");
        setEnabled(requestCodeBtn, true);
      }

      return;
    }

  });
}
