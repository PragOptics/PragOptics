/* THE WALK THROUGH GOOGLE (PO-0297, 2027-01-01): from the sign-in at Google to the first answer of a person's own Gemini account, in one window. What stands, whose turn it is and the words for it come from the platform
 * (PragOpticsBE auth/googleSetup.js), which does everything Google lets a program do; this draws it, sends the presses, and goes on by itself when the person is back from Google's page. A closed window loses nothing:
 * the platform keeps where the walk stands, and the account's row says what is left. */
import { esc } from '../ui/words.js';
import { ico, leadBtn, iconBtn, openModal } from './cards.js';
import { banner, strip, lines, spin } from './walkParts.js';

const TURN = { yours: ['check', 'Your next step', 'Yours to do'], google: ['external', 'Your part at Google', 'Yours to do'], wait: ['clock', 'Google is at it', 'Nothing to do'], ours: ['alert', 'Ours to finish', 'Nothing to do'], done: ['check', 'Done', ''] };
const LOOKING = { title: 'Reading your Google account', words: 'This takes a few seconds.' }, BACK = { title: 'Looking at Google again', words: 'This takes a few seconds.' }, SETTING = { title: 'Setting it up at Google', words: 'PragOptics does this for you. It takes up to a minute.' };
const AWAY = 3000;   // back from Google's page sooner than this, nothing can have changed there

