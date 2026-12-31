/* SPDX-License-Identifier: GPL-3.0-only */
(function(root){
'use strict';
const M=typeof module!=='undefined'?require('./model.js'):root.ScoutModel;
const KEY='jiggascout-tba-cache-v1', BASE='https://www.thebluealliance.com/api/v3', MAX_BYTES=4*1024*1024, MAX_MATCHES=250, MAX_RANKINGS=250, MAX_EVENTS=4, STALE=30*60*1000;
const EVENT=/^\d{4}[a-z0-9]{1,26}$/, TEAM=/^frc([1-9]\d{0,4})$/, LEVEL=['qm','ef','qf','sf','f'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const eventKey=s=>typeof s==='string'&&EVENT.test(s.trim().toLowerCase())?s.trim().toLowerCase():null;
const team=s=>typeof s==='string'&&TEAM.test(s)?Number(TEAM.exec(s)[1]):null;
const date=v=>v==null||v===0?null:int(v,1,4102444800)?v:undefined;
const score=v=>v==null||v===-1?null:int(v,0,1e7)?v:undefined;
const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const label=(level,set,num)=>level==='qm'?'Q'+num:level.toUpperCase()+set+'-'+num;
const matchOrder=M.matchOrder;
function normalizeMatches(raw,event){
 if(!Array.isArray(raw)||raw.length>MAX_MATCHES)throw Error('TBA schedule exceeds Scout’s 250-match limit or is invalid.');
 const seen=new Set();
 const matches=raw.map(row=>{
  if(!row||row.event_key!==event||!LEVEL.includes(row.comp_level)||!int(row.set_number,1,999)||!int(row.match_number,1,9999))throw Error('Wrong event or malformed match in TBA response.');
  const expected=event+'_'+(row.comp_level==='qm'?'qm'+row.match_number:row.comp_level+row.set_number+'m'+row.match_number);
  if(row.key!==expected||seen.has(expected))throw Error('Wrong event, duplicate or invalid TBA match key.');seen.add(expected);
  const side=s=>{
   if(!s||!Array.isArray(s.team_keys)||s.team_keys.length>3)throw Error('Malformed TBA alliance lineup.');
   const teams=s.team_keys.map(t=>t===null||t===''?null:team(t));if(teams.some((t,i)=>t===null&&s.team_keys[i]!==null&&s.team_keys[i]!==''))throw Error('Invalid TBA team key.');
   const result=score(s.score);if(result===undefined)throw Error('Invalid alliance score.');
   return {teams,score:result};
  };
  const red=side(row.alliances?.red),blue=side(row.alliances?.blue),all=[...red.teams,...blue.teams].filter(x=>x!==null);
  if(new Set(all).size!==all.length)throw Error('Duplicate team in TBA match.');
  const time=date(row.time),predicted=date(row.predicted_time),actual=date(row.actual_time);
  if([time,predicted,actual].includes(undefined))throw Error('Invalid TBA match time.');
  return {key:expected,match:label(row.comp_level,row.set_number,row.match_number),red,blue,time,predicted,actual,complete:red.teams.length===3&&blue.teams.length===3&&all.length===6};
 });
 return matches.sort((a,b)=>matchOrder(a.match,b.match));
}
function normalizeRankings(raw){
 if(raw===null||raw?.rankings===null)return [];
 if(!Array.isArray(raw?.rankings)||raw.rankings.length>MAX_RANKINGS)throw Error('Invalid TBA rankings.');
 const seen=new Set();
 return raw.rankings.map(r=>{
  const num=team(r?.team_key),rank=r?.rank;
  if(num===null||seen.has(num)||!(rank===null||rank===0||int(rank,1,MAX_RANKINGS)))throw Error('Invalid TBA ranking row.');
  seen.add(num);let record=null;
  if(r.record!=null){if(![r.record.wins,r.record.losses,r.record.ties].every(v=>int(v,0,MAX_MATCHES)))throw Error('Invalid TBA team record.');record={wins:r.record.wins,losses:r.record.losses,ties:r.record.ties};}
  return {teamNumber:num,rank:rank||null,record};
 }).sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity)||a.teamNumber-b.teamNumber);
}
// Validate cache by rebuilding only known fields; never render arbitrary response text.
function checkedMatches(raw,event){
 if(!Array.isArray(raw)||raw.length>MAX_MATCHES)throw Error('Invalid cached matches');
 const restored=raw.map(r=>{
  const suffix=typeof r?.key==='string'?r.key.slice(event.length+1):'';
  const m=/^(qm)(\d+)$|^(ef|qf|sf|f)(\d+)m(\d+)$/.exec(suffix);
  if(!m||!r.key.startsWith(event+'_'))throw Error('Invalid cached key');
  const side=s=>({team_keys:s.teams.map(t=>t===null?null:'frc'+t),score:s.score});
  return {key:r.key,event_key:event,comp_level:m[1]||m[3],set_number:m[1]?1:Number(m[4]),match_number:Number(m[2]||m[5]),alliances:{red:side(r.red),blue:side(r.blue)},time:r.time,predicted_time:r.predicted,actual_time:r.actual};
 });
 return normalizeMatches(restored,event);
}
function checkedRankings(raw){
 if(!Array.isArray(raw))throw Error('Invalid cached rankings');
 return normalizeRankings({rankings:raw.map(r=>({team_key:'frc'+r.teamNumber,rank:r.rank,record:r.record}))});
}
function load(storage){
 try{const x=JSON.parse(storage.getItem(KEY)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}catch{return {}}
}
function read(eventCode,storage=root.localStorage,now=Date.now()){
 const event=eventKey(eventCode);if(!event)return null;
 const raw=load(storage)[event];if(!raw||raw.eventKey!==event)return null;
 try{
  const matchesFetchedAt=iso(raw.matchesFetchedAt)?raw.matchesFetchedAt:null,rankingsFetchedAt=iso(raw.rankingsFetchedAt)?raw.rankingsFetchedAt:null;
  const matches=matchesFetchedAt?checkedMatches(raw.matches,event):[],rankings=rankingsFetchedAt?checkedRankings(raw.rankings):[];
  const stale=t=>!t||!Number.isFinite(now)||now<Date.parse(t)||now-Date.parse(t)>STALE;
  return {eventKey:event,matchesFetchedAt,rankingsFetchedAt,matches,rankings,matchesStale:stale(matchesFetchedAt),rankingsStale:stale(rankingsFetchedAt)};
 }catch{return null}
}
function save(cache,storage){
 const raw=load(storage),previous=Object.keys(raw).filter(k=>eventKey(k)===k&&k!==cache.eventKey).map(k=>read(k,storage)).filter(Boolean)
  .sort((a,b)=>Math.max(Date.parse(b.matchesFetchedAt||0),Date.parse(b.rankingsFetchedAt||0))-Math.max(Date.parse(a.matchesFetchedAt||0),Date.parse(a.rankingsFetchedAt||0))).slice(0,MAX_EVENTS-1);
 const displayless=x=>({eventKey:x.eventKey,matchesFetchedAt:x.matchesFetchedAt,rankingsFetchedAt:x.rankingsFetchedAt,matches:x.matches,rankings:x.rankings});
 const text=JSON.stringify(Object.fromEntries([cache,...previous].map(x=>[x.eventKey,displayless(x)])));
 storage.setItem(KEY,text);if(storage.getItem(KEY)!==text)throw Error('TBA data could not be saved locally.');
}
async function refresh({eventCode,kind,storage=root.localStorage,fetchImpl,now=Date.now(),stillCurrent=()=>true}){
 const event=eventKey(eventCode);if(!event||!['matches','rankings'].includes(kind)||typeof fetchImpl!=='function')throw Error('Enter the exact TBA event key first.');
 const url=BASE+'/event/'+event+'/'+(kind==='matches'?'matches/simple':'rankings');
 if(!stillCurrent())throw Error('Event or role changed.');
 const response=await fetchImpl(url,{method:'GET',credentials:'omit',redirect:'error'});
 if(!response?.ok)throw Error((typeof module!=='undefined'?require('./public-data.js'):root.ScoutPublicData).describeFailure('TBA',response));
 const text=await response.text();if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('TBA response exceeds size limit.');
 let json;try{json=JSON.parse(text)}catch{throw Error('TBA response was not JSON. Check for a captive portal or service outage.');}
 const data=kind==='matches'?normalizeMatches(json,event):normalizeRankings(json);
 if(!stillCurrent())throw Error('Event or role changed; TBA response discarded.');
 const old=read(event,storage,now)||{eventKey:event,matchesFetchedAt:null,rankingsFetchedAt:null,matches:[],rankings:[]};
 const stamp=new Date(now).toISOString(),next={...old,[kind]:data,[kind+'FetchedAt']:stamp};
 save(next,storage);return read(event,storage,now);
}
// Keep every existing record untouched, including tombstoned lineups
// and orphaned observations. A conflict never overwrites the schedule.
function preview(state,eventCode,cached){
 if(!cached||eventKey(eventCode)!==cached.eventKey||!cached.matchesFetchedAt)throw Error('No TBA schedule available for this event.');
 const completed=cached.matches.filter(r=>r.complete).map(r=>({label:r.match,stations:{red:r.red.teams,blue:r.blue.teams}}));
 const rows=completed.length?M.parseSchedule(JSON.stringify(completed),'tba.json'):[];
 const eligible=[],conflicts=[],unchanged=[];
 for(const row of rows){
  const old=M.get(state,M.lineupKey(eventCode,row.match));
  if(old&&!old.deleted&&M.canonical(old.value)===M.canonical(row.lineup)){unchanged.push(row.match);continue;}
  if((old&&!M.isResetTombstone(state,old))||M.SLOTS.some(slot=>{const r=M.get(state,M.observationKey(eventCode,row.match,slot));return r&&!M.isResetTombstone(state,r);})||M.live(state,M.activeKey(eventCode))?.value?.match===row.match){conflicts.push(row.match);continue;}
  eligible.push(row);
 }
 if(eligible.length)M.importSchedule(state,eventCode,eligible); // validate queue cap before presenting
 return {eligible,conflicts,unchanged,incomplete:cached.matches.length-completed.length,total:cached.matches.length};
}
function apply(state,eventCode,cached,expected){
 const next=preview(state,eventCode,cached);
 if(M.canonical(next)!==M.canonical(expected))throw Error('Schedule changed; review the TBA preview again.');
 return next.eligible.length?M.importSchedule(state,eventCode,next.eligible).state:state;
}
const C={KEY,BASE,eventKey,normalizeMatches,normalizeRankings,read,refresh,preview,apply,matchOrder};
if(typeof module!=='undefined')module.exports=C;else root.ScoutTba=C;
})(globalThis);
