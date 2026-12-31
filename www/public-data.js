/* SPDX-License-Identifier: GPL-3.0-only */
// Bundled app/native RPC. No WebView network requests, arbitrary URLs, or key.
(function(root){
'use strict';
const MAX_BYTES=4*1024*1024,CHUNK=32768,EVENT=/^\d{4}[a-z0-9]{1,26}$/;
const parseUrl=(url,event)=>{
 if(!EVENT.test(event))throw Error('Set a valid public event key first.');
 const base='https://www.thebluealliance.com/api/v3/event/'+event+'/';
 if(url===base+'matches/simple')return {kind:'tba-matches',offset:0};
 if(url===base+'rankings')return {kind:'tba-rankings',offset:0};
 if(url===base+'oprs')return {kind:'tba-oprs',offset:0};
 const rating=/^https:\/\/frc\.agameserver\.org\/api\/team\/([1-9]\d{0,4})\/rating\?year=(20\d{2})$/.exec(url);
 if(rating&&rating[2]===event.slice(0,4))return {kind:'frc-analytics-rating',offset:Number(rating[1])};
 const p='https://api-statbotics.popcornpenguins.com/v3/team_events?event='+event+'&metric=team&ascending=true&limit=250&offset=';
 for(let offset=0;offset<=1000;offset+=250)if(url===p+offset)return {kind:'statbotics-team-events',offset};
 throw Error('Unsupported public-data endpoint.');
};
const REASONS=Object.freeze({
 DNS:'DNS lookup failed. Check this tablet’s Wi-Fi and Private DNS.',
 TLS:'Secure connection failed (TLS). Verify this tablet’s date/time and OS certificates; do not bypass certificate checks.',
 TIMEOUT:'Connection or response timed out. Check this tablet’s internet connection.',
 CONNECTION:'Network connection failed. Check Wi-Fi, airplane mode and per-app network restrictions.',
 PERMISSION:'Android denied network access. Check this tablet’s per-app network permission.',
 IO:'Android network request failed. Check this tablet’s internet connection and any VPN/proxy.',
 CANCELLED:'Request cancelled when the app, event, or settings changed. Retry in the foreground.',
 RESPONSE_LIMIT:'Public response exceeded the size limit. No cached data was changed.',
 EMPTY_BODY:'Public service returned an empty response. Retry later.',
 LOCAL_AUTHORITY:'Select the owning Junction and exact event, then retry in the foreground.',
 BUSY:'Another public-data request is still in progress. Wait, then retry.',
 INVALID_ROUTE:'Public event or endpoint is invalid. Verify the event code.',
 KEY_MISSING:'No valid local TBA Read key. Open TBA read key settings.',
 PORT_PROTOCOL:'Local response transfer was interrupted. Retry without leaving the app.',
 REDIRECT:'Unexpected redirect refused. Check the network for a captive portal or proxy.',
 HTTP:'Public service returned an HTTP error.',
 NONE:''
});
const validReason=r=>typeof r==='string'&&Object.prototype.hasOwnProperty.call(REASONS,r);
function describeFailure(service,response){
 const name=service==='Statbotics'?'Statbotics':'TBA',status=response?.status,reason=validReason(response?.reason)?response.reason:null;
 if(reason&&reason!=='HTTP'&&reason!=='NONE')return name+' — '+REASONS[reason];
 if(status===401)return name+' HTTP 401 — read key rejected. Verify the configured read key.';
 if(status===403)return name+' HTTP 403 — access forbidden. Verify the read key, event, and network restrictions.';
 if(status===404)return name+' HTTP 404 — event/data not found or not yet published. Check the exact event code.';
 if(status===407)return name+' HTTP 407 — proxy authentication required. Check the tablet network.';
 if(status===429)return name+' HTTP 429 — rate limited. Wait before retrying.';
 if(Number.isInteger(status)&&status>=300&&status<400)return name+' HTTP '+status+' — redirect refused. Check for a captive portal or proxy.';
 if(Number.isInteger(status)&&status>=100&&status<=599)return name+' HTTP '+status+(name==='Statbotics'?'.':' — public service could not be refreshed. Retry later.');
 return name+' — '+REASONS.IO;
}
function isSafeFailure(service,message){
 const name=service==='Statbotics'?'Statbotics':'TBA';
 return Object.keys(REASONS).filter(x=>x!=='HTTP'&&x!=='NONE').some(reason=>message===describeFailure(name,{status:0,reason}))||
 [401,403,404,407,429,...Array.from({length:100},(_,i)=>300+i)].some(status=>message===describeFailure(name,{status}));
}
class PublicDataPort{
 constructor({send,authority}){this.send=send;this.authority=authority;this.seq=0;this.pending=null;}
 cancel(message='Event or role changed'){
  const p=this.pending;if(!p)return;this.pending=null;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);
  this.send(JSON.stringify({publicData:'cancel',id:p.id}));p.reject(Error(message));
 }
 fetch(url,options={}){
  const a=this.authority(),event=a.eventCode;
  if(!a.owns||options.signal?.aborted||this.pending)return Promise.reject(Error('Public-data request unavailable or already in progress.'));
  const route=parseUrl(url,event),id=String(++this.seq);
  return new Promise((resolve,reject)=>{
   const signal=options.signal,abort=()=>this.cancel('Public-data request cancelled.');
   const p={id,event,resolve,reject,signal,abort,timer:setTimeout(()=>this.cancel('Public-data request timed out. Check this tablet’s internet connection.'),45000),bytes:null,index:0,written:0};
   this.pending=p;signal?.addEventListener('abort',abort,{once:true});
   this.send(JSON.stringify({publicData:'fetch',id,eventCode:event,...route}));
  });
 }
 handle(msg){
  const p=this.pending;if(!p||msg?.id!==p.id)return false;
  if(!this.authority().owns||this.authority().eventCode!==p.event){this.cancel();return true;}
  const finish=(status,text,reason=null,attempts=0)=>{
   this.pending=null;clearTimeout(p.timer);p.signal?.removeEventListener('abort',p.abort);
   p.resolve({ok:status===200&&(!reason||reason==='NONE'),status,reason:validReason(reason)?reason:null,attempts:Number.isInteger(attempts)&&attempts>=0&&attempts<=2?attempts:0,text:async()=>text,json:async()=>JSON.parse(text)});
  };
  try{
   if(msg.publicData==='response'){
    if(!Number.isInteger(msg.status)||msg.status<0||msg.status>599)throw Error('Invalid response status');
    if(msg.status!==200||(validReason(msg.reason)&&msg.reason!=='NONE')){finish(msg.status,'',msg.reason,msg.attempts);return true;}
    if(p.bytes!==null||!Number.isInteger(msg.length)||msg.length<1||msg.length>MAX_BYTES)throw Error('Invalid response length');
    p.attempts=msg.attempts;p.bytes=new Uint8Array(msg.length);this.send(JSON.stringify({publicData:'next',id:p.id,index:0}));return true;
   }
   if(msg.publicData==='chunk'){
    if(p.bytes===null||msg.index!==p.index||typeof msg.data!=='string'||msg.data.length>45000)throw Error('Invalid response chunk');
    const raw=atob(msg.data),expected=Math.min(CHUNK,p.bytes.length-p.written);
    if(raw.length!==expected||expected<=0)throw Error('Partial or oversized response chunk');
    for(let i=0;i<raw.length;i++)p.bytes[p.written+i]=raw.charCodeAt(i);
    p.written+=raw.length;p.index++;
    if(p.written===p.bytes.length){finish(200,new TextDecoder('utf-8',{fatal:true}).decode(p.bytes),null,p.attempts);return true;}
    this.send(JSON.stringify({publicData:'next',id:p.id,index:p.index}));return true;
   }
  }catch(e){this.cancel('Local public-data response transfer failed. Retry without leaving the app.');return true}
  return false;
 }
}
const API={PublicDataPort,parseUrl,describeFailure,isSafeFailure,MAX_BYTES,CHUNK};
if(typeof module!=='undefined')module.exports=API;else root.ScoutPublicData=API;
})(globalThis);
