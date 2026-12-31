/* SETTING A STORE UP, IN THE STORE CARD (PO-0282, 2026-12-31). A person says where their products come from; the platform does everything that needs nobody and says one thing at a time that does. What stands, whose turn it is and
 * the words for it come from the platform (PragOpticsBE auth/storeSetup.js): the card draws them, so the account's setup list and the card can never say two things. Built from the parts of the shipping window (its status and its
 * line of steps) and of the licensing wizard (its list of what is done).
 *
 * This file is the drawing and what a form holds; storeCard.js has the state and does it. */
import { esc } from '../ui/words.js';
import { ico, leadBtn, iconBtn } from './cards.js';

export const SOURCES = [
  ['printful', 'tag', 'Printful makes them', 'Shirts, bottles and bags with your design. Printful prints, packs and sends each order.'],
  ['supplier', 'truck', 'A supplier sends them', 'You sell another shop’s goods and it ships them. The supplier approves you once. You need no Shopify store.'],
  ['own', 'box', 'I send them myself', 'Your own goods. You buy the labels here, on your own Shippo account.']
];
const ICON = { account: 'plug', made: 'box', stripe: 'dollar', delivery: 'truck', sale: 'tag', policies: 'file', live: 'globe' };
const PRESS_ICON = { 'connect-printful': 'external', 'connect-supplier': 'plug', 'connect-stripe': 'dollar', 'open-printful': 'external', 'desk-delivery': 'external', 'desk-products': 'external', sale: 'tag', policies: 'file', open: 'check', page: 'external' };
/** What happens after a press that leaves this page, so nobody wonders whether they come back. */
const HINT = {
  'connect-printful': 'Printful asks you once. You come back here by yourself, and your products are on their way in.', 'connect-supplier': 'It opens under Connected accounts, further down on this page.',
  'connect-stripe': 'It opens under Connected accounts. When Stripe is connected you are back here, and the next step is open.', 'open-printful': 'When a product is finished there, press Look again here.',
  'desk-delivery': 'It opens in your store’s own screens in the Studio, under Settings.', 'desk-products': 'It opens in your store’s own screens in the Studio.', page: 'The Studio opens with your website and puts the store on a page of its own. You see it there before it is online.'
};
const spin = '<span class="way-spin st-spin" aria-hidden="true"></span>';

/** No store yet: where do the products come from? `work`: the words while the one that was pressed is being made. */
export function chooseHtml({ work = '', picked = '' } = {}) {
  return `<p class="acct-card-note ev-dom-lead ev-note">Sell from your website. Say where your products come from, and PragOptics sets up everything else it can.</p>
    <div class="ev-dom-choose st-choose" role="group" aria-label="Where your products come from">${SOURCES.map(([k, icon, t, d]) => `<button class="ev-dom-pick${picked === k ? ' is-on' : ''}" type="button" data-env-action="store-source" data-source="${k}" ${work ? 'disabled' : ''} ${picked === k && work ? 'aria-busy="true"' : ''}><span class="ev-dom-pick-ico">${ico(icon, 20)}</span><span class="ev-dom-pick-t">${esc(t)}</span><span class="ev-dom-pick-d">${esc(d)}</span></button>`).join('')}</div>
    ${work ? `<p class="acct-card-note st-work" role="status">${spin} <span>${esc(work)}</span></p>` : ''}`;
}
const banner = (icon, eyebrow, title, words, tag) => `<div class="shipment-status st-status"><span class="shipment-status-icon">${icon}</span><div><span class="shipment-eyebrow">${esc(eyebrow)}</span><h4>${esc(title)}</h4><p>${esc(words)}</p></div>${tag ? `<span class="shipment-status-tag">${esc(tag)}</span>` : ''}</div>`;
const strip = s => { const at = s.steps.findIndex(x => !x.done); return `<ol class="shipment-progress st-progress" style="grid-template-columns:repeat(${s.steps.length},minmax(0,1fr))">${s.steps.map((x, i) => `<li class="${x.done ? 'is-complete' : i === at ? 'is-current' : ''}"${i === at ? ' aria-current="step"' : ''}><span>${x.done ? '✓' : i + 1}</span>${esc(x.label)}</li>`).join('')}</ol>`; };
const lines = s => `<ul class="lic-wiz-steps">${s.lines.map(l => `<li class="lic-wiz-step ${l.ok ? 'is-done' : ''}">${l.ok ? ico('check', 14) : '<span class="lic-wiz-dot"></span>'}<span>${esc(l.words)}</span></li>`).join('')}</ul>`;
/** The one press that goes on; opening the store asks once more. */
function press(step, { work = '', arm = '' } = {}) {
  const p = step?.press; if (!p || work) return '';
  if (p.do === 'open-printful') return `<div class="acct-actions-row"><a class="btn btn-primary btn-lg ev-lead" href="https://www.printful.com/dashboard" target="_blank" rel="noopener noreferrer">${ico('external', 15)}<span>${esc(p.word)}</span></a>${leadBtn('store-look', 'refresh', 'Look again')}</div>`;
  if (p.do === 'open' && arm === 'open') return `<div class="acct-actions-row">${leadBtn('store-go', 'check', 'Yes, open it', 'data-do="open"', 'btn-primary btn-lg is-armed')}${leadBtn('store-keep', 'x', 'Not yet')}</div>`;
  return `<div class="acct-actions-row">${leadBtn('store-go', PRESS_ICON[p.do] || 'check', p.word, `data-do="${esc(p.do)}"`, 'btn-primary btn-lg')}</div>`;
}
const problemsHtml = list => (list?.length ? `<div class="st-problems" role="status">${list.slice(0, 6).map(p => `<p class="acct-card-note">${ico('alert', 14)}<span>${p.name ? `<b>${esc(p.name)}</b>: ` : ''}${esc(p.why)}</span></p>`).join('')}${list.length > 6 ? `<p class="acct-card-note"><span>and ${list.length - 6} more.</span></p>` : ''}</div>` : '');

