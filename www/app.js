/* SPDX-License-Identifier: GPL-3.0-only */
'use strict';
const M=ScoutModel, $=s=>document.querySelector(s), app=$('#app'), stateKey='jiggascout-state-v1', prefsKey='jiggascout-local-v1';
let state,prefs,view='scout',dirty=false,dirtyParts=new Set(),assignmentDraft=null,draft=null,formDraft=null,lineupDraft=null,toast='',filterTeam='',filterMetric='',fatal=false,importing=false,nativePort=null,clockSample=null,nativeStatus={role:'local',tablet:'Tablet',links:{},connected:false},updatingReceipt=false,reviewSelection=null;
function getPrefs(){try{return JSON.parse(localStorage.getItem(prefsKey)||'{}')||{}}catch{return {}}}
function read(){const raw=localStorage.getItem(stateKey);if(!raw){const s=M.empty();localStorage.setItem(stateKey,JSON.stringify(s));return s}return M.unpack(JSON.parse(raw))}
try{state=read();prefs={event:'',match:'Q1',slot:'R1',scout:'',touch:'standard',...getPrefs()}}catch(e){fatal=true;app.textContent='Storage could not be read. Export or recover the original data; no records have been overwritten.'}
function persist(next){M.validate(next);const raw=JSON.stringify(M.pack(next)),changed=localStorage.getItem(stateKey)!==raw;localStorage.setItem(stateKey,raw);if(localStorage.getItem(stateKey)!==raw)throw Error('Storage write not confirmed');state=next;if(changed){notifyNative('records:changed');queueReceipts();queuePublicChange()}}
const notifyNative=value=>{try{nativePort?.postMessage(value)}catch{/* heartbeat will catch up */}};
const touchSizes=['standard','large','extra-large'];
function applyTouch(){if(!touchSizes.includes(prefs.touch))prefs.touch='standard';document.documentElement.setAttribute('data-touch-size',prefs.touch);notifyNative(prefs.touch)}
let nativeToolbarAcknowledged=false;
function refreshNativeToolbar(){
 const toolbar=nativeStatus.toolbar;
 if(!nativePort||!toolbar||typeof toolbar.status!=='string'||typeof toolbar.sync!=='string')return;
 const controls=$('#native-controls'),sync=$('#sync-now');
 if(!controls||!sync)return;
 sync.textContent=toolbar.sync;
 sync.dataset.tone=['neutral','green','blue','orange','red'].includes(toolbar.tone)?toolbar.tone:'neutral';
 sync.title=toolbar.details||toolbar.status;
 // The single visible button shows connection state; full details stay in Settings.
 controls.hidden=false;
 // Acknowledge that all controls are visible before hiding the native fallback.
 if(!nativeToolbarAcknowledged){nativeToolbarAcknowledged=true;notifyNative('toolbar:ready');}
}
window.addEventListener('message',e=>{
 if(e.data==='jiggascout:local-controls'&&e.ports?.length===1){
  nativePort=e.ports[0];nativeToolbarAcknowledged=false;publicAuthorityKey="";publicDataPort.cancel();nativePort.onmessage=onBridgeNativeMessage;applyTouch();refreshNativeToolbar();queuePublicChange();if(typeof maybeOpenWizard==='function'&&!fatal){applyManagedConfig();maybeOpenWizard();}
 }
});
const monotonic=()=>typeof performance!=='undefined'?performance.now():Date.now();
const appNow=()=>new Date(clockSample?clockSample.epoch+Math.max(0,monotonic()-clockSample.received):Date.now());
function updateClock(){
 const sample=clockSample,age=sample?sample.age+Math.max(0,monotonic()-sample.received):0;
 const label=sample?.source==='junction'?'CJ':sample?.source==='scout'?(age>120000?'CJ hold':'CJ'):'Local';
 const n=$('#clock');if(n){n.textContent=appNow().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true})+' · '+label;n.title=label==='CJ'?'Junction time':label==='CJ hold'?'Junction time (last known; reconnect to refresh)':'Local time';n.setAttribute('aria-label',n.title+' · '+n.textContent);}
}
window.JiggaScoutClock=x=>{if(x&&Number.isFinite(x.epoch)&&x.epoch>0&&['local','junction','scout','waiting'].includes(x.source)&&Number.isFinite(x.age)&&x.age>=0){clockSample={...x,received:monotonic()};updateClock()}};
if(window.JiggaScoutNativeClockSample)window.JiggaScoutClock(window.JiggaScoutNativeClockSample);
const templateCatalog=typeof ScoutTemplates!=='undefined'?ScoutTemplates.templates:{generic:{label:'Generic FRC practice',form:null}};
const version=window.JiggaScoutVersion||'2027.1.0',release=version.match(/-(beta|rc|dev)\.(\d+)$/);
const badge=$('#releasebadge');badge.classList.toggle('lab',!!release);badge.textContent=release?'LAB · '+release[1].toUpperCase()+' '+release[2]:'v'+version;badge.title=release?'TEST ONLY · '+version:'Student training · '+version;

const savePrefs=()=>{localStorage.setItem(prefsKey,JSON.stringify(prefs));queuePublicChange();};
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const opt=(v,label,sel)=>'<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(label)+'</option>';
const say=t=>{toast=t;render()};
function safe(fn){return (...args)=>{try{if(fatal)throw Error('Storage unavailable');return {ok:true,value:fn(...args)}}catch(e){return {ok:false,error:e.message||String(e)}}}}
const editing=()=>importing||dirty||/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName||'');
window.JiggaScoutPeerInfo=safe(()=>({revision:M.revision(state),editing:editing()}));
window.JiggaScoutPeerCapture=safe(()=>{if(editing())throw Error('Finish saving or discarding the current edit');return M.wirePack(state)});
window.JiggaScoutPeerDelta=safe(M.makeDelta);
window.JiggaScoutPeerRebuild=safe(M.rebuildDelta);
window.JiggaScoutPeerPlan=safe((local,remote,choices,resolver,authority)=>{const p=M.plan(M.wireUnpack(local),M.wireUnpack(remote),choices,resolver,authority);return {...p,state:M.wirePack(p.state)}});
window.JiggaScoutPeerApplyLive=safe((expected,proposed,background)=>{
 if(editing())throw Error('An edit is in progress; save and retry');
 expected=M.wireUnpack(expected);proposed=M.wireUnpack(proposed);
 if(expected.deviceId!==state.deviceId||M.canonical(expected)!==M.canonical(state))throw Error('Local records changed; retry sync');
 M.validate(proposed);if(proposed.deviceId!==state.deviceId)throw Error('Wrong device identity');
 const changed=M.canonical(state)!==M.canonical(proposed);
 if(changed){
    const beforeMatch=prefs.match,resetEvents=[...new Set([...state.records,...proposed.records].filter(r=>JSON.parse(r.key)[0]==='reset').map(r=>JSON.parse(r.key)[1]))].filter(e=>M.eventEpoch(state,e)!==M.eventEpoch(proposed,e)),resetChanged=resetEvents.includes(prefs.event);const keys=[M.activeKey(prefs.event),M.observationKey(prefs.event,prefs.match,prefs.slot),M.formKey(prefs.event),M.lineupKey(prefs.event,prefs.match)];
    const oldReport=M.live(state,M.observationKey(prefs.event,prefs.match,prefs.slot)),newReport=M.live(proposed,M.observationKey(prefs.event,prefs.match,prefs.slot));
    const oldRejection=M.rejectionFor(state,prefs.event,prefs.match,prefs.slot,oldReport,active()?.junction),newRejection=M.rejectionFor(proposed,prefs.event,prefs.match,prefs.slot,newReport,M.live(proposed,M.activeKey(prefs.event))?.value?.junction);
    const relevant=resetChanged||M.canonical(oldRejection)!==M.canonical(newRejection)||keys.some(k=>M.canonical(M.live(state,k)||null)!==M.canonical(M.live(proposed,k)||null));
    persist(proposed);for(const e of resetEvents)clearEventDrafts(e);if(resetChanged){prefs.match='Q1';savePrefs();draft=null;lineupDraft=null;reviewSelection=null;}followActive();
    if(view==='scout'&&!relevant&&beforeMatch===prefs.match&&M.canonical(M.assignments(expected,prefs.event))===M.canonical(M.assignments(proposed,prefs.event)))refreshStatus(); // unrelated peer saves do not remount a scout's workspace
    else{draft=null;formDraft=null;lineupDraft=null;assignmentDraft=null;render()}
 }
 return {revision:M.revision(proposed),dataChanged:changed};
});
window.JiggaScoutBackup=()=>({format:M.FORMAT,exportedAt:appNow().toISOString(),records:M.clone(state.records)});
window.JiggaScoutRestore=b=>{try{if(editing()||b.format!==M.FORMAT)return false;const restored={format:M.FORMAT,deviceId:state.deviceId,records:b.records};M.validate(restored);const changedEpoch=M.eventEpoch(state,prefs.event)!==M.eventEpoch(restored,prefs.event);persist(restored);if(changedEpoch)clearEventDrafts(prefs.event);draft=null;formDraft=null;lineupDraft=null;assignmentDraft=null;render();return true}catch{return false}};
// Native role reset runs only after Bluetooth stops.
 // Keep the replicated journal, its identity and drafts exactly as saved.
 window.JiggaScoutResetBluetoothRoles=confirmation=>{
  if(confirmation!=='RESET'||importing)return false;
  const next={...prefs,event:'',match:'Q1',slot:'R1',scout:'',team:''},raw=JSON.stringify(next);
  try{localStorage.setItem(prefsKey,raw);if(localStorage.getItem(prefsKey)!==raw)return false;}catch{return false;}
  publicDataPort.cancel();localStorage.removeItem(setupKey);wizard=null;wizardStarted=false;prefs=next;nativeStatus={...nativeStatus,role:'local',links:{},connected:false};
  draft=assignmentDraft=formDraft=lineupDraft=reviewSelection=null;dirtyParts.clear();dirty=false;filterTeam=filterMetric='';view='scout';
  window.JiggaScoutInAppSettings?.close();applyTouch();say('Bluetooth roles reset. Configure the tablet connection mode and assign its station. Saved scouting records remain.');return true;
 };
 window.JiggaScoutCSV=()=>M.csv(state);
window.JiggaScoutFormExport=()=>({format:'jiggascout-form-v1',form:M.clone(currentForm().form)});
window.JiggaScoutNativeLayout=x=>document.body.classList.toggle('keyboard',!!x.keyboard);
const isJunction=()=>nativeStatus.role==='junction';
window.JiggaScoutTabletAssignments=safe(()=>({event:prefs.event,local:state.deviceId,assignments:M.assignments(state,prefs.event).map(({device,role,slot,tablet})=>({device,role,slot,tablet}))}));

