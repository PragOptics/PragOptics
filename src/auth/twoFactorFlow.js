// src/auth/twoFactorFlow.js
//
// The client half of two-factor auth. Password login and signup now return one
// of three shapes, and every caller funnels through finalizeAuth():
//   { tokens.access_token }            -> already fully authenticated (legacy / future)
//   { mfaRequired, challenge_token }   -> enrolled; prove the second factor
//   { mfaEnrollmentRequired, enrollment_token } -> set up an authenticator first
//
// The modal is built in code (no HTML template to keep in sync) and is the only
// place a 2FA token is ever spent. A full session is written to storage ONLY
// after the backend returns an access token from one of the 2FA endpoints.

import { PRAG_API_BASE } from "../runtime/config.js";
import { fetchWithDna } from "../api/fetchWithDna.js";
import { syncUserTheme } from "../runtime/userTheme.js";
import { passkeySupported, registerPasskey, authenticatePasskey } from "./passkey.js";
import { copyButton } from "../account/cards.js";
import { suspendLoginForMfa } from '../ui/mfaLayer.js';

// ---- shared session finalizer (mirrors native.js / login.modal.js) ------
async function finalizeSession(tokens) {
  if (typeof globalThis.setToken === "function") globalThis.setToken(tokens);
  else sessionStorage.setItem("pragoptics_tokens", JSON.stringify(tokens));

  const pingRes = await fetchWithDna(`${PRAG_API_BASE}/ping`, {
    headers: { Authorization: `Bearer ${tokens.access_token}` }
  });
  if (!pingRes.ok) throw new Error(`Ping failed: HTTP ${pingRes.status}`);
  const ping = await pingRes.json();
  sessionStorage.setItem("pragoptics_ping", JSON.stringify(ping));
  syncUserTheme();

  closeHost();
  document.getElementById("loginMask")?.classList.remove("is-open");
  document.getElementById("loginModal")?.classList.remove("is-open");
  document.getElementById("loginModal")?.setAttribute("aria-hidden", "true");

  if (typeof globalThis.routePostLogin === "function") return globalThis.routePostLogin({ ping });
  if (typeof globalThis.applyPostLoginResolution === "function") return globalThis.applyPostLoginResolution({ ping });
}