/** The store on its way: whose turn it is, the line of steps, what stands, and one press. */
export function walkHtml(s, { work = '', arm = '', problems = [], tools = '' } = {}) {
  const now = s.steps.find(x => !x.done) || null, ours = !!work || !!now?.ours;
  const head = work ? banner(spin, 'We are on it', 'Your store is being made', work, 'Nothing to do') : now ? banner(ico(ICON[now.id] || 'cart'), now.ours ? 'Not finished yet' : 'Your next step', now.title, now.words, now.ours ? '' : 'Yours to do') : banner(ico('check'), 'Done', 'Your store is open', s.place ? `It stands at ${s.place}.` : 'Customers can order.', '');
  const again = !work && now?.ours ? `<div class="acct-actions-row">${leadBtn('store-look', 'refresh', 'Go on', '', 'btn-primary btn-lg')}</div>` : '', hint = !work && now?.press && HINT[now.press.do] ? `<p class="lic-hint">${esc(HINT[now.press.do])}</p>` : '';
  return `${head}${strip(s)}${lines(s)}${problemsHtml(problems)}${press(now, { work, arm })}${again}${hint}${ours || !tools ? '' : tools}`;
}
/** An open store: what waits beside its orders. Following Printful is offered, never switched on by itself, to a store that was there before. */
export function besideHtml(s, { work = '', problems = [], can = false, arm = '' } = {}) {
  if (!s) return ''; const out = [], row = (icon, words, button) => out.push(`<div class="st-beside">${ico(icon, 16)}<p class="acct-card-note">${words}</p>${button}</div>`);
  if (work) return `<p class="acct-card-note st-work" role="status">${spin} <span>${esc(work)}</span></p>`; if (!can) return '';
  const live = s.steps.find(x => x.id === 'live'); if (s.launch === 'open' && live && !live.done && live.press) row('globe', esc(live.words), leadBtn('store-go', PRESS_ICON[live.press.do], live.press.word, `data-do="${esc(live.press.do)}"`, 'btn-primary'));
  if (s.follow?.offer) row('refresh', 'Your store can follow Printful by itself: a product you add, change or delete there is so here too, and a new one is not on sale until you say so.', leadBtn('store-changes', 'eye', 'See what would change'));
  if (s.follow?.on && s.goods?.resting > 0) row('tag', `${s.goods.resting === 1 ? 'One product is' : `${s.goods.resting} products are`} in your store and not on sale.`, leadBtn('store-go', 'tag', 'Choose what goes on sale', 'data-do="sale"'));
  return out.join('') + problemsHtml(problems);
}

/* ---------- the windows ---------- */
const windowHtml = (label, title, note, body, foot, wide = '') => `<div class="acct-modal-mask" data-st-close></div>
    <div class="acct-modal st-window${wide}" role="dialog" aria-modal="true" aria-label="${esc(label)}">
      <div class="st-window-head"><div class="acct-modal-h">${esc(title)}</div>${iconBtn('store-window-close', 'x', 'Close', 'data-st-close')}</div>
      ${note ? `<p class="acct-modal-note">${note}</p>` : ''}${body}<p class="acct-error" id="stError" hidden></p><div class="acct-modal-actions">${foot}</div>
    </div>`;
