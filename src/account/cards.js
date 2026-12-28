import {closePrivateModal,registerPrivateModal} from './sessionPrivacy.js';
// src/account/cards.js
//
// The account panel's shared sections: list view starts with compact closed
// rows; optional cards retain their existing open preferences. The head carries an icon, the title, the
// (i) that explains it, a summary, and a chevron that folds it away for a
// person who wants a shorter page. Every action is an icon with a styled
// tooltip (css/components/tooltip.css) and a label for screen readers; words
// stay only on a decision ("Remove?", armed()) and on the one primary action
// of a card or a charge (leadBtn()). Which cards a person folded
// is remembered for the tab (sessionStorage).
//
// Used by environment.js, team.js and account.js; every section's cards look
// and behave the same.

import { esc } from '../ui/words.js';
import { writeClipboard, selectText } from '../ui/clipboard.js';
import { hideTooltip } from '../components/tooltip.js';
import { cardView, cardStateKey, cardDefaultOpen, initCardLayout } from './cardLayout.js';

export const ICONS = {
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  chevron: '<polyline points="6 9 12 15 18 9"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
  folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
  plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a6 6 0 0 1-12 0V8z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  card: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  // A MODULE IS A MOLECULE (Cameron, 2026-12-07: a building block, never "a mushy puzzle piece"): three atoms on their
  // bonds, the same mark the Studio draws for a module (its ui/icons.js). The puzzle piece below is kept only so an
  // older caller still draws something; nothing on the builds board asks for it now.
  molecule: '<circle cx="6" cy="7" r="2.6"/><circle cx="18" cy="7" r="2.6"/><circle cx="12" cy="17.5" r="2.6"/><path d="M8.6 7h6.8M7.3 9.3l3.4 5.9M16.7 9.3l-3.4 5.9"/>',
  // the builds board's badges (2026-09-21): a module, the assistant, a verified build, what it offers, a version
  puzzle: '<path d="M19.44 12.99l-.01.01a2.5 2.5 0 0 1-3.54 0 2.5 2.5 0 0 1 0-3.54L17 8.35l-3.35-3.35-1.11 1.1a2.5 2.5 0 0 1-3.54 0 2.5 2.5 0 0 1 0-3.53L10.1 1.5 6.75 5l-1.1-1.1a2.5 2.5 0 0 0-3.54 0 2.5 2.5 0 0 0 0 3.53L3.2 8.5 1.5 10.2l3.4 3.4-1.1 1.1a2.5 2.5 0 0 0 0 3.54 2.5 2.5 0 0 0 3.54 0l1.1-1.1 3.4 3.36 1.7-1.7a2.5 2.5 0 0 1 0-3.54 2.5 2.5 0 0 1 3.54 0l1.05 1.05 3.35-3.35-1.1-1.1z"/>',
  sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z"/><path d="M4 2l.6 1.6L6.2 4.2l-1.6.6L4 6.4l-.6-1.6L1.8 4.2l1.6-.6z"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  badge: '<path d="M12 2l2.4 2.1 3.2-.4.9 3.1 2.8 1.6-1.3 2.9 1.3 2.9-2.8 1.6-.9 3.1-3.2-.4L12 22l-2.4-2.1-3.2.4-.9-3.1-2.8-1.6 1.3-2.9-1.3-2.9 2.8-1.6.9-3.1 3.2.4z"/><polyline points="9 12 11 14 15 10"/>',
  tag2: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  // the polish pass (2026-09-23): the row actions every section shares
  logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  userMinus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="23" y1="11" x2="17" y2="11"/>',
  userX: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="18" y1="8" x2="23" y2="13"/><line x1="23" y1="8" x2="18" y2="13"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  undo: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  // back to an earlier one: the turn back of undo around the hands of clock (a module's versions, buildsDesk.js)
  restore: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/><polyline points="12 7 12 12 15 14"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  truck: '<rect x="1" y="3" width="15" height="13" rx="1"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  tool: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  stop: '<circle cx="12" cy="12" r="10"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  calendarX: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="10" y1="14" x2="14" y2="18"/><line x1="14" y1="14" x2="10" y2="18"/>',
  hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  fingerprint: '<path d="M2 12C2 6.5 6.5 2 12 2a10 10 0 0 1 8 4"/><path d="M5 19.5C5.5 18 6 15 6 12c0-.7.12-1.37.34-2"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M9 6.8a6 6 0 0 1 9 5.2c0 .47 0 1.17-.02 2"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="9" y1="22" x2="9" y2="18"/><line x1="15" y1="22" x2="15" y2="18"/><line x1="8" y1="6" x2="8.01" y2="6"/><line x1="12" y1="6" x2="12.01" y2="6"/><line x1="16" y1="6" x2="16.01" y2="6"/><line x1="8" y1="10" x2="8.01" y2="10"/><line x1="12" y1="10" x2="12.01" y2="10"/><line x1="16" y1="10" x2="16.01" y2="10"/><line x1="8" y1="14" x2="8.01" y2="14"/><line x1="12" y1="14" x2="12.01" y2="14"/><line x1="16" y1="14" x2="16.01" y2="14"/>',
  // the licensing wizard's "Set up Microsoft 365" card head and its primary button (a launch, 2026-10-15: it had asked for an icon the set did not carry, so the tile drew empty)
  rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>'
};

