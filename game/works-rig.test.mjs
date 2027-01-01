import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {works} from './works.js'
import {worksRig,makeWorks,beltPose} from './works-rig.js'

const raw=fs.readFileSync(new URL('dist/ground.bin',import.meta.url))
const height=terrainHeight(new Int16Array(raw.buffer,raw.byteOffset,raw.length/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return a*54+510*a**7}))
globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})}
const scene=new T.Scene(),update=worksRig({scene,height})
const get=name=>scene.getObjectByName('South • '+name)
const l={store:true},o={crew:2,raw:16.2,line:l}
function draw(){
 const snap=JSON.stringify(o)
 update(o,.1)
 assert.equal(snap,JSON.stringify(o))
 scene.updateMatrixWorld()
 let calls=0
 scene.traverseVisible(m=>{
  if(!m.isMesh)return
  assert.ok(m.matrixWorld.elements.every(Number.isFinite))
  calls++
 })
 return calls
}
update(undefined)
assert.equal(scene.children.length,0)
assert.equal(draw(),3)
assert.equal(get('cold gauge').scale.x,.5)
assert.equal(beltPose(o),works)
Object.assign(l,{tank:true,water:4.5,belt:true,load:{u:0},cell:true,batch:{id:'split',u:.22},motor:5})
draw()
assert.equal(get('water level').scale.y,.75)
assert.equal(get('blank').visible,true)
assert.equal(get('windings').visible,false)
const head=get('tool slide'),first=head.position.clone()
l.batch.u=.39
l.water=0
draw()
assert.equal(get('water level').visible,false)
assert.ok(head.position.distanceTo(first)>.1)
const second=head.position.clone()
l.motor=0
draw()
assert.equal(head.position.distanceTo(second),0)
l.batch={id:'drive',u:.5}
l.boost=true
l.water=6
assert.ok(draw()<=18)
assert.ok(get('drive upgrade').visible&&get('windings').visible)
assert.equal(get('blank').visible,false)
const cart=get('20 kg transfer')
let last
for(let i=0;i<=960;i++){
 l.load.u=i/960
 draw()
 const {x,z,aim}=beltPose(o,height)
 assert.equal(cart.position.x,x)
 assert.equal(cart.position.z,z)
 assert.ok(Math.abs(cart.position.y+.256-height(x,z)-aim)<1e-6)
 if(i>68&&i<900)assert.ok(aim>5.9,'Clear of crawler and rover rooflines')
 if(last)assert.ok(last.distanceTo(cart.position)<.19,'Connected belts and lifts')
 last=cart.position.clone()
}
l.load=null
l.batch=null
draw()
assert.equal(cart.visible,false)
assert.equal(get('windings').visible,false)
o.line={store:true}
assert.equal(draw(),3)
assert.equal(get('water station').visible,false)
assert.equal(get('elevated transfer').visible,false)
o.line=null
assert.equal(draw(),0)
const exhibit=makeWorks()
assert.notEqual(exhibit.getObjectByName('South • warehouse'),get('warehouse'))
const size=new T.Box3().setFromObject(exhibit).getSize(new T.Vector3())
assert.ok(size.x>10&&size.x<12&&size.z<4&&size.y>5,'Fit only the building on the turntable')
console.log('South works • modular construction, real fill levels, tool holds, drive upgrade and 961 loaded conveyor poses passed.')
