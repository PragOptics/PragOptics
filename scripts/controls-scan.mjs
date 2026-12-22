// THE SITE'S CONTROLS, READ FROM ITS OWN TEMPLATES (2026-12-11, Cameron: an AI browser "can not make mistakes on what
// tools of the platform do what"). Every button, every link with an address and every element marked role="button" in
// src/**/*.js template strings and views/*.html, with the name a screen reader or an assistant reads (aria-label, else
// the visible text, an image's alt counting as text, else the words inside the template's own expressions) and the kind
// of thing a press does. scripts/gen-agent-guide.mjs builds /agent/ from this; tests/agent-guide.test.mjs pins the page
// to the code and requires a name on every control.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SKIP_DIR = /^(node_modules|_local|\.git|tests|vendor|dist)$/;

/** The template files the site draws its controls from, relative to the site's root, in a stable order. */
export function controlFiles(root) {
  const out = [];
  (function walk(dir) {
    for (const f of readdirSync(dir).sort()) {
      const p = join(dir, f), s = statSync(p);
      if (s.isDirectory()) { if (!SKIP_DIR.test(f)) walk(p); }
      else if (/\.(js|html)$/.test(f) && !/\.min\./.test(f)) out.push(p);
    }
  })(join(root, 'src'));
  for (const f of readdirSync(join(root, 'views')).sort()) if (f.endsWith('.html')) out.push(join(root, 'views', f));
  return out.map(p => relative(root, p).replace(/\\/g, '/'));
}

