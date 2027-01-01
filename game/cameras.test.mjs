import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {controls} from './view.js'
import {terrainHeight} from './landscape.js'
import {overview} from './overview.js'

const source=readFileSync('dist/ground.bin')
const height=terrainHeight(new Int16Array(source.buffer,source.byteOffset,source.byteLength/2),
 Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7))
const eq=(a,b,e=.001)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)
const camera=new T.PerspectiveCamera(42,1,.07,1300)
const world={camera,height,scene:new T.Scene(),crew:{car:new T.Group()},renderer:{shadowMap:{}},
 objects:Array.from({length:7},()=>({root:{visible:true}}))}
world.scene.add(world.crew.car)
const size=(x,y)=>{globalThis.innerWidth=x;globalThis.innerHeight=y;camera.aspect=x/y}
for(const [w,h] of [[390,844],[1920,1080],[1280,800],[750,368]]){
 size(w,h)
 const map=overview(world)
 function show(){
  camera.fov=map.paint(1/60,false);camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 for(const [x,z] of [[0,0],[42,29],[-80,-30],[94,62]]){
  map.center(x,z,65)
  show()
  const px=w*.68,py=h*.37,ground=map.ground(px,py)
  const point=new T.Vector3(ground.x,height(ground.x,ground.z),ground.z)
  map.zoom(-1,px,py)
  for(let i=0;i<60;i++){
   show()
   const projected=point.clone().project(camera)
   eq((projected.x+1)*w/2,px,.07);eq((1-projected.y)*h/2,py,.07)
   const direction=camera.getWorldDirection(new T.Vector3())
   eq(direction.y,-1);eq(camera.matrixWorld.elements[6],-1)
  }
  const before=map.span
  map.pan(h,0);eq(map.centerPoint[0],camera.position.x+before)
  map.zoom(10);show()
  for(let i=0;i<60;i++)show()
  assert(map.span>=450&&map.span<=840)
 }
}
size(1600,900)
const handlers={},pointer={},stage={setPointerCapture(){},requestPointerLock(){document.pointerLockElement=this;pointer.pointerlockchange()}},
 pad={firstElementChild:{style:{}}}
globalThis.window={addEventListener:(name,cb)=>handlers[name]=cb}
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})}),body:{dataset:{}},addEventListener:(name,cb)=>pointer[name]=cb,exitPointerLock(){this.pointerLockElement=null;pointer.pointerlockchange()}}
globalThis.matchMedia=()=>({matches:false})
const cam=controls(world,k=>({stage,pad})[k],{event(){}})
const frame=(n=1,paused=false)=>{while(n--)cam.update(1/60,null,paused)}
const key=k=>{handlers.keydown({key:k,preventDefault(){}});handlers.keyup({key:k})}
const at=(x,y,id=1)=>({pointerId:id,pointerType:'mouse',button:0,clientX:x,clientY:y})
const wheel=(n,x=800,y=450)=>stage.onwheel({...at(x,y),deltaY:n,deltaMode:0,preventDefault(){}})
const click=(x,y)=>{stage.onpointerdown(at(x,y));stage.onpointerup(at(x,y))}
cam.suitAt(40,40);frame(65)
const heading=cam.heading
const pose=camera.quaternion.clone()
stage.onpointermove(at(100,200));stage.onpointermove(at(1550,20));frame()
assert.equal(cam.heading,heading)
assert(pose.angleTo(camera.quaternion)<1e-6)
stage.onpointerdown(at(101,205));stage.onpointermove(at(102,208))
stage.onpointercancel(at(102,208));frame()
assert.equal(cam.heading,heading)
stage.onpointerdown(at(100,200));stage.onpointermove(at(185,218));stage.onpointerup(at(185,218));frame()
assert.notEqual(cam.heading,heading)
assert(!cam.mouseLocked)
const newHeading=cam.heading
world.pointUse=()=>true
click(500,200);assert(!cam.mouseLocked)
delete world.pointUse
click(500,200);assert.ok(cam.mouseLocked)
pointer.mousemove({movementX:-45,movementY:18});frame()
assert.notEqual(cam.heading,newHeading)
const lockedHeading=cam.heading
world.cardOpen=true;cam.syncPointer()
assert(!cam.mouseLocked)
pointer.mousemove({movementX:180,movementY:100});stage.onpointermove(at(1200,42));frame()
assert.equal(cam.heading,lockedHeading)
world.cardOpen=false;cam.syncPointer();cam.locked=true
await Promise.resolve()
assert(!cam.mouseLocked)
cam.survey();cam.locked=false;cam.endSurvey('suit')
await Promise.resolve()
assert(cam.mouseLocked)
key('Tab');assert(!cam.mouseLocked)
cam.locked=true;cam.locked=false;await Promise.resolve()
assert(!cam.mouseLocked)
key('Tab');assert(cam.mouseLocked)
handlers.blur();assert(!cam.mouseLocked)
key('Tab');assert(cam.mouseLocked)
frame(65)
const range=cam.snapshot().range
wheel(100);frame()
const actual=camera.position.distanceTo(world.operator)
assert(actual>range&&actual<cam.snapshot().range*1.02)
for(let i=0;i<12;i++)wheel(-120)
frame(80)
assert.equal(cam.mode,'suit');assert(!cam.thirdPerson);eq(camera.position.distanceTo(world.operator),0)
for(let i=0;i<18;i++)wheel(120)
frame(90)
assert.equal(cam.mode,'suit');assert(cam.thirdPerson);eq(cam.snapshot().range,13)
const origin=cam.getPosition(),az=cam.heading
key('v');frame(60);assert(!cam.mouseLocked)
assert.equal(cam.mode,'overview')
stage.onpointerdown(at(620,520));stage.onpointermove(at(820,500));stage.onpointerup(at(820,500))
frame();assert(!cam.destination)
assert.deepEqual(cam.getPosition(),origin);assert.notDeepEqual(cam.framing,origin)
assert.equal(cam.heading,0)
stage.onpointerdown(at(600,450));stage.onpointerdown(at(1000,450,2))
const span=cam.overviewSpan
stage.onpointermove(at(490,450));stage.onpointermove(at(1110,450,2))
stage.onpointerup(at(1110,450,2));stage.onpointerup(at(490,450))
frame(60);assert(cam.overviewSpan<span);assert(!cam.destination)
const chart=cam.framing
cam.photo();frame(60);wheel(-1500);frame(60);assert.equal(cam.mode,'orbit')
cam.tour();frame();cam.exitPhoto();frame(60)
assert.equal(cam.mode,'overview');assert.deepEqual(cam.framing,chart)
cam.survey(0,0);cam.endSurvey('overview');frame(60);assert.deepEqual(cam.framing,chart)
// A world hit owns the click. Clear ground next to it still sends the suit.
const tag={...at(825,520),target:{closest:()=>({dataset:{unit:'plant'}})}}
let taps=0
world.selectUnit=id=>{assert.equal(id,'plant');taps++}
stage.onpointerdown(tag);stage.onpointerup(at(825,520))
assert.equal(taps,1);assert(!cam.destination)
stage.onpointerdown(tag);stage.onpointermove(at(855,520));stage.onpointerup(at(855,520))
assert.equal(taps,1);assert(!cam.destination)
let picked=0
world.pointUse=(x,y,kind)=>{assert.equal(kind,'mouse');return x===830&&y===520&&++picked}
click(830,520)
assert.equal(picked,1);assert(!cam.destination)
click(860,530)
assert(cam.destination)
const dest=cam.destination
frame(45,true);assert.deepEqual(cam.getPosition(),origin)
// Inspect the same journey from the ground and reframe from above.
key('v');frame(2);assert.equal(cam.mode,'suit');assert.deepEqual(cam.destination,dest)
key('v');frame(2);cam.home();frame(2);assert.deepEqual(cam.destination,dest)
frame(10)
const state=JSON.parse(JSON.stringify(cam.snapshot()))
cam.spawn();cam.restore({camera:state},true);frame(240)
assert.equal(cam.mode,'overview');assert(!cam.destination)
eq(cam.getPosition()[0],dest.x);eq(cam.getPosition()[1],dest.z)
key('v');frame(60);assert.equal(cam.mode,'suit');assert.equal(cam.heading,az)
eq(cam.snapshot().range,13)
cam.suitAt(3,17);frame(60)
for(const transition of [()=>cam.drive(),()=>cam.leave(),()=>cam.drive(),()=>key('v'),()=>key('v')]){
 const start=camera.position.clone()
 transition()
 eq(camera.position.distanceTo(start),0)
 for(let i=0;i<60;i++){
  const prior=camera.position.clone(),q=camera.quaternion.clone()
  frame()
  assert(camera.position.distanceTo(prior)<4)
  assert(camera.quaternion.angleTo(q)<.135)
  assert(camera.position.y>height(camera.position.x,camera.position.z))
 }
}
assert.equal(cam.mode,'suit')
console.log('Real terrain zoom anchor, north, mouse capture, helmet, shoulder, touch, walking orders, save, photo and seat handoffs passed')
