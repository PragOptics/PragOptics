// One container per domain family (src/account/domainFamilies.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isUnder, familyHeadOf, familiesOf, liveHostsOf, sitesLiveOf, familyState, listWords } from "../src/account/domainFamilies.js";

assert.equal(isUnder("www.bridgesindust.com", "bridgesindust.com"), true);
assert.equal(isUnder("bridgesindust.com", "bridgesindust.com"), true);
assert.equal(isUnder("bridgesindust.com", "www.bridgesindust.com"), false, "a parent is not under its child");
assert.equal(isUnder("xbridgesindust.com", "bridgesindust.com"), false, "a longer label is not a subdomain");
assert.equal(isUnder("WWW.Bridgesindust.com.", "bridgesindust.com"), true, "case and a trailing dot do not matter");

const hosts = ["bridgesindust.com", "www.bridgesindust.com", "shop.example.com", "a.b.example.org", "b.example.org"];
assert.equal(familyHeadOf("www.bridgesindust.com", hosts), "bridgesindust.com");
assert.equal(familyHeadOf("bridgesindust.com", hosts), "bridgesindust.com");
assert.equal(familyHeadOf("shop.example.com", hosts), "shop.example.com", "no connected parent: its own family");
assert.equal(familyHeadOf("a.b.example.org", hosts), "b.example.org", "the shortest connected parent wins");

// the Bridges rows as the platform lists them today: two rows, both verified, both serving
const bridges = [
  { host: "www.bridgesindust.com", status: "VERIFIED", serve: { status: "SERVING", site: "root", url: "https://www.bridgesindust.com" } },
  { host: "bridgesindust.com", status: "VERIFIED", serve: { status: "SERVING", site: "root", url: "https://bridgesindust.com" } },
  { host: "shop.example.com", status: "PENDING" }
];
const fams = familiesOf(bridges);
assert.equal(fams.length, 2);
assert.equal(fams[0].host, "bridgesindust.com", "the family is named for its apex even when www was listed first");
assert.equal(fams[0].primary.host, "bridgesindust.com");
assert.deepEqual(fams[0].names.map(r => r.host), ["www.bridgesindust.com"]);
assert.deepEqual(fams[0].rows.map(r => r.host), ["bridgesindust.com", "www.bridgesindust.com"]);
assert.deepEqual(liveHostsOf(fams[0]), ["bridgesindust.com", "www.bridgesindust.com"]);
assert.deepEqual(familyState(fams[0]), { verified: true, partly: false, failed: false, live: true });
assert.equal(fams[1].host, "shop.example.com");
assert.deepEqual(familyState(fams[1]), { verified: false, partly: false, failed: false, live: false });

// the post-2026-11-01 shape: one apex row whose serve carries its www companion
const one = familiesOf([{ host: "example.com", status: "VERIFIED", serve: { status: "SERVING", site: "root", www: { status: "SERVING", host: "www.example.com" } } }]);
assert.equal(one.length, 1);
assert.deepEqual(liveHostsOf(one[0]), ["example.com", "www.example.com"]);

// a subdomain alone, then its apex connected later, folds under it
const grown = familiesOf([{ host: "shop.example.com", status: "VERIFIED" }, { host: "example.com", status: "PENDING" }]);
assert.equal(grown.length, 1);
assert.equal(grown[0].host, "example.com");
assert.deepEqual(familyState(grown[0]), { verified: false, partly: true, failed: false, live: false });

// a family whose apex is not connected keeps the first row as primary
const noApex = familiesOf([{ host: "a.example.net", status: "VERIFIED" }, { host: "b.example.net", status: "VERIFIED" }]);
assert.equal(noApex.length, 2, "siblings without their parent are two families");

assert.equal(listWords(["a"]), "a");
assert.equal(listWords(["a", "b"]), "a and b");
assert.equal(listWords(["a", "b", "c"]), "a, b and c");
assert.deepEqual(familiesOf(null), []);

