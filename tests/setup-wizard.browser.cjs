/* SPDX-License-Identifier: GPL-3.0-only. Actual bundled UI, simulated native Bluetooth status/ACK, not physical RF. */
const A=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 const errors=[],pages=[];
 try{
  async function open(width,height){
   const ctx=await browser.newContext({viewport:{width,height}});
   await ctx.route('https://appassets.androidplatform.net/app/**',r=>r.fulfill({path:path.join(__dirname,'../www',new URL(r.request().url()).pathname.slice(5)||'index.html')}));
   const p=await ctx.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
   await p.goto('https://appassets.androidplatform.net/app/index.html');
   return p;
  }
  async function native(p,initial={}){
   await p.evaluate(initial=>{
    const c=new MessageChannel(),commands=[];
    const n={managedSetup:true,role:'local',tablet:'Tablet #AAAA',configuredName:'',links:{},readyLinks:{},approvedPeers:{},junctionDevice:'',connected:false,running:false,hubPaused:false,toolbar:{status:'Unconfigured',sync:'Sync',tone:'neutral'},...initial};
    const d={mode:n.role,name:n.configuredName,permission:true,bluetooth:true,auto:true,running:n.running,hubPaused:n.hubPaused,peers:[{address:'00:11:22:33:44:55',name:'Central Junction',paired:true}],status:'Status',details:'Details',dimEnabled:true,dimDelay:60,dimDrop:80};
    const post=m=>c.port1.postMessage(JSON.stringify(m));const status=()=>JiggaScoutStatus({...n});
    c.port1.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{commands.push(e.data);return;}if(!m.settings)return;commands.push(m);
      if(m.settings==='name'){d.name=n.configuredName=m.value;n.tablet=m.value+' #AAAA';status();}
      if(m.settings==='approval'){d.peers.find(p=>p.address===m.address).approved=m.approved;}
      if(m.settings==='mode'){d.mode=n.role=m.mode;d.hubPaused=n.hubPaused=m.deferStart===true;d.running=n.running=m.mode==='junction'&&!n.hubPaused;status();}
      if(m.settings==='junction-start'){d.running=n.running=true;d.hubPaused=n.hubPaused=false;n.toolbar={status:'Junction ready',sync:'0/5 Connected',tone:'orange'};status();}
      if(m.settings!=='snapshot'&&m.settings!=='visible')post({settings:'result',requestId:m.requestId,ok:true});
      if(m.settings!=='visible')post({settings:'snapshot',data:d});
    };
    window.h={n,d,commands,status};
    window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[c.port2]}));status();
   },initial);
  }
  const hub=await open(1280,800),scout=await open(600,960);
  await native(hub);await native(scout);
  async function screens(p,label){
   const prior=p.viewportSize();for(const [w,h] of [[1280,800],[800,1280],[960,600],[600,960]]){await p.setViewportSize({width:w,height:h});A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await p.screenshot({path:path.join(__dirname,'../../wizard-'+label+'-'+w+'.png')});}await p.setViewportSize(prior);
  }
  const click=(p,a)=>p.locator('[data-wizard="'+a+'"]').click();
  const setup=async(p,role,name)=>{
   await p.getByRole('heading',{name:'1 · Tablet identity'}).waitFor();
   await p.locator('#wizard-role').selectOption(role);await p.locator('#wizard-name').fill(name);await click(p,'identity-next');
   await p.waitForFunction(()=>wizard.nameSaved);
   if(role==='scout'){await p.locator('#wizard-peer').selectOption('00:11:22:33:44:55');await click(p,'mode');}await p.waitForFunction(()=>!wizardRequest&&wizard.modeSaved);
  };
  await screens(hub,'fresh-identity');await setup(hub,'junction','CJ-01');await hub.getByRole('heading',{name:'2 · Event configuration'}).waitFor();await screens(hub,'event');
  await hub.locator('#wizard-event').fill('2027 TEST');await hub.locator('#wizard-team').fill('6344');await hub.locator('#wizard-alias').fill('Coach');await click(hub,'event');
  await click(hub,'configure');
  await hub.getByText('Configure game form',{exact:true}).waitFor();
  await hub.locator('#templatechoice').selectOption('generic');await hub.getByRole('button',{name:'Load template to edit'}).click();await hub.getByRole('button',{name:'Save game form'}).click();
  await hub.locator('#schedulefile').setInputFiles({name:'schedule.csv',mimeType:'text/csv',buffer:Buffer.from('match,red1,red2,red3,blue1,blue2,blue3\nQ1,6344,254,1678,118,2056,1323\nQ2,254,6344,1678,2056,118,1323')});
  await hub.getByText('Imported 2 match lineups; 0 unchanged.').waitFor();await click(hub,'return');
  await click(hub,'start');await hub.getByRole('heading',{name:'3 · Ready for competition'}).waitFor();
  await hub.locator('[data-wizard-approval]').waitFor();await hub.locator('[data-wizard-approval]').click();await hub.waitForFunction(()=>!wizardRequest&&h.d.peers[0].approved);
  A.ok(await hub.evaluate(()=>h.commands.some(x=>x.settings==='approval'&&x.approved===true)));

  await setup(scout,'scout','SCOUT-02');await scout.getByRole('heading',{name:'2 · Connect to Junction'}).waitFor();await screens(scout,'connect');
  A.equal(await scout.locator('#event,#setupslot,#formname').count(),0);
  const cap=p=>p.evaluate(()=>JiggaScoutPeerCapture());
  async function exchange(){
   const [h,s]=await Promise.all([cap(hub),cap(scout)]);A.ok(h.ok,h.error);A.ok(s.ok,s.error);
   const authority=h.value.deviceId,resolver=s.value.deviceId;
   const plan=(p,local,remote)=>p.evaluate(({local,remote,authority,resolver})=>JiggaScoutPeerPlan(local,remote,{},resolver,authority),{local,remote,authority,resolver});
   const [hp,sp]=await Promise.all([plan(hub,h.value,s.value),plan(scout,s.value,h.value)]);
   A.ok(hp.ok,hp.error);A.ok(sp.ok,sp.error);A.equal(hp.value.conflicts.length,0);A.equal(sp.value.conflicts.length,0);
   const apply=(p,expected,proposed)=>p.evaluate(({expected,proposed})=>JiggaScoutPeerApplyLive(expected,proposed,true),{expected,proposed});
   const [ha,sa]=await Promise.all([apply(hub,h.value,hp.value.state),apply(scout,s.value,sp.value.state)]);
   A.ok(ha.ok,ha.error);A.ok(sa.ok,sa.error);A.equal(ha.value.revision,sa.value.revision);
   await scout.evaluate(id=>{h.n.junctionDevice=id;h.n.connected=true;h.n.toolbar={status:'Connected',sync:'Syncing',tone:'blue'};h.status()},authority);
   await hub.evaluate(id=>{h.n.approvedPeers[id]='SCOUT-02';h.n.links[id]=true;h.n.readyLinks[id]=false;h.status()},resolver);
   return {authority,resolver};
  }
  const ids=await exchange();await hub.locator('[data-wizard-assign]').waitFor();
  await hub.locator('#station-'+ids.resolver).selectOption('R2');await hub.locator('[data-wizard-assign]').click();
  await exchange();await scout.getByRole('heading',{name:'3 · Ready for competition'}).waitFor();
  A.equal(await scout.locator('[data-wizard=finish]').count(),0,'no Ready before real ACK');
  await scout.evaluate(()=>{h.n.toolbar={status:'Synced',sync:'Synced',tone:'green'};h.status();});
  await scout.locator('[data-wizard=finish]').waitFor();await screens(scout,'scout-ready');await click(scout,'finish');
  A.match(await scout.locator('#app').innerText(),/Waiting for Junction/);
  await hub.evaluate(id=>{h.n.readyLinks[id]=true;h.status()},ids.resolver);
  await hub.getByText('1/5 Scouts ready').waitFor();
  A.equal(await hub.locator('[data-wizard=finish]').count(),0,'one ready is not five');
  // Synthetic remaining four acknowledged links, to exercise exact full
  // roster readiness separately from the existing full six-browser workflow.
  await hub.evaluate(()=>{for(const [i,slot] of ['R3','B1','B2','B3'].entries()){
   const id='test-scout-'+i;persist(M.assignScout(state,prefs.event,id,slot,'Scout '+slot));h.n.approvedPeers[id]='Scout '+slot;h.n.links[id]=true;h.n.readyLinks[id]=true;
  }h.n.toolbar={status:'Synced',sync:'5/5 Connected',tone:'green'};h.status();});
  await hub.getByText('5/5 Scouts ready').waitFor();await hub.locator('[data-wizard=finish]').waitFor();await screens(hub,'hub-ready');
  await hub.evaluate(()=>{h.n.readyLinks['test-scout-0']=false;h.status();});
  await hub.getByText('4/5 Scouts ready').waitFor();A.equal(await hub.locator('[data-wizard=finish]').count(),0);

  await click(hub,'later');await hub.getByRole('button',{name:'Activate match',exact:true}).click();
  await exchange();await scout.locator('.alliance h2').waitFor();
  A.match(await scout.locator('.alliance h2').innerText(),/Q1.*Red 2.*Team 254/);
  await scout.locator('[data-count="auto-action"][data-step="1"]').click();
  const before=await scout.evaluate(()=>localStorage.getItem(JSON.stringify(['scout-draft-v4','2027 TEST','Q1','R2'])));
  A.ok(before);
  // Switch event on coach setup; old draft remains exact, new event config distributed.
  await hub.locator('[data-view=setup]').click();await hub.locator('#event').fill('2027 NEXT');await hub.getByRole('button',{name:'Save device assignment'}).click();
  await hub.locator('#schedulefile').setInputFiles({name:'schedule.csv',mimeType:'text/csv',buffer:Buffer.from('match,red1,red2,red3,blue1,blue2,blue3\nQ1,6344,999,1678,118,2056,1323')});
  await hub.getByText('Imported 1 match lineups; 0 unchanged.').waitFor();
  await exchange();
  const after=await scout.evaluate(()=>({draft:localStorage.getItem(JSON.stringify(['scout-draft-v4','2027 TEST','Q1','R2'])),prefs:JSON.parse(localStorage.getItem('jiggascout-local-v1'))}));
  A.equal(after.draft,before);A.equal(after.prefs.event,'2027 NEXT');A.equal(after.prefs.slot,'R2');A.match(await scout.locator('#app').innerText(),/remain with 2027 TEST/);
  await scout.reload();await native(scout,{role:'scout',configuredName:'SCOUT-02',tablet:'SCOUT-02 #AAAA',junctionDevice:ids.authority,connected:false,toolbar:{sync:'Reconnecting',tone:'orange',status:'Reconnecting'}});
  A.equal(await scout.locator('.setup-wizard').count(),0,'completed wizard not forced again');
  await scout.locator('#sync-settings').click();await scout.locator('[data-settings-action=wizard]').first().waitFor();
  A.equal(await scout.locator('[data-settings-action=setup]').count(),0);A.equal(await scout.locator('#sc-key').count(),0);
  await scout.locator('[data-settings-action=wizard]').first().click();await scout.locator('.setup-wizard').waitFor();A.equal(await scout.locator('[data-wizard=finish]').count(),0,'reopened disconnected cannot be green');
  for(const p of pages)A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  const interrupted=await open(960,600);await native(interrupted);
  await interrupted.locator('#wizard-role').selectOption('scout');await interrupted.locator('#wizard-name').fill('INTERRUPTED-01');
  await interrupted.reload();await native(interrupted);
  A.equal(await interrupted.locator('#wizard-name').inputValue(),'INTERRUPTED-01');
  A.equal(await interrupted.locator('#wizard-role').inputValue(),'scout');
  for(const [w,h] of [[1280,800],[800,1280],[960,600],[600,960]]){
   await interrupted.setViewportSize({width:w,height:h});
   A.equal(await interrupted.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await interrupted.screenshot({path:path.join(__dirname,'../../wizard-identity-'+w+'.png')});
  }

  await hub.screenshot({path:path.join(__dirname,'../../wizard-hub.png')});await scout.screenshot({path:path.join(__dirname,'../../wizard-scout.png')});
  A.deepEqual(errors,[]);console.log('Wizard browser passed: landscape and narrow portrait, name/role, offline event/form/schedule, approved station push, real durable ACK gate, hidden client settings, event change draft retention, restart and reopen.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