const attr = (attrs, name) => { const m = new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"').exec(attrs); return m ? m[1] : null; };
const literal = v => (v && !v.includes('${') ? v.trim() : '');
const ICON_WORD = /^(ico|icon|svg|[a-z]+Svg|[a-z]+Ico|glyph)/;
/** Code that leaked out of a template expression, as opposed to words (a question mark or a domain name are words). */
const CODE = /\?\s*['"`]|&&|\|\||=>|:\s*''|\b[a-z]+\.[a-z][A-Za-z]*\s*[?(]/;

/** A template text split into its fixed words and the string literals inside its ${...} expressions, nested ones too. */
export function splitTemplate(s) {
  let fixed = '', inner = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '$' && s[i + 1] === '{') {
      let depth = 1, j = i + 2;
      for (; j < s.length && depth; j++) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; }
      inner += ' ' + s.slice(i + 2, j - 1); i = j - 1; fixed += ' '; continue;
    }
    fixed += s[i];
  }
  const literals = [];
  const re = /'([^'\n]{2,60})'|"([^"\n]{2,60})"|`([^`$\n]{2,60})/g; let m;
  while ((m = re.exec(inner))) {
    const v = (m[1] || m[2] || m[3] || '').trim();
    if (v && /[A-Za-z]{2}/.test(v) && !/^[a-z0-9_.:\-/]+$/.test(v) && !/[<>=]/.test(v) && !CODE.test(v) && !v.includes('${')) literals.push(v);
  }
  const words = inner.trim().split(/[\s(),.]+/).filter(Boolean);
  const iconOnly = inner.length > 0 && words.every(w => ICON_WORD.test(w) || !/[A-Za-z]/.test(w) || /^['"`][a-zA-Z-]+['"`]$/.test(w));
  return { fixed, literals, hasExpr: inner.trim().length > 0, iconOnly };
}

/* THE PANEL'S BUTTON HELPERS (2026-12-18). leadBtn, iconBtn, stateLead and stateIcon (src/account/cards.js) draw a button
 * from (action, icon, label, ...), so a card that draws its buttons through them has no <button> in its own text, and the
 * guide listed none of them: the SharePoint card's Add an admin and Take it off this list, the Approvals page's Approve,
 * and every other card's presses drawn the same way. Each call is read as the button it draws: its action from the first
 * argument (a word, or { key: 'word' } for data-key-action), its name from the third (the words in it; a name drawn from
 * the data is named so). The helpers' calls of each other inside cards.js (first argument: the parameter action) are not
 * controls. */
const HELPER = /(?<![\w$.])(leadBtn|iconBtn|stateLead|stateIcon)\(/g;
function quoteEnd(t, j) { const q = t[j]; for (let k = j + 1; k < t.length; k++) { if (t[k] === '\\') { k++; continue; } if (t[k] === q || t[k] === '\n') return k; } return t.length; }
function templateEnd(t, j) {
  for (let k = j + 1; k < t.length; k++) {
    if (t[k] === '\\') { k++; continue; }
    if (t[k] === '`') return k;
    if (t[k] === '$' && t[k + 1] === '{') {
      let d = 1; k += 2;
      while (k < t.length && d) { const c = t[k]; if (c === "'" || c === '"') k = quoteEnd(t, k); else if (c === '`') k = templateEnd(t, k); else if (c === '{') d++; else if (c === '}') d--; k++; }
      k--;
    }
  }
  return t.length;
}
/** The top-level arguments, as source text, of a call whose "(" ends just before i; null when the call never closes. */
function callArgs(t, i) {
  const args = []; let depth = 0, start = i;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (c === "'" || c === '"') j = quoteEnd(t, j);
    else if (c === '`') j = templateEnd(t, j);
    else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { if (!depth) { args.push(t.slice(start, j).trim()); return args; } depth--; }
    else if (c === ',' && !depth) { args.push(t.slice(start, j).trim()); start = j + 1; }
  }
  return null;
}
/** A template literal's words, each ${...} in it as a marker (\u0001) for a part drawn from the data. */
function templateText(s) {
  let out = '';
  for (let k = 0; k < s.length; k++) {
    if (s[k] === '\\') { out += s[k + 1] || ''; k++; continue; }
    if (s[k] === '$' && s[k + 1] === '{') {
      let d = 1; k += 2;
      while (k < s.length && d) { const c = s[k]; if (c === "'" || c === '"') k = quoteEnd(s, k); else if (c === '`') k = templateEnd(s, k); else if (c === '{') d++; else if (c === '}') d--; k++; }
      k--; out += '\u0001'; continue;
    }
    out += s[k];
  }
  return out;
}
/** The words a label expression can show: its strings and template literals, at any depth. Dropped: busy words when
 *  there are others ("Taking it off…"), identifiers and class names ("refresh", "is-on"), status codes ("SERVE_FAILED"),
 *  markup. A part drawn from the data reads "…" ("Withdraw the invite to …"). */
function labelWords(expr) {
  const found = [];
  for (let j = 0; j < expr.length; j++) {
    const c = expr[j];
    if (c === "'" || c === '"') { const k = quoteEnd(expr, j); found.push(expr.slice(j + 1, k).replace(/\\(.)/g, '$1')); j = k; }
    else if (c === '`') { const k = templateEnd(expr, j); found.push(templateText(expr.slice(j + 1, k))); j = k; }
  }
  const words = found.map(v => v.replace(/\s+/g, ' ').trim())
    .filter(v => /[A-Za-z]{2}/.test(v) && !/^[a-z0-9_.:\-/]+$/.test(v) && !/^[A-Z][A-Z0-9_]{3,}$/.test(v) && !/[<>=]/.test(v));
  const shown = words.filter(v => !/\u2026$/.test(v));
  return [...new Set(shown.length ? shown : words)].map(v => v.replace(/\u0001/g, '\u2026').replace(/\s+/g, ' ').trim());
}
/** The buttons one template text draws through the helpers: { tag, name, named, action, hint, nav, at }. */
export function helperControls(text) {
  const out = []; let m;
  HELPER.lastIndex = 0;
  while ((m = HELPER.exec(text))) {
    if (/function\s+$/.test(text.slice(Math.max(0, m.index - 12), m.index))) continue;   // a helper's own definition
    const args = callArgs(text, m.index + m[0].length);
    if (!args || args.length < 3 || args[0] === 'action') continue;
    const act = /^(['"])([^'"]+)\1$/.exec(args[0]) || /^\{\s*[\w$]+\s*:\s*(['"])([^'"]+)\1\s*\}$/.exec(args[0]);
    const action = act ? act[2] : '';
    const words = labelWords(args[2]);
    const name = words.join(' or ') || '(named from the data)';
    out.push({ tag: 'button', name, named: true, action, hint: [name, action.replace(/-/g, ' ')].join(' '), nav: false, at: m.index });
  }
  return out;
}

/** Every control in one template text: { tag, name, named, action, hint, line }. */
export function controlsIn(text) {
  const found = [];
  for (const tag of ['button', 'a']) {
    const re = new RegExp('<' + tag + '\\b([^>]*)>([\\s\\S]*?)<\\/' + tag + '>', 'g'); let m;
    while ((m = re.exec(text))) found.push({ tag, attrs: m[1], inner: m[2], at: m.index });
  }
  { const re = /<(div|span|tr|li|td)\b([^>]*role="button"[^>]*)>([\s\S]*?)<\/\1>/g; let m; while ((m = re.exec(text))) found.push({ tag: m[1], attrs: m[2], inner: m[3], at: m.index }); }
  const out = [];
  for (const c of found) {
    if (c.tag === 'a' && !/\bhref\s*=/.test(c.attrs)) continue;
    const aria = attr(c.attrs, 'aria-label');
    const body = c.inner.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<img\b[^>]*\balt="([^"]+)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ');
    const { fixed, literals, hasExpr, iconOnly } = splitTemplate(body);
    let plain = fixed.replace(/&nbsp;|&amp;|&middot;|&rarr;|&larr;|&times;/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/`/g, ' ').replace(/\(\s*s?\s*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (CODE.test(plain)) plain = '';   // the expression parser lost track: code, not words
    if (plain && !/[A-Za-z0-9]/.test(plain) && hasExpr && !iconOnly) plain = '';   // a symbol around a name drawn from the data
    const named = !!(aria != null || /aria-labelledby\s*=/.test(c.attrs) || plain || (hasExpr && !iconOnly));
    const ariaFixed = aria && aria.includes('${') ? splitTemplate(aria).fixed.replace(/\s+/g, ' ').trim() : '';
    const shown = literals.filter(v => !/\u2026$/.test(v)).length ? literals.filter(v => !/\u2026$/.test(v)) : literals;
    const name = literal(aria) || (ariaFixed ? ariaFixed + ' \u2026' : '') || plain || (shown.length ? shown.join(' or ') : '') || (named ? '(named from the data)' : '');
    const nav = /\bdata-(acct-section|acct-card|path|wr-mode|mode|nav)\s*=|role="tab"/.test(c.attrs);
    const action = (/\bdata-([a-z]+(?:-[a-z]+)*-action|action|modal-action|topup)\s*=\s*"([^"$]+)"/.exec(c.attrs) || [])[2] || '';
    const id = (attr(c.attrs, 'id') || '').replace(/([a-z])([A-Z])/g, '$1 $2');
    const hint = [name, literals.join(' '), action.replace(/-/g, ' '), id, literal(attr(c.attrs, 'title'))].join(' ');
    out.push({ tag: c.tag, name, named, action, hint, nav, at: c.at });
  }
  out.push(...helperControls(text));
  out.sort((x, y) => x.at - y.at);
  return out.map(({ at, ...rest }) => ({ ...rest, line: text.slice(0, at).split('\n').length }));
}

const SIGNIN = /\b(sign in|sign out|log ?in|log ?out|logout|signout|password|passkey|two-step|2fa|mfa|second factor|recovery code|resend( the)? code|resend|api key|key make|make a key|new key|revoke key|token|secret)\b/;

/** What a press does. The kinds an assistant never presses on its own are tested first; a link, or a "See", "Open" or
 *  "Back" control, only goes somewhere. */
export function kindOf(c) {
  const name = (c.name || '').trim().toLowerCase(), s = (c.hint || c.name || '').toLowerCase();
  if (/^(close|cancel|back|done|ok|not now|keep|keep it|keep shopping|continue)$/.test(name) || /-cancel$/.test(c.action || '')) return 'look';
  if (c.tag === 'a' || c.nav) return SIGNIN.test(s) && !c.nav ? 'signin' : 'look';
  if (/^exit\b/.test(name) || name === 'checkout') return 'look';
  if (/^(see|open|view|show|read|go to|back to|learn|explore)\b/.test(name) && !/\bpay\b/.test(name)) return 'look';
  if (/\b(add to cart|add open cart)\b/.test(name)) return 'change';
  if (SIGNIN.test(s)) return 'signin';
  if (/\b(approve|reject|decline|decide|admit|let in|accept|consent|grant)\b/.test(s)) return 'decide';
  if (/\b(pay|pay now|pay as you go|payment method|subscribe|checkout|check out|buy|purchase|top ?up|add funds|charge|refund|renew|order now|upgrade|downgrade|change plan|add seats?|license|invoice|preorder|deposit|donate)\b|\bplace\b[\w ]*\border\b/.test(s)) return 'money';
  // where a domain answers from, and whose it is here: a nameserver switch, its way back, and taking a domain off an environment
  if (/\bswitch\b[\w ’']*\b(nameservers?|dns|pragoptics)\b|\bswitch back\b|\bhand dns back\b|\bdetach\b/.test(s)) return 'remove';
  if (/\b(delete|remove|close account|close the account|finish close|cancel plan|cancel subscription|end|revoke|unbind|disconnect|transfer|reset|purge|archive|suspend|leave|discard|take down|take it off|unserve|release|terminate|wipe)\b/.test(s)) return 'remove';
  if (/\b(save|set|add|create|new|rename|edit|update|connect|publish|send|invite|upload|import|attach|serve|provision|make|turn on|turn off|enable|disable|request|submit|register|start|join|sync|link|notify me|copy into)\b/.test(s)) return 'change';
  return 'look';
}

export const KIND_WORDS = {
  look: 'Shows or opens something; changes nothing.',
  change: 'Saves or sends something for the person; the page says what happened.',
  money: 'Moves money or changes what is billed. The person presses it, after reading the amount shown.',
  remove: 'Removes, ends or transfers something. The person presses it, after reading what will happen.',
  signin: 'Signing in, passwords, codes and keys. The person does it; an assistant never handles them.',
  decide: 'Decides on someone else\'s request. The person decides.'
};

/** The whole site: [{ file, controls }] for every template file that draws a control. */
export function scanSite(root) {
  return controlFiles(root).map(file => ({ file, controls: controlsIn(readFileSync(join(root, file), 'utf8')) })).filter(f => f.controls.length);
}
