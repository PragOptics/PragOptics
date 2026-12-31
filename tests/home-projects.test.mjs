import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/account/home.js',import.meta.url),'utf8');
function fn(name){const a=source.indexOf(`function ${name}(`);return source.slice(a,source.indexOf('\n}',a)+2);}
function fixture({projects=[],complete=true,sites=[]}={}){
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const context={hm:{projects,projectsComplete:complete,sites,domains:[],errs:{},openWs:new Set(['__parts__'])},D:{escapeHtml:e},ico:()=>'',leadBtn:()=>'',errLine:()=>'',when:String,count:(n,a,b)=>`${n} ${n===1?a:b}`,kindWord:String,card:o=>o};
 vm.createContext(context);vm.runInContext(fn('projectsCard')+'\n'+fn('cleanupSection'),context);return context;
}
test('same-name projects remain separately visible and are never called older copies',()=>{
 const f=fixture({projects:[{id:'first-123456',name:'Store',kind:'website'},{id:'second-12345',name:'Store',kind:'website'},{id:'ops-12345678',name:'Operations',kind:'webapp'}]});
 const card=f.projectsCard();assert.match(card.body,/first-12/);assert.match(card.body,/second-1/);assert.doesNotMatch(card.body,/older cop/i);
 assert.match(card.body,/Other projects/);assert.match(card.body,/ops-12345678/);assert.match(card.summary,/1 other project/);
 assert.equal((card.body.match(/website project/g)||[]).length,2);
});
test('a failed or partial project list never offers public-site removal',()=>{
 for(const projects of [null,[]]){const f=fixture({projects,complete:false,sites:[{slug:'real-business',project:'not-in-index'}]});const html=f.cleanupSection();assert.equal(html,'','nothing to review or remove until the whole project list is read; the Projects card says it could not load');}
});
test('an unread project list never tells the owner that they have no projects',()=>{
 const f=fixture({projects:null,complete:false});f.hm.errs.projects='Read failed';assert.doesNotMatch(f.projectsCard().body,/No projects yet/);
});
test('an independently published site is a neutral review item with its address and explicit removal guard',()=>{
 const f=fixture({sites:[{slug:'independent',address:'https://business.example.test'}]});const html=f.cleanupSection();
 assert.match(html,/published independently/);assert.match(html,/Open one to see what it is before you remove it/);assert.match(html,/Open site/);assert.doesNotMatch(html,/leftover|remove-site/);
 f.hm.removeArm='independent';assert.match(f.cleanupSection(),/Remove for good/);
});
test('Home discards reads after an account or environment work area changes',async()=>{
 for(const change of ['session','area']){
  let version=1,selection={team:'environment-a',workLane:'sandbox'},paints=0;const pending=[];
  const context={loadGeneration:0,hm:{errs:{},projects:['original']},sessionVersion:()=>version,accountSelection:()=>selection,sessionStorage:{},
   D:{apiFetch:()=>new Promise(resolve=>pending.push(resolve))},tq:p=>p,paint:()=>paints++};
  vm.createContext(context);vm.runInContext('async '+fn('load'),context);
  const read=context.load();if(change==='session')version++;else selection={team:'environment-a',workLane:'live'};
  pending.forEach(resolve=>resolve({projects:[{id:'late'}]}));await read;
  assert.equal(paints,0);assert.deepEqual(context.hm.projects,['original']);
 }
});
test('Home reads work-area resources from the selected environment while domains remain environment-wide',()=>{
 const context={PRAG_API_BASE:'https://api.example.test/v1',teamId:()=> 'environment-a',accountSelection:()=>({workLane:'sandbox'}),sessionStorage:{},URLSearchParams};
 vm.createContext(context);vm.runInContext(fn('tq'),context);
 for(const path of ['/environment/projects','/environment/files?limit=200','/environment/connections','/environment/publish']){
  const url=new URL(context.tq(path));assert.equal(url.searchParams.get('tenant'),'environment-a');assert.equal(url.searchParams.get('lane'),'sandbox');
 }
 assert.equal(new URL(context.tq('/environment/domains')).searchParams.has('lane'),false);
});

test('the connected website and its members use actual workspace membership, including a member also used elsewhere',()=>{
 const f=fixture({projects:[{id:'site-a',name:'Site A',kind:'website'},{id:'site-b',name:'Site B',kind:'website'},{id:'shared-app',name:'Assistant',kind:'webapp'},{id:'unrelated',name:'Unrelated',kind:'table'}]});
 f.hm.workspaces={index:[{id:'ws-a',name:'Business A'},{id:'ws-b',name:'Business B'},{id:'all',name:'All projects'}],recs:{'ws-a':{members:['site-a','shared-app']},'ws-b':{members:['site-b','shared-app']},all:{members:null}}};
 f.hm.openWs=new Set(['ws-a']);const html=f.projectsCard().body;
 assert.match(html,/Business A/);assert.match(html,/Business B/);assert.doesNotMatch(html,/All projects/);
 assert.equal((html.match(/data-id="shared-app"/g)||[]).length,1);assert.doesNotMatch(html,/data-id="unrelated"/);
 assert.match(html,/data-id="site-a"/);assert.doesNotMatch(html,/data-id="site-b"/);
});

test('publication and draft status compare actual server timestamps',()=>{
 const project={id:'site-one',kind:'website',name:'Shop',version:4,updatedAt:'2026-12-04T18:00:00Z'};
 const site={project:project.id,slug:'shop',publishedAt:'2026-12-04T17:00:00Z'};
 const render=entry=>fixture({projects:[project],sites:[entry]}).projectsCard().body;
 assert.match(render(site),/Account draft v4 · Saved after the last publication/);
 assert.doesNotMatch(render({...site,publishedAt:null}),/Saved after the last publication/);
 assert.doesNotMatch(render({...site,publishedAt:'2026-12-04T19:00:00Z'}),/Saved after the last publication/);
});

