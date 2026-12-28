// src/account/buildsDesk.js
//
// THE BUILDS DESK (2026-09-21). Two sections of the account panel over the same registry:
//
//   My Builds (every customer): what this person published from the Studio, and where each stands. GET v1/builds with the
//   session lists the person's own builds beside the public ones; POST v1/builds/{id}/submit | retract, DELETE v1/builds/{id}.
//
//   Builds (Internal, operators): the queue. Every build on the platform, what waits for review first. GET v1/admin/builds;
//   POST v1/admin/builds/{id}/approve | reject | notify-review.
//
// THE PANEL'S ONE LIST ON BOTH (2026-12-25). Where a build stands comes from one answer (buildStanding): its tag, its group, the
// counts and what may be pressed on it. What a press needs (the question before a build is listed for everyone or removed, the
// reason it goes back with, what changed in it) opens on a line under its row, one at a time, and what the press did, or why
// it was refused, is said there. Nothing reaches everyone, and nothing is removed, on one press.
//
// A module that declares actions for the assistant is marked assistant-ready, the same mark the public board and the Studio
// show.
//
// A MODULE IS ONE PACKAGE WITH ITS VERSIONS INSIDE IT (PO-0239, 2026-12-28; Cameron: "it should be a package, that has the latest
// build as the current ... i do not like what i am seeing in the front end, as far as tracking this, keeping it organized and
// contained, and auditable/ versionable"). My Builds asks the service for packages (GET v1/builds?view=packages) and draws ONE ROW
// for each module, by its version on the board (a module that never reached the board is its newest draft). A next version on its
// way (ready to submit, awaiting review, sent back) is said on a line under the row with its one step. Its versions opens the
// record under the row: every version that was on the board, newest first, each saying what it was made from, and then what is
// not on the board. An earlier version is rolled back to there: it is published again as the NEXT number, so nothing is moved
// and nothing is removed. An older build that never reached the board asks for nothing on the row (seen in the first drawing,
// 2026-12-28: four of them under Reviews, each with the page's loudest button): it is in Its versions, to remove, or to publish
// as the next number. A press inside Its versions asks under its own row there, and the versions stay open after it. A lane that
// does not answer packages yet answers the builds one by one, and they are drawn one by one as before. The platform's queue
// reviews builds, so it stays by build.

import { PRAG_API_BASE } from '../runtime/config.js';
import { esc, countWord } from '../ui/words.js';
import { iconBtn, stateLead, stateIcon, waitingWord, busy, hold } from './cards.js';
import { recordListHtml, listFilter, listView, rowsDrawn } from './recordList.js';
import { watchList, keepSideways, keepKeyboard, sameControl, showAsked, showSaid, litWhileOpen, focusFirst } from './listControls.js';
import { dash, sub, tagOf, withIcons } from './customerLists.js';
import { explainLink } from '../components/explainer.js';

const BUILDS_URL = `${PRAG_API_BASE}/builds`;
const ADMIN_BUILDS_URL = `${PRAG_API_BASE}/admin/builds`;
/** The two lists, by name, for the panel's list controls (listControls.js). */
export const QUEUE_LIST = 'builds-queue', MINE_LIST = 'my-builds';

/* ---------- where a build stands ---------- */

const STANDINGS = {
  draft: ['Not finished', 'is-quiet'], pending: ['Awaiting review', 'is-pending'], published: ['On the board', 'is-verified'],
  rejected: ['Sent back', 'is-bad'], superseded: ['Replaced', 'is-quiet']
};
/**
 * Where a build stands, said once (backend auth/buildsStore.js, THE BUILD CHAIN): a finished build is a ready draft its builder
 * proves on their own environment; submitted it awaits review; approved it is on the board, and the version it replaces steps
 * down. A status this page does not know is never shown as on the board, and nothing is offered on it. In the platform's queue
 * a ready draft asks for nothing: only its builder can submit it (seen on live, 2026-12-25: eight of them in the color of work that waits).
 */
export function buildStanding(b, { operator = false } = {}) {
  const status = String(b?.status || 'draft'), known = STANDINGS[status];
  if (!known) return { state: 'other', word: 'Not on the board', tone: 'is-quiet' };
  return status === 'draft' && b?.ready ? { state: status, word: operator ? 'Not submitted' : 'Ready to submit', tone: operator ? 'is-quiet' : 'is-pending' } : { state: status, word: known[0], tone: known[1] };
}

const GROUPS = { pending: 'Awaiting review', published: 'On the board', rejected: 'Sent back', draft: 'Drafts', other: 'Other', superseded: 'Replaced' };
const QUEUE_ORDER = ['pending', 'published', 'rejected', 'draft', 'other', 'superseded'], MINE_ORDER = ['rejected', 'draft', 'pending', 'published', 'other', 'superseded'];
/** The builds by where they stand: in the queue what waits for review first, and said when nothing does; on My Builds what needs its builder first. */
export function buildGroups(rows, { operator = false } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  return (operator ? QUEUE_ORDER : MINE_ORDER)
    .map(key => ({ key, heading: GROUPS[key], empty: 'Nothing is waiting for review.', rows: list.filter(b => buildStanding(b).state === key) }))
    .filter(g => g.rows.length || (operator && g.key === 'pending' && list.length));
}
const replaced = b => buildStanding(b).state === 'superseded';

/* ---------- a module as a package (PO-0239) ---------- */

