// /docs/codex/codex.js
//
// PragOptics Codex — document renderer + navigation.
//
// Rendering is now a full Markdown engine (markdown-it + GFM + raw HTML),
// matched to "VS Code Ctrl+Shift+V" quality:
//   - markdown-it            full CommonMark + GFM tables, html:true (raw HTML/<style>/<svg> pass through)
//   - markdown-it-anchor     heading ids so in-doc TOC/anchor links resolve
//   - highlight.js           fenced code-block syntax highlighting
//
// Each document is rendered inside an ISOLATED <iframe> (like VS Code's webview),
// so a doc that ships its own <style>/<svg>/banners renders faithfully without its
// CSS leaking into the codex chrome. The frame auto-sizes to its content.
//
// Deps are vendored under ./vendor/ and loaded by index.html as UMD globals, so
// the codex has no external CDN dependency.

const markdownit = window.markdownit;
const anchor = window.markdownItAnchor;
const hljs = window.hljs;
const VENDOR = new URL("./vendor/", import.meta.url).href;

/* =========================
   Markdown engine
   ========================= */

// GitHub-style heading slugs so authored links like [X](#how-it-works) land.
function slugify(s) {
  return String(s)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

const md = markdownit({
  html: true,        // pass raw HTML / <style> / <svg> through (docs are first-party)
  linkify: true,
  typographer: true,
  breaks: false,
  highlight(str, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return '<pre class="hljs"><code>' +
          hljs.highlight(str, { language: lang, ignoreIllegals: true }).value +
          "</code></pre>";
      } catch (_) {}
    }
    return '<pre class="hljs"><code>' + md.utils.escapeHtml(str) + "</code></pre>";
  }
}).use(anchor, { slugify, tabIndex: false, permalink: false });

/* A TABLE SCROLLS SIDEWAYS IN ITS OWN FRAME (2026-12-22, Cameron: every table of the site is a scrollable table, never
   one squeezed into its page). A Markdown table is written inside a frame; BASE_CSS below gives the table the width its
   columns need and lets the frame scroll. A table a document writes as raw HTML carries the frame itself. */
md.renderer.rules.table_open = () => '<div class="table-scroll"><table>\n';
md.renderer.rules.table_close = () => '</table></div>\n';

/* Default dark "markdown preview" stylesheet for documents that bring no theme of
   their own (the legal/info docs). A document's own <style> overrides these inside
   its isolated frame, so richly-styled docs (e.g. the OmniBus brochure) render as
   authored. */
const BASE_CSS = `
:root{--bg:#0a0f16;--ink:#e6edf3;--mut:#9fb0c3;--line:#222c39;--cyan:#1fe0ff;--purple:#bf7dff;
  --code:#0f1620;--th-bg:#121a25;--zebra:rgba(255,255,255,.02);--quote-bg:rgba(191,125,255,.07);
  --pre-bg:#0f1620;--pre-line:#222c39;--pre-ink:#e6edf3;}
/* Light theme: the site's inverse palette (accents swap roles). Code blocks stay dark in both. */
html[data-theme="light"]{--bg:#ffffff;--ink:#1b1638;--mut:#4a4470;--line:#e2dcf2;--cyan:#6d28d9;--purple:#0e9c8b;
  --code:#ede8f7;--th-bg:#efe9f8;--zebra:rgba(30,20,64,.03);--quote-bg:rgba(109,40,217,.07);}
*{box-sizing:border-box;}
html,body{margin:0;background:var(--bg);}
body{color:var(--ink);font:16px/1.65 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  max-width:920px;margin:0 auto;padding:26px 30px 60px;-webkit-font-smoothing:antialiased;
  -webkit-print-color-adjust:exact;print-color-adjust:exact;}
a{color:var(--cyan);text-decoration:none;} a:hover{text-decoration:underline;}
h1,h2,h3,h4,h5,h6{font-weight:700;line-height:1.25;margin:1.4em 0 .5em;}
h1{font-size:2em;border-bottom:1px solid var(--line);padding-bottom:.3em;}
h2{font-size:1.5em;border-bottom:1px solid var(--line);padding-bottom:.3em;}
h3{font-size:1.25em;} h4{font-size:1.05em;}
p{margin:.7em 0;}
ul,ol{padding-left:1.6em;} li{margin:.25em 0;}
dl{margin:1em 0;} dt{font-weight:700;color:var(--cyan);margin-top:.85em;} dd{margin:.2em 0 0;color:var(--mut);}
blockquote{margin:1em 0;padding:.4em 1em;border-left:4px solid var(--purple);
  background:var(--quote-bg);color:var(--mut);border-radius:0 8px 8px 0;}
code{background:var(--code);padding:.15em .4em;border-radius:6px;font-size:.9em;
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;}
pre{background:var(--pre-bg);border:1px solid var(--pre-line);color:var(--pre-ink);border-radius:10px;padding:14px 16px;overflow:auto;}
pre code{background:none;padding:0;font-size:.86em;}
table{border-collapse:collapse;width:100%;margin:1em 0;}
.markdown-body table{table-layout:auto;}
.table-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:1em 0;}
.table-scroll>table{width:max-content;min-width:100%;margin:0;}
.table-scroll th{white-space:nowrap;}
.table-scroll td{max-width:60rem;}
@media print{ .table-scroll{overflow:visible;} .table-scroll>table{width:100%;min-width:0;} .table-scroll td{max-width:none;} }
th,td{border:1px solid var(--line);padding:7px 12px;text-align:left;}
th{background:var(--th-bg);font-weight:700;}
tbody tr:nth-child(2n) td{background:var(--zebra);}
img{max-width:100%;height:auto;}
hr{border:0;border-top:1px solid var(--line);margin:1.8em 0;}
`;

