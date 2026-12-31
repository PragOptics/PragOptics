// src/runtime/way.js
//
// THE WAY BETWEEN THE SITE AND THE STUDIO IS SEEN (PO-0276, 2026-12-30). Until then the page went a little out of focus while the one-time code was made, came back as if nothing had happened, and was
// gone; the other way it stood empty for seconds.
//
//   INTO THE STUDIO   from the press on Open in the studio the Studio's own opening picture stands here, in the place and in the words the Studio's first page has (its index.html and
//                     app/css/wb-ui.css .opening), until this page has left: the change of page is not seen.
//   INTO THE ACCOUNT  a page that opens on the account (from the Studio, by a link, loaded again) shows a ring in the middle with words from its first frame until the section it opens stands.
//                     The Studio shows the same stage from the press on Back to Environment (its src/ui/leavingStage.js).
//
// A classic external script in <head> after themeBoot.js (the Content Security Policy allows no inline script): the ring has to be there before the modules are. It holds no session, reads only
// whether one is kept, and whoever finds something else to show takes the stage away with pragWay.end(). It never stands for good. Tests: tests/way.test.mjs.
(function () {
  var PICTURE = "https://studio.pragoptics.com/assets/splash.webp";
  var LATE = 12000, LAST = 40000;               // what the words say after a long wait, and when the page is given back whatever happened
  var box = null, clocks = [], fetched = false;

  function el(tag, name, text) { var n = document.createElement(tag); if (name) n.className = name; if (text) n.textContent = text; return n; }
  function step(text) { var n = box && box.querySelector(".way-step-words"); if (n && n.textContent !== text) n.textContent = text; }
  function stop() { clocks.forEach(function (c) { clearTimeout(c); }); clocks = []; }

  /** Takes the stage away. Nothing happens when there is none, so everybody who has something to show may say it. */
  function end() {
    var was = box; stop(); box = null;
    if (was) was.style.width = was.offsetWidth + "px";   // the page under it gets its scrollbar back; what still stands does not move for it
    document.documentElement.removeAttribute("data-way");
    if (!was) return;
    was.classList.add("is-going");
    setTimeout(function () { try { if (was.close) was.close(); } catch (e) { /* it was never opened as a window */ } was.remove(); }, 180);
  }

  /** `way`: "studio" (leaving: over everything there is) or "account" (arriving: under a window that asks something, like the sign-in). */
  function show(way, words) {
    words = words || {};
    var leaving = way === "studio";
    if (box && box.getAttribute("data-way") === way) { step(words.step || ""); return; }
    if (box) { stop(); box.remove(); box = null; }
    var stage = el(leaving ? "dialog" : "div", "way"); stage.setAttribute("data-way", way); stage.setAttribute("role", "status"); stage.setAttribute("aria-live", "polite");
    if (leaving) {
      var art = el("div", "way-art"), img = el("img"); img.width = 1024; img.height = 450; img.decoding = "sync"; img.alt = "PragOptics"; img.src = PICTURE; art.appendChild(img); stage.appendChild(art);
    } else stage.appendChild(el("span", "way-ring"));
    stage.appendChild(el("p", "way-say", words.say || (leaving ? "Opening the Studio" : "Opening your account")));
    var line = el("p", "way-step"); if (leaving) line.appendChild(el("span", "way-spin")); line.appendChild(el("span", "way-step-words", words.step || "")); stage.appendChild(line);
    (document.body || document.documentElement).appendChild(stage); box = stage;
    document.documentElement.setAttribute("data-way", way);
    if (leaving) { stage.addEventListener("cancel", function (event) { event.preventDefault(); }); if (stage.showModal) stage.showModal(); else stage.setAttribute("open", ""); }
    clocks = [setTimeout(function () { step("This takes longer than usual. Still working on it…"); }, LATE), setTimeout(end, LAST)];
  }

  /** The Studio's picture, fetched once somebody signed in has a page in front of them: at the press it is here, and the Studio finds it in the browser too. */
  function ready() {
    if (fetched) return; fetched = true;
    var go = function () { var i = new Image(); i.src = PICTURE; };
    if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 800);
  }

  // a page the browser brings back as it was left (Back, from the Studio) comes back without the stage it left with
  window.addEventListener("pageshow", function (event) { if (event.persisted) end(); });
  window.pragWay = { show: show, step: step, end: end, ready: ready, up: function () { return !!box; } };

  // what this page opens on, known from its address before anything of it is drawn
  try {
    var hash = String(location.hash || ""), carried = /^#handoff=/.test(hash), kept = !!sessionStorage.getItem("pragoptics_tokens");
    var to = carried ? decodeURIComponent((/[#&]to=([^&]*)/.exec(hash) || [])[1] || "") : hash;
    if (carried || (kept && /^#account(\?|$)/.test(hash))) show("account", { say: /[?&]section=environment(&|$)/.test(to) ? "Opening your environment" : "Opening your account", step: carried ? "Carrying your sign-in over…" : "Reading it from the platform…" });
    // on the way to a store's team site (runtime/teamSite.js) it is not the Studio that opens; after Sign Out there the sign-in is asked for, and that is no wait
    else if (kept && /^#software\?(.*&)?start=team(&|$)/.test(hash)) { if (!/[?&]again=1(&|$)/.test(hash)) show("account", { say: "Going on to your team site", step: "Carrying your sign-in over…" }); }
    else if (kept && /^#software(\?|$)/.test(hash)) show("studio", { step: "Carrying your sign-in over…" });
  } catch (e) { /* an address nothing can be read from opens the page as it is */ }
})();