/** What of the choices holds: the project and the billing account somebody picked, else the ones the platform proposes. `billed`: the project has its own billing account and keeps it. */
export function chosen(choices, picked = {}) {
  const c = choices || { projects: [], accounts: [] }, project = picked.project ?? c.project ?? '', account = picked.account ?? c.account ?? '', billed = !!c.projects.find(p => p.id === project)?.billed;
  return { project, account: billed ? '' : account, billed, owes: !billed && c.accounts.length > 1 && !account };
}
/** The fields of a choice, only where there is something to choose; with one billing account it is said who will pay. */
export function choicesHtml(choices, picked = {}) {
  const c = choices; if (!c) return ''; const at = chosen(c, picked), own = c.projects.some(p => p.id !== 'new'), option = (id, text, on) => `<option value="${esc(id)}"${on ? ' selected' : ''}>${esc(text)}</option>`;
  const project = own ? `<label class="acct-label" for="gwProject">Project at Google</label><select class="acct-input acct-select" id="gwProject">${at.project ? '' : option('', 'Choose a project', true)}${c.projects.map(p => option(p.id, `${p.name}${p.note ? ` (${p.note})` : ''}`, p.id === at.project)).join('')}</select>` : '';
  const one = c.accounts.length === 1 ? c.accounts[0] : null, pays = at.billed ? '<p class="acct-card-note gw-pays">Google bills it to the account this project already has.</p>' : one ? `<p class="acct-card-note gw-pays">Google will bill <b>${esc(one.name)}</b>.</p>` : c.accounts.length ? `<label class="acct-label" for="gwAccount">Who pays</label><select class="acct-input acct-select" id="gwAccount">${at.account ? '' : option('', 'Choose a billing account', true)}${c.accounts.map(a => option(a.id, a.name, a.id === at.account)).join('')}</select>` : '';
  return project || pays ? `<div class="gw-choose">${project}${pays}</div>` : '';
}
const nothingToChoose = (v) => !!v.now.pick && !v.choices?.[v.now.pick === 'account' ? 'accounts' : 'projects'].length;
/** What the person does at Google, one action after the other, as they have it beside them in the other tab. */
const todoHtml = (list) => (list?.length ? `<ol class="gw-todo">${list.map(w => `<li>${esc(w)}</li>`).join('')}</ol>` : '');
/** The buttons of the moment: one that goes on, and beside it what else may be done. */
function pressesHtml(v) {
  const now = v.now, again = leadBtn({ gw: 'again' }, 'refresh', 'Look again', '', now.turn === 'wait' ? 'btn-primary' : '');
  if (now.turn === 'google') return `${again}<a class="btn btn-sm btn-lead btn-primary" href="${esc(now.page.link)}" target="_blank" rel="noopener noreferrer" data-gw-leave>${ico('external')}<span>${esc(now.page.word)}</span></a>`;
  if (now.turn === 'wait') return again;
  if (now.press?.do === 'signin') return leadBtn({ gw: 'signin' }, 'external', 'Sign in at Google', '', 'btn-primary');
  // what is paid for follows from this press, and its name says so to whoever reads the page for a person (scripts/controls-scan.mjs)
  if (now.press?.do === 'start') return nothingToChoose(v) ? again : `${now.kind === 'choose' ? '' : again}${leadBtn({ gw: 'setup-pay' }, 'check', now.kind === 'choose' ? 'Set it up' : now.pick === 'account' ? 'Use this account' : 'Use this project', '', 'btn-primary')}`;
  return '';
}
/** What else Google offers, under the words: its free tier, with what it does with the questions said before anybody takes it; or a payment method in place of it. */
function besideHtml(v, { arm = false } = {}) {
  const now = v.now; if (now.pay) return `<div class="st-beside gw-beside"><p class="acct-card-note">With a payment method Google asks for no check, and does not use what is asked and answered.</p>${leadBtn({ gw: 'pay' }, 'dollar', 'Use a payment method')}</div>`;
  if (!now.free) return '';
  return arm ? `<div class="st-beside gw-beside"><p class="acct-card-note">${esc(now.free)}</p><div class="act-row">${leadBtn({ gw: 'free-yes' }, 'check', 'Accept the free tier', '', 'is-armed')}${leadBtn({ gw: 'free-no' }, 'x', 'No')}</div></div>`
    : `<div class="st-beside gw-beside"><p class="acct-card-note">Google also answers without a payment method, on its free tier, and then uses what is asked and answered.</p>${leadBtn({ gw: 'free' }, 'eye', 'Read more')}</div>`;
}
/** The window's inside. v: the platform's answer, null before the first; work: what is being done, said at the press; fault: why the last request failed. */
export function walkHtml(v, { work = null, arm = false, picked = {}, fault = null } = {}) {
  if (fault && !work) return { body: `${banner(ico('alert'), 'Not finished', fault.title || 'That did not go through', fault.words, '')}${v ? strip(v.steps) : ''}`, foot: fault.signin ? leadBtn({ gw: 'signin' }, 'external', 'Sign in at Google', '', 'btn-primary') : leadBtn({ gw: 'again' }, 'refresh', 'Look again', '', 'btn-primary') };
  const now = v?.now, at = work || (now?.kind === 'working' ? now : null);
  if (!v || at) return { body: `${banner(spin, 'We are on it', (at || LOOKING).title, (at || LOOKING).words, 'Nothing to do')}${v ? strip(v.steps) + lines(v.lines) : ''}`, foot: '' };
  const [icon, over, tag] = TURN[now.turn] || TURN.yours;
  return { body: `${banner(ico(icon), over, now.title, now.words, tag)}${todoHtml(now.todo)}${strip(v.steps)}${now.todo?.length ? '' : lines(v.lines)}${nothingToChoose(v) ? `<p class="acct-card-note gw-pays">Your Google account has no ${now.pick === 'account' ? 'billing account' : 'project'} to choose from.</p>` : choicesHtml(v.choices, picked)}${now.turn === 'done' ? '<p class="acct-card-note gw-pays">Which AI answers first is your choice, on the AI page.</p>' : ''}${besideHtml(v, { arm })}`, foot: pressesHtml(v) };
}

/**
 * The window. X: send(press) -> { connection, setup }, onRow(connection), signIn(), words(error) -> text, and for a test wait(fn, ms), now().
 * One request at a time. While the platform is at work it is asked again as soon as it answers; when the person comes back from Google's page it is asked once.
 */
