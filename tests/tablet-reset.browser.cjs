/* SPDX-License-Identifier: GPL-3.0-only. Team 6344.
   Real bundled UI, two independent browser tablets and simulated native reset. */
const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 try{
  async function tablet(name,width,height){
   const context=await browser.newContext({viewport:{width,height}});
   await context.route('https://appassets.androidplatform.net/app/**',r=>r.fulfill({path:path.join(__dirname,'../www',new URL(r.request().url()).pathname.slice(5)||'index.html')}));
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   await page.goto('https://appassets.androidplatform.net/app/index.html');
   await page.evaluate(name=>{
    const c=new MessageChannel(),commands=[];
    const d={name,id:'AB12',role:'Central Junction',mode:'junction',station:'Red 1',event:'2027 RESET TEST',permission:true,dimEnabled:true,dimDelay:60,dimDrop:50,auto:false,keyConfigured:true,keyAvailable:true,status:'Junction ready',peers:[{address:'00:11:22:33:44:55',name:'Other tablet',paired:true,approved:true,connection:'Disconnected',station:'Unassigned',lastSync:'Never'}],grid:{allowed:true,enabled:false,event:'2027 RESET TEST',peer:'',status:'Off',lastContact:'Never',lastData:'Never'}};
    const post=x=>c.port1.postMessage(JSON.stringify(x));
    const status=()=>window.JiggaScoutStatus({role:d.mode==='junction'?'junction':d.mode==='scout'?'scout':'local',tablet:name+' #AB12',links:{},toolbar:{status:d.status,sync:d.mode==='junction'?'1/5 Connected':'Sync',tone:d.mode==='junction'?'orange':'neutral',details:'Test'}});
    c.port1.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(!m.settings)return;commands.push(m);
     if(m.settings==='mode'){d.mode=m.mode;d.role=m.mode==='scout'?'Scout Tablet':'Central Junction';d.peer=m.address;status();}
     if(m.settings==='reset-lab'){
      if(m.confirmation!=='RESET'){post({settings:'result',ok:false,message:'Refused'});return}
      d.mode='local';d.role='Unconfigured';d.peer='';d.auto=false;d.peers.forEach(p=>p.approved=false);d.grid.allowed=false;status();
      window.resetFinished=window.JiggaScoutResetBluetoothRoles(m.confirmation);return;
     }
     if(m.settings!=='snapshot')post({settings:'result',ok:true});post({settings:'snapshot',data:d});
    };window.resetHarness={commands,data:d};window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[c.port2]}));status();
   },name);
   await page.locator('#native-controls').waitFor();return {page,context,errors};
  }
  const old=await tablet('Former Junction',600,960),next=await tablet('New Junction',1280,800);
  const setup=async(page,slot,name,event='2027 RESET TEST')=>{
   await page.getByRole('button',{name:'Event & forms',exact:true}).first().click();
   await page.locator('#event').fill(event);await page.locator('#scoutname').fill(name);await page.locator('#setupslot').selectOption(slot);await page.getByRole('button',{name:'Save device assignment'}).click();
  };
  const activate=async page=>{
   await page.locator('#schedulefile').setInputFiles({name:'lineups.csv',mimeType:'text/csv',buffer:Buffer.from('match,red1,red2,red3,blue1,blue2,blue3\nQ1,6344,254,1678,118,2056,1323')});
   await page.getByText('Imported 1 match lineups; 0 unchanged.').waitFor();
   await page.getByRole('button',{name:'Scout match',exact:true}).click();await page.getByRole('button',{name:'Activate match',exact:true}).click();
  };
  await setup(old.page,'R1','OLD','2027 RESET OLD');await activate(old.page);
  await setup(next.page,'R1','NEW');await activate(next.page);
  // Preserve the physical label and display preference, but make the local
  // event journal, report and unsent draft deliberately non-empty.
  await old.page.evaluate(()=>{
   const M=ScoutModel,s=M.unpack(JSON.parse(localStorage.getItem('jiggascout-state-v1'))),event='2027 RESET OLD',a=M.live(s,M.activeKey(event)).value,f=M.live(s,M.formKey(event)).value;
   const answers=Object.fromEntries(f.fields.map(field=>[field.id,null]));
   const record=M.write(s,M.observationKey(event,'Q1','R1'),{team:'6344',scout:'OLD',notes:'Local test only',savedAt:'2026-12-29T00:00:00Z',formVersion:a.formVersion,form:f,answers,device:s.deviceId,submitted:true,answered:f.fields.map(x=>x.id)});
   window.JiggaScoutRestore({format:M.FORMAT,records:record.records});
   const prefs=JSON.parse(localStorage.getItem('jiggascout-local-v1'));prefs.touch='large';localStorage.setItem('jiggascout-local-v1',JSON.stringify(prefs));
   localStorage.setItem(JSON.stringify(['scout-draft-v4','2027 OLD EVENT','Q1','R1']),'{"test":true}');
  });
  // Set touch size through the actual Settings control so in-memory prefs
  // and saved prefs both reflect it.
  await old.page.locator('#sync-settings').click();await old.page.locator('#sc-touch').selectOption('large');
  const backup=async p=>p.evaluate(()=>window.JiggaScoutBackup().records);
  const sourceBefore=await backup(old.page),otherBefore=await backup(next.page);
  assert(sourceBefore.some(x=>JSON.parse(x.key)[0]==='active'));assert(sourceBefore.some(x=>JSON.parse(x.key)[0]==='observation'));
  const oldId=await old.page.evaluate(()=>JSON.parse(localStorage.getItem('jiggascout-state-v1')).deviceId);
  await old.page.locator('[data-settings-details=reset-lab] summary').click();
  assert.match(await old.page.locator('[data-settings-details=reset-lab]').innerText(),/scouting reports, forms, drafts/);
  await old.page.locator('[data-settings-action="cancel-reset-lab"]').click();assert.deepEqual(await backup(old.page),sourceBefore);
  assert.equal(await old.page.evaluate(()=>window.JiggaScoutResetBluetoothRoles('WRONG')),false);
  await old.page.locator('[data-settings-details=reset-lab] summary').click();
  assert.equal(await old.page.getByRole('button',{name:'Confirm Bluetooth reset',exact:true}).isDisabled(),true);
  await old.page.locator('#sc-reset-lab').fill('reset');assert.equal(await old.page.getByRole('button',{name:'Confirm Bluetooth reset',exact:true}).isDisabled(),true);
  await old.page.locator('#sc-reset-lab').fill('RESET');
  await old.page.getByRole('button',{name:'Confirm Bluetooth reset',exact:true}).click();
  await old.page.waitForFunction(()=>window.resetFinished===true);
  assert.deepEqual(await backup(old.page),sourceBefore);assert.deepEqual(await backup(next.page),otherBefore);
  const fresh=await old.page.evaluate(()=>({state:JSON.parse(localStorage.getItem('jiggascout-state-v1')),prefs:JSON.parse(localStorage.getItem('jiggascout-local-v1')),drafts:Object.keys(localStorage).filter(k=>k.includes('scout-draft-v4')),data:window.resetHarness.data}));
  assert.equal(fresh.state.deviceId,oldId);assert.equal(fresh.prefs.event,'');assert.equal(fresh.prefs.touch,'large');assert.equal(fresh.drafts.length,1);assert.equal(fresh.data.mode,'local');assert.equal(fresh.data.name,'Former Junction');assert.equal(fresh.data.keyConfigured,true);assert.equal(fresh.data.peers[0].paired,true);assert.equal(fresh.data.peers[0].approved,false);
  // The reset tablet can select Scout, then join a genuinely separate
  // Junction's fresh event without losing the old event.
  await old.page.locator('#sync-settings').click();await old.page.waitForFunction(()=>document.querySelector('#sc-mode')?.value==='');assert.equal(await old.page.locator('[data-settings-action=save-mode]').isDisabled(),true);await old.page.locator('#sc-mode').selectOption('scout');await old.page.locator('#sc-peer').selectOption('00:11:22:33:44:55');await old.page.locator('[data-settings-action=save-mode]').click();await old.page.locator('[data-settings-action=confirm-yes]').click();await old.page.waitForFunction(()=>window.resetHarness.data.mode==='scout');await old.page.getByRole('button',{name:'Close',exact:true}).click();
  await setup(old.page,'R2','REUSED');await old.page.getByRole('button',{name:'Scout match',exact:true}).click();
  const capture=async page=>page.evaluate(()=>{document.activeElement.blur?.();return window.JiggaScoutPeerCapture()});
  const a=await capture(next.page),b=await capture(old.page);assert(a.ok,a.error);assert(b.ok,b.error);
  assert.notEqual(a.value.deviceId,b.value.deviceId);
  const merged=await old.page.evaluate(({a,b})=>window.JiggaScoutPeerPlan(b,a,{},a.deviceId),{a:a.value,b:b.value});assert(merged.ok,merged.error);assert.deepEqual(merged.value.conflicts,[]);
  const applied=await old.page.evaluate(({b,merged})=>window.JiggaScoutPeerApplyLive(b,merged,true),{b:b.value,merged:merged.value.state});assert(applied.ok,applied.error);
  const after=await backup(old.page),active=after.find(x=>JSON.parse(x.key)[0]==='active'&&JSON.parse(x.key)[1]==='2027 RESET TEST');assert.equal(active.value.junction,a.value.deviceId);assert(after.some(x=>JSON.parse(x.key)[0]==='assignment'&&JSON.parse(x.key)[1]==='2027 RESET TEST'&&JSON.parse(x.key)[2]===oldId&&x.value.role==='scout'&&x.value.slot==='R2'));assert(after.some(x=>JSON.parse(x.key)[0]==='observation'&&JSON.parse(x.key)[1]==='2027 RESET OLD'));
  await old.page.locator('.alliance h2').waitFor();assert.match(await old.page.locator('.alliance h2').innerText(),/Q1.*254/);
  assert.deepEqual(old.errors,[]);assert.deepEqual(next.errors,[]);
  console.log('PASS Bluetooth role reset: cancellation, preserved journal/drafts/identity and display, cleared connection mode, former Junction reused as Scout in fresh event without conflict.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
