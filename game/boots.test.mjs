import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expedition} from './assets.js'
import {walker} from './hero.js'
import {boots} from './boots.js'
import {annexBodies,cabinBlock} from './annex.js'
const near=(x,y,e=1e-6)=>assert(abs(x-y)<e,x+' != '+y)
const {abs,hypot}=Math

function rig(x=0,z=0,obstacles=[],height=()=>0){
 const eye={x,z},sounds=[],world={height,obstacles:()=>obstacles}
 const blocked=(x,z,h,all,extra)=>extra.some(([u,v,r,p])=>p?.annex?cabinBlock(p,x,z):hypot(x-u,z-v)<r+.23)
 const control=boots(world,eye,blocked,()=>obstacles.find(b=>b[3]?.annex)?.[3],{event:e=>sounds.push(e)})
 const tick=(dt,dx=0,dz=0,run=false)=>control.step(dt,dx*dt,dz*dt,run,0,0,true)
 function finish(){
  let count=0
  while(control.destination&&count<5000){
   tick(1/30)
   assert(!blocked(eye.x,eye.z,0,false,obstacles))
   count++
  }
  assert(count<5000)
 }
 return {control,eye,tick,sounds,finish}
}

// The same input should cover the same distance at the two hardware
// extremes, with no extra speed from high-frequency keyboard repeats.
for(const hz of [15,30,60,144]){
 const {control,eye,tick,sounds}=rig()
 for(let n=0;n<hz;n++)tick(1/hz,0,-1)
 near(eye.z,-2.78+2.78**2/36)
 for(let n=0;n<hz;n++)tick(1/hz,0,-1,true)
 near(eye.z,-2.78+2.78**2/36-4.7+1.92**2/36)
 control.jump();control.jump()
 const z=eye.z
 for(let n=0;n<hz;n++)tick(1/hz,1)
 near(eye.z,z-4.7);near(eye.x,0);near(control.hip,1.85-.81)
 assert(!control.send(6,8));control.cancel()
 for(let n=0;n<hz*2;n++)tick(1/hz)
 near(control.hip,0);near(eye.y,1.67)
 assert.deepEqual(sounds,['jump','land'])
}
{
 const {tick,eye,control}=rig()
 tick(.1,1);near(eye.x,.09)
 tick(.1);near(eye.x,.1575)
 tick(.1);near(eye.x,.1575);assert(!control.moving)
 tick(.1,1);control.cancel();tick(.1);near(eye.x,.2475)
}
{
 const {tick,eye,control,sounds}=rig(0,0,[],(x,z)=>.06*z)
 tick(.25,0,-1);control.jump();tick(.5)
 near(eye.y,1.67+.06*(-2.78*.25+2.78**2/36)+1.85*.5-.81*.25)
 for(let n=0;n<90;n++)tick(1/30)
 assert.deepEqual(sounds,['jump','land'])
 near(eye.y,1.67+.06*eye.z)
}
// Off-grid goals, an occupied point, a manually interrupted walk,
// a barrier installed after departure, and both Annex airlocks.
{
 const obstacles=[[0,0,1],[0,-3,2],[0,3,2],[4,0,1]]
 const {control,eye,tick,finish}=rig(-12.64,-.34,obstacles)
 assert(!control.send(0,0));assert(!control.send(0,216));assert(!control.send(NaN,1))
 assert(control.send(12.12,.34));assert.deepEqual(control.destination,{x:12.12,z:.34})
 finish()
 near(eye.x,12.12);near(eye.z,.34)
 tick(.2);assert(!control.moving)
 assert(control.send(20,0));tick(.2);tick(.2,0,1);assert.equal(control.destination,null)
 assert(control.send(35,2))
 obstacles.push([21,1,3])
 finish();near(eye.x,35);near(eye.z,2)
 assert(control.send(38,4));control.reset(0);tick(.1);assert(!control.destination)
}
for(const west of [false,true]){
 const obstacles=annexBodies({annex:true,west}),site=obstacles[0][3]
 const {control,eye,finish,sounds,tick}=rig(site.x-8,site.z-5,obstacles)
 assert(control.send(site.x,site.z));finish()
 near(eye.x,site.x);near(eye.z,site.z);tick(.1)
 near(eye.y,site.y+1.67);assert(control.onDeck)
 control.jump();assert(!sounds.length)
 assert(control.send(site.x+8,site.z-5));finish()
 near(eye.x,site.x+8);near(eye.z,site.z-5);assert(!control.onDeck)
}
// Check boot contact against the actual articulated mesh. A sprint
// has a float interval between strides. A walk keeps one foot planted.
{
 const previous=globalThis.fetch
 globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
 const crew=await expedition()
 globalThis.fetch=previous
 const scene=new T.Scene(),world={crew,scene,height:()=>0,renderer:{shadowMap:{}}}
 const control=boots(world,{x:0,z:0},()=>false,()=>null,{event(){}},walker(world))
 const body=scene.getObjectByName('EVA • surface operator')
 const soles=[2,4].map(i=>body.children[i].children[0].children[0])
 const bounds=new T.Box3()
 control.reset(0)
 for(const run of [false,true]){
  let flight=0,contacts=0
  for(let i=0;i<90;i++){
   control.step(1/60,0,-1/60,run,0,0,true)
   assert.equal(control.hip,0)
   body.updateMatrixWorld(true)
   const low=Math.min(...soles.map(mesh=>bounds.setFromObject(mesh,true).min.y))
   assert(low>-.022)
   if(low>.08)flight++
   if(low<.01)contacts++
  }
  assert(contacts>10)
  if(run)assert(flight>10)
  else assert(!flight)
 }
}
console.log('Boots • articulated foot contact, lunar bounds, weighted starts and stops, lunar flight, grade changes, mixed-input routing, blocked approaches and airlock paths passed')