// Every call here runs under the DNA processing veil, like the rest of the
// site's API traffic (src/api/fetchWithDna.js).
async function post2fa(path, token, body) {
  const res = await fetchWithDna(`${PRAG_API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body || {})
  });
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data || {};
}

// ---- modal host ---------------------------------------------------------
import { esc } from "../ui/words.js";   // the site's one HTML escape

let restoreLoginLayer = null;
function host() {
  let h = document.getElementById("twoFaHost");
  if (!h) {
    h = document.createElement("div");
    h.id = "twoFaHost";
    h.hidden = true;
    // Same surface language as the site's own modals (css/components/modals.css,
    // forms-login.css): a --grad mask that blurs what is behind it, a --glass
    // card with the 14px glass blur and the --aura shadow, gradient title,
    // --grad inputs, and the site's .cta / .btn buttons. Tokens only, so the
    // light theme flips it too. The underlying login layer is suspended while
    // MFA is active, then restored with its inputs intact when this closes.
    h.innerHTML = `<style>
      #twoFaHost .tfa-mask{position:fixed;inset:0;background:var(--grad);z-index:10002;
        -webkit-backdrop-filter:blur(6px) saturate(120%);backdrop-filter:blur(6px) saturate(120%);}
      #twoFaHost .tfa-modal{position:fixed;inset:0;z-index:10003;display:grid;place-items:center;padding:20px;}
      #twoFaHost .tfa-card{width:min(440px,94vw);max-height:92vh;overflow:auto;background:var(--glass);
        border:1px solid var(--border);border-radius:var(--radius);padding:22px 24px;color:var(--ink);
        box-shadow:var(--aura);font-size:14px;line-height:1.55;
        -webkit-backdrop-filter:blur(14px) saturate(160%);backdrop-filter:blur(14px) saturate(160%);}
      #twoFaHost h3{margin:0 0 6px;font-size:1.25rem;font-weight:800;
        background:linear-gradient(130deg,var(--ink) 10%,var(--brand-600) 60%,var(--brand-purp) 95%);
        -webkit-background-clip:text;background-clip:text;color:transparent;}
      #twoFaHost .tfa-sub{color:var(--muted);margin:0 0 18px;}
      #twoFaHost .tfa-sub b{color:var(--ink);font-weight:600;}
      /* The QR itself stays on white: scanner apps need the contrast. Only the tile is themed. */
      #twoFaHost .tfa-qr{background:#fff;border:1px solid var(--border);border-radius:var(--radius-sm);
        padding:12px;width:190px;height:190px;margin:0 auto 14px;box-sizing:content-box;}
      #twoFaHost .tfa-qr svg{width:100%;height:100%;display:block;}
      #twoFaHost .tfa-secret{font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:2px;
        background:var(--grad);border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px 12px;
        color:var(--brand-600);word-break:break-all;text-align:center;margin:0 0 6px;}
      #twoFaHost .tfa-hint{font-size:12px;color:var(--muted);margin:0 0 16px;text-align:center;}
      #twoFaHost input.tfa-code{width:100%;box-sizing:border-box;font-size:20px;letter-spacing:6px;
        text-align:center;padding:12px;border-radius:var(--radius-sm);border:1px solid var(--border);
        background:var(--grad);color:var(--ink);font-family:ui-monospace,monospace;outline:none;
        transition:border-color 160ms ease,box-shadow 160ms ease;}
      #twoFaHost input.tfa-code::placeholder{color:var(--muted);opacity:.45;}
      #twoFaHost input.tfa-code:focus{border-color:color-mix(in srgb, var(--brand-600) 45%, transparent);
        box-shadow:0 0 0 1px color-mix(in srgb, var(--brand-600) 25%, transparent),0 0 16px color-mix(in srgb, var(--brand-purp-solid) 15%, transparent);}
      #twoFaHost .tfa-err{color:var(--danger-text);font-size:13px;min-height:18px;margin:8px 0 0;}
      #twoFaHost .tfa-actions{display:flex;gap:10px;margin-top:18px;}
      #twoFaHost .tfa-actions .tfa-cta{flex:1;}
      #twoFaHost .tfa-link{background:none;border:0;color:var(--brand-600);cursor:pointer;font-size:13px;
        padding:0;margin-top:12px;text-decoration:underline;text-underline-offset:3px;}
      #twoFaHost .tfa-link:hover{color:var(--brand-purp);}
      #twoFaHost .tfa-codes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0;}
      #twoFaHost .tfa-codes code{background:var(--grad);border:1px solid var(--border);border-radius:8px;
        padding:8px;text-align:center;font-family:ui-monospace,monospace;color:var(--ink);letter-spacing:1px;}
      #twoFaHost .tfa-ack{display:flex;gap:8px;align-items:flex-start;margin:14px 0 0;color:var(--muted);font-size:13px;}
      #twoFaHost .tfa-ack input{accent-color:var(--brand-600);margin-top:3px;}
      #twoFaHost .tfa-warn{background:rgba(255,204,0,.07);border:1px solid var(--brand-warn);color:var(--brand-warn);
        border-radius:var(--radius-sm);padding:10px 12px;font-size:12px;margin:0 0 14px;}
    </style><div class="tfa-mask"></div><div class="tfa-modal"><div class="tfa-card" role="dialog" aria-modal="true"></div></div>`;
    document.body.appendChild(h);
  }
  if (!restoreLoginLayer) restoreLoginLayer = suspendLoginForMfa();
  h.hidden = false;
  return h.querySelector(".tfa-card");
}

function closeHost() {
  const h = document.getElementById("twoFaHost");
  if (h) { h.hidden = true; h.querySelector(".tfa-card").innerHTML = ""; }
  restoreLoginLayer?.();
  restoreLoginLayer = null;
}

// Ask for a second-factor code outside the sign-in flow, in the same card the
// sign-in uses. Resolves with the code, or null if the person cancels. Used by
// the lane switch: the target lane requires a code from ITS authenticator
// before it will redeem a handoff, so dev and live stay separate domains.
export function promptForCode({ title = "Confirm it's you", sub = "Enter the 6-digit code from your authenticator for this lane, or a recovery code." } = {}) {
  return new Promise((resolve) => {
    const card = host();
    card.innerHTML = `
      <h3>${esc(title)}</h3>
      <p class="tfa-sub">${esc(sub)}</p>
      <input class="tfa-code" id="tfaPromptCode" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000" aria-label="Code">
      <p class="tfa-err" id="tfaPromptErr"></p>
      <div class="tfa-actions">
        <button class="btn tfa-ghost" data-cancel>Cancel</button>
        <button class="cta tfa-cta" id="tfaPromptGo" disabled>Continue</button>
      </div>`;
    const codeEl = card.querySelector("#tfaPromptCode");
    const btn = card.querySelector("#tfaPromptGo");
    codeEl.addEventListener("input", () => { btn.disabled = codeEl.value.trim().length < 6; });
    codeEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !btn.disabled) btn.click(); });
    codeEl.focus();
    card.querySelector("[data-cancel]").onclick = () => { closeHost(); resolve(null); };
    btn.onclick = () => { const v = codeEl.value.trim(); closeHost(); resolve(v || null); };
  });
}

// ---- enrollment ---------------------------------------------------------

// Ask the API to email a one-time code for two-factor setup. Public route, no
// bearer: the account already exists, and the point is to prove the inbox.
async function requestEnrollOtp(email) {
  const res = await fetchWithDna(`${PRAG_API_BASE}/auth/request-code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: String(email || "").trim().toLowerCase(), purpose: "mfa-enroll", channel: "email" })
  });
  let data = null; try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return String(data?.requestId || "");
}

