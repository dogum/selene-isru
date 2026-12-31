import {tradeIce} from './community.js'
import {kiteLoad} from './recipes.js'
import {meter} from './factory.js'
import {refine} from './layout-flow.js'
import {deliverPod} from './supply.js'
import {padBusy} from './civil.js'
import {shopFirst} from './works.js'
// One play second = one process minute. Surface transport uses a separate
// real-time flight clock, just like walking and crew descent.
import {starterOn,powered} from './flow.js'
import {flightThreshold,feed} from './night.js'
import {running} from './circuits.js'
export const yard={x:55,z:-30,aim:2.95},port={x:58,z:-10,aim:3.85}
import {manifests,available,depotState,resupply,receive,receiver} from './depot.js'
export {manifests,available}
export function stocks(o){
 for(const k of ['ingots','metal','components','casting','built','exported','flights','fuel','spent','refined','slag','recut'])o[k]??=0
 return o
}
export function clearance(s){
 const o=s.o
 return !o.annex?'Install Annex 02':o.crew!==2?'Four aboard':o.rotation?'Transfer inbound':
  !running(o,'water')?'Connect a purifier':!running(o,'relay')||o.noLink?'Connect the relay':
  s.battery<7?'Store 7 kWh':o.water<2.5?'Store 2.5 L of water':s.oxygen<.78?'Store 780 g of oxygen':
  o.stability<90?'Restore 90% integrity':o.shadow?'Wait for sunlight':''
}
export function approve(s){
 if(clearance(s))return false
 s.o.rotation=32;return true
}
export function buildUnit(o,id,west=false){
 stocks(o)
 if(!o.crew||o[id]||!['annex','refinery','pad'].includes(id))return false
 if(id==='annex'){
  if(o.parts<3)return false
  o.parts-=3;o.west=west
 }else{
  if(id==='pad'&&padBusy(o))return false
  const kits=id==='pad'&&o.civil?.pad?0:2
  if(o.components<1||o.parts<kits)return false
  o.parts-=kits;o.components--
 }
 o[id]=true
 return true
}
// A local Kite round trip is paid at the selected pad. The exchange and
// delivered ingots can disappear only by a real pickup, never a timer.
export function localHold(o,b){
 if(!o?.moon||!b||b.kind!=='pad')return 'Choose a cargo pad'
 if(o.flight)return 'Kite in flight'
 if(!o.layout.items.some(x=>x.kind==='exchange'))return 'Build a trading post'
 const a=b.ship
 if(a&&(a.flight||a.stand||a.progress||a.building||a.order||a.countdown!=null)||b.proof>0)return 'Pad occupied'
 if(!powered(o,b.id)||b.off)return 'Wire this pad'
 if(!(b.storage.propellant>=9))return 'Needs 9 kg of propellant'
 if(!(b.storage.ice>=1.2-1e-8))return 'Needs 1.2 kg ice'
 if(b.storage.metal>46)return 'Make room for two ingots'
 return ''
}
export function sendKite(o,b){
 const hold=localHold(o,b)
 if(hold)return hold
 const e=o.layout.items.filter(n=>n.kind==='exchange').sort((a,c)=>Math.hypot(a.x-b.x,a.z-b.z)-Math.hypot(c.x-b.x,c.z-b.z))[0]
 b.storage.ice=Math.max(0,b.storage.ice-1.2);b.storage.propellant-=9
 o.layout.launch=b.id
 b.nextKite=o.t+900
 meter(o,kiteLoad,{});o.spent+=9
 o.flight={local:true,id:'feed',t:0,ice:1.2,origin:{id:b.id,x:b.x,z:b.z,stop:{id:e.id,x:e.x,z:e.z}}}
 return ''
}
export function launchHold(o){
 if(o.moon)return 'Send from the placed cargo pad'
 if(padBusy(o))return 'Grader on apron'
 if(!o.pad||!o.refinery)return 'Build the pad and skid'
 if(o.flight)return 'Kite in flight'
 if(padOf(o).ship?.progress||padOf(o).ship?.building)return 'Flight deck occupied'
 if(padOf(o).proof>0)return 'Static fire in progress'
 if(o.noLink||!running(o,'relay'))return 'Connect the relay'
 const pad=padOf(o),fuel=o.flow?pad.storage?.propellant||0:0
 const connected=feed(o,'pad',pad.id)
 if(o.flow&&!powered(o,pad.id))return 'Wire departure pad to grid'
 if(!connected&&fuel<9)return 'Connect a fuel pipe to the departure pad'
 if(connected&&fuel+(o.fuel||0)+1e-9<flightThreshold(o))return 'Store '+flightThreshold(o)+' kg of propellant'
 return ''
}
export const padOf=o=>o?.flight?.origin||o?.layout?.items.find(b=>b.kind==='pad'&&b.id===o.layout.launch)||o?.layout?.items.find(b=>b.kind==='pad')||port
export function launch(o,id,pod=null){
 stocks(o)
 if(launchHold(o)||!Object.hasOwn(manifests,id))return false
 const d=depotState(o)
 if(pod){
  const slot=o.supply?.rack.indexOf(pod)??-1
  if(slot<0||pod.id!==id||!o.supply.open.includes(pod.uid))return false
  o.supply.rack.splice(slot,1)
 }else{
  if(available(o)<1||!d.stock[id])return false
  d.stock[id]--;o.exported++
 }
 const site=padOf(o),local=o.flow?Math.min(kiteLoad.propellant,site.storage?.propellant||0):0
 if(local)site.storage.propellant-=local
 o.fuel=Math.max(0,o.fuel-(kiteLoad.propellant-local));o.spent+=kiteLoad.propellant;meter(o,kiteLoad,{})
 const {x,z,id:pad}=site
 o.flight=pod?{id,t:0,pod}:{id,t:0}
 if(pad)o.flight.origin={x,z,id:pad}
 return true
}
// Short powered climb and braking burn. Ballistic midcourse at 1.62 m/s².
// Return is the time reverse. Use the surveyed pad separation for horizontal burns.
export const span=Math.hypot(receiver.x-port.x,receiver.z-port.z)
export function trajectory(t){
 const u=Math.min(t,68-t),v=Math.max(0,Math.min(28,u)),r=Math.min(v,28-v)
 const x=span*(v<2?v*v/4:v>26?26-(28-v)**2/4:v-1)/26
 const y=r<2?4.86*r*r:19.44+19.44*(r-2)-.81*(r-2)**2
 return {x,y,burn:u<28&&r<2,tilt:(v<14?1:-1)*Math.min(1,r*2,14-r)*.28}
}
const defaultPad=port
export function flightPose(t,height,trim,port=defaultPad){
 const p=trajectory(t),u=p.x/span
 const stop=port.stop||receiver
 const a=height(port.x,port.z)+1.562,b=height(stop.x,stop.z)+1.56
 return {...p,x:port.x+u*(stop.x-port.x)+(trim?.x||0),z:port.z+u*(stop.z-port.z)+(trim?.z||0),y:a+(b-a)*u+p.y}
}
export function industryStep(s,dt,take,enabled,record){
 const o=stocks(s.o)
 resupply(o,dt)
 if(o.rotation>0){
  o.rotation=Math.max(0,o.rotation-dt)
  if(!o.rotation){
   if(clearance(s)){record(o,'Transfer held','Resupply Annex 02 and clear the crew again.')}
   else{o.crew=4;record(o,'Second watch','Imani and Costa moved into Annex 02. Crew oxygen and water demand doubled.')}
  }
 }
 if(o.flight?.local){
  const f=o.flight
  f.t+=dt
  if(f.t>=34&&f.ice){
   const shop=o.layout.items.find(n=>n.id===f.origin.stop.id)
   if(shop&&(f.metal=tradeIce(o,shop,f.ice))){f.ice=0;o.exported++}
  }
  if(f.t>=68-1e-7){
   const pad=o.layout.items.find(n=>n.id===f.origin.id)
   if(pad){
    const item=f.ice?'ice':'metal',q=f.ice||f.metal
    if((pad.storage[item]||0)+q>48){f.t=68;f.hold='Clear the pad store';return}
    pad.storage[item]=(pad.storage[item]||0)+q
    record(o,'Kite returned',f.ice?'Trading post removed. Cargo returned.':'Two ingots at pad '+pad.id)
    o.flights++;o.flight=null
   }
  }
 }else if(o.flight){
  if(!o.flight.pod&&o.flight.t<34&&o.flight.t+dt>=34)o.depot.received++
  o.flight.t+=dt
  if(o.flight.t>=68-1e-7){
   const {id,pod}=o.flight,[,item]=manifests[id]
   if(pod)deliverPod(o,pod)
   else receive(o,id)
   o.flight=null;o.flights++
   record(o,'Kite • Cargo received',item+(pod?' from Earth.':'. One 1.2 kg pallet exported.'))
  }
 }
 o.fabricatorKW=0;o.refineryKW=o.authority?.yard?(o.authority.yardKW||0):0
 // One local airframe. A missed slot waits for the same live interlocks
 // as a manual flight, without building up a backlog of departures.
 if(o.moon&&o.kitePad&&!o.flight&&!o.refuge&&!o.noLink){
  const pad=o.layout.items.find(b=>b.id===o.kitePad&&b.kind==='pad')
  if(pad&&!(pad.nextKite>o.t)&&!sendKite(o,pad))record(o,'Kite departed','Ice for the exchange')
 }
 if(!o.flight&&o.repeatFlight&&!o.refuge&&launch(o,o.repeatFlight)){
  record(o,'Kite • Automatic departure',manifests[o.repeatFlight][0]+' manifest dispatched.')
 }
 if(o.layout&&o.refinery&&!enabled)refine(o,dt,take,false)
 if(!enabled)return
 if(o.machine&&starterOn(o,'bench')&&(o.casting||o.metal&&(!shopFirst(o)||o.metal>1))&&o.components<6){
  if(!o.casting){o.metal--;meter(o,{metal:1},{});o.casting=1;if(o.line)o.line.turn=true}
  const kw=Math.min(8,o.casting*8*30/dt)
  o.fabricatorKW=kw*take(kw)
  o.casting=Math.max(0,o.casting-dt*o.fabricatorKW/(8*30))
  if(o.casting<1e-8){
   o.casting=0;o.components++;o.built++;meter(o,{},{frames:1})
   record(o,'Assembly ready','One 20 kg structural frame available at the workshop.')
  }
 }
 if(o.layout&&o.refinery)return refine(o,dt,take,true)
 if(o.refinery&&!o.authority?.yard&&o.crack&&!o.cell?.kw&&o.fuel<18&&o.raw>0){
  // 9 kg water per 50 kWh produces a batch of 1 kg H₂ + 8 kg O₂.
  const rate=9/(50*60)
  const kw=Math.min(12,Math.min(18-o.fuel,o.raw)/(dt*rate))
  o.refineryKW=kw*take(kw)
  const ice=Math.min(o.raw,dt*rate*o.refineryKW)
  o.raw-=ice;o.fuel+=ice;o.refined+=ice
  if(o.fuel>18-1e-8)o.fuel=18
  else if(Math.abs(o.fuel-9)<1e-8)o.fuel=9
 }
}
