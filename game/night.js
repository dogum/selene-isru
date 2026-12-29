// Plant minutes per play second = 1. One kg of H2 + eight of O2 produces
// 16 kWh net on the bus, after pumps and conditioning. Same tanks as Kite.
// Flight and fuel cell interlocks only reserve inventory, never create it.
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
export function cellPower(s,dt,solar,load){
 const o=s.o,c=o.cell
 if(!c)return 0
 // Backup cuts in at 35%, then waits for the battery to reach 55%.
 if(s.battery<=.35*s.cap)c.standby=true
 if(s.battery>=.55*s.cap)c.standby=false
 const on=c.mode==='night'?o.shadow:c.mode==='backup'&&c.standby
 c.kw=0
 if(!on||!o.refinery)return 0
 // Let the sun do the work first. Allow storage to absorb spare output
 // in backup. Never count energy clipped by a full battery.
 const need=Math.max(0,load-solar+(c.mode==='backup'?Math.max(0,.55*s.cap-s.battery)*60/dt:0))
 const kg=Math.min(freeFuel(o),Math.min(rating*(o.layout?.items.reduce((n,b)=>n+(b.kind==='cell'),0)||1),need)*dt/(60*yieldKWh))
 if(!kg)return 0
 c.kw=kg*yieldKWh*60/dt
 o.fuel-=kg;c.kg+=kg;c.kWh+=kg*yieldKWh
 // Condense product water first into the connected potable loop. Return
 // excess to bulk feed without stealing any space promised to crawlers.
 const potable=running(o,'water')?Math.min(kg,Math.max(0,o.waterCap-o.water)):0
 const bulk=Math.min(kg-potable,room(o))
 o.water+=potable;c.water+=potable
 o.raw+=bulk;c.returned+=bulk;c.purge+=kg-potable-bulk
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