// emailProofRequired is true when the enrollment token came from a password
// login on an account that has no authenticator yet. A password alone must not
// get to choose the second factor, so the API also emails a code and demands
// it at enroll/confirm. A brand-new signup just proved its inbox, so it skips
// this step.
//
// The customer CHOOSES the second factor: a passkey (fingerprint, face, or PIN
// on a device they own) or an authenticator app. Either one completes sign-in;
// they are never asked for both. On a browser without passkey support the
// authenticator flow opens directly.
async function openEnrollment(enrollmentToken, email, emailProofRequired = false) {
  if (!passkeySupported()) return enrollAuthenticator(enrollmentToken, email, emailProofRequired);
  const card = host();
  card.innerHTML = `
    <h3>Choose your second step</h3>
    <p class="tfa-sub">Every sign-in needs one more step after your password. Pick the one you'll find easiest. You can add the other later from your account.</p>
    <div class="tfa-actions" style="flex-direction:column;gap:10px;">
      <button class="cta tfa-cta" id="tfaPickPasskey">Passkey: fingerprint, face, or PIN on this device</button>
      <button class="btn tfa-ghost" id="tfaPickTotp" style="text-align:center;">Authenticator app: a 6-digit code</button>
    </div>
    <div class="tfa-actions"><button class="btn tfa-ghost" data-cancel>Cancel</button></div>`;
  card.querySelector("[data-cancel]").onclick = closeHost;
  card.querySelector("#tfaPickTotp").onclick = () => enrollAuthenticator(enrollmentToken, email, emailProofRequired);
  card.querySelector("#tfaPickPasskey").onclick = () => enrollPasskeyFirst(enrollmentToken, email, emailProofRequired);
}

