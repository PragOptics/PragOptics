// src/runtime/viewLoader.js
//
// One view's HTML into its host. The start (bootstrap.js) waits on all sixteen views, so one passing failure of the host
// or the network used to stop it with the page half built (2026-12-17). A failure that is the host's or the network's
// (no answer, the body cut off, 408, 429 or 5xx) is tried twice more, after 0.4 s and 1.2 s; a 404 is the site's own
// and fails at once. Still failing, it throws as before, and the start guard (startGuard.js) takes it from there.
const WAITS = [400, 1200];
const passing = (status) => status === 0 || status === 408 || status === 429 || status >= 500;

export async function loadView(path, mountId, { fetchImpl = (...a) => fetch(...a), wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const mount = document.getElementById(mountId);
  if (!mount) return;

  for (let attempt = 0; ; attempt += 1) {
    let status = 0, html = null;
    try {
      const res = await fetchImpl(path, { cache: "no-store" });
      status = res.status;
      if (res.ok) html = await res.text();
    } catch { status = 0; }   // no answer, or the body cut off
    if (html !== null) { mount.innerHTML = html; return; }
    if (attempt >= WAITS.length || !passing(status)) throw new Error(`Failed to load ${path}`);
    await wait(WAITS[attempt]);
  }
}
