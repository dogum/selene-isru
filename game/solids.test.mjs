import assert from 'node:assert/strict'
import {freshVisit} from './ridge-snapshot.js'
import {posts,host} from './outposts.js'
import {elevation} from './relief.js'
import {boots} from './boots.js'
import {shoulder} from './shoulder.js'
import {annexBodies} from './annex.js'
import {yieldTraffic} from './fleet.js'
import {districtObstacles,pathFor} from './motor-line.js'
import {box,hits} from './shapes.js'
import {yardBodies,solidBodies,obstructed,machineShape,vehicleShape,operator,canMove,walkRoute} from './solids.js'

const wing=machineShape({kind:'solar',x:4,z:3,yaw:Math.PI/2})
assert(hits(wing,5.4,7.69),'Far corner of a rotated array')
assert(!hits(wing,5.7,3),'Outside the rotated wing, inside the old bounding circle')
const belt=box(0,0,8,1.04,0,.55,.87,'belt')
const pipe=box(0,0,8,.5,0,.097,.377,'pipe')
const bridge=box(0,0,8,1.04,0,3.55,3.87,'belt')
const post=box(0,0,.22,.22,0,0,3.55,'support')
function cross(line,hop=false){
 const eye={x:0,z:-3},world={height:()=>0,obstacles:()=>line}
 const feet=boots(world,eye,obstructed,()=>null,{event(){}})
 for(let i=0;i<160;i++){
  if(hop&&i===10)feet.jump()
  feet.step(1/60,0,1/60,false,0,0,false)
 }
 return eye.z
}
assert(cross([pipe])>2)
assert(cross([bridge])>2)
assert(cross([bridge,post])<0)
assert(cross([belt])<0)
assert(cross([belt],true)>2)
const arm=shoulder({camera:{},height:()=>0},null,obstructed)
assert.equal(arm.boomRoom({x:0,y:1.65,z:-3},0,0,1,6,[belt]),6)
assert(arm.boomRoom({x:0,y:.69,z:-3},0,0,1,6,[belt])<2.4)

assert(arm.boomRoom({x:0,y:1.34,z:-3},0,0,1,6,[belt])<2.4,'Keep the lens out of loaded cargo')
assert(arm.boomRoom({x:0,y:3.26,z:-3},0,0,1,6,[bridge])<2.4,'Keep the lens below return rollers')
assert(arm.boomRoom({x:.39,y:2,z:-3},0,0,1,6,[post])<3,'Keep the near plane off a pier')
const wall=box(0,0,4,.1,Math.PI/4,0,5,'wall')
assert(arm.boomRoom({x:0,y:2,z:-3},0,0,1,6,[wall])<2.6,'Even a thin diagonal wall must stow the arm')

// A turning truck must not pin the operator against its own hull.
{
 const truck=vehicleShape({x:0,z:0,yaw:0,kind:'utility'})
 const eye={x:0,z:1.39},world={height:()=>0,obstacles:()=>[truck]}
 const suit=boots(world,eye,obstructed,()=>null,{event(){}})
 suit.step(.1,0,-.1,false,0,0,false)
 assert.equal(eye.z,1.39)
 for(let i=0;i<12;i++)suit.step(.1,0,.1,false,0,0,false)
 assert(eye.z>3.7)
}
const data=freshVisit(),o=data.sim.o
const height=Object.assign((x,z)=>elevation(o.moon.site,x,z),{moon:o.moon})
const home={x:data.pos[0],z:data.pos[1]}
operator(o,null,data.rover)
const bodies=[...solidBodies(o),...districtObstacles(o),...annexBodies(o),vehicleShape(data.rover)]
const cabin=()=>bodies.find(q=>q[3]?.annex)?.[3]
for(const b of bodies.filter(b=>b[4]?.actor)){
 assert(obstructed(b[0],b[1],0,false,bodies),'Missing collision with '+b[3])
}
operator(o,home,data.rover)
assert(!canMove(o,{x:home.x+1,z:home.z},home.x,home.z),'A worker must yield to the visitor')
operator(o,null,data.rover)

// Walk the physical survey with the same acceleration, substeps, body
// widths, jump rules and blockage checks as the live suit. All moving
// traffic stays frozen at arrival, so the route must avoid the whole fleet.
for(const p of posts){
 if(p.key==='cut')continue
 const target=host(o,p.key),eye={...home}
 const plan=walkRoute(o,eye,target,.33,true)
 assert(plan?.length,p.title+' has no clear approach')
 const control=boots({height,obstacles:()=>bodies},eye,obstructed,cabin,{event(){}})
 for(const [x,z] of plan){
  assert(control.send(x,z),p.title+' unreachable waypoint '+x+','+z)
  for(let i=0;control.destination&&i<2000;i++){
   control.step(1/15,0,0,false,0,0,false)
   assert(!obstructed(eye.x,eye.z,control.hip,false,bodies),p.title+' penetrated a solid')
  }
  assert(Math.hypot(x-eye.x,z-eye.z)<.01,p.title+' route interrupted')
 }
 assert(hits(machineShape(target),eye.x,eye.z,3.5),p.title+' reached the wrong building')
}
// A tanker leaving for the mine, a utility returning and an ice
// crawler can pass. Check the complete straight and both side margins.
const {hauler,tanker,utility}=o.motors.units
for(const [v,leg,side] of [[tanker,'district',6.3],[utility,'home',-6.3]]){
 const trip={site:'field0',...o.region.districts[0].bay}
 const route=pathFor(o,{...v,leg,trip,mode:'auto'})
 assert(route.some(p=>p.x===915&&p.z===side))
 for(let x=53;x<=915;x++){
  assert(!yardBodies(o).some(b=>hits(b,x,side,3.85,.4,3.33)),'Ice lane obstructed at '+x)
 }
}
// The northbound hauler yields at the junction and resumes once clear.
o.freight=o.second.freight=0
Object.assign(hauler,{mode:'auto',leg:'north',x:91,z:15,service:0,recharge:false,delay:0})
Object.assign(tanker,{trip:{},leg:'home',x:94,z:-6.3,recharge:false})
assert(yieldTraffic(o,hauler))
assert(!yieldTraffic(o,tanker))
tanker.x=70
assert(!yieldTraffic(o,hauler))
// The single approach to Frost Hollow admits one rig. The other two
// wait on different shoulders even while the leading rig is loading.
const ut=o.motors.units.utility
Object.assign(tanker,{trip:{site:'field0'},x:879,z:6.3,stop:8,leg:'district'})
Object.assign(ut,{trip:{site:'field0'},x:951,z:-18,leg:'home'})
o.leg='out'
assert(yieldTraffic(o,tanker))
assert(yieldTraffic(o,o,{x:885,z:0}))
assert(!yieldTraffic(o,ut))
ut.x=902
assert(!yieldTraffic(o,tanker))
o.route=0;o.freight=.99;o.leg='back'
assert(yieldTraffic(o,tanker))
assert(!yieldTraffic(o,o,{x:913,z:0}))
console.log('Solid ground · reached all ten central outposts on foot, checked shoulders, moving bodies, steps, vaults and bridge piers.')
