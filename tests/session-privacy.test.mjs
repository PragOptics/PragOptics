import test from 'node:test';
import assert from 'node:assert/strict';
import {createSessionGate} from '../src/account/sessionGate.js';
import {sessionVersion,sessionChanged,assertSessionVersion,registerPrivateModal,closePrivateModals} from '../src/account/sessionPrivacy.js';
function fixture(refresh=async()=>({refreshed:true})){
 let time=0,state={present:true,expiresAt:5000,version:1},next=0;const timers=new Map(),events=[];
 const gate=createSessionGate({session:()=>({...state,valid:state.present&&time<state.expiresAt}),refresh,pause:()=>events.push('covered'),release:()=>events.push('released'),signIn:()=>events.push('sign-in'),retry:()=>events.push('retry'),now:()=>time,idleMs:1000,setTimer:(fn,delay)=>{const id=++next;timers.set(id,{fn,at:time+delay});return id;},clearTimer:id=>timers.delete(id)});
 return{gate,events,state,timers,advance(ms){time+=ms;for(const[id,t]of [...timers])if(t.at<=time){timers.delete(id);t.fn();}}};
}
test('idle pause covers private work without calling refresh or replaying an action',()=>{let requests=0;const f=fixture(async()=>{requests++;return{refreshed:true};});f.gate.check();f.advance(1001);assert.deepEqual(f.events,['covered']);assert.equal(requests,0);assert.equal(f.gate.activity(),false);});
test('only a server-confirmed valid renewal releases the private view',async()=>{let requests=0;const f=fixture(async()=>{requests++;return{refreshed:true};});f.gate.lock();await f.gate.resume();assert.deepEqual(f.events,['covered','released']);assert.equal(requests,1);});
test('failed refreshes never fall back to a locally valid token',async()=>{for(const result of [undefined,{refreshed:false,reason:'network'},{refreshed:false,reason:'busy-or-unsupported'},{refreshed:false,reason:'http-503'}]){const f=fixture(async()=>result);f.gate.lock();await f.gate.resume();assert.deepEqual(f.events,['covered','retry']);assert.equal(f.gate.activity(),false);}});
test('a thrown network error leaves the work covered and retryable',async()=>{const f=fixture(async()=>{throw new Error('offline');});f.gate.lock();await f.gate.resume();assert.deepEqual(f.events,['covered','retry']);});
test('auth rejection cannot uncover work even while the local token looks valid',async()=>{for(const reason of ['http-401','http-403']){const f=fixture(async()=>({refreshed:false,reason}));f.gate.lock();await f.gate.resume();assert.deepEqual(f.events,['covered','sign-in']);}});
test('expiry protects the view without waiting for a click or idle deadline',()=>{const f=fixture();f.state.expiresAt=200;f.gate.check();f.advance(201);assert.deepEqual(f.events,['covered','sign-in']);});
test('concurrent presence clicks issue one renewal request',async()=>{let resolve,requests=0;const f=fixture(()=>{requests++;return new Promise(r=>resolve=r);});f.gate.lock();const first=f.gate.resume();await f.gate.resume();assert.equal(requests,1);resolve({refreshed:true});await first;assert.deepEqual(f.events,['covered','released']);});
test('an old refresh cannot uncover a newly authenticated session',async()=>{let resolve;const f=fixture(()=>new Promise(r=>resolve=r));f.gate.lock();const first=f.gate.resume();f.state.version++;resolve({refreshed:true});await first;assert.deepEqual(f.events,['covered']);});
test('background renewal cannot dismiss an idle lock',async()=>{const f=fixture(async()=>({refreshed:false,reason:'busy-or-unsupported'}));f.gate.lock();f.state.expiresAt=10000;f.gate.changed();await f.gate.resume();assert.deepEqual(f.events,['covered','retry']);});
test('session boundaries discard old responses, while renewal preserves current work',()=>{globalThis.window=new EventTarget();const version=sessionVersion();sessionChanged({renewal:true});assert.doesNotThrow(()=>assertSessionVersion(version));sessionChanged();assert.throws(()=>assertSessionVersion(version),{code:'SESSION_CHANGED',sessionInvalidated:true});});
test('ending a session closes private modal handlers once and removes unmanaged private content',()=>{let disposed=0,cleared=0;globalThis.document={querySelectorAll:()=>[{hidden:false,replaceChildren(){cleared++;}}]};let unregister;unregister=registerPrivateModal('private-confirmation',()=>{disposed++;unregister();});closePrivateModals();closePrivateModals();assert.equal(disposed,1);assert.equal(cleared,2);});