/* In-frame script: report height to the parent so the iframe auto-sizes; open
   external links in a new tab; smooth-scroll in-document anchor links. */
const FRAME_JS = `<script>
(function(){
  function report(){ var h=Math.max(document.documentElement.scrollHeight, document.body.scrollHeight); parent.postMessage({__codexHeight:h},"*"); }
  document.querySelectorAll('a[href^="http"],a[href^="mailto"],a[href^="tel"]').forEach(function(a){
    // An absolute link back into the Codex is not an external link - leave it
    // untargeted so the click handler below can open it in place.
    if((a.getAttribute("href")||"").indexOf("/docs/#doc=") !== -1) return;
    a.target="_blank"; a.rel="noopener noreferrer";
  });
  document.addEventListener("click", function(e){
    var a = e.target.closest && e.target.closest('a[href]');
    if(!a) return;
    var href = a.getAttribute("href");
    if(href.charAt(0)==="#"){
      var id = decodeURIComponent(href.slice(1));
      var t = id && document.getElementById(id);
      if(t){ e.preventDefault(); t.scrollIntoView({behavior:"smooth",block:"start"}); }
      return;
    }
    if(href.indexOf("/hart")===0){ e.preventDefault(); parent.postMessage({__codexHartNav:href},"*"); return; }
    // A link to another Codex doc, written either as /docs/#doc=NAME or with a
    // full origin in front of it. Hand the parent the doc name so it swaps the
    // view in place instead of opening a second copy of the Codex in a new tab.
    var dm = href.indexOf("#doc=");
    if(dm !== -1 && href.indexOf("/docs/") !== -1){
      e.preventDefault();
      parent.postMessage({__codexDocNav: href.slice(dm + 5)},"*");
      return;
    }
    // A bare relative .md link. Without this it matches no rule, the browser
    // default runs, and the frame navigates to unstyled raw markdown.
    var bare = href.split("#")[0].split("?")[0];
    if(bare.length > 3 && bare.slice(-3) === ".md" && href.indexOf("://") === -1 && href.charAt(0) !== "/"){
      e.preventDefault();
      parent.postMessage({__codexDocNav: a.href},"*");
      return;
    }
    if(href.charAt(0)==="/"){ e.preventDefault(); window.open(href,"_blank","noopener"); return; }
  });
  window.addEventListener("load", report);
  window.addEventListener("resize", report);
  document.querySelectorAll("img").forEach(function(im){ im.addEventListener("load", report); im.addEventListener("error", report); });
  setTimeout(report,60); setTimeout(report,400); setTimeout(report,1400);
})();
</script>`;

function docDirOf(p) {
  try { return p.slice(0, p.lastIndexOf("/") + 1); } catch (_) { return ""; }
}

