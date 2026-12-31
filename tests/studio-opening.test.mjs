import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {accountSelection} from '../src/runtime/accountContext.js';
import {teamSiteAsk} from '../src/runtime/teamSite.js';
const source=readFileSync(new URL('../src/runtime/bootstrap.js',import.meta.url),'utf8');
const start=source.indexOf('async function goToSoftware('),end=source.indexOf('\n    }',start)+6;
function fixture(){
 const values=new Map([['pragoptics_team_id','environment-a'],['pragoptics_env_lane','sandbox']]),targets=[],messages=[];let token='synthetic',response;
 const stage=[];
 const context={teamSiteAsk,openingStudio:false,window:{pragWay:{show:(way,words)=>stage.push('shown: '+way+(words?.step?' / '+words.step:'')),end:()=>stage.push('gone')}},STUDIO_URL:'https://studio.example.test',PRAG_API_BASE:'https://dev.example.test/v1',LANE:'dev',URLSearchParams,AbortSignal,
  sessionStorage:{getItem:k=>values.get(k)},accountSelection,accessToken:()=>token,isSessionActive:()=>true,
  showStatusModal:m=>messages.push(m),location:{assign:u=>targets.push(u)},fetch:async()=>response||{ok:true,status:200,json:async()=>({code:'x'.repeat(43)})}};
 vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 return {context,targets,messages,values,stage,setToken:t=>token=t,setResponse:r=>response=r};
}
test('Open Studio transfers the actual environment, work area, platform lane and selected project together',async()=>{
 const f=fixture();await f.context.goToSoftware('https://studio.example.test','project=project-a');assert.equal(f.targets.length,1);
 const p=new URLSearchParams(new URL(f.targets[0]).hash.slice(1));assert.equal(p.get('team'),'environment-a');assert.equal(p.get('workLane'),'sandbox');assert.equal(p.get('lane'),'dev');assert.equal(p.get('project'),'project-a');
});
// Until 2026-12-30 the page went out of focus while the code was made, came back, and then left.
test('the Studio\'s picture stands from the press, before the code is asked for, until the page has left; a refusal takes it away before it says why; signed out it stands too',async()=>{
 const f=fixture();let during=null;f.context.fetch=async()=>{during=[...f.stage];return {ok:true,status:200,json:async()=>({code:'x'.repeat(43)})};};await f.context.goToSoftware('https://studio.example.test','project=project-a');
 assert.deepEqual(during,['shown: studio / Carrying your sign-in over…']);assert.deepEqual(f.stage,during,'nothing takes it away: the page leaves with it');assert.equal(f.targets.length,1);
 const no=fixture();no.setResponse({ok:false,status:403,json:async()=>({})});await no.context.goToSoftware();assert.deepEqual(no.stage,['shown: studio / Carrying your sign-in over…','gone']);
 const bad=fixture();await bad.context.goToSoftware('https://studio.example.test',{project:'a/b',environment:'environment-a'});assert.deepEqual(bad.stage,[],'a press that cannot go anywhere shows its reason, not a journey');
 const out=fixture();out.context.isSessionActive=()=>false;await out.context.goToSoftware('https://studio.example.test','');assert.deepEqual(out.stage,['shown: studio']);assert.equal(out.targets.length,1);
});
test('a refused signed-in Studio transfer stays on the account and exposes the exact HTTP failure',async()=>{
 const f=fixture();f.setResponse({ok:false,status:403,json:async()=>({})});await f.context.goToSoftware();assert.equal(f.targets.length,0);assert.match(f.messages.at(-1).message,/HTTP 403/);
});
test('an account or work-area change while minting refuses the stale Studio destination',async()=>{
 for(const change of ['token','area']){
  const f=fixture();let resolve;
  f.context.fetch=async()=>{const response=await new Promise(r=>resolve=r);return response;};
  const pending=f.context.goToSoftware();if(change==='token')f.setToken('new-session');else f.values.set('pragoptics_env_lane','live');
  resolve({ok:true,status:200,json:async()=>({code:'x'.repeat(43)})});await pending;assert.equal(f.targets.length,0);assert.match(f.messages.at(-1).message,/changed/);
 }
});

