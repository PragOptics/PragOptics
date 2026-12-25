// A SMALL PAGE FOR TESTS (2026-12-24). It reads the HTML a tab draws into elements, answers the plain selectors the panel
// asks with, and carries a press, a key and what is typed to the tab's own listeners the way a browser does: a disabled
// control takes no press and no keyboard, an element that was drawn away is no longer on the page. A test presses the button
// that is drawn, never a handler by its name.
//
// It lays nothing out. What depends on a width or on a place in the window is looked at in the local run.
// HTML that a browser would have to mend (a tag left open, a block inside a paragraph) is an error here.

const VOID = new Set(['area', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'source', 'wbr']);
const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'fieldset', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', hellip: '…', middot: '·' };
const plain = s => s.replace(/&(amp|lt|gt|quot|#39|nbsp|hellip|middot);/g, (_, k) => NAMED[k]);
const safe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), dashed = s => s.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

/* ---------- selectors: tag, #id, .class, [attr], [attr="v"], :not(), :scope and the four combinators ---------- */

const parsed = new Map();
function compound(text) {
  const tests = [];
  let rest = text;
  while (rest) {
    let m;
    if ((m = /^\*/.exec(rest))) tests.push(() => true);
    else if ((m = /^[a-zA-Z][\w-]*/.exec(rest))) { const t = m[0].toUpperCase(); tests.push(el => el.tagName === t); }
    else if ((m = /^#([\w-]+)/.exec(rest))) { const v = m[1]; tests.push(el => el.id === v); }
    else if ((m = /^\.([\w-]+)/.exec(rest))) { const v = m[1]; tests.push(el => el.classList.contains(v)); }
    else if ((m = /^\[([\w-]+)(?:([\^$*]?)=(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^\]]*)))?\]/.exec(rest))) {
      const [, name, how, a, b, c] = m, v = a?.replace(/\\(.)/g, '$1') ?? b ?? c;
      tests.push(el => { const got = el.getAttribute(name); if (got == null) return false; if (v === undefined) return true; return how === '^' ? got.startsWith(v) : how === '$' ? got.endsWith(v) : how === '*' ? got.includes(v) : got === v; });
    }
    else if ((m = /^:not\(([^()]*)\)/.exec(rest))) { const not = list(m[1]); tests.push((el, scope) => !not.some(s => fits(el, s, scope))); }
    else if ((m = /^:scope/.exec(rest))) tests.push((el, scope) => el === scope);
    else if ((m = /^:checked/.exec(rest))) tests.push(el => !!el.checked);
    else if ((m = /^:disabled/.exec(rest))) tests.push(el => !!el.disabled);
    else if ((m = /^:focus-visible/.exec(rest))) tests.push(el => el.page.document.activeElement === el && (el.page.byKeys || el.isField));
    else throw new Error(`the small page does not read the selector ${JSON.stringify(text)}`);
    rest = rest.slice(m[0].length);
  }
  return tests;
}
function list(selector) {
  if (parsed.has(selector)) return parsed.get(selector);
  // apart at the commas, then at the combinators, never inside a quoted value or a bracket
  const pieces = selector.match(/(?:"(?:[^"\\]|\\.)*"|'[^']*'|\[(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\]"'])*\]|\([^()]*\)|[^,"'[(])+/g) || [];
  const out = pieces.map(p => (p.trim().match(/\s*[>+~]\s*|\s+|(?:\[(?:"(?:[^"\\]|\\.)*"|'[^']*'|[^\]"'])*\]|\([^()]*\)|[^\s>+~[(])+/g) || []).map(t => (/^\s*[>+~]\s*$/.test(t) ? t.trim() : /^\s+$/.test(t) ? ' ' : compound(t))));
  parsed.set(selector, out);
  return out;
}
function fits(el, parts, scope, i = parts.length - 1) {
  if (!parts[i].every(t => t(el, scope))) return false;
  if (i === 0) return true;
  const how = parts[i - 1];
  if (typeof how !== 'string') throw new Error('two selectors with nothing between them');
  if (how === '>') return !!el.parentElement && fits(el.parentElement, parts, scope, i - 2);
  if (how === '+') return !!el.previousElementSibling && fits(el.previousElementSibling, parts, scope, i - 2);
  if (how === '~') { for (let p = el.previousElementSibling; p; p = p.previousElementSibling) if (fits(p, parts, scope, i - 2)) return true; return false; }
  for (let p = el.parentElement; p; p = p.parentElement) if (fits(p, parts, scope, i - 2)) return true;
  return false;
}

/* ---------- elements ---------- */

class Text { constructor(text) { this.text = text; Object.defineProperty(this, 'parentElement', { value: null, writable: true, enumerable: false }); } get textContent() { return this.text; } get outerHTML() { return safe(this.text); }
  remove() { const p = this.parentElement; if (p) { p.childNodes = p.childNodes.filter(n => n !== this); this.parentElement = null; } } }
class El {
  constructor(tag, page) {
    this.tagName = tag.toUpperCase(); this.attributes = []; this.heard = {}; this.scrollLeft = 0; this.scrollTop = 0; this.style = {};
    // what it hangs on is left out when a failed check prints it: the whole page would follow, for minutes
    for (const [k, value] of [['page', page], ['childNodes', []], ['parentElement', null]]) Object.defineProperty(this, k, { value, writable: true, enumerable: false });
  }
  getAttribute(n) { const a = this.attributes.find(x => x.name === n); return a ? a.value : null; }
  setAttribute(n, v) { const a = this.attributes.find(x => x.name === n); if (a) a.value = String(v); else this.attributes.push({ name: n, value: String(v) }); }
  removeAttribute(n) { this.attributes = this.attributes.filter(a => a.name !== n); }
  hasAttribute(n) { return this.getAttribute(n) != null; }
  toggleAttribute(n, on = !this.hasAttribute(n)) { if (on) this.setAttribute(n, ''); else this.removeAttribute(n); return on; }
  get id() { return this.getAttribute('id') || ''; } set id(v) { this.setAttribute('id', v); }
  get type() { return this.getAttribute('type') || (this.tagName === 'INPUT' ? 'text' : this.tagName === 'SELECT' ? 'select-one' : ''); } set type(v) { this.setAttribute('type', v); }
  get className() { return this.getAttribute('class') || ''; } set className(v) { this.setAttribute('class', v); }
  get classList() {
    const el = this, all = () => el.className.split(/\s+/).filter(Boolean), put = l => { el.className = l.join(' '); };
    return { contains: c => all().includes(c), add: (...c) => put([...new Set([...all(), ...c])]), remove: (...c) => put(all().filter(x => !c.includes(x))), toggle: (c, on = !all().includes(c)) => { put(on ? [...new Set([...all(), c])] : all().filter(x => x !== c)); return on; } };
  }
  get dataset() {
    return new Proxy(this, {
      get: (el, k) => (typeof k === 'string' ? el.getAttribute(`data-${dashed(k)}`) ?? undefined : undefined), set: (el, k, v) => { el.setAttribute(`data-${dashed(k)}`, v); return true; },
      deleteProperty: (el, k) => { el.removeAttribute(`data-${dashed(k)}`); return true; }, has: (el, k) => el.hasAttribute(`data-${dashed(String(k))}`),
      ownKeys: el => el.attributes.filter(a => a.name.startsWith('data-')).map(a => camel(a.name.slice(5))), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true })
    });
  }
  get disabled() { return this.hasAttribute('disabled'); } set disabled(on) { this.toggleAttribute('disabled', !!on); }
  get hidden() { return this.hasAttribute('hidden'); } set hidden(on) { this.toggleAttribute('hidden', !!on); }
  get checked() { return this.isChecked ?? this.hasAttribute('checked'); } set checked(on) { this.isChecked = !!on; }
  get isField() { return ['INPUT', 'SELECT', 'TEXTAREA'].includes(this.tagName); }
  get options() { return this.querySelectorAll('option'); }
  get selectedOptions() { const o = this.options; return [this.picked && o.includes(this.picked) ? this.picked : o.find(x => x.hasAttribute('selected')) || o.find(x => !x.disabled)].filter(Boolean); }
  get defaultSelected() { return this.hasAttribute('selected'); } get defaultChecked() { return this.hasAttribute('checked'); }
  get defaultValue() { return this.tagName === 'TEXTAREA' ? this.textContent : this.getAttribute('value') ?? ''; }
  get value() {
    if (this.tagName === 'OPTION') return this.getAttribute('value') ?? this.textContent;
    if (this.tagName === 'SELECT') { const o = this.options; return (this.picked && o.includes(this.picked) ? this.picked : o.find(x => x.hasAttribute('selected')) || o.find(x => !x.disabled) || { value: '' }).value; }
    return this.typed ?? (this.tagName === 'TEXTAREA' ? this.textContent : this.getAttribute('value') ?? '');
  }
  set value(v) { if (this.tagName === 'SELECT') this.picked = this.options.find(o => o.value === String(v)) || { value: '' }; else { this.typed = String(v ?? ''); this.unreadable = false; } }
  /** Letters in a number box: the browser keeps them out of the value and says the input is bad. */
  get validity() { return { badInput: !!this.unreadable }; }
  get children() { return this.childNodes.filter(n => n instanceof El); }
  get firstElementChild() { return this.children[0] || null; } get lastElementChild() { return this.children.at(-1) || null; }
  sibling(by) { const all = this.parentElement?.children || []; return all[all.indexOf(this) + by] || null; }
  get nextElementSibling() { return this.sibling(1); } get previousElementSibling() { return this.parentElement?.children[0] === this ? null : this.sibling(-1); }
  get isConnected() { return this.page.body.contains(this); }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  set textContent(v) { this.fill([new Text(String(v))]); }
  get innerHTML() { return this.childNodes.map(n => n.outerHTML).join(''); }
  set innerHTML(html) { this.fill(read(String(html), this.page, this)); }
  get outerHTML() { const t = this.tagName.toLowerCase(), at = this.attributes.map(a => ` ${a.name}="${safe(a.value)}"`).join(''); return VOID.has(t) ? `<${t}${at}>` : `<${t}${at}>${this.innerHTML}</${t}>`; }
  set outerHTML(html) { const p = this.parentElement, i = p.childNodes.indexOf(this), put = read(String(html), this.page, p); p.childNodes.splice(i, 1, ...put); for (const n of put) n.parentElement = p; this.parentElement = null; }
  fill(nodes) { for (const n of this.childNodes) n.parentElement = null; this.childNodes = nodes; for (const n of nodes) n.parentElement = this; }
  remove() { const p = this.parentElement; if (p) { p.childNodes = p.childNodes.filter(n => n !== this); this.parentElement = null; } }
  place(at, nodes) { for (const n of nodes) { n.remove?.(); n.parentElement = this; } this.childNodes.splice(at, 0, ...nodes); }
  append(...nodes) { this.place(this.childNodes.length, nodes); } appendChild(n) { this.append(n); return n; }
  get parentNode() { return this.parentElement; }
  after(...nodes) { for (const n of nodes) n.remove?.(); this.parentElement.place(this.parentElement.childNodes.indexOf(this) + 1, nodes); }
  replaceWith(...nodes) { const p = this.parentElement, at = p.childNodes.indexOf(this); this.remove(); p.place(at, nodes); }
  /** What a <template> holds: its own children, which is all a page here asks of it. */
  get content() { return this.tagName === 'TEMPLATE' ? this : undefined; }
  before(...nodes) { for (const n of nodes) n.remove?.(); this.parentElement.place(this.parentElement.childNodes.indexOf(this), nodes); }
  contains(n) { for (let p = n; p; p = p.parentElement) if (p === this) return true; return false; }
  matches(selector) { return list(selector).some(s => fits(this, s, this)); }
  closest(selector) { for (let p = this; p; p = p.parentElement) if (p.matches(selector)) return p; return null; }
  querySelectorAll(selector) { const want = list(selector), out = []; const walk = el => { for (const c of el.children) { if (want.some(s => fits(c, s, this))) out.push(c); walk(c); } }; walk(this); return out; }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  addEventListener(type, f) { (this.heard[type] ||= []).push(f); } removeEventListener(type, f) { this.heard[type] = (this.heard[type] || []).filter(x => x !== f); }
  getBoundingClientRect() { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, ...this.page.places?.(this) }; }
  scrollIntoView(how) { this.page.broughtIntoView.push({ el: this, how }); }
  focus() { if (!this.disabled && this.isConnected) this.page.focused = this; } blur() { if (this.page.focused === this) this.page.focused = null; }
  select() {} setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  click() { if (!this.disabled) this.page.send('click', this); }
}

