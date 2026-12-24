// THE FREE MAILER IN THE MAIL SECTION (Cameron, 2026-12-23, on Robbie's account read as his Live Agent: "the no mailer, it is
// not correct ... he has a free mailer"). The section said "3 forms · no mailer", tagged every form "no mailer" and said nothing
// is sent, because it counted only a mailer made on the Licensing tab. The server says who carries the account's email (GET
// v1/environment/mailers `carrier`), and everyone who reads the card is told. The real card runs here (src/account/mailCard.js),
// on answers in the routes' own shapes.
//
//   node --test tests/mail-card-free-mailer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = globalThis.document || { getElementById: () => null };
const { setMailContext, resetMail, loadMail, mailHtml } = await import('../src/account/mailCard.js');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FORMS = { ok: true, modules: [
  { installId: '482f5a2c', name: 'ShadyEase Reviews', enabled: true, settings: { site: 'shadyease' }, manifest: { id: 'reviews', doors: ['submissions', 'reader'], table: 'reviews', actions: [] } },
  { installId: '7c1d', name: 'ShadyEase Quote Requests', enabled: true, settings: { site: 'shadyease', notify_to: ['crew@example.com'], confirm_visitor: true }, manifest: { id: 'intake', doors: ['submissions'], table: 'quotes', actions: [] } }
] };

/** The section as one person sees it. `mailers` is the answer of GET v1/environment/mailers, or an error the request throws. */
async function section(mailers, { role = 'agent', lane = 'live', write = false } = {}) {
  resetMail();
  const deps = { escapeHtml: esc, friendlyError: (x, f) => f, fmtDate: (d) => String(d), apiFetch: async (url) => {
    if (/\/environment\/mailers/.test(url)) { if (mailers instanceof Error) throw mailers; return { ok: true, ...mailers }; }
    if (/\/environment\/modules/.test(url)) return FORMS;
    if (/\/environment\/publish/.test(url)) return { sites: [] };
    throw Object.assign(new Error('not for this role'), { status: 403, data: {} });
  } };
  setMailContext(deps, { url: (u) => u, body: (b) => b, canWrite: () => write, myRole: () => role, lane: () => lane, view: () => ({ tenant: { ownerEmail: 'robbie@example.com' }, canReadTeam: false }), sites: () => [], siteName: (s) => s, cardHtml: ({ summary, body }) => `<p id="summary">${summary}</p>${body}` });
  await loadMail();
  const html = mailHtml();
  return { html, summary: /<p id="summary">([^<]*)<\/p>/.exec(html)[1], text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') };
}
const NONE = { mailers: [], default: '', sendProvenAt: null };

test('a Free account has the free mailer: the section, its mailers and every form say so, to its Live Agent and to its owner', async () => {
  for (const role of ['agent', 'owner', 'member']) {
    const s = await section({ ...NONE, carrier: 'notify' }, { role });
    assert.equal(s.summary, '2 forms · free mailer', role);
    assert.doesNotMatch(s.text, /no mailer|nothing is sent/i, role);
    assert.match(s.text, /Your mailers Free mailer default Emails the owner, and nobody else, when something comes in or waits for a decision\. The sender gets no copy\./);
    assert.equal((s.html.match(/<span class="acct-tag ">free mailer<\/span>/g) || []).length, 2, 'each form');
    // what the free mailer does, whatever the form's own list or switch says: the owner alone, and never the person who wrote in
    assert.equal((s.text.match(/it tells the owner and does not confirm to the sender\./g) || []).length, 2, role);
    assert.doesNotMatch(s.html, />confirms</);
  }
});

test('subscribed, and the account\'s own mailer has not sent its test: the free mailer goes on, beside the one made', async () => {
  const s = await section({ mailers: [{ address: 'forms@shades.com', displayName: 'Shades', notify: [], notifyRoles: [], confirmVisitor: true }], default: 'forms@shades.com', sendProvenAt: null, carrier: 'carry' });
  assert.equal(s.summary, '2 forms · 1 mailer');
  assert.match(s.text, /Free mailer Emails the owner, and nobody else, .*It carries your email until your own mailer has sent its test\./);
  assert.match(s.text, /forms@shades\.com/);
  assert.equal((s.html.match(/<span class="acct-tag ">free mailer<\/span>/g) || []).length, 2);
});

test('an account\'s own mailer, one with none, and a backend that does not say yet read as before', async () => {
  const own = await section({ mailers: [{ address: 'forms@shades.com', displayName: 'Shades', notify: [], notifyRoles: [], confirmVisitor: true }], default: 'forms@shades.com', sendProvenAt: '2026-12-01T00:00:00Z', carrier: 'own' });
  assert.equal(own.summary, '2 forms · 1 mailer'); assert.doesNotMatch(own.text, /free mailer/i); assert.match(own.text, /from forms@shades\.com/);
  for (const carrier of [{ carrier: 'none' }, {}]) {
    const none = await section({ ...NONE, ...carrier });
    assert.equal(none.summary, '2 forms · no mailer'); assert.match(none.text, /nothing is sent until a mailer exists/);
  }
});

test('mailers that could not be read are never called none', async () => {
  const s = await section(Object.assign(new Error('member and above'), { status: 403, data: { code: 'ROLE_REQUIRED' } }), { role: 'viewer' });
  assert.equal(s.summary, '2 forms'); assert.doesNotMatch(s.text, /no mailer/i);
});

test('the editor of a form says what the free mailer does with the people picked', async () => {
  const { toldNote } = await import('../src/account/mailRouting.js');
  assert.equal(toldNote({ source: 'owner', people: [], roles: [] }, { free: true }), 'The free mailer tells the owner and nobody else.');
  assert.equal(toldNote({ source: 'form', people: ['crew@example.com'], roles: ['admin'] }, { free: true }), 'The free mailer tells the owner and nobody else; a mailer of your own tells crew@example.com and every admin.');
});
