/* SPDX-License-Identifier: GPL-3.0-only. Team 6344.
 * Editable practice templates; no official scoring calculations or game rules.
 * References: FIRST 2025 REEFSCAPE and 2026 REBUILT game overviews.
 */
(function(root){
"use strict";
const entry=(id,phase,label,type="count",options)=>({id,phase,label,type,...(options?{options}:{})});
const common=prefix=>[
 entry(prefix+"-defense","General","Defense effectiveness","choice",["Not played","Low","Medium","High"]),
 entry(prefix+"-reliability","General","Robot reliability","choice",["Reliable","Intermittent","Stopped"]),
 entry(prefix+"-pickup","General","Primary intake source","choice",["Floor","Human player","Mixed","Other"]),
];
const coral=(phase,prefix)=>[1,2,3,4].map(i=>entry(prefix+"-coral-l"+i,phase,"Coral L"+i+" scored"));
const metric=(id,phase,label,type,options,hint,quick=false)=>({...entry(id,phase,label,type,options),hint,...(quick?{quickSteps:[5,10]}:{})});
const templates={
 generic:{label:"Generic FRC practice",form:null},
 reefscape2025:{label:"2025 REEFSCAPE (practice)",form:{name:"2025 REEFSCAPE practice",fields:[
  entry("reef-auto-leave","Auto","Left starting zone","boolean"),...coral("Auto","reef-auto"),
  entry("reef-auto-processor","Auto","Algae to processor"),entry("reef-auto-net","Auto","Algae to net"),
  ...coral("Teleop","reef-tele"),
  entry("reef-tele-processor","Teleop","Algae to processor"),entry("reef-tele-net","Teleop","Algae to net"),
  entry("reef-removed","Teleop","Algae removed from reef"),entry("reef-misses","Teleop","Coral placement misses"),
  entry("reef-climb","Endgame","Barge result","choice",["None","Parked","Shallow cage","Deep cage"]),
  ...common("reef")
 ]}},
 rebuilt2026Legacy:{label:"2026 REBUILT (legacy shift-by-shift)",form:{name:"2026 REBUILT practice",fields:[
  entry("reb-auto-fuel","Auto","Fuel scored (estimate)"),entry("reb-auto-climb","Auto","Tower level 1 reached","boolean"),
  ...[1,2,3,4].map(i=>entry("reb-shift-"+i,"Teleop","Shift "+i+" fuel scored (estimate)")),
  entry("reb-transition","Teleop","Transition fuel scored (estimate)"),
  entry("reb-crossing","Teleop","Obstacle crossing","choice",["Bump","Trench","Both","None"]),
  entry("reb-end-fuel","Endgame","Endgame fuel scored (estimate)"),
  entry("reb-climb","Endgame","Final tower level","choice",["None","Level 1","Level 2","Level 3"]),
  entry("reb-climb-attempt","Endgame","Climb attempted","boolean"),...common("reb")
 ]}},
 rebuilt2026Combined:{label:"2026 REBUILT (simplified combined TELEOP)",form:{name:"2026 REBUILT · Student training",fields:[
  metric("rb26-auto-fuel","Auto","Active-hub fuel · estimated","count",null,"Only your robot's observed fuel entering its hub in the 20-second autonomous period. Use batches and mark Not observed if unsure.",true),
  metric("rb26-auto-leave","Auto","Moved off starting line","boolean",null,"Capability observation only, not a scoring bonus."),
  metric("rb26-auto-climb","Auto","Observed tower level 1","boolean",null,"At autonomous end, robot appears lifted clear of carpet/base. Only level 1 earns AUTO tower points."),
  metric("rb26-tele-fuel","Teleop","Active-hub fuel · estimated (all TELEOP)","count",null,"Count your robot only in active-hub windows, including transition and final 30 seconds. Use +5/+10 estimates; don't double-count endgame.",true),
  metric("rb26-cycles","Teleop","Completed scoring runs","count",null,"One pickup/return to the hub and firing sequence = one run; tally each once."),
  metric("rb26-feeding","Teleop","Feeding during inactive hub","choice",["None","Occasional","Frequent"],"Observed passing/moving fuel toward partners rather than scoring in an inactive hub."),
  metric("rb26-crossing","Teleop","Obstacle crossing","choice",["Bump","Trench","Both","Neither"],"Choose observed ways the robot crossed between zones."),
  metric("rb26-pickup","Teleop","Main fuel pickup source","choice",["Field floor","Depot","Human player","Mixed","None"],"Choose the most common observed source; use Mixed when no clear primary source."),
  metric("rb26-climb-attempt","Endgame","Climb attempted","boolean",null,"Did the robot visibly attempt to climb during driver control?"),
  metric("rb26-climb","Endgame","Observed final tower level","choice",["None","Level 1","Level 2","Level 3"],"Estimate final position only: L1 clear of base/carpet; L2 bumpers above low rung; L3 above middle rung. Not an official ruling."),
  metric("rb26-defense","General","Defense effectiveness","choice",["Not played","Low","Medium","High"],"Not played = no defense; Low = little delay; Medium = sometimes disruptive; High = repeatedly disruptive."),
  metric("rb26-reliability","General","Robot reliability","choice",["Reliable","Intermittent","Stopped"],"Reliable = operational throughout; intermittent = noticeable problems/recovery; stopped = unable to continue."),
  metric("rb26-confidence","General","Fuel estimate confidence","choice",["Clear view","Approximate","Limited visibility"],"Choose how well you could observe both fuel estimates; if either count is unreliable, use Not observed for that count.")
 ]}}
};
// Keep the previous combined form and legacy form unchanged. The new default
// assigns a distinct field to each game period; no aggregate teleop counter
// is present, so students cannot accidentally count endgame twice.
const combined=templates.rebuilt2026Combined.form.fields;
const copyField=id=>JSON.parse(JSON.stringify(combined.find(f=>f.id===id)));
const periodFuel=(id,phase,label,timing,alternating=false)=>metric(id,phase,label+" fuel scored (estimate)","count",null,
 timing+" · Estimate only your robot's fuel entering an active hub. "+(alternating?"If inactive and you watched no scoring, mark 0. ":"Both hubs active. ")+"Use batches; if missed or unsure mark Not observed.",true);
templates.rebuilt2026={label:"2026 REBUILT (student training by shift • default)",form:{name:"2026 REBUILT · Student training (by shift)",fields:[
 periodFuel("rb26-auto-fuel","Auto","AUTO","20 seconds"),
 copyField("rb26-auto-leave"),copyField("rb26-auto-climb"),
 periodFuel("rb26-transition-fuel","Teleop","Transition","2:20–2:10"),
 periodFuel("rb26-shift1-fuel","Teleop","Shift 1","2:10–1:45",true),
 periodFuel("rb26-shift2-fuel","Teleop","Shift 2","1:45–1:20",true),
 periodFuel("rb26-shift3-fuel","Teleop","Shift 3","1:20–0:55",true),
 periodFuel("rb26-shift4-fuel","Teleop","Shift 4","0:55–0:30",true),
 copyField("rb26-cycles"),copyField("rb26-feeding"),copyField("rb26-crossing"),copyField("rb26-pickup"),
 periodFuel("rb26-end-fuel","Endgame","Endgame","0:30–0:00"),
 copyField("rb26-climb-attempt"),copyField("rb26-climb"),
 copyField("rb26-defense"),copyField("rb26-reliability"),
 metric("rb26-confidence","General","Fuel estimate confidence","choice",["Clear view","Approximate","Limited visibility"],"Choose how well you could observe the phase fuel estimates. If a particular phase was missed or unreliable, mark Not observed for that phase.")
]}};
// An existing event may have an old implicit generic form, explicit form,
// observations, or tombstones. Never rewrite it with the training default.
function hasFormHistory(state,event){
 return state.records.some(r=>{const [kind,e]=JSON.parse(r.key);return e===event&&["form","active","observation","receipt","rejection"].includes(kind)});
}
function currentEventForm(state,event,M){
 const saved=M.live(state,M.formKey(event));if(saved)return {form:saved.value,version:saved.rev};
 return hasFormHistory(state,event)?{form:M.defaultForm(),version:"generic-v1"}:{form:M.clone(templates.rebuilt2026.form),version:"rebuilt-shifts-training-v1"};
}
function installNewEventForm(state,event,M){
 if(!M.validEvent(event)||hasFormHistory(state,event))return state;
 return M.write(state,M.formKey(event),M.clone(templates.rebuilt2026.form));
}
const api={templates,hasFormHistory,currentEventForm,installNewEventForm};
if(typeof module!=="undefined")module.exports=api;else root.ScoutTemplates=api;
})(typeof globalThis!=="undefined"?globalThis:this);