// Export is a user-triggered, read-only full snapshot of confirmed observations.
window.JiggaScoutGridExport=safe(()=>{
 if(!isJunction())throw Error('JiggaGrid scouting export is available only on the owning Junction.');
 if(dirty||importing)throw Error('Save or discard the current edit before export.');
 return M.gridSnapshot(state,prefs.event,appNow().toISOString());
});
function exportGridSnapshot(){
 if(nativePort){notifyNative('export:grid-snapshot');return;}
 const result=window.JiggaScoutGridExport();
 if(!result.ok)throw Error(result.error);
 const snapshot=result.value;
 if(!confirm('Export '+snapshot.reports.length+' confirmed reports from '+snapshot.eventCode+'? This includes free-text observations and notes. Do not share student names or personal information. A new snapshot replaces earlier reports in JiggaGrid.'))return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='jiggascout-grid-snapshot.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 say('Scouting snapshot exported. Import it on the JiggaGrid Drive Team Junction.');
}

const active=()=>M.live(state,M.activeKey(prefs.event))?.value;
let publicChangeQueued=false;
const gridOwnsEvent=()=>active()?active().junction===state.deviceId:!!M.eventEpoch(state,prefs.event)&&M.ownsEvent(state,prefs.event);
// Optional public event reference data stays separate from Scout's replicated
// journals, reports, backups and exports. New-event setup is allowed before
// an active match only on the assigned local Junction.
let publicAuthorityKey='',publicKeyConfigured=false,publicBusy=false,publicPreview=null,publicError='',publicEventGeneration=0;
const publicAuthority=()=>{
 const eventCode=ScoutTba.eventKey(prefs?.event)||'';
 const ownAssignment=!fatal&&eventCode&&M.assignments(state,prefs.event).some(d=>d.device===state.deviceId&&d.role==='junction'&&d.slot==='R1');
 return {owns:!!eventCode&&isJunction()&&!!ownAssignment&&(!active()||active().junction===state.deviceId),eventCode};
};
const publicDataPort=new ScoutPublicData.PublicDataPort({send:notifyNative,authority:publicAuthority});
function announcePublicAuthority(){
 const a=publicAuthority(),key=JSON.stringify(a);
 if(key!==publicAuthorityKey){publicEventGeneration++;publicPreview=null;publicError='';publicDataPort.cancel();publicAuthorityKey=key;notifyNative(JSON.stringify({publicData:'authority',...a}));}
}
const displayTime=t=>t?new Date(t).toLocaleString(): 'Never';
const matchTime=m=>displayTime((m.actual??m.predicted??m.time)?(m.actual??m.predicted??m.time)*1000:null);
const epaValue=n=>n==null?'—':Number(n).toFixed(1);
function keyStatus(){const el=$('#tba-key-status');if(el)el.textContent=publicKeyConfigured?'Read key configured on this tablet':'Read key not configured';document.querySelectorAll('[data-action="fetch-tba-schedule"],[data-action="fetch-tba-ranks"],[data-action="fetch-tba-matches"]').forEach(b=>b.disabled=!publicKeyConfigured||publicBusy)}
function publicSetupHtml(){
 if(!isJunction())return '';
 if(!publicAuthority().owns)return '<div class="card"><h2>Public event data (optional)</h2><p class="muted">Save an exact TBA event key (e.g. 2026MIBEL) on the owning Junction to enable direct schedule import. Manual CSV/JSON works offline.</p></div>';
 const cached=ScoutTba.read(prefs.event,localStorage,Date.now()),preview=publicPreview;
 return '<div class="card"><h2>The Blue Alliance schedule (optional)</h2><p class="muted">Public event '+esc(publicAuthority().eventCode)+' only. Connect to the internet and explicitly fetch a published schedule; the Junction still works entirely offline.</p>'+
 (nativePort?'<div class="actions"><button data-native-control="public-data:key">TBA read key settings</button><span id="tba-key-status" class="tiny"></span><button class="primary" data-action="fetch-tba-schedule" '+(!publicKeyConfigured||publicBusy?'disabled':'')+'>Fetch event schedule from TBA</button></div>':'<p class="tiny">Online retrieval requires the Android Junction; manual imports remain available.</p>')+
 (cached?.matchesFetchedAt?'<p class="tiny">Cached schedule: '+esc(displayTime(cached.matchesFetchedAt))+(cached.matchesStale?' · older cache':'')+' · '+cached.matches.length+' published entries</p><button data-action="preview-tba-schedule" '+(publicBusy?'disabled':'')+'>Preview cached TBA schedule</button>':'')+
 (publicBusy?'<p role="status" class="tiny">Retrieving public event data…</p>':'')+(publicError?'<p class="warn">'+esc(publicError)+'</p>':'')+
 (preview&&cached?'<div class="field" id="tba-preview"><h3>TBA schedule preview</h3><p>'+preview.total+' published · '+preview.eligible.length+' new complete matches · '+preview.unchanged.length+' already identical · '+preview.conflicts.length+' existing records protected · '+preview.incomplete+' incomplete/unpublished lineups skipped.</p>'+
 (preview.conflicts.length?'<p class="warn">Will not overwrite: '+esc(preview.conflicts.join(', '))+'</p>':'')+
 '<details><summary>Preview all published lineups</summary>'+cached.matches.map(m=>'<div class="listItem"><strong>'+esc(m.match)+'</strong> · '+esc(matchTime(m))+'<div>Red: '+esc(m.red.teams.map(x=>x??'—').join(', '))+' · Blue: '+esc(m.blue.teams.map(x=>x??'—').join(', '))+(m.complete?'':' · incomplete, skipped')+'</div></div>').join('')+'</details>'+
 '<div class="actions"><button class="primary" data-action="apply-tba-schedule" '+(!preview.eligible.length||publicBusy?'disabled':'')+'>Import '+preview.eligible.length+' new TBA lineups</button><button data-action="cancel-tba-preview">Dismiss preview</button></div><p class="tiny">No match is activated automatically. Existing schedules and observations are never replaced.</p></div>':'')+'</div>';
}
function publicReference(){
 if(!publicAuthority().owns)return null;
 const t=ScoutTba.read(prefs.event,localStorage,Date.now());let s=null;try{s=ScoutStatbotics.read(prefs.event,localStorage,Date.now())}catch{}
 return {t,s,ranks:new Map((t?.rankings||[]).map(r=>[r.teamNumber,r])),epa:new Map((s?.teams||[]).map(r=>[r.teamNumber,r])),o:JiggaAnalytics.read(localStorage,prefs.event,'oprs')};
}
function publicTeamHtml(team,detail=false,reference=publicReference()){
 if(!reference)return '';
 const n=Number(team),{t,s,ranks,epa,o}=reference,rank=ranks.get(n),e=epa.get(n),v=o?.value?.[n],i=detail?JiggaAnalytics.read(localStorage,prefs.event,'rating',n):null;
 if(!detail)return '<div class="tiny">TBA rank '+esc(rank?.rank??'—')+(t?.rankingsStale&&rank?' (stale)':'')+' · OPR '+esc(epaValue(v?.opr))+(o?.stale?' (stale)':'')+'<br>Statbotics EPA '+esc(epaValue(e?.total))+(s?.stale&&e?' (stale)':'')+'</div>';
 return '<div class="public-team-detail"><h3>Public reference · optional</h3><div class="public-source tba-public"><strong>TBA • Official rankings and alliance results</strong><p class="tiny">TBA rank '+esc(rank?.rank??'—')+' · W-L-T '+esc(rank?.record?[rank.record.wins,rank.record.losses,rank.record.ties].join('-'):'—')+' · '+esc(t?.rankingsFetchedAt?(t.rankingsStale?'STALE · ':'')+displayTime(t.rankingsFetchedAt):'No cached rankings')+'</p><p class="tiny">TBA OPR '+esc(epaValue(v?.opr))+' · DPR '+esc(epaValue(v?.dpr))+' · CCWM '+esc(epaValue(v?.ccwm))+' · '+esc(o?(o.stale?'STALE · ':'')+displayTime(o.at):'No cached OPR')+'</p></div><div class="public-source epa-public"><strong>Statbotics • EPA estimate</strong><p class="tiny">Statbotics EPA '+esc(epaValue(e?.total))+' · Auto / Teleop / Endgame '+esc([e?.auto,e?.teleop,e?.endgame].map(epaValue).join(' / '))+' · '+esc(s?.fetchedAt?(s.stale?'STALE · ':'')+displayTime(s.fetchedAt):'No cached EPA')+'</p></div><div class="public-source tba-public"><strong>FRC Analytics • Independent season EPA</strong><p class="tiny">FRC Analytics independent season EPA '+esc(epaValue(i?.value.season))+' · Event-start '+esc(epaValue(i?.value.eventStart))+' · Uncertainty '+esc(epaValue(i?.value.uncertainty))+' · '+esc(i?(i.stale?'STALE · ':'')+displayTime(i.at):'No cached rating')+'</p></div>'+(nativePort?'<button data-action="fetch-frc-analytics" '+(publicBusy?'disabled':'')+'>Refresh FRC Analytics EPA</button>':'')+'</div>';
}
async function fetchExtraAnalytics(kind){
 if(publicBusy||!nativePort||!publicAuthority().owns)throw Error('Select the owning Junction first.');
 const team=Number(filterTeam),event=prefs.event,token=publicEventGeneration,port=nativePort;
 if(kind==='rating'&&(!Number.isInteger(team)||team<1||team>99999))throw Error('Select a team first.');
 if(kind==='oprs'&&!publicKeyConfigured)throw Error('Set your optional TBA read key.');
 const prompt=kind==='oprs'?'Refresh TBA OPR/DPR for '+event+'? Only the public event code and local key (to TBA only) are sent.':'Refresh independent EPA for Team '+team+'? Only team number and year are sent.';
 if(!confirm(prompt))return;publicBusy=true;publicError='';render();
 const current=()=>token===publicEventGeneration&&prefs.event===event&&port===nativePort&&publicAuthority().owns&&(kind!=='rating'||Number(filterTeam)===team);
 try{await JiggaAnalytics.refresh({storage:localStorage,event,kind,team,fetchImpl:(url,options)=>publicDataPort.fetch(url,options),current});}
 catch(e){if(current())publicError=String(e.message).slice(0,240)}finally{publicBusy=false;if(!fatal&&!dirty&&view==='results')render()}
}
function publicResultsHtml(){
 if(!publicAuthority().owns)return '';
 const t=ScoutTba.read(prefs.event,localStorage,Date.now());let s=null;try{s=ScoutStatbotics.read(prefs.event,localStorage,Date.now())}catch{}
 return '<div class="card"><h2>Public event reference (optional)</h2><p class="tiny">Separate from student Scout observations. No scouting records are sent to public services.</p>'+
 (nativePort?'<div class="actions"><button data-native-control="public-data:key">TBA read key settings</button><span id="tba-key-status" class="tiny"></span><button data-action="fetch-tba-ranks" '+(!publicKeyConfigured||publicBusy?'disabled':'')+'>Refresh TBA rankings</button><button data-action="fetch-tba-matches" '+(!publicKeyConfigured||publicBusy?'disabled':'')+'>Refresh TBA match results</button><button data-action="fetch-tba-oprs" '+(!publicKeyConfigured||publicBusy?'disabled':'')+'>Refresh TBA OPR</button><button data-action="fetch-statbotics" '+(publicBusy?'disabled':'')+'>Refresh Statbotics EPA</button></div>':'')+
 (publicBusy?'<p role="status">Retrieving public event data…</p>':'')+(publicError&&publicError!==s?.lastError?'<p class="warn">'+esc(publicError)+'</p>':'')+
 '<h3>TBA official alliance rankings and results</h3><p class="tiny">Published event ranking and win-loss-tie record. Alliance scores are not individual robot scores.</p>'+
 '<p class="tiny">Rankings cached: '+esc(displayTime(t?.rankingsFetchedAt))+(t?.rankingsStale&&t.rankingsFetchedAt?' · older cache':'')+'</p>'+
 (t?.rankings.length?'<details><summary>Team ranking and record ('+t.rankings.length+')</summary><div class="team-summary"><div class="summary-row header"><span>Team</span><span>Official rank</span><span>W-L-T</span></div>'+t.rankings.map(r=>'<div class="summary-row"><strong>'+r.teamNumber+'</strong><span>'+esc(r.rank??'—')+'</span><span>'+esc(r.record?r.record.wins+'-'+r.record.losses+'-'+r.record.ties:'—')+'</span></div>').join('')+'</div></details>':'<p class="muted">No published ranking data cached.</p>')+
 '<p class="tiny">Match results cached: '+esc(displayTime(t?.matchesFetchedAt))+(t?.matchesStale&&t.matchesFetchedAt?' · older cache':'')+'</p>'+
 (t?.matches.length?'<details><summary>Published match schedule and alliance results ('+t.matches.length+')</summary>'+t.matches.map(m=>'<div class="listItem"><strong>'+esc(m.match)+'</strong> · Red '+esc(m.red.score??'—')+' / Blue '+esc(m.blue.score??'—')+'<div class="tiny">Red '+esc(m.red.teams.map(x=>x??'—').join(', '))+' · Blue '+esc(m.blue.teams.map(x=>x??'—').join(', '))+' · '+esc(matchTime(m))+'</div></div>').join('')+'</details>':'<p class="muted">No TBA match data cached.</p>')+
 '<h3>Statbotics estimated scoring contribution (EPA) · Team 6238 mirror</h3><p class="tiny">Model estimates, not official scores or scout observations. Missing is shown as —; zero remains zero.</p><p class="tiny">EPA cached: '+esc(displayTime(s?.fetchedAt))+(s?.stale&&s.fetchedAt?' · older/unavailable cache':'')+'</p>'+
 (s?.lastError?'<p class="warn">'+esc(s.lastError)+'</p>':'')+
 (s?.teams.length?'<details><summary>Team EPA estimates ('+s.teams.length+')</summary><div class="team-summary"><div class="summary-row header"><span>Team</span><span>Total EPA</span><span>Auto / Teleop / Endgame</span></div>'+s.teams.map(r=>'<div class="summary-row"><strong>'+r.teamNumber+'</strong><span>'+esc(epaValue(r.total))+'</span><span>'+esc([r.auto,r.teleop,r.endgame].map(epaValue).join(' / '))+'</span></div>').join('')+'</div></details>':'<p class="muted">No Statbotics data cached.</p>')+'</div>';
}
async function fetchPublic(kind){
 if(publicBusy||!nativePort||!publicAuthority().owns)throw Error('Select the owning Junction with a valid event key first.');
 if(kind==='schedule'&&(view!=='setup'||dirty))throw Error('Save or discard setup edits first.');
 const event=prefs.event,token=publicEventGeneration,port=nativePort,viewAt=view;
 const label=kind==='statbotics'?'Statbotics EPA':kind==='rankings'?'TBA official rankings':kind==='schedule'?'TBA published match schedule':'TBA match scores';
 if(!confirm('Retrieve '+label+' for '+publicAuthority().eventCode+'? Only the public event key'+(kind==='statbotics'?'':' and your local read key (to TBA only)')+' are sent. No Scout reports, aliases or notes are uploaded.'))return;
 publicBusy=true;publicError='';if(kind==='schedule')publicPreview=null;render();
 const stillCurrent=()=>token===publicEventGeneration&&prefs.event===event&&port===nativePort&&publicAuthority().owns;
 const fetchImpl=(url,options)=>publicDataPort.fetch(url,options);
 try{
  if(kind==='statbotics'){
   const r=await ScoutStatbotics.refresh({eventCode:event,storage:localStorage,fetchImpl,now:Date.now,stillCurrent});
   if(stillCurrent()&&r.lastError)publicError=r.lastError;
  }else{
   const cache=await ScoutTba.refresh({eventCode:event,kind:kind==='rankings'?'rankings':'matches',storage:localStorage,fetchImpl,now:Date.now(),stillCurrent});
   if(kind==='schedule'&&stillCurrent()&&view===viewAt&&view==='setup'&&!dirty)publicPreview=ScoutTba.preview(state,event,cache);
  }
 }catch(e){if(stillCurrent())publicError=String(e?.message||'Public data unavailable.').slice(0,240);}
 finally{publicBusy=false;if(!fatal&&!dirty&&(view==='setup'||view==='results'))render();}
}
function previewCachedTba(){
 if(publicBusy||!publicAuthority().owns||view!=='setup'||dirty)throw Error('Save or discard setup edits first.');
 publicPreview=ScoutTba.preview(state,prefs.event,ScoutTba.read(prefs.event,localStorage));publicError='';render();
}
function importTba(){
 if(publicBusy||!publicAuthority().owns||view!=='setup'||dirty||!publicPreview)throw Error('Review the TBA preview after saving setup edits.');
 const cached=ScoutTba.read(prefs.event,localStorage),expected=publicPreview;
 if(!confirm('Import '+expected.eligible.length+' new complete TBA match lineups? Existing schedule and reports are protected.'))return;
 const next=ScoutTba.apply(state,prefs.event,cached,expected);
 if(next!==state)persist(next);
 publicPreview=null;lineupDraft=null;draft=null;say('Imported '+expected.eligible.length+' new TBA lineups. Existing matches and reports unchanged.');
}

