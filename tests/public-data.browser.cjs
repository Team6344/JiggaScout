/* SPDX-License-Identifier: GPL-3.0-only.
 * Actual bundled UI and native-style bounded MessagePort; all API data synthetic.
 */
const A=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 const ctx=await browser.newContext({viewport:{width:1280,height:800}}),errors=[],external=[];
 const origin='https://appassets.androidplatform.net';
 try{
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin||!u.pathname.startsWith('/app/')){external.push(u.origin);return route.abort();}
   return route.fulfill({path:path.join(__dirname,'../www',u.pathname.slice(5)||'index.html')});
  });
  await ctx.addInitScript(()=>{if(window.top===window)window.JiggaScoutNativeStatus={role:'junction',tablet:'Public data test',links:{},connected:false};});
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto(origin+'/app/index.html');
  await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await p.locator('#event').fill('2026MIBEL');await p.locator('#scoutname').fill('SYNTHETIC');await p.getByRole('button',{name:'Save device assignment'}).click();
  for(const [i,slot] of ['R1','R2','R3','B1','B2','B3'].entries())await p.locator('[data-lineup="'+slot+'"]').fill(String(201+i));
  await p.getByRole('button',{name:'Save lineup'}).click();
  await p.evaluate(()=>{
   const event='2026mibel',c=new MessageChannel(),messages=[],data=new Map();
   const matches=Array.from({length:90},(_,n)=>({key:event+'_qm'+(n+1),event_key:event,comp_level:'qm',set_number:1,match_number:n+1,time:1700000000+n*600,predicted_time:null,actual_time:null,alliances:{red:{team_keys:['frc101','frc102','frc103'],score:n===0?0:-1},blue:{team_keys:['frc104','frc105','frc106'],score:n===0?75:-1}}}));
   matches.push({key:event+'_sf1m1',event_key:event,comp_level:'sf',set_number:1,match_number:1,time:null,alliances:{red:{team_keys:[],score:-1},blue:{team_keys:['frc106'],score:-1}}});
   const ranks={rankings:[{team_key:'frc6344',rank:1,record:{wins:2,losses:0,ties:1}},{team_key:'frc101',rank:2,record:{wins:1,losses:1,ties:0}}]};
   const epa=[{team:6344,event,year:2026,epa:{total_points:{mean:27.5,sd:2},breakdown:{auto_points:0,teleop_points:25,endgame_points:2.5}}},{team:101,event,year:2026,epa:{total_points:{mean:0},breakdown:{teleop_points:null}}}];
   const post=x=>c.port1.postMessage(JSON.stringify(x));
   window.nativePublic={messages,port:c.port1,statFail:false};
   c.port1.onmessage=e=>{
    let m;try{m=JSON.parse(e.data)}catch{messages.push(e.data);return}
    messages.push(m);
    if(m.publicData==='authority')post({publicData:'status',keyConfigured:true});
    else if(m.publicData==='fetch'){
     if(m.kind==='statbotics-team-events'&&window.nativePublic.statFail){post({publicData:'response',id:m.id,status:500});return}
     if(m.kind==='tba-rankings'&&window.nativePublic.tbaError){post({publicData:'response',id:m.id,...window.nativePublic.tbaError});return;}
     const v=m.kind==='tba-matches'?matches:m.kind==='tba-rankings'?ranks:m.kind==='tba-oprs'?{oprs:{frc101:17},dprs:{frc101:-2},ccwms:{frc101:19}}:m.kind==='frc-analytics-rating'?{year:2026,rating:{rating:31.4,uncertainty:3,events:[{event_key:event,rating:29.1}]}}:epa;
     const bytes=new TextEncoder().encode(JSON.stringify(v));data.set(m.id,bytes);
     post({publicData:'response',id:m.id,status:200,length:bytes.length});
    }else if(m.publicData==='next'){
     const bytes=data.get(m.id),part=bytes.subarray(m.index*32768,(m.index+1)*32768);
     let str='';for(let i=0;i<part.length;i+=4096)str+=String.fromCharCode(...part.subarray(i,i+4096));
     post({publicData:'chunk',id:m.id,index:m.index,data:btoa(str)});
     if((m.index+1)*32768>=bytes.length)data.delete(m.id);
    }else if(m.publicData==='cancel')data.delete(m.id);
   };
   window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[c.port2]}));
  });
  await p.waitForFunction(()=>window.nativePublic.messages.some(m=>m?.publicData==='authority'&&m.owns&&m.eventCode==='2026mibel'));
  await p.getByRole('button',{name:'Scout match',exact:true}).click();await p.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await p.getByRole('button',{name:'TBA read key settings',exact:true}).click();
  await p.waitForFunction(()=>window.nativePublic.messages.some(x=>x?.settings==='snapshot'));await p.getByRole('dialog',{name:'Settings'}).waitFor();await p.getByRole('button',{name:'Close',exact:true}).click();
  await p.getByRole('button',{name:'Fetch event schedule from TBA'}).click();
  await p.getByRole('heading',{name:'TBA schedule preview'}).waitFor();
  A.match(await p.locator('#tba-preview').innerText(),/91 published · 89 new complete matches · 0 already identical · 1 existing records protected · 1 incomplete\/unpublished lineups skipped/);
  A.equal(await p.evaluate(()=>JiggaScoutBackup().records.filter(r=>JSON.parse(r.key)[0]==='lineup').length),1,'preview did not mutate schedule');
  await p.getByRole('button',{name:'Import 89 new TBA lineups'}).click();
  await p.getByText('Imported 89 new TBA lineups. Existing matches and reports unchanged.').waitFor();
  const after=await p.evaluate(()=>JiggaScoutBackup().records);
  A.equal(after.filter(r=>JSON.parse(r.key)[0]==='lineup').length,90);A.equal(after.find(r=>JSON.parse(r.key)[2]==='Q1').value.R1,'201');
  A.equal(after.filter(r=>JSON.parse(r.key)[0]==='active').length,0);
  A.equal(after.find(r=>JSON.parse(r.key)[2]==='Q90').value.B3,'106');
  await p.getByRole('button',{name:'Scout match',exact:true}).click();A.equal(await p.locator('#activate-match').inputValue(),'Q1');
  await p.getByRole('button',{name:'Activate match'}).click();
  await p.getByRole('button',{name:'Junction results',exact:true}).click();
  await p.getByRole('button',{name:'Refresh TBA rankings'}).click();
  await p.getByText('Team ranking and record (2)').waitFor();await p.getByText('Team ranking and record (2)').click();
  A.match(await p.getByText('Team ranking and record (2)').locator('..').innerText(),/6344[\s\S]*2-0-1/);
  await p.getByRole('button',{name:'Refresh Statbotics EPA'}).click();
  await p.getByText('Team EPA estimates (2)').waitFor();await p.getByText('Team EPA estimates (2)').click();A.match(await p.getByText('Team EPA estimates (2)').locator('..').innerText(),/6344[\s\S]*27.5[\s\S]*0.0 \/ 25.0 \/ 2.5/);
  const saved=await p.evaluate(()=>ScoutStatbotics.read('2026MIBEL',localStorage));
  await p.evaluate(()=>window.nativePublic.statFail=true);
  await p.getByRole('button',{name:'Refresh Statbotics EPA'}).click();await p.getByText('Statbotics HTTP 500.',{exact:true}).first().waitFor();
  const failed=await p.evaluate(()=>ScoutStatbotics.read('2026MIBEL',localStorage));A.equal(failed.fetchedAt,saved.fetchedAt);A.deepEqual(failed.teams,saved.teams);
  const requests=await p.evaluate(()=>window.nativePublic.messages.filter(m=>m?.publicData==='fetch'));
  A.equal(requests.length,4);
  for(const m of requests){A.deepEqual(Object.keys(m).sort(),['eventCode','id','kind','offset','publicData']);A.equal(m.eventCode,'2026mibel');}
  A.doesNotMatch(JSON.stringify(requests),/SYNTHETIC|private|read_key|notes|answers/);
  await p.getByRole('button',{name:'Refresh TBA OPR',exact:true}).click();await p.waitForFunction(()=>JiggaAnalytics.read(localStorage,'2026MIBEL','oprs')?.value[101]?.opr===17);
  await p.locator('#filterteam').selectOption('101');await p.getByRole('button',{name:'Refresh FRC Analytics EPA'}).click();await p.waitForFunction(()=>JiggaAnalytics.read(localStorage,'2026MIBEL','rating',101)?.value.season===31.4);
  A.match(await p.getByText(/FRC Analytics independent season EPA/).innerText(),/31.4.*29.1/);
  A.match(await p.getByText(/TBA OPR 17.0/).innerText(),/DPR -2.0/);
  const cachedRanks=await p.evaluate(()=>ScoutTba.read('2026MIBEL',localStorage).rankingsFetchedAt);
  for(const [failure,pattern] of [
   [{status:0,reason:'DNS'},/DNS lookup failed/],[{status:0,reason:'TLS'},/Secure connection failed/],
   [{status:0,reason:'PERMISSION'},/Android denied network access/],[{status:0,reason:'TIMEOUT'},/timed out/],
   [{status:401,reason:'HTTP'},/HTTP 401.*key rejected/],[{status:403,reason:'HTTP'},/HTTP 403.*forbidden/],
   [{status:429,reason:'HTTP'},/HTTP 429.*rate limited/]
  ]){
   await p.evaluate(f=>window.nativePublic.tbaError=f,failure);
   await p.getByRole('button',{name:'Refresh TBA rankings'}).click();await p.getByText(pattern).first().waitFor();
   A.equal(await p.evaluate(()=>ScoutTba.read('2026MIBEL',localStorage).rankingsFetchedAt),cachedRanks);
  }

  const backup=await p.evaluate(()=>JiggaScoutBackup());A.doesNotMatch(JSON.stringify(backup),/total_points|epa|tba_read_key|rankings|statbotics/i);
  await p.reload();await p.getByRole('button',{name:'Junction results',exact:true}).click();
  await p.getByText('Team EPA estimates (2)').waitFor();await p.getByText('Team EPA estimates (2)').click();await p.getByText('Team ranking and record (2)').waitFor();
  A.match(await p.getByText('Team EPA estimates (2)').locator('..').innerText(),/27.5/);
  await p.evaluate(()=>JiggaScoutStatus({role:'scout',tablet:'Synthetic role change',links:{},connected:false}));
  A.equal(await p.getByRole('heading',{name:'Public event reference (optional)'}).count(),0);
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log('PASS actual UI: direct full TBA schedule preview (90 complete, 1 partial), protected Q1, 89 imported, no auto activation, rankings, EPA zero/missing, HTTP 500 cached, offline restart, role guard, DNS/TLS/permission/timeout/401/403/429 diagnostics, no external WebView traffic');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
