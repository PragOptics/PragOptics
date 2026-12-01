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
