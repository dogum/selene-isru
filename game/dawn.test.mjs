import assert from 'node:assert/strict'
import {Scene} from 'three'
import {firstLanding,campOrder,campStep} from './camp.js'
import {hulls} from './camp-kit.js'
import {prepareDawn} from './dawn.js'
import {allBuildings,catalogue,placeBuilding} from './layout.js'
import {elevation} from './relief.js'
import {motorState,destination,motorOrder} from './motor-line.js'
import {motorSpecs} from './motor-drive.js'
import {rackPosition,workerTools,dispatchPorter} from './robots.js'
import {droidRig} from './droids.js'
import {validate,snapshot} from './saves.js'

const legacy={crew:2}
assert.deepEqual(workerTools.berth(0,legacy),[7.4,18.65])
assert.equal(prepareDawn(legacy),false)
for(const site of ['connecting-ridge','apollo-17']){
 const {sim:s,rover}=firstLanding(site,true)
 const o=s.o,c=o.camp,h=(x,z)=>elevation(site,x,z)
 const cam={mode:'suit',rover,getPosition:()=>[c.feet.x,c.feet.z]}
 motorState(o)
 c.feet={x:-14,z:-11}
 campOrder(o,'open.0');campOrder(o,'take.0-3')
 // Put actual landed cases across the Cruiser, both robot bays and
 // every nearby parking spot before any vehicle is available to see.
 for(const [i,j,x,z] of [[0,1,-18,18],[0,0,-18,3],[1,0,15,-5],[1,1,8,18.5],[1,2,23,31],[0,2,33,31],[1,3,43,31]]){
  c.feet={x:c.cargo[i].x,z:c.cargo[i].z+8}
  campOrder(o,'open.'+i);campOrder(o,'take.'+i+'-'+j)
  const kind=c.cargo[i].packs[j].kind
  c.feet={x:x+8,z}
  assert.equal(placeBuilding(s,{kind,x,z},cam,h),'')
 }
 c.feet={x:0,z:30}
 const scene=new Scene(),render=droidRig(scene,h)
 const rackA=()=>scene.getObjectByName('ORBIT · dual charging rack A')
 render(o)
 assert(!rackA())
 assert(!prepareDawn(o,rover,h))
 const before=validate(snapshot(s,cam,-1)),camp=JSON.stringify(allBuildings(o))
 o.life.morning=true
 assert(prepareDawn(o,rover,h))
 assert(!prepareDawn(o,rover,h))
 assert.equal(JSON.stringify(allBuildings(o)),camp)
 assert.notDeepEqual(c.rack,[8,18.5])
 const visible=sim=>[sim.camp.rack,...Object.values(sim.motors.units).map(v=>v.berth)]
 const saved=before.sim.o
 saved.life.morning=true
 prepareDawn(saved,before.rover,h)
 assert.deepEqual(visible(o),visible(saved))
 assert.deepEqual([before.rover.x,before.rover.z],[rover.x,rover.z])
 const floors=[...hulls(c).filter(([, ,r])=>r>4),[34,13,6],[c.feet.x,c.feet.z,1.3]]
 for(const b of allBuildings(o)){
  const {w,d}=catalogue[b.kind]
  floors.push([b.x,b.z,Math.hypot(w,d)/2])
 }
 const clear=(x,z,r)=>{
  for(const [u,v,s] of floors)assert(Math.hypot(x-u,z-v)>r+s)
  floors.push([x,z,r])
 }
 clear(c.rack[0]+1.4,c.rack[1]+.5,3.55)
 clear(rover.x,rover.z,4.35)
 for(const v of Object.values(o.motors.units)){
  clear(v.x,v.z,motorSpecs[v.kind].r)
  assert.deepEqual(v.berth,[v.x,v.z])
  assert.equal(destination({...v,mode:'park'}).x,v.x)
 }
 const after=validate(snapshot(s,cam,-1)).sim.o
 assert.deepEqual(visible(o),visible(after))
 after.parts++
 const truck=after.motors.units.tanker
 truck.x+=25
 assert(motorOrder(after,'tanker','tow'))
 assert.deepEqual([truck.x,truck.z],truck.berth)
 for(let n=0;n<1200;n++)campStep(o,.05)
 const [x,z]=workerTools.berth(0,o),bot=o.bots[0]
 assert(!bot.escort&&Math.hypot(bot.x-x,bot.z-z)<.08)
 render(o)
 assert(rackA().visible)
 const [u,v]=rackPosition(o)
 assert.equal(rackA().position.x,u);assert.equal(rackA().position.z,v)
 const porter=dispatchPorter(o,[u,v+4,'source'],[u+1,v+6,'receiver'],'ice')
 assert.equal(porter,bot)
 assert.deepEqual(bot.back.at(-1),[x,z])
 render(legacy)
 assert.equal(rackA().position.x,8)
 assert.equal(rackA().position.z,18.5)
 render(null)
}
console.log('First morning • blocked stalls, dawn save and resume, rover, truck recovery, ORBIT rack, porter return and legacy positions')