/** The builds of a publisher's packages as one list, each knowing its package (`pack`), so a press finds its build as it always has. */
export function packageBuilds(packages) {
  const out = [];
  for (const p of Array.isArray(packages) ? packages : []) for (const b of [...(p?.versions || []), ...(p?.drafts || [])]) out.push({ ...b, mine: true, pack: String(p.packageId || '') });
  return out;
}
/** The one row a package is drawn as: its version on the board; without one, its newest draft. */
export function packageLead(p, rows) {
  const want = p?.current?.buildId || p?.drafts?.[0]?.buildId || p?.versions?.[0]?.buildId || '';
  return (Array.isArray(rows) ? rows : []).find(b => b.pack === p?.packageId && b.buildId === want) || null;
}
const numbersOf = v => String(v || '').split('.').map(x => parseInt(x, 10) || 0);
/** Whether version a comes after version b, part by part (1.10 is after 1.9). */
export function versionAfter(a, b) {
  const x = numbersOf(a), y = numbersOf(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
/** The filter the builds stand on: the current ones, until the replaced ones or all are asked for; with none replaced there is nothing to choose. */
function buildFilter(list, name, filter = '') {
  const some = list.some(b => !replaced(b)) ? 'now' : 'all', asked = filter || listFilter(name, some);
  return list.some(replaced) && ['now', 'past', 'all'].includes(asked) ? asked : some;
}
const groupsInView = (rows, operator, filter) => {
  const list = Array.isArray(rows) ? rows : [], chosen = buildFilter(list, operator ? QUEUE_LIST : MINE_LIST, filter);
  return buildGroups(list, { operator }).filter(g => chosen === 'all' || (g.key === 'superseded') === (chosen === 'past'));
};
/** The builds in view under the filter as it stands, in the order they are drawn: a press on one that is not in view is answered elsewhere. */
export function buildsShown(rows, { operator = false, filter = '' } = {}) {
  return groupsInView(rows, operator, filter).flatMap(g => rowsDrawn(operator ? QUEUE_LIST : MINE_LIST, g));
}

/* ---------- a build's facts ---------- */

const TYPE_LABEL = { module: 'Module', template: 'Template', plugin: 'Plugin', automation: 'Automation', tool: 'Tool' };
const figure = v => (Number(v) || 0).toLocaleString('en-US');
const installs = n => `${figure(n)} ${Number(n) === 1 ? 'install' : 'installs'}`;
function fmtSize(bytes) {
  const n = Number(bytes) || 0;
  // a size and its unit stay on one line
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)}\u00a0MB`;
  if (n >= 1024) return `${Math.round(n / 1024)}\u00a0KB`;
  return `${n}\u00a0B`;
}
// My Builds reads the public list's rows (decision 34: no manifest on a row; the list says assistantReady and, for the
// caller's own, settingsCount); the operator's queue reads v1/admin/builds, the full build with its manifest.
function assistantReady(b) { return b?.assistantReady === true || !!(b?.manifest && Array.isArray(b.manifest.actions) && b.manifest.actions.length); }
function settingsOf(b) { return b?.manifest && Array.isArray(b.manifest.settings) ? b.manifest.settings.length : Number(b?.settingsCount) || 0; }
function buildIdOf(b) { return /^[A-Za-z0-9]{6,40}$/.test(String(b?.buildId || '')) ? String(b.buildId) : ''; }
const versionOf = b => `v${b.version || ''}${Number(b.revision) ? ` · revision ${b.revision}` : ''}`;
const kindOf = b => [TYPE_LABEL[b.type] || 'Build', settingsOf(b) ? countWord(settingsOf(b), 'setting', 'settings') : '', Number(b.size) ? fmtSize(b.size) : '', assistantReady(b) ? 'assistant-ready' : '',
  // a build taken off the board after it was installed: no column has its installs
  Number(b.installs) && !['published', 'superseded'].includes(b.status) ? installs(b.installs) : ''].filter(Boolean).join(' · ');
// the day that matters where it stands: a fact of its own on a card, and under the tag in the list, with a word where the tag does
// not say which day it is. A builder's own rows carry no submittedAt and no reviewedAt; the service writes updatedAt in the same step
const DAY = {
  pending: ['Submitted', 'submitted', b => b.submittedAt || b.updatedAt], published: ['On the board since', 'since', b => b.publishedAt || b.updatedAt], rejected: ['Sent back', '', b => b.reviewedAt || b.updatedAt],
  superseded: ['Replaced', '', b => b.updatedAt], draft: ['Changed', 'changed', b => b.updatedAt || b.createdAt], other: ['Changed', 'changed', b => b.updatedAt || b.createdAt]
};

/**
 * rows: the builds of GET v1/admin/builds (operator) or a person's own of GET v1/builds. h: { fmtDate, icons(b) (none: '', and a
 * group where no build has one has no actions column), under(b) }. In the list what a build does, and what it is, stand on the
 * line under its row: read whole there, where a column of sentences stood out of sight past the buttons.
 */
export function buildsListHtml({ rows, operator = false, filter = '', view = '', h } = {}) {
  const name = operator ? QUEUE_LIST : MINE_LIST, list = Array.isArray(rows) ? rows : [], past = list.filter(replaced).length;
  const tag = b => tagOf(buildStanding(b, { operator })), cards = (view || listView(name)) === 'cards';
  const day = b => { const [, word, of] = DAY[buildStanding(b).state]; return of(b) ? [word, h.fmtDate(of(b))].filter(Boolean).join(' ') : ''; };
  const kind = b => [kindOf(b), h.more ? h.more(b) : ''].filter(Boolean).join(' · ');
  const about = b => `<p class="bd-about">${b.summary ? `${esc(b.summary)} ` : ''}<span>${esc(kind(b))}</span></p>`;
  const columns = key => [
    { head: 'Build', card: false, cell: b => `<span class="ev-label-main">${esc(b.name)}</span>${sub(versionOf(b))}` },
    { head: 'Status', card: false, cell: b => `${tag(b)}${sub(day(b))}` },
    ...(operator ? [{ head: 'Builder', cls: 'ev-label-fill', cell: b => esc(b.handle) || dash }] : []),
    { head: DAY[key][0], table: false, cell: b => (DAY[key][2](b) ? esc(h.fmtDate(DAY[key][2](b))) : dash) },
    ...(['published', 'superseded'].includes(key) ? [{ head: 'Installs', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: b => figure(b.installs) }] : []),
    // on a card its line is long (a package says what it holds): it takes the card's width, as What it does
    { head: 'Kind', table: false, wide: () => true, cell: b => esc(kind(b)) },
    { head: 'What it does', table: false, cell: b => esc(b.summary) || dash }
  ];
  return recordListHtml({
    name, noun: 'builds', view,
    filters: past ? [{ value: 'now', text: 'Current', count: list.length - past }, { value: 'past', text: 'Replaced', count: past }, { value: 'all', text: 'All', count: list.length }] : null, filter: buildFilter(list, name, filter),
    groups: groupsInView(list, operator, filter).map(g => withIcons({ ...g, columns: columns(g.key) }, h.icons)),
    title: b => `${esc(b.name)} <span class="adm-muted">${esc(versionOf(b))}</span>`, marks: tag, under: b => [{ kind: 'about', html: cards ? '' : about(b) }, ...h.under(b)],
    rowCls: b => (replaced(b) ? 'ev-muted-row' : ''), rowAttrs: b => `data-build-row="${esc(buildIdOf(b))}"`
  });
}

/* ---------- what changed in a build ---------- */

/** What changed in a build against the one it replaces (GET v1/builds/{id}/diff): what did, in words, then its files and the lines of their text. */
function diffHtml(d, { fmtDate, texts }) {
  const m = d.manifest || {}, was = d.against, code = x => `<code>${esc(x)}</code>`, note = html => `<p class="adm-note">${html}</p>`;
  const fields = c => Object.keys(c.to || {}).filter(k => JSON.stringify((c.from || {})[k]) !== JSON.stringify(c.to[k])).join(', ');
  const part = (word, p, key) => {
    const added = (p?.added || []).map(code).join(', '), removed = (p?.removed || []).map(code).join(', '), changed = (p?.changed || []).map(c => `${code(c[key])}${fields(c) ? ` <span class="adm-muted">(${esc(fields(c))})</span>` : ''}`).join(', ');
    // a first build has nothing to be added to: what it has is listed as it is
    const said = was ? [added && `added ${added}`, removed && `removed ${removed}`, changed && `changed ${changed}`].filter(Boolean).join('; ') : added;
    return said ? note(`<b>${word}</b> ${said}`) : '';
  };
  const moved = (word, x) => (was && x ? note(`${word}: ${esc(x.from)} → ${esc(x.to)}`) : '');
  const parts = [moved('Name', m.name), moved('Summary', m.summary), part('Settings', m.settings, 'key'), part('Actions', m.actions, 'name'), part('Doors', m.doors, '')].join('');
  const size = ([a, b]) => (a == null ? fmtSize(b) : b == null ? `was ${fmtSize(a)}` : a === b ? fmtSize(b) : `${fmtSize(a)} → ${fmtSize(b)}`);
  const files = recordListHtml({ noun: 'files', groups: [{ rows: d.files || [] }], columns: [
    { head: 'File', clip: true, tip: f => f.path, cell: f => code(f.path) }, { head: 'Change', cell: f => esc(f.change) }, { head: 'Size', headCls: 'adm-num', cls: 'adm-num', cell: f => esc(size(f.size || [null, 0])) }] });
  const text = Object.entries(d.text || {}).map(([path, t]) => (t.tooLarge
    ? `<p class="adm-muted">${esc(path)}: too large to show line by line (${figure(t.linesA)} → ${figure(t.linesB)} lines).</p>`
    : `<details data-build-text="${esc(path)}"${texts.has(path) ? ' open' : ''}><summary>${code(path)}: +${figure(t.added)} −${figure(t.removed)} lines</summary><pre class="bd-diff">${(t.hunks || []).map(x => x.lines.map(l => `<span class="${l[0] === '+' ? 'is-add' : l[0] === '-' ? 'is-del' : ''}">${esc(l)}</span>`).join('\n')).join('\n…\n')}</pre></details>`)).join('');
  return `${was
    ? note(`Revision ${esc(d.revision)}: v${esc(d.version)} against v${esc(was.version)}, listed ${esc(fmtDate(was.publishedAt))}${Number(was.installs) ? `, ${installs(was.installs)}` : ''}.`)
    : note('The first build of this module: there is nothing on the board to compare it with.')}${parts || (was ? note('Its name, summary, settings, actions and doors are the same.') : '')}${files}${text}`;
}

/* ---------- a page of builds ---------- */

const OUT = { 'approve-yes': 'Approving…', 'reject-send': 'Sending it back…', 'notify-review': 'Sending the review email…', submit: 'Submitting for review…', 'submit-yes': 'Putting it on the board…', retract: 'Taking it out of review…', 'remove-yes': 'Removing…', 'rollback-yes': 'Publishing it as the next version…' };
const FAILED = { 'approve-yes': 'Could not approve it.', 'reject-send': 'Could not send it back.', 'notify-review': 'Could not send the review email.', submit: 'Could not submit it.', 'submit-yes': 'Could not put it on the board.', retract: 'Could not take it out of review.', 'remove-yes': 'Could not remove it.', 'rollback-yes': 'Could not publish it as the next version.' };

/** One of the two pages. `id` names its elements, `url` its list, `rowsOf` takes the page's rows from the answer, `none` is what an empty page says. */
async function buildsPage(main, D, { operator, id, url, title, none, rowsOf }) {
  const cls = operator ? 'adm' : 'acct', name = operator ? QUEUE_LIST : MINE_LIST;
  main.innerHTML = `
    <header class="${cls}-sec-head"><h2 class="${cls}-sec-title">${title}</h2><div class="ev-actions">${iconBtn({ builds: 'refresh' }, 'refresh', 'Refresh', `id="${id}Refresh"`)}</div></header>
    <p class="${cls}-error" id="${id}Error" role="alert" hidden></p>
    <div id="${id}Body"><p class="${operator ? 'adm-note' : 'acct-loading'}">Loading…</p></div>
  `;
  const host = document.getElementById(`${id}Body`), refresh = document.getElementById(`${id}Refresh`), errorId = `${id}Error`;
  // the rows as last read; the one line open under a row; what the last press did; the press that is out; the reasons as typed
  // packs: the publisher's packages when the service answers them (My Builds); rows then holds every build of them
  // open: { what, key, own, texts } and, in a package, pack (its id) and hist (the press came from inside Its versions)
  const s = { rows: null, packs: null, reviewEmail: false, open: null, said: null, out: null, turn: 0, reasons: new Map() };
  // an operator's own build is not reviewed: the service puts it on the board the moment it is submitted
  const atOnce = !operator && D.isAdmin?.() === true;

  const build = key => (key ? (s.rows || []).find(b => buildIdOf(b) === key) : null) || null;
  const isOpen = (what, key, inVersions = false) => s.open?.what === what && s.open.key === key && !!s.open.hist === inVersions;
  /* a build's package, the row a package is drawn as, and the rows on the page: one for each package, or every build where there are none */
  const packOf = b => (b && s.packs ? s.packs.find(p => p.packageId === b.pack) : null) || null;
  const leadOf = p => packageLead(p, s.rows || []);
  const leadKeyOf = key => { const p = packOf(build(key)); return p ? buildIdOf(leadOf(p)) : key; };
  const drawn = () => (s.packs ? s.packs.map(leadOf).filter(Boolean) : s.rows || []);
  /** The newest version on a package's record, when it has passed this build's number (the number is not after it): versions only go forward. */
  const passedBy = b => { const p = packOf(b), top = p && (p.versions || []).filter(v => v.buildId !== b.buildId)[0]; return top && !versionAfter(b.version, top.version) ? top : null; };
  /** Whether a package's versions are open under its row: asked for, or a question inside them is. */
  const versionsShown = p => !!p && s.open?.pack === p.packageId && (s.open.what === 'history' || !!s.open.hist);
  /** The line a question inside a package's versions gives way to once it is answered or put away: the versions themselves, while it has more than one build. */
  const versionsLine = id => { const p = (s.packs || []).find(x => x.packageId === id), lead = p ? leadOf(p) : null; return lead && presses(lead).includes('history') ? { what: 'history', key: buildIdOf(lead), pack: id, texts: new Set() } : null; };
  /** A build of a package that is the next version on its way: in review, or a draft or a sent-back build whose number is after the newest on record. */
  const onItsWay = b => { const { state } = buildStanding(b); return state === 'pending' || (['draft', 'rejected'].includes(state) && !passedBy(b)); };
  /** What may be pressed on a build, from where it stands: its icons, the lines under it and the press itself ask here. */
  const presses = b => {
    const { state } = buildStanding(b);
    if (!buildIdOf(b)) return [];
    // taken off for data it carried: the service refuses to review it or list it as it is (BUILD_CARRIES_DATA), and its reason says what to do instead
    const held = b.heldFor === 'data';
    if (operator) return state === 'pending' ? ['diff', 'approve', 'reject', ...(s.reviewEmail ? ['notify-review'] : [])] : state === 'rejected' ? ['diff', ...(held ? [] : ['approve'])] : [];
    const p = packOf(b);
    // a build whose number is not after the newest on record reaches the board as the next number (the service refuses it as it is: VERSION_USED)
    const send = p && passedBy(b) ? 'rollback' : 'submit';
    const own = state === 'pending' ? ['diff', 'retract', 'remove'] : state === 'rejected' || state === 'draft' ? [...(!held && (state === 'rejected' || b.ready) ? [send] : []), 'remove'] : [];
    if (!p) return own;
    // inside a package: an earlier version is rolled back to, and the package's own row opens its versions
    const here = state === 'superseded' && !held ? ['rollback'] : own;
    return buildIdOf(leadOf(p)) === buildIdOf(b) && (p.versions || []).length + (p.drafts || []).length > 1 ? [...here, 'history'] : here;
  };
  /** The version on the board that this one takes the place of: the same module of the same builder. */
  const replacedBy = b => {
    const p = packOf(b);
    if (p) return p.current && p.current.buildId !== b.buildId ? build(p.current.buildId) : null;
    return (s.rows || []).find(x => x !== b && buildStanding(x).state === 'published' && (operator ? !!b.lineage && x.lineage === b.lineage : !!b.moduleId && x.moduleId === b.moduleId)) || null;
  };
  const ids = () => buildsShown(drawn(), { operator }).map(buildIdOf);

  /* what is drawn */
  const how = (action, key) => ({ out: s.out?.action === action && s.out.key === key, busyWord: s.out ? OUT[s.out.action] : '', waiting: s.out ? waitingWord(OUT[s.out.action]) : '' });
  const at = b => `data-id="${esc(buildIdOf(b))}"`;
  const icons = b => {
    const may = presses(b), key = buildIdOf(b);
    return [
      may.includes('diff') ? litWhileOpen(isOpen('diff', key), stateIcon({ build: 'diff' }, 'eye', 'What changed against the version on the board', how('diff', key), at(b))) : '',
      may.includes('approve') ? litWhileOpen(isOpen('approve', key), stateIcon({ build: 'approve' }, 'checkCircle', 'Approve: list it for everyone', how('approve', key), at(b))) : '',
      may.includes('reject') ? litWhileOpen(isOpen('reject', key), stateIcon({ build: 'reject' }, 'xCircle', 'Reject: send it back with a reason the builder reads', how('reject', key), at(b), 'is-risky')) : '',
      may.includes('notify-review') ? stateIcon({ build: 'notify-review' }, 'mail', 'Send review email to the configured reviewers', how('notify-review', key), at(b)) : '',
      may.includes('history') ? litWhileOpen(versionsShown(packOf(b)), stateIcon({ build: 'history' }, 'clock', 'Its versions: every one on record, and what is not on the board', how('history', key), at(b))) : '',
      may.includes('retract') ? stateIcon({ build: 'retract' }, 'undo', 'Retract the review request', how('retract', key), at(b)) : '',
      may.includes('remove') ? litWhileOpen(isOpen('remove', key), stateIcon({ build: 'remove' }, 'trash', 'Remove this build and its files', how('remove', key), at(b), 'is-risky')) : ''
    ].join('');
  };
  /** A question with its two answers: the one that does it, and the one that changes nothing. `html` is already escaped. */
  const askHtml = (b, html, yes, no) => `<div class="ev-conn-needs">${html}</div><span class="act-row is-asking">${yes}${stateLead({ build: 'line-close' }, 'x', no, how('line-close', buildIdOf(b)), at(b))}</span>`;
  const openHtml = b => {
    const key = buildIdOf(b), what = s.open?.key === key ? s.open.what : '', named = `<strong>${esc(b.name)}</strong> v${esc(b.version)}`, old = replacedBy(b);
    const instead = old ? ` It takes the place of v${esc(old.version)}.${Number(old.installs) ? ` Whoever installed that version (${installs(old.installs)}) keeps it.` : ''}` : '';
    if (what === 'diff') return `<div class="bd-diff-box">${s.open.error ? `<p class="acct-error" role="alert">${esc(s.open.error)}</p>` : s.open.diff ? diffHtml(s.open.diff, { fmtDate: D.fmtDate, texts: s.open.texts }) : '<p class="adm-note" role="status">Reading the changes…</p>'}</div>`;
    if (what === 'approve') return askHtml(b, `List ${named} on the board for everyone?${instead}`, stateLead({ build: 'approve-yes' }, 'checkCircle', 'Approve', how('approve-yes', key), at(b), 'btn-primary'), 'Not now');
    if (what === 'submit') return askHtml(b, `Put ${named} on the board for everyone now? A build of your own is not reviewed first.${instead}`, stateLead({ build: 'submit-yes' }, 'upload', 'Put it on the board', how('submit-yes', key), at(b), 'btn-primary'), 'Not now');
    // a build that is ready may be installed in its builder's own environment, and every publish of a site reads its files again (the Studio's publish.js)
    if (what === 'remove') return askHtml(b, `Remove ${named} and its files? This can't be undone.${buildStanding(b).state === 'pending' ? ' It is taken out of review too.' : ''}${packOf(b) && Number(b.installs) ? ` It is installed ${figure(b.installs)} ${Number(b.installs) === 1 ? 'time' : 'times'}.` : ''}${b.type === 'module' && b.ready ? ' A site of yours that has it installed may not publish again until you take it off.' : ''}`, stateLead({ build: 'remove-yes' }, 'trash', 'Remove it', how('remove-yes', key), at(b), 'is-danger'), 'Keep it');
    if (what === 'rollback') {
      const p = packOf(b), on = p?.current, top = passedBy(b), next = `<strong>v${esc(p?.next || '')}</strong>`, first = atOnce ? '' : ' It is reviewed first, as every version is.';
      const yes = stateLead({ build: 'rollback-yes' }, 'upload', `Publish it as v${p?.next || ''}`, how('rollback-yes', key), at(b), 'btn-primary');
      // an earlier version, published again; or a draft whose own number cannot go on the board
      if (buildStanding(b).state === 'superseded') return askHtml(b, `Publish ${named} again as ${next}?${on ? ` It goes on the board in place of v${esc(on.version)}, which stays in the history behind it.` : ''} Nothing is moved or removed.${first}`, yes, 'Not now');
      return askHtml(b, `Put ${named} on the board as ${next}?${top ? ` Its own number is not after v${esc(top.version)}, the newest on record, and versions only go forward.` : ''}${on ? ` It takes the place of v${esc(on.version)} under the name on the board, ${esc(on.name)}.` : ''} This draft stays as it is.${first}`, yes, 'Not now');
    }
    if (what === 'reject') return `<div class="ev-conn-needs">Send ${named} back to its builder? They read your reason, up to 300 characters, on their My Builds page.</div>
      <div class="tm-inline-edit bd-reason is-asking"><input class="acct-input" type="text" id="bdReason-${key}" data-build-reason="${key}" maxlength="300" value="${esc(s.reasons.get(key) || '')}" placeholder="Why it is sent back" aria-label="Why it is sent back" autocomplete="off"${s.out ? ' disabled' : ''} /><span class="act-row">${stateLead({ build: 'reject-send' }, 'send', 'Send it back', how('reject-send', key), at(b), 'btn-primary')}${stateLead({ build: 'line-close' }, 'x', 'Cancel', how('line-close', key), at(b))}</span></div>`;
    return '';
  };
  const stepHtml = b => {
    const key = buildIdOf(b);
    // a question under the row stands alone until it is answered
    if (presses(b).includes('rollback') && buildStanding(b).state !== 'superseded' && s.open?.key !== key) {
      const p = packOf(b), top = passedBy(b);
      return `<div class="ev-conn-needs">Its number is not after v${esc(top.version)}, the newest on record, so it goes on the board as v${esc(p.next)}.</div><span class="act-row">${stateLead({ build: 'rollback' }, 'upload', `Put it on the board as v${p.next}`, how('rollback', key), at(b), 'btn-primary')}</span>`;
    }
    if (!presses(b).includes('submit') || s.open?.key === key) return '';
    // a build's files are settled when it is finished (the service takes no file after that): sent again, it is the same build
    const same = buildStanding(b).state === 'rejected' ? '<div class="ev-conn-needs">This sends the same files again. To send a corrected version, publish it from the Studio.</div>' : '';
    return `${same}<span class="act-row">${atOnce ? stateLead({ build: 'submit' }, 'upload', 'Put it on the board', how('submit', key), at(b), 'btn-primary') : stateLead({ build: 'submit' }, 'upload', 'Submit for review', how('submit', key), at(b), 'btn-primary')}</span>`;
  };
  /** Under the row of a module that is on the board: its next version on the way, with the one step it waits for. An older build asks for nothing here. */
  const nextHtml = (p, lead) => {
    if (!p.current || buildIdOf(lead) !== p.current.buildId) return '';
    const d = (p.drafts || []).map(x => build(x.buildId)).find(x => x && onItsWay(x));
    // its own question stands under the row in its place
    if (!d || (s.open?.key === buildIdOf(d) && !s.open.hist)) return '';
    const key = buildIdOf(d), may = presses(d), { state } = buildStanding(d), named = `v${esc(d.version)}${d.name !== lead.name ? `, named ${esc(d.name)},` : ''}`;
    const words = state === 'pending' ? `${named} is awaiting review.`
      : state === 'rejected' ? `${named} was sent back. ${d.reason ? `Reason: ${esc(d.reason)}` : 'No reason was given.'}`
      : d.ready ? `${named} is ready to submit.` : `${named} is not finished: not every file arrived. Publish it again from the Studio, then remove this one.`;
    const step = may.includes('submit') ? stateLead({ build: 'submit' }, 'upload', atOnce ? 'Put it on the board' : 'Submit for review', how('submit', key), at(d), 'btn-primary')
      : may.includes('retract') ? stateLead({ build: 'retract' }, 'undo', 'Retract', how('retract', key), at(d)) : '';
    return `<div class="ev-conn-needs">${words}</div>${step ? `<span class="act-row">${step}</span>` : ''}`;
  };
  /**
   * A package's record, under its row: every version that was on the board, newest first, each saying what it was made from;
   * then what is not on the board. Its Actions column holds the page's icons alone, as the list it is part of does (a worded
   * button there covers a narrow frame: css/views/admin.css), each saying what it does in its tip. What a press asks opens
   * under its own row here.
   */
  const historyHtml = p => {
    const lead = leadOf(p), rowsOf = list => (list || []).map(x => build(x.buildId)).filter(Boolean);
    // an older build that never reached the board is not work that waits: quiet, as a finished draft is in the platform's queue
    const standing = b => (buildStanding(b).state === 'draft' && b.ready && passedBy(b) ? { state: 'draft', word: 'Draft', tone: 'is-quiet' } : buildStanding(b));
    const when = b => { const [, word, of] = DAY[buildStanding(b).state]; return of(b) ? [word, D.fmtDate(of(b))].filter(Boolean).join(' ') : ''; };
    // what a version was made from: an earlier version, or a draft that never had the number
    const madeFrom = b => { if (!b.from) return ''; const of = build(b.from.buildId), draft = of && !['published', 'superseded'].includes(buildStanding(of).state); return `made from ${draft ? 'the draft ' : ''}v${b.from.version}${of && of.name !== b.name ? `, ${of.name}` : ''}`; };
    const acts = b => {
      // the row above is this build already: what may be pressed on it is there
      if (b === lead) return '';
      const key = buildIdOf(b), can = presses(b), old = buildStanding(b).state === 'superseded', here = `${at(b)} data-in="versions"`;
      return [
        can.includes('diff') ? litWhileOpen(isOpen('diff', key, true), stateIcon({ build: 'diff' }, 'eye', 'What changed against the version on the board', how('diff', key), here)) : '',
        can.includes('rollback') && old ? litWhileOpen(isOpen('rollback', key, true), stateIcon({ build: 'rollback' }, 'restore', 'Roll back to this version', how('rollback', key), here)) : '',
        can.includes('submit') ? litWhileOpen(isOpen('submit', key, true), stateIcon({ build: 'submit' }, 'upload', atOnce ? 'Put it on the board' : 'Submit for review', how('submit', key), here)) : '',
        can.includes('rollback') && !old ? litWhileOpen(isOpen('rollback', key, true), stateIcon({ build: 'rollback' }, 'upload', atOnce ? `Put it on the board as v${p.next}` : `Submit it for review as v${p.next}`, how('rollback', key), here)) : '',
        can.includes('retract') ? stateIcon({ build: 'retract' }, 'undo', 'Retract the review request', how('retract', key), here) : '',
        can.includes('remove') ? litWhileOpen(isOpen('remove', key, true), stateIcon({ build: 'remove' }, 'trash', 'Remove this build and its files', how('remove', key), here, 'is-risky')) : ''
      ].join('');
    };
    const lines = b => {
      const key = buildIdOf(b), { state } = buildStanding(b), mine = b !== lead;
      return [
        { kind: 'reason', html: mine && state === 'rejected' ? `<div class="ev-conn-needs">${b.reason ? `Reason: ${esc(b.reason)}` : 'No reason was given.'}</div>` : '' },
        { kind: 'needs', html: mine && state === 'draft' && !b.ready ? '<div class="ev-conn-needs">Not every file arrived. Publish it again from the Studio, then remove this one.</div>' : '' },
        { kind: 'open', html: s.open?.hist && s.open.key === key ? openHtml(b) : '' }
      ];
    };
    const columns = [
      { head: 'Version', cell: b => `<span class="ev-label-main">v${esc(b.version)}</span>${sub(madeFrom(b))}${b.name !== p.name ? sub(b.name) : ''}` },
      { head: 'Status', cell: b => `${tagOf(standing(b))}${sub(when(b))}` },
      { head: 'Installs', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: b => figure(b.installs) }];
    return `<div class="bd-diff-box bd-history">${recordListHtml({ noun: 'versions', columns, actions: b => `<span class="act-row">${acts(b)}</span>`, under: lines, rowAttrs: b => `data-build-version="${esc(buildIdOf(b))}"`, groups: [
      { key: 'record', heading: 'Versions on record', rows: rowsOf(p.versions), empty: 'No version has reached the board yet.' },
      ...((p.drafts || []).length ? [{ key: 'rest', heading: 'Not on the board', rows: rowsOf(p.drafts) }] : [])] })}</div>`;
  };
  /** What the last press did. Where it cannot stand under its own build it says which build it is about. */
  const saidHtml = () => {
    const { at: place, key, named, text, bad } = s.said;
    return `<p data-said tabindex="-1" class="${bad ? 'acct-error' : 'acct-card-note ev-note'}" role="${bad ? 'alert' : 'status'}">${esc(place === key || text.includes(named) ? text : `${named}: ${text}`)}</p>`;
  };
  /** What stands under a build: why it was sent back, what it needs, its next step, what an icon opened, and what the last press did. */
  const under = b => {
    const { state } = buildStanding(b), key = buildIdOf(b), why = b.reason ? `Reason: ${esc(b.reason)}` : operator ? '' : 'No reason was given.';
    // in a package: a question asked from the row itself (its own icons, its next version's step) stands under the row
    const pack = packOf(b), asked = pack && s.open && !s.open.hist && s.open.what !== 'history' && packOf(build(s.open.key)) === pack ? build(s.open.key) : null;
    return [
      { kind: 'reason', html: state === 'rejected' && why ? `<div class="ev-conn-needs">${why}</div>` : '' },
      { kind: 'needs', html: !operator && state === 'draft' && !b.ready ? '<div class="ev-conn-needs">Not every file arrived. Publish it again from the Studio, then remove this one.</div>' : '' },
      { kind: 'steps', html: stepHtml(b) },
      ...(pack ? [{ kind: 'next', html: nextHtml(pack, b) }, { kind: 'open', html: asked ? openHtml(asked) : '' }] : [{ kind: 'open', html: openHtml(b) }]),
      { kind: 'said', html: s.said?.at && s.said.at === key ? saidHtml() : '' },
      { kind: 'history', html: pack && versionsShown(pack) ? historyHtml(pack) : '' }
    ];
  };
  const paint = () => {
    if (!s.rows) return;
    // a line whose build stands elsewhere by now (its question answered, decided by someone else, removed) closes
    // inside a package's versions the versions stay: the question is the line that closes
    if (s.open && !presses(build(s.open.key)).includes(s.open.what)) s.open = s.open.pack ? versionsLine(s.open.pack) : null;
    // an answer stands under its build; under the one next to it when the build is gone; else above the list
    // in a package: under the package's row, whichever of its builds the press was on
    if (s.said) { const shown = ids(), p = s.said.pack ? (s.packs || []).find(x => x.packageId === s.said.pack) : null; s.said.at = [p ? buildIdOf(leadOf(p)) : '', s.said.key, s.said.beside].find(x => x && shown.includes(x)) || ''; }
    // what a package holds beside its row's own version, said with its kind
    const more = b => { const p = packOf(b); if (!p) return ''; const n = (p.versions || []).length, d = (p.drafts || []).filter(x => x.buildId !== b.buildId).length; return [n > 1 ? `${n} versions on record` : '', d ? `${d} not on the board` : ''].filter(Boolean).join(' · '); };
    const draw = () => { host.innerHTML = `${s.said && !s.said.at ? saidHtml() : ''}${s.rows.length ? buildsListHtml({ rows: drawn(), operator, h: { fmtDate: D.fmtDate, icons, under, more } }) : `<p class="${cls}-empty">${none}</p>`}`; };
    keepSideways(host, () => keepKeyboard(host, draw));
    if (s.said && !s.said.shown) { s.said.shown = true; showSaid(host.querySelector('[data-said]')); }
  };

  /* the line under a row */
  const openLine = (what, key, control, inVersions = false) => {
    if (isOpen(what, key, inVersions)) return closeLine();
    const p = packOf(build(key));
    s.open = { what, key, own: sameControl(control), texts: new Set(), ...(p && (what === 'history' || inVersions) ? { pack: p.packageId, hist: inVersions } : {}) }; s.said = null;
    paint();
    showAsked(host);
    // the keyboard lands in the reason, in a question on the answer that changes nothing
    focusFirst(host, ['.is-asking input', '.is-asking [data-build-action="line-close"]', s.open?.own]);
    if (what === 'diff') readDiff(s.open);
  };
  // a question inside a package's versions gives way to the versions; anything else closes
  const closeLine = () => { const own = s.open?.own; s.open = s.open?.hist ? versionsLine(s.open.pack) : null; paint(); focusFirst(host, [own]); };
  const readDiff = async (line) => {
    try { line.diff = await D.apiFetch(`${BUILDS_URL}/${encodeURIComponent(line.key)}/diff`); }
    catch (ex) { line.error = words(ex, 'Could not read the changes.'); }
    if (s.open === line) paint();   // closed, or another opened, while it was read: there is nothing to draw it in
  };

  /* the reads and the presses */
  const words = (ex, fallback) => (ex?.sessionInvalidated ? '' : ex?.data?.error || D.friendlyError(ex, fallback));
  /** The list as the service has it now. False when it could not be read; an answer that a newer read has overtaken is dropped. */
  const read = async () => {
    const turn = ++s.turn;
    try {
      const d = await D.apiFetch(url);
      if (!host.isConnected || turn !== s.turn) return false;
      // a publisher's own modules come as packages (PO-0239); a lane that does not have them yet answers the builds one by one
      if (!operator && Array.isArray(d.packages)) { s.packs = d.packages; s.rows = packageBuilds(d.packages); } else { s.packs = null; s.rows = rowsOf(d); }
      s.reviewEmail = d.reviewEmail === true;
      D.showError(errorId, '');
      return true;
    } catch (ex) {
      if (!host.isConnected || turn !== s.turn) return false;
      const refused = ex?.status >= 400 && ex.status < 500 && ex.status !== 429;
      if (s.rows && !refused) { D.showError(errorId, 'The builds could not be read again, so what is below may be out of date.'); return false; }
      // refused, or never read: nothing of the list stays on the page
      s.rows = null; s.packs = null; s.open = null; s.said = null; host.innerHTML = '';
      if (operator && ex?.status === 404) host.innerHTML = '<p class="adm-empty">The builds routes are not on this lane yet.</p>';
      else D.showError(errorId, D.friendlyError(ex, operator ? 'Could not load the builds.' : 'Could not load your builds.'));
      return false;
    }
  };
  const load = async () => {
    const done = busy(refresh, 'Loading…');
    try { await read(); } finally { done(); }
    paint();
  };
  const SEND = {
    'approve-yes': key => [`${ADMIN_BUILDS_URL}/${key}/approve`, {}], 'reject-send': (key, reason) => [`${ADMIN_BUILDS_URL}/${key}/reject`, { reason }], 'notify-review': key => [`${ADMIN_BUILDS_URL}/${key}/notify-review`, {}],
    submit: key => [`${BUILDS_URL}/${key}/submit`, {}], 'submit-yes': key => [`${BUILDS_URL}/${key}/submit`, {}], retract: key => [`${BUILDS_URL}/${key}/retract`, {}], 'remove-yes': key => [`${BUILDS_URL}/${key}`, null],
    'rollback-yes': key => [`${BUILDS_URL}/${key}/rollback`, {}]
  };
  /** What a press did, in words, from the service's answer. */
  const didWords = (action, b, old, d) => {
    const named = `${b.name} v${b.version}`, listed = `${named} is on the board for everyone${old ? `, in place of v${old.version}` : ''}.`;
    if (action === 'approve-yes') return `Approved. ${listed}`;
    if (action === 'reject-send') return 'Sent back. The builder reads the reason on their My Builds page.';
    if (action === 'notify-review') return 'The review email is sent to the configured reviewers. The build is still awaiting review.';
    if (action === 'retract') return 'Taken out of review. It is a draft again; submit it when it is ready.';
    if (action === 'remove-yes') return `${named} and its files are removed.`;
    if (action === 'rollback-yes') {
      // said of the build that was pressed, by its own name and number, with the number it now carries
      const made = d?.build || {}, renamed = made.name && made.name !== b.name ? `, named ${made.name}` : '';
      return made.status === 'published' ? `${named} is on the board for everyone as v${made.version}${renamed}${old ? `, in place of v${old.version}, which stays in the history` : ''}.`
        : `${named} is submitted for review as v${made.version}${renamed}. It goes on the board once it is approved${old ? `; v${old.version} stays there until then` : ''}.`;
    }
    return d?.build?.status === 'published' ? listed : 'Submitted for review. You can retract it until it is decided.';
  };
  const act = async (action, b) => {
    const key = buildIdOf(b), named = `${b.name} v${b.version}`, old = replacedBy(b), from = s.open, pack = packOf(b)?.packageId || '', shown = ids(), n = shown.indexOf(pack ? leadKeyOf(key) : key), reason = String(s.reasons.get(key) || '').trim();
    if (action === 'reject-send' && !reason) {
      s.said = { key, named, text: 'Write the reason first; the builder reads it.', bad: true };
      paint(); focusFirst(host, ['.is-asking input']);
      return;
    }
    const byKeys = !!document.activeElement?.matches?.(':focus-visible');
    s.out = { action, key }; s.said = null;
    const free = hold([refresh], waitingWord(OUT[action]));
    paint();
    // on cards there is no row next to it for an answer to stand under
    const said = { key, named, pack, beside: listView(name) === 'cards' || n < 0 ? '' : shown[n - 1] || shown[n + 1] || '' };
    try {
      const [to, body] = SEND[action](encodeURIComponent(key), reason), d = await D.apiFetch(to, body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'DELETE' });
      said.text = didWords(action, b, old, d);
      // the row as the answer has it, should the list not be read after it
      if (action !== 'rollback-yes') s.rows = action === 'remove-yes' ? s.rows.filter(x => x !== b) : s.rows.map(x => (x === b && d?.build ? { ...b, ...d.build } : x));
      if (action === 'reject-send') s.reasons.delete(key);
    } catch (ex) { said.text = words(ex, FAILED[action]); said.bad = true; }
    // read again either way: a build it replaced has stepped down, or someone else decided it first
    const again = host.isConnected && await read();
    s.out = null; free();
    if (!host.isConnected || !s.rows) return;
    // a roll back leaves the version it was made from as it stood: its question is answered, and closes
    if (action === 'rollback-yes' && !said.bad && s.open?.key === key && s.open.what === 'rollback') s.open = s.open.hist ? versionsLine(s.open.pack) : null;
    if (said.bad && again) said.text = build(key) ? said.text.replace(/Refresh the Builds desk\.$/, 'The list is read again.') : `${named} is no longer here: it was removed since this list was read.`;
    s.said = said.text ? said : null;
    paint();
    if (byKeys) focusFirst(host, [from?.own, '[data-said]']);
  };

  host.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-build-action]');
    if (!btn || btn.disabled || s.out) return;
    const action = btn.dataset.buildAction, b = build(btn.dataset.id);
    if (!b) return;
    if (action === 'line-close') return void closeLine();
    // the versions' own icon puts them away, with whatever is asked inside them
    if (action === 'history' && versionsShown(packOf(b))) { s.open = null; paint(); return void focusFirst(host, [sameControl(btn)]); }
    if (['diff', 'approve', 'reject', 'remove', 'history', 'rollback'].includes(action) || (action === 'submit' && atOnce)) return void openLine(action, buildIdOf(b), btn, btn.dataset.in === 'versions');
    act(action, b);
  });
  host.addEventListener('input', (e) => { const key = e.target.dataset?.buildReason; if (key) s.reasons.set(key, e.target.value); });
  host.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset?.buildReason) return;
    e.preventDefault();
    host.querySelector('[data-build-action="reject-send"]')?.click();
  });
  // a file's text opened in What changed stays open when the page is drawn again (toggle does not bubble)
  host.addEventListener('toggle', (e) => { const path = e.target.dataset?.buildText; if (path && s.open?.texts) s.open.texts[e.target.hasAttribute('open') ? 'add' : 'delete'](path); }, true);
  refresh.addEventListener('click', () => { if (refresh.disabled || s.out) return; s.said = null; load(); });
  watchList(name, paint);
  await load();
}

/** Internal: every build, what waits for review first, with Approve, Reject and the review email. */
export async function renderBuildsQueue(main, deps) {
  await buildsPage(main, deps, {
    operator: true, id: 'bq', url: ADMIN_BUILDS_URL, title: `Builds ${explainLink('builds-review', 'How the board works')}`,
    none: "Nothing published yet. Publish a web app as a module from the Studio's Export menu.", rowsOf: d => d.builds || []
  });
}

/** A customer's own builds: where each stands, Submit for review, Retract and Remove. */
export async function renderMyBuilds(main, deps) {
  await buildsPage(main, deps, {
    operator: false, id: 'mb', url: `${BUILDS_URL}?view=packages`, title: `My Builds ${explainLink('my-builds', 'How this works')}`,
    none: 'Nothing yet. In the Studio, open a web app and choose Export, Publish as a module.',
    // the list marks the caller's own rows (mine); publisherUserId is how a list from before decision 34 said it
    rowsOf: d => { const me = deps.cachedPing()?.user; return (d.builds || []).filter(b => b.mine === true || (me && (String(b.publisherUserId || '') === String(me.userId || me.rowKey || me.id || '') || b.status !== 'published'))); }
  });
}
