// One authentication card at a time. Preserve the underlying form so cancel
// returns to the same inputs; do not let delayed route openers reset it.
export function hasActiveMfa(doc = document) {
  const host = doc.getElementById('twoFaHost');
  return !!host && !host.hidden;
}

export function suspendLoginForMfa(doc = document) {
  const saved = ['loginModal', 'loginMask'].map(id => doc.getElementById(id)).filter(Boolean).map(el => ({
    el, open: el.classList.contains('is-open'), aria: el.getAttribute('aria-hidden'), inert: el.inert
  }));
  for (const { el } of saved) {
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    el.inert = true;
  }
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    for (const { el, open, aria, inert } of saved) {
      el.classList.toggle('is-open', open);
      if (aria === null) el.removeAttribute('aria-hidden');
      else el.setAttribute('aria-hidden', aria);
      el.inert = inert;
    }
  };
}
