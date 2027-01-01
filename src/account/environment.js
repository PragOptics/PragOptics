// src/account/environment.js
//
// The Environment section of the account panel (round 3a-4): the team's
// storage, its files and its API keys. Three cards on one page, all drawn
// from the tenant spine and the environment routes:
//
//   GET  v1/tenant                     phase, name, limits, storage used
//   POST v1/environment/provision      the owner finishes a setup that stalled
//   GET  v1/environment/files          list; upload-url, commit, download-url, delete
//   GET  v1/environment/keys           list; POST makes one, POST keys/revoke
//   GET  v1/environment/connections    list + the provider catalog; POST connects one, POST connections/test, POST connections/remove
//
// The section follows the Team section's choice of team (the same
// sessionStorage key), so a person on two teams sees the environment of the
// team they are looking at. Tenant DATA never renders here: files are named
// and sized, keys are prefixed, values are never fetched.
//
// An upload goes straight from the browser to the tenant's private container
// through a two-minute link the API mints; the API never sees the bytes. The
// storage account must carry a CORS rule for this origin and the page's
// Content Security Policy must list the blob host, or the PUT is refused
// before it leaves the browser (both found on dev, 2026-09-11).
//
// Shared helpers (the fetch that carries the session, escaping, the error
// wording, dates) arrive through `deps` from account.js.

import { PRAG_API_BASE, STUDIO_URL, LANE } from '../runtime/config.js';
import { CARD_FIELDS } from '../runtime/cardFields.js';
import { connectionAccessMode, connectionOptions, connectionAccessNote } from './connectionAccess.js';
import { isManagedPrintful, printfulConnectionWords } from './printfulConnection.js';
import { shippoAuthorizationUrl, shippoCanBuy, shippoConnectionWords, shippoReturnWords } from './shippoConnection.js?v=account-discovery';
import { microsoftWriteAccess } from './microsoftWriteAccess.js';
import { tierName, tierBadge } from '../components/tierCopy.js';
import { explainLink } from '../components/explainer.js';
import { accessToken } from '../runtime/session.js';
import { projectsCard } from './home.js';
import { sessionVersion } from './sessionPrivacy.js';
import { openShipmentTracking, closeShipmentTracking, trackingWords } from './shippingTracking.js';
import { shippingLabelsHtml, labelView, rememberLabelView, LABEL_LIST } from './shippingLabels.js';
import { watchList, listHost, keepSideways, keepKeyboard, keepTyped, showAsked, showSaid, focusFirst } from './listControls.js';
import { connectionCounts, connectionsListHtml, CONNS_LIST, keysListHtml, KEYS_LIST, tagOf } from './customerLists.js';   // the API keys card's list (2026-12-07)
import { stripeAppearance } from '../api/stripeAppearance.js';
import { forecastHtml } from './bandwidthForecast.js';   // the bandwidth forecast's line under "Bandwidth this month" (2026-12-07)
import { ensureStripeJs } from '../runtime/stripeLoader.js';
import { ico, iconBtn, leadBtn, btnLabel, cardHtml as sharedCard, isOpen, setOpen, initCards, busy, hold, stateLead, stateIcon, copyButton, openModal } from './cards.js';
import { readRows as rowsOfFile, withKeys, tableWord, sameTable, bringRows, rowsInHtml, rowsInButton, renameTable, nameHtml, deleteTable, dropHtml } from './rowsIn.js';
import { ARCHIVE_PARTS, archivedWords } from './archiveParts.js';   // what an archive carries, the store among it (2026-12-30)
import { createLiveWatch, testPaymentsHtml } from './goLiveWatch.js';   // a go-live that is still open is looked at again (2026-12-29)
import { domainRecords } from './dnsRecordsView.js';   // a domain's records, one at a time (2026-12-22)
import { cardErrorWords } from '../api/stripeWords.js';
import { detailsFieldsHtml, typedDetails, detailInputs, checkDetails, keepBillingDetails, markField, splitName } from './billingDetails.js';   // a renewal's billing details, no plan (2026-12-23)
import { supplierOrderChoices } from './supplierOrderReview.js';
import { openSupplierOrderReview } from './supplierOrderModal.js';
import { steady, showTop, placeOf } from './steadyView.js';
import { supplierLinkResult, supplierLinkCaption, shopifyManagedBy, heldSupplierLink, supplierContactFor, supplierInviteResult, supplierContactLine, waitingSupplier, supplierLinkEnded, newSupplierSearch, shopifyDiscoveryHtml, supplierEmail, supplierMatches, supplierName, supplierInquiryResponse, supplierInquiryFailure, supplierOrderResult, readShopifySupplierMode, shopifyStartFields, shopifyOnboardingUrl } from './shopifySupplier.js';
// 2026-11-02 (Cameron: "im building this for humans"): one container per domain family, and a table's rows as a table
import { familiesOf, liveHostsOf, sitesLiveOf, familyState, listWords, connectButtonsFor, goesLiveAt, plainDomainError, domainUseOf, nameDay, renewalStanding, renewalWords } from './domainFamilies.js';
import { siteChoices, isTeamSite, forTeam } from './siteChoices.js';
import { rowShape, statusOf } from './dataColumns.js';
import { modelsListHtml, budgetListHtml, MODELS_LIST, BUDGET_LIST } from './aiLists.js';   // the AI card's two lists (2026-12-25)
import { ROW_VIEWS, rowStanding, rowName, rowsListHtml, rowActsHtml, rowDetailHtml, saidHtml } from './dataRows.js';
// THE MAIL CARD (2026-11-03): who sends, from which mailer, who is told, who decides, the look of the mail; its own module,
// painted into #evMail here between Data and Connected accounts and handed this tab's helpers (setMailContext)
import { setMailContext, resetMail, loadMail, mailHtml, paintMail, mailAction, mailChange, decisionsArrived } from './mailCard.js';
// THE AI AGENTS CARD (2026-11-10): one AI per table that reviews what changed and reports; painted into #evAiAgents under the AI card (aiAgentsCard.js)
import { setAgentsContext, resetAgents, loadAgents, agentsAction } from './aiAgentsCard.js';
// THE DOCUMENTS CARD (2026-11-10): scanned pages, photos and PDFs read by the environment's AI into records; painted into #evDocuments after Files (documentsCard.js)
// THE STORE CARD (2026-12-27, PO-0219): an environment with a shop sees its orders as the platform's owner sees the platform's own, with his ledger's buttons; painted into #evStore, first (storeCard.js)
import { setStoreContext, resetStore, loadStore, storeHtml, storeAction, storeChange, storeToggled, storeConnected } from './storeCard.js';
// THE PAYMENTS CARD (2026-12-27, PO-0219): an environment with a Stripe account connected, with a store or without one, sees it as the owner's own Payments page shows the platform's; painted into #evPayments (paymentsCard.js)
// ORDERS AT A SHOPIFY SUPPLIER (2026-12-30, PO-0039): prepared in the supplier's store, paid at that store's own Shopify checkout, listed under the connected accounts
import { setSupplierOrdersContext, resetSupplierOrders, loadSupplierOrders, supplierOrdersHtml, supplierOrdersAction, supplierOrderPrepared } from './supplierOrders.js';
import { setPaymentsContext, resetPayments, loadPayments, paymentsHtml, paintPayments, paymentsAction, paymentsChange, paymentsToggled } from './paymentsCard.js';
import { setDocumentsContext, resetDocuments, loadDocuments, documentsHtml, paintDocuments, documentsAction, documentsChange, documentProfiles } from './documentsCard.js';
// THE IMPORT CARD (2026-11-10): a folder or a repository sized, then read into records on one press with an honest timeline; painted into #evImport after Documents (importCard.js)
import { setImportContext, resetImport, loadImport, importHtml, importAction, importChange } from './importCard.js';
import { setSharePointContext, resetSharePoint, loadSharePoint, sharePointHtml, sharePointAction, sharePointChange } from './sharePointCard.js';   // PO-0141: SharePoint sites (2026-12-17)
// Environment variables (2026-11-14): one list of named keys over the vault, the owner alone until the owner allows
import { setVariablesContext, resetVariables, loadVariables, variablesHtml, variablesAction, variablesChange } from './variablesCard.js';
// the platform's cents formatter, under the name this file has always used for it (the local cents() below is the
// AI budget's cent-sign variant, so the shared one cannot take that name here)
import { countWord, cents as money } from '../ui/words.js';

const TENANT_URL = `${PRAG_API_BASE}/tenant`;
const ENV_URL = `${PRAG_API_BASE}/environment`;
const SHOPIFY_URL = `${ENV_URL}/connections/shopify`;
const ORDERS_CHECKOUT_URL = `${PRAG_API_BASE}/orders/checkout`;
const TEAM_KEY = 'pragoptics_team_id';   // written by team.js; read here so both sections mean the same team
const SEAT_ROLES = new Set(['owner', 'admin', 'developer', 'member']);
// who connects, verifies and removes a domain. 'agent' is the membership the support-request take writes (auth/agentSupport.js
// assignAgent); the server ranks it with admin (tenantPolicy RANK agent: 4), and building out the customer's environment is
// the agent's job (Cameron 2026-10-25: "i see no ability to walk the domain as an agent"). Registering (buying) stays owner-only.
const DOMAIN_ROLES = new Set(['owner', 'admin', 'developer', 'agent']);

const LANE_KEY = 'pragoptics_env_lane';   // the lane the person was looking at; survives a section re-render
// THE CARDS START FOLDED HERE (2026-11-02, Cameron: the tab is "massively long"): each card's line already says what is
// inside (its count), and a card someone opened stays open for the session (cards.js remembers). A deep link to a card
// (Home's tiles, card=) opens it as before.
function cardHtml(o) { return sharedCard({ ...o, key: `environment:${o.key}`, open: o.open === undefined ? false : o.open }); }
function openState() { return {}; }

function laneChoice() { try { return sessionStorage.getItem(LANE_KEY) === 'sandbox' ? 'sandbox' : 'live'; } catch { return 'live'; } }
const ev = { lane: laneChoice(), teamId: '', view: null, files: null, filesTruncated: false, keys: null, madeKey: null, filesNote: '', uploading: false, domains: null, domainLimit: 0, cnameTarget: null, serving: null, binding: '', domainNote: '', checking: '', registrations: [], reg: null,
  // Connected accounts (the connection broker): the list, the provider
  // catalog the form renders from, the picked provider, and the last outcome.
  connections: null, connAccess: null, connProviders: [], connLimit: 0, connUsed: null, connNote: '', connPick: '', connBusy: false, connResult: '', connTesting: '',
  // The Microsoft 365 row whose sign-in is being finished (confirmMicrosoftConnect): its request is out, the doors wait.
  // Not reset by a re-render, so a repaint in the middle still draws them waiting.
  connConfirming: '',
  // What survives a failed Connect: the name and the NON-secret identifiers
  // (an Account SID, a tenant id), so a typo in the token does not mean
  // re-typing everything. Secret fields are never kept.
  connDraft: {}, connArm: '',
  printfulAvailable: false, printfulStoreNaming: false, printfulNaming: '',
  // The Data card's open table and the row open in it (noTable, 2026-12-25).
  data: noTable() };
let D = null;

// The registration flow's own state (round 3b-2): a quote, the registrant
// contact, an order with its payment element, then the wait for the registry.
function freshReg() { return { host: '', quote: null, step: 'idle', error: '', busy: false, contact: {}, order: null, stripe: null, elements: null, polls: 0, retryOrderId: '', editContact: false }; }

/** The registrant from the billing profile the customer already gave at subscription; nothing is asked twice. */
function contactFromBilling() {
  const p = D.cachedPing?.() || {};
  const b = p.billingProfile || {};
  const name = String(b.customerName || '').trim();
  const sp = name.indexOf(' ');
  return {
    nameFirst: sp > 0 ? name.slice(0, sp) : name, nameLast: sp > 0 ? name.slice(sp + 1) : '', organization: '',
    email: String(b.primaryEmail || p.user?.email || ''), phone: String(b.phone || ''),
    address1: String(b.addressLine1 || ''), address2: String(b.addressLine2 || ''), city: String(b.city || ''), state: String(b.state || ''),
    postalCode: String(b.postalCode || ''), country: String(b.country || 'US').toUpperCase()
  };
}
function contactComplete(c) {
  return !!(c.nameFirst && c.nameLast && c.email && c.phone && c.address1 && c.city && c.postalCode && c.country && (c.country !== 'US' || c.state));
}
ev.reg = freshReg();

function teamId() { try { return sessionStorage.getItem(TEAM_KEY) || ''; } catch { return ''; } }
function forgetTeam() { try { sessionStorage.removeItem(TEAM_KEY); } catch { /* fine */ } }
function url(path, extra = {}, lane = ev.lane) {
  const u = new URL(path);
  if (ev.teamId) u.searchParams.set('tenant', ev.teamId);
  if (lane === 'sandbox') u.searchParams.set('lane', 'sandbox');
  for (const [k, v] of Object.entries(extra)) if (v != null && v !== '') u.searchParams.set(k, String(v));
  return u.toString();
}
function body(obj, lane = ev.lane) { return JSON.stringify({ ...(ev.teamId ? { tenant: ev.teamId } : {}), ...(lane === 'sandbox' ? { lane: 'sandbox' } : {}), ...obj }); }
/** Both lanes off the tenant view (older builds carry none: then live is all there is). */
function lanesOf(t) { return t?.lanes || null; }
function sandboxState(t) { const l = lanesOf(t); return l ? { phase: String(l.sandbox?.phase || 'NONE').toUpperCase(), available: !!l.sandbox?.available, note: String(l.sandbox?.note || ''), account: String(l.sandbox?.storage?.account || '') } : null; }
function laneReady(t) { return ev.lane === 'sandbox' ? sandboxState(t)?.phase === 'READY' : true; }
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function gb(bytes) {
  const v = Number(bytes || 0) / (1024 ** 3);
  return v >= 100 ? `${Math.round(v)} GB` : `${v.toFixed(1)} GB`;
}
function bytesFmt(n) {
  const v = Number(n || 0);
  if (v < 1024) return `${v} B`;
  if (v < 1024 ** 2) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1024 ** 3) return `${(v / 1024 ** 2).toFixed(1)} MB`;
  return `${(v / 1024 ** 3).toFixed(2)} GB`;
}
// A file's type from its NAME. The browser's File.type is empty for .md, .csv,
// .json, .log and most others, and Azure serves a blob with whatever type it
// was stored under, so "open" used to download instead of show. Extension is
// the honest signal for both the upload and the viewer.
const MIME_BY_EXT = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif',
  txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', log: 'text/plain', csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', xml: 'text/xml', yaml: 'text/yaml', yml: 'text/yaml',
  html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', ts: 'text/plain', py: 'text/plain', ps1: 'text/plain', sh: 'text/plain',
  mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm',
  zip: 'application/zip', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};
function extOf(name) { const m = /\.([a-z0-9]+)$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
function mimeFor(name, fallback = '') { return MIME_BY_EXT[extOf(name)] || fallback || 'application/octet-stream'; }
// What the browser can show on its own in a tab. HTML is shown as TEXT on
// purpose: a stranger's upload must not run as a page from here.
function viewTypeFor(name) {
  const t = mimeFor(name, '');
  if (t === 'application/pdf' || t.startsWith('image/') || t.startsWith('audio/') || t.startsWith('video/')) return t;
  if (t === 'text/html' || t === 'text/css' || t === 'text/javascript') return 'text/plain';
  if (t.startsWith('text/') || t === 'application/json') return 'text/plain';
  return '';   // not viewable: download it
}
function phaseOf(t) { return String(t?.phase || (t?.provisioned ? 'READY' : 'NONE')).toUpperCase(); }
function phaseTag(phase) {
  if (phase === 'READY') return '<span class="acct-tag is-verified">ready</span>';
  if (phase === 'PROVISIONING') return '<span class="acct-tag is-pending">setting up</span>';
  if (phase === 'SUSPENDED') return '<span class="acct-tag is-bad">suspended</span>';
  return '<span class="acct-tag">no storage yet</span>';
}
function myRole() { return String(ev.view?.membership?.role || 'viewer').toLowerCase(); }
function paused() { return phaseOf(ev.view?.tenant) === 'SUSPENDED'; }
// THE AGENT BUILDS (Cameron 2026-10-25: "all the connect, not purchase or billing related functions, make sure they are
// present for agents"). 'agent' is the membership the support-request take writes; it keeps no seat, and the server ranks
// it with admin (tenantPolicy RANK agent: 4), so every connect/build door below opens to it. What stays closed is money:
// registering a name, the renewal choice, licensing purchases and the owner-only licensing actions (server-enforced).
function canWrite() { return (SEAT_ROLES.has(myRole()) || myRole() === 'agent') && !paused(); }
function canManageKeys() { return ['owner', 'admin', 'agent'].includes(myRole()); }
function canManageDomains() { return DOMAIN_ROLES.has(myRole()) && !paused(); }
function canManageConnections() { return ['owner', 'admin', 'agent'].includes(myRole()) && !paused(); }   // credentials are settings: owner, admin, the agent; owner-only providers stay owner-only (catalog + server)
const BUILD_ROLES = new Set(['owner', 'admin', 'developer', 'agent']);   // the sandbox lane is for the people who build and test, the agent among them; members and viewers only use live
function canUseSandbox() { return BUILD_ROLES.has(myRole()); }

/* ================================================================
   render
   ================================================================ */

export async function renderEnvironment(main, deps) {
  ev.connectionGeneration = (ev.connectionGeneration || 0) + 1;
  closeShipmentTracking();
  let supplierReviewId = "";
  ev.lane = laneChoice();
  ev.projectInfo = null; ev.resourceTeam = null;
  D = deps;
  ev.madeKey = null; ev.filesNote = ''; ev.files = null; ev.keys = null; ev.domains = null; ev.domainNote = ''; ev.linkNote = ''; ev.domArm = ''; ev.keyArm = ''; ev.checking = ''; ev.registrations = []; ev.reg = freshReg(); resetRenew();
  ev.connections = null; ev.connAccess = null; ev.connProviders = []; ev.connNote = ''; ev.connPick = ''; ev.connBusy = false; ev.connResult = ''; ev.connTesting = ''; ev.connDraft = {}; ev.connArm = ''; ev.shipArm = ''; ev.shippingViewId = ''; ev.connUsed = null; ev.rowNote = null; ev.shopifyLabel = ''; ev.shopifyStep = ''; ev.shopifyLink = ''; ev.shopifyLinkId = ''; ev.connSyncing = ''; ev.rowNote = null;
  ev.supplierSearch = newSupplierSearch(); ev.shopifyMode = ''; ev.shopifyModeRequest = null;
  ev.printfulAvailable = false; ev.printfulStoreNaming = false; ev.printfulNaming = '';
  ev.tables = null; ev.tablesNote = ''; ev.data = noTable();
  ev.decisions = null;
  ev.ai = null; ev.aiNote = ''; ev.aiBusy = false; ev.aiBudget = null; ev.budgetBusy = false; ev.budgetSaid = null; ev.archive = null; ev.archiveNote = ''; ev.archiveStatus = '';
  resetMail(); setMailContext(D, mailContext());
  resetVariables(); setVariablesContext(D, { url, body, myRole, lane: () => ev.lane, view: () => ev.view, connections: () => ev.connProviders });
  resetSharePoint(); setSharePointContext(D, { url, body, myRole, lane: () => ev.lane, view: () => ev.view });
  resetImport(); setImportContext(D, { tableAction: name => studioTableAction(name), url, body, myRole, lane: () => ev.lane, view: () => ev.view, profiles: () => documentProfiles(), openTable: openData });
  resetSupplierOrders(); setSupplierOrdersContext(D, { url: (path, extra) => url(path, extra), post: (path, payload) => post(path, payload), scope: () => JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]),
    suppliers: () => (ev.connections || []).filter(c => isManagedShopify(c) && (c.status === 'ACTIVE' || c.detail?.authorizedAt)), manage: () => canManageConnections(), paint: () => paintConnections() });
  resetPayments(); setPaymentsContext(D, { url: (path, extra) => url(path, extra), scope: () => JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]),
    accounts: () => (ev.connections || []).filter(c => c.provider === 'stripe' && String(c.status || 'ACTIVE').toUpperCase() === 'ACTIVE').map(c => ({ id: c.id, name: String(c.detail?.accountName || c.detail?.businessName || c.label || 'Stripe'), mode: String(c.detail?.mode || '') })) });
  resetStore(); setStoreContext(D, { url: (path, extra) => url(path, extra), post: (path, payload) => post(path, payload),
    // who may do what to an order is the store's own rule (the backend's commerceRules ROLES); the card offers what the door would take
    can: () => ({ fulfill: ['owner', 'admin', 'agent', 'member'].includes(myRole()) && !paused(), finance: ['owner', 'admin'].includes(myRole()) && !paused(),
      // giving money back is a switch of the Team tab (PO-0292); a server that does not know it yet goes by the role
      refund: !paused() && (myRole() === 'owner' || (Array.isArray(ev.view?.scopes) ? ev.view.scopes.includes('refund_orders') : myRole() === 'admin')), manage: canManageConnections() }), scope: () => JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]),
    // setting one up (PO-0282): a store comes with a paid plan; it starts with the environment's name and its person's email, and both can be changed on the card
    sells: () => String(ev.view?.tenant?.tier || 'free').toLowerCase() !== 'free', connect: kind => connectForStore(kind),
    business: () => { const u = (D.cachedPing?.() || {}).user || {}; return { name: String(ev.view?.tenant?.organizationName || u.displayName || 'My store').trim().slice(0, 120), email: String(u.email || '') }; }, openLabel: (id, connection) => void openShippingLabel(id, connection), track: (connectionId, transactionId) => post(`${ENV_URL}/shipping/track`, { connectionId, transactionId }, ev.lane),
    // the store's own screens in the Studio (orders, products, settings), not Studio Home (PO-0235, found on live 2026-12-28)
    openStudio: (store = '', tab = '') => { if (window.pragSessionActive?.() && ev.view?.tenant?.environmentId) window.pragOpenStudio({ ...(store ? { start: 'store', store, ...(tab ? { tab } : {}) } : { start: 'home' }), environment: ev.view.tenant.environmentId, from: 'environment' }); } });
  resetDocuments(); setDocumentsContext(D, { tableAction: name => studioTableAction(name), url, body, myRole, lane: () => ev.lane, view: () => ev.view, files: () => ev.files, tables: () => ev.tables, reloadTables: () => tablesAgain().then(paintData), openRow: openData });
  ev.domTab = ev.domTab || 'connect'; initCards();
  // A link that names a card (/#account?section=environment&card=connections) opens that card; account.js scrolls to it.
  try {
    const want = JSON.parse(sessionStorage.getItem('pragoptics_open_card') || 'null');
    if (want?.shopify === 'review' && typeof want.row === 'string') supplierReviewId = want.row;
    const card = { variables: 'variables', shipping: 'shipping', files: 'files', connections: 'connections', domains: 'domains', keys: 'keys', ai: 'ai', data: 'data', mail: 'mail', archive: 'archive', documents: 'documents', import: 'import', store: 'store' }[String(want?.card || '')];
    if (card) setOpen(`environment:${card}`, true);
    if (card === 'connections' && ['discovery', 'connection'].includes(want.shopify)) {
      ev.connPick = 'm:shopify';
      ev.shopifyStep = want.shopify === 'discovery' ? 'discovery' : '';
      if (ev.shopifyStep && typeof want.query === 'string') ev.supplierSearch.query = want.query.slice(0, 120);
    }
  } catch { /* fine */ }
  main.innerHTML = `
    <header class="acct-sec-head has-explain"><h2 class="acct-sec-title">Environment</h2>${explainLink('environment', 'How your environment works')}</header>
    <p class="acct-error" id="evError" hidden></p>
    <div id="evBody"><p class="acct-loading">Loading…</p></div>
  `;
  if (ev.connPick === 'm:shopify') checkShopifySupplierMode();
  await load();
  if (supplierReviewId && canManageConnections()) void confirmTestSupplierOrder({ dataset: { id: supplierReviewId }, isConnected: false });
}

async function fetchView() {
  const selectedTeam = teamId();
  if (ev.teamId !== selectedTeam) {
    ev.connectionGeneration = (ev.connectionGeneration || 0) + 1;
    ev.projectInfo = null;
  }
  ev.teamId = selectedTeam;
  try { return await D.apiFetch(url(TENANT_URL)); }
  catch (ex) {
    // A remembered team this account can no longer open: forget it, fall back.
    if (selectedTeam && teamId() === selectedTeam && ev.teamId === selectedTeam && (ex?.status === 403 || ex?.status === 404)) {
      ev.connectionGeneration = (ev.connectionGeneration || 0) + 1;
      ev.projectInfo = null; ev.teamId = ''; forgetTeam(); return D.apiFetch(url(TENANT_URL));
    }
    throw ex;
  }
}

/*
 * THE ENVIRONMENT'S READ AND ITS REFRESH (standing rule c). load() reads the view and then every card, and paint()
 * redraws the page, Refresh included, part way through. So the Refresh is painted from this state (refreshCtl): while a
 * read is out every Refresh on the page is disabled and says "Refreshing…", a repaint in the middle of the read draws it
 * the same way, and the answer puts it back (syncRefresh). A read asked for while one is out runs after it, never
 * beside it.
 */
let envLoad = null;
function refreshCtl(kind = 'icon') {
  const out = !!envLoad;
  if (kind === 'lead') return stateLead('refresh', 'refresh', 'Check again', { out, busyWord: 'Checking…' });
  return stateIcon('refresh', 'refresh', 'Refresh', { out, busyWord: 'Refreshing…' });
}
function syncRefresh() {
  for (const b of document.querySelectorAll('[data-env-action="refresh"]')) {
    // a lane switch holds it with its own reason (setLane), and gives it back itself
    if (b.dataset.held === '1') continue;
    const t = document.createElement('template');
    t.innerHTML = refreshCtl(b.classList.contains('btn-lead') ? 'lead' : 'icon').trim();
    if (t.content.firstElementChild) b.replaceWith(t.content.firstElementChild);
  }
}
async function load() {
  const prev = envLoad;
  const run = (async () => { if (prev) { try { await prev; } catch { /* its own error was shown */ } } await loadNow(); })();
  envLoad = run;
  syncRefresh();
  try { await run; } finally { if (envLoad === run) { envLoad = null; syncRefresh(); } }
}
async function loadNow() {
  const host = document.getElementById('evBody');
  if (!host) return;
  const requestedTeam = teamId();
  D.showError('evError', '');
  try {
    const view = await fetchView();
    if (!host.isConnected || host !== document.getElementById('evBody') || ev.teamId !== teamId()) return;
    ev.view = view;
    ev.resourceTeam = requestedTeam === ev.teamId ? requestedTeam : null;
    // a member or viewer only uses live; a stale sandbox pick (or a role change) falls back to live
    if (!canUseSandbox() && ev.lane === 'sandbox') { ev.lane = 'live'; try { sessionStorage.setItem(LANE_KEY, 'live'); } catch { /* ignore */ } }
    if (!ev.view.tenant) { host.innerHTML = emptyHtml(ev.view); window.pragWay?.end(); return; }
    domRecs.belongTo(`${ev.view.tenant.environmentId} ${ev.view.membership?.userId || ''}`);
    paint();
    window.pragWay?.end();   // the Environment stands: the ring of a page on its way goes (runtime/way.js)
    if (['READY', 'SUSPENDED'].includes(phaseOf(ev.view.tenant))) {
      if (ev.lane === 'sandbox' && !laneReady(ev.view.tenant)) return;   // the setup card is all there is
      const projects = loadStudioProjects(requestedTeam);
      await Promise.all([projects, loadFiles(), loadTables(), loadMail(), loadDecisions(), ...(ev.lane === 'live' ? [loadDomains(projects)] : []), loadKeys(), loadConnections().then(() => Promise.all([loadVariables(), loadSharePoint(), loadPayments()])), loadArchive(), loadDocuments(), loadImport(), loadStore()]);
    }
  } catch (ex) {
    window.pragWay?.end();
    host.innerHTML = '';
    if (ex?.status === 404 && !ex?.data?.needsTenant) {
      host.innerHTML = `<p class="acct-empty">The environment routes are not on this lane yet. Deploy the backend that carries them, then reload.</p>`;
      return;
    }
    D.showError('evError', D.friendlyError(ex, 'Could not load your environment.'));
  }
}

function captureResourceRead() {
  const generation = ev.connectionGeneration, version = sessionVersion(), team = ev.teamId, area = ev.lane;
  const environment = ev.view?.tenant?.environmentId;
  return data => generation === ev.connectionGeneration && version === sessionVersion() &&
    teamId() === team && ev.teamId === team && ev.lane === area && ev.view?.tenant?.environmentId === environment &&
    (!data?.environmentId || data.environmentId === environment);
}
async function loadFiles() {
  const current = captureResourceRead();
  try {
    const d = await D.apiFetch(url(`${ENV_URL}/files`, { limit: 200 }));
    if (!current(d)) return;
    ev.files = d.items || [];
    ev.filesTruncated = !!d.truncated;
    paintDocuments();   // the Documents card's picker lists the readable files
  } catch (ex) {
    if (!current()) return;
    ev.files = [];
    ev.filesNote = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Could not list the files.'));
  }
  paintFiles();
}

async function loadStudioProjects(requestedTeam = ev.teamId) {
  const host = document.getElementById('evStudioProjects');
  if (!host) return;
  const team = ev.teamId, lane = ev.lane, environmentId = ev.view.tenant.environmentId, version = sessionVersion();
  const current = () => host.isConnected && sessionVersion() === version && ev.view?.tenant?.environmentId === environmentId &&
    ev.teamId === team && teamId() === team && (!team || team === environmentId) && ev.lane === lane && laneChoice() === lane;
  const model = { environment: environmentId, createAllowed: canWrite(), projects: null, projectsComplete: false, sites: null, domains: null, errs: {}, openWs: new Set(), sandbox: lane === 'sandbox' };
  // A repaint of this card never moves what the person is looking at further down the page (2026-12-21, PO-0163).
  function paintProjects() {
    if (current()) steady(host, () => { host.innerHTML = projectsCard(model, D, options => sharedCard({ ...options, key: 'environment:projects' })); });
  }
  ev.refreshProjectPublication = (sites, domains) => {
    if (!current()) return;
    model.sites = sites; model.domains = domains; paintProjects();
  };
  if (requestedTeam !== team || !current()) {
    host.textContent = 'The selected environment changed. Reopen the intended environment.';
    return;
  }
  host.onclick = event => {
    const btn = event.target.closest('[data-home-action]');
    if (!btn) return;
    if (!current() || !window.pragSessionActive?.()) return void pressedOnOldPage();
    const action = btn.dataset.homeAction, id = btn.dataset.id;
    if (action === 'toggle-ws') {
      model.openWs.has(id) ? model.openWs.delete(id) : model.openWs.add(id); paintProjects();
    } else if (action === 'open-workspace' && Array.isArray(model.workspaces?.recs?.[id]?.members)) {
      window.pragOpenStudio({ workspace: id, editor: btn.dataset.editor, environment: environmentId });
    } else if (action === 'start-project' && canWrite()) window.pragOpenStudio({ start: 'new', environment: environmentId, from: 'environment' });
    else if (action === 'open-studio') window.pragOpenStudio({start:'home', environment:environmentId, from:'environment'});
    else if (action === 'open-project' && ev.projectInfo?.has(id)) {
      if (/^[A-Za-z0-9_-]{3,64}$/.test(id)) window.pragOpenStudio({project: id, environment: environmentId});
      else { model.errs.projects = 'Open this older project from Studio home.'; paintProjects(); }
    }
  };
  // The card is on the page at once, in the frame it keeps, with a line where its list will be. It used to arrive as one
  // short line and then open, and every row under it moved about 330px (2026-12-21, PO-0163).
  model.loading = true; paintProjects();
  const sandboxSites = lane === 'sandbox' ? D.apiFetch(url(ENV_URL+'/publish')).then(d => d.sites || [], () => null) : null;
  try {
    const [result, layout] = await Promise.all([
      D.apiFetch(url(ENV_URL+'/projects')), D.apiFetch(url(ENV_URL+'/studio')).catch(() => null)
    ]);
    if (!current()) return;
    if (result.environmentId !== environmentId || result.lane !== lane || !Array.isArray(result.projects)) throw new Error();
    model.workspaces = layout?.environmentId === environmentId && layout.lane === lane ? layout.state?.workspaces : null;
    model.projects = result.projects;
    ev.projectInfo = new Map(result.projects.map(p => [p.id, p]));
    model.projectsComplete = !result.nextCursor && result.truncated !== true && (result.truncated === false || result.projects.length < 500);
    if (sandboxSites) model.sites = await sandboxSites;
  } catch { model.errs.projects = 'Could not read the saved projects in this work area.'; }
  paintProjects();
}

async function loadDomains(projects) {
  const updateProjects = ev.refreshProjectPublication, publishUrl = url(ENV_URL+'/publish');
  let scopedSites = null, scopedDomains = null;
  try {
    const d = await D.apiFetch(url(`${ENV_URL}/domains`));
    scopedDomains = d.domains || []; ev.domains = scopedDomains;
    ev.domainLimit = Number(d.limit || 0);
    ev.cardOnFile = d.cardOnFile === true; ev.billingProfile = d.billingProfile === true;   // PO-0123: the owner's own card and billing profile, for the renewal line
    ev.planRenews = typeof d.planRenews === 'boolean' ? d.planRenews : null;   // the backend says whether the owner's plan bills renewals
    ev.cnameTarget = d.cnameTarget || null;
    ev.serving = d.serving || null;
    ev.registrations = d.registrations || [];
    // a site's mail look rides its row (2026-11-03, the Mail card reads it; older lanes carry none)
    try { const s = await D.apiFetch(publishUrl); scopedSites = s.sites || []; ev.sites = scopedSites.map(x => ({ slug: String(x.slug || ''), address: String(x.address || ''), project: String(x.project || ''), ...(forTeam(x) ? { team: true } : {}), mailTheme: x.mailTheme && typeof x.mailTheme === 'object' ? x.mailTheme : null })); } catch { ev.sites = ev.sites || []; }
    // The saved-project picker shares its one scoped index with the site's domain and mail labels.
    await projects;
  } catch (ex) {
    // A transient/slow/failed domains fetch (a registration GET that ran long, a momentary CORS/ERR_FAILED) must NOT
    // blank the card: keep the last-known domains and in-flight registrations so a just-registered name never flickers
    // back to the chooser on a refresh. Only start empty on the very first load (nothing known yet).
    if (ev.domains == null) ev.domains = [];
    if (ex?.status === 404) ev.domainNote = 'The domain routes are not on this lane yet.';
    else ev.domainNote = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Could not list the domains.'));
  }
  updateProjects?.(scopedSites, scopedDomains);
  paintDomains();
  liveWatch.see(ev.domains);
  if (projects) domRecs.again();   // the whole page was read again: so are the records it shows
  if (ev.sites == null) ev.sites = [];
  paintMail();   // the Mail card's look-per-site block reads the sites this read brought
}

async function loadKeys(fresh = false) {
  ev.keysError = '';
  if (!canWrite()) { ev.keys = []; paintKeys(); return; }
  try {
    const d = await D.apiFetch(url(`${ENV_URL}/keys`));
    ev.keys = d.keys || [];
  } catch (ex) {
    // said where the list goes: until 2026-12-24 the redraw wiped these words and a failed read stood there as "No keys yet."
    ev.keys = [];
    ev.keysError = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Could not list the keys.'));
  }
  paintKeys(fresh);
}

async function loadConnections() {
  const scope = { team: ev.teamId, lane: ev.lane };
  const current = () => ev.teamId === scope.team && ev.lane === scope.lane && ev.teamId === teamId();
  try {
    // Always read the CURRENT status. A supplier's Shopify approval (and GitHub/Microsoft OAuth returns) flip a
    // row ACTIVE out-of-band, so a cached list read keeps showing the old "pending" and overwrites every refresh --
    // the row reads "waiting for the supplier" forever though it is connected. The unique param defeats the cache.
    const d = await D.apiFetch(url(`${ENV_URL}/connections`, { _: Date.now() }));
    if (!current()) return;
    ev.connAccess = connectionAccessMode(d); ev.supplierCheckout = d.supplierCheckout === true;
    if (ev.connAccess && ev.connPick !== 'm:shopify') { ev.connPick = 'm:shopify'; ev.connDraft = {}; }
    const heldFor = ev.shopifyLinkId;
    ev.connections = d.connections || [];
    // a held link whose row is not in the list just read is a dead link: dropped, never shown by itself (2026-12-21: a
    // removed row's link stayed on the page alone, with its Copy button, over "Nothing connected yet.")
    ({ link: ev.shopifyLink, id: ev.shopifyLinkId } = heldSupplierLink(ev.shopifyLink, ev.shopifyLinkId, ev.connections));
    if (heldFor && !ev.shopifyLinkId) ev.connResult = '';   // what was said about that link goes with it: the row carries the answer (2026-12-30)
    ev.connProviders = d.providers || [];
    ev.printfulAvailable = Array.isArray(d.managedProviders) && d.managedProviders.includes('printful');
    ev.printfulStoreNaming = ev.printfulAvailable && d.printfulStoreNaming === true;
    ev.connLimit = Number(d.limit || 0);
    ev.connUsed = Number.isInteger(d.used) && d.used >= 0 ? d.used : null;
    ev.connNote = '';
    if (ev.connPick === 'm:shopify') checkShopifySupplierMode();
    setTimeout(() => { handleProviderReturn(); }, 0);
    void loadSupplierOrders();
  } catch (ex) {
    if (!current()) return;
    ev.connAccess = null; ev.connProviders = []; ev.connLimit = 0;
    ev.connections = [];
    if (ex?.status === 404) ev.connNote = 'The connection routes are not on this lane yet.';
    else if (ex?.data?.code === 'UPGRADE_REQUIRED') ev.connNote = ex.data.error;
    else if (ex?.data?.code === 'CONNECTIONS_NOT_CONFIGURED') ev.connNote = 'Connected accounts are not switched on for this lane yet.';
    else ev.connNote = errText(ex, 'Could not list the connected accounts.');
  }
  paintConnections();
  paintShipping();
  paintPayments();
  loadShippingLabels();
  paintDomains();
}

function paint() {
  const host = document.getElementById('evBody');
  if (!host || !ev.view?.tenant) return;
  const phase = phaseOf(ev.view.tenant);
  const ready = phase === 'READY' || phase === 'SUSPENDED';   // paused: the cards show, reads work, writes are refused by the routes
  // On the sandbox lane the cards appear only once the sandbox is READY;
  // until then the section explains and (for the owner) offers to set it up.
  const cards = ev.lane === 'sandbox'
    ? (laneReady(ev.view.tenant) ? `<div id="evStore">${storeHtml()}</div><div id="evPayments">${paymentsHtml()}</div><div id="evFiles">${filesHtml()}</div><div id="evDocuments">${documentsHtml()}</div><div id="evImport">${importHtml()}</div><div id="evData">${dataHtml()}</div><div id="evMail">${mailHtml()}</div><div id="evConnections">${connectionsHtml()}</div><div id="evShipping">${shippingHtml()}</div><div id="evVariables">${variablesHtml()}</div><div id="evArchive">${archiveHtml()}</div><div id="evKeys">${keysHtml()}</div>` : sandboxSetupHtml(ev.view))
    : `<div id="evStore">${storeHtml()}</div><div id="evPayments">${paymentsHtml()}</div><div id="evFiles">${filesHtml()}</div><div id="evDocuments">${documentsHtml()}</div><div id="evImport">${importHtml()}</div><div id="evData">${dataHtml()}</div><div id="evMail">${mailHtml()}</div><div id="evConnections">${connectionsHtml()}</div><div id="evShipping">${shippingHtml()}</div><div id="evSharePoint">${sharePointHtml()}</div><div id="evVariables">${variablesHtml()}</div><div id="evArchive">${archiveHtml()}</div><div id="evDomains">${domainsHtml()}</div><div id="evKeys">${keysHtml()}</div>`;
  host.innerHTML = `
    ${summaryHtml(ev.view)}
    ${ready ? `<div class="ev-cards">${laneReady(ev.view.tenant) ? `<div id="evStudioProjects"><p class="acct-card-note" role="status">Loading projects…</p></div>` : ''}${cards}</div>` : ''}
  `;
}

/* ---------- lanes ---------- */

function laneSwitchHtml(t) {
  if (!canUseSandbox()) return '';   // members and viewers only see live; no lane switch for them
  const l = lanesOf(t);
  if (!l) return '';
  const sb = sandboxState(t);
  const tag = sb.phase === 'READY' ? '' : sb.phase === 'PROVISIONING' ? ' <span class="acct-tag is-pending">setting up</span>' : ' <span class="acct-tag">not set up</span>';
  return `
    <div class="ev-lanes" role="tablist" aria-label="Which lane of this environment">
      <button class="ev-lane ${ev.lane === 'live' ? 'is-on' : ''}" type="button" role="tab" aria-selected="${ev.lane === 'live'}" data-env-action="lane-live" title="What your programs and your customers use">Live</button>
      <button class="ev-lane ${ev.lane === 'sandbox' ? 'is-on' : ''}" type="button" role="tab" aria-selected="${ev.lane === 'sandbox'}" data-env-action="lane-sandbox" title="Build and test here. Nothing touches live.">Sandbox${tag}</button>

    </div>`;
}

function sandboxSetupHtml(v) {
  const e = D.escapeHtml;
  const t = v.tenant, me = v.membership || {};
  const sb = sandboxState(t) || { phase: 'NONE', available: false, note: '' };
  const canSetup = me.role === 'owner' || me.role === 'admin';   // the owner or an admin sets up the sandbox
  if (!sb.available) {
    return `
      <section class="acct-card">
        <h3 class="acct-card-h">Sandbox</h3>
        <p class="acct-card-note">A sandbox is not available on this lane yet. ${explainLink('environment', 'How your environment works')}</p>
      </section>`;
  }
  if (sb.phase === 'PROVISIONING') {
    return `
      <section class="acct-card">
        <h3 class="acct-card-h">Your sandbox is being set up</h3>
        <p class="acct-card-note">${e(sb.note || 'Its own storage account is being created. This takes a moment and finishes on its own.')}</p>
        <div class="acct-actions-row">${refreshCtl('lead')}</div>
      </section>`;
  }
  return `
    <section class="acct-card">
      <h3 class="acct-card-h">A place to build and test</h3>
      <p class="acct-card-note">A sandbox is a second environment of your own for building and testing with test keys. Nothing in it touches what your customers use. ${explainLink('environment', 'How your environment works')}</p>
      ${canSetup
        ? `<div class="acct-actions-row">${stateLead('sandbox-setup', 'plus', 'Set up a sandbox', { out: !!ev.sandboxBusy, busyWord: 'Setting up…' }, '', 'btn-primary')}</div>`
        : `<p class="acct-card-note ev-note">The owner or an admin sets up the sandbox. Once it exists, it shows here for the team's builders.</p>`}
      <p class="acct-error" id="evSandboxError" hidden></p>
    </section>`;
}

async function setLane(lane) {
  closeShipmentTracking();
  if (lane === 'sandbox' && !canUseSandbox()) return;   // only the builders switch to the sandbox lane
  ev.connectionGeneration = (ev.connectionGeneration || 0) + 1;
  ev.lane = lane === 'sandbox' ? 'sandbox' : 'live';
  ev.projectInfo = null;
  ev.shippingViewId = ''; ev.shipArm = ''; ev.connUsed = null;
  try { sessionStorage.setItem(LANE_KEY, ev.lane); } catch { /* fine */ }
  ev.files = null; ev.keys = null; ev.domains = null; ev.connections = null; ev.connAccess = null; ev.archive = null; resetDocuments(); resetStore(); resetSupplierOrders(); resetPayments(); resetImport(); resetSharePoint(); ev.connPick = ''; ev.connResult = ''; ev.madeKey = null; ev.filesNote = '';
  ev.supplierSearch = newSupplierSearch(); ev.shopifyStep = ''; ev.shopifyLabel = ''; ev.shopifyLink = ''; ev.shopifyLinkId = '';
  ev.connDraft = {}; ev.printfulAvailable = false; ev.printfulStoreNaming = false; ev.printfulNaming = ''; ev.connBusy = false; ev.connTesting = ''; ev.connRow = '';
  ev.tables = null; ev.data = noTable();
  ev.sites = null; ev.decisions = null; resetMail(); resetRenew();
  paint();
  if (ev.lane === 'live' || laneReady(ev.view?.tenant)) {
    // the lane switch and the refresh wait while this lane's cards are read, saying why
    const release = hold(document.querySelectorAll('[data-env-action="lane-live"], [data-env-action="lane-sandbox"], [data-env-action="refresh"]'), `Loading the ${ev.lane} lane…`);
    const projects = loadStudioProjects();
    try { await Promise.all([projects, loadFiles(), loadTables(), loadMail(), loadDecisions(), ...(ev.lane === 'live' ? [loadDomains(projects)] : []), loadKeys(), loadConnections().then(() => Promise.all([loadVariables(), loadSharePoint(), loadPayments()])), loadArchive(), loadDocuments(), loadImport(), loadStore()]); }
    finally { release(); }
  }
}

async function setupSandbox(btn) {
  if (ev.sandboxBusy) return;
  ev.sandboxBusy = true; paint();
  try {
    const d = await post(`${ENV_URL}/sandbox`, {});
    ev.filesNote = '';
    try { ev.view = await fetchView(); } catch { /* keep */ }
    ev.sandboxBusy = false;
    paint();
    if (d.phase === 'READY') await Promise.all([loadStudioProjects(), loadFiles(), loadTables(), loadKeys(), loadConnections().then(() => Promise.all([loadVariables(), loadSharePoint(), loadPayments()])), loadArchive(), loadDocuments(), loadImport(), loadStore()]);
    const host = document.getElementById('evSandboxError'); if (host && d.note && d.phase !== 'READY') { host.textContent = d.note; host.hidden = false; host.classList.remove('acct-error'); host.classList.add('acct-card-note'); }
  } catch (ex) {
    ev.sandboxBusy = false; paint();
    D.showError('evSandboxError', errText(ex, 'Could not set up the sandbox.'));
  }
}
function paintFiles() { const h = document.getElementById('evFiles'); if (h) h.innerHTML = filesHtml(); }
/** A go-live that is still open is asked about again while this card is on screen (goLiveWatch.js). */
const liveWatch = createLiveWatch({ ask: () => loadDomains(), onScreen: () => !!document.getElementById('evDomains'), hidden: () => document.hidden });
function paintDomains() {
  const h = document.getElementById('evDomains');
  if (!h) return;
  if (ev.renewFor && document.getElementById('rnFirst')) ev.renewTyped = typedDetails('rn');   // what was typed outlives a redraw
  // the same card drawn again: a name's records stay where they were scrolled sideways, and the keyboard where it was
  keepSideways(h, () => keepKeyboard(h, () => { h.innerHTML = domainsHtml(); }));
  keepRenewCards();
  // At the paying step the Stripe payment box lives in this card; a repaint
  // replaces its container, so the one payment element is mounted again
  // (Stripe allows a single payment element per group, never a second create).
  const r = ev.reg;
  if (r?.step === 'paying' && r.elements) {
    try {
      const pe = r.elements.getElement('payment');
      if (pe) { try { pe.unmount(); } catch { /* not mounted */ } pe.mount('#evRegPayEl'); }
    } catch { /* the box comes back on the next repaint */ }
  }
}
/** The whole card. What is typed and ticked for the next key outlives a redraw (a revoke in the list under it); a key just made starts it over. */
function paintKeys(fresh = false) {
  const h = document.getElementById('evKeys'), at = id => document.getElementById(id); if (!h) return;
  const was = !fresh && at('evKeyLabel') ? { label: at('evKeyLabel').value, read: at('evScopeRead').checked, write: at('evScopeWrite').checked } : null;
  h.innerHTML = keysHtml();
  if (was && at('evKeyLabel')) { at('evKeyLabel').value = was.label; at('evScopeRead').checked = was.read; at('evScopeWrite').checked = was.write; }
}
/* The Connected accounts table is a table at every width (Cameron, 2026-12-22: "you are not making it a scrollable
 * table"). From 2026-12-21 evening it was measured after each paint and drawn as cards when it was wider than its frame
 * (PO-0161, PO-0163; fitConnections). That measuring is gone: the table keeps its columns and scrolls sideways with its
 * actions pinned in view (css/views/admin.css, "A TABLE SCROLLS SIDEWAYS"). */
function paintConnections() { const h = document.getElementById('evConnections'); if (h) keepSideways(h, () => keepKeyboard(h, () => { h.innerHTML = connectionsHtml(); })); }
function paintArchive() { const h = document.getElementById('evArchive'); if (h) h.innerHTML = archiveHtml(); }
/* THE ARCHIVE (2026-11-10, Cameron: "external archiving ... integral to the platform"; "data is data ... it should be able to
 * come into pragoptics, and out of. simple"): ONE read of GET v1/environment/archive: the settings, the last run, the GitHub
 * accounts connected on this lane. The same doors as Connected accounts refuse it (a free plan, a lane without a vault). */
async function loadArchive() {
  try {
    ev.archive = await D.apiFetch(url(`${ENV_URL}/archive`));
    ev.archiveNote = ''; ev.archivePick = '';
  } catch (ex) {
    ev.archive = null;
    if (ex?.status === 404) ev.archiveNote = 'The archive routes are not on this lane yet.';
    else if (ex?.data?.code === 'UPGRADE_REQUIRED') ev.archiveNote = ex.data.error;
    else if (ex?.data?.code === 'CONNECTIONS_NOT_CONFIGURED') ev.archiveNote = 'Connected accounts are not switched on for this lane yet.';
    else ev.archiveNote = errText(ex, 'Could not read the archive settings.');
  }
  paintArchive();
  try { maybeFetchRepos(document.getElementById('evArcConn')?.value || ''); } catch { /* fine */ }
}

/* THE REPOSITORIES THE APP CAN REACH (2026-11-18): one read of the managed GitHub connection, kept until Refresh, so the
 * Archive card's Repository field resolves to the one repository, or lists the many. Only the PragOptics app lists; a pasted
 * token keeps the free text. */
async function fetchArchiveRepos(id, force) {
  if (!id) return;
  ev.archiveRepos = ev.archiveRepos || {};
  const cur = ev.archiveRepos[id];
  if (cur && !force && (cur.loading || cur.repos)) return;   // read once, kept until Refresh
  ev.archiveRepos[id] = { loading: true };
  paintArchive();
  try {
    const r = await post(`${ENV_URL}/connections/github-app/repositories`, { id });
    const conn = (ev.archive?.connections || []).find(c => c.id === id) || null;
    ev.archiveRepos[id] = { loading: false, repos: Array.isArray(r.repositories) ? r.repositories : [], selection: String(conn?.repositorySelection || ''), note: r.note || '' };
  } catch (ex) {
    ev.archiveRepos[id] = { loading: false, error: errText(ex, 'Could not read the repositories the app can reach.') };
  }
  paintArchive();
}
function maybeFetchRepos(id) {
  const c = (ev.archive?.connections || []).find(x => x.id === id);
  if (c && c.managed && c.status === 'ACTIVE') fetchArchiveRepos(id);
}

function emptyHtml(view) {
  // Every owner gets an environment (2026-09-16): pooled storage on Free, the
  // plan's own storage on a paid plan. A missing one is being set up.
  if (view.provisioning || view.needsSubscription) {
    return `
      <section class="acct-card">
        <h3 class="acct-card-h">Your environment is being set up.</h3>
        <p class="acct-card-note">This happens on its own within a moment of signing in: a place for your data, files and keys.</p>
        <div class="acct-actions-row act-row">${leadBtn('provision', 'zap', 'Set it up now', '', 'btn-primary')}${refreshCtl()}</div>
        <p class="acct-error" id="evProvError" hidden></p>
      </section>`;
  }
  return `
    <section class="acct-card">
      <h3 class="acct-card-h">No environment yet.</h3>
      <p class="acct-card-note">${(view.teams || []).length ? 'Pick a team on the Team section; its environment shows here.' : 'When a team owner invites you, their environment shows here. Your own comes with a plan.'}</p>
    </section>`;
}

/** Storage figures: the tenant view carries them; the ping is the fallback for your own environment. */
function storageOf(v) {
  const t = v.tenant || {};
  if (t.storage && Number(t.storage.limitBytes) > 0) return t.storage;
  const p = D.cachedPing?.();
  if (p?.environment?.storage && p.environment.id === t.environmentId) return p.environment.storage;
  const limit = Number(t.limits?.storageBytes || 0);
  return { usedBytes: 0, limitBytes: limit, graceBytes: Math.ceil(limit * 0.1), unknown: true };
}

function summaryHtml(v) {
  const e = D.escapeHtml;
  const t = v.tenant, me = v.membership || {};
  const phase = phaseOf(t);
  const s = storageOf(v);
  const used = Number(s.usedBytes || 0), limit = Number(s.limitBytes || 0);
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0;
  const cls = pct >= 95 ? 'is-hot' : pct >= 70 ? 'is-warn' : '';
  const isOwner = me.role === 'owner';
  const name = t.organizationName || '';
  const stalled = phase !== 'READY' && phase !== 'SUSPENDED';
  // Bandwidth this month (2026-09-21): the bytes the published sites served, read nightly by the
  // platform from the account's own metric, against the plan's allowance; paused at the allowance.
  const bw = t.bandwidth && Number(t.bandwidth.limitBytes) > 0 ? t.bandwidth : null;
  const bwUsed = bw ? Number(bw.usedBytes || 0) : 0, bwLimit = bw ? Number(bw.limitBytes || 0) : 0;
  const bwPct = bwLimit ? Math.min(100, (bwUsed / bwLimit) * 100) : 0;
  const bwCls = bw && bw.paused ? 'is-hot' : bwPct >= 95 ? 'is-hot' : bwPct >= 70 ? 'is-warn' : '';
  // "Bandwidth details" opens the Bandwidth card on Billing (account.js CARD_IDS subscription.bandwidth, 2026-09-29). That
  // card reads the signed-in person's own account, or the team in view when they have none of their own, so the link
  // shows only where it lands on this same environment: its owner, or a member with no environment of their own.
  const bwLink = isOwner || !D.cachedPing?.()?.environment;
  const paidTier = String(t.tier || '').toLowerCase() !== 'free';
  const l = lanesOf(t);
  const w = (l && l[ev.lane] && l[ev.lane].storage) || { kind: s.kind, account: s.account };
  const whereTag = ev.lane === 'sandbox' && sandboxState(t)?.phase !== 'READY' ? '' : w.kind === 'dedicated'
    ? `<span class="acct-tag is-verified" title="This lane lives in its own Azure storage account${w.account ? `, ${e(w.account)}` : ''}: nothing shared with any other customer.">own storage</span>`
    : w.kind ? '<span class="acct-tag" title="This lane lives in a private partition of the platform\'s storage account.">shared storage</span>' : '';
  return `
    <section class="acct-card ev-summary">
      <div class="ev-head">
        <div class="ev-id">
          <div class="ev-tags">${tierBadge(t.tier)}${phaseTag(phase)}<span class="acct-tag">${e(cap(me.role || 'viewer'))}</span></div>
          <h3 class="acct-card-h ev-name">${e(name || (isOwner ? 'Your environment' : 'Team environment'))}</h3>
          <p class="ev-owner adm-muted">${e(t.ownerEmail || '')}</p>
        </div>
        <div class="ev-actions">
          ${(me.role === 'owner' || me.role === 'admin') && (phase === 'READY' || phase === 'SUSPENDED') ? iconBtn('export', 'download', 'Download everything in this environment as one file') : ''}
          ${refreshCtl()}
        </div>
      </div>
      ${phase === 'READY' || phase === 'SUSPENDED' ? `
      ${laneSwitchHtml(t)}
      <div class="use-row ev-meter">
        <div class="use-head">
          <span class="use-name">Storage ${whereTag}</span>
          <span class="use-val">${e(used > 0 && used < 0.05 * 1024 ** 3 ? bytesFmt(used) : gb(used))} / ${e(gb(limit))}</span>${isOwner ? `<button class="ev-more" type="button" data-acct-section="subscription" data-tip="Storage grows with the plan, and with the storage add-on on the User plan">More storage</button>` : ''}
        </div>
        <div class="use-track"><div class="use-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
      </div>
      ${bw ? `
      <div class="use-row ev-meter">
        <div class="use-head">
          <span class="use-name">Bandwidth this month${bw.readAt ? ` <span class="acct-tag" title="${paidTier ? "Read by the platform from the storage account's own metric, once a night, and every hour near the allowance." : 'Counted by the platform once a night.'}">as of ${e(D.fmtDate(bw.readAt))}</span>` : ''}</span>
          <span class="use-val">${e(bwUsed > 0 && bwUsed < 0.05 * 1024 ** 3 ? bytesFmt(bwUsed) : gb(bwUsed))} / ${e(gb(bwLimit))}</span>${bwLink ? `<a class="ev-more" href="#account?section=subscription&amp;card=bandwidth" data-acct-section="subscription" data-acct-card="bandwidth" data-tip="This month by site, pay as you go, and the past months">Bandwidth details</a>` : ''}
        </div>
        <div class="use-track"><div class="use-fill ${bwCls}" style="width:${bwPct.toFixed(1)}%"></div></div>
      </div>
      ${bw.paused ? `<p class="acct-error ev-note">${paidTier
        ? `Your published sites are paused: they served the month's bandwidth allowance. Every file is kept, and they are served again on the first of next month. ${bwLink ? 'Bandwidth details says when they clear and how to bring them back now.' : 'The account owner can bring them back now with pay as you go on Billing.'}`
        : `Your free site is paused: it served this month's ${e(gb(bwLimit).replace(/\.0 GB$/, ' GB'))}. Every file is kept, and it is back on the first of next month. A paid plan brings it back now, with 10 GB or more a month.`}</p>`
        : bwPct >= 80 ? `<p class="acct-card-note ev-note">Near the month's bandwidth allowance. At the allowance ${paidTier ? 'the published sites pause until the first of next month, unless pay as you go is on' : 'your free site pauses until the first of next month, and a paid plan keeps it up'}. Nothing is deleted.</p>` : ''}
      ${bw.forecast ? forecastHtml(bw.forecast, { compact: true, label: bw.forecast.site || '' }) : ''}` : ''}
      ${pct >= 70 ? `<p class="acct-card-note ev-note">${pct >= 95 ? 'Almost full.' : 'Filling up.'} A write past the allowance plus ${e(gb(s.graceBytes || Math.ceil(limit * 0.1)))} of grace is refused; nothing is ever deleted to make room.</p>` : ''}
      <span class="ev-status" id="evExportStatus" aria-live="polite"></span><p class="acct-error" id="evExportError" hidden></p>
      ${phase === 'SUSPENDED' ? `<p class="acct-error ev-note">This environment is paused${t.suspendReason === 'closed' ? ' because the account was closed' : ' because the subscription ended'}. Everything in it can still be read and downloaded, nothing new can be written.${t.keepUntil ? ` It is kept until ${e(D.fmtDate(t.keepUntil))}, then removed.` : ''}${t.suspendReason === 'closed' ? '' : ' Restore a paid plan on Billing and it resumes exactly as it was.'}</p>` : ''}` : ''}
      ${stalled ? `
      <p class="acct-card-note ev-note">${phase === 'PROVISIONING'
        ? `Setup started and did not finish${t.provisionNote ? `: ${e(t.provisionNote)}` : ''}. It completes on its own within minutes; ${isOwner ? 'you can also finish it now.' : 'the owner can also finish it now.'}`
        : `No storage has been set up for this team yet. ${isOwner ? 'It happens on its own when a paid invoice settles; you can also start it now.' : 'The owner starts it, or it happens when their invoice settles.'}`}</p>
      ${isOwner ? `<div class="acct-actions-row">${leadBtn('provision', 'database', phase === 'PROVISIONING' ? 'Finish setup' : 'Set up storage', '', 'btn-primary')}</div>` : ''}
      <p class="acct-error" id="evProvError" hidden></p>` : ''}
    </section>`;
}

/* ---------- data (2026-09-19: everything the environment holds is readable from its page) ---------- */

// THE DATA CARD'S OWN HELPERS (2026-11-03, the build plan F-B): the Visuals view's counts (dataVisuals.js) and the words
// for who sees a table and who changes its rows (dataPolicy.js). Imported here, beside the card, so this region stays
// one hunk (a parallel build edits the Mail card and the import block at the top).
import { visualsOf, visualsHtml, UNITS, LOAD_ALL_CAP } from './dataVisuals.js';
import { policyOf, formOf, tableCanRead, tableCanWrite, readSentence, writeSentence, tableLine, levelOptions, filledBy, formFedSentence, lockWords, refusalWords, policySaveWords, writeLevelOf, writeRaised, raisedWords, closedTableWords, sharedLanesWords } from './dataPolicy.js';
// who decides each install, as the server says it (the one read below, shared with the Mail card), and the refusal's own words
import { decisionsOf, mayDecideRow, cannotDecideWords, scopeWords } from './approvalGroups.js';

/* THE OPEN TABLE (2026-12-25): all the card knows of it, in one object made new for each table opened, so an answer to a table
 * the person has left writes nowhere. rows (null until read), and the key the next page goes on from (after); out: the read that
 * is out, 'open' its first page, 'more' the next, 'again' as many as are here, 'all' the rest; note: why it was not read, over
 * the rows, failed when there is nothing of it to show, moreNote at the button that asked for more. row: the key of the row open
 * in place of the list; apart: that row, when it is not among the rows read; asking: its removal is being asked; place: puts the
 * list back where the row stood (from: the same for the list of tables). said: what the last press on a row did; sent: the
 * decision or removal that is out; changed: the rows a press changed while a read of them was out. naming: its other name while
 * the owner types it or its rows go over ({ to, busy, moved, error }). */
const PAGE = 50;
function noTable(table = '') { return { table, rows: null, after: '', out: '', note: '', failed: false, moreNote: '', row: '', apart: null, asking: false, place: null, from: null, said: null, sent: null, naming: null, dropping: null, changed: new Map() }; }
/** The listing's entry for the open table (its count, its policy, its canRead/canWrite); null before the listing answers. */
function currentTable() { return (ev.tables || []).find(t => t.table === ev.data.table) || null; }
/** The Visuals view's choices: the period and the field to count by; the field clears when another table opens (openTable). */
function visState() { return ev.vis || (ev.vis = { unit: 'day', field: '' }); }
/** A read or write the server refused by the table's policy, in words; else the server's own sentence, else the fallback. */
function dataRefusal(ex, fallback) { return refusalWords(ex?.data?.code, ex?.data, formOf(currentTable())) || ex?.data?.error || D.friendlyError(ex, fallback); }

/* WHO DECIDES, AS THE SERVER SAYS IT (2026-11-03, the contract cross-check 0.9, 0.10, 1.4): GET v1/environment/approvals, ONE read
 * per load, shared by the Mail card (who decides a form's waiting rows: the group's deciders, the ACTIVE team only) and this card
 * (Approve and Reject on a row that names its install: the group's canDecide, the install's own approvers or the scope, never the
 * table's write level). A lane whose groups carry neither, or a refusal (the older route opens at member), leaves the map empty
 * and both cards read as before (approvalGroups.js decisionsOf, mayDecideRow). A read for a lane left meanwhile is dropped.
 * The Mail card reads it again after a Save that changes who decides (mailContext reloadDecisions); an older read that
 * lands after a newer one is dropped too, so the answer from before that Save never lands last. */
let decisionsSeq = 0;
async function loadDecisions() {
  const lane = ev.lane;
  const seq = ++decisionsSeq;
  let d = null;
  try { d = await D.apiFetch(url(`${ENV_URL}/approvals`)); } catch { d = null; }
  if (ev.lane !== lane || seq !== decisionsSeq) return;
  ev.decisions = decisionsOf(d);
  decisionsArrived();
  if (document.getElementById('evData')) paintData();
}

const dataHost = () => document.getElementById('evData');
let dataShown = '';   // what the card last drew: its table, its row or its view
/** Draws the card: what is typed, the keyboard and, where the same table is drawn again, how far it was scrolled sideways stay. */
function paintData() {
  bindDataActions();
  const h = dataHost();
  if (!h) return;
  const shows = [ev.data.table, ev.data.row, dataView()].join('\n'), write = () => { h.innerHTML = dataHtml(); };
  keepKeyboard(h, () => keepTyped(h, () => (shows === dataShown ? keepSideways(h, write) : write())));
  dataShown = shows;
}
/* THE CARD'S OWN LISTENERS (2026-11-03): the Visuals period and field, Load all, and the owner's access choices. Bound once,
 * beside the card, so the section's dispatcher (bindEnvironmentActions) stays one hunk for the parallel Mail card build; the
 * dispatcher lets an action it does not know fall through, so these names never collide with it. */
function bindDataActions() {
  if (bindDataActions._bound) return;
  bindDataActions._bound = true;
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-env-action]');
    if (!btn) return;
    const a = btn.dataset.envAction;
    if (a === 'data-unit') { visState().unit = UNITS.includes(btn.dataset.unit) ? btn.dataset.unit : 'day'; paintData(); }
    else if (a === 'data-load-all') void readRows('all');
    else if (a === 'rows-in') { ev.rowsIn = { open: true, table: '', rows: null, place: rowsPlace() }; paintData(); }
    else if (a === 'rows-in-close') { ev.rowsIn = null; paintData(); }
    else if (a === 'rows-in-go') void sendRowsIn();
    // the button stays where it was pressed (its neighbour slid under the mouse and its tip lay over the question); a second press keeps the table
    else if (a === 'data-drop' && !ev.data.dropping) { ev.data.naming = null; ev.data.dropping = {}; paintData(); focusFirst(dataHost(), ['[data-env-action="data-drop-close"]']); }
    else if ((a === 'data-drop' || a === 'data-drop-close') && !ev.data.dropping?.busy) { ev.data.dropping = null; paintData(); focusFirst(dataHost(), ['[data-env-action="data-drop"]']); }
    else if (a === 'data-drop-go') void dropTable();
    else if (a === 'data-name') { ev.data.dropping = null; ev.data.naming = { to: tableWord(ev.data.table) }; paintData(); const i = document.getElementById('evTableName'); i?.focus(); i?.select(); }
    else if (a === 'data-name-close') { ev.data.naming = null; paintData(); focusFirst(dataHost(), ['[data-env-action="data-name"]']); }
    else if (a === 'data-name-go') void giveName();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-table-name-to]')) { e.preventDefault(); void giveName(); } });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || typeof t.matches !== 'function') return;
    if (t.matches('[data-rows-file]')) return void takeRowsFile(t.files?.[0]);
    if (t.matches('[data-rows-table]') && ev.rowsIn) { ev.rowsIn.table = sameTable(tableWord(t.value), ev.tables); paintData(); return; }
    if (t.matches('[data-table-name-to]') && ev.data.naming) { ev.data.naming.to = t.value = tableWord(t.value); return; }
    if (t.matches('[data-rows-key]') && ev.rowsIn) { ev.rowsIn.key = String(t.value || ''); paintData(); return; }
    if (t.matches('[data-vis-field]')) { visState().field = String(t.value || ''); paintData(); return; }
    if (t.matches('[data-policy-level]')) return void setTablePolicy({ [t.dataset.policyLevel]: String(t.value || '') });
    if (t.matches('[data-policy-switch]')) return void setTablePolicy({ studioWrite: !!t.checked });
  });
}
/* BRING ROWS IN (PO-0213, 2026-12-26): the file is read here, shown, and sent row by row on the press (rowsIn.js); a table it names that is there is read for its keys first */
const rowsPlace = () => [ev.teamId, ev.lane, ev.view?.tenant?.environmentId].join('\n');   // a file chosen in one environment never goes into another
async function takeRowsFile(file) {
  const s = ev.rowsIn; if (!s || !file) return;
  try { const got = rowsOfFile(await file.text(), file.name); Object.assign(s, got, { name: file.name, table: s.table || sameTable(tableWord(file.name.replace(/\.[^.]+$/, '')), ev.tables), error: '', out: null }); }
  catch (ex) { Object.assign(s, { rows: null, out: null, error: ex?.message || 'That file could not be read.' }); }
  if (ev.rowsIn === s) paintData();
}
async function sendRowsIn() {
  const s = ev.rowsIn; if (!s?.rows || s.busy || !s.table) return; if (s.place !== rowsPlace()) { ev.rowsIn = null; return paintData(); }
  const current = captureResourceRead(), table = s.table, rows = withKeys(s.rows, s), known = new Set();
  Object.assign(s, { busy: true, done: 0, total: rows.length, error: '', out: null }); paintData();
  try {
    if ((ev.tables || []).some(t => t.table === table)) { let after = ''; do { const d = await D.apiFetch(url(`${ENV_URL}/data/${encodeURIComponent(table)}`, { limit: 1000, after })); if (!current(d)) return; for (const i of d.items || []) known.add(i.key); after = d.nextAfter || ''; } while (after); }
    s.out = await bringRows(rows, { known, step: k => { s.done = k; if ((k % 10 === 0 || k === rows.length) && ev.rowsIn === s) paintData(); },
      put: r => { if (!current()) throw Object.assign(new Error('You moved to another environment. Nothing more was written.'), { status: 409 }); return D.apiFetch(url(rowUrl(table, r.key)), { method: 'PUT', body: body({ value: r.value }) }); } });
  } catch (ex) { s.error = ex?.data?.error || D.friendlyError(ex, 'The rows could not be brought in.'); }
  s.busy = false; if (!current()) return;
  await readTables({ keep: true }); if (ev.rowsIn === s) paintData();
}
/** The open table under another name (rowsIn.js renameTable): the listing is read again and the table opens under it, with what came along said over its rows. */
async function giveName() {
  const o = ev.data, going = currentTable()?.renamingTo || '', s = o.naming || (going ? (o.naming = { to: going }) : null); if (!s || s.busy || !mayRename()) return;
  const box = document.getElementById('evTableName'), to = going || tableWord(box?.value ?? s.to), inScope = captureResourceRead(); if (box && to) box.value = to; if (to === o.table) { o.naming = null; return paintData(); }
  Object.assign(s, { to, error: to ? '' : 'Give it a name: letters, digits, dots and dashes.' }); if (!to) return paintData();
  Object.assign(s, { busy: true, moved: 0 }); paintData();
  try {
    const r = await renameTable({ step: k => { s.moved = k; if (ev.data === o) paintData(); }, ask: async () => { const d = await D.apiFetch(url(tableUrl(o.table)), { method: 'PUT', body: body({ name: to }) }); return inScope(d) ? d : null; } });
    if (!r) return; await readTables({ keep: true }); if (ev.data !== o) return paintData();
    const read = openTable(r.table); ev.data.said = { key: '', text: `${o.table} is called ${r.table} now. ${countWord(r.moved, 'row', 'rows')} came along.` }; paintData(); return void read;
  } catch (ex) {
    s.busy = false; if (!inScope()) return; s.error = ex?.sessionInvalidated ? '' : ex?.data?.error || (ex?.status ? D.friendlyError(ex, 'The table could not be renamed.') : ex?.message || 'The table could not be renamed.');
    await readTables({ keep: true }); if (ev.data === o) paintData();
  }
}
/** The open table goes with its rows (rowsIn.js deleteTable), after its question: the list is read again and says what went. */
async function dropTable() {
  const o = ev.data, going = !!currentTable()?.deletingSince, s = o.dropping || (going ? (o.dropping = {}) : null); if (!s || s.busy || !mayRename()) return;
  const inScope = captureResourceRead(), table = o.table; Object.assign(s, { busy: true, gone: 0, error: '' }); paintData();
  try {
    const r = await deleteTable({ step: k => { s.gone = k; if (ev.data === o) paintData(); }, ask: async () => { const d = await D.apiFetch(url(tableUrl(table)), { method: 'DELETE', body: body({ confirm: table }) }); return inScope(d) ? d : null; } });
    if (!r) return; if (ev.data === o) ev.data = noTable(); await readTables({ keep: true });
    if (!ev.data.table) ev.data.said = { key: '', text: `${r.table} is deleted, with ${r.deleted === 1 ? 'its one row' : `all ${countWord(r.deleted, 'row', 'rows')}`}.` }; paintData();
  } catch (ex) {
    s.busy = false; if (!inScope()) return; s.error = ex?.sessionInvalidated ? '' : ex?.data?.error || (ex?.status ? D.friendlyError(ex, 'The table could not be deleted.') : ex?.message || 'The table could not be deleted.');
    await readTables({ keep: true }); if (ev.data === o) paintData();
  }
}
/** An admin, an agent or the owner, in an environment that takes changes, on a table whose rows they may change and no module fills (the module finds it by its name). */
const mayRename = () => ['owner', 'admin', 'agent'].includes(myRole()) && !paused() && !!policyOf(currentTable()) && tableCanWrite(currentTable(), false) && !formOf(currentTable());
/** Each policy the owner saved, numbered (table -> { seq, policy }, setTablePolicy): a read of the listing out when it landed keeps it (readTables). */
let policySaves = 0;
const policySaved = new Map();
/* The listing: each table with its count when known, and (once the backend answers them, 2026-11-03 D10) its policy
 * { read, write, formFed, studioWrite }, its owner { installId, label } and this caller's canRead / canWrite. ONE read of
 * GET v1/environment/data. `keep`: a read that fails leaves the listing the card already holds (a Refresh on an open table
 * never empties the library under it) and says why above it. */
async function readTables({ keep = false } = {}) {
  // a policy the owner saved while this read was out is newer than what the read holds (the review of 2026-11-03: the
  // listing could land after the switch's PUT and put the policy from before it back): the saved one stays on its table
  const since = policySaves, current = captureResourceRead();
  try {
    const d = await D.apiFetch(url(`${ENV_URL}/data`));
    if (!current(d)) return;
    const list = d.tables || [];
    for (const t of list) { const s = t && policySaved.get(t.table); if (s && s.seq > since) t.policy = s.policy; }
    ev.tables = list;
    ev.tablesNote = '';
  } catch (ex) {
    if (!current()) return;
    if (!keep || !Array.isArray(ev.tables)) ev.tables = [];
    ev.tablesNote = ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Could not list the tables.'));
  }
}
async function loadTables() {
  bindDataActions();
  await readTables();
  paintData();
  // A DEEP LINK TO A TABLE AND A ROW (2026-11-02): the Approvals section's Open, or the Mail card's table link, leaves a note;
  // the table opens and the row with it, instead of the library the person then has to walk
  let want = null;
  try { want = JSON.parse(sessionStorage.getItem('pragoptics_open_table') || 'null'); sessionStorage.removeItem('pragoptics_open_table'); } catch { want = null; }
  if (want && Object.hasOwn(want, 'environment') &&
      (!want.environment || want.environment !== ev.view?.tenant?.environmentId || want.lane !== LANE || want.area !== ev.lane || ev.resourceTeam !== ev.teamId)) {
    ev.data.note = 'This table belongs to a different environment or work area. Open it from that environment.';
    D.showError('evError', ev.data.note); return;
  }
  const wanted = want && want.table ? (ev.tables || []).find(t => t.table === want.table) : null;
  if (want?.environment && !wanted) {
    ev.data.note = ev.tablesNote || 'This table is unavailable in the selected environment.';
    D.showError('evError', ev.data.note);
  } else if (wanted) await openData(want.table, want.row);
  // the page's own Refresh with a table open reads its rows again too
  else await Promise.all([ev.data.rows && readRows('again'), ev.data.apart && readRow(ev.data.row)]);
}

/* ---------- the open table's rows ---------- */

const tableUrl = table => `${ENV_URL}/data/${encodeURIComponent(table)}`;
const rowUrl = (table, key) => `${tableUrl(table)}/${encodeURIComponent(key)}`;
/**
 * Reads rows of the open table, the newest first, one read at a time (byKey: the service said it is too long to sort by time). The next rows are added to the ones there as they come. A read from the
 * start takes their place once all of it has come: a Refresh that fails leaves the rows on screen, and what a press changed
 * meanwhile is newer than what the read holds.
 */
async function readRows(how) {
  const o = ev.data, inScope = captureResourceRead(), mine = d => ev.data === o && inScope(d);
  if (!o.table || o.out) return;
  const start = how === 'open' || how === 'again', want = how === 'all' ? LOAD_ALL_CAP : how === 'again' ? Math.max(PAGE, o.rows?.length || 0) : PAGE + (start ? 0 : o.rows.length);
  Object.assign(o, { out: how, note: '', moreNote: '' });
  if (start) o.changed.clear();
  paintData();
  let rows = start ? [] : o.rows, after = start ? '' : o.after;
  try {
    do {
      const d = await D.apiFetch(url(tableUrl(o.table), { values: 1, order: 'newest', limit: Math.min(500, want - rows.length), after }));
      if (!mine(d)) return;
      o.byKey = d.order === 'key';
      after = d.nextAfter || '';
      rows = [...(start ? rows : o.rows), ...(d.items || [])];
      if (!start) Object.assign(o, { rows, after });
    } while (after && rows.length < want);
    if (start) Object.assign(o, { rows: rows.flatMap(r => (o.changed.has(r.key) ? [o.changed.get(r.key)].filter(Boolean) : [r])), after, failed: false });
  } catch (ex) {
    if (!mine()) return;
    // a table the policy keeps from this role (2026-11-03 D10, TABLE_READ_DENIED) says who may see it, in words
    const words = ex?.sessionInvalidated ? '' : dataRefusal(ex, start ? 'Could not read that table.' : 'Could not read the next rows.');
    if (!start) o.moreNote = words;
    else {
      o.note = words;
      // a read that failed is not an empty table: the card shows the refusal and never "This table is empty". The rows of a table this role may no longer read go with it
      if (!o.rows || ex?.data?.code === 'TABLE_READ_DENIED') Object.assign(o, { rows: [], after: '', failed: true, row: '', apart: null });
    }
  }
  o.out = '';
  paintData();
}
/* REFRESH ON AN OPEN TABLE (2026-11-03, the live pass, defect 3: the override switch appeared only after a full reload once
 * the first submission marked the table). The rows AND the listing: one read of GET v1/environment/data beside the rows, so
 * a table a form began to fill since the page loaded (its policy's formFed, set at its first public submission) shows its
 * lock words and, to the owner, the switch; its canRead and canWrite are read again with it. The table stays open, its rows
 * stay on screen meanwhile and the view stays (Table, Cards or Visuals, and the Visuals field picked). */
let tablesReading = null;
/** The listing read again under the card; asked for twice at once, it is read once. */
const tablesAgain = () => (tablesReading ||= readTables({ keep: true }).finally(() => { tablesReading = null; }));
async function reloadTable() {
  ev.data.said = null;
  await Promise.all([tablesAgain(), readRows('again')]);
  paintData();
}

/** Opens a table on its first rows; `from` puts the list of tables back where the table stood in it. */
function openTable(table, from = null) {
  ev.data = Object.assign(noTable(table), { from }); ev.policyNote = '';
  if (ev.vis) ev.vis.field = '';
  const read = readRows('open');
  showTop(dataHost());
  focusFirst(dataHost(), ['[data-env-action="data-close"]']);
  return read;
}
/** The list of tables again, the table that was open standing where it stood. */
function closeTable() {
  const { table, from } = ev.data;
  ev.data = noTable(); paintData();
  const open = dataHost()?.querySelector(`[data-env-action="data-open"][data-table="${CSS.escape(table)}"]`);
  if (from && open) from(open.closest('.ev-tbl')); else showTop(dataHost());
  open?.focus({ preventScroll: true });
}

/** The row that is open: among the rows read, else the one read by itself. */
function openedRow() { const o = ev.data; return (o.rows || []).find(r => r.key === o.row) || (o.apart?.key === o.row ? o.apart : null); }
const shapeOf = o => rowShape(o.rows?.length ? o.rows : [o.apart].filter(Boolean));
const lineOf = key => dataHost()?.querySelector(`.ev-row[data-row="${CSS.escape(key)}"]`);
/** A row opened from the list, in place of it: its name and Back come into view, wherever in the list it stood. */
function openRow(key) {
  Object.assign(ev.data, { place: placeOf(lineOf(key)), row: key, asking: false, said: null });
  paintData(); showTop(dataHost());
  focusFirst(dataHost(), ['[data-env-action="data-row-back"]']);
}
/** The list again: the row that was open, or what is said in the place of one now gone, stands where it stood in the window. */
function showList(said = null) {
  const o = ev.data, { row: key, place } = o;
  // an answer about another row, come while this one was open, is said now, under that row
  Object.assign(o, { row: '', apart: null, asking: false, place: null, said: said || (o.said?.key === key ? null : o.said) });
  if (!o.rows) { void readRows('open'); return; }   // a link opened the row by itself: its table is read now
  paintData();
  const host = dataHost(), at = lineOf(key) || host?.querySelector('[data-row-said]');
  if (place && at) place(at); else showTop(host);
  const next = o.rows[o.rows.findIndex(r => r.key === said?.after) + 1];
  focusFirst(host, [...[key, next?.key].filter(Boolean).map(k => `.ev-row[data-row="${CSS.escape(k)}"] button`), '[data-env-action="data-close"]']);
}

/** Writes a row where it stands, among the rows read or open by itself; null takes it away. `ours`: a press changed it, so a read that is out holds an older one. */
function setRow(key, row, { ours = false } = {}) {
  const o = ev.data;
  if (ours) o.changed.set(key, row);
  if (o.rows?.some(r => r.key === key)) o.rows = o.rows.flatMap(r => (r.key !== key ? [r] : row ? [row] : []));
  else if (o.row === key) o.apart = row;
}
/** A row that is no longer in the table: the list takes its place, and says so where it stood. */
function rowGone(key, said) {
  const o = ev.data, at = (o.rows || []).findIndex(r => r.key === key), gone = { key, after: at > 0 ? o.rows[at - 1].key : '', ...said };
  setRow(key, null, { ours: true });
  if (o.row === key) showList(gone); else { o.said = gone; paintData(); }
}
const goneWords = () => ({ bad: true, text: `That row is no longer in ${ev.data.table}.` });
/** One row as the service has it now, by its key: one a link named, wherever in its table it stands, or one that changed under a press. Answers the words of a read that failed. */
async function readRow(key) {
  const o = ev.data, inScope = captureResourceRead(), was = o.changed.get(key);
  let row = null, failed = null;
  try { row = await D.apiFetch(url(rowUrl(o.table, key))); } catch (ex) { failed = ex; }
  if (ev.data !== o || !inScope(row) || o.changed.get(key) !== was) return '';
  if (failed && failed.status !== 404) return failed.sessionInvalidated ? '' : dataRefusal(failed, 'Could not read that row.');
  if (row) { setRow(key, row); paintData(); } else rowGone(key, goneWords());
  return '';
}
/**
 * A table, and in it the row a link named: the one way in for every sender (Approvals, Home, the Mail card, Documents, Import, a
 * Live Agent's card, the note read as the card loads). The row is read by its key, wherever in the table it stands (until
 * 2026-12-25 it was looked for among the first fifty, and a link to any other showed the list); rows already read stay for Back.
 */
async function openData(table, row = '') {
  setOpen('environment:data', true);
  const wanted = (ev.tables || []).find(t => t.table === table);
  // a table this role cannot read is not opened (it would read as empty): the card says who sees it (2026-11-03, 1.3)
  const arrive = () => showTop(dataHost(), { within: .2 });
  if (wanted && !tableCanRead(wanted)) { ev.data = Object.assign(noTable(), { note: closedTableWords(wanted) }); paintData(); arrive(); return; }
  if (!row) { await openTable(table); arrive(); return; }
  if (ev.data.table !== table) { ev.data = noTable(table); ev.policyNote = ''; if (ev.vis) ev.vis.field = ''; }
  const key = String(row);
  Object.assign(ev.data, { row: key, apart: null, asking: false, place: null, note: '', said: null });
  paintData(); arrive();
  focusFirst(dataHost(), ['[data-env-action="data-row-back"]']);
  const o = ev.data, words = await readRow(key);
  if (ev.data !== o || o.row !== key) return;
  if (words) { const said = { key, bad: true, text: words }; if (openedRow()) { o.said = said; paintData(); } else showList(said); }
  arrive();   // the cards above may have come in meanwhile and pushed this one down
}

/* The tables as a clean library (2026-10-30), not a raw grid: a table icon, the name, its row count
   when known, and — when the backend records an owner (the form/module that writes it) — grouped under
   that owner, so a site's data reads like its Files tree. No owner recorded yet -> one flat, readable
   list; it groups on its own the moment the owner tag ships. */
function dataLibraryHtml(tables) {
  const e = D.escapeHtml;
  // WHO CAN SEE THIS (2026-11-03, D10): under each table, who sees it, what fills it and whether it is locked (dataPolicy.js
  // tableLine); '' until the backend answers a policy, so today's list reads as before. A table this role may not read
  // is named and not opened: name-only, as the listing gives it.
  const rowOf = (t) => {
    const line = tableLine(t), open = tableCanRead(t);
    return `
    <div class="ev-tbl ${open ? '' : 'is-closed'}">
      <span class="ev-tbl-n">${ico(open ? 'database' : 'lock', 16)}<span class="ev-tbl-name">${e(t.table)}</span>${t.count != null ? `<span class="adm-muted">· ${e(countWord(t.count, 'row', 'rows'))}</span>` : ''}</span>
      <span class="ev-tbl-meta">${t.updatedAt ? e(D.fmtDate(t.updatedAt)) : ''}</span>
      ${open ? leadBtn('data-open', 'database', 'View rows', `data-table="${e(t.table)}"`) + studioResourceAction('table', t.table) : ''}
      ${line ? `<span class="ev-tbl-who">${e(line)}</span>` : ''}
    </div>`;
  };
  const owners = {};
  for (const t of tables) { const k = (t.owner && t.owner.label) ? String(t.owner.label) : ''; (owners[k] = owners[k] || []).push(t); }
  const keys = Object.keys(owners);
  const grouped = keys.filter(Boolean).length && keys.length > 1;
  if (!grouped) return `<div class="ev-tbls">${tables.map(rowOf).join('')}</div>`;
  keys.sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b));
  return keys.map(k => `<p class="hm-group">${k ? e(k) : 'Other'}<span class="adm-muted"> ${owners[k].length}</span></p><div class="ev-tbls">${owners[k].map(rowOf).join('')}</div>`).join('');
}

/* TABLE, CARDS OR VISUALS (2026-11-02, Cameron, on the open breakins table: "it is not showing me the break in unless i
 * click it. its not a table view, its a card view. i want both, with table view as the default"; 2026-11-03 D9: "table +
 * cards + visuals/analytics atop any data, first-class"). Table and Cards are the panel's one list (dataRows.js), Visuals
 * counts the rows loaded (dataVisuals.js). The choice is kept on this browser, one for every table. */
const DATA_VIEW_KEY = 'pragoptics_data_view';
const isView = v => ROW_VIEWS.some(([value]) => value === v);
function dataView() { try { const v = localStorage.getItem(DATA_VIEW_KEY); return isView(v) ? v : 'table'; } catch { return 'table'; } }
function setDataView(v) { try { localStorage.setItem(DATA_VIEW_KEY, isView(v) ? v : 'table'); } catch { /* the default then */ } }

/* WHAT A PERSON MAY DO TO A ROW, as the service will answer them.
 * Approve and Reject on a row that waits (2026-11-02, the mailer plan step 3: "a pending review gets Approve and Reject on its
 * row in your Data card; without it the review flow stops at the team's inbox"): any table whose rows carry a status of pending
 * gets the two. A row that names its install is decided through the approvals route, so the server's canDecide for that install
 * answers when the lane gives it (2026-11-03, 1.4: the install's own approvers or the scope, never the write level;
 * mayDecideRow); else the table's own canWrite, against its write level (2026-11-03 D10), else the role's.
 * Remove (2026-11-08) asks for the table's write level. Removing a row that waits is refusing it, which the service allows to
 * the people who decide it and nobody else; a decided row of a table a form fills stays until the owner allows rewriting.
 * A paused environment (SUSPENDED) has none of them: every write in it is refused. */
const REWRITE_WORDS = 'Let rows be rewritten by hand or by the studio';
function rowRights(row) {
  const t = currentTable(), pol = policyOf(t), write = tableCanWrite(t, canWrite()), waits = statusOf(row) === 'pending';
  if (paused()) return { decide: false, remove: false, why: waits ? 'This environment is paused: nothing in it can be changed.' : '' };
  const decide = waits && mayDecideRow(row.value, ev.decisions, write), stays = !waits && !!(pol && pol.formFed && !pol.studioWrite);
  const group = waits && !decide ? ev.decisions?.get(String(row.value?.installId || '')) : null;
  return { decide, remove: write && (waits ? decide : !stays), why: group ? cannotDecideWords(group) : !write || !stays ? '' : myRole() === 'owner' ? `To remove it, turn on “${REWRITE_WORDS}” above the rows.` : 'Only the owner can let this row be removed.' };
}
/**
 * One change to the row that is open, out and answered: send(row, name) resolves to what is said and the row as it is now, null
 * when it is gone. The answer is written where the row stands, in the rows read or by itself, and is said at the row's buttons;
 * under its line in the list when the person has gone back there. A refusal is said there too, and where it says that what
 * the card knew is old, that is read again: the row, the table's policy, or who decides.
 */
async function changeRow(what, send, fallback) {
  const o = ev.data, row = openedRow(), inScope = captureResourceRead();
  if (!row || o.sent) return;
  const { key } = row, name = rowName(row, shapeOf(o)), same = d => ev.data === o && inScope(d);
  Object.assign(o, { sent: { key, what }, said: null }); paintData();
  try {
    const [text, next, d] = await send(row, name);
    if (!same(d)) return;
    o.sent = null;
    if (!next) { rowGone(key, { text }); return; }
    setRow(key, next, { ours: true });
    o.said = { key, text }; paintData();
  } catch (ex) {
    if (!same()) return;
    o.sent = null;
    const data = ex?.data || {}, { code = '', state } = data;
    if (code === 'ROW_GONE') { rowGone(key, goneWords()); return; }
    // TABLE_WRITE_DENIED / TABLE_FORM_FED / TABLE_READ_DENIED (2026-11-03 D10, D11) get the policy's words (dataRefusal)
    o.said = ex?.sessionInvalidated ? null : { key, bad: true, text: code === 'SCOPE_REQUIRED' ? scopeWords(data) : code === 'ALREADY_DECIDED' && state ? `Already ${state}${data.decidedAt ? ` on ${D.fmtDate(data.decidedAt)}` : ''}.` : dataRefusal(ex, fallback) };
    const old = code === 'ALREADY_DECIDED' || code === 'ROW_CHANGED' || code.startsWith('TABLE_');
    if (old || code === 'SCOPE_REQUIRED') o.asking = false;
    paintData();
    if (old) await Promise.all([readRow(key), ...(code.startsWith('TABLE_') ? [tablesAgain().then(paintData)] : [])]);
    else if (code === 'SCOPE_REQUIRED') await loadDecisions();
  }
}
/** THE ONE DECISION (2026-11-02, backend auth/approvals.js): a row the public door wrote carries its install, so the decision goes
 * through the approvals route (the scope, the row's version, the index, the audit); an older row with no install falls back to
 * the raw write of its value with the new status, which the server guards with the same scope and, by the version sent with it
 * (etag, 2026-12-25), refuses when the row is not the one on the screen any more (ROW_CHANGED). */
function decideRow(status) {
  return changeRow(status, async (row, name) => {
    const v = row.value && typeof row.value === 'object' && !Array.isArray(row.value) ? row.value : { value: row.value }, said = `${name} is ${status}.`;
    if (v.installId) {
      const d = await D.apiFetch(url(`${ENV_URL}/approvals/${encodeURIComponent(v.installId)}/${encodeURIComponent(row.key)}`), { method: 'POST', body: body({ decision: status }) });
      const { decidedAt = new Date().toISOString(), decidedBy } = d.decided || {};
      return [said, { ...row, size: null, etag: null, value: { ...v, status, decidedAt, ...(decidedBy ? { decidedBy } : {}) } }, d];
    }
    const value = { ...v, status, decidedAt: new Date().toISOString() };
    const d = await D.apiFetch(url(rowUrl(ev.data.table, row.key)), { method: 'PUT', body: body({ value, etag: row.etag }) });
    return [said, { ...row, value, size: d.size ?? null, etag: d.etag || null, updatedAt: d.updatedAt || row.updatedAt }, d];
  }, `The row could not be marked ${status}.`);
}
/* REMOVE A ROW FOR GOOD (2026-11-08, the Data card showed a row and gave Copy as JSON but no way to remove it): DELETE
 * v1/environment/data/{table}/{key}, after the word DELETE is typed under the question. Nothing is read again: the row
 * leaves the rows that are here. */
function removeRow() {
  const o = ev.data;
  if ((document.getElementById('evRowDelete')?.value || '').trim() !== 'DELETE') {
    o.said = { key: o.row, bad: true, text: 'Type DELETE in capitals to remove it.' }; paintData();
    document.getElementById('evRowDelete')?.focus({ preventScroll: true }); return;
  }
  return changeRow('removed', async (row, name) => {
    const d = await D.apiFetch(url(rowUrl(o.table, row.key)), { method: 'DELETE', body: body({ etag: row.etag }) });
    return [d.deleted === false ? `${name} was already gone.` : `${name} is removed.`, null, d];
  }, 'The row could not be removed.');
}
/** The question a removal asks, opened or put away; the keyboard on its box, or back on the bin. */
function askRemoval(on) {
  Object.assign(ev.data, { asking: on, said: null }); paintData();
  focusFirst(dataHost(), [on ? '#evRowDelete' : '[data-env-action="data-row-del-arm"]']);
}

/* WHO SEES IT, WHO CHANGES ROWS, AND THE OVERRIDE (2026-11-03, D10 and D11; Cameron: "you sure you want to do this, it
 * affects something that your website generates"). Under the open table's head: everyone reads the words; the owner gets
 * the two picks and, on a table a form fills, the one switch with its sentence. Nothing paints until the backend answers a
 * policy; a paused environment shows the owner the words only (nothing in it can be written). */
function accessHtml(t, pol) {
  const e = D.escapeHtml;
  const form = formOf(t);
  const filled = pol.formFed ? ` ${filledBy(form)}. ${lockWords(pol)}` : '';
  // the write level as the server enforces it: raised to the read level when that is higher (2026-11-03, 1.2)
  const writeNow = writeLevelOf(pol);
  if (myRole() !== 'owner' || paused()) return `<p class="ev-tbl-who is-head adm-muted">${e(`${readSentence(pol.read)} ${writeSentence(writeNow)}${filled}`)}</p>`;
  const busy = ev.policyBusy || '';
  const pick = (kind, value, label, opts = {}) => `<label class="ev-access-pick"><span>${label}</span><select class="acct-input acct-select ev-access-sel" data-policy-level="${kind}" aria-label="${label}" ${busy ? 'disabled' : ''}>${levelOptions(kind, opts).map(o => `<option value="${o.value}" ${o.value === value ? 'selected' : ''} ${o.disabled ? 'disabled' : ''}>${e(o.label)}</option>`).join('')}</select></label>`;
  const lock = pol.formFed ? `
      <label class="ev-switch" data-tip="${pol.studioWrite ? 'Lock the rows again: decided from Approvals, not rewritten' : 'Allow rows to be rewritten by hand or by the studio'}">
        <input type="checkbox" role="switch" data-policy-switch="studioWrite" ${pol.studioWrite ? 'checked' : ''} ${busy ? 'disabled' : ''} aria-label="${REWRITE_WORDS}">
        <span class="ev-switch-track" aria-hidden="true"><span class="ev-switch-thumb"></span></span>
        <span class="ev-switch-text">${busy === 'studioWrite' ? 'Saving…' : REWRITE_WORDS}</span>
      </label>
      <p class="acct-card-note ev-note">${e(formFedSentence(form))}</p>` : '';
  return `
    <div class="ev-tbl-access">
      <div class="ev-access-row">${pick('read', pol.read, 'Who sees it')}${pick('write', writeNow, 'Who changes rows', { below: pol.read })}${busy && busy !== 'studioWrite' ? '<span class="adm-muted">Saving…</span>' : ''}</div>
      ${writeRaised(pol) ? `<p class="lic-hint">${e(raisedWords())}</p>` : ''}
      ${ev.lane === 'sandbox' ? `<p class="lic-hint">${e(sharedLanesWords())}</p>` : ''}
      ${lock}
      ${ev.policyNote ? `<p class="acct-error">${e(ev.policyNote)}</p>` : ''}
    </div>`;
}
/** The owner's choice to the server: PUT v1/environment/data/{table} { read | write | studioWrite }; the listing's entry takes the answer. */
async function setTablePolicy(patch) {
  const { table } = ev.data, t = currentTable();
  if (!table || !t || ev.policyBusy || myRole() !== 'owner' || paused()) return;
  ev.policyBusy = Object.keys(patch)[0] || 'policy'; ev.policyNote = ''; paintData();
  try {
    const r = await D.apiFetch(url(`${ENV_URL}/data/${encodeURIComponent(table)}`), { method: 'PUT', body: body(patch) });
    const row = (ev.tables || []).find(x => x.table === table);
    const policy = r && r.policy && typeof r.policy === 'object' ? r.policy : { ...((row && row.policy) || {}), ...patch };
    if (row) row.policy = policy;
    policySaved.set(table, { seq: ++policySaves, policy });
  } catch (ex) {
    // the live backend answers 404 until the policy route lands: the card says so (the plan's degrade)
    ev.policyNote = ex?.sessionInvalidated ? '' : policySaveWords(ex?.status, ex?.data?.code, ex?.data?.error || D.friendlyError(ex, 'Could not save who sees this table.'));
  }
  ev.policyBusy = '';
  paintData();
}
/* VISUALS (2026-11-03, D9): the counts are of the rows loaded and say so in one line; Load all reads the rest, up to LOAD_ALL_CAP. */
function visualsBlock(rows, t) {
  const e = D.escapeHtml, vs = visState(), { after, out } = ev.data;
  const v = visualsOf(rows, { unit: vs.unit, field: vs.field });
  vs.field = v.field;   // the pick that holds (the default when nobody picked, or the picked field left the rows)
  const n = rows.length, total = t && t.count != null ? Number(t.count) : null;
  const line = !after ? `Counts of all ${countWord(n, 'row', 'rows')}.`
    : n >= LOAD_ALL_CAP ? `Counts of the first ${n} rows. The rest are not counted here.`
    : `Counts of the ${n} rows loaded${total != null && total > n ? ` of ${total}` : ''}.`;
  const loadAll = after && n < LOAD_ALL_CAP
    ? stateLead('data-load-all', 'download', 'Load all', { out: out === 'all', busyWord: 'Loading…', waiting: out ? 'Wait for the rows being read' : '' }, `data-tip="Read the rest of the rows, up to ${LOAD_ALL_CAP}, and count them too"`)
    : '';
  return `<div class="ev-vis-of"><span class="adm-muted">${e(line)}</span>${loadAll}</div>${moreNoteHtml()}${visualsHtml(v, { esc: e })}`;
}

/** The table that is open: who sees it and who changes its rows (accessHtml), then the rows. */
function openTableHtml() {
  const e = D.escapeHtml, o = ev.data, { rows, out, said } = o, t = currentTable(), pol = policyOf(t), view = dataView();
  const wait = out ? 'Wait for the rows being read' : '';
  // what a press did to a row with no line of its own here (the first one removed, one a link named) is said over the rows
  const over = said && !rows?.some(r => r.key === said.key || r.key === said.after) ? saidHtml(said) : '';
  // why the rows, or the list of tables read with them, could not be read: where the rows are, one reason said once
  const refused = [...new Set([o.note, ev.tablesNote].filter(Boolean))].map(dataNote).join('');
  const byKey = o.byKey && !pol?.formFed && view !== 'visuals' ? '<p class="acct-card-note ev-note">This table is too long to sort by time, so its rows come in the order of their keys.</p>' : '';
  const going = t?.renamingTo || '', naming = mayRename() && (o.naming || going) ? nameHtml(o.naming, o.table, going) : going ? `<p class="acct-card-note ev-note">This table is on its way to the name ${e(going)}. An admin or the owner finishes it here.</p>` : '', leaving = !!t?.deletingSince, dropping = mayRename() && (o.dropping || leaving) ? dropHtml(o.dropping, o.table, leaving) : leaving ? '<p class="acct-card-note ev-note">This table is being deleted. An admin or the owner finishes it here.</p>' : '';
  const next = () => `<div class="ev-rows-more">${stateLead('data-more', 'chevron', `Next ${PAGE} rows`, { out: out === 'more', busyWord: 'Reading…', waiting: wait })}${moreNoteHtml()}</div>`;
  return `
      <div class="ev-data-head">
        <button class="btn btn-sm ev-btn-ico" type="button" data-env-action="data-close">${ico('chevron')}<span>All tables</span></button>
        <span class="ev-name-cell">${e(o.table)}</span>
        <span class="act-row">${mayRename() && !o.naming && !going && !leaving ? iconBtn('data-name', 'edit', 'Rename this table') : ''}${mayRename() && !going && !leaving ? iconBtn('data-drop', 'trash', o.dropping ? 'Keep this table' : 'Delete this table', `aria-pressed="${!!o.dropping}"${o.dropping?.busy ? ' disabled' : ''}`, `is-risky${o.dropping ? ' is-on' : ''}`).replace(o.dropping ? / data-tip="[^"]*"/ : '', '') : ''}${stateIcon('data-reload', 'refresh', 'Reload the rows', { out: out === 'open' || out === 'again', busyWord: 'Reading the rows…', waiting: wait })}${studioTableAction(o.table)}</span>
      </div>${naming}${dropping}${pol ? accessHtml(t, pol) : ''}${refused}${over}${rows == null ? '<p class="acct-loading">Reading rows…</p>' : !rows.length ? (o.failed ? '' : '<p class="acct-empty">This table is empty.</p>')
    : rowsListHtml({ rows, shape: shapeOf(o), view, visuals: view === 'visuals' ? visualsBlock(rows, t) : '', said: said && { ...said, html: saidHtml(said) }, more: `${byKey}${o.after && view !== 'visuals' ? next() : ''}`, fmtDate: D.fmtDate })}`;
}
const dataNote = text => `<p class="acct-error ev-data-note">${D.escapeHtml(text)}</p>`;
const moreNoteHtml = () => (ev.data.moreNote ? `<p class="acct-error" role="alert">${D.escapeHtml(ev.data.moreNote)}</p>` : '');
/** The row that is open, in place of the list: what it is called and where it stands, then the row (dataRows.js). */
function openRowHtml() {
  const e = D.escapeHtml, o = ev.data, row = openedRow();
  const back = `<button class="btn btn-sm ev-btn-ico" type="button" data-env-action="data-row-back">${ico('chevron')}<span>${e(o.table)}</span></button>`;
  if (!row) return `<div class="ev-data-head">${back}</div><p class="acct-loading">Reading the row…</p>`;
  const name = rowName(row, shapeOf(o)), standing = rowStanding(row);
  const acts = rowActsHtml({ row, name, may: rowRights(row), sent: o.sent, asking: o.asking, said: o.said?.key === row.key ? o.said : null });
  return `<div class="ev-data-head">${back}<strong class="ev-label-main" data-row-name>${e(name)}</strong>${standing ? tagOf(standing) : ''}</div>${rowDetailHtml({ row, acts, fmtDate: D.fmtDate, bytes: bytesFmt })}`;
}

function dataHtml() {
  const e = D.escapeHtml, tables = ev.tables, o = ev.data;
  const summary = tables == null ? 'loading' : !tables.length ? 'no tables yet' : o.table ? `${e(o.table)}${o.rows && !o.failed ? ` · ${countWord(o.rows.length, 'row', 'rows')}${o.after ? '+' : ''}` : ''}` : countWord(tables.length, 'table', 'tables');
  // THE ROWS AS A TABLE (2026-11-02, Cameron: "our data doesnt show up as tables, its all blobs that have to be expanded
  // ... opening a table should open the rows so i can click in each to view the submissions"): tables -> rows -> row, each in
  // place of the one before, with a way back
  // rows brought from somewhere else (rowsIn.js), over the tables, for whoever may write
  if (ev.rowsIn && ev.rowsIn.place !== rowsPlace()) ev.rowsIn = null;
  const bring = tables == null || o.table || myRole() === 'viewer' ? '' : ev.rowsIn?.open ? rowsInHtml({ ...ev.rowsIn, tables: tables.map(t => t.table) }) : `<div class="act-row ev-rowsin-lead">${rowsInButton()}</div>`;
  const body = tables == null ? '<p class="acct-loading">Loading tables…</p>'
    : !tables.length ? '<p class="acct-empty">No data yet. The Studio, your site and your API keys write tables here; a connected supplier\'s products land in supplier_products.</p>'
    : !o.table ? dataLibraryHtml(tables) : o.row ? openRowHtml() : openTableHtml();
  return cardHtml({
    key: 'data', icon: 'database', title: 'Data', summary,
    explain: explainLink('environment', 'What the environment holds'),
    body: `${o.table && !o.row ? '' : [...new Set([ev.tablesNote, o.note].filter(Boolean))].map(dataNote).join('')}${!o.table && o.said?.text ? `<p class="acct-card-note ev-note" role="status">${e(o.said.text)}</p>` : ''}${bring}${body}`
  });
}

/* ---------- AI (2026-09-19): the switch, the credit, the lanes ---------- */

/* THE AI TAB (2026-11-02, Cameron: "AI should be its own tab. i have had enough of it being on the environment tab").
 * The same card, its switch, credit and budget desk, on a section of its own; it reads the environment in view the way
 * the Environment tab does and always speaks of the live lane, where AI runs. */
const AI_LANE = 'live';
export async function renderAi(main, deps) {
  D = deps;
  ev.ai = null; ev.aiNote = ''; ev.aiBusy = false; ev.aiBudget = null; ev.budgetBusy = false; ev.budgetSaid = null; ev.archive = null; ev.archiveNote = ''; ev.archiveStatus = '';
  resetAgents(); setAgentsContext(D, { url, body, myRole, lane: () => AI_LANE, view: () => ev.view });
  initCards(); setOpen('environment:ai', true);   // the tab's one card is the page: always open here, whatever the Environment tab remembered
  main.innerHTML = `
    <header class="acct-sec-head has-explain"><h2 class="acct-sec-title">AI</h2>${explainLink('ai', 'How AI works')}</header>
    <p class="acct-error" id="evError" hidden></p>
    <div id="evAi"><p class="acct-loading">Loading…</p></div>
    <div id="evAiAgents"></div>
  `;
  try { ev.view = await fetchView(); }
  catch (ex) { D.showError('evError', D.friendlyError(ex, 'Could not load your environment.')); return; }
  const h = document.getElementById('evAi');
  if (!ev.view.tenant || !['READY', 'SUSPENDED'].includes(phaseOf(ev.view.tenant))) { if (h) h.innerHTML = '<p class="acct-empty">AI runs in your environment. Set the environment up first, on the Environment tab.</p>'; return; }
  await loadAi();
  await loadAgents();
}
function paintAi() { const h = document.getElementById('evAi'); if (h) h.innerHTML = aiHtml(); }
async function loadAi() {
  try { ev.ai = await D.apiFetch(url(`${ENV_URL}/ai`, {}, AI_LANE)); ev.aiNote = ''; }
  catch (ex) {
    ev.ai = null;
    ev.aiNote = ex?.status === 404 ? 'AI is not on this lane yet.' : (ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, 'Could not read the AI state.')));
  }
  // the AI budget desk (2026-09-21): where this lane's AI spend goes, one row per install that asks; older lanes carry no route
  ev.budgetSaid = null;
  if (ev.ai) { try { ev.aiBudget = await D.apiFetch(url(`${ENV_URL}/ai/budget`, {}, AI_LANE)); } catch (ex) { ev.aiBudget = null; } } else ev.aiBudget = null;
  paintAi();
}
/* THE AI BUDGET DESK (2026-09-21, Cameron's ruling): one row per install that asks on this lane, with its model,
 * effort, monthly answer cap and share of the credit in cents, what that buys, and what it has used this month;
 * the studio as the last row. An owner or admin edits the rows and saves; everyone else reads them. */
function budgetHtml(manage) {
  const e = D.escapeHtml, b = ev.aiBudget;
  if (!b) return '';
  const rows = b.installs || [], own = b.own, said = ev.budgetSaid;
  return `
    <h4 class="acct-card-sub">Where this lane's AI spend goes</h4>
    ${listHost(BUDGET_LIST, () => budgetListHtml({ budget: ev.aiBudget, manage, busy: ev.budgetBusy, h: { cap, cents, dollars } }))}
    <p class="acct-card-note ev-note">${own ? `Every row answers through your <b>${e(own.label || own.provider)}</b> connection on your own account, so only the answer caps hold here.` : `A share is the cents of this month's credit an assistant may spend; Buys is what that share affords at its model and effort, under its answer cap. Shares add up to at most the credit; what is left is the Studio's. ${b.unallocatedCents != null ? `Unallocated now: ${e(dollars(b.unallocatedCents))}.` : ''}`} Each row's monthly cap is also the door's stop, and its share is a second one.</p>
    ${manage && rows.length ? `<div class="ev-actions">${leadBtn('budget-save', 'check', ev.budgetBusy ? 'Saving…' : 'Save the rows', ev.budgetBusy ? 'disabled' : '', 'btn-primary')}<span class="ev-status" id="evBudgetStatus" aria-live="polite">${said && !said.bad ? e(said.text) : ''}</span></div>${said?.bad ? `<p class="acct-error" role="alert">${e(said.text)}</p>` : ''}` : ''}`;
}
async function saveBudget(btn) {
  if (ev.budgetBusy) return;
  const installs = [...document.querySelectorAll('[data-budget-row]')].map(tr => {
    const out = { installId: tr.dataset.budgetRow };
    tr.querySelectorAll('[data-budget-field]').forEach(el => { out[el.dataset.budgetField] = el.value; });
    return out;
  });
  // what was typed stands while it is saved and after a refusal, which is said by the button it was pressed on; an answer draws what the service kept
  const host = document.getElementById('evAi'), kept = () => keepSideways(host, () => keepTyped(host, () => keepKeyboard(host, paintAi)));
  ev.budgetBusy = true; ev.budgetSaid = null; kept();
  try {
    const saved = await D.apiFetch(url(`${ENV_URL}/ai/budget`, {}, AI_LANE), { method: 'PUT', body: body({ installs }, AI_LANE) });
    Object.assign(ev, { aiBudget: saved, budgetBusy: false, budgetSaid: { text: 'Saved.' } }); keepSideways(host, () => keepKeyboard(host, paintAi));
  } catch (ex) { Object.assign(ev, { budgetBusy: false, budgetSaid: { text: errText(ex, 'Could not save the rows.'), bad: true } }); kept(); }
}
function cents(n) { const v = Number(n || 0); return v >= 100 ? `$${(v / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${v % 1 ? v.toFixed(2) : v}¢`; }
function dollars(n) { const c = Number(n || 0); return c > 0 && c < 1 ? `${c.toFixed(2)}¢` : `$${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
async function setAi(on) {
  if (ev.aiBusy) return;
  ev.aiBusy = true; paintAi();
  D.showError('evAiError', '');
  try { await post(`${ENV_URL}/ai/${on ? 'enable' : 'disable'}`, {}, AI_LANE); ev.aiBusy = false; await loadAi(); }
  catch (ex) { ev.aiBusy = false; paintAi(); D.showError('evAiError', errText(ex, on ? 'Could not turn AI on.' : 'Could not turn AI off.')); }
}

function aiHtml() {
  const e = D.escapeHtml, a = ev.ai;
  const manage = ['owner', 'admin', 'agent'].includes(ev.view?.membership?.role);   // the AI switch and the choice are admin-ranked on the server; an agent ranks with admin
  const isOwner = ev.view?.membership?.role === 'owner';                            // the credit is the owner's money
  let summary, inner;
  if (!a) { summary = ev.aiNote ? 'not on this lane' : 'loading'; inner = ev.aiNote ? `<p class="acct-empty">${e(ev.aiNote)}</p>` : '<p class="acct-loading">Loading…</p>'; }
  else {
    const on = !!a.enabled, ready = !!a.provider?.configured;
    // WHICH AI ANSWERS (2026-11-10, Cameron's ruling): the environment's own connected account, platform credit, or automatic; the owner's prepaid balance; the free taste
    const own = a.connection && a.connection.provider ? a.connection : null;
    const source = ['own', 'platform', 'own-first', 'platform-first'].includes(String(a.source || '')) ? String(a.source) : 'own-first';   // 'auto', the older word, reads as own-first
    const bal = Number(a.balance?.balanceCents || 0), taste = a.taste || null, month = a.month || {};
    const onOwn = !!own && (source === 'own' || source === 'own-first');
    const needs = source === 'own' && !own;
    const ownName = own ? e(own.label || own.provider) : '';
    summary = !ready ? 'being set up' : !on ? 'off' : needs ? 'on · no AI account connected' : onOwn ? `on · your ${ownName} account` : bal > 0 ? `on · ${e(dollars(bal))} of credit` : taste && !taste.used ? `on · ${e(String(Math.max(0, taste.callLimit - taste.calls)))} free calls left` : 'on · no AI credit';
    const srcOpt = (val, label, note) => `
        <label class="ev-ai-src${source === val ? ' is-picked' : ''}">
          <input type="radio" name="evAiSource" value="${val}" data-env-source ${source === val ? 'checked' : ''} ${manage && !ev.aiBusy ? '' : 'disabled'}>
          <span class="ev-ai-src-text"><b>${label}</b><br><span class="adm-muted lic-desc">${note}</span></span>
        </label>`;
    const perAnswer = (l) => onOwn ? `${e(cents(l.exchangeCents))} <span class="adm-muted">est.</span>` : e(cents(l.priceCents != null ? l.priceCents : l.exchangeCents));
    inner = `
      ${!ready ? '<p class="acct-card-note">AI is being set up on the platform. Nothing to do on your side; the switch appears here when it is ready.</p>' : `
      <div class="ev-ai-row">
        <label class="ev-switch ${manage ? '' : 'is-locked'}" data-tip="${manage ? (on ? 'Turn AI off for this environment' : 'Turn AI on for this environment') : 'The owner or an admin turns it on or off'}">
          <input type="checkbox" role="switch" data-env-switch="ai" ${on ? 'checked' : ''} ${manage && !ev.aiBusy ? '' : 'disabled'} aria-label="AI for this environment">
          <span class="ev-switch-track" aria-hidden="true"><span class="ev-switch-thumb"></span></span>
          <span class="ev-switch-text">${ev.aiBusy ? 'Saving…' : on ? 'AI is on' : 'AI is off'}</span>
        </label>
      </div>
      <h4 class="acct-card-sub">Which AI answers</h4>
      <div class="ev-ai-sources" role="radiogroup" aria-label="Which AI answers">
        ${srcOpt('own', 'My connected account only', own ? `${ownName}, on your own bill` : 'None connected yet')}
        ${srcOpt('platform', 'Platform credit only', 'Prepaid, priced per answer')}
        ${srcOpt('own-first', 'Both, my account first', own ? `${ownName}; platform credit when it cannot answer` : 'Platform credit until you connect an account')}
        ${srcOpt('platform-first', 'Both, platform credit first', own ? `Platform credit; your ${ownName} account when the credit runs out` : 'Platform credit; your account once you connect one')}
      </div>
      ${needs ? `<p class="acct-card-note ev-note">No AI account is connected, so nothing answers. ${isOwner ? 'Connect one under Connected accounts on the Environment tab, or pick Platform credit.' : 'The owner connects one under Connected accounts, or picks Platform credit.'}</p>` : ''}
      ${own
        ? `<p class="acct-card-note ev-note">Your <b>${ownName}</b> account is connected. On it, answers are on your own bill and nothing of the platform's limits them; the caps you set per assistant below are the only limits. This month: ${e(String(month.ownCalls || 0))} answers, about ${e(dollars(month.ownCostCents || 0))} at the provider's rates. Manage the account under Connected accounts on the Environment tab.</p>`
        : `<p class="acct-card-note ev-note">${isOwner ? 'You can connect' : 'The owner can connect'} an OpenAI, Google, Anthropic or compatible account under Connected accounts on the Environment tab. Answers then run on that account and that bill.</p>`}
      ${own && isOwner ? `<div class="ev-key-row"><input class="acct-input" type="number" id="evAiOwnCap" min="0" step="0.01" value="${a.ownCapCents ? e((a.ownCapCents / 100).toFixed(2)) : ''}" placeholder="no limit" aria-label="Monthly limit on your own account, in dollars" /> ${leadBtn('ai-own-cap', 'save', 'Set the limit', '')}</div>
      <p class="acct-card-note ev-dom-door">The most this environment may spend on your own AI account each month, by the provider's estimate. Leave it blank for no limit. At the limit your account stops answering here${source === 'own' ? '' : ', and platform credit answers instead'}.</p>` : ''}
      <h4 class="acct-card-sub">Platform credit</h4>
      <div class="use-row ev-meter">
        <div class="use-head"><span class="use-name">Balance</span><span class="use-val">${e(dollars(bal))}</span></div>
      </div>
      <p class="acct-card-note ev-note">${taste ? (taste.used ? `This month's ${e(String(taste.callLimit))} free calls are used. ` : `${e(String(Math.max(0, taste.callLimit - taste.calls)))} of ${e(String(taste.callLimit))} free calls left this month. `) : ''}Platform credit is prepaid and never expires. Each answer is priced at the model's rate plus the platform's margin and comes off the balance. This month: ${e(String(month.calls || 0))} answers, ${e(dollars(month.usedCents || 0))}.</p>
      ${isOwner ? `<div class="ev-actions">${leadBtn('ai-topup', 'activity', 'Add AI credit', '', 'btn-primary')}</div>` : ''}
      ${(a.lanes || []).length ? `
      ${listHost(MODELS_LIST, () => modelsListHtml({ lanes: a.lanes, byLane: a.byLane || {}, defaultLane: a.defaultLane, onOwn, h: { cap, dollars, perAnswer } }))}
      <p class="acct-card-note ev-note">Per answer is a typical question and answer, about 2,000 words in and 400 out. Spent is the platform credit charged${onOwn ? ', plus your own account\'s use at the provider\'s rate (an estimate)' : ', which is what comes off your balance'}. The Studio picks the model for each call.</p>` : ''}
      <p class="acct-card-note ev-note">Answers come only from this environment's knowledge files and installed modules. AI can be wrong: check anything that matters.</p>
      ${budgetHtml(manage)}`}`;
  }
  return cardHtml({
    key: 'ai', icon: 'activity', title: 'AI', summary, open: true,
    explain: explainLink('ai', 'How AI works'),
    body: `<p class="acct-error" id="evAiError" hidden></p>${inner}`
  });
}
/** Which AI answers (2026-11-10): own, platform or auto; admin-ranked on the server, audited. */
/* THE OWNER'S OWN LIMIT (2026-11-10, case 12): dollars on the card, cents on the row; 0 is none. */
async function setAiOwnCap(btn) {
  const raw = (document.getElementById('evAiOwnCap')?.value || '').trim();
  const dollars = raw === '' ? 0 : Number(raw);
  if (!Number.isFinite(dollars) || dollars < 0) { D.showError('evAiError', 'The limit is a number of dollars, or blank for none.'); return; }
  if (btn.disabled) return;
  D.showError('evAiError', '');
  const done = busy(btn, 'Saving…');
  try { await post(`${ENV_URL}/ai/own-cap`, { cents: Math.round(dollars * 100) }, AI_LANE); await loadAi(); }
  catch (ex) { D.showError('evAiError', errText(ex, 'The limit could not be saved.')); }
  finally { done(); }
}
async function setAiSource(source) {
  if (ev.aiBusy) return;
  ev.aiBusy = true; paintAi();
  D.showError('evAiError', '');
  try { await post(`${ENV_URL}/ai/source`, { source }, AI_LANE); ev.aiBusy = false; await loadAi(); }
  catch (ex) { ev.aiBusy = false; paintAi(); D.showError('evAiError', errText(ex, 'Could not change which AI answers.')); }
}
/** Add AI credit (2026-11-10): a one-time Stripe charge on the owner's card, the site's Payment Element, as the agent-support top-up uses.
 *  POST .../ai/topup opens the PaymentIntent; Stripe's webhook lands it on the balance a moment after it confirms. */
async function aiTopup() {
  let stripe = null, elements = null, amountCents = 0;
  const m = openModal('evAiTopup', `
    <div class="acct-modal"><div class="acct-modal-card la-topup">
      <h3>Add AI credit</h3>
      <p class="acct-card-note">A one-time charge to your card. Credit is prepaid, never expires, and only AI answers on platform credit draw from it. $5 to $5,000.</p>
      <p class="acct-error" id="evAiTopupErr" hidden></p>
      <div id="evAiTopupStep1">
        <label class="acct-label" for="evAiTopupAmt">Amount (USD)</label>
        <div class="la-req-row">
          <input class="acct-input" id="evAiTopupAmt" inputmode="decimal" placeholder="20.00" />
          <button class="btn btn-sm btn-primary" type="button" data-topup="continue">Continue</button>
        </div>
        <div class="ev-dom-actions act-row"><button class="btn btn-sm" type="button" data-close>Cancel</button></div>
      </div>
      <div id="evAiTopupStep2" hidden>
        <div id="evAiTopupPayEl"></div>
        <div class="ev-dom-actions act-row">
          <button class="btn btn-sm" type="button" data-close>Cancel</button>
          <button class="btn btn-sm btn-primary" type="button" data-topup="pay">Pay</button>
        </div>
      </div>
    </div></div>`, { onKey: (ev) => { if (ev.key === 'Escape') m.close(); }, onClick: async (evt) => {
      // Escape, the backdrop and Cancel all close the dialog at either step (2026-11-12: step one had no way out but a reload)
      if (evt.target.classList && evt.target.classList.contains('acct-modal')) return void m.close();
      if (evt.target.closest('[data-close]')) return void m.close();
      const b = evt.target.closest('[data-topup]'); if (!b) return;
      const err = (t) => { const el = m.host.querySelector('#evAiTopupErr'); if (el) { el.textContent = t || ''; el.hidden = !t; } };
      if (b.dataset.topup === 'continue') {
        const dollarsIn = Number(String(m.host.querySelector('#evAiTopupAmt')?.value || '').replace(/[$,\s]/g, ''));
        if (!Number.isFinite(dollarsIn) || dollarsIn < 5 || dollarsIn > 5000) return err('Enter an amount from $5 to $5,000.');
        amountCents = Math.round(dollarsIn * 100);
        b.disabled = true; err('');
        try {
          const data = await post(`${ENV_URL}/ai/topup`, { amountCents }, AI_LANE);
          await ensureStripeJs().catch(() => null);
          stripe = window.Stripe?.(window.STRIPE_PUBLISHABLE_KEY);
          if (!stripe) throw new Error('Stripe is not available right now.');
          elements = stripe.elements({ clientSecret: data.clientSecret, appearance: stripeAppearance() });
          elements.create('payment', CARD_FIELDS).mount(m.host.querySelector('#evAiTopupPayEl'));
          m.host.querySelector('#evAiTopupStep1').hidden = true;
          const s2 = m.host.querySelector('#evAiTopupStep2'); s2.hidden = false;
          const pay = s2.querySelector('[data-topup="pay"]'); if (pay) pay.textContent = `Pay ${dollars(amountCents)}`;
        } catch (ex) { b.disabled = false; err(errText(ex, 'Could not start the top-up.')); }
        return;
      }
      if (b.dataset.topup === 'pay') {
        if (!stripe || !elements) return;
        b.disabled = true; err('');
        try {
          const { error, paymentIntent } = await stripe.confirmPayment({
            elements, confirmParams: { return_url: `${location.origin}${location.pathname}#account?section=ai` }, redirect: 'if_required'
          });
          // the site's own sentence for what Stripe answered, never Stripe's own text
          if (error) throw Object.assign(new Error(cardErrorWords(error, { doing: 'pay' })), { plain: true });
          if (paymentIntent && !['succeeded', 'processing'].includes(paymentIntent.status)) throw Object.assign(new Error('The payment did not go through. Try again, or use another card.'), { plain: true });
          m.close();
          // Stripe's webhook lands the credit a moment after it confirms: read again until it lands
          const before = Number(ev.ai?.balance?.balanceCents || 0);
          for (let i = 0; i < 5; i++) { await new Promise(r => setTimeout(r, 1500)); await loadAi(); if (Number(ev.ai?.balance?.balanceCents || 0) > before) break; }
        } catch (ex) { b.disabled = false; err(ex?.plain ? ex.message : cardErrorWords(ex, { doing: 'pay' })); }
      }
    } });
}

/* ---------- files ---------- */

// A stored blob path is a key, not a name a person recognises. These read it as a file: its kind (so like
// things sit together), its real name (the last path segment), and where it sits (its folder, or the site it
// was imported from). The grouping and the names are the only change; the open and download actions are the same.
const FILE_CATS = [
  { key: 'images', label: 'Images', icon: 'file', re: /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico|heic|heif)$/i },
  { key: 'docs', label: 'Documents', icon: 'file', re: /\.(pdf|docx?|xlsx?|xlsm|xlsb|csv|tsv|txt|md|pptx?|rtf|odt)$/i },
  { key: 'web', label: 'Web and code', icon: 'code', re: /\.(html?|css|js|mjs|json|xml|webmanifest|map|wasm)$/i },
];
const FILE_ORDER = ['images', 'docs', 'web', 'other'];
function fileCat(name) { for (const c of FILE_CATS) if (c.re.test(String(name || ''))) return c; return { key: 'other', label: 'Other files', icon: 'file' }; }
function fileFriendly(name) {
  const n = String(name || '').replace(/\/+$/, '');
  const slash = n.lastIndexOf('/');
  const base = slash >= 0 ? n.slice(slash + 1) : n;
  const im = /^imports\/([^/]+)\/(.+)$/i.exec(n);
  const where = im ? `imported from ${im[1]}` : (slash >= 0 ? n.slice(0, slash) : 'top level');
  return { base, where };
}

// A flat list of stored paths becomes the folder tree they describe, so the Files card reads like a
// repository and stays navigable when it grows: folders collapse, files nest. The same shape the studio's
// own code tree uses (notebook.js renderTree): a chevron and a count on a folder, a type icon on a file,
// one level of indent per depth.
function buildFileTree(files) {
  const root = { dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = String(f.name || '').split('/').filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) { const seg = parts[i]; if (!node.dirs.has(seg)) node.dirs.set(seg, { dirs: new Map(), files: [] }); node = node.dirs.get(seg); }
    node.files.push(f);
  }
  return root;
}
function fileCountIn(node) { let n = node.files.length; for (const d of node.dirs.values()) n += fileCountIn(d); return n; }
function renderFileTree(node, prefix, depth) {
  const e = D.escapeHtml;
  let html = '';
  for (const name of [...node.dirs.keys()].sort()) {
    const child = node.dirs.get(name);
    const path = prefix ? prefix + '/' + name : name;
    const collapsed = ev.filesCollapsed.has(path);
    html += `<div class="ev-tnode">
        <div class="ev-tf" data-env-action="file-folder" data-folder="${e(path)}" style="display:flex;align-items:center;gap:6px;padding:7px 2px;border-top:1px solid var(--border);cursor:pointer;padding-left:${8 + depth * 14}px;">
          <span style="display:flex;flex:none;color:var(--muted);transform:rotate(${collapsed ? '-90' : '0'}deg);transition:transform .12s;" aria-hidden="true">${ico('chevron', 14)}</span>
          <span style="display:flex;flex:none;color:var(--muted);" aria-hidden="true">${ico('folder', 16)}</span>
          <span style="flex:1;min-width:0;font-size:.9rem;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${e(name)}</span>
          <span style="flex:none;font-size:.78rem;color:var(--muted);">${fileCountIn(child)}</span>
        </div>
        ${collapsed ? '' : renderFileTree(child, path, depth + 1)}
      </div>`;
  }
  for (const f of node.files.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    const fr = fileFriendly(f.name), cat = fileCat(f.name);
    html += `<div style="display:flex;align-items:center;gap:8px;padding:7px 2px;border-top:1px solid var(--border);padding-left:${8 + depth * 14 + 22}px;">
        <span style="display:flex;flex:none;color:var(--muted);" aria-hidden="true">${ico(cat.icon, 16)}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:.9rem;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${e(f.name)}${f.contentType ? ` · ${e(f.contentType)}` : ''}">${e(fr.base)}${f.committed ? '' : ' <span class="acct-tag is-pending" title="Uploaded but never confirmed. The nightly check settles it; uploading it again also does.">unconfirmed</span>'}</div>
          <div style="font-size:.78rem;color:var(--muted);">${e(bytesFmt(f.size))}${f.lastModified ? ` · ${e(D.fmtDate(f.lastModified))}` : ''}</div>
        </div>
        <div class="ev-actions-cell" style="display:flex;gap:4px;flex:none;">
          ${viewTypeFor(f.name) ? iconBtn('open', 'external', 'Open in a new tab', `data-name="${e(f.name)}"`) : ''}
          ${f.committed === false ? '' : studioResourceAction('file', f.name)}
          ${iconBtn('download', 'download', 'Download', `data-name="${e(f.name)}"`)}
        </div>
      </div>`;
  }
  return html;
}

function studioTableAction(name) {
  const table = (ev.tables || []).find(t => t.table === name);
  return table && tableCanRead(table) ? studioResourceAction('table', name) : '';
}
function studioResourceAction(kind, name) {
  const environment = ev.view?.tenant?.environmentId;
  if (!environment || !name || !canWrite() || ev.resourceTeam !== ev.teamId || teamId() !== ev.teamId) return '';
  const e = D.escapeHtml;
  const attrs = `data-kind="${kind}" data-name="${e(name)}" data-environment="${e(environment)}" data-team="${e(ev.teamId)}" data-area="${ev.lane}" data-session="${sessionVersion()}"`;
  // a table row has one worded action, View rows; its Studio actions are icons that say themselves (2026-12-11, cards.js)
  if (kind === 'table') return iconBtn('studio-resource', 'plus', 'Build an app from this table', attrs + ' data-purpose="build-app"') + iconBtn('studio-resource', 'external', 'Use this table in a project', attrs);
  return leadBtn('studio-resource', 'external', 'Use in Studio', attrs);
}

function filesHtml() {
  const e = D.escapeHtml;
  const rows = ev.files;
  const total = (rows || []).reduce((s, f) => s + Number(f.size || 0), 0);
  const summary = rows == null ? 'loading' : !rows.length ? 'none yet' : `${countWord(rows.length, 'file', 'files')} · ${e(bytesFmt(total))}`;
  ev.filesCollapsed = ev.filesCollapsed || new Set();
  let list;
  if (rows == null) list = '<p class="acct-loading">Loading files…</p>';
  else if (!rows.length) list = `<p class="acct-empty">No files yet. The Studio puts its builds, images and exports here, and an imported site's pages and pictures land here too.</p>`;
  else list = `<div style="margin-top:6px;">${renderFileTree(buildFileTree(rows), '', 0)}</div>` + (ev.filesTruncated ? `<p class="acct-card-note" style="margin-top:12px;">Showing the first ${rows.length}. The API lists the rest by prefix.</p>` : '');
  return cardHtml({
    key: 'files', icon: 'folder', title: 'Files', summary,
    body: `
      ${ev.filesNote ? `<p class="acct-error">${e(ev.filesNote)}</p>` : ''}
      <span class="ev-status" id="evUpStatus" aria-live="polite"></span>
      <p class="acct-error" id="evFileError" hidden></p>
      ${list}`
  });
}

/* ---------- domains ---------- */

function domainTag(d) {
  const status = typeof d === 'string' ? d : d.status;
  const bs = typeof d === 'string' ? '' : (d.binding?.status || '');
  // A published website served at this domain is its own fact, separate from the software binding below.
  const live = typeof d !== 'string' && d.serve && d.serve.status === 'SERVING' ? '<span class="acct-tag is-verified">website live</span>' : '';
  if (status === 'VERIFIED' && bs === 'BOUND') return '<span class="acct-tag is-verified">serving</span>' + live;
  if (status === 'VERIFIED' && bs === 'BINDING') return '<span class="acct-tag is-verified">verified</span><span class="acct-tag is-pending">certificate pending</span>' + live;
  if (status === 'VERIFIED' && bs === 'BIND_FAILED') return '<span class="acct-tag is-verified">verified</span><span class="acct-tag is-bad">not serving</span>' + live;
  if (status === 'VERIFIED') return '<span class="acct-tag is-verified">verified</span>' + live;
  if (status === 'FAILED') return '<span class="acct-tag is-bad">record missing</span>';
  return '<span class="acct-tag is-pending">waiting for the record</span>';
}

function recordHtml(label, rec) {
  const e = D.escapeHtml;
  return `
    <dl class="ev-record" aria-label="${e(label)}">
      <dt>Type</dt><dd><code>${e(rec.type)}</code></dd><dd></dd>
      <dt>Name</dt><dd><code>${e(rec.name)}</code></dd><dd><button class="btn btn-sm btn-ico" type="button" data-env-action="domain-copy" data-text="${e(rec.name)}" aria-label="Copy" data-tip="Copy">${ico('copy')}</button></dd>
      <dt>${rec.type === 'CNAME' ? 'Target' : 'Value'}</dt><dd><code>${e(rec.value || rec.target || '')}</code></dd><dd><button class="btn btn-sm btn-ico" type="button" data-env-action="domain-copy" data-text="${e(rec.value || rec.target || '')}" aria-label="Copy" data-tip="Copy">${ico('copy')}</button></dd>
    </dl>`;
}

/** Connected accounts that can manage DNS (the catalog says which providers can). */
function dnsConnections() {
  const ids = new Set((ev.connProviders || []).filter(p => (p.capabilities || []).includes('dns')).map(p => p.id));
  return (ev.connections || []).filter(c => ids.has(c.provider));
}
function providerLabel(id) { return (ev.connProviders || []).find(p => p.id === id)?.label || (id === 'spaceship' ? 'Spaceship' : id === 'azure' ? 'Azure' : String(id || 'the registrar')); }

/** A published thing's kind, in plain words. */
function siteKindWord(k) {
  const m = { website: 'website', webapp: 'web app', notebook: 'notebook', table: 'table', gallery: 'gallery', board: 'board' };
  return m[String(k || '').toLowerCase()] || 'site';
}
/** One published site's clean data: human name (its studio project), what it is, the address it is shared at. */
function siteFacts(x) {
  const info = ev.projectInfo?.get(x.project) || {};
  const name = info.name || (x.slug === 'root' ? 'Main site' : x.slug);
  return { name, team: forTeam(x), kind: forTeam(x) ? 'for your team only' : isTeamSite(x) ? 'team site' : siteKindWord(info.kind), addr: String(x.address || '').replace(/\/+$/, ''), slug: x.slug };
}
function hostOnly(u) { return String(u || '').replace(/^https?:\/\//, '').replace(/\/+$/, ''); }
/** What putting a site live costs: $0 to serve, drawn from the plan's monthly bandwidth allowance (COST-MODEL §9). */
function serveCostLine() {
  const e = D.escapeHtml;
  const bw = ev.view?.tenant?.bandwidth;
  const allow = bw && Number(bw.limitBytes) > 0 ? e(gb(Number(bw.limitBytes)).replace(/\.0 GB$/, ' GB')) : '';
  // The full rule (free to serve; pauses past the allowance until the first, or overage if turned on) is on the Domains page.
  return `<p class="acct-card-note ev-note">Its visitors count against this plan’s monthly bandwidth${allow ? ` (${allow})` : ''}.</p>`;
}

/** Put a published site live at a verified domain over HTTPS (2026-10-20, the App Service serving app). */
/** Take it off the domain: an icon that asks once, in words (2026-12-11; cards.js armed look). It stays published at its share address. */
function unserveBtn(d) {
  const e = D.escapeHtml;
  return ev.domArm === `unserve:${d.host}`
    ? `<button class="btn btn-sm btn-ico is-armed" type="button" data-env-action="domain-unserve" data-host="${e(d.host)}" aria-label="Take it off ${e(d.host)}? Press again to confirm.">${ico('x')}<span>Take it off ${e(d.host)}?</span></button>${iconBtn('domain-arm-cancel', 'x', 'Keep it', '', 'btn-arm-cancel')}`
    : iconBtn('domain-unserve', 'x', d.serve?.team ? 'Take it off this domain (nobody opens it until it has an address again)' : 'Take it off this domain (it stays published at its own address)', `data-host="${e(d.host)}"`, 'is-risky');
}
function serveControl(d, { live: liveHosts = null } = {}) {
  const e = D.escapeHtml;
  const s = d.serve;
  const host = e(d.host);
  // Already live: say plainly WHAT is hosted here and WHERE it is also shared.
  if (s && s.status === 'SERVING') {
    const live = s.url || ('https://' + d.host);
    const f = (ev.sites || []).map(siteFacts).find(x => x.slug === s.site);
    const shared = (f && f.addr) || String(s.origin || '').replace(/\/+$/, '');
    // every name this site is live at, in one sentence: the family's names when the card groups them (domainFamilyHtml),
    // else this row's and the www companion it serves
    const names = liveHosts && liveHosts.length ? liveHosts : [hostOnly(live), ...(s.www && s.www.status === 'SERVING' && s.www.host ? [s.www.host] : [])];
    const at = listWords([...new Set(names)].map(h => `<a href="https://${e(h)}" target="_blank" rel="noopener">${e(h)}</a>`));
    return `
      <div class="ev-serve">
        <p class="ev-serve-what">${f ? `<b>${e(f.name)}</b> <span class="adm-muted">(${e(f.kind)})</span>` : 'Your website'} is <b>live</b> at ${at}.</p>
        ${s.team ? '<p class="ev-serve-what">Only the people of this environment open it, after they sign in.</p>' : ''}
        ${shared ? `<p class="acct-card-note ev-note">Published copy: <a href="${e(shared)}" target="_blank" rel="noopener">${e(hostOnly(shared))}</a></p>` : ''}
      </div>
      <div class="act-row">
        <a class="btn btn-sm" href="${e(live)}" target="_blank" rel="noopener" data-tip="Open the live site">${ico('globe')}<span>Open site</span></a>
        ${unserveBtn(d)}
      </div>`;
  }
  if (s && (s.status === 'SERVE_PENDING' || s.status === 'SERVE_FAILED')) {
    const recs = (s.records || []).filter(r => r && r.purpose);
    const showRecs = recs.length && d.dns && d.dns.managed === 'self';
    // Each record as a proper copyable row (recordHtml has copy buttons). A record whose value the
    // platform could not fill yet (e.g. the apex A record when the serving address is not ready) is
    // called out plainly instead of rendering an arrow pointing at nothing.
    const recsHtml = showRecs ? recs.map(r => {
      const val = r.target || r.value || '';
      return val
        ? recordHtml(r.purpose === 'ownership' ? 'The ownership record' : 'The serving record', r)
        : `<p class="acct-card-note ev-dom-note">The <code>${e(r.type)}</code> record for <b>${e(r.name)}</b> is not ready: the platform has no serving address to point ${e(d.host)} at yet, so there is nothing to add for it. The ownership record above can go in now.</p>`;
    }).join('') : '';
    const note = s.status === 'SERVE_FAILED'
      ? `<p class="ev-serve-what">${e(plainDomainError(s.error, d.host))}</p>${s.error ? `<details class="ev-dom-details"><summary class="adm-muted">What Azure said</summary><p class="acct-card-note">${e(s.error)}</p></details>` : ''}`
      : `<p class="ev-serve-what">Putting it live at <b>${host}</b>.${showRecs ? ` These records go where ${e(d.host)}’s DNS is kept. Once they are there it goes live by itself.` : ' The certificate takes a few minutes. This card shows it as soon as it is live, and closing the page stops nothing.'}</p>${recsHtml}`;
    return note
      + stateLead('domain-serve-check', 'refresh', s.status === 'SERVE_FAILED' ? 'Try again' : 'Check', { out: ev.serveBusy === d.host, busyWord: 'Checking…' }, `data-host="${host}" data-tip="Finish going live now"`, 'btn-primary')
      + unserveBtn(d);
  }
  // Not live yet: choose which published website to put live, with its clean facts and the cost.
  // Only real sites (tied to a project, plus the root site) are offered -- an orphan leftover publish
  // like "first-site" is not a website you'd put on a domain, so it never clutters the chooser.
  const facts = siteChoices(ev.sites, d.host).map(siteFacts);   // the public website first at the domain itself, a team site first at a name under it
  if (!facts.length) return `<p class="ev-serve-what">Nothing is published yet. Publish from the Studio and it can go live here.</p>`
    + leadBtn('domain-open-studio', 'globe', 'Open the Studio', '', 'btn-primary');
  let chooser;
  if (facts.length === 1) {
    const f = facts[0];
    chooser = `
      <p class="ev-serve-what">Published: <b>${e(f.name)}</b> (${e(f.kind)})</p>${f.team ? '<p class="ev-serve-what">It has no other address. Only the people of this environment open it, after they sign in.</p>' : ''}
      ${f.addr ? `<p class="ev-serve-what">Now at: <a href="${e(/^https?:\/\//.test(f.addr) ? f.addr : `https://${f.addr}`)}" class="acct-inline-link" target="_blank" rel="noopener" title="${e(hostOnly(f.addr))}">its own address</a></p>` : ''}
      <input type="hidden" id="svs-${host}" value="${e(f.slug)}" />`;
  } else {
    chooser = `
      <label class="ev-serve-pick"><span>Published:</span>
        <select class="acct-input acct-select ev-serve-site" id="svs-${host}" aria-label="Website to put live">${facts.map(f => `<option value="${e(f.slug)}">${e(f.name)} — ${e(f.kind)}</option>`).join('')}</select>
      </label>`;
  }
  // What changes, in plain lines (2026-12-11, Cameron: the faint sentence was not readable): the names it goes live at.
  const names = goesLiveAt(d.host);
  const goes = names.length ? `<p class="ev-serve-what">Goes live at: ${names.map(n => `<b>${e(n)}</b>`).join(' and ')}</p>` : '';
  if (ev.serveAsk?.host === d.host && ev.serveBusy !== d.host) return `<div class="ev-serve">${chooser}${goes}</div>` + testPaymentsHtml({ words: ev.serveAsk.words, host: d.host, esc: e, lead: leadBtn });
  return `<div class="ev-serve">${chooser}${goes}${serveCostLine()}</div>`
    + stateLead('domain-serve', 'globe', 'Put it live', { out: ev.serveBusy === d.host, busyWord: 'Going live…' }, `data-host="${host}" data-tip="Put what you chose live at this domain, with HTTPS"`, 'btn-primary');
}

/** Who manages this name's DNS: the customer (connect), a linked registrar account (link), or the platform's own account (register). */
const dnsManagedBy = d => d.dns?.managed || (d.registrar ? 'platform' : 'self');
/** Records the platform writes with no move under way: a name held at Spaceship that already answers from Spaceship, a name bought through Azure. They are shown and changed like a moved name's (2026-12-22; such a name had no records view). */
const keepsRecords = d => !d.hosted && !d.registrar?.facts?.missing && dnsManagedBy(d) === 'platform' && ['spaceship', 'azure'].includes(String(d.dns?.provider || '')) && !d.dns?.under;
/** A domain whose records PragOptics writes and answers with: a name under it is connected by the press that adds it (the service's keptBy, 2026-12-25). */
const writesUnder = d => String(d.status || '').toUpperCase() === 'VERIFIED' && !d.dns?.under && dnsManagedBy(d) === 'platform' && (!d.hosted || String(d.hosted.phase || '').toUpperCase() === 'MANAGED');
/** What a name still waits for when its record is written with those of the domain it is under (dns.under): nobody copies it anywhere. */
function underWaits(d) {
  const e = D.escapeHtml, lost = String(d.status || '').toUpperCase() === 'FAILED';
  return `<b>${e(d.host)}</b> ${lost ? 'has lost its record. PragOptics writes it' : 'is not verified yet. PragOptics writes its record'} with the others of ${e(d.dns.under)}: press Verify to do it now, or leave it, the platform tries every day.`;
}
/** A name's records under the worded button that opens and folds them (an icon alone read as nothing), the same on every kind of name. The whole team reads them, as the service lets it; the list itself says who changes them. */
function recordsHtml(d) {
  const shown = domRecs.shown(d.host);
  return `
      <div class="ev-dom-actions act-row">${leadBtn('domain-dns-records', shown ? 'eye' : 'list', shown ? 'Hide the records' : 'Show the records', `data-host="${D.escapeHtml(d.host)}" aria-expanded="${shown}"`)}</div>
      ${domRecs.html(d.host)}`;
}
/** A name's DNS steps for its row of presses: copy its records into Spaceship, or put its DNS back where it was. `ask` draws the card's own press that asks first. */
function dnsStepsHtml(d, ask) {
  const at = `data-host="${D.escapeHtml(d.host)}"`, busy = ev.dnsBusy === d.host, waiting = act => (ev.dnsAct === act ? '' : 'Wait for the DNS change being made');
  if (!d.hosted) return d.registrar && d.registrar.provider === 'spaceship' && !d.registrar.facts?.missing && dnsManagedBy(d) === 'self'
    ? stateLead('domain-dns-start', 'globe', 'Manage its DNS here', { out: busy && ev.dnsAct === 'start', busyWord: 'Copying its records…' }, `${at} data-tip="Copy this domain’s records into Spaceship, then switch"`, 'btn-primary') : '';
  // A name the platform holds at Spaceship and has switched: only the platform's account can set its nameservers back.
  const heldSwitched = d.hosted.at === 'spaceship' && ['SWITCHING', 'MANAGED', 'MOVED'].includes(String(d.hosted.phase || '').toUpperCase());
  if (heldSwitched) return busy
    ? stateIcon('domain-dns-switch-back', 'undo', 'Switch back', { out: ev.dnsAct === 'switch-back', busyWord: 'Switching back…', waiting: waiting('switch-back') }, at)
    : ask('dns-switch-back', 'undo', `Switch back to the nameservers it had${(d.hosted.originalNameServers || []).length ? `: ${d.hosted.originalNameServers.join(', ')}` : ''}`, 'Switch back?');
  return busy
    ? stateIcon('domain-dns-cancel', 'undo', 'Hand DNS back', { out: ev.dnsAct === 'cancel', busyWord: 'Handing DNS back…', waiting: waiting('cancel') }, at)
    : ask('dns-cancel', 'undo', 'Hand DNS back to where it was', 'Hand DNS back?');
}

function domainHtml(d, { live = null } = {}) {
  const e = D.escapeHtml;
  const manage = canManageDomains();
  const verified = d.status === 'VERIFIED';
  const checking = ev.checking === d.host;
  const hosted = !!ev.serving?.hosted;
  const b = d.binding || {};
  const bs = b.status || 'UNBOUND';
  const busy = ev.binding === d.host;
  // One use per name (2026-12-11, Cameron: "the Studio creates websites, and anything else"): what was published goes
  // live here, or the Studio opens here; the row shows the path it is on.
  const use = domainUseOf(d);
  const armed = (k) => ev.domArm === `${k}:${d.host}`;
  // the panel's armed look (cards.js armed()), kept by this card's own state: the icon opens into its question
  const twoStep = (k, icon, tip, sure) => armed(k)
    ? `<button class="btn btn-sm btn-ico is-armed" type="button" data-env-action="domain-${k}" data-host="${e(d.host)}" aria-label="${e(sure)} Press again to confirm.">${ico(icon)}<span>${e(sure)}</span></button>${iconBtn('domain-arm-cancel', 'x', 'Keep it', '', 'btn-arm-cancel')}`
    : iconBtn(`domain-${k}`, icon, tip, `data-host="${e(d.host)}"`, 'is-risky');
  const dnsm = dnsManagedBy(d);
  const linked = dnsm === 'connection';
  const platformWrites = dnsm !== 'self';
  const conn = linked ? (ev.connections || []).find(c => c.id === d.dns.connectionId) : null;
  const prov = providerLabel(d.dns?.provider || d.registrar?.provider || '');
  const via = linked ? (conn ? `your ${e(prov)} account ${e(conn.label)}` : 'a registrar account that has since been removed') : '';
  const writesLine = linked ? `The platform writes this name’s records at ${e(prov)} through ${via}` : 'The platform holds this name’s DNS';
  let body = '';
  if (d.hosted) {
    body = hostedBodyHtml(d);
  } else if (!verified) {
    body = d.dns?.under ? `<p class="ev-serve-what">${underWaits(d)}</p>` : linked ? `
      <p class="acct-card-note ev-dom-note">${conn ? `The platform wrote the proof record at ${e(prov)} through ${via}. DNS needs a moment to show it; press Verify, or leave it, the platform checks daily.` : 'The registrar account this name was linked through was removed. Link the name again, or add the record below yourself and press Verify.'}${d.status === 'FAILED' ? ' The record was found before and is missing now.' : ''}</p>
      ${conn ? '' : recordHtml('The verification record', d.verifyRecord)}
      ${d.lastCheckedAt ? `<p class="acct-card-note ev-dom-note"><span class="adm-muted">Last checked ${e(D.fmtDate(d.lastCheckedAt))}.</span> ${e(d.lastCheckError || '')}</p>` : ''}` : `
      <p class="ev-serve-what">${d.status === 'FAILED' ? 'This record was found before and is missing now. Put it back where the domain’s DNS is kept, to keep the domain:' : 'Add this record where the domain’s DNS is kept:'}</p>
      ${recordHtml('The verification record', d.verifyRecord)}
      ${d.lastCheckedAt ? `<p class="acct-card-note ev-dom-note"><span class="adm-muted">Last checked ${e(D.fmtDate(d.lastCheckedAt))}.</span> ${e(d.lastCheckError || '')}</p>` : ''}`;
  } else if (hosted) {
    const recs = (d.records || []).map(r => recordHtml(r.purpose === 'ownership' ? 'The ownership record for the software' : 'The serving record', r)).join('');
    if (bs === 'BOUND') {
      body = `<p class="ev-serve-what">The Studio opens at <a href="${e(b.url || `https://${d.host}`)}" target="_blank" rel="noopener">${e(b.url || `https://${d.host}`)}</a>.</p>`;
    } else if (bs === 'BINDING') {
      body = `<p class="ev-serve-what">Opening the Studio at ${e(d.host)}: Azure is issuing its certificate. This usually takes a few minutes.</p>`;
    } else if (bs === 'BIND_FAILED') {
      const said = plainDomainError(b.error, d.host);
      body = `
      <p class="ev-serve-what">${e(said === 'Going live didn’t finish.' ? 'Opening the Studio here didn’t finish.' : said)}</p>${b.error ? `<details class="ev-dom-details"><summary class="adm-muted">What Azure said</summary><p class="acct-card-note">${e(b.error)}</p></details>` : ''}
      ${platformWrites ? '' : `<p class="ev-serve-what">These two records go where ${e(d.host)}’s DNS is kept:</p>${recs}`}`;
    } else {
      // A verified name with nothing on it says nothing more (2026-12-11): the Verified tag says it, the path below offers
      // what the environment published, and the Studio at this name is its own icon.
      body = '';
    }
  } else if (d.cname) {
    body = `
      <p class="ev-serve-what">Add this record where the domain’s DNS is kept, and the Studio opens at this name:</p>
      ${recordHtml('The serving record', d.cname)}`;
  } else {
    // Verified, software not hosted here: this domain is a place to put a published WEBSITE live.
    // The serve control below carries the whole story (live at / put live / publish first) — so the
    // header must not also claim "nothing to do", which is the contradiction that read as senseless.
    body = '';
  }
  // a name registered through PragOptics: its term, its renewal and the way out; the Transfer icon sits with the row's actions
  const reg = registrarHtml(d, twoStep);
  body += reg.html;
  // its records sit with the name's own lines
  if (keepsRecords(d)) body += recordsHtml(d);
  // A linked name says so, and a link whose account is gone says that.
  if (linked) {
    body += conn
      ? `<p class="acct-card-note ev-dom-note ev-dom-dns">DNS managed by the platform through ${via}. Unlink to manage the records yourself again; nothing at the registrar changes.</p>`
      : `<p class="acct-error ev-dom-note">The registrar account this name was linked through was removed. Link it again under a connected account, or Unlink and manage its records yourself.</p>`;
  }
  // (the armed look and twoStep are defined at the top of this function, 2026-12-11)
  return `
    <div class="ev-dom">
      <div class="ev-dom-head">
        <span class="ev-dom-host">${e(d.host)}</span>
        ${d.hosted ? hostedTag(d.hosted) : domainTag(d)}
        ${linked ? '<span class="acct-tag">linked</span>' : d.registrar?.facts?.missing ? '<span class="acct-tag is-bad">no longer held here</span>' : d.registrar ? '<span class="acct-tag">registered here</span>' : ''}
        ${d.addedBy ? `<span class="ev-dom-when">added by ${e(d.addedBy)} ${e(D.fmtDate(d.addedAt))}</span>` : ''}
      </div>
      ${body}${use === 'studio' && hosted ? '<p class="acct-card-note ev-note">To put something you published here instead, disconnect the Studio first.</p>' : ''}
      ${manage ? `
      <div class="ev-dom-actions act-row">
        ${verified || (d.hosted && d.hosted.phase !== 'MANAGED') ? '' : stateLead('domain-verify', 'checkCircle', 'Verify', { out: !!checking, busyWord: 'Checking…' }, `data-host="${e(d.host)}" data-tip="Look for the TXT record now"`, 'btn-primary')}
        ${verified && hosted && use === 'studio' ? (() => {
          // The Studio at this name: Check or Try again in words, Disconnect as the card's icon that asks once (cards.js standard).
          const cb = connectButtonsFor(bs);
          return (cb.lead ? stateLead('domain-bind', 'link', cb.lead, { out: !!busy, busyWord: 'Checking…' }, `data-host="${e(d.host)}" data-tip="Finish opening the Studio at this domain"`, 'btn-primary') : '')
            + (cb.disconnect ? twoStep('unbind', 'x', 'Disconnect the Studio from this domain', 'Disconnect this domain?') : '');
        })() : ''}
        ${verified && use !== 'studio' ? serveControl(d, { live }) : ''}
        ${verified && hosted && use === 'none' ? (armed('studio')
          ? `<button class="btn btn-sm btn-ico is-armed" type="button" data-env-action="domain-studio" data-host="${e(d.host)}" aria-label="Open the Studio at ${e(d.host)}? Press again to confirm.">${ico('link')}<span>Open the Studio at ${e(d.host)}?</span></button>${iconBtn('domain-arm-cancel', 'x', 'Keep it', '', 'btn-arm-cancel')}`
          : iconBtn('domain-studio', 'link', 'Open the Studio at this domain instead', `data-host="${e(d.host)}"`)) : ''}
        ${d.hosted ? '' : dnsStepsHtml(d, twoStep)}
        ${reg.transfer}
        ${d.hosted ? dnsStepsHtml(d, twoStep) : ''}
        ${d.registrar?.attached && myRole() === 'agent' ? twoStep('detach', 'logOut', 'Detach: take this domain off this environment. It stays in the registrar account with its auto-renew turned off; nothing else about it changes.', 'Detach it?') : ''}
        ${linked ? iconBtn('domain-unlink', 'link', 'Unlink: manage its records yourself again', `data-host="${e(d.host)}"`) : ''}
        ${d.registrar
          // A domain held at Spaceship is never deleted from here (2026-12-11): Transfer, or renewal off, is the way out. Once
          // Spaceship no longer lists it, Remove takes it off this card (2026-12-24).
          ? (d.registrar.provider === 'spaceship' && !d.registrar.facts?.missing ? '' : d.registrar.facts?.missing ? twoStep('remove', 'trash', 'Remove this domain from here. Nothing changes where it is now.', 'Remove?') : twoStep('remove', 'trash', 'Cancel and delete this domain at the registrar. If a refund is due, it is handled by our team.', 'Cancel & delete?'))
          : twoStep('remove', 'trash', 'Remove this domain', 'Remove?')}
      </div>` : ''}
    </div>`;
}

/* ONE CONTAINER PER DOMAIN FAMILY (2026-11-02, Cameron: two cards for one domain "makes it look confusing, like dude ...
 * im building this for humans"; then on the first cut, "you have the second site as a card in the card, its better, but
 * its not what i want"; domainFamilies.js). ONE domain: its name and state lead, one sentence names every name the site
 * is live at, the names are LINES with their state (never a second card), what a name still needs (its record and
 * Verify, or Put live) shows only for that name, and the actions sit once on the family: Open site, take the website off
 * every name that serves it, remove the domain with every name under it. A family of one name is the plain card. */
const normHost = h => String(h || '').trim().toLowerCase().replace(/\.$/, '');
function domainFamilyHtml(fam) {
  const e = D.escapeHtml;
  const live = liveHostsOf(fam);
  if (!fam.names.length) return domainHtml(fam.primary, { live });
  const manage = canManageDomains();
  const st = familyState(fam);
  const p = fam.primary;
  const tags = `${st.verified ? '<span class="acct-tag is-verified">verified</span>' : st.partly ? '<span class="acct-tag is-pending">partly verified</span>' : st.failed ? '<span class="acct-tag is-bad">record missing</span>' : '<span class="acct-tag is-pending">waiting for the record</span>'}${st.live ? '<span class="acct-tag is-verified">website live</span>' : ''}`;
  // the site, from whichever name serves it
  const serving = fam.rows.find(r => r.serve && r.serve.status === 'SERVING');
  const s = serving ? serving.serve : null;
  const f = s ? (ev.sites || []).map(siteFacts).find(x => x.slug === s.site) : null;
  const shared = s ? ((f && f.addr) || String(s.origin || '').replace(/\/+$/, '')) : '';
  const liveUrl = s ? (s.url || ('https://' + serving.host)) : '';
  // one sentence for each site: a team's site under the same domain was said to be the website (2026-12-31)
  const sentence = sitesLiveOf(fam).map(x => {
    const its = (ev.sites || []).map(siteFacts).find(y => y.slug === x.site), at = listWords(x.hosts.map(h => `<a href="https://${e(h)}" target="_blank" rel="noopener">${e(h)}</a>`));
    return `<p class="ev-serve-what">${its ? `<b>${e(its.name)}</b> <span class="adm-muted">(${e(its.kind)})</span>` : x.team ? 'Your team’s site' : 'Your website'} is <b>live</b> at ${at}.${x.team ? ' Only the people of this environment open it, after they sign in.' : ''}</p>`;
  }).join('');
  const isLive = r => live.includes(normHost(r.host));
  const stateWord = r => { const v = String(r.status || '').toUpperCase(); return v === 'VERIFIED' ? (isLive(r) ? 'verified · live' : 'verified') : v === 'FAILED' ? 'record missing' : 'waiting for the record'; };
  const list = `<ul class="ev-dom-list" aria-label="The names of ${e(fam.host)}">${fam.rows.map(r => `<li><code>${e(r.host)}</code><span class="ev-dom-state">${e(stateWord(r))}</span></li>`).join('')}</ul>`;
  // the two-step a risky press takes (the same look as a single name's): the icon, then its question
  const two = (host, k, icon, tip, sure) => ev.domArm === `${k}:${host}`
    ? `<button class="btn btn-sm btn-ico is-armed" type="button" data-env-action="domain-${k}" data-host="${e(host)}" aria-label="${e(sure)} Press again to confirm.">${ico(icon)}<span>${e(sure)}</span></button>${iconBtn('domain-arm-cancel', 'x', 'Keep it', '', 'btn-ico')}`
    : iconBtn(`domain-${k}`, icon, tip, `data-host="${e(host)}"`, 'is-risky');
  // what a name still needs, shown for that name only. Each one that is verified and not live takes a website, as a name alone
  // does (2026-12-25: until then only beside one that was live already); an address and its www go live together, and are asked once.
  // Every name but the domain itself is taken off by itself: one that is verified the moment it is added is as easily a typing mistake
  const asked = new Map();
  const needs = manage ? fam.rows.map(r => {
    const verified = String(r.status || '').toUpperCase() === 'VERIFIED';
    // a head whose DNS is on its way here says its own steps below; its proof is written with its records
    if (!verified && r.hosted && r.hosted.phase !== 'MANAGED') return '';
    if (!verified) return `<div class="ev-dom-need"><p class="ev-dom-need-h">${r.dns?.under && !r.hosted ? underWaits(r) : `<b>${e(r.host)}</b> ${r.hosted ? 'is not verified yet. The platform wrote its record with the others here: press Verify, or leave it, the platform checks daily' : `needs its record where you manage the domain's DNS${String(r.status || '').toUpperCase() === 'FAILED' ? '; it was found before and is missing now' : ''}`}.`}</p>${r.verifyRecord && !r.hosted && !r.dns?.under ? recordHtml('The verification record', r.verifyRecord) : ''}<div class="act-row">${stateLead('domain-verify', 'checkCircle', 'Verify', { out: ev.checking === r.host, busyWord: 'Checking…' }, `data-host="${e(r.host)}" data-tip="Look for the TXT record now"`, 'btn-primary')}${r !== p ? two(r.host, 'remove', 'trash', `Remove ${r.host} from this domain`, 'Remove this name?') : ''}</div></div>`;
    if (isLive(r) || domainUseOf(r) === 'studio') return '';
    const off = r !== p ? two(r.host, 'remove', 'trash', `Remove ${r.host} from this domain`, 'Remove this name?') : '', beside = asked.get(normHost(r.host));
    if (beside) return `<div class="ev-dom-need"><p class="ev-dom-need-h"><b>${e(r.host)}</b> goes live with <b>${e(beside)}</b>.</p>${off ? `<div class="act-row">${off}</div>` : ''}</div>`;
    for (const n of goesLiveAt(r.host)) asked.set(normHost(n), r.host);
    return `<div class="ev-dom-need"><p class="ev-dom-need-h"><b>${e(r.host)}</b> is verified and not live yet.</p><div class="act-row">${serveControl(r, { live })}${off}</div></div>`;
  }).join('') : '';
  const source = shared ? `<p class="acct-card-note ev-dom-note">Source: <a href="${e(shared)}" target="_blank" rel="noopener">${e(hostOnly(shared))}</a>. This is where the platform publishes and stores the site.</p>` : '';
  // the head name's registration and renewal (2026-12-24): until then a held name with another name under it showed neither
  const reg = registrarHtml(p, (k, icon, tip, sure) => two(p.host, k, icon, tip, sure));
  // the head name's DNS (2026-12-24): where its move stands, its records and the way back, as on the card of a name alone. Until then a name with another name under it offered none of them.
  const dns = p.hosted ? hostedBodyHtml(p) : keepsRecords(p) ? recordsHtml(p) : '';
  const dnsSteps = dnsStepsHtml(p, (k, icon, tip, sure) => two(p.host, k, icon, tip, sure));
  const openBtn = liveUrl ? `<a class="btn btn-sm" href="${e(liveUrl)}" target="_blank" rel="noopener" data-tip="Open the live site">${ico('globe')}<span>Open site</span></a>` : '';
  const actions = manage
    ? `<div class="ev-dom-actions act-row">${openBtn}${reg.transfer}${dnsSteps}${live.length ? two(fam.host, 'family-unserve', 'x', 'Take the website off this domain, every name of it (it stays published at its own address)', 'Take it off?') : ''}${two(fam.host, 'family-remove', 'trash', 'Remove this domain and every name under it', 'Remove the domain?')}</div>`
    : (openBtn ? `<div class="ev-dom-actions act-row">${openBtn}</div>` : '');
  return `
    <div class="ev-dom ev-dom-family">
      <div class="ev-dom-head">
        <span class="ev-dom-host">${e(fam.host)}</span>${tags}${p.hosted ? hostedTag(p.hosted) : ''}
        ${p.addedBy ? `<span class="ev-dom-when">added by ${e(p.addedBy)} ${e(D.fmtDate(p.addedAt))}</span>` : ''}
      </div>
      ${sentence}${reg.html}${list}${needs}${dns}${source}${actions}
    </div>`;
}
/* The family's rows now, for its actions. */
function familyRows(apex) { const want = normHost(apex); const fam = familiesOf(ev.domains || []).find(x => x.host === want); return fam ? fam.rows : []; }
/* Take the website off every name of the family that serves it (two-step, as one name's is). */
async function unserveFamily(apex) {
  if (ev.domArm !== `family-unserve:${apex}`) return armDomain(`family-unserve:${apex}`);
  disarmDomain(); ev.domainNote = ''; paintDomains();
  for (const r of familyRows(apex)) {
    if (!(r.serve && r.serve.status === 'SERVING')) continue;
    try { await D.apiFetch(url(`${ENV_URL}/domains/serve`), { method: 'DELETE', body: body({ host: r.host }) }); }
    catch (ex) { ev.domainNote = ex?.data?.error || D.friendlyError(ex, `Could not stop serving at ${r.host}.`); break; }
  }
  await loadDomains();
}
/* Remove the domain: every name under it, the website taken off each serving name first so nothing is left serving a
 * name the environment no longer holds (two-step). */
async function removeFamily(apex, btn = null) {
  if (ev.domArm !== `family-remove:${apex}`) return armDomain(`family-remove:${apex}`);
  disarmDomain();
  if (btn?.disabled) return;
  D.showError('evDomainError', '');
  const done = busy(btn, 'Removing…');
  try {
    const rows = familyRows(apex);
    for (const r of rows) { if (r.serve && r.serve.status === 'SERVING') { try { await D.apiFetch(url(`${ENV_URL}/domains/serve`), { method: 'DELETE', body: body({ host: r.host }) }); } catch { /* the remove below says what failed */ } } }
    for (const r of rows.slice().reverse()) await post(`${ENV_URL}/domains/remove`, { host: r.host });
    await loadDomains();
  } catch (ex) { await loadDomains(); D.showError('evDomainError', errText(ex, 'Could not remove that domain.')); }
  finally { done(); }
}

/** The link door: a name held at a registrar account connected under Connected accounts. */
function linkDoorHtml(full) {
  const e = D.escapeHtml;
  const conns = dnsConnections();
  if (!conns.length) return '';
  return `
    <div class="ev-dom-row ev-dom-link">
      <select class="acct-input acct-select" id="evLinkConn" aria-label="Registrar account">${conns.map(c => `<option value="${e(c.id)}">${e(c.label)} (${e(providerLabel(c.provider))})</option>`).join('')}</select>
      <input class="acct-input" type="text" id="evLinkHost" maxlength="253" placeholder="example.com" autocomplete="off" spellcheck="false" autocapitalize="off" ${full ? 'disabled' : ''} />
      ${leadBtn('domain-link', 'link', 'Link', full ? 'disabled' : '', 'btn-primary')}
    </div>
    <p class="acct-card-note ev-dom-door">A name held in that registrar account. The platform writes its records itself; nothing to paste.</p>
    ${ev.linkNote ? `<p class="acct-card-note">${e(ev.linkNote)}</p>` : ''}`;
}

/** The DNS door (2026-09-16): a domain from anywhere, its settings managed by the platform from one button. */
function dnsDoorHtml(full) {
  const e = D.escapeHtml;
  const s = ev.dnsDoor || {};
  return `
    <div class="ev-dom-row ev-dom-host-door">
      <input class="acct-input" type="text" id="evDnsHost" maxlength="253" placeholder="example.com" autocomplete="off" spellcheck="false" autocapitalize="off" ${full || s.busy ? 'disabled' : ''} />
      ${stateLead('domain-dns-start', 'globe', 'Manage its DNS here', { out: !!s.busy, busyWord: 'Looking it up…' }, full && !s.busy ? 'disabled' : '', 'btn-primary')}
    </div>
    <p class="acct-card-note ev-dom-door">The domain stays where you bought it. Its settings move here, nothing changes until you say so, and you can hand it back any time.</p>
    ${s.note ? `<p class="acct-card-note">${e(s.note)}</p>` : ''}`;
}
/** The tag on a row the DNS door touched. */
function hostedTag(h) {
  const p = String(h?.phase || '').toUpperCase();
  if (p === 'MANAGED') return '<span class="acct-tag is-verified">DNS managed here</span>';
  if (p === 'SWITCHING') return '<span class="acct-tag is-pending">switching DNS</span>';
  if (p === 'MOVED') return '<span class="acct-tag is-bad">DNS moved away</span>';
  return '<span class="acct-tag is-pending">DNS copied, not switched</span>';
}
/** What a row the DNS door touched says, by phase. */
function hostedBodyHtml(d) {
  const e = D.escapeHtml;
  const h = d.hosted || {};
  const phase = String(h.phase || 'REVIEW').toUpperCase();
  const busy = ev.dnsBusy === d.host;
  // which of the row's requests is out (dnsAdd, dnsSwitch, dnsCheck, dnsCancel): that one turns and says so, the rest wait
  const act = busy ? ev.dnsAct || '' : '';
  const waitWord = 'Wait for the DNS change being made';
  // the steps are for whoever can take them (the service refuses the rest); everyone on the team reads where it stands
  const manage = canManageDomains(), steps = html => (manage ? `
      <div class="ev-dom-actions act-row">${html}</div>` : '');
  const records = recordsHtml(d);
  const note = (ev.dnsNote || {})[d.host] || '';
  const ns = (h.nameServers || []).map(n => `<li><code>${e(n)}</code> <button class="btn btn-sm btn-ico" type="button" data-env-action="domain-copy" data-text="${e(n)}" aria-label="Copy" data-tip="Copy">${ico('copy')}</button></li>`).join('');
  const more = manage && (phase === 'REVIEW' || phase === 'SWITCHING') ? `
      <details class="ev-dom-more"><summary>Add records we did not find</summary>
        <p class="acct-card-note ev-dom-note">Paste a zone file exported from where the domain lives today (from Microsoft 365, the DNS records file it gives you), or type names we should look up, one per line (for example <code>intranet</code>).</p>
        <textarea class="acct-input ev-dom-zonefile" id="evDnsFile-${e(d.host)}" rows="4" placeholder="Zone file, or Microsoft 365’s DNS records file (optional)"></textarea>
        <textarea class="acct-input ev-dom-names" id="evDnsNames-${e(d.host)}" rows="2" placeholder="Names, one per line (optional)"></textarea>
        <div class="ev-dom-actions">${stateLead('domain-dns-add', 'plus', 'Add', { out: act === 'add', busyWord: 'Adding…', waiting: busy && act !== 'add' ? waitWord : '' }, `data-host="${e(d.host)}"`)}</div>
      </details>` : '';
  // a registrar's own name can end in a period ("Spaceship, Inc."): a sentence that ends with it takes no second one
  const ends = name => `${e(name)}${/\.$/.test(name) ? '' : '.'}`;
  const checkNow = stateLead('domain-dns-check', 'refresh', 'Check now', { out: act === 'check', busyWord: 'Checking…', waiting: busy && act !== 'check' ? waitWord : '' }, `data-host="${e(d.host)}"`);
  let body = '';
  if (phase === 'REVIEW') {
    body = `
      <p class="acct-card-note ev-dom-note">Copied ${e(String(h.recordCount || 0))} record${h.recordCount === 1 ? '' : 's'} from ${h.registrar ? `${e(h.dnsHost || 'the current host')}, a domain bought at ${ends(h.registrar)}` : ends(h.dnsHost || 'the current host')} <b>Nothing has changed for ${e(d.host)} yet.</b>${manage ? ' Look the records over, then switch.' : ''}</p>
      ${h.lastError ? `<p class="acct-error ev-dom-note">${e(h.lastError)}</p>` : ''}
      ${records}
      ${more}${steps(stateLead('domain-dns-switch', 'zap', 'Switch to PragOptics', { out: act === 'switch', busyWord: 'Switching…', waiting: busy && act !== 'switch' ? waitWord : '' }, `data-host="${e(d.host)}"`, 'btn-primary'))}`;
  } else if (phase === 'SWITCHING') {
    const byPlatform = String(h.switchedBy || '').startsWith('platform:') || String(h.switchedBy || '').startsWith('connection:');
    body = byPlatform ? `
      <p class="acct-card-note ev-dom-note">The nameservers were set at ${ends(h.registrar || 'your registrar')} <b>Checking.</b> This usually takes a few minutes and can take up to a day. Everything keeps working while we wait.</p>
      ${records}${steps(checkNow)}` : `
      <p class="acct-card-note ev-dom-note">${manage ? `Sign in at ${e(h.registrar || 'your registrar')} and paste these lines where it says <b>nameservers</b>, replacing what is there. Then press I did it.` : `Waiting for the nameservers at ${e(h.registrar || 'the registrar')} to be changed to these:`}</p>
      <ul class="ev-dom-ns">${ns}</ul>
      ${h.lastError ? `<p class="acct-error ev-dom-note">${e(h.lastError)}</p>` : ''}
      ${records}
      ${more}${steps(stateLead('domain-dns-check', 'check', 'I did it', { out: act === 'check', busyWord: 'Checking…', waiting: busy && act !== 'check' ? waitWord : '' }, `data-host="${e(d.host)}"`, 'btn-primary'))}`;
  } else if (phase === 'MANAGED') {
    body = `
      <p class="acct-card-note ev-dom-note">Managed by PragOptics${h.managedAt ? ` since ${e(D.fmtDate(h.managedAt))}` : ''}. Email, your website and the software's address are set here from now on; the domain itself stays at ${ends(h.registrar || 'your registrar')}</p>
      ${records}`;
  } else {
    body = `
      <p class="acct-error ev-dom-note">${e(h.lastError || `${d.host} no longer answers from PragOptics.`)}</p>
      ${manage ? `<p class="acct-card-note ev-dom-note">Point it back at these nameservers to keep it managed here, or hand it back.</p>
      <ul class="ev-dom-ns">${ns}</ul>` : ''}
      ${records}${steps(checkNow)}`;
  }
  if (note) body += `<p class="acct-card-note ev-dom-note">${e(note)}</p>`;
  if ((ev.dnsBack || {})[d.host]) body += `<p class="acct-card-note ev-dom-note">To hand it back, first set these nameservers at ${e(h.registrar || 'your registrar')} again, wait for the change to show, then press Hand DNS back once more.</p><ul class="ev-dom-ns">${(ev.dnsBack[d.host] || []).map(n => `<li><code>${e(n)}</code> <button class="btn btn-sm btn-ico" type="button" data-env-action="domain-copy" data-text="${e(n)}" aria-label="Copy" data-tip="Copy">${ico('copy')}</button></li>`).join('')}</ul>`;
  return body;
}

function domainsHtml() {
  const e = D.escapeHtml;
  const manage = canManageDomains();
  const rows = ev.domains;
  const limit = ev.domainLimit;
  const full = rows && limit && rows.length >= limit;
  // A registration in flight (2026-10-19, Cameron: the held-card sentence sat under "I need a domain" beside the
  // two choices, "bogus looking ... hidden in plain sight ... confusing"): it is a row of its own at the top of the
  // card, tagged registering, and the chooser and the wizard stay out of the way until the registry answers.
  // The backend lists it once the hold is authorized; until that webhook lands the row comes from this card's own
  // confirmed hold, so the state never flickers back to the chooser.
  const paidReg = ev.reg && ev.reg.step === 'paid' && ev.reg.quote ? ev.reg : null;
  const listed = ev.registrations || [];
  const ownRow = paidReg && !listed.some(x => x.host === paidReg.quote.host)
    ? [{ host: paidReg.quote.host, orderId: String(paidReg.order?.orderId || ''), status: 'ORDERED', error: '', contact: null }] : [];
  const regs = [...ownRow, ...listed];
  const inFlight = regs.some(r => r.status !== 'FAILED');
  const summary = rows == null ? 'loading' : !rows.length && !regs.length ? 'none yet' : `${rows.length ? `${countWord(familiesOf(rows).length, 'domain', 'domains')}${rows.length !== familiesOf(rows).length ? ` · ${countWord(rows.length, 'name', 'names')}` : ''}${limit ? ` of ${limit}` : ''}` : ''}${rows.length && regs.length ? ' · ' : ''}${regs.length ? countWord(regs.length, 'registering', 'registering') : ''}`;
  const keeper = (rows || []).find(writesUnder);
  const list = rows == null ? '<p class="acct-loading">Loading domains…</p>'
    : !rows.length ? (regs.length ? '' : `<p class="acct-empty">No domain yet.</p>`)
    : `<div class="ev-domains">${familiesOf(rows).map(domainFamilyHtml).join('')}</div>`;
  // THE GUIDED DOMAIN WIZARD (2026-10-09, Cameron: a real interactive walk, both paths spelled out, not terse tabs).
  // Two clear choices up front, then the walk for each, reusing the connect / link / dns / register doors and their ops.
  const owner = myRole() === 'owner';
  const CONNECT_WAYS = new Set(['connect', 'link', 'dns']);
  if (manage && !CONNECT_WAYS.has(ev.domTab) && ev.domTab !== 'register') ev.domTab = 'connect';
  const ownOn = manage && CONNECT_WAYS.has(ev.domTab);
  const buyOn = manage && ev.domTab === 'register';
  // THE SETUP WAITS BEHIND "ADD A DOMAIN" once a domain exists (2026-11-02): the chooser and its doors are a screen of
  // their own; a person with a domain in place sees their domain, not the walk to add one, until they ask for it.
  const showSetup = manage && !inFlight && (!(rows && rows.length) || !!ev.domAdd);
  // A full plan says so in place of Add a domain, with the way to more (2026-12-11).
  const addBtn = manage && !inFlight && rows && rows.length && full && !ev.domAdd
    ? `<div class="acct-actions-row ev-dom-add"><p class="ev-serve-what">This plan holds ${e(countWord(limit, 'domain', 'domains'))}, all in use.</p><a class="btn btn-sm" href="#account?section=subscription">See plans</a></div>`
    : manage && !inFlight && rows && rows.length ? `<div class="acct-actions-row ev-dom-add">${ev.domAdd ? iconBtn('dom-add-toggle', 'x', 'Close the domain setup') : leadBtn('dom-add-toggle', 'plus', 'Add a domain')}</div>` : '';
  const chooser = showSetup ? `
    <p class="acct-card-note ev-dom-lead">Set up a domain for your team. Your mail, licenses and website go on a domain you control. Start with one you already own, or get one.</p>
    <div class="ev-dom-choose" role="group" aria-label="How do you want to set up your domain">
      <button class="ev-dom-pick ${ownOn ? 'is-on' : ''}" type="button" data-env-action="dom-tab" data-tab="connect" aria-pressed="${ownOn}">
        <span class="ev-dom-pick-ico">${ico('globe', 20)}</span>
        <span class="ev-dom-pick-t">I already own a domain</span>
        <span class="ev-dom-pick-d">Point a domain you have at PragOptics. Add one record to prove it is yours.</span>
      </button>
      ${owner && !ev.domainNote ? `<button class="ev-dom-pick ${buyOn ? 'is-on' : ''}" type="button" data-env-action="dom-tab" data-tab="register" aria-pressed="${buyOn}">
        <span class="ev-dom-pick-ico">${ico('search', 20)}</span>
        <span class="ev-dom-pick-t">I need a domain</span>
        <span class="ev-dom-pick-d">Search a name, see the registrar's price with no markup, and register it in your name.</span>
      </button>` : ''}
    </div>` : '';
  let door = '';
  if (manage && inFlight) {
    door = '';   // the registering row carries the state; the chooser and the wizard return once the registry answers
  } else if (manage && showSetup) {
    if (ownOn) {
      // the ways to connect a domain you own (2026-10-10, Cameron: name the buttons for an everyday, non-coding person;
      // the mechanics live in the tooltip and the explainer, not the label): keep it where it is and add records, let a
      // connected registrar do it, or hand the whole domain's settings to the platform. "Transfer" is kept out of the
      // last one on purpose: nothing is transferred (the domain stays at its registrar), and that word belongs to the
      // real registrar-transfer feature still to come.
      const ways = [
        ['connect', 'Link PragOptics', 'Keep your domain where it is. Add the records we give you, nothing else changes.'],
        ...(dnsConnections().length ? [['link', 'Use a connected registrar', 'We write the records for you through a registrar account you connected.']] : []),
        ['dns', 'Let PragOptics run it', 'Hand the domain\'s settings to us. We copy what it has, then run it, and you can hand it back any time.']
      ];
      const waysBar = `<div class="ev-dom-ways" role="tablist" aria-label="How to connect the domain you own">${ways.map(([k, label, tip]) => `<button class="ev-dom-way ${ev.domTab === k ? 'is-on' : ''}" type="button" role="tab" aria-selected="${ev.domTab === k}" data-env-action="dom-tab" data-tab="${k}"${tip ? ` data-tip="${e(tip)}"` : ''}>${e(label)}</button>`).join('')}</div>`;
      let inner = '';
      if (ev.domTab === 'connect') inner = `
        <div class="ev-dom-row">
          <input class="acct-input" type="text" id="evDomainHost" maxlength="253" placeholder="example.com" autocomplete="off" spellcheck="false" autocapitalize="off" ${full ? 'disabled' : ''} />
          ${leadBtn('domain-add', 'plus', 'Add', full ? 'disabled' : '', 'btn-primary')}
        </div>
        <p class="acct-card-note ev-dom-door">Enter the domain you own, like example.com. We give you one TXT record to add at your registrar; nothing else changes. Then press Verify. When you put a website live on it, www goes live with it.${keeper ? ` A name under ${e(keeper.host)}, like shop.${e(keeper.host)}, needs no record from you: PragOptics writes it.` : ''}${full ? ' This plan is full: remove one to add another, or move up a plan.' : ''}</p>`;
      else if (ev.domTab === 'link') inner = linkDoorHtml(full);
      else if (ev.domTab === 'dns') inner = dnsDoorHtml(full);
      door = `${waysBar}${inner}`;
    } else if (buyOn) {
      door = registerHtml();
    }
  } else if (!manage) {
    door = `<p class="acct-card-note">The owner, an admin or a developer connects domains; everyone on the team sees them here.</p>`;
  }
  return cardHtml({
    key: 'domains', icon: 'globe', title: 'Domains', summary, explain: explainLink('domains', 'How domains work'),
    body: `
      ${list}
      ${attachHtml()}
      ${registrationsHtml(regs)}
      ${addBtn}
      ${chooser}
      ${door}
      <p class="acct-error" id="evDomainError" hidden></p>
      ${ev.domainNote ? `<p class="acct-card-note ev-dom-said" role="status">${e(ev.domainNote)}</p>` : ''}`
  });
}

/* ---------- registration through PragOptics ---------- */

/** Names bought and not on the list yet: the registry is still working, or it failed. */
function registrationsHtml(rows = ev.registrations || []) {
  const e = D.escapeHtml;
  if (!rows.length) return '';
  return `
    <div class="ev-domains">
      ${rows.map(r => `
        <div class="ev-dom">
          <div class="ev-dom-head">
            <span class="ev-dom-host">${e(r.host)}</span>
            ${r.status === 'FAILED' ? '<span class="acct-tag is-bad">registration failed</span>' : '<span class="acct-tag is-pending">registering</span>'}
          </div>
          <p class="acct-card-note ev-dom-note">${r.status === 'FAILED'
            ? `The registry did not complete it${r.error ? `: ${e(String(r.error).replace(/\.$/, ''))}` : ''}. Nothing was registered. If your card was held, the hold was released and nothing was charged; if it was charged, support refunds order ${e(String(r.orderId).slice(0, 8))} in full.`
            : `Your card is held for this name, not charged${r.orderId ? ` (order ${e(String(r.orderId).slice(0, 8))})` : ''}. The registry is working; it usually takes a few minutes and this card updates on its own. The charge lands, exactly the registrar’s price, once the name is yours.`}</p>
          ${r.status === 'FAILED' && myRole() === 'owner' ? `
          <div class="ev-dom-actions">
            ${stateLead('domain-reg-retry', 'refresh', 'Try again', { out: ev.regRetrying === r.orderId, busyWord: 'Trying…' }, `data-order="${e(r.orderId)}" data-host="${e(r.host)}"`, 'btn-primary')}
            ${r.contact ? leadBtn('domain-reg-fix', 'edit', 'Fix the contact', `data-order="${e(r.orderId)}" data-host="${e(r.host)}"`) : ''}
          </div>` : ''}
        </div>`).join('')}
    </div>`;
}

function registerHtml() {
  const e = D.escapeHtml;
  const r = ev.reg;
  const q = r.quote;
  const c = r.contact || {};
  const head = '';
  if (r.step === 'idle' || r.step === 'checking') {
    return `
      ${head}
      <div class="ev-dom-row">
        <input class="acct-input" type="text" id="evRegHost" maxlength="253" placeholder="yourname.com" autocomplete="off" spellcheck="false" autocapitalize="off" value="${e(r.host)}" ${r.busy ? 'disabled' : ''} />
        ${stateLead('domain-reg-check', 'search', 'Check', { out: !!r.busy, busyWord: 'Checking…' }, '', 'btn-primary')}
      </div>
      <p class="acct-card-note ev-dom-door">The registrar's price, passed through with no markup. The name is yours, in your name.</p>
      <p class="acct-error" id="evRegError" ${r.error ? '' : 'hidden'}>${e(r.error)}</p>`;
  }
  if (r.step === 'quoted') {
    if (!q.offered) {
      return `${head}<p class="acct-card-note"><b>${e(q.host)}</b>: ${e(q.reason || 'not offered here.')}</p><div class="ev-dom-actions">${leadBtn('domain-reg-cancel', 'undo', 'Try another')}</div>`;
    }
    if (!q.available) {
      // Taken: the registrar's own alternatives, available with prices, one click each.
      const sug = Array.isArray(q.suggestions) ? q.suggestions : [];
      const options = sug.length ? `
      <p class="acct-card-note ev-dom-note">Available instead:</p>
      <div class="ev-suggest">
        ${sug.map(x => `<button class="btn btn-sm ev-suggest-btn" type="button" data-env-action="domain-reg-suggest" data-host="${e(x.domain)}"><span class="ev-suggest-name">${e(x.domain)}</span><span class="ev-suggest-price">${Number.isInteger(x.priceCents) ? e(money(x.priceCents)) : ''}</span></button>`).join('')}
      </div>` : '';
      return `${head}<p class="acct-card-note"><b>${e(q.host)}</b> is taken. If it is yours, connect it above instead.</p>${options}<div class="ev-dom-actions">${leadBtn('domain-reg-cancel', 'undo', 'Try another')}</div>`;
    }
    if (q.quoteError) {
      // The registrar would not price the name: its own words, and nothing to buy at a price it will not honor.
      return `${head}<p class="acct-error"><b>${e(q.host)}</b> is available, but the registrar could not price it right now: ${e(q.quoteError.message || q.quoteError.code || 'no reason given')}</p><div class="ev-dom-actions act-row">${stateIcon('domain-reg-check', 'refresh', 'Check again', { out: !!r.busy, busyWord: 'Checking…' })}${leadBtn('domain-reg-cancel', 'undo', 'Try another', r.busy ? 'disabled' : '')}</div>`;
    }
    return `
      ${head}
      <p class="acct-card-note"><b>${e(q.host)}</b> is available: <b>${e(money(q.priceCents))}</b> for the first year${q.priceSource === 'azure-live' ? ', Azure’s current price read just now' : /^godaddy-/.test(q.priceSource || '') ? ', GoDaddy’s price right now' : ''}. ${e(q.note || '')}</p>
      <div class="ev-dom-actions">
        ${leadBtn('domain-reg-continue', 'check', 'Continue', '', 'btn-primary')}
        ${leadBtn('domain-reg-cancel', 'undo', 'Try another')}
      </div>`;
  }
  if (r.step === 'contact') {
    const f = (id, label, val, extra = '') => `<label class="acct-label" for="${id}">${label}</label><input class="acct-input" type="text" id="${id}" value="${e(val || '')}" ${extra} />`;
    // The registrant is what the customer already gave at subscription; the form opens only on Edit or when a field is missing.
    if (!r.contact || !Object.keys(r.contact).some(k => r.contact[k])) r.contact = contactFromBilling();
    const c2 = r.contact;
    const showForm = r.editContact || !contactComplete(c2);
    if (!showForm) {
      const line = [c2.address1, c2.address2, [c2.city, c2.state].filter(Boolean).join(' '), c2.postalCode, c2.country].filter(Boolean).join(', ');
      return `
      ${head}
      ${r.retryOrderId
        ? `<p class="acct-card-note"><b>${e(q.host)}</b> is paid on order ${e(String(r.retryOrderId).slice(0, 8))} and the registry refused the contact. Correct it and try again; nothing is charged again.</p>`
        : `<p class="acct-card-note"><b>${e(q.host)}</b>, ${e(money(q.priceCents))} for the first year, plus any sales tax due at your address. Your card is held for that amount, not charged, until the name is registered; then it is charged exactly what the registrar charged and the rest of the hold is released. The registry records a contact for every domain; privacy protection is on, so the public record shows the registrar's proxy, not you.</p>`}
      <dl class="ev-record ev-registrant" aria-label="Registrant">
        <dt>Registrant</dt><dd>${e([c2.nameFirst, c2.nameLast].filter(Boolean).join(' '))}${c2.organization ? `, ${e(c2.organization)}` : ''}</dd><dd>${iconBtn('domain-reg-edit-contact', 'edit', 'Edit the registrant')}</dd>
        <dt>Address</dt><dd>${e(line)}</dd><dd></dd>
        <dt>Contact</dt><dd>${e(c2.email)}, ${e(c2.phone)}</dd><dd></dd>
      </dl>
      <p class="acct-card-note ev-dom-note">Taken from your billing details. Edit if the domain should be registered to someone else.</p>
      ${r.retryOrderId ? '' : `${(q.agreements || []).filter(a => a.disclosure).map(a => `<p class="acct-card-note ev-dom-note">${e(a.disclosure)}</p>`).join('')}<label class="ev-agree"><input type="checkbox" id="evRegAgree" ${r.agree ? 'checked' : ''} /> <span>I accept the registrar agreements: ${(q.agreements || []).map(a => a.url ? `<a class="acct-inline-link" href="${e(a.url)}" target="_blank" rel="noopener noreferrer">${e(a.title || a.key)}</a>` : e(a.title || a.key)).join(', ')}, and I consent to the registrant's contact details being used for this registration.</span></label>`}
      <p class="acct-error" id="evRegError" ${r.error ? '' : 'hidden'}>${e(r.error)}</p>
      <div class="ev-dom-actions">
        ${leadBtn('domain-reg-pay', 'card', r.busy ? (r.retryOrderId ? 'Trying…' : 'Starting…') : r.retryOrderId ? 'Save and try again' : `Hold ${money(q.priceCents)} and register`, r.busy ? 'disabled' : '', 'btn-primary')}
        ${iconBtn('domain-reg-cancel', 'x', 'Cancel')}
      </div>`;
    }
    return `
      ${head}
      ${r.retryOrderId
        ? `<p class="acct-card-note"><b>${e(q.host)}</b> is paid on order ${e(String(r.retryOrderId).slice(0, 8))} and the registry refused the contact. Correct it below and try again; nothing is charged again.</p>`
        : `<p class="acct-card-note"><b>${e(q.host)}</b>, ${e(money(q.priceCents))} for the first year, plus any sales tax due at your address. Your card is held for that amount, not charged, until the name is registered; then it is charged exactly what the registrar charged and the rest of the hold is released. The registry records a contact for every domain; privacy protection is on, so the public record shows the registrar's proxy, not you.</p>`}
      <div class="ev-reg-form">
        ${f('evRegFirst', 'First name', c.nameFirst, 'autocomplete="given-name"')}
        ${f('evRegLast', 'Last name', c.nameLast, 'autocomplete="family-name"')}
        ${f('evRegOrg', 'Organization (optional)', c.organization, 'autocomplete="organization"')}
        ${f('evRegEmail', 'Email', c.email || q.contact?.email, 'autocomplete="email" inputmode="email"')}
        ${f('evRegPhone', 'Phone', c.phone, 'autocomplete="tel" inputmode="tel" placeholder="+1 555 123 4567"')}
        ${f('evRegAddr1', 'Street', c.address1, 'autocomplete="address-line1"')}
        ${f('evRegAddr2', 'Street, line 2 (optional)', c.address2, 'autocomplete="address-line2"')}
        ${f('evRegCity', 'City', c.city, 'autocomplete="address-level2"')}
        ${f('evRegState', 'State', c.state, 'autocomplete="address-level1"')}
        ${f('evRegZip', 'Postal code', c.postalCode, 'autocomplete="postal-code"')}
        ${f('evRegCountry', 'Country (two letters)', c.country || 'US', 'autocomplete="country" maxlength="2"')}
      </div>
      ${r.retryOrderId ? '' : `${(q.agreements || []).filter(a => a.disclosure).map(a => `<p class="acct-card-note ev-dom-note">${e(a.disclosure)}</p>`).join('')}<label class="ev-agree"><input type="checkbox" id="evRegAgree" ${r.agree ? 'checked' : ''} /> <span>I accept the registrar agreements: ${(q.agreements || []).map(a => a.url ? `<a class="acct-inline-link" href="${e(a.url)}" target="_blank" rel="noopener noreferrer">${e(a.title || a.key)}</a>` : e(a.title || a.key)).join(', ')}, and I consent to the registrant's contact details being used for this registration.</span></label>`}
      <p class="acct-error" id="evRegError" ${r.error ? '' : 'hidden'}>${e(r.error)}</p>
      <div class="ev-dom-actions">
        ${leadBtn('domain-reg-pay', 'card', r.busy ? (r.retryOrderId ? 'Trying…' : 'Starting…') : r.retryOrderId ? 'Save and try again' : `Hold ${money(q.priceCents)} and register`, r.busy ? 'disabled' : '', 'btn-primary')}
        ${iconBtn('domain-reg-cancel', 'x', 'Cancel')}
      </div>`;
  }
  if (r.step === 'paying') {
    return `
      ${head}
      <p class="acct-card-note"><b>${e(q.host)}</b>, ${e(money(r.order?.breakdown?.totalCents ?? q.priceCents))}${r.order?.breakdown?.taxCents ? ` including ${e(money(r.order.breakdown.taxCents))} tax` : ''}. Order ${e(String(r.order?.orderId || '').slice(0, 8))}.${r.order?.hold ? ' Confirming holds the amount on your card; the charge is exactly the registrar\u2019s price once the name is yours.' : ''}</p>
      <div id="evRegPayEl" class="ev-pay"></div>
      <p class="acct-error" id="evRegError" ${r.error ? '' : 'hidden'}>${e(r.error)}</p>
      <div class="ev-dom-actions">
        ${leadBtn('domain-reg-confirm', 'lock', r.busy ? (r.order?.hold ? 'Holding…' : 'Paying…') : (r.order?.hold ? 'Confirm the hold' : 'Confirm payment'), r.busy ? 'disabled' : '', 'btn-primary')}
        ${iconBtn('domain-reg-cancel', 'x', 'Cancel', r.busy ? 'disabled' : '')}
      </div>`;
  }
  if (r.step === 'paid') {
    return `${head}<p class="acct-card-note">${r.order?.hold ? `Your card is held for <b>${e(q.host)}</b>.` : `<b>${e(q.host)}</b> is paid.`} The registry is working; it usually takes a few minutes and this card updates on its own.${r.order?.hold ? ' The charge lands, exactly the registrar\u2019s price, once the name is yours.' : ''}</p>`;
  }
  if (r.step === 'done') {
    return `${head}<p class="acct-card-note"><b>${e(q.host)}</b> is registered and on the list above.</p><div class="ev-dom-actions">${leadBtn('domain-reg-cancel', 'plus', 'Register another')}</div>`;
  }
  return '';
}

function readContact() {
  const c = ev.reg?.contact || {};
  const v = (id) => { const el = document.getElementById(id); return el ? String(el.value || '').trim() : String(c[{ evRegFirst: 'nameFirst', evRegLast: 'nameLast', evRegOrg: 'organization', evRegEmail: 'email', evRegPhone: 'phone', evRegAddr1: 'address1', evRegAddr2: 'address2', evRegCity: 'city', evRegState: 'state', evRegZip: 'postalCode', evRegCountry: 'country' }[id]] || '').trim(); };
  return {
    nameFirst: v('evRegFirst'), nameLast: v('evRegLast'), organization: v('evRegOrg'), email: v('evRegEmail'), phone: v('evRegPhone'),
    address1: v('evRegAddr1'), address2: v('evRegAddr2'), city: v('evRegCity'), state: v('evRegState'), postalCode: v('evRegZip'), country: v('evRegCountry').toUpperCase()
  };
}

async function regCheck() {
  const r = ev.reg;
  // Check again from the quoted step has no input on screen: the name it quoted stands.
  const typed = document.getElementById('evRegHost');
  r.host = String(typed ? typed.value : (r.host || '')).trim();
  r.error = '';
  if (!r.host) { r.error = 'Type the name you want, e.g. yourname.com.'; paintDomains(); return; }
  r.busy = true; paintDomains();
  try {
    r.quote = await post(`${ENV_URL}/domains/register/check`, { host: r.host });
    r.step = 'quoted';
  } catch (ex) {
    r.error = errText(ex, 'Could not check that name.');
    if (ex?.data?.suggest) r.host = ex.data.suggest;
  }
  r.busy = false; paintDomains();
}

async function regPay() {
  const r = ev.reg;
  r.contact = readContact();
  if (r.retryOrderId) {
    // The paid order is retried with the corrected contact; the agreements were accepted at checkout.
    r.error = ''; r.busy = true; paintDomains();
    const orderId = r.retryOrderId, host = r.quote?.host || 'the name';
    try {
      const res = await post(`${ENV_URL}/domains/register/retry`, { orderId, contact: r.contact });
      ev.domainNote = res.outcome === 'registered' ? `${host} is registered and on the list.`
        : res.outcome === 'registering' ? `${host} is being registered; the card updates on its own.`
        : res.outcome === 'failed' ? `${host} failed again: ${res.error || 'the registry did not say why'}.`
        : '';
      ev.reg = freshReg();
      await loadDomains();
    } catch (ex) {
      r.busy = false; r.error = errText(ex, 'The retry did not run.');
      paintDomains();
    }
    return;
  }
  r.agree = !!document.getElementById('evRegAgree')?.checked;
  r.error = '';
  if (!r.agree) { r.error = 'Accept the registrar agreements to continue.'; paintDomains(); return; }
  r.busy = true; paintDomains();
  try {
    const me = D.cachedPing?.()?.user || {};
    const data = await D.apiFetch(ORDERS_CHECKOUT_URL, {
      method: 'POST',
      body: JSON.stringify({
        email: r.contact.email || me.email || '',
        name: `${r.contact.nameFirst} ${r.contact.nameLast}`.trim(),
        lines: [{ productId: r.quote.sku, qty: 1, domain: { host: r.quote.host, environmentId: ev.view?.tenant?.environmentId, contact: r.contact, agreementKeys: (r.quote.agreements || []).map(a => a.key) } }]
      })
    });
    r.order = data;
    r.step = 'paying'; r.busy = false; paintDomains();
    await ensureStripeJs().catch(() => null);
    const stripe = window.Stripe?.(window.STRIPE_PUBLISHABLE_KEY);
    if (!stripe) throw new Error('Stripe is not available right now.');
    const elements = stripe.elements({ clientSecret: data.clientSecret, appearance: stripeAppearance() });
    const el = elements.create('payment', CARD_FIELDS);
    el.mount('#evRegPayEl');
    r.stripe = stripe; r.elements = elements;
  } catch (ex) {
    r.busy = false;
    r.error = errText(ex, 'Could not start the order.');
    if (r.step === 'paying') r.step = 'contact';
    paintDomains();
  }
}

// A failed registration tried again: the order goes back to ORDERED and is
// fulfilled now; the card reads the outcome from the list.
async function retryRegistration(orderId, host) {
  if (!orderId) return;
  D.showError('evDomainError', '');
  ev.regRetrying = orderId; paintDomains();
  try {
    const r = await post(`${ENV_URL}/domains/register/retry`, { orderId });
    ev.regRetrying = '';
    ev.domainNote = r.outcome === 'registered' ? `${host} is registered and on the list.`
      : r.outcome === 'registering' ? `${host} is being registered; the card updates on its own.`
      : r.outcome === 'failed' ? `${host} failed again: ${r.error || 'the registry did not say why'}.`
      : '';
    await loadDomains();
  } catch (ex) {
    ev.regRetrying = ''; paintDomains();
    D.showError('evDomainError', errText(ex, 'The retry did not run.'));
  }
}

// Fix the contact: the registrant form again, prefilled from the contact the
// registry refused, on the same paid order.
function fixRegistrationContact(orderId, host) {
  const reg = (ev.registrations || []).find(x => x.orderId === orderId);
  if (!reg) return;
  const c = reg.contact || {};
  const a = c.addressMailing || {};
  ev.reg = {
    ...freshReg(), step: 'contact', retryOrderId: orderId, editContact: true,
    quote: { host: host || reg.host, priceCents: null, agreements: [], contact: { email: c.email || '' } },
    contact: {
      nameFirst: c.nameFirst || '', nameLast: c.nameLast || '', organization: c.organization || '', email: c.email || '', phone: c.phone || '',
      address1: c.address1 || a.address1 || '', address2: c.address2 || a.address2 || '', city: c.city || a.city || '', state: c.state || a.state || '',
      postalCode: c.postalCode || a.postalCode || '', country: c.country || a.country || 'US'
    }
  };
  ev.domainNote = '';
  paintDomains();
  document.getElementById('evRegFirst')?.scrollIntoView({ block: 'center' });
}

async function regConfirm() {
  const r = ev.reg;
  if (!r.stripe || !r.elements) return;
  r.error = ''; r.busy = true;
  const btn = document.querySelector('[data-env-action="domain-reg-confirm"]');
  if (btn) { btn.disabled = true; btnLabel(btn, 'Paying…'); }
  try {
    const { error, paymentIntent } = await r.stripe.confirmPayment({
      elements: r.elements,
      confirmParams: { return_url: `${location.origin}${location.pathname}?post=domain` },
      redirect: 'if_required'
    });
    // the site's own sentence for what Stripe answered, never Stripe's own text
    if (error) throw Object.assign(new Error(cardErrorWords(error, { doing: 'pay' })), { plain: true });
    // A hold (2026-09-22): Stripe answers requires_capture, and that is the success; the charge lands when the name is registered.
    if (paymentIntent && !['succeeded', 'processing', 'requires_capture'].includes(paymentIntent.status)) throw Object.assign(new Error('The payment did not go through. Try again, or use another card.'), { plain: true });
    r.step = 'paid'; r.busy = false; r.stripe = null; r.elements = null;
    paintDomains();
    pollRegistration(r.quote.host);
  } catch (ex) {
    // A declined card: the error shows, the box stays mounted (paintDomains
    // re-mounts it), and Confirm payment works again with another card.
    r.busy = false; r.error = ex?.plain ? ex.message : cardErrorWords(ex, { doing: 'pay' });
    paintDomains();
  }
}

async function pollRegistration(host) {
  const r = ev.reg;
  for (let i = 0; i < 40 && ev.reg === r && r.step === 'paid'; i++) {
    await new Promise(res => setTimeout(res, 6000));
    if (ev.reg !== r || r.step !== 'paid') return;
    await loadDomains();
    if ((ev.domains || []).some(d => d.host === host)) { r.step = 'done'; paintDomains(); return; }
    if ((ev.registrations || []).some(x => x.host === host && x.status === 'FAILED')) { r.step = 'idle'; r.host = ''; paintDomains(); return; }
  }
}

/* ---------- keys ---------- */

/* ---------- connected accounts ---------- */

const PROVIDER_ICON = { printful: 'Print', twilio: 'SMS', shippo: 'Ship', stripe: 'Pay', github: 'Git', microsoft: '365', shopify: 'Shop', google: 'AI', openai: 'AI', anthropic: 'AI' };

function providerOf(id) { return (ev.connProviders || []).find(p => p.id === id) || null; }
/** The name a provider goes by, when the backend's list has not said it (2026-12-11: never "Github"). */
const PROVIDER_NAMES = { github: 'GitHub', microsoft: 'Microsoft 365', google: 'Google', shopify: 'Shopify', stripe: 'Stripe', twilio: 'Twilio', shippo: 'Shippo', printful: 'Printful', spaceship: 'Spaceship', openai: 'OpenAI', anthropic: 'Anthropic' };

/** The non-secret identity of a connection for the row: the provider says
 *  which field or detail names the account (never a secret). */
function connIdentity(c) {
  const e = D.escapeHtml;
  const d = c.detail || {}, f = c.fields || {};
  if (isManagedPrintful(c)) return e(printfulConnectionWords(c).identity);
  if (c.provider === 'stripe') return e([d.accountId, d.mode, d.publishableKey ? 'both keys' : '', isManagedStripe(c) ? (d.accountName || d.businessName) : ''].filter(Boolean).join(' · '));
  if (isManagedTwilio(c)) return e([d.friendlyName, d.accountSid, d.type ? `${String(d.type).toLowerCase()} account` : ''].filter(Boolean).join(' · ') || 'not yet authorized');
  if (c.provider === 'twilio') return e(d.friendlyName || f.accountSid || '');
  if (isManagedShippo(c)) return e(shippoConnectionWords(c).identity);
  if (isManagedShopify(c)) return e(c.status === 'ACTIVE' ? [d.name, d.domain || d.shop, d.productCount !== undefined ? `${d.productCount} products` : ''].filter(Boolean).join(' · ') : [d.shop, shopifyManagedBy(c) === 'self' ? 'waiting for your approval' : 'waiting for the supplier'].filter(Boolean).join(' · '));
  if (c.provider === 'shippo') return e(d.mode ? `${d.mode} token` : '');
  if (isManagedGoogle(c)) return e([d.email, d.projectId ? `project ${d.projectId}` : (d.email ? 'no paying project picked yet' : 'not yet signed in')].filter(Boolean).join(' · '));
  if (isManagedGithub(c)) return e(c.status === 'ACTIVE' ? [d.login ? `@${d.login}` : '', d.accountType === 'Organization' ? 'organization' : '', d.repositorySelection === 'all' ? 'every repository' : d.repositorySelection === 'selected' ? 'the repositories picked' : ''].filter(Boolean).join(' · ') : (d.uninstalled ? 'the app was removed at GitHub' : d.declined ? 'not installed' : 'not installed yet'));
  if (c.provider === 'github') return e(d.login ? `@${d.login}` : '');
  // who signed in stays off the row until the sign-in is finished (the backend keeps it aside)
  if (isManagedMicrosoft(c)) return e([d.org, d.account].filter(Boolean).join(' · ') || (d.awaitingConfirm ? 'signed in, not finished yet' : 'not yet signed in'));
  if (c.provider === 'microsoft') return e(d.org || f.tenantId || '');
  return e(Object.values(f)[0] || '');
}

/** Remove's question (2026-12-21, Cameron: "THE UI CHANGES AROUND ONCE YOU CLICK THE FUCKING BUTTON"): a line of its own
 *  under the row, so no button in the row moves, and it stays until Remove or Keep it is pressed. */
function connRemoveQuestion(c) {
  const e = D.escapeHtml;
  const what = isManagedShopify(c)
    ? (c.status === 'ACTIVE' ? 'Its approval at Shopify ends, its stored credentials are deleted and its synced products are removed.' : 'Its link stops working. Nothing was connected yet.')
    : 'Its stored credential is deleted and anything using it stops.';
  return `<p class="acct-card-note ev-row-note">Remove <b>${e(c.label)}</b>? ${e(what)}</p>
    <span class="act-row"><button class="btn btn-sm is-danger" type="button" data-env-action="conn-remove" data-confirm="1" data-id="${e(c.id)}" data-label="${e(c.label)}">${ico('trash')}<span>Remove</span></button><button class="btn btn-sm" type="button" data-env-action="conn-remove-cancel">Keep it</button></span>`;
}
/**
 * WHERE AN ACCOUNT STANDS, said once: its tag, its group in the list and the card's own count all come from here (2026-12-24;
 * they were two rules, and a GitHub or Google connection that was started and never finished had no words of its own, so its
 * tag read "verified"). An account whose standing this page does not know is never shown as connected.
 *   state  connected | waiting (someone has a step to take) | off (it stopped working) | history (past labels only) | closed
 *   word   the tag's word;  tip  the sentence behind it;  tone  the tag's colour where it is not the state's own
 */
function connStanding(c) {
  const d = c.detail || {}, error = String(c.lastError || '');
  const say = (state, word, tip = '', tone = '') => ({ state, word, tip, tone });
  // closing (2026-09-24, agreement 13.3): the owner closed the account and every stored credential was deleted; only a
  // member of the paused environment can still read the list, and the row is the record
  if (c.status === 'CLOSED') return say('closed', 'deleted when the account closed', 'The credential was deleted for good. The account itself stays yours at its provider.');
  if (isManagedShippo(c) && d.historyOnly) return say('history', shippoConnectionWords(c).label, shippoConnectionWords(c).needs);
  if (isManagedPrintful(c)) { const w = printfulConnectionWords(c); return say(w.connected ? 'connected' : c.status === 'REJECTED' || d.disconnected ? 'off' : 'waiting', w.status, w.billing); }
  if (isManagedMicrosoft(c)) return msStanding(c);   // its own words first: a REJECTED Microsoft row reads disconnected, never rejected
  if (isManagedGithub(c) && c.status === 'REJECTED') return say('off', d.uninstalled ? 'removed at GitHub' : 'disconnected', error);
  if (c.status === 'REJECTED') return say('off', d.disconnected ? 'disconnected' : 'rejected', error);
  // a pasted Microsoft credential may still check out, but nothing reads through it (pastedMicrosoftWords): never "verified"
  if (c.provider === 'microsoft') return say('waiting', 'not used', 'The software reads Microsoft 365 only through a connection made through PragOptics, never through a pasted credential.');
  if (isManagedShopify(c)) {
    if (c.status === 'ACTIVE') return say('connected', 'connected', `${d.name || d.shop || 'The supplier'} approved this environment on their store.`);
    if (d.declined) return say('waiting', 'declined', error);
    return shopifyManagedBy(c) === 'self'
      ? say('waiting', 'waiting for your approval', 'Open this connection’s approval link in this browser and approve it in Shopify; the row reads connected once you do.')
      : say('waiting', 'waiting for the supplier', 'Send the supplier their link; the row reads connected once they approve.');
  }
  if (isManagedShippo(c)) {
    const w = shippoConnectionWords(c), tip = w.needs || 'Shippo bills this connected account directly for labels.';
    return shippoCanBuy(c) ? say('connected', 'connected', tip) : say(d.disconnected ? 'off' : 'waiting', w.label, tip, w.kind === 'bad' ? 'bad' : '');
  }
  if (isManagedTwilio(c)) {
    if (c.status === 'ACTIVE') return say('connected', 'connected', d.type === 'Trial' ? 'A trial account: Twilio limits what it can do until it is upgraded.' : 'Twilio bills you directly; the platform acts on a subaccount inside your account.');
    if (d.status === 'suspended') return say('off', 'suspended', error);
    if (d.declined) return say('waiting', 'declined', error);
    return say('waiting', 'not authorized', error || 'Waiting for you to authorize PragOptics at Twilio.');
  }
  if (isManagedStripe(c)) {
    const s = stripeState(d);
    if (s.kind === 'active') return say('connected', 'active', s.text);
    if (s.kind === 'payments') return say('connected', 'payments on', s.text);
    if (s.kind === 'action') return say('waiting', 'action needed', s.text, 'bad');
    return say('waiting', s.kind === 'review' ? 'in review' : 'setup incomplete', s.text);
  }
  if (isManagedGithub(c)) {
    if (c.status === 'ACTIVE') return say('connected', 'connected', `The PragOptics app is installed${d.login ? ` on @${d.login}` : ''}.`);
    if (githubSuspended(c)) return say('off', 'suspended', error);
    return say('waiting', d.declined ? 'declined' : 'not installed yet', connWaitingWords(c));
  }
  if (isManagedGoogle(c)) {
    if (c.status === 'ACTIVE') return say('connected', 'connected', d.projectId ? `Google bills your project ${d.projectId} for the answers.` : '');
    return say('waiting', d.declined ? 'declined' : googleSignedIn(c) ? 'pick the project that pays' : 'waiting for you at Google', connWaitingWords(c));
  }
  if (c.status === 'ACTIVE') return say('connected', 'verified');
  return say('waiting', String(c.status || 'not checked').toLowerCase(), error || 'Not confirmed as working yet. The check on this row asks the provider.');
}
const CONN_TONE = { connected: 'verified', waiting: 'pending', off: 'bad', history: 'quiet', closed: 'quiet' };
/** The tag a row wears. */
function connStatusTag(c) {
  const e = D.escapeHtml, s = connStanding(c);
  return `<span class="acct-tag is-${s.tone || CONN_TONE[s.state]}"${s.tip ? ` data-tip="${e(s.tip)}"` : ''}>${e(s.word)}</span>`;
}
/** The installation exists at GitHub and GitHub has it on hold: the row carries GitHub's word for it and no flag of its own. */
function githubSuspended(c) { return isManagedGithub(c) && c.status !== 'ACTIVE' && !!c.detail?.installationId && /suspended at GitHub/i.test(String(c.lastError || '')); }
/** Signed in at Google with only the paying project left to pick (the row's own button says so too). */
function googleSignedIn(c) { const d = c.detail || {}; return !!d.email && !d.disconnected && !d.failed && !d.declined; }
/** What a GitHub or Google row that is not connected waits on: the service's own reason, or the step that is left. */
function connWaitingWords(c) {
  if (c.lastError) return String(c.lastError);
  if (isManagedGithub(c)) return 'Waiting for you to install the PragOptics app at GitHub.';
  return googleSignedIn(c) ? 'Signed in at Google. Pick the Google Cloud project that pays for the answers.' : 'Waiting for you to sign in at Google and approve PragOptics.';
}
/** A Stripe account the platform opened for this environment (Stripe Connect): no credential on the card, Stripe's own state instead. */
function isManagedStripe(c) { return c?.provider === 'stripe' && c?.detail?.managed === 'stripe-connect'; }
/** A Twilio account the customer authorized through PragOptics (Twilio Connect): no credential on the card, Twilio's own state instead. */
function isManagedTwilio(c) { return c?.provider === 'twilio' && c?.detail?.managed === 'twilio-connect'; }
/** A Shippo account the customer connected through PragOptics (Shippo OAuth): the token sits in the vault, Shippo's own state on the row. */
function isManagedShippo(c) { return c?.provider === 'shippo' && c?.detail?.managed === 'shippo-connect'; }

function connectionQuotaUsed() {
  return ev.connUsed ?? (ev.connections || []).filter(c => !(isManagedShippo(c) && c.detail.historyOnly)).length;
}

function shippoSwitchSource() {
  const rows = (ev.connections || []).filter(c => isManagedShippo(c) && c.status !== 'CLOSED');
  const purchase = rows.find(c => !c.detail.historyOnly);
  if (purchase) return shippoConnectionWords(purchase).canAuthorize ? purchase : null;
  return rows.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')))[0] || null;
}

function shippoSwitchScope(row) {
  return JSON.stringify([sessionVersion(), ev.teamId, ev.lane, ev.connectionGeneration || 0, row?.id || '', row?.detail.oauthStage || '', row?.detail.rejectedAt || '']);
}

function shippoSwitchHtml(row) {
  const e = D.escapeHtml;
  const scope = shippoSwitchScope(row);
  const d = row?.detail || {};
  const disabled = ev.connBusy || ev.connTesting ? 'disabled' : '';
  const retryNew = !d.historyOnly && d.oauthMode === 'new';
  const previous = d.oauthStage === 'account_mismatch' && d.returnedEmail
    ? `<p class="acct-card-note" role="status">Shippo returned <strong>${e(d.returnedEmail)}</strong>. This attempt did not connect an account.</p>` : '';
  const label = ev.connBusy ? 'Preparing secure connection…' : d.oauthStage === 'preparing_storage' ? 'Retry secure setup' : retryNew ? 'Create a new account' : 'Connect Shippo';
  return `<div class="ev-key-row" data-shippo-switch="${e(scope)}">${previous}
    <button class="btn btn-sm btn-primary" type="button" data-env-action="${retryNew ? 'conn-shippo-new' : 'conn-shippo-start'}" ${disabled}>${label}</button></div>`;
}

function shippoAccountChoice(c, manage) {
  if (!isManagedShippo(c)) return '';
  const words = shippoConnectionWords(c);
  if (!words.canReject) return '';
  const e = D.escapeHtml;
  const attrs = `data-id="${e(c.id)}" data-confirmation="${e(c.detail.confirmationId)}" data-account="${e(c.detail.shippoAccountId || '')}"`;
  const disabled = ev.connBusy || ev.connTesting ? 'disabled' : '';
  const detected = words.canCreateNew;
  return `${words.canConfirm ? `<p class="acct-card-note">Shippo identified <strong>${e(c.detail.shippoAccountEmail)}</strong>. This account will pay for new labels if you use it.</p>` : ''}
    ${manage ? `<div class="ev-key-row" data-shippo-switch="${e(shippoSwitchScope(c))}">
      ${words.canConfirm ? `<button type="button" class="btn btn-sm btn-primary" data-env-action="conn-shippo-confirm" ${attrs} ${disabled}>Use this account</button>` : ''}
      <button type="button" class="btn btn-sm" data-env-action="${detected ? 'conn-shippo-new' : 'conn-shippo-reject'}" ${attrs} ${disabled}>${detected ? 'Create a new account' : 'Choose a different account'}</button>
    </div>`
    : '<p class="acct-card-note">An authorized environment manager can confirm which account pays for labels.</p>'}`;
}
function isManagedShopify(c) { return c?.provider === 'shopify' && c?.detail?.managed === 'shopify-supplier'; }
/**
 * Microsoft 365 through PragOptics (2026-09-23): the owner or an admin signs in at Microsoft once and approves PragOptics;
 * the platform keeps only Microsoft's grant, in the vault, and the software reads SharePoint through it. Live lane only
 * (Microsoft has no test mode; the software reads through the live row from either lane). The pasted Microsoft kind is
 * no longer offered (SOFTWARE-SEAM decision 9); its old rows keep listing, testing and removing. States on the row's detail:
 * needsApproval (Microsoft asked for an administrator's approval), platformApproving (a tenant PragOptics made and
 * administers: the operator approves from the Needs attention desk and the owner is emailed), approvedAt (an approval is
 * recorded; Connect finishes), declined, failed (a sign-in that did not finish; its lastError says to connect again),
 * awaitingConfirm (signed in at Microsoft, not finished yet: the review of 2026-09-23 found nothing tied Microsoft's page
 * to the person who pressed Connect, so the platform keeps the sign-in aside until that person's own session confirms it,
 * confirmMicrosoftConnect below). awaitingConfirm is read before the approval states: a row can still carry
 * needsApproval or approvedAt from before the sign-in, and the sign-in is the newer news.
 */
function isManagedMicrosoft(c) { return c?.provider === 'microsoft' && c?.detail?.managed === 'microsoft-connect'; }
/** A Google account signed in with Google (2026-11-10): the person's grant in the vault, the paying project on the row. */
function isManagedGoogle(c) { return c?.provider === 'google' && c?.detail?.managed === 'google-oauth'; }
// THE GITHUB APP (2026-11-10): a GitHub row the PragOptics app made, installed in one press; the archive and the import read and push with its installation's token
function isManagedGithub(c) { return c?.provider === 'github' && c?.detail?.managed === 'github-app'; }
function msWaiting(c) { return (c?.status !== 'ACTIVE' && c?.status !== 'REJECTED') || c?.detail?.writeAccessPending === true; }
function msAwaiting(c) { return msWaiting(c) && !!c.detail?.awaitingConfirm; }
function msNeedsApproval(c) { return msWaiting(c) && !msAwaiting(c) && !!c.detail?.needsApproval; }
function msApproving(c) { return msNeedsApproval(c) && !!c.detail?.platformApproving; }
function msApproved(c) { return msWaiting(c) && !msAwaiting(c) && !c.detail?.needsApproval && !!c.detail?.approvedAt; }
const MS_AWAITING_WORDS = 'The Microsoft sign-in is waiting to be finished on the PragOptics page where Connect was pressed. If that page was closed, press Connect again.';
// What the row's other controls say while its sign-in is being finished (THE BUTTON RULE: disabled, saying why).
const MS_CONFIRM_WAIT = 'Wait for the Microsoft sign-in to finish';
function isManaged(c) { return isManagedPrintful(c) || isManagedStripe(c) || isManagedTwilio(c) || isManagedShippo(c) || isManagedShopify(c) || isManagedMicrosoft(c) || isManagedGithub(c) || isManagedGoogle(c); }

/** Where a Microsoft row stands (connStanding): connected, waiting for you at Microsoft, needs your Microsoft administrator, PragOptics is approving, disconnected. */
function msStanding(c) {
  const d = c.detail || {}, say = (state, word, tip) => ({ state, word, tip, tone: '' });
  if (c.status === 'ACTIVE') return say('connected', d.writeAccessPending ? 'connected · publishing approval pending' : 'connected', microsoftWriteAccess(c).words || `PragOptics uses the SharePoint access of ${d.accountName || d.account || 'the account that signed in'}.`);
  if (c.status === 'REJECTED') return say('off', 'disconnected', c.lastError || 'PragOptics can no longer read with this sign-in.');
  if (msAwaiting(c)) return say('waiting', 'waiting to be finished', 'Signed in at Microsoft. The PragOptics page where Connect was pressed finishes it.');
  if (msApproving(c)) return say('waiting', 'PragOptics is approving', "PragOptics holds your organization's administrator account and approves it for you.");
  if (msNeedsApproval(c)) return say('waiting', 'needs your Microsoft administrator', 'Your organization lets only its Microsoft administrator approve an app that reads SharePoint.');
  return say('waiting', 'waiting for you at Microsoft', msApproved(c) ? 'Approved for your organization. Connect finishes the sign-in.' : 'Waiting for you to sign in at Microsoft and approve PragOptics.');
}
/** The line under a Microsoft row that is not connected: where it stands and what to press, in plain words. */
function msStateWords(c) {
  if (c.status === 'ACTIVE') return [microsoftWriteAccess(c).words, c.lastError || ''].filter(Boolean).join(' ');
  if (c.status === 'REJECTED') return c.lastError || 'PragOptics can no longer read with this sign-in. Press Connect again.';
  if (msAwaiting(c)) return c.lastError || MS_AWAITING_WORDS;
  if (msApproving(c)) return 'PragOptics set up your Microsoft organization and holds its administrator account, so PragOptics approves it for you. The owner gets an email when it is done; then press Connect.';
  if (msNeedsApproval(c)) return c.lastError || "Your organization's Microsoft administrator has to approve PragOptics first. If that is you, press Approve for my organization. Then press Connect.";
  // an approval keeps approvedAt; start and a finished sign-in clear lastError, so one here is the sign-in that failed after it
  if (msApproved(c)) return c.lastError || 'Approved for your organization. Press Connect to sign in and finish.';
  if (c.detail?.declined) return c.lastError || 'You declined at Microsoft. Nothing was connected.';
  return c.lastError || 'Waiting for you to sign in at Microsoft and approve PragOptics.';
}
/**
 * The line under a Microsoft row pasted in by hand (tenant id, client id, secret), from before the kind stopped being
 * offered (decision 6). It still lists, checks and removes, but the software reads only the connection made through
 * PragOptics (environmentMicrosoft reads the managed row), so this row says so and names the way out: without it the
 * studio said "not connected" while this card showed a Microsoft 365 row that checked out (2026-09-24 walk).
 */
function pastedMicrosoftWords() {
  const head = 'Your own app registration, pasted in by hand. The software does not read Microsoft 365 through it';
  if ((ev.connections || []).some(isManagedMicrosoft)) return `${head}: it reads through the Microsoft 365 connection made through PragOptics, so this one can be removed.`;
  if (!canManageConnections()) return `${head}. The owner or an admin connects Microsoft 365 through PragOptics for the software to import from it.`;
  if (ev.lane === 'sandbox') return `${head}. Connect Microsoft 365 through PragOptics on Live for the software to import from it, then remove this one.`;
  // at the limit the picker is off: this row goes first
  if (ev.connLimit > 0 && connectionQuotaUsed() >= ev.connLimit) return `${head}. Remove this one, then choose Microsoft 365 under Connect above for the software to import from it.`;
  return `${head}. Choose Microsoft 365 under Connect above for the software to import from it, then remove this one.`;
}
/** What was said after a removal, per provider: what the provider still holds, and what the platform no longer does. */
function removedWords(c) {
  if (isManagedStripe(c)) return ' The Stripe account is still yours at dashboard.stripe.com.';
  if (isManagedTwilio(c)) return ' The Twilio account itself is still yours.';
  if (isManagedShippo(c)) return ' The Shippo account itself is still yours.';
  if (isManagedShopify(c)) return shopifyManagedBy(c) === 'self' ? ' The store itself is still yours.' : " The supplier's store is still theirs.";
  if (isManagedMicrosoft(c)) return ' PragOptics no longer reads from your Microsoft 365. The approval stays in your Microsoft organization until one of its administrators removes it there.';
  return '';
}

/** A Stripe requirement key in the customer's words (the same table the API uses). */
function stripeRequirementWords(key) {
  const k = String(key || '');
  const tail = k.replace(/^(person_[A-Za-z0-9]+|individual|representative|company|owners?|directors?|executives?)\./, '');
  if (k === 'external_account') return 'a bank account for payouts';
  if (/^tos_acceptance\./.test(k)) return "acceptance of Stripe's terms";
  if (k === 'business_type') return 'the business type';
  if (k === 'business_profile.url') return 'the business website';
  if (k === 'business_profile.mcc') return 'the business category';
  if (k === 'business_profile.product_description') return 'a description of what you sell';
  if (/^business_profile\.support_/.test(k)) return 'customer support details';
  if (/verification\.additional_document$/.test(tail)) return 'a proof of address document';
  if (/verification\.document$/.test(tail)) return k.startsWith('company.') ? 'a business registration document' : 'an identity document';
  if (/^(id_number|ssn_last_4)$/.test(tail)) return 'a personal ID number';
  if (/^dob\./.test(tail)) return 'a date of birth';
  if (/^address\./.test(tail)) return 'an address';
  if (/^(first_name|last_name)$/.test(tail)) return 'a legal name';
  if (tail === 'tax_id' || tail === 'vat_id') return 'a business tax ID';
  if (tail === 'name') return 'the legal business name';
  if (tail === 'phone') return 'a phone number';
  if (tail === 'email') return 'an email address';
  if (/_provided$/.test(tail)) return 'business owners and executives';
  if (/statement_descriptor/.test(k)) return 'a statement descriptor';
  return k.replace(/[._]/g, ' ');
}
function stripeWords(list) { return [...new Set((list || []).map(stripeRequirementWords))]; }
function joinWords(xs) { return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }

/**
 * Stripe's state of a managed account, from the row's detail (the API's shape of the account object's
 * requirements hash: due, pastDue, pendingVerification, errors, deadline; older rows carry only the count).
 * kind: active | payments | action | review | incomplete; text: one sentence; needs: what Stripe wants, in words.
 */
function stripeState(d = {}) {
  const pastDue = d.pastDue || [], due = d.due || [], pending = d.pendingVerification || [], errors = d.errors || [];
  const needs = stripeWords([...pastDue, ...due]);
  const count = needs.length || Number(d.currentlyDue || 0);
  const failed = errors.map(x => x.reason).filter(Boolean);
  const deadline = d.deadline ? ` by ${D.fmtDate(d.deadline)}` : '';
  if (d.chargesEnabled && d.payoutsEnabled) return { kind: 'active', text: 'This account can take payments and receive payouts.', needs: [] };
  if (d.chargesEnabled) return { kind: 'payments', text: needs.length ? `Payments are on. Payouts wait on ${joinWords(needs)}.` : "Payments are on. Payouts wait on Stripe's review.", needs };
  if (failed.length) return { kind: 'action', text: `Stripe could not verify what was given: ${failed.join(' ')}`, needs: needs.length ? needs : ['what Stripe could not verify'] };
  if (pastDue.length || d.disabledReason === 'requirements.past_due') return { kind: 'action', text: needs.length ? `Stripe disabled the account until it has ${joinWords(needs)}.` : 'Stripe disabled the account until it has what is past due.', needs: needs.length ? needs : ['what Stripe asked for'] };
  if (due.length || count > 0) return { kind: 'action', text: needs.length ? `Stripe needs ${joinWords(needs)}${deadline}.` : `Stripe needs ${count} more ${count === 1 ? 'item' : 'items'}${deadline}.`, needs: needs.length ? needs : [`${count} more ${count === 1 ? 'item' : 'items'}`] };
  if (pending.length) return { kind: 'review', text: `Stripe is verifying ${joinWords(stripeWords(pending))}. Nothing to do until it answers.`, needs: [] };
  if (d.detailsSubmitted) return { kind: 'review', text: 'Stripe has the details and is reviewing them.', needs: [] };
  return { kind: 'incomplete', text: 'Stripe still needs details. Continue the setup.', needs: [] };
}
/** The line under a managed row: what Stripe wants, or what it is doing, in the customer's words. */
function stripeNeedsHtml(c) {
  const e = D.escapeHtml;
  if (isManagedPrintful(c)) { const words = printfulConnectionWords(c); return words.needs ? `<div class="ev-conn-needs">${e(words.needs)}</div>` : ''; }
  if (isManagedStripe(c) && c.detail?.disconnected) return `<div class="ev-conn-needs">${e(c.lastError || 'PragOptics was disconnected from this Stripe account.')}</div>`;
  if (isManagedTwilio(c)) return c.status === 'ACTIVE' ? '' : `<div class="ev-conn-needs">${e(c.lastError || 'Waiting for you to authorize PragOptics at Twilio.')}</div>`;
  if (isManagedShippo(c)) { const words = shippoConnectionWords(c); return words.needs ? `<div class="ev-conn-needs">${e(words.needs)}</div>` : ''; }
  if (isManagedMicrosoft(c)) return `<div class="ev-conn-needs">${e(msStateWords(c))}${ev.msWriteConsent === c.id ? '<p>Publishing lets PragOptics create SharePoint lists and add the data you export from Studio. Microsoft grants broader site-content permissions for this; your organization may require administrator approval. Continue using the same Microsoft account. Your existing read connection is kept if you cancel.</p>' : ''}</div>`;
  if (c.provider === 'microsoft') return `<div class="ev-conn-needs">${e(pastedMicrosoftWords())}</div>`;
  if (isManagedGithub(c) || isManagedGoogle(c)) return c.status === 'ACTIVE' || c.status === 'CLOSED' ? '' : `<div class="ev-conn-needs">${e(connWaitingWords(c))}</div>`;
  if (!isManagedStripe(c) || c.status === 'REJECTED') return '';
  const d = c.detail || {}, s = stripeState(d);
  if (s.kind === 'active') return '';
  const test = d.mode === 'test' && s.kind !== 'incomplete' ? ' <span class="adm-muted">Test account: Stripe verifies only its test values here (date of birth 1901-01-01, ID number 000000000, business tax ID 000000000).</span>' : '';
  return `<div class="ev-conn-needs">${e(s.text)}${test}</div>`;
}

/**
 * A field in the words of its provider, set so every box is level with the one beside it (Cameron, 2026-12-29, of Stripe's two
 * keys): its name on one line, an example in the box when it fits there, and whatever explains it on a line of its own below.
 */
function connFieldWords(f) {
  const [label, ...why] = String(f.label || '').split(', '), hint = String(f.hint || ''), at = hint.search(/[,;] | \(/), first = at < 0 ? hint : hint.slice(0, at);
  const example = hint.length <= 32 ? hint : first.includes('…') ? first : '';
  const rest = example === hint ? '' : example ? hint.slice(at).replace(/^[,;] | ?\(|\)$/g, '') : hint;
  const says = [why.join(', '), rest].filter(Boolean).map(s => (/^[a-z]+(?: |$)/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s).replace(/\.$/, '') + '.').join(' ');   // an address stays as it is written
  return { label, example, says };
}
function connFieldsHtml(p) {
  const e = D.escapeHtml;
  if (!p) return '';
  const words = p.fields.map(connFieldWords);
  return `
    <div class="ev-conn-fields">
      ${p.fields.map((f, i) => `
        <label class="ev-conn-field">
          <span class="ev-conn-field-label">${e(words[i].label)}${f.optional ? ' (optional)' : ''}</span>
          <input class="acct-input" type="${f.secret ? 'password' : 'text'}" data-conn-field="${e(f.key)}" ${f.secret ? 'autocomplete="new-password"' : 'autocomplete="off"'} spellcheck="false" placeholder="${e(words[i].example)}" ${words[i].says ? `aria-describedby="evConnSays-${e(f.key)}"` : ''} value="${f.secret ? '' : e(ev.connDraft[f.key] || '')}" />
        </label>`).join('')}
      <label class="ev-conn-field${p.fields.length % 2 ? '' : ' is-whole'}">
        <span class="ev-conn-field-label">Name this connection</span>
        <input class="acct-input" type="text" id="evConnLabel" maxlength="60" placeholder="e.g. Shop SMS" autocomplete="off" spellcheck="false" value="${e(ev.connDraft.label || '')}" />
      </label>
    </div>
    ${p.fields.map((f, i) => (words[i].says ? `<p class="acct-card-note ev-conn-says" id="evConnSays-${e(f.key)}"><b>${e(words[i].label)}:</b> ${e(words[i].says)}</p>` : '')).join('')}
    <p class="acct-card-note ev-dom-door">Checked with ${e(p.label)} first, then kept in this environment's vault and never shown again.</p>`;
}

function printfulNameStepHtml(c) {
  if (!isManagedPrintful(c)) return '';
  const words = printfulConnectionWords(c), choosing = ev.printfulStoreNaming && ev.printfulNaming === c.id;
  if (!choosing && !(words.namingRequired && c.status === 'ACTIVE')) return '';
  const e = D.escapeHtml, manage = canManageConnections();
  return `${choosing && manage ? `<label class="ev-conn-field"><span class="ev-conn-field-label">Store name</span><input class="acct-input" id="evPrintfulName-${e(c.id)}" type="text" maxlength="120" required autocomplete="organization" value="${e(ev.connDraft.printfulNames?.[c.id] ?? words.requestedName)}" placeholder="e.g. Your store's name" /></label>
      <div class="ev-key-row"><button class="btn btn-primary btn-sm" type="button" data-env-action="conn-printful-name-save" data-id="${e(c.id)}" ${ev.connBusy ? 'disabled' : ''}>${ev.connBusy ? 'Saving…' : 'Save store name'}</button><button class="btn btn-sm" type="button" data-env-action="conn-printful-name-cancel" ${ev.connBusy ? 'disabled' : ''}>Cancel</button></div>` : ''}
    ${words.namingRequired && c.status === 'ACTIVE' ? `<p class="acct-card-note">Chosen name: <b>${e(words.requestedName)}</b>. Printful currently calls this store <b>${e(c.detail.storeName)}</b>.</p>
      <p class="acct-card-note">${manage ? 'Open this store’s Printful settings, enter the chosen name in Store name and Save. Return here and check the name to finish.' : 'An owner or admin can finish the name in Printful and verify it here.'}</p>
      ${manage && words.settingsUrl ? `<div class="ev-key-row"><a class="btn btn-sm" href="${e(words.settingsUrl)}" target="_blank" rel="noopener noreferrer">Open Printful store settings</a><button class="btn btn-sm" type="button" data-env-action="conn-printful-refresh" data-id="${e(c.id)}" ${ev.connTesting ? 'disabled' : ''}>${ev.connTesting === c.id ? 'Checking…' : 'Check store name'}</button></div>` : ''}` : ''}`;
}

function connKindWords(c) {
  const kind = isManagedShopify(c) ? (shopifyManagedBy(c) === 'self' ? 'your store' : 'supplier') : isManaged(c) ? 'via PragOptics' : `key ••••${c.hint || ''}`;
  return `${providerOf(c.provider)?.label || PROVIDER_NAMES[c.provider] || cap(c.provider)} · ${kind}`;
}
/**
 * A provider's page opened from a row: its button turns and says so; the other rows' (and this row's other door, a Microsoft
 * row waiting on an approval carries two) wait, saying why; while a Microsoft sign-in is being finished every door waits for
 * it (a door leaves the page, and the finish is still out).
 */
function connDoorBtn(c, action, icon, label, word, tip, extra, cls = '') {
  const e = D.escapeHtml, mine = ev.connBusy && ev.connRow === c.id && (!ev.connAct || ev.connAct === action);
  return stateLead(action, icon, label, { out: !!mine, busyWord: word, waiting: ev.connConfirming ? MS_CONFIRM_WAIT : ev.connBusy && !mine ? 'Wait for the account being opened' : '' }, `data-id="${e(c.id)}" ${extra} data-tip="${e(mine ? word : tip)}"`, cls);
}
/**
 * An account's own steps, in words: approve it, sign in, pick the project that pays, sync its products. They stand on the line
 * under its row, beside the sentence that asks for them (2026-12-24): in the actions column three of them filled most of the
 * frame, so that column could not stay in view and a person was told to press a button that was out of sight.
 */
function connStepsHtml(c) {
  if (!canManageConnections() || c.status === 'CLOSED') return '';
  const e = D.escapeHtml;
  const steps = `${isManagedStripe(c) && (() => { const s = stripeState(c.detail); return s.kind === 'action' || s.kind === 'incomplete' || (s.kind === 'payments' && s.needs.length > 0); })() ? connDoorBtn(c, 'conn-stripe-continue', 'external', 'Continue setup', 'Opening with Stripe…', "Stripe's own pages for what it still needs", '', 'btn-primary') : ''}
    ${isManagedTwilio(c) && c.status !== 'ACTIVE' ? connDoorBtn(c, 'conn-twilio-start', 'external', c.detail?.disconnected || c.detail?.declined ? 'Connect again' : 'Authorize at Twilio', 'Opening with Twilio…', "Twilio's authorization page for PragOptics, on your own Twilio account", '', 'btn-primary') : ''}
    ${isManagedPrintful(c) && c.status !== 'ACTIVE' ? connDoorBtn(c, 'conn-printful-start', 'external', 'Authorize at Printful', 'Opening Printful…', 'Approve your Printful store for this environment', '', 'btn-primary') : ''}
    ${isManagedMicrosoft(c) && microsoftWriteAccess(c).canUpgrade ? (ev.msWriteConsent === c.id ? connDoorBtn(c, 'conn-microsoft-write-continue', 'external', 'Continue at Microsoft', 'Opening Microsoft…', 'Approve creating SharePoint lists and adding exported data using this Microsoft account', `data-id="${e(c.id)}"`, 'btn-primary') + leadBtn('conn-microsoft-write-cancel', 'x', 'Keep read-only access', `data-id="${e(c.id)}"`) : leadBtn('conn-microsoft-write', 'external', 'Enable SharePoint publishing', `data-id="${e(c.id)}"`)) : ''}
    ${isManagedMicrosoft(c) && microsoftWriteAccess(c).pending ? leadBtn('conn-microsoft-write-stop', 'x', 'Cancel publishing approval', `data-id="${e(c.id)}"`) : ''}
    ${isManagedMicrosoft(c) && microsoftWriteAccess(c).needsApproval ? connDoorBtn(c, 'conn-microsoft-write-approve', 'external', 'Approve publishing for my organization', 'Opening Microsoft…', 'A Microsoft organization administrator must approve the publishing permissions', `data-id="${e(c.id)}"`, 'btn-primary') : ''}
    ${isManagedGoogle(c) && c.status !== 'ACTIVE' ? (googleSignedIn(c) ? stateLead('conn-google-pick', 'check', 'Pick the project that pays', { out: ev.connPicking === c.id, busyWord: 'Reading your projects…' }, `data-id="${e(c.id)}"`, 'btn-primary') : connDoorBtn(c, 'conn-google-start', 'external', c.detail?.email ? 'Sign in again' : 'Sign in at Google', 'Opening with Google…', 'Sign in with Google and approve PragOptics', '')) : ''}
    ${isManagedGithub(c) && c.status !== 'ACTIVE' ? connDoorBtn(c, 'conn-github-app-start', 'external', c.detail?.installationId || c.detail?.uninstalled ? 'Install again' : 'Install on GitHub', 'Opening GitHub…', "GitHub's install page for the PragOptics app", '') : ''}
    ${isManagedMicrosoft(c) && c.status !== 'ACTIVE' && !msApproving(c) ? (msNeedsApproval(c)
      ? connDoorBtn(c, 'conn-microsoft-approve', 'external', 'Approve for my organization', 'Opening with Microsoft…', "Microsoft's approval page: your organization's Microsoft administrator signs in there and approves PragOptics once", '', 'btn-primary')
        + connDoorBtn(c, 'conn-microsoft-start', 'external', 'Sign in at Microsoft', 'Opening with Microsoft…', 'Once your administrator has approved PragOptics, sign in and connect', '')
      : connDoorBtn(c, 'conn-microsoft-start', 'external', c.status === 'REJECTED' || c.detail?.declined || c.detail?.failed || msAwaiting(c) ? 'Connect again' : msApproved(c) ? 'Connect' : 'Sign in at Microsoft', 'Opening with Microsoft…', "Microsoft's sign-in page, for a work or school account in your organization", '', 'btn-primary')) : ''}
    ${isManagedShopify(c) && c.status !== 'ACTIVE' ? connDoorBtn(c, 'conn-shopify-show', 'link', shopifyManagedBy(c) === 'self' ? 'Approval link' : 'Supplier link', 'Getting the link…', 'Show this connection’s current link, to copy or send', '') : ''}
    ${isManagedShopify(c) && c.status === 'ACTIVE' ? stateLead('conn-shopify-sync', 'refresh', 'Sync products', { out: ev.connSyncing === c.id, busyWord: 'Syncing…' }, `data-id="${e(c.id)}" data-tip="Copy the store's products into this environment's data, table supplier_products"`) : ''}
    ${isManagedShopify(c) && c.status === 'ACTIVE' ? stateLead('conn-shopify-testorder', 'cart', 'New order', { out: ev.connBusy && ev.connRow === c.id, busyWord: 'Opening…' }, `data-id="${e(c.id)}" data-tip="${ev.supplierCheckout ? 'Prepare an order in this supplier’s store. You pay it at their own Shopify checkout.' : 'Place a real Shopify order. Your supplier can fulfill and bill it.'}"`) : ''}`.trim();
  return steps ? `<span class="act-row">${steps}</span>` : '';
}
/** What a row has, as icons that stay in view: its check, the name of a store that can have one, and its removal. */
function connActionsHtml(c) {
  if (!canManageConnections() || c.status === 'CLOSED') return '<span class="act-row"></span>';
  const e = D.escapeHtml, testing = ev.connTesting === c.id, confirming = ev.connConfirming === c.id;
  // while its question is open right under it, the trash says nothing on hover: the bubble covered the question's last words
  const trash = iconBtn('conn-remove', 'trash', 'Remove this connection', `data-id="${e(c.id)}" data-label="${e(c.label)}"`, 'is-risky');
  const refreshAction = isManagedPrintful(c) ? 'conn-printful-refresh' : isManagedGithub(c) ? 'conn-github-app-refresh' : isManagedStripe(c) ? 'conn-stripe-refresh' : isManagedTwilio(c) ? 'conn-twilio-refresh' : isManagedShippo(c) ? 'conn-shippo-refresh' : isManagedShopify(c) ? 'conn-shopify-refresh' : isManagedMicrosoft(c) ? 'conn-microsoft-refresh' : 'conn-test';
  // a check of Shippo is also its repair: it asks Shippo which account this is and brings back one that was put away (PO-0264)
  const checks = isManagedShippo(c) ? 'Check with Shippo, and bring the connection back if it was put away' : isManaged(c) ? 'Check status' : 'Test the credential';
  const naming = isManagedPrintful(c) && ev.printfulStoreNaming ? iconBtn('conn-printful-name', 'edit', c.detail?.requestedStoreName ? 'Change store name' : 'Name store', `data-id="${e(c.id)}" ${ev.connBusy ? 'disabled' : ''}`) : '';
  return `<span class="act-row">
    ${stateIcon(refreshAction, 'check', checks, { out: !!testing, busyWord: 'Checking…', waiting: confirming ? MS_CONFIRM_WAIT : ev.connTesting && !testing ? 'Wait for the check being made' : '' }, `data-id="${e(c.id)}"`)}
    ${naming}
    ${confirming ? stateIcon('conn-remove', 'trash', 'Remove this connection', { waiting: MS_CONFIRM_WAIT }, `data-id="${e(c.id)}" data-label="${e(c.label)}"`, 'is-risky')
      : ev.connArm === c.id ? trash.replace(/ data-tip="[^"]*"/, '') : trash}</span>`;
}
/** The approval link of a waiting Shopify store: its address with Copy, and for a supplier the box that emails it to them. */
function supplierLinkHtml(c) {
  const e = D.escapeHtml;
  // the supplier's published address, found for the person when the row's link is shown (findSupplierContact)
  const contact = ev.shopifyContact?.id === c.id ? ev.shopifyContact : null, contactLine = supplierContactLine(contact);
  return `<p class="acct-card-note ev-link-for">${e(supplierLinkCaption(c.label, shopifyManagedBy(c)))}</p>
    <div class="ev-link-box"><code class="ev-code">${e(ev.shopifyLink)}</code>${iconBtn('domain-copy', 'copy', 'Copy the link', `data-text="${e(ev.shopifyLink)}"`)}</div>
    ${shopifyManagedBy(c) === 'self' ? `<p class="acct-card-note ev-note">Open this link in this browser, sign in to Shopify, and approve it for your store. The row says connected once you do.</p>
    <a class="btn btn-sm btn-primary" href="${e(ev.shopifyLink)}">Open the approval</a>` : `<div class="ev-key-row ev-invite-row"><input class="acct-input" type="email" inputmode="email" autocomplete="off" placeholder="supplier@email.com" aria-label="The Shopify store administrator’s designated email address" value="${e(contact?.typed || contact?.email || '')}" id="evShopInvite-${e(c.id)}">${connDoorBtn(c, 'conn-shopify-email', 'send', 'Email it to them', 'Sending…', 'PragOptics emails this link to your supplier', `data-id="${e(c.id)}" data-shop="${e(c.detail?.shop || '')}"`)}</div>${contactLine ? `
    <p class="acct-card-note ev-note" role="status">${e(contactLine)}</p>` : ''}
    <p class="acct-card-note ev-note">Enter the store administrator’s email and PragOptics emails them this link, or copy it and send it yourself. Once they approve in Shopify, the row says connected.</p>`}
    <div class="ev-key-row">${connDoorBtn(c, 'conn-shopify-link', 'refresh', 'New link', 'Making the link…', 'A fresh link for your supplier; the old one stops working', `data-shop="${e(c.detail?.shop || '')}"`)}</div>`;
}
/**
 * What stands under an account's row, in order; an empty one is left out by the list. What the account still needs is a
 * sentence (a Microsoft approval is a paragraph): it is the row's own line, as wide as the frame and pinned in view, not a
 * second line squeezed into the Identity column (2026-12-22).
 */
function connUnderRow(c) {
  const e = D.escapeHtml, manage = canManageConnections(), note = ev.rowNote && ev.rowNote.id === c.id ? ev.rowNote : null, stands = connStanding(c);
  // an account that waits or stopped working says why here; a sentence that lived only in the tag's tip is never read on a phone
  const open = ['waiting', 'off'].includes(stands.state);
  // to someone who may not act on accounts it also says whose step this is: they have none of the buttons it names
  const why = (stripeNeedsHtml(c) || (open && stands.tip ? `<div class="ev-conn-needs">${e(stands.tip)}</div>` : '')) + (open && !manage ? '<div class="ev-conn-needs ev-conn-whose">The owner or an admin takes care of this.</div>' : '');
  return [
    { kind: 'needs', html: why + connStepsHtml(c) },
    { kind: 'remove-confirm', html: manage && ev.connArm === c.id ? connRemoveQuestion(c) : '' },
    { kind: 'billing-account', html: shippoAccountChoice(c, manage) },
    { kind: 'printful-name', html: printfulNameStepHtml(c) },
    { kind: 'note', html: note ? `<p class="${note.error ? 'acct-error' : 'acct-card-note'} ev-row-note" aria-live="polite">${e(note.text)}</p>` : '' },
    { kind: 'shopify-link', html: isManagedShopify(c) && ev.shopifyLink && ev.shopifyLinkId === c.id ? supplierLinkHtml(c) : '' }
  ];
}
/** The accounts, drawn by the panel's one list (customerLists.js). */
function connRowsHtml() {
  const e = D.escapeHtml;
  return connectionsListHtml({ rows: ev.connections || [], stateOf: c => connStanding(c).state, h: { fmtDate: D.fmtDate, kind: connKindWords, identity: connIdentity, status: connStatusTag, actions: canManageConnections() ? connActionsHtml : null, under: connUnderRow, mark: c => `<span class="acct-tag is-primary">${e(PROVIDER_ICON[c.provider] || c.provider)}</span>` } });
}

function connectionsHtml() {
  const e = D.escapeHtml;
  const manage = canManageConnections();
  const rows = ev.connections;
  const switchShippo = shippoSwitchSource();
  const summary = rows == null ? (ev.connNote ? 'not on this lane' : 'loading') : !rows.length ? 'nothing connected yet'
    : `${connectionCounts(rows, c => connStanding(c).state)}${ev.connLimit ? ` · ${connectionQuotaUsed()} of ${ev.connLimit} used` : ''}`;
  const list = rows == null ? (ev.connNote ? '' : '<p class="acct-loading">Loading connected accounts…</p>')
    : !rows.length ? `<p class="acct-empty">${manage ? 'Nothing connected yet.' : 'Nothing connected yet. The owner or an admin connects accounts.'}</p>`
    : listHost(CONNS_LIST, connRowsHtml);

  const pick = ev.connAccess ? 'm:shopify' : String(ev.connPick || '');
  const picked = providerOf(pick);
  const atLimit = ev.connLimit > 0 && connectionQuotaUsed() >= ev.connLimit;
  const has = (fn) => (rows || []).some(fn);
  const managedDoors = [
    ...(ev.printfulAvailable && !has(isManagedPrintful) ? [['m:printful', 'Printful, your store']] : []),
    ...(has(isManagedStripe) ? [] : [['m:stripe', 'Stripe, set up through PragOptics']]),
    ...(has(isManagedTwilio) ? [] : [['m:twilio', 'Twilio, your account']]),
    ...(has(c => isManagedShippo(c) && !c.detail.historyOnly) ? [] : [['m:shippo', 'Shippo, your account']]),
    // Microsoft has no test mode: its door is on the live lane only (the sandbox card says so in one sentence)
    ...(ev.lane === 'sandbox' || has(isManagedMicrosoft) ? [] : [['m:microsoft', 'Microsoft 365, sign in with Microsoft']]),
    ...(has(isManagedGoogle) ? [] : [['m:google', 'Google Gemini, sign in with Google']]),
    ...(has(isManagedGithub) ? [] : [['m:github-app', 'GitHub, install the PragOptics app']]),
    ['m:shopify', 'Shopify store or supplier']
  ];
  // the pasted Microsoft kind is not offered even where an older lane still lists it (decision 9: humans do not fetch API keys)
  const options = connectionOptions(managedDoors, (ev.connProviders || []).filter(p => p.id !== 'microsoft').map(p => [p.id, `${p.label}, your own credential`]), ev.connAccess);
  const doors = options.managed, byo = options.credentials;
  // why the picked door waits: a Microsoft sign-in being finished, or a row's door already opening
  const pickWait = ev.connConfirming ? MS_CONFIRM_WAIT : ev.connBusy && ev.connRow ? 'Wait for the account being opened' : '';
  let form = '';
  if (manage && !ev.connNote) {
    let door = '';
    if (pick === 'm:stripe') door = `
        <div class="ev-key-row">
          <input class="acct-input" type="text" id="evStripeBiz" maxlength="120" placeholder="Your business name (optional)" autocomplete="organization" value="${e(ev.connDraft?.stripeBusiness || '')}" />
          ${stateLead('conn-stripe-start', 'external', 'Set up Stripe', { out: ev.connBusy && !ev.connRow, busyWord: 'Opening with Stripe…', waiting: pickWait }, '', 'btn-primary')}
        </div>
        <p class="acct-card-note ev-dom-door">The platform opens a Stripe account in your name and Stripe walks you through its setup. Your account, your Dashboard, the platform never in your money.</p>`;
    else if (pick === 'm:twilio') door = `
        <div class="ev-key-row">${stateLead('conn-twilio-start', 'external', 'Connect your Twilio account', { out: ev.connBusy && !ev.connRow, busyWord: 'Opening with Twilio…', waiting: pickWait }, '', 'btn-primary')}</div>
        <p class="acct-card-note ev-dom-door">Approve PragOptics on your own upgraded Twilio account; Twilio bills you directly.</p>`;
    else if (pick === 'm:printful') door = `
        ${ev.printfulStoreNaming ? `<label class="ev-conn-field"><span class="ev-conn-field-label">Store name</span><input class="acct-input" id="evPrintfulStoreName" type="text" maxlength="120" required autocomplete="organization" value="${e(ev.connDraft.printfulName || '')}" placeholder="e.g. Your store's name" /></label><p class="acct-card-note">Choose your store’s name first. At Printful, select an existing store or create one. If its name differs, we’ll guide you to its name setting and verify it when you return.</p>` : ''}
        <div class="ev-key-row">${stateLead('conn-printful-start', 'external', 'Connect your Printful store', { out: ev.connBusy && !ev.connRow, busyWord: 'Opening Printful…', waiting: pickWait }, '', 'btn-primary')}</div>
        <p class="acct-card-note ev-dom-door">Approve your store at Printful, then return here. Printful bills your account for confirmed fulfillment; connecting does not place an order.</p>`;
    else if (pick === 'm:shippo' && !switchShippo && !has(c => isManagedShippo(c) && !c.detail.historyOnly)) door = shippoSwitchHtml(null);
    else if (pick === 'm:microsoft') door = `
        <div class="ev-key-row">${stateLead('conn-microsoft-start', 'external', 'Connect Microsoft 365', { out: ev.connBusy && !ev.connRow, busyWord: 'Opening with Microsoft…', waiting: pickWait }, '', 'btn-primary')}</div>
        <p class="acct-card-note ev-dom-door">Sign in with a work or school Microsoft account and approve PragOptics. It only reads your profile and the SharePoint sites you can open, to import their lists and workbooks. Your Microsoft administrator may need to approve it first.</p>`;
    else if (pick === 'm:github-app') door = `
        <div class="ev-key-row">${stateLead('conn-github-app-start', 'external', 'Install on GitHub', { out: ev.connBusy && !ev.connRow, busyWord: 'Opening GitHub…', waiting: pickWait }, '', 'btn-primary')}</div>
        <p class="acct-card-note ev-dom-door">GitHub asks where to install PragOptics and which repositories it may use. There is no token to paste, and you can remove the app at GitHub any time.</p>`;
    else if (pick === 'm:google') door = `
        <div class="ev-key-row">${stateLead('conn-google-start', 'external', 'Sign in at Google', { out: ev.connBusy && !ev.connRow, busyWord: 'Opening with Google…', waiting: pickWait }, '', 'btn-primary')}</div>
        <p class="acct-card-note ev-dom-door">Sign in with Google, approve PragOptics, and pick the Google Cloud project that pays for the answers. That project needs the Generative Language API turned on and billing set up in Google AI Studio. No key to make.</p>`;
    else if (pick === 'm:shopify') door = shopifyDoorHtml(e, pickWait);
    else if (picked) door = `${connFieldsHtml(picked)}<div class="ev-key-row">${stateLead('conn-add', 'plug', 'Connect', { out: ev.connBusy && !ev.connRow, busyWord: `Checking with ${picked.label}…`, waiting: pickWait }, '', 'btn-primary')}</div>`;
    form = `
      <div class="ev-conn-add">
        <div class="ev-key-row">
          <select class="acct-input acct-select" id="evConnProvider" aria-label="Which account to connect" ${atLimit ? 'disabled' : ''}>
            <option value="">Connect…</option>
            <optgroup label="Through PragOptics">${doors.map(([v, label]) => `<option value="${e(v)}" ${pick === v ? 'selected' : ''}>${e(label)}</option>`).join('')}</optgroup>
            ${byo.length ? `<optgroup label="With a credential you paste">${byo.map(([v, label]) => `<option value="${e(v)}" ${pick === v ? 'selected' : ''}>${e(label)}</option>`).join('')}</optgroup>` : ''}
          </select>
        </div>
        ${atLimit ? `<p class="acct-card-note ev-note">This environment holds ${ev.connLimit} connections, the most it can carry. Remove one to connect another.</p>` : door}
      </div>`;
  }
  return cardHtml({
    key: 'connections', icon: 'plug', title: 'Connected accounts', summary, explain: explainLink('connections', 'How connected accounts work'),
    body: `
      ${ev.lane === 'sandbox' ? '<p class="acct-card-note ev-note"><b>Sandbox:</b> test keys live here, in its own vault. Live has its own connections. Microsoft 365 connects on Live only, and the software reads through it from both lanes.</p>' : ''}
      ${ev.connNote ? `<p class="acct-card-note ev-note">${e(ev.connNote)}</p>` : ''}
      ${connectionAccessNote(ev.connAccess) ? `<p class="acct-card-note ev-note">${e(connectionAccessNote(ev.connAccess))}</p>` : ''}
      ${form}
      ${switchShippo && manage && !ev.connAccess ? shippoSwitchHtml(switchShippo) : ''}
      <p class="acct-error" id="evConnError" hidden></p>
      ${ev.connResult ? `<p class="acct-card-note ev-note ev-conn-result" aria-live="polite">${e(ev.connResult)}</p>` : ''}
      ${ev.shopifyLink && !(ev.connections || []).some(c => c.id === ev.shopifyLinkId) ? `<div class="ev-link-box"><code class="ev-code">${e(ev.shopifyLink)}</code>${iconBtn('domain-copy', 'copy', 'Copy the link', `data-text="${e(ev.shopifyLink)}"`)}</div>` : ''}
      ${list}
      ${supplierOrdersHtml()}`
  });
}

/* THE ARCHIVE CARD: where this environment's work goes outside PragOptics. The owner sets it (data leaving is the owner's
 * call, server-enforced); owners, admins and Live Agents press Archive now. The nightly and weekly runs take the live lane. */
function archiveHtml() {
  const e = D.escapeHtml;
  const a = ev.archive;
  const s = a?.settings || null;
  const owner = myRole() === 'owner' && !paused();
  const mayRun = canManageConnections() && !!s;
  const summary = a == null ? (ev.archiveNote ? 'not on this lane' : 'loading')
    : !s ? 'not set up'
    : `${s.schedule === 'off' ? 'on a press' : s.schedule} to ${s.repo}${a.last ? (a.last.ok ? ` · last ${D.fmtDate(a.lastAt)}` : ' · last run failed') : ''}`;
  const explain = explainLink('archive', 'How archiving works');
  if (a == null) {
    return cardHtml({ key: 'archive', icon: 'upload', title: 'Archive', summary, explain,
      body: ev.archiveNote ? `<p class="acct-card-note">${e(ev.archiveNote)}</p>` : '<p class="acct-loading">Loading the archive settings…</p>' });
  }
  const accounts = a.connections || [];
  const picked = ev.archivePick || s?.connectionId || (accounts.find(c => c.status === 'ACTIVE') || accounts[0] || {}).id || '';
  const inc = s?.include || {};
  // The Repository field knows what the app can reach (Cameron 2026-11-18): the PragOptics GitHub app reaching ONE repository
  // resolves to it (no typing); reaching many, or every repository, lists them in a dropdown; "every repository" also offers a
  // new one (GitHub makes it, then it appears here). A pasted token keeps the free text, since only the app can list.
  const arcConn = accounts.find(c => c.id === picked) || null;
  const arcManaged = !!arcConn?.managed && arcConn.status === 'ACTIVE';
  const rs = (ev.archiveRepos || {})[picked] || null;
  const curRepo = s?.repo || '';
  const arcRefresh = iconBtn('archive-repos-refresh', 'refresh', 'Read the repositories the app can reach again', '');
  let repoControl, repoExtra = '';
  if (!arcManaged) {
    repoControl = `<input class="acct-input" type="text" id="evArcRepo" maxlength="200" value="${e(curRepo)}" placeholder="a name, or owner/name" autocomplete="off" spellcheck="false" />`;
  } else if (!rs || rs.loading) {
    repoControl = `<input class="acct-input" type="text" id="evArcRepo" value="${e(curRepo)}" placeholder="Reading the repositories the app can reach…" autocomplete="off" spellcheck="false" readonly />`;
  } else if (rs.error) {
    repoControl = `<input class="acct-input" type="text" id="evArcRepo" maxlength="200" value="${e(curRepo)}" placeholder="a name, or owner/name" autocomplete="off" spellcheck="false" />`;
    repoExtra = `<p class="acct-card-note acct-error-words">${e(rs.error)} ${arcRefresh}</p>`;
  } else {
    const repos = rs.repos || [];
    const sel = rs.selection || arcConn.repositorySelection || '';
    const canNew = sel === 'all';
    if (!canNew && repos.length <= 1) {
      if (repos.length === 1) {
        repoControl = `<input class="acct-input" type="text" id="evArcRepo" value="${e(repos[0].fullName)}" readonly />`;
        repoExtra = `<p class="acct-card-note">The PragOptics app reaches one repository; the archive goes there. ${arcRefresh}</p>`;
      } else {
        repoControl = `<input class="acct-input" type="text" id="evArcRepo" value="${e(curRepo)}" placeholder="no repository yet" autocomplete="off" spellcheck="false" readonly />`;
        repoExtra = `<p class="acct-card-note">${e(rs.note || 'The app reaches no repository yet. Pick one at GitHub, then read again.')} ${arcRefresh}</p>`;
      }
    } else {
      const isNew = canNew && !!curRepo && !repos.some(r => r.fullName === curRepo);
      let chosen = isNew ? '__new__' : (curRepo || (repos[0] ? repos[0].fullName : ''));
      if (canNew && !repos.length) chosen = '__new__';
      const opts = repos.map(r => `<option value="${e(r.fullName)}" data-branch="${e(r.defaultBranch || 'main')}" ${r.fullName === chosen ? 'selected' : ''}>${e(r.fullName)}${r.private ? '' : ' (public)'}</option>`).join('');
      const newOpt = canNew ? `<option value="__new__" ${chosen === '__new__' ? 'selected' : ''}>New repository…</option>` : '';
      repoControl = `<select class="acct-input acct-select" id="evArcRepo">${opts}${newOpt}</select>`;
      repoExtra = canNew
        ? `<div id="evArcNewRow" class="ev-arc-newrow" ${chosen === '__new__' ? '' : 'hidden'}><input class="acct-input" type="text" id="evArcRepoNew" maxlength="200" value="${isNew ? e(curRepo) : ''}" placeholder="new repository name" autocomplete="off" spellcheck="false" /></div><p class="acct-card-note">A new repository is made at GitHub, then it appears here. ${iconBtn('open-url', 'external', 'Open GitHub to create a repository', 'data-url="https://github.com/new"')} ${arcRefresh}</p>`
        : `<p class="acct-card-note">The archive goes to the repository you pick. ${arcRefresh}</p>`;
    }
  }
  const last = !a.last ? '' : a.last.ok
    ? `<p class="acct-card-note">Last archived ${e(D.fmtDate(a.lastAt))}: ${e(archivedWords(a.last.counts))}. It went to ${a.last.url ? `<a href="${e(a.last.url)}" target="_blank" rel="noopener">${e(a.last.repo)}@${e(a.last.branch)}</a>` : e(`${a.last.repo || ''}@${a.last.branch || ''}`)}${a.last.created ? ' (repository created)' : ''}.</p>`
    : `<p class="acct-card-note acct-error-words">Last run ${e(D.fmtDate(a.lastAt))} failed: ${e(a.last.error || 'no reason given')}</p>`;
  const form = owner ? `
      <div class="ev-conn-fields">
        <label class="ev-conn-field"><span class="ev-conn-field-label">GitHub account</span>
          <select class="acct-input acct-select" id="evArcConn">${accounts.length ? accounts.map(c => `<option value="${e(c.id)}" ${c.id === picked ? 'selected' : ''}>${e(c.label)}${c.login ? ` (${e(c.login)})` : ''}${c.status !== 'ACTIVE' ? ' · not active' : ''}</option>`).join('') : '<option value="">Connect a GitHub account first</option>'}</select></label>
        <label class="ev-conn-field"><span class="ev-conn-field-label">Repository</span>${repoControl}</label>
        <label class="ev-conn-field"><span class="ev-conn-field-label">Branch</span><input class="acct-input" type="text" id="evArcBranch" maxlength="100" value="${e(s?.branch || 'main')}" placeholder="main" autocomplete="off" spellcheck="false" /></label>
        <label class="ev-conn-field"><span class="ev-conn-field-label">Schedule</span>
          <select class="acct-input acct-select" id="evArcSchedule">${[['off', 'Only when I press Archive now'], ['daily', 'Every night, and when I press'], ['weekly', 'Every week, and when I press']].map(([v, w]) => `<option value="${v}" ${(s?.schedule || 'off') === v ? 'selected' : ''}>${w}</option>`).join('')}</select></label>
      </div>
      ${repoExtra}
      <div class="ev-scopes" role="group" aria-label="What the archive carries">
        ${ARCHIVE_PARTS.map(([k, icon, word, tip]) => `<label class="acct-chip" data-tip="${e(tip)}"><input type="checkbox" id="evArcInc-${k}" ${inc[k] === false ? '' : 'checked'} />${ico(icon, 14)}<span>${word}</span></label>`).join('')}
      </div>
      <div class="act-row ev-key-row">
        ${leadBtn('archive-save', 'save', s ? 'Save' : 'Set up the archive', '', 'btn-primary')}
        ${mayRun ? leadBtn('archive-run', 'upload', 'Archive now', '') : ''}
      </div>
      ${accounts.length ? '' : '<p class="acct-card-note">No GitHub account is connected on this lane yet. Connect one under Connected accounts, then come back here.</p>'}`
    : `
      <p class="acct-card-note">${s ? `Archives go to <b>${e(s.repo)}</b> on branch <b>${e(s.branch || 'main')}</b>, ${s.schedule === 'off' ? 'only when someone presses Archive now' : s.schedule === 'daily' ? 'every night and when someone presses Archive now' : 'every week and when someone presses Archive now'}. The owner sets where it goes.` : 'The owner has not set up an archive yet. The owner sets where the work goes, since it leaves PragOptics.'}</p>
      ${mayRun ? `<div class="act-row ev-key-row">${leadBtn('archive-run', 'upload', 'Archive now', '')}</div>` : ''}`;
  return cardHtml({
    key: 'archive', icon: 'upload', title: 'Archive', summary, explain,
    body: `
      ${form}
      <p class="acct-card-note ev-dom-door">Saves this environment's projects, stores, tables, files, installs and connected accounts as one commit on your GitHub, never a password or key. A store, tables and files hold your customers, so an archive with any of them goes to a private repository only. An archive never deletes anything in the repository; scheduled archives save Live.</p>
      <p class="acct-error" id="evArchiveError" hidden></p>
      ${ev.archiveStatus ? `<p class="acct-card-note" id="evArchiveStatus">${e(ev.archiveStatus)}</p>` : ''}
      ${last}`
  });
}

function keysHtml() {
  if (!canWrite()) {
    return cardHtml({ key: 'keys', icon: 'key', title: 'API keys', summary: 'seat members only', explain: explainLink('keys', 'How keys work'),
      body: `<p class="acct-card-note">Keys are made by seat members for the programs they run. As a viewer you use what the team publishes.</p>` });
  }
  const rows = ev.keys;
  const active = (rows || []).filter(k => k.status === 'ACTIVE');
  const failed = rows != null && ev.keysError ? ev.keysError : '';
  const summary = rows == null ? 'loading' : failed ? 'could not be read' : !active.length ? 'none yet' : countWord(active.length, 'active key', 'active keys');
  return cardHtml({
    key: 'keys', icon: 'key', title: 'API keys', summary, explain: explainLink('keys', 'How keys work'),
    body: `
      <div class="ev-key-row">
        <input class="acct-input" type="text" id="evKeyLabel" maxlength="60" placeholder="What will hold it, e.g. build server" autocomplete="off" spellcheck="false" />
        <div class="ev-scopes" role="group" aria-label="What the key may do">
          <label class="acct-chip" data-tip="The key may read data and files"><input type="checkbox" id="evScopeRead" checked />${ico('eye', 14)}<span>Read</span></label>
          <label class="acct-chip" data-tip="The key may write data and files"><input type="checkbox" id="evScopeWrite" checked />${ico('edit', 14)}<span>Write</span></label>
        </div>
        ${leadBtn('key-make', 'key', 'Make a key', '', 'btn-primary')}
      </div>
      <p class="acct-card-note ev-dom-door">A key lets a program use this environment's data and files as you, up to ten keys each. Keys for other services, like OpenAI or Stripe, go under Environment variables.</p>
      <p class="acct-error" id="evKeyError" hidden></p>
      ${ev.madeKey ? madeKeyHtml(ev.madeKey) : ''}
      ${failed ? `<p class="acct-error">${D.escapeHtml(failed)}</p>` : listHost(KEYS_LIST, keyRowsHtml)}`
  });
}

/** The keys in the panel's shared list (customerLists.js): Active, Revoked or All with counts, List or Cards. */
function keyRowsHtml() { return keysListHtml({ keys: ev.keys, me: ev.view?.membership?.userId || '', canManage: canManageKeys(), armed: ev.keyArm, h: { fmtDate: D.fmtDate } }); }
/** The list alone, from the keys already read: a label being typed above it, and the boxes ticked beside it, stay as they are. */
function paintKeyRows() { const h = document.querySelector(`[data-list-host="${KEYS_LIST}"]`); if (!h) { paintKeys(); return; } keepSideways(h, () => { h.innerHTML = keyRowsHtml(); }); showAsked(h); }
/** Puts the keyboard back on the button that replaced the one just pressed. */
function focusKeyButton(action, keyId = '') { try { document.querySelector(`[data-list-host="${KEYS_LIST}"] [data-env-action="${action}"]${keyId ? `[data-key="${CSS.escape(keyId)}"]` : ''}`)?.focus({ preventScroll: true }); } catch { /* focus is a courtesy */ } }

function madeKeyHtml(k) {
  const e = D.escapeHtml;
  return `
    <div class="ev-key-result">
      <p><b>Your new key${k.label ? ` for ${e(k.label)}` : ''}.</b> Copy it now: it is shown once. Send it as the <code>x-api-key</code> header.</p>
      <div class="acct-add-row">
        <input class="acct-input ev-key" type="text" id="evMadeKey" readonly value="${e(k.key || '')}" aria-label="The new API key" />
        ${iconBtn('key-copy', 'copy', 'Copy the key')}
      </div>
    </div>`;
}

/* ---------- shipping (on the customer's connected Shippo) ---------- */

// Cameron 2026-11-19: the Shipping card appears ONLY once a Shippo account is
// connected. It acts through that connection (the backend uses the vaulted
// OAuth token), Shippo bills the customer, and the bought label's PDF is
// stored by the platform so its link never expires on the customer (96h).
/** A Shippo account the customer connected with their own key: who has the key has the account, so there is nothing to confirm. */
function isPastedShippo(c) { return c?.provider === 'shippo' && !c?.detail?.managed; }
function shippingAccounts() { return (ev.connections || []).filter(c => (isPastedShippo(c) && c.status === 'ACTIVE') || isManagedShippo(c) && (c.status === 'ACTIVE' || (c.status !== 'CLOSED' && c.detail.historyOnly === true))); }
function activeShippo() { return shippingAccounts().find(c => !c.detail.historyOnly); }
function shippingConnection() {
  const rows = shippingAccounts();
  return rows.find(c => c.id === ev.shippingViewId) || activeShippo() || rows[0];
}
/** The Ship-from default, taken from the billing profile the account already gave
 *  (D.cachedPing().billingProfile) so a business never retypes its own address. It
 *  seeds the form and stays editable — ship from elsewhere by changing it. A later
 *  order fills Ship to the same way; for a one-off it is entered by hand.
 *  ONLY FOR THE OWNER OF THE ENVIRONMENT ON SCREEN (Cameron, 2026-12-27, as the Agent in a customer's environment: the form showed his own name, address and phone,
 *  "on a users account that is connected to their shippo"). The billing profile is the signed-in person's own; in someone else's environment it is the wrong sender,
 *  and rates and a label take what stands in these fields. An Agent or a team member starts with an empty form. */
function shipFromBilling() {
  const b = myRole() === 'owner' ? (D.cachedPing?.() || {}).billingProfile || {} : {};
  return {
    name: String(b.customerName || '').trim(),
    street1: String(b.addressLine1 || '').trim(),
    city: String(b.city || '').trim(),
    state: String(b.state || '').trim(),
    zip: String(b.postalCode || '').trim(),
    phone: String(b.phone || '').trim()
  };
}
function shippingScope() { const c = shippingConnection(); return JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane, c?.id, c?.detail?.authorizedAt, c?.detail?.shippoAccountId, shippoCanBuy(c)]); }
function shipState() {
  const scope = shippingScope();
  if (!ev.ship || ev.ship.scope !== scope) ev.ship = { scope, fromV: shipFromBilling(), toV: {}, parcel: { length: '', width: '', height: '', weight: '' }, rates: null, shipmentId: '', picked: '', labels: null, labelFilter: shippoCanBuy(shippingConnection()) ? 'active' : 'history', labelView: labelView(), nextLabelPage: null, labelsBusy: false, tracking: {}, busy: '', note: '', noteErr: false };
  return ev.ship;
}
function shipInput(id, label, val, ph, extra = '') {
  const e = D.escapeHtml;
  return `<label class="ev-ship-field"><span>${e(label)}</span><input class="acct-input" id="${id}" autocomplete="off" spellcheck="false" placeholder="${e(ph || '')}" value="${e(val || '')}" ${extra}></label>`;
}
function readShipForm() {
  const g = (id) => (document.getElementById(id)?.value || '').trim();
  const s = shipState();
  s.fromV = { name: g('shipFromName'), street1: g('shipFromStreet'), city: g('shipFromCity'), state: g('shipFromState'), zip: g('shipFromZip'), phone: g('shipFromPhone') };
  s.toV = { name: g('shipToName'), street1: g('shipToStreet'), city: g('shipToCity'), state: g('shipToState'), zip: g('shipToZip'), phone: g('shipToPhone') };
  s.parcel = { length: g('shipLen'), width: g('shipWid'), height: g('shipHgt'), weight: g('shipWt') };
  return s;
}
function shippingHtml() {
  const c = shippingConnection();
  if (!c) return '';
  const e = D.escapeHtml;
  const s = shipState();
  const manage = canManageConnections();
  const d = c.detail || {};
  const summary = isPastedShippo(c) ? [c.label || 'Shippo', d.mode === 'test' ? 'test key: its labels cost nothing' : 'your own key'].join(' · ') : [d.identityVerified === true ? (d.shippoAccountEmail || d.shippoAccountId || 'Shippo account identity unavailable') : 'Shippo account identity not verified', `${d.carrierAccounts || 0} carrier ${d.carrierAccounts === 1 ? 'account' : 'accounts'}`].join(' · ');
  const f = s.fromV || {}, t = s.toV || {}, p = s.parcel || {};
  const rates = s.rates;
  const ratesHtml = rates == null ? '' : !rates.length ? `<p class="acct-card-note">No rates came back for that shipment.</p>` : `
    <div class="ev-ship-rates" role="radiogroup" aria-label="Shipping rates">
      ${rates.map(r => `
        <button type="button" class="ev-ship-rate ${s.picked === r.id ? 'is-on' : ''}" data-env-action="ship-rate-pick" data-id="${e(r.id)}" role="radio" aria-checked="${s.picked === r.id}">
          <span class="ev-ship-rate-car">${e(r.carrier)} ${e(r.service)}</span>
          <span class="ev-ship-rate-amt">$${e(Number(r.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}${r.estDays ? ` · ${e(r.estDays)} day${r.estDays === 1 ? '' : 's'}` : ''}${r.test ? ' · test' : ''}</span>
        </button>`).join('')}
    </div>
    <div class="ev-key-row">${stateLead('ship-buy', 'check', 'Buy this label', { out: s.busy === 'buy', busyWord: 'Buying…', waiting: s.picked ? '' : 'Pick a rate first' }, '', 'btn-primary')}</div>`;

  const labelsHtml = shippingLabelsHtml({ labels: s.labels, tracking: s.tracking, filter: s.labelFilter, view: s.labelView, armed: ev.shipArm, canRefund: manage, formatDate: D.fmtDate, nextPage: s.nextLabelPage, loadingMore: s.labelsBusy });

  const note = s.note ? `<p class="${s.noteErr ? 'acct-error' : 'acct-card-note'} ev-row-note" aria-live="polite">${e(s.note)}</p>` : '';

  const accounts = shippingAccounts();
  const chooser = accounts.length > 1 ? `<div class="ev-key-row" role="group" aria-label="Shipping account">${accounts.map(row => {
    const account = isPastedShippo(row) ? row.label || 'Shippo' : row.detail.identityVerified === true && (row.detail.shippoAccountEmail || row.detail.shippoAccountId) || `${row.label} · ${row.id.slice(-6)}`;
    return `<button class="btn btn-sm" type="button" data-env-action="ship-account" data-id="${e(row.id)}" aria-pressed="${c.id === row.id}">${e(account)}${row.detail.historyOnly ? ' (label history)' : ''}</button>`;
  }).join('')}</div>` : '';
  const body = !manage || !shippoCanBuy(c) ? `<p class="acct-card-note">${d.historyOnly ? 'This account is available for previous labels.' : !shippoCanBuy(c) ? 'Confirm the billing account in Connected accounts before buying a new label.' : 'An authorized environment manager can buy labels.'}</p>${note}<h4 class="ev-ship-h">Labels</h4>${labelsHtml}` : `
    <p class="acct-card-note ev-dom-door">Buy a shipping label on your own Shippo account. Shippo bills you directly, and the label is stored here so its link never expires on you.</p>
    <div class="ev-ship-grid">
      <fieldset class="ev-ship-col"><legend>Ship from</legend>
        ${shipInput('shipFromName', 'Name', f.name, 'Your business')}
        ${shipInput('shipFromStreet', 'Street', f.street1, '')}
        <div class="ev-ship-row">${shipInput('shipFromCity', 'City', f.city, '')}${shipInput('shipFromState', 'State', f.state, 'CA', 'maxlength="2"')}${shipInput('shipFromZip', 'ZIP', f.zip, '')}</div>
        ${shipInput('shipFromPhone', 'Phone', f.phone, '')}
        ${shipFromBilling().street1 ? `<p class="acct-card-note ev-ship-hint">From your billing address. Edit if you ship from elsewhere.</p>` : ''}
      </fieldset>
      <fieldset class="ev-ship-col"><legend>Ship to</legend>
        ${shipInput('shipToName', 'Name', t.name, 'Customer')}
        ${shipInput('shipToStreet', 'Street', t.street1, '')}
        <div class="ev-ship-row">${shipInput('shipToCity', 'City', t.city, '')}${shipInput('shipToState', 'State', t.state, '', 'maxlength="2"')}${shipInput('shipToZip', 'ZIP', t.zip, '')}</div>
        ${shipInput('shipToPhone', 'Phone', t.phone, '')}
        <p class="acct-card-note ev-ship-hint">An order will fill this in. For a one-off, enter it.</p>
      </fieldset>
    </div>
    <fieldset class="ev-ship-parcel"><legend>Parcel</legend>
      <div class="ev-ship-row">${shipInput('shipLen', 'Length (in)', p.length, '', 'inputmode="decimal"')}${shipInput('shipWid', 'Width (in)', p.width, '', 'inputmode="decimal"')}${shipInput('shipHgt', 'Height (in)', p.height, '', 'inputmode="decimal"')}${shipInput('shipWt', 'Weight (lb)', p.weight, '', 'inputmode="decimal"')}</div>
    </fieldset>
    <div class="ev-key-row">${stateLead('ship-rates', 'refresh', 'Get rates', { out: s.busy === 'rates', busyWord: 'Getting rates…' }, '', '')}</div>
    ${ratesHtml}
    ${note}
    <p class="acct-error" id="evShipError" hidden></p>
    <h4 class="ev-ship-h">Labels</h4>
    ${labelsHtml}    <div class="ev-key-row ev-ship-test">${stateLead('ship-test', 'check', 'Test this connection (not billed)', { out: s.busy === 'test', busyWord: 'Checking the connection…' }, '', '')}</div>`;

  return cardHtml({ key: 'shipping', icon: 'send', title: 'Shipping', summary, explain: explainLink('connections', 'How connections work'), body: chooser + body });
}
// the label list's own controls (listControls.js): this is how it is redrawn after a press on its filter or its view.
// The card draws from its own state, so the view is read again first (the stored choice, labelView).
watchList(LABEL_LIST, () => { if (ev.ship) ev.ship.labelView = labelView(); paintShipping(); });
function paintShipping() { const h = document.getElementById('evShipping'); if (h) keepSideways(h, () => { h.innerHTML = shippingHtml(); }); }
function shipNote(text, err = false) { const s = shipState(); s.note = text || ''; s.noteErr = !!err; }

async function loadShippingLabels(more = false) {
  const c = shippingConnection();
  if (!c) return;
  const s = shipState();
  if (s.labelsBusy || (more && !s.nextLabelPage)) return;
  s.labelsBusy = true; if (more) { readShipForm(); paintShipping(); }
  try {
    const d = await D.apiFetch(url(`${ENV_URL}/shipping/labels`, { connectionId: c.id, ...(more ? { page: s.nextLabelPage } : {}) }));
    if (s !== ev.ship || s.scope !== shippingScope()) return;
    s.labels = more ? [...new Map([...(s.labels || []), ...(d.labels || [])].map(label => [label.transactionId, label])).values()] : d.labels || [];
    s.nextLabelPage = d.nextPage || null;
  } catch (error) { if (s !== ev.ship || s.scope !== shippingScope()) return; if (!more) s.labels = []; shipNote(errText(error, 'Could not load labels.'), true); }
  s.labelsBusy = false; paintShipping();
}
/** What the prices on screen were asked for: the two addresses and the parcel, as Get rates sent them. */
function shipAsked(s) { return JSON.stringify([s.fromV, s.toV, s.parcel]); }
async function getShippingRates() {
  const c = shippingConnection(); if (!shippoCanBuy(c) || !canManageConnections()) return;
  const s = readShipForm();
  if (!s.fromV.street1 || !s.fromV.zip || !s.toV.street1 || !s.toV.zip || !s.parcel.weight) { shipNote('A from and to address and a weight are needed for rates.', true); paintShipping(); return; }
  const asked = shipAsked(s);
  s.busy = 'rates'; s.rates = null; s.picked = ''; shipNote(''); paintShipping();
  // Shippo requires a sender email on the bought label, so supply the account's
  // own email (the sender is the account owner); the recipient falls back to it
  // until an order carries the customer's email. Nobody has to type it.
  const _p = D.cachedPing?.() || {};
  const acctEmail = String((_p.billingProfile || {}).primaryEmail || (_p.user || {}).email || 'shipping@pragoptics.com');
  try {
    const d = await post(`${ENV_URL}/shipping/rates`, {
      connectionId: c.id,
      from: { ...s.fromV, country: 'US', email: s.fromV.email || acctEmail }, to: { ...s.toV, country: 'US', email: s.toV.email || acctEmail },
      parcel: { length: s.parcel.length || '1', width: s.parcel.width || '1', height: s.parcel.height || '1', distance_unit: 'in', weight: s.parcel.weight, mass_unit: 'lb' }
    });
    if (s !== ev.ship || s.scope !== shippingScope()) return;
    s.rates = d.rates || []; s.shipmentId = d.shipmentId || ''; s.ratedFor = asked;
    if (s.rates.length) s.picked = s.rates[0].id;
  } catch (ex) { if (s !== ev.ship || s.scope !== shippingScope()) return; s.rates = []; shipNote(errText(ex, 'Could not get rates.'), true); }
  s.busy = ''; paintShipping();
}
async function buyShippingLabel() {
  const c = shippingConnection(); if (!shippoCanBuy(c) || !canManageConnections()) return;
  const s = shipState();
  if (s.busy) return;
  if (!s.picked) { shipNote('Pick a rate first.', true); paintShipping(); return; }
  // the label is paid for on this press, so its price must be for what the form says now (2026-12-29: a changed address still bought the label for the old one)
  readShipForm();
  if (shipAsked(s) !== s.ratedFor) { s.rates = null; s.picked = ''; shipNote('The address or the parcel changed after these prices came in. Press Get rates again.', true); paintShipping(); return; }
  s.busy = 'buy'; shipNote(''); paintShipping();
  try {
    const d = await post(`${ENV_URL}/shipping/label`, { connectionId: c.id, rateId: s.picked });
    if (s !== ev.ship || s.scope !== shippingScope()) return;
    shipNote(d.pending ? 'Shippo is finishing the label; it appears below in a moment.' : `Label bought. Tracking ${d.trackingNumber || 'pending'}.`);
    s.rates = null; s.picked = '';
  } catch (ex) { if (s !== ev.ship || s.scope !== shippingScope()) return; shipNote(errText(ex, 'Could not buy the label.'), true); }
  s.busy = ''; paintShipping();
  loadShippingLabels();
}
// Vendored PDF.js (the site CSP's script-src 'self' forbids a CDN). Loaded on the first label open; its
// worker is same-origin (worker-src 'self' blob:). We rasterize the label to a <canvas> because the CSP
// blocks a PDF <iframe> (frame-src is Stripe/YouTube only) and <embed>/<object> (object-src 'none'), and
// the app's own browser pane has no PDF plugin either — a blob: <iframe> just renders blank everywhere.
let _pdfjs = null;
async function ensurePdfjs() {
  if (_pdfjs) return _pdfjs;
  const mod = await import('../vendor/pdfjs/pdf.min.js');
  try { mod.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href; } catch { /* fine */ }
  _pdfjs = mod;
  return mod;
}

// Open a bought label in a modal popup of our own (openModal = the panel's one scrim + card), centered over
// the page so it is unmistakably open. The label renders inside it as canvas page(s); Save downloads the
// real PDF, Print prints the rendered page(s), Escape / the backdrop / Close dismiss it.
async function openShippingLabel(transactionId, connectionId = '') {
  const c = connectionId ? { id: connectionId } : shippingConnection(); if (!c) return;   // an order's label names the account it was bought with (storeCard.js)
  const scope = shippingScope();
  const e = D.escapeHtml;
  let m = null, blobUrl = '';
  const cleanup = () => { if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch { /* fine */ } blobUrl = ''; } if (m) m.close(); };
  m = openModal('evLabelView', `
    <div class="acct-modal-mask" data-label-act="close"></div>
    <div class="modal-card ev-label-card" role="dialog" aria-modal="true" aria-labelledby="evLabelTitle">
      <div class="modal-head">
        <h3 class="modal-title" id="evLabelTitle">Shipping label</h3>
        <button class="modal-close" type="button" aria-label="Close" data-label-act="close">&#10005;</button>
      </div>
      <div class="modal-body ev-label-body" id="evLabelBody"><p class="acct-loading" style="padding:16px">Loading the label…</p></div>
      <div class="modal-foot">
        <a class="btn subtle" id="evLabelSave" download="label-${e(transactionId)}.pdf" hidden>Save</a>
        <button class="cta primary" id="evLabelPrint" type="button" data-label-act="print" hidden>Print</button>
      </div>
    </div>`, {
    onKey: (ev) => { if (ev.key === 'Escape') cleanup(); },
    onClick: (evt) => {
      const b = evt.target.closest('[data-label-act]'); if (!b) return;
      if (b.dataset.labelAct === 'close') return void cleanup();
      if (b.dataset.labelAct === 'print') return void printShippingLabelView(m.host);
    }
  });
  const labelBody = m.host.querySelector('#evLabelBody');
  const current = () => shippingScope() === scope && !m.host.hidden && m.host.querySelector('#evLabelBody') === labelBody;
  try {
    const res = await D.apiFetch(url(`${ENV_URL}/shipping/label/file`, { connectionId: c.id, transactionId, bytes: 1 }), { raw: true });
    const buf = await res.arrayBuffer();
    if (!current()) { cleanup(); return; }
    // Save = the label's real PDF bytes as a same-origin blob (a download is allowed; a blob: <iframe> is not).
    blobUrl = URL.createObjectURL(new Blob([buf], { type: 'application/pdf' }));
    const save = m.host.querySelector('#evLabelSave'); if (save) { save.href = blobUrl; save.hidden = false; }
    const pdfjs = await ensurePdfjs();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true }).promise;
    if (!current()) { cleanup(); return; }
    const host = labelBody; if (host) host.innerHTML = '';
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      if (!current()) { cleanup(); return; }
      const vp = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.className = 'ev-label-canvas';
      canvas.width = Math.floor(vp.width * ratio);
      canvas.height = Math.floor(vp.height * ratio);
      canvas.style.maxWidth = Math.floor(vp.width) + 'px';
      const cx = canvas.getContext('2d'); cx.scale(ratio, ratio);
      await page.render({ canvasContext: cx, viewport: vp }).promise;
      if (host) host.appendChild(canvas);
    }
    if (!current()) { cleanup(); return; }
    const pr = m.host.querySelector('#evLabelPrint'); if (pr) pr.hidden = false;
  } catch (ex) {
    if (!current()) { cleanup(); return; }
    if (labelBody) labelBody.innerHTML = `<p class="acct-error" style="padding:16px">${D.escapeHtml(errText(ex, 'Could not open that label.'))}</p>`;
  }
}
// Print just the label page(s): copy the rendered canvas(es) into a print-only node and print that alone
// (the pane/CSP cannot print a PDF frame). Save stays the fallback for a perfect carrier-formatted print.
function printShippingLabelView(host) {
  const canvases = Array.from((host || document).querySelectorAll('.ev-label-canvas'));
  if (!canvases.length) return;
  let area = document.getElementById('evLabelPrintArea');
  if (!area) { area = document.createElement('div'); area.id = 'evLabelPrintArea'; document.body.appendChild(area); }
  area.innerHTML = '';
  canvases.forEach((cv) => { const img = new Image(); img.className = 'ev-label-print-img'; img.src = cv.toDataURL('image/png'); area.appendChild(img); });
  const doneP = () => { document.body.classList.remove('ev-printing-label'); window.removeEventListener('afterprint', doneP); };
  window.addEventListener('afterprint', doneP);
  document.body.classList.add('ev-printing-label');
  setTimeout(() => { try { window.print(); } catch { doneP(); } }, 60);
}
async function trackShippingLabel(transactionId) {
  const c = shippingConnection(); if (!c) return;
  const s = shipState();
  const scope = shippingScope(), lane = ev.lane;
  openShipmentTracking({
    isCurrent: () => shippingScope() === scope && !!document.getElementById('evShipping'),
    onClose: () => document.querySelector(`#evShipping [data-env-action="ship-track"][data-id="${CSS.escape(transactionId)}"]`)?.focus(),
    read: () => post(`${ENV_URL}/shipping/track`, { connectionId: c.id, transactionId }, lane),
    errorText: error => errText(error, 'Could not get the tracking status.'),
    onResult: data => {
      if (shippingScope() !== scope) return;
      s.tracking[transactionId] = data;
      shipNote(`Tracking ${data.trackingNumber || ''}: ${trackingWords(data.status)}${data.detail ? ' — ' + data.detail : ''}.`);
      paintShipping();
    }
  });
}
// Refund asks once before it acts, the panel's armed pattern (like removing a connection or a domain): the
// first press arms the trash into a red "Refund?" for six seconds, the second press within that refunds. It
// stops the accidental double-click that fired two refunds -- the second hitting an already-refunding label,
// which Shippo rejects -- so a label would refund yet the row read "could not refund" and raised an attention.
let shipArmTimer = null;
function armShipRefund(transactionId) {
  ev.shipArm = transactionId; shipNote(''); paintShipping(); showAsked(document.getElementById('evShipping'));
  clearTimeout(shipArmTimer);
  shipArmTimer = setTimeout(() => { if (ev.shipArm === transactionId) { ev.shipArm = ''; paintShipping(); } }, 6000);
}
async function refundShippingLabel(transactionId) {
  const c = shippingConnection(); if (!c || !canManageConnections()) return;
  const s = shipState();
  const label = s.labels?.find(row => row.transactionId === transactionId);
  if (!label || (label.storedOnly ? label.canUseHistoricalActions !== true : label.status !== 'SUCCESS')) return;
  if (ev.shipArm !== transactionId) return armShipRefund(transactionId);   // first press arms; the second refunds
  ev.shipArm = ''; clearTimeout(shipArmTimer);
  s.busy = 'refund'; shipNote(''); paintShipping();
  try {
    const d = await post(`${ENV_URL}/shipping/refund`, { connectionId: c.id, transactionId });
    if (s !== ev.ship || s.scope !== shippingScope()) return;
    shipNote(`Refund ${String(d.status || '').toLowerCase() || 'requested'}.`);
  } catch (ex) { if (s !== ev.ship || s.scope !== shippingScope()) return; shipNote(errText(ex, 'Could not refund that label.'), true); }
  s.busy = ''; paintShipping();
  loadShippingLabels();
}
async function runShippingTest() {
  const c = shippingConnection(); if (!shippoCanBuy(c) || !canManageConnections()) return;
  const s = shipState();
  s.busy = 'test'; shipNote(''); paintShipping();
  try { const d = await post(`${ENV_URL}/shipping/test`, { connectionId: c.id }); const cs = Array.isArray(d.carriers) ? d.carriers : []; const extra = (!d.ok && cs.length) ? ' Carriers Shippo returned: ' + cs.map(x => `${x.carrier || '?'}${x.test ? ' test' : ''}${x.active ? '' : ' off'}`).join(', ') + '.' : ''; shipNote(d.ok ? (d.note || 'The connection is verified. Nothing was billed.') : ((d.error || 'The test did not finish.') + extra), !d.ok); }
  catch (ex) { shipNote(errText(ex, 'The test shipment did not finish.'), true); }
  s.busy = ''; paintShipping();
  loadShippingLabels();
}

/* ================================================================
   actions
   ================================================================ */

async function post(path, payload, lane = ev.lane) { return D.apiFetch(url(path, {}, lane), { method: 'POST', body: body(payload, lane) }); }
function errText(ex, fallback) { return ex?.sessionInvalidated ? '' : (ex?.data?.error || D.friendlyError(ex, fallback)); }

async function refreshAll() { await load(); }
/** A press on something drawn for another sign-in, environment or lane does not go through. It says so, and the page is read again as it stands now (2026-12-29: it ended without a word). */
async function pressedOnOldPage() {
  await refreshAll();
  const line = document.getElementById('evError');
  if (!line || line.hidden) D.showError('evError', 'This page was out of date, so that press did nothing. It has been read again: press once more.');
}

async function provision(btn) {
  if (btn?.disabled) return;
  D.showError('evProvError', '');
  const done = busy(btn, 'Setting it up…');
  try {
    // The door provisions the caller's own environment; an operator's own
    // account must be named explicitly, which is what the membership id is.
    await D.apiFetch(`${ENV_URL}/provision`, { method: 'POST', body: JSON.stringify({ userId: ev.view?.membership?.userId || '' }) });
    await load();
  } catch (ex) {
    D.showError('evProvError', errText(ex, 'Setup did not finish. Try again in a minute.'));
  } finally { done(); }
}

// Open shows the file; Download saves it. Both fetch the bytes through the
// two-minute link the API mints (the page's CSP and the account's CORS allow
// the tenant's own blob host), then hand the browser a blob typed by the
// file's NAME, so a .md or .csv shows as text and a PDF opens in the viewer
// no matter what type Azure stored it under. A kind the browser cannot show
// is downloaded instead, with its real filename.
async function openFile(name, btn, mode = 'open') {
  D.showError('evFileError', '');
  if (btn.disabled) return;
  // the panel's one busy helper (cards.js): disabled, turning, saying what it does; back as it was on the answer
  const done = busy(btn, mode === 'open' ? 'Opening…' : 'Fetching…');
  let objectUrl = '';
  try {
    const d = await post(`${ENV_URL}/files/download-url`, { name });
    const res = await fetch(d.url);
    if (!res.ok) throw Object.assign(new Error(`The file could not be read (${res.status}).`), { status: res.status });
    const bytes = await res.blob();
    const viewType = mode === 'open' ? viewTypeFor(name) : '';
    const blob = new Blob([bytes], { type: viewType || mimeFor(name, bytes.type) });
    objectUrl = URL.createObjectURL(blob);
    if (viewType) {
      const w = window.open(objectUrl, '_blank', 'noopener');
      if (!w) {
        const host = document.getElementById('evFileError');
        if (host) { host.innerHTML = `The browser blocked the new tab. <a class="acct-inline-link" href="${D.escapeHtml(objectUrl)}" target="_blank" rel="noopener noreferrer">Open ${D.escapeHtml(name)}</a>`; host.hidden = false; }
      }
    } else {
      const a = document.createElement('a');
      a.href = objectUrl; a.download = name; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      if (mode === 'open') { const s = document.getElementById('evUpStatus'); if (s) s.textContent = `${name} is not a kind the browser can show, so it was downloaded.`; }
    }
  } catch (ex) { D.showError('evFileError', errText(ex, mode === 'open' ? 'Could not open that file.' : 'Could not download that file.')); }
  finally {
    done();
    // The blob lives long enough for the tab or the save to take it.
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 120000);
  }
}

async function makeKey(btn) {
  D.showError('evKeyError', '');
  const label = (document.getElementById('evKeyLabel')?.value || '').trim();
  const scopes = [];
  if (document.getElementById('evScopeRead')?.checked) scopes.push('read');
  if (document.getElementById('evScopeWrite')?.checked) scopes.push('write');
  if (!scopes.length) { D.showError('evKeyError', 'Pick at least one scope.'); return; }
  if (btn.disabled) return;
  const done = busy(btn, 'Making the key…');
  try {
    ev.madeKey = await post(`${ENV_URL}/keys`, { label, scopes });
    await loadKeys(true);
    const input = document.getElementById('evMadeKey');
    if (input) { input.focus(); input.select(); }
  } catch (ex) {
    D.showError('evKeyError', errText(ex, 'The key could not be made.'));
  } finally { done(); }
}

async function saveArchive(btn) {
  D.showError('evArchiveError', '');
  const payload = {
    connectionId: document.getElementById('evArcConn')?.value || '',
    repo: (document.getElementById('evArcRepo')?.value === '__new__' ? (document.getElementById('evArcRepoNew')?.value || '') : (document.getElementById('evArcRepo')?.value || '')).trim(),
    branch: (document.getElementById('evArcBranch')?.value || '').trim() || 'main',
    schedule: document.getElementById('evArcSchedule')?.value || 'off',
    include: Object.fromEntries(ARCHIVE_PARTS.map(([k]) => [k, !!document.getElementById(`evArcInc-${k}`)?.checked]))
  };
  if (!payload.connectionId) { D.showError('evArchiveError', 'Pick the GitHub account the archive goes to. Connect one under Connected accounts if there is none.'); return; }
  if (!payload.repo) { D.showError('evArchiveError', 'Name the repository: a name of yours, or owner/name.'); return; }
  if (btn.disabled) return;
  const done = busy(btn, 'Saving…');
  try {
    const r = await D.apiFetch(url(`${ENV_URL}/archive`), { method: 'PUT', body: body(payload) });
    ev.archiveStatus = r.note || 'Saved.';
    await loadArchive();
  } catch (ex) {
    D.showError('evArchiveError', errText(ex, 'The archive settings could not be saved.'));
  } finally { done(); }
}
async function runArchive(btn) {
  D.showError('evArchiveError', '');
  if (btn.disabled) return;
  const done = busy(btn, 'Archiving…');
  let failed = '';
  try {
    const r = await post(`${ENV_URL}/archive/run`, {});
    const c = r.result?.counts || {};
    ev.archiveStatus = `Archived: ${archivedWords(c)}.${r.result?.created ? ' The repository was created.' : ''}`;
  } catch (ex) {
    failed = errText(ex, 'The archive did not run.');
    ev.archiveStatus = '';
  }
  await loadArchive();   // the row is stamped either way: the last run shows, in words when it failed
  if (failed) D.showError('evArchiveError', failed);
  done();
}

let keyArmTimer = null;
async function revokeKey(keyId, label, btn = null) {
  // First click arms the row, the second within six seconds revokes; no native dialog.
  if (ev.keyArm !== keyId) {
    ev.keyArm = keyId; paintKeyRows(); focusKeyButton('key-revoke', keyId);
    clearTimeout(keyArmTimer);
    keyArmTimer = setTimeout(() => { if (ev.keyArm === keyId) { ev.keyArm = ''; paintKeyRows(); } }, 6000);
    return;
  }
  clearTimeout(keyArmTimer); ev.keyArm = '';
  if (btn?.disabled) return;
  D.showError('evKeyError', '');
  const done = busy(btn, 'Revoking…');
  try {
    await post(`${ENV_URL}/keys/revoke`, { keyId });
    if (ev.madeKey?.keyId === keyId) ev.madeKey = null;
    await loadKeys();
  } catch (ex) { paintKeys(); D.showError('evKeyError', errText(ex, 'Could not revoke that key.')); }
  finally { done(); }
}

async function copyKey(btn) {
  const text = document.getElementById('evMadeKey')?.value || '';
  await copyText(text, btn, () => document.getElementById('evMadeKey'));
}

async function addDomain(btn) {
  D.showError('evDomainError', '');
  const host = (document.getElementById('evDomainHost')?.value || '').trim();
  if (!host) { D.showError('evDomainError', 'Enter the domain to connect, e.g. example.com.'); return; }
  if (btn.disabled) return;
  const done = busy(btn, 'Connecting…');
  try {
    const r = await post(`${ENV_URL}/domains`, { host });
    // under a domain whose records PragOptics writes the press did all of it, or says what was in its way; anywhere else the card shows the record to add
    ev.domainNote = r.domain?.dns?.under ? r.note || '' : '';
    if (ev.domainNote) ev.domAdd = false;
    await loadDomains();
  } catch (ex) {
    D.showError('evDomainError', errText(ex, 'That domain could not be connected.'));
  } finally { done(); }
}

async function verifyDomain(host) {
  D.showError('evDomainError', '');
  ev.checking = host; ev.domainNote = ''; paintDomains();
  try {
    const r = await post(`${ENV_URL}/domains/verify`, { host });
    ev.checking = '';
    await loadDomains();
    if (!r.verified) D.showError('evDomainError', r.error || 'The record was not found yet.');
  } catch (ex) {
    ev.checking = ''; paintDomains();
    D.showError('evDomainError', errText(ex, 'The check did not run.'));
  }
}

// The Studio at a name (2026-12-11): the first press asks in words, the second runs Connect.
function studioDomain(host) {
  if (ev.domArm !== `studio:${host}`) return armDomain(`studio:${host}`);
  disarmDomain();
  return bindDomain(host);
}
async function bindDomain(host) {
  D.showError('evDomainError', '');
  ev.binding = host; paintDomains();
  try {
    const r = await post(`${ENV_URL}/domains/bind`, { host });
    ev.binding = '';
    await loadDomains();
    if (r.outcome === 'failed') D.showError('evDomainError', r.domain?.binding?.error || 'Connecting did not complete.');
  } catch (ex) {
    ev.binding = ''; paintDomains();
    D.showError('evDomainError', errText(ex, 'Connecting did not run.'));
  }
}

// No native confirm() on the domain card either: embedded browsers swallow
// those and the click looked dead. First click arms the button, the second
// within six seconds acts; it disarms itself otherwise.
let domArmTimer = null;
function armDomain(key) {
  ev.domArm = key; paintDomains();
  clearTimeout(domArmTimer);
  domArmTimer = setTimeout(() => { if (ev.domArm === key) { ev.domArm = ''; paintDomains(); } }, 6000);
}
function disarmDomain() { clearTimeout(domArmTimer); ev.domArm = ''; }

async function unbindDomain(host, btn = null) {
  if (ev.domArm !== `unbind:${host}`) return armDomain(`unbind:${host}`);
  disarmDomain();
  if (btn?.disabled) return;
  D.showError('evDomainError', '');
  const done = busy(btn, 'Disconnecting…');
  try { await post(`${ENV_URL}/domains/unbind`, { host }); await loadDomains(); }
  catch (ex) { paintDomains(); D.showError('evDomainError', errText(ex, 'Could not disconnect that domain.')); }
  finally { done(); }
}

// ATTACH (2026-12-10): the Live Agent the customer requested (or platform staff) binds a domain already in the PragOptics
// Spaceship account to this environment. A customer never sees this; the server refuses them anyway.
function attachHtml() {
  const e = D.escapeHtml;
  const staff = D.cachedPing?.()?.user?.isAdmin === true;
  if (!(myRole() === 'agent' || staff)) return '';
  if (ev.domains && ev.domainLimit && ev.domains.length >= ev.domainLimit) return '';   // the card's plan line already says the plan is full
  return `
    <div class="ev-dom-attach">
      <p class="ev-serve-what">Attach a domain from the PragOptics Spaceship account.</p>
      <div class="ev-dom-row">
        <input class="acct-input" type="text" id="evAttachHost" maxlength="253" placeholder="example.com" autocomplete="off" spellcheck="false" autocapitalize="off" ${ev.attachBusy ? 'disabled' : ''} />
        ${stateLead('domain-attach', 'plus', 'Attach', { out: !!ev.attachBusy, busyWord: 'Attaching…' }, '', 'btn-primary')}
      </div>
      <p class="acct-error" id="evAttachError" ${ev.attachError ? '' : 'hidden'}>${e(ev.attachError || '')}</p>
    </div>`;
}
async function attachDomain() {
  const host = String(document.getElementById('evAttachHost')?.value || '').trim();
  ev.attachError = '';
  if (!host) { ev.attachError = 'Type the domain, like example.com.'; return paintDomains(); }
  ev.attachBusy = true; paintDomains();
  try {
    await post(`${ENV_URL}/domains/attach`, { host });
    ev.attachBusy = false;
    await loadDomains();
    const said = (ev.domains || []).find(d => normHost(d.host) === normHost(host))?.registrar?.renewal;
    ev.domainNote = `${host} is attached. ${typeof said?.autoRenew === 'boolean' ? `Spaceship's auto-renew is ${said.autoRenew ? 'on' : 'off'}${said.whyWords ? `, because ${said.whyWords}` : ''}. ` : ''}Each year is charged to its owner a month before it ends.`;
    paintDomains();
  } catch (ex) { ev.attachBusy = false; ev.attachError = errText(ex, 'Could not attach that domain.'); paintDomains(); }
}
// MOVE OUT (2026-12-10): two steps; the transfer code is shown once, kept only in this page's memory.
async function moveOutDomain(host) {
  if (ev.domArm !== `moveout:${host}`) return armDomain(`moveout:${host}`);
  disarmDomain();
  D.showError('evDomainError', '');
  try {
    const r = await post(`${ENV_URL}/domains/move-out`, { host });
    ev.moveOut = { ...(ev.moveOut || {}), [host]: { authCode: r.authCode, authCodeExpires: r.authCodeExpires || null, note: r.note || '' } };
    paintDomains();
  } catch (ex) { paintDomains(); D.showError('evDomainError', errText(ex, 'Could not unlock that domain.')); }
}

async function removeDomain(host, btn = null) {
  if (ev.domArm !== `remove:${host}`) return armDomain(`remove:${host}`);
  disarmDomain();
  if (btn?.disabled) return;
  D.showError('evDomainError', ''); ev.domainNote = '';
  const done = busy(btn, 'Removing…');
  try { await post(`${ENV_URL}/domains/remove`, { host }); await loadDomains(); }
  catch (ex) { paintDomains(); D.showError('evDomainError', errText(ex, 'Could not remove that domain.')); }
  finally { done(); }
}

// Serve a published site at a verified domain over HTTPS (2026-10-20).
async function serveDomain(host, anyway = false) {
  const sel = document.getElementById('svs-' + host);
  const site = sel ? sel.value : '';
  if (!site) { ev.domainNote = 'Publish a site in the Studio first, then pick it here.'; return paintDomains(); }
  ev.serveBusy = host; ev.serveAsk = null; ev.domainNote = ''; paintDomains();
  try { await post(`${ENV_URL}/domains/serve`, { host, site, ...(anyway ? { testPayments: 'ok' } : {}) }); }
  catch (ex) {
    if (ex?.data?.code === 'STORE_TEST_PAYMENTS') ev.serveAsk = { host, words: String(ex.data.error || '') };   // nothing was done yet: the card asks
    else ev.domainNote = ex?.data?.error || D.friendlyError(ex, 'Could not start serving.');
  }
  ev.serveBusy = ''; await loadDomains();
}
async function checkServeDomain(host) {
  ev.serveBusy = host; ev.domainNote = ''; paintDomains();
  try { await post(`${ENV_URL}/domains/serve/check`, { host }); }
  catch (ex) { ev.domainNote = ex?.data?.error || D.friendlyError(ex, 'Could not finish serving.'); }
  ev.serveBusy = ''; await loadDomains();
}
async function unserveDomain(host) {
  if (ev.domArm !== `unserve:${host}`) return armDomain(`unserve:${host}`);
  disarmDomain();
  ev.domainNote = '';
  try { await D.apiFetch(url(`${ENV_URL}/domains/serve`), { method: 'DELETE', body: body({ host }) }); }
  catch (ex) { ev.domainNote = ex?.data?.error || D.friendlyError(ex, 'Could not stop serving.'); }
  await loadDomains();
}

// The link door: the name is checked in the linked account, the proof record
// planted there by the platform and read back; the note says how far it got.
async function linkDomain(btn) {
  D.showError('evDomainError', '');
  const host = (document.getElementById('evLinkHost')?.value || '').trim();
  const connectionId = document.getElementById('evLinkConn')?.value || '';
  if (!host) { D.showError('evDomainError', 'Enter the domain to link, e.g. example.com.'); return; }
  if (!connectionId) { D.showError('evDomainError', 'Pick the registrar account that holds the name.'); return; }
  if (btn.disabled) return;
  const done = busy(btn, 'Linking…');
  try {
    const r = await post(`${ENV_URL}/domains/link`, { host, connectionId });
    ev.linkNote = r.note || '';
    await loadDomains();
  } catch (ex) {
    D.showError('evDomainError', errText(ex, 'That domain could not be linked.'));
  } finally { done(); }
}

/* ---------- the DNS door ---------- */

async function startDnsDoor(btn) {
  D.showError('evDomainError', '');
  // a row's own button (a name held at Spaceship that still answers from its old host) carries its host; the door's box is typed
  const rowHost = String(btn?.dataset?.host || '').trim();
  const host = rowHost || (document.getElementById('evDnsHost')?.value || '').trim();
  if (!host) { D.showError('evDomainError', 'Enter the domain, e.g. example.com.'); return; }
  if (rowHost) { ev.dnsBusy = rowHost; ev.dnsAct = 'start'; } else ev.dnsDoor = { busy: true, note: '' };
  paintDomains();
  try {
    const r = await post(`${ENV_URL}/domains/dns/start`, { host });
    if (rowHost) ev.dnsBusy = ''; else ev.dnsDoor = { busy: false, note: r.note || '' };
    // the copy as the records list reads it: each record with its label and what it carries
    try { await domRecs.load(r.domain?.host || host); } catch { domRecs.show(r.domain?.host || host, { records: r.records || [] }); }
    await loadDomains();
  } catch (ex) {
    if (rowHost) ev.dnsBusy = ''; else ev.dnsDoor = { busy: false, note: '' };
    paintDomains();
    D.showError('evDomainError', ex?.data?.code === 'DNS_MICROSOFT_365' ? ex.data.error : errText(ex, 'Could not look that domain up.'));
    const input = document.getElementById('evDnsHost'); if (input) input.value = host;
  }
}
function setDnsNote(host, note) { ev.dnsNote = ev.dnsNote || {}; ev.dnsNote[host] = note || ''; }
async function dnsRecords(host, btn = null) {
  if (domRecs.shown(host)) { domRecs.hide(host); paintDomains(); return; }
  if (btn?.disabled) return;
  const done = busy(btn, 'Reading the records…');
  try { await domRecs.load(host); paintDomains(); }
  catch (ex) { D.showError('evDomainError', errText(ex, 'Could not read the records.')); }
  finally { done(); }
}
async function dnsAdd(host) {
  D.showError('evDomainError', '');
  const zoneFile = document.getElementById(`evDnsFile-${host}`)?.value || '';
  const names = (document.getElementById(`evDnsNames-${host}`)?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!zoneFile.trim() && !names.length) { D.showError('evDomainError', 'Paste a zone file or a DNS records file, or type a name first.'); return; }
  ev.dnsBusy = host; ev.dnsAct = 'add'; paintDomains();
  try {
    const r = await post(`${ENV_URL}/domains/dns/add`, { host, zoneFile, names });
    try { await domRecs.load(host); } catch { domRecs.show(host, { records: r.records || [] }); }
    setDnsNote(host, `Added ${(r.found?.file || 0) + (r.found?.lookups || 0)} record${(r.found?.file || 0) + (r.found?.lookups || 0) === 1 ? '' : 's'}. ${r.found?.total || 0} in all.`);
  } catch (ex) { D.showError('evDomainError', errText(ex, 'Could not add those records.')); }
  ev.dnsBusy = ''; await loadDomains();
}
async function dnsSwitch(host) {
  D.showError('evDomainError', '');
  ev.dnsBusy = host; ev.dnsAct = 'switch'; paintDomains();
  try { const r = await post(`${ENV_URL}/domains/dns/switch`, { host }); setDnsNote(host, r.note || ''); }
  catch (ex) { D.showError('evDomainError', errText(ex, 'Could not switch the nameservers.')); }
  ev.dnsBusy = ''; await loadDomains(); domRecs.again();   // an open record list says whether it answers now (2026-12-26)
}
async function dnsCheck(host) {
  D.showError('evDomainError', '');
  ev.dnsBusy = host; ev.dnsAct = 'check'; paintDomains();
  try { const r = await post(`${ENV_URL}/domains/dns/check`, { host }); setDnsNote(host, r.note || ''); }
  catch (ex) { D.showError('evDomainError', errText(ex, 'Could not check the domain.')); }
  ev.dnsBusy = ''; await loadDomains(); domRecs.again();
}
async function dnsCancel(host) {
  D.showError('evDomainError', '');
  if (ev.domArm !== `dns-cancel:${host}`) { ev.domArm = `dns-cancel:${host}`; paintDomains(); return; }
  ev.domArm = ''; ev.dnsBusy = host; ev.dnsAct = 'cancel'; paintDomains();
  try {
    const r = await post(`${ENV_URL}/domains/dns/cancel`, { host });
    ev.dnsBack = ev.dnsBack || {}; delete ev.dnsBack[host];
    domRecs.hide(host);
    setDnsNote(host, r.note || '');
  } catch (ex) {
    if (ex?.data?.code === 'STILL_POINTED_HERE') { ev.dnsBack = ev.dnsBack || {}; ev.dnsBack[host] = ex.data.originalNameServers || []; setDnsNote(host, ''); }
    else D.showError('evDomainError', errText(ex, 'Could not hand the domain back.'));
  }
  ev.dnsBusy = ''; await loadDomains();
}

/** Switch back (2026-12-22): a name the platform holds at Spaceship goes back on the nameservers it had; only the platform's account can set them. */
async function dnsSwitchBack(host) {
  D.showError('evDomainError', '');
  if (ev.domArm !== `dns-switch-back:${host}`) return armDomain(`dns-switch-back:${host}`);
  disarmDomain();
  ev.dnsBusy = host; ev.dnsAct = 'switch-back'; paintDomains();
  // the press before this one asked; the backend asks the same question of a request that does not say it was asked
  try { const r = await post(`${ENV_URL}/domains/dns/switch-back`, { host, confirm: true }); setDnsNote(host, r.note || ''); }
  catch (ex) { D.showError('evDomainError', errText(ex, 'Could not switch the nameservers back.')); }
  ev.dnsBusy = ''; await loadDomains();
}
/** Detach (2026-12-22): the Live Agent takes an attached name off this environment; the name stays in the registrar account. */
async function detachDomain(host, btn = null) {
  if (ev.domArm !== `detach:${host}`) return armDomain(`detach:${host}`);
  disarmDomain();
  if (btn?.disabled) return;
  D.showError('evDomainError', '');
  const done = busy(btn, 'Detaching…');
  try {
    await post(`${ENV_URL}/domains/remove`, { host, detach: true });
    domRecs.hide(host);
    ev.domainNote = `${host} was taken off this environment. It stays in the registrar account, with its auto-renew off.`;
    await loadDomains();
  } catch (ex) { paintDomains(); D.showError('evDomainError', errText(ex, 'Could not detach that domain.')); }
  finally { done(); }
}

/* ---------- a domain's records (2026-12-22): dnsRecordsView.js draws them, keeps what is open and answers the presses; the backend judges ---------- */
const domRecs = domainRecords({
  id: 'card',
  send: (host, step, change) => post(`${ENV_URL}/domains/dns/record/${step}`, { host, ...change }),
  read: host => post(`${ENV_URL}/domains/dns/records`, { host }),
  errText,
  mayChange: () => canManageDomains(),
  whoMay: () => (paused() ? '' : 'The owner, an admin or a developer changes them.'),
  // a moved name's own lines carry its record count
  changed: (_host, answer) => { if (answer.hosted) void loadDomains(); }
});

async function unlinkDomain(host, btn = null) {
  if (btn?.disabled) return;
  D.showError('evDomainError', '');
  const done = busy(btn, 'Unlinking…');
  try { const r = await post(`${ENV_URL}/domains/unlink`, { host }); ev.linkNote = r.note || ''; await loadDomains(); }
  catch (ex) { D.showError('evDomainError', errText(ex, 'Could not unlink that domain.')); }
  finally { done(); }
}

// Open the software (2026-09-16): the studio lives on its own origin, so the
// session here does not exist there. The platform mints a one-time code (60
// seconds, one use) and the studio redeems it on load for a session of its
// own; the session token itself never rides in a URL. The tab is opened on
// the click (a later open is a blocked pop-up), then pointed at the address
// once the code exists; blocked, the same tab goes.
async function openSoftware(btn) {
  const plain = String(btn?.dataset?.url || '');
  if (!plain) return;
  if (btn.disabled) return;
  let w = null;
  try { w = window.open('about:blank', '_blank'); if (w) w.opener = null; } catch { w = null; }
  const done = busy(btn, 'Opening the software…');
  const base = plain.replace(/\/+$/, '');
  let target = base;
  try {
    const token = accessToken();
    const res = await fetch(`${PRAG_API_BASE}/auth/software/handoff`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    const d = res.ok ? await res.json() : null;
    // The code plus this lane's API base and name: the studio redeems on the lane the person is signed in on.
    if (d?.code) target = `${base}/#handoff=${encodeURIComponent(d.code)}&api=${encodeURIComponent(PRAG_API_BASE)}&lane=${encodeURIComponent(LANE)}`;
  } catch { /* the plain address: the studio asks for a sign-in */ }
  done();
  if (w) { try { w.location.replace(target); return; } catch { /* fall through */ } }
  location.assign(target);
}

// The export: one JSON file with everything, fetched with the session and
// handed to the browser as a download. Big environments take a moment.
async function exportEnvironment(btn) {
  D.showError('evExportError', '');
  const status = document.getElementById('evExportStatus');
  if (btn.disabled) return;
  const done = busy(btn, 'Gathering everything…');
  if (status) status.textContent = 'Gathering everything…';
  try {
    const token = accessToken();
    const res = await fetch(url(`${ENV_URL}/export`), { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) { let d = null; try { d = await res.json(); } catch { /* fine */ } throw Object.assign(new Error(d?.error || `Export failed (${res.status})`), { status: res.status, data: d }); }
    const blob = await res.blob();
    // The filename header is not readable across origins, so the name is
    // composed here the way the API composes it: environment id and date.
    let name = (res.headers.get('content-disposition') || '').match(/filename="([^"]+)"/)?.[1] || '';
    if (!name) {
      const id = String(ev.view?.tenant?.environmentId || '').slice(0, 8) || 'export';
      name = `pragoptics-environment-${id}-${new Date().toISOString().slice(0, 10)}.json`;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    if (status) status.textContent = `Saved ${name} (${bytesFmt(blob.size)}). The file links inside work for two minutes. For a file you need later, open it from Files.`;
  } catch (ex) {
    if (status) status.textContent = '';
    D.showError('evExportError', errText(ex, 'The export did not finish.'));
  } finally { done(); }
}

/* ---------- connected accounts ---------- */

// The credential leaves this form once, over the session, to the API, which
// proves it with the provider and vaults it. The inputs are cleared on every
// outcome so a rejected paste is not left sitting in the page.
async function addConnection(btn) {
  const p = providerOf(ev.connPick);
  if (!p || ev.connBusy) return;
  D.showError('evConnError', '');
  const fields = {};
  for (const f of p.fields) fields[f.key] = document.querySelector(`[data-conn-field="${f.key}"]`)?.value?.trim() || '';
  const label = document.getElementById('evConnLabel')?.value?.trim() || '';
  // Keep the name and the non-secret identifiers through a failed attempt;
  // secrets are never held in state.
  ev.connDraft = { label };
  for (const f of p.fields) if (!f.secret) ev.connDraft[f.key] = fields[f.key];
  const missing = p.fields.find(f => !f.optional && !fields[f.key]);   // Stripe's publishable key may stay empty (PO-0258, 2026-12-29)
  if (missing) { D.showError('evConnError', `${missing.label} is required.`); document.querySelector(`[data-conn-field="${missing.key}"]`)?.focus(); return; }
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections`, { provider: p.id, label, fields });
    ev.connPick = ''; ev.connDraft = {}; ev.connResult = d.note || `${d.connection?.label || p.label} is connected and verified.`;
    await loadConnections();
    void storeConnected();   // the store's setup may be waiting for this one (PO-0282)
  } catch (ex) {
    ev.connBusy = false; paintConnections();
    // The provider's own sentence when it rejected the credential; the field
    // that was malformed gets focus.
    D.showError('evConnError', errText(ex, `Could not connect ${p.label}.`));
    if (ex?.data?.field) document.querySelector(`[data-conn-field="${ex.data.field}"]`)?.focus();
    return;
  }
  ev.connBusy = false; paintConnections();
}

/** What a row's own action answered, shown directly under that row: never a note at the top of the card for a click at the bottom of it. */
function rowNote(id, text, error = false) { ev.rowNote = text ? { id: String(id || ''), text: String(text), error: !!error } : null; }

async function testConnection(id) {
  if (!id || ev.connTesting) return;
  D.showError('evConnError', '');
  ev.connTesting = id; ev.connResult = ''; rowNote(id, ''); paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/test`, { id });
    rowNote(id, d.connection?.message || (d.connection?.checked ? 'The provider accepted the credential.' : 'The provider rejected the credential.'), d.connection?.checked === false);
  } catch (ex) { rowNote(id, errText(ex, 'Could not check that connection.'), true); }
  ev.connTesting = '';
  await loadConnections();
}

/**
 * THE STORE'S SETUP ASKS FOR AN ACCOUNT (PO-0282, 2026-12-31): its door under Connected accounts, opened at the right place. Printful needs one press there and nothing typed when the platform knows the store's name, so that
 * press is made here. When it is connected, the Store card goes on by itself (storeConnected).
 */
function connectForStore(kind) {
  const rows = ev.connections || [], show = () => { setOpen('environment:connections', true); paintConnections(); const at = document.getElementById('evConnections'); at?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); return at; };
  if (kind === 'printful') {
    const row = rows.find(isManagedPrintful); if (!row) { ev.connPick = 'm:printful'; ev.connDraft.printfulName ||= String(ev.view?.tenant?.organizationName || '').trim().slice(0, 120); }
    show(); void startPrintfulConnect(row?.id || ''); return;
  }
  ev.connPick = kind === 'supplier' ? 'm:shopify' : kind === 'shippo' ? 'm:shippo' : (ev.connProviders || []).some(p => p.id === 'stripe') ? 'stripe' : 'm:stripe';
  if (kind === 'supplier') checkShopifySupplierMode(); show()?.querySelector('.ev-conn-add input, .ev-conn-add button')?.focus?.({ preventScroll: true });
}
/** Name the store before leaving for Printful; a provider read verifies the actual saved name after approval. */
async function startPrintfulConnect(id = '') {
  if (ev.connBusy) return;
  const row = (ev.connections || []).find(c => c.id === id && isManagedPrintful(c));
  const storeName = String(id ? row?.detail?.requestedStoreName || '' : document.getElementById('evPrintfulStoreName')?.value || '').trim().normalize('NFC');
  if (ev.printfulStoreNaming && (!storeName || storeName.length > 120)) {
    if (id) { ev.printfulNaming = id; paintConnections(); document.getElementById(`evPrintfulName-${id}`)?.focus(); }
    else { D.showError('evConnError', 'Choose a store name using 1 to 120 characters.'); document.getElementById('evPrintfulStoreName')?.focus(); }
    return;
  }
  ev.connDraft.printfulName = storeName;
  const scope = { team: ev.teamId, lane: ev.lane, token: accessToken() };
  const current = () => ev.teamId === scope.team && ev.teamId === teamId() && ev.lane === scope.lane && accessToken() === scope.token;
  D.showError('evConnError', '');
  ev.connRow = id; ev.connAct = 'conn-printful-start'; ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/printful/start`, storeName ? { storeName } : {});
    if (!current()) return;
    const target = new URL(d?.url || '');
    if (target.origin !== 'https://www.printful.com' || target.pathname !== '/oauth/authorize') throw new Error('Printful did not return a valid authorization link.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'printful', id: String(d.connection?.id || '') })); } catch { /* callback URL also carries the connection */ }
    window.location.assign(target.href);
  } catch (ex) {
    if (!current()) return;
    ev.connBusy = false; paintConnections();
    D.showError('evConnError', errText(ex, 'Could not start Printful authorization.'));
  }
}
async function savePrintfulName(id) {
  if (ev.connBusy || !canManageConnections()) return;
  const input = document.getElementById(`evPrintfulName-${id}`), storeName = String(input?.value || '').trim().normalize('NFC');
  if (!storeName || storeName.length > 120) { D.showError('evConnError', 'Choose a store name using 1 to 120 characters.'); input?.focus(); return; }
  const scope = { team: ev.teamId, lane: ev.lane, token: accessToken() };
  const current = () => ev.teamId === scope.team && ev.teamId === teamId() && ev.lane === scope.lane && accessToken() === scope.token;
  ev.connDraft.printfulNames = { ...ev.connDraft.printfulNames, [id]: storeName };
  ev.connBusy = true; D.showError('evConnError', ''); paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/printful/name`, { id, storeName });
    if (!current()) return;
    ev.printfulNaming = ''; ev.connBusy = false;
    if (d.connection?.status === 'ACTIVE') await refreshPrintfulConnect(id);
    else { rowNote(id, 'Store name saved. Authorize at Printful to continue.'); await loadConnections(); }
  } catch (ex) {
    if (!current()) return;
    ev.connBusy = false; paintConnections(); D.showError('evConnError', errText(ex, 'Could not save the store name.'));
  }
}
async function refreshPrintfulConnect(id, quiet = false) {
  if (!id || ev.connTesting) return;
  const scope = { team: ev.teamId, lane: ev.lane, token: accessToken() };
  const current = () => ev.teamId === scope.team && ev.teamId === teamId() && ev.lane === scope.lane && accessToken() === scope.token;
  ev.connTesting = id; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/printful/refresh`, { id });
    if (!current()) return;
    rowNote(id, d.connection?.detail?.requestedStoreName && !d.connection.detail.namingRequired ? `Printful confirmed the store name: ${d.connection.detail.storeName}.` : d.connection?.message || 'Printful confirmed the store.');
  } catch (ex) { if (!current()) return; rowNote(id, errText(ex, 'Could not verify the Printful connection.'), true); }
  ev.connTesting = '';
  await loadConnections();
}
async function startShippoConnect(btn, mode) {
  if (ev.connBusy || ev.connTesting || ev.connAccess || !canManageConnections()) return;
  if (!btn?.isConnected || !['discover', 'new'].includes(mode)) return;
  const replacementId = btn.dataset?.id;
  const rows = ev.connections || [];
  const replacement = replacementId && rows.find(c => c.id === replacementId && isManagedShippo(c));
  const switchRow = replacement || shippoSwitchSource();
  const panel = btn?.closest('[data-shippo-switch]');
  if (panel?.dataset.shippoSwitch !== shippoSwitchScope(switchRow)) return;
  const body = { mode };
  if (replacementId) {
    if (mode !== 'new' || !replacement || !shippoConnectionWords(replacement).canCreateNew ||
        replacement.detail.confirmationId !== btn.dataset.confirmation || replacement.detail.shippoAccountId !== btn.dataset.account) return;
    Object.assign(body, { id: replacementId, confirmationId: btn.dataset.confirmation, shippoAccountId: btn.dataset.account });
  } else if (mode === 'new' && (switchRow?.detail.oauthMode !== 'new' || switchRow.detail.historyOnly)) return;
  if (rows.some(c => c !== replacement && isManagedShippo(c) && !c.detail.historyOnly && !shippoConnectionWords(c).canAuthorize)) return;
  const generation = ev.connectionGeneration = (ev.connectionGeneration || 0) + 1;
  const scope = JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
  const current = () => generation === (ev.connectionGeneration || 0) && scope === JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/shippo/start`, body);
    if (!current()) return;
    if (d?.discoveryBound !== true || d.mode !== mode) {
      ev.connBusy = false;
      ev.connResult = 'Shippo account discovery is unavailable on this service. Try again after the service is updated.';
      paintConnections();
      return;
    }
    const target = shippoAuthorizationUrl(d, mode);
    if (!target || !d.connection?.id) throw new Error('The Shippo authorization link could not be verified.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'shippo', id: d.connection.id })); } catch { /* the return still carries the id */ }
    window.location.assign(target);
    return;
  } catch (ex) {
    if (!current()) return;
    ev.connBusy = false;
    if (['SHIPPO_STORAGE_PREPARING', 'SHIPPO_STORAGE_NOT_READY'].includes(ex?.data?.code)) {
      await loadConnections();
      if (!current()) return;
      const seconds = Number(ex.data.retryAfter);
      const retry = Number.isFinite(seconds) && seconds > 0 ? ` in ${Math.ceil(seconds)} seconds` : ' shortly';
      const notice = ex.data.code === 'SHIPPO_STORAGE_PREPARING'
        ? `PragOptics is still preparing this connection. Retry secure setup${retry}.`
        : 'Secure connection setup needs attention from PragOptics support. Shippo authorization has not started.';
      ev.connResult = notice;
      paintConnections();
      return;
    }
    paintConnections();
    D.showError('evConnError', errText(ex, 'Could not start the Shippo authorization right now.'));
  }
}
async function refreshShippoConnect(id, quiet = false) {
  if (!id || ev.connTesting) return;
  const row = (ev.connections || []).find(c => c.id === id && isManagedShippo(c));
  if (!row) return;
  const generation = ev.connectionGeneration || 0;
  const scope = JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
  const current = () => generation === (ev.connectionGeneration || 0) && scope === JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
  if (!quiet) D.showError('evConnError', '');
  ev.connTesting = id; paintConnections();
  try {
    if (shippoConnectionWords(row).canCheck) {
      const d = await post(`${ENV_URL}/connections/shippo/refresh`, { id });
      if (!current()) return;
      if (!quiet || d.connection?.lastError) rowNote(id, d.connection?.lastError || d.connection?.message || 'Shippo answered for the account.', !!d.connection?.lastError);
    }
  } catch (ex) { if (!current()) return; if (!quiet) rowNote(id, errText(ex, 'Could not check that Shippo account.'), true); }
  if (!current()) return;
  ev.connTesting = '';
  await loadConnections();
}

async function decideShippoAccount(btn, decision) {
  if (!btn.isConnected || !canManageConnections() || ev.connBusy || ev.connTesting) return;
  const { id, confirmation, account } = btn.dataset;
  const row = (ev.connections || []).find(c => c.id === id && isManagedShippo(c));
  if (!row || row.detail.confirmationId !== confirmation || (row.detail.shippoAccountId || '') !== account) return;
  const words = shippoConnectionWords(row);
  if (!(decision === 'confirm' ? words.canConfirm : decision === 'reject' && words.canReject)) return;
  const generation = ev.connectionGeneration || 0;
  const scope = JSON.stringify([sessionVersion(), ev.teamId, ev.lane]);
  const current = () => generation === (ev.connectionGeneration || 0) && scope === JSON.stringify([sessionVersion(), ev.teamId, ev.lane]);
  ev.connTesting = id;
  rowNote(id, ''); paintConnections();
  try {
    const result = await post(`${ENV_URL}/connections/shippo/refresh`, { id, decision, confirmationId: confirmation, shippoAccountId: account });
    if (!current()) return;
    const next = result?.connection;
    const accepted = decision === 'confirm'
      ? shippoCanBuy(next) && next.detail.confirmedAccountId === account && next.detail.confirmedAccountEmail === row.detail.shippoAccountEmail
      : next?.detail?.oauthStage === 'account_rejected' && (row.status === 'ACTIVE' ? next.detail.historyOnly === true : next.status === 'PENDING');
    if (result?.ok !== true || next?.id !== id || !accepted) throw new Error('The account decision was not confirmed. Check the connection again.');
    rowNote(id, decision === 'confirm' ? 'This Shippo account is confirmed for new labels.' : 'Connect Shippo to choose another account.');
  } catch (error) {
    if (!current()) return;
    rowNote(id, errText(error, 'Could not save this choice. Check the connection again.'), true);
  }
  ev.connTesting = '';
  await loadConnections();
}

/* The Shopify connect door is a short guided flow, not one deterministic form. Shopify's docs leave exactly one way in
 * for an app that runs outside the admin (a standalone app, which PragOptics is): the OAuth authorization code grant,
 * where a person who can sign into that store's admin approves PragOptics on Shopify's own grant screen. No API connects
 * a store without that approval, and none reads the store's email before it is installed. So the only thing the flow has
 * to ask is who that person is: the customer (approve now, one click) or their supplier (a link to send). Both paths end
 * at Shopify approval. The backend opens a pending row using a business name and returns the approval link. */
function checkShopifySupplierMode() {
  if (ev.shopifyModeRequest) return;
  ev.shopifyMode = 'checking';
  // The API base is fixed for this Environment view. A fresh view probes again.
  const request = readShopifySupplierMode(PRAG_API_BASE).then((mode) => {
    if (ev.shopifyModeRequest !== request) return;
    ev.shopifyMode = mode;
    if (mode === 'unavailable') ev.shopifyModeRequest = null;
    paintConnections();
  });
  ev.shopifyModeRequest = request;
  paintConnections();
}

function shopifyDoorHtml(e, pickWait) {
  if (ev.shopifyMode === 'unavailable') return `
    <p class="acct-card-note ev-dom-door" role="status">Could not check Shopify setup on this lane.</p>
    ${stateLead('conn-shopify-mode-retry', 'refresh', 'Try Shopify setup again', { waiting: pickWait })}`;
  if (!['legacy', 'current'].includes(ev.shopifyMode)) {
    return '<p class="acct-card-note ev-dom-door" role="status">Checking Shopify setup…</p>';
  }
  if (ev.shopifyMode === 'current' && ev.shopifyStep === 'discovery') {
    return shopifyDiscoveryHtml(ev.supplierSearch, {
      e, stateLead, waiting: pickWait,
      copy: (text) => leadBtn('domain-copy', 'copy', 'Copy dealership question', `data-text="${e(text)}"`)
    });
  }
  if (ev.shopifyStep === 'who') {
    const busy = ev.connBusy && !ev.connRow;
    return `
        <p class="acct-card-note ev-dom-door">Connecting <b>${e(ev.shopifyLabel || 'this store')}</b>. Who can approve PragOptics on it?</p>
        <div class="ev-choice-row">
          <button type="button" class="ev-choice" data-env-action="conn-shopify-self" ${busy ? 'disabled' : ''}>
            <b>I manage this store</b>
            <span>Open the approval link, sign in to Shopify, and approve PragOptics for your store.</span>
          </button>
          <button type="button" class="ev-choice" data-env-action="conn-shopify-supplier" ${busy ? 'disabled' : ''}>
            <b>My supplier manages it</b>
            <span>Get a secure link to send them. They approve on their own store, and this connects the moment they do.</span>
          </button>
        </div>
        ${busy ? `<p class="acct-card-note ev-note" aria-live="polite">${ev.connAct === 'conn-shopify-supplier' ? 'Creating the supplier link…' : 'Opening with Shopify…'}</p>` : '<button type="button" class="ev-back" data-env-action="conn-shopify-back">Back</button>'}`;
  }
  if (ev.shopifyMode === 'legacy') return `
        <div class="ev-key-row">
          <input class="acct-input" id="evShopifyLabel" type="text" inputmode="url" autocomplete="off" placeholder="store-name.myshopify.com" aria-label="Shopify store address" value="${e(ev.shopifyLabel || '')}">
          ${stateLead('conn-shopify-continue', 'external', 'Continue', { waiting: pickWait }, '', 'btn-primary')}
        </div>
        <p class="acct-card-note ev-dom-door">Connecting by store address is available on this lane. Supplier search will be available after the lane is updated.</p>`;
  return `
        <div class="ev-key-row">
          <input class="acct-input" id="evShopifyLabel" type="text" maxlength="60" autocomplete="organization" placeholder="Business name" aria-label="Your business or supplier name" value="${e(ev.shopifyLabel || '')}">
          ${stateLead('conn-shopify-continue', 'external', 'Continue', { out: false, waiting: pickWait }, '', 'btn-primary')}
        </div>
        <p class="acct-card-note ev-dom-door">Use your business name for your own store or your supplier’s name if they manage the store. The person who manages the store signs in through Shopify to approve.</p>
        ${stateLead('conn-shopify-discovery', 'search', 'Find a supplier by brand or product', { waiting: pickWait })}`;
}

async function searchSuppliers() {
  const state = ev.supplierSearch;
  if (state.busy || !canManageConnections() || ev.connBusy || ev.connConfirming) return;
  state.query = String(document.getElementById('evSupplierQuery')?.value || '').trim().slice(0, 120);
  if (!state.query) { state.error = 'Enter a brand or product to find.'; paintConnections(); return; }
  state.busy = 'search'; state.error = ''; state.matches = null; paintConnections();
  try {
    const result = await post(`${SHOPIFY_URL}/discover`, { query: state.query });
    state.matches = supplierMatches(result.matches);
  } catch (ex) {
    state.error = ex?.status === 404 || ex?.status === 405
      ? 'Supplier discovery is unavailable on this platform lane. If you know the business, you can still create an approval link by name.'
      : errText(ex, 'Could not look up Shopify sellers right now.');
  } finally {
    state.busy = '';
    if (state === ev.supplierSearch) paintConnections();
  }
}

function reviewSupplierInquiry() {
  const state = ev.supplierSearch;
  if (state.busy || !state.selected || ev.connBusy || ev.connConfirming || !canManageConnections()) return;
  if (state.attempt && !['absent', 'refused'].includes(state.attempt.disposition)) return;
  state.recipientDraft = document.getElementById('evSupplierInquiryEmail')?.value ?? '';
  const recipient = supplierEmail(state.recipientDraft);
  if (!supplierName(state.selected.name)) { state.error = 'Choose a Shopify seller with a valid business name.'; paintConnections(); return; }
  if (!recipient) { state.error = 'Enter the business email address you confirmed for this inquiry.'; paintConnections(); return; }
  const sameMissingRequest = state.attempt?.disposition === 'absent' && state.attempt.recipient === recipient;
  state.attempt = { recipient, requestId: sameMissingRequest ? state.attempt.requestId : crypto.randomUUID(), disposition: 'review' };
  state.error = ''; state.note = ''; paintConnections();
  document.querySelector('[data-env-action="conn-shopify-send-inquiry"]')?.focus();
}

async function submitSupplierInquiry(checkOnly) {
  const state = ev.supplierSearch;
  const attempt = state.attempt;
  if (state.busy || ev.connBusy || ev.connConfirming || !canManageConnections() || !attempt || !state.selected) return;
  if (checkOnly ? !['unknown', 'pending'].includes(attempt.disposition) : attempt.disposition !== 'review') return;
  state.busy = checkOnly ? 'check-inquiry' : 'send-inquiry'; state.error = ''; state.note = '';
  paintConnections();
  try {
    const result = await post(`${SHOPIFY_URL}/inquiry`, {
      supplierName: state.selected.name, sendTo: attempt.recipient, requestId: attempt.requestId,
      ...(checkOnly ? { checkOnly: true } : {})
    });
    const { disposition, note, error } = supplierInquiryResponse(result, attempt.recipient, checkOnly);
    attempt.disposition = disposition; state.note = note; state.error = error;
  } catch (ex) {
    const { disposition, error } = supplierInquiryFailure(ex, checkOnly);
    attempt.disposition = disposition; state.error = error;
  } finally {
    state.busy = '';
    if (state === ev.supplierSearch) paintConnections();
  }
}

async function createSupplierApproval() {
  const state = ev.supplierSearch;
  if (state.busy || !state.selected || !state.approval || ev.connBusy || ev.connConfirming || !canManageConnections()) return;
  // the address in the box (the published one, found for the person; theirs to change or clear): one press makes the link
  // and has PragOptics email it
  const typed = String(document.getElementById('evSupplierApprovalEmail')?.value ?? '').trim();
  const sendTo = supplierEmail(typed);
  state.approvalDraft = typed;
  if (typed && !sendTo) { state.error = 'Enter one email address for the supplier, or clear the box to only create the link.'; paintConnections(); return; }
  state.busy = 'create-approval'; state.error = ''; paintConnections();
  try {
    const reply = await post(`${SHOPIFY_URL}/start`, { label: state.selected.name, managedBy: 'supplier', ...(sendTo ? { sendTo } : {}) });
    if (state !== ev.supplierSearch) return;
    if (!reply.url) throw new Error('Shopify approval link was not returned.');
    ev.shopifyLink = reply.url;
    ev.shopifyLinkId = String(reply.connection?.id || '');
    ev.shopifyContact = { id: ev.shopifyLinkId, state: sendTo ? 'sent' : 'none', email: sendTo, source: '' };
    ev.connResult = supplierInviteResult(reply, sendTo);
    ev.supplierSearch = newSupplierSearch();
    ev.shopifyStep = '';
    await loadConnections();
  } catch (ex) {
    const waiting = waitingSupplier(ex);
    if (waiting) { ev.supplierSearch = newSupplierSearch(); ev.shopifyStep = ''; void shopifyShowLink(waiting.id, `A connection named ${waiting.label} is already waiting for approval.`); return; }
    state.error = errText(ex, 'Could not create an approval link right now. Try again in a moment.');
  } finally {
    state.busy = '';
    if (state === ev.supplierSearch) paintConnections();
  }
}

function supplierDiscoveryAction(action, button) {
  const state = ev.supplierSearch;
  if (!canManageConnections() || ev.connPick !== 'm:shopify') return false;
  if (action === 'conn-shopify-mode-retry') { checkShopifySupplierMode(); return true; }
  if (ev.shopifyMode !== 'current') return false;
  if (action === 'conn-shopify-discovery') {
    if (!ev.connBusy && !ev.connConfirming) {
      ev.shopifyStep = 'discovery'; paintConnections();
      document.getElementById('evSupplierQuery')?.focus();
    }
    return true;
  }
  if (ev.shopifyStep !== 'discovery' || !action.startsWith('conn-shopify-')) return false;
  if (state.busy || ev.connBusy || ev.connConfirming) return false;
  switch (action) {
    case 'conn-shopify-search': searchSuppliers(); return true;
    case 'conn-shopify-review-inquiry': reviewSupplierInquiry(); return true;
    case 'conn-shopify-send-inquiry': submitSupplierInquiry(false); return true;
    case 'conn-shopify-check-inquiry': submitSupplierInquiry(true); return true;
    case 'conn-shopify-create-approval': createSupplierApproval(); return true;
    case 'conn-shopify-select-supplier': {
      const index = Number(button.dataset.match);
      if (Number.isInteger(index) && state.matches?.[index]) {
        state.selected = state.matches[index]; state.recipientDraft = null; state.error = ''; state.note = ''; paintConnections();
        document.getElementById('evSupplierInquiryEmail')?.focus();
      }
      return true;
    }
    case 'conn-shopify-edit-inquiry':
      if (state.attempt?.disposition === 'review') {
        state.attempt = null; state.error = ''; state.note = ''; paintConnections();
        document.getElementById('evSupplierInquiryEmail')?.focus();
      }
      return true;
    case 'conn-shopify-agreed':
      if (state.selected) { state.approval = true; paintConnections(); }
      return true;
    case 'conn-shopify-discovery-back':
      if (state.selected) {
        state.selected = null; state.attempt = null; state.approval = false; state.error = ''; state.note = '';
      } else ev.shopifyStep = '';
      paintConnections();
      document.getElementById(ev.shopifyStep ? 'evSupplierQuery' : 'evShopifyLabel')?.focus();
      return true;
    default: return false;
  }
}

/** Take a business name and ask who will approve. The first step makes no request. */
function shopifyContinue() {
  D.showError('evConnError', '');
  const fields = shopifyStartFields(ev.shopifyMode, document.getElementById('evShopifyLabel')?.value);
  if (!fields) {
    D.showError('evConnError', ev.shopifyMode === 'legacy' ? 'Enter the Shopify store address.' : 'Enter your business or supplier name (up to 60 characters).');
    return;
  }
  ev.shopifyLabel = fields.label || fields.shop; ev.shopifyStep = 'who'; paintConnections();
  document.querySelector('[data-env-action="conn-shopify-self"]')?.focus();
}
/** Back to the store step. */
function shopifyBack() { ev.shopifyStep = ''; D.showError('evConnError', ''); paintConnections(); }

/** The customer manages the store. Open the approval link so the customer can authenticate and approve in Shopify. */
async function shopifyConnectSelf() {
  if (ev.connBusy) return;
  const mode = ev.shopifyMode;
  const fields = shopifyStartFields(mode, ev.shopifyLabel);
  if (!fields) return;
  ev.connRow = ''; ev.connAct = 'conn-shopify-self'; ev.connBusy = true; ev.connResult = ''; D.showError('evConnError', ''); paintConnections();
  try {
    const d = await post(`${SHOPIFY_URL}/start`, { ...fields, managedBy: 'self' });
    const go = shopifyOnboardingUrl(mode, d);
    if (!go) throw new Error('Shopify did not answer with an authorization link.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'shopify', id: String(d.connection?.id || '') })); } catch { /* the return still carries the id */ }
    window.location.assign(go);
    return;
  } catch (ex) {
    ev.connBusy = false; paintConnections();
    const waiting = waitingSupplier(ex);
    if (waiting) { ev.shopifyLabel = ''; ev.shopifyStep = ''; return void shopifyShowLink(waiting.id, `A connection to your own store named ${waiting.label} is already waiting for your approval. Open its link to approve it.`); }
    D.showError('evConnError', errText(ex, 'Could not open the Shopify approval right now.'));
  }
}
/** Path 2 - the supplier manages the store: open a pending row and hand back the secure link to send them. They open it,
 *  see what PragOptics asks for, and approve; this row flips to connected on its own (loadConnections reads it fresh). */
async function shopifyConnectSupplier() {
  if (ev.connBusy) return;
  const fields = shopifyStartFields(ev.shopifyMode, ev.shopifyLabel);
  if (!fields) return;
  ev.connRow = ''; ev.connAct = 'conn-shopify-supplier'; ev.connBusy = true; ev.connResult = ''; D.showError('evConnError', ''); paintConnections();
  try {
    const d = await post(`${SHOPIFY_URL}/start`, { ...fields, managedBy: 'supplier' });
    ev.shopifyLink = d.url; ev.shopifyLinkId = String(d.connection?.id || '');
    ev.shopifyLabel = ''; ev.shopifyStep = ''; ev.connBusy = false;
    ev.connResult = 'Supplier approval link created and ready to share. The supplier still needs to approve in Shopify.';
    await loadConnections();
    showSupplierLink();
    void findSupplierContact(ev.shopifyLinkId, fields.label);
  } catch (ex) {
    ev.connBusy = false; paintConnections();
    const waiting = waitingSupplier(ex);
    if (waiting) { ev.shopifyLabel = ''; ev.shopifyStep = ''; return void shopifyShowLink(waiting.id, `A connection named ${waiting.label} is already waiting for approval.`); }
    D.showError('evConnError', errText(ex, 'Could not create the supplier link right now.'));
  }
}
/** A link just made or asked for stands under its row, and with other connections above it that is out of sight: it is brought into view. */
function showSupplierLink() { showSaid(document.querySelector('#evConnections .ev-link-box')); }
/**
 * The person is back on this page while a supplier's link stands open on it (2026-12-30, seen on live: the store had approved in another tab and
 * this page went on saying "waiting for the supplier"). The list is read once for each return, never on a timer, and not while something is typed.
 */
async function supplierMayHaveApproved() {
  const id = ev.shopifyLinkId, card = document.getElementById('evConnections');
  if (document.hidden || !id || !card || ev.connBusy || ev.connTesting || !(ev.connections || []).some(c => c.id === id && c.status === 'PENDING')) return;
  if ([...card.querySelectorAll('input,textarea')].some(i => i.value !== i.defaultValue)) return;
  await loadConnections();
  const row = (ev.connections || []).find(c => c.id === id);
  if (row?.status === 'ACTIVE') { rowNote(id, `${row.detail?.name || row.label} approved. The store is connected.`); paintConnections(); }
}
/** The supplier's published address, looked up for the person when a supplier link is shown (2026-12-21, Cameron: "WE NEED TO BE
 *  GETTING THE FUCKING CONTACT INFORMATION FOR THE USER, IF ITS NOT THEIR STORE"): one search of Shopify's public catalog for
 *  the row's name, once per row. The box is filled only with an address that business publishes itself, with where it was
 *  found; what the person typed meanwhile stays. A search that could not run says nothing. */
async function findSupplierContact(id, name) {
  if (!id || !name || ev.shopifyContact?.id === id) return;
  const mine = ev.shopifyContact = { id, state: 'looking', email: '', source: '' };
  paintConnections();
  try {
    const found = supplierContactFor(name, supplierMatches((await post(`${SHOPIFY_URL}/discover`, { query: name })).matches));
    Object.assign(mine, found ? { state: 'found', ...found } : { state: 'none' });
  } catch { mine.state = 'off'; }
  if (ev.shopifyContact !== mine) return;
  const box = document.getElementById(`evShopInvite-${id}`);
  if (box?.value) mine.typed = box.value;
  paintConnections();
}
/** A waiting supplier row's "Supplier link" (2026-12-21): its current link, read again and left as it is. A backend from
 *  before that day answers with a fresh link instead, and the result line says which of the two happened. */
async function shopifyShowLink(id, lead = '') {
  if (ev.connBusy || !id) return;
  D.showError('evConnError', '');
  ev.connRow = id; ev.connAct = 'conn-shopify-show'; ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${SHOPIFY_URL}/start`, { id, show: true });
    ev.shopifyLink = d.url; ev.shopifyLinkId = String(d.connection?.id || id || '');
    ev.connResult = (lead ? lead + ' ' : '') + supplierLinkResult(d);
    ev.connBusy = false; ev.connRow = ''; ev.connAct = '';
    await loadConnections();
    showSupplierLink();
    const shown = (ev.connections || []).find(c => c.id === ev.shopifyLinkId);
    if (shown && shown.status !== 'ACTIVE' && shopifyManagedBy(shown) !== 'self') void findSupplierContact(shown.id, shown.label);
  } catch (ex) {
    ev.connBusy = false; ev.connRow = ''; ev.connAct = ''; paintConnections();
    D.showError('evConnError', supplierLinkEnded(ex) ? 'This link has ended. Press New link to make another for your supplier.' : errText(ex, 'Could not read the link right now.'));
  }
}
/** A pending supplier row's "New link": mint a fresh link for that store; the old one stops working. */
async function shopifyRelink(id, shop) {
  if (ev.connBusy || !id) return;
  D.showError('evConnError', '');
  ev.connBusy = true; paintConnections();
  try {
    const d = await post(`${SHOPIFY_URL}/start`, { id, ...(shop ? { shop } : {}) });
    ev.shopifyLink = d.url; ev.shopifyLinkId = String(d.connection?.id || id || '');
    ev.connResult = 'Fresh approval link created. Send this link to the supplier. The old link no longer works.'; ev.connBusy = false;
    await loadConnections();
  } catch (ex) {
    ev.connBusy = false; paintConnections();
    D.showError('evConnError', errText(ex, 'Could not create a fresh link right now.'));
  }
}
async function confirmTestSupplierOrder(button) {
  if (ev.connBusy || !canManageConnections() || document.getElementById('evConfirmShopifyOrder')?.hidden === false) return;
  const id = button.dataset.id;
  const supplier = ev.connections?.find(row => row.id === id && isManagedShopify(row) && row.status === 'ACTIVE');
  if (!supplier) return;
  const lane = ev.lane, pickedTeam = ev.teamId;
  const stillHere = () => ev.lane === lane && ev.teamId === pickedTeam && canManageConnections() &&
    ev.connections?.some(row => row.id === id && isManagedShopify(row) && row.status === 'ACTIVE');
  let choices, catalogError = null;
  ev.connBusy = true; ev.connRow = id; paintConnections();
  try {
    const catalog = await D.apiFetch(url(ENV_URL + '/data/supplier_products', { values: 1, limit: 100 }));
    if (!stillHere()) return;
    choices = supplierOrderChoices(catalog, id, supplier.detail?.currency || '');
    if (!choices.length) throw new Error('No priced variants were returned for this supplier. Sync products before reviewing an order.');
  } catch (error) { catalogError = error; }
  finally { ev.connBusy = false; ev.connRow = ''; paintConnections(); }
  if (!stillHere()) return;
  if (catalogError) { D.showError('evConnError', errText(catalogError, 'Could not read the supplier catalog. No order was placed.')); return; }
  const billing = (D.cachedPing?.() || {}).billingProfile || {};
  const address = { name: billing.customerName || billing.name || '', street1: billing.addressLine1 || '', street2: billing.addressLine2 || '',
    city: billing.city || '', state: billing.state || '', zip: billing.postalCode || '', country: billing.country || '', phone: billing.phone || '' };
  openSupplierOrderReview({ supplier, choices, address, valid: stillHere, escape: D.escapeHtml, paysAtCheckout: ev.supplierCheckout,
    onPlace: reviewed => placeReviewedSupplierOrder(id, reviewed),
    onError: message => D.showError('evConnError', message),
    onClose: () => { if (button.isConnected) button.focus(); } });
}

async function placeReviewedSupplierOrder(id, draft) {
  if (ev.connBusy || !id || !draft?.lines?.length || !canManageConnections()) return;
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connRow = id; ev.connResult = ''; paintConnections();
  let prepared = null;
  try {
    const result = await post(SHOPIFY_URL + '/order', { id, lines: draft.lines, ...(draft.shipTo ? { shipTo: draft.shipTo } : {}) });
    if (result?.order?.draftId) prepared = result; else ev.connResult = supplierOrderResult(result);
    await loadConnections();
  } catch (error) {
    D.showError('evConnError', errText(error, 'The supplier order was not confirmed. Look at your orders and ask the supplier before you send it again.'));
  } finally { ev.connBusy = false; ev.connRow = ''; paintConnections(); }
  if (prepared) supplierOrderPrepared(prepared.order, prepared.note);
}

/** Email the supplier the invite link from this environment's own mailer. Re-mints so the link sent is fresh;
 *  a missing mailer never loses the link (the backend still returns it to copy). */
async function shopifyEmailInvite(id, shopFromRow) {
  if (ev.connBusy || !id) return;
  const shop = String(shopFromRow || '').trim();
  const input = document.getElementById(`evShopInvite-${id}`);
  const sendTo = supplierEmail(input?.value);
  if (!sendTo) { D.showError('evConnError', "Enter the supplier administrator's designated email address, or copy the link."); return; }
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connRow = id; ev.connAct = 'conn-shopify-email'; paintConnections();
  try {
    const d = await post(`${SHOPIFY_URL}/start`, { id, ...(shop ? { shop } : {}), sendTo });
    ev.shopifyLink = d.url; ev.shopifyLinkId = String(d.connection?.id || id || '');
    ev.connResult = supplierInviteResult(d, sendTo);
    ev.shopifyContact = { id: ev.shopifyLinkId, state: 'sent', email: sendTo, source: '' };
    ev.connBusy = false; ev.connRow = '';
    await loadConnections();
  } catch (ex) {
    ev.connBusy = false; ev.connRow = ''; paintConnections();
    D.showError('evConnError', errText(ex, 'Could not email the link right now.'));
  }
}
async function refreshShopifyConnect(id, quiet = false) {
  if (!id || ev.connTesting) return;
  if (!quiet) D.showError('evConnError', '');
  ev.connTesting = id; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/shopify/refresh`, { id });
    rowNote(id, d.connection?.message || 'Shopify answered for the store.');
  } catch (ex) { if (!quiet) rowNote(id, errText(ex, 'Could not check that connection.'), true); }
  ev.connTesting = '';
  await loadConnections();
}
async function syncShopifyProducts(id) {
  if (!id || ev.connSyncing) return;
  D.showError('evConnError', '');
  ev.connSyncing = id; ev.connResult = ''; rowNote(id, ''); paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/shopify/sync`, { id });
    rowNote(id, d.note || `${d.total} products copied.`);
  } catch (ex) { rowNote(id, errText(ex, 'Could not copy the products right now.'), true); }
  ev.connSyncing = '';
  await loadConnections();
}

async function startTwilioConnect() {
  if (ev.connBusy) return;
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/twilio/start`, {});
    if (!d?.url) throw new Error('Twilio did not answer with an authorization link.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'twilio', id: String(d.connection?.id || '') })); } catch { /* the return still carries the id */ }
    window.location.assign(d.url);
    return;
  } catch (ex) {
    ev.connBusy = false; paintConnections();
    D.showError('evConnError', errText(ex, 'Could not start the Twilio authorization right now.'));
  }
}
async function refreshTwilioConnect(id, quiet = false) {
  if (!id || ev.connTesting) return;
  if (!quiet) D.showError('evConnError', '');
  ev.connTesting = id; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/twilio/refresh`, { id });
    rowNote(id, d.connection?.message || 'Twilio answered for the account.');
  } catch (ex) { if (!quiet) rowNote(id, errText(ex, 'Could not check that Twilio account.'), true); }
  ev.connTesting = '';
  await loadConnections();
}

/**
 * Microsoft 365 (2026-09-23): mode "connect" answers Microsoft's sign-in page, mode "approve" Microsoft's admin approval
 * page for the subscriber's own organization. Either is used at once in this tab, never shown; Microsoft sends the person
 * back to /#account?connect=microsoft&id=<row>&outcome=... (runtime/bootstrap.js keeps it through the sign-in). A
 * finished sign-in comes back as outcome=confirm&ticket=..., which confirmMicrosoftConnect finishes.
 * The platform's refusals come back as the platform's words here, never a setting's name or Microsoft's text.
 */
/* THE GOOGLE WALK (2026-11-10): Sign in at Google, come back, pick the project that pays. The platform keeps the grant in the
 * environment's vault; the row shows who signed in and which project pays. A row signed in but without a project is not yet
 * answering, and the picker opens by itself on the return. */
async function startGoogleConnect() {
  if (ev.connBusy) return;
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/google/start`, {});
    if (!d?.url) throw new Error('The platform did not answer with a Google page to open.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'google', id: String(d.connection?.id || '') })); } catch { /* the return still carries the id */ }
    window.location.assign(d.url);
    return;
  } catch (ex) {
    ev.connBusy = false;
    const code = String(ex?.data?.code || '');
    if (code === 'ALREADY_CONNECTED') { ev.connPick = ''; ev.connResult = 'A Google account is already connected here.'; await loadConnections(); return; }
    paintConnections();
    D.showError('evConnError', code === 'GOOGLE_CONNECT_NOT_CONFIGURED' || ex?.status === 404 ? 'Google sign-in is not switched on for this lane yet.' : errText(ex, 'Could not open the Google page right now.'));
  }
}
async function googleReturn(id, outcome) {
  const c = (ev.connections || []).find(x => x.id === id);
  const rowSays = String(c?.lastError || '').trim();
  const said = { declined: rowSays || 'You declined at Google. Nothing was connected.', failed: rowSays || 'The sign-in at Google did not finish, and nothing was connected. Press Sign in at Google to try again.' }[outcome];
  ev.connResult = said || 'Back from Google. Signed in; now pick the project that pays.';
  paintConnections();
  if (said) return;
  await loadConnections();
  await pickGoogleProject(id);
}
/** The paying project: the person's active Google Cloud projects from the platform, one picked, proven and named on the row. */
async function pickGoogleProject(id) {
  if (!id || ev.connPicking) return;
  D.showError('evConnError', '');
  ev.connPicking = id; paintConnections();
  let projects = [], note = '';
  try { const d = await post(`${ENV_URL}/connections/google/projects`, { id }); projects = Array.isArray(d.projects) ? d.projects : []; note = d.note || ''; }
  catch (ex) { ev.connPicking = ''; paintConnections(); D.showError('evConnError', errText(ex, 'Could not read your Google Cloud projects.')); return; }
  ev.connPicking = ''; paintConnections();
  const e = D.escapeHtml;
  const current = (ev.connections || []).find(x => x.id === id)?.detail?.projectId || '';
  const m = openModal('evGoogleProject', `
    <div class="acct-modal"><div class="acct-modal-card la-topup">
      <h3>Which Google Cloud project pays?</h3>
      <p class="acct-card-note">${e(note || 'Pick the project that pays for the answers.')}</p>
      <p class="acct-error" id="evGoogleProjectErr" hidden></p>
      ${projects.length ? `
      <label class="acct-label" for="evGoogleProjectSel">Project</label>
      <select class="acct-input acct-select" id="evGoogleProjectSel">${projects.map(p => `<option value="${e(p.projectId)}" ${p.projectId === current ? 'selected' : ''}>${e(p.name)} (${e(p.projectId)})</option>`).join('')}</select>` : ''}
      <div class="ev-dom-actions act-row">
        <button class="btn btn-sm" type="button" data-close>${projects.length ? 'Not now' : 'Close'}</button>
        ${projects.length ? '<button class="btn btn-sm btn-primary" type="button" data-pick="go">Use this project</button>' : ''}
      </div>
    </div></div>`, { onClick: async (evt) => {
      if (evt.target.closest('[data-close]')) return void m.close();
      const b = evt.target.closest('[data-pick]'); if (!b) return;
      const err = (t) => { const el = m.host.querySelector('#evGoogleProjectErr'); if (el) { el.textContent = t || ''; el.hidden = !t; } };
      const projectId = m.host.querySelector('#evGoogleProjectSel')?.value || '';
      if (!projectId) return err('Pick a project.');
      b.disabled = true; err('');
      try {
        const d = await post(`${ENV_URL}/connections/google/project`, { id, projectId });
        m.close();
        ev.connPick = ''; ev.connResult = d.note || 'Connected.';
        await loadConnections();
      } catch (ex) { b.disabled = false; err(errText(ex, 'Google did not accept that project.')); }
    } });
}
/* THE GITHUB APP'S DOOR (2026-11-10): GitHub's install page opened from the platform; back here the row is read again. */
async function startGithubApp() {
  if (ev.connBusy) return;
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/github-app/start`, {});
    if (!d?.url) throw new Error('The platform did not answer with a GitHub page to open.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'github', id: String(d.connection?.id || '') })); } catch { /* the return still carries the id */ }
    window.location.assign(d.url);
    return;
  } catch (ex) {
    ev.connBusy = false;
    paintConnections();
    D.showError('evConnError', String(ex?.data?.code || '') === 'GITHUB_APP_NOT_CONFIGURED' || ex?.status === 404 ? 'The PragOptics GitHub app is not switched on for this lane yet.' : errText(ex, 'Could not open GitHub right now.'));
  }
}
async function githubAppReturn(id, outcome) {
  const c = (ev.connections || []).find(x => x.id === id);
  const rowSays = String(c?.lastError || '').trim();
  const said = { declined: rowSays || 'You did not finish at GitHub. Nothing was connected.', failed: rowSays || 'GitHub did not confirm the installation, and nothing was connected. Press Install on GitHub to try again.' }[outcome];
  ev.connResult = said || 'Back from GitHub: the PragOptics app is installed. Archives and imports can use its repositories now.';
  paintConnections();
  if (said) return;
  await refreshGithubApp(id, true);
}
async function refreshGithubApp(id, quiet = false) {
  if (!id || ev.connTesting) return;
  if (!quiet) D.showError('evConnError', '');
  ev.connTesting = id; paintConnections();
  try { const d = await post(`${ENV_URL}/connections/github-app/refresh`, { id }); rowNote(id, d.message || 'GitHub answered for the installation.'); }
  catch (ex) { if (!quiet) rowNote(id, errText(ex, 'Could not check that installation.'), true); }
  ev.connTesting = '';
  await loadConnections();
}
async function refreshGoogleConnect(id, quiet = false) {
  if (!id || ev.connTesting) return;
  if (!quiet) D.showError('evConnError', '');
  ev.connTesting = id; paintConnections();
  try { const d = await post(`${ENV_URL}/connections/google/refresh`, { id }); rowNote(id, d.message || 'Google answered for the account.'); }
  catch (ex) { if (!quiet) rowNote(id, errText(ex, 'Could not check that Google account.'), true); }
  ev.connTesting = '';
  await loadConnections();
}
async function startMicrosoftConnect(mode = 'connect', { writeAccess = false } = {}) {
  if (ev.connBusy || ev.connConfirming) return;
  const generation = ev.connectionGeneration = (ev.connectionGeneration || 0) + 1;
  const scope = JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
  const current = () => generation === (ev.connectionGeneration || 0) && scope === JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
  D.showError('evConnError', '');
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/microsoft/start`, { mode: mode === 'approve' ? 'approve' : 'connect', ...(writeAccess ? { writeAccess: true } : {}) });
    if (!current()) return;
    if (!d?.url) throw new Error('The platform did not answer with a Microsoft page to open.');
    try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'microsoft', id: String(d.connection?.id || '') })); } catch { /* the return still carries the id */ }
    window.location.assign(d.url);
    return;
  } catch (ex) {
    if (!current()) return;
    ev.connBusy = false;
    const code = String(ex?.data?.code || '');
    // connected meanwhile (another tab, another admin): the row says so
    if (code === 'ALREADY_CONNECTED') { ev.connPick = ''; ev.connResult = 'Microsoft 365 is already connected here.'; await loadConnections(); return; }
    paintConnections();
    D.showError('evConnError', code === 'LIVE_LANE_ONLY' ? 'Microsoft 365 connects on the live lane only. Switch to Live to connect it.'
      : code === 'MS_CONNECT_NOT_CONFIGURED' || ex?.status === 404 ? 'Microsoft 365 is not switched on for this lane yet.'
      : errText(ex, 'Could not open the Microsoft page right now.'));
  }
}
/**
 * Check status. A connected (or disconnected) row asks Microsoft again with the stored grant: POST
 * connections/microsoft/refresh answers { connection, message }. A row not yet signed in holds no grant to ask with; its
 * state is the platform's own record (an administrator's approval lands on it), so the list is read again instead. A row
 * signed in but not finished (awaitingConfirm) asks the platform too: it never uses that sign-in, and drops it once its
 * ten minutes have passed, so the row's line then says to press Connect again instead of waiting forever. A row waiting
 * on an approval (msNeedsApproval) asks the platform as well. Waiting for PragOptics' approval (msApproving), it asks the
 * operator's desk again (an open item counts up, a closed one reopens and the operator is emailed), or turns the row to
 * the subscriber's own administrator when the tenant is no longer one PragOptics administers. Blocked because the sign-in
 * came from another organization while PragOptics' approval of the subscriber's tenant is on record (needsApproval,
 * platformApproving false), it forgets that approval, which may have been removed at Microsoft, and asks the desk again
 * (functions/microsoftConnect.js). For any other approval the platform answers the row as it stands. Reading the list
 * again only would never ask anyone, and that row would be a dead end.
 */
async function refreshMicrosoftConnect(id, quiet = false) {
  if (!id || ev.connTesting || ev.connConfirming === id) return;
  if (!quiet) D.showError('evConnError', '');
  const was = (ev.connections || []).find(c => c.id === id);
  ev.connTesting = id; paintConnections();
  if (was && msWaiting(was) && !msAwaiting(was) && !msNeedsApproval(was)) {
    await loadConnections();
    ev.connTesting = '';
    const now = (ev.connections || []).find(c => c.id === id);
    // a row that turned to PragOptics approving since the list on screen was read says so; its next Check status asks the desk
    if (!quiet && now) rowNote(id, now.status === 'ACTIVE' ? 'Connected.' : msApproving(now) ? 'Checked again: PragOptics has not approved it yet. The owner gets an email when it is done.'
      : msNeedsApproval(now) ? "Checked again: still waiting for your Microsoft administrator's approval." : msApproved(now) ? 'Checked again: approved. Press Connect to sign in and finish.' : 'Checked again: not signed in at Microsoft yet.');
    paintConnections();
    return;
  }
  try {
    const d = await post(`${ENV_URL}/connections/microsoft/refresh`, { id });
    rowNote(id, d.message || d.connection?.message || 'Microsoft answered for the account.', d.connection?.status === 'REJECTED');
  } catch (ex) {
    // as at start: a lane without the settings (or without the route) is said in the platform's words, never a setting's
    // name; a 404 that names the row (NOT_FOUND) is the row gone, and says so
    const code = String(ex?.data?.code || '');
    if (!quiet) rowNote(id, code === 'MS_CONNECT_NOT_CONFIGURED' || (ex?.status === 404 && code !== 'NOT_FOUND') ? 'Microsoft 365 is not switched on for this lane yet.'
      : errText(ex, 'Could not check that Microsoft 365 connection.'), true);
  }
  ev.connTesting = '';
  await loadConnections();
}

/**
 * The sign-in's finish (2026-09-23 review). Microsoft's page is not tied to the browser or the session that pressed
 * Connect, so the platform keeps a finished sign-in aside and sends this page a one-use ticket
 * (#account?connect=microsoft&id=<row>&outcome=confirm&ticket=<t>). This session, the one that pressed Connect, posts it
 * once: POST connections/microsoft/confirm { id, ticket } answers { connection, message } (already: true when this
 * person had finished it before). Refusals come in the platform's words: 400 CONFIRM_INVALID, 403 CONFIRM_NOT_YOURS,
 * 409 CONFIRM_EXPIRED, 404 NOT_FOUND. The row is always on the live lane, so the post names the live lane whichever lane
 * this page shows, and it is never skipped because the row is missing from the list on screen. The ticket is not kept:
 * the caller already took it out of sessionStorage, and it is put back only when the session itself was refused (then
 * the platform never looked at it, and signing in again finishes it).
 */
async function confirmMicrosoftConnect(id, ticket) {
  if (!id || ev.connConfirming) return;
  D.showError('evConnError', '');
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(String(ticket || ''))) {
    ev.connResult = '';
    await loadConnections();
    D.showError('evConnError', 'This Microsoft sign-in cannot be finished from this link. Press Connect to start again.');
    return;
  }
  const waiting = 'Back from Microsoft. Finishing the connection…';
  ev.connConfirming = id; ev.connResult = waiting; paintConnections();
  let said = '', problem = '';
  try {
    const u = new URL(url(`${ENV_URL}/connections/microsoft/confirm`)); u.searchParams.delete('lane');
    const d = await D.apiFetch(u.toString(), { method: 'POST', body: body({ lane: 'live', id, ticket }) });
    said = d?.message || d?.connection?.message || 'Microsoft 365 is connected.';
  } catch (ex) {
    const code = String(ex?.data?.code || '');
    if (ex?.sessionInvalidated) {
      // refused at the session, before the ticket was read: kept for the sign-in that follows, inside its ten minutes
      try { sessionStorage.setItem('pragoptics_connect_return', JSON.stringify({ provider: 'microsoft', id, outcome: 'confirm', ticket })); sessionStorage.setItem('pragoptics_return_to', 'environment'); } catch { /* Connect again */ }
      providerReturnSeen = false;
    } else {
      problem = code === 'NOT_FOUND' ? 'This Microsoft sign-in is not waiting in the team open here, so nothing was connected. Open the team where Connect was pressed and press Connect again.'
        : ex?.status === 404 ? 'Microsoft 365 is not switched on for this lane yet.'
          : errText(ex, 'Could not finish the Microsoft sign-in. Press Connect to start again.');
    }
  } finally {
    ticket = '';
    ev.connConfirming = '';
  }
  // the progress line leaves unless something newer took its place; the answer is the card's line, a refusal its error
  if (ev.connResult === waiting) ev.connResult = said;
  await loadConnections();
  if (problem) D.showError('evConnError', problem);
}

async function startStripeConnect(id = '') {
  if (ev.connBusy) return;
  D.showError('evConnError', '');
  const businessName = document.getElementById('evStripeBiz')?.value?.trim() || '';
  ev.connDraft = { ...(ev.connDraft || {}), stripeBusiness: businessName };
  ev.connBusy = true; ev.connResult = ''; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/stripe/start`, { ...(id ? { id } : {}), ...(businessName ? { businessName } : {}) });
    if (!d?.url) throw new Error('Stripe did not answer with a setup link.');
    try { sessionStorage.setItem('pragoptics_stripe_connect', String(d.connection?.id || id || '')); } catch { /* the return still carries the id */ }
    window.location.assign(d.url);
    return;
  } catch (ex) {
    ev.connBusy = false; paintConnections();
    D.showError('evConnError', errText(ex, 'Could not open a Stripe account right now.'));
  }
}

/** Stripe's latest word on a managed account, stamped on the row. */
async function refreshStripeConnect(id, quiet = false) {
  if (!id || ev.connTesting) return;
  if (!quiet) D.showError('evConnError', '');
  ev.connTesting = id; paintConnections();
  try {
    const d = await post(`${ENV_URL}/connections/stripe/refresh`, { id });
    rowNote(id, d.connection?.message || 'Stripe answered for the account.');
  } catch (ex) { if (!quiet) rowNote(id, errText(ex, 'Could not check that Stripe account.'), true); }
  ev.connTesting = '';
  await loadConnections();
}

/**
 * The return from a provider: /#account?connect=stripe|twilio|shippo|shopify|microsoft&id=...&outcome=... in the address
 * (Microsoft's finished sign-in also carries &ticket=..., for the confirm), or the one kept in sessionStorage across a
 * sign-in. The address is cleaned back to #account, taking the ticket out of the address bar, and what was kept is
 * cleared. Answers { provider, id, outcome, ticket }, or null when there is no return.
 */
function readProviderReturn() {
  let provider = '', id = '', outcome = '', ticket = '';
  try {
    const q = new URLSearchParams(String(window.location.hash || '').split('?')[1] || '');
    if (['stripe', 'twilio', 'shippo', 'printful', 'shopify', 'microsoft', 'google', 'github'].includes(q.get('connect'))) { provider = q.get('connect'); id = q.get('id') || ''; outcome = q.get('outcome') || 'return'; ticket = q.get('ticket') || ''; history.replaceState(null, '', window.location.pathname + '#account'); }
  } catch { /* no query to read */ }
  if (!id) {
    try {
      const kept = JSON.parse(sessionStorage.getItem('pragoptics_connect_return') || 'null');
      if (kept?.id) { provider = kept.provider || provider; id = kept.id; outcome = kept.outcome || outcome || 'return'; ticket = String(kept.ticket || ''); }
      else { id = sessionStorage.getItem('pragoptics_stripe_connect') || ''; provider = id ? 'stripe' : provider; }
    } catch { /* nothing kept */ }
    if (!id) return null;
    outcome = outcome || 'return';
  }
  try { sessionStorage.removeItem('pragoptics_connect_return'); sessionStorage.removeItem('pragoptics_stripe_connect'); } catch { /* nothing to clear */ }
  return { provider, id, outcome, ticket };
}

/* Back from Twilio, Shopify, Shippo or Stripe: the card's line for the outcome, then the provider is read once more.
 * Stripe is also the return of an older page that named no provider. */
const PROVIDER_RETURN = {
  printful: {
    words: outcome => outcome === 'declined' ? 'Printful authorization was declined.' : outcome === 'failed' ? 'Printful authorization could not be verified. The connection shows the diagnostic.' : 'Back from Printful. Verifying your store…',
    refresh: id => refreshPrintfulConnect(id, true)
  },
  twilio: {
    words: (o) => (o === 'declined' ? 'You declined the authorization at Twilio. Nothing was connected.' : o === 'failed' ? 'Twilio named an account the platform could not read. Try connecting again.' : 'Back from Twilio. Checking the account…'),
    refresh: (id) => refreshTwilioConnect(id, true)
  },
  shopify: {
    words: () => 'Back from Shopify. Checking the connection…',
    refresh: (id) => refreshShopifyConnect(id, true)
  },
  shippo: {
    words: shippoReturnWords,
    refresh: (id) => refreshShippoConnect(id, true)
  },
  stripe: {
    words: (o) => (o === 'refresh' ? 'The Stripe setup link had expired. Press Continue setup for a fresh one.' : 'Back from Stripe. Checking the account…'),
    refresh: (id) => refreshStripeConnect(id, true)
  }
};

/**
 * Back from Microsoft's sign-in or approval page. outcome: declined | failed | approval-needed | approved (an
 * administrator approved for the organization) | superseded (a page a later press replaced, or one already answered:
 * nothing changed) | return (signed in, from a lane before the confirm; the confirm is handled before this).
 * A decline or a failure is said in the row's own words: the platform wrote why on it (lastError) for the page it came
 * back from, the sign-in or the administrator's approval (detail.mode), and why it did not finish (ten minutes passed, a
 * personal account, the approval not given). A fixed sentence here guessed, and contradicted the row under it
 * (2026-09-24 walk). Without a line on the row, the page it was (mode) says what is certain, and no reason.
 */
async function microsoftReturn(id, outcome) {
  const c = (ev.connections || []).find(x => x.id === id);
  const approving = c?.detail?.mode === 'approve';
  const rowSays = String(c?.lastError || '').trim();
  const said = {
    declined: rowSays || (approving ? 'The approval at Microsoft was not given. Nothing changed.' : 'You declined at Microsoft. Nothing was connected.'),
    failed: rowSays || (approving ? 'Microsoft did not finish the approval. Try again.' : 'The sign-in at Microsoft did not finish, and nothing was connected. Press Connect to try again.'),
    // the row's line first: after PragOptics approved its own tenant, a blocked sign-in came from another organization,
    // and the platform's line names the tenant to sign in with (a fixed sentence here would send them to the wrong door)
    'approval-needed': c && msApproving(c)
      ? 'Your organization needs an administrator to approve PragOptics, and PragOptics holds that administrator account. PragOptics has been asked to approve it; the owner gets an email when it is done.'
      : rowSays || "Your organization's Microsoft administrator has to approve PragOptics first. If that is you, press Approve for my organization. Then press Connect.",
    approved: 'Approved for your organization. Press Connect to sign in and finish.',
    superseded: 'This Microsoft page was replaced by a later press, or it was already used, so nothing changed. The row shows where the connection stands.'
  }[outcome];
  const checking = 'Back from Microsoft. Checking the account…';
  ev.connResult = said || checking;
  paintConnections();
  // only a sign-in left a grant to check; the other answers are already on the row
  if (said) return;
  await refreshMicrosoftConnect(id, true);
  // the row carries the answer (its note, its tag): the progress line leaves, unless something newer took its place
  if (ev.connResult === checking) { ev.connResult = ''; paintConnections(); }
}

/** Back from a provider (Stripe's hosted setup, Twilio's authorization, Shippo's, Shopify's, Microsoft's sign-in or approval): the return is read, the card re-reads the provider once, and the address bar is clean. */
let providerReturnSeen = false;
async function handleProviderReturn() {
  if (providerReturnSeen) return;
  providerReturnSeen = true;
  const r = readProviderReturn();
  if (!r) return;
  // A finished Microsoft sign-in is confirmed before the list is looked at: its row is on the live lane, which may not be
  // the list on screen, and a skipped confirm would leave the sign-in unfinished. The ticket is not kept after.
  if (r.provider === 'microsoft' && r.outcome === 'confirm') { const ticket = r.ticket; r.ticket = ''; await confirmMicrosoftConnect(r.id, ticket); return; }
  if (!(ev.connections || []).some(c => c.id === r.id)) return;
  if (r.provider === 'microsoft') { await microsoftReturn(r.id, r.outcome); return; }
  if (r.provider === 'google') { await googleReturn(r.id, r.outcome); return; }
  if (r.provider === 'github') { await githubAppReturn(r.id, r.outcome); return; }
  const back = PROVIDER_RETURN[r.provider] || PROVIDER_RETURN.stripe;
  const shippo = r.provider === 'shippo' ? ev.connections.find(c => c.id === r.id) : null;
  if (shippo) {
    const pendingCheck = shippo.status === 'PENDING' && ['verifying', 'processing'].includes(shippo.detail?.oauthStage);
    if (!pendingCheck || ['failed', 'declined', 'account_mismatch', 'identity_unavailable', 'intent_required'].includes(r.outcome)) {
      ev.connResult = !shippoCanBuy(shippo) && ['failed', 'declined'].includes(r.outcome) ? back.words(r.outcome) : '';
      paintConnections();
      return;
    }
  }
  const progress = back.words(shippo ? shippo.detail.oauthStage : r.outcome);
  ev.connResult = progress;
  paintConnections();
  await back.refresh(r.id);
  if ((ev.connections || []).some(c => c.id === r.id && c.status === 'ACTIVE')) void storeConnected();   // the store's setup may be waiting for this one (PO-0282)
  if ((shippo || (r.provider === 'printful' && r.outcome === 'return')) && ev.connResult === progress) {
    ev.connResult = '';
    paintConnections();
  }
  // Back from Shopify (2026-12-21, seen on live): the line stayed on "Checking the connection" above a row that already read
  // connected. The row carries the answer, so the progress line leaves; when the check could not be made, the line says so
  // instead of waiting for ever. A line something newer put there is left alone.
  if (r.provider === 'shopify' && ev.connResult === progress) {
    ev.connResult = ev.rowNote && ev.rowNote.id === r.id ? '' : 'Back from Shopify. The connection could not be checked just now. Press Check status on its row.';
    paintConnections();
  }
}

async function removeConnection(id, label, btn = null) {
  if (!id || ev.connConfirming === id) return;   // its sign-in is being finished: the button waits, saying so
  // The trash only asks (no native dialog: embedded browsers swallow those and the click looked dead). The question is a
  // line of its own under the row, and only that line's Remove removes; the trash pressed again takes the question away,
  // so a double press never removes (2026-12-21).
  if (btn?.dataset.confirm !== '1') {
    ev.connArm = ev.connArm === id ? '' : id; ev.connResult = ''; paintConnections();
    return;
  }
  if (btn?.disabled) return;
  D.showError('evConnError', '');
  const row = (ev.connections || []).find(c => c.id === id);
  const managed = !!row && isManaged(row);
  const done = busy(btn, 'Removing…');
  // each provider's own sentence (it used to be the Stripe one for every managed row)
  try { await post(`${ENV_URL}/connections/remove`, { id }); ev.connArm = ''; if (ev.shopifyLinkId === id) { ev.shopifyLink = ''; ev.shopifyLinkId = ''; } ev.connResult = managed ? `${label} removed from this environment.${removedWords(row)}` : `${label} removed.`; await loadConnections(); }
  catch (ex) { paintConnections(); D.showError('evConnError', errText(ex, 'Could not remove that connection.')); }
  finally { done(); }
}

/** What a name held here says of its registration (2026-12-24): when it renews or ends, what this year needs from its owner,
 *  and the way out. { html, transfer }: the lines, and the Transfer icon for the card's other actions. One name's card and a
 *  family's card both show it. The backend decides (auth/domainAutoRenew.js); this only says it. */
function registrarHtml(d, twoStep) {
  const r = d.registrar;
  if (!r) return { html: '', transfer: '' };
  const e = D.escapeHtml, owner = myRole() === 'owner', atSpaceship = r.provider === 'spaceship';
  const dnsm = d.dns?.managed || 'platform', s = renewalStanding(r, { planRenews: ev.planRenews });
  if (s.gone) return { html: `
      <p class="ev-serve-what">This domain is no longer at Spaceship under PragOptics, so it is not renewed here.${canManageDomains() ? ' Remove takes it off this card.' : ''}</p>`, transfer: '' };
  // MOVE OUT (2026-12-10): the owner, or the Live Agent they requested, unlocks a name held at Spaceship and gets its
  // transfer code to take it to any registrar. Two steps; the code lives only in this page's memory, never stored.
  const moved = (ev.moveOut || {})[d.host], mayMove = atSpaceship && (owner || myRole() === 'agent');
  const moveOutHtml = !mayMove || !moved ? ''
    : `<div class="ev-link-box"><code class="ev-code">${e(moved.authCode)}</code>${iconBtn('domain-copy', 'copy', 'Copy the transfer code', `data-text="${e(moved.authCode)}"`)}</div>
      <p class="acct-card-note ev-dom-note">${e(moved.note || '')}${moved.authCodeExpires ? ` The code expires ${e(D.fmtDate(moved.authCodeExpires))}.` : ''}</p>`;
  const words = renewalWords(r, { planRenews: ev.planRenews, owner, money });
  return {
    html: `
      <p class="ev-serve-what">${atSpaceship ? 'Registered at Spaceship through PragOptics' : 'Registered through PragOptics'}${words ? ` · ${e(words)}` : ''}</p>
      ${owner ? ownerRenewalHtml(d.host, r) : ''}
      ${!owner && s.needsCard && r.noCardToldAt ? `<p class="acct-card-note ev-dom-note">Its owner was emailed about it on ${e(D.fmtDate(r.noCardToldAt))}.</p>` : ''}
      ${atSpaceship && dnsm === 'self' && !d.hosted ? `<p class="acct-card-note ev-dom-note">This name still answers from ${e(r.nameServers && r.nameServers.length ? r.nameServers.join(', ') : 'its old DNS host')}. Manage its DNS here to copy its records into Spaceship and then switch; nothing changes until you switch.</p>` : ''}
      ${moveOutHtml}`,
    transfer: !mayMove || moved ? '' : twoStep('moveout', 'lock', 'Transfer this domain to another registrar', 'Unlock and show the transfer code?')
  };
}
/** The owner's own lines under it: the yearly choice, then what this year needs from them. */
function ownerRenewalHtml(host, r) {
  const h = D.escapeHtml(host), s = renewalStanding(r, { planRenews: ev.planRenews }), note = (words) => `<p class="acct-card-note ev-dom-note">${words}</p>`;
  if (s.state === 'ended') return note('It was not renewed in time, so it can no longer be kept here.');
  const next = s.unpaid ? renewUnpaidHtml(host, r, s)
    : s.needsCard ? renewCardHtml(host, r, s)
      : s.given && r.autoRenew ? note(`Its renewal ${s.state === 'refunded' ? 'was refunded' : 'invoice was canceled'}, so it ${endsWords(r, s)}. To renew it after all, turn renewal off and on again.`)
        : s.renews && r.autoRenew ? renewOnCardHtml(host, r, s) : '';
  return `
      <label class="ev-agree ev-renew"><input type="checkbox" data-env-toggle="domain-renew" data-host="${h}" ${r.autoRenew ? 'checked' : ''} /> <span>Renew automatically each year${s.needsCard ? ', once a card is on file' : ''}</span></label>
      ${next}`;
}
/** When a name ends, inside its sentence, escaped; past its end, until when it can still be kept. */
function endsWords(r, s) {
  const e = D.escapeHtml, day = r.expiresAt ? e(nameDay(r.expiresAt)) : 'the end of its term', keep = r.renewal?.keepUntil;
  return s.past ? `ended ${day}${keep ? ` and can be kept until about ${e(nameDay(keep))}` : ''}` : `ends ${day}`;
}
/** When the card is charged, by the backend's own time (renewalView chargeAt), so the words follow the rule: the day on the reader's own clock, not the registry's as a name's end is. A lane that does not send it yet gets no day. */
function chargeWords(r) {
  const at = Date.parse(r.renewal?.chargeAt || '');
  return Number.isNaN(at) ? { now: false, when: 'about a month before that date' } : at <= Date.now() ? { now: true, when: 'within a day' } : { now: false, when: `about ${D.escapeHtml(D.fmtDate(r.renewal.chargeAt))}` };
}
/** With a plan the card is changed on Billing, which has no card to show without one. */
const hasPlan = () => String((D.cachedPing?.() || {}).user?.tier || 'free').toLowerCase() !== 'free';
/** Billed and not paid, or renewed by the registrar before it was paid: how much, what happens, and the two ways to pay it. */
function renewUnpaidHtml(host, r, s) {
  if (ev.renewSaved) return CARD_SAVED;
  const e = D.escapeHtml, h = e(host), day = r.expiresAt ? e(nameDay(r.expiresAt)) : 'the end of its term', owed = s.state === 'owed';
  const cents = r.renewal.totalCents ?? r.renewal.cents, sum = Number.isInteger(cents) ? `, ${e(money(cents))},` : '', keep = r.renewal.keepUntil;
  const what = owed ? `${h} was renewed until ${day}, and that year${sum} is not paid. It does not renew again until it is paid.`
    : s.past ? `${h} ended ${day} and its renewal${sum} is not paid. Its website and email can stop within days.${keep ? ` It can be kept until about ${e(nameDay(keep))}.` : ''}`
      : `The renewal of ${h}${sum} is not paid, so it ends ${day}. It renews as soon as it is paid.`;
  const onBilling = ev.cardOnFile && hasPlan();
  return `<p class="acct-error ev-dom-note">${what}</p>
      <p class="acct-card-note ev-dom-note">Pay it with the button in the email we sent you, or put ${ev.cardOnFile ? 'another card' : 'a card'} ${onBilling ? 'on your <a href="#account?section=subscription" class="acct-inline-link">Billing page</a>' : 'on here'} and that card pays it.${owed ? '' : ' To let it end instead, turn renewal off and the invoice is canceled.'}</p>
      ${onBilling ? '' : ev.renewFor === host ? renewDetailsHtml(h) : cardFormHtml(h, ev.cardOnFile ? 'Change the card' : 'Add a card')}`;
}

/* PO-0123 (Cameron, 2026-12-11: "auto-renew should be default to on for the domain, and after the user adds a billing
 * profile"): a name the owner wants renewed that nothing can bill says so in plain words, with the way to fix it: a card
 * on file, no subscription needed (POST v1/billing/card-on-file saves it; the renewal then bills it). With no billing
 * details yet they are given right here first (2026-12-23, Cameron: "they need a path to do that, and not subscribe
 * still"): until then the press led to the Billing page, which had no such card and offered only Subscribe. Every value
 * from the answer is escaped. */
function renewCardHtml(host, r, s) {
  const h = D.escapeHtml(host), ends = endsWords(r, s), charge = chargeWords(r);
  const editing = ev.renewFor === host;   // the details form: none given yet, or an address that could not be placed for sales tax
  if (editing || !ev.billingProfile) {
    const lead = `<p class="acct-card-note ev-dom-note">Auto-renew is off for ${h} until you add a billing profile, so it ${ends}. Give your billing details here, then your card. No subscription is needed, and ${charge.now ? 'the next year is charged to your card within a day' : 'nothing is charged today'}.</p>`;
    if (!editing) return `${lead}
      <div class="acct-actions-row"><button class="btn btn-sm" type="button" data-env-action="domain-details" data-host="${h}">Add your billing details</button></div>`;
    return lead + renewDetailsHtml(h);
  }
  if (ev.renewSaved) return CARD_SAVED;
  return `<p class="acct-card-note ev-dom-note">No card is on file to renew ${h}, so it ${ends}. Add a card for renewals; no subscription is needed. ${charge.now ? 'The next year is charged to it within a day.' : `Nothing is charged today: the card is charged ${charge.when}.`}</p>
      ${cardFormHtml(h, 'Add a card for renewals')}`;
}
const CARD_SAVED = '<p class="acct-card-note ev-dom-note" role="status">Card saved. This line changes once Stripe confirms it, usually within a minute.</p>';
/** A name that renews on its owner's card with no plan: what it renews on and when it is charged, and the way to change that card. */
function renewOnCardHtml(host, r, s) {
  if (!ev.cardOnFile || hasPlan()) return '';
  if (ev.renewSaved) return CARD_SAVED;
  const h = D.escapeHtml(host);
  return `<p class="acct-card-note ev-dom-note">${h} renews on your card on file.${s.paid ? '' : ` It is charged ${chargeWords(r).when}.`}</p>
      ${ev.renewFor === host ? renewDetailsHtml(h) : cardFormHtml(h, 'Change the card')}`;
}
/** The billing details of one name's renewal (`h` is already escaped): what was typed, what was refused, and the press that goes on to the card. */
function renewDetailsHtml(h) {
  return `${detailsFieldsHtml(ev.renewTyped || {}, { p: 'rn', businessOptional: true })}
      <p class="acct-error" id="rnError" role="alert" ${ev.renewError ? '' : 'hidden'}>${D.escapeHtml(ev.renewError || '')}</p>
      <div class="acct-actions-row"><button class="btn btn-sm btn-primary" type="button" data-env-action="domain-details-save" data-host="${h}">Save and add the card</button><button class="btn btn-sm" type="button" data-env-action="domain-details-cancel">Cancel</button></div>`;
}
/** The card form of one name (`h` is already escaped) and the press that opens it. */
function cardFormHtml(h, label) {
  return `<div class="ev-renew-card" data-renew-card="${h}" hidden><div data-renew-el></div>
        <div class="acct-actions-row"><button class="btn btn-sm" type="button" data-env-action="domain-card-save" data-host="${h}">Save the card</button><button class="btn btn-sm" type="button" data-env-action="domain-card-cancel" data-host="${h}">Cancel</button></div></div>
      <p class="acct-error" data-renew-err="${h}" hidden></p>
      <div class="acct-actions-row" data-renew-acts="${h}"><button class="btn btn-sm" type="button" data-env-action="domain-card" data-host="${h}">${label}</button></div>`;
}
/** Nothing of one person's or one team's renewal stays for the next. */
function resetRenew() {
  ev.renewFor = ''; ev.renewTyped = null; ev.renewError = ''; ev.renewSaved = false; ev.cardOnFile = false; ev.billingProfile = false; ev.planRenews = null; renewCards.clear();
}
/** The billing details for a renewal, on the name's own line: opened with what the account holds (its details, else the person's name), saved with no plan, then straight on to the card. */
function openRenewDetails(host, error = '') {
  if (!host) return;
  const p = D.cachedPing?.() || {}, b = p.billingProfile, u = p.user || {};
  const [firstName, lastName] = b ? splitName(b.customerName) : [String(u.firstName || ''), String(u.lastName || '')];
  ev.renewFor = host; ev.renewError = error; ev.renewTyped = { ...(b || {}), firstName, lastName };
  paintDomains();
  const at = document.getElementById(error ? 'rnError' : 'rnFirst');
  at?.focus?.({ preventScroll: true }); at?.scrollIntoView({ block: 'center' });
}
function closeRenewDetails() { ev.renewFor = ''; ev.renewTyped = null; ev.renewError = ''; paintDomains(); }
async function saveRenewDetails(host, btn) {
  if (!host || !btn || btn.disabled) return;
  const say = (field, words) => { ev.renewError = words; const x = document.getElementById('rnError'); if (x) { x.textContent = words; x.hidden = !words; } markField(field, 'rn'); };
  say('', '');
  const checked = checkDetails(typedDetails('rn'), { businessOptional: true });
  if (checked.error) return say(checked.field, checked.error);
  const done = busy(btn, 'Saving…', { hold: [...detailInputs('rn'), document.querySelector('[data-env-action="domain-details-cancel"]')].filter(Boolean), why: 'Wait for your billing details being saved' });
  try { await keepBillingDetails(checked.value, { apiFetch: D.apiFetch, url: `${PRAG_API_BASE}/billing/profile`, has: ev.billingProfile }); }
  catch (ex) { done(); return say(ex?.data?.field || '', errText(ex, 'Your billing details could not be saved. Try again.')); }
  done();
  ev.renewFor = ''; ev.renewTyped = null; ev.billingProfile = true;
  paintDomains();
  await startRenewCard(host, renewPart('data-renew-acts', host)?.querySelector('button'));
}
const renewCards = new Map();   // host -> { stripe, elements } while a name's card form is open
/** A card form that was open when the card was redrawn is put back in its place (Stripe's one element, mounted again); one whose name no longer asks for a card is let go. */
function keepRenewCards() {
  for (const [host, ctx] of renewCards) {
    const box = renewPart('data-renew-card', host), pe = box ? ctx.elements.getElement?.('payment') : null;
    if (!box) { renewCards.delete(host); continue; }
    if (!pe) continue;
    try { pe.unmount(); } catch { /* not mounted */ }
    pe.mount(box.querySelector('[data-renew-el]'));
    box.hidden = false;
    const acts = renewPart('data-renew-acts', host); if (acts) acts.hidden = true;
  }
}
const renewPart = (kind, host) => document.querySelector(`[${kind}="${CSS.escape(host)}"]`);
function renewSay(kind, host, words) { const x = renewPart(kind, host); if (x) { x.textContent = words; x.hidden = !words; } }
async function startRenewCard(host, btn) {
  if (!host || renewCards.has(host) || btn?.disabled) return;   // every extra press would mint another SetupIntent
  renewSay('data-renew-err', host, '');
  const done = busy(btn, 'Opening the card form…');
  try {
    const res = await D.apiFetch(`${PRAG_API_BASE}/billing/card-on-file`, { method: 'POST', body: '{}' });
    await ensureStripeJs().catch(() => null);
    const stripe = window.Stripe?.(window.STRIPE_PUBLISHABLE_KEY);
    if (!stripe) throw new Error('Stripe is not available.');
    const elements = stripe.elements({ clientSecret: res.clientSecret, appearance: stripeAppearance() });
    const box = renewPart('data-renew-card', host);
    elements.create('payment', CARD_FIELDS).mount(box.querySelector('[data-renew-el]'));
    renewCards.set(host, { stripe, elements });
    box.hidden = false;
    const acts = renewPart('data-renew-acts', host); if (acts) acts.hidden = true;
    box.scrollIntoView({ block: 'center' });   // the details form above it closed: the next step is what is on screen
  } catch (ex) {
    // Stripe cannot place the address for sales tax: the details open again right here, with what was given
    if (ex?.data?.needsAddress) { done(); return openRenewDetails(host, 'We could not confirm this address for sales tax. Check the street, city, state, postal code and country, then save again.'); }
    renewSay('data-renew-err', host, errText(ex, 'Could not open the card form.'));
    renewPart('data-renew-err', host)?.scrollIntoView({ block: 'center' });
  } finally { done(); }
}
async function saveRenewCard(host, btn) {
  const ctx = renewCards.get(host);
  if (!ctx || btn?.disabled) return;
  renewSay('data-renew-err', host, '');
  btn.disabled = true;
  try {
    const { error } = await ctx.stripe.confirmSetup({
      elements: ctx.elements,
      confirmParams: { return_url: `${location.origin}${location.pathname}#account?section=environment&card=domains` },
      redirect: 'if_required'
    });
    // the site's own sentence for what Stripe answered, never Stripe's own text
    if (error) throw Object.assign(new Error(cardErrorWords(error, { doing: 'save' })), { plain: true });
    renewCards.delete(host);
    // a year billed and not paid is paid by this card (backend auth/domainRenewalEvents.js), so its payment is waited for too
    const unpaidNow = () => renewalStanding((ev.domains || []).find(d => d.host === host)?.registrar).unpaid, owing = unpaidNow();
    ev.renewSaved = true; paintDomains();
    // Stripe tells the platform a few seconds later: read until it has, for a minute at most
    for (let i = 0; i < 20 && ev.renewSaved && document.getElementById('evDomains'); i += 1) {
      await new Promise(r => setTimeout(r, 3000));
      await loadDomains();
      if (ev.cardOnFile && !unpaidNow()) { ev.renewSaved = false; ev.domainNote = owing ? `${host} is paid for another year.` : `Your card is on file. ${host} renews on it.`; paintDomains(); }
    }
    if (ev.renewSaved) { ev.renewSaved = false; if (owing && ev.cardOnFile) ev.domainNote = `Your card is on file, and ${host} is not paid yet. If its bank declined it, try another card.`; paintDomains(); }
  } catch (ex) {
    btn.disabled = false;
    renewSay('data-renew-err', host, ex?.plain ? ex.message : cardErrorWords(ex, { doing: 'save' }));
  }
}
function cancelRenewCard(host) {
  renewCards.delete(host);
  paintDomains();   // the form's place is drawn empty again, so the next press mounts a new one in it
}

async function setRenewal(host, autoRenew, input) {
  D.showError('evDomainError', '');
  const done = busy(input, autoRenew ? 'Turning renewal on…' : 'Turning renewal off…');
  try { await post(`${ENV_URL}/domains/renewal`, { host, autoRenew }); await loadDomains(); }
  catch (ex) { input.checked = !autoRenew; D.showError('evDomainError', errText(ex, 'Could not change the renewal choice.')); }
  finally { done(); }
}

/** A value to the clipboard (cards.js copyButton); where the browser refuses, `select()` names what to select for the keyboard. */
function copyText(text, btn, select = null) { return copyButton(btn, text, { select }); }
/** The <code> a copy button sits beside (a DNS record's value, a nameserver, a link), selected when the clipboard is refused. */
function codeBeside(btn) { return btn.parentElement?.querySelector('code') || btn.closest('dd')?.previousElementSibling?.querySelector?.('code') || null; }

/** What the Mail card needs of this tab: the request helpers, the card wrapper, the role gate, the lane and the sites in view. */
function mailContext() {
  return {
    url, body, cardHtml,
    canWrite, myRole, lane: () => ev.lane, view: () => ev.view, sites: () => ev.sites,
    siteName: (s) => siteFacts(s).name,
    // who decides an install, as GET v1/environment/approvals said it (loadDecisions); null before the read or when the lane says nothing
    decisions: (installId) => (ev.decisions && ev.decisions.get(String(installId || ''))) || null,
    // the same read again, after a Save on the Mail card changed who decides an install (one read; the Data card repaints too)
    reloadDecisions: () => loadDecisions()
  };
}

export function bindEnvironmentActions(deps) {
  if (bindEnvironmentActions._bound) return;
  bindEnvironmentActions._bound = true;
  D = D || deps;
  setMailContext(D, mailContext());

  // A TABLE LINK FROM ANOTHER CARD OR SECTION (2026-11-03): the Mail card's "Its rows land in <table>" or Approvals' Open, pressed
  // while the Data card is already on the page, opens the table at once (approvals.js dispatches the event beside the note; a page
  // without the card reads the note when the card loads, loadTables)
  document.addEventListener('pragoptics:open-table', (e) => {
    const { table = '', row = '' } = e.detail || {};
    if (!dataHost() || !(ev.tables || []).some(t => t.table === table)) return;
    try { sessionStorage.removeItem('pragoptics_open_table'); } catch { /* the note was the fallback */ }
    void openData(table, row);
  });

  document.addEventListener('input', (e) => {
    // the SharePoint card's address line follows the name as it is typed, not only when the field is left (the live walk, 2026-12-18)
    if (sharePointChange(e)) return;
    if (e.target.id === 'evPrintfulStoreName') ev.connDraft.printfulName = e.target.value;
    if (String(e.target.id || '').startsWith('evPrintfulName-')) ev.connDraft.printfulNames = { ...ev.connDraft.printfulNames, [e.target.id.slice('evPrintfulName-'.length)]: e.target.value };
  });

  document.addEventListener('change', (e) => {
    const sw = e.target.closest?.('[data-env-switch="ai"]');
    if (sw) setAi(!!sw.checked);
    const src = e.target.closest?.('[data-env-source]');
    if (src && src.checked) setAiSource(src.value);
    if (storeChange(e)) return;
    if (paymentsChange(e)) return;
    if (documentsChange(e)) return;
    if (importChange(e)) return;
    if (sharePointChange(e)) return;
    if (variablesChange(e)) return;
    mailChange(e);
  });
  document.addEventListener('visibilitychange', () => { void supplierMayHaveApproved(); });
  document.addEventListener('click', (e) => {
    storeToggled(e.target); paymentsToggled(e.target);
    const btn = e.target.closest('[data-env-action]');
    if (!btn) return;
    e.preventDefault();
    const a = btn.dataset.envAction;
    if (mailAction(a, btn)) return;
    if (a === 'dom-tab') { ev.domTab = btn.dataset.tab || 'connect'; paintDomains(); return; }
    if (a === 'dom-add-toggle') { ev.domAdd = !ev.domAdd; if (ev.domAdd) ev.domainNote = ''; paintDomains(); if (ev.domAdd) document.getElementById('evDomainHost')?.focus(); return; }
    if (a === 'data-row-back') return showList();
    if (a === 'data-view') { setDataView(btn.dataset.value); paintData(); return; }
    if (a === 'data-approve') return void decideRow('approved');
    if (a === 'data-reject') return void decideRow('rejected');
    if (a === 'data-row-del-arm') return askRemoval(true);
    if (a === 'data-row-del-cancel') return askRemoval(false);
    if (a === 'data-row-del-go') return void removeRow();
    // the read paints every Refresh as out while it runs (refreshCtl), so a second press finds it disabled
    if (a === 'refresh') { if (btn.disabled || envLoad) return; return void refreshAll(); }
    if (a === 'budget-save') return void saveBudget(btn);
    if (agentsAction(a, btn)) return;
    if (storeAction(a, btn)) return;
    if (paymentsAction(a, btn)) return;
    if (documentsAction(a, btn)) return;
    if (importAction(a, btn)) return;
    if (sharePointAction(a, btn)) return;
    if (variablesAction(a, btn)) return;
    if (a === 'ai-own-cap') return void setAiOwnCap(btn);
    if (a === 'ai-topup') return void aiTopup();
    if (a === 'lane-live') return void setLane('live');
    if (a === 'lane-sandbox') return void setLane('sandbox');
    if (a === 'sandbox-setup') return void setupSandbox(btn);
    if (a === 'export') return void exportEnvironment(btn);
    if (a === 'studio-resource') {
      const { kind, name, environment, team, area, session } = btn.dataset;
      if (!canWrite() || ev.resourceTeam !== ev.teamId || !window.pragSessionActive?.() || String(sessionVersion()) !== session ||
          environment !== ev.view?.tenant?.environmentId || team !== ev.teamId || team !== teamId() ||
          (team && team !== environment) || area !== ev.lane || area !== laneChoice()) return void pressedOnOldPage();
      window.pragOpenStudio({ resource: kind, name, environment, ...(btn.dataset.purpose === 'build-app' && kind === 'table' ? { purpose: 'build-app' } : {}) });
      return;
    }
    if (a === 'open-software') return void openSoftware(btn);
    if (a === 'provision') return void provision(btn);
    if (a === 'open') return void openFile(btn.dataset.name || '', btn, 'open');
    if (a === 'download') return void openFile(btn.dataset.name || '', btn, 'download');
    if (a === 'file-folder') { const p = btn.dataset.folder || ''; ev.filesCollapsed = ev.filesCollapsed || new Set(); ev.filesCollapsed.has(p) ? ev.filesCollapsed.delete(p) : ev.filesCollapsed.add(p); return void paintFiles(); }
    if (a === 'key-make') return void makeKey(btn);
    if (a === 'key-copy') return void copyKey(btn);
    if (a === 'key-revoke') return void revokeKey(btn.dataset.key || '', btn.dataset.label || 'this key', btn);
    if (a === 'key-arm-cancel') { const was = ev.keyArm; clearTimeout(keyArmTimer); ev.keyArm = ''; paintKeyRows(); focusKeyButton('key-revoke', was); return; }
    if (a === 'domain-add') return void addDomain(btn);
    if (a === 'domain-verify') return void verifyDomain(btn.dataset.host || '');
    if (a === 'domain-remove') return void removeDomain(btn.dataset.host || '', btn);
    if (a === 'domain-moveout') return void moveOutDomain(btn.dataset.host || '');
    if (a === 'domain-attach') return void attachDomain();
    if (a === 'domain-family-unserve') return void unserveFamily(btn.dataset.host || '');
    if (a === 'domain-family-remove') return void removeFamily(btn.dataset.host || '', btn);
    if (a === 'domain-bind') return void bindDomain(btn.dataset.host || '');
    if (a === 'domain-studio') return void studioDomain(btn.dataset.host || '');
    if (a === 'domain-open-studio') { if (window.pragSessionActive?.() && ev.view?.tenant?.environmentId) window.pragOpenStudio({ start: 'home', environment: ev.view.tenant.environmentId, from: 'environment' }); return; }
    if (a === 'domain-serve') return void serveDomain(btn.dataset.host || '', btn.dataset.anyway === '1');
    if (a === 'domain-serve-not') { ev.serveAsk = null; return void paintDomains(); }
    if (a === 'domain-serve-check') return void checkServeDomain(btn.dataset.host || '');
    if (a === 'domain-details') return void openRenewDetails(btn.dataset.host || '');
    if (a === 'domain-details-save') return void saveRenewDetails(btn.dataset.host || '', btn);
    if (a === 'domain-details-cancel') return void closeRenewDetails();
    if (a === 'domain-card') return void startRenewCard(btn.dataset.host || '', btn);
    if (a === 'domain-card-save') return void saveRenewCard(btn.dataset.host || '', btn);
    if (a === 'domain-card-cancel') return void cancelRenewCard(btn.dataset.host || '');
    if (a === 'domain-unserve') return void unserveDomain(btn.dataset.host || '');
    if (a === 'domain-unbind') return void unbindDomain(btn.dataset.host || '', btn);
    if (a === 'domain-copy') return void copyText(btn.dataset.text || '', btn, () => codeBeside(btn));
    if (a === 'data-open') return void openTable(btn.dataset.table || '', placeOf(btn.closest('.ev-tbl')));
    // Refresh on the open table reads the listing too (reloadTable): a table a form began to fill shows its lock at once
    if (a === 'data-reload') return void reloadTable();
    if (a === 'data-close') return closeTable();
    if (a === 'data-more') return void readRows('more');
    if (a === 'data-row') return openRow(btn.dataset.key || '');
    if (a === 'open-url') { const u = String(btn.dataset.url || ''); if (/^https:\/\//.test(u)) window.open(u, '_blank', 'noopener'); return; }
    if (a === 'domain-link') return void linkDomain(btn);
    if (a === 'domain-unlink') return void unlinkDomain(btn.dataset.host || '', btn);
    if (a === 'domain-dns-start') return void startDnsDoor(btn);
    if (a === 'domain-dns-records') return void dnsRecords(btn.dataset.host || '', btn);
    if (a === 'domain-dns-add') return void dnsAdd(btn.dataset.host || '');
    if (a === 'domain-dns-switch') return void dnsSwitch(btn.dataset.host || '');
    if (a === 'domain-dns-check') return void dnsCheck(btn.dataset.host || '');
    if (a === 'domain-dns-cancel') return void dnsCancel(btn.dataset.host || '');
    if (a === 'domain-dns-switch-back') return void dnsSwitchBack(btn.dataset.host || '');
    if (a === 'domain-detach') return void detachDomain(btn.dataset.host || '', btn);
    if (a === 'domain-arm-cancel') { disarmDomain(); paintDomains(); return; }
    if (a === 'domain-reg-check') return void regCheck();
    if (a === 'domain-reg-continue') { ev.reg.step = 'contact'; ev.reg.error = ''; paintDomains(); document.getElementById('evRegFirst')?.focus(); return; }
    if (a === 'domain-reg-pay') return void regPay();
    if (a === 'domain-reg-confirm') return void regConfirm();
    if (a === 'domain-reg-retry') return void retryRegistration(btn.dataset.order || '', btn.dataset.host || 'the name');
    if (a === 'domain-reg-fix') return void fixRegistrationContact(btn.dataset.order || '', btn.dataset.host || '');
    if (a === 'domain-reg-suggest') { const r = ev.reg; r.host = btn.dataset.host || ''; r.step = 'idle'; r.quote = null; r.error = ''; paintDomains(); const i = document.getElementById('evRegHost'); if (i) i.value = r.host; regCheck(); return; }
    if (a === 'domain-reg-edit-contact') { ev.reg.contact = readContact(); ev.reg.editContact = true; paintDomains(); document.getElementById('evRegFirst')?.focus(); return; }
    if (a === 'domain-reg-cancel') { ev.reg = freshReg(); paintDomains(); return; }
    if (a === 'conn-add') { if (!ev.connBusy) ev.connRow = ''; return void addConnection(btn); }
    if (a === 'archive-save') return void saveArchive(btn);
    if (a === 'archive-run') return void runArchive(btn);
    if (a === 'archive-repos-refresh') { fetchArchiveRepos(document.getElementById('evArcConn')?.value || '', true); return; }
    if (a === 'conn-test') return void testConnection(btn.dataset.id || '');
    if (a === 'conn-remove') return void removeConnection(btn.dataset.id || '', btn.dataset.label || 'this connection', btn);
    if (a === 'conn-remove-cancel') { ev.connArm = ''; paintConnections(); return; }
    // the row a provider's page was opened from says so while the answer is out (connectionsHtml)
    if (/^conn-(stripe|twilio|shippo|shopify|microsoft)-(start|continue|link|approve)$/.test(a) && !ev.connBusy) { ev.connRow = btn.dataset.id || ''; ev.connAct = a; }
    if (a === 'conn-stripe-start') return void startStripeConnect('');
    if (a === 'conn-stripe-continue') return void startStripeConnect(btn.dataset.id || '');
    if (a === 'conn-stripe-refresh') return void refreshStripeConnect(btn.dataset.id || '');
    if (a === 'conn-twilio-start') return void startTwilioConnect();
    if (a === 'conn-twilio-refresh') return void refreshTwilioConnect(btn.dataset.id || '');
    if (a === 'conn-shippo-start') return void startShippoConnect(btn, 'discover');
    if (a === 'conn-shippo-new') return void startShippoConnect(btn, 'new');
    if (a === 'conn-printful-start') return void startPrintfulConnect(btn.dataset.id || '');
    if (a === 'conn-printful-refresh') return void refreshPrintfulConnect(btn.dataset.id || '');
    if (a === 'conn-printful-name') { ev.printfulNaming = btn.dataset.id || ''; paintConnections(); document.getElementById(`evPrintfulName-${ev.printfulNaming}`)?.focus(); return; }
    if (a === 'conn-printful-name-cancel') { ev.printfulNaming = ''; paintConnections(); return; }
    if (a === 'conn-printful-name-save') return void savePrintfulName(btn.dataset.id || '');
    if (a === 'conn-shippo-refresh') return void refreshShippoConnect(btn.dataset.id || '');
    if (a === 'conn-shippo-confirm') return void decideShippoAccount(btn, 'confirm');
    if (a === 'conn-shippo-reject') return void decideShippoAccount(btn, 'reject');
    if (a === 'ship-account') {
      if (!shippingAccounts().some(row => row.id === btn.dataset.id) || shippingConnection()?.id === btn.dataset.id) return;
      ev.shippingViewId = btn.dataset.id;
      ev.shipArm = ''; clearTimeout(shipArmTimer);
      paintShipping();
      return void loadShippingLabels();
    }
    if (a === 'ship-rates') return void getShippingRates();
    if (a === 'ship-rate-pick') { shipState().picked = btn.dataset.id || ''; paintShipping(); return; }
    if (a === 'ship-buy') return void buyShippingLabel();
    if (a === 'ship-label-open') return void openShippingLabel(btn.dataset.id || '');
    if (a === 'ship-label-filter') { if (['active', 'history', 'all'].includes(btn.dataset.value)) { const state = readShipForm(); state.labelFilter = btn.dataset.value; paintShipping(); } return; }
    if (a === 'ship-label-view') { if (['list', 'cards'].includes(btn.dataset.value)) { const state = readShipForm(); state.labelView = btn.dataset.value; rememberLabelView(state.labelView); paintShipping(); } return; }
    if (a === 'ship-label-more') return void loadShippingLabels(true);
    if (a === 'ship-track') return void trackShippingLabel(btn.dataset.id || '');
    if (a === 'ship-refund') return void refundShippingLabel(btn.dataset.id || '');
    if (a === 'ship-refund-cancel') { clearTimeout(shipArmTimer); ev.shipArm = ''; paintShipping(); return; }
    if (a === 'ship-test') return void runShippingTest();
    if (supplierDiscoveryAction(a, btn)) return;
    if (supplierOrdersAction(a, btn)) return;
    if (a === 'conn-shopify-continue') return void shopifyContinue();
    if (a === 'conn-shopify-back') return void shopifyBack();
    if (a === 'conn-shopify-self') return void shopifyConnectSelf();
    if (a === 'conn-shopify-supplier') return void shopifyConnectSupplier();
    if (a === 'conn-shopify-show') return void shopifyShowLink(btn.dataset.id || '');
    if (a === 'conn-shopify-link') return void shopifyRelink(btn.dataset.id || '', btn.dataset.shop || '');
    if (a === 'conn-shopify-email') return void shopifyEmailInvite(btn.dataset.id || '', btn.dataset.shop || '');
    if (a === 'conn-shopify-testorder') return void confirmTestSupplierOrder(btn);
    if (a === 'conn-shopify-refresh') return void refreshShopifyConnect(btn.dataset.id || '');
    if (a === 'conn-shopify-sync') return void syncShopifyProducts(btn.dataset.id || '');
    if (a === 'conn-microsoft-start') return void startMicrosoftConnect('connect');
    if (a === 'conn-microsoft-write') {
      const row = (ev.connections || []).find(c => c.id === btn.dataset.id);
      if (row && isManagedMicrosoft(row) && microsoftWriteAccess(row).canUpgrade && canManageConnections()) { ev.msWriteConsent = row.id; ev.msWriteConsentScope = JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]); paintConnections(); }
      return;
    }
    if (a === 'conn-microsoft-write-cancel') { ev.msWriteConsent = ''; paintConnections(); return; }
    if (a === 'conn-microsoft-write-approve') {
      const row = (ev.connections || []).find(c => c.id === btn.dataset.id);
      if (row && isManagedMicrosoft(row) && microsoftWriteAccess(row).needsApproval && canManageConnections()) return void startMicrosoftConnect('approve', { writeAccess: true });
      return;
    }
    if (a === 'conn-microsoft-write-continue') {
      const row = (ev.connections || []).find(c => c.id === btn.dataset.id);
      if (!row || !isManagedMicrosoft(row) || !microsoftWriteAccess(row).canUpgrade || !canManageConnections() || ev.msWriteConsent !== row.id || ev.msWriteConsentScope !== JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane])) return;
      ev.msWriteConsent = ''; return void startMicrosoftConnect('connect', { writeAccess: true });
    }
    if (a === 'conn-microsoft-write-stop') {
      const row = (ev.connections || []).find(c => c.id === btn.dataset.id);
      if (!row || !isManagedMicrosoft(row) || !microsoftWriteAccess(row).pending || !canManageConnections() || ev.connBusy) return;
      const scope = JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane]);
      ev.connBusy = true; paintConnections();
      void post(`${ENV_URL}/connections/microsoft/start`, { cancelWriteUpgrade: true }).then(() => {
        if (scope !== JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane])) return;
        ev.connBusy = false; ev.msWriteConsent = ''; return loadConnections();
      }).catch(ex => {
        if (scope !== JSON.stringify([sessionVersion(), ev.teamId || '', ev.lane])) return;
        ev.connBusy = false; paintConnections(); D.showError('evConnError', errText(ex, 'Could not cancel this publishing approval.'));
      });
      return;
    }
    if (a === 'conn-google-start') return void startGoogleConnect();
    if (a === 'conn-github-app-start') return void startGithubApp();
    if (a === 'conn-github-app-refresh') return void refreshGithubApp(btn.dataset.id || '');
    if (a === 'conn-google-pick') return void pickGoogleProject(btn.dataset.id || '');
    if (a === 'conn-microsoft-approve') return void startMicrosoftConnect('approve');
    if (a === 'conn-microsoft-refresh') return void refreshMicrosoftConnect(btn.dataset.id || '');
  });

  // Back from a provider's page with the browser's Back button, the page can come back from the browser's memory as it
  // was left: the door still turning. Its request finished (the page was opened), so the door comes back.
  window.addEventListener('pageshow', (e) => { if (e.persisted && ev.connBusy) { ev.connBusy = false; ev.connRow = ''; ev.connAct = ''; paintConnections(); } });

  document.addEventListener('change', (e) => {
    const t = e.target.closest?.('[data-env-toggle="domain-renew"]');
    if (t) setRenewal(t.dataset.host || '', !!t.checked, t);
    // Picking a provider redraws the form with that provider's own fields.
    if (e.target.id === 'evConnProvider') {
      ev.connPick = e.target.value || ''; ev.connResult = ''; ev.shopifyStep = ''; ev.supplierSearch = newSupplierSearch();
      if (ev.connPick === 'm:shopify') checkShopifySupplierMode();
      paintConnections(); document.querySelector('[data-conn-field], [data-shippo-email], #evShopifyLabel, #evPrintfulStoreName')?.focus();
    }
    // The archive's GitHub account: read the repositories it can reach and redraw the Repository field for that account.
    if (e.target.id === 'evArcConn') { ev.archivePick = e.target.value || ''; maybeFetchRepos(ev.archivePick); paintArchive(); return; }
    // The repository dropdown: "New repository…" reveals the name box; a repository sets the branch to its default.
    if (e.target.id === 'evArcRepo') {
      const sel = e.target;
      const nr = document.getElementById('evArcNewRow');
      if (nr) nr.hidden = (sel.value !== '__new__');
      if (sel.value === '__new__') document.getElementById('evArcRepoNew')?.focus();
      else { const b = sel.options?.[sel.selectedIndex]?.dataset?.branch; const bi = document.getElementById('evArcBranch'); if (b && bi && (!bi.value || bi.value === 'main')) bi.value = b; }
      return;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'evPrintfulStoreName') { e.preventDefault(); void startPrintfulConnect(); }
    if (e.key === 'Enter' && e.target.id.startsWith('evPrintfulName-')) { e.preventDefault(); void savePrintfulName(e.target.id.slice('evPrintfulName-'.length)); }
    if (e.key === 'Enter' && e.target.id === 'evKeyLabel') { e.preventDefault(); document.querySelector('[data-env-action="key-make"]')?.click(); }
    if (e.key === 'Enter' && e.target.id === 'evShopifyLabel') { e.preventDefault(); document.querySelector('[data-env-action="conn-shopify-continue"]')?.click(); }
    if (e.key === 'Enter' && e.target.id === 'evSupplierQuery') { e.preventDefault(); searchSuppliers(); }
    if (e.key === 'Enter' && e.target.id === 'evSupplierInquiryEmail') { e.preventDefault(); reviewSupplierInquiry(); }
    if (e.key === 'Enter' && e.target.id === 'evRowDelete') { e.preventDefault(); document.querySelector('[data-env-action="data-row-del-go"]')?.click(); }
    if (e.key === 'Enter' && (e.target.id === 'evConnLabel' || e.target.matches?.('[data-conn-field]'))) { e.preventDefault(); document.querySelector('[data-env-action="conn-add"]')?.click(); }
    if (e.key === 'Enter' && e.target.id === 'evDomainHost') { e.preventDefault(); document.querySelector('[data-env-action="domain-add"]')?.click(); }
    if (e.key === 'Enter' && e.target.id === 'evRegHost') { e.preventDefault(); document.querySelector('[data-env-action="domain-reg-check"]')?.click(); }
    if (e.key === 'Enter' && e.target.id === 'evLinkHost') { e.preventDefault(); document.querySelector('[data-env-action="domain-link"]')?.click(); }
  });
}

// Public state for Quark: no tokens, secrets, addresses or credentials.
export function environmentLaneForQuark() {
  return laneChoice();
}

// Refresh only the native connection card after a confirmed Quark operation.
export async function refreshConnectionsFromQuark() {
  const scope={team:ev.teamId,lane:ev.lane};
  const ready=()=>!!document.getElementById('evConnections') && ev.teamId===teamId() && ev.teamId===scope.team && ev.lane===scope.lane && !ev.connBusy && !ev.connConfirming && !ev.connPick && !ev.connArm && !ev.shipArm && ![...document.querySelectorAll('#evConnections input:not([type="checkbox"]):not([type="hidden"]),#evConnections textarea')].some(input=>String(input.value||'').trim());
  if (!ready()) return;
  const result=await D.apiFetch(url(`${ENV_URL}/connections`,{_:Date.now()}));
  if (!ready() || !Array.isArray(result.connections)) return;
  ev.connAccess=connectionAccessMode(result);ev.connections=result.connections;ev.connProviders=result.providers||[];ev.connLimit=Number(result.limit||0);ev.connNote='';paintConnections();
}
