import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {flightPose} from './industry.js'
import {north,receiver} from './depot.js'
import {depotObstacles,depotRig,makeDepot} from './depot-rig.js'

const raw=fs.readFileSync(new URL('dist/ground.bin',import.meta.url))
const height=terrainHeight(new Int16Array(raw.buffer,raw.byteOffset,raw.length/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return a*54+510*a**7}))
const {x,z}=receiver
const deck=height(x,z)+1.56
for(let i=0;i<144;i++){
 const a=i*Math.PI/72
 assert.ok(height(x+3.48*Math.sin(a),z+3.48*Math.cos(a))<deck-.05,'Uphill rock clear of landing deck')
}
for(const t of [28,33,40]){
 const p=flightPose(t,height)
 assert.ok(Math.hypot(p.x-x,p.z-z,p.y-deck)<1e-6,'Kite touched down on the receiver')
}
for(const [u,v,r] of depotObstacles)assert.ok(Math.hypot(north.x-u,north.z-v)>r+5,'Rover berth open')

const camera=new T.PerspectiveCamera(),scene=new T.Scene()
const update=depotRig({scene,camera,height})
const o={crew:2,depot:{stock:{spares:3,stores:3,feed:3}}}
function draw(){
 const before=JSON.stringify(o)
 update(o,.02)
 assert.equal(before,JSON.stringify(o))
 scene.updateMatrixWorld()
 let draws=0
 scene.traverseVisible(m=>{
  if(!m.isMesh)return
  assert.ok(m.matrixWorld.elements.every(Number.isFinite))
  draws++
 })
 return draws
}
update(undefined)
assert.equal(scene.children.length,0)
assert.ok(draw()<=2,'Distant depot uses merged skyline')
const ctx={fillText(){}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
camera.position.set(x-16,deck+5,z+15)
const draws=draw()
assert.ok(draws>=7&&draws<=9)
const get=name=>scene.getObjectByName('North • '+name)
const pallets=get('cargo'),head=get('grab'),lines=get('cables')
const pallet=i=>new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(pallets.instanceMatrix.array,i*16))
assert.equal(pallets.count,9)
o.depot.stock.spares--
o.depot.road={id:'spares',leg:'out'}
draw()
assert.equal(pallets.count,9)
assert.equal(pallet(8).x,-6.75)
o.depot.road.leg='back'
draw()
assert.equal(pallets.count,8)
o.depot.road=null
for(const id of ['feed','spares','stores']){
 o.depot.stock[id]--
 o.flight={id,t:0}
 let last
 for(let i=0;i<=260;i++){
  const t=27.5+i*.05
  o.flight.t=t
  draw()
  assert.ok(lines.scale.y>0)
  assert.ok(last===undefined||head.position.distanceTo(last)<.6,'Continuous hoist movement')
  last=head.position.clone()
  const lifting=t>=29.4&&t<31.97||t>=34&&t<38.5
  if(lifting){
   const at=pallet(t<34?pallets.count-2:pallets.count-1)
   assert.ok(at.distanceTo(head.position.clone().add(new T.Vector3(0,-.712,0)))<1e-4,'Clamp follows pallet')
  }
  if(t===40)assert.ok(head.position.x<-4.5,'Clear of departing engines')
 }
 assert.equal(pallets.count,Object.values(o.depot.stock).reduce((a,b)=>a+b))
}
o.flight=null
o.depot.stock={spares:0,stores:0,feed:0}
draw()
assert.equal(pallets.count,0)
camera.position.set(x-7,deck+2,z+99)
assert.ok(draw()>=7)
camera.position.z=z+107
assert.ok(draw()<=2)
camera.position.z=z+94
assert.ok(draw()<=2)
camera.position.z=z
assert.ok(draw()>=7)
assert.equal(scene.children.length,2)
o.crew=0
assert.equal(draw(),0)
const model=makeDepot()
assert.notEqual(model.getObjectByName('North • cargo').material,pallets.material)
assert.equal(model.getObjectByName('North • cargo').count,9)
assert.ok(new T.Box3().setFromObject(model).getSize(new T.Vector3()).y>10)
console.log('North Depot • real terrain and touchdown, road clearance, 783 gantry poses, staged inventory and skyline LOD passed.')
