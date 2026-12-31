/* SPDX-License-Identifier: GPL-3.0-only
 * Styled settings in the bundled Scout page. Native settings stay in native
 * preferences. The trusted WebMessagePort sends only scoped requests.
 */
(() => {
'use strict';
let panel=null, data=null, renderedData=null, waiting=false, message='', messageOk=true, target='', pending=null, priorFocus=null;
let serial=0, draftRev=0, redrawPending=false, closeAfterSave=false;const drafts=new Map(), autosaves=new Map();
const autoFields=new Set(['sc-name','sc-dim','sc-delay','sc-drop','sc-mode','sc-peer','sc-auto']);
const fieldValue=e=>e.type==='checkbox'?e.checked:e.value;
function remember(e){if(autoFields.has(e.id))drafts.set(e.id,{value:fieldValue(e),rev:++draftRev});}
function notice(text,ok=true){message=text;messageOk=ok;updateBanner();}
function autoSave(action,extra,ids=[]){
 if(!nativePort)return notice('Native tablet settings require the Android app.',false);
 // Track only field revisions, never the API key. Results are correlated so a
 // late success cannot clear a newer edit or falsely label a failed save.
 const requestId=String(++serial), revisions=ids.map(id=>[id,drafts.get(id)?.rev]);
 const timer=setTimeout(()=>{if(autosaves.delete(requestId)){closeAfterSave=false;notice('Save was not confirmed. Check the setting and try again.',false);}},10000);
 autosaves.set(requestId,{action,revisions,timer});notice('Saving…');
 notifyNative(JSON.stringify({settings:action,requestId,...extra}));
}
function modeControls(){
 const m=panel?.querySelector('#sc-mode'),peer=panel?.querySelector('#sc-peer'),b=panel?.querySelector('[data-settings-action=save-mode]');if(!m||!peer||!b)return;
 peer.disabled=!m.value||m.value==='junction';
 const same=m.value===renderedData?.mode&&(m.value==='junction'||peer.value===(renderedData?.peer||''));
 b.disabled=!m.value||(!peer.disabled&&!peer.value)||same;
}
function resetInput(details){const el=details?.querySelector('input[data-reset-token]');if(!el)return;el.value='';details.querySelector('button[data-reset-action]').disabled=true;}
function editingField(){const el=document.activeElement;return panel?.contains(el)&&el.matches('input:not([type=checkbox])');}
function drawSnapshot(){if(editingField()||pending){redrawPending=true;updateBanner();return;}redrawPending=false;draw();}
function restoreDrafts(content,focused){
 for(const [id,d] of drafts){const el=content.querySelector('#'+id);if(!el)continue;if(el.type==='checkbox')el.checked=d.value;else el.value=d.value;}
 if(focused){const el=content.querySelector('#'+focused.id);if(el){if(el.type!=='checkbox'&&focused.id==='sc-key')el.value=focused.value;el.focus({preventScroll:true});if(focused.start!=null)try{el.setSelectionRange(focused.start,focused.end)}catch{}}}
 modeControls();
}
const safeText=v=>esc(v??'');
const button=(id,text,klass='')=>'<button type="button" data-settings-action="'+id+'" class="'+klass+'">'+safeText(text)+'</button>';
const group=(id,title,body)=>'<section class="settingsdiv" data-settings-group="'+id+'"><h3 class="settings-section-title">'+safeText(title)+'</h3>'+body+'</section>';
const field=(label,id,input)=>'<div class="settings-field"><label for="'+id+'">'+safeText(label)+'</label>'+input+'</div>';
const check=(id,on)=>'<input type="checkbox" id="'+id+'" '+(on?'checked':'')+'>';
const input=(id,value,type='text',attrs='')=>'<input id="'+id+'" type="'+type+'" value="'+safeText(value)+'" '+attrs+'>';
const help=s=>'<p class="settings-description">'+safeText(s)+'</p>';
const choices=(items,selected)=>items.map(([v,l])=>opt(v,l,selected)).join('');
const send=(action,extra={})=>{
 if(!nativePort){message='Native tablet settings require the Android app.';messageOk=false;draw();return;}
 waiting=true;message='';updateBanner();notifyNative(JSON.stringify({settings:action,...extra}));
};
const request=()=>{if(!nativePort){data=null;draw();return;}waiting=true;updateBanner();notifyNative(JSON.stringify({settings:'snapshot'}));};
const updateBanner=()=>{if(!panel)return;const b=panel.querySelector('.settings-status');if(b){b.textContent=waiting?'Reading tablet settings…':autosaves.size&&messageOk?'Saving…':message;b.dataset.error=String(!messageOk);}};
const peerOptions=(list,selected)=>choices([['','Choose paired tablet'],...list.map(r=>[r.address,r.name])],selected);
function connections(d){
 const peers=Array.isArray(d.peers)?d.peers:[];
 const roles=[['','Choose connection mode'],['junction','Central Junction'],['scout','Scout Tablet']];
 let content=help(d.error||d.status||'No current status')+field('Connection mode','sc-mode','<select id="sc-mode">'+choices(roles,d.mode==='local'?'':d.mode)+'</select>')+field('Paired tablet','sc-peer','<select id="sc-peer" '+((d.mode==='junction'||d.mode==='local'||!d.mode)?'disabled':'')+'>'+peerOptions(peers.filter(r=>r.paired),d.peer)+'</select>')+
 button('save-mode','Save connection mode')+help('Stop an active Junction before changing mode. Choose a paired Junction for Scout Tablet; approve Scout tablets separately.');
 if(d.mode==='scout')content+=field('Automatic sync','sc-auto',check('sc-auto',d.auto))+help('Automatic sync is on by default for new Scout connections. Only use where event rules permit.');
 content+='<div class="actions">'+button('refresh','Refresh status')+button('android-bluetooth','Android Bluetooth settings')+'</div>'+(!d.permission?button('permission','Allow Nearby devices'):'');
 if(d.mode==='junction'){
  content+=help('Junction starts automatically when the app opens. A deliberate stop stays paused until Start Junction.')+button(d.hubPaused||!d.running?'junction-start':'junction-stop',d.hubPaused||!d.running?'Start Junction':'Stop Junction',d.hubPaused||!d.running?'primary':'danger');
  content+='<h3 class="settings-section-title settings-subtitle">Approved tablets</h3>'+help('Approve up to five paired Scout tablets. Removing approval disconnects only that tablet; pairing and saved records remain. Release its station separately before assigning a replacement.');
  content+=peers.length?'<div class="settings-peers">'+peers.map((r,i)=>'<div class="settings-peer"><strong>'+safeText(r.name)+'</strong><span class="tiny">'+safeText([r.paired?'Paired':'Not paired',r.approved?'Approved':'Not approved',r.connection].join(' · '))+'</span><span class="tiny">'+safeText(r.station)+' · Last sync: '+safeText(r.lastSync)+'</span>'+(r.approved||r.paired?button('approval:'+i,r.approved?'Remove approval':'Approve',r.approved?'danger':'primary'):help('Pair in Android first'))+'</div>').join('')+'</div>':help('No paired devices. Pair Scout tablets in Android Bluetooth settings.');
  content+=button('assignments','Current event Scout assignments');
 }
 content+='<details data-settings-details="sync"><summary>Sync details</summary><pre class="settings-details">'+safeText(d.details||d.clock||'No diagnostics yet')+'</pre></details>';
 if(d.mode==='junction'){
  content+='<details data-settings-details="connection-log"><summary>Connection test / log</summary><pre class="settings-details">'+safeText(d.log||'No test running')+'</pre>'+button('log-toggle',d.recording?'Stop test':d.hasLog?'Start new test':'Start test')+button('log-export','Export test log (CSV)')+'</details>';
 }
 content+='<h3 class="settings-section-title settings-subtitle">Connection recovery</h3><details class="role-reset" data-settings-details="reset-lab"><summary>Reset Bluetooth roles…</summary>'+help('Stops this tablet’s connections and clears its app-level Bluetooth mode, selected peers, approvals and diagnostics. Android pairing, tablet identity, scouting reports, forms, drafts, API key and display settings are kept. Other tablets are unchanged.')+field('Type RESET to confirm','sc-reset-lab',input('sc-reset-lab','','text','data-reset-token="RESET" autocomplete="off" spellcheck="false" maxlength="5" autocapitalize="characters"'))+'<div class="settings-actions"><button type="button" data-settings-action="reset-lab" data-reset-action class="danger" disabled>Confirm Bluetooth reset</button>'+button('cancel-reset-lab','Cancel')+'</div></details>';
 return content;
}
function draw(){
 if(!panel)return;
 const content=panel.querySelector('.settings-content');
 const expanded=new Set([...content.querySelectorAll('details[open][data-settings-details]')].map(e=>e.dataset.settingsDetails));
 const scrollTop=content.scrollTop;
 const active=document.activeElement,focused=content.contains(active)&&active.matches('input:not([data-reset-token]),select')?{id:active.id,value:active.value,start:active.selectionStart,end:active.selectionEnd}:null;
 const d=data;renderedData=d;
 const about=()=>group('about','About & licenses',help('Version '+version+(release?' · LAB TEST ONLY':''))+help('Based on PitBeacon by Nathan Rodriguez-Alvarado and contributors, via JiggaGrid. Modified by Team 6344 / Yale Jiggawattz.')+help('GPL-3.0-only · No warranty. Source: github.com/Team6344/JiggaScout.')+'<details class="legal-detail" data-settings-details="license"><summary>License and attribution details</summary><h4>Project attribution and source</h4><pre>'+safeText(window.JiggaScoutLegal?.notice||'')+'</pre><h4>GNU General Public License v3</h4><pre>'+safeText(window.JiggaScoutLegal?.gpl||'')+'</pre><h4>Third-party license notices</h4><pre>'+safeText(window.JiggaScoutLegal?.rubik||'')+'</pre></details>');
 const files=()=>group('files','Files & backup',help('Files are saved or selected with Android’s document picker.')+['backup-export','backup-import','csv-export','form-export',...['grid-export']].map((id,i)=>button(id,['Export backup','Import backup','Export CSV','Export game form','Export to JiggaGrid'][i])).join(''));
 const advanced=()=>group('advanced','Advanced',nativePort?'<details class="application-reset" data-settings-details="reset-app"><summary>Reset application…</summary><p class="settings-description reset-warning">Permanently clears this app’s local data, identity, settings, API keys, approvals and history. Export a backup first. Other apps, tablets, Android Bluetooth pairing and shared exported files are not erased. On Android the app closes and permissions must be granted again.</p>'+field('Type RESET to confirm','sc-reset-app',input('sc-reset-app','','text','data-reset-token="RESET" autocomplete="off" spellcheck="false" maxlength="5" autocapitalize="characters"'))+'<button type="button" data-settings-action="reset-app" data-reset-action class="danger" disabled>Reset application</button></details>':help('Application reset is available on Android tablets.'));
 if(target==='about'){content.innerHTML=about();}
 else{
  const own=d?help('#'+d.id+' · '+d.role):help('Local event and assignment are saved on this tablet.');
  const identity=(d?field('Tablet name','sc-name',input('sc-name',d.name||d.defaultName||'','text','maxlength="40" placeholder="Android device name"')):'')+own+(d?help(d.station+' · '+d.event):'')+(managedSetup()?button('wizard','Setup wizard'):button('identity','Assigned station / scout name'));
  const offline=()=>{const eventReady=!fatal&&M.validEvent(prefs.event),savedForm=eventReady&&!!M.live(state,M.formKey(prefs.event)),count=eventReady?scheduledMatches().length:0;
   const rows=[[!fatal,'App saved on this device'],[eventReady,eventReady?'Event configured: '+prefs.event:'No event configured'],[savedForm,savedForm?'Game form saved':'No saved game form (generic fallback only)'],[count>0,count?count+' match lineups saved':'No match schedule saved']];
   return group('offline','Offline readiness','<ul class="offline-ready-list">'+rows.map(([ok,label])=>'<li data-ok="'+String(ok)+'">'+safeText(label)+'</li>').join('')+'</ul>'+help('Scouting and report sync work offline. TBA, Statbotics and FRC Analytics are optional reference data.'));
  };
  const display=field('Touch control size','sc-touch','<select id="sc-touch">'+choices([['standard','Standard (48)'],['large','Large (56)'],['extra-large','Extra large (64)']],prefs.touch)+'</select>')+help('Larger buttons and touch targets. Saved on this device only.')+
   (d?field('Dim while idle','sc-dim',check('sc-dim',d.dimEnabled))+field('Idle delay (seconds)','sc-delay',input('sc-delay',d.dimDelay,'number','min="15" max="600" step="1"'))+field('Brightness reduction (%)','sc-drop',input('sc-drop',d.dimDrop,'number','min="10" max="80" step="1"'))+help('Screen stays awake and Bluetooth sync continues. First tap restores brightness without activating a task.'):'');
  const event=help('Current event: '+(prefs.event||'Not configured'))+(managedScout()?help('Managed by Central Junction. Event, form, schedule and station sync automatically.')+button('wizard','Setup wizard'):button('setup','Event & forms')+button('lineup','Match schedule / clear event matches')+button('results','Junction results / public data')+
   (d?.keyAvailable?'<h3 class="settings-section-title settings-subtitle">TBA read API key</h3>'+help(d.keyConfigured?'Key configured locally. Enter a replacement only if needed.':'No key configured.')+field('TBA read key','sc-key',input('sc-key','','password','maxlength="256" autocomplete="off" spellcheck="false"'))+(d.keyConfigured?button('key-remove','Remove read key','danger'):'')+help('Saves when you leave the field. Only saved in native local settings; never exported or synchronized. A blank field does not remove a saved key.'):''));
  content.innerHTML='<div class="settings-column">'+group('identity','Tablet identity & role',identity)+group('display','Display',display)+group('event','Event & public data',event)+files()+advanced()+about()+'</div><div class="settings-column">'+group('connections','Connections',d?connections(d):help('Android Bluetooth settings are available on the tablet.'))+offline()+'</div>';
 }
 for(const e of content.querySelectorAll('details[data-settings-details]'))e.open=expanded.has(e.dataset.settingsDetails);
 restoreDrafts(content,focused);
 const logToggle=content.querySelector('[data-settings-action=log-toggle]'),logExport=content.querySelector('[data-settings-action=log-export]');if(logToggle)logToggle.disabled=!d?.running&&!d?.recording;if(logExport)logExport.disabled=!d?.hasLog||!!d?.recording;
 content.scrollTop=scrollTop;
 updateBanner();
 if(pending)showConfirm();
}
function close(){
 if(!panel)return false;
 if(panel.contains(document.activeElement)&&document.activeElement.matches('input:not([data-reset-token])'))document.activeElement.blur();
 if(autosaves.size){closeAfterSave=true;return true;}
 if(nativePort&&target!=='about')notifyNative(JSON.stringify({settings:'visible',value:false}));
 panel.remove();panel=null;data=null;renderedData=null;pending=null;waiting=false;target='';drafts.clear();for(const req of autosaves.values())clearTimeout(req.timer);autosaves.clear();redrawPending=false;closeAfterSave=false;try{priorFocus?.focus()}catch{}return true;
}
function open(section='settings'){
 if(panel){if(target!==section){close();if(panel)return false;}else return true;}
 priorFocus=document.activeElement;target=section;data=null;renderedData=null;waiting=false;pending=null;message='';messageOk=true;drafts.clear();for(const req of autosaves.values())clearTimeout(req.timer);autosaves.clear();redrawPending=false;closeAfterSave=false;
 panel=document.createElement('div');panel.className='sc-settings-overlay';panel.style.setProperty('--settings-top',Math.max(8,document.querySelector('header').getBoundingClientRect().bottom+6)+'px');
 panel.innerHTML='<section class="settingscontainer" role="dialog" aria-modal="true" aria-labelledby="sc-settings-title"><div class="settings-title"><h2 id="sc-settings-title">'+(section==='about'?'About & licenses':'Settings')+'</h2>'+button('close','Close')+'</div><div class="settings-status" role="status"></div>'+(section==='about'?'':'<p class="settings-description settings-autosave-hint">Changes save automatically. Connection changes and resets require confirmation.</p>')+'<div class="settings-content"></div></section>';
 document.body.append(panel);panel.addEventListener('click',click);draw();panel.querySelector('[data-settings-action="close"]').focus();
 if(section!=='about'){if(nativePort)notifyNative(JSON.stringify({settings:'visible',value:true}));request();}
 return true;
}
function showConfirm(){
 if(!panel||!pending)return;
 const previous=panel.querySelector('.settings-confirm');if(previous)previous.remove();
 const box=document.createElement('div');box.className='settings-confirm';box.setAttribute('role','alertdialog');box.setAttribute('aria-label','Confirm setting change');
 const p=document.createElement('p');p.textContent=pending.text;if(['mode','junction-stop'].includes(pending.action))p.className='reset-warning';box.append(p);box.insertAdjacentHTML('beforeend','<div class="actions">'+button('confirm-yes','Confirm',['mode','junction-stop'].includes(pending.action)?'danger':'primary')+button('confirm-no','Cancel')+'</div>');
 panel.querySelector('.settingscontainer').append(box);panel.querySelector('.settings-content').inert=true;box.querySelector('[data-settings-action="confirm-no"]').focus();
}
function confirmation(text,action,extra){pending={text,action,extra};showConfirm();}
const value=id=>panel.querySelector('#'+id)?.value||'';
const checked=id=>!!panel.querySelector('#'+id)?.checked;
function click(e){
 const b=e.target.closest('button[data-settings-action]');if(!b)return;
 const action=b.dataset.settingsAction;
 if(action==='close'){close();return;}
 if(action==='confirm-no'){const cancelled=pending;pending=null;panel.querySelector('.settings-confirm')?.remove();panel.querySelector('.settings-content').inert=false;if(cancelled?.action==='mode'){drafts.delete('sc-mode');drafts.delete('sc-peer');draw();}if(cancelled?.action==='auto'){drafts.delete('sc-auto');draw();}if(redrawPending)drawSnapshot();return;}
 if(action==='confirm-yes'&&pending){
  const p=pending;pending=null;panel.querySelector('.settings-confirm')?.remove();panel.querySelector('.settings-content').inert=false;if(p.action==='mode'){drafts.delete('sc-mode');drafts.delete('sc-peer');}if(p.action==='auto')drafts.delete('sc-auto');send(p.action,p.extra);if(p.action==='android-bluetooth'||p.action==='log-export')close();return;
 }
 if(waiting||autosaves.size)return;
 if(action==='refresh'){request();return;}
 if(action==='android-bluetooth'){confirmation('Opening Android Bluetooth settings may pause the Junction. It will resume when you return unless stopped deliberately.','android-bluetooth',{});return;}
 if(['identity','setup','lineup','results','assignments','wizard'].includes(action)){if(autosaves.size){notice('Saving…');return;}close();window.JiggaScoutOpenSettingsSection(action);return;}
 if(action==='reset-app'){
  const details=panel.querySelector('[data-settings-details=reset-app]');
  if(!nativePort||!details?.open||value('sc-reset-app')!=='RESET')return;
  b.disabled=true;panel.querySelector('#sc-reset-app').value='';send('reset-app',{confirmation:'RESET'});return;
 }
 if(action==='reset-lab'){
  const details=panel.querySelector('[data-settings-details=reset-lab]');if(!details?.open||value('sc-reset-lab')!=='RESET')return;resetInput(details);details.open=false;send('reset-lab',{confirmation:'RESET'});return;
 }
 if(action==='cancel-reset-lab'){const details=panel.querySelector('[data-settings-details=reset-lab]');resetInput(details);details.open=false;return;}
 if(action==='save-mode'){const mode=value('sc-mode'),address=value('sc-peer');if(b.disabled||!mode||(mode!=='junction'&&!data?.peers?.some(r=>r.paired&&r.address===address)))return;confirmation('Change this tablet’s Bluetooth mode? This may change its active role and connection. A new Scout connection enables automatic sync; only use where event rules permit.', 'mode',{mode,address:mode==='junction'?'':address});return;}
 if(action==='junction-start'){send('junction-start');return;}
 if(action==='junction-stop'){confirmation('Stop Junction? Connected Scouts will disconnect. It stays paused until you start it again.','junction-stop',{});return;}
 if(action==='log-toggle'){if(!b.disabled){if(!data.recording&&data.hasLog)confirmation('Replace the previous test log? Export it first if needed.','log-toggle',{});else send('log-toggle');}return;}
 if(action==='log-export'){if(!b.disabled)confirmation('Export connection test CSV? The document picker may pause the Junction, which resumes on return unless stopped.','log-export',{});return;}
 if(action==='key-remove'){confirmation('Remove the locally stored TBA read key?','key-remove',{});return;}
 if(action.startsWith('approval:')&&data?.mode==='junction'){
  const r=renderedData?.peers[Number(action.slice(9))];if(!r)return;
  confirmation((r.approved?'Remove approval for ':'Approve ')+r.name+'? '+(r.approved?'Only this tablet is disconnected. Pairing and reports remain.':'Allow this paired tablet to synchronize scouting records.'),'approval',{address:r.address,approved:!r.approved});return;
 }
 if(['permission','android-bluetooth','backup-export','backup-import','csv-export','form-export','grid-export'].includes(action)){send(action);if(action!=='permission')close();}
}
document.addEventListener('focusout',e=>{
 if(panel?.contains(e.target)&&redrawPending)setTimeout(()=>{if(panel&&redrawPending)drawSnapshot();},120);
});
document.addEventListener('change',e=>{
 if(!panel?.contains(e.target))return;const el=e.target,id=el.id;
 if(autoFields.has(id)&&!drafts.has(id))remember(el);
 if(id==='sc-touch'&&touchSizes.includes(el.value)){const previous=prefs.touch;try{prefs.touch=el.value;savePrefs();applyTouch();notice('Saved.');}catch{prefs.touch=previous;el.value=previous;notice('Touch size not saved. Try again.',false);}}
 else if(id==='sc-mode'||id==='sc-peer'){if(id==='sc-mode'&&el.value!==renderedData?.mode){const peer=panel.querySelector('#sc-peer');peer.value='';remember(peer);}modeControls();}
 else if(id==='sc-name'){const name=el.value.trim();if(name.length>40||/[\u0000-\u001f\u007f]/.test(name)){notice('Enter a valid tablet name.',false);return;}autoSave('name',{value:name},[id]);}
 else if(['sc-dim','sc-delay','sc-drop'].includes(id)){
  const delay=Number(value('sc-delay')),drop=Number(value('sc-drop'));
  if(!value('sc-delay')||!value('sc-drop')||!Number.isInteger(delay)||delay<15||delay>600||!Number.isInteger(drop)||drop<10||drop>80){notice('Choose 15–600 seconds and 10–80% reduction.',false);return;}
  autoSave('dim',{enabled:checked('sc-dim'),delay,drop},['sc-dim','sc-delay','sc-drop']);
 }else if(id==='sc-key'){
  const key=el.value.trim();el.value='';if(!key)return;
  if(key.length>256||/[\s\u0000-\u001f\u007f]/.test(key)){notice('Enter a valid TBA read key.',false);return;}
  autoSave('key-save',{value:key});
 }else if(id==='sc-auto'){
  if(el.checked)confirmation('Enable automatic sync while Scout is open? Only use where event rules permit.','auto',{enabled:true});
  else autoSave('auto',{enabled:false},[id]);
 }
});
document.addEventListener('input',e=>{
 if(!panel?.contains(e.target))return;const el=e.target;
 if(el.matches('[data-reset-token]'))el.closest('details').querySelector('[data-reset-action]').disabled=el.value!==el.dataset.resetToken;
 else remember(el);
});
document.addEventListener('click',e=>{const details=e.target.closest('details:has([data-reset-token]) summary')?.parentElement;if(panel?.contains(details)&&details.open)resetInput(details);},true);
document.addEventListener('toggle',e=>{if(panel?.contains(e.target)&&e.target.matches('details:has([data-reset-token])')&&!e.target.open)resetInput(e.target);},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel){e.preventDefault();close();}});
// Refresh an expanded connection test without initiating any radio traffic.
if(typeof setInterval==='function')setInterval(()=>{if(panel&&data?.mode==='junction'&&panel.querySelector('[data-settings-details="connection-log"][open]')&&!editingField()&&!pending&&!waiting&&!autosaves.size)
 notifyNative(JSON.stringify({settings:'snapshot'}));},7000);
window.JiggaScoutInAppSettings={open,close,handle:r=>{
 if(!panel)return;
 if(r.settings==='snapshot'){data=r.data||null;waiting=false;drawSnapshot();const groupId=target==='settings-connections'?'connections':target==='settings-identity'?'identity':target==='settings-event'?'event':target==='about'?'about':'';if(groupId){panel.querySelector('[data-settings-group="'+groupId+'"]')?.scrollIntoView({block:'start'});target='settings';}return;}
 if(r.settings==='result'){
  const req=autosaves.get(String(r.requestId||''));
  if(req){clearTimeout(req.timer);autosaves.delete(String(r.requestId));if(r.ok){for(const [id,rev] of req.revisions)if(drafts.get(id)?.rev===rev)drafts.delete(id);}notice(r.ok?'Saved.':String(r.message||'Unable to save.'),!!r.ok);if(!r.ok)closeAfterSave=false;else if(closeAfterSave&&!autosaves.size)close();return;}
  if(r.requestId)return;
  waiting=false;notice(r.ok?'Saved.':String(r.message||'Unable to save.'),!!r.ok);
 }
}};
})();
