import {meter} from './factory.js'
// Plant minutes per play second = 1. One kg of H2 + eight of O2 produces
// 16 kWh net on the bus, after pumps and conditioning. Same tanks as Kite.
// Flight and fuel cell interlocks only reserve inventory, never create it.
import {attached,powered,transfer} from './flow.js'
import {room} from './fleet.js'
import {running} from './circuits.js'
export const rating=6, yieldKWh=16/9, targetKWh=3
export const flightThreshold=o=>9+(o.cell?.priority==='hab'?4.5:0)
export const freeFuel=o=>Math.max(0,o.fuel-(o.cell?.priority==='kite'?9:0))
export function installCell(o){
 if(!o.crew||!o.refinery||o.cell||!(o.components>=1&&o.parts>=2))return false
 o.parts-=2;o.components--
 o.cell=newCell()
 return true
}
export function newCell(){return {mode:'night',priority:'hab',kw:0,kg:0,kWh:0,water:0,returned:0,purge:0,
  standby:false,history:[],trial:null,badge:null,name:''}
}
export function configure(o,setting,value){
 const options={mode:['night','backup','off'],priority:['hab','kite','share']}
 if(!o.cell||!Object.hasOwn(options,setting)||!options[setting].includes(value))return false
 o.cell[setting]=value
 if(setting==='mode')o.cell.standby=false
 return true
}
export function nameColony(o,value){
 const name=Array.from(String(value).normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ’'.-]/gu,'').trim().replace(/ +/g,' ')).slice(0,24).join('').trim()
 if(!o.cell?.badge||!/[\p{L}\p{N}]/u.test(name))return false
 o.cell.name=name
 return true
}
// A hard plumbed Hab manifold supplies a pad or stack only over an open
// propellant umbilical. An independent source can fill its local tank.
export function feed(o,kind,id){
 if(!o.flow)return true
 if(!id)id=kind==='pad'?o.layout.launch:o.layout.items.find(b=>b.kind===kind)?.id
 if(!id)return false
 return attached(o,id).some(e=>!e.paused&&e.mode==='pipe'&&e.item==='propellant'&&e.from==='hub'&&e.to===id)
}
function stacks(o,on,need,dt){
 const units=o.layout.items.filter(b=>b.kind==='cell'),shared=[],independent=[]
 for(const b of units){
  b.kw=b.rate=0
  const direct=feed(o,'cell',b.id)
  const local=b.storage.propellant||0
  b.why=b.off?'Off':!powered(o,b.id)?'Wire to grid':!direct&&!local?'Connect fuel pipe':
   !on||!need?'Standby':!local&&!freeFuel(o)?'Fuel reserved or empty':''
  b.state=b.off||b.why==='Standby'?'idle':'waiting'
  if(!b.why)(direct?shared:independent).push(b)
 }
 const perKW=dt/(60*yieldKWh)
 let demand=need*perKW,total=0
 o.cell.routed=0
 const burn=(b,mass)=>{
  const draw=Math.min(b.storage.propellant||0,mass)
  if(draw)b.storage.propellant-=draw
  o.fuel-=mass-draw
  b.kw=mass/perKW;b.rate=b.kw/rating
  b.state=mass?'running':'waiting'
  b.why=mass?'Running':'Fuel reserved or empty'
  // A plumbed product port collects condensate locally. The standard
  // manifold handles any overflow still connected to the habitat.
  if(attached(o,b.id).some(e=>e.from===b.id&&e.item==='water'))o.cell.routed+=transfer(o,b.id,'water',mass)
  total+=mass;demand=Math.max(0,demand-mass)
 }
 // First satisfy the small, self-contained tanks. Split remaining
 // demand fairly across all connected stacks, even on a low header.
 independent.sort((a,b)=>a.storage.propellant-b.storage.propellant)
 for(let i=0;i<independent.length;i++){
  const b=independent[i]
  burn(b,Math.min(rating*perKW,b.storage.propellant,demand/(independent.length-i+shared.length)))
 }
 const count=shared.length
 if(count){
  const budget=freeFuel(o)/count,want=Math.min(rating*perKW,demand/count)
  for(const b of shared)burn(b,Math.min(want,(b.storage.propellant||0)+budget))
 }
 return total
}

export function cellPower(s,dt,solar,load){
 const o=s.o,c=o.cell
 if(!c)return 0
 // Backup cuts in at 35%, then waits for the battery to reach 55%.
 if(s.battery<=.35*s.cap)c.standby=true
 if(s.battery>=.55*s.cap)c.standby=false
 const on=c.mode==='night'?o.shadow:c.mode==='backup'&&c.standby
 c.kw=0
 if((!on||!o.refinery)&&!o.flow)return 0
 // Let the sun do the work first. Allow storage to absorb spare output
 // in backup. Never count energy clipped by a full battery.
 const need=Math.max(0,load-solar+(c.mode==='backup'?Math.max(0,.55*s.cap-s.battery)*60/dt:0))
 const kg=o.flow?stacks(o,on,need,dt):Math.min(freeFuel(o),Math.min(rating*(o.layout?.items.reduce((n,b)=>n+(b.kind==='cell'),0)||1),need)*dt/(60*yieldKWh))
 if(!kg)return 0
 c.kw=kg*yieldKWh*60/dt
 if(!o.flow)o.fuel-=kg
 c.kg+=kg;c.kWh+=kg*yieldKWh
 // Condense product water first into the connected potable loop. Return
 // excess to bulk feed without stealing any space promised to crawlers.
 const available=kg-(o.flow?c.routed:0)
 const potable=running(o,'water')?Math.min(available,Math.max(0,o.waterCap-o.water)):0
 const bulk=Math.min(available-potable,room(o))
 o.water+=potable;c.water+=potable+(kg-available)
 meter(o,{propellant:kg},{ice:bulk,water:potable+kg-available});o.raw+=bulk;c.returned+=bulk;c.purge+=available-potable-bulk
 return c.kw
}
function problem(o){
 return o.crew!==4?'Four crew needed from dusk':o.refuge||o.interrupted?'Life support interrupted':
  o.noLink?'Relay lost':!running(o,'water')?'Water station offline':''
}
// A late installation or crew transfer cannot qualify a partial crossing.
// Saved trials contain everything needed to continue exactly once.
export function dusk(s,duration){
 const o=s.o,c=o.cell
 if(!c)return
 c.trial={cycle:o.cycles+1,start:o.t,duration,kWh:0,low:s.battery,charge:s.battery/s.cap,oxygen:s.oxygen,
  water:o.water,problem:problem(o)}
}
export function audit(s,dt){
 const o=s.o,c=o.cell,r=c?.trial
 if(!r||!o.shadow)return
 r.problem||=problem(o)
 r.low=Math.min(r.low,s.battery)
 r.charge=Math.min(r.charge,s.battery/s.cap)
 r.water=Math.min(r.water,o.water)
 r.oxygen=Math.min(r.oxygen,s.oxygen)
 r.kWh+=c.kw*dt/60
}
export function dawn(o,record){
 const c=o.cell,r=c?.trial
 if(!r)return
 if(r.kWh+1e-8<targetKWh&&r.charge<.8)r.problem||='Below 3 kWh and 80% charge'
 c.trial=null
 c.history.unshift(r)
 c.history.length=Math.min(c.history.length,4)
 if(!r.problem&&!c.badge){
  c.badge={...r,at:o.t}
  record(o,'First Lunar Colony','Four crew safe through a full shadow. Name your colony in Night watch.')
 }else record(o,'Night watch · '+r.cycle,r.problem||('Four crew covered · '+r.kWh.toFixed(2)+' kWh from the stack.'))
}
