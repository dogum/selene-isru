// The pad, not the global mission screen, owns its stack, receipts and flight.
// Commands re-check live stock, interlocks and proof at the point of use.
import {throwDust} from './storms.js'
import {recordTrack,trackLimit} from './orbit-chart.js'
import {landingChart,touchdown} from './landing-physics.js'
import {hulls} from './camp-kit.js'
import {projectContact,setStick,defaultDesign,normalize,bill,spec,startFlight,stepFlight,flightRate,beginLanding,checkReturn} from './flight.js'
import {tenderStep,deficit,addStock} from './tender.js'
import {powered} from './flow.js'
import {meter} from './factory.js'
import {names,billText} from './recipes.js'

// Runtime terrain follows all grader edits and is never serialized.
const surveys=new WeakMap(),lastProjection=new WeakMap()
export function chartFor(o,b){
 if(!o.moon)return null
 // Walkers and returning spacecraft share the same parked hulls. A pilot
 // can divert well away from the pad, back to the original landing site.
 const occupied=o.layout.items.concat(o.buildings||[])
 if(o.camp)hulls(o.camp).forEach(([x,z,r],i)=>{
  const kind=!i?'Selene':i>o.camp.cargo.length?'Argo':'Cargo'
  occupied.push({x,z,r,kind,id:kind==='Cargo'?String(i):kind==='Argo'?'02':'01'})
 })
 return landingChart(o.moon.site,b,surveys.get(o),occupied)
}
export function aimPoint(o,b){
 const a=b.ship
 return touchdown(chartFor(o,b),a.target,a.targetZ||0)
}
export const signature=d=>JSON.stringify(normalize(d))
export const padById=(o,id)=>o?.layout?.items.find(b=>b.kind==='pad'&&b.id===id)
export function yard(o,b){
 o.space??={proofs:[],craters:[],orbits:0,crewOrbit:0,landings:0,freight:0,exchange:[],reports:0}
 return b.ship??={design:defaultDesign(),progress:0,countdown:null,stand:0,building:false,crew:false,assist:true,practice:false,note:'',target:0,targetZ:0}
}
export const proof=(o,d)=>o.space?.proofs.findIndex(v=>signature(v)===signature(d))??-1
const ready=a=>!a.building&&!a.order&&!a.truck&&!a.flight&&a.countdown==null&&!a.stand
export const editable=a=>ready(a)&&!a.progress
const allowed=(o,b)=>powered(o,b.id)&&!b.off&&!(b.proof>0)&&o.flight?.origin?.id!==b.id
const report=(o,title,body)=>{
 const p=o.space
 p.reports++;p.last={title,body}
 o.records.unshift({t:o.t,title,body});o.records.length=Math.min(30,o.records.length)
}
function reset(a){
 Object.assign(a,{progress:0,flight:null,crew:false,practice:false,stand:0,countdown:null,building:false,repeat:false,shuttle:false,returning:false,note:''})
 delete a.wreck;delete a.order;delete a.truck;delete a.turnaround
}
export function launchGate(o){
 if(!o.growth)return ''
 if(!o.factory?.research.flight)return 'Complete flight hardware research before stacking'
 if(!(o.factory.made.stage>=1))return 'Stack a stage in an assembly cell first'
 return ''
}
function queue(o,a,truck){
 const hold=launchGate(o)
 if(hold)return a.note=hold
 delete a.nextPickup
 a.order=bill(a.design);a.building=true;a.dispatch=truck;a.note='Checking the manifest'
 return truck?(o.growth?'Tender dispatched · finished goods only':'Tender dispatched · stock and powered machines'):'Receiving on pad inlets'
}
const held='Check pad power and clearance'
export function shipOrder(o,id,op,k,v){
 const b=padById(o,id)
 if(!b)return 'Pad removed'
 const a=yard(o,b),p=o.space,d=a.design,f=a.flight,qualified=proof(o,d)>=0,n=Number(v)
 if(op==='change'&&editable(a)&&Object.hasOwn(d,k)&&Number.isFinite(n)){
  const next={...d,[k]:typeof d[k]==='boolean'?!!n:n}
  if(k==='tanks'&&d.fuel===72*d.tanks)next.fuel=72*n
  if(k==='stages'&&d.fuel===72*d.tanks&&2*n>d.tanks)next.fuel=144*n
  a.repeat=false;a.design=normalize(next);a.note=''
  return ''
 }
 if(op==='plan'&&editable(a)){
  const preset=({scout:{cabin:false,legs:false,tanks:2,fuel:110},lark:{},return:{tanks:7,fuel:504},trial:{stages:2,engines:2,tanks:4,cabin:false,legs:false,fuel:9}})[k]
  const ref=preset||p.proofs[Number(k)]
  if(ref){a.repeat=false;a.design=normalize(ref);a.note='';return ''}
 }
 if(op==='clear'&&a.practice){reset(a);return 'Rehearsal ended · no stock used'}
 if(op==='abort'&&a.countdown!=null){
  if(a.practice)reset(a)
  a.countdown=null;a.crew=false;a.repeat=false
  return 'Count held'
 }
 if(op==='cancel'&&a.order){
  a.repeat=false
  if(a.truck){a.returning=true;a.truck.op=null;return 'Recalling tender'}
  delete a.order;a.building=false;a.note=''
  return 'Order stopped · parts stay here'
 }
 if(op==='recall'&&a.truck){a.truck.op=null;a.returning=true;a.repeat=false;return 'Recalling tender'}
 if(op==='return'&&a.progress===1&&ready(a)){
  addStock(b.storage,bill(d));reset(a)
  return 'Stack returned to pad stores'
 }
 if(op==='strip'&&editable(a)&&b.storage.rocket>=1){
  b.storage.rocket--;addStock(b.storage,{stage:2,electronics:2,propellant:9})
  return 'Stand article separated · both stages, controls and fuel returned'
 }
 if(op==='stack'&&editable(a))return queue(o,a,k==='truck')
 if(op==='dispatch'&&a.order&&!a.truck){a.dispatch=true;return 'Tender dispatched'}
 if(op==='repeat'&&qualified&&d.guidance&&!a.practice&&!a.crew){
  if(!a.repeat&&k==='return'&&!d.legs)return 'Fit landing legs first'
  a.repeat=!a.repeat;a.autoTruck=k==='truck'
  a.shuttle=a.repeat&&k==='return'
  if(a.shuttle)return 'Return service · reusing this stack after touchdown'
  return a.repeat?'Repeat departures armed · uncrewed':'Repeat off'
 }
 if(op==='target'&&Number.isFinite(n)){
  const limit=o.moon?360:180
  a[k==='z'&&o.moon?'targetZ':'target']=Math.max(-limit,Math.min(limit,Math.round(n)))
  return ''
 }
 if(op==='fire'&&ready(a)&&a.progress===1){
  if(!allowed(o,b))return held
  const q=spec(d),burn=5*q.thrust/(q.isp*9.80665)
  if((b.storage.propellant||0)<burn-1e-8)return 'Deliver '+burn.toFixed(2)+' kg extra propellant for the stand'
  b.storage.propellant-=burn;meter(o,{propellant:burn},{});a.stand=5
  return 'Clamps locked · five seconds at full thrust'
 }
 if(op==='practice'&&editable(a)){
  if(o.flight?.origin?.id===id||b.proof>0)return 'Pad occupied'
  a.repeat=false;a.practice=true;a.progress=1;a.countdown=3;a.crew=false;a.assist=k!=='manual'
  return 'Flight simulator · no hardware at risk'
 }
 if(op==='launch'&&ready(a)&&a.progress===1){
  const hold=launchGate(o)
  if(hold)return hold
  if(!allowed(o,b))return held
  const crew=k==='crew'
  if(crew&&(!d.cabin||!qualified||!d.guidance||!o.crew||o.layout.items.some(x=>x.ship?.crew)))return 'Prove this exact guided stack with ballast first. One flight crew available.'
  if(k==='auto'&&(!qualified||!d.guidance))return 'Prove this stack before handing it over'
  if(crew)a.repeat=false
  a.crew=crew;a.assist=k!=='manual'&&d.guidance
  a.countdown=8;a.note='Range clear'
  return crew?'Crew aboard · hatch secure':'Uncrewed · range clear'
 }
 if(op==='reclaim'&&f&&!a.practice&&['failed','landed'].includes(f.phase)){
  const parts=bill(d)
  delete parts.propellant
  if(a.wreck){
   addStock(b.storage,{metal:a.wreck.salvage})
   reset(a);return 'Crash site cleared · scrap alloy returned to pad'
  }
  if(f.phase==='landed'||f.reason==='heavy'){
   if(f.jettisoned){parts.stage--;if(parts.electronics)parts.electronics--;delete parts.engine;delete parts.section}
   addStock(b.storage,parts);addStock(b.storage,{propellant:f.fuel})
  }
  reset(a);return 'Pad clear · recoverable hardware returned'
 }
 if(op==='release'&&f?.phase==='orbit'&&!a.practice){
  if(a.crew)report(o,'Crew handover','Orbital station has the ship. A relief crew takes the next watch.')
  deliver(o,b);return 'Ship transferred to orbital service'
 }
 if(!f)return 'Check the live manifest'
 if(op==='land'&&f.phase==='orbit'){
  const chart=chartFor(o,b),z=a.targetZ||0
  if(a.crew&&!checkReturn(f,a.target,z,chart))return 'Return unsafe · check braking fuel and landing terrain'
  setStick(f)
  f.auto=k!=='manual'&&(d.guidance||a.practice)
  if(!f.auto)a.repeat=false
  return beginLanding(f,a.target,z,chart)?'Tracking landing zone':'Orbit outside approach corridor'
 }
 if(!['ascent','descent'].includes(f.phase))return 'Flight complete'
 if(op==='fly'){
  if(k==='auto'&&(d.guidance||a.practice)){
   setStick(f);f.slew=false;f.auto=true;f.divert=false
   delete f.commandPitch;delete f.commandRoll
   return 'Director tracking'
  }
  if(k==='divert'&&o.moon&&f.phase==='descent'&&f.alt<1200&&!f.coast&&(d.guidance||a.practice)){
   f.divert=true;f.auto=true;a.repeat=false;setStick(f)
   return 'Move touchdown with WASD · release to hold'
  }
  if(k==='manual'){setStick(f);f.slew=false;f.auto=false;f.divert=false;a.repeat=false;return 'You have control'}
  if(Number.isFinite(n)&&['pitch','roll','throttle'].includes(k)){
   a.repeat=false;f.slew=false;f.auto=false;f.divert=false
   if(k==='pitch')f.commandPitch=Math.min(270,Math.max(-90,n))
   else if(k==='roll'&&f.phase==='descent'&&f.alt<1200)f.commandRoll=Math.min(35,Math.max(-35,n))
   else if(k==='throttle')f.throttle=Math.min(1,Math.max(0,n/100))
   return ''
  }
 }
 return 'Check flight controls'
}
function deliver(o,b){
 const a=b.ship,p=o.space,d=a.design
 if(d.cargo)p.exchange.push({id:b.id,left:90,cargo:d.cargo})
 p.freight+=d.cargo*20
 const repeat=a.repeat
 reset(a);a.repeat=repeat
}
function arrived(o,b,f){
 const a=b.ship,p=o.space,d=a.design
 if(a.practice)return
 if(f.phase==='orbit'){
  f.orbitNumber=++p.orbits
  if(proof(o,d)<0)p.proofs.push({...d})
  if(a.crew)p.crewOrbit++
  const first=p.orbits===1,home=o.growth?.name||o.moon?.settlement
  const result=first?(home?home+' · ':'')+Math.round(f.peri/100)/10+' × '+Math.round(f.apo/100)/10+' km · '+f.fuel.toFixed(1)+' kg left':
   a.crew?'Look down. We built every light we can see.':'The same stack can now fly on any pad.'
  report(o,first?'First orbit':a.crew?'Crew in orbit':'Blueprint proven',result)
  if(a.repeat&&!a.shuttle)deliver(o,b)
 }else if(f.phase==='landed'){
  if(!f.contact?.pad&&Math.hypot(f.x,f.z||0)>4.4)throwDust(o,b.x+f.x,b.z+(f.z||0))
  p.landings++;report(o,'Contact confirmed',Math.abs(f.vy).toFixed(2)+' m/s · '+Math.round(Math.hypot(f.x,f.z||0))+' m from pad')
 }else{
  a.repeat=false
  if((f.agl??f.alt)<=.1&&f.reason!=='heavy'){
   const limit=o.moon?.limit||160
   const x=Math.max(-limit,Math.min(limit,b.x+f.x)),z=Math.max(-limit,Math.min(limit,b.z+(f.z||0)))
   a.wreck={x,z,salvage:Math.max(1,Math.floor((f.mass-f.fuel-(d.cabin?90:0))/60))}
   p.craters.push({x,z});if(p.craters.length>40)p.craters.shift()
  }
  report(o,'Flight recorder',f.why)
 }
}
export function spaceStep(o,dt,take,height){
 const p=o.space
 if(!p)return
 if(o.moon&&height)surveys.set(o,height)
 for(let i=p.exchange.length-1;i>=0;i--){
  const drop=p.exchange[i]
  if((drop.left-=dt)>0)continue
  const b=padById(o,drop.id)||o.layout.items.find(x=>x.kind==='bench')
  if(!b)continue
  const goods={electronics:drop.cargo,seals:drop.cargo}
  addStock(b.storage,goods);p.exchange.splice(i,1)
  report(o,'Orbital exchange',billText(goods)+' received for '+drop.cargo*20+' kg of alloy')
 }
 for(const b of o.layout.items){
  if(!b.ship)continue
  const a=b.ship,f=a.flight
  if(f){
   // A repeat landing must use the same approach and the same reclaim
   // transaction as a human pilot. Give spectators time to see contact.
   if(a.repeat&&a.shuttle&&f.phase==='landed'){
    a.turnaround=(a.turnaround||0)+dt
    if(a.turnaround>=14){
     delete a.turnaround
     shipOrder(o,b.id,'reclaim')
     a.repeat=a.shuttle=true;a.autoTruck=false
    }
   }
   if(['landed','failed'].includes(f.phase))continue
   const was=f.phase
   const chart=was==='descent'&&o.moon&&f.alt<1350?chartFor(o,b):null
   stepFlight(f,dt*(was==='orbit'?1:flightRate(f)),chart)
   recordTrack(f)
   if(!chart||f.phase!=='descent'||f.alt>1200){
    if(f.preview)delete f.preview
   }else if(f.t-(lastProjection.get(f)??-Infinity)>.25){
    lastProjection.set(f,f.t)
    const projection=projectContact(f,chart)
    if(projection)f.preview=projection
    else delete f.preview
   }
   if(was==='descent'&&f.phase==='orbit'){delete f.inserted;a.note=f.why;continue}
   if(was!==f.phase)arrived(o,b,f)
   else if(!a.practice&&a.repeat&&f.phase==='orbit'){
    if(!a.shuttle)deliver(o,b)
    else if(!beginLanding(f,0,0,chartFor(o,b))){a.repeat=false;a.note='Hold in orbit · check braking reserve'}
   }
   continue
  }
  if(a.repeat&&editable(a))queue(o,a,a.autoTruck)
  if(!a.practice&&!allowed(o,b)){a.note=held;continue}
  if(a.stand){
   a.stand=Math.max(0,a.stand-dt)
   if(!a.stand){
    const q=spec(a.design)
    a.note='Measured '+q.thrust+' N · '+q.twr.toFixed(2)+'× weight · '+(a.design.offset?'off-axis torque. Centre the engine.':q.twr<1?'add thrust.':'clamps unloaded. Lift confirmed.')
    report(o,'Test stand',a.note)
   }
  }else if(a.order){
   if(!a.truck&&!Object.keys(deficit(b.storage,a.order)).length){
    addStock(b.storage,a.order,-1);meter(o,a.order,{});delete a.order;a.note='Stacking'
   }else if(a.dispatch)tenderStep(o,b,dt,take)
   else a.note='Deliver '+billText(deficit(b.storage,a.order))
  }else if(a.building){
   a.progress=Math.min(1,a.progress+take(6,o.growth?b.id:undefined)*dt/18)
   if(a.progress===1){a.building=false;a.note='Stack ready';report(o,'Stack ready','Pad '+b.id+' · '+spec(a.design).wet.toFixed(1)+' kg at ignition')}
  }else if(a.countdown!=null){
   a.countdown-=dt
   if(a.countdown<=0){
    a.countdown=null;a.flight=startFlight(a.design);a.flight.auto=a.assist
    a.flight.slew=a.assist&&!a.practice&&proof(o,a.design)<0
   }
  }else if(a.repeat&&a.progress===1)shipOrder(o,b.id,'launch','auto')
 }
}
export function validateSpace(o){
 const p=o.space
 if(!p)return
 const fail=()=>{throw Error('Invalid flight record')}
 const design=d=>{if(!d||Object.entries(normalize(d)).some(([k,v])=>d[k]!==v))fail()}
 if(!Array.isArray(p.proofs)||!Array.isArray(p.craters)||!Array.isArray(p.exchange)||![p.orbits,p.crewOrbit,p.landings,p.freight,p.reports].every(n=>Number.isSafeInteger(n)&&n>=0))fail()
 for(const d of p.proofs)design(d)
 for(const c of p.craters)if(!Number.isFinite(c.x)||!Number.isFinite(c.z))fail()
 for(const q of p.exchange)if(!Number.isFinite(q.left)||!Number.isInteger(q.cargo)||q.cargo<1||q.cargo>10)fail()
 for(const b of o.layout.items){
  const a=b.ship
  if(!a)continue
  design(a.design)
  if(a.shuttle!=null&&typeof a.shuttle!=='boolean'||a.turnaround!=null&&(!Number.isFinite(a.turnaround)||a.turnaround<0||a.turnaround>14))fail()
  if(b.kind!=='pad'||!Number.isFinite(a.progress)||a.progress<0||a.progress>1||a.crew&&proof(o,a.design)<0)fail()
  if(a.truck&&!Object.entries(a.truck.load).every(([k,q])=>Object.hasOwn(names,k)&&Number.isFinite(q)&&q>=0))fail()
  if(a.order&&JSON.stringify(a.order)!==JSON.stringify(bill(a.design)))fail()
  const f=a.flight
  if(a.target!==undefined&&!Number.isFinite(a.target)||a.targetZ!==undefined&&!Number.isFinite(a.targetZ))fail()
  if(!f)continue
  if(f.track!==undefined&&(!Array.isArray(f.track)||!f.track.length||f.track.length>trackLimit||
   !f.track.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))))fail()
  for(const k of ['targetZ','targetY','z','vz','roll','pitchRate','rollRate','commandPitch','commandRoll','origin','agl','inserted','orbitNumber'])
   if(f[k]!==undefined&&!Number.isFinite(f[k]))fail()
  if(!['ascent','descent','orbit','landed','failed'].includes(f.phase)||![f.x,f.alt,f.vx,f.vy,f.pitch,f.mass,f.fuel,f.t].every(Number.isFinite)||f.mass<=0||f.fuel<0||signature(f.design)!==signature(a.design))fail()
 }
}
