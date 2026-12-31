import assert from 'node:assert/strict'
import * as T from 'three'
import {crewStep,crewCards} from './crew-day.js'
import {watchStep} from './life.js'
import {freshVisit} from './ridge-snapshot.js'
import {yardBodies} from './solids.js'
import {hits} from './shapes.js'
import {skyAt} from './site-clock.js'
import {workerTools} from './robots.js'
import {layoutRig} from './layout-rig.js'
import {makeMotorRig} from './motor-rigs.js'

// Exercise the same roster in isolation from the four-hour freight soak.
// Hold a real UT at each end of a round trip, plus a dusty worker at its
// rack. A rider, an inspection and a cleaning each need physical contact.
const s=freshVisit().sim,o=s.o
const v=o.motors.units.utility
Object.assign(v,{x:v.dropoff.x,z:v.dropoff.z,speed:0,service:.5,mode:'auto',repeat:true})
const b=o.bots[0],[x,z]=workerTools.berth(b.id,o)
Object.assign(b,{x,z,dust:.48,rolling:false,mode:'dock'})
const steps=7200,dt=.1,bodies=yardBodies(o)
let rides=0,stopped=false
const seen=new Set()
for(let i=0;i<steps;i++){
 o.t+=dt
 const sun=skyAt(o.moon.site,o.t,o)
 if(o.shadow&&!sun.phase)o.cycles++
 o.shadow=sun.phase
 watchStep(s,dt,()=>1)
 crewStep(o,dt)
 for(const p of o.watch.people){
  if(p.task==='truck'&&!p.ride){
   const bay=[v.dropoff,v.pickup].find(q=>Math.hypot(p.goal.x-q.x,p.goal.z-q.z)<5)
   assert(bay&&Math.abs(p.goal.z-bay.z)>3,'Wait outside the east–west docking lane')
  }
  if(p.ride){
   assert.equal(p.ride,'utility')
   assert.equal(v.passenger,p.name)
   assert.equal(p.x,v.x)
   assert.equal(p.z,v.z)
   if(rides++===0){
    v.speed=3;v.service=0
    // The ride must survive a save, with no reference to a scene rig.
    o.watch=structuredClone(o.watch)
   }else if(rides>=40&&!stopped){
    stopped=true
    Object.assign(v,{x:v.pickup.x,z:v.pickup.z,speed:0,service:.5})
   }
   continue
  }
  if(p.inside){
   const h=o.layout.items.find(b=>b.id===p.home)
   assert(Math.hypot(h.x-p.x,h.z-p.z)<10,p.name+' reached a door')
   seen.add(p.status)
  }else if(i%10===0){
   const collision=bodies.find(b=>hits(b,p.x,p.z))
   assert(!collision,p.name+' in '+collision?.[3]+' @ '+[p.x,p.z])
  }
 }
}
const team=o.watch.people
assert.deepEqual(team.map(p=>p.name),['Reyes','Park','Imani','Costa'])
assert(rides>=40&&team[2].rides>0)
assert(team.every(p=>p.checks>0),'All four inspected equipment')
assert(seen.has('Eating')&&seen.has('Sleeping'))
assert(team.every(p=>p.naps>0&&p.meals>0),JSON.stringify(team.map(p=>[p.name,p.status,p.meals,p.naps])))
assert.equal(o.life.meals,4)
assert(team[1].fixes&&b.dust<.48)
const cards=[{instance:team[0].home,actions:[],details:''}]
crewCards(o,()=>{},cards)
assert.match(cards[0].details,/Reyes/)
assert.match(cards[0].details,/Park/)

// Field lights and windows dim at dawn. No directional lamps per building.
const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:8})},{get:(obj,key)=>obj[key]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const ut=makeMotorRig('utility')
ut.update({...v,passenger:team[2].name})
const seat=ut.root.getObjectByName('UT-01 • passenger')
assert(seat.visible)
ut.update({...v,passenger:''})
assert(!seat.visible)
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
const rig=layoutRig({scene,camera,height:()=>0})
const first=o.layout.items.find(b=>b.kind==='home'),bay=o.layout.items.find(b=>b.kind==='greenhouse')
const local={moon:o.moon,layout:{items:[first,bay]},buildings:[],flow:{links:[]},t:0}
camera.position.set(first.x,2,first.z+6)
rig.update(local)
local.t=229
assert(skyAt(o.moon.site,local.t,o).phase)
rig.update(local)
assert(scene.getObjectByName('Bay lights')?.visible)
assert(scene.getObjectByName('Light on soil')?.visible)
local.t=0
rig.update(local)
assert(!scene.getObjectByName('Bay lights').visible)
console.log('Meridian crew · inspections, UT passenger, brush service, meals, sleep, lights',team.map(p=>p.name+' '+p.checks).join(', '))
