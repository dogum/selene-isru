import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expedition} from './assets.js'
import {loadCLV} from './clv.js'
import {snapshot,validate} from './saves.js'
import {openColony} from './sandbox.js'
import {controls} from './view.js'

// Use the deployed articulated astronaut and Cruiser rather than substitutes.
const fetchPrior=globalThis.fetch
globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
const crew=await expedition(),clv=await loadCLV()
globalThis.fetch=fetchPrior
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.07,1300)
scene.add(crew.car,crew.suit,clv)
globalThis.document={body:{dataset:{}},createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})}
globalThis.innerWidth=1360;globalThis.innerHeight=930
const event={},sounds=[],inputs={pad:{firstElementChild:{style:{}},setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:90,height:90})},stage:{}}
globalThis.window={addEventListener:(k,fn)=>event[k]=fn}
globalThis.matchMedia=()=>({matches:true})
const obstacles=[],renderer={shadowMap:{}}
const cam=controls({scene,camera,height:()=>0,crew,clv,renderer,obstacles:()=>obstacles,objects:Array.from({length:7},()=>({root:{visible:true}}))},k=>inputs[k],{event:k=>sounds.push(k)})
const body=scene.getObjectByName('EVA • surface operator')
const marks=scene.getObjectByName('EVA • boot impressions')
const key=k=>event.keydown({key:k,preventDefault(){}})
const up=k=>event.keyup({key:k})
const frame=(n=1)=>{while(n--)cam.update(1/60)}
const approx=(a,b,epsilon=.00001)=>assert.ok(Math.abs(a-b)<epsilon,a+' != '+b)
assert.ok(!body.visible)
cam.suitAt(42,40)
frame()
assert.ok(cam.thirdPerson&&body.visible&&cam.heading===0)
assert.ok(body!==crew.suit)
assert.equal(body.children[1].children[0].geometry,crew.suit.children[1].children[0].geometry)
assert.ok(renderer.shadowMap.needsUpdate)
const initial=body.position.y
const boot=body.children[2].children[0].children[0]
const leg=body.children[2].rotation.z
const footY=()=>{body.updateMatrixWorld(true);return new T.Box3().setFromObject(boot,true).min.y}
approx(footY(),0,.012)
key('w');frame(18)
assert.notEqual(body.children[2].rotation.z,leg)
const firstWalk=2.78-2.78**2/36,firstRun=4.7-1.92**2/36
frame(42);approx(cam.getPosition()[1],40-firstWalk)
assert.ok(marks.count>=2)
key('Shift');frame(60)
approx(cam.getPosition()[1],40-firstWalk-firstRun)
const start=cam.getPosition()[1],beforeJump=marks.count
key(' ');frame();up(' ');up('w');up('Shift')
frame(67)
assert.ok(body.position.y-initial>1.03&&body.position.y-initial<1.08)
approx(cam.getPosition()[1],start-4.7*68/60)
assert.equal(marks.count,beforeJump)
frame(74)
assert.equal(marks.count,beforeJump+2)
assert.equal(sounds.filter(k=>k==='land').length,1)
frame(60);approx(footY(),0,.012)
key('c');up('c');frame()
assert.ok(!cam.thirdPerson&&!body.visible)
approx(camera.position.y,1.67)
const [x,z]=cam.getPosition()
approx(camera.position.z,z)
cam.changePerspective();frame()
assert.ok(body.visible&&camera.position.z>z+3.4&&camera.position.x>x+.75)
// A wall behind the operator shortens the boom, then switches to helmet.
obstacles.push([x+1.1,z+3.8,1]);frame()
assert.ok(camera.position.z<z+2.6&&body.visible)
obstacles[0][0]=x;obstacles[0][1]=z+1.45;frame()
assert.ok(!body.visible);approx(camera.position.z,z)
obstacles.length=0;frame(90);assert.ok(body.visible)
const pos=cam.getPosition()
key('v');up('v');frame()
assert.ok(cam.mode==='overview'&&body.visible)
const center=cam.framing
key('d');frame(60);up('d')
assert.notDeepEqual(center,cam.framing)
assert.deepEqual(pos,cam.getPosition())
cam.photo();frame()
assert.equal(cam.mode,'orbit')
const altitude=cam.droneHeight
cam.lift(5);frame();assert.ok(cam.droneHeight>altitude+4)
key('PageDown');frame(60);up('PageDown');assert.ok(cam.droneHeight<altitude+1)
key('d');frame(60);up('d')
assert.notDeepEqual(pos,cam.getPosition())
cam.exitPhoto();frame();assert.equal(cam.mode,'overview')
key('v');up('v');frame()
assert.equal(cam.mode,'suit')
assert.deepEqual(pos,cam.getPosition())
inputs.pad.onpointerdown({pointerId:1,clientX:45,clientY:12});frame(60);inputs.pad.onlostpointercapture()
approx(cam.getPosition()[1],pos[1]-firstWalk)
inputs.pad.onpointerdown({pointerId:1,clientX:45,clientY:0});frame(60);inputs.pad.onlostpointercapture()
approx(cam.getPosition()[1],pos[1]-firstWalk-firstRun)
cam.zoom(-1);frame();assert.ok(!cam.thirdPerson)
cam.zoom(.5);frame();assert.ok(cam.thirdPerson)
cam.pickupView();frame()
assert.deepEqual(cam.getPosition(),[-1.38,9.3])
cam.carryView();frame()
assert.deepEqual(cam.getPosition(),[1.55,10.75])
cam.drive();frame()
assert.equal(body.visible,false)
for(let n=0;n<3;n++){
 const was=cam.viewName()
 key('c');up('c');frame()
 assert.notEqual(cam.viewName(),was)
}
cam.resetRover();assert.equal(marks.count,0)
console.log('EVA rig, boot contact, gait, lunar arc, suit cameras, drone altitude and recall, touch, cell run and vehicle views passed')

// The same camera controller must handle both generations of v2 saves.
const free=openColony()
const previous=validate(snapshot(free,cam,-1))
assert(!previous.rover.vehicle)
cam.swapRover('clv')
assert.equal(cam.roverName,'CLV-1')
assert(!crew.car.visible&&clv.visible)
cam.changeView();cam.changeView();frame()
assert.equal(cam.viewName(),'Driver')
cam.lights()
assert(cam.rover.lamps)
const newer=validate(snapshot(free,cam,-1))
assert.equal(newer.rover.vehicle,'clv')
cam.resetRover(true)
assert.equal(cam.rover.vehicle,'clv')
cam.home(true);cam.restoreRover(previous.rover)
assert(crew.car.visible&&!clv.visible)
assert.equal(cam.roverName,'Lunar Cruiser')
cam.restoreRover(newer.rover);cam.drive();frame()
assert.equal(cam.roverName,'CLV-1')
assert(cam.rover.lamps)
cam.swapRover('heavy');frame()
assert.equal(cam.viewName(),'Chase')
assert(crew.car.visible&&!clv.visible)
console.log('Motor pool • both v2 formats, recovery, active rig, cameras and lights passed')
