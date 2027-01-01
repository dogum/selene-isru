import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {chassis,expeditionDrive} from './rover.js'
import {terrainHeight} from './landscape.js'
import {begin,camp,distance} from './occupation.js'
import {expedition} from './assets.js'
const init={won:true,target:.96,oxygen:.96}
begin(init)
const grid=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const height=terrainHeight(new Int16Array(grid.buffer,grid.byteOffset,grid.byteLength/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return 54*a+510*a**7}))
const base=[[30,-23,6],[-23,-1,5],[-6,-22,2],[18,8,2.2],[18,13,2],[3,-24,2]]
let routes=0
for(const extra of [[],base]){
 for(const field of init.o.sites){
  let car=chassis(height)
  for(const goal of [field,camp]){
   car.s.autopilot=goal
   for(let i=0;i<90*80&&car.s.autopilot;i++){
    car.step(1/90,0,0,false,extra)
    if(i===855){
     const prev=JSON.parse(JSON.stringify(car.s))
     car=chassis(height);car.restore(prev)
     for(const k of ['x','z','speed','yaw','km'])assert.equal(car.s[k],prev[k])
     assert.equal(distance(car.s.autopilot,goal),0)
    }
   }
   assert(distance(car.s,goal)<=6,'Missed '+goal.name)
   assert.equal(car.s.autopilot,null)
   assert.equal(car.s.speed,0);routes++
  }
 }
}
let tour=chassis(height)
for(const goal of [...init.o.sites,camp,...init.o.sites.slice().reverse(),camp]){
 tour.s.autopilot=goal
 for(let i=0;i<90*80&&tour.s.autopilot;i++)tour.step(1/90,0,0,false,base)
 assert(distance(tour.s,goal)<=6,'Interrupted tour at '+goal.name)
 routes++
}
// Revisit every beacon with a rig on each side, including directly in
// the line of approach. Distinct routes must still deliver cargo home.
for(const field of init.o.sites)for(let i=0;i<8;i++){
 const well=[field.x+6*Math.sin(i*Math.PI/4),field.z+6*Math.cos(i*Math.PI/4),3.65]
 const extra=[...base,well]
 const car=chassis(height)
 for(const goal of [field,camp]){
  car.s.autopilot=goal
  for(let j=0;j<90*80&&car.s.autopilot;j++)car.step(1/90,0,0,false,extra)
  assert(distance(car.s,goal)<=6,'Rig blocked '+goal.name+' on bearing '+i*45)
  routes++
 }
}
const taxi=chassis(()=>0)
taxi.s.autopilot=camp
taxi.step(1/90,0,1,false)
assert.equal(taxi.s.autopilot,null)
for(let i=0;i<350;i++)taxi.step(1/90,1,0,false)
assert(taxi.s.speed>2&&taxi.s.km>0)
for(let i=0;i<250;i++)taxi.step(1/90,0,0,true)
assert.equal(taxi.s.speed,0)
taxi.restore({x:45,z:45,yaw:0})
for(let i=0;i<2000;i++)taxi.step(1/90,1,0,false,[[56,45,3]])
assert(taxi.s.x>48&&taxi.s.x<50)
taxi.restore({x:211,z:45,yaw:0})
for(let i=0;i<1000;i++)taxi.step(1/90,1,0,false)
assert(taxi.s.x>214&&taxi.s.x<=215)
const originalFetch=globalThis.fetch
globalThis.fetch=async n=>new Response(readFileSync(new URL('./dist/'+n,import.meta.url)))
const crew=await expedition()
globalThis.fetch=originalFetch
let total=0
crew.car.traverse(m=>{if(m.isMesh)total+=m.geometry.index.count})
const scene=new THREE.Scene()
scene.add(crew.car)
const w={crew,camera:new THREE.PerspectiveCamera(42,1.78,.07,1300),height,renderer:{shadowMap:{}},obstacles:()=>base}
const drive=expeditionDrive(w)
let wheels=0
crew.car.traverse(m=>{
 if(m.isGroup&&m!==crew.car)wheels++
 if(!m.isMesh)return
 const index=m.geometry.index
 assert(index.array.every(v=>v<m.geometry.attributes.position.count))
 total-=index.count
})
assert.equal(wheels,6)
assert.equal(total,0)
drive.s.autopilot=init.o.sites[0]
for(let i=0;i<1000&&drive.s.autopilot;i++){
 if(i===55)drive.change()
 if(i===200)drive.change()
 drive.run(.05,0,0,false)
 assert(w.camera.position.toArray().every(Number.isFinite))
}
assert(distance(drive.s,init.o.sites[0])<6)
console.log(routes+' traverses passed, including 12 save/resume trips, obstacle collision, braking, manual override, six wheel assemblies and chase/bonnet camera updates.')
// Exercise keyboard transfer between driving, EVA and an overhead placement
// view without requiring a WebGL context.
const {controls}=await import('./view.js')
const events={},elements={stage:{},pad:{firstElementChild:{style:{}}}}
globalThis.document={body:{dataset:{}}}
globalThis.window={addEventListener:(key,fn)=>events[key]=fn}
globalThis.innerWidth=1920;globalThis.innerHeight=1080
globalThis.matchMedia=()=>({matches:false})
const dummy=new THREE.Group()
scene.add(dummy)
const cam=controls({...w,crew:{car:dummy},objects:Array.from({length:7},()=>({root:{visible:true}}))},id=>elements[id],{event(){}})
cam.drive()
events.keydown({key:'w'})
for(let i=0;i<150;i++)cam.update(.02)
assert(cam.rover.speed>2)
events.keydown({key:'v'})
assert.equal(cam.mode,'overview')
const boots=cam.getPosition()
events.keydown({key:'v'})
assert.equal(cam.mode,'suit')
assert.deepEqual(cam.getPosition(),boots)
assert.equal(cam.rover.speed,0)
const [x,z]=cam.getPosition()
assert(distance({x,z},cam.rover)>3)
cam.drive()
cam.locked=true
events.keydown({key:'w'})
for(let i=0;i<10;i++)cam.update(.02)
assert.equal(cam.rover.speed,0)
cam.locked=false
cam.survey(-100,51)
assert.deepEqual(cam.framing,[-100,51])
assert.equal(cam.mode,'overview')
assert.deepEqual(cam.getPosition(),boots)
console.log('Vehicle, EVA, lock and survey camera hand-offs passed.')
