// "Send review email" on the platform's Builds queue: the board's current submission is emailed to the configured reviewers
// again, without submitting or approving anything (backend functions/builds.js notify-review). The page is drawn and pressed
// as a person would, on the small page (tests/small-page.mjs); every other press of the two builds pages is in
// tests/builds-lists.test.mjs. Until 2026-12-25 this file ran the page's source as a plain script with its imports cut away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { smallPage } from './small-page.mjs';
import { renderBuildsQueue, renderMyBuilds } from '../src/account/buildsDesk.js';
import { esc } from '../src/ui/words.js';

const page = smallPage('<main id="acctMain"></main>');
const rows = () => [
  { buildId: 'pending001', name: 'Apparel Designer', version: '1.0.1', type: 'module', status: 'pending', mine: true, submittedAt: '2026-12-01T15:00:00Z' },
  { buildId: 'published001', name: 'Prior', version: '1.0.0', type: 'module', status: 'published', mine: true, publishedAt: '2026-11-20T15:00:00Z' }
];
async function desk(render, answer) {
  const requests = [];
  await render(page.one('#acctMain'), {
    escapeHtml: esc, fmtDate: () => 'Dec 1, 2026', friendlyError: e => e.message, isAdmin: () => true, cachedPing: () => null,
    showError(id, text) { const el = document.getElementById(id); el.textContent = text; el.hidden = !text; },
    async apiFetch(url, options) { requests.push({ url, options }); return options ? { ok: true, mailed: 1 } : { builds: rows(), ...answer }; }
  });
  await page.settle();
  return requests;
}
const emails = () => page.all('#acctMain [data-build-action="notify-review"]').map(b => b.dataset.id);

test('review email action is only on pending operator rows, not customer My Builds or published rows', async () => {
  await desk(renderBuildsQueue, { reviewEmail: true });
  assert.deepEqual(emails(), ['pending001']);
  await desk(renderMyBuilds, { reviewEmail: true });
  assert.deepEqual(emails(), []);
  await desk(renderBuildsQueue, {});
  assert.deepEqual(emails(), [], 'old backend does not expose the new action before rollout');
});
test('send review email posts to the resend route and reports pending status without approving', async () => {
  const requests = await desk(renderBuildsQueue, { reviewEmail: true });
  await page.press('[data-build-action="notify-review"]');
  const post = requests.filter(r => r.options);
  assert.equal(post.length, 1); assert.match(post[0].url, /\/admin\/builds\/pending001\/notify-review$/);
  assert.equal(post[0].options.method, 'POST');
  assert.match(page.words(page.one('[data-said]')), /still awaiting review/);
  assert.equal(page.words(page.one('[data-build-row="pending001"] .acct-tag')), 'Awaiting review');
});