// Passkey as the FIRST second factor. When the API requires inbox proof, the
// emailed code is collected first and sent with the registration; the API
// checks the passkey attestation before it consumes the code, so a failed
// prompt never burns a good code. Recovery codes come back once, here.
async function enrollPasskeyFirst(enrollmentToken, email, emailProofRequired) {
  const card = host();
  let otpRequestId = "";
  if (emailProofRequired) {
    card.innerHTML = `<h3>Set up your passkey</h3><p class="tfa-sub">Sending you a code…</p>`;
    try { otpRequestId = await requestEnrollOtp(email); }
    catch (e) {
      card.innerHTML = `<h3>Set up your passkey</h3><p class="tfa-err">${esc(e.message || "Could not send the code.")}</p>
        <div class="tfa-actions"><button class="btn tfa-ghost" data-close>Close</button></div>`;
      card.querySelector("[data-close]").onclick = closeHost;
      return;
    }
  }
  card.innerHTML = `
    <h3>Set up your passkey</h3>
    <p class="tfa-sub">${emailProofRequired
      ? `We emailed a code to <b>${esc(email)}</b> to confirm this is your inbox. Enter it, then your device will ask for your fingerprint, face, or PIN.`
      : "Your device will ask for your fingerprint, face, or PIN."}</p>
    ${emailProofRequired ? `
    <input class="tfa-code" id="tfaOtp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Emailed 6-digit code">
    <p class="tfa-hint"><button type="button" class="tfa-link" id="tfaOtpResend">Resend the code</button></p>` : ""}
    <p class="tfa-err" id="tfaErr"></p>
    <div class="tfa-actions">
      <button class="btn tfa-ghost" data-back>Back</button>
      <button class="cta tfa-cta" id="tfaGo" ${emailProofRequired ? "disabled" : ""}>Create passkey</button>
    </div>`;
  const otpEl = card.querySelector("#tfaOtp");
  const btn = card.querySelector("#tfaGo");
  const err = card.querySelector("#tfaErr");
  if (otpEl) {
    otpEl.addEventListener("input", () => { otpEl.value = otpEl.value.replace(/\D/g, ""); btn.disabled = otpEl.value.length !== 6; err.textContent = ""; });
    otpEl.focus();
  }
  card.querySelector("[data-back]").onclick = () => openEnrollment(enrollmentToken, email, emailProofRequired);
  const resend = card.querySelector("#tfaOtpResend");
  if (resend) resend.onclick = async () => {
    resend.disabled = true; err.textContent = "";
    try { otpRequestId = await requestEnrollOtp(email); resend.textContent = "Sent"; }
    catch (e) { err.textContent = e.message || "Could not resend the code."; resend.disabled = false; }
  };
  btn.onclick = async () => {
    btn.disabled = true; err.textContent = "";
    try {
      const extra = emailProofRequired ? { otpRequestId, otpCode: otpEl.value } : {};
      const done = await registerPasskey({ post: post2fa, token: enrollmentToken, name: "This device", extra });
      // Recovery codes come back only when this is the account's FIRST second
      // factor. A re-key on an account that already holds one goes straight in.
      if (Array.isArray(done.recoveryCodes) && done.recoveryCodes.length) showRecoveryCodes(done.recoveryCodes, done.tokens);
      else await finalizeSession(done.tokens);
    } catch (e) {
      err.textContent = e.status === 429
        ? "Too many attempts. Wait a few minutes and try again."
        : (e.message || "The passkey step did not complete.");
      btn.disabled = false;
    }
  };
}

// Authenticator app as the second factor (the original flow).
async function enrollAuthenticator(enrollmentToken, email, emailProofRequired = false) {
  const card = host();
  card.innerHTML = `<h3>Set up two-factor</h3><p class="tfa-sub">Loading your setup key…</p>`;

  let start;
  let otpRequestId = "";
  try {
    start = await post2fa("/auth/2fa/enroll/start", enrollmentToken, {});
    if (emailProofRequired) otpRequestId = await requestEnrollOtp(email);
  } catch (e) {
    card.innerHTML = `<h3>Set up two-factor</h3><p class="tfa-err">${esc(e.message || "Could not start setup.")}</p>
      <div class="tfa-actions"><button class="btn tfa-ghost" data-close>Close</button></div>`;
    card.querySelector("[data-close]").onclick = closeHost;
    return;
  }

  card.innerHTML = `
    <h3>Set up two-factor</h3>
    <p class="tfa-sub">Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy), then enter the 6-digit code it shows.</p>
    <div class="tfa-qr">${start.qrSvg || ""}</div>
    <div class="tfa-secret" id="tfaSecret">${esc(start.secret)}</div>
    <p class="tfa-hint">Can't scan? Type this key into your app by hand.</p>
    <input class="tfa-code" id="tfaCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Authenticator 6-digit code">
    ${emailProofRequired ? `
    <p class="tfa-hint">We also emailed a code to <b>${esc(email)}</b>. Enter it here to confirm this is your inbox.
      <button type="button" class="tfa-link" id="tfaOtpResend">Resend</button></p>
    <input class="tfa-code" id="tfaOtp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" aria-label="Emailed 6-digit code">` : ""}
    <p class="tfa-err" id="tfaErr"></p>
    <div class="tfa-actions">
      <button class="btn tfa-ghost" data-cancel>Cancel</button>
      <button class="cta tfa-cta" id="tfaVerify" disabled>Verify &amp; continue</button>
    </div>`;

  const codeEl = card.querySelector("#tfaCode");
  const otpEl = card.querySelector("#tfaOtp");
  const btn = card.querySelector("#tfaVerify");
  const err = card.querySelector("#tfaErr");
  const ready = () =>
    codeEl.value.length === 6 && (!emailProofRequired || (otpEl && otpEl.value.length === 6));
  const onInput = (el) => () => {
    el.value = el.value.replace(/\D/g, "");
    btn.disabled = !ready();
    err.textContent = "";
  };
  codeEl.addEventListener("input", onInput(codeEl));
  if (otpEl) otpEl.addEventListener("input", onInput(otpEl));
  codeEl.focus();
  card.querySelector("[data-cancel]").onclick = closeHost;

  const resend = card.querySelector("#tfaOtpResend");
  if (resend) resend.onclick = async () => {
    resend.disabled = true; err.textContent = "";
    try { otpRequestId = await requestEnrollOtp(email); resend.textContent = "Sent"; }
    catch (e) { err.textContent = e.message || "Could not resend the code."; resend.disabled = false; }
  };

  btn.onclick = async () => {
    btn.disabled = true; err.textContent = "";
    try {
      const body = { code: codeEl.value };
      if (emailProofRequired) { body.otpRequestId = otpRequestId; body.otpCode = otpEl.value; }
      const done = await post2fa("/auth/2fa/enroll/confirm", enrollmentToken, body);
      showRecoveryCodes(done.recoveryCodes || [], done.tokens);
    } catch (e) {
      err.textContent = e.status === 429
        ? "Too many attempts. Wait a few minutes and try again."
        : (e.message || "That code did not match.");
      btn.disabled = false;
    }
  };
}

