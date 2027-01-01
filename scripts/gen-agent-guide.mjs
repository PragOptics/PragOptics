// THE GUIDE FOR AI ASSISTANTS TO PRAGOPTICS.COM (2026-12-11, Cameron: an AI browser "can not make mistakes on what tools
// of the platform do what"). /agent/ (agent/index.html, the same text as agent/guide.md) tells an assistant helping a person
// where every section, card and control of the site is, what each press does, who may use it, and which presses are the
// person's alone. Everything about the controls is read from the site's code at generation time (scripts/controls-scan.mjs);
// the areas below say where each template file sits and who sees it. tests/agent-guide.test.mjs fails when the page and the
// code disagree, when a file that draws controls has no area, or when a control has no accessible name.
// Generate: node scripts/gen-agent-guide.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanSite, kindOf, KIND_WORDS } from './controls-scan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const ANYONE = 'Anyone, signed in or not';
const SIGNED_IN = 'A signed-in person; the server checks their role on every press';
const STAFF = 'Platform staff only';
/** Where each template file sits on the site, who sees it, and the explanation page for it (docs/explain/<key>.md). */
export const AREAS = [
  { title: 'The public site: header, landing, footer and legal pages', who: ANYONE, files: ['views/header.view.html', 'views/landing.view.html', 'views/footer.view.html', 'views/legal.view.html', 'src/components/footer.js', 'src/components/legalViewer.js', 'src/components/cookieNotice.js', 'src/components/videoOverlay.js', 'src/components/modelViewer.js', 'src/components/statusModal.js', 'src/components/responseViewer.js', 'src/components/explainer.js', 'src/components/contactForm.js'] },
  { title: 'Sign-up, plans and payment method (the wizard)', who: ANYONE, explain: 'plans', files: ['views/wizard.view.html', 'src/components/pricingCards.js', 'src/components/tierCards.js'] },
  { title: 'Sign-in and two-step verification', who: 'The person signing in', explain: 'security', files: ['src/auth/twoFactorFlow.js'] },
  { title: 'The API Console', who: ANYONE, files: ['views/console.view.html'] },
  { title: 'The hardware and software shop, cart and checkout', who: ANYONE, explain: 'orders', files: ['src/shop/featured.js', 'src/shop/gallery.js', 'src/shop/software.js', 'src/shop/product-modal.js', 'src/shop/cart-drawer.js', 'src/shop/checkout.js'] },
  { title: 'Warranty registration, redemption and transfer', who: 'Anyone; registering needs no account', explain: 'warranty', files: ['views/warranty.view.html', 'src/warranty/warranty.js', 'src/warranty/redeem.js', 'src/warranty/transfer.js'] },
  { title: 'The Builds board (modules others publish)', who: ANYONE + '; publishing needs an account allowed to publish', explain: 'my-builds', files: ['src/builds/builds.js'] },
  { title: 'Joining a team from an invitation', who: 'The person the invitation names', explain: 'team', files: ['src/team/join.js'] },
  { title: 'Quark, the assistant inside the account panel', who: SIGNED_IN, files: ['src/assistant/quark.js'] },
  { title: 'The account panel: Profile, Billing, Shop purchases, Registered hardware, and the staff desks drawn in the same file', who: SIGNED_IN + '; the staff desks are platform staff only', explain: 'billing', files: ['src/account/account.js', 'src/account/agreementNotice.js', 'src/account/customerEmails.js', 'src/account/routingList.js', 'src/account/billingDetails.js', 'src/account/buildsDesk.js', 'src/account/sessionPrivacy.js', 'src/account/report.js', 'src/account/cards.js', 'src/account/cardLayout.js', 'src/account/recordList.js'] },
  { title: 'Home (everything the environment holds, with the way in)', who: SIGNED_IN, explain: 'home', files: ['src/account/home.js'] },
  { title: 'Approvals (decisions waiting on the team)', who: 'The team in view; never an agent', files: ['src/account/approvals.js'] },
  { title: 'Environment and its cards (store, payments, data, sites, domains, files, connections, keys, variables, bandwidth, shipping, SharePoint)', who: 'Members of the team in view; some changes are the owner\'s or an admin\'s', explain: 'environment', files: ['src/account/environment.js', 'src/account/storeCard.js', 'src/account/storeSetup.js', 'src/account/googleWalk.js', 'src/account/paymentsCard.js', 'src/account/dataRows.js', 'src/account/rowsIn.js', 'src/account/importCard.js', 'src/account/envArrivalsBlock.js', 'src/account/variablesCard.js', 'src/account/documentsCard.js', 'src/account/dataVisuals.js', 'src/account/customerLists.js', 'src/account/bandwidth.js', 'src/account/bandwidthForecast.js', 'src/account/setup.js', 'src/account/shopifySupplier.js', 'src/account/supplierOrderModal.js', 'src/account/supplierOrders.js', 'src/account/shippingLabels.js', 'src/account/shippingTracking.js', 'src/account/shippingMap.js', 'src/account/sharePointCard.js', 'src/account/dnsRecordsView.js'] },
  { title: 'Domains, the platform owner\'s page (every environment\'s domains, and the platform\'s own names: their registration, their records, their nameservers)', who: 'The platform owner only', explain: 'domains', files: ['src/account/domainsDesk.js'] },
  { title: 'AI (the environment\'s assistants and AI agents)', who: 'Members of the team in view', explain: 'ai', files: ['src/account/aiAgentsCard.js', 'src/account/aiLists.js'] },
  { title: 'Team (members, roles and invitations)', who: 'The team\'s members; the owner and admins manage it', explain: 'team', files: ['src/account/team.js'] },
  { title: 'Licensing and mail (Microsoft 365 licenses and mailboxes)', who: 'Members and above; viewers never see it', explain: 'licensing', files: ['src/account/licensing.js', 'src/account/licensingMove.js', 'src/account/licensingExchange.js', 'src/account/licensingRequests.js', 'src/account/licensingCatalog.js', 'src/account/licensingOrders.js', 'src/account/licensingShared.js', 'src/account/licensingTenant.js', 'src/account/licensingWizard.js', 'src/account/mailCard.js', 'src/account/notifyWords.js'] },
  { title: 'Live Agents (bringing a real person in, and the agents\' desk)', who: 'The account asking for help; the desk is for platform staff and rostered Live Agents', explain: 'live-agents', files: ['src/account/liveAgents.js', 'src/account/agentCases.js'] },
  { title: 'Staff desks (what the platform costs and brings, orders, shipping, conduct, interest, needs attention, platform lists, arrivals, review access)', who: STAFF, explain: 'needs-attention', files: ['src/account/overviewDesk.js', 'src/account/costDesk.js', 'src/account/azureCostCard.js', 'src/account/adminOrders.js', 'src/account/ordersRemove.js', 'src/account/adminShipping.js', 'src/account/amazonMail.js', 'src/account/conductDesk.js', 'src/account/interestDesk.js', 'src/account/needsAttentionDesk.js', 'src/account/platformLists.js', 'src/account/arrivalsBlock.js', 'src/account/reviewAccessControls.js'] }
];

