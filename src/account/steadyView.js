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

/**
 * Brings the top of what just opened under the site's bar, at once (2026-12-25: a row opened from far down its list left the
 * window where the list had been, past the row's name and its Back). A top already in view stays where it is, as far down the
 * window as `within` says: its upper half, or less for what a person was brought to from somewhere else.
 */
export function showTop(el, { within = .5, win = globalThis.window, doc = globalThis.document } = {}) {
  const top = el?.getBoundingClientRect?.().top, edge = topEdge(doc);
  if (top === undefined || (top >= edge && top <= win.innerHeight * within)) return;
  win.scrollBy({ top: top - edge - 12, left: 0, behavior: 'instant' });
}

/**
 * Where a line of a list stands: its top in the window, and how far its table is scrolled sideways. Answers a function that puts
 * the element drawn in its place later right there, so a person who opened a row and came back goes on where they were.
 */
export function placeOf(el, { win = globalThis.window } = {}) {
  if (!el) return null;
  const top = el.getBoundingClientRect().top, left = el.closest('.adm-table-scroll')?.scrollLeft || 0;
  return now => {
    const frame = now.closest('.adm-table-scroll');
    if (frame) frame.scrollLeft = left;
    const moved = now.getBoundingClientRect().top - top;
    if (moved) win.scrollBy({ top: moved, left: 0, behavior: 'instant' });
  };
}
