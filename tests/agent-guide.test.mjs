// THE GUIDE FOR AI ASSISTANTS (/agent/) STAYS TRUE TO THE CODE (2026-12-11, Cameron: an AI browser "can not make mistakes
// on what tools of the platform do what"). The page is generated from the site's templates by scripts/gen-agent-guide.mjs;
// these tests fail when the committed page and a fresh generation differ, when a file that draws controls has no area,
// when any control has no accessible name, or when a press an assistant must leave to the person is classed as harmless.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideFacts, guideMarkdown, guideHtml } from '../scripts/gen-agent-guide.mjs';
import { controlsIn, kindOf } from '../scripts/controls-scan.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const facts = guideFacts();

test('the committed guide is exactly what the code generates today (run node scripts/gen-agent-guide.mjs)', () => {
  assert.equal(read('agent/guide.md'), guideMarkdown(facts));
  assert.equal(read('agent/index.html'), guideHtml(facts));
});

test('every template file that draws a control has an area, and the guide covers every control', () => {
  assert.deepEqual(facts.unmapped, [], 'add these files to AREAS in scripts/gen-agent-guide.mjs');
  assert.ok(facts.total >= 400, 'the scan reads the whole site: ' + facts.total);
  assert.equal(facts.areas.reduce((n, a) => n + a.count, 0), facts.total, 'every control lands in one area');
});

test('a button drawn through the panel\'s helpers (leadBtn, iconBtn, stateLead, stateIcon) is a control with its name and action', () => {
  // the cards draw most buttons through src/account/cards.js; the guide listed none of them until 2026-12-18 (the SharePoint
  // card's Add an admin, Take it off this list and the rest were missing from the published guide)
  const src = "`${leadBtn('sp-add', 'plus', 'Add a site')}${iconBtn({ ap: 'remove' }, 'trash', 'Remove the request', `data-req=\"${e(r.id)}\"`)}" +
    "${stateLead({ ap: 'sharepoint-approve' }, 'check', r.kind === 'sharepoint.named' ? 'Approve' : 'Approve and make it', { out: busy, busyWord: 'Approving…' })}" +
    "${leadBtn('sp-forget', 'trash', st.busy === 'forget' ? 'Taking it off…' : 'Take it off this list', `data-url=\"${esc(u)}\"`)}" +
    "${stateIcon(refreshAction, 'refresh', 'Read again', { out: reading })}`" +
    "; export function leadBtn(action, name, label) { return stateLead(action, name, label); }";
  const found = controlsIn(src);
  assert.deepEqual(found.map(c => [c.name, c.action, c.named]), [
    ['Add a site', 'sp-add', true], ['Remove the request', 'remove', true], ['Approve or Approve and make it', 'sharepoint-approve', true],
    ['Take it off this list', 'sp-forget', true], ['Read again', '', true]]);
  assert.deepEqual(found.map(c => kindOf(c)), ['change', 'remove', 'decide', 'remove', 'look']);
  // and the SharePoint card's own presses are in the published guide
  const md = guideMarkdown(facts);
  for (const name of ['Add an admin', 'Take it off this list', 'Approve PragOptics for SharePoint', 'Read this site']) assert.ok(md.includes(name), name);
});

test('every control on the site has an accessible name', () => {
  assert.deepEqual(facts.unnamed, []);
  // the scan sees a control without a name: an icon-only button, an icon-only link, an icon-only role="button"
  const bad = controlsIn('<button class="btn" type="button">${ico("trash")}</button><a href="/x">${ico("gear")}</a><div role="button" tabindex="0">${ico("x")}</div><button type="button">Save</button>');
  assert.deepEqual(bad.map(c => c.named), [false, false, false, true]);
  // an aria-label, an image's alt text, or words drawn from the data name a control
  const good = controlsIn('<button type="button" aria-label="Delete row">${ico("trash")}</button><a href="/i.png"><img src="/i.png" alt="Logo"></a><button type="button">${esc(label)}</button>');
  assert.deepEqual(good.map(c => c.named), [true, true, true]);
});

test('the presses that are the person\'s alone are never classed as harmless', () => {
  const k = (html) => kindOf(controlsIn(html)[0]);
  assert.equal(k('<button type="button" id="coPayBtn">${state.busy ? \'Processing…\' : `Pay ${formatPrice(t)}`}</button>'), 'money');
  assert.equal(k('<button type="button">Save Payment Method &amp; Activate</button>'), 'money');
  assert.equal(k('<button type="button">Place selected supplier order</button>'), 'money');
  assert.equal(k('<button type="button">Close account</button>'), 'remove');
  assert.equal(k('<button type="button" data-env-action="conn-remove">Remove?</button>'), 'remove');
  assert.equal(k('<button type="button" data-acct-action="logout">Sign out</button>'), 'signin');
  assert.equal(k('<button type="button">Resend the code</button>'), 'signin');
  assert.equal(k('<button type="button" data-action="accept">Accept invite</button>'), 'decide');
  // and the ones that only go somewhere are not dressed up as dangerous
  assert.equal(k('<button type="button">Cancel</button>'), 'look');
  assert.equal(k('<button class="wr-tab" type="button" role="tab" data-wr-mode="transfer">Transfer</button>'), 'look');
  assert.equal(k('<button type="button" data-action="buy">Add to cart</button>'), 'change');
  // every row the guide shows for a person-only kind says the person presses it
  const md = read('agent/guide.md');
  for (const kind of ['Money', 'Remove', 'Sign-in', 'Decide']) assert.match(md, new RegExp('\\| ' + kind + ' \\| [^|]+\\| The person \\|'));
});

test('the guide states the rules and is reachable from the sitemap, llms.txt, the footer and the noscript links', () => {
  const md = read('agent/guide.md');
  assert.match(md, /## What an assistant never does on its own/);
  for (const w of ['Money', 'Remove', 'Sign-in', 'Decide']) assert.match(md, new RegExp('- \\*\\*' + w + ':\\*\\*'));
  assert.match(md, /never types a password, a code, a card number or a key/);
  assert.match(read('sitemap.xml'), /<loc>https:\/\/pragoptics\.com\/agent\/<\/loc>/);
  assert.match(read('llms.txt'), /\(https:\/\/pragoptics\.com\/agent\/\)/);
  assert.match(read('views/footer.view.html'), /href="\/agent\/"/);
  assert.match(read('index.html'), /<noscript>[\s\S]*href="\/agent\/"[\s\S]*<\/noscript>/);
});