const PERSON_ONLY = new Set(['money', 'remove', 'signin', 'decide']);
const KIND_LABEL = { look: 'Look', change: 'Change', money: 'Money', remove: 'Remove', signin: 'Sign-in', decide: 'Decide' };

function sectionsFromCode() {
  const src = readFileSync(join(ROOT, 'src/account/account.js'), 'utf8');
  const list = name => { const a = src.indexOf('const ' + name + ' = ['); const b = src.indexOf('];', a); return [...src.slice(a, b).matchAll(/\{ id: '([a-z]+)',\s*label: '([^']+)' \}/g)].map(m => ({ id: m[1], label: m[2] })); };
  return { customer: list('ACCOUNT_SECTIONS'), staff: list('INTERNAL_SECTIONS') };
}

const SECTION_WHO = { approvals: 'the team in view, never an agent', licensing: 'members and above; viewers never see it', liveagents: 'the account asking for help', team: 'the team\'s members', environment: 'members of the team in view', ai: 'members of the team in view' };

/** Everything the page says, read from the code: { sections, areas: [{ ...area, rows, looks, count }], total, unmapped }. */
export function guideFacts(root = ROOT) {
  const site = scanSite(root);
  const byFile = new Map(site.map(f => [f.file, f.controls]));
  const mapped = new Set(AREAS.flatMap(a => a.files));
  const unmapped = site.map(f => f.file).filter(f => !mapped.has(f));
  const areas = AREAS.map(a => {
    const rows = [], looks = new Set(); let count = 0;
    for (const file of a.files) for (const c of byFile.get(file) || []) {
      count++;
      const kind = kindOf(c);
      if (kind === 'look') { if (c.name && !c.name.startsWith('(')) looks.add(c.name); continue; }
      const key = kind + '|' + c.name;
      if (!rows.some(r => r.key === key)) rows.push({ key, kind, name: c.name, file, line: c.line });
    }
    return { ...a, rows, looks: [...looks].sort((x, y) => x.localeCompare(y)), count };
  });
  return { sections: sectionsFromCode(), areas, total: site.reduce((n, f) => n + f.controls.length, 0), files: site.length, unmapped, unnamed: site.flatMap(f => f.controls.filter(c => !c.named).map(c => f.file + ':' + c.line)) };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mdCell = s => String(s).replace(/\|/g, '\\|');

export function guideMarkdown(f) {
  const L = [];
  L.push('# The guide for AI assistants to pragoptics.com', '');
  L.push('This guide is for an AI assistant, or a browser assistant, helping a person use pragoptics.com and its account panel. It is generated from the site\'s own code, so the names below are the names on the screen; when the code changes, the site\'s tests fail until this guide is generated again. It lists ' + f.total + ' controls in ' + f.files + ' template files.', '');
  L.push('## What an assistant never does on its own', '');
  L.push('Four kinds of press belong to the person. An assistant reads out what the press will do, and the person presses it:', '');
  L.push('- **Money:** anything that pays, subscribes, buys, refunds, renews or changes what is billed.');
  L.push('- **Remove:** anything that deletes, removes, ends, revokes, suspends, closes or transfers.');
  L.push('- **Sign-in:** signing in or out, passwords, passkeys, two-step codes, recovery codes and keys. An assistant never types a password, a code, a card number or a key.');
  L.push('- **Decide:** approving, rejecting or accepting someone else\'s request, an invitation, or terms.', '');
  L.push('An assistant may read pages, open sections and cards, fill in a form for the person to check, and explain what a control does. Publishing a site, sending mail and inviting someone reach other people: an assistant presses those only when the person asked for that exact thing. The server checks the person\'s role on every press, whatever the page shows.', '');
  L.push('## The kinds of press', '', '| Kind | What the press does | Who presses it |', '|---|---|---|');
  for (const k of ['look', 'change', 'money', 'remove', 'signin', 'decide']) L.push('| ' + KIND_LABEL[k] + ' | ' + KIND_WORDS[k] + ' | ' + (PERSON_ONLY.has(k) ? 'The person' : k === 'look' ? 'The assistant may' : 'The assistant, only when the person asked for that change') + ' |');
  L.push('', '## Where things are', '');
  L.push('The account panel opens from the account button in the site\'s header once the person is signed in. Its sections, as the code lists them:', '');
  L.push('| Section | Who sees it |', '|---|---|');
  for (const s of f.sections.customer) L.push('| ' + s.label + ' | ' + (SECTION_WHO[s.id] ? SECTION_WHO[s.id][0].toUpperCase() + SECTION_WHO[s.id].slice(1) : 'The signed-in person') + ' |');
  L.push('', 'Platform staff also see these internal sections: ' + f.sections.staff.map(s => s.label).join(', ') + '. A rostered Live Agent sees the Live Agent desk; an agent working inside a customer\'s environment sees that customer\'s Environment, Team and Licensing through the agent portal, with an Exit back to their own account.', '');
  L.push('## Every control, by area', '');
  for (const a of f.areas) {
    L.push('### ' + a.title, '');
    L.push('Who: ' + a.who + '.' + (a.explain ? ' How it works: [docs/explain/' + a.explain + '.md](https://pragoptics.com/docs/explain/' + a.explain + '.md).' : ''), '');
    if (a.rows.length) {
      L.push('| Control | Kind | What the press does |', '|---|---|---|');
      for (const r of a.rows) L.push('| ' + mdCell(r.name) + ' | ' + KIND_LABEL[r.kind] + ' | ' + KIND_WORDS[r.kind] + ' |');
      L.push('');
    }
    if (a.looks.length) L.push('Controls that only show or open something: ' + a.looks.map(mdCell).join('; ') + '.', '');
  }
  L.push('## About this guide', '', 'Generated from the site\'s code by scripts/gen-agent-guide.mjs and pinned by tests/agent-guide.test.mjs. The Studio has its own guide at https://studio.pragoptics.com/agent/index.html. What PragOptics is: https://pragoptics.com/what-is-pragoptics/.', '');
  return L.join('\n');
}

export function guideHtml(f) {
  const md = guideMarkdown(f);
  // the page is the same text as the Markdown, drawn on the site's indexed-page structure
  const body = [];
  let table = null, list = null;
  const inline = s => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>').replace(/(https:\/\/[a-z0-9.\/_-]+[a-z0-9\/])/g, (m, u, i, s2) => (s2[i - 1] === '"' || s2[i - 1] === '>' ? m : '<a href="' + u + '">' + u + '</a>'));
  const flush = () => { if (table) { body.push(table.join('\n') + '\n</tbody></table></div>'); table = null; } if (list) { body.push(list.join('\n') + '\n</ul>'); list = null; } };
  for (const line of md.split('\n')) {
    if (/^\|---/.test(line)) continue;
    if (line.startsWith('| ')) {
      const cells = line.slice(2, -2).split(/ \| (?![^|]*\\)/).map(c => c.replace(/\\\|/g, '|'));
      if (!table) { table = ['<div class="table-scroll"><table><thead><tr>' + cells.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>']; continue; }
      table.push('<tr>' + cells.map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>'); continue;
    }
    if (line.startsWith('- ')) { if (!list) { flush(); list = ['<ul>']; } list.push('<li>' + inline(line.slice(2)) + '</li>'); continue; }
    flush();
    if (line.startsWith('### ')) body.push('<h3>' + inline(line.slice(4)) + '</h3>');
    else if (line.startsWith('## ')) body.push('<h2>' + inline(line.slice(3)) + '</h2>');
    else if (line.startsWith('# ')) body.push('<h1>' + inline(line.slice(2)) + '</h1>');
    else if (line.trim()) body.push('<p>' + inline(line) + '</p>');
  }
  flush();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>The Guide for AI Assistants to pragoptics.com | PragOptics</title>
<meta name="description" content="For an AI assistant helping a person use pragoptics.com: every section and control of the site and account panel, generated from its code, what each press does, and which presses are the person's alone.">
<link rel="canonical" href="https://pragoptics.com/agent/">
<link rel="alternate" type="text/markdown" href="https://pragoptics.com/agent/guide.md" title="This guide as Markdown">
<meta name="color-scheme" content="dark light">
<script src="/src/runtime/themeBoot.js"></script>
<meta name="robots" content="index, follow, max-snippet:-1">
<link rel="icon" type="image/png" href="https://pragoptics.com/images/favicon.png">
<link rel="stylesheet" href="/hart/hart.css">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"TechArticle","headline":"The guide for AI assistants to pragoptics.com","description":"Every section and control of pragoptics.com and its account panel, generated from the site's code, with what each press does and which presses are the person's alone.","url":"https://pragoptics.com/agent/","publisher":{"@type":"Organization","name":"Bridges Industrial LLC","url":"https://pragoptics.com/"},"about":{"@id":"https://pragoptics.com/#platform"}}</script>
</head>
<body>
<header class="site-header">
  <a class="brand" href="/"><img src="https://pragoptics.com/images/logo.png" alt="PragOptics logo" width="30" height="30"><span>PragOptics</span></a>
  <nav><a href="/">Home</a><a href="/what-is-pragoptics/">What is PragOptics</a><a href="/agent/" aria-current="page">For AI assistants</a></nav>
</header>
<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> / <span>For AI assistants</span></nav>
<main class="container">
<article class="prose">
${body.join('\n')}
</article>
</main>
<footer class="site-footer">
  <div>&copy; Bridges Industrial LLC. PragOptics&trade;</div>
  <div><a href="/">Home</a> &middot; <a href="/what-is-pragoptics/">What is PragOptics</a> &middot; <a href="/post-quantum/">Post-quantum TLS</a> &middot; <a href="/docs/">Docs</a></div>
</footer>
</body>
</html>
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const f = guideFacts();
  if (f.unmapped.length) { console.error('Files that draw controls but have no area in AREAS:\n  ' + f.unmapped.join('\n  ')); process.exit(1); }
  mkdirSync(join(ROOT, 'agent'), { recursive: true });
  writeFileSync(join(ROOT, 'agent/guide.md'), guideMarkdown(f));
  writeFileSync(join(ROOT, 'agent/index.html'), guideHtml(f));
  console.log('agent guide written: ' + f.total + ' controls in ' + f.files + ' files, ' + f.areas.reduce((n, a) => n + a.rows.length, 0) + ' rows');
}
