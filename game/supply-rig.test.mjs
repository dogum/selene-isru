import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {berth,makeFreighter,supplyRig,shotSupply} from './supply-rig.js'
import {depotObstacles} from './depot-rig.js'
import {bays} from './motor-line.js'

const raw=fs.readFileSync(new URL('dist/ground.bin',import.meta.url))
const height=terrainHeight(new Int16Array(raw.buffer,raw.byteOffset,raw.length/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return a*54+510*a**7}))
const camera=new T.PerspectiveCamera(42,1.46,.07,1300),scene=new T.Scene()
const renderer={shadowMap:{needsUpdate:false}}
const draw=supplyRig({scene,height,camera,renderer})
const {x:X,z:Z}=berth
for(const point of Object.values(bays))assert(Math.hypot(X-point.x,Z-point.z)>13)
for(const [x,z,r] of depotObstacles)if(Math.hypot(x-X,z-Z)>10)assert(Math.hypot(x-X,z-Z)>r+8)
const a=makeFreighter(),b=makeFreighter()
assert.notEqual(a,b)
const geometry=pods=>pods.map(i=>a.getObjectByName('Tern • cargo '+i).children.at(-1).geometry)
assert.equal(new Set(geometry([0,1,2])).size,3,'Different cargo markers')
const dim=new T.Box3().setFromObject(a,true).getSize(new T.Vector3())
assert(dim.x>=7&&dim.y>5&&dim.z>6)
const o={crew:2,t:0}
function frame(){
 const before=JSON.stringify(o)
 draw(o,o.t*4);scene.updateMatrixWorld()
 assert.equal(JSON.stringify(o),before,'Rendering never acquires or edits cargo')
 let calls=0
 scene.traverseVisible(m=>{
  assert(m.matrixWorld.elements.every(Number.isFinite))
  if(m.isMesh||m.isPoints)calls++
 })
 return calls
}
draw(null,0)
assert.equal(scene.children.length,0)
assert(frame()<=2,'Distant empty berth uses a merged silhouette')
assert(!shotSupply(camera,height,o))
const items=['feed','spares','stores'].map((id,i)=>({id,uid:i+1}))
const s=o.supply={rack:[...items],flight:{items:items.map(x=>({...x,uid:3+x.uid})),arrival:180}}
o.t=159
assert(frame()<=5,'Distant lander uses a merged silhouette')
const ctx={fillText(){}}
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const get=name=>scene.getObjectByName(name)
let shots=0,calls=0,projected=0,deck,ship
const vertex=new T.Vector3(),last=new T.Vector3()
for(let i=-22*12;i<=27*12;i++){
 const t=i/12
 o.t=180+t
 if(i===12*12){
  s.rack.push(...s.flight.items)
  s.flight.unloaded=true
 }
 assert(shotSupply(camera,height,o))
 assert(camera.position.y>height(camera.position.x,camera.position.z)+1.8)
 calls=Math.max(calls,frame())
 ship=get('Tern / LF-01')
 deck=get('North • Earth receiving apron')
 assert(deck.visible&&ship.visible)
 const jet=ship.getObjectByName('Tern • exhaust')
 assert(jet.material.isShaderMaterial&&!jet.material.depthWrite)
 assert.equal(jet.visible,t<0||t>14)
 assert(jet.material.uniforms.burn.value>=0&&jet.material.uniforms.burn.value<=1)
 assert(jet.scale.y<=.52+ship.position.y+.00001,'No exhaust through the platform')
 assert(Math.abs(ship.position.y-.36*Math.max(-t,0,t-14)**2)<1e-7)
 if(!i)for(let r=0;r<144;r++){
  const theta=Math.PI*r/72
  assert(deck.position.y>height(X+5.96*Math.sin(theta),Z+5.96*Math.cos(theta))+.08)
 }
 if(t>=0&&t<=14){
  let shoes=0
  ship.traverse(m=>{
   if(m.name==='Tern • shoe'){
    shoes++
    const foot=new T.Box3().setFromObject(m,true)
    assert(Math.abs(foot.min.y-deck.position.y)<.002,'All four deployed shoes contact the deck')
   }
  })
  assert.equal(shoes,4)
 }
 if(i===0)assert(!get('Tern • outrigger').rotation.x)
 if(i===-15*12)assert(Math.abs(get('Tern • outrigger').rotation.x)>.7)
 if(i===-7*12)assert(Math.abs(get('Tern • engine').rotation.z)>.02)
 if(i===-12)assert(get('Tern • ballistic ejecta').geometry.drawRange.count>0)
 if(i===10*12)assert(!get('Tern • ballistic ejecta').visible)
 const load=get('Tern • cargo 6')
 if(t<12){
  assert(load.visible)
  if(t>=0){
   const at=load.getWorldPosition(new T.Vector3())
   if(i)assert(at.distanceTo(last)<.25,'Continuous transfer')
   last.copy(at)
  }
 }else{
  assert(!load.visible)
  if(t===12)assert(last.distanceTo(get('Tern • cargo 3').getWorldPosition(new T.Vector3()))<.001)
 }
 if(i%12===0){
  // Render-space coverage checks include each triangle, plume and case.
  ship.traverseVisible(m=>{
   if(!m.isMesh)return
   const p=m.geometry.attributes.position
   for(let n=0;n<p.count;n++){
    vertex.fromBufferAttribute(p,n)
    if(m.name==='Tern • exhaust'){
     // Mirror the vertex shader's axial billboard in view space.
     const view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld)
     const origin=new T.Vector3().setFromMatrixPosition(view)
     const axis=new T.Vector3().setFromMatrixColumn(view,1)
     const edge=new T.Vector3().crossVectors(axis,origin).normalize()
     const x=vertex.x,y=vertex.y
     vertex.copy(origin).addScaledVector(axis,y).addScaledVector(edge,x*(.58-1.06*y)).applyMatrix4(camera.projectionMatrix)
    }else vertex.applyMatrix4(m.matrixWorld).project(camera)
    assert(Math.abs(vertex.x)<.9&&Math.abs(vertex.y)<.91&&Math.abs(vertex.z)<1,'Shot clips Tern')
    projected++
   }
  })
 }
 shots++
}
assert(renderer.shadowMap.needsUpdate)
assert(calls<=38,'Bounded draw budget')
o.t=208;s.flight=null
camera.position.set(X-12,deck.position.y+6,Z+9)
assert(!shotSupply(camera,height,o))
frame()
assert(!ship.visible)
for(let i=0;i<6;i++)assert(get('Tern • cargo '+i).visible)
s.rack.pop();frame()
assert(!get('Tern • cargo 5').visible)
o.crew=0;assert.equal(frame(),0)
console.log('LF-01 •',shots,'flight poses,',projected,'projected vertices, four gear contacts, loaded handover, skyline and',calls,'peak calls.')