// A team's site under the same domain is not the website: each site is said with its own names (2026-12-31).
{
  const serve = (site, more = {}) => ({ status: "SERVING", site, ...more }), rows = [
    { host: "example.com", serve: serve("root", { www: { status: "SERVING", host: "www.example.com" } }) }, { host: "www.example.com", serve: serve("root") },
    { host: "team.example.com", serve: serve("desk", { team: true }) }, { host: "new.example.com", serve: serve("desk", { team: true, status: "SERVE_PENDING" }) }, { host: "mail.example.com" }];
  assert.deepEqual(sitesLiveOf({ rows }), [{ site: "root", team: false, hosts: ["example.com", "www.example.com"] }, { site: "desk", team: true, hosts: ["team.example.com"] }]);
  assert.deepEqual(sitesLiveOf({ rows: [] }), []); assert.deepEqual(sitesLiveOf({}), []);
  const card = readFileSync(new URL("../src/account/environment.js", import.meta.url), "utf8");
  assert.match(card, /sitesLiveOf\(fam\)\.map\(/); assert.match(card, /Your team’s site' : 'Your website'\} is <b>live<\/b> at/);
}

console.log("domain-families: ok");

// 2026-12-11 (Cameron: the card, not Claude, drives a Disconnect): while the certificate is pending (Check) or after a
// failed connect (Try again), Disconnect sits beside it, so whoever pressed Connect can take it back from the card.
{
  const { connectButtonsFor, goesLiveAt } = await import("../src/account/domainFamilies.js");
  assert.deepEqual(connectButtonsFor("UNBOUND"), { lead: "Connect", disconnect: false });
  assert.deepEqual(connectButtonsFor(""), { lead: "Connect", disconnect: false });
  assert.deepEqual(connectButtonsFor("BINDING"), { lead: "Check", disconnect: true });
  assert.deepEqual(connectButtonsFor("BIND_FAILED"), { lead: "Try again", disconnect: true });
  assert.deepEqual(connectButtonsFor("BOUND"), { lead: "", disconnect: true });
  // What changes when a website goes live: the name, and its www companion (the backend's companionOf rule).
  assert.deepEqual(goesLiveAt("bridgesindust.com"), ["bridgesindust.com", "www.bridgesindust.com"]);
  assert.deepEqual(goesLiveAt("www.bridgesindust.com"), ["www.bridgesindust.com", "bridgesindust.com"]);
  assert.deepEqual(goesLiveAt("shop.example.com"), ["shop.example.com"], "any other subdomain stands alone");
  assert.deepEqual(goesLiveAt("Example.COM."), ["example.com", "www.example.com"]);
}

// 2026-12-11 (Cameron: raw Azure text on the card "across the UI"): a failed go-live says what is happening in plain words;
// Azure's own sentence stays available under the line, never as the message.
{
  const { plainDomainError } = await import("../src/account/domainFamilies.js");
  const azure = "Azure could not issue a certificate for bridgesindust.com: Missing one DNS record: The A record for bridgesindust.com must point to 40.122.114.229,20.118.40.56. The current A record of the custom domain points to empty.";
  assert.equal(plainDomainError(azure, "bridgesindust.com"), "bridgesindust.com’s new address isn’t showing on the internet yet. This usually takes a few minutes.");
  assert.equal(plainDomainError("Azure could not issue a certificate for x.com: quota", "x.com"), "Azure hasn’t issued the certificate for x.com yet.");
  assert.equal(plainDomainError("", "x.com"), "Going live didn’t finish.");
  assert.equal(plainDomainError("something else entirely", "x.com"), "Going live didn’t finish.");
}

// 2026-12-11: one use per name on the Domains row: what was published, or the Studio, never both.
{
  const { domainUseOf } = await import("../src/account/domainFamilies.js");
  assert.equal(domainUseOf({ binding: { status: "UNBOUND" } }), "none");
  assert.equal(domainUseOf({}), "none");
  for (const s of ["BINDING", "BOUND", "BIND_FAILED"]) assert.equal(domainUseOf({ binding: { status: s } }), "studio");
  for (const s of ["SERVING", "SERVE_PENDING", "SERVE_FAILED"]) assert.equal(domainUseOf({ binding: { status: "UNBOUND" }, serve: { status: s } }), "website");
}
