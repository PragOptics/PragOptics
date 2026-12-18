// src/runtime/startGuard.js
//
// THE START GUARD (2026-12-17). The site is one module graph started by src/runtime/bootstrap.js. When the host fails to
// serve any one of its files, the browser runs none of it and the page stays empty with no word: on 2026-12-17 GitHub
// Pages answered 503 for src/wizard/forms.controller.js once, right after a deploy, and pragoptics.com showed only "Skip
// to content". A module graph that fails to load fires "error" at its <script> element. This classic script, loaded in
// <head> before the modules (an external file because the site's Content Security Policy allows no inline script),
// catches that one event: the first failure reloads the page once; a second within a minute, or a browser that keeps no
// session storage, shows a plain notice with a Reload button instead, so it can never reload in a loop. An error inside
// the app's own code is a different event and is never retried here. Tests: tests/start-guard.test.mjs.
(function () {
  var KEY = "pragoptics_start_retry", WINDOW_MS = 60000;

  function storage() {
    try { var s = window.sessionStorage; s.setItem(KEY + "_probe", "1"); s.removeItem(KEY + "_probe"); return s; } catch (e) { return null; }
  }

  function notice() {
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

  window.addEventListener("error", function (e) {
    var el = e && e.target;
    if (!el || el.tagName !== "SCRIPT" || el.type !== "module" || !/\/src\/runtime\/bootstrap\.js(?:[?#]|$)/.test(String(el.src || ""))) return;
    var s = storage(), now = Date.now(), last = s ? Number(s.getItem(KEY)) || 0 : 0;
    if (s && now - last > WINDOW_MS) { s.setItem(KEY, String(now)); location.reload(); return; }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", notice); else notice();
  }, true);
})();