const cheapest = p => Math.min(...(p.variants || []).filter(v => v.active !== false && v.priceMinor > 0).map(v => v.priceMinor));
/** What goes on sale: every product with its picture and its price, a tick for each. One without a price cannot be ticked, and says so. */
export function saleHtml(products, money) {
  const goods = products.filter(p => p.status !== 'archived'), row = p => { const from = cheapest(p), priced = Number.isFinite(from), n = (p.variants || []).length, pic = (p.media || [])[0]?.url || ''; return `<label class="st-good${priced ? '' : ' is-off'}"><input type="checkbox" data-st-good="${esc(p.id)}" ${p.status === 'active' ? 'checked' : ''} ${priced || p.status === 'active' ? '' : 'disabled'}>${/^(https:\/\/|\/)/.test(pic) ? `<img src="${esc(pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="st-good-none">${ico('box', 18)}</span>`}<span class="st-good-t"><b>${esc(p.name)}</b><small>${priced ? `${n > 1 ? 'from ' : ''}${esc(money(from))}${n > 1 ? ` · ${n} sizes and colors` : ''}` : 'No price yet. Give it one at Printful or in the store.'}</small></span></label>`; };
  return windowHtml('What goes on sale', 'What goes on sale', 'Ticked products can be bought as soon as your store is open. You can change this at any time.', `${goods.length > 1 ? `<div class="act-row st-all">${leadBtn('store-all', 'check', 'Tick all')}${leadBtn('store-none', 'x', 'Tick none')}</div>` : ''}<div class="st-goods">${goods.map(row).join('')}</div>`, '<button class="btn btn-primary" type="button" data-st-confirm>Save</button>');
}
/** Which products go on sale and which come off, from the ticks. */
export function saleChanges(products, ticked) { const on = new Set(ticked); return { on: products.filter(p => p.status !== 'active' && p.status !== 'archived' && on.has(p.id)).map(p => p.id), off: products.filter(p => p.status === 'active' && !on.has(p.id)).map(p => p.id) }; }

const STATES = 'AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming'.split('|').map(x => [x.slice(0, 2), x.slice(3)]);
const stateOf = region => STATES.find(([c, n]) => c === String(region || '').trim().toUpperCase() || n.toLowerCase() === String(region || '').trim().toLowerCase())?.[0] || '';
export function taxRowHtml(rule = {}) { const at = stateOf(rule.region); return `<div class="st-tax" data-st-tax="${esc(rule.id || '')}"><select class="acct-input acct-select" aria-label="State"><option value="">Choose a state…</option>${STATES.map(([c, n]) => `<option value="${c}"${c === at ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select><label class="st-rate"><input class="acct-input" type="number" min="0" max="25" step="0.001" inputmode="decimal" aria-label="Rate in percent" value="${rule.rateBps ? Number(rule.rateBps) / 100 : ''}"><span>%</span></label>${iconBtn('store-tax-remove', 'trash', 'Take this state out')}</div>`; }
/** As many lines as the text takes, so it stands there whole to be read. */
const rowsOf = text => Math.min(40, Math.max(5, String(text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 74)), 1)));
/** The three policies to read and change, and the states where sales tax is collected. A tax rule of another country stays as it is and is said. */
export function policiesHtml(s) {
  const area = (k, label) => `<label class="acct-label" for="st_${k}">${label}</label><textarea class="acct-input st-policy" id="st_${k}" rows="${rowsOf(s[k])}" maxlength="12000">${esc(s[k] || '')}</textarea>`, rules = s.taxRules || [], here = rules.filter(r => r.country === 'US' && stateOf(r.region)), other = rules.length - here.length;
  return windowHtml('Policies and sales tax', 'Policies and sales tax', 'These are written for your store. Customers accept them before they pay, so read them and change what you like.', `${area('terms', 'Terms')}${area('privacyPolicy', 'Privacy')}${area('returnPolicy', 'Returns')}
      <div class="acct-label st-tax-h">Sales tax</div><p class="acct-card-note">Add each state where your business has a sales tax permit, with the rate you collect. No state means that no sales tax is collected.${other ? ` ${other === 1 ? 'One more rule' : `${other} more rules`} of your store stay as they are.` : ''}</p>
      <div id="stTaxes">${here.map(taxRowHtml).join('')}</div><div class="act-row">${leadBtn('store-tax-add', 'plus', 'Add a state')}</div>`, '<button class="btn btn-primary" type="button" data-st-confirm>These are right</button>', ' is-wide');
}
/** What the window holds, checked: { patch } for the store's settings, or { error, at }. */
export function policiesInput({ terms, privacyPolicy, returnPolicy, taxes = [], had = [] }) {
  const text = { terms: String(terms || '').trim(), privacyPolicy: String(privacyPolicy || '').trim(), returnPolicy: String(returnPolicy || '').trim() }, words = { terms: 'terms', privacyPolicy: 'privacy policy', returnPolicy: 'returns policy' }, empty = Object.keys(text).find(k => !text[k]); if (empty) return { error: `Your store needs its ${words[empty]}.`, at: `#st_${empty}` };
  const rows = [], seen = new Set(); for (const t of taxes) { if (!t.region && !String(t.rate || '').trim()) continue; const rate = Number(t.rate); if (!t.region) return { error: 'Choose the state for that rate, or take the row out.' }; if (!(rate > 0 && rate <= 25)) return { error: `Enter the sales tax rate for ${STATES.find(x => x[0] === t.region)?.[1] || t.region} in percent, for example 8.25.` }; if (seen.has(t.region)) return { error: `${STATES.find(x => x[0] === t.region)?.[1]} is there twice.` }; seen.add(t.region); const old = had.find(r => r.id === t.id); rows.push({ ...(old || {}), id: t.id || `tax-us-${t.region.toLowerCase()}`, country: 'US', region: old && stateOf(old.region) === t.region ? old.region : t.region, rateBps: Math.round(rate * 100) }); }
  return { patch: { ...text, taxRules: [...had.filter(r => !(r.country === 'US' && stateOf(r.region))), ...rows], policiesRead: true } };
}
export function nameHtml({ name = '', email = '' } = {}) {
  return windowHtml('Name and email', 'Your store’s name and email', 'Customers see the name, and their answers go to the email.', `<label class="acct-label" for="stName">Store name</label><input class="acct-input" id="stName" type="text" maxlength="120" value="${esc(name)}"><label class="acct-label" for="stEmail">Email for customers</label><input class="acct-input" id="stEmail" type="email" inputmode="email" autocomplete="email" maxlength="254" value="${esc(email)}">`, '<button class="btn btn-primary" type="button" data-st-confirm>Save</button>');
}
export function nameInput({ name, email }) { const n = String(name || '').trim(), m = String(email || '').trim(); return !n || n.length > 120 ? { error: 'Give your store a name, up to 120 characters.', at: '#stName' } : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? { error: 'Enter the email your customers can write to.', at: '#stEmail' } : { patch: { name: n, contactEmail: m } }; }

const KIND = { new: ['New', 'is-verified'], changed: ['Changed', 'is-pending'], gone: ['Gone', 'is-bad'], waits: ['Not ready', ''] };
/** The list before a store starts to follow Printful: every product that would change, and how; nothing has changed yet. `c`: null while Printful is asked. */
export function changesHtml(c, { asked = 0 } = {}) {
  const list = c?.products || [], body = !c || c.more !== null && c.more !== undefined ? `<p class="acct-card-note st-work" role="status">${spin} <span>${c ? `Looking at Printful: ${asked} of ${c.total} products…` : 'Asking Printful what it has…'}</span></p>` : '';
  const rows = list.map(p => `<li class="st-change"><span class="acct-tag ${KIND[p.kind]?.[1] || ''}">${KIND[p.kind]?.[0] || ''}</span><span class="st-good-t"><b>${esc(p.name)}</b><small>${p.words.map(esc).join('<br>')}</small></span></li>`).join('');
  const done = c && (c.more === null || c.more === undefined), same = done && c.untouched ? `<p class="acct-card-note">${c.untouched === 1 ? 'One product is' : `${c.untouched} products are`} the same in both and ${c.untouched === 1 ? 'stays' : 'stay'} as ${c.untouched === 1 ? 'it is' : 'they are'}.</p>` : '';
  return windowHtml('What would change', 'If your store follows Printful', 'This is what would change in your store now. Your names, your words, your own prices, what is on sale and your orders stay. From then on it happens by itself.', `${rows ? `<ul class="st-changes">${rows}</ul>` : ''}${done && !rows ? '<p class="acct-card-note">Nothing changes today: your store has everything as Printful has it.</p>' : ''}${same}${body}`,
    `<button class="btn btn-ghost" type="button" data-st-close>Not now</button><button class="btn btn-primary" type="button" data-st-confirm ${done ? '' : 'disabled'}>Follow Printful</button>`, ' is-wide');
}
/** While products come in, in numbers the platform gave. */
export function comingWords(s) { const g = s?.goods?.total || 0, left = Number(s?.left || 0); return left > 0 ? `Bringing in your products: ${g} of ${g + left}…` : 'Bringing in your products…'; }
