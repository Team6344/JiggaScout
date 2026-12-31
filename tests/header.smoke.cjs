/* SPDX-License-Identifier: GPL-3.0-only */
// Model Android's exact-origin WebMessagePort and native status publication.
// Real tablet touch, Bluetooth, status truncation, and dialog layout remain physical checks.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox'],...(process.env.SCOUT_CHROMIUM?{executablePath:process.env.SCOUT_CHROMIUM}:{})});
 const context=await browser.newContext({viewport:{width:1280,height:800}});
 const errors=[];
 try{
  await context.route('https://appassets.androidplatform.net/app/**',async route=>{
   const name=new URL(route.request().url()).pathname.slice(5)||'index.html';
   await route.fulfill({path:path.join(__dirname,'../www',name)});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://appassets.androidplatform.net/app/index.html');
  assert.equal(await page.locator('#releasebadge').innerText(),'v2027.1.0');
  assert.equal(await page.locator('#native-controls').isVisible(),false,'browser-only build does not offer broken native buttons');
  await page.evaluate(()=>{
   const channel=new MessageChannel();window.nativeMessages=[];
   channel.port1.onmessage=e=>window.nativeMessages.push(e.data);
   // Android delivers the port to this bundled document and sends native status.
   window.dispatchEvent(new MessageEvent('message',{data:'jiggascout:local-controls',ports:[channel.port2]}));
   window.JiggaScoutStatus({role:'junction',tablet:'Junction test',links:{},connected:false,
    toolbar:{status:'CENTRAL JUNCTION TABLET · Junction test · Junction paused · 5/5 approved · Check: None · Sync: Never synced',
     details:'Junction test #F123\nJunction paused · Check: None · Sync: Never synced',sync:'Start Junction',tone:'neutral'}});
  });
  await page.waitForFunction(()=>window.nativeMessages.includes('toolbar:ready'));
  assert.equal(await page.locator('#native-controls').isVisible(),true);
  assert.equal(await page.locator('#sync-now').innerText(),'Start Junction');
  assert.equal(await page.locator('#sync-details,#sync-status-text').count(),0,'no duplicate header status');
  assert.match(await page.locator('#clock').innerText(),/^\d{1,2}:\d{2}:\d{2} [AP]M · Local$/);
  assert.equal(await page.locator('#header-role').innerText(),'Junction');
  assert.ok((await page.locator('header').boundingBox()).height<=80);
  assert.ok((await page.locator('#releasebadge').boundingBox()).y>(await page.locator('header h1').boundingBox()).y);
  assert.equal(await page.locator('#releasebadge').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(73, 49, 83)');
  assert.equal(await page.locator('#releasebadge').evaluate(e=>e.classList.contains('lab')),false,'stable badge is not a Lab badge');
  assert.equal(await page.locator('#sync-now').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(36, 43, 69)');
  await page.locator('#sync-now').click();await page.waitForFunction(()=>window.nativeMessages.includes('toolbar:sync'));
  await page.locator('#sync-settings').click();await page.getByRole('dialog',{name:'Settings'}).waitFor();await page.waitForFunction(()=>window.nativeMessages.includes(JSON.stringify({settings:'snapshot'})));await page.getByRole('button',{name:'Close',exact:true}).click();
  assert.equal(await page.locator('#sync-more').count(),0);await page.locator('#sync-settings').click();await page.getByRole('heading',{name:'Files & backup',exact:true}).waitFor();await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.evaluate(()=>window.JiggaScoutStatus({role:'junction',tablet:'Junction test',links:{},connected:false,toolbar:{status:'CENTRAL JUNCTION TABLET · Junction ready · 5/5 approved · 5 connected',details:'Full Junction ready details',sync:'5/5 Connected',tone:'green'}}));
  assert.equal(await page.locator('#sync-now').innerText(),'5/5 Connected');
  assert.match(await page.locator('#sync-now').getAttribute('title'),/Full Junction ready details/);
  assert.equal(await page.locator('#sync-now').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(46, 125, 50)');
  await page.evaluate(()=>window.JiggaScoutClock({source:'junction',age:0,epoch:Date.now()}));assert.match(await page.locator('#clock').innerText(),/ · CJ$/);
  await page.evaluate(()=>window.JiggaScoutClock({source:'scout',age:123000,epoch:Date.now()}));assert.match(await page.locator('#clock').innerText(),/ · CJ hold$/);
  for(const [label,tone,rgb] of [['4/5 Connected','orange','rgb(244, 119, 33)'],['5/5 Connected','blue','rgb(37, 99, 235)'],['4/5 Connected','red','rgb(185, 28, 28)']]){
   await page.evaluate(([sync,tone])=>window.JiggaScoutStatus({role:'junction',tablet:'Junction test',links:{},connected:false,toolbar:{status:'native',sync,tone}}),[label,tone]);
   assert.equal(await page.locator('#sync-now').innerText(),label);assert.equal(await page.locator('#sync-now').evaluate(e=>getComputedStyle(e).backgroundColor),rgb);
  }
  for(const [label,tone] of [['Synced','green'],['Syncing','blue'],['Reconnecting','orange'],['Sync error','red'],['Sync','neutral']]){
   await page.evaluate(([sync,tone])=>window.JiggaScoutStatus({role:'scout',tablet:'Scout test',links:{},connected:tone==='green',toolbar:{status:'native',sync,tone}}),[label,tone]);
   assert.equal(await page.locator('#sync-now').innerText(),label);assert.equal(await page.locator('#sync-now').getAttribute('data-tone'),tone);
  }
  await page.evaluate(()=>window.JiggaScoutStatus({role:'junction',tablet:'Junction test',links:{},connected:false,toolbar:{status:'native',sync:'5/5 Connected',tone:'green'}}));
  assert.equal(await page.evaluate(()=>window.nativeMessages.filter(x=>x==='toolbar:ready').length),1);
  // Simulate the Android port for the new native share command. Empty is a valid
  // full replacement snapshot, and a non-owning Scout cannot request its data.
  page.on('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Event & forms',exact:true}).first().click();
  await page.locator('#event').fill('LAB BRIDGE TEST');
  await page.locator('#scoutname').fill('Synthetic test');
  await page.locator('#setupslot').selectOption('R1');
  await page.getByRole('button',{name:'Save device assignment'}).click();
  await page.locator('#schedulefile').setInputFiles({name:'practice.csv',mimeType:'text/csv',buffer:Buffer.from('match,red1,red2,red3,blue1,blue2,blue3\nQ1,90001,90002,90003,90004,90005,90006')});
  await page.getByText('Imported 1 match lineups; 0 unchanged.').waitFor();
  await page.getByRole('button',{name:'Scout match',exact:true}).click();
  await page.getByRole('button',{name:'Activate match'}).click();
  await page.getByRole('button',{name:'Junction results',exact:true}).click();
  const shot=await page.evaluate(()=>JiggaScoutGridExport());assert.ok(shot.ok);assert.deepEqual(shot.value.reports,[]);
  await page.getByRole('button',{name:'Export to JiggaGrid',exact:true}).click();
  await page.waitForFunction(()=>window.nativeMessages.includes('export:grid-snapshot'));

  for(const [width,height] of [[1280,800],[800,1280],[960,600],[600,960],[384,800]]){
   await page.setViewportSize({width,height});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow '+width);
   for(const selector of ['#sync-now','#sync-settings']){
    const rect=await page.locator(selector).boundingBox();
    assert.ok(rect&&rect.width>=44&&rect.height>=48&&rect.x>=0&&rect.x+rect.width<=width+1,selector+' '+width+' target not reachable');
   }
  }
  await page.evaluate(()=>window.JiggaScoutNativeLayout({keyboard:true}));
  assert.equal(await page.locator('header').isVisible(),false);
  await page.evaluate(()=>window.JiggaScoutNativeLayout({keyboard:false}));
  assert.equal(await page.locator('#native-controls').isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log('Integrated header: native readiness, live role/status/label, compact semantic Sync states + confirmed snapshot export dispatch, five responsive layouts, keyboard hide/restore, no browser-only controls.');
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
