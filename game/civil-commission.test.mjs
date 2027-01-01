// Full commissioning. Each alignment starts from the unchanged Open colony
// save, seals one real pallet during construction and uses the same cargo
// exchange as a player. No inventory, power, terrain or completion cheats.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {openColony} from './sandbox.js'
import {STEP} from './sim.js'
import {camp,plans,operate} from './occupation.js'
import {north,loadContract,exchange} from './depot.js'
import {depotObstacles} from './depot-rig.js'
import {dock} from './robots.js'
import {exclusion} from './quarry.js'
import {ridge} from './ridge.js'
import {validate,snapshot} from './saves.js'
import {chassis,expeditionDrive} from './rover.js'
import {roadTrial} from './roadtest.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {bank,alignments,routes,design,schedule,checkCivil,capacity,walk} from './civil.js'

const data=readFileSync('dist/ground.bin')
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const base=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),axis)
const height=terrainWorks(base)

function obstacles(o){
 return [dock,...depotObstacles,...exclusion,[30,-23,5.5],[-9,18,3.9],
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
  ...o.sites.map(f=>[f.x,f.z,1]),...ridge.map(t=>[t.x,t.z,t.r])]
}
function restore(sim,rover){
 const raw=snapshot(sim,{mode:'drive',rover,getPosition:()=>[rover.x,rover.z]},-1)
 const save=validate(raw)
 assert.deepEqual(save.sim.o.civil,sim.o.civil)
 return save.sim
}
// Measure the real six-wheel suspension, including the projected tire contact
// patches. The same pose code runs on an empty carrier in this CPU test.
function manual(route){
 const car=new T.Group(),scene=new T.Scene()
 scene.add(car)
 const drive=expeditionDrive({crew:{car},camera:new T.PerspectiveCamera(42,1.75,.07,1000),height,renderer:{shadowMap:{}}})
 const patches=scene.children[1].children.find(m=>m.isInstancedMesh&&m.count===6)
 const matrix=new T.Matrix4(),point=new T.Vector3()
 const [a,b]=route.slice(-2)
 const yaw=Math.atan2(b.z-a.z,a.x-b.x)
 drive.reset({x:(b.x+a.x)/2,z:(b.z+a.z)/2,yaw})
 assert.equal(car.children.length,6)
 let displacement=0,offset=0
 for(let tick=0;tick<90;tick++){
  drive.run(1/30,1,0,false)
  for(let k=0;k<6;k++){
   patches.getMatrixAt(k,matrix)
   point.setFromMatrixPosition(matrix)
   const {x,z}=point
   assert(Math.abs(point.y-.013-height(x,z))<2e-5)
   assert(height.road(x,z)>.7)
   displacement=Math.max(displacement,Math.abs(height(x,z)-base(x,z)))
   car.children[k].getWorldPosition(point)
   offset=Math.max(offset,Math.abs(point.y-height(x,z)-.75))
  }
 }
 assert(displacement>.02,'wheel contacts must encounter engineered ground')
 assert(offset<.09,'suspension error '+offset)
 assert(drive.s.km>.003)
}
function driveContract(sim,extra){
 const o=sim.o,c=o.civil
 height.route=()=>c.route
 height.payload=()=>o.depot?.road?.leg==='back'?40:0
 const car=chassis(height),r=car.s
 assert(loadContract(o,r,'feed'))
 for(const goal of [north,camp]){
  r.autopilot={...goal,stand:goal===north?2:0}
  let onRoad=0
  for(let i=0;i<90*120&&r.autopilot;i++){
   car.step(1/90,0,0,false,extra)
   if(i%3!==2)operate(sim)
   if(height.road(r.x,r.z)>.9)onRoad++
  }
  assert(walk(r,goal)<8&&onRoad>5*90)
  assert(exchange(o,r))
  if(goal===north){
   assert.equal(height.payload(),40)
   manual(c.route)
  }
 }
 assert.equal(o.metal,2)
 assert.equal(o.depot.hauls,1)
 assert.equal(o.exported,1)
 assert.equal(o.blackouts,0)
}
for(const [via,[name]] of alignments.entries()){
 let sim=openColony(),o=sim.o,c=bank(o)
 height.bindCivil(c)
 assert.equal(height.road(124,-118),0)
 const plan=design(o,base,{type:'road',via})
 assert(!plan.error,plan.error)
 const kits=o.parts
 assert(schedule(o,plan))
 assert.equal(o.parts,kits-2)
 o.order=o.sealOnce=true
 let resumes=0
 for(let n=0;n<600/STEP&&c.jobs.length;n++){
  operate(sim)
  // Save once during pack charging, then again on the compaction pass.
  if(resumes===0&&c.charging&&c.power>0||resumes===1&&c.fill>0&&c.jobs.length){
   checkCivil(c)
   assert(c.cut>0&&c.stock>0&&!c.route)
   height.bindCivil(c)
   const {x,z}=c.pose,y=height(x,z)
   sim=restore(sim,chassis(height).s)
   o=sim.o;c=o.civil;resumes++
   height.bindCivil(c)
   assert(Math.abs(height(x,z)-y)<1e-6)
  }
 }
 assert.equal(resumes,2)
 assert.equal(c.done,1)
 assert.deepEqual(c.route,routes(via))
 assert.equal(c.cut,plan.job.cut)
 assert.equal(c.fill,plan.job.fill)
 assert(c.stock>=0&&c.stock===c.cut-c.fill)
 assert(c.kWh>0&&Math.abs(capacity+.92*c.kWh-c.used-c.charge)<1e-7)
 assert.equal(o.crates,1)
 checkCivil(c)
 height.bindCivil(c)
 const extra=obstacles(o),timing=roadTrial(base,height,c.route,extra)
 assert(timing&&timing.after<timing.before,name+' '+JSON.stringify(timing))
 const built=Math.ceil(o.t)
 driveContract(sim,extra)
 console.log(name+' · '+built+' s construction, '+(c.cut/1000).toFixed(1)+' m³ cut, '+timing.before+' → '+timing.after+' s loaded. Two restores, six-wheel contact and both handoffs passed.')
}
