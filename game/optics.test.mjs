import assert from 'node:assert/strict'
import * as T from 'three'
import {controls} from './view.js'
import {pixelRatio} from './world.js'

const preference={matches:false}
globalThis.matchMedia=()=>preference
const events={}
globalThis.window={addEventListener:(key,fn)=>events[key]=fn}
globalThis.document={body:{dataset:{}}}
const stage={setPointerCapture(){}}
const pad={firstElementChild:{style:{}},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:90})}
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
function rig(width=1600,height=900){
 globalThis.innerWidth=width;globalThis.innerHeight=height
 const car=new T.Group(),scene=new T.Scene(),camera=new T.PerspectiveCamera(42,width/height,.07,1300)
 scene.add(car)
 const w={camera,crew:{car},height:()=>0,renderer:{shadowMap:{}},objects:Array.from({length:7},()=>({root:{visible:true}}))}
 const cam=controls(w,id=>({stage,pad})[id],{event(){}})
 return {camera,cam}
}

for(const [width,height] of [[1600,900],[2300,950],[800,600],[390,844],[768,1024],[720,720]]){
 const {camera,cam}=rig(width,height)
 cam.update(.015)
 const home=camera.position.clone(),saved=cam.getPosition()
 for(let t=0;t<65;t+=.5){
  cam.invite(t)
  const center=new T.Vector3(0,3,2).project(camera)
  if(width>height)eq(center.x,.33)
  else eq(center.y,.22)
  for(const [x,y,z] of [[-12,2,0],[0,3,0],[12,2,0],[6.7,2.3,12.9]]){
   const p=new T.Vector3(x,y,z).project(camera)
   assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<.7&&p.z<1)
  }
 }
 assert.deepEqual(cam.getPosition(),saved)
 cam.update(.015)
 eq(home.distanceTo(camera.position),0)
}
const pointer=(pointerId,clientX,clientY=45)=>({pointerId,clientX,clientY,button:0})
const {cam,camera}=rig()
function drag(fps){
 cam.photo(true)
 stage.onpointerdown(pointer(0,10))
 stage.onpointermove(pointer(0,88,64))
 stage.onpointerup(pointer(0,88,64))
 stage.onwheel({deltaY:-4,deltaMode:1,preventDefault(){}})
 for(let i=0;i<fps/5;i++)cam.update(1/fps)
 return camera.position.clone()
}
eq(drag(30).distanceTo(drag(120)),0)
preference.matches=true
cam.invite(0)
const first=camera.position.clone()
cam.invite(10)
eq(first.distanceTo(camera.position),0)
drag(60)
const final=camera.position.clone()
cam.update(.25)
eq(final.distanceTo(camera.position),0)

cam.photo(true)
const start=cam.getPosition()
stage.onpointerdown(pointer(1,20))
stage.onpointerdown(pointer(2,80))
stage.onpointermove(pointer(1,10))
stage.onpointermove(pointer(2,90))
cam.update(.1)
assert.deepEqual(start,cam.getPosition())
stage.onpointermove(pointer(1,32))
stage.onpointermove(pointer(2,112))
cam.update(.1)
assert.notDeepEqual(start,cam.getPosition())
stage.onpointercancel(pointer(1,32))
stage.onpointercancel(pointer(2,112))
const heading=cam.heading
stage.onpointermove(pointer(2,5))
assert.equal(cam.heading,heading)

cam.suitAt(40,40)
pad.onpointerdown(pointer(3,46))
cam.update(.1)
assert.deepEqual(cam.getPosition(),[40,40])
pad.onpointermove(pointer(3,45,12))
pad.onpointerdown(pointer(4,88))
pad.onpointercancel(pointer(4,88))
cam.update(.1)
eq(cam.getPosition()[1],40-.09)
pad.onpointercancel(pointer(3,45))
cam.update(.1)
eq(cam.getPosition()[1],40-.1575)
pad.onpointerdown(pointer(5,45,12))
events.blur()
cam.update(.1)
eq(cam.getPosition()[1],40-.1575)

const pixels=(w,h,soft,cap,compact)=>w*h*pixelRatio(w,h,3,soft,cap,compact)**2
eq(pixels(1366,1024,false,2,true),1550000)
eq(pixels(1366,1024,false,2,false),3100000)
eq(pixelRatio(1920,1080,1,false,2,false),1)
eq(pixelRatio(1920,1080,1,true,.55,true),.55)
console.log('Opening camera framing and handoff, reduced motion, orbit damping, two-finger pan, touch cancellation and pixel budgets passed.')

// Accelerated, slow-frame grading pass with a moving target and a turn.
{
 const {cam,camera}=rig(1362,936)
 const grader={x:30,z:8}
 cam.track(()=>grader,1.06,12.4,.32)
 for(const [dx,dz] of [[0,0],[7.8,0],[7.8,0],[0,-7.8],[0,-7.8],[-7.8,0]]){
  grader.x+=dx;grader.z+=dz
  cam.update(.36)
  const mid=new T.Vector3(grader.x,1.2,grader.z).project(camera)
  eq(mid.x,0);eq(mid.y,0)
  for(const x of [-3,3])for(const y of [0,3])for(const z of [-1.7,1.7]){
   const v=new T.Vector3(grader.x+x,y,grader.z+z).project(camera)
   assert(Math.abs(v.x)<.95&&Math.abs(v.y)<.95)
  }
 }
}
