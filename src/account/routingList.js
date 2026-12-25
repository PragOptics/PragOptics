// src/account/routingList.js
//
// WHO HEARS ABOUT WHAT (2026-12-25, PO-0044): the platform's notices as the panel's one list (recordList.js), under the part of
// the platform each is about. The roles and channels are ticked in the row; Save routing under the list saves every row at once,
// so the list has no filter: a row out of sight would still be saved.
//
// Pure: the notices and their routing in, HTML out. account.js reads them, keeps what is ticked and answers the presses.

import { esc } from '../ui/words.js';
import { recordListHtml } from './recordList.js';
import { ico } from './cards.js';

export const ROUTING_LIST = 'notify-routing';

/**
 * events: as the service lists them; routes: event key -> { roles, userIds, email, sms }; owner: this person is a platform owner;
 * sms: the platform can send texts; said: { key, text, bad, out }, the answer to the last test, or a test that is out;
 * h: checks(attr, key, on, list, disabled), the role ticks; audiences, every role there is; person(id), a teammate's address.
 */
export function routingListHtml({ events, routes, owner, sms, said = null, view = '', h }) {
  const routeOf = ev => routes[ev.key] || { roles: ['admin'], userIds: [], email: true, sms: false };
  // two kinds always reach the platform owner by email: one takes further team roles, the other nobody else
  const shared = ev => !!(ev.ownerManaged && ev.ownerRequired), fixed = ev => shared(ev) || !!ev.ownerOnly, mine = ev => owner && ev.canManage !== false;
  // the service's words carry the day a notice was added, a note for whoever reads the code, never for the desk
  const about = ev => esc(String(ev.detail || '').replace(/\s*\(\d{4}-\d{2}-\d{2}\)/g, ''));
  const quiet = text => `<span class="ev-label-sub">${text}</span>`;
  const roles = ev => {
    const r = routeOf(ev), named = (r.userIds || []).length ? quiet(`Named teammates: ${r.userIds.map(id => esc(h.person(id))).join(', ')}`) : '';
    if (shared(ev)) return `<strong>Platform owner · always included</strong>${quiet(`Additional team roles${mine(ev) ? '' : ' · managed by a platform owner'}:`)}${h.checks('data-nt-role', ev.key, r.roles || [], h.audiences.filter(a => a !== 'platform-owner'), !mine(ev))}${named}${quiet('Receives email only. Operator access is granted separately.')}`;
    if (ev.ownerOnly) return `<strong>Platform owner</strong>${quiet(`Verified owner flag and current primary email. Fixed security routing.${owner ? '' : ' Owner-managed.'}`)}`;
    return `${h.checks('data-nt-role', ev.key, r.roles || [])}${named}`;
  };
  const channel = (ev, key, text, on, locked = false) => `<label class="um-check${locked ? ' is-locked' : ''}" title="${key === 'email' ? 'Email the recipients' : locked ? 'Text messages are not switched on for this platform' : 'Also text the recipients whose mobile number is verified'}"><input type="checkbox" data-nt-ch="${esc(ev.key)}|${key}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}> ${text}</label>`;
  const channels = ev => { if (fixed(ev)) return 'Email · required'; const r = routeOf(ev); return `<div class="nt-channels">${channel(ev, 'email', 'Email', r.email !== false)}${channel(ev, 'sms', 'Text', !!r.sms, !sms)}</div>`; };
  const byDefault = ev => (ev.configured || fixed(ev) ? '' : ' <span class="acct-tag" title="Nobody has saved a routing for this one: it goes to Admin by email">default</span>');
  const groups = new Map();
  for (const ev of events) { const g = ev.group || 'Platform'; groups.set(g, [...(groups.get(g) || []), ev]); }
  return recordListHtml({
    name: ROUTING_LIST, noun: 'notices', view, tableCls: 'nt-table',
    groups: [...groups].map(([heading, rows]) => ({ key: heading, heading, rows })),
    title: ev => esc(ev.label), marks: byDefault,
    columns: [
      { head: 'Event', card: false, cell: ev => `<span class="ev-label-main ev-lines">${esc(ev.label)}${byDefault(ev)}</span><span class="ev-label-sub ev-lines">${about(ev)}</span>` },
      { head: 'What it is', table: false, cell: ev => about(ev), wide: () => true },
      { head: 'Roles', cell: ev => `<div class="nt-who">${roles(ev)}</div>`, wide: () => true },
      { head: 'Channels', cell: channels }
    ],
    actions: ev => `<span class="act-row">${!fixed(ev) || mine(ev) ? `<button class="btn btn-sm btn-ico" type="button" data-nt-test="${esc(ev.key)}" aria-label="Send a test of ${esc(ev.label)}" data-tip="${fixed(ev) ? 'Sends a labelled internal test' : 'Sends a test through the saved routing'}"${said?.out ? ' disabled' : ''}>${ico('send')}</button>` : ''}</span>`,
    under: ev => [{ kind: 'said', html: said && said.key === ev.key ? `<p class="${said.bad ? 'acct-error' : 'acct-card-note ev-note'}" role="${said.bad ? 'alert' : 'status'}" data-nt-said>${esc(said.text)}</p>` : '' }]
  });
}
