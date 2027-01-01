import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {loadCLV,clvDrive,clvModel} from './clv.js'
import {terrainHeight} from './landscape.js'
import {begin,camp,distance} from './occupation.js'

const files=name=>readFileSync(new URL('./dist/'+name,import.meta.url))
const old=globalThis.fetch
globalThis.fetch=async name=>new Response(files(name))
const clv=await loadCLV()
globalThis.fetch=old

const model=clvModel(clv)
assert(model.visible)
const box=new T.Box3().setFromObject(model,true),size=box.getSize(new T.Vector3())
assert(Math.abs(box.min.y)<.001)
assert(Math.abs(size.x-4.06)<.01&&Math.abs(size.z-2.31)<.01&&Math.abs(size.y-2.6)<.01)
let triangles=0
model.traverse(m=>{
 if(!m.isMesh)return
 const {index,attributes}=m.geometry
 assert(index&&index.count%3===0)
 triangles+=index.count/3
 for(const i of index.array)assert(i<attributes.position.count)
 for(const a of Object.values(attributes)){
  assert.equal(a.count,attributes.position.count)
  assert(a.array.every(Number.isFinite))
 }
})
assert(triangles>400000)
const bytes=files('ground.bin')
const height=terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return 54*a+510*a**7}))
const extra=[[30,-23,6],[-23,-1,5],[-6,-22,2],[18,8,2.2],[18,13,2],[3,-24,2]]
const scene=new T.Scene()
scene.add(clv)
const beams=[-1,1].map(side=>{
 const beam=new T.SpotLight()
 beam.name='CruiserFlood'+side
 beam.intensity=0
 scene.add(beam,beam.target)
 return beam
})
const camera=new T.PerspectiveCamera(42,16/9,.07,1300)
const world={clv,scene,height,camera,renderer:{shadowMap:{}},obstacles:()=>extra}
const drive=clvDrive(world),s=drive.s
const part=name=>clv.getObjectByName(name)
assert(!clv.visible)
drive.setActive(true)
assert(clv.visible&&!part('pilot').visible)
assert(drive.inside(s.x,s.z)&&!drive.inside(s.x+4,s.z))
drive.begin()
assert(part('pilot').visible)
drive.lights()
assert(beams.every(l=>l.intensity>0))
const fov=drive.run(0,0,0,false)
assert(fov>=50&&fov<=90)
for(let i=0;i<75;i++)drive.run(1/30,1,i>40?.45:0,false)
assert(Math.abs(s.speed-10/3.6)<.00001&&s.km>.003)
assert.notEqual(part('fl_wheel').rotation.z,0)
assert(part('fl_steer').rotation.y*part('rl_steer').rotation.y<0)
assert.notEqual(part('fl_wheel').rotation.z,part('fr_wheel').rotation.z)
assert.notEqual(part('fl_arm').rotation.z,0)
for(const side of ['fl','fr','rl','rr']){
 const pivot=part(side+'_arm'),carrier=part(side+'_carrier')
 assert(Math.abs(pivot.position.distanceTo(carrier.position)-Math.hypot(.81,.14))<1e-6)
 assert(carrier.position.equals(part(side+'_steer').position))
}
for(const name of ['Hood','Driver','Chase']){
 drive.change()
 assert.equal(drive.view,name)
 camera.fov=drive.run(1/30,0,0,false)
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
 scene.updateMatrixWorld(true)
 const ray=new T.Raycaster()
 ray.setFromCamera(new T.Vector2(),camera)
 if(name!=='Chase')assert(!ray.intersectObject(clv).some(h=>h.object.visible&&h.distance>.07),'Blocked forward sightline')
 assert.equal(part('helmet').visible,name!=='Driver')
 assert(camera.position.toArray().every(Number.isFinite))
}
const saved=JSON.parse(JSON.stringify(s))
drive.stop()
drive.setActive(false)
assert(!clv.visible&&!part('pilot').visible&&beams.every(l=>l.intensity===0))
drive.reset(saved)
drive.setActive(true)
for(const key of ['x','z','yaw','speed','km','lamps'])assert.equal(s[key],saved[key])
assert(beams.every(l=>l.intensity>0))
const high=part('body').geometry
camera.position.set(99,99,99);drive.coast(0)
assert(part('body').geometry.index.count<high.index.count/3)
const gallery=clvModel(clv)
assert.equal(gallery.getObjectByName('body').geometry,high)
assert(gallery.getObjectByName('helmet').visible&&gallery.getObjectByName('pilot').visible)
assert.equal(gallery.getObjectByName('fl_steer').rotation.y,0)
camera.position.copy(clv.position);drive.coast(0)
assert.equal(part('body').geometry,high)

drive.reset({speed:8.5})
assert.equal(s.speed,10/3.6)
drive.reset({speed:-4})
assert.equal(s.speed,-10/3.6)
const init={won:true,target:.96,oxygen:.96}
begin(init)
for(const field of init.o.sites){
 drive.reset()
 drive.begin()
 for(const goal of [field,camp]){
  s.autopilot=goal
  for(let i=0;i<30*80&&s.autopilot;i++){
   drive.run(1/30,0,0,false)
   assert(Math.abs(s.speed)<=10/3.6)
  }
  assert(distance(s,goal)<=6,'Missed '+goal.name)
  assert.equal(s.autopilot,null)
  assert.equal(s.speed,0)
 }
}
console.log('CLV-1 · '+triangles+' study triangles, controls, driver sightline, lights, suspension, saves, LOD, gallery and all field returns passed')
