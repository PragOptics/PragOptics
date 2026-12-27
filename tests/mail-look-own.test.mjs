// THE LOOK OF AN ENVIRONMENT'S OWN MAIL ON THE MAIL CARD (PO-0214; Cameron, 2026-12-26: "i wanted the mail fixed in style as well. you can do that prior to
// the website going live, and once it is live, we can link it"). One entry above the sites: every email that is about no one site. The same form as a
// site's look; with a published site it can follow that one. The real card runs here on answers in the route's own shape (v1/environment/mail/look).
//
//   node --test tests/mail-look-own.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
globalThis.CSS = { escape: s => s };
const { setMailContext, resetMail, loadMail, mailHtml, mailAction, mailChange } = await import('../src/account/mailCard.js');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), later = () => new Promise(r => setTimeout(r, 5));
const PLAIN = { brandName: 'deondra83', logoUrl: '', primaryColor: '#6e3cc6', background: '#ffffff', textColor: '#1d1b26', fontFamily: 'system', footerWords: 'Sent by deondra83', derived: false };
async function card({ look = { theme: PLAIN, source: 'default', site: '' }, sites = [], write = true, missing = false } = {}) {
  resetMail(); const calls = []; let now = look;
  const deps = { escapeHtml: esc, friendlyError: (x, f) => f, fmtDate: d => String(d), apiFetch: async (url, o = {}) => {
    if (/\/mail\/look/.test(url)) { calls.push([o.method || 'GET', o.body ? (typeof o.body === 'string' ? JSON.parse(o.body) : o.body) : null]); if (missing) throw Object.assign(new Error('Not Found'), { status: 404 }); const b = calls.at(-1)[1] || {};
      if (o.method === 'PUT') now = b.site ? { theme: { ...PLAIN, brandName: 'The Shop', primaryColor: '#00aa55', derived: true }, source: 'linked', site: b.site } : { theme: { ...now.theme, ...b, derived: false }, source: 'set', site: '' }; if (o.method === 'DELETE') now = { theme: PLAIN, source: sites.length ? 'website' : 'default', site: '' }; return { ok: true, ...now }; }
    if (/\/environment\/mailers/.test(url)) return { ok: true, mailers: [{ address: 'support@shop.example', displayName: 'support', notify: [], notifyRoles: [], confirmVisitor: false }], default: 'support@shop.example', carrier: 'own' };
    if (/\/environment\/publish/.test(url)) return { sites }; if (/\/environment\/modules/.test(url)) return { modules: [] }; throw Object.assign(new Error('x'), { status: 403, data: {} }); } };
  setMailContext(deps, { url: u => u, body: b => b, canWrite: () => write, myRole: () => 'owner', lane: () => 'live', view: () => ({ tenant: { ownerEmail: 'o@shop.example' }, canReadTeam: false }), sites: () => sites, siteName: s => s.slug, card: (o) => o.body, cardHtml: (o) => String(o.body || o.html || '') });
  await loadMail(); const html = () => mailHtml(), own = () => { const h = html(), a = h.indexOf('data-row="site:*"'); return a < 0 ? '' : h.slice(a, h.indexOf('data-row="site:', a + 10) > 0 ? h.indexOf('data-row="site:', a + 10) : undefined); }; return { html, own, calls, open: async () => { mailAction('mail-theme-open', { dataset: { slug: '*' } }); await later(); } };
}
const field = (k, value) => ({ target: { closest: s => (/data-mail-theme-field/.test(s) ? { dataset: { mailThemeField: k }, value, type: 'text', closest: () => ({ dataset: { mailEditor: 'theme:*' } }), parentElement: null } : null) } });
const flip = checked => ({ target: { closest: s => (/data-mail-follow/.test(s) ? { dataset: { slug: '*' }, checked } : null) } });

