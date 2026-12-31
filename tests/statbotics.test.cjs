/* SPDX-License-Identifier: GPL-3.0-only */
const test=require('node:test');const assert=require('node:assert/strict');
const S=require('../www/statbotics.js');
const NOW=Date.parse('2026-12-29T19:30:00.000Z');
const event='2026MIBEL';
function storage(){const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)};}
function row(team,epa={total_points:{mean:10,sd:2},breakdown:{auto_points:0,teleop_points:9,endgame_points:1}},ev='2026mibel'){return {team,event:ev,year:Number(ev.slice(0,4)),epa,nickname:'not cached',notes:'not cached'};}
function response(rows){return {ok:true,status:200,json:async()=>rows};}
function invoke(rows,store=storage(),extra={}){return S.refresh({eventCode:event,storage:store,now:NOW,fetchImpl:async()=>response(rows),...extra});}
test('explicit fetch exact HTTPS, event-only query, safe HTTP options, nullable fields, whitelist and offline cache',async()=>{
 const st=storage();let calls=0;
 assert.deepEqual(S.read(event,st,NOW),{eventCode:event,fetchedAt:null,teams:[],lastError:null,stale:true});
 const r=await S.refresh({eventCode:' 2026mibel ',storage:st,now:NOW,fetchImpl:async(url,o)=>{
  calls++;assert.equal(url,'https://api-statbotics.popcornpenguins.com/v3/team_events?event=2026mibel&metric=team&ascending=true&limit=250&offset=0');
  assert.equal(o.method,'GET');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.referrerPolicy,'no-referrer');assert.deepEqual(o.headers,{Accept:'application/json'});
  return response([row(6344),row(12,{total_points:0,breakdown:{teleop_points:null}}),row(16,null)]);
 }});
 assert.equal(calls,1);assert.equal(r.stale,false);assert.equal(r.fetchedAt,new Date(NOW).toISOString());
 assert.deepEqual(r.teams,[{teamNumber:12,total:0,auto:null,teleop:null,endgame:null},{teamNumber:16,total:null,auto:null,teleop:null,endgame:null},{teamNumber:6344,total:10,auto:0,teleop:9,endgame:1}]);
 assert.deepEqual(S.read(event,st,NOW),r);assert.equal(S.read('2026misou',st,NOW).teams.length,0);
 assert.doesNotMatch(st.getItem(S.CACHE_KEY),/nickname|notes|not cached/);
 assert.equal(S.read(event,st,NOW+S.STALE_MS+1).stale,true);
 assert.equal(S.read(event,st,NOW-1).stale,true);
});
test('wrong or malformed event is rejected before any fetch',async()=>{
 let calls=0;
 await assert.rejects(S.refresh({eventCode:'2026x&token=bad',fetchImpl:async()=>{calls++;}}),/exact FRC/);
 assert.equal(calls,0);
 const st=storage();const r=await invoke([row(1,undefined,'2026misou')],st);
 assert.match(r.lastError,/mismatch/);assert.equal(r.fetchedAt,null);
});
test('HTTP 500 preserves known ratings and original fetchedAt across reopen',async()=>{
 const st=storage(),good=await invoke([row(6344)],st);
 const result=await S.refresh({eventCode:event,storage:st,now:NOW+123,fetchImpl:async()=>({ok:false,status:500,text:async()=>'<h1>server error secret</h1>'})});
 assert.equal(result.fetchedAt,good.fetchedAt);assert.deepEqual(result.teams,good.teams);assert.equal(result.lastError,'Statbotics HTTP 500.');assert.equal(result.stale,true);
 assert.deepEqual(S.read(event,st,NOW+123),result);
 const recovered=await invoke([row(6344,{total_points:11})],st,{now:NOW+345});assert.equal(recovered.stale,false);assert.equal(recovered.lastError,null);assert.equal(recovered.teams[0].total,11);
});
test('empty, all unavailable and malformed bodies preserve prior successful cache',async()=>{
 const st=storage(),good=await invoke([row(6344)],st);
 for(const bad of [[],[row(1,null)],[row(7,{total_points:'10'})],[row(1),row(1)],[row(0)],{bad:true}]){
  const r=await invoke(bad,st);assert.equal(r.stale,true);assert.ok(r.lastError);assert.equal(r.fetchedAt,good.fetchedAt);assert.deepEqual(r.teams,good.teams);
 }
});
test('negative estimates and real zero are preserved; missing older phase fields are null',async()=>{
 const r=await invoke([row(42,{total_points:{mean:-1},breakdown:{auto_points:{mean:0}}})]);
 assert.deepEqual(r.teams,[{teamNumber:42,total:-1,auto:0,teleop:null,endgame:null}]);
});
test('timeouts bound total work and preserve cached state even if requester ignores abort',async()=>{
 const st=storage(),good=await invoke([row(6344)],st);let late;
 const r=await S.refresh({eventCode:event,storage:st,now:NOW+1,timeoutMs:15,fetchImpl:()=>new Promise(resolve=>{late=resolve;})});
 assert.match(r.lastError,/timed out/);assert.equal(r.fetchedAt,good.fetchedAt);assert.deepEqual(r.teams,good.teams);
 late(response([row(5)]));await new Promise(resolve=>setTimeout(resolve,5));assert.deepEqual(S.read(event,st,NOW+5).teams,good.teams);
});
test('pagination follows stable team order and exact bounded offsets with no partial commits',async()=>{
 let offsets=[];
 const r=await invoke([],storage(),{fetchImpl:async url=>{
  const offset=Number(new URL(url).searchParams.get('offset'));offsets.push(offset);return response(Array.from({length:offset===0?250:5},(_,i)=>row(offset+i+1)));
 }});
 assert.equal(r.teams.length,255);assert.deepEqual(offsets,[0,250]);assert.equal(r.teams.at(-1).teamNumber,255);
});
test('pagination cap rejects 1001 teams and detects duplicate or underscoped pages',async()=>{
 let calls=0;const st=storage(),good=await invoke([row(42)],st);
 const over=await invoke([],st,{fetchImpl:async url=>{calls++;let o=Number(new URL(url).searchParams.get('offset'));return response(Array.from({length:o===1000?1:250},(_,i)=>row(o+i+1)));}});
 assert.equal(calls,5);assert.match(over.lastError,/1000/);assert.deepEqual(over.teams,good.teams);
 let tries=0;
 const repeated=await invoke([],st,{fetchImpl:async()=>{tries++;return response(Array.from({length:250},(_,i)=>row(i+1)));}});
 assert.equal(tries,2);assert.match(repeated.lastError,/duplicate/);assert.deepEqual(repeated.teams,good.teams);
});
test('exactly 1000 teams is valid only after empty final page',async()=>{
 let n=0;
 const r=await invoke([],storage(),{fetchImpl:async url=>{n++;const o=Number(new URL(url).searchParams.get('offset'));return response(Array.from({length:o===1000?0:250},(_,i)=>row(o+i+1)));}});
 assert.equal(n,5);assert.equal(r.teams.length,1000);assert.equal(r.lastError,null);
});
test('size bounds for headers and text, redirects never cached',async()=>{
 for(const resp of [
 {ok:true,status:200,headers:{get:()=>String(S.MAX_BYTES+1)},text:async()=>{throw Error('should not read');}},
 {ok:true,status:200,text:async()=> 'x'.repeat(S.MAX_BYTES+1)},
 {ok:true,status:200,url:'https://wrong.example/',json:async()=>[row(1)]},
 {ok:true,status:200,redirected:true,json:async()=>[row(1)]}
 ]){
  const r=await invoke([],storage(),{fetchImpl:async()=>resp});assert.equal(r.fetchedAt,null);assert.ok(r.lastError);
 }
});
test('role/event change while fetching cancels without altering cache',async()=>{
 const st=storage(),good=await invoke([row(1)],st);let active=true;
 const r=await invoke([],st,{stillCurrent:()=>active,fetchImpl:async()=>{active=false;return response([row(2)]);}});
 assert.equal(r.lastError,'Statbotics refresh cancelled.');assert.deepEqual(S.read(event,st,NOW),good);
});
test('corrupt/unpersistable local cache fails closed and never invents data',async()=>{
 const st=storage();st.setItem(S.CACHE_KEY,'invalid');assert.equal(S.read(event,st,NOW).teams.length,0);
 const r=await invoke([row(1)],{getItem:()=>null,setItem:()=>{throw Error('quota');}});assert.match(r.lastError,/cache could not be saved/);assert.equal(r.teams.length,1);
});
test('cache is bounded to eight events; event scope and timestamps retained',async()=>{
 const st=storage();
 for(let i=1;i<=9;i++){
  const ev='2026test'+i;
  await S.refresh({eventCode:ev,storage:st,now:NOW+i,fetchImpl:async()=>response([row(i,undefined,ev)])});
 }
 assert.equal(JSON.parse(st.getItem(S.CACHE_KEY)).events.length,8);
 assert.equal(S.read('2026test1',st,NOW+10).teams.length,0);
 assert.equal(S.read('2026test9',st,NOW+10).teams[0].teamNumber,9);
});

test('native DNS/TLS/permission diagnostics remain sanitized and preserve last successful EPA cache',async()=>{
 const st=storage(),good=await invoke([row(6344)],st);
 for(const reason of ['DNS','TLS','PERMISSION','TIMEOUT']){
  const r=await S.refresh({eventCode:event,storage:st,now:NOW+123,fetchImpl:async()=>({ok:false,status:0,reason})});
  assert.match(r.lastError,/Statbotics — /);assert.equal(r.fetchedAt,good.fetchedAt);assert.deepEqual(r.teams,good.teams);
 }
 const bad=await S.refresh({eventCode:event,storage:st,now:NOW+123,fetchImpl:async()=>({ok:false,status:0,reason:'fake secret'})});
 assert.doesNotMatch(bad.lastError,/fake secret/);
});
