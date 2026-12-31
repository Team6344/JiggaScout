/* SPDX-License-Identifier: GPL-3.0-only */
const test=require('node:test'), A=require('node:assert/strict'), M=require('../www/model.js');
const E='2027 TEST', MATCH='Q1';
let seq=0;const id=()=> 'test-'+(++seq);
const state=()=>M.empty(id());
const obs=(team,scout='Scout')=>{let form=M.defaultForm();return {team,scout,form,formVersion:'generic-v1',answers:Object.fromEntries(form.fields.map(f=>[f.id,f.type==='count'?0:null])),notes:'',savedAt:'2026-12-24T17:00:00.000Z'}};
const write=(s,k,v,d=false)=>M.write(s,k,v,d,id());
const key=s=>M.observationKey(E,MATCH,s);
function exchange(a,b,choices={}){let p=M.plan(a,b,choices,a.deviceId),q=M.plan(b,a,choices,a.deviceId);A.equal(p.conflicts.length,0);A.equal(q.conflicts.length,0);A.deepEqual(p.state.records,q.state.records);return [p.state,q.state]}
test('six editable devices independently record one robot each, then converge via junction',()=>{
 let devices=M.SLOTS.map((s,i)=>write(state(),key(s),obs(String(6340+i),'Scout '+i)));
 for(let i=1;i<6;i++) [devices[0],devices[i]]=exchange(devices[0],devices[i]);
 A.equal(M.observations(devices[0],E).length,6);
 for(let i=1;i<6;i++) [devices[0],devices[i]]=exchange(devices[0],devices[i]);
 for(let d of devices){A.equal(M.observations(d,E).length,6);A.equal(M.revision(d),M.revision(devices[0]))}
});
test('form and lineup distribute to all scout tablets while preserving existing observation schemas',()=>{
 let a=state(),b=write(state(),key('R1'),obs('6344'));
 let form={name:'Future game',fields:[{id:'blocks',type:'count',phase:'Auto',label:'Blocks'}]};
 a=write(a,M.formKey(E),form);
 a=write(a,M.lineupKey(E,MATCH),Object.fromEntries(M.SLOTS.map((s,i)=>[s,String(100+i)])));
 [a,b]=exchange(a,b);A.deepEqual(M.live(b,M.formKey(E)).value,form);A.equal(M.live(b,key('R1')).value.form.name,'Generic FRC scouting');
});
test('same slot conflict requires explicit choice and converges symmetrically',()=>{
 let a=write(state(),key('R1'),obs('111')),b=write(state(),key('R1'),obs('222'));
 A.equal(M.plan(a,b,{},a.deviceId).conflicts.length,1);
 [a,b]=exchange(a,b,{[key('R1')]:b.deviceId});
 A.equal(M.live(a,key('R1')).value.team,'222');A.equal(M.plan(a,b,{},a.deviceId).conflicts.length,0);
});
test('later edits supersede ancestors; stale peer cannot resurrect deletion',()=>{
 let a=write(state(),key('R1'),obs('111')),b=state();[a,b]=exchange(a,b);
 a=write(a,key('R1'),null,true);[a,b]=exchange(a,b);A.equal(M.live(b,key('R1')),null);
 let old=state();old={...old,records:[{...M.get(b,key('R1')),rev:M.get(b,key('R1')).ancestors[0],ancestors:[],deleted:false,value:obs('111')}]};
 [a,old]=exchange(a,old);A.equal(M.live(old,key('R1')),null);
});
test('interrupted transfer retry preserves saved union',()=>{
 let a=write(state(),key('R1'),obs('111')),b=write(state(),key('R2'),obs('222'));let p=M.plan(a,b,{},a.deviceId);a=p.state;[a,b]=exchange(a,b);A.equal(a.records.length,2);
});
test('independent events/matches do not collide',()=>{
 let a=write(state(),key('R1'),obs('111')),b=write(state(),M.observationKey(E,'Q2','R1'),obs('222'));[a,b]=exchange(a,b);A.equal(a.records.length,2);
});
test('format disallow JiggaGrid snapshots and duplicate device ID',()=>{A.throws(()=>M.validate({format:'team6344-pitcommand-v1',deviceId:'x',records:[]}));let a=state();A.throws(()=>M.plan(a,a,{},a.deviceId))});
test('validates all types, bounds, duplicate teams and field IDs',()=>{
 let a=state(),bad=obs('0');A.throws(()=>write(a,key('R1'),bad));
 bad=obs('12');bad.answers['auto-action']=-1;A.throws(()=>write(a,key('R1'),bad));
 A.throws(()=>write(a,M.lineupKey(E,MATCH),Object.fromEntries(M.SLOTS.map(s=>[s,'111']))));
 let f=M.defaultForm();f.fields.push(f.fields[0]);A.throws(()=>M.validateForm(f));
});
test('CSV differentiates zero and not observed, escapes quotes and spreadsheet formulas',()=>{
 let o=obs('6344','=bad');o.notes='quote " yes';let a=write(state(),key('B3'),o);const c=M.csv(a);
 A.match(c,/"0"/);A.match(c,/"'＝bad"|"'=bad"/);A.match(c,/"quote "" yes"/);A.match(c,/"B3"/);
});
test('device identity is not part of record revision',()=>{let a=write(state(),key('R1'),obs('123'));A.equal(M.revision(a),M.revision({...a,deviceId:'another'}))})
test('deletion and new edit conflict; no silent overwrite',()=>{let a=write(state(),key('R1'),obs('12')),b=state();[a,b]=exchange(a,b);a=write(a,key('R1'),null,true);b=write(b,key('R1'),obs('13'));A.equal(M.plan(a,b,{},a.deviceId).conflicts.length,1)});