test('before there is a website the look is set right here: the fields stand open, no switch to a site that is not there, and what is saved goes to the environment', async () => {
  const c = await card(); assert.match(c.own(), /Your own mail/); await c.open(); assert.deepEqual(c.calls, [['GET', null]]); assert.match(c.own(), /data-mail-theme-field="primaryColor"/); assert.doesNotMatch(c.own(), /data-mail-follow/); assert.match(c.html(), /No published site yet/);
  mailChange(field('primaryColor', '#f57c00')); mailChange(field('brandName', 'Picante Pequin Salsa Co')); mailAction('mail-theme-save', { dataset: { slug: '*' } }); await later(); assert.deepEqual(c.calls.at(-1), ['PUT', { brandName: 'Picante Pequin Salsa Co', primaryColor: '#f57c00' }]); assert.match(c.own(), /set by you/);
});
test('the name beside the logo is a tick of its own, kept while it is off and sent when it changes', async () => {
  const c = await card({ look: { theme: { ...PLAIN, logoUrl: 'https://x.example/l.png' }, source: 'set', site: '' } }); await c.open(); assert.match(c.own(), /data-mail-theme-field="nameBeside"(?![^>]*checked)/); mailChange({ target: { closest: s => (/data-mail-theme-field/.test(s) ? { dataset: { mailThemeField: 'nameBeside' }, type: 'checkbox', checked: true, value: 'on', closest: () => ({ dataset: { mailEditor: 'theme:*' } }) } : null) } });
  mailAction('mail-theme-save', { dataset: { slug: '*' } }); await later(); assert.deepEqual(c.calls.at(-1), ['PUT', { nameBeside: true }]); assert.match(c.own(), /data-mail-theme-field="nameBeside"[^>]*checked/);
});
test('the pencil says whose look it opens, and the tick for the name opens as soon as a logo is typed', async () => {
  const c = await card(); assert.match(c.own(), /Set the look of your own mail/); assert.doesNotMatch(c.own(), /mail's mail/); await c.open(); const tick = { disabled: true }, editor = { dataset: { mailEditor: 'theme:*' }, querySelector: () => tick }, typed = value => ({ target: { closest: s => (/data-mail-theme-field/.test(s) ? { dataset: { mailThemeField: 'logoUrl' }, value, type: 'url', closest: () => editor } : null) } });
  mailChange(typed('https://x.example/l.png')); assert.equal(tick.disabled, false); mailChange(typed(' ')); assert.equal(tick.disabled, true);
});
test('with a published site it can follow it: one press when nothing was set, two when a look of one\'s own would be forgotten; with several the person picks which', async () => {
  const c = await card({ look: { theme: { ...PLAIN, primaryColor: '#f57c00' }, source: 'set', site: '' }, sites: [{ slug: 'shop', address: 'x' }] }); await c.open(); assert.match(c.own(), /data-mail-follow/); mailChange(flip(true)); await later(); assert.equal(c.calls.length, 1, 'the first press only asks'); assert.match(c.own(), /Press the switch again/); mailChange(flip(true)); await later(); assert.deepEqual(c.calls.at(-1), ['PUT', { site: 'shop' }]); assert.match(c.own(), /follows the website/);
  const two = await card({ look: { theme: PLAIN, source: 'website', site: '' }, sites: [{ slug: 'shop', address: 'x' }, { slug: 'blog', address: 'y' }] }); await two.open(); assert.match(two.own(), /data-mail-look-site/); mailChange({ target: { closest: s => (/data-mail-look-site/.test(s) ? { value: 'blog' } : null) } }); await later(); assert.deepEqual(two.calls.at(-1), ['PUT', { site: 'blog' }]);
});
test('a person who may not change it sees where the look comes from and no control; a lane without the door says so', async () => { const c = await card({ write: false }); assert.match(c.own(), /Your own mail/); assert.doesNotMatch(c.own(), /mail-theme-open/); const old = await card({ missing: true }); await old.open(); assert.match(old.own(), /does not keep a mail look yet/); });
