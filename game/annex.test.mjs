import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expedition} from './assets.js'
import {controls} from './view.js'
import {terrainHeight} from './landscape.js'
import {annexSite,annexBodies,annexRig,enterAnnex,exitAnnex,makeAnnex} from './annex.js'
const source=readFileSync('dist/ground.bin')
const height=terrainHeight(new Int16Array(source.buffer,source.byteOffset,source.byteLength/2),Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7))
const fetchPrior=globalThis.fetch
globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
const crew=await expedition()
globalThis.fetch=fetchPrior
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.07,1300)
scene.add(crew.car,crew.suit)
const labels=[]
globalThis.document={body:{dataset:{}},createElement:()=>({getContext:()=>({fillText(txt){labels.push(txt)},fillRect(){}})})}
globalThis.innerWidth=1360;globalThis.innerHeight=930
const event={},sounds=[],inputs={pad:{firstElementChild:{style:{}}},stage:{}}
globalThis.window={addEventListener:(k,fn)=>event[k]=fn}
globalThis.matchMedia=()=>({matches:false})
let o={water:2.6,crew:2}
const world={scene,camera,height,crew,renderer:{shadowMap:{}},obstacles:()=>annexBodies(o),objects:Array.from({length:7},()=>({root:{visible:true}}))}
const cam=controls(world,k=>inputs[k],{event:k=>sounds.push(k)})
const rig=annexRig(world)
let time=0
function frame(n=1){
 while(n--){
  cam.update(1/60);rig(o,time+=1/60)
  assert.ok(Number.isFinite(camera.position.y))
 }
}
const key=k=>event.keydown({key:k,preventDefault(){}})
const up=k=>event.keyup({key:k})
assert.ok(!enterAnnex(cam,o))
assert.equal(annexBodies(o).length,0)
const inventory=makeAnnex()
assert.ok(inventory.isGroup)
const bounds=new T.Box3().setFromObject(inventory)
assert.ok(bounds.max.y>=5&&bounds.max.z>=6.9)
for(const west of [false,true]){
 o={west,annex:true,water:2.6,crew:2}
 const p=annexSite(o)
 assert.equal(annexBodies(o).length,3)
 // Restore inside before the first frame. The collision record has the
 // same deck position as the fabricated hull, even on sloping terrain.
 cam.suitAt(p.x,p.z)
 frame()
 assert.ok(cam.inAnnex&&!cam.thirdPerson)
 assert.ok(Math.abs(camera.position.y-(p.y+1.67))<.001)
 const model=scene.children.find(c=>c.visible&&c.name==='Annex 02')
 assert.ok(model)
 assert.equal(model.position.x,p.x)
 assert.equal(model.getObjectByName('Watch officer 04').visible,false)
 o.crew=4;o.water=1.4;frame()
 assert.ok(labels.includes('1.4 L')&&labels.includes('4 CREW'))
 const officer=model.getObjectByName('Watch officer 04'),angle=officer.rotation.y
 assert.ok(officer.visible)
 frame(260);assert.notEqual(officer.rotation.y,angle)
 // The aft central window has a real horizon line. No painted exterior.
 model.updateMatrixWorld(true)
 const ray=new T.Raycaster(camera.position,new T.Vector3(0,0,-1),.08,3.8)
 assert.equal(ray.intersectObject(model,true).length,0)
 key('w');frame(150);up('w')
 assert.ok(cam.inAnnex&&cam.getPosition()[1]>p.z-1.29)
 key(' ');up(' ');frame(60)
 assert.ok(!sounds.includes('jump'))
 key('s');let open=0
 for(let i=0;i<385;i++){
  const y=camera.position.y;frame()
  assert.ok(Math.abs(camera.position.y-y)<.09)
  const locks=model.devices.hatches.map(a=>Math.abs(a.children[0].position.x)>.58)
  assert.ok(!locks.every(Boolean),'Both pressure doors opened')
  if(locks.some(Boolean))open++
 }
 up('s');assert.ok(open>50)
 assert.ok(!cam.inAnnex&&cam.getPosition()[1]>p.z+7)
 key('w');frame(389);up('w')
 assert.ok(cam.inAnnex)
 assert.ok(enterAnnex(cam,o));frame()
 assert.ok(cam.inAnnex&&!cam.thirdPerson)
 key('v');up('v');frame()
 assert.ok(!cam.inAnnex)
 key('v');up('v');frame()
 assert.ok(cam.inAnnex&&!cam.thirdPerson)
 exitAnnex(cam,o);frame()
 assert.ok(!cam.inAnnex)
 rig(null)
 assert.ok(!model.visible)
}
console.log('Annex decks at both sites, watch crew, live boards, pressure windows, save restore, wall collision and full two-way lock traversals passed')
