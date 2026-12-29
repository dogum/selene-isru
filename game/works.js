// South works. Quantities are kg, L, kWh and completed physical items.
// A job takes custody of its feed once and retains it through policy holds.
import {running} from './circuits.js'
import {moved} from './layout-site.js'
export const works={x:-14,z:47,aim:2.3}
export function worksAt(o){
 const p=moved(o,'warehouse')
 return p?{x:p.x,z:p.z,aim:works.aim}:works
}
export const installs={
 store:['Cryogenic warehouse',3,0],tank:['Water main',2,0],belt:['Alloy conveyor',2,1],cell:['Assembly cell',2,1]
}
export const recipes={
 split:['Cut blanks',5,12,'1 ingot','2 blanks'],
 drive:['Wind servo',8,25,'2 blanks','1 servo kit'],
 kits:['Form fasteners',4,16,'1 blank','2 build kits']
}
export function network(o){
 return o.line??={water:0,pumped:0,melted:0,mode:'auto',minimum:1.2,rolling:true,
  load:null,moved:0,supply:0,priority:'shared',run:false,product:'drive',repeat:false,
  batch:null,blanks:0,drives:0,kits:0,cut:0,assembled:0,energy:0,processEnergy:0,kw:0,active:0}
}
const columns=[[-55,-1,.88],[-55,12,.47],[-55,25,.47],[-55,47,.55],[-40,47,.47],[-27,47,.47]]
// Mobile items are already colliders in the layout. Only the original
// warehouse slab (with its attached wings) has supports at South Works.
export const worksBodies=o=>o.line?.store&&!moved(o,'warehouse')?
 [[-17.6,47,2.65],[-14,47,2.66],[-10.4,47,2.6],...(!o.flow&&o.line.belt?columns:[])]:[]
export function worksHold(o,id,points=[]){
 const l=network(o)
 if(!o.crew||!Object.hasOwn(installs,id)||l[id])return 'Unavailable'
 if(o.flow&&id==='belt')return 'Lay a belt from the mill outlet instead'
 if(!l.store&&id!=='store')return 'Build the warehouse first'
 const [,kits,frames]=installs[id]
 if(o.parts<kits||o.components<frames)return 'Need '+kits+' kits'+(frames?' and a frame':'')
 if(id==='belt'&&points.some(p=>p&&columns.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<4.6)))return 'Clear the conveyor path'
 if(id==='store'&&!o.layout&&points.some(p=>p&&Math.hypot(p.x-works.x,p.z-works.z)<10))return 'Clear the south foundation'
 return ''
}
export function lineAction(o,k,v,points){
 const l=network(o)
 // A stale card cannot buy a ghost conveyor or spend a servo on a
 // retired drive. The route tool owns all physical connections.
 if(o.flow&&['run','product','repeat','roll','boost','priority','stock'].includes(k))return false
 if(k==='add'){
  if(worksHold(o,v,points))return false
  o.parts-=installs[v][1];o.components-=installs[v][2];l[v]=true
 }else if(k==='priority'&&['shared','frames','shop'].includes(v))l.priority=v
 else if(k==='stock'&&['0','1','9'].includes(v))l.minimum=Number(v)===1?1.2:Number(v)
 else if(k==='water'&&l.tank&&['auto','fill','off'].includes(v))l.mode=v
 else if(k==='run'&&l.cell)l.run=!l.run
 else if(k==='repeat'&&l.cell)l.repeat=!l.repeat
 else if(k==='product'&&l.cell&&['drive','kits','split'].includes(v))l.product=v
 else if(k==='roll'&&l.belt)l.rolling=!l.rolling
 else if(k==='boost'&&l.belt&&l.drives&&!l.boost){l.drives--;l.boost=true}
 else return false
 return true
}
const need=id=>id==='drive'?2:id==='kits'?1:0
export function nextWork(o){
 const l=o.line
 if(l.batch)return l.batch.id
 const p=l.product
 if(p==='drive'&&l.drives>=4||p==='kits'&&o.parts>=19)return ''
 if(p==='split'&&l.blanks>6)return ''
 if(p==='split'||l.blanks<need(p))return o.metal?'split':''
 return p
}
export const workUnits=(o,kind)=>(o.layout?.items||[]).filter(b=>b.kind===kind)
export const cutBelts=o=>(o.flow?.links||[]).filter(e=>e.from==='cut'&&e.mode==='belt'&&e.item==='metal')
export function cutBelt(o,id){
 const belts=cutBelts(o)
 if(typeof id==='string'&&id)return belts.find(e=>e.id===id)
 return belts.find(e=>!e.paused&&e.packets.length)||belts.find(e=>!e.paused)||belts[0]
}
export function workStage(b,l){
 return l.product==='split'||!(b.storage.blanks>=(l.product==='drive'?2:1))?'split':l.product
}
export function reason(o){
 const l=o.line
 if(o.flow){
  const cells=workUnits(o,'assembly'),active=cells.filter(b=>b.rate>0)
  return !l.run?'Stopped':active.length?active.length+' / '+cells.length+' machining':cells[0]?.why||'Waiting for an ingot'
 }
 return !l.run?'Stopped':o.noLink?'Connect the relay':o.refuge?'Crew sheltering':
  !nextWork(o)?l.product==='drive'&&l.drives>=4||l.product==='kits'&&o.parts>=19||l.product==='split'&&l.blanks>6?'Output rack full':'Waiting for an ingot':
  !l.motor&&l.priority==='frames'&&o.machine&&o.components<6&&o.metal===1&&nextWork(o)==='split'?'Last ingot held for frames':
  !l.motor?'Waiting for grid power':recipes[l.batch?.id||nextWork(o)][0]
}
// A rover or a worker can deliver alloy without using the conveyor.
export function monitorWorks(o,followingBelt){
 const l=o.line,pct=part=>Math.floor(100*part.u)+'%'
 if(o.flow){
  if(followingBelt){
   const route=cutBelt(o,followingBelt)
   if(!route)return 'Line recovered'
   return (route.paused?'Paused':route.why)+' · '+route.packets.length+' aboard · '+route.delivered+' delivered'
  }
  if(l.cell)return reason(o)+' · '+l.cut+' ingots cut · '+l.assembled+' drives made'
  const ice=workUnits(o,'warehouse').reduce((n,b)=>n+(b.storage.ice||0),0)
  return 'Warehouses · '+ice.toFixed(2)+' kg ice · '+o.raw.toFixed(2)+' kg at Hab 01'
 }
 if(followingBelt&&l.belt){
  const state=!l.rolling?'Belt paused':!l.load?o.metal>=8?'Workshop rack full':'Waiting at West cut':l.beltKW?'In transit':'Waiting for grid power'
  return state+(l.load?' '+pct(l.load):'')+' · Belt deliveries '+l.moved+' · Workshop ingots '+o.metal
 }
 if(!l.cell)return 'Stored ice '+o.raw.toFixed(1)+' kg'+(l.tank?' · Water '+l.water.toFixed(1)+' L':'')
 const state=l.run?reason(o):l.batch?'Paused':'Idle'
 return state+(l.batch?' '+pct(l.batch):'')+' · Ingots cut '+l.cut+' · Servos ready '+l.drives
}
// Alternate which machine may claim the last ingot in Shared mode.
export const shopFirst=o=>!o.flow&&o.line?.run&&o.line.cell&&nextWork(o)==='split'&&!o.line.batch&&
 (o.line.priority==='shop'||o.line.priority==='shared'&&o.line.turn)
