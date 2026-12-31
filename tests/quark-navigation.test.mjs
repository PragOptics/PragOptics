import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const account=readFileSync(new URL('../src/account/account.js',import.meta.url),'utf8');
const environment=readFileSync(new URL('../src/account/environment.js',import.meta.url),'utf8');
function nativeFunction(source,name){const start=source.indexOf('function '+name+'(');assert.ok(start>=0);return source.slice(start,source.indexOf('\n}',start)+2);}
function fixture(destination){
 const notes=new Map([['pragoptics_open_card',JSON.stringify(destination)]]),reviews=[],opens=[],timers=[];
 const main={innerHTML:''},noop=()=>{},role=()=> 'owner';
 const context={sessionStorage:{getItem:k=>notes.get(k)||null,setItem:(k,v)=>notes.set(k,v),removeItem:k=>notes.delete(k)},
  agentMode:()=>false,cachedPing:()=>({}),isAdmin:()=>false,INTERNAL_SECTIONS:[],isRoster:()=>false,liveAgentsHidden:()=>false,
  TEAM_ON:true,TEAM_IDS:new Set(),licensingBlocked:()=>false,roleInView:role,ensureTeamRole:noop,
  activeSection:'home',location:{hash:'#account?section=home'},history:{replaceState:noop},
  document:{querySelectorAll:()=>[],getElementById:id=>id==='acctMain'?main:null},
  paintEnvLine:noop,SETUP_SECTIONS:new Set(),teamDeps:()=>({}),stopLiveAgentsTimers:noop,
  hasLiveSession:()=>true,CARD_IDS:{environment:{connections:'evConnections',data:'evData'}},CARD_TRIES:24,ROW_TRIES:56,
  setTimeout:(fn,ms)=>timers.push({fn,ms}),CSS:{escape:s=>s},openCardOf:noop,
  laneChoice:()=> 'live',D:null,ev:{lane:'live',teamId:'fixture-team'},freshReg:()=>({}),newSupplierSearch:()=>({}),
  noTable:()=>({}),openData:noop,resetMail:noop,resetRenew:noop,setMailContext:noop,mailContext:()=>({}),resetVariables:noop,setVariablesContext:noop,
  resetImport:noop,setImportContext:noop,resetSharePoint:noop,setSharePointContext:noop,resetDocuments:noop,setDocumentsContext:noop,resetStore:noop,setStoreContext:noop,resetPayments:noop,setPaymentsContext:noop,resetSupplierOrders:noop,setSupplierOrdersContext:noop,documentProfiles:()=>[],
  url:noop,body:noop,myRole:role,initCards:noop,closeShipmentTracking:noop,setOpen:(key,value)=>opens.push({key,value}),
  explainLink:()=>"",checkShopifySupplierMode:noop,load:async()=>{},canManageConnections:()=>true,
  confirmTestSupplierOrder:button=>reviews.push(button.dataset.id)};
 vm.createContext(context);
 vm.runInContext(account.split(/\r?\n/).filter(l=>/^(const MOVED_SECTIONS|function movedTo)/.test(l)).join('\n')+'\n'+nativeFunction(account,'keepOpenCard')+'\n'+nativeFunction(account,'showSection')+'\nfunction wayDone() {}\n'+nativeFunction(account,'paintSection')+'\n'+nativeFunction(account,'consumeOpenCard')+'\nasync '+nativeFunction(environment,'renderEnvironment'),context);
 return {context,notes,reviews,opens,timers};
}

test('Quark supplier review survives actual account routing until the native environment reads it',async()=>{
 const f=fixture({section:'environment',card:'connections',shopify:'review',row:'fixture-supplier'});
 f.context.showSection('environment');await new Promise(setImmediate);
 assert.deepEqual(f.reviews,['fixture-supplier']);assert.equal(f.notes.size,0);
 assert.ok(f.opens.some(v=>v.key==='environment:connections'&&v.value));
 f.context.showSection('environment');await new Promise(setImmediate);assert.equal(f.reviews.length,1,'the one-use navigation must not replay a review');
});

test('a linked card comes up under the site’s bar, and the row it names to the middle of the window',()=>{
 // 2026-12-25: a card was centered too, while its rows were still being read; once they came the card was far down the window, and one taller than the window came in past its own name
 const f=fixture({section:'environment',card:'data',row:'row-9'}),moves=[],lit=()=>({add:c=>moves.push('lit '+c),remove(){}});
 const row={classList:lit(),scrollIntoView:o=>moves.push('row to the '+o.block)};
 const card={classList:lit(),matches:()=>true,querySelector:s=>s.includes('row-9')?row:null,scrollIntoView:()=>moves.push('card centered')};
 f.context.document.getElementById=id=>id==='evData'?card:null;f.context.showTop=(el,{within})=>moves.push((el===card?'card':'row')+' to the top, unless in the first '+within);
 f.context.activeSection='environment';f.context.consumeOpenCard('environment');f.timers.shift().fn();
 assert.deepEqual(moves,['card to the top, unless in the first 0.2','lit is-flash','row to the center','lit is-flash']);
});

test('the AI desk of before 2026-12-31 leads to its part of Cost and usage, by a link and by the assistant',()=>{
 const f=fixture(null),seen=[];f.context.renderCosts=()=>seen.push(JSON.parse(f.notes.get('pragoptics_open_card')));
 f.context.showSection('aidesk');assert.deepEqual(seen,[{section:'costs',card:'ai',row:''}]);assert.equal(f.context.activeSection,'costs');
});

test('ordinary supplier card navigation never starts an order review',async()=>{
 const f=fixture({section:'environment',card:'connections',row:'fixture-supplier'});
 f.context.showSection('environment');await new Promise(setImmediate);assert.equal(f.reviews.length,0);assert.equal(f.notes.size,0);
});

test('Quark supplier discovery preserves its native search intent without starting an order',async()=>{
 const f=fixture({section:'environment',card:'connections',shopify:'discovery',query:'industrial parts'});
 f.context.showSection('environment');await new Promise(setImmediate);assert.equal(f.context.ev.shopifyStep,'discovery');
 assert.equal(f.context.ev.supplierSearch.query,'industrial parts');assert.equal(f.reviews.length,0);
});

test('a linked card is waited for as long as its section is still reading, and not at all once the section is there without it',()=>{
 // 2026-12-26: "Go to your domain step" left the person at the top of the Environment tab: a customer's Environment took longer to read than the six seconds a card was waited for
 const walk=(readFor,appears)=>{const f=fixture({section:'environment',card:'data'}),moves=[];let n=0;
  const card={classList:{add(){},remove(){}},matches:()=>true,querySelector:()=>null};
  f.context.document.getElementById=id=>id==='evData'?(n>=appears?card:null):id==='acctMain'?{querySelector:s=>s==='.acct-loading'&&n<readFor?{}:null}:null;f.context.showTop=()=>moves.push(n);
  f.context.activeSection='environment';f.context.consumeOpenCard('environment');while(f.timers.length&&n<2000){f.timers.shift().fn();n++;}return {moves,n};};
 assert.deepEqual(walk(60,60).moves,[60],'fifteen seconds of reading, and the card still comes up');
 const none=walk(0,Infinity);assert.deepEqual(none.moves,[]);assert.ok(none.n<=30,'there, and without the card: given up after six seconds, as before');
 assert.ok(walk(Infinity,Infinity).n<=260,'and never longer than a minute');
});
