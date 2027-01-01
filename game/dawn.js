import {owns} from './vehicle-access.js'
import {movers} from './solids.js'
// Make room for landed equipment. The camp and its
// cables stay where the player built them. Park the incoming fleet around
// that layout, then keep those berths in the same save as the vehicles.
import {hulls} from './camp-kit.js'
import {argoPad} from './arrival-camp.js'
import {links,pathOf} from './flow.js'
import {catalogue} from './layout.js'
import {motorState,districtObstacles} from './motor-line.js'
import {motorSpecs} from './motor-drive.js'
import {dock,workerTools} from './robots.js'
import {elevation} from './relief.js'
import {landingProbe} from './landing-physics.js'

function crossings(o){
 const spans=[]
 for(const e of links(o)){
  const path=pathOf(o,e)
  for(let j=1;j<path.length;j++){
   const [x,z]=path[j-1],dx=path[j][0]-x,dz=path[j][1]-z
   spans.push({x,z,dx,dz,d:dx*dx+dz*dz||1})
  }
 }
 return spans
}
function clashes(spans,x,z,r){
 return spans.some(s=>{
  const dx=x-s.x,dz=z-s.z,t=Math.min(1,Math.max(0,(dx*s.dx+dz*s.dz)/s.d))
  return Math.hypot(dx-t*s.dx,dz-t*s.dz)<r+.45
 })
}

function parkingSurvey(o,height){
 const c=o.camp
 const h=height||((x,z)=>elevation(o.moon.site,x,z))
 const occupied=[...hulls(c),...districtObstacles(o),[argoPad.x,argoPad.z,argoPad.r]]
 for(const bay of c.cargo)occupied.push([bay.x,bay.z+6,3.5])
 for(const b of [...o.layout.items,...o.buildings]){
  const a=catalogue[b.kind]
  occupied.push([b.x,b.z,Math.hypot(a.w,a.d)/2])
 }
 if(c.feet)occupied.push([c.feet.x,c.feet.z,1.3])
 for(const b of o.bots)occupied.push([b.x,b.z,1])
 const spans=crossings(o)
 // Keep a clear manoeuvring margin and avoid spans even when their deck
 // might be high enough. A dense tangle of lines can relax the latter.
 function park(a,b,r,limit=o.moon.limit){
  let alternate
  for(let ring=0;ring<=64;ring++){
   for(let i=-ring;i<=ring;i++)for(let j=-ring;j<=ring;j++){
    if(Math.max(Math.abs(i),Math.abs(j))!==ring)continue
    const x=a+i,z=b+j
    if(Math.max(Math.abs(x),Math.abs(z))+r>limit)continue
    if(occupied.some(([u,v,size])=>Math.hypot(u-x,v-z)<size+r+.9))continue
    const site=landingProbe(o.moon.site,x,z,h,[],r)
    const penalty=Number(!!site.hazard)*100+Number(clashes(spans,x,z,r))*20+site.slope
    if(!alternate||alternate.penalty>penalty)alternate={x,z,penalty}
   }
   if(alternate?.penalty<9)break
  }
  if(!alternate)return null
  const {x,z}=alternate
  occupied.push([x,z,r])
  return [x,z]
 }
 return {occupied,park}
}
export function parkArrival(o,r){
 const {occupied,park}=parkingSurvey(o)
 occupied.push(...movers(o,true))
 const g=o.growth.parkedRover
 if(g)occupied.push([g.x,g.z,4.35])
 const rack=o.camp.rack
 if(rack)occupied.push([rack[0]+1.4,rack[1]+.5,3.55])
 const b=o.layout.items.find(b=>b.kind==='port')||o.camp.cargo[0]
 return park(b.x,b.z+13,r)
}
function siteRack(o,park){
 const c=o.camp
 // The ORBIT pathfinder uses metre-grid entrances inside its 129 m
 // operational square. Reserve both slots and the front ramps together.
 const bay=park(dock[0]+1.4,dock[1]+.5,3.55,60)
 if(!bay)return false
 const [x,z]=bay
 c.rack=[Math.round(x-1.4),z-.5]
 for(const b of o.bots){
  if(b.escort)b.rethink=0
  else if(b.mode==='dock')[b.x,b.z]=workerTools.berth(b.id,o)
 }
 return true
}
// The player can assemble a worker before a view has rendered even once.
// Reserve the berths in the simulation, including older headless saves.
// Never move an existing rack, an active worker or a purchased truck.
export function prepareBerths(o){
 if(!o.growth||o.camp.rack||!o.life.morning)return
 const {occupied,park}=parkingSurvey(o)
 occupied.push(...movers(o,true))
 siteRack(o,park)
}
export function prepareDawn(o,rover,height){
 const c=o?.camp
 if(!c||!o.life.morning||c.rack)return false
 const {occupied,park}=parkingSurvey(o,height)
 if(!siteRack(o,park))return false
 const fleet=Object.values(motorState(o).units).filter(v=>owns(o,v.kind))
 for(const v of fleet)if(v.mode!=='idle')occupied.push([v.x,v.z,motorSpecs[v.kind].r])
 if(rover&&owns(o,'cruiser'))[rover.x,rover.z]=park(rover.x,rover.z,4.35)
 for(const v of fleet)if(v.mode==='idle'){
  const pos=park(v.x,v.z,motorSpecs[v.kind].r)
  v.x=pos[0];v.z=pos[1];v.berth=pos
 }
 return true
}