test('a raw response body cannot be consumed after its originating session ends',async()=>{
 const {sessionBoundResponse}=await import('../src/account/sessionPrivacy.js');globalThis.window=new EventTarget();
 const expected=sessionVersion(),response=sessionBoundResponse(new Response('private fixture'),expected);
 const clone=response.clone(),readText=response.text,readBlob=clone.blob;sessionChanged();await assert.rejects(readText(),{code:'SESSION_CHANGED'});await assert.rejects(readBlob(),{code:'SESSION_CHANGED'});
});
test('ordinary renewal keeps an authenticated raw response usable',async()=>{
 const {sessionBoundResponse}=await import('../src/account/sessionPrivacy.js');globalThis.window=new EventTarget();
 const expected=sessionVersion(),response=sessionBoundResponse(new Response('current fixture'),expected);sessionChanged({renewal:true});assert.equal(await response.text(),'current fixture');
});

test('one session dialog with Studio: I am back with Cancel, and Sign In in place when the session ends', async () => {
  const kid = () => ({ textContent: '', disabled: false, listeners: {}, onclick: null,
    addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }, focus() {},
    click() { for (const fn of this.listeners.click || []) fn(); this.onclick?.(); } });
  let screen = null;
  globalThis.window = new EventTarget();
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.document = { body: { children: [], appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } },
    querySelectorAll: () => [], activeElement: null,
    createElement: tag => (screen = { tag, attrs: {}, kids: {}, listeners: {},
      set innerHTML(html) { this.html = html; this.kids = { button: kid(), '[data-cancel-entry]': kid(), p: kid(), h3: kid() }; this.kids.button.textContent = html.includes('m back') ? 'I’m back' : ''; },
      get innerHTML() { return this.html; },
      querySelector(sel) { return this.kids[sel] || null; },
      setAttribute(k, v) { this.attrs[k] = v; }, hasAttribute(k) { return k in this.attrs; },
      addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }, showModal() { this.open = true; }, close() { this.open = false; }, remove() {}, contains() { return false; } }) };
  const privacy = await import('../src/account/sessionPrivacy.js');
  let resumed = 0, cancelled = 0, signedIn = 0, dismissed = 0;
  privacy.coverSession(() => { resumed++; }, () => { cancelled++; });
  assert.match(screen.innerHTML, /Are you still there\?/);
  assert.match(screen.innerHTML, /I\u2019m back|I’m back/);
  assert.match(screen.innerHTML, /data-cancel-entry[^>]*>Cancel</);
  screen.kids['[data-cancel-entry]'].click();
  assert.equal(cancelled, 1);
  // The session can no longer be renewed: the same dialog turns I'm back into Sign In in place.
  assert.equal(typeof privacy.showSignInCover, 'function');
  privacy.showSignInCover(() => { signedIn++; }, 'Your session expired. Sign in again to continue.', { onCancel: () => { dismissed++; } });
  assert.equal(screen.kids.button.textContent, 'Sign In');
  assert.equal(screen.kids.p.textContent, 'Your session expired. Sign in again to continue.');
  assert.equal(screen.kids.h3.textContent, 'Are you still there?');
  screen.kids.button.click();
  assert.equal(signedIn, 1);
  assert.equal(resumed, 0);
  screen.kids['[data-cancel-entry]'].click();
  assert.equal(dismissed, 1);
  privacy.uncoverSession();
});

