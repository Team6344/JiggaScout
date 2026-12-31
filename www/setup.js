/* SPDX-License-Identifier: GPL-3.0-only */
// Guided setup runs only in the managed Android experience. The browser
// training harness and already configured tablets retain their normal routes.
'use strict';
const setupKey='jiggascout-wizard-v1';
let wizardStarted=false,wizard=null,wizardData=null,wizardRequest=null,wizardError='',wizardSeq=0;
function loadWizard(){try{const v=JSON.parse(localStorage.getItem(setupKey)||'null');return v&&['local','junction','scout'].includes(v.role)?v:null}catch{return null}}
function saveWizard(){if(wizard)localStorage.setItem(setupKey,JSON.stringify(wizard));}
function managedSetup(){return !!nativePort&&nativeStatus.managedSetup===true;}
function managedScout(){return managedSetup()&&nativeStatus.role==='scout';}
function currentConfiguration(){
 return managedScout()?M.configuration(state,nativeStatus.junctionDevice):isJunction()?M.configuration(state,state.deviceId):null;
}
function ownManagedAssignment(){const c=currentConfiguration();return c&&M.assignments(state,c.event).find(x=>x.device===state.deviceId&&x.role==='scout');}
function retainedDraftWarning(){
 if(!managedScout())return '';
 const pending=new Set();
 for(let i=0;i<localStorage.length;i++)try{const k=JSON.parse(localStorage.key(i));if(k[0]==='scout-draft-v4'&&(k[1]!==prefs.event||k[3]!==prefs.slot))pending.add(k[1]+' / '+slotLabel(k[3]));}catch{}
 return pending.size?'<div class="warn"><strong>Unfinished drafts retained</strong><p>Ask the coach to return to '+esc([...pending].join(', '))+' to finish these drafts. No drafts were deleted.</p></div>':'';
}
function localDraftCount(event){
 let count=0;for(let i=0;i<localStorage.length;i++){try{const k=JSON.parse(localStorage.key(i));if(k[0]==='scout-draft-v4'&&k[1]===event)count++;}catch{}}
 return count;
}
function unconfirmedCount(event){
 const rows=M.eventSummary(state,event).records;
 return rows.filter(x=>x.status!=='confirmed'&&x.record?.value?.device===state.deviceId).length;
}
function chooseJunctionEvent(event,team,alias,confirmChange=true){
 if(!isJunction()||!M.validEvent(event)||!M.validTeam(team)||!alias.trim())throw Error('Enter a valid event, team number and lead scout name.');
 const configured=M.configuration(state,state.deviceId),previous=configured?.event||prefs.event;
 const existing=M.assignments(state,event).find(a=>a.role==='junction');
 if(existing&&existing.device!==state.deviceId)throw Error('Another Junction owns this event.');
 if(previous&&previous!==event&&confirmChange&&!confirm('Switch all Scouts to '+event+'? Sync all Scouts and finish pending reports first. Disconnected tablets may have unsent reports. '+localDraftCount(previous)+' local drafts are retained with '+previous+'. Saved history stays with its original event.'))return false;
 let next=M.write(state,M.assignmentKey(event,state.deviceId),{slot:'R1',scout:alias.slice(0,80),tablet:nativeStatus.tablet.slice(0,120),role:'junction'});
 next=ScoutTemplates.installNewEventForm(next,event,M);
 next=M.setConfiguration(next,event,team);
 // Preserve assignments from an earlier visit to this event. Copy existing
 // approved, unique stations only if they are unused in the newly selected event.
 if(previous&&previous!==event)for(const a of M.assignments(state,previous).filter(a=>a.role==='scout'&&Object.prototype.hasOwnProperty.call(nativeStatus.approvedPeers||{},a.device))){
  if(!M.assignments(next,event).some(d=>d.device===a.device||d.slot===a.slot))next=M.assignScout(next,event,a.device,a.slot,a.tablet);
 }
 persist(next);prefs.event=event;prefs.team=team;prefs.scout=alias;prefs.slot='R1';prefs.match=M.live(state,M.activeKey(event))?.value?.match||'Q1';savePrefs();
 draft=formDraft=lineupDraft=assignmentDraft=reviewSelection=null;dirtyParts.clear();dirty=false;filterTeam=filterMetric='';publicPreview=null;publicError='';publicDataPort.cancel();
 queueReceipts();return true;
}
function applyManagedConfig(){
 if(managedSetup()&&isJunction()){
  const c=M.configuration(state,state.deviceId);
  if(!c||!M.ownsEvent(state,c.event)||prefs.event===c.event&&prefs.team===c.team)return false;
  const a=M.assignments(state,c.event).find(x=>x.device===state.deviceId);
  prefs.event=c.event;prefs.team=c.team;prefs.scout=a.scout;prefs.slot='R1';prefs.match=M.live(state,M.activeKey(c.event))?.value?.match||'Q1';
  draft=formDraft=lineupDraft=assignmentDraft=reviewSelection=null;savePrefs();return true;
 }
 if(!managedScout())return false;
 const c=currentConfiguration(),a=ownManagedAssignment();
 // Never trust another Junction's cached configuration when a different
 // bonded connection is chosen. Retain all data; disable entry until assigned.
 if(!c){return false;}
 const oldEvent=prefs.event,oldSlot=prefs.slot;
 if(prefs.event===c.event&&prefs.team===c.team&&prefs.slot===(a?.slot||'R1')&&prefs.scout===(a?.scout||''))return false;
 if(oldEvent&&(oldEvent!==c.event||oldSlot!==(a?.slot||'R1'))){
  const pending=localDraftCount(oldEvent)+unconfirmedCount(oldEvent);
  if(pending)toast='Junction changed configuration. '+pending+' local draft or unconfirmed report(s) remain with '+oldEvent+' / '+slotLabel(oldSlot)+'. Ask the coach to return to that event and station to finish drafts; saved reports still sync.';
 }
 prefs.event=c.event;prefs.team=c.team;prefs.slot=a?.slot||'R1';prefs.scout=a?.scout||'';prefs.match=M.live(state,M.activeKey(c.event))?.value?.match||'Q1';
 draft=formDraft=lineupDraft=assignmentDraft=reviewSelection=null;savePrefs();return true;
}
function clientConfigUsable(){
 const c=currentConfiguration(),a=ownManagedAssignment();
 return !!c&&!!a&&prefs.event===c.event&&prefs.slot===a.slot&&!!M.live(state,M.formKey(c.event))&&scheduledMatches().length>0;
}
function wizardReady(){
 if(managedScout())return clientConfigUsable()&&nativeStatus.connected===true&&nativeStatus.toolbar?.tone==='green';
 if(!isJunction()||!M.ownsEvent(state,prefs.event)||!currentConfiguration()||!M.live(state,M.formKey(prefs.event))||!scheduledMatches().length)return false;
 return wizardRoster().filter(x=>x.ready).length===5;
}
function wizardRoster(){
 return M.SLOTS.slice(1).map(slot=>{
  const d=M.assignments(state,prefs.event).filter(x=>x.slot===slot&&x.role==='scout'),a=d.length===1?d[0]:null;
  const approved=!!a&&Object.prototype.hasOwnProperty.call(nativeStatus.approvedPeers||{},a.device);
  const connected=approved&&nativeStatus.links?.[a.device]===true;
  return {slot,a,approved,connected,ready:connected&&nativeStatus.readyLinks?.[a.device]===true};
 });
}
function setupWizardOpen(explicit=false){
 if(!managedSetup()||!lockIfDirty())return false;
 wizardStarted=true;wizard=loadWizard()||{role:nativeStatus.role,name:nativeStatus.configuredName||'',peer:'',complete:false};
 if(explicit){wizard.complete=false;wizard.dismissed=false;}saveWizard();
 view='wizard';toast='';wizardError='';render();wizardSnapshot();return true;
}
function maybeOpenWizard(){
 if(!managedSetup()||wizardStarted)return false;
 wizardStarted=true;wizard=loadWizard();
 // Existing installed roles with saved setup are not interrupted on upgrade.
 // A Junction emits its active configuration automatically on migration.
 if(!wizard&&nativeStatus.role!=='local'){
  wizard={role:nativeStatus.role,name:nativeStatus.configuredName||'',complete:true};saveWizard();
  if(isJunction()&&M.validEvent(prefs.event)&&M.ownsEvent(state,prefs.event)&&!M.configuration(state,state.deviceId)){
   const team=M.validTeam(prefs.team)?prefs.team:'6344';
   persist(M.setConfiguration(state,prefs.event,team));prefs.team=team;savePrefs();
  }
  return false;
 }
 if((!wizard||!wizard.complete&&!wizard.dismissed)&&view!=='wizard')return setupWizardOpen();
 return false;
}
function wizardSnapshot(){if(nativePort&&view==='wizard')notifyNative(JSON.stringify({settings:'snapshot'}));}
function wizardSend(action,extra={}){
 if(wizardRequest)return;
 const requestId='wizard-'+(++wizardSeq);
 wizardRequest={action,requestId};wizardError='';notifyNative(JSON.stringify({settings:action,requestId,...extra}));render();
 const id=requestId;setTimeout(()=>{if(wizardRequest?.requestId===id){wizardRequest=null;wizardError='Tablet did not confirm the change. Refresh and retry.';if(view==='wizard')render();}},12000);
}
function wizardHandle(r){
 if(r.settings==='snapshot'){wizardData=r.data||null;if(view==='wizard'&&!editing())render();return;}
 if(r.settings==='result'&&wizardRequest&&r.requestId===wizardRequest.requestId){
  const action=wizardRequest.action;wizardRequest=null;wizardError=r.ok?'':r.message||'Unable to save.';
  if(r.ok&&action==='name'){wizard.nameSaved=true;wizard.identityDone=true;}
  if(r.ok&&action==='mode')wizard.modeSaved=true;
  if(action==='junction-start')notifyNative(JSON.stringify({settings:'visible',value:false}));
  if(wizard)saveWizard();if(view==='wizard')render();
  if(r.ok&&action==='name'&&view==='wizard'&&nativeStatus.role==='local'&&wizard.role==='junction'&&wizardData?.permission&&wizardData?.bluetooth){
   if(confirm('Configure this tablet as Central Junction? Only use Bluetooth where event rules permit.'))wizardSend('mode',{mode:'junction',address:'',deferStart:true});
  }
 }
}
const wizardAction=(action,label,cls='')=>'<button class="'+cls+'" data-wizard="'+action+'">'+esc(label)+'</button>';
function wizardHtml(){
 const w=wizard||{role:'local',name:''},d=wizardData||{},role=nativeStatus.role;
 const busy=wizardRequest?'<p role="status">Saving tablet setup…</p>':'';
 const err=wizardError?'<p class="warn">'+esc(wizardError)+'</p>':'';
 const close=wizardAction('later','Finish later');
 const nameReady=!!nativeStatus.configuredName||w.nameSaved===true;
 const first=role==='local'?!w.identityDone:!nameReady;
 let step=first?1:role==='local'?2:isJunction()&&!currentConfiguration()?2:isJunction()&&(!M.live(state,M.formKey(prefs.event))||!scheduledMatches().length||nativeStatus.hubPaused)?2:managedScout()&&!clientConfigUsable()?2:3;
 let body='',primaryFooter='';
 if(step===1){
  body='<h2>1 · Tablet identity</h2><p>Choose this tablet’s job, then give it a name.</p>'+
   (role==='local'?'<label for="wizard-role">Tablet role</label><select id="wizard-role">'+opt('local','Choose tablet role',w.role)+opt('junction','Central Junction',w.role)+opt('scout','Scout',w.role)+'</select>':'<p>'+esc(role==='junction'?'Central Junction':'Scout')+' · Existing role retained</p>')+
   '<label for="wizard-name">Tablet name</label><input id="wizard-name" maxlength="40" value="'+esc(w.name||nativeStatus.configuredName||'')+'" placeholder="JUNCTION-01 or SCOUT-01">';
  primaryFooter=wizardAction('identity-next','Next','primary');
 }else if(step===2&&role==='local'){
  body='<h2>2 · '+(w.role==='junction'?'Event configuration':'Connect to Junction')+'</h2><p>'+(w.role==='junction'?'Allow Bluetooth before configuring your Junction.':'Pair this tablet with your Junction in Android Bluetooth settings, then select it.')+'</p>'+
   (!d.permission?wizardAction('permission','Allow Nearby devices'):'')+wizardAction('android-bluetooth','Android Bluetooth settings')+
   (w.role==='scout'?'<label for="wizard-peer">Paired Junction</label><select id="wizard-peer">'+opt('','Choose paired Junction',w.peer)+((d.peers||[]).filter(p=>p.paired).map(p=>opt(p.address,p.name,w.peer)).join(''))+'</select>':'');
  primaryFooter=wizardAction('mode','Next','primary');
 }else if(step===2&&isJunction()){
  const c=currentConfiguration();
  body='<h2>2 · Event configuration</h2><p class="muted">Choose the event and team once. Configure the game form and schedule before starting the Junction.</p>'+
   (!c?'<label for="wizard-event">Event code</label><input id="wizard-event" maxlength="40" value="'+esc(w.event||prefs.event)+'"><label for="wizard-team">Team number</label><input id="wizard-team" inputmode="numeric" maxlength="5" value="'+esc(w.team||prefs.team||'6344')+'"><label for="wizard-alias">Lead scout name / initials</label><input id="wizard-alias" maxlength="80" value="'+esc(w.alias||prefs.scout||nativeStatus.configuredName||'')+'">'+wizardAction('event','Save event and team','primary'):
   '<p><strong>'+esc(c.event)+'</strong> · Team '+esc(c.team)+'</p>'+wizardAction('configure','Configure game form')+wizardAction('schedule','Import match schedule')+'<ul class="offline-ready-list"><li data-ok="'+!!M.live(state,M.formKey(c.event))+'">Game form saved</li><li data-ok="'+(scheduledMatches().length>0)+'">'+scheduledMatches().length+' match lineups saved</li></ul>'+wizardAction('start','Start Junction','primary'));
 }else if(step===2){
  body='<h2>2 · Connect to Junction</h2><p class="muted">Ask the coach to approve this tablet and assign a scouting station. Event, schedule, form and station arrive automatically.</p>'+wizardAction('refresh','Refresh status')+wizardAction('sync','Sync now')+
   '<p>'+esc(currentConfiguration()?.event||'Waiting for Junction configuration')+'</p>';
 }else if(isJunction()){
  const roster=wizardRoster(),unassigned=Object.entries(nativeStatus.approvedPeers||{}).filter(([id])=>nativeStatus.links?.[id]===true&&!M.assignments(state,prefs.event).some(a=>a.device===id));
  body='<h2>3 · Ready for competition</h2><p><strong>'+roster.filter(a=>a.ready).length+'/5 Scouts ready</strong> · '+esc(prefs.event)+'</p><p class="muted">Pair then approve each tablet in Connections. Assign each approved Scout a different station.</p>'+wizardAction('android-bluetooth','Pair tablets in Android')+wizardAction('connections','Connections')+wizardAction('configure','Review event configuration')+
   ((d.peers||[]).filter(p=>p.paired&&!p.approved).map(p=>'<div class="field"><strong>'+esc(p.name)+'</strong><button class="primary" data-wizard-approval="'+esc(p.address)+'">Approve tablet</button></div>').join(''))+
   ((d.peers||[]).filter(p=>p.approved&&p.station==='Unassigned').map(p=>'<p class="tiny">'+esc(p.name)+' · Approved, waiting for Scout sync / station assignment.</p>').join(''))+
   roster.map(r=>'<div class="listItem"><strong>'+slotLabel(r.slot)+'</strong> · '+esc(r.a?(nativeStatus.approvedPeers?.[r.a.device]||r.a.tablet):'Unassigned')+' · '+(r.ready?'✓ Configuration received':r.connected?'Syncing':r.approved?'Approved / disconnected':'Not approved')+'</div>').join('')+
   unassigned.map(([id,name])=>'<div class="field"><strong>'+esc(name)+'</strong><label for="station-'+esc(id)+'">Assign station</label><select id="station-'+esc(id)+'">'+opt('','Choose station','')+roster.filter(r=>!r.a).map(r=>opt(r.slot,slotLabel(r.slot),'')).join('')+'</select><button data-wizard-assign="'+esc(id)+'" class="primary">Assign</button></div>').join('')+
   wizardAction('refresh','Refresh status')+(wizardReady()?wizardAction('finish','Ready for competition','primary'):'');
 }else{
  const a=ownManagedAssignment(),c=currentConfiguration();
  body='<h2>3 · Ready for competition</h2><p>'+esc(c?.event||'Waiting for event')+' · '+esc(a?slotLabel(a.slot):'Unassigned')+'</p><p>'+esc(wizardReady()?'✓ Configuration received and sync confirmed':'Waiting for confirmed sync')+'</p>'+wizardAction('sync','Sync now')+(wizardReady()?wizardAction('finish','Ready for competition','primary'):'');
 }
 return '<section class="card setup-wizard"><div class="bar"><div><div class="eyebrow">JIGGASUITE</div><h2>Setup wizard</h2></div><span class="pill">Step '+step+' of 3</span></div>'+err+busy+body+'<div class="actions wizard-footer">'+primaryFooter+close+'</div></section>';
}
function wizardBanner(){return wizard&&!wizard.complete&&!wizard.dismissed&&managedSetup()&&view==='setup'?'<div class="card"><div class="bar"><strong>Setup wizard · Event configuration</strong>'+wizardAction('return','Return to setup wizard')+'</div></div>':'';}
document.addEventListener('input',e=>{
 if(!wizard||view!=='wizard')return;const map={'wizard-name':'name','wizard-event':'event','wizard-team':'team','wizard-alias':'alias','wizard-peer':'peer','wizard-role':'role'};
 const k=map[e.target.id];if(k){wizard[k]=e.target.value;saveWizard();}
});
document.addEventListener('change',e=>{if(wizard&&view==='wizard'&&e.target.id==='wizard-peer'){wizard.peer=e.target.value;saveWizard();}else if(wizard&&view==='wizard'&&e.target.id==='wizard-role'){wizard.role=e.target.value;saveWizard();}});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-wizard],[data-wizard-assign],[data-wizard-approval]');if(!b||fatal||!managedSetup())return;
 e.preventDefault();try{
  if(b.dataset.wizardApproval){
   const address=b.dataset.wizardApproval,peer=wizardData?.peers?.find(p=>p.address===address&&p.paired&&!p.approved);
   if(!isJunction()||!peer||wizardRequest)throw Error('Pair the Scout first.');
   if(confirm('Approve '+peer.name+' to synchronize with this Junction?'))wizardSend('approval',{address,approved:true});return;
  }
  if(b.dataset.wizardAssign){
   const id=b.dataset.wizardAssign,slot=document.getElementById('station-'+id)?.value;
   if(!isJunction()||nativeStatus.links?.[id]!==true||!Object.prototype.hasOwnProperty.call(nativeStatus.approvedPeers||{},id))throw Error('Approve and connect the Scout first.');
   if(!slot)throw Error('Choose an unused station.');
   if(!confirm('Assign '+nativeStatus.approvedPeers[id]+' to '+slotLabel(slot)+'? Saved reports remain with their original event and station.'))return;
   persist(M.assignScout(state,prefs.event,id,slot,nativeStatus.approvedPeers[id]));render();return;
  }
  const a=b.dataset.wizard;
  if(a==='open'||a==='return'){setupWizardOpen(a==='open');return;}
  if(!wizard||wizardRequest)return;
  switch(a){
   case 'role-junction':case 'role-scout':wizard.role=a.slice(5);saveWizard();render();break;
   case 'identity-next':{if(nativeStatus.role==='local'&&!['junction','scout'].includes(wizard.role))throw Error('Choose a tablet role.');const name=wizard.name.trim();if(!name||name.length>40||/[\x00-\x1f\x7f]/.test(name))throw Error('Enter a tablet name.');wizardSend('name',{value:name});break}
   case 'permission':case 'android-bluetooth':wizardSend(a);break;
   case 'mode':{
    if(!wizard.nameSaved&&!nativeStatus.configuredName)throw Error('Save the tablet name first.');
    if(!['junction','scout'].includes(wizard.role))throw Error('Choose a role.');
    if(wizard.role==='scout'&&!wizardData?.peers?.some(p=>p.paired&&p.address===wizard.peer))throw Error('Pair then choose the Junction.');
    if(!confirm('Configure this tablet as '+(wizard.role==='junction'?'Central Junction':'Scout')+'? Only use Bluetooth where event rules permit.'))return;
    wizardSend('mode',{mode:wizard.role,address:wizard.role==='scout'?wizard.peer:'',deferStart:wizard.role==='junction'});break;
   }
   case 'event':if(chooseJunctionEvent(M.norm(wizard.event||''),String(wizard.team||'6344').trim(),String(wizard.alias||nativeStatus.configuredName||'').trim()))render();break;
   case 'configure':case 'schedule':setView('setup');document.getElementById(a==='configure'?'templatechoice':'lineupmatch')?.scrollIntoView({block:'start'});break;
   case 'start':if(!scheduledMatches().length||!M.live(state,M.formKey(prefs.event)))throw Error('Save a game form and import a schedule first.');notifyNative(JSON.stringify({settings:'visible',value:true}));wizardSend('junction-start');break;
   case 'connections':window.JiggaScoutInAppSettings.open('settings-connections');break;
   case 'refresh':wizardSnapshot();render();break;
   case 'sync':notifyNative('toolbar:sync');break;
   case 'finish':if(!wizardReady())throw Error('Wait for confirmed setup sync.');wizard.complete=true;wizard.dismissed=false;saveWizard();notifyNative(JSON.stringify({settings:'visible',value:false}));setView('scout');break;
   case 'later':wizard.dismissed=true;saveWizard();notifyNative(JSON.stringify({settings:'visible',value:false}));setView('scout');break;
  }
 }catch(err){wizardError=err.message||String(err);if(view==='wizard')render();}
});
if(typeof setInterval==='function')setInterval(()=>{if(view==='wizard'&&!editing()&&!wizardRequest)wizardSnapshot();},7000);