test('CSV and TBA JSON import retain numbered stations, reject duplicates and never overwrite',()=>{
 const csv='match,red1,red2,red3,blue1,blue2,blue3\nQ1,111,222,333,444,555,666\nQ2,111,333,222,444,666,555';
 const rows=M.parseSchedule(csv,'matches.csv');A.equal(rows[0].lineup.B2,'555');
 let s=state();const r=M.importSchedule(s,E,rows);A.equal(r.added,2);A.equal(s.records.length,0);
 A.equal(M.importSchedule(r.state,E,rows).added,0);
 A.throws(()=>M.importSchedule(r.state,E,[{...rows[0],lineup:rows[1].lineup}]),/already exists/);
 A.throws(()=>M.parseSchedule(csv+'\nq1,111,222,333,444,555,666','matches.csv'),/Duplicate match/);
 A.throws(()=>M.parseSchedule('match,red1,red2,red3,blue1,blue2,blue3\nQ1,111,111,333,444,555,666','bad.csv'),/duplicate team/);
 const tba=[{comp_level:'qm',match_number:7,alliances:{red:{team_keys:['frc123','frc6344','frc234']},blue:{team_keys:['frc345','frc456','frc567']}}}];
 A.equal(M.parseSchedule(JSON.stringify(tba),'tba.json')[0].lineup.R2,'6344');
});
test('queue cap is checked atomically, and current lineups are retained',()=>{
 const rows=Array.from({length:250},(_,i)=>({label:'Q'+(i+1),stations:{red:['1','2','3'],blue:['4','5','6']}}));
 const result=M.importSchedule(state(),E,M.parseSchedule(JSON.stringify({matches:rows}),'full.json'));
 A.equal(result.state.records.length,250);
 A.throws(()=>M.importSchedule(result.state,E,[{match:'Q251',lineup:{R1:'1',R2:'2',R3:'3',B1:'4',B2:'5',B3:'6'}}]),/limit/);
 A.throws(()=>M.parseSchedule(JSON.stringify({matches:[...rows,{...rows[0],label:'Q251'}]}),'too-many.json'),/250/);
});
test('compact form dictionary preserves history, answer arrays, and deletion exactly',()=>{
 let a=write(state(),key('R1'),obs('111')),b=write(state(),key('R2'),obs('222'));[a,b]=exchange(a,b);
 a=write(a,key('R1'),null,true);
 const packed=M.pack(a);A.equal(packed.forms.length,1);A.deepEqual(M.unpack(packed),a);
 A.deepEqual(M.wireUnpack(M.wirePack(a)),a);
 A.throws(()=>M.wireUnpack(a),/compact/);
 const corrupt=M.clone(packed);corrupt.records.find(r=>!r.deleted).value.formRef=99;A.throws(()=>M.unpack(corrupt),/form reference/);
});
test('large six-slot 250-match dataset with forty reusable fields fits wire budget without losing records',()=>{
 const form={name:'Practice',fields:Array.from({length:40},(_,i)=>({id:'field-'+String(i).padStart(2,'0')+'-abcdefghij',phase:'Teleop',label:'Example scouting item '+i,type:'count'}))};
 const s=state();let seq=0;
 s.records=Array.from({length:250},(_,m)=>M.SLOTS.map((slot,i)=>({key:M.observationKey(E,'Q'+(m+1),slot),rev:'record-'+(++seq),ancestors:[],deleted:false,value:{team:String(1000+i),scout:'Scout '+i,form,formVersion:'test-form',answers:Object.fromEntries(form.fields.map(f=>[f.id,3])),notes:'Practice observation, all six robots logged.',savedAt:'2026-12-27T17:00:00Z'}}))).flat();
 const packed=M.wirePack(s),restored=M.wireUnpack(packed);A.equal(packed.forms.length,1);A.equal(restored.records.length,1500);A.deepEqual(restored,s);
 A.ok(M.utf8Length(JSON.stringify(packed))<M.WIRE_BYTES);
 A.ok(M.utf8Length(JSON.stringify(packed))<M.utf8Length(JSON.stringify(s))/4);
});
test('historical forms are modular schema fixtures, original schemas survive year changes',()=>{
 const {templates}=require('../www/templates.js');
 for(const t of Object.values(templates))if(t.form)A.equal(M.validateForm(t.form),t.form);
 let s=state();s=write(s,M.formKey(E),templates.reefscape2025.form);
 const old={...obs('6344'),form:M.clone(templates.reefscape2025.form),formVersion:'reef-v1',answers:Object.fromEntries(templates.reefscape2025.form.fields.map(f=>[f.id,null]))};
 s=write(s,key('R1'),old);s=write(s,M.formKey(E),templates.rebuilt2026.form);
 A.deepEqual(M.live(s,key('R1')).value.form,old.form);
 A.deepEqual(M.live(M.wireUnpack(M.wirePack(s)),key('R1')).value,old);
});
test('coordinated six-device receipts distinguish submitted, blank, explicitly unobserved, wrong team and duplicate station',()=>{
 let s=state(),jr=s.deviceId,match='Q1';
 s=write(s,M.activeKey(E),{match,junction:jr,formVersion:'generic-v1'});
 const lineup=Object.fromEntries(M.SLOTS.map((slot,i)=>[slot,String(100+i)]));
 s=write(s,M.lineupKey(E,match),lineup);
 A.equal(M.coverage(s,E,match).started,false);
 s=write(s,M.startKey(E,match,jr),true);A.equal(M.coverage(s,E,match).started,true);
 for(let i=0;i<6;i++){
  const slot=M.SLOTS[i],device=i===0?jr:'scout-'+i;
  s=write(s,M.assignmentKey(E,device),{slot,scout:'Scout '+i,tablet:'Tablet '+i,role:i===0?'junction':'scout'});
  const o=obs(lineup[slot]);o.device=device;o.submitted=true;o.answered=o.form.fields.map(f=>f.id);
  if(i===5)o.answered.pop();
  s=write(s,key(slot),o);
 }
 let c=M.coverage(s,E,match);A.equal(c.count,5);
 s=write(s,M.receiptKey(E,match),{junction:jr,reports:c.reports});
 A.equal(M.receiptCoverage(s,E,match,jr).count,5);
 const last=M.clone(M.live(s,key('B3')).value);last.answered=last.form.fields.map(f=>f.id);
 s=write(s,key('B3'),last);c=M.coverage(s,E,match);A.equal(c.count,6);A.equal(M.receiptCoverage(s,E,match,jr).confirmed,false);
 s=write(s,M.receiptKey(E,match),{junction:jr,reports:c.reports});A.equal(M.receiptCoverage(s,E,match,jr).confirmed,true);
 s=write(s,M.assignmentKey(E,'duplicate'),{slot:'B3',scout:'Duplicate',tablet:'Other',role:'scout'});
 A.equal(M.receiptCoverage(s,E,match,jr).confirmed,false);
 s=write(s,M.assignmentKey(E,'duplicate'),null,true);
 A.equal(M.receiptCoverage(s,E,match,jr).confirmed,true);
 s=write(s,key('B3'),{...last,team:'12345'});A.equal(M.coverage(s,E,match).count,5);
 s=write(s,key('B3'),{...last,formVersion:'wrong-form'});A.equal(M.coverage(s,E,match).count,5);
 A.equal(M.receiptCoverage(s,E,match,'fake-junction').count,0);
 A.deepEqual(M.wireUnpack(M.wirePack(s)),s);
});
test('individual borders depend on their own exact receipt; Junction waits blue',()=>{
  let s=state(),jr=s.deviceId,match='Q1';
  const lineup=Object.fromEntries(M.SLOTS.map((slot,i)=>[slot,String(100+i)]));
  s=write(s,M.activeKey(E),{match,junction:jr,formVersion:'generic-v1'});
  s=write(s,M.lineupKey(E,match),lineup);
  const status=(role,slot,device)=>M.tabletStatus(s,E,match,jr,role,slot,device).border;
  A.equal(status('junction','R1',jr),'neutral');A.equal(status('scout','R2','peer-1'),'neutral');
  s=write(s,M.startKey(E,match,jr),true);
  for (let i=0;i<6;i++){
    const slot=M.SLOTS[i],device=i?'peer-'+i:jr;
    s=write(s,M.assignmentKey(E,device),{slot,scout:'Scout '+i,tablet:'Tablet '+i,role:i?'scout':'junction'});
    const o=obs(lineup[slot]);o.device=device;o.submitted=true;o.answered=o.form.fields.map(f=>f.id);
    s=write(s,key(slot),o);
  }
  A.equal(status('junction','R1',jr),'pending');A.equal(status('scout','R2','peer-1'),'pending');
  const reports=M.coverage(s,E,match).reports;
  s=write(s,M.receiptKey(E,match),{junction:jr,reports:{R1:reports.R1,R2:reports.R2}});
  A.equal(status('junction','R1',jr),'junction-waiting');A.equal(status('scout','R2','peer-1'),'saved');
  A.equal(status('scout','R3','peer-2'),'pending');A.equal(status('scout','R2','wrong-device'),'pending');
  s=write(s,M.receiptKey(E,match),{junction:jr,reports});
  A.equal(status('junction','R1',jr),'saved');A.equal(status('scout','B3','peer-5'),'saved');
  s=write(s,key('R2'),{...M.live(s,key('R2')).value,submitted:false});
  A.equal(status('scout','R2','peer-1'),'pending');A.equal(status('junction','R1',jr),'junction-waiting');A.equal(status('scout','R3','peer-2'),'saved');
});
test('Junction rejection binds exact submitted report and leaves existing answers intact',()=>{
 let s=state(),jr=s.deviceId,match='Q1',peer='peer-1';
 s=write(s,M.activeKey(E),{match,junction:jr,formVersion:'generic-v1'});
 const lineup=Object.fromEntries(M.SLOTS.map((slot,i)=>[slot,String(100+i)]));
 s=write(s,M.lineupKey(E,match),lineup);
 s=write(s,M.assignmentKey(E,peer),{slot:'R2',scout:'Scout 1',tablet:'Tablet 1',role:'scout'});
 const o=obs(lineup.R2);o.device=peer;o.submitted=true;o.answered=o.form.fields.map(f=>f.id);
 s=write(s,key('R2'),o);
 const original=M.live(s,key('R2'));
 s=write(s,M.receiptKey(E,match),{junction:jr,reports:{R2:original.rev}});
 A.equal(M.tabletStatus(s,E,match,jr,'scout','R2',peer).border,'saved');
 A.throws(()=>M.rejectReport({...s,deviceId:peer},E,match,'R2',original.rev,jr,'Check count','2027-01-09T00:00:00Z'),/Only/);
 A.throws(()=>M.rejectReport(s,E,match,'R2','stale',jr,'Check count','2027-01-09T00:00:00Z'),/changed/);
 A.throws(()=>M.rejectReport(s,E,match,'R2',original.rev,jr,' ','2027-01-09T00:00:00Z'),/Invalid/);
 s=M.rejectReport(s,E,match,'R2',original.rev,jr,'Check count','2027-01-09T00:00:00Z');
 A.equal(M.coverage(s,E,match).count,0);A.equal(M.tabletStatus(s,E,match,jr,'scout','R2',peer).border,'pending');
 A.deepEqual(M.live(s,key('R2')),original);A.match(M.csv(s),/"rejected","Check count"/);
 A.throws(()=>M.rejectReport(s,E,match,'R2',original.rev,jr,'Again','2027-01-09T00:00:00Z'),/already/);
 s=write(s,key('R2'),{...o,resubmissionOf:original.rev});
 A.equal(M.coverage(s,E,match).count,1);A.equal(M.tabletStatus(s,E,match,jr,'scout','R2',peer).border,'pending');
 s=write(s,M.receiptKey(E,match),{junction:jr,reports:M.coverage(s,E,match).reports});
 A.equal(M.tabletStatus(s,E,match,jr,'scout','R2',peer).border,'saved');A.match(M.csv(s),/"submitted",""/);
 A.ok(M.live(s,M.rejectionKey(E,match,'R2',original.rev)));
 A.deepEqual(M.wireUnpack(M.wirePack(s)),s);
});
test('summary uses confirmed reports only; null excluded, zero and No included, schema revisions separate',()=>{
 let s=state(),jr=s.deviceId,peer='peer-1';
 s=write(s,M.assignmentKey(E,peer),{slot:'R2',scout:'Scout 1',tablet:'Tablet 1',role:'scout'});
 const lineup={R1:'100',R2:'6344',R3:'102',B1:'103',B2:'104',B3:'105'};
 for(let i=1;i<=5;i++){
  const match='Q'+i,formVersion=i===5?'version-two':'generic-v1';
  s=write(s,M.lineupKey(E,match),lineup);s=write(s,M.activeKey(E),{match,junction:jr,formVersion});
  const o=obs('6344');o.device=peer;o.submitted=true;o.answered=o.form.fields.map(f=>f.id);o.formVersion=formVersion;
  o.answers['auto-action']=[0,null,4,100,9][i-1];o.answers['endgame-success']=[false,null,true,true,false][i-1];
  o.answers.defense=['High',null,'Low','High','High'][i-1];
  const k=M.observationKey(E,match,'R2');s=write(s,k,o);
  if(i!==4)s=write(s,M.receiptKey(E,match),{junction:jr,reports:M.coverage(s,E,match).reports});
 }
 const a=M.eventSummary(s,E),t=a.teams.find(t=>t.team==='6344');
 A.equal(t.scheduled,5);A.equal(t.confirmed,4);A.equal(t.pending,1);
 const values=Object.values(t.metrics),metric=(version,id)=>values.find(x=>x.version===version&&x.key===JSON.stringify([version,id]));
 let x=metric('generic-v1','auto-action');A.equal(x.observed,2);A.equal(x.notObserved,1);A.equal(x.sum,4);A.equal(x.sum/x.observed,2);A.equal(x.min,0);
 x=metric('generic-v1','endgame-success');A.equal(x.yes,1);A.equal(x.no,1);A.equal(x.notObserved,1);
 x=metric('generic-v1','defense');A.deepEqual(x.choices,{High:1,Low:1});A.equal(x.notObserved,1);
 A.equal(metric('version-two','auto-action').sum,9);
 const r=M.live(s,M.observationKey(E,'Q5','R2'));
 s=M.rejectReport(s,E,'Q5','R2',r.rev,jr,'Check data','2027-01-10T00:00:00Z');
 const b=M.eventSummary(s,E);A.equal(b.returned,1);A.equal(b.confirmed,3);A.ok(!Object.values(b.teams.find(t=>t.team==='6344').metrics).some(x=>x.version==='version-two'));
});

