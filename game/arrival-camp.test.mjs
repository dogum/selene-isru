// Actual photographs and hardware are optional in CI. Use the browser's
// serialized pilot, full 3D suits, survey heights and unscaled STEP here.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {newArrival,approachStep,skipApproach,exitPose,argoPad} from './arrival-camp.js'
import {landingRig} from './arrival-rig.js'
import {arrivalWindow} from './arrival-window.js'
import {expedition} from './assets.js'
import {elevation} from './relief.js'
import {sites} from './site-clock.js'
import {STEP} from './sim.js'
import {manifest,hulls} from './camp-kit.js'

const original=globalThis.fetch
globalThis.fetch=async src=>new Response(readFileSync('dist/'+src))
const crew=await expedition()
globalThis.fetch=original
crew.suit.visible=false // The original EVA actor is hidden on a real survey.
const copy=q=>JSON.parse(JSON.stringify(q))
for(const site of Object.keys(sites)){
 const h=(x,z)=>elevation(site,x,z)
 const c=newArrival(site),scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1.8,.07,7200)
 manifest(c,site)
 const o={camp:c,layout:{items:[]},buildings:[],t:0}
 const rig=landingRig(scene,camera,h,crew,c)
 const sight=arrivalWindow(scene,camera,h)
 const skip=skipApproach(copy(c),h)
 let frame=0,checkpoint
 while(c.stage==='descent'&&frame++<180/STEP){
  approachStep(c,STEP,h)
  const f=c.flight
  if(frame===Math.round(75/STEP))checkpoint=copy(c)
  if(frame%30)continue
  const cue=sight.aim(f,false)
  assert(camera.position.y>h(f.x,f.z))
  if(f.t>=10&&f.t<80)assert(Math.abs(cue.x)<.75&&Math.abs(cue.y)<.55&&cue.z<1,'window cue left sight')
  const downCue=sight.aim(f,true)
  if(f.t>=80)assert(Math.abs(downCue.x)<.16&&Math.abs(downCue.y)<.16)
 }
 assert.equal(c.stage,'ladder')
 assert.equal(c.flight.rough,false)
 assert.deepEqual(c.flight,skip.flight)
 const resumed=skipApproach(copy(checkpoint),h)
 assert.deepEqual(resumed.flight,c.flight)
 assert.deepEqual(exitPose(resumed),exitPose(c))
 // Move the target off cross-range. Continue and skip agree on the
 // physical point of contact, including real terrain under the new legs.
 checkpoint.flight.manual=true
 for(let i=0;i<135;i++)approachStep(checkpoint,STEP,h,{x:1,z:.3})
 const manual=skipApproach(copy(checkpoint),h)
 const f=manual.flight
 assert(f.x>9&&f.z>2)
 assert.equal(f.alt,h(f.x,f.z))
 const [x,z]=exitPose(manual)
 for(const [u,v,r] of hulls(manual))assert(Math.hypot(x-u,z-v)>r+.2)
 // Pause and reverse the ladder. Every authored rung projects inside the
 // camera with the helmet and boots on screen in both aspect ratios.
 sight.hide()
 for(let i=0;i<180;i++)approachStep(c,STEP,h,{climb:1})
 const half=c.rung
 for(let i=0;i<60;i++)approachStep(c,STEP,h)
 assert.equal(c.rung,half)
 for(let i=0;i<60;i++)approachStep(c,STEP,h,{climb:-1})
 assert(c.rung<half)
 for(const aspect of [1.8,.59]){
  camera.aspect=aspect
  for(let j=0;j<20;j++){
   c.rung=j/20;rig.update(o)
   const suit=scene.getObjectByName('EVA • egress')
   assert(suit.visible)
   suit.updateWorldMatrix(true,true)
   suit.traverse(g=>assert(g.matrixWorld.elements.every(Number.isFinite)))
   for(const y of [-.1,1.73]){
    const p=suit.position.clone();p.y+=y;p.project(camera)
    assert(Math.abs(p.x)<.8&&Math.abs(p.y)<.92&&p.z<1)
   }
  }
 }
 c.climbing=true
 for(let i=0;i<60;i++)approachStep(c,STEP,h)
 assert.equal(c.stage,'boots');rig.update(o)
 assert(!scene.getObjectByName('EVA • egress').visible)
 assert.equal(rig.pilot.site.position.y,h(c.flight.x,c.flight.z)+.38)
 for(const [i,hold] of rig.cargo.entries()){
  const ship=c.cargo[i]
  camera.position.set(ship.x,h(ship.x,ship.z)+1.66,ship.z+7.2)
  assert.equal(hold.packs.length,ship.packs.length)
  assert(!hold.drawer.visible)
  ship.open=true;rig.update(o)
  o.t+=2;rig.update(o)
  assert(hold.drawer.visible&&hold.drawer.position.z>1.3)
  assert(hold.doors.every(g=>Math.abs(g.position.x)>2.4))
  for(const [j,p] of ship.packs.entries()){
   const box=hold.packs[j]
   assert(box.visible)
   if(p.kind==='robot')assert.match(box.name,/ORBIT/)
   p.taken=true;rig.update(o)
   assert(!box.visible)
  }
 }
 o.layout.items.push({kind:'home',x:-20,z:12,yaw:0,mobile:true,rate:1})
 c.argo=27;rig.update(o)
 assert(rig.argo.ship.position.y>0)
 c.argo=28;rig.update(o)
 assert.equal(rig.argo.ship.position.y,0)
 assert.equal(rig.argo.site.position.y,h(argoPad.x,argoPad.z)+.38)
 c.argo=34;rig.update(o)
 assert.equal(rig.argo.walkers.filter(q=>q.body.visible).length,3)
 camera.position.set(-20,3,15);c.argo=100;rig.update(o)
 for(const {body} of rig.argo.walkers){
  const p=body.getWorldPosition(new T.Vector3())
  assert(body.visible&&Math.hypot(p.x+20,p.z-12)<6)
 }
 rig.dispose()
 assert(!scene.getObjectByName('First landing • ships'))
}
console.log('First landing • 2 survey sites, saved guidance & manual stick, ladder optics, manifests, Argo crew passed')
