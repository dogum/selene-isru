import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {performance} from 'node:perf_hooks'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {initial} from './sim.js'
import {begin,operate,camp,construct,survey,dispatch,transit} from './occupation.js'
import {snapshot,validate} from './saves.js'
import {ridge,terminal,startField,drain,near,swap,aimAt,strength,capture,fileReport,range,yieldRate} from './ridge.js'
import {chassis,expeditionDrive} from './rover.js'
import {frontier} from './frontier.js'
const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),grid)
const shell=readFileSync('dist/index.html','utf8')
for(const id of ['driveLight','driveCam','kph','bearing','radar','navhud','benchmark'])assert.ok(shell.includes('id="'+id+'"'),id)
const base=[[30,-23,5.5],[-9,18,3.9],[13,-10,2.1],[18,8,2.5],[-19,10,2],[-24,-9,1.65],...ridge.map(p=>[p.x,p.z,p.r])]
const getSim=()=>{
 const s=Object.assign(initial(),{started:true,won:true,oxygen:.96,solar:true,deploy:1,buffer:5,made:5})
 begin(s)
 for(const [i,k] of ['battery','water','relay','solar'].entries())assert.ok(construct(s,k,...base[i+2].slice(0,2),0))
 Object.assign(s.o,{crew:2,landing:26,t:187,manual:1,order:true})
 s.battery=s.cap
 survey(s.o,0);assert.ok(construct(s,'well',-96,58,0))
 s.o.sites[0].stock=3;dispatch(s.o,0)
 return s
}
const aim=aimAt({...ridge[0],rise:h(2,-12)+6.8-h(-142,-89)-7.71})
assert.ok(aim[0]>=75&&aim[0]<=158&&aim[1]>=-6&&aim[1]<=8)
assert.equal(strength(aim,...aim),100)
assert.ok(strength(aim,75,-6)<90)
let motion=0,ms=0
for(const deep of [false,true])for(const dt of [1/60,.36]){
 let s=getSim(),c=chassis(h),o=s.o
 assert.ok(!startField(o,{...c.s,speed:2},camp))
 assert.ok(startField(o,c.s,camp))
 assert.ok(!startField(o,c.s,camp))
 let ticks=0,shadowFrames=0
 function travel(dest){
  c.s.autopilot={x:dest.x,z:dest.z,...(dest.r?{stand:2}:{})}
  for(let j=0;j<120/dt&&c.s.autopilot;j++){
   const now=performance.now()
   const steps=Math.ceil(dt*90)
   for(let i=0;i<steps;i++)c.step(dt/steps,0,0,false,base)
   drain(o,c.s,h)
   ticks+=dt*60
   while(ticks>=1){operate(s);ticks--}
   if(s.shade>.5&&c.s.speed>1&&transit(o)&&!o.noLink)shadowFrames++
   ms+=performance.now()-now;motion++
   if(j===11){
    const saved=validate(snapshot(s,{mode:'drive',rover:c.s,getPosition:()=>[c.s.x,c.s.z]},3))
    s=saved.sim;o=s.o;c=chassis(h);c.restore(saved.rover)
    assert.equal(c.s.autopilot?.stand,dest.r?2:undefined)
   }
  }
  assert.ok(range(c.s,dest)<8,dest.name+' approach failed '+c.s.x+' '+c.s.z)
 }
 if(deep){
  travel(ridge[1]);assert.ok(near(c.s,1));assert.ok(swap(o,c.s));assert.ok(!swap(o,c.s))
 }
 travel(ridge[0])
 assert.ok(near(c.s,0));assert.ok(!swap(o,c.s))
 assert.equal(o.field.wh>=200,deep)
 const parts=o.parts,pack=o.field.wh
 assert.ok(!capture(o,c.s,camp,100,0))
 assert.ok(!capture(o,c.s,terminal,89,0))
 if(!deep)assert.ok(!capture(o,c.s,terminal,100,1))
 assert.ok(capture(o,c.s,terminal,100,Number(deep)))
 assert.ok(!capture(o,c.s,terminal,100,0));assert.ok(!fileReport(o,c.s,camp))
 travel(camp);assert.ok(shadowFrames>0)
 assert.ok(fileReport(o,c.s,camp));assert.ok(!fileReport(o,c.s,camp))
 assert.equal(o.parts,parts+(deep?0:3))
 assert.equal(yieldRate(o,o.sites[0]),.0032*4.8*(deep?1.25:1))
 console.log(deep?'Sun Gate':'Direct',dt.toFixed(3)+' s/frame',pack.toFixed(1)+' Wh on arrival',shadowFrames+' moving frames in shadow with freight')
}
console.log(motion+' coupled steps in '+ms.toFixed(1)+' ms, CPU only')
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})}
const scene=new T.Scene(),car=new T.Group(),camera=new T.PerspectiveCamera()
scene.add(car)
const draw=frontier(scene,h)
draw(getSim().o,8)
const driver=expeditionDrive({scene,crew:{car},height:h,camera,renderer:{shadowMap:{}},obstacles:()=>base})
driver.change();driver.change();driver.lights()
driver.run(.1,0,0,false)
assert.equal(driver.view,'Cabin');assert.equal(car.visible,false)
assert.equal(scene.children.filter(c=>c.isSpotLight&&c.intensity>0).length,2)
scene.updateMatrixWorld()
scene.traverse(obj=>{
 assert.ok(obj.matrixWorld.elements.every(Number.isFinite))
 if(obj.isMesh){obj.geometry.computeBoundingSphere();assert.ok(Number.isFinite(obj.geometry.boundingSphere.radius))}
})
driver.stop();assert.ok(car.visible)
console.log('Cockpit, work lamps, HUD bindings and Faraday geometry passed')
import {surface} from './assets.js'
const {ground}=surface(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),Array.from({length:5},()=>new T.Texture()))
let totals=[]
for(const [x,z] of [[0,0],[-82,-55],[-142,-89],[137,-80]]){
 camera.position.set(x,h(x,z)+2,z);ground.userData.cull(camera,true)
 const count=ground.children.filter(n=>n.isInstancedMesh&&n.visible).reduce((s,n)=>s+n.count,0)
 assert.ok(count>100&&count<12000)
 totals.push(count)
}
console.log('Local surface partitions passed',totals)
// Approach both sides of the service pedestal with the real EVA controls.
import {controls} from './view.js'
const events={},inputs={stage:{},pad:{firstElementChild:{style:{}}}}
globalThis.document.body={dataset:{}}
globalThis.matchMedia=()=>({matches:false})
globalThis.window={addEventListener:(k,fn)=>events[k]=fn}
globalThis.innerWidth=1360;globalThis.innerHeight=930
const rig=new T.Group();scene.add(rig)
const controlsUnderTest=controls({height:h,camera,crew:{car:rig},obstacles:()=>base,renderer:{shadowMap:{}},objects:[]},k=>inputs[k],{event(){}})
for(const viaGate of [false,true]){
 const chassisUnderTest=chassis(h)
 for(const dest of viaGate?[ridge[1],ridge[0]]:[ridge[0]]){
  chassisUnderTest.s.autopilot={x:dest.x,z:dest.z,stand:2}
  for(let n=0;chassisUnderTest.s.autopilot&&n<9000;n++)chassisUnderTest.step(1/90,0,0,false,base)
  assert.ok(range(chassisUnderTest.s,dest)<8)
 }
 const c=controlsUnderTest
 c.restoreRover(chassisUnderTest.s);c.drive();c.dismountAt(terminal)
 const dist=()=>{const [x,z]=c.getPosition();return range({x,z},terminal)}
 assert.ok(c.mode==='suit')
 const start=dist()
 events.keydown({key:'w'})
 for(let t=0;t<240&&dist()>3.8;t++)c.update(1/60)
 events.keyup({key:'w'})
 assert.ok(dist()<=3.8)
 console.log('On-foot access from '+(viaGate?'Sun Gate':'direct approach')+' passed, '+start.toFixed(1)+' m to console on exit.')
}