test('a project that is online for the team only says so, with the address its people open, and never counts as public or as a draft',()=>{
 const project={id:'site-one',kind:'website',name:'Handbook',version:4},own={project:project.id,slug:'handbook',team:true},open={project:project.id,slug:'shop',publishedAt:'2026-12-04T17:00:00Z'};
 const render=(sites,domains=[])=>{const f=fixture({projects:[project],sites});f.hm.domains=domains;return f.projectsCard().body;};
 assert.match(render([own]),/For your team <span class="adm-muted">· no address yet<\/span>/);assert.doesNotMatch(render([own]),/unpublished|Public/);
 const at=[{host:'team.example.com',serve:{status:'SERVING',site:'handbook'}}];assert.match(render([own],at),/For your team at <a href="https:\/\/team\.example\.com"/);
 for(const sites of [[own,open],[open,own]]){const both=render(sites,[...at,{host:'example.com',serve:{status:'SERVING',site:'shop'}}]);assert.match(both,/Public at <a href="https:\/\/example\.com"/);assert.match(both,/For your team at <a href="https:\/\/team\.example\.com"/);}
 const lost=fixture({projects:[],sites:[own]});assert.match(lost.cleanupSection(),/For the team only/);assert.doesNotMatch(lost.cleanupSection(),/Public site/);
});

test('the Home creation action follows the environment membership and ignores a different work area',async()=>{
 for(const [role,lane] of [['agent','sandbox'],['viewer','sandbox'],['member','live']]){
  const selection={team:'customer',workLane:'sandbox'},hm={};
  const tenant={tenant:{environmentId:'customer',phase:'READY',tier:'free'},membership:{role}};
  const responses={'/tenant':tenant,'/environment/projects':{environmentId:'customer',lane,projects:[{id:'saved-project'}]},'/environment/studio':{environmentId:'customer',lane,state:{workspaces:{}}}};
  const ctx={loadGeneration:0,sessionVersion:()=>1,accountSelection:()=>selection,sessionStorage:{},hm,
    D:{apiFetch:async path=>responses[path]||{}},tq:x=>x,connectionAccessMode:()=>null,groupsOf:()=>null,paint(){}};
  vm.createContext(ctx);vm.runInContext('async '+fn('load'),ctx);
  await ctx.load();assert.equal(hm.createAllowed,role!=='viewer');assert.equal(hm.environment,'customer');
  if(lane===selection.workLane)assert.equal(hm.projects[0].id,'saved-project');
  else {assert.equal(hm.projects,null);assert.equal(hm.workspaces,null);}
 }
});
test('each project says who saved it, who works on it in their own copy, and when only named people open it; the owner reads the summary (item 8)',()=>{
 const f=fixture({projects:[
  {id:'site-a',name:'Site A',kind:'website',version:3,updatedBy:'u-owner',access:'team',working:[{userId:'u-sam',email:'sam@x.test'},{userId:'u-ria',email:'ria@x.test'}]},
  {id:'site-b',name:'Site B',kind:'website',version:1,updatedBy:'u-gone',access:'people',working:[]}
 ]});
 f.hm.members=[{userId:'u-owner',email:'cameron@x.test'},{userId:'u-sam',email:'sam@x.test'}];
 f.hm.studioRequests=[{id:'r1',status:'PENDING',canDecide:true},{id:'r2',status:'PENDING',canDecide:false}];
 const body=f.projectsCard().body;
 assert.match(body,/saved by cameron · sam, ria working on it/);
 assert.match(body,/only the people it names/);
 assert.doesNotMatch(body,/saved by u-gone|saved by  /,'an id the team no longer holds is left out');
 assert.match(body,/2 people working on 1 project, each in their own copy · <a[^>]*section=approvals[^>]*>1 request waiting for you/);
 f.hm.studioRequests=[];for(const p of f.hm.projects)p.working=[];
 assert.doesNotMatch(f.projectsCard().body,/hm-pulse/,'nothing to say, no line');
});
test('Projects starts open at sign-in on Home and Environment; the folds inside it stay closed',()=>{
 const f=fixture({projects:[{id:'site-1234567',name:'Store',kind:'website'},{id:'ops-12345678',name:'Operations',kind:'webapp'}]});
 f.hm.openWs=new Set();
 const card=f.projectsCard();
 assert.equal(card.startOpen,true,'the Projects section asks to start open in both views');
 assert.match(card.body,/Other projects/);
 assert.match(card.body,/data-home-action="toggle-ws"[^>]*aria-expanded="false"/,'the fold inside Projects is closed until the person opens it');
 assert.doesNotMatch(card.body,/class="hm-parts"/);
});
// 2026-12-21 evening (PO-0163): on the Environment page this card arrived late as a single short line and then opened,
// pushing every row under it down about 330px. The page now asks for the card at once, with a line where its list will be.
test('while the list is being read the card holds its place with a loading line, and only where the page asks for it',()=>{
 const f=fixture({projects:null,complete:false});
 assert.doesNotMatch(f.projectsCard().body,/Loading projects/,'the Home page is as it was');
 f.hm.loading=true;
 assert.match(f.projectsCard().body,/<p class="acct-empty" role="status">Loading projects…<\/p>/);
 f.hm.errs.projects='Read failed';assert.doesNotMatch(f.projectsCard().body,/Loading projects/);
 const g=fixture({projects:[]});g.hm.loading=true;
 assert.doesNotMatch(g.projectsCard().body,/Loading projects/);assert.match(g.projectsCard().body,/Your saved projects will appear here\./);
});
