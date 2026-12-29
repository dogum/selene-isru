import {oYield} from './recipes.js'
import {meter} from './factory.js'
import {helm} from './helm.js'
// West cut. Mass in kg, power in kW. One second at 1x is one plant minute.
// A batch is reserved as soon as a stroke begins. Interrupted work never
// needs to take the same material or pay for the same energy twice.
export const cut={x:-55,z:-20,length:14}
export const exclusion=[[-59,-20,1.9],[-59,-24,1.6],[-55,-3,1.55],
 ...Array.from({length:6},(_,i)=>[-55,-20+i*2.8,1.85])]
export const stages={
 dig:['Cutting the bank',8,6],haul:['Hauling to the mill',11,4],
 tip:['Tipping into the bin',5,3],mill:['Forming footings',14,10],
 smelt:['Separating alloy',42,14],blanket:['Packing insulation',10,6],back:['Returning empty',10,3]
}
export const fresh=()=>({bank:1280,bucket:0,bed:0,bin:0,batch:0,used:0,pads:0,layers:0,
 job:'',u:0,auto:false,recipe:'blanket',atMill:false,kWh:0,kw:0,loads:0,hold:'',paused:false})
export const criticalKW=o=>5.6+(o.annex?2:0)-(o.quarry?.layers||0)*.4-(o.civil?.shield ? .6 : 0)
export const roundTrips=q=>q.loads-Number(q.atMill&&!q.bed)
export const trained=q=>roundTrips(q)>0
export function next(q){
 if(q.job)return ''
 if(q.atMill){
  if(q.bed)return 'tip'
  if(q.bin)return q.recipe==='smelt'?'smelt':q.recipe==='blanket'&&q.layers<3?'blanket':'mill'
  return 'back'
 }
 return q.bed===160?'haul':q.bank?'dig':''
}
export function order(q,job){
 if(!job||job!==next(q))return false
 if(job==='dig'){q.bank-=80;q.bucket=80}
 if(job==='smelt'||job==='mill'||job==='blanket'){q.bin-=160;q.batch=160}
 q.job=job;q.u=0;q.paused=false
 return true
}
export function work(o,dt,take,enabled,record){
 const q=o.quarry
 if(!q)return
 q.kw=0;q.hold=''
 if(q.paused){q.hold='Operator hold';return}
 const k=helm(o,'tipper')||helm(o,'excavator')
 if(k){
  // Interlocked work cell. Hold the valve to cycle the excavator or bin.
  // Only the tipper can command traction, with a dead-man brake on release.
  const job=q.job||next(q)
  if(!job)return
  const travel=k.id==='tipper'&&(job==='haul'||job==='back')
  const demand=travel?(job==='haul'?k.throttle:-k.throttle):Number(k.work)
  if(k.brake||demand<=0){q.hold=travel?'Traction brake':'Valve closed';return}
  if(!q.job)order(q,job)
 }else if(!q.job&&(q.cycle||q.auto&&trained(q)))order(q,next(q))
 if(!q.job)return
 if(o.noLink||o.refuge||!enabled){
  q.hold=o.noLink?'Connect survey relay':o.refuge?'Crew in shelter':'Grid hold · check priority'
  return
 }
 const [,seconds,kw]=stages[q.job]
 const pedal=k?.id==='tipper'&&['haul','back'].includes(q.job)?Math.abs(k.throttle):1
 const request=Math.min(kw*pedal,Math.max(0,(1-q.u)*seconds*kw/dt))
 q.kw=request*take(request)
 q.kWh+=q.kw*dt/60
 if(!q.kw)q.hold='Waiting for power'
 q.u+=dt*q.kw/(seconds*kw)
 if(q.u<1-1e-9)return
 switch(q.job){
  case 'dig':meter(o,{},{soil:q.bucket});q.bed+=q.bucket;q.bucket=0;break
  case 'haul':q.atMill=true;break
  case 'tip':q.bin+=q.bed;q.bed=0;q.loads++;break
  case 'smelt':
   const gas=o.flow?160*oYield:0
   o.ingots=(o.ingots||0)+2;o.slag=(o.slag||0)+120-gas
   if(o.flow){o.cutOxygen=(o.cutOxygen||0)+gas;meter(o,{soil:160},{metal:2,oxygen:gas,slag:120-gas})}
   record(o,'Two ingots at West cut','40 kg of alloy. Recover oxygen and tailings at the mill. Dispatch a worker to haul the metal.')
   break
  case 'mill':
   q.pads++;o.parts+=2
   record(o,'Footings formed','160 kg of compacted soil and landed hardware supplied two build kits.')
   break
  case 'blanket':
   q.layers++;record(o,'Habitat skirt '+q.layers+' / 3','Thermal load reduced by 400 W.')
   break
  case 'back':q.atMill=false;delete q.cycle;if(!q.bank)q.auto=false;break
 }
 q.used+=q.batch;q.batch=0;q.job='';q.u=0
}
export function location(q){
 const u=q.u*q.u*(3-2*q.u)
 return {x:cut.x,z:cut.z+cut.length*(q.job==='haul'?u:q.job==='back'?1-u:Number(q.atMill))}
}
