/* SPDX-License-Identifier: GPL-3.0-only */
const test=require('node:test'),A=require('node:assert/strict'),T=require('../www/tba.js'),M=require('../www/model.js'),{PublicDataPort,parseUrl,CHUNK}=require('../www/public-data.js');
const E='2026MIBEL',e=E.toLowerCase(),now=Date.parse('2026-12-29T19:30:00.000Z');
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)}};
const match=(n,opts={})=>({key:e+'_qm'+n,event_key:e,comp_level:'qm',set_number:1,match_number:n,time:1700000000+n,predicted_time:null,actual_time:null,alliances:{red:{team_keys:['frc101','frc102','frc103'],score:-1},blue:{team_keys:['frc104','frc105','frc106'],score:-1}},...opts});
const response=v=>({ok:true,status:200,text:async()=>JSON.stringify(v)});
test('direct whole event schedule exact endpoint, 250 ordered station lineups, no network on read',async()=>{
 const s=store(),raw=Array.from({length:250},(_,i)=>match(i+1)).reverse();
 A.equal(T.read(E,s,now),null);let calls=0;
 const cache=await T.refresh({eventCode:E,kind:'matches',storage:s,now,fetchImpl:async(url,o)=>{calls++;A.equal(url,T.BASE+'/event/'+e+'/matches/simple');A.equal(o.method,'GET');A.equal(o.redirect,'error');A.equal(o.credentials,'omit');A.ok(!o.headers);return response(raw)}});
 A.equal(calls,1);A.equal(cache.matches.length,250);A.equal(cache.matches[0].match,'Q1');A.equal(cache.matches.at(-1).match,'Q250');
 const empty=M.empty('junction-test'),p=T.preview(empty,E,cache);A.equal(p.eligible.length,250);
 const next=T.apply(empty,E,cache,p);A.equal(next.records.length,250);A.deepEqual(M.live(next,M.lineupKey(E,'Q1')).value,{R1:'101',R2:'102',R3:'103',B1:'104',B2:'105',B3:'106'});
 A.equal(T.read(E,s,now).matchesFetchedAt,new Date(now).toISOString());A.equal(T.read('2026OTHER',s,now),null);
 A.equal(T.read(E,s,now+2e6).matchesStale,true);A.equal(calls,1);
});
test('incomplete playoffs skipped and existing lineups/reports protected; no overwrite or auto activation',async()=>{
 const s=store(),partial=match(4,{key:e+'_sf1m1',comp_level:'sf',set_number:1,match_number:1,alliances:{red:{team_keys:[],score:-1},blue:{team_keys:['frc104'],score:-1}}});
 const cache=await T.refresh({eventCode:E,kind:'matches',storage:s,now,fetchImpl:async()=>response([match(1),match(2),match(3),partial])});
 let state=M.empty('junction-test'),old={R1:'201',R2:'202',R3:'203',B1:'204',B2:'205',B3:'206'};
 state=M.write(state,M.lineupKey(E,'Q1'),old,false,'prior');
 const form=M.defaultForm(),o={team:'301',scout:'TEST',form,formVersion:'v1',answers:Object.fromEntries(form.fields.map(f=>[f.id,null])),notes:'private fixture',savedAt:new Date(now).toISOString()};
 state=M.write(state,M.observationKey(E,'Q2','R1'),o,false,'old-report');
 const p=T.preview(state,E,cache);A.deepEqual(p.conflicts,['Q1','Q2']);A.equal(p.incomplete,1);A.deepEqual(p.eligible.map(x=>x.match),['Q3']);
 const next=T.apply(state,E,cache,p);A.deepEqual(M.live(next,M.lineupKey(E,'Q1')).value,old);A.deepEqual(M.live(next,M.observationKey(E,'Q2','R1')),M.live(state,M.observationKey(E,'Q2','R1')));A.equal(M.live(next,M.activeKey(E)),null);
 A.throws(()=>T.apply(next,E,cache,p),/review/);
 A.deepEqual(['F1-1','Q10','SF1-1','Q2','QF1-1'].sort(T.matchOrder),['Q2','Q10','QF1-1','SF1-1','F1-1']);
});
test('wrong event, duplicate match/team, over limit, malformed results reject atomically and retain cache',async()=>{
 const storage=store(),good=await T.refresh({eventCode:E,kind:'matches',storage,now,fetchImpl:async()=>response([match(1)])});
 for(const bad of [[match(1,{event_key:'2026wrong'})],[match(1),match(1)],Array.from({length:251},(_,i)=>match(i+1)),[match(1,{alliances:{red:{team_keys:['frc101','frc101'],score:0},blue:{team_keys:[],score:0}}})]]){
  await A.rejects(T.refresh({eventCode:E,kind:'matches',storage,now:now+100,fetchImpl:async()=>response(bad)}));
  A.deepEqual(T.read(E,storage,now),good);
 }
 await A.rejects(T.refresh({eventCode:E,kind:'matches',storage,now:now+100,fetchImpl:async()=>({ok:false,status:503})}),/503/);
 A.deepEqual(T.read(E,storage,now),good);
});
test('official ranking and score zero retained separately; unavailable scores/ranks missing',async()=>{
 const storage=store();
 const ranks=await T.refresh({eventCode:E,kind:'rankings',storage,now,fetchImpl:async url=>{A.equal(url,T.BASE+'/event/'+e+'/rankings');return response({rankings:[{team_key:'frc6344',rank:1,record:{wins:2,losses:0,ties:1}},{team_key:'frc12',rank:0,record:null}]})}});
 A.deepEqual(ranks.rankings,[{teamNumber:6344,rank:1,record:{wins:2,losses:0,ties:1}},{teamNumber:12,rank:null,record:null}]);
 const m=match(1);m.alliances.red.score=0;
 const c=await T.refresh({eventCode:E,kind:'matches',storage,now,fetchImpl:async()=>response([m])});
 A.equal(c.matches[0].red.score,0);A.equal(c.matches[0].blue.score,null);A.deepEqual(c.rankings,ranks.rankings);
 A.doesNotMatch(storage.getItem(T.KEY),/scout|read_key|notes|apiKey/i);
});
test('event or role changed during fetch discards response and never applies cache',async()=>{
 let current=true;const storage=store();
 await A.rejects(T.refresh({eventCode:E,kind:'matches',storage,now,stillCurrent:()=>current,fetchImpl:async()=>{current=false;return response([match(1)])}}),/discarded/);
 A.equal(T.read(E,storage,now),null);
});
test('native URL mapping allows only exact service URLs, event path and bounded Statbotics offsets',()=>{
 A.deepEqual(parseUrl(T.BASE+'/event/'+e+'/matches/simple',e),{kind:'tba-matches',offset:0});
 A.deepEqual(parseUrl(T.BASE+'/event/'+e+'/rankings',e),{kind:'tba-rankings',offset:0});
 A.deepEqual(parseUrl('https://api-statbotics.popcornpenguins.com/v3/team_events?event='+e+'&metric=team&ascending=true&limit=250&offset=1000',e),{kind:'statbotics-team-events',offset:1000});
 for(const u of ['https://evil.invalid','http://www.thebluealliance.com/api/v3/event/'+e+'/rankings',T.BASE+'/event/'+e+'/rankings?key=secret',T.BASE+'/event/2026wrong/rankings','https://api-statbotics.popcornpenguins.com/v3/team_events?event='+e+'&metric=team&ascending=true&limit=250&offset=1250'])A.throws(()=>parseUrl(u,e),/Unsupported/);
});
test('native bounded chunks assemble exact body, no key or other user data in request; role cancel ignores stale data',async()=>{
 let auth={owns:true,eventCode:e};const sent=[],p=new PublicDataPort({send:s=>sent.push(JSON.parse(s)),authority:()=>auth});
 const promise=p.fetch(T.BASE+'/event/'+e+'/rankings'),msg=sent[0];A.deepEqual(Object.keys(msg),['publicData','id','eventCode','kind','offset']);
 const body=Buffer.from('x'.repeat(CHUNK+7));p.handle({publicData:'response',id:msg.id,status:200,length:body.length});
 p.handle({publicData:'chunk',id:msg.id,index:0,data:body.subarray(0,CHUNK).toString('base64')});p.handle({publicData:'chunk',id:msg.id,index:1,data:body.subarray(CHUNK).toString('base64')});
 A.equal(await (await promise).text(),body.toString());A.equal(sent.length,3);
 const next=p.fetch(T.BASE+'/event/'+e+'/rankings'),id=sent.at(-1).id;auth={owns:false,eventCode:e};p.handle({publicData:'response',id,status:200,length:3});await A.rejects(next,/changed/);A.equal(sent.at(-1).publicData,'cancel');
});
test('safe diagnostic categories differentiate DNS, TLS, permission, timeout, local authority, auth and rate limit',async()=>{
 const storage=store(),good=await T.refresh({eventCode:E,kind:'matches',storage,now,fetchImpl:async()=>response([match(1)])});
 const cases=[
 [{status:0,reason:'DNS'},/DNS lookup failed/],
 [{status:0,reason:'TLS'},/Secure connection failed \(TLS\)/],
 [{status:0,reason:'PERMISSION'},/Android denied network access/],
 [{status:0,reason:'TIMEOUT'},/timed out/],
 [{status:0,reason:'CONNECTION'},/Network connection failed/],
 [{status:0,reason:'LOCAL_AUTHORITY'},/owning Junction/],
 [{status:0,reason:'KEY_MISSING'},/No valid local TBA Read key/],
 [{status:401,reason:'HTTP'},/HTTP 401 .*key rejected/],
 [{status:403,reason:'HTTP'},/HTTP 403 .*access forbidden/],
 [{status:429,reason:'HTTP'},/HTTP 429 .*rate limited/],
 [{status:302,reason:'REDIRECT'},/redirect refused/i],
 [{status:200,reason:'RESPONSE_LIMIT'},/size limit/],
 [{status:0,reason:'server-supplied secret fake key'},/Android network request failed/]
 ];
 for(const [diagnostic,pattern] of cases){
  await A.rejects(T.refresh({eventCode:E,kind:'matches',storage,now:now+123,fetchImpl:async()=>({...diagnostic,ok:false,text:async()=>{throw Error('Raw error body must never be read')}})}),pattern);
  A.deepEqual(T.read(E,storage,now),good);
 }
 await A.rejects(T.refresh({eventCode:E,kind:'matches',storage,now,fetchImpl:async()=>({ok:true,status:200,text:async()=>'<html>secret raw captive-portal content'})}),/not JSON/);
 A.deepEqual(T.read(E,storage,now),good);
});
test('native bounded port preserves only allowed diagnostic code, including body error on HTTP 200',async()=>{
 const sent=[],p=new PublicDataPort({send:x=>sent.push(JSON.parse(x)),authority:()=>({owns:true,eventCode:e})});
 let promise=p.fetch(T.BASE+'/event/'+e+'/rankings');
 p.handle({publicData:'response',id:sent.at(-1).id,status:0,reason:'TLS',attempts:1});
 let r=await promise;A.equal(r.ok,false);A.equal(r.reason,'TLS');A.equal(r.attempts,1);
 promise=p.fetch(T.BASE+'/event/'+e+'/rankings');
 p.handle({publicData:'response',id:sent.at(-1).id,status:200,reason:'RESPONSE_LIMIT',attempts:2});
 r=await promise;A.equal(r.ok,false);A.equal(r.reason,'RESPONSE_LIMIT');
 promise=p.fetch(T.BASE+'/event/'+e+'/rankings');
 p.handle({publicData:'response',id:sent.at(-1).id,status:0,reason:'sensitive server text',attempts:9999});
 r=await promise;A.equal(r.reason,null);A.equal(r.attempts,0);
});