function queuePublicChange(){
 if(publicChangeQueued)return;publicChangeQueued=true;
 Promise.resolve().then(()=>{publicChangeQueued=false;if(!nativePort||fatal)return;announcePublicAuthority();});
}
function onBridgeNativeMessage(e){
 let r;try{r=JSON.parse(e.data)}catch{return;}
 if(r?.settings){wizardHandle(r);window.JiggaScoutInAppSettings?.handle(r);return;}
 if(r?.publicData==='status'){publicKeyConfigured=r.keyConfigured===true;keyStatus();return;}
 if(r?.publicData)publicDataPort.handle(r);
 // Legacy inter-Junction bridge messages deliberately have no handlers.
}
const draftKey=()=>JSON.stringify(['scout-draft-v4',prefs.event,prefs.match,prefs.slot,...(M.eventEpoch(state,prefs.event)?[M.eventEpoch(state,prefs.event)]:[])]);
function clearEventDrafts(event){
 const keys=[];for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i);try{const k=JSON.parse(key);if(Array.isArray(k)&&k[0]==='scout-draft-v4'&&k[1]===event)keys.push(key)}catch{}
 }
 for(const key of keys)localStorage.removeItem(key);
}
function eventResetHtml(){
 const event=prefs.event,impact=M.resetImpact(state,event);
 const counts=impact.lineups+' lineups, '+impact.observations+' saved observations, '+impact.receipts+' receipts, '+impact.started+' start records and '+impact.rejections+' returned-report records';
 const disclosure=(mode,token,title,action,label,warning)=>'<details class="event-reset role-reset" data-event-reset="'+mode+'"><summary>'+title+'</summary><p class="reset-warning">'+esc(warning+' Event: '+event+'. Affected: '+counts+'. The active match and local drafts for this event clear. The Junction sends the reset to Scout tablets; other events, form, assignments, settings and approved tablets are retained. Unsynced old reports from disconnected Scouts are rejected after the reset; sync/export them first. Export a backup before clearing.')+'</p><label for="event-reset-'+mode+'">Type '+token+' to confirm</label><input id="event-reset-'+mode+'" type="text" data-event-reset-token="'+token+'" maxlength="5" spellcheck="false" autocomplete="off" autocapitalize="characters"><div class="actions"><button class="danger" data-action="'+action+'" disabled>'+label+'</button><button data-event-reset-cancel type="button">Cancel</button></div></details>';
 return disclosure('matches','CLEAR','Clear matches only…','clear-matches','Clear matches only','This action is blocked if saved scouting observations exist.')+disclosure('observations','RESET','Reset matches and observations…','reset-matches-observations','Reset matches and observations','Permanently clears saved scouting observations for this event.');
}
function clearMatches(includeObservations){
 if(!isJunction()||!M.ownsEvent(state,prefs.event))throw Error('Only the owning Junction may clear matches for this event.');
 if(dirty||importing||publicBusy)throw Error('Save or discard setup edits and finish public-data retrieval first.');
 const event=prefs.event,impact=M.resetImpact(state,event);
 if(!includeObservations&&!Object.values(impact).some(n=>n>0)){say('There are no scheduled matches or match records to clear.');return;}
 if(!includeObservations&&impact.observations>0){say('Saved observations exist. Clear matches is blocked to protect them. Export a backup, then deliberately choose Reset matches and observations if you need a fresh event.');return;}
 const resetPanel=document.querySelector('[data-event-reset="'+(includeObservations?'observations':'matches')+'"]');
 const confirmation=includeObservations?'RESET':'CLEAR';
 if(!resetPanel?.open||resetPanel.querySelector('input')?.value!==confirmation)return;
 resetPanel.querySelector('input').value='';resetPanel.querySelector('button[data-action]').disabled=true;
 const next=M.clearEventMatches(state,event,includeObservations);
 if(next===state){say('No event matches changed.');return;}
 persist(next);clearEventDrafts(event);prefs.match='Q1';savePrefs();draft=null;lineupDraft=null;reviewSelection=null;publicPreview=null;filterTeam='';filterMetric='';
 say('Cleared '+impact.lineups+' match lineups'+(includeObservations?' and '+impact.observations+' observations':'')+' for '+event+'. Sync the Junction with every Scout before entering fresh results; importing the schedule again is safe.');
}

