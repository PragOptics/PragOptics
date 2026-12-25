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
  const about = b => `<p class="bd-about">${b.summary ? `${esc(b.summary)} ` : ''}<span>${esc(kindOf(b))}</span></p>`;
  const columns = key => [
    { head: 'Build', card: false, cell: b => `<span class="ev-label-main">${esc(b.name)}</span>${sub(versionOf(b))}` },
    { head: 'Status', card: false, cell: b => `${tag(b)}${sub(day(b))}` },
    ...(operator ? [{ head: 'Builder', cls: 'ev-label-fill', cell: b => esc(b.handle) || dash }] : []),
    { head: DAY[key][0], table: false, cell: b => (DAY[key][2](b) ? esc(h.fmtDate(DAY[key][2](b))) : dash) },
    ...(['published', 'superseded'].includes(key) ? [{ head: 'Installs', headCls: 'adm-num', cls: 'ev-label-number adm-num', cell: b => figure(b.installs) }] : []),
    { head: 'Kind', table: false, cell: b => esc(kindOf(b)) },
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

const OUT = { 'approve-yes': 'Approving…', 'reject-send': 'Sending it back…', 'notify-review': 'Sending the review email…', submit: 'Submitting for review…', 'submit-yes': 'Putting it on the board…', retract: 'Taking it out of review…', 'remove-yes': 'Removing…' };
const FAILED = { 'approve-yes': 'Could not approve it.', 'reject-send': 'Could not send it back.', 'notify-review': 'Could not send the review email.', submit: 'Could not submit it.', 'submit-yes': 'Could not put it on the board.', retract: 'Could not take it out of review.', 'remove-yes': 'Could not remove it.' };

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
  const s = { rows: null, reviewEmail: false, open: null, said: null, out: null, turn: 0, reasons: new Map() };
  // an operator's own build is not reviewed: the service puts it on the board the moment it is submitted
  const atOnce = !operator && D.isAdmin?.() === true;

  const build = key => (key ? (s.rows || []).find(b => buildIdOf(b) === key) : null) || null;
  const isOpen = (what, key) => s.open?.what === what && s.open.key === key;
  /** What may be pressed on a build, from where it stands: its icons, the lines under it and the press itself ask here. */
  const presses = b => {
    const { state } = buildStanding(b);
    if (!buildIdOf(b)) return [];
    // taken off for data it carried: the service refuses to review it or list it as it is (BUILD_CARRIES_DATA), and its reason says what to do instead
    const held = b.heldFor === 'data';
    if (operator) return state === 'pending' ? ['diff', 'approve', 'reject', ...(s.reviewEmail ? ['notify-review'] : [])] : state === 'rejected' ? ['diff', ...(held ? [] : ['approve'])] : [];
    return state === 'pending' ? ['diff', 'retract', 'remove'] : state === 'rejected' || state === 'draft' ? [...(!held && (state === 'rejected' || b.ready) ? ['submit'] : []), 'remove'] : [];
  };
  /** The version on the board that this one takes the place of: the same module of the same builder. */
  const replacedBy = b => (s.rows || []).find(x => x !== b && buildStanding(x).state === 'published' && (operator ? !!b.lineage && x.lineage === b.lineage : !!b.moduleId && x.moduleId === b.moduleId)) || null;
  const ids = () => buildsShown(s.rows || [], { operator }).map(buildIdOf);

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
    if (what === 'remove') return askHtml(b, `Remove ${named} and its files? This can't be undone.${buildStanding(b).state === 'pending' ? ' It is taken out of review too.' : ''}${b.type === 'module' && b.ready ? ' A site of yours that has it installed may not publish again until you take it off.' : ''}`, stateLead({ build: 'remove-yes' }, 'trash', 'Remove it', how('remove-yes', key), at(b), 'is-danger'), 'Keep it');
    if (what === 'reject') return `<div class="ev-conn-needs">Send ${named} back to its builder? They read your reason, up to 300 characters, on their My Builds page.</div>
      <div class="tm-inline-edit bd-reason is-asking"><input class="acct-input" type="text" id="bdReason-${key}" data-build-reason="${key}" maxlength="300" value="${esc(s.reasons.get(key) || '')}" placeholder="Why it is sent back" aria-label="Why it is sent back" autocomplete="off"${s.out ? ' disabled' : ''} /><span class="act-row">${stateLead({ build: 'reject-send' }, 'send', 'Send it back', how('reject-send', key), at(b), 'btn-primary')}${stateLead({ build: 'line-close' }, 'x', 'Cancel', how('line-close', key), at(b))}</span></div>`;
    return '';
  };
  const stepHtml = b => {
    const key = buildIdOf(b);
    // a question under the row stands alone until it is answered
    if (!presses(b).includes('submit') || s.open?.key === key) return '';
    // a build's files are settled when it is finished (the service takes no file after that): sent again, it is the same build
    const same = buildStanding(b).state === 'rejected' ? '<div class="ev-conn-needs">This sends the same files again. To send a corrected version, publish it from the Studio.</div>' : '';
    return `${same}<span class="act-row">${atOnce ? stateLead({ build: 'submit' }, 'upload', 'Put it on the board', how('submit', key), at(b), 'btn-primary') : stateLead({ build: 'submit' }, 'upload', 'Submit for review', how('submit', key), at(b), 'btn-primary')}</span>`;
  };
  /** What the last press did. Where it cannot stand under its own build it says which build it is about. */
  const saidHtml = () => {
    const { at: place, key, named, text, bad } = s.said;
    return `<p data-said tabindex="-1" class="${bad ? 'acct-error' : 'acct-card-note ev-note'}" role="${bad ? 'alert' : 'status'}">${esc(place === key || text.includes(named) ? text : `${named}: ${text}`)}</p>`;
  };
  /** What stands under a build: why it was sent back, what it needs, its next step, what an icon opened, and what the last press did. */
  const under = b => {
    const { state } = buildStanding(b), key = buildIdOf(b), why = b.reason ? `Reason: ${esc(b.reason)}` : operator ? '' : 'No reason was given.';
    return [
      { kind: 'reason', html: state === 'rejected' && why ? `<div class="ev-conn-needs">${why}</div>` : '' },
      { kind: 'needs', html: !operator && state === 'draft' && !b.ready ? '<div class="ev-conn-needs">Not every file arrived. Publish it again from the Studio, then remove this one.</div>' : '' },
      { kind: 'steps', html: stepHtml(b) },
      { kind: 'open', html: openHtml(b) },
      { kind: 'said', html: s.said?.at && s.said.at === key ? saidHtml() : '' }
    ];
  };
  const paint = () => {
    if (!s.rows) return;
    // a line whose build stands elsewhere by now (its question answered, decided by someone else, removed) closes
    if (s.open && !presses(build(s.open.key)).includes(s.open.what)) s.open = null;
    // an answer stands under its build; under the one next to it when the build is gone; else above the list
    if (s.said) { const shown = ids(); s.said.at = [s.said.key, s.said.beside].find(x => x && shown.includes(x)) || ''; }
    const draw = () => { host.innerHTML = `${s.said && !s.said.at ? saidHtml() : ''}${s.rows.length ? buildsListHtml({ rows: s.rows, operator, h: { fmtDate: D.fmtDate, icons, under } }) : `<p class="${cls}-empty">${none}</p>`}`; };
    keepSideways(host, () => keepKeyboard(host, draw));
    if (s.said && !s.said.shown) { s.said.shown = true; showSaid(host.querySelector('[data-said]')); }
  };

  /* the line under a row */
  const openLine = (what, key, control) => {
    if (isOpen(what, key)) return closeLine();
    s.open = { what, key, own: sameControl(control), texts: new Set() }; s.said = null;
    paint();
    showAsked(host);
    // the keyboard lands in the reason, in a question on the answer that changes nothing
    focusFirst(host, ['.is-asking input', '.is-asking [data-build-action="line-close"]', s.open?.own]);
    if (what === 'diff') readDiff(s.open);
  };
  const closeLine = () => { const own = s.open?.own; s.open = null; paint(); focusFirst(host, [own]); };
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
      s.rows = rowsOf(d); s.reviewEmail = d.reviewEmail === true;
      D.showError(errorId, '');
      return true;
    } catch (ex) {
      if (!host.isConnected || turn !== s.turn) return false;
      const refused = ex?.status >= 400 && ex.status < 500 && ex.status !== 429;
      if (s.rows && !refused) { D.showError(errorId, 'The builds could not be read again, so what is below may be out of date.'); return false; }
      // refused, or never read: nothing of the list stays on the page
      s.rows = null; s.open = null; s.said = null; host.innerHTML = '';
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
    submit: key => [`${BUILDS_URL}/${key}/submit`, {}], 'submit-yes': key => [`${BUILDS_URL}/${key}/submit`, {}], retract: key => [`${BUILDS_URL}/${key}/retract`, {}], 'remove-yes': key => [`${BUILDS_URL}/${key}`, null]
  };
  /** What a press did, in words, from the service's answer. */
  const didWords = (action, b, old, d) => {
    const named = `${b.name} v${b.version}`, listed = `${named} is on the board for everyone${old ? `, in place of v${old.version}` : ''}.`;
    if (action === 'approve-yes') return `Approved. ${listed}`;
    if (action === 'reject-send') return 'Sent back. The builder reads the reason on their My Builds page.';
    if (action === 'notify-review') return 'The review email is sent to the configured reviewers. The build is still awaiting review.';
    if (action === 'retract') return 'Taken out of review. It is a draft again; submit it when it is ready.';
    if (action === 'remove-yes') return `${named} and its files are removed.`;
    return d?.build?.status === 'published' ? listed : 'Submitted for review. You can retract it until it is decided.';
  };
  const act = async (action, b) => {
    const key = buildIdOf(b), named = `${b.name} v${b.version}`, old = replacedBy(b), from = s.open, shown = ids(), n = shown.indexOf(key), reason = String(s.reasons.get(key) || '').trim();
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
    const said = { key, named, beside: listView(name) === 'cards' ? '' : shown[n - 1] || shown[n + 1] || '' };
    try {
      const [to, body] = SEND[action](encodeURIComponent(key), reason), d = await D.apiFetch(to, body ? { method: 'POST', body: JSON.stringify(body) } : { method: 'DELETE' });
      said.text = didWords(action, b, old, d);
      // the row as the answer has it, should the list not be read after it
      s.rows = action === 'remove-yes' ? s.rows.filter(x => x !== b) : s.rows.map(x => (x === b && d?.build ? { ...b, ...d.build } : x));
      if (action === 'reject-send') s.reasons.delete(key);
    } catch (ex) { said.text = words(ex, FAILED[action]); said.bad = true; }
    // read again either way: a build it replaced has stepped down, or someone else decided it first
    const again = host.isConnected && await read();
    s.out = null; free();
    if (!host.isConnected || !s.rows) return;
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
    if (['diff', 'approve', 'reject', 'remove'].includes(action) || (action === 'submit' && atOnce)) return void openLine(action, buildIdOf(b), btn);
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
    operator: false, id: 'mb', url: BUILDS_URL, title: `My Builds ${explainLink('my-builds', 'How this works')}`,
    none: 'Nothing yet. In the Studio, open a web app and choose Export, Publish as a module.',
    // the list marks the caller's own rows (mine); publisherUserId is how a list from before decision 34 said it
    rowsOf: d => { const me = deps.cachedPing()?.user; return (d.builds || []).filter(b => b.mine === true || (me && (String(b.publisherUserId || '') === String(me.userId || me.rowKey || me.id || '') || b.status !== 'published'))); }
  });
}