function showRecoveryCodes(codes, tokens) {
  const card = host();
  card.innerHTML = `
    <h3>Save your recovery codes</h3>
    <p class="tfa-sub">If you lose your authenticator, one of these gets you back in. Each works once. Store them somewhere safe. They are shown only now.</p>
    <div class="tfa-codes">${codes.map((c) => `<code>${esc(c)}</code>`).join("")}</div>
    <div class="tfa-actions">
      <button class="btn tfa-ghost" id="tfaCopy">Copy</button>
      <button class="btn tfa-ghost" id="tfaDownload">Download</button>
    </div>
    <label class="tfa-ack"><input type="checkbox" id="tfaAck"> I have saved these recovery codes somewhere safe.</label>
    <div class="tfa-actions">
      <button class="cta tfa-cta" id="tfaFinish" disabled>Finish</button>
    </div>`;

  const text = codes.join("\n");
  // the site's one copy button (cards.js copyButton): "Copied" only when the codes reached the clipboard; where the
  // browser refuses, the codes are selected for the keyboard
  const copyBtn = card.querySelector("#tfaCopy");
  copyBtn.onclick = () => { copyButton(copyBtn, text, { select: () => card.querySelector(".tfa-codes") }); };
  card.querySelector("#tfaDownload").onclick = () => {
    const blob = new Blob([`PragOptics recovery codes\n\n${text}\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "pragoptics-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const ack = card.querySelector("#tfaAck");
  const finish = card.querySelector("#tfaFinish");
  ack.onchange = () => { finish.disabled = !ack.checked; };
  finish.onclick = async () => {
    finish.disabled = true;
    try { await finalizeSession(tokens); }
    catch (e) {
      card.querySelector("h3").insertAdjacentHTML("afterend",
        `<p class="tfa-err">${esc(e.message || "Could not finish. Sign in again.")}</p>`);
    }
  };
}

// ---- challenge (sign-in) ------------------------------------------------
// The second step of sign-in. `methods` says which second factors the account
// holds ({ totp, passkey }); either satisfies the step, never both. A passkey
// is offered first when present and the browser supports it; the code field
// (authenticator, or a recovery code) is always reachable, so a lost passkey
// recovers the same way a lost authenticator does.
function openChallenge(challengeToken, methods = {}) {
  const card = host();
  const canPasskey = methods.passkey === true && passkeySupported();
  const hasTotp = methods.totp === true;
  // "code" = authenticator (or recovery), "passkey" = the prompt.
  let mode = canPasskey ? "passkey" : "code";
  let recoveryMode = !hasTotp; // a passkey-only account's code is a recovery code

  function render() {
    if (mode === "passkey") {
      card.innerHTML = `
        <h3>Two-factor</h3>
        <p class="tfa-sub">Confirm it's you with your passkey. Your device will ask for your fingerprint, face, or PIN.</p>
        <p class="tfa-err" id="tfaErr"></p>
        <div class="tfa-actions">
          <button class="btn tfa-ghost" data-cancel>Cancel</button>
          <button class="cta tfa-cta" id="tfaPasskey">Use passkey</button>
        </div>
        <button class="tfa-link" id="tfaToggle">${hasTotp ? "Use your authenticator code instead" : "Use a recovery code instead"}</button>`;
      const btn = card.querySelector("#tfaPasskey");
      const err = card.querySelector("#tfaErr");
      card.querySelector("[data-cancel]").onclick = closeHost;
      card.querySelector("#tfaToggle").onclick = () => { mode = "code"; render(); };
      const go = async () => {
        btn.disabled = true; err.textContent = "";
        try {
          const done = await authenticatePasskey({ post: post2fa, token: challengeToken });
          await finalizeSession(done.tokens);
        } catch (e) {
          err.textContent = e.status === 429
            ? "Too many attempts. Wait a few minutes and try again."
            : (e.message || "That passkey could not be verified.");
          btn.disabled = false;
        }
      };
      btn.onclick = go;
      go(); // open the prompt straight away; the button is the retry
      return;
    }

    card.innerHTML = `
      <h3>Two-factor</h3>
      <p class="tfa-sub">${recoveryMode
        ? "Enter one of your recovery codes."
        : "Enter the 6-digit code from your authenticator app."}</p>
      <input class="tfa-code" id="tfaCode" ${recoveryMode
        ? 'maxlength="11" placeholder="XXXXX-XXXXX" style="letter-spacing:3px;font-size:16px"'
        : 'inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"'} aria-label="verification code">
      <p class="tfa-err" id="tfaErr"></p>
      <div class="tfa-actions">
        <button class="btn tfa-ghost" data-cancel>Cancel</button>
        <button class="cta tfa-cta" id="tfaVerify" disabled>Verify</button>
      </div>
      ${hasTotp ? `<button class="tfa-link" id="tfaToggle">${recoveryMode ? "Use your authenticator instead" : "Use a recovery code"}</button>` : ""}
      ${canPasskey ? `<button class="tfa-link" id="tfaBackToPasskey">Use your passkey instead</button>` : ""}
      <p class="tfa-hint" style="margin:16px 0 0;">Lost your second step and your recovery codes? <a class="tfa-link" style="margin:0" href="mailto:support@bridgesindust.com" data-open-contact data-about="Lost second factor">Write to us</a> from the address on your account.</p>`;

    const codeEl = card.querySelector("#tfaCode");
    const btn = card.querySelector("#tfaVerify");
    const err = card.querySelector("#tfaErr");
    codeEl.addEventListener("input", () => {
      if (recoveryMode) {
        codeEl.value = codeEl.value.toUpperCase().replace(/[^A-Z0-9-]/g, "");
        btn.disabled = codeEl.value.replace(/-/g, "").length < 10;
      } else {
        codeEl.value = codeEl.value.replace(/\D/g, "");
        btn.disabled = codeEl.value.length !== 6;
      }
      err.textContent = "";
    });
    codeEl.focus();
    card.querySelector("[data-cancel]").onclick = closeHost;
    const toggle = card.querySelector("#tfaToggle");
    if (toggle) toggle.onclick = () => { recoveryMode = !recoveryMode; render(); };
    const back = card.querySelector("#tfaBackToPasskey");
    if (back) back.onclick = () => { mode = "passkey"; render(); };
    btn.onclick = async () => {
      btn.disabled = true; err.textContent = "";
      try {
        const done = await post2fa("/auth/2fa/verify", challengeToken, { code: codeEl.value });
        await finalizeSession(done.tokens);
      } catch (e) {
        err.textContent = e.status === 429
          ? "Too many attempts. Wait a few minutes and try again."
          : (e.message || "That code did not match.");
        btn.disabled = false;
      }
    };
  }
  render();
}

// ---- entry point --------------------------------------------------------
// Called by both login and signup with the raw auth response. Returns true if
// it took over the flow (2FA in progress or session finalized).
export async function finalizeAuth(data, { email } = {}) {
  if (data?.mfaEnrollmentRequired && data?.tokens?.enrollment_token) {
    // The API says emailProofRequired for a password-only login on an account
    // with no authenticator yet; signup never does. Prefer the account's own
    // address from the response so the emailed code goes to the right inbox.
    await openEnrollment(
      data.tokens.enrollment_token,
      data.user?.email || email,
      data.emailProofRequired === true
    );
    return true;
  }
  if (data?.mfaRequired && data?.tokens?.challenge_token) {
    // methods says which second factors the account holds ({ totp, passkey });
    // an older API answer without it means authenticator only.
    openChallenge(data.tokens.challenge_token, data.methods || { totp: true, passkey: false });
    return true;
  }
  if (data?.tokens?.access_token) {
    await finalizeSession(data.tokens);
    return true;
  }
  throw new Error("Unexpected sign-in response.");
}

globalThis.pragFinalizeAuth = finalizeAuth;
