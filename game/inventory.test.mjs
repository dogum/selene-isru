import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {register,exhibit} from './inventory.js'
import {makeArray} from './solar.js'
import {makeMiner} from './miner.js'
import {makePlant} from './plant.js'
import {makeHab} from './hab.js'
import {makePipe,makeBelt} from './belt.js'
import {loadCLV} from './clv.js'
import {expedition} from './assets.js'
import {begin} from './occupation.js'
import {initial} from './sim.js'
import {motorState} from './motor-line.js'

// Use the real geometry and crew archive, stubbing only label painting.
const fetchPrior=globalThis.fetch
globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
const crew=await expedition(),clv=await loadCLV()
globalThis.fetch=fetchPrior
const gradient=()=>({addColorStop(){}})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:320})},
 {get:(target,key)=>target[key]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>context})}
const objects=[makeMiner(),makePlant(),makeHab(),makeBelt(5.7),makePipe(5),makeArray()]
objects[5].update(1)
objects[3].root.scale.x=.001
objects[3].root.visible=false
crew.car.visible=false
const world={objects,crew,clv,battery:new T.Mesh(new T.BoxGeometry(.58,.51,.38),new T.MeshStandardMaterial())}
const scene=new T.Scene()
scene.add(...objects.map(o=>o.root),crew.car,crew.suit,clv,world.battery)
let disposed=0
scene.traverse(m=>{
 if(!m.isMesh)return
 m.geometry.addEventListener('dispose',()=>disposed++)
 m.material.addEventListener('dispose',()=>disposed++)
})
function states(){
 const result=[]
 scene.traverse(m=>result.push([m.uuid,m.visible,...m.position,...m.scale,...m.quaternion]))
 return result
}
const before=states()
const s=initial()
s.won=true;begin(s)
s.o.bots=[{wh:1100},{wh:2200}]
const old=JSON.stringify(s.o)
const entries=register(world,s.o)
assert.deepEqual(entries.map(e=>e.id),register(world,null).map(e=>e.id))
assert.equal(new Set(entries.map(e=>e.id)).size,entries.length)
assert.ok(entries.length>=42)
const ids=new Set(entries.map(e=>e.id))
for(const id of ['tern','tanker','hauler','digger','utility','worker','grader','dock','suit','cruiser','clv','crawler','annex','argo','well','mill','refinery','cell','pad','hopper'])assert.ok(ids.has(id),id)
assert.match(entries.find(e=>e.id==='worker').status,/50%.*100%/)
for(const e of entries){
 assert.ok(e.role.length>60&&e.name&&e.rating&&e.status,e.id)
 assert.ok(entries.some(other=>other.id===e.related&&other!==e))
 const {root,size,release}=exhibit(e)
 assert.ok(size.toArray().every(v=>v>.04&&v<24),e.name+' dimensions '+size.toArray())
 const bounds=new T.Box3().setFromObject(root,true)
 assert.ok(bounds.getCenter(new T.Vector3()).length()<1e-5,e.id+' centre')
 assert.ok(Math.abs(bounds.getSize(new T.Vector3()).length()-2)<1e-4,e.id+' radius')
 assert.ok(root.children[0].visible,e.id)
 if(e.id==='belt')assert.ok(size.x>5)
 if(e.id==='worker')assert.ok(size.y>1.65&&size.y<1.9)
 if(e.id==='faraday')assert.ok(size.x>9)
 if(e.id==='gate')assert.ok(size.x>8)
 if(e.id==='beacon')assert.ok(size.x<3)
 if(process.env.INVENTORY_DEBUG)console.log(e.id,size.toArray().map(n=>n.toFixed(2)).join(' × '))
 release()
}
// The display uses the actual payload and pack level in isolation. Loading
// an older shift above must not start the fleet by opening its guide.
assert(!s.o.motors)
const testColony=structuredClone(s.o),units=motorState(testColony).units
Object.assign(units.tanker,{mode:'manual',load:1,charge:3.75})
Object.assign(units.hauler,{mode:'auto',load:.5,leg:'home',tool:.8})
Object.assign(units.utility,{mode:'hold',goods:'pallet',load:.015})
Object.assign(units.digger,{mode:'auto',load:1,leg:'bin'})
const stored=JSON.stringify(testColony)
const gallery=register(world,testColony).filter(e=>e.group==='Surface fleet')
assert.equal(gallery.length,4)
for(const e of gallery){
 const {root,release}=exhibit(e)
 if(e.id==='tanker'){
  assert.match(e.status,/Manual.*50%.*400 L/)
  assert(root.getObjectByName('Tank level'))
 }
 if(e.id==='hauler'){
  assert.match(e.status,/Auto.*1600 kg/)
  assert(root.getObjectByName('Tipping bed').rotation.z>.6)
 }
 if(e.id==='utility'){
  assert.match(e.status,/Ice pallet/)
  assert(root.getObjectByName('Insulated ice case'))
 }
 if(e.id==='digger'){
  assert.match(e.status,/640 kg/)
  assert(root.getObjectByName('Spoil'))
 }
 release()
}
assert.equal(JSON.stringify(testColony),stored)
assert.deepEqual(states(),before)
assert.equal(disposed,0)
assert.equal(JSON.stringify(s.o),old)
console.log('Inventory • '+entries.length+' field models, dimensions, cross-links, live status, unchanged scene and shift')