function saveLocalDraft(){localStorage.setItem(draftKey(),JSON.stringify(draft));}
function followActive(){
 const a=active();if(a&&prefs.match!==a.match){prefs.match=a.match;draft=null;lineupDraft=null;reviewSelection=null;savePrefs();}
 if(isJunction()&&prefs.slot!=='R1'){prefs.slot='R1';draft=null;savePrefs();}
}
function registerAssignment(explicit=false){
 if(managedScout()||!M.validEvent(prefs.event)||!prefs.scout||!['junction','scout'].includes(nativeStatus.role))return;
 if(isJunction())prefs.slot='R1';else if(prefs.slot==='R1')return;
 const prior=M.get(state,M.assignmentKey(prefs.event,state.deviceId));
 if(prior?.deleted&&!explicit)return; // Released stations require deliberate Save device assignment.
 let next=M.write(state,M.assignmentKey(prefs.event,state.deviceId),{slot:prefs.slot,scout:prefs.scout,tablet:nativeStatus.tablet.slice(0,120),role:nativeStatus.role});
 if(isJunction())next=ScoutTemplates.installNewEventForm(next,prefs.event,M);
 persist(next);
}
function queueReceipts(){
 if(updatingReceipt||!isJunction()||fatal||!M.validEvent(prefs.event))return;
 updatingReceipt=true;
  try{
   const a=active();if(!a||a.junction!==state.deviceId)return;
   const c=M.coverage(state,prefs.event,a.match),key=M.receiptKey(prefs.event,a.match);
   const next=M.write(state,key,{junction:state.deviceId,reports:c.reports,formVersion:a.formVersion});
   if(next!==state)persist(next);
  }catch(e){toast='Junction receipt not saved: '+e.message;}finally{updatingReceipt=false;}
}
window.JiggaScoutStatus=x=>{
 if(!x||!['junction','scout','local'].includes(x.role))return;
 const roleChanged=nativeStatus.role!==x.role||nativeStatus.tablet!==x.tablet;
 const linksChanged=M.canonical(nativeStatus.links||{})!==M.canonical(x.links||{})||nativeStatus.connected!==x.connected;
 const old=nativeStatus;
 nativeStatus=x;refreshNativeToolbar();if(fatal)return;queuePublicChange();
 const configChanged=applyManagedConfig();
 if(maybeOpenWizard())return;
 if(view==='wizard'&&!editing()&&(configChanged||M.canonical([old.readyLinks,old.approvedPeers,old.links,old.connected,old.junctionDevice,old.toolbar?.tone,old.running,old.hubPaused])!==M.canonical([x.readyLinks,x.approvedPeers,x.links,x.connected,x.junctionDevice,x.toolbar?.tone,x.running,x.hubPaused])||roleChanged)){render();wizardSnapshot();return;}
 if(configChanged){followActive();if(!editing())render();return;}
 if(roleChanged){followActive();registerAssignment();queueReceipts();if(!editing()){draft=null;assignmentDraft=null;render();}else refreshStatus();}
 else if(linksChanged)refreshStatus();
};
function activateMatch(match,force=false){
 if(!isJunction())throw Error('Only the Junction can select the active match.');
 const line=M.live(state,M.lineupKey(prefs.event,match));
 if(!line||!M.SLOTS.every(s=>M.validTeam(line.value[s])))throw Error('Import or enter all six team numbers for '+match+' first.');
 const a=active();
 if(a&&a.junction!==state.deviceId)throw Error('Another Junction owns this event.');
 if(a&&a.match!==match){
  const c=M.receiptCoverage(state,prefs.event,a.match,state.deviceId);
  if(!c.confirmed){
   if(!force)throw Error('Wait for all six reports or use Advance anyway.');
   const receipt=M.live(state,M.receiptKey(prefs.event,a.match))?.value;
   const missing=c.slots.filter(x=>!x.complete||receipt?.junction!==state.deviceId||receipt.reports[x.slot]!==x.record?.rev).map(x=>slotLabel(x.slot)+' (Team '+(x.team||'—')+')');
   if(!confirm('Advance from '+a.match+' to '+match+' with only '+c.count+'/6 confirmed reports? Missing: '+missing.join(', ')+'. Submitted reports and local drafts stay with '+a.match+'.'))return false;
  }
 }
 const prior=M.live(state,M.receiptKey(prefs.event,match))?.value;
 const newForm=ScoutTemplates.installNewEventForm(state,prefs.event,M);if(newForm!==state)persist(newForm);
 if(prior?.formVersion&&prior.formVersion!==currentForm().version)throw Error('This match used another game form version; restore that form before revisiting.');
 persist(M.write(state,M.activeKey(prefs.event),{match,junction:state.deviceId,formVersion:currentForm().version}));
 followActive();queueReceipts();render();
}
function startMatch(){
 if(!active()||active().match!==prefs.match)return;
 const next=M.write(state,M.startKey(prefs.event,prefs.match,state.deviceId),true);
 if(next!==state)persist(next);
}
function matchCoverage(){
 const a=active();return a?M.receiptCoverage(state,prefs.event,a.match,a.junction):null;
}
function stationDashboard(){
 const a=active(),c=matchCoverage();if(!a||!c)return '';
 return '<div class="bar"><h2>Match '+esc(a.match)+' · '+c.count+'/6 received</h2><span class="pill '+(c.confirmed?'ok':'')+'">'+(c.confirmed?'Complete':c.started?'In progress':'Awaiting start')+'</span></div><div class="matchslots">'+c.slots.map(({slot,team,devices,record,complete,rejection})=>{
  const d=devices.length===1?devices[0]:null,connected=d&&(d.device===state.deviceId||nativeStatus.links?.[d.device]===true);
  const confirmed=complete&&M.live(state,M.receiptKey(prefs.event,a.match))?.value?.reports?.[slot]===record.rev;
  return '<div class="slot '+(confirmed?'done':rejection?'returned':'')+'"><strong class="'+(slot[0]==='R'?'red':'blue')+'">'+slotLabel(slot)+'</strong><b class="station-team">'+esc(team||'—')+'</b><br>'+esc(devices.length>1?'DUPLICATE: '+devices.map(x=>x.scout+' ('+x.tablet+')').join(', '):d?d.scout:'Unassigned')+'<div class="tiny">'+esc(d?d.tablet:'')+'</div><div class="tiny">'+(d?(d.device===state.deviceId?'This Junction':connected?'Connected':'Not connected / unknown'):'')+'</div><div class="'+(confirmed?'ok':'')+'">'+(rejection?'↩ Returned':confirmed?'✓ Received':record?'Needs review':'Awaiting report')+'</div>'+(isJunction()&&slot!=='R1'&&record?.value.submitted?'<button class="review-button" data-review-slot="'+slot+'">'+(rejection?'View return':'Review')+'</button>':'')+'</div>';
 }).join('')+'</div>';
}
function reviewHtml(){
 if(!reviewSelection||!isJunction()||reviewSelection.match!==active()?.match||active()?.junction!==state.deviceId)return '';
 const {slot,rev}=reviewSelection,record=M.live(state,M.observationKey(prefs.event,active().match,slot));
 if(!record||record.rev!==rev||!record.value.submitted){reviewSelection=null;return '<div class="warn">Report changed. Select Review again to inspect the latest version.</div>';}
 const o=record.value,rejection=M.rejectionFor(state,prefs.event,active().match,slot,record,state.deviceId);
 return '<div class="card" id="review-panel"><div class="bar"><h2>Review '+slotLabel(slot)+' · Team '+esc(o.team)+'</h2><span class="pill">'+esc(active().match)+' · '+esc(o.scout)+'</span></div>'+
 '<div class="grid">'+o.form.fields.map(f=>'<div class="field"><label>'+esc(f.phase+' · '+f.label)+'</label><strong>'+esc(o.answers[f.id]===null?(o.answered?.includes(f.id)?'Not observed':'Missing'):String(o.answers[f.id]))+'</strong></div>').join('')+'</div><p class="muted">Notes: '+esc(o.notes||'None')+'</p>'+
 (rejection?'<div class="warn returned-warning">Returned: '+esc(rejection.value.reason)+'</div>':'<label for="reject-reason">Reason for return (required)</label><textarea id="reject-reason" maxlength="500" placeholder="What should the scout correct?">'+esc(reviewSelection.reason||'')+'</textarea>')+
 '<div class="actions"><button data-action="close-review">Close review</button>'+(rejection?'':'<button class="danger" data-action="reject-report">Return report to scout</button>')+'</div></div>';
}
function currentForm(){return ScoutTemplates.currentEventForm(state,prefs.event,M)}
function knownEvents(){return [...new Set(state.records.filter(r=>!r.deleted&&JSON.parse(r.key)[0]!=='configuration').map(r=>JSON.parse(r.key)[1]))].sort()}
function setupMessage(){if(managedSetup())return '<div class="card"><h2>Set up your tablet</h2><p>Use the setup wizard to configure a Junction or join as a Scout.</p>'+wizardAction('open','Setup wizard','primary')+'</div>';return '<div class="card"><h2>Set up your event</h2><p class="muted">Enter an event code, select your assigned robot position and enter your scout name. Your Junction can customize the form for each game.</p><div class="actions"><button class="primary" data-action="setup">Event &amp; forms</button></div></div>'}
function createDraft(){
 if(!M.validEvent(prefs.event)||!M.validMatch(prefs.match))return null;
 const r=M.live(state,M.observationKey(prefs.event,prefs.match,prefs.slot));
 try{const saved=JSON.parse(localStorage.getItem(draftKey())||'null');if(saved&&saved.form&&saved.team===M.live(state,M.lineupKey(prefs.event,prefs.match))?.value[prefs.slot]&&(!active()||saved.formVersion===active().formVersion))return saved;}catch{}
 if(r)return {...M.clone(r.value),answered:r.value.answered||r.value.form.fields.filter(f=>r.value.answers[f.id]!==null).map(f=>f.id),submitted:r.value.submitted||false};
 const f=currentForm(),line=M.live(state,M.lineupKey(prefs.event,prefs.match));
 return {team:line?.value[prefs.slot]||'',scout:prefs.scout,form:M.clone(f.form),formVersion:f.version,answers:Object.fromEntries(f.form.fields.map(x=>[x.id,null])),notes:'',savedAt:'',answered:[],submitted:false,device:state.deviceId}
}
function changed(part='scout'){
 if(part==='scout'&&draft&&active()?.match===prefs.match){draft.submitted=false;saveLocalDraft();startMatch();refreshStatus();return;}
 dirtyParts.add(part);dirty=true;refreshStatus()
}
function clean(part){dirtyParts.delete(part);dirty=dirtyParts.size>0}
function lockIfDirty(){if(!dirty)return true;if(!confirm('Discard unsaved changes?'))return false;dirtyParts.clear();dirty=false;draft=null;formDraft=null;lineupDraft=null;assignmentDraft=null;return true}
function scheduledMatches(){return state.records.filter(r=>!r.deleted&&JSON.parse(r.key)[0]==='lineup'&&JSON.parse(r.key)[1]===prefs.event).map(r=>JSON.parse(r.key)[2]) .sort(ScoutTba.matchOrder);}
function slotLabel(s){return (s[0]==='R'?'Red ':'Blue ')+s[1]}
function fieldStatus(f){
 if(draft.answered?.includes(f.id))return 'recorded';
 return draft.validationAttempted?'missing':'untouched';
}
function fieldStatusLabel(f,status){
 return status==='recorded'?(draft.answers[f.id]===null?'✓ Not observed':'✓ Recorded'):status==='missing'?'! Missing · required':'Required';
}
function fieldHtml(f){
 let a=draft.answers[f.id],id=esc(f.id),answered=draft.answered?.includes(f.id),status=fieldStatus(f),out='<div class="field observation-field" id="card-'+id+'" data-field-status="'+status+'" role="group" aria-labelledby="label-'+id+'" aria-describedby="field-'+id+'"><label id="label-'+id+'">'+esc(f.label)+' <span class="field-state" id="field-'+id+'">'+fieldStatusLabel(f,status)+'</span></label>';
 if(f.hint)out+='<p class="tiny field-hint">'+esc(f.hint)+'</p>';
 if(f.type==='count')out+='<div class="counter"><button data-count="'+id+'" data-step="-1" aria-label="Decrease '+esc(f.label)+'">−</button><div class="count" id="count-'+id+'">'+(a===null?'–':a)+'</div><button data-count="'+id+'" data-step="1" aria-label="Increase '+esc(f.label)+'">+</button></div><div class="row"><button data-zero="'+id+'">0</button><button data-unknown="'+id+'">Not observed</button></div>';
 if(f.type==='count'&&Array.isArray(f.quickSteps)&&f.quickSteps.length){
  const steps=f.quickSteps.slice().sort((a,b)=>a-b);
  out+='<div class="row batch-counter" aria-label="Batch estimate controls">'+[...steps.slice().reverse().map(n=>-n),...steps].map(n=>'<button data-count="'+id+'" data-step="'+n+'" aria-label="'+(n<0?'Subtract ':'Add ')+Math.abs(n)+' '+esc(f.label)+'">'+(n>0?'+':'−')+Math.abs(n)+'</button>').join('')+'</div>';
 }
 if(f.type==='boolean')out+='<div class="row">'+[[true,'Yes'],[false,'No'],[null,'Not observed']].map(([v,l])=>'<button data-bool="'+id+'" data-value="'+v+'" class="'+(answered&&a===v?'active':'')+'">'+l+'</button>').join('')+'</div>';
 if(f.type==='choice')out+='<select data-answer="'+id+'">'+opt('','Choose an answer',a??'')+f.options.map(x=>opt(x,x,a)).join('')+'</select>';
 if(f.type==='text')out+='<textarea maxlength="500" data-answer="'+id+'" placeholder="Enter observation">'+esc(a??'')+'</textarea>';
 if(f.type==='choice'||f.type==='text')out+='<button data-unknown="'+id+'">Not observed</button>';
 return out+'</div>'
}
function scoutHtml(){
 if(managedScout()&&!clientConfigUsable())return '<div class="card"><h2>Waiting for Junction</h2><p>Ask the coach to approve and assign this tablet. Event and schedule arrive automatically.</p>'+wizardAction('open','Setup wizard','primary')+'</div>';
 if(!M.validEvent(prefs.event)||!prefs.scout)return setupMessage();
 const role=nativeStatus.role;
 if(role==='local')return '<div class="card"><h2>Configure Bluetooth role</h2><p>Use Sync Settings to make this tablet the Central Junction or a Scout Tablet. Then assign its station in Event &amp; forms.</p></div>';
 if(role==='scout'&&prefs.slot==='R1')return '<div class="card"><h2>Assign a scout station</h2><p>Red 1 is reserved for the Junction. Choose Red 2, Red 3 or a Blue station in Event &amp; forms.</p><button data-action="setup">Event &amp; forms</button></div>';
 if(!active()){
  const matches=scheduledMatches();
  return '<div class="card"><h2>'+ (isJunction()?'Select first scouting match':'Waiting for Junction')+'</h2><p>'+ (isJunction()?'Import a schedule in Event &amp; forms, then activate a match.':'Sync with the Junction to receive the active match and robot assignment. This tablet: '+slotLabel(prefs.slot)+' / '+esc(prefs.scout)+'.')+'</p>'+ (isJunction()&&matches.length?'<select id="activate-match">'+matches.map(m=>opt(m,m,prefs.match)).join('')+'</select><button class="primary" data-action="activate">Activate match</button>':'')+'</div>';
 }
 followActive();if(!draft)draft=createDraft();if(!draft)return setupMessage();
 const a=active(),c=matchCoverage(),line=M.live(state,M.lineupKey(prefs.event,prefs.match)),team=line?.value[prefs.slot]||'';
 const assigned=M.assignments(state,prefs.event).filter(d=>d.slot===prefs.slot);
 const record=M.live(state,M.observationKey(prefs.event,prefs.match,prefs.slot));
 const rejection=M.rejectionFor(state,prefs.event,a.match,prefs.slot,record,a.junction);
 const confirmed=record&&c?.slots.find(x=>x.slot===prefs.slot)?.complete&&M.live(state,M.receiptKey(prefs.event,prefs.match))?.value?.reports?.[prefs.slot]===record.rev;
 const fields=M.PHASES.map(p=>{const fs=draft.form.fields.filter(f=>f.phase===p);return fs.length?'<div class="phase">'+p+'</div><div class="formgrid">'+fs.map(fieldHtml).join('')+'</div>':''}).join('');
 const bad=(managedScout()&&record&&record.value.device!==state.deviceId)||assigned.length!==1||assigned[0].device!==state.deviceId||!M.validTeam(team)||draft.team!==team||draft.formVersion!==a.formVersion;
 return (isJunction()?'<div class="card" id="station-dashboard">'+stationDashboard()+'</div>'+reviewHtml():'')+
 '<div class="card alliance '+(prefs.slot[0]==='R'?'alliance-red':'alliance-blue')+'"><div class="bar"><div><div class="eyebrow">'+esc(prefs.event)+' · '+esc(prefs.scout)+' · '+esc(nativeStatus.tablet)+'</div><h2>'+esc(prefs.match)+' · '+slotLabel(prefs.slot)+' · Team '+esc(team||'Unassigned')+'</h2></div><span class="pill" id="report-status">'+(confirmed?'Junction received':record?'Submitted locally':'New observation')+'</span></div><div id="match-status">'+c.count+'/6 reports received</div></div>'+
 (rejection?'<div class="warn returned-warning" role="status"><strong>Report returned by Junction</strong><p>'+esc(rejection.value.reason)+'</p><p class="tiny">Your existing answers are preserved. Review and correct them, then resubmit.</p></div>':'')+
 (bad?'<div class="warn">Assignment or lineup mismatch. Ask the Junction coach before entering data. Existing reports are protected.</div>':
 (record?.value.submitted&&!rejection&&!localStorage.getItem(draftKey())?'<div class="card"><h2>Report submitted</h2><p>Your report is saved. Wait for the Junction to confirm the match.</p><button data-action="reopen">Correct report</button></div>':'<div class="card"><div class="bar"><h2>'+esc(draft.form.name)+'</h2><span class="pill" id="field-progress"></span></div><p class="muted">Record every field. Green = recorded; red = missing after Submit. Zero, No and Not observed count as recorded. Fuel estimates are scouting observations, not official scores. Notes are optional.</p><div id="validation-summary" class="field-validation" role="status" hidden></div>'+fields+'<label for="notes">Notes / unusual events</label><textarea id="notes" maxlength="2000" placeholder="Strategy, breakdowns, capabilities…">'+esc(draft.notes)+'</textarea><div class="actions"><button class="primary" data-action="save">Submit observation</button><button data-action="discard">Discard local edits</button></div></div>'))+
 (isJunction()?'<div class="card"><div class="actions"><button data-action="start">Start match</button><button class="primary" data-action="next" id="next-match" '+(c.confirmed?'':'disabled')+'>Advance to next match</button></div><p class="tiny">Only the Junction advances the active match. Normally wait for all six reports; use the override if necessary.</p><div class="actions"><button class="danger" data-action="force-next" id="force-next" '+(c.confirmed?'hidden':'')+'>Advance anyway…</button></div><details><summary>Revisit another match</summary><p class="tiny">All tablets follow. Reopen saved drafts and incomplete reports for a missed match.</p><select id="revisit-match">'+scheduledMatches().filter(m=>m!==a.match).map(m=>opt(m,m,'')).join('')+'</select><button data-action="revisit">Activate selected match…</button></details></div>':'');
}
function assignmentRosterHtml(){
 if(!isJunction()||!M.ownsEvent(state,prefs.event))return '';
 const rows=M.assignments(state,prefs.event).filter(d=>d.role==='scout').sort((a,b)=>M.SLOTS.indexOf(a.slot)-M.SLOTS.indexOf(b.slot));
 return '<div class="card" id="assigned-scouts"><h2>Current event Scout assignments</h2>'+(managedSetup()?'<p><strong>'+wizardRoster().filter(r=>r.ready).length+'/5 Scouts ready</strong></p>'+wizardAction('open','Setup wizard / approve & assign tablets'):'')+'<p class="muted">Bluetooth approval and assignment are separate. Remove approval in Settings → Connections → Approved Scout Tablets before releasing a tablet’s station. Historical observations remain saved.</p>'+
 (rows.length?rows.map(d=>'<div class="listItem"><div class="bar"><div><strong>'+esc(d.tablet)+'</strong> · '+esc(slotLabel(d.slot))+'<div class="tiny">Scout tablet · '+esc(Object.prototype.hasOwnProperty.call(nativeStatus.links||{},d.device)?'Approved link known':'No current approved link known')+'</div></div><button class="danger" data-release-device="'+esc(d.device)+'">Release station…</button></div></div>').join(''):'<p class="muted">No other Scout tablets have assigned stations for this event.</p>')+'</div>';
}
function releaseScoutStation(device){
 if(!isJunction()||!M.ownsEvent(state,prefs.event)||dirty||importing)throw Error('Only the owning Junction can release a Scout assignment after saving setup edits.');
 if(Object.prototype.hasOwnProperty.call(nativeStatus.links||{},device))throw Error('Remove this tablet’s Bluetooth approval in Settings → Connections first.');
 const r=M.live(state,M.assignmentKey(prefs.event,device));
 if(!r||r.value.role!=='scout')throw Error('Scout assignment is unavailable.');
 if(!confirm('Release '+r.value.tablet+' from '+slotLabel(r.value.slot)+' for '+prefs.event+'? Saved observations remain. Sync any unsent reports or drafts before changing a station. If this Scout has a report for the active match, its receipt may no longer count until a valid replacement report is confirmed.'))return;
 persist(M.releaseScoutAssignment(state,prefs.event,device));say('Station released. Approve and assign the replacement Scout when ready.');
}
function setupHtml(){
 if(managedScout()){
  const c=currentConfiguration(),a=ownManagedAssignment();
  return '<div class="card"><h2>Junction settings (read-only)</h2><p>The Junction sets the event, schedule, game form and scouting station.</p><p><strong>'+esc(c?.event||'Waiting for Junction')+'</strong> · '+esc(a?slotLabel(a.slot):'Unassigned')+'</p>'+wizardAction('open','Setup wizard')+'</div>';
 }

 const selfAssignment=M.assignments(state,prefs.event).find(d=>d.device===state.deviceId&&d.role===nativeStatus.role);
 if(!assignmentDraft)assignmentDraft={event:prefs.event,scout:prefs.scout,slot:isJunction()?'R1':prefs.slot==='R1'?'R2':prefs.slot};
 let f=currentForm(); if(!formDraft)formDraft=M.clone(f.form);
 if(!lineupDraft)lineupDraft=M.clone(M.live(state,M.lineupKey(prefs.event,prefs.match))?.value||Object.fromEntries(M.SLOTS.map(s=>[s,''])));
 return '<div class="card"><h2>Device assignment</h2><div class="field"><div class="eyebrow">This tablet</div><strong>'+esc(nativeStatus.tablet||'Tablet')+'</strong>'+(nativePort?'<div class="actions"><button data-native-control="toolbar:identity">Tablet identity &amp; name</button></div>':'')+'<div class="tiny">Assigned role: '+esc(isJunction()?'Central Junction':nativeStatus.role==='scout'?'Scout tablet':'Unconfigured')+' · '+esc(selfAssignment?slotLabel(selfAssignment.slot):'Unassigned')+'</div></div><p class="muted">Set each device to a different position. The lead can scout one robot on the Junction itself; assign the other five to Scout Tablets.</p><div class="grid"><div><label for="event">Event code</label><input id="event" value="'+esc(assignmentDraft.event)+'" maxlength="40" list="events" placeholder="2026 REBUILT PRACTICE"><datalist id="events">'+knownEvents().map(e=>'<option value="'+esc(e)+'">').join('')+'</datalist></div>'+(managedSetup()&&isJunction()?'<div><label for="teamnumber">Team number</label><input id="teamnumber" inputmode="numeric" maxlength="5" value="'+esc(prefs.team||'6344')+'"></div>':'')+'<div><label for="scoutname">Scout name</label><input id="scoutname" value="'+esc(assignmentDraft.scout)+'" maxlength="80" placeholder="Name or initials (training: use initials)"></div><div><label for="setupslot">Assigned robot</label><select id="setupslot">'+(isJunction()?['R1']:nativeStatus.role==='scout'?M.SLOTS.slice(1):M.SLOTS).map(s=>opt(s,slotLabel(s),assignmentDraft.slot)).join('')+'</select></div></div><div class="actions"><button class="primary" data-action="saveprefs">Save device assignment</button></div>'+(!nativePort?'<label for="touchsize">Touch control size (this tablet)</label><select id="touchsize">'+touchSizes.map(v=>opt(v,v==='standard'?'Standard (48)':v==='large'?'Large (56)':'Extra large (64)',prefs.touch)).join('')+'</select>':'')+'</div>'+assignmentRosterHtml()+
 (M.validEvent(prefs.event)&&nativeStatus.role!=='scout'?'<div class="card"><h2>Match lineup</h2><p class="muted">Lead can enter teams for a match. Sync distributes the lineup to all scouts. The active match automatically assigns each tablet its team number.</p><label for="lineupmatch">Match</label><input id="lineupmatch" value="'+esc(prefs.match)+'" maxlength="20"><div class="grid">'+M.SLOTS.map(s=>'<div><label>'+slotLabel(s)+'</label><input data-lineup="'+s+'" inputmode="numeric" maxlength="5" value="'+esc(lineupDraft[s])+'"></div>').join('')+'</div><div class="actions"><button class="primary" data-action="savelineup">Save lineup</button><button data-action="importschedule">Import schedule CSV/JSON</button></div><input id="schedulefile" type="file" accept=".csv,.json,text/csv,application/json" class="hidden"><p class="tiny">One import on the Junction; numbered stations, no duplicate matches or overwriting existing lineups.</p>'+ (isJunction()&&M.ownsEvent(state,prefs.event)?eventResetHtml():'')+'</div>'+publicSetupHtml()+'<div class="card"><h2>Configure game form</h2><p class="muted">The lead should edit the form once and sync it to all scouts. Saved observations retain the form version and original labels. New events default to the REBUILT student training form. Saved historical and custom forms are preserved. Estimates are not official scoring calculators.</p><label for="templatechoice">Practice template</label><select id="templatechoice">'+Object.entries(templateCatalog).map(([id,t])=>opt(id,t.label,id==='rebuilt2026'?'rebuilt2026':'')).join('')+'</select><div class="actions"><button data-action="loadtemplate">Load template to edit</button><button data-action="importform">Import form JSON</button></div><input id="formfile" type="file" accept=".json,application/json" class="hidden"><label for="formname">Form name</label><input id="formname" maxlength="100" value="'+esc(formDraft.name)+'">'+formDraft.fields.map((x,i)=>'<div class="field listItem"><div class="grid"><div><label>Label</label><input data-i="'+i+'" data-f="label" maxlength="100" value="'+esc(x.label)+'"></div><div><label>Phase</label><select data-i="'+i+'" data-f="phase">'+M.PHASES.map(p=>opt(p,p,x.phase)).join('')+'</select></div><div><label>Field type</label><select data-i="'+i+'" data-f="type">'+['count','boolean','choice','text'].map(t=>opt(t,t,x.type)).join('')+'</select></div></div>'+(x.type==='choice'?'<label>Options (comma separated)</label><input data-i="'+i+'" data-f="options" value="'+esc((x.options||[]).join(', '))+'">':'')+'<label>Scouting guidance (optional)</label><input data-i="'+i+'" data-f="hint" maxlength="240" value="'+esc(x.hint||'')+'">'+(x.type==='count'?'<label>Batch estimate buttons</label><select data-i="'+i+'" data-f="batch">'+opt('none','Single steps only',x.quickSteps?'batch':'none')+opt('batch','±5 and ±10',x.quickSteps?'batch':'none')+'</select>':'')+'<button class="danger" data-remove="'+i+'">Remove field</button></div>').join('')+'<div class="actions"><button data-action="addfield">Add field</button><button class="primary" data-action="saveform">Save game form</button></div></div>':'');
}
function metricText(x){
 if(!x||!x.observed)return '—';
 if(x.type==='count')return (x.sum/x.observed).toFixed(1)+' avg';
 if(x.type==='boolean')return Math.round(100*x.yes/x.observed)+'% Yes ('+x.yes+'/'+x.observed+')';
 if(x.type==='choice')return Object.entries(x.choices).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(([k,n])=>k+': '+n).join(' · ');
 return x.observed+' recorded';
}
function resultStatus(status){return ({confirmed:'✓ Confirmed',returned:'↩ Returned',pending:'Awaiting receipt',withdrawn:'Withdrawn',legacy:'Legacy',missing:'Missing'})[status]||'Missing'}
function resultsHtml(){
 if(!M.validEvent(prefs.event))return setupMessage();
 const summary=M.eventSummary(state,prefs.event),{teams,matches,metrics,records}=summary,reference=publicReference();
 const selected=teams.find(t=>t.team===filterTeam);
 if(!metrics.some(m=>m.key===filterMetric))filterMetric=metrics[0]?.key||'';
 const chosen=metrics.find(m=>m.key===filterMetric);
 const rowMetric=t=>{const x=t.metrics[filterMetric];return esc(metricText(x))+(x?'<div class="tiny">n='+x.observed+' · '+x.notObserved+' not observed</div>':'')};
 const matchCards=matches.map(m=>'<div class="listItem"><div class="bar"><h3>'+esc(m.match)+'</h3><span class="pill">'+m.confirmed+'/6 confirmed</span></div><div class="matchslots">'+M.SLOTS.map(slot=>{const x=m.slots[slot]||{team:'—',status:'missing'};return '<div class="slot '+(x.status==='confirmed'?'done':x.status==='returned'?'returned':'')+'"><strong class="'+(slot[0]==='R'?'red':'blue')+'">'+slot+'</strong>'+esc(x.team)+'<br>'+resultStatus(x.status)+'</div>'}).join('')+'</div></div>').join('');
 const details=records.filter(x=>!filterTeam||x.record.value.team===filterTeam).map(({record:r,status,reason})=>{const [,e,m,slot]=JSON.parse(r.key),o=r.value;return '<details class="listItem"><summary><strong>Team '+esc(o.team)+'</strong> · '+esc(m)+' · '+slot+' · '+esc(o.scout)+' · '+resultStatus(status)+'</summary><p class="tiny">'+esc(o.form.name)+' · '+esc(o.savedAt)+'</p>'+(reason?'<p class="warn">'+esc(reason)+'</p>':'')+o.form.fields.map(f=>'<div>'+esc(f.phase+' · '+f.label)+': <b>'+esc(o.answers[f.id]??(o.answered&&!o.answered.includes(f.id)?'Blank':'Not observed'))+'</b></div>').join('')+'<p>'+esc(o.notes)+'</p></details>'}).join('');
 return '<div class="card"><div class="bar"><h2>Junction results · '+esc(prefs.event)+'</h2><span class="pill ok">'+summary.confirmed+' confirmed reports</span></div><div class="grid"><div><div class="metric">'+teams.filter(t=>t.confirmed>0).length+'</div><span class="muted">Teams confirmed</span></div><div><div class="metric">'+matches.filter(m=>m.confirmed===6).length+'/'+matches.length+'</div><span class="muted">Complete matches</span></div><div><div class="metric">'+summary.confirmed+'/'+(matches.length*6)+'</div><span class="muted">Reports confirmed</span></div><div><div class="metric">'+summary.returned+'</div><span class="muted">Returned reports</span></div></div><p class="tiny">Only exact Junction-confirmed reports are used for statistics. Not observed is excluded; zero and No are counted. Form versions are never mixed.</p>'+ (isJunction()&&gridOwnsEvent()?'<button class="primary" data-action="export-grid">Export to JiggaGrid</button><p class="tiny">Create a full snapshot of confirmed observations. Includes notes; no reporter identifiers. Copy the JSON file to JiggaGrid and import it on the Drive Team Junction.</p>':'')+'</div>'+
 '<div class="card"><h2>Team summary</h2><label for="filtermetric">Compare across teams</label><select id="filtermetric">'+(metrics.length?metrics.map(m=>opt(m.key,m.phase+' · '+m.label+' ('+m.form+' / '+m.version.slice(0,8)+')',filterMetric)).join(''):opt('','No confirmed data yet',''))+'</select><div class="team-summary"><div class="summary-row header"><span>Team</span><span>Confirmed / scheduled</span><span>'+esc(chosen?chosen.label:'Metric')+'</span></div>'+teams.map(t=>'<button class="summary-row" data-team-summary="'+esc(t.team)+'"><strong>'+esc(t.team)+'</strong><span>'+t.confirmed+'/'+t.scheduled+(t.returned?'<small> · '+t.returned+' returned</small>':'')+'</span><span>'+rowMetric(t)+publicTeamHtml(t.team,false,reference)+'</span></button>').join('')+'</div></div>'+
 '<div class="card"><h2>Team breakdown</h2><label for="filterteam">Filter team</label><select id="filterteam">'+opt('','All teams',filterTeam)+teams.map(t=>opt(t.team,'Team '+t.team,filterTeam)).join('')+'</select>'+
 (selected?'<p class="muted">'+selected.confirmed+' confirmed · '+selected.returned+' returned · '+selected.pending+' other unconfirmed reports</p>'+'<div class="formgrid">'+Object.values(selected.metrics).map(x=>'<div class="field"><div class="eyebrow">'+esc(x.phase)+'</div><h3>'+esc(x.label)+'</h3><div class="metric">'+esc(metricText(x))+'</div><div class="tiny">'+esc(x.form)+' · '+esc(x.version.slice(0,8))+' · n='+x.observed+' · '+x.notObserved+' not observed'+(x.type==='count'&&x.observed?' · range '+x.min+'–'+x.max:'')+'</div></div>').join('')+'</div>'+publicTeamHtml(selected.team,true,reference):'<p class="muted">Select a team to see breakdowns by phase and form version.</p>')+'</div>'+
 publicResultsHtml()+'<div class="card"><h2>Match coverage</h2>'+ (matchCards||'<p class="muted">No match lineups yet.</p>')+'</div><div class="card"><h2>Individual reports</h2>'+(details||'<p class="muted">No reports received yet.</p>')+'</div>';
}
function render(){
 if(fatal)return;
 document.querySelectorAll('nav button').forEach(b=>{b.hidden=managedScout()&&b.dataset.view==='setup';b.classList.toggle('active',b.dataset.view===view);});
 app.innerHTML=wizardBanner()+(view==='scout'?retainedDraftWarning():'')+(toast?'<div class="warn" role="status">'+esc(toast)+'</div>':'')+(view==='wizard'?wizardHtml():view==='scout'?scoutHtml():view==='setup'?setupHtml():resultsHtml());
 refreshStatus();keyStatus();
}
function refreshStatus(){
 const roleBadge=$('#header-role');if(roleBadge){const roles={junction:'Junction',scout:'Scout',local:'Unconfigured'};const own=M.assignments(state,prefs.event).find(x=>x.device===state.deviceId),slot=own?.slot;roleBadge.textContent=(roles[nativeStatus.role]||'Unconfigured')+(slot&&/^[RB][123]$/.test(slot)?' · '+slotLabel(slot):'');roleBadge.title=roleBadge.textContent;}
 const c=matchCoverage(),a=active();
 const tablet=c?M.tabletStatus(state,prefs.event,a.match,a.junction,nativeStatus.role,prefs.slot,state.deviceId):null;
 const sense=tablet?.border||'neutral';
 document.body.setAttribute('data-observation',sense);
 $('#state').textContent=dirty?'Unsaved setup changes · save before sync':c?('Match '+a.match+' · '+c.count+'/6 Junction-confirmed'):'Saved locally · '+state.records.filter(r=>!r.deleted).length+' records';
 const dashboard=$('#station-dashboard');if(dashboard)dashboard.innerHTML=stationDashboard();
 const progress=$('#field-progress');if(progress&&draft)progress.textContent=draft.answered.length+'/'+draft.form.fields.length+' fields recorded';
 if(draft){
  for(const f of draft.form.fields){
   const el=document.getElementById('field-'+f.id),card=document.getElementById('card-'+f.id),status=fieldStatus(f);
   if(el)el.textContent=fieldStatusLabel(f,status);
   if(card)card.dataset.fieldStatus=status;
  }
  const summary=$('#validation-summary');
  if(summary){
   const missing=draft.form.fields.filter(f=>fieldStatus(f)==='missing').length;
   summary.hidden=!draft.validationAttempted;
   summary.dataset.validation=missing?'missing':'ready';
   summary.textContent=missing?missing+' required '+(missing===1?'field is':'fields are')+' missing. Complete the red cards or mark Not observed.':'All required fields recorded. Submit when ready.';
  }
 }
 const status=$('#match-status');if(status&&c)status.textContent=c.count+'/6 reports received by Junction · '+(c.confirmed?'Match complete':tablet?.own?(isJunction()?'Your report received · waiting on scouts':'Your report confirmed'):c.started?'Your report pending':'Awaiting start');
 const report=$('#report-status'),r=a&&M.live(state,M.observationKey(prefs.event,a.match,prefs.slot));
 if(report&&c)report.textContent=M.rejectionFor(state,prefs.event,a.match,prefs.slot,r,a.junction)?'Returned · correction required':tablet?.own?'Junction received':r?.value.submitted?'Submitted locally · awaiting receipt':'New observation';
 const next=$('#next-match');if(next)next.disabled=!c?.confirmed;const force=$('#force-next');if(force)force.hidden=!!c?.confirmed;
 updateClock();
}
function markAnswered(k){if(!draft.answered.includes(k))draft.answered.push(k);}
function refreshCounter(k){const el=document.getElementById('count-'+k);if(el)el.textContent=draft.answers[k]===null?'–':String(draft.answers[k]);refreshStatus()}
async function importSchedule(file){
 if(!file||importing||dirty||managedScout())return;
 const event=prefs.event;importing=true;
 try{
  if(file.size>1000000)throw Error('Schedule file is too large');
  const rows=M.parseSchedule(await file.text(),file.name);
  if(event!==prefs.event||view!=='setup'||dirty)throw Error('Event or edit changed; reopen import');
  const result=M.importSchedule(state,event,rows);
  if(!confirm('Import '+result.added+' new lineups? '+result.unchanged+' identical lineups remain unchanged.'))return;
  persist(result.state);lineupDraft=null;draft=null;say('Imported '+result.added+' match lineups; '+result.unchanged+' unchanged.');
 }catch(e){say(e.message||String(e));}
 finally{importing=false;}
}
function stageForm(form){
 if(managedScout())throw Error('Only Junction configures game forms.');
 M.validateForm(form);
 if(dirtyParts.has('form')&&!confirm('Replace unsaved form edits?'))return false;
 if(dirtyParts.size&&!dirtyParts.has('form'))throw Error('Save or discard other edits before loading a form');
 formDraft=M.clone(form);changed('form');say('Form loaded for editing. Save game form to distribute it.');return true;
}
async function importForm(file){
 if(!file||importing||managedScout())return;const event=prefs.event;importing=true;
 try{
  if(file.size>100000)throw Error('Form file is too large');
  const data=JSON.parse(await file.text());if(data?.format!=='jiggascout-form-v1')throw Error('Not a JiggaScout form JSON');
  if(event!==prefs.event||view!=='setup')throw Error('Event changed; reopen import');
  stageForm(data.form);
 }catch(e){say(e.message||String(e));}
 finally{importing=false;}
}
function setView(v){if(!lockIfDirty())return;view=v;toast='';render()}
window.JiggaScoutOpenSettingsSection=safe(section=>{
 if(section==='settings'||section==='settings-connections'||section==='settings-identity'||section==='more'||section==='settings-event'||section==='about'){window.JiggaScoutInAppSettings?.open(section);return true;}
 if(section==='wizard'){return setupWizardOpen(true);}
 if(section==='results'){setView('results');return true;}
 if(section==='touch'&&nativePort){window.JiggaScoutInAppSettings?.open('settings');return true;}
 if(['setup','touch','identity','lineup','assignments'].includes(section)){
  setView('setup');if(view!=='setup')return false;
  const id=section==='touch'?'touchsize':section==='lineup'?'lineupmatch':section==='assignments'?'assigned-scouts':'event';
  document.getElementById(id)?.scrollIntoView({block:'start'});return true;
 }
 return false;
});

