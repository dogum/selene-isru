import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {thermalOrder,chargeRack,thermalRelief} from './lunar-economy.js'
import {districtRig} from './district-rig.js'
import {createDistrict,fieldItem,change,districtStep,districtAction,checkDistrict} from './districts.js'

const raw=fs.readFileSync(new URL('dist/ground.bin',import.meta.url))
const height=terrainHeight(new Int16Array(raw.buffer,raw.byteOffset,raw.length/2),
 Array.from({length:513},(_,i)=>{const a=i/256-1;return a*54+510*a**7}))
const camera=new T.PerspectiveCamera(42,1.5,.07,1300),scene=new T.Scene()
const renderer={shadowMap:{needsUpdate:false}}
const draw=districtRig({scene,height,camera,renderer})
const names=[]
const ctx=new Proxy({fillText(s){names.push(s)}},{get:(obj,key)=>obj[key]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const o={t:0,crew:2,sites:[{x:-100,z:51,grade:4.8,name:'Kepler Flats',scanned:false}]}
const get=name=>scene.getObjectByName(name)
let peak=0,tri=0,frames=0
function frame(){
 const snapshot=JSON.stringify(o)
 draw(o,o.t)
 scene.updateMatrixWorld()
 assert.equal(JSON.stringify(o),snapshot,'Drawing does not move a resource, advance a clock or edit an order')
 let calls=0,total=0
 scene.traverseVisible(m=>{
  assert(m.matrixWorld.elements.every(Number.isFinite),m.name)
  if(m.isMesh||m.isSprite){
   total+=(m.geometry.index?.count||m.geometry.attributes.position.count)/3
   calls++
  }
 })
 peak=Math.max(calls,peak);tri=Math.max(tri,total);frames++
 return calls
}
draw(null)
assert.equal(frame(),0)
const d=createDistrict(o,0)
const reserve=fieldItem('reserve','tank',33,11)
reserve.state='online';reserve.capacity.water=480;reserve.storage.water=80
o.region={districts:[d],hub:{id:'hab',name:'Hab 01',x:32,z:18,items:[reserve]}}
const h=height(d.x,d.z)
camera.position.set(d.x-14,h+39,d.z+20)
camera.lookAt(d.x,h,d.z);camera.updateMatrixWorld()
frame()
assert.equal(draw.beacons().length,1)
const mark=draw.beacons()[0]
assert.equal(mark.userData.district,0)
const ndc=mark.position.clone().project(camera)
assert(Math.abs(ndc.x)<1&&Math.abs(ndc.y)<1)
assert.equal(get('Core • rotary head'),undefined)
assert.equal(get('tank • reserve'),undefined)
assert.equal(districtAction(o,d,'survey'),'')
function runUntil(check){
 for(let j=0;!check()&&j<1250;j++){
  o.t+=.2
  districtStep(o,d,.2,()=>{},0)
  frame()
 }
 assert(check())
}
runUntil(()=>d.status==='surveyed')
assert.equal(districtAction(o,d,'start'),'')
runUntil(()=>d.issue==='kits')
assert(get('Field • hazard triangle').visible)
assert(names.includes('KITS LOW'))
assert.equal(get('tank • reserve').getObjectByName('Buffer level').scale.y,1/6)
const service={trip:{site:d.id},leg:'district',x:d.bay.x,z:d.bay.z,yaw:Math.PI/3,kind:'tanker',service:0}
o.motors={units:{tanker:service}}
for(let i=0;i<=60;i++){
 service.service=i/60;frame()
 if(i===30){
  const p=get('Dock • coupling').getWorldPosition(new T.Vector3())
  assert(Math.abs(p.x-service.x+.25*Math.cos(service.yaw))<.001)
  assert(Math.abs(p.z-service.z-.25*Math.sin(service.yaw))<.001)
 }
}
delete o.motors
assert(change(d,'kits',4))
runUntil(()=>d.status==='running')
checkDistrict(d)
assert(!get('Field • hazard triangle').visible)
const tool=get('Core • rotary head')
const turn=tool.rotation.y
runUntil(()=>d.produced>50)
assert.notEqual(turn,tool.rotation.y)
assert(Math.abs(get('tank • field0-5').getObjectByName('Buffer level').scale.y-d.produced/240)<1e-6)
assert.equal(districtAction(o,d,'pause'),'')
const pause=tool.rotation.y
districtStep(o,d,1,()=>{},0)
frame()
assert.equal(tool.rotation.y,pause)
checkDistrict(d)
for(const issue of ['kits','power','full','service','relay','depleted','water']){
 d.issue=issue
 camera.position.set(d.x+74,h+83,d.z-46)
 const calls=frame()
 assert(calls<24,'Skyline '+calls)
 assert.equal(draw.beacons().length,1)
 assert(get('Field • hazard triangle').visible)
}
const labels=new Set(names)
for(const label of ['KITS LOW','NO POWER','TANK FULL','SERVICE','NO LINK','DRY SEAM','LOW WATER'])assert(labels.has(label),label)
camera.position.set(d.x+9,h+2,d.z+2)
frame()
assert.equal(draw.beacons().length,0)
assert(get('Field • hazard triangle').visible)
const tank=fieldItem('extension','tank',d.x+16,d.z)
tank.state='online';tank.storage.water=80
d.items.push(tank)
frame()
const extra=get('tank • extension')
assert.equal(extra.position.x,tank.x)
assert.equal(extra.getObjectByName('Buffer level').scale.y,1/3)
d.items.pop()
frame()
assert(!get('tank • extension'))
draw(null)
assert.equal(scene.children.length,0)
assert.equal(draw.beacons().length,0)
// Home rack in a saved shift with the supply fields off-camera.
reserve.x=24;reserve.storage.water=120
const p=o.region
Object.assign(p,{received:120,districts:[],drained:0,kw:0})
assert.equal(thermalOrder(o,'begin'),'')
const rack=p.hub.items.find(a=>a.kind==='cassette')
camera.position.set(rack.x,4,rack.z+5)
frame()
const sleeve=i=>get('Thermal • sleeve '+i).visible
const warning=()=>get('Thermal • low reserve').visible
const lit=i=>get('Thermal • indicator '+i).children[0].material.color.getHex()
assert.equal(get('cassette • thermal-0').position.x,rack.x)
assert(names.includes('HAB   /   THERMAL'))
assert(warning()&&!sleeve(1))
chargeRack(o,9,()=>1)
frame()
assert(sleeve(1)&&!sleeve(2))
assert.equal(get('Thermal • heat level').scale.y,.5)
chargeRack(o,9,()=>1)
chargeRack(o,18,()=>1)
frame()
assert(!warning()&&sleeve(1)&&sleeve(2)&&!sleeve(3))
assert.equal(lit(1),0x8eefff)
assert.equal(thermalOrder(o,'bank'),'')
chargeRack(o,18,()=>1)
thermalRelief(o,1,true,4,()=>{})
frame()
assert.equal(rack.storage.blocks,1)
assert(!warning()&&sleeve(1)&&sleeve(2)&&sleeve(3)&&!sleeve(4))
assert.notEqual(lit(1),lit(3))
thermalRelief(o,1,false,4,()=>{})
frame()
assert(warning()&&sleeve(1)&&!sleeve(2))
camera.position.y=85
frame()
assert.equal(draw.beacons().length,0)
draw(null)
assert.equal(scene.children.length,0)
console.log('Field machinery • '+frames+' poses, '+peak+' peak draws, '+tri+' triangles. Survey, service, trip coupling, process hold, duplicate storage, seven warning states and thermal cycling.')

