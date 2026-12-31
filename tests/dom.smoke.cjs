/* Optional DOM smoke: install linkedom in a test-only environment, not bundled in APK.
 * Exercises the same script ordering as the packaged entry point. Actual
 * student interactions, six-tablet merges and native port mocks use Playwright. */
const {parseHTML}=require('linkedom'),fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict'),crypto=require('node:crypto');
const {window}=parseHTML(fs.readFileSync('www/index.html','utf8'));
const map=new Map(),alerts=[];
const ctx=vm.createContext({window,document:window.document,localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)},crypto:crypto.webcrypto,console,alert:m=>alerts.push(m),confirm:()=>true,TextEncoder,TextDecoder,URL});
ctx.globalThis=ctx;
const run=p=>vm.runInContext(fs.readFileSync(p,'utf8'),ctx,{filename:p});
for(const element of window.document.querySelectorAll('script[src]'))run('www/'+element.getAttribute('src'));
const $=s=>window.document.querySelector(s);
const click=s=>{const e=$(s);A.ok(e,s);e.dispatchEvent(new window.Event('click',{bubbles:true}))};
const input=(s,v)=>{const e=$(s);A.ok(e,s);e.value=v;e.dispatchEvent(new window.Event('input',{bubbles:true}))};
A.equal($('#releasebadge').textContent,'v2027.1.0');
A.equal($('#native-controls').hasAttribute('hidden'),true,'no native toolbar in browser-only DOM');
A.match($('#clock').textContent,/ · Local$/);
window.JiggaScoutStatus({role:'junction',tablet:'Practice Junction',links:{},connected:false});
click('[data-view="setup"]');input('#event','2027 TEST');input('#scoutname','Lead');
if(!$('#setupslot').value)Object.defineProperty($('#setupslot'),'value',{value:'R1'});
click('[data-action="saveprefs"]');A.match($('#app').textContent,/Device assignment saved/);
input('#formname','Test Game');click('[data-action="saveform"]');A.match($('#app').textContent,/Game form saved/);
for(let i=0;i<6;i++)input('[data-lineup="'+['R1','R2','R3','B1','B2','B3'][i]+'"]',String(6344+i));
click('[data-action="savelineup"]');A.match($('#app').textContent,/Lineup saved/);
A.equal(window.JiggaScoutPeerCapture().ok,true);
const backup=window.JiggaScoutBackup();A.ok(backup.records.length>=3);
A.equal(window.JiggaScoutRestore({format:'team6344-pitcommand-v1',records:[]}),false);
A.equal(window.JiggaScoutRestore(backup),true);
click('[data-view="results"]');A.match($('#app').textContent,/2027 TEST/);
A.match(window.JiggaScoutCSV(),/event.*match.*slot.*team/);
A.deepEqual(alerts,[]);
console.log('DOM smoke passed: bundled entry scripts, clock label, setup/form/lineup, peer capture, results, CSV and backup isolation');
