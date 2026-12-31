const fs=require('node:fs'),path=require('node:path');const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 const pages=[],errors=[];
 try{
 for(let i=0;i<6;i++){
  const context=await browser.newContext({viewport:{width:1280,height:800}});
  await context.route('http://127.0.0.1:8766/**',async route=>{let name=new URL(route.request().url()).pathname.slice(1)||'index.html';await route.fulfill({path:path.join(__dirname,'../www',name)});});
  const p=await context.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto('http://127.0.0.1:8766');
  await p.evaluate(i=>window.JiggaScoutStatus({role:i===0?'junction':'scout',tablet:'Tablet '+i,links:{},connected:i>0}),i);
  assert.equal(await p.locator('#releasebadge').innerText(),'v2027.1.0');
  await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await p.locator('#event').fill('2027 TEST');await p.locator('#scoutname').fill('Scout '+i);
  await p.locator('#setupslot').selectOption(['R1','R2','R3','B1','B2','B3'][i]);
  await p.getByRole('button',{name:'Save device assignment'}).click();
 }
 const [hub,...scouts]=pages;
 await hub.locator('#touchsize').selectOption('extra-large');
 assert.match(await hub.locator('#formname').inputValue(),/REBUILT.*Student training/);
 assert.ok((await hub.evaluate(()=>window.JiggaScoutBackup())).records.some(r=>JSON.parse(r.key)[0]==='form'&&r.value.name.includes('Student training')));
 await hub.locator('#templatechoice').selectOption('reefscape2025');await hub.getByRole('button',{name:'Load template to edit'}).click();assert.match(await hub.locator('#formname').inputValue(),/REEFSCAPE/);await hub.getByRole('button',{name:'Save game form'}).click();
 await hub.locator('#templatechoice').selectOption('rebuilt2026');await hub.getByRole('button',{name:'Load template to edit'}).click();assert.match(await hub.locator('#formname').inputValue(),/REBUILT/);await hub.getByRole('button',{name:'Save game form'}).click();
 await hub.locator('#templatechoice').selectOption('generic');await hub.getByRole('button',{name:'Load template to edit'}).click();await hub.getByRole('button',{name:'Save game form'}).click();
 await hub.locator('#schedulefile').setInputFiles({name:'lineups.csv',mimeType:'text/csv',buffer:Buffer.from('match,red1,red2,red3,blue1,blue2,blue3\nQ1,6344,254,1678,118,2056,1323\nQ2,254,6344,1678,2056,118,1323\nQ3,1678,254,6344,2056,118,1323')});
 await hub.getByText('Imported 3 match lineups; 0 unchanged.').waitFor();
 for(const p of pages)await p.getByRole('button',{name:'Scout match'}).click();
 await hub.getByRole('button',{name:'Activate match'}).click();
 const acknowledged=new Map();let deltas=0;
 async function exchange(a,b,force=false){
  const cap=async p=>p.evaluate(()=>window.JiggaScoutPeerCapture());
  const [aa,bb]=await Promise.all([cap(a),cap(b)]);assert.ok(aa.ok,aa.error);assert.ok(bb.ok,bb.error);
  const prior=acknowledged.get(b);
  async function transport(sender,receiver,value,previous){
   if(force||!previous)return value;
   const delta=await sender.evaluate(({previous,value})=>window.JiggaScoutPeerDelta(previous,value),{previous,value});
   assert.ok(delta.ok,delta.error);
   const reconstructed=await receiver.evaluate(({previous,delta})=>window.JiggaScoutPeerRebuild(previous,delta),{previous,delta:delta.value});
   assert.ok(reconstructed.ok,reconstructed.error);assert.deepEqual(reconstructed.value,value);deltas++;return reconstructed.value;
  }
  const incomingHub=await transport(a,b,aa.value,prior?.hub),incomingScout=await transport(b,a,bb.value,prior?.scout);
  const merge=async(p,x,y)=>p.evaluate(({x,y,resolver})=>window.JiggaScoutPeerPlan(x,y,{},resolver),{x,y,resolver:aa.value.deviceId});
  const [toScout,toHub]=await Promise.all([merge(b,bb.value,incomingHub),merge(a,aa.value,incomingScout)]);
  assert.ok(toScout.ok,JSON.stringify(toScout));assert.ok(toHub.ok,JSON.stringify(toHub));
  assert.equal(toScout.value.conflicts.length,0);assert.equal(toHub.value.conflicts.length,0);
  const apply=async(p,x,proposed)=>p.evaluate(({x,proposed})=>window.JiggaScoutPeerApplyLive(x,proposed,true),{x,proposed});
  const r=await apply(b,bb.value,toScout.value.state);assert.ok(r.ok,JSON.stringify(r));const q=await apply(a,aa.value,toHub.value.state);assert.ok(q.ok,JSON.stringify(q));
  assert.equal(r.value.revision,q.value.revision);
  acknowledged.set(b,{hub:toHub.value.state,scout:toScout.value.state});
  await new Promise(r=>setTimeout(r,140));
 }
 for(const p of scouts)await exchange(hub,p);
 for(const p of scouts)await exchange(hub,p);
 assert.match(await hub.locator('#station-dashboard').innerText(),/Tablet 5/);
 for(const [i,p] of pages.entries()){assert.match(await p.locator('.alliance h2').innerText(),new RegExp('Q1.*'+[6344,254,1678,118,2056,1323][i]));assert.equal(await p.locator('body').getAttribute('data-observation'),'neutral');}
 assert.equal(await scouts[0].locator('#card-auto-action').getAttribute('data-field-status'),'untouched');
 await scouts[0].getByRole('button',{name:'Submit observation'}).click();
 assert.equal(await scouts[0].locator('[data-field-status="missing"]').count(),5);
 assert.match(await scouts[0].locator('#validation-summary').innerText(),/5 required fields/);
 assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'neutral');
 assert.equal(await scouts[0].evaluate(()=>window.JiggaScoutBackup().records.filter(r=>JSON.parse(r.key)[0]==='observation').length),0);
 await scouts[0].locator('[data-count="auto-action"][data-step="1"]').click();assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'pending');
 await exchange(hub,scouts[0]);assert.equal(await hub.locator('body').getAttribute('data-observation'),'pending');
 assert.equal(await hub.locator('#next-match').isDisabled(),true);
 acknowledged.delete(scouts[0]);await scouts[0].reload();await scouts[0].evaluate(()=>window.JiggaScoutStatus({role:'scout',tablet:'Tablet 1',links:{},connected:true}));
 assert.equal(await scouts[0].locator('#count-auto-action').innerText(),'1');
 assert.equal(await scouts[0].locator('#card-auto-action').getAttribute('data-field-status'),'recorded');
 assert.equal(await scouts[0].locator('[data-field-status="missing"]').count(),4);
 await scouts[0].locator('[data-answer="defense"]').selectOption('High');
 assert.equal(await scouts[0].locator('#card-defense').getAttribute('data-field-status'),'recorded');
 await scouts[0].locator('[data-answer="defense"]').selectOption('');
 assert.equal(await scouts[0].locator('#card-defense').getAttribute('data-field-status'),'missing');
 for(const p of pages){
  await p.locator('[data-zero="auto-action"]').click();await p.locator('[data-unknown="teleop-action"]').click();
  await p.locator('[data-bool="endgame-success"][data-value="false"]').click();await p.locator('[data-answer="defense"]').selectOption('High');
  await p.locator('[data-unknown="reliability"]').click();
  assert.equal(await p.locator('[data-field-status="recorded"]').count(),5);
  assert.equal(await p.locator('[data-field-status="missing"]').count(),0);
  assert.match(await p.locator('#field-reliability').innerText(),/Not observed/);
  await p.getByRole('button',{name:'Submit observation'}).click();
  await p.getByRole('heading',{name:'Report submitted'}).waitFor();
  assert.equal(await p.locator('body').getAttribute('data-observation'),p===hub?'junction-waiting':'pending');
 }
 await exchange(hub,scouts[0]);await exchange(hub,scouts[0]);
 assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'saved');
 assert.equal(await hub.locator('body').getAttribute('data-observation'),'junction-waiting');
 assert.equal(await scouts[1].locator('body').getAttribute('data-observation'),'pending');
 assert.equal(await hub.locator('#next-match').isDisabled(),true);
 assert.equal(await hub.evaluate(()=>getComputedStyle(document.body,'::after').borderColor),'rgb(142, 184, 255)');
 assert.equal(await scouts[0].evaluate(()=>getComputedStyle(document.body,'::after').borderColor),'rgb(85, 220, 160)');
 for(const p of scouts.slice(1))await exchange(hub,p);
 await hub.waitForFunction(()=>document.body.dataset.observation==='saved');
 assert.match(await hub.locator('#station-dashboard').innerText(),/6\/6 received/);
 for(const p of scouts)await exchange(hub,p);
 for(const p of pages)assert.equal(await p.locator('body').getAttribute('data-observation'),'saved');
 assert.equal(await scouts[0].locator('[data-review-slot]').count(),0);
 await hub.locator('[data-review-slot="R2"]').click();
 assert.match(await hub.locator('#review-panel').innerText(),/Team 254/);
 assert.match(await hub.locator('#review-panel').innerText(),/Successful game actions/);
 await hub.locator('#reject-reason').fill('Please verify the autonomous count.');
 await hub.getByRole('button',{name:'Return report to scout'}).click();
 assert.equal(await hub.locator('body').getAttribute('data-observation'),'junction-waiting');
 assert.match(await hub.locator('#station-dashboard').innerText(),/Returned/);
 assert.match(await hub.locator('#station-dashboard').innerText(),/5\/6 received/);
 await hub.getByRole('button',{name:'Junction results'}).click();
 assert.match(await hub.locator('main').innerText(),/5 confirmed reports/);
 const rejectedRow=hub.locator('[data-team-summary="254"]');assert.match(await rejectedRow.innerText(),/0\/3.*returned/s);
 await rejectedRow.click();assert.match(await hub.locator('main').innerText(),/0 confirmed · 1 returned/);
 await hub.getByRole('button',{name:'Scout match'}).click();

 await exchange(hub,scouts[0]);
 assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'pending');
 assert.match(await scouts[0].locator('.returned-warning').innerText(),/verify the autonomous count/);
 assert.equal(await scouts[0].locator('#count-auto-action').innerText(),'0');
 assert.equal(await scouts[0].locator('[data-field-status="recorded"]').count(),5);
 acknowledged.delete(scouts[0]);await scouts[0].reload();await scouts[0].evaluate(()=>window.JiggaScoutStatus({role:'scout',tablet:'Tablet 1',links:{},connected:true}));
 assert.match(await scouts[0].locator('.returned-warning').innerText(),/verify the autonomous count/);
 await scouts[0].locator('[data-count="auto-action"][data-step="1"]').click();
 await scouts[0].getByRole('button',{name:'Submit observation'}).click();
 assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'pending');
 await exchange(hub,scouts[0]);await exchange(hub,scouts[0]);
 assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'saved');
 assert.equal(await hub.locator('body').getAttribute('data-observation'),'saved');
 assert.equal(await scouts[0].locator('.returned-warning').count(),0);
 assert.equal(await hub.evaluate(()=>window.JiggaScoutBackup().records.filter(r=>JSON.parse(r.key)[0]==='rejection').length),1);
 await hub.getByRole('button',{name:'Junction results'}).click();
 await hub.locator('[data-team-summary="254"]').click();
 assert.match(await hub.locator('main').innerText(),/1\.0 avg/);
 assert.match(await hub.locator('main').innerText(),/0% Yes \(0\/1\)/);
 assert.match(await hub.locator('main').innerText(),/n=0 · 1 not observed/);
 await hub.getByRole('button',{name:'Scout match'}).click();

 await scouts[0].getByRole('button',{name:'Correct report'}).click();assert.equal(await scouts[0].locator('body').getAttribute('data-observation'),'pending');await exchange(hub,scouts[0]);assert.equal(await hub.locator('body').getAttribute('data-observation'),'junction-waiting');assert.equal(await scouts[1].locator('body').getAttribute('data-observation'),'saved');assert.equal(await hub.locator('#next-match').isDisabled(),true);
 await scouts[0].getByRole('button',{name:'Submit observation'}).click();await exchange(hub,scouts[0]);await hub.waitForFunction(()=>document.body.dataset.observation==='saved');
 await hub.locator('#next-match').click();assert.equal(await hub.locator('body').getAttribute('data-observation'),'neutral');
 for(const p of scouts)await exchange(hub,p);
 for(const [i,p] of pages.entries()){assert.match(await p.locator('.alliance h2').innerText(),new RegExp('Q2.*'+[254,6344,1678,2056,118,1323][i]));assert.equal(await p.locator('body').getAttribute('data-observation'),'neutral');assert.equal(await p.locator('#count-auto-action').innerText(),'–');}
 await scouts[0].locator('[data-count="auto-action"][data-step="1"]').click();
 await exchange(hub,scouts[0]);assert.equal(await hub.locator('#next-match').isDisabled(),true);
 await hub.getByRole('button',{name:'Advance anyway…'}).click();assert.match(await hub.locator('.alliance h2').innerText(),/Q3/);
 await exchange(hub,scouts[0]);assert.match(await scouts[0].locator('.alliance h2').innerText(),/Q3/);assert.equal(await scouts[0].locator('#count-auto-action').innerText(),'–');
 await hub.getByText('Revisit another match',{exact:true}).click();
 await hub.locator('#revisit-match').selectOption('Q2');
 await hub.getByRole('button',{name:'Activate selected match…'}).click();await exchange(hub,scouts[0]);
 assert.match(await scouts[0].locator('.alliance h2').innerText(),/Q2/);assert.equal(await scouts[0].locator('#count-auto-action').innerText(),'1');
 const backup=await hub.evaluate(()=>window.JiggaScoutBackup());assert.equal(backup.records.filter(r=>JSON.parse(r.key)[0]==='observation').length,6);assert.ok(backup.records.filter(r=>JSON.parse(r.key)[0]==='observation').every(r=>!('validationAttempted' in r.value)));
 assert.match(await hub.evaluate(()=>window.JiggaScoutCSV()),/not observed/);
 for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960],[384,800]]){
  await hub.setViewportSize({width,height});assert.equal(await hub.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+width);
 }
 assert.deepEqual(errors,[]);assert.ok(deltas>10,"actual bridge delta reconstructions");console.log('Six browser tablets: assignment, template/schedule import, draft persistence, auto start, receipt, correction, next match, data history, five layouts passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
