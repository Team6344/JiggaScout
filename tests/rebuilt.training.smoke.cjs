/* SPDX-License-Identifier: GPL-3.0-only. Team 6344.
 * Actual six browser views and real app bridge; simulated transport only.
 * All report values are fictional and remain in ephemeral browser storage. */
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 const pages=[],errors=[],base=new Map(),slots=['R1','R2','R3','B1','B2','B3'];let deltaFrames=0;
 try{
 for(let i=0;i<6;i++){
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});
  await ctx.route('http://127.0.0.1:8766/**',async route=>{const name=new URL(route.request().url()).pathname.slice(1)||'index.html';await route.fulfill({path:path.join(__dirname,'../www',name)});});
  const p=await ctx.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto('http://127.0.0.1:8766');
  A.equal(await p.locator('#releasebadge').innerText(),'v2027.1.0');
  await p.evaluate(i=>window.JiggaScoutStatus({role:i===0?'junction':'scout',tablet:'Training '+i,links:{},connected:i>0}),i);
  await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await p.locator('#event').fill('2026 REBUILT PRACTICE');await p.locator('#scoutname').fill('TEST-'+i);
  await p.locator('#setupslot').selectOption(slots[i]);await p.getByRole('button',{name:'Save device assignment'}).click();
  const backup=await p.evaluate(()=>JiggaScoutBackup());
  A.equal(backup.records.filter(r=>JSON.parse(r.key)[0]==='form').length,i===0?1:0);
 }
 const [hub,...scouts]=pages;
 A.match(await hub.locator('#formname').inputValue(),/REBUILT.*Student training/);
 const initial=await hub.evaluate(()=>JiggaScoutBackup().records.find(r=>JSON.parse(r.key)[0]==='form'));
 A.equal(initial.value.fields.length,18);
 const fixture=fs.readFileSync(path.join(__dirname,'../docs/examples/JiggaScout-REBUILT-Belleville-Practice-Lineups.csv'));
 await hub.locator('#schedulefile').setInputFiles({name:'Belleville.csv',mimeType:'text/csv',buffer:fixture});
 await hub.getByText('Imported 3 match lineups; 0 unchanged.').waitFor();
 for(const p of pages)await p.getByRole('button',{name:'Scout match',exact:true}).click();
 await hub.getByRole('button',{name:'Activate match'}).click();
 async function exchange(scout,force=false){
  const cap=async p=>p.evaluate(()=>JiggaScoutPeerCapture()),[h,s]=await Promise.all([cap(hub),cap(scout)]);
  A.ok(h.ok,h.error);A.ok(s.ok,s.error);
  const prev=base.get(scout);
  async function transport(sender,receiver,snapshot,previous){
   if(force||!previous)return snapshot;
   const delta=await sender.evaluate(({previous,snapshot})=>JiggaScoutPeerDelta(previous,snapshot),{previous,snapshot});
   A.ok(delta.ok,delta.error);
   const reconstructed=await receiver.evaluate(({previous,d})=>JiggaScoutPeerRebuild(previous,d),{previous,d:delta.value});
   A.ok(reconstructed.ok,reconstructed.error);A.deepEqual(reconstructed.value,snapshot);deltaFrames++;return reconstructed.value;
  }
  const rh=await transport(hub,scout,h.value,prev?.h),rs=await transport(scout,hub,s.value,prev?.s);
  const plan=async(p,l,r)=>p.evaluate(({l,r,resolver})=>JiggaScoutPeerPlan(l,r,{},resolver),{l,r,resolver:s.value.deviceId});
  const [hs,ss]=await Promise.all([plan(hub,h.value,rs),plan(scout,s.value,rh)]);
  A.ok(hs.ok,hs.error);A.ok(ss.ok,ss.error);A.equal(hs.value.conflicts.length,0);A.equal(ss.value.conflicts.length,0);
  const apply=async(p,old,next)=>p.evaluate(({old,next})=>JiggaScoutPeerApplyLive(old,next,true),{old,next});
  const a=await apply(scout,s.value,ss.value.state),b=await apply(hub,h.value,hs.value.state);A.ok(a.ok,a.error);A.ok(b.ok,b.error);A.equal(a.value.revision,b.value.revision);
  base.set(scout,{h:hs.value.state,s:ss.value.state});await new Promise(r=>setTimeout(r,80));
 }
 for(const p of scouts)await exchange(p);
 for(const p of scouts)await exchange(p);
 for(const [i,p] of pages.entries()){
  A.match(await p.locator('.alliance h2').innerText(),new RegExp('Q1.*'+[9735,7220,4395,6618,5067,6344][i]));
  A.equal(await p.locator('.observation-field').count(),18);
  const click=sel=>p.locator(sel).click();
  if(i===1) await click('[data-zero="rb26-auto-fuel"]');
  else if(i===2)await click('[data-unknown="rb26-auto-fuel"]');
  else{await click('[data-count="rb26-auto-fuel"][data-step="10"]');await click('[data-count="rb26-auto-fuel"][data-step="5"]');await click('[data-count="rb26-auto-fuel"][data-step="-1"]');A.equal(await p.locator('#count-rb26-auto-fuel').innerText(),'14');}
  await click('[data-bool="rb26-auto-leave"][data-value="true"]');await click('[data-bool="rb26-auto-climb"][data-value="false"]');
  const fuelIds=['rb26-transition-fuel','rb26-shift1-fuel','rb26-shift2-fuel','rb26-shift3-fuel','rb26-shift4-fuel','rb26-end-fuel'];
  for(const [n,id] of fuelIds.entries()){
   // Count each phase separately; never use a combined teleop counter.
   const step=async value=>click('[data-count="'+id+'"][data-step="'+value+'"]');
   await step(10);await step(5);await step(-5);await step(-10);
   for(let k=0;k<=n;k++)await step(5);
   await step(1);await step(-1);
   A.equal(await p.locator('#count-'+id).innerText(),String(5*(n+1)));
  }
  if(i===1)await click('[data-zero="rb26-shift2-fuel"]');
  if(i===2)await click('[data-unknown="rb26-shift3-fuel"]');
  A.equal(await p.locator('#count-rb26-tele-fuel').count(),0);
  await click('[data-count="rb26-cycles"][data-step="1"]');
  for(const [id,v] of [['rb26-feeding','Occasional'],['rb26-crossing','Both'],['rb26-pickup','Mixed'],['rb26-climb','None'],['rb26-defense','Not played'],['rb26-reliability','Reliable'],['rb26-confidence','Approximate']])await p.locator('[data-answer="'+id+'"]').selectOption(v);
  await click('[data-bool="rb26-climb-attempt"][data-value="false"]');
  A.equal(await p.locator('[data-field-status="recorded"]').count(),18);
  await p.getByRole('button',{name:'Submit observation'}).click();await p.getByRole('heading',{name:'Report submitted'}).waitFor();
 }
 for(const p of scouts)await exchange(p);
 for(const p of scouts)await exchange(p);
 for(const p of pages)A.equal(await p.locator('body').getAttribute('data-observation'),'saved');
 // Exercise the actual export path using the browser download, not an implementation mock.
 await hub.getByRole('button',{name:'Junction results',exact:true}).click();
 const dlPromise=hub.waitForEvent('download');
 await hub.getByRole('button',{name:'Export to JiggaGrid',exact:true}).click();
 const dl=await dlPromise;A.equal(dl.suggestedFilename(),'jiggascout-grid-snapshot.json');
 const transferred=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
 A.equal(transferred.format,'org.team6344.jigga.scouting');A.equal(transferred.eventCode,'2026 REBUILT PRACTICE');
 A.equal(transferred.reports.length,6);A.equal(transferred.reports.find(r=>r.station==='R2').answers['rb26-auto-fuel'],0);
 A.equal(transferred.reports.find(r=>r.station==='R3').answers['rb26-auto-fuel'],null);
 A.ok(transferred.reports.every(r=>r.form.fields.length===18&&r.form.revision===initial.rev));
 A.doesNotMatch(JSON.stringify(transferred),/TEST-[0-5]|Training [0-5]|savedAt|deviceId|ancestors|receipt/);
 if(process.env.SCOUT_EXPORT_FIXTURE)fs.writeFileSync(process.env.SCOUT_EXPORT_FIXTURE,JSON.stringify(transferred));
 A.equal((await scouts[0].evaluate(()=>JiggaScoutGridExport())).ok,false);
 // Legacy live-bridge messages cannot reach a transport. The native file export still dispatches.
 await hub.evaluate(()=>{
  const c=new MessageChannel();window.bridgeReplies=[];window.bridgeNativePort=c.port1;
  c.port1.onmessage=e=>{try{window.bridgeReplies.push(JSON.parse(e.data))}catch{window.bridgeReplies.push(e.data)}};
  window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[c.port2]}));
 });
 await hub.getByRole('button',{name:'Export to JiggaGrid',exact:true}).click();
 await hub.waitForFunction(()=>window.bridgeReplies.includes('export:grid-snapshot'));
 A.equal(await hub.getByRole('button',{name:'Live Grid bridge (Lab)',exact:true}).count(),0);
 await hub.evaluate(()=>window.bridgeNativePort.postMessage(JSON.stringify({bridge:'request',id:'legacy',action:'offer',eventCode:'2026 REBUILT PRACTICE'})));
 await hub.waitForTimeout(100);
 A.equal(await hub.evaluate(()=>window.bridgeReplies.some(x=>x?.bridge)),false);
 await hub.getByRole('button',{name:'Scout match',exact:true}).click();
 const confirmed=await hub.evaluate(()=>JiggaScoutBackup().records.filter(r=>JSON.parse(r.key)[0]==='observation'));
 A.equal(confirmed.length,6);
 A.equal(confirmed.find(r=>JSON.parse(r.key)[3]==='R2').value.answers['rb26-auto-fuel'],0);
 A.equal(confirmed.find(r=>JSON.parse(r.key)[3]==='R3').value.answers['rb26-auto-fuel'],null);
 A.ok(confirmed.find(r=>JSON.parse(r.key)[3]==='R3').value.answered.includes('rb26-auto-fuel'));
 const hubReport=confirmed.find(r=>JSON.parse(r.key)[3]==='R1').value.answers;
 A.deepEqual(['rb26-transition-fuel','rb26-shift1-fuel','rb26-shift2-fuel','rb26-shift3-fuel','rb26-shift4-fuel','rb26-end-fuel'].map(k=>hubReport[k]),[5,10,15,20,25,30]);
 A.equal(confirmed.find(r=>JSON.parse(r.key)[3]==='R2').value.answers['rb26-shift2-fuel'],0);
 const unknownShift=confirmed.find(r=>JSON.parse(r.key)[3]==='R3').value;
 A.equal(unknownShift.answers['rb26-shift3-fuel'],null);A.ok(unknownShift.answered.includes('rb26-shift3-fuel'));
 await hub.locator('[data-review-slot="R2"]').click();await hub.locator('#reject-reason').fill('TEST: verify estimated auto fuel');
 await hub.getByRole('button',{name:'Return report to scout'}).click();await exchange(scouts[0]);
 const returned=await hub.evaluate(()=>JiggaScoutGridExport());A.ok(returned.ok);A.equal(returned.value.reports.length,5);A.ok(!returned.value.reports.some(r=>r.station==='R2'));

 if(process.env.SCOUT_EXPORT_FIXTURE)fs.writeFileSync(process.env.SCOUT_EXPORT_FIXTURE+'.rejected.json',JSON.stringify(returned.value));

 A.match(await scouts[0].locator('.returned-warning').innerText(),/verify estimated auto fuel/);
 await scouts[0].locator('[data-count="rb26-auto-fuel"][data-step="5"]').click();await scouts[0].getByRole('button',{name:'Submit observation'}).click();
 await exchange(scouts[0]);await hub.waitForFunction(()=>document.body.dataset.observation==='saved');
 const corrected=await hub.evaluate(()=>JiggaScoutGridExport());A.ok(corrected.ok);A.equal(corrected.value.reports.length,6);A.equal(corrected.value.reports.find(r=>r.station==='R2').answers['rb26-auto-fuel'],5);
 if(process.env.SCOUT_EXPORT_FIXTURE)fs.writeFileSync(process.env.SCOUT_EXPORT_FIXTURE+'.corrected.json',JSON.stringify(corrected.value));

 await hub.locator('#next-match').click();for(const p of scouts)await exchange(p);
 for(const [i,p] of pages.entries()){A.match(await p.locator('.alliance h2').innerText(),new RegExp('Q8.*'+[6344,4391,6120,4395,11505,3098][i]));A.equal(await p.locator('#count-rb26-auto-fuel').innerText(),'–');}
 await hub.getByRole('button',{name:'Advance anyway…'}).click();for(const p of scouts)await exchange(p);
 for(const [i,p] of pages.entries())A.match(await p.locator('.alliance h2').innerText(),new RegExp('Q16.*'+[6344,5708,7247,6120,5053,7220][i]));
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960],[384,800]]){
  await hub.setViewportSize({width,height});A.equal(await hub.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+width);
 }
 await hub.evaluate(()=>JiggaScoutStatus({role:'scout',tablet:'Synthetic role change',links:{},connected:false}));
 A.equal((await hub.evaluate(()=>JiggaScoutGridExport())).ok,false); // no longer owning Junction
 A.match(await hub.evaluate(()=>JiggaScoutCSV()),/Shift 1 fuel scored/);A.deepEqual(errors,[]);A.ok(deltaFrames>15);
 console.log('Production REBUILT training: default Junction form, six station lineups, seven distinct phase fuel estimates and ±1/5/10 batch controls, explicit zero/unobserved, receipts, rejection/resubmit, match Q1/Q8/Q16 progression, downloaded confirmed Grid snapshot, file-only native picker dispatch, retired live bridge rejection, verified 6/5/6 reports, five layouts passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
