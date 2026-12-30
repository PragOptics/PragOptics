import {sessionUnverifiedWords} from './sessionGate.js';
// Opaque UI protection; this does not authenticate a person or replace server guards.
let screen=null,observer=null,version=0,given=0,held=null,activate=null;const restored=new Map(),closers=new Map();
const resumeKeys=new Set();
function shieldKeys(event){
 const completingResume=resumeKeys.has(event.key);
 if(!screen&&!completingResume)return;
 event.stopImmediatePropagation();
 if(completingResume){event.preventDefault();if(event.type==='keyup')resumeKeys.delete(event.key);return;}
 if(event.key==='Escape')event.preventDefault();
 if(event.type==='keydown'&&(event.key==='Enter'||event.key===' ')&&event.target===screen.querySelector('button')){event.preventDefault();resumeKeys.add(event.key);const button=screen.querySelector('button');if(!button.disabled)button.click();}
}
if(typeof window!=='undefined')for(const name of ['keydown','keyup','keypress'])window.addEventListener?.(name,shieldKeys,true);
export const sessionVersion=()=>version;
export const sessionCovered=()=>!!screen;
export function sessionChanged({renewal=false}={}){if(!renewal)version=++given;const event=new Event('pragoptics:session-changed');event.renewal=renewal;globalThis.window?.dispatchEvent?.(event);}
export function closePrivateModal(id){closers.get(id)?.();}
export function registerPrivateModal(id,close){closers.set(id,close);return()=>{if(closers.get(id)===close)closers.delete(id);};}
export function assertSessionVersion(expected){if(expected!==version)throw Object.assign(new Error('The session changed. No response was applied.'),{code:'SESSION_CHANGED',sessionInvalidated:true});}
export function closePrivateModals(){for(const [id,close]of [...closers]){try{close();}catch{/* Continue protecting other private surfaces. */}finally{closers.delete(id);}}if(typeof document==='undefined')return;for(const host of document.querySelectorAll?.('.acct-modal-host')||[]){host.hidden=true;host.replaceChildren();}}
function protect(){
  const nodes=[...document.body.children,...document.querySelectorAll('dialog[open]')];
  for(const node of nodes){if(node===screen||screen?.contains(node)||restored.has(node))continue;restored.set(node,{inert:node.inert,aria:node.getAttribute('aria-hidden')});node.inert=true;node.setAttribute('aria-hidden','true');}
}
export function coverSession(onResume,onCancel){
  if(screen)return screen;
  activate=onResume;
  screen=document.createElement('dialog');screen.className='idle-gate';screen.setAttribute('aria-label','Session paused');screen.setAttribute('data-session-protection','');
  held={before:version};sessionChanged();held.during=version; // Invalidate unfinished actions before covering the private surface.
  screen.innerHTML='<div class="idle-card"><span class="idle-dot"></span><h3>Are you still there?</h3><p>Your private workspace is covered. Choose Cancel to sign out.</p><div class="idle-actions"><button type="button" class="idle-go">I\u2019m back</button><button type="button" class="btn ghost" data-cancel-entry>Cancel</button></div></div>';
  screen.querySelector('[data-cancel-entry]').onclick=onCancel;
  screen.addEventListener('cancel',event=>event.preventDefault());screen.querySelector('button').addEventListener('click',()=>{const button=screen.querySelector('button');if(!screen.hasAttribute('data-sign-in')){button.disabled=true;button.textContent='Verifying session…';}void activate();});
  document.documentElement.classList.add('session-privacy-locked');document.body.appendChild(screen);screen.addEventListener('click',event=>event.stopPropagation());globalThis.window?.getSelection?.()?.removeAllRanges();protect();
  observer=new MutationObserver(protect);observer.observe(document.body,{childList:true,subtree:true});
  if(typeof screen.showModal==='function')screen.showModal();else screen.setAttribute('open','');
  screen.querySelector('button').focus();return screen;
}
export function showSignInCover(onSignIn,message,{onCancel,entry=false}={}){
  const dialog=coverSession(onSignIn,onCancel);
  activate=onSignIn;
  dialog.setAttribute('data-sign-in','');
  dialog.querySelector('p').textContent=message;
  dialog.querySelector('h3').textContent=entry?'Sign in to Studio':'Are you still there?';
  dialog.setAttribute('aria-label',entry?'Sign in to Studio':'Session paused');
  const button=dialog.querySelector('button');
  button.disabled=false;
  button.textContent='Sign In';
  dialog.querySelector('[data-cancel-entry]').onclick=onCancel;
  if(document.activeElement!==button)button.focus();
}
export function retrySessionCover(reason=''){if(!screen||screen.hasAttribute('data-sign-in'))return;screen.querySelector('p').textContent=sessionUnverifiedWords(reason);const button=screen.querySelector('button');button.disabled=false;button.textContent='Try again';}
/** `same`: the service has just confirmed the sign-in the page was covered with (I'm back). What was drawn before the cover is that sign-in's own, so the page gets its number back: every button that
 * compares it did nothing and said nothing after I'm back (Cameron, 2026-12-29: "i can now no longer open the projects from the front end into the studio"). A sign-in that changed while the page was
 * covered keeps its new number, and a number is never given twice. */
export function uncoverSession({same=false}={}){
  const wasCovered=!!screen;
  if(same&&held&&version===held.during)version=held.before;
  held=null;
  activate=null;
  observer?.disconnect();observer=null;if(screen){screen.close?.();screen.remove();screen=null;}
  for(const [node,prior]of restored){node.inert=prior.inert;if(prior.aria===null)node.removeAttribute('aria-hidden');else node.setAttribute('aria-hidden',prior.aria);}restored.clear();document.documentElement.classList.remove('session-privacy-locked');
  if(wasCovered)globalThis.window?.dispatchEvent?.(new Event('pragoptics:session-released'));
}

export function sessionBoundResponse(response,expected){
 return new Proxy(response,{get(target,key){
  assertSessionVersion(expected);
  if(key==='clone')return()=>{assertSessionVersion(expected);return sessionBoundResponse(target.clone(),expected);};
  const value=Reflect.get(target,key,target);
  if(typeof value!=='function')return value;
  if(['json','text','blob','arrayBuffer','formData','bytes'].includes(key))return async(...args)=>{assertSessionVersion(expected);const body=await value.apply(target,args);assertSessionVersion(expected);return body;};
  return value.bind(target);
 }});
}
