// Session pause policy only. Authentication remains with the native session service.
// THE 30 MINUTES RUN FROM THE LAST CLICK, KEY OR TOUCH, as in Studio (Cameron, 2026-12-25, sent straight to Sign In: "it never
// showed the im back"). Only those, a new sign-in and I'm back start them again. The window getting focus, the network coming
// back and the sign-in renewing itself check the session and leave them alone: each used to start them over, so in a window
// that got focus now and then the sign-in's hour ran out first.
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
  function lock(){if(!session().present||paused)return;paused=true;pause();}
  function evaluate(userInput){
    const s=session();
    if(!s.present){paused=false;arm();return true;}
    if(!s.valid){lock();signIn();return false;}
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
      if(!after.present||!after.valid||/^http-(401|403)$/.test(result?.reason||'')){signIn();return;}
      retry();
    }catch{if(!session().valid)signIn();else retry();}
    finally{busy=false;}
  }
  function changed(){arm();}
  function stop(){clearTimer(idleTimer);clearTimer(expiryTimer);}
  return {activity,check,lock,resume,changed,stop};
}
