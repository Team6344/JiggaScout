/* SPDX-License-Identifier: GPL-3.0-only */
(function(root){
'use strict';
const FORMAT='team6344-jiggascout-v1', SLOTS=['R1','R2','R3','B1','B2','B3'], PHASES=['Auto','Teleop','Endgame','General'];
const text=(v,n=120)=>typeof v==='string'&&v.length<=n;
const clone=v=>JSON.parse(JSON.stringify(v));
const norm=s=>String(s).trim().toUpperCase();
const validEvent=s=>text(s,40)&&/^[A-Z0-9][A-Z0-9 _-]*$/.test(s)&&s===norm(s);
const matchId=s=>norm(s).replace(/\s+/g,'');
// Shared presentation comparator only. Canonical journal ordering remains by key.
function matchOrder(a,b){
 const rank=s=>s.startsWith('Q')&&!s.startsWith('QF')?0:s.startsWith('EF')?1:s.startsWith('QF')?2:s.startsWith('SF')||/^S\d/.test(s)?3:s.startsWith('F')?4:5;
 return rank(a)-rank(b)||a.localeCompare(b,undefined,{numeric:true});
}
const validMatch=s=>text(s,20)&&/^[A-Z0-9][A-Z0-9-]*$/.test(s)&&s===matchId(s);
const validTeam=s=>typeof s==='string'&&/^[1-9][0-9]{0,4}$/.test(s);
const uid=()=>{const a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')};
const idOk=s=>text(s,64)&&/^[a-zA-Z0-9-]+$/.test(s);
const formKey=e=>JSON.stringify(['form',e]);
const lineupKey=(e,m)=>JSON.stringify(['lineup',e,m]);
const assignmentKey=(e,d)=>JSON.stringify(['assignment',e,d]);
const activeKey=e=>JSON.stringify(['active',e]);
const configurationKey=j=>JSON.stringify(['configuration','JIGGA SETUP',j]);
const resetKey=e=>JSON.stringify(['reset',e]);
const MATCH_KINDS=new Set(['active','lineup','started','receipt','observation','rejection']);
const matchRecord=k=>MATCH_KINDS.has(k[0]);
const startKey=(e,m,d)=>JSON.stringify(['started',e,m,d]);
const receiptKey=(e,m)=>JSON.stringify(['receipt',e,m]);
const rejectionKey=(e,m,s,rev)=>JSON.stringify(['rejection',e,m,s,rev]);
const observationKey=(e,m,s)=>JSON.stringify(['observation',e,m,s]);
const defaultForm=()=>({name:'Generic FRC scouting',fields:[
 {id:'auto-action',phase:'Auto',label:'Successful game actions',type:'count'},
 {id:'teleop-action',phase:'Teleop',label:'Successful game actions',type:'count'},
 {id:'endgame-success',phase:'Endgame',label:'Endgame success',type:'boolean'},
 {id:'defense',phase:'General',label:'Defense effectiveness',type:'choice',options:['Low','Medium','High']},
 {id:'reliability',phase:'General',label:'Robot reliability',type:'choice',options:['Reliable','Intermittent','Stopped']}
]});
function validateForm(f){
 if(!f||!text(f.name,100)||!f.name.trim()||!Array.isArray(f.fields)||f.fields.length>40)throw Error('Invalid form');
 const seen=new Set();
 for(const x of f.fields){
  if(!x||!idOk(x.id)||seen.has(x.id)||!text(x.label,100)||!x.label.trim()||!PHASES.includes(x.phase)||!['count','boolean','choice','text'].includes(x.type))throw Error('Invalid form field');
  seen.add(x.id);
  if(x.hint!==undefined&&!text(x.hint,240))throw Error('Invalid field hint');
  if(x.quickSteps!==undefined&&(x.type!=='count'||!Array.isArray(x.quickSteps)||x.quickSteps.length<1||x.quickSteps.length>2||new Set(x.quickSteps).size!==x.quickSteps.length||x.quickSteps.some(n=>!Number.isInteger(n)||n<2||n>100)))throw Error('Invalid batch counter steps');
  if(x.type==='choice'&&(!Array.isArray(x.options)||x.options.length<2||x.options.length>15||x.options.some(o=>!text(o,60)||!o.trim())||new Set(x.options).size!==x.options.length))throw Error('Invalid choices');
 }
 return f;
}
function validateRecord(r){
 if(!r||!text(r.key,180)||!idOk(r.rev)||!Array.isArray(r.ancestors)||r.ancestors.length>5000||new Set(r.ancestors).size!==r.ancestors.length||r.ancestors.includes(r.rev)||r.ancestors.some(a=>!idOk(a))||typeof r.deleted!=='boolean')throw Error('Invalid revision');
 let k;try{k=JSON.parse(r.key)}catch{throw Error('Invalid key')}
 if(!Array.isArray(k)||!validEvent(k[1])||JSON.stringify(k)!==r.key)throw Error('Invalid event');
 if(r.epoch!==undefined&&(!matchRecord(k)||!idOk(r.epoch)))throw Error('Invalid match reset epoch');
 if(r.resetCleared!==undefined&&(r.resetCleared!==true||!matchRecord(k)||!r.deleted||!idOk(r.epoch)))throw Error('Invalid reset tombstone');
 if(r.releasedBy!==undefined&&(k[0]!=='assignment'||!r.deleted||!idOk(r.releasedBy)))throw Error('Invalid assignment release tombstone');
 if(k[0]==='configuration'&&k.length===3&&k[1]==='JIGGA SETUP'&&idOk(k[2])){
  if(r.deleted||!r.value||Object.keys(r.value).length!==3||r.value.junction!==k[2]||!validEvent(r.value.event)||!validTeam(r.value.team))throw Error('Invalid Junction configuration');
 }else if(k[0]==='reset'&&k.length===2){
  if(r.deleted||!r.value||Object.keys(r.value).length!==2||!idOk(r.value.junction)||!idOk(r.value.epoch))throw Error('Invalid event reset marker');
 }else if(k[0]==='form'&&k.length===2){if(!r.deleted)validateForm(r.value)}
 else if(k[0]==='lineup'&&k.length===3&&validMatch(k[2])){
  if(!r.deleted&&(!r.value||SLOTS.some(s=>r.value[s]!==''&&!validTeam(r.value[s]))))throw Error('Invalid lineup');
  if(!r.deleted){let nums=SLOTS.map(s=>r.value[s]).filter(Boolean);if(new Set(nums).size!==nums.length)throw Error('Duplicate team in lineup')}
 }else if(k[0]==='assignment'&&k.length===3&&idOk(k[2])){
  if(!r.deleted&&(!r.value||!SLOTS.includes(r.value.slot)||!text(r.value.scout,80)||!r.value.scout.trim()||!text(r.value.tablet,120)||!['junction','scout'].includes(r.value.role)||(r.value.role==='junction')!==(r.value.slot==='R1')))throw Error('Invalid device assignment');
 }else if(k[0]==='active'&&k.length===2){
  if(!r.deleted&&(!r.value||!validMatch(r.value.match)||!idOk(r.value.junction)||!idOk(r.value.formVersion)))throw Error('Invalid active match');
 }else if(k[0]==='started'&&k.length===4&&validMatch(k[2])&&idOk(k[3])){
  if(!r.deleted&&r.value!==true)throw Error('Invalid match start');
 }else if(k[0]==='receipt'&&k.length===3&&validMatch(k[2])){
  if(!r.deleted&&(!r.value||!idOk(r.value.junction)||!r.value.reports||Object.keys(r.value.reports).some(slot=>!SLOTS.includes(slot)||!idOk(r.value.reports[slot]))))throw Error('Invalid Junction receipt');
 }else if(k[0]==='rejection'&&k.length===5&&validMatch(k[2])&&SLOTS.includes(k[3])&&idOk(k[4])){
  if(!r.deleted&&(!r.value||!idOk(r.value.junction)||!idOk(r.value.device)||!text(r.value.reason,500)||!r.value.reason.trim()||!text(r.value.rejectedAt,40)))throw Error('Invalid report rejection');
 }else if(k[0]==='observation'&&k.length===4&&validMatch(k[2])&&SLOTS.includes(k[3])){
  if(!r.deleted){
   const o=r.value;
   if(!o||!validTeam(o.team)||!text(o.scout,80)||!o.scout.trim()||!text(o.notes,2000)||!idOk(o.formVersion)||!text(o.savedAt,40)||!o.answers||typeof o.answers!=='object'||Array.isArray(o.answers))throw Error('Invalid observation');
   if(o.submitted!==undefined&&(typeof o.submitted!=='boolean'||!idOk(o.device)||!Array.isArray(o.answered)||new Set(o.answered).size!==o.answered.length||o.answered.some(id=>!o.form?.fields?.some(f=>f.id===id))))throw Error('Invalid report metadata');
   if(o.resubmissionOf!==undefined&&!idOk(o.resubmissionOf))throw Error('Invalid resubmission revision');
   validateForm(o.form);
   if(Object.keys(o.answers).length!==o.form.fields.length)throw Error('Invalid answers');
   for(const f of o.form.fields){
    const a=o.answers[f.id];
    if(a===null)continue;
    if(f.type==='count'&&(!Number.isInteger(a)||a<0||a>9999))throw Error('Invalid counter');
    if(f.type==='boolean'&&typeof a!=='boolean')throw Error('Invalid yes/no');
    if(f.type==='choice'&&!f.options.includes(a))throw Error('Invalid choice');
    if(f.type==='text'&&!text(a,500))throw Error('Invalid text');
   }
  }
 }else throw Error('Unsupported record type');
 if(r.deleted&&r.value!==null)throw Error('Invalid deletion');
 return r;
}
function validate(s){
 if(!s||s.format!==FORMAT||!idOk(s.deviceId)||!Array.isArray(s.records)||s.records.length>15000)throw Error('Not a compatible JiggaScout snapshot');
 let keys=new Set(),epochs=new Map();
 for(const r of s.records){validateRecord(r);if(keys.has(r.key))throw Error('Duplicate record');keys.add(r.key);const k=JSON.parse(r.key);if(k[0]==='reset')epochs.set(k[1],r.value.epoch);}
 for(const r of s.records){const k=JSON.parse(r.key);if(matchRecord(k)&&(r.epoch||null)!==(epochs.get(k[1])||null))throw Error('Match record belongs to a different reset epoch');}
 return s;
}
const canonical=o=>o===null||typeof o!=='object'?JSON.stringify(o):Array.isArray(o)?'['+o.map(canonical).join(',')+']':'{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';
const sorted=rs=>rs.slice().sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
const get=(s,key)=>s.records.find(r=>r.key===key);
const live=(s,key)=>{const r=get(s,key);return r&&!r.deleted?r:null};
const eventEpoch=(s,event)=>live(s,resetKey(event))?.value?.epoch||null;
const isResetTombstone=(s,r)=>!!r?.deleted&&r.resetCleared===true&&r.epoch===eventEpoch(s,JSON.parse(r.key)[1]);
function ownsEvent(s,event,device=s.deviceId){
 if(!validEvent(event)||device!==s.deviceId)return false;
 const a=live(s,activeKey(event))?.value,reset=live(s,resetKey(event))?.value;
 const own=assignments(s,event).some(x=>x.device===device&&x.role==='junction'&&x.slot==='R1');
 return own&&(!a||a.junction===device)&&(!reset||reset.junction===device);
}
function releaseScoutAssignment(s,event,device){
 validate(s);
 if(!ownsEvent(s,event)||device===s.deviceId)throw Error('Only the owning Junction can release another Scout assignment.');
 const r=live(s,assignmentKey(event,device));
 if(!r||r.value.role!=='scout')throw Error('Scout assignment is unavailable.');
 const released=validateRecord({key:r.key,rev:uid(),ancestors:[...r.ancestors,r.rev].sort(),deleted:true,value:null,releasedBy:s.deviceId});
 return validate({...s,records:sorted([...s.records.filter(x=>x.key!==r.key),released])});
}
function resetImpact(s,event){
 validate(s);if(!validEvent(event))throw Error('Set an event first.');
 const rows=s.records.filter(r=>{const k=JSON.parse(r.key);return !r.deleted&&k[1]===event&&matchRecord(k)});
 const count=kind=>rows.filter(r=>JSON.parse(r.key)[0]===kind).length;
 return {lineups:count('lineup'),observations:count('observation'),active:count('active'),receipts:count('receipt'),started:count('started'),rejections:count('rejection')};
}
// A reset is an authoritative event epoch plus causal deletion revisions for
// every known match record. Unknown stale-peer match records are fenced by
// epoch in plan(), instead of permitting old or unseen scores to reappear.
function clearEventMatches(s,event,includeObservations=false){
 validate(s);if(!ownsEvent(s,event))throw Error('Only the owning Junction may clear this event.');
 const impact=resetImpact(s,event);
 if(!includeObservations&&impact.observations>0)throw Error('Saved observations exist. Use the separate Reset matches and observations action after exporting a backup.');
 if(!includeObservations&&!Object.values(impact).some(n=>n>0))return s;
 const markerKey=resetKey(event),old=get(s,markerKey),epoch=uid(),marker=validateRecord({
  key:markerKey,rev:epoch,ancestors:old?[...old.ancestors,old.rev].sort():[],deleted:false,value:{junction:s.deviceId,epoch}
 });
 const records=s.records.filter(r=>r.key!==markerKey).map(r=>{
  const k=JSON.parse(r.key);
  if(k[1]!==event||!matchRecord(k))return r;
  return validateRecord({key:r.key,rev:uid(),ancestors:[...r.ancestors,r.rev].sort(),deleted:true,value:null,epoch,resetCleared:true});
 });
 return validate({...s,records:sorted([...records,marker])});
}
function revision(s){
 const str=canonical(sorted(s.records).map(r=>[r.key,r.rev]));let a=2166136261,b=0x9e3779b9;
 for(let i=0;i<str.length;i++){a=Math.imul(a^str.charCodeAt(i),16777619);b=Math.imul(b^str.charCodeAt(i),2246822519)}
 return s.records.length+'-'+(a>>>0).toString(16)+'-'+(b>>>0).toString(16);
}
const empty=(id=uid())=>({format:FORMAT,deviceId:id,records:[]});
function write(s,key,value,deleted=false,id=uid()){
 validate(s);const old=get(s,key),k=JSON.parse(key);
 if(k[0]==='reset')throw Error('Use the explicit owning Junction reset action.');
 const epoch=matchRecord(k)?eventEpoch(s,k[1]):null;
 if(old&&old.deleted===deleted&&canonical(old.value)===canonical(value))return s;
 const r=validateRecord({key,rev:id,ancestors:old?[...old.ancestors,old.rev].sort():[],deleted,value:clone(value),...(epoch?{epoch}:{})});
 return validate({...s,records:sorted([...s.records.filter(x=>x.key!==key),r])});
}
function summarize(r){
 const k=JSON.parse(r.key);
 if(r.deleted)return k.slice(1).join(' / ')+' · Deleted';
 if(k[0]==='observation')return k.slice(1).join(' / ')+' · Team '+r.value.team+' · '+r.value.scout+'\n'+r.value.form.fields.map(f=>f.label+': '+String(r.value.answers[f.id]??'Not observed')).join('\n')+'\n'+r.value.notes;
 return k.slice(1).join(' / ')+' · '+JSON.stringify(r.value);
}
// The authoritative side is supplied by the authenticated native Junction link,
// never by a client-selected event or a record's self-declared role. Preserve
// observation and receipt history when switching the current event.
function configuration(s,junction){return idOk(junction)?live(s,configurationKey(junction))?.value||null:null;}
function setConfiguration(s,event,team){
 if(!ownsEvent(s,event)||!validTeam(team))throw Error('Only the owning Junction may choose an event and team.');
 return write(s,configurationKey(s.deviceId),{junction:s.deviceId,event,team});
}
function assignScout(s,event,device,slot,tablet){
 if(!ownsEvent(s,event)||device===s.deviceId||!idOk(device)||!SLOTS.slice(1).includes(slot)||!text(tablet,120)||!tablet.trim())throw Error('Invalid Scout station assignment.');
 if(assignments(s,event).some(a=>a.device!==device&&a.slot===slot))throw Error('This station is already assigned. Release it before assigning a replacement.');
 return write(s,assignmentKey(event,device),{slot,scout:tablet.slice(0,80),tablet,role:'scout'});
}
function plan(local,remote,choices={},resolver,authority){
 validate(local);validate(remote);
 if(local.deviceId===remote.deviceId)throw Error('Same device identity; restore without copying identity');
 if(![local.deviceId,remote.deviceId].includes(resolver))throw Error('Invalid resolver');
 const l=new Map(local.records.map(r=>[r.key,r])),r=new Map(remote.records.map(r=>[r.key,r]));
 const merged=[],conflicts=[],resolved=[];
 if(authority!==undefined&&![local.deviceId,remote.deviceId].includes(authority))throw Error('Invalid Junction authority');
 const hub=authority===local.deviceId?l:authority===remote.deviceId?r:null;
 const hubConfig=hub?.get(configurationKey(authority));
 const event=hubConfig?.value?.event;
 // Only the current event's configuration keys are Junction-owned; historic
 // reports and unrelated events continue through the original merge policy.
 function owned(k){return !!hub&&(k[0]==='configuration'&&k[2]===authority||
  !!event&&k[1]===event&&['assignment','form','lineup','active','receipt','rejection','reset'].includes(k[0]));}
 function authoritative(key,k,a,b){if(!owned(k))return undefined;const selected=hub.get(key);
  if(a&&b&&a.rev===b.rev&&canonical(a)!==canonical(b))throw Error('Revision mismatch');
  return selected?clone(selected):null;
 }
 const all=[...new Set([...l.keys(),...r.keys()])].sort(),epochs=new Map(),blocked=new Set();
 function combine(k,a,b){
  if(!a||!b){return a||b?clone(a||b):null}
  if(a.rev===b.rev){if(canonical(a)!==canonical(b))throw Error('Revision mismatch');return clone(a);}
  if(a.ancestors.includes(b.rev))return clone(a);
  if(b.ancestors.includes(a.rev))return clone(b);
  // A deliberate Junction station release dominates concurrent stale
  // assignment edits. A later explicit setup that has received the release
  // is a causal descendant and wins in the ancestry checks above.
  const assignment=JSON.parse(k)[0]==='assignment',
   authoritative=assignment&&a.deleted&&a.releasedBy&&!b.deleted?a:
    assignment&&b.deleted&&b.releasedBy&&!a.deleted?b:null;
  const selected=authoritative||(choices[k]===local.deviceId?a:choices[k]===remote.deviceId?b:null);
  if(!selected){conflicts.push({key:k,local:summarize(a),remote:summarize(b)});return null;}
  const ancestors=[...new Set([...a.ancestors,...b.ancestors,a.rev,b.rev])].sort();
  const ids=[a.rev,b.rev].sort(),h=revision({records:[{key:k,rev:ids.join('-')+'-'+selected.rev}]});
  const mergedRev='merge-'+h;
  resolved.push({key:k,chosen:summarize(selected)});
  return validateRecord({...clone(selected),rev:mergedRev,ancestors});
 }
 // Resolve reset markers first; old epochs never enter ordinary record conflict
 // selection. Concurrent reset markers require explicit review; their data
 // is withheld until one generation is selected.
 for(const key of all){const k=JSON.parse(key);if(k[0]!=='reset')continue;
  const chosen=authoritative(key,k,l.get(key),r.get(key));const record=chosen===undefined?combine(key,l.get(key),r.get(key)):chosen;
  if(record){merged.push(record);epochs.set(k[1],record.value.epoch);}else blocked.add(k[1]);
 }
 for(const key of all){
  const k=JSON.parse(key);if(k[0]==='reset')continue;
  let a=l.get(key),b=r.get(key);
  if(matchRecord(k)){
   if(blocked.has(k[1]))continue;
   const epoch=epochs.get(k[1])||null;
   if(a&&(a.epoch||null)!==epoch)a=null;
   if(b&&(b.epoch||null)!==epoch)b=null;
  }
  if(!a&&!b)continue;
  const chosen=authoritative(key,k,a,b);const record=chosen===undefined?combine(key,a,b):chosen;if(record)merged.push(record);
 }
 const state={format:FORMAT,deviceId:local.deviceId,records:sorted(merged)};
 validate(state);
 const mergedKeys=new Set(merged.map(x=>x.key));
 const count=(m)=>merged.filter(x=>m.get(x.key)?.rev!==x.rev).length+[...m.keys()].filter(k=>!mergedKeys.has(k)).length;
 return {state,conflicts,resolved,localChanges:count(l),remoteChanges:count(r)};
}
// Offline schedule import accepts the standard numbered stations, or TBA's
// ordered team_keys arrays from an already downloaded JSON file. Atomic:
// any invalid/duplicate/conflicting row rejects the entire import.
// Compact local and peer snapshots. Forms are stored once per distinct
// schema and answers use that schema's field order; backup/CSV still expose
// complete observations and original labels. Never omit historical answers.
const PACK_FORMAT="form-dictionary-v1",WIRE_FORMAT="form-dictionary-v2",WIRE_BYTES=1500000;
function pack(s,compact=false){
 validate(s);const forms=[],indexes=new Map();
 const records=s.records.map(r=>{
  if(r.deleted||JSON.parse(r.key)[0]!=="observation")return clone(r);
  const {form,answers,...rest}=r.value,key=canonical(form);
  let i=indexes.get(key);if(i===undefined){i=forms.length;indexes.set(key,i);forms.push(clone(form));}
  const packedRest=clone(rest);
  // Positional answered indices preserve even non-schema answer order and
  // distinguish absent legacy metadata, blank, explicit null, zero and No.
  if(compact&&Array.isArray(packedRest.answered)){
   packedRest.answeredIndices=packedRest.answered.map(id=>form.fields.findIndex(f=>f.id===id));
   delete packedRest.answered;
  }
  return {...r,value:{...packedRest,formRef:i,answerList:form.fields.map(f=>clone(answers[f.id]))}};
 });
 return {format:FORMAT,deviceId:s.deviceId,encoding:compact?WIRE_FORMAT:PACK_FORMAT,forms,records};
}
function unpack(raw){
 if(raw?.encoding===undefined)return validate(raw);
 if(!raw||![PACK_FORMAT,WIRE_FORMAT].includes(raw.encoding)||raw.format!==FORMAT||!idOk(raw.deviceId)||!Array.isArray(raw.forms)||raw.forms.length>15000||!Array.isArray(raw.records)||raw.records.length>15000)throw Error("Invalid compact scouting snapshot");
 const forms=raw.forms.map(validateForm);
 const records=raw.records.map(r=>{
  if(r?.deleted||JSON.parse(r?.key||"null")?.[0]!=="observation")return clone(r);
  const v=r.value,i=v?.formRef,list=v?.answerList;
  if(!Number.isInteger(i)||i<0||i>=forms.length||!Array.isArray(list)||list.length!==forms[i].fields.length||"form" in v||"answers" in v)throw Error("Invalid form reference");
  const {formRef,answerList,...rest}=v;void formRef;void answerList;
  if(raw.encoding===WIRE_FORMAT){
   if("answered" in rest)throw Error("Invalid compact answered metadata");
   if("answeredIndices" in rest){
    const list=rest.answeredIndices;
    if(!Array.isArray(list)||new Set(list).size!==list.length||list.some(n=>!Number.isInteger(n)||n<0||n>=forms[i].fields.length))throw Error("Invalid answered field reference");
    rest.answered=list.map(n=>forms[i].fields[n].id);delete rest.answeredIndices;
   }
  }
  const form=clone(forms[i]),answers=Object.fromEntries(form.fields.map((f,n)=>[f.id,clone(list[n])]));
  return {...r,value:{...clone(rest),form,answers}};
 });
 return validate({format:FORMAT,deviceId:raw.deviceId,records});
}
function utf8Length(text){
 if(typeof TextEncoder!=="undefined")return new TextEncoder().encode(text).length;
 let total=0;for(const c of text){const n=c.codePointAt(0);total+=n<128?1:n<2048?2:n<65536?3:4;}return total;
}
function wirePack(s){const p=pack(s,true);if(utf8Length(JSON.stringify(p))>WIRE_BYTES)throw Error("Sync dataset exceeds the current 1.5 MB wire budget; keep local records and export a backup.");return p;}
function wireUnpack(p){if(p?.encoding!==WIRE_FORMAT||utf8Length(JSON.stringify(p))>WIRE_BYTES)throw Error("Invalid or oversized compact sync dataset");return unpack(p);}
// Delta is a transport representation only, never a proposed merge. The
// receiver reconstructs the exact full captured peer snapshot, validates it,
// and native verifies a SHA-256 digest before running the existing merge.
const DELTA_FORMAT="snapshot-delta-v1";
function makeDelta(base,current){
 wireUnpack(base);wireUnpack(current);
 if(base.deviceId!==current.deviceId)throw Error("Snapshot baseline identity changed");
 const prev=new Map(base.records.map(r=>[r.key,r])),next=new Map(current.records.map(r=>[r.key,r]));
 const d={encoding:DELTA_FORMAT,deviceId:current.deviceId,changed:current.records.filter(r=>!prev.has(r.key)||canonical(prev.get(r.key))!==canonical(r)),removed:base.records.filter(r=>!next.has(r.key)).map(r=>r.key)};
 if(canonical(base.forms)!==canonical(current.forms))d.forms=current.forms;
 const natural=sorted(current.records).map(r=>r.key),actual=current.records.map(r=>r.key);
 // Production writes are sorted; preserve unusual imported order exactly.
 if(canonical(natural)!==canonical(actual))d.order=actual;
 return d;
}
function rebuildDelta(base,d){
 wireUnpack(base);
 if(!d||d.encoding!==DELTA_FORMAT||d.deviceId!==base.deviceId||!Array.isArray(d.changed)||!Array.isArray(d.removed)||d.changed.length>15000||d.removed.length>15000)throw Error("Invalid snapshot delta");
 const records=new Map(base.records.map(r=>[r.key,r])),seen=new Set();
 for(const key of d.removed){if(typeof key!=="string"||seen.has(key)||!records.has(key))throw Error("Invalid removed record");seen.add(key);records.delete(key);}
 for(const r of d.changed){if(!r||typeof r.key!=="string"||seen.has(r.key))throw Error("Invalid changed record");seen.add(r.key);records.set(r.key,r);}
 let rows;
 if(d.order!==undefined){
  if(!Array.isArray(d.order)||d.order.length!==records.size||new Set(d.order).size!==records.size||d.order.some(k=>!records.has(k)))throw Error("Invalid delta record order");
  rows=d.order.map(k=>records.get(k));
 }else rows=sorted([...records.values()]);
 const snapshot={format:base.format,deviceId:base.deviceId,encoding:WIRE_FORMAT,forms:d.forms===undefined?base.forms:d.forms,records:rows};
 wireUnpack(snapshot);
 return snapshot;
}
const MATCH_LIMIT=250;
function csvRows(input){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(c==='"'){if(quoted&&input[i+1]==='"'){field+='"';i++;}else if(quoted||field==='')quoted=!quoted;else throw Error('Unexpected quote in CSV');}
  else if(!quoted&&c===','){row.push(field);field='';}
  else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&input[i+1]==='\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field='';}
  else field+=c;
 }
 if(quoted)throw Error('Unfinished CSV quote');
 row.push(field);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
function parseSchedule(raw,name){
 if(typeof raw!=='string'||raw.length>1000000)throw Error('Schedule file is too large');
 raw=raw.replace(/^\uFEFF/,'');
 let rows;
 if(/\.csv$/i.test(name)){
  const [head,...items]=csvRows(raw);if(!head)throw Error('Empty schedule');
  const header=head.map(v=>v.trim().toLowerCase()),cols=['match','red1','red2','red3','blue1','blue2','blue3'];
  if(cols.some(c=>!header.includes(c))||new Set(header).size!==header.length)throw Error('CSV requires match,red1,red2,red3,blue1,blue2,blue3');
  rows=items.map(item=>({label:item[header.indexOf('match')],stations:{red:cols.slice(1,4).map(c=>item[header.indexOf(c)]??''),blue:cols.slice(4).map(c=>item[header.indexOf(c)]??'')}}));
 }else if(/\.json$/i.test(name)){
  const obj=JSON.parse(raw);rows=Array.isArray(obj)?obj:obj?.matches;
 }else throw Error('Choose a CSV or JSON schedule file');
 if(!Array.isArray(rows)||!rows.length||rows.length>MATCH_LIMIT)throw Error('Schedule must contain 1–250 matches');
 const seen=new Set();
 return rows.map(row=>{
  let label=row?.label??row?.match;
  if(!label&&row?.comp_level&&Number.isInteger(row.match_number)){
   label=row.comp_level==='qm'?'Q'+row.match_number:row.comp_level.toUpperCase()+String(row.set_number||1)+'-'+row.match_number;
  }
  const match=matchId(label??'');if(!validMatch(match))throw Error('Invalid match label');
  if(seen.has(match))throw Error('Duplicate match '+match);seen.add(match);
  const red=row?.stations?.red??row?.alliances?.red?.team_keys,blue=row?.stations?.blue??row?.alliances?.blue?.team_keys;
  if(!Array.isArray(red)||!Array.isArray(blue)||red.length!==3||blue.length!==3)throw Error('Match '+match+' requires three ordered red and three ordered blue stations');
  const lineup=Object.fromEntries(SLOTS.map((slot,i)=>[slot,String([...red,...blue][i]??'').trim().replace(/^frc/i,'')]));
  const teams=Object.values(lineup).filter(Boolean);
  if(teams.some(t=>!validTeam(t))||new Set(teams).size!==teams.length)throw Error('Invalid or duplicate team in '+match);
  return {match,lineup};
 });
}
function importSchedule(s,event,rows){
 validate(s);if(!validEvent(event)||!Array.isArray(rows)||!rows.length||rows.length>MATCH_LIMIT)throw Error('Invalid event or schedule');
 const seen=new Set(),incoming=[];
 const existing=s.records.filter(r=>!r.deleted&&JSON.parse(r.key)[0]==='lineup'&&JSON.parse(r.key)[1]===event);
 for(const row of rows){
  if(!row||!validMatch(row.match)||seen.has(row.match))throw Error('Duplicate or invalid match');
  seen.add(row.match);const key=lineupKey(event,row.match);
  validateRecord({key,rev:'import-check',ancestors:[],deleted:false,value:row.lineup});
  const old=live(s,key);
  if(old){if(canonical(old.value)!==canonical(row.lineup))throw Error('Lineup already exists for '+row.match+'; edit it manually');}
  else incoming.push({key,lineup:row.lineup});
 }
 if(existing.length+incoming.length>MATCH_LIMIT)throw Error('Event lineup limit is 250; archive or start a new event');
 let next=s;for(const row of incoming)next=write(next,row.key,row.lineup);
 return {state:next,added:incoming.length,unchanged:rows.length-incoming.length};
}
function assignments(s,event){
 return s.records.filter(r=>!r.deleted&&JSON.parse(r.key)[0]==='assignment'&&JSON.parse(r.key)[1]===event).map(r=>({device:JSON.parse(r.key)[2],...r.value}));
}
function reportComplete(o){return !!o?.submitted&&o.form.fields.every(f=>o.answered.includes(f.id));}
// Rejections refer to an immutable observation revision. No remote tablet
// modifies the scout's observation itself; a new submitted revision clears it.
function rejectionFor(s,event,match,slot,report,junction){
 if(!report||!junction)return null;
 const r=live(s,rejectionKey(event,match,slot,report.rev));
 return r&&r.value.junction===junction&&r.value.device===report.value.device?r:null;
}
function rejectReport(s,event,match,slot,revision,junction,reason,rejectedAt){
 const a=live(s,activeKey(event))?.value;
 if(s.deviceId!==junction||a?.junction!==junction||a.match!==match||slot==='R1'||!SLOTS.includes(slot))throw Error('Only the active Junction may return a scout report');
 const report=live(s,observationKey(event,match,slot));
 if(!report||report.rev!==revision||!report.value.submitted)throw Error('Report changed; review the latest submission.');
 if(rejectionFor(s,event,match,slot,report,junction))throw Error('This report has already been returned.');
 return write(s,rejectionKey(event,match,slot,revision),{junction,device:report.value.device,reason:String(reason).trim(),rejectedAt});
}
function coverage(s,event,match){
 const lineup=live(s,lineupKey(event,match))?.value||{}, roster=assignments(s,event), reports={}, active=live(s,activeKey(event))?.value;
 const slots=SLOTS.map(slot=>{
  const devices=roster.filter(d=>d.slot===slot),r=live(s,observationKey(event,match,slot));
  const rejection=rejectionFor(s,event,match,slot,r,active?.junction||live(s,receiptKey(event,match))?.value?.junction);
  const complete=!rejection&&devices.length===1&&validTeam(lineup[slot])&&r?.value.team===lineup[slot]&&r.value.device===devices[0].device&&reportComplete(r.value)&&(!active||active.match!==match||r.value.formVersion===active.formVersion);
  if(complete)reports[slot]=r.rev;
  return {slot,team:lineup[slot]||'',devices,record:r,complete:!!complete,rejection};
 });
 const started=s.records.some(r=>{const k=JSON.parse(r.key);return !r.deleted&&k[1]===event&&k[2]===match&&['started','observation'].includes(k[0])});
 return {slots,reports,count:Object.keys(reports).length,started};
}
function receiptCoverage(s,event,match,junction){
 const c=coverage(s,event,match),receipt=live(s,receiptKey(event,match))?.value;
 const reports=receipt?.junction===junction?receipt.reports:{};
 const active=live(s,activeKey(event))?.value;
 const historical=active&&active.match!==match;
 const confirmedSlots=historical?SLOTS.filter(slot=>{
  const r=live(s,observationKey(event,match,slot));
  return r&&r.rev===reports[slot]&&!rejectionFor(s,event,match,slot,r,junction)&&reportComplete(r.value)&&live(s,lineupKey(event,match))?.value[slot]===r.value.team;
 }):Object.keys(c.reports).filter(slot=>reports[slot]===c.reports[slot]);
 const count=confirmedSlots.length;return {...c,confirmedSlots,count,confirmed:count===6};
}
// A green scout border verifies the exact submitted revision from that device.
// A Junction distinguishes its own receipt from complete match receipt.
function tabletStatus(s,event,match,junction,role,slot,device){
 const c=receiptCoverage(s,event,match,junction),receipt=live(s,receiptKey(event,match))?.value;
 const candidate=c.slots.find(x=>x.slot===slot);
 const own=!!(candidate?.complete&&candidate.record?.value.device===device&&receipt?.junction===junction&&receipt.reports[slot]===candidate.record.rev);
 const border=role==='junction'&&device===junction?(c.confirmed?'saved':own?'junction-waiting':c.started?'pending':'neutral'):
  role==='scout'?(own?'saved':c.started?'pending':'neutral'):'neutral';
 return {border,own,count:c.count,confirmed:c.confirmed,started:c.started};
}
function observations(s,event){return s.records.filter(r=>!r.deleted&&JSON.parse(r.key)[0]==='observation'&&(!event||JSON.parse(r.key)[1]===event));}
// Local, game-neutral aggregate: only exact Junction-confirmed reports enter
// metrics. Null is no observation; numeric zero and boolean false are data.
function eventSummary(s,event){
 const active=live(s,activeKey(event))?.value,rs=observations(s,event),lineups=s.records.filter(r=>!r.deleted&&JSON.parse(r.key)[0]==='lineup'&&JSON.parse(r.key)[1]===event);
 const teams=new Map(),matches=new Map(),metricCatalog=new Map(),records=[];
 const teamEntry=team=>{if(!teams.has(team))teams.set(team,{team,scheduled:0,confirmed:0,returned:0,pending:0,metrics:{}});return teams.get(team);};
 const matchEntry=m=>{if(!matches.has(m))matches.set(m,{match:m,confirmed:0,slots:{}});return matches.get(m);};
 for(const r of lineups){const m=JSON.parse(r.key)[2],v=matchEntry(m);for(const slot of SLOTS){const team=r.value[slot];if(validTeam(team)){teamEntry(team).scheduled++;v.slots[slot]={team,status:'missing'};}}}
 // Cache current match's exact receipt validity once. Previously advanced
 // matches use the recorded receipt and original lineup, not today's roster.
 const current=active?receiptCoverage(s,event,active.match,active.junction):null;
 for(const r of rs){
  const [,e,m,slot]=JSON.parse(r.key),o=r.value,t=teamEntry(o.team),v=matchEntry(m);
  const receipt=live(s,receiptKey(e,m))?.value,junction=active?.junction||receipt?.junction;
  const rejected=rejectionFor(s,e,m,slot,r,junction);
  const exact=receipt&&receipt.junction===junction&&receipt.reports[slot]===r.rev&&reportComplete(o)&&!rejected&&live(s,lineupKey(e,m))?.value[slot]===o.team;
  const confirmed=!!(exact&&(!active||active.match!==m||current.confirmedSlots.includes(slot)));
  const status=rejected?'returned':confirmed?'confirmed':o.submitted?'pending':o.submitted===false?'withdrawn':'legacy';
  records.push({record:r,status,reason:rejected?.value.reason||''});
  v.slots[slot]={team:o.team,status};
  if(status==='returned')t.returned++;else if(status!=='confirmed')t.pending++;
  if(!confirmed)continue;
  t.confirmed++;v.confirmed++;
  for(const f of o.form.fields){
   const k=JSON.stringify([o.formVersion,f.id]),value=o.answers[f.id];
   const definition={key:k,form:o.form.name,version:o.formVersion,phase:f.phase,label:f.label,type:f.type};
   metricCatalog.set(k,definition);
   const x=t.metrics[k]||(t.metrics[k]={...definition,observed:0,notObserved:0,sum:0,min:null,max:null,yes:0,no:0,choices:{}});
   if(value===null){x.notObserved++;continue;}
   x.observed++;
   if(f.type==='count'){x.sum+=value;x.min=x.min===null?value:Math.min(x.min,value);x.max=x.max===null?value:Math.max(x.max,value);}
   else if(f.type==='boolean'){if(value)x.yes++;else x.no++;}
   else if(f.type==='choice'){Object.defineProperty(x.choices,value,{value:(Object.prototype.hasOwnProperty.call(x.choices,value)?x.choices[value]:0)+1,writable:true,enumerable:true,configurable:true});}
  }
 }
 return {teams:[...teams.values()].sort((a,b)=>Number(a.team)-Number(b.team)),matches:[...matches.values()].sort((a,b)=>matchOrder(a.match,b.match)),metrics:[...metricCatalog.values()],records,confirmed:records.filter(x=>x.status==='confirmed').length,returned:records.filter(x=>x.status==='returned').length};
}
// Read-only, event-scoped transfer for JiggaGrid Lab, not a backup or peer journal.
// Reuse exact receipt validity rather than interpreting a submitted flag as confirmation.
// Notes and text answers are intentional observations; never include scout/device IDs,
// receipt IDs, raw records, savedAt, rejection reasons or other events.
const GRID_FORMAT='org.team6344.jigga.scouting',GRID_MAX_BYTES=8*1024*1024,GRID_MAX_REPORTS=3000;
function gridSnapshot(s,event,exportedAt){
 validate(s);
 if(!validEvent(event))throw Error('Set a valid event code first.');
 const active=live(s,activeKey(event))?.value;
 if(active?active.junction!==s.deviceId:(!live(s,resetKey(event))||!ownsEvent(s,event)))throw Error('Only the owning Junction can export scouting data. Activate a match or clear this event on this Junction first.');
 if(typeof exportedAt!=='string'||!Number.isFinite(Date.parse(exportedAt))||new Date(exportedAt).toISOString()!==exportedAt)throw Error('Invalid export timestamp');
 const records=eventSummary(s,event).records.filter(x=>x.status==='confirmed');
 if(records.length>GRID_MAX_REPORTS)throw Error('Too many confirmed reports for a scouting snapshot.');
 const reports=records.map(({record:r})=>{
  const [,e,matchKey,station]=JSON.parse(r.key),o=r.value;
  // eventSummary checks current and historical receipt/lineup matches.
  // Export whitelisted fields only, even if restored data has extra properties.
  const fields=o.form.fields.map(f=>({id:f.id,label:f.label,type:f.type,phase:f.phase,...(f.type==='choice'?{options:[...f.options]}:{})}));
  const answers=Object.fromEntries(fields.map(f=>[f.id,o.answers[f.id]]));
  return {id:matchKey+':'+station,matchKey,teamNumber:Number(o.team),station,form:{id:'game-form',name:o.form.name,revision:o.formVersion,fields},answers,notes:o.notes};
 }).sort((a,b)=>a.matchKey<b.matchKey?-1:a.matchKey>b.matchKey?1:SLOTS.indexOf(a.station)-SLOTS.indexOf(b.station));
 const snapshot={format:GRID_FORMAT,version:1,eventCode:event,exportedAt,reports};
 if(utf8Length(JSON.stringify(snapshot))>GRID_MAX_BYTES)throw Error('Scouting snapshot exceeds the 8 MiB transfer limit; all local reports are retained.');
 return snapshot;
}
function csv(s){validate(s);const rows=[['event','match','slot','team','scout','saved_at','form','form_version','phase','field_id','field_label','value','observation_status','notes','report_state','rejection_reason']];
 for(const r of observations(s).sort((a,b)=>{const [,ae,am,as]=JSON.parse(a.key),[,be,bm,bs]=JSON.parse(b.key);return ae.localeCompare(be)||matchOrder(am,bm)||SLOTS.indexOf(as)-SLOTS.indexOf(bs)})){const [,e,m,slot]=JSON.parse(r.key),o=r.value;
 const rejection=rejectionFor(s,e,m,slot,r,live(s,activeKey(e))?.value?.junction||live(s,receiptKey(e,m))?.value?.junction);
 const fields=o.form.fields.length?o.form.fields:[{id:'',phase:'',label:''}];
 for(const f of fields)rows.push([e,m,slot,o.team,o.scout,o.savedAt,o.form.name,o.formVersion,f.phase,f.id,f.label,o.answers[f.id]??'',o.answered?.includes(f.id)?(o.answers[f.id]===null?'not observed':'observed'):(o.answered?'blank':'legacy'),o.notes,rejection?'rejected':o.submitted?'submitted':o.submitted===false?'withdrawn':'legacy',rejection?.value.reason||'']);}
 // Prevent spreadsheet formula execution from free text.
 return rows.map(row=>row.map(v=>{let x=String(v);if(/^[=+\-@\t\r]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}).join(',')).join('\r\n')+'\r\n';
}
const API={FORMAT,SLOTS,PHASES,norm,matchId,matchOrder,validEvent,validMatch,validTeam,uid,formKey,lineupKey,observationKey,assignmentKey,activeKey,configurationKey,configuration,setConfiguration,assignScout,resetKey,eventEpoch,isResetTombstone,ownsEvent,releaseScoutAssignment,resetImpact,clearEventMatches,startKey,receiptKey,rejectionKey,rejectionFor,rejectReport,assignments,reportComplete,coverage,receiptCoverage,tabletStatus,defaultForm,validateForm,validate,write,get,live,revision,empty,plan,pack,unpack,wirePack,wireUnpack,makeDelta,rebuildDelta,utf8Length,WIRE_BYTES,parseSchedule,importSchedule,observations,eventSummary,gridSnapshot,GRID_FORMAT,GRID_MAX_BYTES,GRID_MAX_REPORTS,csv,clone,canonical};
if(typeof module!=='undefined')module.exports=API;else root.ScoutModel=API;
})(globalThis);