test('file and workspace handoffs preserve the selected team and area and ignore scope supplied by the item', async () => {
 for (const extra of [{resource:'file',name:'Artwork/Logo (4)+new.png',environment:'environment-a'}, {workspace:'ws-a',editor:'site-a',environment:'environment-a'}]) {
  const f=fixture();
  await f.context.goToSoftware('https://studio.example.test',{...extra,team:'other',workLane:'live',token:'never-pass'});
  const p=new URLSearchParams(new URL(f.targets[0]).hash.slice(1));
  assert.equal(p.get('environment'),'environment-a');assert.equal(p.get('team'),'environment-a');assert.equal(p.get('workLane'),'sandbox');
  assert.equal(p.get('editor'),extra.editor??null);assert.equal(p.get('item'),extra.name??null);assert.equal(p.get('workspace'),extra.workspace??null);assert.equal(p.has('token'),false);
 }
});

test('start, resource use and account Home return go through the ordinary signed handoff',async()=>{
 for (const [request,expected] of [
   [{start:'new',from:'home'},{start:'new',from:'home'}],
   [{resource:'table',name:'quotes',purpose:'build-app'},{item:'quotes',purpose:'build-app'}],
   [{resource:'file',name:'quotes',purpose:'build-app'},{item:'quotes',purpose:null}]]) {
   const f=fixture();await f.context.goToSoftware('https://studio.example.test',{...request,environment:'environment-a'});
   const params=new URLSearchParams(new URL(f.targets[0]).hash.slice(1));
   for(const [key,value] of Object.entries(expected))assert.equal(params.get(key),value);
   assert.equal(params.get('team'),'environment-a');assert.equal(params.get('workLane'),'sandbox');assert.equal(params.get('lane'),'dev');
 }
});

// THE STORE CARD'S OWN BUTTON (PO-0235, 2026-12-28; found on live: "Open the store in Studio" opened Studio Home): the store the card shows is carried to the Studio.
test('the Store card\'s button carries its store to the Studio; an id with anything else in it opens nothing',async()=>{
 const store='99999999-8888-7777-6666-555555555555';
 const f=fixture();await f.context.goToSoftware('https://studio.example.test',{start:'store',store,environment:'environment-a',from:'environment'});assert.equal(f.targets.length,1,'the Studio is opened');
 const p=new URLSearchParams(new URL(f.targets[0]).hash.slice(1));assert.deepEqual([p.get('start'),p.get('store'),p.get('environment'),p.get('team'),p.get('workLane'),p.get('lane')],['store',store,'environment-a','environment-a','sandbox','dev']);
 for(const bad of ['a/b','',undefined]){const no=fixture();await no.context.goToSoftware('https://studio.example.test',{start:'store',store:bad,environment:'environment-a'});assert.equal(no.targets.length,0,String(bad));}
});
// Cameron, 2026-12-30, on a store's refund: "why is this not on her team site accessible from her website". The word Team there opened the Point of Sale alone; the desk with its orders could not be linked, because only the counter's address named its own shop.
test('the address of a shop\'s desk, set behind a word on its website, opens that shop\'s desk, whatever environment the tab had chosen; the Store card keeps the work area it was pressed in',async()=>{
 const shop='11111111-2222-3333-4444-555555555555',store='99999999-8888-7777-6666-555555555555';
 for(const area of ['live','sandbox']){const f=fixture();await f.context.goToSoftware('https://studio.example.test',`start=store&environment=${shop}&store=${store}`+(area==='sandbox'?'&workLane=sandbox':''));
  const p=new URLSearchParams(new URL(f.targets[0]).hash.slice(1));assert.deepEqual([p.get('start'),p.get('environment'),p.get('store'),p.get('team'),p.get('workLane')],['store',shop,store,shop,area]);}
 const card=fixture();await card.context.goToSoftware('https://studio.example.test',{start:'store',store,environment:'environment-a'});const c=new URLSearchParams(new URL(card.targets[0]).hash.slice(1));assert.deepEqual([c.get('start'),c.get('team'),c.get('workLane')],['store','environment-a','sandbox']);
});
test('the address of a shop\'s counter opens that shop, whatever environment the tab had chosen, and is carried whole',async()=>{
 const shop='11111111-2222-3333-4444-555555555555',store='99999999-8888-7777-6666-555555555555';
 for(const area of ['live','sandbox']){
  const f=fixture();await f.context.goToSoftware('https://studio.example.test',`start=counter&environment=${shop}&store=${store}`+(area==='sandbox'?'&workLane=sandbox':''));
  const p=new URLSearchParams(new URL(f.targets[0]).hash.slice(1));assert.deepEqual([p.get('start'),p.get('environment'),p.get('store'),p.get('team'),p.get('workLane')],['counter',shop,store,shop,area]);
 }
 const other=fixture();await other.context.goToSoftware('https://studio.example.test','start=counter&environment=%2F&store=s');const p=new URLSearchParams(new URL(other.targets[0]).hash.slice(1));assert.equal(p.get('team'),'environment-a');assert.equal(p.has('start'),false,'a link with anything else in it is dropped whole');
 const plain=fixture();await plain.context.goToSoftware('https://studio.example.test',`project=p-1&environment=${shop}`);assert.equal(new URLSearchParams(new URL(plain.targets[0]).hash.slice(1)).get('team'),'environment-a','no other link chooses an environment');
});

