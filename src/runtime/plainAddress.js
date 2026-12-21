// src/runtime/plainAddress.js
//
// The plain address (2026-12-21). A name with a period after it, such as
// https://pragoptics.com./, is the same site to the internet and a different
// site to a browser: its own storage, and an address neither backend lets
// sign in, so a sign-in there ends in "Failed to fetch". Shopify's reviewer
// met exactly that on 2026-12-16. This sends such an address to the same
// address without the period, keeping the port, path, query and hash, and
// replaces the history entry so Back does not return to it.
//
// A classic script, not a module, and the first script of the page, so it
// runs before anything else does; an external file because the site's Content
// Security Policy allows no inline script. It reads the hostname and nothing
// else. If it cannot run, the page stays where it is, and config.js still
// gives an address it does not know the Live backend, never Dev.
// Pinned by tests/plain-address.test.mjs.
(function () {
  try {
    var name = String(location.hostname || "");
    if (name.charAt(name.length - 1) !== ".") return;
    var plain = name.replace(/\.+$/, "");
    if (!plain) return;
    location.replace(location.protocol + "//" + plain + (location.port ? ":" + location.port : "") + location.pathname + location.search + location.hash);
  } catch (e) { /* the address stays as it is */ }
})();
