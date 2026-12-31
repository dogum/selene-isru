import {hits} from './shapes.js'
import {movers,sweepGrid} from './solids.js'
import {streetPlan} from './streets.js'
// Surface fleet. One custody record per machine. Control changes never move
// inventory. Plant time is compressed, wheel speed and steering use SI seconds.
import {stock,roomFor,transfer as moveStock} from './flow.js'
import {tradeIce} from './community.js'
import {transferTrip} from './regional-events.js'
import {motorSpecs,driveMotor,autoMotor,machineDisks,blockedBy} from './motor-drive.js'
import {routes,bank,extractSoil} from './civil.js'
import {depotState,available,receive,manifests} from './depot.js'
import {deliverPod,goods} from './supply.js'
import {depotObstacles} from './depot-rig.js'
import {powerObstacles} from './authority.js'
export const types={
 tanker:['WT-01','Water tanker','Thermal storage',400,7.5,[33,31]],
 hauler:['AH-01','Articulated hauler','Regolith freight',2000,9,[43,31]],
 digger:['EX-01','Bucket excavator','North borrow pit',400,5,[119,-146]],
 utility:['UT-01','Service truck','Spare parts',1,5,[23,31]]
}
export const bays={
 home:{x:32,z:18,name:'Hab 01 • Unload'},
 north:{x:135,z:-126,name:'North • Load'},
 pit:{x:115,z:-139,name:'Borrow pit'},
 bin:{x:127,z:-133,name:'Soil hopper'}
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// The surveyed pit extends west and north of its first cut. Sweep a
// finite 36 m square in 3 m bites. Ten buckets per face keep the floor
// shallow enough for the loaded return across earlier cuts.
function cutFace(m){
 const i=Math.min(143,Math.floor(m.dug/4000)),row=Math.floor(i/12),col=row%2?11-i%12:i%12
 return {x:bays.pit.x-3*col,z:bays.pit.z-3*row,name:'Borrow pit · '+(i+1)}
}
const cap=k=>types[k][3]
const make=k=>{
 const [, , , ,size,[x,z]]=types[k]
 return {kind:k,x,z,yaw:k==='digger'?-2:1.57,travel:0,dist:0,steer:0,speed:0,kw:0,slope:0,stop:0,load:0,tool:0,lights:false,
  charge:size,size,spent:0,leg:k==='digger'?'pit':'north',legIndex:0,path:[],route:'',mode:'idle',hold:'',repeat:false,cycles:0,service:0,queue:0,delay:0}
}
// A berth is copied into the trip so maps, hands-on driving and the service
// planner see one destination. Recompute only on construction or reassignment.
const localCache=new WeakMap()
export function serviceBays(o){
 if(!o?.moon)return bays
 const m=o.motors,items=o.layout.items,rev=o.layout.rev
 let data=localCache.get(o)
 if(data&&data.rev===rev&&data.m===m)return data.pins
 const obstacles=machineDisks(o)
 const nearest=(kind,p)=>items.filter(b=>kind.includes(b.kind)).sort((a,b)=>dist(a,p)-dist(b,p))[0]
 const exchange=nearest(['exchange'],bays.home)
 const store=nearest(['warehouse','rack'],{x:22,z:12})
 const pin=(b,label,dist,angle)=>{
  if(!b)return null
  const a=angle+(b.yaw||0)
  for(const t of [0,.5,-.5,1,-1,1.5,-1.5,2,-2,2.5,-2.5,Math.PI]){
   const x=b.x+Math.round(dist*Math.sin(a+t)),z=b.z+Math.round(dist*Math.cos(a+t))
   if(Math.max(Math.abs(x),Math.abs(z))>o.moon.limit)continue
   if(obstacles.some(b=>hits(b,x,z,3.1,.4,3.32)))continue
   return {x,z,name:label,id:b.id}
  }
  return null
 }
 const pins={...bays,home:{...bays.home,name:'Freight berth',...(o.visit?.avenues?{z:13}:{})},north:pin(exchange,'Exchange',10,0),
  ballast:pin(exchange,'Heat reservoir',11,Math.PI/2),store:pin(store,'Warehouse',10,0)}
 if(m)for(const v of Object.values(m.units)){
  if(v.kind==='digger')pins.pit=v.face=cutFace(m)
  const north=v.kind==='utility'?pins.north:v.kind==='tanker'?pins.ballast:{...pins.bin,z:pins.bin.z+9}
  const home=v.kind==='utility'?pins.store:v.kind==='hauler'&&o.visit?.avenues?{x:42,z:22,name:'Grading berth'}:pins.home
  const changed=(a,b)=>a?.id!==b?.id||a?.x!==b?.x||a?.z!==b?.z
  if(!v.trip&&(changed(v.pickup,north)||changed(v.dropoff,home)))v.path=[]
  v.pickup=north
  v.dropoff=home
  v.local=true
 }
 localCache.set(o,{m,rev,pins})
 return pins
}
function bindPool(o){
 if(o.moon)serviceBays(o)
 return o.motors
}
export function motorState(o){
 o.motors??={units:Object.fromEntries(Object.keys(types).map(k=>[k,make(k)])),water:1200,ballast:0,heat:0,benefit:0,draw:0,
  soil:0,spares:0,pumped:0,dug:0,tipped:0,priority:0,charged:0,heater:0,charger:true,loader:true,convoy:false,running:0,clock:0,stamp:0}
 return bindPool(o)
}
// Regional jobs reserve the real truck from dispatch until it returns.
// The assignment lives on the vehicle through a tow, a handoff or a reload.
// The loading bay can be anywhere in the surveyed area.
const isTruck=k=>k==='utility'||k==='tanker'
const atDistrict=v=>v.leg==='district'
const regionalLoad=(k,n)=>n*(k==='utility'?8:1)/motorSpecs[k].payload
function validTrip(k,a,o){
 return isTruck(k)&&!!a&&(a.kind==null||a.kind===k)&&Number.isSafeInteger(a.id)&&a.id>=1&&
  typeof a.site==='string'&&a.site.length&&typeof a.name==='string'&&a.name.length&&
  Number.isFinite(a.x)&&Number.isFinite(a.z)&&Math.max(Math.abs(a.x),Math.abs(a.z))<=(o.moon?.limit??215)&&
  Number.isFinite(a.amount)&&a.amount>0&&regionalLoad(k,a.amount)<=1&&
  (k!=='utility'||Number.isSafeInteger(a.amount))
}
export function tripBlocked(o,k){
 if(!isTruck(k)||!o?.crew)return 'No driver link'
 const v=o.motors?.units[k]
 if(!v)return ''
 if(v.trip)return 'Serving '+v.trip.name
 if(v.pod)return 'Collecting Earth cargo'
 if(v.goods||v.load||v.service)return 'Moving cargo'
 if(v.mode==='manual')return 'Driver aboard'
 // A repeating local UT may take a filter order between exchange runs.
 if(v.mode==='auto'&&v.hold!=='Seal an ice pallet'&&!(o.moon&&k==='utility'&&v.repeat&&v.leg==='home'))return 'On assignment'
 if(v.mode==='hold'&&v.savedMode)return 'Resume convoy'
 return ''
}
export function bookTrip(o,k,job){
 if(!validTrip(k,job,o)||tripBlocked(o,k))return false
 const d=o.region?.districts.find(d=>d.id===job.site)
 if(!d||d.name!==job.name||d.bay.x!==job.x||d.bay.z!==job.z)return false
 const m=motorState(o),v=m.units[k]
 if(Object.values(m.units).some(w=>w.trip?.id===job.id))return false
 Object.assign(v,{trip:{...job,kind:k,stage:'load',placed:o.t,resume:!!(o.moon&&k==='utility'&&v.repeat&&v.mode==='auto')},leg:k==='utility'?'home':'district',path:[],
  legIndex:0,delay:0,ticket:0,queue:0,service:0,tool:0,finished:false,repeat:false})
 return motorOrder(o,k,'dispatch')
}
export function loadText(v){
 if(v.trip){
  const n=v.trip.amount
  const label=v.kind==='utility'?n+(n===1?' kit':' kits'):Number(n.toFixed(2))+' L'
  return v.load?label:v.trip.stage==='return'?'Empty':'Collect '+label
 }
 if(v.pod)return (v.goods==='pod'?goods[v.pod.id].kg+' kg':'Collect')+' · '+manifests[v.pod.id][0]
 if(v.local&&v.kind==='utility')return v.goods==='pallet'?'1.2 kg ice':v.goods==='kits'?'2 ingots':'Empty'
 if(v.kind==='utility')return v.goods==='pallet'?'Ice pallet':v.goods==='kits'?'4 kits':'Empty'
 return v.kind==='tanker'?Math.round(400*v.load)+' L':Math.round(cap(v.kind)*1.6*v.load)+' kg'
}
export const targetName=v=>v.local?destination(v).name+(v.mode==='park'?'':v.trip?' · '+v.trip.stage:v.load?' · Deliver':' · Load'):v.trip?(atDistrict(v)?v.trip.name:'Hab 01')+' • '+
 ({load:'Collect',unload:'Unload',return:'Return'}[v.trip.stage]):v.kind==='utility'&&v.leg==='home'&&!v.goods?'Hab 01 • Collect':v.kind==='digger'&&v.leg==='pit'?'Borrow pit':v.mode==='park'?'Motor pool':bays[v.leg].name
const stall=v=>v.berth||types[v.kind][5]
export const destination=v=>v.mode==='park'?{x:stall(v)[0],z:stall(v)[1],name:'Motor pool'}:atDistrict(v)?v.trip:
 v.leg==='pit'&&v.face?v.face:
 v.local&&v.leg==='north'?v.pickup||{...bays.home,name:'Build an exchange'}:
 v.local&&v.leg==='home'&&!v.trip?v.dropoff||{...bays.home,name:'Build a warehouse'}:
 v.local&&v.leg==='home'?{...bays.home,name:'Freight berth'}:bays[v.leg]
export function motorOrder(o,k,cmd){
 const m=motorState(o),v=m.units[k]
 if(cmd==='convoy'){
  m.convoy=true
  for(const [i,key] of ['tanker','hauler','utility','digger'].entries()){
   const unit=m.units[key]
   if(unit.trip)continue
   if(key==='utility'&&!unit.goods&&!unit.pod&&!o.moon&&!available(o))continue
   if(unit.mode==='idle'||unit.mode==='park'||unit.mode==='hold'){unit.delay=key==='digger'||unit.mode==='hold'?0:i*12;motorOrder(o,key,'dispatch')}
   if(key==='digger')unit.repeat=true
  }
  return true
 }
 if(cmd==='pauseAll'||cmd==='resumeAll'){
  for(const u of Object.values(m.units)){
   if(cmd==='pauseAll'&&['auto','park'].includes(u.mode)){u.savedMode=u.mode;u.mode='hold'}
   if(cmd==='resumeAll'&&u.savedMode&&u.mode==='hold'){u.mode=u.savedMode;u.savedMode=''}
  }
  return true
 }
 if(cmd==='loader'||cmd==='charger'){m[cmd]=!m[cmd];return true}
 if(!v)return false
 if(cmd==='recall'){
  if(v.trip?.stage!=='load'||v.load||v.mode==='manual')return false
  delete v.trip
  Object.assign(v,{mode:'park',savedMode:'',leg:k==='utility'?'home':'north',hold:'',
   path:[],legIndex:0,delay:0,ticket:0,queue:0,service:0,tool:0})
  return true
 }
 if(cmd==='repeat'){if(v.trip)return false;v.repeat=!v.repeat;return true}
 if(cmd==='lamps'){v.lights=!v.lights;return true}
 if(cmd==='charge'){
  v.recharge=!v.recharge;v.hold=''
  return true
 }
 if(cmd==='tow'){
  // Recovery returns to a dedicated parking stall, with cargo still aboard.
  if(o.parts<1||Math.abs(v.speed)>.4)return false
  o.parts--;[v.x,v.z]=stall(v);v.yaw=k==='digger'?-2:1.57
  v.mode='hold';v.speed=v.kw=v.service=v.tool=v.queue=v.ticket=0;v.path=[];v.hold='Recovered';v.savedMode=''
  return true
 }
 if(cmd==='manual'||cmd==='hold'||cmd==='dispatch'){
  if(k==='utility'&&!v.trip&&!v.pod&&!v.goods&&v.leg!=='home'){v.leg='home';v.path=[]}
  if(v.mode==='manual'&&cmd==='dispatch')m.handoffs=(m.handoffs||0)+1
  if(v.mode==='park')v.path=[]
  v.mode=cmd==='dispatch'?'auto':cmd;v.savedMode='';v.hold='';v.jammed=0
  if(cmd!=='dispatch')v.delay=0
  if(cmd==='dispatch')v.recharge=false
  return true
 }
 return false
}
// Route on the marked carriageways between the closest junctions.
// Do not persist the network in the save. A trip retains only its turns.
function onStreets(o,v,end){
 const links=streetPlan(o).filter(t=>t.width>=6&&!(v.kind==='tanker'&&t.a[1]===22&&t.b[1]===22))
 if(!links.length||v.kind==='digger'||v.mode==='park')return [end]
 const pins=new Map()
 for(const road of links)for(const [x,z] of [road.a,road.b])pins.set(x+','+z,{x,z,adj:[],cost:Infinity})
 for(const p of [v.pickup,v.dropoff]){
  if(p)pins.set(p.x+','+p.z,{x:p.x,z:p.z,adj:[],cost:Infinity})
 }
 const nodes=[...pins.values()]
 for(const {a:[x,z],b:[u,w]} of links){
  const lane=nodes.filter(p=>(p.x-x)*(p.x-u)<=0&&(p.z-z)*(p.z-w)<=0)
   .sort((a,b)=>a.x-b.x||a.z-b.z)
  for(let i=1;i<lane.length;i++){lane[i-1].adj.push(lane[i]);lane[i].adj.push(lane[i-1])}
 }
 const closest=p=>nodes.reduce((a,b)=>dist(a,p)<dist(b,p)?a:b)
 const start=closest(v),last=closest(end)
 if(dist(start,v)>18||dist(last,end)>10)return [end]
 start.cost=0
 for(let q=nodes.slice();q.length;){
  q.sort((a,b)=>b.cost-a.cost)
  const a=q.pop()
  if(a===last||a.cost===Infinity)break
  for(const b of a.adj){
   const d=a.cost+dist(a,b)
   if(d<b.cost){b.cost=d;b.prev=a}
  }
 }
 if(!last.prev)return [end]
 const road=[end]
 for(let p=last;p;p=p.prev){
  if(dist(p,road[0])<1||p===start&&dist(v,p)<3)continue
  if(p.prev){
   const next=road[0]
   if((next.x-p.x)*(p.z-p.prev.z)===(next.z-p.z)*(p.x-p.prev.x))continue
  }
  road.unshift({x:p.x,z:p.z})
 }
 return road
}
export function pathFor(o,v){
 const end=destination(v)
 if(v.trip){
  const lane=o.civil?.route
  if(o.moon&&lane?.length&&dist(v.trip,lane.at(-1))<50){
   // Keep the graded centre free for the slower crawler. Run on
   // opposite shoulders until the narrow turn into Frost Hollow.
   const side=atDistrict(v)?6.3:-6.3
   const run=o.visit?.avenues&&v.trip.site==='field0'?
    [{x:32,z:13},{x:53,z:13},{x:53,z:side},
     ...lane.filter(p=>p.x>53&&p.x<915).map(p=>({x:p.x,z:p.z+side})),
     {x:915,z:side},{x:930,z:0},{x:948,z:0},{x:951,z:-18}]:lane
   return [...(atDistrict(v)?run:run.slice().reverse()),end]
  }
  return [end]
 }
 if(o.moon)return onStreets(o,v,end)
 const road=o.civil?.route||routes(2)
 if(v.kind==='digger'||v.mode==='park'||v.leg==='home'&&!v.goods&&v.kind==='utility')return [end]
 // Separate the approach and departure ends of the north loading loop.
 return v.leg==='north'?[...road,{x:132,z:-111},{x:139,z:-117},end]:[{x:129,z:-128},{x:121,z:-125},{x:116,z:-114},...road.slice(0,-1).reverse(),end]
}
function mapLane(o,v){
 if(v.path.length)return
 const plan=pathFor(o,v)
 v.path=plan.map(({x,z})=>({x,z}))
 v.legIndex=0
 if(v.path.length>1){
  const travel=v.path.slice(1).reduce((n,p,i)=>n+dist(p,v.path[i]),0)
  if(dist(v,destination(v))<travel*.9){
   let best=Infinity
   for(let i=0;i<v.path.length;i++){
    const d=dist(v,v.path[i])
    if(d<best){best=d;v.legIndex=i}
   }
  }
 }
 v.route=v.trip?v.trip.name:o.civil?.route?'Graded lane':'Survey trail'
}
const radii={cassette:2,rack:1.4,solar:1.25,drill:2,plant:2.45,tank:1.95}
export function districtObstacles(o){
 const a=[],fields=o.region?.districts||[]
 const active=fields.some(d=>['building','running','paused','depleted'].includes(d.status))
 const sites=active&&o.region.hub?[...fields,o.region.hub]:fields
 for(const d of sites)for(const item of d.items){
  if(item.state!=='planned'&&Object.hasOwn(radii,item.kind))a.push([item.x,item.z,radii[item.kind]])
 }
 return a
}
export function motorObstacles(o){
 const a=o.moon?districtObstacles(o):[...depotObstacles,...powerObstacles(o),...districtObstacles(o)]
 if(o.layout){
  if(o.moon){
   const sweep=sweepGrid(o),districts=a.slice()
   a.sweep=(x,z,u,v)=>sweep(x,z,u,v).concat(districts)
  }
  a.push(...machineDisks(o))
 }else{
  a.push(...o.buildings.map(p=>[p.x,p.z,p.kind==='solar'?3.1:2]))
  if(o.pad)a.push([58,-10,6])
  if(o.refinery)a.push([55,-30,4])
  if(o.annex)a.push([o.west?-31:32,-54,6])
 }
 return a
}
// Heat capacity of a sealed, insulated tank over a 20 K working range.
// The water is ballast, never counted as breathable water or as fuel.
export function heatDraw(o,dt,shadow){
 const m=o.motors
 if(!m)return 0
 m.benefit=shadow?Math.min(m.ballast*.0025,m.heat*60/dt):0
 m.heat=Math.max(0,m.heat-m.benefit*dt/60)
 m.heater=0
 return m.benefit
}
export const heatCap=m=>m.ballast*4.18*20/3600
export function loadingHold(o,v){
 const m=o.motors
 if(v.trip?.stage==='return')return ''
 if(!m.loader)return 'Loading arms on hold'
 if(v.trip)return ''
 if(o.moon&&v.kind==='utility'&&!v.pod){
  const store=v.dropoff
  if(!v.pickup)return 'Build an exchange with space for a bay'
  if(!store)return 'Build a warehouse with a clear loading bay'
  if(v.leg==='home'&&!v.goods&&stock(o,store.id,'ice')<1.2-1e-8)return 'Need 1.2 kg ice at the warehouse'
  if(v.leg==='home'&&v.goods==='kits'&&roomFor(o,store.id,'metal')<2)return 'Make room for 2 ingots'
  return ''
 }
 if(o.moon&&v.kind==='tanker'&&!v.pickup&&v.leg==='north')return 'Build an exchange with space for a reservoir'
 if(v.leg==='pit'&&m.soil>=8000)return 'Hopper full · send AH-01'
 if(v.leg==='north'){
  if(v.kind==='tanker'&&m.water<400)return 'Reservoir transferred'
  if(v.kind==='hauler'&&m.soil<400)return 'Empty bin · send EX-01'
  if(v.kind==='utility'&&!v.pod&&!depotState(o).stock.spares)return 'Awaiting kit supply'
 }
 if(v.leg==='home'&&v.kind==='utility'&&!v.goods&&available(o)<1)return 'Seal an ice pallet'
 return ''
}
const serviceTime={tanker:4.5,digger:3,hauler:4,utility:2.5}
function transfer(o,v,record){
 const m=o.motors,k=v.kind,end=v.leg
 if(loadingHold(o,v))return false
 let finish=false,label=''
 if(v.trip){
  const a=v.trip
  if(a.stage!=='return'){
   const why=transferTrip(o,v,a.stage)
   if(why){v.hold=why;v.service=1;v.tool=0;return false}
  }
  if(a.stage==='load'){
   v.load=regionalLoad(k,a.amount)
   a.stage='unload';v.leg=k==='utility'?'district':'home'
  }else if(a.stage==='unload'&&k==='utility'){
   v.load=0;a.stage='return';v.leg='home'
  }else{
   label=a.name+' • '+(k==='utility'?'Service truck returned':loadText(v)+(o.moon?' to the freight berth':' to Hab 01'))
   v.load=0;v.leg=k==='utility'?'home':'north'
   if(a.resume)v.repeat=true
   delete v.trip;finish=true
  }
 }else if(k==='digger'){
  if(end==='pit'){
   const pit=destination(v)
   const n=o.moon&&m.dug>=576000?0:extractSoil(o,pit.x,pit.z,400)
   if(!n){v.hold='Pit exhausted or reserved';v.mode='hold';return false}
   m.dug+=n;v.load=n/400;v.leg='bin'
   if(o.moon&&m.dug%4000===0&&m.dug<576000)serviceBays(o).pit=v.face=cutFace(m)
  }else{
   m.soil+=Math.round(v.load*400);v.load=0;v.leg='pit';finish=true;label='Bucket delivered to hopper'
  }
 }else if(end==='north'){
  if(k==='tanker'){m.water-=400;v.load=1}
  if(k==='hauler'){
   const q=Math.min(2000,m.soil)
   m.soil-=q;v.load=q/2000
  }
  if(k==='utility'){
   if(v.pod){
    v.goods='pod';v.load=goods[v.pod.id].kg/motorSpecs.utility.payload
   }else{
    if(v.goods!=='pallet')return false
    if(o.moon){
     const exchange=o.layout.items.find(b=>b.id===v.pickup.id)
     if(!exchange||!tradeIce(o,exchange,1.2)){v.hold='Exchange unavailable';return false}
    }else{
     const d=depotState(o)
     d.stock.spares--;d.received++
    }
    v.goods='kits';v.load=1
   }
  }
  v.leg='home'
 }else{
  if(k==='utility'&&!v.goods){
   if(o.moon)moveStock(o,v.dropoff.id,'ice',-1.2)
   else o.exported++
   v.goods='pallet';v.load=.015;v.leg='north'
  }else{
   if(k==='tanker'){m.ballast+=400;m.pumped+=400;label='400 L added to thermal storage'}
   if(k==='hauler'){
    const c=bank(o),n=Math.round(2000*v.load)
    c.offsite-=n;c.stock+=n;m.tipped+=n;label=(n/1000).toFixed(1)+' m³ delivered to Earthworks'
   }
   if(k==='utility'){
    if(v.pod){
     label=manifests[v.pod.id][1]+' from Earth'
     if(v.pod.id==='spares')m.spares+=4
     deliverPod(o,v.pod);delete v.pod
    }else if(o.moon){
     moveStock(o,v.dropoff.id,'metal',2);label='Two ingots delivered'
     m.traded=(m.traded||0)+2
    }else{
     receive(o,'spares');m.spares+=4;label='Four kits delivered'
    }
    v.goods=''
   }
   v.load=0;v.leg=k==='utility'?'home':'north';finish=true
  }
 }
 if(finish){
  v.cycles++;m.stamp++
  if(k!=='digger'||v.cycles%5===0)record(o,types[k][0]+' • Delivered',label)
  if(!v.repeat||k==='tanker'&&m.water===0){
   v.mode=v.mode==='manual'?'manual':'park'
   if(v.mode==='manual')v.finished=true
  }
 }
 v.path=[];v.ticket=0;v.legIndex=v.queue=v.service=v.tool=0;v.hold='';v.jammed=0
 return true
}
const none={}
// Priority follows arrival at each end. A held machine releases the loader.
// A moving truck brakes for the vehicle ahead, including manual takeovers.
// A single right of way at the intersection of the haul road and the
// ice road. Reserve before either truck enters braking distance. Release
// after it clears the junction, even when the vehicle is still in range.
const rightOfWay=new WeakMap()
function junction(m,all){
 const queue=[]
 for(const v of all){
  if(v.mode!=='auto'||v.recharge||v.delay>0||v.service)continue
  const haul=v.kind==='hauler'
  if(!haul&&!v.trip)continue
  const gap=haul?v.z:v.x-91
  const crossing=haul?Math.abs(v.x-91)<10:Math.abs(v.z)<11
  if(!crossing||Math.abs(gap)>44)continue
  const entering=haul?(v.leg==='north'?gap:-gap):(atDistrict(v)?-gap:gap)
  if(entering< -11)continue
  queue.push({v,range:Math.abs(gap),entering})
 }
 let lead=queue.find(t=>t.v===rightOfWay.get(m))
 // A hand-off in the junction takes precedence over a later approach.
 if(!lead||lead.range>14&&queue.some(t=>t.range<12))lead=queue.sort((a,b)=>a.range-b.range)[0]
 if(lead)rightOfWay.set(m,lead.v)
 else rightOfWay.delete(m)
 return queue.filter(t=>t!==lead&&t.entering>0&&t.range<16+(t.v.stop||0)).map(t=>t.v)
}
function traffic(v,all){
 let limit=Infinity
 const a=Math.cos(v.yaw),b=-Math.sin(v.yaw)
 for(const w of all){
  if(v===w)continue
  const dx=w.x-v.x,dz=w.z-v.z,forward=a*dx+b*dz
  const same=Math.cos(v.yaw-w.yaw)
  if(forward<=0||forward>32||Math.abs(a*dz-b*dx)>3.1||same<.2)continue
  if(w.mode==='idle'||w.mode==='hold')continue
  if(forward<10+v.stop)limit=Math.min(limit,Math.max(0,Math.min(w.speed+(forward-9)*.45,(forward-6)*.5)))
 }
 return limit
}
export function motorStep(o,h,dt,take,enabled,record,controls=none,surplus=0){
 const m=o.motors
 if(!m)return
 if(o.moon)serviceBays(o)
 m.clock+=dt;m.draw=m.running=0
 if(!o.shadow&&enabled&&m.heat<heatCap(m)){
  const ask=Math.min(3,surplus,(heatCap(m)-m.heat)*60/(dt*.96))
  m.heater=ask>0?ask*take(ask):0;m.heat+=m.heater*.96*dt/60
 }
 const all=Object.values(m.units)
 const yielding=o.visit?.avenues?junction(m,all):[]
 let obstacles
 for(const v of all){
  const dest=destination(v),d=dist(v,dest)
  if(!['manual','auto'].includes(v.mode)||d>26){v.ticket=v.queue=0}
  else if(!v.ticket)v.ticket=++m.priority
 }
 let socket=false
 for(const v of all){
  const k=v.kind,manual=v.mode==='manual',auto=v.mode==='auto'||v.mode==='park',park=v.mode==='park'
  const dest=destination(v),d=dist(v,dest),prev=v.hold
  const input=controls.id===k?controls:none
  // If the truck still occupies this bay when given a new job, let it
  // finish and pull out before the next ticket. A truck waiting outside
  // must never be directed to park on top of the one already at the pump.
  v.queue=v.ticket?1+all.filter(w=>{
   if(!w.ticket||w===v||w.leg!==v.leg||atDistrict(v)&&w.trip.site!==v.trip.site)return false
   if(o.moon&&dist(destination(w),dest)>7)return false
   const here=d<10,occupied=dist(w,dest)<10
   return here===occupied?w.ticket<v.ticket:occupied
  }).length:0
  v.hold='';v.kw=0
  if(v.mode==='idle')continue
  if(auto&&!park&&v.leg==='north'&&v.kind==='tanker'&&!m.water){v.hold='Reservoir transferred';v.mode='hold';v.speed=0;continue}
  if((v.mode==='hold'||manual&&input===none)&&!v.recharge){
   v.hold=prev||'Paused';v.speed=0;continue
  }
  m.running++
  if(v.delay>0){v.delay=Math.max(0,v.delay-dt);v.hold='Convoy spacing';v.speed=0;continue}
  if(auto&&!park&&v.local&&!v.trip&&((v.leg==='north'&&!v.pickup)||(v.leg==='home'&&!v.dropoff))){
   v.hold=loadingHold(o,v);v.speed=0;continue
  }
  if(auto&&(o.noLink||o.refuge)){v.hold=o.noLink?'Relay offline':'Crew sheltering';v.speed=0;continue}
  if(v.charge<.002||auto&&v.charge/v.size<.15&&!(o.visit?.avenues&&Math.hypot(v.x-91,v.z)<20))v.recharge=true
  if(v.recharge){
   v.speed=0
   if(!m.charger||!enabled||socket){v.hold=!m.charger?'Charger offline':!enabled?'Grid reserve':'Charger occupied';continue}
   const ask=Math.min(8,(v.size-v.charge)*60/(.9*dt))
   m.draw=ask>0?ask*take(ask):0;socket=true
   v.hold=m.draw?'Charging at '+m.draw.toFixed(1)+' kW':'No grid power'
   v.charge=Math.min(v.size,v.charge+m.draw*.90*dt/60);m.charged+=m.draw*dt/60
   if(v.charge>=v.size-.00001){v.recharge=false;v.hold=''}
   continue
  }
  if(!v.path.length)mapLane(o,v)
  const wait=v.queue>1,docked=d<3.6&&Math.abs(v.speed)<.23
  const working=!park&&docked&&!wait&&(auto||input.work||v.service>0||v.trip?.stage==='return')
  if(wait&&d<12&&(!manual||!input.throttle)){v.hold='Queue '+v.queue+' · '+dest.name;v.speed=0;continue}
  if(working){
   v.stop=v.speed=0
   const why=loadingHold(o,v)
   if(why){
    v.hold=why
    if(manual&&input.throttle)v.service=v.tool=0
    continue
   }
   v.kw=k==='digger'?14:k==='utility'?3:7
   v.service=Math.min(1,v.service+dt/serviceTime[k])
   v.tool=Math.sin(Math.PI*v.service)
   if(v.service>=1)transfer(o,v,record)
  }else{
   if(park&&docked){v.mode='idle';v.speed=0;v.path=[];v.hold='';continue}
   obstacles??=o.moon?districtObstacles(o):motorObstacles(o)
   // A district run crosses the motor pool and often shares the other
   // truck's outbound route. Check the real footprint of parked units and
   // any approaching truck on opposing legs, including near the berth.
   let near=obstacles
   if(k!=='digger'){
    near=obstacles.slice()
    if(auto&&v.trip)for(const w of all)if(v!==w&&w.kind!=='digger'){
     const [x,z]=stall(w)
     near.push([x,z,motorSpecs[w.kind].r])
    }
    for(const w of all)if(v!==w&&w.kind!=='digger'&&(
     w.mode==='idle'||w.mode==='hold'||dist(v,w)<19
    ))near.push([w.x,w.z,motorSpecs[w.kind].r,types[w.kind][0]])
   }
   if(o.moon){
    near.moon=o.moon
    if(k==='digger')near=Object.assign(near.slice(),{moon:o.moon})
    near.sweep=sweepGrid(o)
    for(const b of movers(o,true)){
     const actor=b[4].actor
     if(all.includes(actor)||Math.abs(b[0]-v.x)>16||Math.abs(b[1]-v.z)>16)continue
     near.push(b)
    }
   }
   if(manual){
    driveMotor(v,dt,input.throttle||0,input.steer||0,!!input.brake,h,near)
    if(v.blocked)v.hold=blockedBy(v,{x:v.x+Math.cos(v.yaw)*4,z:v.z-Math.sin(v.yaw)*4},motorSpecs[k].r,near)
    if(docked&&!input.throttle)v.hold='E · '+(v.load?'Transfer cargo':'Start loading')
   }else{
    const limit=yielding.includes(v)?0:traffic(v,all)
    const stopped=autoMotor(v,dt,v.path,h,near,limit,all)
    if(stopped)v.speed=0
    if(limit<1)v.hold='Following traffic'
    v.jammed=!docked&&Math.abs(v.speed)<.06&&limit>0?(v.jammed||0)+dt:0
    if(v.jammed>4)v.hold=blockedBy(v,v.path[v.legIndex]||dest,motorSpecs[k].r,near)
   }
  }
  // One drive second models ten seconds of sustained electrical duty. Plant chargers keep the existing 60× clock.
  const e=Math.min(v.charge,Math.max(0,v.kw)*dt/360)
  v.charge-=e;v.spent+=e
 }
}
export function checkMotors(o){
 const m=o?.motors
 if(!m)return
 const bad=()=>{throw Error('Invalid fleet shift')}
 for(const k of Object.keys(types)){
  const v=m.units[k]
  if(v?.berth&&(!Array.isArray(v.berth)||v.berth.length!==2||!v.berth.every(Number.isFinite)))bad()
  if(!v||v.kind!==k||!['idle','hold','manual','auto','park'].includes(v.mode)||
   ![v.charge,v.x,v.z,v.yaw,v.speed,v.load,v.service,v.dist,v.travel].every(Number.isFinite)||
   v.charge<0||v.charge>types[k][4]+.001||v.load<0||v.load>1||!Array.isArray(v.path)||v.path.length>24||
   v.path.some(p=>!Number.isFinite(p.x+p.z)))bad()
 }
 const {hauler,digger,tanker,utility}=m.units
 const serials=new Set()
 for(const [k,v] of Object.entries(m.units))if(v.trip){
  const a=v.trip
  if(!validTrip(k,a,o)||a.kind!==k||!Number.isFinite(a.placed)||serials.has(a.id)||v.pod||v.goods||v.mode==='idle'||v.mode==='park'||v.repeat||
    !['load','unload','return'].includes(a.stage)||a.stage==='return'&&k!=='utility'||
    v.leg!==((k==='utility'?a.stage==='unload':a.stage==='load')?'district':'home')||
    v.load!==(a.stage==='unload'?regionalLoad(k,a.amount):0))bad()
  serials.add(a.id)
 }
 if(utility.pod){
  if(!Object.hasOwn(manifests,utility.pod.id)||!o.supply?.open.includes(utility.pod.uid))bad()
  if(utility.leg==='north'?utility.goods||utility.load!==0:
     utility.goods!=='pod'||utility.load!==goods[utility.pod.id].kg/motorSpecs.utility.payload)bad()
 }else if(!utility.trip&&(utility.goods==='pallet'?utility.load!==.015||utility.leg!=='north':
    utility.goods==='kits'?utility.load!==1||utility.leg!=='home':utility.load!==0||utility.goods))bad()
 if(!tanker.trip&&(![0,1].includes(tanker.load)||!['north','home'].includes(tanker.leg)))bad()
 if(!utility.trip&&!['north','home'].includes(utility.leg))bad()
 if(!['north','home'].includes(hauler.leg)||!['pit','bin'].includes(digger.leg)||
    !!tanker.load!==(tanker.leg==='home')||!!hauler.load!==(hauler.leg==='home')||!!digger.load!==(digger.leg==='bin'))bad()
 if(![m.soil,m.water,m.ballast,m.heat,m.dug,m.tipped].every(n=>Number.isFinite(n)&&n>=0)||
  m.water+(tanker.trip?0:tanker.load*400)+m.ballast!==1200||m.heat>heatCap(m)+1e-5||
  m.soil+Math.round(2000*hauler.load+400*digger.load)!==(o.civil?.offsite||0)||
  m.dug-m.tipped!==(o.civil?.offsite||0))bad()
}
