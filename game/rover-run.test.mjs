import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {loadCLV,clvDrive} from './clv.js'
import {expeditionDrive} from './rover.js'
import {routes} from './civil.js'
import {snapshot,validate} from './saves.js'
import {depotObstacles} from './depot-rig.js'
import {dock,extension} from './robots.js'
import {exclusion} from './quarry.js'
import {available,abandon,north,loadContract,exchange} from './depot.js'
import {dispatchRover,releaseRover,runRover} from './rover-run.js'

const file=name=>readFileSync(new URL('./dist/'+name,import.meta.url))
const bytes=file('ground.bin'),axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const height=terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis)
const oldFetch=globalThis.fetch
globalThis.fetch=async name=>new Response(file(name))
const clv=await loadCLV()
globalThis.fetch=oldFetch
const dt=.1
for(const light of [true,false]){
 let s=openColony(),o=s.o
 const scene=new T.Scene(),car=new T.Group(),camera=new T.PerspectiveCamera(42,1.6,.07,1300)
 scene.add(car,clv)
 const extra=[dock,extension,...depotObstacles,...exclusion,[30,-23,5.5],[-9,18,3.9],
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:2.6])]
 const w={clv,crew:{car},height,camera,renderer:{shadowMap:{}},obstacles:()=>extra}
 height.route=()=>routes(0)
 height.payload=()=>o.depot?.road?.leg==='back'?40:0
 const unit=light?clvDrive(w):expeditionDrive(w),r=unit.s
 unit.setActive(true)
 if(light)r.vehicle='clv'
 const cam={rover:r,mode:'orbit',roverInput:false,getPosition:()=>[3,22],
  remoteRover:t=>unit.run(t,0,0,false,true)}
 const reserve=o.emergency,records=[],log=(o,title,body)=>records.push([title,body])
 function restore(){
  const save=validate(snapshot(s,cam,5))
  s=save.sim;o=s.o
  unit.reset(save.rover)
  if(light)assert.equal(save.rover.vehicle,'clv')
 }
 function tick(){
  const pos=camera.position.clone(),rot=camera.quaternion.clone()
  if(cam.mode==='drive')unit.run(dt,cam.roverInput?1:0,0,false)
  runRover(o,cam,dt,log)
  if(cam.mode!=='drive'){
   assert(camera.position.equals(pos)&&camera.quaternion.equals(rot),'remote drive stole active camera')
   if(light)assert(!clv.getObjectByName('pilot').visible)
  }
 }
 assert(dispatchRover(o,r))
 o.crates=1
 assert.equal(dispatchRover(o,r),'')
 assert.equal(available(o),0)
 assert.equal(dispatchRover(o,r),'')
 assert.equal(o.depot.stock.feed,2)
 // Block the actual chassis after it leaves the apron. Autonomy releases
 // the driver without discarding the reservation or retrying every frame.
 for(let i=0;i<60;i++)tick()
 extra.push([r.x,r.z,9])
 tick()
 assert(!r.autopilot&&!o.depot.road.robot)
 assert.equal(o.depot.stock.feed,2)
 assert.equal(available(o),0)
 extra.pop()
 assert.equal(dispatchRover(o,r),'')
 for(let i=0;i<80;i++)tick()
 assert(r.km>.001)
 restore()
 o.noLink=true
 const held=r.km
 for(let i=0;i<10;i++)tick()
 assert.equal(r.km,held)
 assert(o.depot.road.robotHold)
 o.noLink=false
 for(let i=0;i<50;i++)tick()
 assert(r.km>held)
 cam.mode='drive';unit.begin()
 cam.roverInput=true;tick();cam.roverInput=false
 assert(!r.autopilot&&!o.depot.road.robot)
 assert.equal(available(o),0)
 assert(!o.exported)
 assert.equal(dispatchRover(o,r),'')
 // The player rides in the same cab for the rest of this first leg.
 for(let i=0;i<2400&&!o.depot.road.robotTime;i++)tick()
 assert.equal(o.depot.road.leg,'out')
 assert(o.depot.road.robotTime>0)
 restore()
 for(let i=0;i<35;i++)tick()
 assert.equal(o.depot.road.leg,'back')
 assert.equal(o.exported,1)
 assert.equal(o.depot.received,1)
 assert.equal(o.metal,0)
 assert(releaseRover(o,r))
 assert(!r.autopilot)
 assert.equal(o.depot.road.leg,'back')
 assert.equal(dispatchRover(o,r,'spares'),'')
 assert.equal(o.depot.stock.spares,3)
 // Leaving resets the old assisted course. The contract survives.
 unit.stop();cam.mode='suit'
 for(let i=0;i<120;i++)tick()
 restore()
 for(let i=0;i<2500&&o.depot.road;i++)tick()
 assert(!o.depot.road)
 assert.equal(o.depot.hauls,1)
 assert.equal(o.metal,2)
 assert.equal(records.length,2)
 assert.equal(o.depot.stock.feed,2)
 assert.equal(available(o),0)
 const km=r.km
 for(let i=0;i<20;i++)tick()
 assert.equal(r.km,km)
 assert.equal(o.metal,2)
 // A normal contract may still be driven manually or its booking released.
 o.crates++
 assert(loadContract(o,r,'stores'))
 for(let i=0;i<20;i++)tick()
 assert.equal(r.km,km)
 assert.equal(dispatchRover(o,r),'')
 assert(releaseRover(o,r))
 assert(abandon(o));assert.equal(o.depot.stock.stores,3);assert.equal(available(o),1)
 // Hand over the existing inbound leg without reserving another export.
 assert(loadContract(o,r,'stores'))
 unit.reset(north)
 assert(exchange(o,r))
 assert.equal(dispatchRover(o,r),'')
 for(let i=0;i<2400&&o.depot.road;i++)tick()
 assert.equal(o.emergency,reserve+2)
 assert.equal(o.exported,2)
 assert.equal(o.depot.hauls,2)
 console.log((light?'CLV-1':'Cruiser')+' • remote haul, driver override, berth restore, cargo handback, legacy exchange and independent camera passed.')
}
