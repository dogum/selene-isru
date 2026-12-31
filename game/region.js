import {exposure,skyAt} from './site-clock.js'
import {thermalOrder,chargeRack,checkThermal,apronPosition} from './lunar-economy.js'
// Simulation rules for the shared motor pool. No renderer, DOM or wall time.
// Opening the map only materializes records for existing survey markers.
// No traffic or withdrawals until someone places an order.
import {stock,change,kitsNeeded,fieldItem,createDistrict,districtAction,districtStep,checkDistrict} from './districts.js'
import {bookTrip,tripBlocked,motorOrder} from './motor-line.js'
import {running} from './circuits.js'
import {room} from './fleet.js'
import {roomFor,transfer} from './flow.js'
import {byBerth} from './community.js'
import {meter} from './factory.js'
import {availableStock} from './factory-cost.js'

export function region(o){
 if(o.region)return o.region
 const districts=o.sites.map((_,i)=>createDistrict(o,i))
 const cistern=fieldItem('apron-0','tank',...apronPosition(o,[]))
 cistern.capacity.water=480;cistern.state='online'
 const hub={id:'hab',name:o.moon?'Freight berth':'Hab 01',x:32,z:18,items:[cistern]}
 return o.region={hub,districts,lanes:Object.fromEntries(districts.map(d=>[d.id,
   {auto:false,litres:0,kits:0,waterTime:0,kitTime:0}])),queue:[],next:1,received:0,sent:0,
   drained:0,drinking:0,feed:0,review:0,mode:'crew',preference:'earth',events:0}
}
export const inboundTrip=(o,d,k)=>o.motors?.units[k]?.trip?.site===d.id?o.motors.units[k]:null
export const queued=(o,d,k)=>o.region.queue.find(j=>j.site===d.id&&j.kind===k)
export const tripFor=(o,d,k)=>inboundTrip(o,d,k)?.trip||queued(o,d,k)
export const hubCapacity=p=>p.hub.items.reduce((n,i)=>n+(i.capacity.water||0),0)
function add(o,d,kind,amount,auto){
 const p=o.region
 if(tripFor(o,d,kind))return 'Already assigned'
 if(kind==='utility'&&stock(d,'kits')+amount>12)return 'Service rack full'
 p.queue.push({id:p.next++,kind,site:d.id,name:d.name,x:d.bay.x,z:d.bay.z,amount,placed:o.t,auto})
 return ''
}
export function holdReason(o,j){
 if(!j)return ''
 const p=o.region,d=p.districts.find(d=>d.id===j.site)
 if(o.refuge)return 'Restore life support'
 if(o.noLink||!running(o,'relay'))return 'Reconnect relay'
 if(o.motors&&!o.motors.loader)return 'Enable loaders in Fleet'
 const k=j.kind,blocked=tripBlocked(o,k)
 if(blocked)return blocked
 if(k==='utility'){
  if(o.parts<j.amount&&(!o.moon||availableStock(o,'kits')<j.amount))return 'Make or request '+(j.amount-o.parts)+' more kits'
  if(p.preference==='earth'&&o.supply?.rack?.some(a=>a.via==='utility'))return 'Earth pickup first'
 }else{
  if(stock(p.hub,'water')+j.amount>hubCapacity(p)+1e-6)return 'Free space at Hab'
  if(stock(d,'water')+1e-6<j.amount)return d.alert||'Filling tank'
 }
 return ''
}
function autoJobs(o,d){
 const p=o.region,l=p.lanes[d.id]
 if(!l.auto||d.work>0)return
 const build=d.status==='building',need=build?kitsNeeded(d):1
 if((build||d.status==='running'&&d.health<50)&&stock(d,'kits')<need&&!tripFor(o,d,'utility'))
  add(o,d,'utility',need-stock(d,'kits'),true)
 const available=Math.floor(stock(d,'water')+1e-6)
 if(available>=80||d.status==='depleted'&&available>0)add(o,d,'tanker',Math.min(80,available),true)
}
export function announce(o,record,title,body,tone='linkbot'){
 const p=o.region
 p.events++;p.notice={title,body,tone}
 record?.(o,title,body)
}
// Stable queue. A blocked assignment never monopolizes an empty vehicle.
// Once the wheels are moving, priority changes cannot divert its cargo.
function allocate(o,record){
 const p=o.region
 if(o.t+1e-6<p.review)return
 p.review=o.t+.5
 for(const d of p.districts)autoJobs(o,d)
 for(const a of [...p.queue]){
  if(holdReason(o,a)||!bookTrip(o,a.kind,a))continue
  p.queue.splice(p.queue.indexOf(a),1)
  announce(o,record,a.kind==='utility'?'UT-01 dispatched':'WT-01 dispatched',a.name+' · '+a.amount+(a.kind==='utility'?' kits':' L'))
 }
}
export function regionCommand(o,index,cmd,record){
 if(!o?.crew)return 'Wait for crew'
 const p=region(o),d=p.districts[index]
 if(!d)return 'Field unavailable'
 const l=p.lanes[d.id]
 if(['begin','target','bank','holdHeat'].includes(cmd)){
  const why=thermalOrder(o,cmd)
  if(!why&&cmd==='begin')announce(o,record,'Three shadows','Heat water cassettes before dusk. Keep life support online until dawn.')
  return why
 }
 if(['crew','plant','reserve'].includes(cmd)){p.mode=cmd;return ''}
 if(cmd==='priority'){p.preference=p.preference==='earth'?'field':'earth';return ''}
 if(cmd==='auto'){
  l.auto=!l.auto
  if(!l.auto)p.queue=p.queue.filter(a=>!a.auto||a.site!==d.id)
 }else if(cmd==='kits'||cmd==='water'){
  if(['unknown','surveying','surveyed'].includes(d.status))return 'Open a district first'
  const kit=cmd==='kits',n=kit?Math.max(1,kitsNeeded(d)-stock(d,'kits')):d.status==='depleted'?Math.min(80,Math.floor(stock(d,'water'))):80
  if(!n)return 'No water left'
  const why=add(o,d,kit?'utility':'tanker',n,false)
  if(why)return why
 }else if(/^(cancel|first|recall)\d+$/.test(cmd)){
  const id=Number(cmd.match(/\d+$/)[0])
  if(cmd.startsWith('recall')){
   const v=Object.values(o.motors.units).find(v=>v.trip?.id===id&&v.trip.site===d.id)
   if(!v||!motorOrder(o,v.kind,'recall'))return 'Already loaded · finish delivery'
   l.auto=false
  }else{
   const i=p.queue.findIndex(a=>a.id===id&&a.site===d.id)
   if(i<0)return 'Order already dispatched'
   const [a]=p.queue.splice(i,1)
   if(cmd.startsWith('first'))p.queue.unshift(a)
   else if(a.auto)l.auto=false
  }
 }else{
  if(!running(o,'relay'))return 'Connect the survey relay in Lines'
  const why=districtAction(o,d,cmd)
  if(why)return why
  if(cmd==='start'){
   // Work laid down between survey and commissioning takes precedence.
   // Only move planned items. Never move a truck target after dispatch.
   const plot=createDistrict(o,index)
   const custom=d.items.some(a=>a.placed)
   if(!custom){d.bay=plot.bay;d.x=plot.x}
   const clear=(a,x,z)=>Math.hypot(x-d.bay.x,z-d.bay.z)>=7&&
    !d.items.some(t=>t!==a&&t.kind!=='survey'&&Math.hypot(t.x-x,t.z-z)<5)&&
    !(o.layout?.items||[]).some(t=>Math.hypot(t.x-x,t.z-z)<3+(t.r||2))&&
    !o.buildings.some(t=>Math.hypot(t.x-x,t.z-z)<(t.kind==='solar'?8:5))
   for(const a of d.items){
    const next=plot.items.find(b=>a.id===b.id)
    if(next&&a.kind==='rack'&&!custom){a.x=next.x;a.z=next.z}
    if(next&&a.kind!=='survey'&&a.state==='planned'){
     a.x=next.x;a.z=next.z
     // Find an empty footing around a player-sited module. Never move a
     // machine the player paid for, even when a prefab order arrives later.
     for(let j=1;j<=320&&!clear(a,a.x,a.z);j++){
      const r=5+Math.floor(j/20)*2
      a.x=next.x+Math.round(r*Math.cos(j*2.4))
      a.z=next.z+Math.round(r*Math.sin(j*2.4))
     }
     if(!clear(a,a.x,a.z)){
      d.status='surveyed';d.items.find(t=>t.kind==='survey').state='idle'
      return 'Clear ground for the remaining field equipment'
     }
    }
   }
   if(p.districts.every(a=>a===d||['unknown','surveyed','surveying'].includes(a.status))){
    const tank=p.hub.items.find(a=>a.kind==='tank')
    const [x,z]=apronPosition(o,p.hub.items.filter(a=>a!==tank))
    tank.x=x;tank.z=z
   }
   const n=kitsNeeded(d)-stock(d,'kits')
   if(n>0)add(o,d,'utility',n,false)
   record?.(o,d.name,n>0?'Assembly ordered. UT-01 supplies '+n+(n===1?' skid.':' skids.'):'Assembly ordered from local kits.')
  }
 }
 p.review=0;allocate(o,record)
 return ''
}
// Water returned by WT is kept separate from North thermal ballast.
// Hab feed passes through its purifier. The plant line freezes feedstock
// for the original press/refinery, observing reservations for crawlers.
function drawWater(o,dt,take){
 const p=o.region,w=stock(p.hub,'water')
 p.kw=0
 if(!w||p.mode==='reserve')return
 if(o.moon){
  // A surveyed base has no shared ice bin. Freeze the truck's water
  // at the selected warehouse on the berth, using that building's bus.
  if(!p.freezer)return
  const b=o.layout.items.find(t=>t.id===p.freezer)
  if(!b||b.off||!byBerth(p,b))return
  const q=Math.min(.05*dt,w,roomFor(o,b.id,'ice'))
  if(q<=1e-10)return
  const ask=3*q/(.05*dt),fraction=take(ask,b.id),n=fraction*q
  if(!n||!change(p.hub,'water',-n))return
  transfer(o,b.id,'ice',n)
  meter(o,{water:n},{ice:n})
  p.kw=ask*fraction;p.feed+=n;p.drained+=n
  return
 }
 const drink=running(o,'water')&&o.water<2.7
 if(!drink&&p.mode!=='plant')return
 const q=drink?Math.min(.035*dt,2.7-o.water,w):Math.min(.08*dt,Math.max(0,room(o)-2.7),w)
 if(q<=0)return
 const kw=drink?1:3,rate=take(kw),n=rate*q
 p.kw=rate*kw
 if(!n||!change(p.hub,'water',-n))return
 if(drink){p.drinking+=n;o.water+=n}
 else{p.feed+=n;o.raw+=n}
 p.drained+=n
}
export function regionStep(o,dt,take,record,shade,survey){
 const p=o.region
 if(!p)return
 for(const d of p.districts){
  const before=d.status,issue=d.issue
  districtStep(o,d,dt,record,o.moon?1-exposure(o.moon,d.x,d.z,skyAt(o.moon.site,o.t,o)):shade)
  if(d.status==='surveyed'&&!o.sites[d.index].scanned)survey(o,d.index)
  if(before!=='running'&&d.status==='running')announce(o,record,d.name,'Water line commissioned.','stamp')
  else if(before==='surveying'&&d.status==='surveyed')announce(o,record,d.name,'Survey confirmed. Ready to build.')
  else if(issue!==d.issue&&d.issue==='service')announce(o,record,d.name,d.alert,'warn')
 }
 allocate(o,record)
 drawWater(o,dt,take)
 chargeRack(o,dt,take)
}
export function checkRegion(o){
 const p=o.region,units=Object.values(o.motors?.units||{}),trips=units.map(v=>v.trip).filter(Boolean)
 const fail=()=>{throw Error('Invalid regional freight')}
 if(!p){if(trips.length)fail();return}
 const positive=n=>Number.isFinite(n)&&n>=0
 if(!Array.isArray(p.districts)||p.districts.length!==o.sites.length||!Array.isArray(p.queue)||!p.hub?.items?.length||
   ![p.received,p.sent,p.drained,p.drinking,p.feed,p.review,p.events].every(positive)||!Number.isSafeInteger(p.next)||
   !['crew','plant','reserve'].includes(p.mode)||!['earth','field'].includes(p.preference))fail()
 const ids=new Set(),jobs=new Set(),slots=new Set()
 const placements=new Map((o.layout?.items||[]).filter(b=>b.field!=null).map(b=>[b.id,b]))
 for(const d of p.districts){
  checkDistrict(d)
  if(o.layout)for(const a of d.items)if(a.placed){
   const b=placements.get(a.id)
   if(!b||b.field!==d.index||b.kind!=='field'+a.kind[0].toUpperCase()+a.kind.slice(1)||
    b.x!==a.x||b.z!==a.z||b.yaw!==a.yaw)fail()
   placements.delete(a.id)
  }
  const l=p.lanes[d.id]
  if(ids.has(d.id)||!l||!o.sites[d.index]||o.sites[d.index].name!==d.name||![l.kits,l.litres,l.kitTime,l.waterTime].every(positive))fail()
  ids.add(d.id)
 }
 if(placements.size)fail()
 for(const a of [...p.queue,...trips]){
  const d=p.districts.find(d=>d.id===a.site),slot=a.site+'/'+a.kind
  if(!d||a.name!==d.name||a.x!==d.bay.x||a.z!==d.bay.z||!['utility','tanker'].includes(a.kind)||
   !Number.isSafeInteger(a.id)||a.id<1||a.id>=p.next||!positive(a.placed)||jobs.has(a.id)||slots.has(slot)||
   !Number.isSafeInteger(a.amount)||a.amount<1||a.amount>(a.kind==='utility'?10:80))fail()
  jobs.add(a.id);slots.add(slot)
 }
 if(p.last&&(!ids.has(p.last.site)||!['utility','tanker'].includes(p.last.kind)||!positive(p.last.amount)))fail()
 if(p.notice&&(!['warn','linkbot','stamp','dock'].includes(p.notice.tone)||typeof p.notice.body!=='string'||typeof p.notice.title!=='string'))fail()
 if(!Array.isArray(p.hub.items)||!p.hub.items.some(a=>a.kind==='tank')||
  new Set(p.hub.items.map(a=>a.id)).size!==p.hub.items.length)fail()
 for(const a of p.hub.items){
  if(!['tank','cassette'].includes(a.kind)||!Number.isFinite(a.x+a.z)||!positive(a.kw))fail()
  if(a.kind==='tank'&&(!positive(a.storage.water)||!positive(a.capacity.water)||a.storage.water>a.capacity.water))fail()
 }
 checkThermal(p)
 const tank=stock(p.hub,'water')
 if(!positive(tank)||tank>hubCapacity(p)+1e-5||Math.abs(p.received-p.drained-tank)>1e-4)fail()
 for(const d of p.districts){
  const t=trips.find(a=>a.site===d.id&&a.stage==='unload'&&a.kind==='tanker')
  if(Math.abs(d.produced-stock(d,'water')-p.lanes[d.id].litres-(t?.amount||0))>1e-4)fail()
 }
}