// SEEN ON LIVE, 2026-12-27: a signed-in person who loaded the address of a shop's counter stayed on the home page. The router that runs while the page loads called goToSoftware
// before the line that declares what it uses had run. Whatever that function reads from the page's own scope stands above the router.
test('what opening the Studio uses exists before the router that runs while the page loads', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../src/runtime/bootstrap.js', import.meta.url), 'utf8'), router = src.indexOf('(function routeFromHash() {'), body = src.slice(src.indexOf('async function goToSoftware('), src.indexOf('window.pragGoToSoftware = goToSoftware'));
  assert.ok(router > 0 && body.length > 500, 'the router and the function are there'); assert.match(body, /if \(openingStudio\) return;/, 'it still uses it');
  // a let is not there before its own line has run, wherever its function stands: the router below it would call into nothing
  const declared = src.indexOf('let openingStudio = false;'); assert.ok(declared > 0 && declared < router, 'declared above the router that runs while the page loads'); assert.equal(src.split('let openingStudio').length, 2, 'and once');
});

// A SIGN-IN THAT RENEWS ITSELF WHILE THE STUDIO IS BEING OPENED IS THE SAME ACCOUNT (2026-12-27, seen on live by Claude at Open in the studio in a customer's environment:
// "Your account or environment changed. Open Studio again." on the first press, and the second press opened it). Since that morning a press renews a sign-in older than ten
// minutes; the opening compared the token before and after, and took the fresh token of the same sign-in for another account. Who signed in and when (the token's sub and
// sat) is what must not change; a renewal keeps both.
test('a sign-in renewed while the Studio is being opened still opens it; another person or another sign-in is refused as before',async()=>{
 const jwt=c=>'x.'+Buffer.from(JSON.stringify(c)).toString('base64url')+'.y',first=jwt({sub:'user-1',sat:1000,iat:1000,exp:4600});
 const run=async next=>{const f=fixture();f.context.atob=s=>Buffer.from(s,'base64').toString('binary');f.setToken(first);let resolve;f.context.fetch=async()=>await new Promise(r=>resolve=r);
  const pending=f.context.goToSoftware('https://studio.example.test','project=project-a');f.setToken(next);resolve({ok:true,status:200,json:async()=>({code:'x'.repeat(43)})});await pending;return f;};
 const renewed=await run(jwt({sub:'user-1',sat:1000,iat:2900,exp:6500}));assert.equal(renewed.messages.length,0,renewed.messages.at(-1)?.message);assert.equal(renewed.targets.length,1);assert.match(renewed.targets[0],/#handoff=x{43}&/);
 for(const other of [jwt({sub:'user-2',sat:1000,iat:2900,exp:6500}),jwt({sub:'user-1',sat:2900,iat:2900,exp:6500}),'']){const f=await run(other);assert.equal(f.targets.length,0,'not opened for '+other.slice(0,20));assert.match(f.messages.at(-1).message,/Your account or environment changed\. Open Studio again\./);}
});

// A PRESS THAT CANNOT GO THROUGH SAYS WHY (Cameron, 2026-12-29: "i can now no longer open the projects from the front end into the studio"): it ended without a word.
test('without a sign-in, an environment or a proper name nothing opens, and the page says which it is',async()=>{
 const tell=async(extra,active=true)=>{const f=fixture();f.context.isSessionActive=()=>active;await f.context.goToSoftware('https://studio.example.test',extra);assert.equal(f.targets.length,0);return f.messages.at(-1)?.message||'NOTHING SAID';},e='environment-a';
 assert.match(await tell({project:'site-a',environment:e},false),/sign-in has ended\. Sign in again/);assert.match(await tell({project:'site-a',environment:''}),/not told which environment/);assert.match(await tell({project:'an old id!',environment:e}),/project could not be opened from here/);assert.match(await tell({start:'store',store:'a/b',environment:e}),/store could not be opened/);assert.match(await tell({resource:'file',name:'',environment:e}),/file or table could not be opened/);
});