export function openGoogleWalk(X) {
  const clock = X.now || (() => Date.now()), later = X.wait || ((fn, ms) => setTimeout(fn, ms)), s = { v: null, work: LOOKING, arm: false, picked: {}, fault: null, busy: false, at: 0 };
  const m = openModal('evGoogleWalk', `<div class="acct-modal-mask" data-gw-close></div>
    <div class="acct-modal is-wide st-window gw-window" role="dialog" aria-modal="true" aria-label="Your Google Gemini account" tabindex="-1">
      <div class="st-window-head"><div class="acct-modal-h">Your Google Gemini account</div>${iconBtn({ gw: 'close' }, 'x', 'Close', 'data-gw-close')}</div>
      <div class="gw-body" aria-live="polite"></div><p class="acct-error" id="gwError" role="alert" hidden></p><div class="acct-modal-actions gw-foot" hidden></div>
    </div>`, {
    onKey: e => { if (e.key === 'Escape') m.close(); },
    onChange: e => { const t = e.target; if (t.id !== 'gwProject' && t.id !== 'gwAccount') return; s.picked = { ...s.picked, [t.id === 'gwProject' ? 'project' : 'account']: t.value }; paint(); m.$(`#${t.id}`)?.focus(); },
    onClick: e => {
      if (e.target.closest('[data-gw-close]')) return void m.close();
      if (e.target.closest('[data-gw-leave]')) { s.at = clock(); return; }
      const b = e.target.closest('[data-gw-action]'); if (!b || b.disabled) return; const a = b.dataset.gwAction;
      if (a === 'signin') { m.close(); return void X.signIn(); }
      if (a === 'free' || a === 'free-no') { s.arm = a === 'free'; paint(); m.$(a === 'free' ? '[data-gw-action="free-no"]' : '[data-gw-action="free"]')?.focus(); return; }
      if (a === 'again') return void ask({ do: 'again' }, BACK);
      if (a === 'free-yes' || a === 'pay') return void ask({ do: a === 'pay' ? 'pay' : 'free' }, SETTING);
      if (a === 'setup-pay') {
        const c = chosen(s.v.choices, s.picked), needs = s.v.now.kind !== 'choose' && s.v.choices.projects.length && !c.project ? 'Choose a project.' : c.owes ? 'Choose the billing account that pays.' : '';
        if (needs) { const el = m.$('#gwError'); el.textContent = needs; el.hidden = false; m.$(needs === 'Choose a project.' ? '#gwProject' : '#gwAccount')?.focus(); return; }
        return void ask({ do: 'start', project: c.project, account: c.account }, SETTING);
      }
    }
  });
  const box = m.$('.gw-window'), alive = () => box.isConnected;
  function paint() {
    const held = box.contains(document.activeElement), d = walkHtml(s.v, s), foot = m.$('.gw-foot'), err = m.$('#gwError');
    m.$('.gw-body').innerHTML = d.body; foot.innerHTML = d.foot; foot.hidden = !d.foot; err.hidden = true;
    if (held && !box.contains(document.activeElement)) box.focus({ preventScroll: true });   // what was pressed is gone: the keyboard stays in the window
  }
  async function ask(press, work) {
    if (s.busy || !alive()) return; s.busy = true; if (work) { s.work = work; s.fault = null; s.arm = false; paint(); }
    let d = null, fault = null;
    try { d = await X.send(press); } catch (ex) { const code = String(ex?.data?.code || ex?.code || ''); fault = { words: X.words(ex), signin: ['GOOGLE_NOT_CONNECTED', 'GOOGLE_RECONNECT'].includes(code), ...(code === 'GOOGLE_UNREACHABLE' ? { title: 'Google did not answer in time' } : {}) }; }
    s.busy = false; s.at = clock(); if (!alive()) { if (d?.connection) X.onRow(d.connection); return; }
    s.work = null; s.fault = fault; if (d?.setup) { s.v = d.setup; s.picked = {}; }
    paint(); if (d?.connection) X.onRow(d.connection);
    if (fault) return;
    if (s.v.again) later(() => ask(null), s.v.again);
  }
  // back from Google's page in the other tab: one look, without a press
  const back = () => { if (!alive()) { window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); return; } if (document.visibilityState === 'hidden' || s.busy || !['google', 'wait'].includes(s.v?.now?.turn) || clock() - s.at < AWAY) return; void ask(null, BACK); };
  window.addEventListener('focus', back); document.addEventListener('visibilitychange', back);
  paint(); box.focus({ preventScroll: true }); void ask(null);
  return m;
}

