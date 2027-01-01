// Tern is advance provisioning. The shift clock is authoritative. One second
// represents one scheduled hour on the long-haul leg only. Ground vehicles,
// plant work and the landing sequence keep their existing time scales.
import {clearApproach,ternDust,checkStorms} from './storms.js'
import {checkMarket} from './market.js'
import {transfer,roomFor} from './flow.js'
import {receive,depotState} from './depot.js'
export const goods={
 feed:{name:'Alloy ingots',unit:'ingots',kg:40,n:2,key:'metal',color:'#7cd5eb'},
 spares:{name:'Construction kits',unit:'kits',kg:32,n:4,key:'parts',color:'#ffb85c'},
 stores:{name:'Emergency packs',unit:'packs',kg:16,n:2,key:'emergency',color:'#80e1bd'},
 electronics:{name:'Control modules',unit:'controls',kg:4,n:4,key:'electronics',color:'#c5a4ff',earth:true},
 seals:{name:'Cryogenic seals',unit:'seals',kg:4,n:8,key:'seals',color:'#fa9088',earth:true}
}
export const kinds=Object.keys(goods)
export const modes={rover:'Rover',utility:'UT-01',kite:'Kite',hold:'Hold at North'}
export const cadence=180,initialWindow=38,prep=14,passage=84,unload=12,capacity=6
export const mass=items=>items.reduce((kg,a)=>kg+goods[a.id].kg,0)
const multiple=limit=>n=>Number.isSafeInteger(n)&&n>=0&&n<=limit
const valid=multiple(Number.MAX_SAFE_INTEGER)
export function supplyState(o){
 return o.supply??={active:false,next:1,gate:0,sequence:1,queue:[],flight:null,rack:[],open:[],rules:{},
  launched:0,delivered:0,shared:0,late:0,slips:0,history:[],flown:0,origin:0,used:0,signal:0}
}
function report(o,title,body,tone='dock'){
 const p=o.supply
 p.signal++;p.notice={title,body,tone}
 o.records.unshift({t:o.t,title,body})
 o.records.length=Math.min(o.records.length,30)
}
// On survey maps a pod and its flight remember their own pad ID.
// Separate ports share an Earth window but never a local inventory.
const ports=o=>o.layout?.items.filter(b=>b.kind==='port')||[]
const material=id=>id==='spares'?'kits':goods[id].key
export function receiving(o,id=o?.supply?.flight?.port??o?.supply?.queue?.[0]?.port){
 if(!o?.moon)return null
 const list=ports(o)
 return list.find(b=>b.id===id)??list[0]??null
}
// Keep tracking, scene selection and the handoff camera on the same ship.
export function marketFlight(o){
 const f=o?.supply?.flight,g=o?.market?.flight
 if(!g||f&&o.t-f.arrival>=-22&&o.t-f.arrival<28)return f
 return g
}
export function marketPad(o){
 const f=marketFlight(o)
 return f&&f===o.market?.flight&&!f.port?o.camp.courier:receiving(o,f?.port)
}
function enable(o){
 const p=supplyState(o)
 if(!p.active){
  p.active=true;p.origin=o.moon?(o.depot?.received||0):depotState(o).received
  p.gate=o.t+initialWindow
 }
 return p
}
// Reserve an entire pod at the Hab outlet, including packed and queued
// shipments. Export to a warehouse to clear space for the next delivery.
export function importHold(o,id){
 const g=goods[id]
 if(!g?.earth)return ''
 if(o.moon)return !receiving(o)?'Build an Earth landing site':''
 const committed=o.supply?stockReady(o,id):(o[id]||0)
 return committed+g.n>18?'Hab 01 rack full · belt '+g.unit+' to a store':''
}
export function request(o,id,via='rover',needIn=300,rule=false,portID){
 if(o?.growth||!o?.crew||!Object.hasOwn(goods,id)||!Object.hasOwn(modes,via)||!Number.isFinite(needIn)||needIn<=0||needIn>1800)return false
 if(importHold(o,id))return false
 const p=enable(o)
 if(p.queue.length>=6)return false
 const pad=receiving(o,portID)
 if(o.moon&&!pad)return false
 if(pad)via='hold'
 const pod={uid:p.next++,id,via,due:o.t+needIn,placed:o.t,ready:o.noLink?null:o.t+prep,rule}
 if(pad)pod.port=pad.id
 p.queue.push(pod)
 return pod
}
export function withdraw(o,uid){
 const p=o.supply,i=p.queue.findIndex(a=>a.uid===uid)
 if(i<0)return false
 p.queue.splice(i,1)
 return true
}
export function promote(o,uid){
 const q=o.supply.queue,i=q.findIndex(a=>a.uid===uid)
 if(i<=0)return false
 q.unshift(...q.splice(i,1))
 return true
}
export const carriers=o=>[o.depot?.road,o.flight,o.motors?.units.utility].map(a=>a?.pod).filter(Boolean)
export const inbound=o=>[...o.supply.rack,...carriers(o),...(o.supply.flight&&!o.supply.flight.unloaded?o.supply.flight.items:[])]
export const planning=o=>[...inbound(o),...o.supply.queue]
export function assign(o,uid,via){
 if(!Object.hasOwn(modes,via))return false
 const a=planning(o).find(a=>a.uid===uid)
 if(!a||carriers(o).includes(a))return false
 a.via=via;delete a.reason;return true
}
// A real local ice delivery replaces the third bay's 24 kg cooling
// payload on a future mission. Only use that ice when bay three flies.
export const support=o=>o.supply?.active?Math.max(0,(o.depot?.received||0)-o.supply.origin-o.supply.used):0
export function planWindow(o,queue=o.supply.queue,gate=o.supply.gate,spaces=capacity-o.supply.open.length,extra=support(o)>0){
 const slots=extra?3:2,limit=extra?104:80,items=[],delay={}
 let kg=0
 for(const a of queue){
  const ready=a.ready??(o.noLink?Infinity:o.t+prep)
  if(o.moon&&items.length&&a.port!==items[0].port)delay[a.uid]='Reserved for another pad'
  else if(ready>gate+1e-6)delay[a.uid]=a.ready==null&&o.noLink?'Relay offline':'Packing misses cutoff'
  else if(items.length>=spaces)delay[a.uid]=o.moon?'Clear the landing site':'Clear space at North'
  else if(items.length>=slots)delay[a.uid]='All bays assigned'
  else if(kg+goods[a.id].kg>limit)delay[a.uid]='Over mass limit'
  else{items.push(a);kg+=goods[a.id].kg}
 }
 return {items,delay,slots,limit,kg,spaces}
}
export function schedule(o,queue=o.supply.queue){
 const p=o.supply,plan=new Map()
 let left=queue.slice(),gate=p.active?p.gate:o.t+initialWindow,bonus=support(o)
 // Conservative about free space. Don't promise a berth freed by a pickup
 // which hasn't happened. Simulate successive launches in actual queue order.
 let space=capacity-p.open.length
 for(let i=0;i<=6&&left.length&&space;i++,gate+=cadence){
  const {items}=planWindow(o,left,gate,space,bonus>0)
  for(const a of items)plan.set(a.uid,gate)
  if(items.length===3)bonus--
  space-=items.length
  left=left.filter(a=>!items.includes(a))
 }
 return plan
}
export const travelTime={kite:68,rover:90,utility:130,hold:0}
export function setFloor(o,id,bundles,via='rover'){
 if(o.growth&&bundles||!o.crew||!Object.hasOwn(goods,id)||!Object.hasOwn(modes,via)||![0,1,2].includes(bundles))return false
 const p=bundles?enable(o):supplyState(o)
 if(!bundles)delete p.rules[id]
 else p.rules[id]={bundles,via}
 p.review=0
 return true
}
export function stockReady(o,id){
 const g=goods[id]
 const ready=o.moon?ports(o).reduce((v,b)=>v+(b.storage[material(id)]||0),0):o[g.key]||0
 return ready+planning(o).filter(a=>a.id===id).length*g.n
}
export function restock(o){
 const p=o.supply
 for(const [id,{bundles,via}] of Object.entries(p.rules)){
  const g=goods[id]
  for(let n=stockReady(o,id);n<bundles*g.n;n+=g.n){
   if(!request(o,id,via,300,true,p.rules[id].port))break
   report(o,'Standing order',g.name+(o.moon?' requested for the landing site.':' requested for Hab 01.'),'select')
  }
 }
}
function closePod(o,a,share){
 const p=o.supply,i=p.open.indexOf(a.uid)
 if(i<0)return false
 p.open.splice(i,1)
 const late=o.t>a.due+1e-5
 if(share)p.shared++
 else{
  if(!o.moon)receive(o,a.id)
  else{
   const g=goods[a.id],k=material(a.id),b=receiving(o,a.port)
   if(k==='emergency')o.emergency+=g.n
   else{
    transfer(o,b.id,k,g.n)
    const imported=o.factory.imported??={}
    imported[k]=(imported[k]||0)+g.n
   }
  }
  p.delivered++
  if(late)p.late++
 }
 const g=goods[a.id],label=g.n+' '+g.unit
 p.history.unshift({gate:a.gate??null,pickup:a.pickup??null,uid:a.uid,id:a.id,due:a.due,t:o.t,placed:a.placed,via:a.via,share})
 p.history.length=Math.min(p.history.length,12)
 report(o,share?'North Depot restocked':late?'Late delivery':o.moon?'Earth cargo unloaded':'Hab 01 received',label+(share?' available for exchange.':late?' arrived '+Math.ceil(o.t-a.due)+' s late.':' unloaded on time.'),share?'dock':late?'latch':'stamp')
 return true
}
export function deliverPod(o,a){return closePod(o,a,false)}
export function sharePod(o,uid){
 const p=o.supply,i=p.rack.findIndex(a=>a.uid===uid)
 if(i<0)return false
 const a=p.rack[i]
 if(goods[a.id].earth)return false
 const d=depotState(o)
 // Keep room for reserved exchange loads that can be towed back.
 const reserved=Number(d.road?.id===a.id&&!d.road.pod)+Number(o.flight?.id===a.id&&!o.flight.pod&&o.flight.t<34)
 if(d.stock[a.id]+reserved>=3||!closePod(o,a,true))return false
 d.stock[a.id]++;p.rack.splice(i,1)
 return true
}
export function standDown(o){
 const p=o.supply
 if(p.queue.length||p.flight||p.open.length||Object.keys(p.rules).length)return false
 p.active=false;p.gate=0;p.used=0;p.origin=0
 return true
}
export function supplyStep(o){
 const p=o.supply
 if(!p?.active)return
 if(o.moon&&p.rack.length){
  for(let i=p.rack.length-1;i>=0;i--){
   const a=p.rack[i],g=goods[a.id],b=receiving(o,a.port),k=material(a.id)
   if(b&&(k==='emergency'||roomFor(o,b.id,k)>=g.n)&&closePod(o,a,false))p.rack.splice(i,1)
  }
 }
 const now=o.t,f=p.flight
 if(!p.review||p.review<=now){
  if(Object.keys(p.rules).length)restock(o)
  p.review=now+1
 }
 // After acknowledgment Earth can finish preparing a load during a link outage.
 if(!o.noLink)for(const a of p.queue)if(a.ready==null)a.ready=now+prep
 if(f){
  const t=now-f.arrival
  if(t>=-22&&!f.approach){
   f.approach=true;report(o,'Tern on approach',o.moon?'Watch at the landing site.':'Open Resupply to watch the landing.','linkbot')
  }
  if(t>=0&&!f.down){
   f.down=true;ternDust(o,f.port);report(o,'Tern landed',o.moon?'Docked at the landing site.':'Unloading at North Depot.','touchdown')
  }
  if(t+1e-6>=unload&&!f.unloaded){
   f.unloaded=true;p.rack.push(...f.items)
   report(o,o.moon?'Arrived from Earth':'Cargo at North',f.items.length+' '+(f.items.length===1?'pod':'pods')+' ready for collection.','dock')
  }
  if(t>=28)p.flight=null
 }
 if(now+1e-6<p.gate||p.flight)return
 // A paid charter and a standing-order ship must never touch down on
 // one apron together. Keep the queued pods for the first clear approach.
 const paid=o.market?.flight
 if(paid&&p.gate+passage-22<paid.arrival+40){
  p.gate=paid.arrival+40+22-passage
  return
 }
 if(o.moon&&!receiving(o)){p.gate=now+cadence;return}
 const {items,delay,kg}=planWindow(o)
 const number=p.sequence++,gate=p.gate
 p.gate+=cadence
 if(!p.queue.length)return
 p.queue=p.queue.filter(a=>!items.includes(a))
 if(p.queue.length)p.slips+=p.queue.length
 if(!items.length){
  report(o,'Window missed',delay[p.queue[0].uid]+'. Queued for the next launch.','warn')
  return
 }
 for(const a of items)a.gate=gate
 if(items.length===3)p.used++
 p.flown++;p.launched+=items.length;p.open.push(...items.map(a=>a.uid))
 const arrival=clearApproach(o,gate+passage)
 p.flight={number,arrival,items,kg,unloaded:false}
 if(arrival>gate+passage){p.flight.deferred=true;p.gate=Math.max(p.gate,arrival+28)}
 if(o.moon){
  const b=receiving(o,items[0].port)
  p.flight.port=b.id
  for(const a of items)a.port=b.id
 }
 report(o,'Tern dispatched',kg+(o.moon?' kg for the landing site.':' kg for North Depot.')+(p.queue.length?' '+p.queue.length+' deferred.':''),'build')
}
// Validate older v2 shifts unchanged. Each active cargo serial has exactly one
// custodian after a reload. The departed lander's record is display-only.
export function checkSupply(o){
 checkMarket(o)
 checkStorms(o)
 const p=o.supply
 const bad=()=>{throw Error('Invalid resupply record')}
 for(const id of ['electronics','seals'])if(o[id]!==undefined&&!valid(o[id]))bad()
 if(!p){if(carriers(o).length)bad();return}
 if(!Array.isArray(p.queue)||!Array.isArray(p.rack)||!Array.isArray(p.open)||!Array.isArray(p.history)||
    p.open.length>capacity||p.queue.length>6||p.history.length>12||
    ![p.next,p.launched,p.delivered,p.late,p.used,p.shared,p.signal,p.origin,p.flown,p.slips,p.sequence].every(valid)||
    p.launched!==p.open.length+p.delivered+p.shared||p.late>p.delivered||!Number.isFinite(p.gate)||
    !p.rules||Object.entries(p.rules).some(([id,r])=>!Object.hasOwn(goods,id)||![1,2].includes(r.bundles)||!Object.hasOwn(modes,r.via)))bad()
 const f=p.flight
 if(f&&(!Number.isFinite(f.arrival)||!Array.isArray(f.items)||!f.items.length||f.items.length>3||
   f.items.some(a=>!Object.hasOwn(goods,a.id))||mass(f.items)>104))bad()
 const road=o.depot?.road,kite=o.flight
 if(road?.pod&&(road.id!==road.pod.id||!['out','back'].includes(road.leg)))bad()
 if(kite?.pod&&(kite.id!==kite.pod.id||!Number.isFinite(kite.t)||kite.t<0||kite.t>68))bad()
 const custody=inbound(o)
 const ids=new Set(custody.map(a=>a.uid))
 if(ids.size!==p.open.length||custody.length!==p.open.length||new Set(p.open).size!==ids.size||p.open.some(x=>!ids.has(x)))bad()
 const all=[...custody,...p.queue]
 if(!p.active&&all.length||new Set(all.map(a=>a.uid)).size!==all.length)bad()
 for(const a of all){
  if(!Number.isFinite(a.placed)||!valid(a.uid)||a.uid<1||a.uid>=p.next||!Object.hasOwn(goods,a.id)||!Object.hasOwn(modes,a.via)||
     !Number.isFinite(a.due)||a.ready!=null&&!Number.isFinite(a.ready))bad()
 }
 for(const a of p.history)if(!Object.hasOwn(goods,a.id)||!Object.hasOwn(modes,a.via)||!Number.isFinite(a.placed+a.t+a.due)||ids.has(a.uid))bad()
}
