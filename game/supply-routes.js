import {goods,carriers,kinds,modes,passage,unload,cadence,initialWindow,travelTime,schedule} from './supply.js'
import {carrierHold,sendPod} from './supply-transfer.js'
import {outlook} from './outlook.js'
export const timeLeft=t=>{
 if(!Number.isFinite(t))return 'On hold'
 const n=Math.ceil(Math.max(0,t-1e-6))
 return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
}
export const countDown=t=>t<-.001?timeLeft(-t)+' late':timeLeft(t)+' left'
export function routeConflict(o,r,mode,driving){
 if(mode==='hold')return 'Choose a vehicle after landing'
 return mode==='rover'&&driving?'Exit the rover for auto pickup':carrierHold(o,r,mode)
}
// Learn a planning allowance from recent actual dispatches on this colony.
// Use a median, a nominal floor and a ceiling so one stranded driver cannot
// block future planning. An uncollected pod incurs separate rack wait time.
export function budget(o,via){
 const base=travelTime[via]
 if(via==='kite'||via==='hold')return base
 const runs=o.supply.history.filter(h=>!h.share&&h.via===via&&Number.isFinite(h.pickup)&&h.t>h.pickup)
  .slice(0,3).map(h=>h.t-h.pickup).sort((a,b)=>a-b)
 if(!runs.length)return base
 const median=runs.length===2?(runs[0]+runs[1])/2:runs[runs.length>>1]
 return Math.min(2*base,Math.max(base,Math.ceil(median-1e-6)))
}
// A carrier can only take another order after returning from the first.
export function arrivals(o,dummy){
 const p=o.supply,t=o.t,q=dummy?[...p.queue,dummy]:p.queue
 const gates=schedule(o,q),timing=new Map()
 const loaded=p.flight&&!p.flight.unloaded?p.flight.items:[]
 const eta=a=>p.rack.includes(a)?t:loaded.includes(a)?p.flight.arrival+unload:(gates.get(a.uid)??Infinity)+passage+unload
 const free={rover:t,kite:t,utility:t,hold:t}
 for(const a of carriers(o)){
  const via=a.via
  const returning=via==='rover'?o.depot.road.leg==='back':o.motors?.units.utility.leg==='home'
  const trip=budget(o,via)
  const elapsed=Number.isFinite(a.pickup)?Math.max(0,t-a.pickup):0
  free[via]+=via==='kite'?68-o.flight.t:Math.max(returning?3:trip/2,Math.min(trip*(returning?.5:1),trip-elapsed))
 }
 for(const a of [...p.rack,...loaded,...q].sort((a,b)=>eta(a)-eta(b))){
  const via=a.via,start=eta(a)
  free[via]=Math.max(free[via],start)+budget(o,via)
  timing.set(a.uid,{gate:gates.get(a.uid),north:start-t,home:free[via]-t})
 }
 return timing
}
export function nextDelivery(s,via,id='feed'){
 const o=s.o,p=o.supply,t=o.t,g=p.active?p.gate:t+initialWindow
 const {gate,north,home}=arrivals(o,{uid:-1,id,ready:null,via}).get(-1)
 const horizon=Number.isFinite(home)?home:cadence+passage+unload+budget(o,via)
 return {gate,cut:g-t,north,home,forecast:Object.fromEntries(kinds.map(id=>[id,outlook(s,id,horizon)]))}
}
// The dispatcher never takes a vehicle away from an active driver.
export function routePods(o,r,driving=false){
 const p=o.supply
 if(!p?.rack.length||p.dispatchAt>o.t)return
 p.dispatchAt=o.t+.5
 const busy=new Set()
 for(const a of [...p.rack]){
  const via=a.via
  if(!via||via==='hold'||busy.has(via))continue
  busy.add(via)
  const why=via==='rover'&&driving?'Exit the rover for auto pickup':sendPod(o,r,a.uid,via)
  if(why){a.reason=why;continue}
  p.signal++
  p.notice={title:modes[via]+' dispatched',body:goods[a.id].name+' at North.',tone:'linkbot'}
 }
}
export function cargoPhase(o,pod){
 const p=o.supply,f=p.flight
 if(o.flight?.pod===pod)return o.flight.t<34?'Kite outbound':'Kite returning'
 if(o.depot?.road?.pod===pod){
  const r=o.depot.road
  return (r.robot?'Rover':'Manual')+' · '+(r.robotHold||(r.leg==='out'?'outbound':'returning'))
 }
 const v=o.motors?.units.utility
 if(v?.pod===pod)return 'UT-01 · '+(v.hold||(v.leg==='home'?'returning':'outbound'))
 if(p.rack.includes(pod))return 'At North'
 if(f&&!f.unloaded&&f.items.includes(pod))return f.down?'Unloading':f.approach?'Descending':'Earth transit'
 return 'Queued'
}
export function statusLine(o){
 const p=o.supply
 if(!p?.active)return 'Resupply'
 const f=p.flight,t=o.t
 if(f&&!f.unloaded)return f.down?'Unloading · '+timeLeft(f.arrival+unload-t):'Tern · '+timeLeft(f.arrival-t)
 if(p.rack.length)return p.rack.length+' at North'
 const a=carriers(o)
 if(a.length)return a.length+' on route'
 if(p.queue.length)return o.noLink&&p.queue.some(a=>!a.ready)?'Relay offline':'Cutoff · '+timeLeft(p.gate-t)
 return 'Resupply · '+timeLeft(p.gate-t)
}
