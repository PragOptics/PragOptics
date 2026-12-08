import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastHtml, resetHtml, sizeWords, centsWords } from '../src/account/bandwidthForecast.js';

// the backend's forecast (PragOpticsBE auth/bandwidthForecast.js forecastOf) for a ShadyEase-sized Free site:
// everything 43 MB a visit, a first screen 1.4 MB, half of the month's 1 GB counted by December 7, 21:05 UTC
const MB = 1024 * 1024, GB = 1024 * MB;
const shady = {
  site: 'shadyease', tier: 'free', allowanceBytes: GB, usedBytes: 512 * MB, remainingBytes: 512 * MB, paused: false,
  worst: { visitBytes: 43 * MB, perMonth: 23, left: 11 }, best: { visitBytes: 1468006, perMonth: 731, left: 365 },
  pace: { dailyBytes: 78e6, since: '2026-12-01T00:00:00.000Z', pauseAt: '2026-12-14T18:10:00.000Z', thisMonth: true },
  next: { tier: 'user', allowanceBytes: 10 * GB, worst: { perMonth: 238 }, best: { perMonth: 7314 } }, payg: null
};
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('sizes and cents in the words the card uses', () => {
  assert.equal(sizeWords(43 * MB), '43 MB'); assert.equal(sizeWords(1468006), '1.4 MB'); assert.equal(sizeWords(1084647014), '1.01 GB'); assert.equal(sizeWords(10 * GB), '10 GB'); assert.equal(sizeWords(0), '0 MB');
  assert.equal(centsWords(0.84), '0.84¢'); assert.equal(centsWords(0.03), '0.03¢'); assert.equal(centsWords(4.2), '4.2¢'); assert.equal(centsWords(120), '$1.20');
});

test('the forecast leads with the worst case, then the best, the date it would pause at this month\'s pace, the plan above, and one line that says what the figures are not, linking the explainer', () => {
  const t = text(forecastHtml(shady, { label: 'shadyease' }));
  assert.ok(t.startsWith('shadyease: At worst, about 11 more full visits this month'), t);
  for (const words of ['a full visit is 43 MB, every photo loaded and every video played', 'At best, about 365 visits that only open the first screen (1.4 MB each)', 'At this month\'s pace it pauses on December 14.', 'Your plan carries about 23 full visits a month; the User plan carries about 238.', 'Estimates from the site\'s published files, not a promise', 'How this forecast works']) assert.ok(t.includes(words), words);
  assert.ok(t.indexOf('At worst') < t.indexOf('At best'), 'worst first');
  assert.match(forecastHtml(shady), /data-explain="bandwidth-forecast"/);
  // the compact line beside "Bandwidth this month" keeps the worst case, the pace, the plan above and the link
  const c = text(forecastHtml(shady, { compact: true }));
  assert.ok(c.includes('At worst, about 11 more full visits this month') && c.includes('pauses on December 14') && c.includes('the User plan carries about 238') && c.includes('How this forecast works'), c);
  assert.ok(!c.includes('At best'), 'the compact line leaves the best case to the card');
});

test('paused, slow, nothing counted, a paid plan with pay as you go, the top plan; nothing for no forecast; everything escaped', () => {
  const paused = { ...shady, paused: true, remainingBytes: 0, worst: { ...shady.worst, left: 0 }, best: { ...shady.best, left: 0 }, pace: { dailyBytes: null, since: '2026-12-01T00:00:00.000Z', pauseAt: '2026-12-07T22:11:02.000Z', thisMonth: true } };
  assert.ok(text(forecastHtml(paused)).includes('Paused on December 7: no visits are served until the month turns or the bandwidth is reset.'));
  assert.ok(text(forecastHtml({ ...shady, pace: { ...shady.pace, thisMonth: false, pauseAt: '2027-01-09T00:00:00.000Z' } })).includes('At this month\'s pace it lasts the month.'));
  assert.ok(!/pace/.test(text(forecastHtml({ ...shady, pace: null }))), 'no pace before anything counted');
  const paid = { ...shady, tier: 'user', allowanceBytes: 10 * GB, next: { tier: 'partner', allowanceBytes: 50 * GB, worst: { perMonth: 1190 }, best: { perMonth: 36571 } }, payg: { rateCents: 20, worstCents: 0.84, bestCents: 0.03 } };
  const pt = text(forecastHtml(paid));
  assert.ok(pt.includes('the Partner plan carries about 1,190') && pt.includes('With pay as you go, each full visit past the allowance costs about 0.84¢.'), pt);
  assert.ok(text(forecastHtml({ ...paid, next: null })).includes('Your plan carries about 23 full visits a month.'));
  assert.equal(forecastHtml(null), ''); assert.equal(forecastHtml({}), '');
  assert.doesNotMatch(forecastHtml({ ...shady }, { label: '<img src=x onerror=1>' }), /<img/);
});

test('the owner\'s reset on the card: Free resets once a month, then says when it was used and when the next comes; a paid owner asks once and sees what became of it; a member sees the state and no button', () => {
  const at = new Date('2026-12-08T12:00:00Z');
  let h = resetHtml({ kind: 'self', canAct: true, available: true, usedAt: null }, { at });
  assert.match(h, /data-acct-action="bw-reset"/); assert.ok(text(h).includes('Once a month you can reset this month\'s bandwidth yourself'));
  h = resetHtml({ kind: 'self', canAct: true, available: false, usedAt: '2026-12-08T09:00:00.000Z' }, { at });
  assert.doesNotMatch(h, /data-acct-action/); assert.ok(text(h).includes('You used this month\'s reset on December 8. The next one is there on January 1.'));
  h = resetHtml({ kind: 'self', canAct: false, available: true, usedAt: null }, { at });
  assert.doesNotMatch(h, /data-acct-action/); assert.ok(text(h).includes('The account owner can reset this month\'s bandwidth once a month.'));
  assert.equal(resetHtml({ kind: 'self', canAct: true, available: false, usedAt: null }, { at }), '', 'nothing counted yet: nothing to offer');
  h = resetHtml({ kind: 'request', canAct: true, available: true, request: null }, { at });
  assert.match(h, /data-acct-action="bw-ask"/); assert.ok(text(h).includes('Once a month you can ask PragOptics to reset this month\'s bandwidth'));
  const words = { pending: 'You asked on December 8. PragOptics has not decided yet; you hear by email.', approved: 'PragOptics approved your request on December 8: this month counts from then.', declined: 'PragOptics did not approve this month\'s request. You can ask again on January 1.', expired: 'This month\'s request closed when the month turned.' };
  for (const [status, w] of Object.entries(words)) {
    h = resetHtml({ kind: 'request', canAct: true, available: false, request: { status, at: '2026-12-08T09:00:00.000Z', decidedAt: '2026-12-08T10:00:00.000Z' } }, { at });
    assert.doesNotMatch(h, /data-acct-action/); assert.ok(text(h).includes(w), status);
  }
  assert.ok(text(resetHtml({ kind: 'request', canAct: false, available: true, request: null }, { at })).includes('The account owner can ask PragOptics for a reset once a month.'));
  assert.match(resetHtml({ kind: 'self', canAct: true, available: true }, { at, busy: true }), /disabled/);
  assert.equal(resetHtml(null), '');
});