// I'M BACK GIVES THE PAGE ITS SESSION BACK (Cameron, 2026-12-29: "i can now no longer open the projects from the front end into the studio"). The cover gives the page a new number so that nothing asked for
// before it is drawn over it; the buttons compare the number they were drawn with, and after I'm back every one of them did nothing and said nothing. Through the site's own idle gate, its cover and its button.
function page() {
  const kid = () => ({ textContent: '', disabled: false, listeners: {}, onclick: null, addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }, focus() {}, click() { for (const fn of this.listeners.click || []) fn(); this.onclick?.(); } }), on = {}, at = { screen: null };
  globalThis.window = new EventTarget(); globalThis.MutationObserver = class { observe() {} disconnect() {} };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), s = Math.floor(Date.now() / 1000), kept = new Map([['pragoptics_tokens', JSON.stringify({ access_token: b64({ alg: 'none' }) + '.' + b64({ exp: s + 3000, iat: s - 600, sat: s - 600, sub: 'u1' }) + '.x' })]]);
  globalThis.sessionStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) }; globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.document = { hidden: false, body: { children: [], appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } }, querySelectorAll: () => [], getElementById: () => null, querySelector: () => null, activeElement: null, addEventListener(n, f) { on[n] = f; },
    createElement: tag => (at.screen = { tag, attrs: {}, kids: { button: kid(), '[data-cancel-entry]': kid(), p: kid(), h3: kid() }, listeners: {}, set innerHTML(html) { this.html = html; }, get innerHTML() { return this.html; }, querySelector(sel) { return this.kids[sel] || null; }, setAttribute(k, v) { this.attrs[k] = v; }, hasAttribute(k) { return k in this.attrs; }, addEventListener(n, f) { (this.listeners[n] ||= []).push(f); }, showModal() {}, close() {}, remove() {}, contains() { return false; } }) };
  return at;
}
const beat = () => new Promise(r => setTimeout(r, 5));
test('after a confirmed I\u2019m back the page has the session it was drawn in, so its buttons go on working', async () => {
  const at = page(); window.isAccessTokenValid = () => true; const { createIdleGate } = await import('../src/account/idleGate.js'), gate = createIdleGate(); gate.start(); const drawn = sessionVersion();
  let answer = { refreshed: false, reason: 'network' }; window.pragRefreshSession = async () => answer; gate.pause(); assert.notEqual(sessionVersion(), drawn, 'covered: nothing asked for before is applied'); assert.throws(() => assertSessionVersion(drawn), { code: 'SESSION_CHANGED' });
  at.screen.kids.button.click(); await beat(); assert.notEqual(sessionVersion(), drawn, 'not confirmed: still covered'); answer = { refreshed: true }; at.screen.kids.button.click(); await beat(); assert.equal(sessionVersion(), drawn); assert.doesNotThrow(() => assertSessionVersion(drawn));
  sessionStorage.removeItem('pragoptics_tokens'); sessionChanged();   // signed out: the gate puts its half-hour timer away
});
test('another sign-in while the page was covered, a cancel and any later change never bring an old session back, and a number is given once', async () => {
  page(); const { coverSession, uncoverSession } = await import('../src/account/sessionPrivacy.js'), seen = [sessionVersion()], next = () => { const v = sessionVersion(); assert.ok(!seen.includes(v), 'given before: ' + v); seen.push(v); };
  coverSession(() => {}, () => {}); next(); const during = sessionVersion(); uncoverSession({ same: true }); assert.equal(sessionVersion(), seen[0]); sessionChanged(); assert.notEqual(sessionVersion(), during, 'what was asked for under the cover is not taken for the next person\u2019s'); next();
  coverSession(() => {}, () => {}); next(); sessionChanged(); next(); const other = sessionVersion(); uncoverSession({ same: true }); assert.equal(sessionVersion(), other, 'somebody else signed in meanwhile'); coverSession(() => {}, () => {}); next(); const cut = sessionVersion(); uncoverSession(); assert.equal(sessionVersion(), cut, 'Cancel and Sign In do not confirm anything'); uncoverSession({ same: true }); assert.equal(sessionVersion(), cut);
});
