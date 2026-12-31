/* SPDX-License-Identifier: GPL-3.0-only */
const assert=require('node:assert/strict'),test=require('node:test'),M=require('../www/model.js');
function hubWith(event='2027 PRACTICE'){
 let h=M.empty('hub');
 h=M.write(h,M.assignmentKey(event,'hub'),{role:'junction',slot:'R1',scout:'Lead',tablet:'CJ'});
 h=M.write(h,M.formKey(event),M.defaultForm());
 h=M.write(h,M.lineupKey(event,'Q1'),{R1:'6344',R2:'254',R3:'1678',B1:'118',B2:'1323',B3:'2056'});
 h=M.setConfiguration(h,event,'6344');
 h=M.write(h,M.activeKey(event),{match:'Q1',junction:'hub',formVersion:M.live(h,M.formKey(event)).rev});
 return h;
}
function merge(h,s){
 const a=M.plan(h,s,{},s.deviceId,h.deviceId),b=M.plan(s,h,{},s.deviceId,h.deviceId);
 assert.equal(a.conflicts.length,0);assert.equal(b.conflicts.length,0);
 assert.deepEqual(a.state.records,b.state.records);
 return [a.state,b.state];
}
test('authoritative Junction configuration, assignment and current event converge on empty Scout',()=>{
 const e='2027 PRACTICE';let h=hubWith(),s=M.empty('scout');
 [h,s]=merge(h,s);
 assert.deepEqual(M.configuration(s,'hub'),{junction:'hub',event:e,team:'6344'});
 assert.equal(M.assignments(s,e).find(x=>x.device==='scout'),undefined);
 h=M.assignScout(h,e,'scout','R2','Tablet 02');[h,s]=merge(h,s);
 assert.equal(M.assignments(s,e).find(x=>x.device==='scout').slot,'R2');
 assert.equal(M.configuration(s,'otherhub'),null);
 assert.deepEqual(M.wireUnpack(M.wirePack(s)),s);
});
test('Scout edits cannot supersede authoritative assignment even with divergent descendant, config or lineups',()=>{
 const e='2027 PRACTICE';let h=M.assignScout(hubWith(),e,'scout','R2','Tablet 02'),s=M.empty('scout');
 [h,s]=merge(h,s);
 s=M.write(s,M.assignmentKey(e,'scout'),{role:'scout',slot:'B1',scout:'Scout',tablet:'Tablet 02'});
 s=M.write(s,M.configurationKey('hub'),{junction:'hub',event:'OTHER',team:'99'});
 s=M.write(s,M.lineupKey(e,'Q2'),{R1:'6344',R2:'254',R3:'1678',B1:'118',B2:'1323',B3:'2056'});
 [h,s]=merge(h,s);
 assert.equal(M.assignments(s,e).find(x=>x.device==='scout').slot,'R2');
 assert.equal(M.configuration(s,'hub').event,e);assert.equal(M.live(s,M.lineupKey(e,'Q2')),null);
 assert.throws(()=>M.assignScout(s,e,'other','R3','Other'),/Invalid Scout/);
 assert.throws(()=>M.assignScout(h,e,'other','R2','Other'),/already assigned/);
});
test('event switch preserves unsent submitted and historical observations, and old station release does not delete records',()=>{
 const e='2027 PRACTICE';let h=M.assignScout(hubWith(),e,'scout','R2','Tablet 02'),s=M.empty('scout');
 [h,s]=merge(h,s);
 const form=M.defaultForm(),r={team:'254',scout:'Scout 02',form,formVersion:M.live(s,M.formKey(e)).rev,answers:Object.fromEntries(form.fields.map(x=>[x.id,null])),notes:'Testing unsent report',savedAt:'2026-12-31T00:00:00.000Z',answered:form.fields.map(x=>x.id),submitted:true,device:'scout'};
 s=M.write(s,M.observationKey(e,'Q1','R2'),r);
 const e2='NEXT EVENT';h=M.write(h,M.assignmentKey(e2,'hub'),{role:'junction',slot:'R1',scout:'Lead',tablet:'CJ'});
 h=M.write(h,M.formKey(e2),form);h=M.setConfiguration(h,e2,'6344');
 [h,s]=merge(h,s);
 assert.equal(M.configuration(s,'hub').event,e2);assert.deepEqual(M.live(h,M.observationKey(e,'Q1','R2')).value,r);
 h=M.releaseScoutAssignment(h,e,'scout');[h,s]=merge(h,s);
 assert.equal(M.live(s,M.assignmentKey(e,'scout')),null);
 assert.deepEqual(M.live(s,M.observationKey(e,'Q1','R2')).value,r);
});
