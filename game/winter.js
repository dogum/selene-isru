// Low frequency maintenance and thermal state. Electrical requests are
// settled at the plant timestep on the circuit of the actual equipment.
import {allBuildings,catalogue} from './layout.js'
import {pay} from './factory-cost.js'
import {insulation} from './masonry.js'
import {onDuty} from './vehicle-access.js'
import {emergency} from './life.js'
import {stormStep} from './storms.js'
import {advanceSeason,startSeason,passage,modes,severity} from './season.js'

export const hab=b=>b.kind==='home'||b.kind==='annex'
const wet=new Set(['water','plant','tank','pipe','thermal','fuelTank','refinery','warehouse'])
const drives=new Set(['water','plant','tank','thermal','refinery','miner','smelter','press','assembly','drill','bench','greenhouse','well'])
const exposed=b=>wet.has(b.kind)||drives.has(b.kind)
const label=b=>catalogue[b.kind].name+' '+b.id
const clamp=x=>Math.max(0,Math.min(1,x))
export const hotCapacity=18
export const serviceLife=4200
export const wear=b=>(b.hours||0)/serviceLife
export const cabinLoad=(o,b)=>1.5-insulation(b)+(onDuty(o,'electrician')||o.life?.asleep?0:1.5)
export const minutes=t=>Math.floor(Math.max(0,t)/60)+':'+String(Math.floor(Math.max(0,t))%60).padStart(2,'0')
export function notice(o,title,body,halt=true){
 const w=o.winter
 if(halt){w.serial++;w.alert=title+' · '+body;w.at=o.t}
 w.log.unshift({t:o.t,title,body,halt})
 w.log.length=Math.min(18,w.log.length)
 o.records.unshift({t:o.t,title,body});o.records.length=Math.min(30,o.records.length)
}
export function checkSeason(o){
 if(o.growth&&!o.winter){
  startSeason(o,'standard',true)
  notice(o,'First winter forecast','Your old watch will finish as planned. Open Night watch for the new calendar.')
 }
 const w=o.winter
 if(!w)return
 if(!(o.growth||o.visit)||!Object.hasOwn(modes,w.mode)||!Number.isFinite(w.start+w.serial+w.next)||
  !Array.isArray(w.forecast)||!w.forecast.every(p=>Number.isFinite(p.start+p.end)&&p.end>p.start)||
  !Array.isArray(w.log)||!Array.isArray(w.history))throw Error('Invalid shadow calendar')
 for(const b of allBuildings(o))for(const k of ['hours','chill','hot','coldSeconds']){
  if(b[k]!=null&&!(Number.isFinite(b[k])&&b[k]>=0))throw Error('Invalid thermal state')
 }
}
function resetLoad(b){
 delete b.derate;delete b.frozen;delete b.chill;delete b.coldSeconds;delete b.tracing
}
export function winterOrder(o,str,feet){
 const [,op,id]=str.split('.')
 let w=o.winter
 if(!o.visit&&!o.growth)return 'Finish your first watch'
 if(op==='mode'&&Object.hasOwn(modes,id)){
  if(!w)w=startSeason(o,id)
  else if(!severity(o)&&id!=='off'){
   // Do not restore the old forecast in the middle of a storm.
   const old=w
   w=startSeason(o,id,true)
   for(const key of ['log','repairs','auto','lost','history','blackouts','clean','nights','best','heatOut','tooling'])w[key]=old[key]
  }
  w.mode=id
  if(!severity(o)){
   for(const b of allBuildings(o))resetLoad(b)
   w.alert='';w.run=null
   stormStep(o,0,{enabled:false})
  }else stormStep(o,0,{start:w.start,scale:severity(o),enabled:true})
  return id==='off'?'Ordinary shadows · hazards disabled':'Night watch · '+id
 }
 if(!severity(o))return 'Choose a difficulty first'
 const b=allBuildings(o).find(a=>a.id===id)
 if(op==='auto'){
  if(!w.tooling){
   if(!pay(o,{drives:1,kits:1}))return 'Install the service controller with one servo and one kit'
   w.tooling=true
  }
  w.auto=!w.auto
  return w.auto?'Automatic service at 75% wear · keep kits in stock':'Automatic service paused'
 }
 if(!b)return 'Select an installation'
 if(op==='bank'&&hab(b)){
  if(b.coil){b.holdHeat=!b.holdHeat;return b.holdHeat?'Saving hot water':'Automatic heat release'}
  const sources=[b.storage,o.moon.reserves]
  if(sources.reduce((n,v)=>n+(v?.water||0),0)<1)return 'Need 1 L in this home or the landing reserve'
  if(!pay(o,{kits:1,frames:1}))return 'Need a frame and a construction kit'
  let left=1
  for(const source of sources){
   const q=Math.min(left,source?.water||0)
   if(q)source.water-=q
   left-=q
  }
  b.coil=true;b.hot=0
  return 'Sealed 1 L loop fitted · charging in sunlight'
 }
 if(op==='wrap'&&exposed(b)){
  if(b.jacket)return 'Already insulated'
  if(!pay(o,{kits:1}))return 'One construction kit fits a thermal jacket'
  b.jacket=true
  return 'Thermal jacket fitted · four times the cold endurance'
 }
 if(op==='trace'&&exposed(b)){
  b.trace=!b.trace
  return b.trace?'Heater on · draws up to 0.35 kW':'Heater off'
 }
 if(op==='hand'&&exposed(b)){
  if(!feet||Math.hypot(feet.x-b.x,feet.z-b.z)>12)return 'Walk within 12 m to service by hand'
  if(!drives.has(b.kind))return 'No drive installed'
  if(w.hand)return 'Finish the current service visit first'
  w.hand={id,left:45};return 'Hand service · 45 s downtime'
 }
 if(op==='swap'&&exposed(b)){
  if(!wear(b))return 'Drive in good condition'
  if(!pay(o,{kits:1}))return 'One kit required · hand service is free'
  restore(o,b,'Kit fitted')
  return 'Drive restored'
 }
 return 'No service due'
}
function restore(o,b,source){
 b.hours=0;b.warned=false;b.due=false;b.stalled=false
 o.winter.repairs++
 notice(o,label(b),source+' · ready',false)
}
export function prepareWinter(o,dt){
 const w=o.winter
 if(!w||!severity(o))return
 advanceSeason(o)
 const last=o.storm?.serial||0
 stormStep(o,dt,{enabled:true,start:w.start,scale:severity(o)})
 if(o.storm.serial!==last)notice(o,'Flight weather',o.storm.alert)
 if(o.t<w.start)return
 const p=passage(o)
 // A recharge gap can be under a minute. Announce the *next* event
 // while the previous shadow is still being worked.
 for(const next of w.forecast)if(!next.warned&&next.start>o.t&&next.start-o.t<=300){
  next.warned=o.t
  notice(o,next.name+' in '+minutes(Math.ceil(next.start-o.t)),minutes(next.end-next.start)+' dark · check bunk reserves')
 }
 if(w.run&&o.t>=w.run.end){
  const r=w.run
  w.nights++
  if(!r.loss&&!r.outage)w.clean++
  if(!r.loss)w.best=Math.max(w.best,r.end-r.start)
  r.heat=w.heatOut-r.heatAt
  w.history.unshift(r);w.history.length=Math.min(8,w.history.length)
  w.forecast=w.forecast.filter(v=>v.end>=r.end)
  w.run=null
  notice(o,'Sunrise · '+r.name,(r.loss?'Crew evacuated':r.outage?'Heat restored after a dip':'Bunks warm throughout')+' · '+r.heat.toFixed(1)+' kWh from hot water',false)
  w.sunrise=o.t
 }
 if(!p)return
 if(o.t>=p.start&&!w.run){
  w.run={...p,heatAt:w.heatOut,loss:0,outage:0,frozen:0,low:1e6}
  for(const b of o.layout.items)if(hab(b))b.coldSeconds=0
 }
}
export function heatStep(o,dt,take){
 if(!severity(o)||o.t<o.winter.start)return
 for(const group of [o.buildings,o.layout.items])for(const b of group){
  if(b.off)continue
  if(b.coil&&!o.shadow&&b.hot<hotCapacity){
   const kw=Math.min(2.4,(hotCapacity-b.hot)*60/dt)
   b.hot=Math.min(hotCapacity,b.hot+kw*dt/60*(take.surplus||take.heat)(kw,b.id))
  }
  if(b.trace&&(o.shadow||b.chill>0))b.tracing=take.heat(.35,b.id)
  else if(b.tracing)b.tracing=0
 }
}
function freezeRisk(o,b,scale,t){
 const w=o.winter
 if(!exposed(b))return
 const work=b.kw>0?clamp(b.rate||0):0
 const hot=b.tracing>.7||work>.6
 const before=b.chill||0
 const drift=hot?-1/45:!o.shadow?-1/85:(1-work)*scale/(155*(b.jacket?4:1))
 b.chill=clamp(before+drift*t)
 if(before<.5&&b.chill>=.5&&wet.has(b.kind)&&!w.run?.iceAlert){
  if(w.run)w.run.iceAlert=true
  notice(o,label(b)+' cooling','Heater or jacket before flow stops')
 }
 if(wet.has(b.kind)){
  if(!b.frozen&&b.chill>=.92){
   b.frozen=true
   if(w.run)w.run.frozen++
  }
  if(b.frozen&&b.chill<.56)b.frozen=false
 }
 if(drives.has(b.kind)){
  b.hours=Math.min(serviceLife,(b.hours||0)+work*scale*t)
  const use=wear(b)
  if(use>=.65&&!b.warned){
   b.warned=true
   notice(o,label(b)+' · service soon','Drive slows at 85% · hand service or kit')
  }
  if(w.auto&&use>=.75&&o.t>=(b.retry||0)){
   b.retry=o.t+10
   if(pay(o,{kits:1}))restore(o,b,'Automatic service')
   else if(!b.due){b.due=true;notice(o,'Service store empty',label(b)+' · supply kits or repair by hand')}
  }
  if(wear(b)>=1&&!b.stalled){
   b.stalled=true;notice(o,label(b)+' stopped','Worn drive · walk over to service for free')
  }
 }
 const down=b.stalled||b.frozen||w.hand?.id===b.id
 b.derate=down?0:(1-.78*b.chill)*(wear(b)>=.85?.6:1)
 if(down||b.chill>.4)b.why=b.stalled?'Service required':b.frozen?'Frozen · heat the pump':down?'Hand service':'Cold · warming slowly'
}
export function winterStep(s,dt){
 const o=s.o,w=o.winter,scale=severity(o)
 if(!scale||o.t<w.start)return
 w.elapsed=(w.elapsed||0)+dt
 if(w.elapsed<.5-1e-8)return
 const t=w.elapsed;w.elapsed=0
 const r=w.run
 if(r)r.low=Math.min(r.low,s.battery)
 let need=0,bunks=0,capacity=0,worst
 for(const group of [o.buildings,o.layout.items])for(const b of group){
  if(hab(b)){
   const beds=b.bunks?4:2
   capacity+=beds
   if(!b.off&&b.rate>.98)bunks+=beds
   else if(!worst)worst=b
   continue
  }
  if(w.hand?.id===b.id&&!o.storm?.recall&&(w.hand.left-=t)<=0){
   w.hand=null;restore(o,b,'Hand service')
  }
  freezeRisk(o,b,scale,t)
 }
 if(w.hand&&!allBuildings(o).some(b=>b.id===w.hand.id))w.hand=null
 const l=o.life
 if(!l)return
 if(l.alert&&!w.lifeWarning&&!l.rescue&&!l.alert.includes('tired'))notice(o,'Watch officer',l.alert)
 w.lifeWarning=l.alert
 if(!r||!o.crew||!capacity||l.rescue||r.evacuated)return
 // A player still sleeping in the original lander has its independent loop.
 need=Math.min(o.crew,capacity)
 if(bunks>=need||l.asleep&&l.bed==='lander'){
  r.cold=Math.max(0,(r.cold||0)-2*t)
  return
 }
 r.outage+=t
 r.cold=(r.cold||0)+t*scale
 if(!r.cabinWarn){
  r.cabinWarn=o.t
  notice(o,label(worst)+' · heat lost','Restore power in '+Math.ceil(150/scale)+' s or evacuate and lose up to six meals')
 }
 if(r.cold<150)return
 r.evacuated=true;w.blackouts++
 const food=Math.min(l.food,6)
 l.food-=food;w.lost+=food;r.loss=food
 if(o.camp){l.chillRescue=true;emergency(o,'Cabins cold · lost '+food+' meals')}
 else {l.food+=o.crew*2;l.rest=.5}
 notice(o,'Emergency shelter',food+' meals spoiled · '+(o.camp?'two minutes on the relief loop':'crew back at the annex'))
}
// The renderer checks after each simulation step, before draining any
// remaining 4× frame time or sleeping through the next 32× tick.
export function interruptWatch(o,serial){
 const w=o?.winter,l=o?.life
 if(!w||w.serial===serial||!w.alert)return ''
 if(l?.asleep&&!l.rescue&&o.camp){
  l.asleep=false;l.bed='';l.until=0;l.notice=w.alert
 }
 return w.alert
}

