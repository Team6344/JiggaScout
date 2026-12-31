/* SPDX-License-Identifier: GPL-3.0-only. Actual bundled Scout UI, mocked peer state/port, no RF. */
const A=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright'),M=require('../www/model.js');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 const origin='https://appassets.androidplatform.net',E='2026 PRACTICE',S='scout-test02';
 const errors=[];
 async function page(seed=null){
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});
  await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin||!u.pathname.startsWith('/app/'))return route.abort();return route.fulfill({path:path.join(__dirname,'../www',u.pathname.slice(5)||'index.html')})});
  await ctx.addInitScript(({seed,event,device})=>{if(window.top!==window)return;
   if(seed&&!localStorage.getItem('jiggascout-state-v1')){localStorage.setItem('jiggascout-state-v1',JSON.stringify(seed));localStorage.setItem('jiggascout-local-v1',JSON.stringify({event,match:'Q1',slot:'R2',scout:'SYNTHETIC SCOUT',touch:'standard'}));}
   window.JiggaScoutNativeStatus={role:seed?'scout':'junction',tablet:seed?'Practice Scout #B2':'Practice Junction #A1',links:{},connected:false,toolbar:{status:'Waiting',details:'Synthetic details',sync:'Sync'}};
  },{seed,event:E,device:S});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/app/index.html');return p;
 }
 try{
  const p=await page();let mode='accept';
  p.on('dialog',d=>{if(mode==='cancel'){d.dismiss();return}if(d.type()==='prompt')d.accept(mode==='wrong'?'WRONG':'RESET');else d.accept()});
  await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await p.locator('#event').fill(E);await p.locator('#scoutname').fill('SYNTHETIC OWNER');await p.getByRole('button',{name:'Save device assignment'}).click();
  A.match(await p.getByText('This tablet',{exact:true}).locator('..').innerText(),/Practice Junction #A1[\s\S]*Central Junction.*Red 1/);
  // Actual native-style port opens Settings, identity and file menu via existing control dispatch.
  await p.evaluate(()=>{
   const c=new MessageChannel(),messages=[];c.port1.onmessage=e=>messages.push(e.data);window.resetHarness={messages,port:c.port1};
   window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[c.port2]}));
  });
  await p.locator('#sync-settings').click();await p.waitForFunction(()=>window.resetHarness.messages.includes(JSON.stringify({settings:'snapshot'})));
  A.equal(await p.locator('#sync-settings').innerText(),'Settings');await p.getByRole('dialog',{name:'Settings'}).waitFor();await p.getByRole('button',{name:'Close',exact:true}).click();
  await p.getByRole('button',{name:'Scout match',exact:true}).click();await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await p.getByRole('button',{name:'Tablet identity & name',exact:true}).click();await p.waitForFunction(()=>window.resetHarness.messages.filter(x=>x===JSON.stringify({settings:'snapshot'})).length>=2);await p.getByRole('dialog',{name:'Settings'}).waitFor();await p.getByRole('button',{name:'Close',exact:true}).click();
  const csv='match,red1,red2,red3,blue1,blue2,blue3\nQ1,101,102,103,104,105,106\nQ2,111,112,113,114,115,116';
  const importFile=async()=>{await p.locator('#schedulefile').setInputFiles({name:'schedule.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await p.getByText(/Imported 2 match lineups/).waitFor()};
  await importFile();
  const initial=await p.evaluate(()=>JiggaScoutBackup().records);
  const clear=p.locator('[data-event-reset=matches]'),reset=p.locator('[data-event-reset=observations]');
  await clear.locator('summary').click();A.equal(await clear.getByRole('button',{name:'Clear matches only',exact:true}).isDisabled(),true);
  await clear.locator('input').fill('WRONG');A.equal(await clear.getByRole('button',{name:'Clear matches only',exact:true}).isDisabled(),true);await clear.getByRole('button',{name:'Cancel',exact:true}).click();
  A.deepEqual(await p.evaluate(()=>JiggaScoutBackup().records),initial);
  await clear.locator('summary').click();await clear.locator('input').fill('CLEAR');await clear.getByRole('button',{name:'Clear matches only',exact:true}).click();
  await p.getByText(/Cleared 2 match lineups/).waitFor();
  A.equal(await p.evaluate(event=>JiggaScoutBackup().records.filter(r=>!r.deleted&&JSON.parse(r.key)[1]===event&&JSON.parse(r.key)[0]==='lineup').length,E),0);
  const firstEpoch=await p.evaluate(event=>JiggaScoutBackup().records.find(r=>r.key===ScoutModel.resetKey(event)).value.epoch,E);
  await importFile();A.equal(await p.evaluate(event=>JiggaScoutBackup().records.find(r=>r.key===ScoutModel.lineupKey(event,'Q1')).epoch,E),firstEpoch);
  await p.getByRole('button',{name:'Scout match',exact:true}).click();await p.getByRole('button',{name:'Activate match'}).click();
  // Simulated incoming peer's assigned station and complete observation.
  const injected=await p.evaluate(({event,scout})=>{
   const cap=JiggaScoutPeerCapture();if(!cap.ok)return cap;
   const m=ScoutModel,s=m.wireUnpack(cap.value),active=m.live(s,m.activeKey(event)).value,form=m.live(s,m.formKey(event)).value;
   let next=m.write(s,m.assignmentKey(event,scout),{slot:'R2',role:'scout',tablet:'Practice Scout #B2',scout:'SYNTHETIC SCOUT'});
   next=m.write(next,m.observationKey(event,'Q1','R2'),{team:'102',scout:'SYNTHETIC SCOUT',device:scout,form,formVersion:active.formVersion,answers:Object.fromEntries(form.fields.map(f=>[f.id,null])),answered:form.fields.map(f=>f.id),notes:'Synthetic',savedAt:'2026-12-29T00:00:00.000Z',submitted:true});
   return JiggaScoutPeerApplyLive(cap.value,m.wirePack(next),true);
  },{event:E,scout:S});A.ok(injected.ok,injected.error);
  const nonempty=await p.evaluate(()=>JiggaScoutGridExport());A.ok(nonempty.ok);A.equal(nonempty.value.reports.length,1);
  await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await clear.locator('summary').click();await clear.locator('input').fill('CLEAR');await clear.getByRole('button',{name:'Clear matches only',exact:true}).click();await p.getByText(/Saved observations exist/).waitFor();
  A.equal((await p.evaluate(()=>JiggaScoutGridExport())).value.reports.length,1);
  const assigned=await p.evaluate(()=>JiggaScoutTabletAssignments());A.ok(assigned.ok);A.equal(assigned.value.assignments.find(x=>x.device===S).slot,'R2');
  // Assigned Scout without a currently approved link can be explicitly released;
  // observations remain saved. The revoked tablet won't re-register on status alone.
  await p.getByRole('button',{name:'Release station…',exact:true}).click();await p.getByText(/Station released/).waitFor();
  const releasedState=await p.evaluate(()=>JiggaScoutBackup());
  A.equal(releasedState.records.find(r=>r.key===M.observationKey(E,'Q1','R2')).deleted,false);
  A.equal(releasedState.records.find(r=>r.key===M.assignmentKey(E,S)).deleted,true);
  const scoutSeed=M.pack({format:M.FORMAT,deviceId:S,records:releasedState.records});
  const sp=await page(scoutSeed);sp.on('dialog',d=>d.accept());
  await sp.evaluate(()=>JiggaScoutStatus({role:'scout',tablet:'Renamed Scout #B2',links:{},connected:false}));
  A.equal(await sp.evaluate(({event,scout})=>JiggaScoutBackup().records.find(r=>r.key===ScoutModel.assignmentKey(event,scout)).deleted,{event:E,scout:S}),true);
  await sp.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  A.equal(await sp.getByRole('button',{name:'Clear matches only',exact:true}).count(),0);
  await sp.getByRole('button',{name:'Save device assignment'}).click();
  A.equal(await sp.evaluate(({event,scout})=>JiggaScoutBackup().records.find(r=>r.key===ScoutModel.assignmentKey(event,scout)).deleted,{event:E,scout:S}),false);
  await p.evaluate(({event,epoch})=>{localStorage.setItem(JSON.stringify(['scout-draft-v4',event,'Q1','R1',epoch]),'{}');localStorage.setItem(JSON.stringify(['scout-draft-v4','OTHER EVENT','Q1','R1']),'{}')},{event:E,epoch:firstEpoch});
  const beforeReset=await p.evaluate(()=>JiggaScoutBackup().records);
  await reset.locator('summary').click();await reset.locator('input').fill('WRONG');A.equal(await reset.getByRole('button',{name:'Reset matches and observations',exact:true}).isDisabled(),true);await reset.getByRole('button',{name:'Cancel',exact:true}).click();
  A.deepEqual(await p.evaluate(()=>JiggaScoutBackup().records),beforeReset);
  mode='accept';await reset.locator('summary').click();await reset.locator('input').fill('RESET');await reset.getByRole('button',{name:'Reset matches and observations',exact:true}).click();
  await p.getByText(/Cleared 2 match lineups and 1 observations/).waitFor();
  const after=await p.evaluate(()=>JiggaScoutBackup().records);
  A.equal(after.filter(r=>!r.deleted&&['lineup','observation','receipt','active','started'].includes(JSON.parse(r.key)[0])).length,0);
  A.notEqual(after.find(r=>r.key===M.resetKey(E)).value.epoch,firstEpoch);
  A.equal(await p.evaluate(event=>Object.keys(localStorage).filter(k=>{try{const v=JSON.parse(k);return v[0]==='scout-draft-v4'&&v[1]===event}catch{return false}}).length,E),0);
  A.equal(await p.evaluate(()=>localStorage.getItem(JSON.stringify(['scout-draft-v4','OTHER EVENT','Q1','R1']))),'{}');
  await p.getByRole('button',{name:'Junction results',exact:true}).click();
  A.equal(await p.getByRole('button',{name:'Export to JiggaGrid',exact:true}).count(),1);A.equal((await p.evaluate(()=>JiggaScoutGridExport())).value.reports.length,0);
  A.equal(await p.getByRole('button',{name:'Live Grid bridge (Lab)',exact:true}).count(),0);
  A.deepEqual(errors,[]);
  console.log('PASS actual UI: explicit reset/cancel/typed guard, epoch reimport, own role identity, release station + deliberate reassign, draft scope, empty live/manual export, Settings dispatch; no RF');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