/* ---------- the account's row ---------- */
const LEFT = {
  billing: ['needs a payment method', 'Google needs a payment method from you, on its own page. Press Go on and it says where.'], credit: ['needs its first credit', 'Google has your billing account, and no credit on it yet. Press Go on and it says where to buy it.'],
  payment: ['payment question at Google', 'Google has a question about your payment method. Press Go on and it opens the page for it.'], terms: ['terms to accept at Google', 'Google wants you to accept its terms once. Press Go on and it opens the page for it.'],
  verify: ['check with your phone', 'Google asks for a short check with your phone before its free tier answers. Press Go on and it opens the page for it.'], scope: ['one more tick at Google', 'At Google the box for your Google Cloud was left empty. Press Go on and sign in once more.'],
  refused: ['Google did not answer', 'Google turned the first question away. Press Go on to see what it says.'], slow: ['Google is still at it', 'Google is switching Gemini on. Press Go on in a few minutes.'], ours: ['ours to finish', 'PragOptics has to switch something on at Google first. We have been told; there is nothing for you to do.']
};
for (const k of ['org', 'quota', 'rights', 'gone']) LEFT[k] = ['a project to choose', 'Press Go on and choose one of your projects at Google.'];
for (const k of ['accounts', 'link']) LEFT[k] = ['who pays is open', 'Press Go on and choose the billing account that pays.'];
LEFT.nofree = LEFT.billing; LEFT.busy = ['Google is busy', 'Google turned the first question away because it is busy. Press Go on in a moment.'];
const signedIn = (d) => !!d.email && !d.disconnected && !d.failed && !d.declined;
/** Where a Google account stands, for its tag, its group in the list and the sentence under it (environment.js connStanding). An ended permission is said before this. */
export function googleStanding(c) {
  const d = c.detail || {}, w = d.setup || {}, error = String(c.lastError || ''), name = w.name || d.projectId || '';
  if (c.status === 'ACTIVE') return error ? { state: 'off', word: 'not answering', tip: error, tone: '' } : { state: 'connected', word: 'connected', tip: w.free ? 'Google’s free tier answers: Google may read what is asked and answered, and uses it.' : name ? `Google bills the answers under the project ${name}.` : '', tone: '' };
  if (!signedIn(d)) return { state: 'waiting', word: d.declined ? 'declined' : 'waiting for you at Google', tip: error || 'Waiting for you to sign in at Google and approve PragOptics.', tone: '' };
  const [word, tip] = LEFT[w.stop?.kind] || ['not finished', error || 'Signed in at Google. Press Go on and PragOptics sets up the rest with you.'];
  return { state: 'waiting', word, tip, tone: '' };
}
/** Who it is: the address that signed in, and the project that answers. */
export function googleIdentity(c) { const d = c.detail || {}, name = d.setup?.name || d.projectId || ''; return [d.email, name ? `project ${name}` : d.email ? 'not finished yet' : 'not yet signed in'].filter(Boolean).join(' · '); }
/** The press a row offers: the sign-in, the rest of the walk, or what Google wants now; null once it answers. */
export function googleStep(c) { const d = c.detail || {}; if (!signedIn(d)) return { act: 'conn-google-start', word: d.email ? 'Sign in again' : 'Sign in at Google' }; return c.status === 'ACTIVE' && !c.lastError ? null : { act: 'conn-google-walk', word: 'Go on' }; }
