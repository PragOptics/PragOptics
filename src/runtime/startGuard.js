// src/runtime/startGuard.js
//
// THE START GUARD (2026-12-17). Cameron: "it should be capable of handling any issue that your shitty unrefined browser
// throws at it, and it needs to not negatively affect what anyone else sees in a live browser". The site is one module
// graph started by src/runtime/bootstrap.js; in the in-app browser one of its files came back 503
// (src/wizard/forms.controller.js) and the page stayed empty with only "Skip to content".
//
// Until the start has finished, this recovers from:
//   - the start failing to load: a module graph that fails to load fires "error" at its <script> element;
//   - one of the site's own stylesheets failing to load ("error" at its <link>; every one linked exists, tested);
//   - the start itself failing: src/runtime/startWatch.js hands over bootstrap.js's own evaluation, every awaited step
//     included (the sixteen views it fetches, src/runtime/viewLoader.js, which already tries a passing failure twice).
// Recovering: the page reloads once; a second failure within a minute, or a browser that keeps no session storage, shows
// a plain notice with a Reload button instead, so it can never reload in a loop. Once the start has finished it never
// acts, and it reads no clock to decide, so a slow connection is never taken for a failure: a visitor whose page starts
// sees nothing of it. A classic external script in <head> before the stylesheets and modules (the Content Security
// Policy allows no inline script, as for themeBoot.js). Tests: tests/start-guard.test.mjs.
(function () {
  var KEY = "pragoptics_start_retry", WINDOW_MS = 60000, state = "starting";

  function storage() {
    try { var s = window.sessionStorage; s.setItem(KEY + "_probe", "1"); s.removeItem(KEY + "_probe"); return s; } catch (e) { return null; }
  }
  function sameSite(url) {
    try { return new URL(String(url || ""), location.href).origin === location.origin; } catch (e) { return false; }
  }

  function notice() {
    if (window.pragWay) window.pragWay.end();   // nothing stands over the notice (way.js)
    if (document.getElementById("startFailed")) return;
    var host = document.getElementById("main") || document.body;
    if (!host) return;
    var box = document.createElement("section");
    box.id = "startFailed";
    box.className = "acct-card";
    box.setAttribute("role", "alert");
    box.style.margin = "24px auto";
    box.style.maxWidth = "560px";
    var line = document.createElement("p");
    line.className = "acct-error";
    line.textContent = "PragOptics did not finish loading. Reload the page to try again.";
    var button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-primary";
    button.textContent = "Reload";
    button.style.marginTop = "14px";
    button.addEventListener("click", function () { location.reload(); });
    box.appendChild(line);
    box.appendChild(button);
    host.insertBefore(box, host.firstChild);
  }

  function recover() {
    if (state !== "starting") return;
    var s = storage(), now = Date.now(), last = s ? Number(s.getItem(KEY)) || 0 : 0;
    if (s && now - last > WINDOW_MS) { state = "reloading"; s.setItem(KEY, String(now)); location.reload(); return; }
    state = "failed";
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", notice); else notice();
  }

  window.addEventListener("error", function (e) {
    if (state !== "starting") return;
    var el = e && e.target;
    if (!el || !el.tagName) return;
    if (el.tagName === "SCRIPT" && el.type === "module" && /\/src\/runtime\/bootstrap\.js(?:[?#]|$)/.test(String(el.src || ""))) { recover(); return; }
    if (el.tagName === "LINK" && /(^|\s)stylesheet(\s|$)/i.test(String(el.rel || "")) && sameSite(el.href)) recover();
  }, true);

  window.__pragStartGuard = {
    /** The start's own promise (startWatch.js): finished, the guard stands down for good; failed, it recovers. */
    watch: function (start) {
      start.then(function () { if (state === "starting") state = "done"; }, recover);
    }
  };
})();