// The same state drives world cards, the repair desk and the stalled
// inlet. Keep an ordinary reserve shutdown quiet.
export function serviceCards(o,list){
 if(!severity(o))return
 const index=new Map(allBuildings(o).map(b=>[b.id,b]))
 for(const p of list){
  const b=index.get(p.instance)
  if(!b)continue
  const add=(cmd,label,urgent=false)=>p.actions[urgent?'unshift':'push']({cmd,label})
  const field=(cmd,label)=>{
   p.fieldFix={cmd,label}
   p.actions.unshift(p.fieldFix)
  }
  const facts=[]
  if(b.transmission<.995){
   facts.push(Math.round(100*b.transmission)+'% light through dust')
   add('winter.weather','Landing dust')
  }
  if(hab(b)){
   if(b.coil)facts.push((b.hot||0).toFixed(1)+' kWh heat banked')
   add('winter.heat','Heat reserve')
  }
  if(b.chill>.1)facts.push(Math.round(100*b.chill)+'% cold')
  if(b.hours)facts.push(Math.round(100*wear(b))+'% worn')
  if(facts.length)p.details=[p.details,...facts].filter(Boolean).join(' · ')
  if(b.stalled||b.warned||o.winter.hand?.id===b.id){
   if(b.stalled&&!p.cause){
    p.status='Drive worn out';p.reason='Service by hand within 12 m or fit a spare kit.'
    p.alert=true;p.incidentKey=b.id+'-service'
   }
   if(!o.winter.hand)field('winter.hand.'+b.id,'Service drive · 45 s')
   else if(o.winter.hand.id===b.id)p.status='Servicing · '+Math.ceil(o.winter.hand.left)+' s'
   add('winter.care','Service bay')
  }
  if((b.frozen||b.chill>.4)&&!b.stalled&&!p.cause){
   p.status=b.frozen?'Frozen port':'Cold machinery'
   p.reason=b.trace?'Heater '+Math.round(100*(b.tracing||0))+'% · check power priority.':
    'Give the heater vital power or allow time to thaw after sunrise.'
   add('winter.heat','Inspect heaters')
   if(!b.trace)field('winter.trace.'+b.id,'Start heater · 0.35 kW')
   else if((b.tracing||0)<.95&&b.gridPriority!=='vital')field('grid.priority.'+b.id+'.vital','Give heater vital power')
   else p.status=(b.tracing?'Thawing':'Heater without power')+' · '+Math.round(b.chill*100)+'% cold'
  }
 }
}