export function ico(name, size = 16) {
  return `<svg class="ev-ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
}

/** An icon-only action with a styled tooltip. `action` is the data-* attribute the section listens on: 'download' (env), { acct: 'add-alias' }, { team: 'remove' }. */
/**
 * A ring of done over total (the setup checklist's, 2026-10; shared from here 2026-11-02 so the Licensing tab's Mailers
 * card counts its plan the same way: "a ring or some consumption of the whole"). Complete draws the check inside it.
 * The look is .su-ring (css/views/account.css).
 */
export function ringHtml(done, total, complete = false, { label = '' } = {}) {
  const pct = total ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : 0;
  // a label ("0/2") sits inside the ring in place of the check, so a consumption ring says its count
  const inner = label ? `<b class="su-ring-n">${esc(label)}</b>` : complete ? ico('check', 11) : '';
  return `<span class="su-ring ${complete ? 'is-done' : ''}" aria-hidden="true"><svg viewBox="0 0 36 36" focusable="false"><circle class="su-ring-track" cx="18" cy="18" r="15"/><circle class="su-ring-fill" cx="18" cy="18" r="15" pathLength="100" style="stroke-dashoffset:${100 - pct}"/></svg>${inner}</span>`;
}

export function iconBtn(action, name, label, attrs = '', cls = '') {
  const [attr, value] = typeof action === 'string' ? ['data-env-action', action] : Object.entries(action).map(([k, v]) => [`data-${k}-action`, v])[0];
  return `<button class="btn btn-sm btn-ico ${cls}" type="button" ${attr}="${esc(value)}" aria-label="${esc(label)}" data-tip="${esc(label)}" ${attrs}>${ico(name)}</button>`;
}

/**
 * An icon with a word (2026-09-23 polish): the one primary action of a card or form, and anything that moves money or
 * cannot be undone, where a tooltip alone is not enough (no hover on a phone; a decision needs its word).
 */
export function leadBtn(action, name, label, attrs = '', cls = '') {
  const [attr, value] = typeof action === 'string' ? ['data-env-action', action] : Object.entries(action).map(([k, v]) => [`data-${k}-action`, v])[0];
  return `<button class="btn btn-sm btn-lead ${cls}" type="button" ${attr}="${esc(value)}" ${attrs}>${ico(name)}<span>${esc(label)}</span></button>`;
}

/** Read or set a button's word ("Saving…", "Saved") without dropping its icon: the span of a leadBtn, the tip of an icon button, else the whole text. */
export function btnLabel(btn, text) {
  if (!btn) return '';
  // an icon button's word is its tooltip and its label for screen readers; its icon stays
  if (btn.classList.contains('btn-ico')) {
    const before = btn.getAttribute('data-tip') || btn.getAttribute('aria-label') || '';
    if (text !== undefined) { btn.setAttribute('data-tip', text); btn.setAttribute('aria-label', text); }
    return before;
  }
  const span = btn.classList.contains('btn-lead') ? btn.querySelector(':scope > span') : null;
  const before = span ? span.textContent : btn.textContent;
  if (text !== undefined) { if (span) span.textContent = text; else btn.textContent = text; }
  return before;
}

/* THE BUTTON RULE (standing rule c, 2026-09-23): every control that sends a request is disabled while its request is
 * out, says what it is doing, and comes back with its own label when the answer comes, an error included. One helper
 * for the whole panel, so no section carries its own copy:
 *
 *   const done = busy(btn, 'Saving…');          // on the press, before the request
 *   try { await request(); } finally { done(); }  // on the answer
 *
 * The control is disabled and marked aria-busy; an icon turns into the spinning refresh; the word shows where the
 * control keeps its words (the span of a leadBtn, the tip and screen-reader label of an icon button, the text of a
 * plain button). A select, a checkbox or a field gets the word in a turning note beside it. `hold` lists other
 * controls that must wait for the same answer: each is disabled with `why` as its tip. done(label) puts everything
 * back as it was (a control disabled before stays disabled) and, given a label, sets the control's word to it. A
 * second busy() on a control already out answers the same done(); done() runs once, and on a control the page has
 * since painted over it changes nothing anyone sees. Sections that repaint their controls from their own state (the
 * Licensing tab's send(), the Environment cards, the Team switches) draw the same looks with stateLead() and
 * stateIcon() below, so there is one set of words and looks for the whole panel. */
const BUSY = new WeakMap();
function setWord(el, word) {
  if (el.classList.contains('btn-ico')) {
    btnLabel(el, word);
    // an icon opened into its question (an armed confirm) shows its words: they say what it is doing now
    const span = el.querySelector(':scope > span');
    if (span) span.textContent = word;
    return;
  }
  if (el.classList.contains('btn-lead') || !el.firstElementChild) { btnLabel(el, word); return; }
  // a plain button with an icon and its words: the words change, the icon stays
  for (const n of [...el.childNodes]) if (n.nodeType === 3) n.remove();
  el.append(document.createTextNode(word));
}
/** Hold controls while a request they would collide with is out: disabled, `why` as the tip. Answers release(). */
export function hold(els, why = 'Wait for the answer to the request that is out') {
  const held = [];
  for (const h of els || []) {
    if (!h || BUSY.has(h) || h.dataset.held === '1') continue;
    held.push({ h, disabled: h.disabled, tip: h.getAttribute('data-tip') });
    h.dataset.held = '1';
    h.disabled = true;
    if (why) h.setAttribute('data-tip', why);
  }
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    for (const x of held) {
      x.h.disabled = !!x.disabled;
      if (x.tip != null) x.h.setAttribute('data-tip', x.tip); else x.h.removeAttribute('data-tip');
      delete x.h.dataset.held;
    }
  };
}
/** The control whose request is out. Answers done(label?). See THE BUTTON RULE above. */
export function busy(el, word = 'Working…', { hold: others = [], why = '' } = {}) {
  if (!el) return () => {};
  if (BUSY.has(el)) return BUSY.get(el);
  const isBtn = el.tagName === 'BUTTON';
  const was = { disabled: el.disabled, html: isBtn ? el.innerHTML : null, tip: el.getAttribute('data-tip'), label: el.getAttribute('aria-label') };
  el.disabled = true;
  el.setAttribute('aria-busy', 'true');
  let note = null;
  if (isBtn) {
    const svg = el.querySelector(':scope > svg');
    if (svg) { svg.outerHTML = ico('refresh'); el.classList.add('is-spinning'); }
    setWord(el, word);
    // a worded button that carried a tip says the same thing on hover
    if (!el.classList.contains('btn-ico') && was.tip != null) el.setAttribute('data-tip', word);
  } else {
    note = document.createElement('span');
    note.className = 'busy-note';
    note.setAttribute('role', 'status');
    note.innerHTML = `${ico('refresh')}<span></span>`;
    note.lastElementChild.textContent = word;
    el.after(note);
  }
  const release = hold(others, why || `Wait: ${word.replace(/…$/, '')}`);
  let open = true;
  const done = (label) => {
    if (!open) return;
    open = false;
    BUSY.delete(el);
    if (isBtn && was.html != null) el.innerHTML = was.html;
    el.classList.remove('is-spinning');
    el.removeAttribute('aria-busy');
    if (was.tip != null) el.setAttribute('data-tip', was.tip); else el.removeAttribute('data-tip');
    if (was.label != null) el.setAttribute('aria-label', was.label); else el.removeAttribute('aria-label');
    note?.remove();
    el.disabled = !!was.disabled;
    if (label !== undefined && isBtn) setWord(el, label);
    release();
  };
  BUSY.set(el, done);
  return done;
}
/** True while busy() holds the control. */
export function isBusy(el) { return !!el && BUSY.has(el); }

/* THE COPY BUTTON (2026-09-24; Cameron's copy-to-clipboard example: one function, reused, the inputs and outputs the
 * only difference). Every copy on the site goes through here: the text goes to the clipboard (src/ui/clipboard.js, the
 * modern API or the selection path an embedded browser still allows, inside the open <dialog> the button sits in, since
 * a modal dialog makes the page outside it inert), then the button says what happened and comes back as it was:
 *   copied           the icon turns to a check, the word is "Copied"
 *   refused, select  `select()` names what to select instead (a field, a <code>): it is selected and the word is
 *                    "Selected: copy it with your keyboard"
 *   refused          "Could not copy. Select the text instead"
 * The word goes where the button keeps its words (the tip and label of an icon button, the span of a leadBtn). A second
 * press while the word still shows starts from the button as it was, never from "Copied". Answers true when copied. */
const COPYING = new WeakMap();
export async function copyButton(btn, text, { select = null, ms = 1600 } = {}) {
  if (!btn) return false;
  let was = COPYING.get(btn);
  if (was) clearTimeout(was.timer);
  else was = { html: btn.innerHTML, tip: btn.getAttribute('data-tip'), label: btn.getAttribute('aria-label') };
  COPYING.set(btn, was);
  let ok = true;
  try { await writeClipboard(String(text ?? ''), btn.closest?.('dialog[open]') || document.body); } catch { ok = false; }
  const selected = !ok && typeof select === 'function' && selectText(select());
  const word = ok ? 'Copied' : selected ? 'Selected: copy it with your keyboard' : 'Could not copy. Select the text instead';
  if (!btn.isConnected) { COPYING.delete(btn); return ok; }
  btn.innerHTML = was.html;
  const svg = btn.querySelector(':scope > svg');
  if (ok && svg) svg.innerHTML = ICONS.check;
  setWord(btn, word);
  btn.classList.toggle('is-done', ok);
  was.timer = setTimeout(() => {
    COPYING.delete(btn);
    if (!btn.isConnected) return;
    btn.innerHTML = was.html;
    btn.classList.remove('is-done');
    if (was.tip != null) btn.setAttribute('data-tip', was.tip); else btn.removeAttribute('data-tip');
    if (was.label != null) btn.setAttribute('aria-label', was.label); else btn.removeAttribute('aria-label');
  }, ok ? ms : Math.max(ms, 4000));
  return ok;
}

/* ONE MODAL HOST FOR THE WHOLE PANEL (2026-09-24). Every prompt over the page (the reports, the closing screens, the
 * operator's windows) is an .acct-modal-host div by id, made once and reused. openModal fills it, shows it, wires the
 * listeners given, and answers { host, $, close }: close() takes every listener off and empties the host, once, so a
 * prompt opened again never runs two sets of listeners. `onKey` listens on the document (Escape). `focus` is a
 * selector to focus once it is open. */
export function openModal(id, html, { onClick = null, onInput = null, onChange = null, onKey = null, focus = '' } = {}) {
  closePrivateModal(id);
  let host = document.getElementById(id);
  if (!host) { host = document.createElement('div'); host.id = id; host.className = 'acct-modal-host'; document.body.appendChild(host); }
  host.innerHTML = html;
  host.hidden = false;
  const on = [];
  const listen = (target, type, fn) => { if (typeof fn === 'function') { target.addEventListener(type, fn); on.push([target, type, fn]); } };
  listen(host, 'click', onClick);
  listen(host, 'input', onInput);
  listen(host, 'change', onChange);
  listen(document, 'keydown', onKey);
  let open = true;
  let unregister = () => {};
  const close = () => {
    if (!open) return;
    open = false;
    for (const [target, type, fn] of on) target.removeEventListener(type, fn);
    host.hidden = true; host.innerHTML = '';
    unregister();
  };
  unregister = registerPrivateModal(id, close);
  if (focus) host.querySelector(focus)?.focus?.();
  return { host, $: (sel) => host.querySelector(sel), close };
}

/* THE BUTTON RULE, PAINTED (2026-09-23). A section that redraws its controls from its own state while a request is out
 * (the Licensing tab's send(), the Environment cards, the Team switches) cannot hold the element with busy(): the next
 * paint draws a fresh one. It draws the same three looks from here instead, so the words, the spinner and the
 * attributes are the panel's one set, whichever way a control is held:
 *   out      its own request is out: disabled, aria-busy, the spinning refresh, the busy word (busy()'s look)
 *   waiting  another request it would collide with is out: disabled, the reason as its tip (hold()'s look)
 *   neither  ready, with its own label and tip
 * waitingWord(word) is the reason a control waits for another's request ("Waiting for the answer: Saving"). */
export function waitingWord(word) { return `Waiting for the answer: ${String(word || 'a request is out').replace(/…$/, '')}`; }
/** A worded control (leadBtn) drawn in its state. `waiting` is the reason it waits (waitingWord), '' when it does not. */
export function stateLead(action, icon, label, { out = false, busyWord = 'Working…', waiting = '' } = {}, attrs = '', cls = '') {
  // while it waits, the control's own tip gives way to the reason
  const own = waiting && !out ? String(attrs).replace(/\s*data-tip="[^"]*"/g, '') : String(attrs);
  const a = `${own} ${out || waiting ? 'disabled' : ''} ${out ? 'aria-busy="true"' : ''} ${waiting && !out ? `data-tip="${esc(waiting)}"` : ''}`;
  return leadBtn(action, out ? 'refresh' : icon, out ? busyWord : label, a, `${cls} ${out ? 'is-spinning' : ''}`);
}
/** An icon control (iconBtn) drawn in its state: its tip and label say what it is doing, or what it waits for. */
export function stateIcon(action, icon, label, { out = false, busyWord = 'Working…', waiting = '' } = {}, attrs = '', cls = '') {
  const tip = out ? busyWord : waiting ? `${label}. ${waiting}` : label;
  return iconBtn(action, out ? 'refresh' : icon, tip, `${attrs} ${out || waiting ? 'disabled' : ''} ${out ? 'aria-busy="true"' : ''}`, `${cls} ${out ? 'is-spinning' : ''}`);
}

/* ONE ARMED CONFIRM FOR THE WHOLE PANEL (2026-09-23 polish). A destructive icon asks once in words before it acts: the
 * first press opens it into a red pill carrying the question ("Remove?") with a small Keep-it beside it; the second press
 * within six seconds acts; a press elsewhere, Keep it, Escape or the timer puts it back. No native confirm(): embedded
 * browsers swallow it. armed(btn, word) answers true on the confirming press. Replaces the copies the sections each
 * carried (team, billing, licensing, the billing check). */
let armedBtn = null, armTimer = null;
export function disarm() {
  clearTimeout(armTimer);
  const b = armedBtn; armedBtn = null;
  if (!b) return;
  b.classList.remove('is-armed');
  if (b._armHtml != null) b.innerHTML = b._armHtml;
  if (b._armTip != null) b.setAttribute('data-tip', b._armTip); else b.removeAttribute('data-tip');
  if (b._armLabel != null) b.setAttribute('aria-label', b._armLabel); else b.removeAttribute('aria-label');
  delete b.dataset.armed; b._armHtml = b._armTip = b._armLabel = null;
  hideTooltip();   // the pointer is still on the button: no bubble is left over a button that just changed back
  if (b._armHint) { b._armHint.remove(); b._armHint = null; }
  const c = b.nextElementSibling;
  if (c && c.hasAttribute('data-arm-cancel')) c.remove();
}
export function armed(btn, word, { keep = 'Keep it', ms = 6000 } = {}) {
  // the second press answers the question that was asked: when it would do something else by now (another number typed, a
  // new amount), it asks that instead
  if (btn.dataset.armed === '1' && armedBtn === btn && btn._armWord === word) { disarm(); return true; }
  disarm();
  armedBtn = btn; btn._armWord = word; btn.dataset.armed = '1';
  btn._armHtml = btn.innerHTML; btn._armTip = btn.getAttribute('data-tip'); btn._armLabel = btn.getAttribute('aria-label');
  const svg = btn.querySelector('svg');
  // an icon-only button is square, so the question inside it would wrap one letter per line and hide the button (seen on the
  // Tenants desk, 2026-09-28): it keeps its icon and says the question through its tooltip and label instead
  btn.innerHTML = btn.classList.contains('btn-ico') ? (svg ? svg.outerHTML : '') : `${svg ? svg.outerHTML : ''}<span>${esc(word)}</span>`;
  btn.setAttribute('aria-label', `${word} Press again to confirm.`);
  // NO BUBBLE WHILE ARMED (Cameron, 2026-12-07: "the confirm is overlapping the keep it"). The pointer is on the button the
  // moment it arms, so its tip ("Press again to confirm") opened at once, over Keep it and the bar under it. The question
  // is in the button, or beside an icon-only one, with the bar; the label still says it to a screen reader.
  btn.removeAttribute('data-tip');
  hideTooltip();
  btn.classList.add('is-armed');
  const c = document.createElement('button');
  c.type = 'button'; c.className = 'btn btn-sm btn-arm-cancel'; c.setAttribute('data-arm-cancel', '1');
  c.setAttribute('aria-label', keep); c.setAttribute('data-tip', keep); c.textContent = keep;
  btn.after(c);
  // the second press is asked for where it can be seen, with the time running out under it (Cameron pressed an icon on the
  // Tenants desk and had no sign a second press was wanted, 2026-09-29): the question beside an icon-only button, and under
  // both kinds a bar that empties over the window
  const h = document.createElement('span');
  h.className = 'arm-hint'; h.setAttribute('data-arm-hint', '1'); h.setAttribute('aria-hidden', 'true');
  h.innerHTML = `${btn.classList.contains('btn-ico') ? `<span class="arm-hint-word">${esc(word)} Press again.</span>` : ''}<i class="arm-hint-bar" style="--arm-ms:${Number(ms) || 6000}ms"></i>`;
  // under the row of buttons, never in it (inline it shoved the next button aside; Cameron, 2026-09-29): inside a table cell
  // as its last child, else as the row's next sibling
  const row = btn.parentElement;
  if (row && row.tagName !== 'TD' && row.tagName !== 'TH') row.after(h); else if (row) row.appendChild(h); else c.after(h);
  btn._armHint = h;
  bindArming();
  armTimer = setTimeout(disarm, ms);
  return false;
}
let armingBound = false;
function bindArming() {
  if (armingBound) return;
  armingBound = true;
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-arm-cancel]')) { e.preventDefault(); e.stopPropagation(); disarm(); return; }
    if (armedBtn && !armedBtn.contains(e.target)) disarm();
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && armedBtn) disarm(); });
}

function state() { try { return JSON.parse(sessionStorage.getItem(cardStateKey()) || '{}') || {}; } catch { return {}; } }
export function isOpen(key, fallback = true, startOpen = false) { const s = state(); return key in s ? !!s[key] : cardDefaultOpen(fallback, startOpen); }
export function setOpen(key, on) { const s = state(); s[key] = !!on; try { sessionStorage.setItem(cardStateKey(), JSON.stringify(s)); } catch { /* fine */ } }
function apply(sec, open) {
  sec.classList.toggle('is-open', open);
  const body = sec.querySelector(':scope > .ev-card-body'); if (body) body.hidden = !open;
  const t = sec.querySelector(':scope > .ev-card-head .ev-card-toggle');
  if (t) { t.setAttribute('aria-expanded', String(open)); const label = open ? 'Fold this card away' : 'Open this card'; t.setAttribute('aria-label', label); t.setAttribute('data-tip', label); }
}
export function toggleCard(key) {
  const sec = document.querySelector(`.ev-card[data-card="${CSS.escape(key)}"]`);
  const open = !isOpen(key, sec ? sec.dataset.open !== '0' : true, sec?.dataset.startOpen === '1');
  setOpen(key, open);
  if (sec) apply(sec, open);
}
/** Open the card an element sits in (a link that lands on a row inside a folded card). */
export function openCardOf(el) {
  const sec = el?.closest?.('.ev-card');
  if (!sec || sec.classList.contains('is-open')) return;
  setOpen(sec.dataset.card, true);
  apply(sec, true);
}
/** The summary on a card's line, updated once the card's data has loaded. */
export function setCardSummary(key, html) {
  const el = document.querySelector(`.ev-card[data-card="${CSS.escape(key)}"] .ev-card-sum`);
  if (el) el.innerHTML = html;
}

/**
 * A card, open by default. `summary` is HTML (escape what needs escaping);
 * `body` is HTML; `explain` is the (i) for the card's line, placed right
 * after the title; `danger` colors the frame.
 */
// `startOpen` is for the one section a page leads with (Projects, 2026-12-07): it is open in the List view as well,
// until the person folds it.
export function cardHtml({ key, icon, title, summary = '', explain = '', body = '', open = true, startOpen = false, danger = false, cls = '' }) {
  const on = isOpen(key, open, startOpen);
  const id = `card-${esc(key).replace(/[^a-z0-9_-]/gi, '-')}`;
  const tip = on ? 'Fold this card away' : 'Open this card';
  return `
    <section class="acct-card ev-card ${on ? 'is-open' : ''} ${danger ? 'acct-card-danger' : ''} ${cls}" data-card="${esc(key)}" data-open="${open ? '1' : '0'}"${startOpen ? ' data-start-open="1"' : ''}>
      <div class="ev-card-head" data-card-head="${esc(key)}">
        <span class="ev-card-ico ${danger ? 'is-danger' : ''}">${ico(icon)}</span>
        <h3 class="ev-card-title">${esc(title)}</h3>
        ${explain}
        <span class="ev-card-sum">${summary}</span>
        <button class="ev-card-toggle" type="button" data-card-toggle="${esc(key)}" aria-expanded="${on}" aria-controls="${id}" aria-label="${tip}" data-tip="${tip}">${ico('chevron')}</button>
      </div>
      <div class="ev-card-body" id="${id}" ${on ? '' : 'hidden'}>${body}</div>
    </section>`;
}

/* THE PROFILE GRID PACKS (2026-09-20, Cameron: dead space between cards at full width). Two columns of
 * cards that open and fold leave a hole beside every opened card in a plain grid, since a row is as tall
 * as its tallest card. Here the grid's rows are 1px and each card spans the rows its own height needs
 * (plus the gap), so the next card starts right under the shorter one. A ResizeObserver keeps the spans
 * true as cards open, load, or the width changes; under one column the spans come off. */
const packed = new WeakMap();
export function packGrid(grid) {
  if (!grid || packed.has(grid) || typeof ResizeObserver === 'undefined') return;
  const two = window.matchMedia('(min-width: 1100px)');
  const gap = 14;
  const fit = (card) => {
    if (cardView() === 'list' || !two.matches) { card.style.gridRowEnd = ''; return; }
    const h = Math.ceil(card.getBoundingClientRect().height);
    if (h > 0) card.style.gridRowEnd = `span ${h + gap}`;
  };
  const ro = new ResizeObserver((entries) => { for (const en of entries) fit(en.target); });
  grid.classList.add('is-packed');
  for (const card of grid.querySelectorAll(':scope > .acct-card')) { fit(card); ro.observe(card); }
  two.addEventListener?.('change', () => { for (const card of grid.querySelectorAll(':scope > .acct-card')) fit(card); });
  packed.set(grid, ro);
}

let bound = false;
/** One listener for every card's head, on the document, once. A click on the head folds or opens; a click on anything interactive inside it (the (i), a button) is that thing's own. */
export function initCards() {
  initCardLayout({ apply, isOpen });
  if (bound) return;
  bound = true;
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-card-toggle]');
    if (t) { e.preventDefault(); toggleCard(t.dataset.cardToggle || ''); return; }
    const head = e.target.closest?.('[data-card-head]');
    if (!head) return;
    if (e.target.closest('button, a, input, select, label, [data-explain]')) return;
    toggleCard(head.dataset.cardHead || '');
  });
}