export function worksStep(o,dt,take,enabled,record){
 const l=o.line
 if(!l?.store)return
 l.kw=l.motor=l.pump=l.beltKW=l.supply=0
 if(o.flow)return
 if(!enabled||o.noLink||o.refuge)return
 const draw=request=>{
  const kw=request*take(request)
  l.energy+=kw*dt/60;l.kw+=kw
  return kw
 }
 // A heat-traced line holds a separate buffer. Feeding the habitat needs a
 // working purifier, separate from the basic life-support feed.
 if(l.tank&&l.mode!=='off'){
  if(l.mode==='auto'&&running(o,'water')&&o.water<o.waterCap&&l.water>0){
   const qty=Math.min(l.water,o.waterCap-o.water,dt*.04)
   l.supply=draw(.4*qty/(dt*.04))
   const sent=Math.min(qty,l.supply*dt*.1)
   l.water-=sent;l.pumped+=sent;o.water+=sent
  }
  const qty=Math.min(6-l.water,Math.max(0,o.raw-l.minimum),dt*.025)
  if(qty>1e-10){
   l.pump=draw(1.5*qty/(dt*.025))
   const melted=Math.min(qty,l.pump*dt/60)
   l.water+=melted;o.raw-=melted;l.melted+=melted
  }
 }
 if(l.belt&&l.rolling){
  const pending=o.bots?.filter(b=>b.mode==='pick'&&b.ticket==='metal').length||0
  if(!l.load&&o.ingots>pending&&o.metal<8){o.ingots--;l.load={u:0}}
  if(l.load){
   const secs=l.boost?16:32
   l.beltKW=draw(Math.min(1.2,(1-l.load.u)*1.2*secs/dt))
   l.load.u+=l.beltKW*dt/(1.2*secs)
   if(l.load.u>=1-1e-9){l.load=null;l.moved++;o.metal++}
  }
 }
 if(!l.cell||!l.run)return
 const id=nextWork(o)
 if(!id)return
 // Let a waiting frame press claim the remaining billet in Frames mode.
 if(!l.batch&&id==='split'&&l.priority==='frames'&&o.machine&&o.components<6&&o.metal<=1)return
 const [,kw,duration]=recipes[id]
 l.motor=draw(Math.min(kw,(1-(l.batch?.u||0))*kw*duration/dt))
 if(!l.motor)return
 if(!l.batch){
  if(id==='split'){o.metal--;l.turn=false}
  else l.blanks-=need(id)
  l.batch={id,u:0}
 }
 l.active+=dt;l.processEnergy+=dt*l.motor/60
 l.batch.u+=l.motor*dt/(kw*duration)
 if(l.batch.u<1-1e-9)return
 l.batch=null
 if(id==='split'){l.blanks+=2;l.cut++}
 if(id==='drive'){l.drives++;l.assembled++}
 if(id==='kits'){o.parts+=2;l.kits+=2}
 if(id!=='split'||l.product==='split'){
  if(!l.repeat)l.run=false
  record(o,'South works',recipes[id][4]+' ready. '+l.processEnergy.toFixed(1)+' kWh used in production so far.')
 }
}