function isLight() {
  return document.documentElement.getAttribute("data-theme") === "light";
}

function frameSrcdoc(bodyHtml, baseHref) {
  return '<!doctype html><html' + (isLight() ? ' data-theme="light"' : '') + '><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    (baseHref ? '<base href="' + baseHref + '">' : "") +
    '<link rel="stylesheet" href="' + VENDOR + 'github-dark.min.css">' +
    "<style>" + BASE_CSS + "</style></head>" +
    '<body class="markdown-body">' + bodyHtml + FRAME_JS + "</body></html>";
}

let _frame = null;

/* The frame is a same-origin srcdoc document, so its root can be re-stamped in
   place when the theme changes: from this shell (pragoptics:themechange) or from
   the main site in another tab (the storage event on the shared theme key). */
function syncFrameTheme() {
  try {
    const el = _frame && _frame.contentDocument && _frame.contentDocument.documentElement;
    if (!el) return;
    if (isLight()) el.setAttribute("data-theme", "light");
    else el.removeAttribute("data-theme");
  } catch (_) { /* frame not ready */ }
}
window.addEventListener("pragoptics:themechange", syncFrameTheme);
window.addEventListener("storage", (ev) => {
  if (!ev || ev.key !== "pragoptics_theme") return;
  const root = document.documentElement;
  if (ev.newValue === "light") root.setAttribute("data-theme", "light");
  else root.removeAttribute("data-theme");
  syncFrameTheme();
});

window.addEventListener("message", (ev) => {
  const d = ev && ev.data;
  if (d && d.__codexHeight && _frame) _frame.style.height = (d.__codexHeight + 8) + "px";
  if (d && d.__codexHartNav) hartNavigate(d.__codexHartNav);
  if (d && d.__codexDocNav) docNavigate(d.__codexDocNav);
});

/* In-codex doc navigation: a link from one doc to another resolves against the
   docs root and opens in place, so the tree, scroll position and history survive.
   Accepts a bare name ("omni-LICENSE.md"), a rooted path, or a full URL. */
function docNavigate(target) {
  let url;
  try { url = new URL(decodeURIComponent(String(target)), DOCS_ROOT).href; }
  catch (_) { return; }
  let name = basename(url);
  const node = document.querySelector('.codex-node[data-file-path="' + ((window.CSS && CSS.escape) ? CSS.escape(url) : url) + '"]');
  if (node) { const lbl = node.querySelector("span:last-child"); if (lbl) name = lbl.textContent.trim(); }
  openDoc(name, url);
  window.scrollTo(0, 0);
}

/* In-codex HART navigation: a /hart/<slug>/ link inside a doc opens the matching
   codex doc instead of jumping to the static page, so the view stays consistent. */