// A full-rate forecast, deliberately independent of camera and render rate.
// A relay outage, stop or loss of sun can delay a predicted stockout.
export function districtForecast(o){
 const p=o.region,rows=[]
 for(const d of p.districts){
  const add=(reason,until=0)=>rows.push({name:d.name,site:d.id,reason,until})
  const ut=tripFor(o,d,'utility'),wt=tripFor(o,d,'tanker')
  for(const j of [ut,wt])if(j){
   const v=inboundTrip(o,d,j.kind),hold=v?v.hold:holdReason(o,j)
   if(hold&&!['Filling tank','Waiting for field water'].includes(hold))add(hold)
  }
  if(d.issue==='kits'&&!ut)add(d.alert)
  else if(d.issue==='service'&&!d.maintenance&&!d.ticket&&d.health<=0)add('Replace filter')
  else if(d.status==='running'&&!d.ticket){
   const plants=d.items.filter(a=>a.kind==='plant')
   const rate=plants.reduce((n,a)=>n+a.outputs.water,0)
   const space=d.items.reduce((n,a)=>n+(a.capacity.water||0),0)-stock(d,'water')
   if(!wt&&space<90)add('Tank full',Math.ceil(space/rate))
   if(!ut&&!stock(d,'kits')&&d.health<50)add('Filter due',Math.ceil(3*d.health/rate))
   if(d.issue==='power')add(d.alert)
  }
 }
 return rows.sort((a,b)=>a.until-b.until)
}