test('compact wire encodes arbitrary answered order exactly, preserving old local packing and null/zero/No',()=>{
 const form={name:'Report',fields:[
  {id:'number',phase:'Teleop',label:'Number',type:'count'},
  {id:'boolean',phase:'Teleop',label:'Boolean',type:'boolean'},
  {id:'unknown',phase:'General',label:'Unknown',type:'count'},
  {id:'blank',phase:'Auto',label:'Blank',type:'text'}]};
 let s=state(),o={...obs('6344'),form,answers:{number:0,boolean:false,unknown:null,blank:null},device:s.deviceId,submitted:false,answered:['unknown','boolean','number']};
 s=write(s,key('R1'),o);const old=M.pack(s),p=M.wirePack(s);
 A.deepEqual(p.records[0].value.answeredIndices,[2,1,0]);
 A.equal(p.records[0].value.answered,undefined);A.deepEqual(M.wireUnpack(p),s);A.deepEqual(M.unpack(old),s);
 const bad=M.clone(p);bad.records[0].value.answeredIndices=[2,2];A.throws(()=>M.wireUnpack(bad),/answered field/);
 const legacy=write(state(),key('R2'),obs('222'));A.equal(M.wirePack(legacy).records[0].value.answeredIndices,undefined);
});
test('delta exactly reconstructs changed, deleted, absent and reordered snapshots and form dictionary changes',()=>{
 let a=write(state(),key('R1'),obs('111')),prev=M.wirePack(a);
 a=write(a,key('R2'),obs('222'));let o=M.clone(M.live(a,key('R1')).value);o.form={name:'Different form',fields:[]};o.answers={};a=write(a,key('R1'),o);
 let next=M.wirePack(a),d=M.makeDelta(prev,next);
 A.deepEqual(M.rebuildDelta(prev,d),next);A.ok(d.forms);
 prev=next;a=write(a,key('R1'),null,true);next=M.wirePack(a);d=M.makeDelta(prev,next);
 A.deepEqual(M.rebuildDelta(prev,d),next);A.equal(d.changed[0].deleted,true);
 prev=next;a={...a,records:a.records.filter(r=>r.key!==key('R1'))};next=M.wirePack(a);d=M.makeDelta(prev,next);
 A.deepEqual(d.removed,[key('R1')]);A.deepEqual(M.rebuildDelta(prev,d),next);
 a=write(a,key('R3'),obs('333'));a.records.reverse();const unsorted=M.wirePack(a);
 A.deepEqual(M.rebuildDelta(next,M.makeDelta(next,unsorted)),unsorted);
 const bad=M.clone(d);bad.removed.push('bad');A.throws(()=>M.rebuildDelta(prev,bad),/removed record/);
 A.throws(()=>M.makeDelta(prev,M.wirePack(state())),/identity changed/);
});
test('five peer baselines converge simultaneous scout reports, durable receipts, rejection, correction and reconnect',()=>{
 let peers=Array.from({length:6},()=>state()),jr=peers[0].deviceId;
 let base=new Array(6).fill(null);
 const transport=(from,previous,force)=>{const packed=M.wirePack(from);return M.wireUnpack(force||!previous?packed:M.rebuildDelta(previous,M.makeDelta(previous,packed)))};
 const sync=(i,force=false,interrupt=false)=>{
  const hj=peers[0],sp=peers[i],old=base[i];
  const remoteJ=transport(hj,old?.junction,force),remoteS=transport(sp,old?.scout,force);
  const a=M.plan(hj,remoteS,{},sp.deviceId),b=M.plan(sp,remoteJ,{},sp.deviceId);
  A.equal(a.conflicts.length,0);A.equal(b.conflicts.length,0);A.deepEqual(a.state.records,b.state.records);
  peers[i]=b.state; // Scout applied first
  if(interrupt){base[i]=null;return;} // failed before Junction applied: discard baseline
  peers[0]=a.state;base[i]={junction:M.wirePack(a.state),scout:M.wirePack(b.state)};
 };
 const lineup=Object.fromEntries(M.SLOTS.map((slot,i)=>[slot,String(100+i)]));
 peers[0]=write(peers[0],M.activeKey(E),{match:MATCH,junction:jr,formVersion:'generic-v1'});
 peers[0]=write(peers[0],M.lineupKey(E,MATCH),lineup);
 peers[0]=write(peers[0],M.startKey(E,MATCH,jr),true);
 for(let i=0;i<6;i++)peers[0]=write(peers[0],M.assignmentKey(E,peers[i].deviceId),{slot:M.SLOTS[i],scout:'Scout '+i,tablet:'Tablet '+i,role:i?'scout':'junction'});
 for(let i=1;i<6;i++)sync(i);
 for(let i=0;i<6;i++){let o=obs(lineup[M.SLOTS[i]]);o.device=peers[i].deviceId;o.submitted=true;o.answered=o.form.fields.map(f=>f.id);peers[i]=write(peers[i],key(M.SLOTS[i]),o);}
 sync(1,false,true);A.equal(M.receiptCoverage(peers[0],E,MATCH,jr).count,0);
 sync(1,true);for(let i=2;i<6;i++)sync(i);
 A.equal(M.coverage(peers[0],E,MATCH).count,6);
 peers[0]=write(peers[0],M.receiptKey(E,MATCH),{junction:jr,reports:M.coverage(peers[0],E,MATCH).reports});
 for(let i=1;i<6;i++)sync(i);
 for(const p of peers)A.equal(M.receiptCoverage(p,E,MATCH,jr).confirmed,true);
 const slot='R2',r=M.live(peers[0],key(slot));
 peers[0]=M.rejectReport(peers[0],E,MATCH,slot,r.rev,jr,'Check value','2026-12-28T19:00:00Z');
 sync(1);A.equal(M.receiptCoverage(peers[1],E,MATCH,jr).confirmed,false);
 let revised=M.clone(M.live(peers[1],key(slot)).value);revised.answers['auto-action']=7;revised.resubmissionOf=r.rev;
 peers[1]=write(peers[1],key(slot),revised);sync(1);
 A.equal(M.coverage(peers[0],E,MATCH).count,6);
 peers[0]=write(peers[0],M.receiptKey(E,MATCH),{junction:jr,reports:M.coverage(peers[0],E,MATCH).reports});
 for(let i=1;i<6;i++)sync(i);
 for(const p of peers){A.equal(M.receiptCoverage(p,E,MATCH,jr).confirmed,true);A.deepEqual(p.records,peers[0].records);}
 // Same-key divergent edits remain a genuine conflict after exact delta reconstruction.
 let left=write(peers[0],key(slot),{...revised,notes:'Junction edit'}),right=write(peers[1],key(slot),{...revised,notes:'Scout edit'});
 A.equal(M.plan(transport(left,base[1].junction,false),transport(right,base[1].scout,false),{},right.deviceId).conflicts.length,1);
});
test('250 matches of 40-field complete submitted reports, schedules and receipts fit compact wire budget; delta benchmark',()=>{
 const form={name:'Practice',fields:Array.from({length:40},(_,i)=>({id:'field-'+String(i).padStart(2,'0')+'-abcdefghij',phase:'Teleop',label:'Example scouting item '+i,type:'count'}))};
 const s=state();let seq=0;const rows=[];
 for(let m=1;m<=250;m++){
  const match='Q'+m,lineup=Object.fromEntries(M.SLOTS.map((slot,i)=>[slot,String(1000+i)])),reports={};
  rows.push({key:M.lineupKey(E,match),rev:'record-'+(++seq),ancestors:[],deleted:false,value:lineup});
  for(let i=0;i<6;i++){const slot=M.SLOTS[i],rev='record-'+(++seq);reports[slot]=rev;rows.push({key:M.observationKey(E,match,slot),rev,ancestors:[],deleted:false,value:{team:lineup[slot],scout:'Scout '+i,device:'scout-'+i,submitted:true,answered:form.fields.map(f=>f.id),form,formVersion:'test-form',answers:Object.fromEntries(form.fields.map(f=>[f.id,3])),notes:'Practice observation, all six robots logged.',savedAt:'2026-12-27T17:00:00Z'}})}
  rows.push({key:M.receiptKey(E,match),rev:'record-'+(++seq),ancestors:[],deleted:false,value:{junction:s.deviceId,reports}});
 }
 s.records=rows.sort((a,b)=>a.key.localeCompare(b.key,'en')); // resort below using wire's binary key order
 s.records.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
 const old=M.utf8Length(JSON.stringify(M.pack(s))),p=M.wirePack(s),compact=M.utf8Length(JSON.stringify(p));
 A.deepEqual(M.wireUnpack(p),s);A.ok(compact<M.WIRE_BYTES);A.ok(old>M.WIRE_BYTES);
 const r=M.live(s,M.observationKey(E,'Q250','B3')),changed=M.write(s,r.key,{...r.value,notes:'Changed report'},false,'new-report-rev'),q=M.wirePack(changed),d=M.makeDelta(p,q),delta=M.utf8Length(JSON.stringify(d)),idle=M.utf8Length(JSON.stringify(M.makeDelta(p,p)));
 A.deepEqual(M.rebuildDelta(p,d),q);A.ok(delta<3000);A.ok(idle<200);
 console.log('Synthetic 250-match payload bytes: old '+old+', compact full '+compact+', one report delta '+delta+', unchanged '+idle);
});