function switchMatch(m,s){if(!lockIfDirty()){render();return}let mm=M.matchId(m);if(!M.validMatch(mm)){say('Enter a valid match label such as Q1 or SF1-2.');return}prefs.match=mm;prefs.slot=s;savePrefs();draft=null;lineupDraft=null;toast='';render()}
function updateField(i,f,v){const x=formDraft.fields[i];if(f==='options')x.options=v.split(',').map(s=>s.trim());else if(f==='batch'){if(v==='batch')x.quickSteps=[5,10];else delete x.quickSteps}else if(f==='hint'){if(v)x.hint=v;else delete x.hint}else x[f]=v;if(f==='type'){x.id=M.uid();if(v==='choice')x.options=['Option 1','Option 2'];else delete x.options;if(v!=='count')delete x.quickSteps}changed('form')}
function clearEventResetToken(details){const input=details?.querySelector('[data-event-reset-token]');if(input){input.value='';details.querySelector('button[data-action]').disabled=true;}}
document.addEventListener('click',e=>{const details=e.target.closest('[data-event-reset] summary')?.parentElement;if(details?.open)clearEventResetToken(details);const cancel=e.target.closest('[data-event-reset-cancel]');if(cancel){const d=cancel.closest('details');clearEventResetToken(d);d.open=false;}},true);
document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-event-reset]')&&!e.target.open)clearEventResetToken(e.target);},true);
document.addEventListener('input',e=>{const el=e.target;if(el.matches('[data-event-reset-token]'))el.closest('details').querySelector('button[data-action]').disabled=el.value!==el.dataset.eventResetToken;});
document.addEventListener('input',e=>{let t=e.target;
 if(t.id==='reject-reason'){if(reviewSelection)reviewSelection.reason=t.value;}else if(t.id==='team'){t.value=t.value.replace(/\D/g,'').slice(0,5);draft.team=t.value;changed()}else if(t.id==='notes'){draft.notes=t.value;changed()}else if(t.dataset.answer){draft.answers[t.dataset.answer]=t.value===''?null:t.value;if(t.value==='')draft.answered=draft.answered.filter(k=>k!==t.dataset.answer);else markAnswered(t.dataset.answer);changed()}else if(t.id==='formname'){formDraft.name=t.value;changed('form')}else if(t.dataset.i!==undefined){updateField(Number(t.dataset.i),t.dataset.f,t.value);if(t.dataset.f==='type')render()}else if(t.dataset.lineup){t.value=t.value.replace(/\D/g,'').slice(0,5);lineupDraft[t.dataset.lineup]=t.value;changed('lineup')}else if(t.id==='teamnumber'){changed('assignment')}else if(t.id==='event'||t.id==='scoutname'||t.id==='setupslot'){assignmentDraft[t.id==='scoutname'?'scout':t.id==='setupslot'?'slot':'event']=t.value;changed('assignment')}
});
document.addEventListener('change',e=>{let t=e.target;if(t.id==='touchsize'){prefs.touch=t.value;savePrefs();applyTouch()}else if(t.id==='schedulefile'){importSchedule(t.files?.[0]);t.value=''}else if(t.id==='formfile'){importForm(t.files?.[0]);t.value=''}else if(t.id==='setupslot'){assignmentDraft.slot=t.value;changed('assignment')}else if(t.id==='match')switchMatch(t.value,prefs.slot);else if(t.id==='slot')switchMatch(prefs.match,t.value);else if(t.id==='lineupmatch')switchMatch(t.value,prefs.slot);else if(t.id==='filterteam'){filterTeam=t.value;render()}else if(t.id==='filtermetric'){filterMetric=t.value;render()}});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.nativeControl){
  const settingsTargets={'toolbar:settings':'settings','toolbar:identity':'settings-identity','toolbar:details':'settings-connections','toolbar:approved':'settings-connections','public-data:key':'settings-event'};
  if(settingsTargets[b.dataset.nativeControl]&&window.JiggaScoutInAppSettings){window.JiggaScoutInAppSettings.open(settingsTargets[b.dataset.nativeControl]);return;}
  notifyNative(b.dataset.nativeControl);return}
 if(fatal)return;
 try{
 if(b.id==='about'&&window.JiggaScoutInAppSettings){window.JiggaScoutInAppSettings.open('about');return;}
 if(b.dataset.view){if(managedScout()&&b.dataset.view==='setup'){setupWizardOpen(true);return;}reviewSelection=null;setView(b.dataset.view);return}
 if(b.dataset.teamSummary){filterTeam=b.dataset.teamSummary;render();$('#filterteam')?.scrollIntoView({block:'center'});return}
 if(b.dataset.releaseDevice){releaseScoutStation(b.dataset.releaseDevice);return}
 if(b.dataset.reviewSlot){if(!isJunction()||active()?.junction!==state.deviceId)throw Error('Only Junction can review scout reports.');const slot=b.dataset.reviewSlot,r=M.live(state,M.observationKey(prefs.event,active().match,slot));if(!r?.value.submitted)throw Error('No submitted report.');reviewSelection={slot,match:active().match,rev:r.rev,reason:''};render();$('#review-panel')?.scrollIntoView({block:'start'});return}
 if(b.dataset.count){const k=b.dataset.count;draft.answers[k]=Math.max(0,Math.min(9999,(draft.answers[k]??0)+Number(b.dataset.step)));markAnswered(k);changed();refreshCounter(k);return}
 if(b.dataset.zero||b.dataset.unknown){const k=b.dataset.zero||b.dataset.unknown;draft.answers[k]=b.dataset.zero?0:null;markAnswered(k);changed();render();return}
 if(b.dataset.bool){draft.answers[b.dataset.bool]=b.dataset.value==='null'?null:b.dataset.value==='true';markAnswered(b.dataset.bool);changed();render();return}
 if(b.dataset.remove!==undefined){formDraft.fields.splice(Number(b.dataset.remove),1);changed('form');render();return}
 if(b.dataset.edit){if(!lockIfDirty())return;const [,ev,m,s]=JSON.parse(b.dataset.edit);prefs.event=ev;prefs.match=m;prefs.slot=s;savePrefs();draft=null;view='scout';render();return}
 switch(b.dataset.action){
 case 'setup':setView('setup');break;
 case 'export-grid':exportGridSnapshot();break;
 case 'saveprefs':{if(managedScout())throw Error('Only Junction sets device assignment.');const ev=M.norm($('#event').value),scout=$('#scoutname').value.trim();if(!M.validEvent(ev)||!scout)throw Error('Enter a valid event code and scout name.');if((dirtyParts.has('form')||dirtyParts.has('lineup'))&&!confirm('Discard unsaved form or lineup edits and switch device assignment?'))return;if(managedSetup()&&isJunction()){if(chooseJunctionEvent(ev,$('#teamnumber')?.value.trim()||'6344',scout))say('Event configuration saved. Sync distributes it automatically.');break;}if(ev!==prefs.event){publicPreview=null;publicError='';publicDataPort.cancel();}prefs.event=ev;prefs.scout=scout;prefs.slot=$('#setupslot').value;savePrefs();dirtyParts.clear();dirty=false;draft=null;formDraft=null;lineupDraft=null;assignmentDraft=null;followActive();registerAssignment(true);say('Device assignment saved. Sync to register this station.');break}
 case 'close-review':reviewSelection=null;render();break;
 case 'reject-report':{if(!reviewSelection||!isJunction())throw Error('Select a scout report first.');const {slot,match,rev}=reviewSelection,reason=$('#reject-reason')?.value.trim();if(!reason)throw Error('Enter a reason before returning a report.');if(!confirm('Return '+slotLabel(slot)+' report for '+match+'? This removes its confirmation until the scout resubmits.'))return;const next=M.rejectReport(state,prefs.event,match,slot,rev,state.deviceId,reason,appNow().toISOString());persist(next);reviewSelection=null;say(slotLabel(slot)+' report returned. The scout will receive the reason on sync.');break;}
 case 'activate':activateMatch($('#activate-match').value);break;
 case 'start':if(!isJunction())throw Error('Only Junction can manually start the match.');startMatch();refreshStatus();break;
 case 'save':{
  if(managedScout()&&!clientConfigUsable())throw Error('Wait for Junction configuration.');
  const prior=M.live(state,M.observationKey(prefs.event,prefs.match,prefs.slot));if(managedScout()&&prior&&prior.value.device!==state.deviceId)throw Error('Previous Scout report is protected. Ask the Junction coach.');
  if(!active()||active().match!==prefs.match||draft.formVersion!==active().formVersion)throw Error('Wait for active match and game form assignment.');
  const line=M.live(state,M.lineupKey(prefs.event,prefs.match)),devices=M.assignments(state,prefs.event).filter(d=>d.slot===prefs.slot);
  if(devices.length!==1||devices[0].device!==state.deviceId||!M.validTeam(draft.team)||line?.value[prefs.slot]!==draft.team)throw Error('Resolve device assignment or lineup before submitting.');
  const missing=draft.form.fields.filter(f=>!draft.answered.includes(f.id));
  if(missing.length){
   draft.validationAttempted=true;saveLocalDraft();refreshStatus();
   document.getElementById('card-'+missing[0].id)?.scrollIntoView({block:'center'});
   break;
  }
  const {validationAttempted,...answersDraft}=draft;
  const current=M.live(state,M.observationKey(prefs.event,prefs.match,prefs.slot)),returned=M.rejectionFor(state,prefs.event,prefs.match,prefs.slot,current,active().junction);
  const completed={...answersDraft,device:state.deviceId,submitted:true,scout:prefs.scout,savedAt:appNow().toISOString(),...(returned?{resubmissionOf:current.rev}:{})};
  startMatch();persist(M.write(state,M.observationKey(prefs.event,prefs.match,prefs.slot),completed));localStorage.removeItem(draftKey());draft=completed;clean('scout');say('Report saved locally. Your tablet turns green when the Junction confirms your report; the Junction turns blue after its own report and green at 6/6.');break;
 }
 case 'reopen':{if(!confirm('Withdraw this report from completion until you submit corrections?'))return;const old=M.live(state,M.observationKey(prefs.event,prefs.match,prefs.slot));if(!old)throw Error('No saved report');if(managedScout()&&old.value.device!==state.deviceId)throw Error('Previous Scout report is protected.');draft={...M.clone(old.value),submitted:false};saveLocalDraft();persist(M.write(state,old.key,draft));render();break;}
 case 'discard':if(confirm('Discard this unsent local draft? Saved reports are retained.')){localStorage.removeItem(draftKey());clean('scout');draft=null;say('Local draft discarded.');}break;
 case 'next':case 'force-next':{if(!isJunction())throw Error('Only Junction advances the match.');const matches=scheduledMatches(),i=matches.indexOf(active()?.match);if(i<0||i===matches.length-1)throw Error('No later match in imported schedule.');activateMatch(matches[i+1],b.dataset.action==='force-next');break;}
 case 'revisit':{if(!isJunction())throw Error('Only Junction can select the active match.');const match=$('#revisit-match').value;if(!match)throw Error('Choose a match.');if(confirm('Switch every tablet to '+match+'? Current reports and drafts stay with the original match.'))activateMatch(match,true);break;}
 case 'clear-matches':clearMatches(false);break;
 case 'reset-matches-observations':clearMatches(true);break;
 case 'fetch-tba-schedule':fetchPublic('schedule').catch(e=>say(e.message));break;
 case 'fetch-tba-ranks':fetchPublic('rankings').catch(e=>say(e.message));break;
 case 'fetch-tba-matches':fetchPublic('matches').catch(e=>say(e.message));break;
 case 'fetch-statbotics':fetchPublic('statbotics').catch(e=>say(e.message));break;
 case 'fetch-tba-oprs':fetchExtraAnalytics('oprs').catch(e=>say(e.message));break;
 case 'fetch-frc-analytics':fetchExtraAnalytics('rating').catch(e=>say(e.message));break;
 case 'preview-tba-schedule':previewCachedTba();break;
 case 'apply-tba-schedule':importTba();break;
 case 'cancel-tba-preview':publicPreview=null;render();break;
 case 'importschedule':{if(managedScout())throw Error('Only Junction imports schedules.');if(!M.validEvent(prefs.event)||dirty)throw Error('Save or discard edits before importing a schedule');$('#schedulefile').click();break}
 case 'savelineup':{if(!isJunction())throw Error('Only Junction edits lineups.');if(active()?.match===prefs.match)throw Error('Cannot edit the active match lineup.');if(!M.validEvent(prefs.event))throw Error('Set an event first.');persist(M.write(state,M.lineupKey(prefs.event,prefs.match),lineupDraft));clean('lineup');draft=null;say('Lineup saved. Sync to distribute it.');break}
 case 'loadtemplate':{const chosen=templateCatalog[$('#templatechoice').value];if(!chosen)throw Error('Choose a template');stageForm(chosen.form||M.defaultForm());break}
 case 'importform':if(managedScout())throw Error('Only Junction imports forms.');$('#formfile').click();break;
 case 'addfield':if(formDraft.fields.length>=40)throw Error('Maximum 40 fields.');formDraft.fields.push({id:M.uid(),phase:'Teleop',label:'New field',type:'count'});changed('form');render();break;
 case 'saveform':{if(nativeStatus.role==='scout')throw Error('Only Junction configures forms.');if(active()&&!matchCoverage()?.confirmed)throw Error('Wait for the current match to finish before changing the form.');M.validateForm(formDraft);persist(M.write(state,M.formKey(prefs.event),formDraft));clean('form');draft=null;say('Game form saved. Sync to share it before scouting.');break}
 }
 }catch(err){alert(err.message||String(err))}
});

