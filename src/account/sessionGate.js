// Session pause policy only. Authentication remains with the native session service.
// THE 30 MINUTES RUN FROM THE LAST CLICK, KEY OR TOUCH, as in Studio (Cameron, 2026-12-25, sent straight to Sign In: "it never
// showed the im back"). Only those, a new sign-in and I'm back start them again. The window getting focus, the network coming
// back and the sign-in renewing itself check the session and leave them alone: each used to start them over, so in a window
// that got focus now and then the sign-in's hour ran out first.
export const SIGN_IN_LASTS_MS=12*60*60*1000;   // the service's own AUTH_SESSION_MAX_SECONDS; its answer to a renewal says it too
/** Whether to trade the token for a fresh one now. `used`: at a click or a key once it is ten minutes old, so its hour starts about at the last one
 *  and I'm back works for that hour even in a tab whose timers were asleep (2026-12-27). On its own only in the last ten minutes. */
export function dueForRenewal({left,life,idle=0,used=false}){
  if(!(left>0))return false;
  if(used)return life>0&&life-left>=10*60*1000;
  return left<=10*60*1000&&idle<=(life||30*60*1000);
}
/** Why a sign-in is asked for again, in words a person can check against the clock. */
export function signInAgainWords(why,{startedAt=0}={}){
  if(why==='maximum-age')return `You signed in ${startedAt?`at ${new Date(startedAt).toLocaleString([],{weekday:'long',hour:'numeric',minute:'2-digit'})}`:'12 hours ago'}. A sign-in lasts 12 hours, so sign in again to go on.`;
  if(why==='rejected')return 'This sign-in is no longer accepted. Sign in again to go on.';
  return 'Nothing was pressed here for an hour, so the sign-in ended. Sign in again to go on.';
}
/** What the window says when the check of the sign-in gave nothing to go on: what happened, and what to do next (Cameron, 2026-12-27: a message "SHOULD STEER TOWARD WHAT
 *  SHE OR WHOEVER IT IS, WOULD NEED"). `reason` is the renewal's own: network (no answer, or none in time), http-<status>, or nothing known. */
export function sessionUnverifiedWords(reason=''){
  const status=/^http-(\d+)$/.exec(String(reason))?.[1];
  if(reason==='network')return 'PragOptics could not be reached to check your sign-in. Your work stays covered. Check your connection, then press Try again.';
  if(status==='429')return 'Your sign-in was checked too often in the last minute. Your work stays covered. Wait a minute, then press Try again.';
  if(status)return `PragOptics did not answer the check of your sign-in (status ${status}). Your work stays covered. Press Try again in a moment.`;
  return 'Your sign-in could not be checked just now. Your work stays covered. Press Try again.';
}
export function createSessionGate({session,refresh,pause,release,signIn,retry,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,idleMs=30*60*1000}) {
  let idleTimer=0,expiryTimer=0,paused=false,busy=false,active=now(),signedIn=false;
  function arm() {
    clearTimer(idleTimer);clearTimer(expiryTimer);
    const s=session();
    if(!s.present){signedIn=false;return;}
    if(!signedIn){signedIn=true;active=now();}
    if(!paused)idleTimer=setTimer(check,Math.max(0,active+idleMs-now()));
    if(s.expiresAt)expiryTimer=setTimer(check,Math.min(2147483647,Math.max(0,s.expiresAt-now()+1)));
  }
  const over=s=>!!s.endsAt&&now()>=s.endsAt;
  function lock(){const s=session();if(!s.present||paused)return;paused=true;if(over(s)){signIn('maximum-age');return;}pause();}
  function evaluate(userInput){
    const s=session();
    if(!s.present){paused=false;arm();return true;}
    if(!s.valid){lock();signIn(over(s)?'maximum-age':'expired');return false;}
    if(signedIn&&now()-active>=idleMs)lock();
    if(userInput&&!paused)active=now();
    arm();return !paused;
  }
  function check(){return evaluate(false);}
  function activity(){return evaluate(true);}
  async function resume(){
    if(!paused||busy)return;busy=true;const before=session();
    try{
      const result=await refresh(),after=session();
      if(after.version!==before.version&&after.valid)return;
      if((result?.refreshed===true||result?.verified===true)&&after.valid){active=now();paused=false;release();arm();return;}
      if(!after.present||!after.valid||/^(maximum-age|http-(401|403))$/.test(result?.reason||'')){signIn(over(before)||result?.reason==='maximum-age'?'maximum-age':before.valid?'rejected':'expired');return;}
      retry(result?.reason||'');
    }catch{if(!session().valid)signIn('expired');else retry('');}
    finally{busy=false;}
  }
  function changed(){arm();}
  function stop(){clearTimer(idleTimer);clearTimer(expiryTimer);}
  return {activity,check,lock,resume,changed,stop};
}
