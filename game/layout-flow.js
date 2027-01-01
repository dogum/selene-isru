export {moonPower} from './island-power.js'
import {converted} from './tracer.js'
import {helm as operator,localMiner} from './helm.js'
import {queueRecipe,study,meter,tickMeter} from './factory.js'
import {ore,extract} from './geology.js'
import {powered,attached,roomFor} from './flow.js'
import {online} from './circuits.js'
const cache=new WeakMap()
export function groups(o){
 const l=o.layout
 let g=cache.get(l)
 if(g?.rev===l.rev)return g
 g={rev:l.rev}
 for(const b of l.items){
  if(b.starter)continue
  ;(g[b.kind]??=[]).push(b)
 }
 cache.set(l,g)
 return g
}
function status(b,rate,kw,why='Idle'){
 b.kw=kw;b.rate=rate
 b.state=rate>0?'running':why==='Full'?'full':why==='Off'?'idle':'waiting'
 b.why=rate>0?'Running':why
}
export function refine(o,dt,take,enabled){
 const units=groups(o).refinery
 if(!units?.length)return
 const rate=9/(50*60),fed=!o.moon&&o.authority?.yard
 let want=0
 for(const b of units){
  if(b.recipe==='blend'){b.want=0;continue}
  const reason=b.off||!o.crack?'Off':!powered(o,b.id)?'No power':!roomFor(o,b.id,'propellant')?'Full':!b.storage.ice?'Needs ice':o.cell?.kw?'Fuel cell active':!enabled&&!fed?'Grid reserve':''
  b.want=reason?0:Math.min(12,Math.min(roomFor(o,b.id,'propellant'),b.storage.ice)/(dt*rate))
  want+=b.want
  status(b,0,0,reason)
 }
 if(!want)return
 if(take.share)take.share(units,'want')
 const share=take.share?0:fed?Math.min(1,o.authority.yardKW/want):take(want)
 for(const b of units)if(b.want){
  const kw=(take.fraction?take.fraction(b):share)*b.want,ice=Math.min(b.storage.ice,dt*rate*kw)
  if(o.moon)converted(o,b,{ice},{propellant:ice})
  b.storage.ice-=ice;b.storage.propellant=(b.storage.propellant||0)+ice
  b.made=(b.made||0)+ice;o.refined+=ice;meter(o,{ice},{propellant:ice})
  if(!fed)o.refineryKW+=kw
  status(b,kw/12,kw,fed?'Ridge reserve':'No power')
 }
}
export function extraPower(o,dt,shade){
 if(!o.layout)return 0
 if(o.flow)return 0
 const g=groups(o)
 let gen=0
 for(const k of ['reactor','farm']){
  const a=g[k]
  if(!a)continue
  const fission=k==='reactor',grid=o.authority,key=fission?'fission':'solar'
  for(const b of a){
   const max=fission?12:16
   let kw=b===a[0]?grid[key+'KW']||0:b.off?0:fission?Math.min(12,(b.kw||0)+dt*.3):16*(1-shade*.8)
   if(b!==a[0])gen+=kw
   status(b,kw/max,kw,'Off')
  }
 }
 return gen
}
// One recipe cycle at a time. Work in progress is stored on the unit.
// Consume at completion, rechecking output space before drawing power.
export function workshops(s,dt,take,enabled){
 const o=s.o,l=o.layout
 if(!l)return
 const block=!enabled&&'Grid reserve'
 // Quote a complete batch before drawing. Sibling machines run at the
 // same fraction under brownout, independent of their placement order.
 const jobs=[]
 let demand=0
 function run(b,kw,period,reason,emit){
  if(b.off||reason){status(b,0,0,b.off?'Off':reason);return}
  demand+=kw;jobs.push({b,kw,period,emit})
 }
 l.soil??=0
 for(const b of o.buildings){
  if(!b.mobile)continue
  if(o.moon&&b.kind!=='well'){
   if(b.kind==='water'){
    const a=b.storage
    run(b,3,3,!powered(o,b.id)?'No power':!(a.ice>=.045)?'Needs ice':roomFor(o,b.id,'water')<.045?'Full':'',()=>{
     if(o.moon)converted(o,b,{ice:.045},{water:.045});a.ice-=.045;a.water=(a.water||0)+.045;meter(o,{ice:.045},{water:.045})
    })
   }
   continue
  }
  const on=online(b)
  b.rate=b.kind==='well'?Number(o.sites[b.site].stock<6):Number(on)
  b.state=b.rate?'running':on?'full':'waiting'
 }
 const line=o.line
 for(const b of l.items){
  if(b.starter||b.field!=null)continue
  const a=b.storage
  if(o.moon&&['reactor','farm','tower','cell','annex','greenhouse','home'].includes(b.kind))continue
  if(b.proof>0){
   b.proof=Math.max(0,b.proof-dt)
   if(!b.proof){
    const f=o.factory
    f.installed.flightTest=(f.installed.flightTest||0)+1
    f.notice='Cutoff · five seconds at full thrust. Pad clear.'
    o.records.unshift({t:o.t,title:'Ground test '+f.installed.flightTest,body:f.notice})
   }
  }
  if(!powered(o,b.id)){status(b,0,0,'No power');continue}
  if(o.masonry?.job?.id===b.id&&!b.off)continue
  switch(b.kind){
   case 'miner':case 'drill':{
    const pilot=o.moon&&operator(o,'miner')
    if(pilot&&b===localMiner(o)&&(!pilot.work||pilot.brake)){status(b,0,0,'Hold E to cut');break}
    const deposit=ore(o,b),ice=b.kind==='miner',item=ice?'ice':'soil',kg=ice?.045:40
    run(b,(ice?5.5:6)+(deposit.deep?2:0),(ice?4:6)/deposit.speed,block||deposit.why||roomFor(o,b.id,item)<kg-1e-8&&'Full',()=>{
     if(!extract(o,b,kg))return false
     a[item]=(a[item]||0)+kg;meter(o,{},{[item]:kg})
    })
    break
   }
   case 'belt':case 'pipe':{
    const fed=Object.values(a).some(q=>q>0)
    const going=attached(o,b.id).some(e=>e.from===b.id&&e.mode!=='power'&&!e.paused)
    status(b,!b.off&&fed&&going?1:0,0,b.off?'Off':!fed?'Needs input':!going?'No outlet':'Full')
    break
   }
   case 'plant':case 'smelter':case 'press':case 'assembly':queueRecipe(o,b,run,block);break
   case 'refinery':if(b.recipe==='blend')queueRecipe(o,b,run,block||!o.crack&&'Off'||o.cell?.kw&&'Fuel cell active');break
   case 'lab':study(o,b);break
   case 'fuelTank':status(b,0,0,roomFor(o,b.id,'propellant')?'Storage':'Full');break
   case 'bench':run(b,7,83,block||a.kits>=20&&'Full',()=>{a.kits=(a.kits||0)+1;o.fabricated++;meter(o,{},{kits:1})});break
   case 'tank':case 'thermal':
    run(b,b.kind==='tank'?1.5:0,4,block||b.kind==='tank'&&line.mode==='off'&&'Off'||b.kind==='thermal'&&!(o.refineryKW||o.fabricatorKW)&&'Needs waste heat'||!(a.ice>=.045)&&'Needs ice'||a.water>5.955&&'Full',()=>{if(o.moon)converted(o,b,{ice:.045},{water:.045});a.ice-=.045;a.water=(a.water||0)+.045;meter(o,{ice:.045},{water:.045})})
    break
   case 'pad':status(b,Number(o.flight?.origin?.id===b.id),0,l.launch===b.id?'Departure pad':'Standby');break
   case 'warehouse':case 'rack':status(b,Number(roomFor(o,b.id,'ice')>0),0,'Full');break
   case 'annex':status(b,Number(o.water<o.waterCap),0,'Full');break
   case 'tower':status(b,1,0);break
  }
 }
 if(take.share)take.share(jobs)
 const share=!take.share&&demand?take(demand):1
 for(const {b,kw,period,emit} of jobs){
  const r=kw?take.fraction?take.fraction(b):share:(b.derate??1)
  status(b,r,r*kw,'No power')
  if(b.kind==='assembly'){line.motor+=b.kw;line.kw+=b.kw;line.energy+=b.kw*dt/60}
  b.progress=(b.progress||0)+dt*r/period
  if(b.progress>=1){b.progress--;if(emit()!==false)b.made=(b.made||0)+1}
 }
 tickMeter(o,dt)
}