function hartNavigate(href) {
  const slug = String(href).replace(/^\/hart\/?/, "").replace(/[/#?].*$/, "").replace(/\/+$/, "");
  const file = slug ? ("hart/" + slug + ".md") : "hart/hart-resources.md";
  const url = new URL(file, DOCS_ROOT).href;
  let name = basename(url);
  const node = document.querySelector('.codex-node[data-file-path="' + ((window.CSS && CSS.escape) ? CSS.escape(url) : url) + '"]');
  if (node) { const lbl = node.querySelector("span:last-child"); if (lbl) name = lbl.textContent.trim(); }
  openDoc(name, url);
  window.scrollTo(0, 0);
}

/* =========================
   DOM refs
   ========================= */

const $tree = document.getElementById("codexTree");
const $title = document.getElementById("codexTitle");
const $path = document.getElementById("codexPath");
const $raw = document.getElementById("codexOpenRaw");
const $content = document.getElementById("codexContent");
const $loading = document.getElementById("codexLoading");
const $nav = document.querySelector(".codex-nav");
const $navToggle = document.getElementById("codexNavToggle");

if ($navToggle && $nav) {
  $navToggle.addEventListener("click", () => $nav.classList.toggle("is-open"));
}

/* =========================
   State helpers
   ========================= */

function setLoading(on) {
  if (!$loading) return;
  $loading.style.display = on ? "block" : "none";
}

/* Accepts either the short form a hand-written doc link uses
   (#doc=omni-LICENSE.md) or a full URL, and always returns the absolute URL the
   tree stores in data-file-path - so the fetch, the active-node highlight and
   the path header all agree. */
function hashDocPath() {
  const m = location.hash.match(/doc=([^&]+)/);
  if (!m) return null;
  const raw = decodeURIComponent(m[1]);
  try { return new URL(raw, DOCS_ROOT).href; } catch (_) { return raw; }
}

/* Writes the short form relative to the docs root, so a copied Codex link is
   portable instead of carrying whichever host it was copied from. */
function setHashDocPath(p) {
  let short = String(p);
  if (short.indexOf(DOCS_ROOT) === 0) short = short.slice(DOCS_ROOT.length);
  const next = `#doc=${encodeURIComponent(short)}`;
  if (location.hash !== next) history.replaceState(null, "", next);
}

function basename(p) {
  try {
    const clean = String(p).split("?")[0].split("#")[0];
    const parts = clean.split("/");
    return parts[parts.length - 1] || clean;
  } catch {
    return String(p);
  }
}

/* =========================
   Manifest + tree building
   ========================= */

// Resolve the manifest + doc paths relative to wherever this docs page is served,
// so the codex works on prod (/docs/) and on a local preview alike.
const DOCS_ROOT = new URL(".", document.baseURI).href;

async function loadManifest() {
  const url = new URL("codex.manifest.json", DOCS_ROOT).href;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load " + url);
  return res.json();
}

function clearActive() {
  document.querySelectorAll(".codex-node.is-active").forEach(n => n.classList.remove("is-active"));
}

function markActiveByPath(p) {
  const sel = `.codex-node[data-file-path="${CSS.escape(p)}"]`;
  const el = document.querySelector(sel);
  if (el) el.classList.add("is-active");
}

function createNode({ icon, text, isActive = false }) {
  const node = document.createElement("div");
  node.className = "codex-node" + (isActive ? " is-active" : "");
  node.setAttribute("role", "treeitem");

  const ico = document.createElement("span");
  ico.className = "icon";
  ico.textContent = icon;

  const label = document.createElement("span");
  label.textContent = text;

  node.appendChild(ico);
  node.appendChild(label);
  return node;
}

function buildTree(items, rootEl, rootPath) {
  if (!rootEl) return;

  (items || []).forEach(item => {
    if (item.type === "folder") {
      const folderNode = createNode({ icon: "➖", text: item.name });
      folderNode.setAttribute("aria-expanded", "true");

      const children = document.createElement("div");
      children.className = "codex-children";
      children.setAttribute("role", "group");

      folderNode.addEventListener("click", () => {
        const expanded = folderNode.getAttribute("aria-expanded") === "true";
        folderNode.setAttribute("aria-expanded", String(!expanded));
        folderNode.querySelector(".icon").textContent = expanded ? "➕" : "➖";
        children.style.display = expanded ? "none" : "block";
      });

      rootEl.appendChild(folderNode);
      rootEl.appendChild(children);
      buildTree(item.items || [], children, rootPath);
      return;
    }

    if (item.type === "file") {
      const filePath = rootPath + item.path;
      const fileNode = createNode({ icon: "🗎", text: item.name });
      fileNode.dataset.filePath = filePath;

      fileNode.addEventListener("click", async (e) => {
        e.stopPropagation();
        await openDoc(item.name, filePath);
        if ($nav && $nav.classList.contains("is-open")) $nav.classList.remove("is-open");
      });

      rootEl.appendChild(fileNode);
    }
  });
}

/* =========================
   Doc loading (markdown-it → isolated iframe)
   ========================= */

async function openDoc(name, filePath) {
  clearActive();
  markActiveByPath(filePath);

  if ($title) $title.textContent = name || "Document";
  if ($path) $path.textContent = filePath;
  if ($raw) { $raw.href = filePath; $raw.style.display = ""; }

  setHashDocPath(filePath);
  setLoading(true);
  if ($content) { $content.innerHTML = ""; $content.style.padding = "0"; }

  try {
    const res = await fetch(filePath, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to fetch doc");
    const text = await res.text();
    const html = md.render(text);

    const frame = document.createElement("iframe");
    frame.className = "codex-frame";
    frame.setAttribute("title", name || "Document");
    _frame = frame;
    if ($content) $content.appendChild(frame);
    frame.srcdoc = frameSrcdoc(html, docDirOf(filePath));
  } catch {
    if ($content) $content.innerHTML = '<p style="padding:18px 22px;color:var(--muted)">Unable to load document.</p>';
  } finally {
    setLoading(false);
  }
}

function findFirstFile(manifest, root) {
  function walk(items) {
    for (const it of items || []) {
      if (it.type === "file") return { name: it.name, path: root + it.path };
      if (it.type === "folder") {
        const found = walk(it.items);
        if (found) return found;
      }
    }
    return null;
  }
  return walk(manifest.items);
}

/* =========================
   Library index (landing)
   ========================= */

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function fileCardHtml(f, root) {
  const path = root + f.path;
  return `<button class="codex-card" type="button" data-doc-path="${escapeHtml(path)}" data-doc-name="${escapeHtml(f.name)}">
    <span class="codex-card-ico" aria-hidden="true">🗎</span>
    <span class="codex-card-body">
      <span class="codex-card-name">${escapeHtml(f.name)}</span>
      <span class="codex-card-path">${escapeHtml(f.path)}</span>
    </span>
    <span class="codex-card-go" aria-hidden="true">→</span>
  </button>`;
}

/* The landing view: a browsable overview of the whole library, shown when no
   document is selected (instead of auto-opening the first doc). */
function renderIndex(manifest, root) {
  clearActive();
  _frame = null;

  if ($title) $title.textContent = manifest.title || "PragOptics Codex";
  if ($path) $path.textContent = "Library — all documents";
  if ($raw) $raw.style.display = "none";

  // Clear any #doc= hash so the landing is the canonical URL.
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);

  const groups = [];
  const loose = [];
  (manifest.items || []).forEach(it => {
    if (it.type === "folder") groups.push(it);
    else if (it.type === "file") loose.push(it);
  });
  if (loose.length) groups.unshift({ name: "Documents", items: loose });

  const sections = groups.map(g => {
    const files = (g.items || []).filter(i => i.type === "file");
    const cards = files.map(f => fileCardHtml(f, root)).join("");
    return `<section class="codex-idx-group">
      <div class="codex-idx-h"><h2>${escapeHtml(g.name)}</h2><span class="codex-idx-count">${files.length}</span></div>
      <div class="codex-idx-grid">${cards}</div>
    </section>`;
  }).join("");

  const hero = `<div class="codex-idx-hero">
    <span class="codex-idx-kicker">Documentation Library</span>
    <h1 class="codex-idx-title">PragOptics Codex</h1>
    <p class="codex-idx-lede">Every product brief, HART reference, and platform doc in one place. Pick a document to read it here, or use the tree on the left.</p>
  </div>`;

  if ($content) {
    $content.style.padding = "";
    $content.innerHTML = hero + sections;
    $content.querySelectorAll(".codex-card").forEach(btn => {
      btn.addEventListener("click", () => {
        openDoc(btn.dataset.docName, btn.dataset.docPath);
        window.scrollTo(0, 0);
      });
    });
  }
  setLoading(false);
}

/* =========================
   Boot
   ========================= */

const $home = document.getElementById("codexHome");

(async function boot() {
  if (!$tree || !$content) return;

  const manifest = await loadManifest();
  const rootPath = DOCS_ROOT;

  buildTree(manifest.items || [], $tree, rootPath);

  if ($home) {
    $home.addEventListener("click", (e) => {
      e.preventDefault();
      renderIndex(manifest, rootPath);
      window.scrollTo(0, 0);
      if ($nav && $nav.classList.contains("is-open")) $nav.classList.remove("is-open");
    });
  }

  // Support browser back/forward and manual hash edits.
  window.addEventListener("hashchange", () => {
    const p = hashDocPath();
    if (p) openDoc(basename(p), p);
    else renderIndex(manifest, rootPath);
  });

  const initial = hashDocPath();
  if (initial) {
    await openDoc(basename(initial), initial);
    return;
  }

  // No document selected → show the library landing so the reader can traverse
  // the whole codex instead of dropping into the first file.
  renderIndex(manifest, rootPath);
})();
