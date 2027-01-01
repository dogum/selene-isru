import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {stackRig,stackSite,makeStack} from './stack.js'
import {terrainHeight} from './landscape.js'

const soil=readFileSync('dist/ground.bin')
const height=terrainHeight(new Int16Array(soil.buffer,soil.byteOffset,soil.byteLength/2),
 Array.from({length:513},(_,i)=>{const u=i/256-1;return u*54+510*u**7}))
const scene=new T.Scene(),renderer={shadowMap:{}},update=stackRig({scene,height,renderer})
const {x,z}=stackSite
const labels=[]
globalThis.document={createElement:()=>({getContext:()=>({fillText:text=>labels.push(text)})})}
update(null)
update({refinery:true})
assert.equal(scene.children.length,0)
const cell={kw:0,badge:null},o={cell}
function draw(t){
 const before=JSON.stringify(o)
 renderer.shadowMap.needsUpdate=false
 update(o,t)
 assert.equal(JSON.stringify(o),before)
 scene.updateMatrixWorld()
 assert.equal(scene.children.length,1)
}
draw(0)
assert.ok(renderer.shadowMap.needsUpdate)
const rig=scene.children[0],meter=rig.getObjectByName('FC-01 output'),
 lamp=rig.getObjectByName('FC-01 status'),mast=rig.getObjectByName('Charter standard')
assert.equal(rig.visible,true)
assert.equal(meter.visible,false)
assert.equal(mast.visible,false)
assert.ok(lamp.material.color.r>lamp.material.color.g)
assert.ok(labels.some(s=>s.includes('SELENE')))
cell.kw=3
draw(1)
assert.equal(renderer.shadowMap.needsUpdate,false)
assert.equal(meter.visible,true)
assert.equal(meter.geometry.drawRange.count,meter.geometry.index.count/2)
assert.ok(lamp.material.color.g>lamp.material.color.r)
cell.kw=6;cell.badge={at:267}
draw(2)
assert.equal(meter.geometry.drawRange.count,meter.geometry.index.count)
assert.equal(mast.visible,true)
assert.equal(renderer.shadowMap.needsUpdate,true)

let meshes=0,triangles=0
const pads=[[-2.28,1.19],[2.28,1.19],[-2.28,-1.19],[2.28,-1.19]]
const bottom=[Infinity,Infinity,Infinity,Infinity]
rig.traverse(mesh=>{
 if(!mesh.isMesh)return
 meshes++
 const {position,normal}=mesh.geometry.attributes
 triangles+=(mesh.geometry.index?.count??position.count)/3
 assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 const p=new T.Vector3()
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
  assert.ok(Math.hypot(p.x-x,p.z-z)<3.3,'Mount and badge must fit the clearance radius')
  if(p.y<rig.position.y-.37)pads.forEach(([u,v],j)=>{
   if(Math.hypot(p.x-x-u,p.z-z-v)<.305)bottom[j]=Math.min(bottom[j],p.y)
  })
 }
})
pads.forEach(([u,v],j)=>{
 const depth=height(x+u,z+v)-bottom[j]
 assert.ok(depth>0&&depth<.05,'Shoe should sit just into the soil')
})
assert.ok(meshes<=8&&triangles<24000)
const studio=makeStack()
assert.ok(!studio.getObjectByName('Charter standard'))
assert.notEqual(studio.getObjectByName('FC-01 output').geometry,meter.geometry)
update(null)
assert.ok(!rig.visible)
cell.badge=null;cell.kw=0
draw(3)
assert.equal(scene.children[0],rig)
assert.ok(rig.visible&&!mast.visible&&!meter.visible)
console.log('FC-01 • four terrain contacts, 0 / 3 / 6 kW, charter mast, inventory isolation and reset · '+meshes+' meshes · '+triangles+' triangles')