test('production new event installs REBUILT training default exactly once on Junction; existing generic and explicit form history retained',()=>{
 const T=require('../www/templates.js'),fresh=state();
 A.equal(T.currentEventForm(fresh,E,M).form.name,'2026 REBUILT · Student training (by shift)');
 let installed=T.installNewEventForm(fresh,E,M);
 A.equal(installed.records.length,1);
 const record=M.live(installed,M.formKey(E));
 A.deepEqual(record.value,T.templates.rebuilt2026.form);
 A.equal(T.currentEventForm(installed,E,M).version,record.rev);
 A.equal(T.installNewEventForm(installed,E,M),installed);
 const old=write(state(),key('R1'),obs('6344'));
 A.equal(T.currentEventForm(old,E,M).version,'generic-v1');A.equal(T.installNewEventForm(old,E,M),old);
 const legacy=write(state(),M.formKey(E),T.templates.rebuilt2026Legacy.form);
 A.deepEqual(T.currentEventForm(legacy,E,M).form,T.templates.rebuilt2026Legacy.form);
 A.equal(T.installNewEventForm(legacy,E,M),legacy);
 const archivedCombined=write(state(),M.formKey(E),T.templates.rebuilt2026Combined.form);
 A.equal(T.installNewEventForm(archivedCombined,E,M),archivedCombined);
 A.deepEqual(T.currentEventForm(archivedCombined,E,M).form,T.templates.rebuilt2026Combined.form);
 const tombstone=write(legacy,M.formKey(E),null,true);A.equal(T.installNewEventForm(tombstone,E,M),tombstone);
 const unrelated=write(state(),M.formKey('OTHER EVENT'),M.defaultForm());A.equal(T.installNewEventForm(unrelated,E,M).records.length,2);
 A.deepEqual(M.wireUnpack(M.wirePack(installed)),installed);
});
test('REBUILT fast fuel estimate metadata validated, all seven fuel periods batch-enabled, observed zero/unknown distinct',()=>{
 const {templates}=require('../www/templates.js'),form=templates.rebuilt2026.form;
 A.equal(form.fields.length,18);
 const batches=form.fields.filter(f=>f.quickSteps);A.equal(batches.length,7);
 A.deepEqual(batches.map(f=>f.id),['rb26-auto-fuel','rb26-transition-fuel','rb26-shift1-fuel','rb26-shift2-fuel','rb26-shift3-fuel','rb26-shift4-fuel','rb26-end-fuel']);
 A.deepEqual(batches.map(f=>f.quickSteps),Array.from({length:7},()=>[5,10]));
 A.ok(!form.fields.some(f=>f.id==='rb26-tele-fuel'));
 A.equal(templates.rebuilt2026Combined.form.fields.length,13);
 A.ok(templates.rebuilt2026Combined.form.fields.some(f=>f.id==='rb26-tele-fuel'));
 for(const f of form.fields)A.ok(f.hint&&f.hint.length<=240);
 A.deepEqual(form.fields.find(f=>f.id==='rb26-climb').options,['None','Level 1','Level 2','Level 3']);
 const bad=M.clone(form);bad.fields[0].quickSteps=[0,10];A.throws(()=>M.validateForm(bad),/batch counter/);
 bad.fields[0].quickSteps=[5,5];A.throws(()=>M.validateForm(bad),/batch counter/);
 bad.fields[0].quickSteps=[5,10];bad.fields[0].hint='x'.repeat(241);A.throws(()=>M.validateForm(bad),/hint/);
 let s=state();const answers=Object.fromEntries(form.fields.map(f=>[f.id,null]));answers['rb26-auto-fuel']=0;
 const o={...obs('6344'),form,formVersion:'rebuilt-shifts-training-v1',answers,device:s.deviceId,submitted:true,answered:form.fields.map(f=>f.id)};
 s=write(s,key('R1'),o);const stored=M.wireUnpack(M.wirePack(s));
 A.equal(stored.records[0].value.answers['rb26-auto-fuel'],0);
 A.equal(stored.records[0].value.answers['rb26-shift1-fuel'],null);
 A.deepEqual(stored,s);
});
test('official Belleville practice lineup fixture maps exact six station order without results',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const file=path.join(__dirname,'../docs/examples/JiggaScout-REBUILT-Belleville-Practice-Lineups.csv');
 const rows=M.parseSchedule(fs.readFileSync(file,'utf8'),'Belleville.csv');
 A.deepEqual(rows.map(r=>[r.match,...M.SLOTS.map(s=>r.lineup[s])]),[
  ['Q1','9735','7220','4395','6618','5067','6344'],
  ['Q8','6344','4391','6120','4395','11505','3098'],
  ['Q16','6344','5708','7247','6120','5053','7220']
 ]);
 const imported=M.importSchedule(state(),E,rows);A.equal(imported.state.records.length,3);A.equal(M.observations(imported.state,E).length,0);
});

