import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source=await readFile(new URL('../src/runtime/studioHandoff.js',import.meta.url),'utf8');
const {sessionRoutingLane,parseStudioHandoff,redeemStudioSession,redeemLaneSession,SESSION_LANE_KEY}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('lane and destination are parsed together in either parameter order, including the selected environment',()=>{
 const code='a'.repeat(43),to='account?section=environment&team=team-a';
 for(const hash of [`#handoff=${code}&lane=dev&to=${encodeURIComponent(to)}`,`#handoff=${code}&to=${encodeURIComponent(to)}&lane=dev`])assert.deepEqual(parseStudioHandoff(hash),{code,to,lane:'dev'});
 assert.equal(parseStudioHandoff('#handoff=bad&lane=dev'),null);assert.equal(parseStudioHandoff(`#handoff=${code}&to=${encodeURIComponent('https://elsewhere.test')}`).to,'account');
});
test('a transfer link never chooses the tab lane: its lane word is not read when the lane is decided, and nothing is stored from it',()=>{
  const data=new Map(),storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  for(const hash of ['#handoff='+'a'.repeat(43)+'&lane=dev&to=account','#handoff='+'a'.repeat(43)+'&to=account&lane=dev','#lane=dev','#handoff='+'a'.repeat(43)+'&lane=live'])assert.equal(sessionRoutingLane({hash,session:storage,legacy:storage}),null,hash);
  assert.equal(data.size,0);assert.equal(source.includes('studioHandoffLane'),false,'the function that let a link choose the lane is gone');
});
test('a transfer redeemed for a named lane is accepted only when that lane itself answers for the account',async()=>{
  const answer=lane=>async url=>({ok:true,status:200,json:async()=>url.endsWith('/ping')?{user:{userId:'synthetic-user'},deployment:{lane}}:{tokens:{access_token:'synthetic-token'}}});
  const out=await redeemStudioSession({apiBase:'https://dev.example.test/api/v1',code:'synthetic-code',lane:'dev',fetcher:answer('dev')});assert.equal(out.ping.deployment.lane,'dev');
  await assert.rejects(redeemStudioSession({apiBase:'https://dev.example.test/api/v1',code:'synthetic-code',lane:'dev',fetcher:answer('blue')}),{code:'HANDOFF_LANE_MISMATCH'});
  await assert.rejects(redeemStudioSession({apiBase:'https://dev.example.test/api/v1',code:'synthetic-code',lane:'dev',fetcher:answer(undefined)}),{code:'HANDOFF_LANE_MISMATCH'});
  assert.equal((await redeemStudioSession({apiBase:'https://example.test/api/v1',code:'synthetic-code',lane:'live',fetcher:answer('green')})).ping.deployment.lane,'green');
});
test('redeem and account verification both use the selected API before accepting a session',async()=>{
  const calls=[],fetcher=async(url,opts)=>{calls.push({url,opts});return {ok:true,status:200,json:async()=>url.endsWith('/ping')?{user:{userId:'synthetic-user'}}:{tokens:{access_token:'synthetic-token'}}};};
  const out=await redeemStudioSession({apiBase:'https://dev.example.test/api/v1',code:'synthetic-code',fetcher});assert.equal(out.ping.user.userId,'synthetic-user');assert.equal(calls.length,2);assert.equal(calls[1].url,'https://dev.example.test/api/v1/ping');assert.equal(calls[1].opts.headers.Authorization,'Bearer synthetic-token');
});
test('rejected redemption never attempts account verification',async()=>{
  let count=0;await assert.rejects(redeemStudioSession({apiBase:'https://example.test',code:'synthetic',fetcher:async()=>{count++;return {ok:false,status:401,json:async()=>({})};}}),{code:'HANDOFF_REDEEM_401'});assert.equal(count,1);
});
test('failed account verification cannot return a usable session',async()=>{
  let count=0;await assert.rejects(redeemStudioSession({apiBase:'https://example.test',code:'synthetic',fetcher:async()=>++count===1?{ok:true,status:200,json:async()=>({tokens:{access_token:'synthetic'}})}:{ok:false,status:403}}),{code:'HANDOFF_PING_403'});
});

test('fresh tabs ignore another tabs legacy dev choice while existing accounts migrate from their verified lane',()=>{
  const storage=(data={})=>({getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=v;},removeItem:k=>{delete data[k];}});
  const legacy=storage({pragoptics_lane_override:'dev'}),fresh=storage();
  assert.equal(sessionRoutingLane({session:fresh,legacy}),null);
  const live=storage({pragoptics_tokens:JSON.stringify({access_token:'synthetic'}),pragoptics_ping:JSON.stringify({deployment:{lane:'green'}})});
  assert.equal(sessionRoutingLane({session:live,legacy}),'live');assert.equal(live.getItem(SESSION_LANE_KEY),'live');
  const dev=storage({pragoptics_tokens:JSON.stringify({access_token:'synthetic'}),pragoptics_ping:JSON.stringify({deployment:{lane:'dev'}})});
  assert.equal(sessionRoutingLane({session:dev,legacy}),'dev');
  legacy.removeItem('pragoptics_lane_override');assert.equal(sessionRoutingLane({session:live,legacy}),'live');assert.equal(sessionRoutingLane({session:dev,legacy}),'dev');
});

test('lane redemption verifies the target account and lane before returning a session',async()=>{
  const calls=[];const fetcher=async(url,options)=>{calls.push({url,options});return{ok:true,status:200,json:async()=>url.endsWith('/ping')?{user:{userId:'dev-user'},deployment:{lane:'dev'}}:{tokens:{access_token:'synthetic'}}};};
  const result=await redeemLaneSession({apiBase:'https://dev.example.test',token:'single-use',verifier:'browser-proof',code:'synthetic-code',lane:'dev',fetcher});
  assert.equal(result.ping.user.userId,'dev-user');assert.deepEqual(JSON.parse(calls[0].options.body),{token:'single-use',verifier:'browser-proof',code:'synthetic-code'});assert.equal(calls[1].options.headers.Authorization,'Bearer synthetic');
});
test('a lane switch preserves the actual refusal and cannot accept an unverified or wrong-lane account',async()=>{
  await assert.rejects(redeemLaneSession({apiBase:'https://example.test',lane:'dev',fetcher:async()=>({ok:false,status:401,json:async()=>({error:'That code did not match this lane’s authenticator.'})})}),error=>error.code==='LANE_REDEEM_401'&&error.message.includes('did not match'));
  let calls=0;await assert.rejects(redeemLaneSession({apiBase:'https://example.test',lane:'dev',fetcher:async()=>++calls===1?{ok:true,status:200,json:async()=>({tokens:{access_token:'synthetic'}})}:{ok:true,json:async()=>({user:{userId:'live-user'},deployment:{lane:'blue'}})}}),{code:'HANDOFF_LANE_MISMATCH'});
});
