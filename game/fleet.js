import {owns} from './vehicle-access.js'
import {movers,sweepGrid} from './solids.js'
import {hits} from './shapes.js'
import {pumpBore} from './geology.js'
import {transfer as deliver} from './flow.js'
import {helm,wheel,clamp,retrace} from './helm.js'
import {obstructions,transfer,vertex} from './civil.js'
import {machineDisks,blockedBy,surveyRoute} from './motor-drive.js'
import {powerObstacles} from './authority.js'
// A program is copied at departure. Editing it cannot move a loaded vehicle.
import {running} from './circuits.js'
import {yieldRate} from './ridge.js'
export const limit=16.2
export const capacityKg=o=>o.flow?Math.max(limit,o.raw||0):limit*(o.line?.store?2:1)+(o.layout?.extraStorage||0)
export const room=o=>Math.max(0,capacityKg(o)-o.raw-[o,o.second].reduce((sum,v)=>sum+(v?.freight?v.pending||2.7:0),0))
export function depot(n){return n?{x:3,z:28}:{x:3,z:22}}
export function fleet(o){
 if(o.loads==null)o.loads=Math.max(0,o.trips-(o.second?.loads||0))
 if(!o.second)o.second={route:-1,freight:0,pending:0,leg:'out',n:1,loads:0}
 return [o,o.second]
}
// The second rig can outlive a shift. Show it as parked until this
// colony dispatches it, without creating a second crawler in the sim.
export function vehicle(o,n){return n?{...o.second,route:o.second?.route??-1,sites:o.sites,t:o.t}:o}
export function program(o,i,x,z){
 if(!o.sites[i]?.well||!Number.isFinite(x+z)||(o.moon?Math.max(Math.abs(x),Math.abs(z))>o.moon.limit:Math.abs(x)>175||z< -135||z>155)||x*Math.sign(o.sites[i].x)<46)return false
 const f=o.sites[i],end={x:f.x,z:f.z+6},a={x:f.x<0?-35:43,z:27}
 for(const b of [a,end]){
  if(Math.hypot(b.x-x,b.z-z)<10)return false
  for(const [bx,bz,r] of o.moon?machineDisks(o):[[-55,-13,14],[0,-48,20],[56,-30,11],[58,-10,10],[-31,-54,10],[32,-54,10],...powerObstacles(o),...o.buildings.filter(b=>b.site!==i).map(b=>[b.x,b.z,b.kind==='well'?4:7])]){
   const dx=x-b.x,dz=z-b.z,u=Math.min(1,Math.max(0,((bx-b.x)*dx+(bz-b.z)*dz)/(dx*dx+dz*dz)))
   if(Math.hypot(bx-b.x-u*dx,bz-b.z-u*dz)<r)return false
  }
 }
 f.via={x,z};return true
}
export function legs(v){
 if(v.route<0)return []
 if(v.lane?.route===v.route)return v.lane.path
 const f=v.sites[v.route]
 return [depot(v.n),{x:f.x<0?-35:43,z:27},...(v.via?[v.via]:[]),{x:f.x,z:f.z+6}]
}
export function transit(v){
 if(v.route<0)return null
 const path=legs(v),ds=path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.z-path[i].z))
 const length=ds.reduce((a,b)=>a+b,0)
 let d=v.freight*length,i=0
 while(i<ds.length-1&&d>ds[i])d-=ds[i++]
 if(v.detour)return {x:v.detour.x,z:v.detour.z,yaw:v.detour.yaw+Math.PI/2,length}
 const a=path[i],b=path[i+1],u=d/ds[i]
 return {x:a.x+u*(b.x-a.x),z:a.z+u*(b.z-a.z),yaw:Math.atan2(b.x-a.x,b.z-a.z)+(v.leg==='back'?Math.PI:0),length}
}
export function direct(o,n,i){
 if(!owns(o,n?'crawler2':'crawler'))return false
 if(!(o.manual||o.free)||!o.sites[i]?.well||!running(o,'relay'))return false
 const v=fleet(o)[n]
 if(!v)return false
 if(!v.freight&&v.leg==='out'){v.route=i;v.via=o.sites[i].via||null;v.next=null}
 else v.next=i===v.route?null:i
 v.hold=false
 return true
}
// Plan once, again after construction, and at a handoff. Keep already
// travelled vertices when a new building cuts the route in mid-run.
// Transit, the rig and the saved cargo all read this one physical path.
function survey(o,v,n){
 const f=o.sites[v.route],back=v.leg==='back',start=!v.freight&&!back
 const key=[o.layout.rev,o.flow?.rev,o.buildings.length,v.route,v.via?.x,v.via?.z,...(o.moon?[JSON.stringify(o.civil?.route)]:[])].join('/')
 if(v.roadBlock?.key===key)return v.roadBlock.message
 if(v.lane?.key===key&&(!v.lane.partial||!start&&v.lane.partial===v.leg))return ''
 const obstacles=machineDisks(o),current=vehicle(o,n),old=legs(current)
 const dock=depot(n),bend={x:f.x<0?-35:43,z:27}
 const well=o.buildings.find(b=>b.kind==='well'&&b.site===v.route)
 const end=well?crawlerDock(o,{...current,lane:null}):{x:f.x,z:f.z+6}
 const road=o.moon&&o.civil?.route
 const useRoad=road?.length&&!v.via&&Math.hypot(f.x-road.at(-1).x,f.z-road.at(-1).z)<45
 const pins=useRoad?o.visit?.avenues?[{x:16,z:22},{x:16,z:3},...road]:road:[bend,...(v.via?[v.via]:[])]
 const p=transit(current),path=[{x:p.x,z:p.z}]
 // Find the front of the untravelled section using the saved arclength.
 const retained=[]
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
 let done=0
 if(start&&!surveyRoute(dock,dock,obstacles)){
  const message=blockedBy(dock,dock,2.35,obstacles)
  v.roadBlock={key,message}
  return message
 }
 if(!start){
  const points=back?[...old].reverse():old
  const span=(back?1-v.freight:v.freight)*p.length
  for(let i=1;i<points.length&&done<span-1e-6;i++){
   retained.push(points[i-1]);done+=distance(points[i-1],points[i])
  }
  done=span
 }
 const goal=back?dock:end
 // A new building can force a resurvey mid-trip. Rejoin the remaining
 // road pins instead of cutting across the motor pool on the way home.
 const onward=back?pins.slice().reverse():pins
 const remaining=o.visit?.avenues&&useRoad?onward.filter(b=>back?b.x<p.x:b.x>p.x):[]
 const stops=[...(start?pins:remaining),goal]
 for(const pin of stops){
  const at=path.at(-1)
  if(distance(at,pin)<1e-6)continue
  const run=surveyRoute(at,pin,obstacles,pin!==goal)
  if(!run){
   const message=blockedBy(at,pin,2.35,obstacles)
   v.roadBlock={key,message}
   return message
  }
  path.push(...run)
 }
 const length=path.slice(1).reduce((s,q,i)=>s+distance(path[i],q),0)+done
 if(!length)return ''
 v.freight=Math.max(0,Math.min(1,back?1-done/length:done/length))
 path.unshift(...retained)
 if(back)path.reverse()
 v.lane={key,route:v.route,path,partial:start?null:v.leg}
 delete v.roadBlock
 return ''
}
// The locally made long-wheelbase chassis raises automatic cruise speed
// by half on Crawler 02. Same 2.7 kg bins, loading limits and lane rules.
// A second retrofit never stacks. Manual driving keeps the original helm.
export const crawlerSpeed=(o,second)=>second&&o.factory?.installed?.expedition?3.36:2.24
// The bare-site apron has no hidden habitat store. Use nearby physical
// bins first. Anything left is accessible to the Cruiser at camp.
function unloadIce(o,n,kg){
 if(!o.moon){o.raw+=kg;return}
 const dock=depot(n),trade=o.motors?.units.utility?.dropoff?.id
 // Give the local exchange truck the first pallet at the freight berth.
 const outlet=o.layout.items.find(b=>b.id===trade&&b.kind==='warehouse'&&Math.hypot(b.x-dock.x,b.z-dock.z)<28)
 if(outlet){kg-=deliver(o,outlet.id,'ice',kg);if(kg<=0)return}
 for(const b of o.layout.items){
  if(b.kind!=='warehouse'&&b.kind!=='rack')continue
  if(Math.min(Math.hypot(b.x-dock.x,b.z-dock.z),Math.hypot(b.x,b.z))>=14)continue
  kg-=deliver(o,b.id,'ice',kg)
  if(kg<=0)return
 }
 o.moon.cache=(o.moon.cache||0)+kg
}
// The haul road crosses both service shoulders and the central ice
// track at x=91. Stop before entering the turning envelope. All three
// parallel lanes can move together. The reservation is derived, never
// saved, and expires as soon as the final axle leaves the junction.
const signals=new WeakMap()
// At the far end all three lanes merge for the culvert and the turn
// into the field. Queue on the wide shoulders, with room for the front
// truck to brake. Release on the way home, only after the split. Derive
// priority from position so a reload never strands a lock at the bore.
function waitAtMerge(o,v,position){
 const x=position?.x??v.x
 if(x<810||x>916||x+(v.stop||0)<884)return false
 if(position?v.leg!=='out':v.trip?.site!=='field0'||v.leg!=='district')return false
 const {utility,tanker}=o.motors.units
 const ahead=(w,u,returning)=>w!==v&&(returning?u>903:
  u>x||u===x&&(w.kind||'')<(v.kind||''))
 for(const w of [utility,tanker]){
  if(w.trip?.site==='field0'&&ahead(w,w.x,w.leg!=='district'))return true
 }
 for(let i=0;i<2;i++){
  const w=i?o.second:o
  if(!w?.freight||w===v||w.route!==0)continue
  const p=transit(vehicle(o,i))
  if(p&&ahead(w,p.x,w.leg==='back'))return true
 }
 return false
}
export function yieldTraffic(o,v,position){
 if(!o.visit?.avenues||!o.motors)return false
 if(waitAtMerge(o,v,position))return true
 const h=o.motors.units.hauler
 if(h.mode!=='auto'||h.recharge||h.delay||h.service||Math.abs(h.x-91)>12)return false
 const haul=h.leg==='north'?h.z:-h.z
 if(haul>42||haul< -14){signals.delete(o);return false}
 let east=Infinity
 for(const w of [o.motors.units.utility,o.motors.units.tanker]){
  if(!w.trip||w.recharge||Math.abs(w.z)>10)continue
  const d=w.leg==='district'?91-w.x:w.x-91
  if(d>=-11)east=Math.min(east,d)
 }
 for(let i=0;i<2;i++){
  const w=i?o.second:o
  if(!w?.freight||w.hold)continue
  const p=w===v&&position?position:transit(vehicle(o,i))
  if(!p||Math.abs(p.z)>9)continue
  const d=w.leg==='back'?p.x-91:91-p.x
  if(d>=-11)east=Math.min(east,d)
 }
 if(east>45){signals.set(o,'haul');return false}
 const priority=haul<14?'haul':east<12?'ice':signals.get(o)||(haul<east?'haul':'ice')
 signals.set(o,priority)
 if(v===h)return priority==='ice'&&haul<16+(h.stop||0)
 if(priority==='ice'||!position&&!v.trip)return false
 const d=position?(v.leg==='back'?position.x-91:91-position.x):(v.leg==='district'?91-v.x:v.x-91)
 return d>0&&d<16+(v.stop||0)
}
export function logistics(o,dt,record){
 for(let f of o.sites)if(f.well)pumpBore(o,f,dt*yieldRate(o,f)*(f.bores||1))
 if(o.route<0&&!o.second)return
 const list=fleet(o)
 for(const n of o.turn?[1,0]:[0,1]){
  const v=list[n],other=list[1-n]
  if(!owns(o,n?'crawler2':'crawler')||v.route<0)continue
  const f=o.sites[v.route],start=!v.freight&&v.leg==='out'
  v.wait=''
  if(o.noLink)v.wait='Relay offline'
  else if(v.hold)v.wait='Operator hold'
  else if(start&&f.boreLeft===0&&!f.stock)v.wait='Bore exhausted · change route'
  else if(start&&v.day&&o.shadow)v.wait='Waiting for sunlight'
  else if(start&&other.freight>0&&f.x*o.sites[other.route].x>0)v.wait='Shared lane occupied'
  else if(!o.moon&&start&&o.raw+(other.freight?other.pending||2.7:0)+2.7>capacityKg(o)+1e-7)v.wait=o.flow?'Cold store full · belt ice to a warehouse':'Store full · run press or fuel'
  const k=helm(o,n?'crawler2':'crawler')
  if(v.wait){if(k)k.tap=false;if(v.detour)v.detour.speed=0;continue}
  if(start)v.via=f.via||null
  if(!k&&!v.detour&&o.layout){
   v.wait=survey(o,v,n)
   if(v.wait)continue
  }
  const current=vehicle(o,n),p=transit(current),speed=crawlerSpeed(o,n),du=speed*dt/p.length*(o.moon&&o.civil?.roads.length&&o.civil.cells[vertex(Math.round(p.x),Math.round(p.z))]?.[1]>.4?1.34:1)
  if(o.moon&&!k&&!v.detour){
   if(yieldTraffic(o,v,p))continue
   // Stop at the crossing while a suit, ORBIT or a truck occupies it.
   // The truck can plan around this solid hull. Release without moving
   // the odometer, cargo or turn token while yielding.
   const ahead=dt*speed*1.34,dx=Math.sin(p.yaw)*ahead,dz=Math.cos(p.yaw)*ahead
   if(movers(o,true,false).some(b=>hits(b,p.x+dx,p.z+dz,2.09,.4,2.24)&&
      (b[0]-p.x)*dx+(b[1]-p.z)*dz>0))continue
  }
  if(k){
   const car=v.detour??={x:p.x,z:p.z,yaw:p.yaw-Math.PI/2,travel:0,speed:0,reversed:v.leg==='back'}
   delete car.rejoin;delete v.roadBlock
   if(!k.obstacles||k.count!==o.buildings.length||k.rev!==o.layout?.rev){k.obstacles=obstructions(o);k.count=o.buildings.length;k.rev=o.layout?.rev}
   const road=o.moon?[...sweepGrid(o)(car.x,car.z),...movers(o,true).filter(b=>b[4]?.actor!==v)]:k.obstacles
   wheel(car,k,dt,(v.pending||0)/2.7,road,3.9)
   // A nonzero progress marker keeps the return slot reserved off course.
   const course=legs(current),dock=crawlerDock(o,current)
   if(!start||Math.abs(car.speed)>.001){
    v.freight=Math.max(1e-6,projection(car,course,p.length).u)
   }
   const latch=k.work||k.tap
   k.tap=false
   if(k.blocked)v.wait=blockedBy(car,{x:car.x+Math.cos(car.yaw)*4,z:car.z-Math.sin(car.yaw)*4},3.9,machineDisks(o))
   if(!latch){
    if(v.leg==='out'&&f.boreLeft!==0&&f.stock<(v.full?2.7:1.2)&&Math.hypot(car.x-dock.x,car.z-dock.z)<=5)v.wait='Filling bore buffer'
    continue
   }
   if(Math.hypot(car.x-dock.x,car.z-dock.z)>5){v.wait='Approach the berth';continue}
   if(Math.abs(car.speed)>.38){v.wait='Brake to transfer';continue}
   car.speed=0
  }else if(v.detour){
   // No snapping on release or reload. Rejoin the nearest point by road,
   // preserving both the booked bore and the exact ice mass on board.
   const car=v.detour
   if(!car.rejoin||car.rejoin.rev!==o.layout?.rev){
    const path=legs(current),foot=projection(start?path[0]:car,path,p.length)
    car.rejoin={rev:o.layout?.rev,path:transfer(o,car,foot),yaw:foot.yaw+(v.leg==='back'?Math.PI:0)}
   }
   if(!car.rejoin.path){car.speed=0;v.wait='Drive back to the lane';continue}
   if(retrace(car,car.rejoin,speed*dt,dt))delete v.detour
   continue
  }
  if(v.leg==='out'){
   if(!k){v.freight=Math.min(1,v.freight+du);if(v.freight<1)continue}
   if(f.boreLeft!==0&&f.stock<(v.full?2.7:1.2)){v.wait='Filling bore buffer';continue}
   v.pending=Math.min(2.7,f.stock);f.stock-=v.pending;v.leg='back'
  }else{
   if(k)v.freight=0
   else {v.freight=Math.max(0,v.freight-du);if(v.freight>0)continue}
   if(v.pending>0){
    o.turn=1-n;o.trips++;v.loads=(v.loads||0)+1;unloadIce(o,n,v.pending);o.delivered+=v.pending
    o.received=n
    if(o.trips<=3)record(o,'Freight received','Crawler 0'+(n+1)+' delivered a load from '+f.name+'.')
   }
   v.pending=0;v.leg='out'
   if(v.next!=null){v.route=v.next;v.next=null}
  }
  // The cab switches ends when the payload changes. The chassis does not.
  if(k){v.detour.yaw+=Math.PI;v.detour.reversed=!v.detour.reversed}
 }
}

function projection(p,path,length){
 let travelled=0,best=Infinity,result
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz)
  const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(span*span||1),0,1)
  const x=a.x+t*dx,z=a.z+t*dz,d=Math.hypot(x-p.x,z-p.z)
  if(d<best){
   best=d
   result={x,z,yaw:Math.atan2(-dz,dx),u:clamp((travelled+t*span)/length,0,1)}
  }
  travelled+=span
 }
 return result
}

// Manual docking aims for the actual bore, which the player may place up to
// 16 m from the beacon. Keep the coupling clear of its equipment footprint.
export function crawlerDock(o,v){
 if(v.leg==='back')return depot(v.n)
 const well=o.buildings.find(b=>b.kind==='well'&&b.site===v.route)
 const points=legs(v)
 if(!well)return points.at(-1)
 const a=points.at(-2),dx=a.x-well.x,dz=a.z-well.z,t=5.8/(Math.hypot(dx,dz)||1)
 return {x:well.x+dx*t,z:well.z+dz*t}
}