test('Grid snapshot is owning-Junction-only and is a full, sanitized, deterministic event export',()=>{
 let s=state(),jr=s.deviceId,peer='peer-private-id';
 const form={name:'Training test',fields:[
  {id:'fuel',phase:'Auto',label:'Fuel',type:'count',hint:'Do not export guidance',quickSteps:[5,10]},
  {id:'climb',phase:'Endgame',label:'Climb',type:'boolean'},
  {id:'unknown',phase:'Teleop',label:'Unknown',type:'count'},
  {id:'travel',phase:'General',label:'Travel',type:'choice',options:['Ground','Air']},
  {id:'detail',phase:'General',label:'Details',type:'text'}]};
 const answers={fuel:0,climb:false,unknown:null,travel:'Ground',detail:'Robot stalled briefly'};
 const lineup={R1:'100',R2:'6344',R3:'102',B1:'103',B2:'104',B3:'105'};
 const time='2027-01-01T10:15:21.000Z';
 const shot=()=>M.gridSnapshot(s,E,time);
 A.throws(shot,/owning Junction/);
 s=write(s,M.activeKey(E),{match:'Q1',junction:jr,formVersion:'v1'});
 s=write(s,M.lineupKey(E,'Q1'),lineup);
 A.deepEqual(shot().reports,[]);
 A.throws(()=>M.gridSnapshot({...s,deviceId:peer},E,time),/owning Junction/);
 A.throws(()=>M.gridSnapshot(s,'other',time),/valid event/);
 A.throws(()=>M.gridSnapshot(s,E,'2027-01-01'),/timestamp/);
 s=write(s,M.assignmentKey(E,peer),{slot:'R2',scout:'Reporter private',tablet:'Tablet private',role:'scout'});
 const o={...obs('6344','Reporter private'),form,formVersion:'v1',device:peer,submitted:true,answered:form.fields.map(f=>f.id),answers,notes:'Robot notes'};
 s=write(s,key('R2'),o);
 s=write(s,M.observationKey('OTHER EVENT','Q1','R2'),o);
 A.deepEqual(shot().reports,[]); // submitted but no receipt
 s=write(s,M.receiptKey(E,'Q1'),{junction:jr,reports:M.coverage(s,E,'Q1').reports});
 const first=shot(),rev=M.live(s,key('R2')).rev;
 A.deepEqual(Object.keys(first),['format','version','eventCode','exportedAt','reports']);
 A.deepEqual(first.reports,[{id:'Q1:R2',matchKey:'Q1',station:'R2',teamNumber:6344,
  form:{id:'game-form',name:form.name,revision:'v1',fields:form.fields.map(({id,phase,label,type,options})=>({id,phase,label,type,...(options?{options}:{})}))},
  answers,notes:'Robot notes'}]);
 const raw=JSON.stringify(first);
 A.doesNotMatch(raw,/Reporter private|peer-private-id|Tablet private|savedAt|formVersion|quickSteps|Do not export guidance|OTHER EVENT|ancestors|receipt|test-\d+/);
 A.deepEqual(M.gridSnapshot({...s,records:s.records.slice().reverse()},E,time),first);
 A.deepEqual(shot(),first); // no write or mutation
 s=M.rejectReport(s,E,'Q1','R2',rev,jr,'Private review reason',time);
 A.deepEqual(shot().reports,[]);
 s=write(s,key('R2'),{...o,answers:{...answers,fuel:5},resubmissionOf:rev});
 A.deepEqual(shot().reports,[]); // stale receipt cannot approve correction
 s=write(s,M.receiptKey(E,'Q1'),{junction:jr,reports:M.coverage(s,E,'Q1').reports});
 A.equal(shot().reports[0].answers.fuel,5);A.equal(shot().reports[0].id,first.reports[0].id);
 s=write(s,M.activeKey(E),{match:'Q2',junction:jr,formVersion:'v2'});
 s=write(s,M.lineupKey(E,'Q2'),lineup);
 s=write(s,M.observationKey(E,'Q2','R2'),{...o,formVersion:'v2'});
 s=write(s,M.receiptKey(E,'Q2'),{junction:jr,reports:M.coverage(s,E,'Q2').reports});
 A.deepEqual(shot().reports.map(r=>[r.id,r.form.revision,r.answers.fuel]),[['Q1:R2','v1',5],['Q2:R2','v2',0]]);
 s=write(s,M.assignmentKey(E,peer),null,true);
 A.deepEqual(shot().reports.map(r=>r.id),['Q1:R2']); // prior receipt unaffected by today's roster
});
test('Grid snapshot refuses oversized full export without truncating or altering the state',()=>{
 const form={name:'W'.repeat(100),fields:Array.from({length:40},(_,i)=>({id:'field'+i+'a'.repeat(55),label:'L'.repeat(100),type:'text',phase:'General'}))};
 const answers=Object.fromEntries(form.fields.map(f=>[f.id,'Z'.repeat(500)]));
 const s=state(),jr=s.deviceId,records=[];
 const add=(key,value)=>records.push({key,rev:id(),ancestors:[],deleted:false,value});
 const lineup={R1:'100',R2:'6344',R3:'102',B1:'103',B2:'104',B3:'105'};
 for(let i=1;i<=65;i++){
  const match='Q'+i,reports={};
  add(M.lineupKey(E,match),lineup);
  for(const slot of M.SLOTS){
   add(M.observationKey(E,match,slot),{team:lineup[slot],scout:'Alias',device:'peer-test',form,formVersion:'large',answers,answered:form.fields.map(f=>f.id),submitted:true,notes:'N'.repeat(2000),savedAt:'2027-01-01T00:00:00.000Z'});
   reports[slot]=records.at(-1).rev;
  }
  add(M.receiptKey(E,match),{junction:jr,reports});
 }
 add(M.activeKey(E),{match:'Q66',junction:jr,formVersion:'large'});
 s.records=records;
 const before=M.revision(s);
 A.throws(()=>M.gridSnapshot(s,E,'2027-01-01T00:00:00.000Z'),/8 MiB/);
 A.equal(M.revision(s),before);
});

test('shared competition order sorts results and observational CSV, not canonical journal',()=>{
 const labels=['F1-1','SF2-1','Q10','Q1','SF1-2','Q2','QF1-1','EF1-1'];
 let s=state();for(const m of labels)s=write(s,M.observationKey(E,m,'R1'),obs('6344'));
 const expected=['Q1','Q2','Q10','EF1-1','QF1-1','SF1-2','SF2-1','F1-1'];
 const before=M.revision(s);
 A.deepEqual(M.eventSummary(s,E).matches.map(x=>x.match),expected);
 A.deepEqual([...new Set(M.csv(s).split('\r\n').slice(1).filter(Boolean).map(x=>x.split(',')[1].replaceAll('"','')))],expected);
 A.deepEqual(labels.slice().sort(M.matchOrder),expected);
 A.deepEqual(labels.slice().sort(require('../www/tba.js').matchOrder),expected);
 A.equal(M.revision(s),before);
 A.equal(M.pack(s).records.length,labels.length);
});
