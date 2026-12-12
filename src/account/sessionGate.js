// Session pause policy only. Authentication remains with the native session service.
// "Are you still there?" appears after 30 minutes without input.
export const IDLE_MS = 30 * 60 * 1000;
// THE HOLD (PO-0134, Cameron 2026-12-12: "what should be the are your still there, with the Im Back, and it was Sign In ...
// i already raised this issue last week"). The prompt holds the session it offers to resume: it renews once as it appears
// (`hold`), the site keeps renewing through these 30 minutes (bootstrap.js ACTIVE_WITHIN_MS), and I'm back works for all of
// them. At 60 idle minutes the session is over: the card turns to Sign In by itself, and a return to the tab shows it before
// any key. A new sign-in starts the clock again; a renewal does not.
export const HOLD_MS = 30 * 60 * 1000;
export function createSessionGate({session,refresh,hold,pause,release,signIn,retry,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,idleMs=IDLE_MS,holdMs=HOLD_MS}) {
  let idleTimer=0,expiryTimer=0,holdTimer=0,paused=false,busy=false,last=now();
  function arm() {
    clearTimer(idleTimer);clearTimer(expiryTimer);clearTimer(holdTimer);
    const s=session();
    if(!s.present)return;
    if(!paused)idleTimer=setTimer(check,Math.max(0,last+idleMs-now()));
    else holdTimer=setTimer(check,Math.max(0,last+idleMs+holdMs-now()));
    if(s.expiresAt)expiryTimer=setTimer(check,Math.min(2147483647,Math.max(0,s.expiresAt-now()+1)));
  }
  function lock(){if(!session().present||paused)return;paused=true;pause();}
  // away past the prompt and its hold: the session is over, whatever the token says
  function overHeld(){return now()-last>=idleMs+holdMs;}
  // the prompt renews the session as it appears, so the token outlives the hold; the timers follow the new expiry
  function holdOn(){
    if(typeof hold!=='function')return;
    let pending;
    try{pending=hold();}catch{return;}
    Promise.resolve(pending).then(()=>arm(),()=>arm());
  }
  function evaluate(userInput){
    const s=session();
    if(!s.present){paused=false;arm();return true;}
    if(!s.valid||overHeld()){lock();signIn();return false;}
    if(now()-last>=idleMs&&!paused){lock();holdOn();}
    if(userInput&&!paused)last=now();
    arm();return !paused;
  }
  function check(){return evaluate(false);}
  function activity(){return evaluate(true);}
  async function resume(){
    if(!paused||busy)return;
    if(overHeld()){signIn();return;}
    busy=true;const before=session();
    try{
      const result=await refresh(),after=session();
      if(after.version!==before.version&&after.valid)return;
      if((result?.refreshed===true||result?.verified===true)&&after.valid){last=now();paused=false;release();arm();return;}
      if(!after.present||!after.valid||/^http-(401|403)$/.test(result?.reason||'')){signIn();return;}
      retry();
    }catch{if(!session().valid)signIn();else retry();}
    finally{busy=false;}
  }
  // a new sign-in (its session-changed event says renewal: false) starts the idle clock again; a renewal, or a call with no
  // event, does not: a background renewal never lifts the prompt
  function changed(event){if(event&&event.renewal===false){last=now();paused=false;}arm();}
  function stop(){clearTimer(idleTimer);clearTimer(expiryTimer);clearTimer(holdTimer);}
  return {activity,check,lock,resume,changed,stop};
}
