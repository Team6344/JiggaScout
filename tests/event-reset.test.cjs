/* SPDX-License-Identifier: GPL-3.0-only */
const test=require('node:test'),A=require('node:assert/strict'),M=require('../www/model.js'),T=require('../www/tba.js');
const E='2026MIBEL',OTHER='2026OTHER',J='junction-owner',S='scout-peer';
const lineup={R1:'101',R2:'102',R3:'103',B1:'104',B2:'105',B3:'106'};
const obs=(team,device,formVersion='v1',form=M.defaultForm())=>({team,scout:'Alias',device,submitted:true,formVersion,form,answers:Object.fromEntries(form.fields.map(f=>[f.id,f.type==='count'?0:null])),answered:form.fields.map(f=>f.id),notes:'Synthetic observation',savedAt:'2026-12-29T00:00:00.000Z'});
function initial(withReport=true){
 let s=M.empty(J);
 s=M.write(s,M.assignmentKey(E,J),{slot:'R1',role:'junction',tablet:'Junction #01',scout:'A'},false,'aj');
 s=M.write(s,M.assignmentKey(E,S),{slot:'R2',role:'scout',tablet:'Scout #02',scout:'B'},false,'as');
 s=M.write(s,M.formKey(E),M.defaultForm(),false,'v1');
 s=M.write(s,M.lineupKey(E,'Q1'),lineup,false,'q1');
 s=M.write(s,M.lineupKey(E,'Q2'),lineup,false,'q2');
 s=M.write(s,M.lineupKey(OTHER,'Q1'),lineup,false,'other1');
 s=M.write(s,M.activeKey(E),{match:'Q1',junction:J,formVersion:'v1'},false,'act');
 if(withReport){
  s=M.write(s,M.observationKey(E,'Q1','R2'),obs('102',S),false,'r1');
  s=M.write(s,M.receiptKey(E,'Q1'),{junction:J,reports:{R2:'r1'},formVersion:'v1'},false,'rec1');
  s=M.write(s,M.startKey(E,'Q1',S),true,false,'start1');
 }
 return s;
}
const peer=s=>({...M.clone(s),deviceId:S});
const merge=(a,b,choices={})=>{const p=M.plan(a,b,choices,J);A.equal(p.conflicts.length,0);const q=M.plan(b,a,choices,J);A.deepEqual(p.state.records,q.state.records);return p.state;};
test('schedule-only reset protects saved reports, role gate and other event/config intact',()=>{
 const s=initial();A.equal(M.resetImpact(s,E).observations,1);
 A.throws(()=>M.clearEventMatches(s,E,false),/Saved observations/);
 A.throws(()=>M.clearEventMatches(peer(s),E,true),/owning Junction/);
 A.equal(M.eventEpoch(s,E),null);A.equal(M.observations(s,E).length,1);
 const x=initial(false),reset=M.clearEventMatches(x,E,false),epoch=M.eventEpoch(reset,E);
 A.ok(epoch);A.equal(M.live(reset,M.activeKey(E)),null);A.equal(M.live(reset,M.lineupKey(E,'Q1')),null);
 A.ok(M.isResetTombstone(reset,M.get(reset,M.lineupKey(E,'Q1'))));
 for(const k of [M.formKey(E),M.assignmentKey(E,J),M.assignmentKey(E,S),M.lineupKey(OTHER,'Q1')])A.deepEqual(M.get(reset,k),M.get(x,k));
 A.deepEqual(M.gridSnapshot(reset,E,'2026-12-29T01:00:00.000Z').reports,[]);
 A.deepEqual(M.wireUnpack(M.wirePack(reset)),reset);
});
test('unknown offline report and edited old schedule cannot resurrect after reset and reimport',()=>{
 const s=initial(),reset=M.clearEventMatches(s,E,true);
 let stale=peer(s);
 stale=M.write(stale,M.observationKey(E,'Q2','R2'),obs('102',S),false,'unknown-offline');
 stale=M.write(stale,M.observationKey(E,'Q1','R2'),obs('102',S),false,'stale-edit');
 stale=M.write(stale,M.lineupKey(E,'Q9'),lineup,false,'old-unknown-lineup');
 // Explicit reset did not see these revisions. The marker, not a last-write
 // timestamp or a conflict choice, invalidates the entire old generation.
 const combined=merge(reset,stale);
 A.equal(M.observations(combined,E).length,0);A.equal(M.live(combined,M.lineupKey(E,'Q9')),null);
 A.equal(M.live(combined,M.receiptKey(E,'Q1')),null);A.equal(M.live(combined,M.activeKey(E)),null);
 const imported=M.importSchedule(combined,E,[{match:'Q1',lineup},{match:'Q2',lineup}]).state;
 const q1=M.live(imported,M.lineupKey(E,'Q1'));A.equal(q1.epoch,M.eventEpoch(reset,E));A.ok(q1.ancestors.includes(M.get(reset,M.lineupKey(E,'Q1')).rev));
 const rejoined=merge(imported,stale);A.deepEqual(M.live(rejoined,M.lineupKey(E,'Q1')),q1);A.equal(M.observations(rejoined,E).length,0);
 let fresh=M.write(rejoined,M.activeKey(E),{match:'Q1',junction:J,formVersion:'v1'});
 let newScout=peer(fresh);newScout=M.write(newScout,M.observationKey(E,'Q1','R2'),obs('102',S));
 fresh=merge(fresh,newScout);A.equal(M.observations(fresh,E).length,1);A.equal(M.live(fresh,M.observationKey(E,'Q1','R2')).epoch,M.eventEpoch(reset,E));
 const rev=M.live(fresh,M.observationKey(E,'Q1','R2')).rev;
 fresh=M.write(fresh,M.receiptKey(E,'Q1'),{junction:J,reports:{R2:rev},formVersion:'v1'});
 A.equal(M.gridSnapshot(fresh,E,'2026-12-29T02:00:00.000Z').reports.length,1);
});
test('second reset dominates earlier-generation data and conflicting independent resets require review',()=>{
 const s=initial(),first=M.clearEventMatches(s,E,true);
 let after=M.importSchedule(first,E,[{match:'Q1',lineup}]).state;
 const again=M.clearEventMatches(after,E,true);
 A.notEqual(M.eventEpoch(first,E),M.eventEpoch(again,E));
 let old=peer(after);old=M.write(old,M.observationKey(E,'Q1','R2'),obs('102',S));
 A.equal(M.observations(merge(again,old),E).length,0);
 // Independent copies of same owning state reset before exchanging state.
 const branch=M.clearEventMatches(s,E,true),other=peer(branch);
 const plan=M.plan(first,other,{},J);A.equal(plan.conflicts.length,1);A.equal(plan.conflicts[0].key,M.resetKey(E));
 A.deepEqual(M.observations(plan.state,E),[]);
 const chosen=merge(first,other,{[M.resetKey(E)]:J});A.equal(M.eventEpoch(chosen,E),M.eventEpoch(first,E));
});
test('explicit reset of empty event fences unknown old matches and TBA preview reimports tombstones',async()=>{
 let s=M.write(M.empty(J),M.assignmentKey(E,J),{slot:'R1',role:'junction',tablet:'Junction',scout:'A'});
 const reset=M.clearEventMatches(s,E,true);A.ok(M.eventEpoch(reset,E));
 const stale=M.write(peer(s),M.lineupKey(E,'Q3'),lineup);A.equal(M.live(merge(reset,stale),M.lineupKey(E,'Q3')),null);
 const old=M.clearEventMatches(initial(),E,true),map=new Map(),storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)};
 const raw={key:'2026mibel_qm1',event_key:'2026mibel',comp_level:'qm',set_number:1,match_number:1,alliances:{red:{team_keys:['frc101','frc102','frc103']},blue:{team_keys:['frc104','frc105','frc106']}}};
 const cache=await T.refresh({eventCode:E,kind:'matches',storage,fetchImpl:async()=>({ok:true,status:200,text:async()=>JSON.stringify([raw])})});
 const p=T.preview(old,E,cache);A.equal(p.eligible.length,1);A.equal(p.conflicts.length,0);
 A.equal(M.live(T.apply(old,E,cache,p),M.lineupKey(E,'Q1')).value.R2,'102');
});
test('tampered epoch in same snapshot rejected; ordinary pre-reset journals remain valid',()=>{
 const s=initial();A.deepEqual(M.wireUnpack(M.wirePack(s)),s);
 const reset=M.clearEventMatches(s,E,true),bad=M.clone(reset);
 bad.records.find(r=>r.key===M.lineupKey(E,'Q1')).epoch='old';
 A.throws(()=>M.validate(bad),/different reset epoch/);
});
test('explicit station release preserves reports; stale unknown assignment edit cannot resurrect; explicit descendant setup works',()=>{
 const s=initial(),old=M.get(s,M.assignmentKey(E,S));
 A.throws(()=>M.releaseScoutAssignment(peer(s),E,J),/owning Junction/);
 const released=M.releaseScoutAssignment(s,E,S),tomb=M.get(released,M.assignmentKey(E,S));
 A.equal(tomb.deleted,true);A.equal(tomb.releasedBy,J);A.ok(tomb.ancestors.includes(old.rev));
 A.deepEqual(M.observations(released,E),M.observations(s,E));
 A.equal(M.coverage(released,E,'Q1').count,0); // active coverage requires assigned Scout
 const stale=M.write(peer(s),M.assignmentKey(E,S),{...old.value,tablet:'Changed offline'},false,'offline-edit');
 const merged=merge(released,stale);A.equal(M.live(merged,M.assignmentKey(E,S)),null);
 // Explicit Save device assignment writes after receiving the release.
 const deliberate=M.write(peer(merged),M.assignmentKey(E,S),{...old.value,tablet:'Deliberate reassign'});
 const final=merge(merged,deliberate);A.equal(M.live(final,M.assignmentKey(E,S)).value.tablet,'Deliberate reassign');
 A.deepEqual(M.observations(final,E),M.observations(s,E));
});
