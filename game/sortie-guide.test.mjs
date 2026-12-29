import assert from 'node:assert/strict'
import * as T from 'three'
import {openColony} from './sandbox.js'
import {controls} from './view.js'
import {plans} from './occupation.js'
import {dock,bots} from './robots.js'
import {region} from './region.js'
import {motorState} from './motor-line.js'
import {snapshot,validate} from './saves.js'
import {stations} from './stations.js'
import {activeSortie,sortieGoal,stepSortie,takeTrip,trips} from './sorties.js'
import {fieldLabels,layoutLabels,projectLabel} from './overview-labels.js'

// Exercise the actual on-foot planner against the starter hardware and
// landed machines. No mock proximity, instant movement or simulated pickups.
globalThis.innerWidth=1600
globalThis.innerHeight=900
globalThis.window={addEventListener(){}}
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})}),body:{dataset:{}},addEventListener(){}}
globalThis.matchMedia=()=>({matches:false})
const stage={},pad={firstElementChild:{style:{}}}
let s=openColony()
motorState(s.o);bots(s.o);region(s.o)
const camera=new T.PerspectiveCamera(42,16/9,.07,1300)
const world={camera,height:()=>0,scene:new T.Scene(),crew:{car:new T.Group()},renderer:{shadowMap:{}},
 objects:Array.from({length:7},()=>({root:{visible:true}})),
 obstacles:()=>[dock,[30,-23,5.5],[-9,18,3.9],
  ...s.o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r])]}
world.scene.add(world.crew.car)
const cam=controls(world,k=>({stage,pad})[k],{event(){}})
cam.spawn()
// An interrupted walk can be retried. A cancelled request can't be
// replayed or clear another destination.
assert.ok(takeTrip(s.o,0))
const pending=sortieGoal(s,cam)
assert.equal(stepSortie(s,{mode:'suit',getPosition:cam.getPosition,walkNear:()=>false},pending.cmd),'blocked')
assert.equal(stepSortie(s,cam,pending.cmd),'walking')
assert.equal(cam.hiking,true)
assert.equal(stepSortie(s,cam,'abort'),'aborted')
assert.equal(cam.hiking,false)
assert.equal(stepSortie(s,cam,pending.cmd),false)
assert.ok(takeTrip(s.o,0))
assert.equal(stepSortie(s,{mode:'overview',getPosition:cam.getPosition,destination:{x:0,z:20},
 cancelWalk(){assert.fail('Unrelated route was cancelled')}},'abort'),'aborted')
for(const [id,trip] of trips.entries()){
 assert.ok(takeTrip(s.o,id))
 assert.equal(activeSortie({...s,story:{chapter:6}}),false)
 assert.equal(activeSortie({...s,story:{chapter:7}}),true)
 for(const [leg,[x,z,name]] of [trip.from,trip.to].entries()){
  const goal=sortieGoal(s,cam)
  assert.equal(goal.label,'Walk to '+name)
  const items=stations(s,cam,world)
  const marked=items.filter(p=>p.objective)
  assert.equal(marked.length,1)
  assert.equal(marked[0].actions[0].cmd,goal.cmd)
  assert.equal(marked[0].actions[0].label,goal.label)
  // Turn completely away from the handoff. The gold objective and action
  // must still make it through projection, edge clamping and label layout.
  const [u,v]=cam.getPosition()
  camera.position.set(u,1.25,v)
  camera.lookAt(2*u-x,1.25,2*v-z);camera.updateMatrixWorld()
  const points=fieldLabels(s,cam,{items},14,camera,world.height)
   .filter(p=>projectLabel(p,new T.Vector3(p.x,1.25,p.z),camera,1600,900))
  const label=layoutLabels(points,1600,900,14,t=>t.length*8)[0]
  assert.ok(Number.isFinite(label.bearing))
  assert.equal(label.warning,(leg?'Deliver ':'Pick up ')+trip.item)
  assert.equal(label.name,name)
  assert.equal(stepSortie(s,cam,'reach'),false)
  if(!leg){
   cam.ascend()
   const mapGoal=fieldLabels(s,cam,{items:stations(s,cam,world)},8,camera,world.height).find(p=>p.objective)
   assert.deepEqual([mapGoal.x,mapGoal.z],[x,z])
  }
  assert.equal(stepSortie(s,cam,goal.cmd),'walking')
  for(let i=0;i<1800&&cam.hiking;i++)cam.update(1/30)
  assert.equal(cam.hiking,false)
  assert.equal(stepSortie(s,cam,goal.cmd),false)
  cam.ascend()
  const back=sortieGoal(s,cam)
  assert.equal(back.label,'Return to boots')
  assert.equal(stepSortie(s,cam,back.cmd),'boots')
  const near=sortieGoal(s,cam)
  assert.equal(near.label,label.warning)
  assert.equal(stepSortie(s,cam,near.cmd),leg?'done':'picked')
  const saved=validate(snapshot(s,cam,0))
  s=saved.sim;cam.restore(saved,true)
  assert.equal(activeSortie(s),!leg)
  assert.equal(stepSortie(s,cam,near.cmd),false)
 }
 assert.equal(takeTrip(s.o,id),false)
}
assert.deepEqual(s.o.eva.done,[0,1,2])
console.log('Sorties passed · six marked handoffs, edge bearings, routes, cancellation, Overview, range checks and reloads')