/** HTML to elements. A tag closed out of its turn, or left open, or a block inside a paragraph, is an error. */
function read(html, page, into) {
  const top = { childNodes: [], tagName: '' }, open = [top], add = n => { const at = open.at(-1); at.childNodes.push(n); n.parentElement = at === top ? null : at; };
  const near = at => JSON.stringify(html.slice(Math.max(0, at - 80), at + 60));
  const token = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|[^<]+|</g;
  for (let m; (m = token.exec(html));) {
    if (m[1]) { const last = open.pop(); if (last === top || last.tagName !== m[1].toUpperCase()) throw new Error(`</${m[1]}> closes <${last.tagName?.toLowerCase() || 'nothing'}>, near ${near(m.index)}`); continue; }
    if (!m[2]) { if (!m[0].startsWith('<!--')) add(new Text(plain(m[0]))); continue; }
    const tag = m[2].toLowerCase(), el = new El(tag, page);
    if (BLOCKS.has(tag) && (open.some(o => o.tagName === 'P') || into?.closest?.('p'))) throw new Error(`<${tag}> inside a paragraph, near ${near(m.index)}`);
    for (const a of m[3].matchAll(/([^\s=>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) if (!el.hasAttribute(a[1])) el.setAttribute(a[1], plain(a[2] ?? a[3] ?? a[4] ?? ''));
    add(el);
    if (!m[4] && !VOID.has(tag)) open.push(el);
  }
  if (open.length > 1) throw new Error(`<${open.at(-1).tagName.toLowerCase()}> is left open`);
  return top.childNodes;
}

/** Puts a page with this body in the place of the browser's (document, window, the two storages), and answers what a person does on it. */
export function smallPage(html = '') {
  const page = { focused: null, byKeys: false, broughtIntoView: [], places: null };
  const root = new El('html', page), body = page.body = new El('body', page);
  root.append(body);
  const heard = {};
  const storage = () => { const kept = new Map(); return { getItem: k => kept.get(String(k)) ?? null, setItem: (k, v) => { kept.set(String(k), String(v)); }, removeItem: k => { kept.delete(String(k)); }, clear: () => kept.clear(), key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; } }; };
  page.document = {
    body, documentElement: root, visibilityState: 'visible', cookie: '',
    get activeElement() { const at = page.focused; return at && at.isConnected && !at.disabled ? at : body; },
    addEventListener: (type, f) => { (heard[type] ||= []).push(f); }, removeEventListener: (type, f) => { heard[type] = (heard[type] || []).filter(x => x !== f); },
    createElement: tag => new El(tag, page), getElementById: id => root.querySelectorAll('[id]').find(el => el.id === id) || null,
    querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s)
  };
  /** An event as the page's listeners get it: on the element, on what it stands in, then on the document. */
  page.send = (type, target, more = {}) => {
    let stopped = false;
    const e = { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { stopped = true; }, ...more };
    for (let el = target; el && !stopped; el = el.parentElement) for (const f of el.heard?.[type] || []) f(e);
    if (!stopped) for (const f of heard[type] || []) f(e);
    return e;
  };
  Object.assign(globalThis, {
    document: page.document, localStorage: storage(), sessionStorage: storage(), CSS: { escape: s => String(s).replace(/["\\]/g, '\\$&') },
    window: { innerHeight: 900, innerWidth: 1200, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {}, location: { hash: '', search: '', pathname: '/', href: 'https://pragoptics.test/' } },
    requestAnimationFrame: f => setTimeout(f, 0)
  });
  body.innerHTML = html;
  const one = at => { const el = typeof at === 'string' ? page.document.querySelector(at) : at; if (!el) throw new Error(`${at} is not on the page`); return el; };
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
  return Object.assign(page, {
    settle, one, all: s => page.document.querySelectorAll(s),
    /** A press on what is drawn: it takes the keyboard, as in a browser, and does nothing on a control that is disabled. */
    async press(at) { const el = one(at); if (el.disabled) throw new Error(`${el.outerHTML.slice(0, 160)} is disabled`); el.focus(); el.click(); await settle(); return el; },
    /** What a person types, in place of what the box holds; `letters` in a number box leave it empty and unreadable. */
    type(at, text, { letters = false } = {}) { const el = one(at); if (el.disabled) throw new Error(`${el.id} is disabled`); el.focus(); el.value = letters ? '' : text; el.unreadable = letters; page.send('input', el); return el; },
    /** A pick from a drop-down, by its value. */
    async pick(at, value) { const el = one(at); if (el.disabled) throw new Error(`${el.id || el.outerHTML.slice(0, 80)} is disabled`); const o = el.options.find(x => x.value === value); if (!o || o.disabled) throw new Error(`${value} is not there to pick`); el.focus(); el.value = value; page.send('change', el); await settle(); return el; },
    async key(key, at = page.document.activeElement) { const e = page.send('keydown', at, { key }); await settle(); return e; },
    words: el => (el?.textContent || '').replace(/\s+/g, ' ').trim()
  });
}
