// What a person is looking at stays where it is, and a table that cannot fit says so (2026-12-21, PO-0163, PO-0161).
// On live that evening the Environment page's Projects section arrived late and opened above everything else: the rows
// under it moved about 330px, and a press aimed at one of them missed.

/** The lower edge of the site's fixed top bar: what lies wholly above it is not being looked at. */
function topEdge(doc) {
  const bar = doc && typeof doc.querySelector === 'function' ? doc.querySelector('header') : null;
  const box = bar && typeof bar.getBoundingClientRect === 'function' ? bar.getBoundingClientRect() : null;
  return box && box.bottom > 0 ? box.bottom : 0;
}

/**
 * Runs write(), which repaints host. When host lay wholly above the visible page, the page is moved by however far the
 * element after host was pushed, so what the person is looking at does not move. A host that is in view is left alone:
 * its own growth is what the person is watching. Measured after the browser has laid the page out again, so a move the
 * browser already took back is not taken back twice. Returns the distance corrected.
 */
export function steady(host, write, { win = globalThis.window, doc = globalThis.document } = {}) {
  const below = host && host.nextElementSibling;
  const before = below && typeof host.getBoundingClientRect === 'function'
    ? { bottom: host.getBoundingClientRect().bottom, at: below.getBoundingClientRect().top } : null;
  write();
  if (!before || !below.isConnected || !host.isConnected || before.bottom > topEdge(doc)) return 0;
  const moved = below.getBoundingClientRect().top - before.at;
  if (!moved) return 0;
  if (win && typeof win.scrollBy === 'function') win.scrollBy({ top: moved, left: 0, behavior: 'instant' });
  return moved;
}

/** True when what a frame holds is wider than the frame shows. A folded frame (no width yet) is not measured. */
export function tooWide(frame) {
  return !!frame && frame.clientWidth > 0 && frame.scrollWidth > frame.clientWidth + 1;
}
