// Native idle/expiry guard. A presence click resumes only after server verification.
// One session dialog with Studio (Cameron, 2026-12-06): "Are you still there?" offers I'm back and Cancel, and Cancel signs
// out; when the session can no longer be renewed, the same dialog turns I'm back into Sign In in place.
import {openLoginModal} from '../ui/login.modal.js';
import {accessToken,logout} from '../runtime/session.js';
import {createSessionGate} from './sessionGate.js';
import {coverSession,retrySessionCover,uncoverSession,closePrivateModals,sessionVersion,showSignInCover} from './sessionPrivacy.js';
function session(){
 const token=accessToken();let expiresAt=0;
 try{let part=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');while(part.length%4)part+='=';expiresAt=Number(JSON.parse(atob(part)).exp)*1000||0;}catch{}
 return {present:!!token,valid:!!window.isAccessTokenValid?.(),expiresAt,version:sessionVersion()};
}
export function createIdleGate({onSignIn}={}){
 let started=false;
 const signOut=()=>{closePrivateModals();uncoverSession();logout();};
 const openSignIn=()=>{uncoverSession();if(onSignIn)onSignIn();else openLoginModal('login');};
 // hold: the prompt renews the session as it appears, so I'm back works through its whole hold (PO-0134, sessionGate.js)
 const gate=createSessionGate({session,refresh:()=>window.pragRefreshSession?.(true),hold:()=>window.pragRefreshSession?.(true),pause:()=>coverSession(()=>gate.resume(),signOut),release:uncoverSession,retry:retrySessionCover,
  signIn:()=>{closePrivateModals();window.invalidateSession?.('signin');showSignInCover(openSignIn,'Your session expired. Sign in again to continue.',{onCancel:uncoverSession});}});
 const activity=event=>{if(event.target?.closest?.('[data-session-protection]'))return;if(!gate.activity()){if(event.cancelable)event.preventDefault();event.stopImmediatePropagation();}};
 return {start(){if(started)return;started=true;for(const name of ['pointerdown','keydown','touchstart'])document.addEventListener(name,activity,{capture:true});window.addEventListener('focus',gate.check);window.addEventListener('online',gate.check);document.addEventListener('visibilitychange',()=>{if(!document.hidden)gate.check();});window.addEventListener('pragoptics:session-changed',e=>gate.changed(e));gate.check();},pause:gate.lock};
}
