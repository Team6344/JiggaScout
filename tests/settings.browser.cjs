/* SPDX-License-Identifier: GPL-3.0-only. Bundled UI, simulated native transport, not physical RF. */
const A=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:800}});
 await ctx.route('https://appassets.androidplatform.net/app/**',async r=>r.fulfill({path:path.join(__dirname,'../www',new URL(r.request().url()).pathname.slice(5)||'index.html')}));
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('https://appassets.androidplatform.net/app/index.html');
 await p.evaluate(()=>{
 const c=new MessageChannel(),commands=[];
 const data={role:'Central Junction',station:'Red 1',event:'2026 REBUILT PRACTICE',name:'Junction 01',id:'C3F2',mode:'junction',peer:'',auto:false,running:true,hubPaused:false,recording:false,hasLog:false,log:'No test running',permission:true,dimEnabled:true,dimDelay:60,dimDrop:80,status:'Junction ready · 1/5 approved',details:'Listener ready\nLast sync: 14:30',keyConfigured:true,keyAvailable:true,
 peers:[{address:'00:11:22:33:44:55',name:'Scout Red 2',paired:true,approved:true,station:'Red 2',connection:'Connected',lastSync:'14:30'},{address:'00:11:22:33:44:66',name:'Scout Blue 1',paired:true,approved:false,station:'Unassigned',connection:'Not connected',lastSync:'Never'},{address:'00:11:22:33:44:77',name:'Drive Team Junction',paired:true,approved:false,reserved:true,station:'Grid reserved',connection:'Not connected',lastSync:'Never'}],
 grid:{allowed:true,event:'2026 REBUILT PRACTICE',peer:'00:11:22:33:44:77',enabled:false,status:'Paused',lastContact:'Never',lastData:'Never'}};
 const post=m=>c.port1.postMessage(JSON.stringify(m));c.port1.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(!m.settings)return;commands.push(m);
 if(m.settings==='name'&&m.value==='ASYNC TEST'){setTimeout(()=>{data.name=m.value;post({settings:'result',requestId:m.requestId,ok:true});post({settings:'snapshot',data});},300);return;}
 if(m.settings==='name'&&m.value==='FAIL TEST'){post({settings:'result',requestId:m.requestId,ok:false,message:'Name not saved. Try again.'});post({settings:'snapshot',data});return;}
 if(m.settings==='name')data.name=m.value;
 if(m.settings==='mode'){data.running=m.mode==='junction';data.hubPaused=false;data.auto=m.mode==='scout';data.mode=m.mode;data.role=m.mode==='scout'?'Scout Tablet':'Central Junction';data.keyAvailable=m.mode==='junction';data.grid.allowed=m.mode==='junction';data.peer=m.address;}
 if(m.settings==='approval')data.peers.find(r=>r.address===m.address).approved=m.approved;
 if(m.settings==='key-save')data.keyConfigured=true;
 if(m.settings==='key-remove')data.keyConfigured=false;
 if(m.settings==='dim'){data.dimEnabled=m.enabled;data.dimDelay=m.delay;data.dimDrop=m.drop;}
 if(m.settings==='auto')data.auto=m.enabled;
 if(m.settings==='junction-stop'){data.hubPaused=true;data.running=false;}
 if(m.settings==='junction-start'){data.hubPaused=false;data.running=true;}
 if(m.settings==='log-toggle'){data.recording=!data.recording;data.hasLog=true;data.log=data.recording?'TEST RUNNING · 2 logged events':'TEST STOPPED · 2 logged events';}
 if(m.settings==='grid-start')data.grid.enabled=true;
 if(m.settings==='grid-stop')data.grid.enabled=false;
 if(m.settings!=='snapshot'&&m.settings!=='visible')post({settings:'result',requestId:m.requestId,ok:true});
 post({settings:'snapshot',data});
 };window.settingsHarness={commands,data,snapshot:()=>post({settings:"snapshot",data})};window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[c.port2]}));window.JiggaScoutStatus({role:'junction',tablet:'Junction 01 #C3F2',links:{},toolbar:{status:'CENTRAL JUNCTION TABLET · Junction ready · 1/5 approved',details:'Junction 01',sync:'1/5 Connected',tone:'orange'}});
 });
 const open=()=>p.locator('#sync-settings').click(),close=()=>p.getByRole('button',{name:'Close',exact:true}).click(),act=id=>p.locator('[data-settings-action="'+id+'"]').click();
 const ready=()=>p.locator('#sc-name').waitFor();
 await p.locator('#native-controls').waitFor();if(process.env.SCOUT_EVIDENCE)await p.screenshot({path:process.env.SCOUT_EVIDENCE+'/header-wide.png'});
 await open();await ready();A.equal(await p.getByRole('dialog',{name:'Settings'}).count(),1);A.equal(await p.getByText('Changes save automatically. Connection changes and resets require confirmation.',{exact:true}).count(),1);
 for(const title of ['Tablet identity & role','Connections','Display','Event & public data','Files & backup','Advanced','About & licenses','Offline readiness']) A.equal(await p.getByRole('heading',{name:title,exact:true}).count(),1);
 if(process.env.SCOUT_EVIDENCE)await p.screenshot({path:process.env.SCOUT_EVIDENCE+'/settings-wide.png'});
 const connection=p.locator('[data-settings-group="connections"]');
 for(const label of ['Connection mode','Paired tablet'])A.equal(await connection.getByLabel(label,{exact:true}).count(),1);
 for(const name of ['Save connection mode','Refresh status','Android Bluetooth settings','Remove approval'])A.equal(await connection.getByRole('button',{name,exact:true}).count(),1);
 A.deepEqual(await p.locator('#sc-mode option').allTextContents(),['Choose connection mode','Central Junction','Scout Tablet']);
 A.equal(await p.locator('#sc-peer option').first().innerText(),'Choose paired tablet');A.equal(await p.locator('#sc-peer').isDisabled(),true);
 A.equal(await p.locator('#sc-delay-range,#sc-drop-range').count(),0);
 const toggle=await p.locator('#sc-dim').boundingBox();A.ok(toggle.height>=48&&toggle.width>=60);
 A.equal(await connection.locator('details[data-settings-details="sync"]').count(),1);
 A.equal(await connection.locator('details[data-settings-details="bridge"]').count(),0);
 await p.getByText('Sync details',{exact:true}).click();A.equal(await p.getByText('Listener ready',{exact:false}).count(),1);
 await p.getByText('Sync details',{exact:true}).click();
 await act('junction-stop');await act('confirm-no');A.equal(await p.evaluate(()=>window.settingsHarness.data.hubPaused),false);
 await act('junction-stop');await act('confirm-yes');await p.waitForFunction(()=>window.settingsHarness.data.hubPaused);
 await act('junction-start');await p.waitForFunction(()=>window.settingsHarness.data.running);
 const log=connection.locator('[data-settings-details="connection-log"]');await log.locator('summary').click();A.equal(await p.locator('[data-settings-action=log-export]').isDisabled(),true);
 await act('log-toggle');await p.waitForFunction(()=>window.settingsHarness.data.recording);await p.getByText('TEST RUNNING · 2 logged events',{exact:true}).waitFor();
 await act('log-toggle');await p.waitForFunction(()=>!window.settingsHarness.data.recording);A.equal(await p.locator('[data-settings-action=log-export]').isDisabled(),false);
 await act('log-export');await act('confirm-no');A.equal(await p.evaluate(()=>window.settingsHarness.commands.some(x=>x.settings==='log-export')),false);
 await log.locator('summary').click();
 A.equal(await p.locator('[data-settings-group=offline] li').count(),4);

 for(const id of ['save-name','save-dim','key-save','save-auto'])A.equal(await p.locator('[data-settings-action="'+id+'"]').count(),0);
 await p.locator('#sc-name').fill('Junction renamed');
 await p.evaluate(()=>window.settingsHarness.snapshot());await p.waitForTimeout(80);
 A.equal(await p.locator('#sc-name').inputValue(),'Junction renamed');A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='name').length),0);
 await p.locator('#sc-name').press('Tab');await p.waitForFunction(()=>window.settingsHarness.data.name==='Junction renamed');
 await p.getByText('Saved.',{exact:true}).waitFor();
 await p.locator('#sc-name').fill('FAIL TEST');await p.locator('#sc-name').press('Tab');await p.getByText('Name not saved. Try again.',{exact:true}).waitFor();
 A.equal(await p.locator('#sc-name').inputValue(),'FAIL TEST');A.equal(await p.evaluate(()=>window.settingsHarness.data.name),'Junction renamed');
 await p.locator('#sc-name').fill('Junction renamed again');await p.locator('#sc-name').press('Tab');await p.waitForFunction(()=>window.settingsHarness.data.name==='Junction renamed again');
 await p.locator('#sc-delay').fill('5');await p.locator('#sc-delay').press('Tab');A.match(await p.getByRole('status').last().innerText(),/15–600/);
 A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='dim').length),0);
 await p.locator('#sc-delay').fill('90');await p.locator('#sc-delay').press('Tab');await p.waitForFunction(()=>window.settingsHarness.data.dimDelay===90);
 await p.locator('#sc-drop').fill('40');await p.locator('#sc-drop').press('Tab');await p.waitForFunction(()=>window.settingsHarness.data.dimDrop===40);
 await p.locator('#sc-dim').uncheck();await p.waitForFunction(()=>!window.settingsHarness.data.dimEnabled);
 await p.locator('#sc-dim').check();await p.waitForFunction(()=>window.settingsHarness.data.dimEnabled);
 await act('approval:0');await act('confirm-no');A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='approval').length),0);
 await act('approval:0');await act('confirm-yes');await p.waitForFunction(()=>window.settingsHarness.data.peers[0].approved===false);
 A.equal(await p.getByText('Live Grid bridge (Lab)',{exact:true}).count(),0);
 await p.locator('#sc-key').fill('SYNTHETIC-KEY-NEVER-PERSISTED');await p.locator('#sc-key').press('Tab');await p.waitForFunction(()=>window.settingsHarness.commands.some(m=>m.settings==='key-save'));
 A.equal(await p.locator('#sc-key').inputValue(),'');A.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('SYNTHETIC-KEY-NEVER-PERSISTED')||JSON.stringify(JiggaScoutBackup()).includes('SYNTHETIC-KEY-NEVER-PERSISTED')),false);
 await p.locator('#sc-mode').selectOption('scout');A.equal(await p.locator('#sc-peer').isEnabled(),true);A.equal(await p.locator('[data-settings-action=save-mode]').isDisabled(),true);await p.locator('#sc-peer').selectOption('00:11:22:33:44:55');await act('save-mode');await act('confirm-no');A.equal(await p.locator('#sc-mode').inputValue(),'junction');A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='mode').length),0);
 await p.locator('#sc-mode').selectOption('scout');await p.locator('#sc-peer').selectOption('00:11:22:33:44:55');await act('save-mode');await act('confirm-yes');await p.waitForFunction(()=>window.settingsHarness.data.mode==='scout');
 await p.locator('#sc-auto').waitFor();A.equal(await p.locator('#sc-auto').isChecked(),true);await p.locator('#sc-auto').uncheck();await p.waitForFunction(()=>!window.settingsHarness.data.auto);A.equal(await p.locator('#sc-key').count(),0);A.equal(await p.getByRole('heading',{name:'Approved tablets'}).count(),0);
 await p.locator('#sc-auto').check();await act('confirm-no');A.equal(await p.locator('#sc-auto').isChecked(),false);A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='auto').length),1);
 await p.locator('#sc-auto').check();await act('confirm-yes');await p.waitForFunction(()=>window.settingsHarness.data.auto);
 await p.locator('#sc-auto').uncheck();await p.waitForFunction(()=>!window.settingsHarness.data.auto);
 await p.keyboard.press('Escape');A.equal(await p.getByRole('dialog').count(),0);
 A.equal(await p.locator('#sync-more').count(),0);await p.locator('#sync-settings').click();A.equal(await p.getByRole('heading',{name:'Files & backup',exact:true}).count(),1);A.equal(await p.getByRole('heading',{name:'Display'}).count(),1);await close();
 await p.setViewportSize({width:600,height:960});if(process.env.SCOUT_EVIDENCE)await p.screenshot({path:process.env.SCOUT_EVIDENCE+'/header-narrow.png'});
 await open();await ready();A.equal(await p.evaluate(()=>document.querySelector('.settingscontainer').scrollWidth>document.querySelector('.settingscontainer').clientWidth),false);
 A.deepEqual(await p.locator('[data-settings-group]').evaluateAll(es=>es.slice().sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top).map(e=>e.dataset.settingsGroup)),['identity','connections','display','event','files','advanced','about','offline']);if(process.env.SCOUT_EVIDENCE)await p.screenshot({path:process.env.SCOUT_EVIDENCE+'/settings-narrow.png'});
 await p.locator('#sc-mode').selectOption('junction');A.equal(await p.locator('#sc-peer').isDisabled(),true);
 await act('save-mode');await act('confirm-yes');await p.waitForFunction(()=>window.settingsHarness.data.mode==='junction');
 A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='approval').length),1,'changing Junction mode never applies new approvals');
 // Full reset is a separate self-only native command; typed guard/cancel remain in app.
 await p.locator('#sc-name').fill('ASYNC TEST');await close();A.equal(await p.getByRole('dialog',{name:'Settings'}).count(),1);await p.waitForFunction(()=>window.settingsHarness.data.name==='ASYNC TEST');await p.getByRole('dialog',{name:'Settings'}).waitFor({state:'hidden'});await open();await ready();A.equal(await p.locator('#sc-name').inputValue(),'ASYNC TEST');
 const reset=p.locator('[data-settings-details="reset-app"]');
 await reset.locator('summary').click();A.equal(await p.getByRole('button',{name:'Reset application',exact:true}).isDisabled(),true);
 await p.locator('#sc-reset-app').fill('reset');A.equal(await p.getByRole('button',{name:'Reset application',exact:true}).isDisabled(),true);
 await p.locator('#sc-reset-app').fill('RESET');A.equal(await p.getByRole('button',{name:'Reset application',exact:true}).isEnabled(),true);
 await reset.locator('summary').click();A.equal(await p.locator('#sc-reset-app').inputValue(),'');A.equal(await p.evaluate(()=>window.settingsHarness.commands.some(m=>m.settings==='reset-app')),false);
 await reset.locator('summary').click();await p.locator('#sc-reset-app').fill('RESET');await p.getByRole('button',{name:'Reset application',exact:true}).click();
 await p.waitForFunction(()=>window.settingsHarness.commands.some(m=>m.settings==='reset-app'&&m.confirmation==='RESET'));
 A.equal(await p.evaluate(()=>window.settingsHarness.commands.filter(m=>m.settings==='reset-app').length),1);
 const about=p.locator('[data-settings-group="about"]');A.equal(await about.locator('details').count(),1);await about.locator('summary').click();A.match(await about.innerText(),/GNU GENERAL PUBLIC LICENSE/);
 await p.setViewportSize({width:384,height:800});A.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await close();
 A.deepEqual(errors,[]);console.log('PASS styled bundled Settings: native scope, identity, approval confirmation, role gating, automatic save and validation, snapshot/failure preservation, no live bridge, key nonpersistence, narrow responsive layouts.');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
