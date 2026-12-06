import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {accountSelection} from '../src/runtime/accountContext.js';

const source=(await readFile(new URL('../src/account/approvals.js',import.meta.url),'utf8')).replace(/^import .*;\r?$/gm,'').replace(/export (async )?function/g,'$1function');
function harness({team='own',lane='sandbox'}={}){
  const values=new Map([['pragoptics_env_lane',lane],['pragoptics_team_id',team==='own'?'':team]]);
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const host={innerHTML:''},requests=[];let pending=[];
  const deps={escapeHtml:String,fmtDate:String,friendlyError:(_e,s)=>s,apiFetch:(url,options={})=>{requests.push({url,options});return new Promise((resolve,reject)=>pending.push({resolve,reject}));}};
  const bindings={PRAG_API_BASE:'https://platform.test/api/v1',accountSelection,sessionStorage:storage,document:{getElementById:()=>host},location:{hash:''},initCards(){},explainLink:()=>'',groupsOf:d=>d.groups||[],totals:()=>({waiting:0}),stateLead:()=>'',sharedCard:()=>'',countWord:n=>String(n)};
  const api=Function(...Object.keys(bindings),source+';return {renderApprovals,decide,load,state:()=>ap};')(...Object.values(bindings));
  return {...api,host,requests,storage,render:()=>api.renderApprovals({innerHTML:''},deps),resolve:(i,data={groups:[],canDecide:true})=>pending[i].resolve(data)};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('Sandbox approval reads and decisions retain the selected team and work area',async()=>{
  const h=harness({team:'environment-a'});const view=h.render();
  const u=new URL(h.requests[0].url);assert.equal(u.searchParams.get('lane'),'sandbox');assert.equal(u.searchParams.get('tenant'),'environment-a');
  h.resolve(0);await view;assert.match(h.host.innerHTML,/Sandbox work area/);
  const decision=h.decide('review-install','test-row','approved');
  assert.equal(new URL(h.requests[1].url).searchParams.get('lane'),'sandbox');
  assert.deepEqual(JSON.parse(h.requests[1].options.body),{tenant:'environment-a',decision:'approved',lane:'sandbox'});
  h.resolve(1,{decided:{item:{headline:'Synthetic test'}}});await tick();h.resolve(2);await decision;
});
test('Live owner approval reads explicitly choose Live and do not inherit a team',async()=>{
  const h=harness({lane:'live'}),view=h.render(),u=new URL(h.requests[0].url);
  assert.equal(u.searchParams.get('lane'),'live');assert.equal(u.searchParams.has('tenant'),false);h.resolve(0);await view;assert.match(h.host.innerHTML,/Live work area/);
});
test('changing work area prevents a decision on the old displayed queue',async()=>{
  const h=harness(),view=h.render();h.resolve(0);await view;h.storage.setItem('pragoptics_env_lane','live');
  await h.decide('old-install','old-row','approved');assert.equal(h.requests.length,1);assert.match(h.host.innerHTML,/Refresh before deciding/);
});
test('a late Sandbox response cannot replace the newly opened Live queue',async()=>{
  const h=harness(),old=h.render();h.storage.setItem('pragoptics_env_lane','live');const fresh=h.render();
  h.resolve(1);await fresh;const accepted=h.host.innerHTML;h.resolve(0,{groups:[],canDecide:false});await old;assert.equal(h.host.innerHTML,accepted);assert.equal(h.state().canDecide,true);
});
test('an in-flight decision stays bound to its original scope and cannot refresh a new view',async()=>{
  const h=harness(),view=h.render();h.resolve(0);await view;const decision=h.decide('test-install','test-row','rejected');
  h.storage.setItem('pragoptics_env_lane','live');const fresh=h.render();h.resolve(2);await fresh;
  h.resolve(1,{decided:{item:{headline:'Old Sandbox row'}}});await decision;
  assert.equal(h.requests.length,3);assert.doesNotMatch(h.host.innerHTML,/Old Sandbox row/);assert.equal(h.state().selection.workLane,'live');
});
test('Studio work rides on the one approvals read: deciders get Approve and Decline, the person who asked reads that it waits, and a decision posts to the request (item 8)',async()=>{
  const values=new Map([['pragoptics_env_lane','live'],['pragoptics_team_id','']]);
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  const host={innerHTML:''},requests=[];let pending=[];
  const deps={escapeHtml:String,fmtDate:String,friendlyError:(_e,s)=>s,apiFetch:(url,options={})=>{requests.push({url,options});return new Promise((resolve,reject)=>pending.push({resolve,reject}));}};
  const bindings={PRAG_API_BASE:'https://platform.test/api/v1',accountSelection,sessionStorage:storage,document:{getElementById:()=>host},location:{hash:''},initCards(){},explainLink:()=>'',groupsOf:d=>d.groups||[],totals:()=>({waiting:0}),
    stateLead:(a,_i,label,_s,extra='')=>`<button data-ap-action="${Object.values(a)[0]}" ${extra}>${label}</button>`,sharedCard:o=>`<section>${o.title}|${o.summary}|${o.body}</section>`,countWord:(n,a,b)=>`${n} ${n===1?a:b}`};
  const api=Function(...Object.keys(bindings),source+';return {renderApprovals,decideStudio,state:()=>ap};')(...Object.values(bindings));
  const view=api.renderApprovals({innerHTML:''},deps);
  assert.equal(requests.length,1,'one read');
  pending[0].resolve({groups:[],canDecide:false,studio:[
    {id:'r1',kind:'project.access',status:'PENDING',canDecide:true,payload:{level:'edit',name:'Site A'},requestedBy:{email:'sam@x.test'},createdAt:'t'},
    {id:'r2',kind:'project.review',status:'PENDING',canDecide:false,payload:{name:'Site B',note:'please check'},requestedBy:{email:'me@x.test'},createdAt:'t'}]});
  await view;
  assert.match(host.innerHTML,/Studio work\|2 requests, 1 for you to decide/);
  assert.match(host.innerHTML,/sam@x\.test asks for edit access to “Site A”/);
  assert.match(host.innerHTML,/data-ap-action="studio-approve" data-req="r1">Approve</);
  assert.match(host.innerHTML,/me@x\.test sent changes to “Site B” for review[\s\S]*Waiting for a decision/);
  assert.doesNotMatch(host.innerHTML,/data-req="r2">Approve/,'no buttons where the person may not decide');
  const decision=api.decideStudio('r1',true);
  assert.equal(new URL(requests[1].url).pathname,'/api/v1/environment/project-requests/r1/approve');
  assert.equal(new URL(requests[1].url).searchParams.get('lane'),'live');
  pending[1].resolve({request:{id:'r1',status:'APPROVED'}});await new Promise(r=>setImmediate(r));pending[2].resolve({groups:[],studio:[]});await decision;
  assert.match(host.innerHTML,/Approved\. sam@x\.test can open it now\./);
});
