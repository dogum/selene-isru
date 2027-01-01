// Integration runs use the public shift controls, fixed simulation step and
// normal v2 save codec. No free charge or stock is injected during a run.
import assert from 'node:assert/strict'
import {STEP} from './sim.js'
import {openColony} from './sandbox.js'
import {operate,construct,load,unload,dispatch} from './occupation.js'
import {setLine,running} from './circuits.js'
import {fleet,vehicle,transit,direct,program,limit} from './fleet.js'
import {assign} from './robots.js'
import {next,order,stages,trained} from './quarry.js'
import {buildUnit,clearance,approve,available,trajectory,launch} from './industry.js'
import {snapshot,validate} from './saves.js'

const cam={mode:'orbit',rover:{x:6.7,z:12.9},getPosition:()=>[0,0]}
const resume=s=>validate(snapshot(s,cam,-1)).sim
const close=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' != '+y)
const run=(s,seconds)=>{for(let n=0;n<Math.round(seconds/STEP);n++)operate(s)}
function until(s,predicate,max=180){
 for(let i=0;i<max/STEP;i++){
  if(predicate(s.o))return
  operate(s)
 }
 assert.fail('Timed out at '+s.o.t+' s')
}
// Exported pallets are already included in crates. The two counters for
// inbound freight must never include starting stores or one another.
function account(o){
 close(o.raw+o.crate+1.2*o.crates+o.refined,10.2+o.manual+o.delivered)
 close(o.fuel+o.spent,o.refined)
 assert(o.fuel>=0&&o.fuel<=18&&o.raw>=0&&o.raw<=limit+1e-7)
 assert.equal(o.trips,(o.loads||0)+(o.second?.loads||0))
}
{
 let s=resume(openColony()),o=s.o
 assert(s.started&&s.won&&s.sandbox&&o.free)
 assert.equal(o.sites.filter(f=>f.well).length,2)
 assert.equal(running(o,'battery'),2);assert.equal(running(o,'water'),1);assert.equal(running(o,'relay'),1)
 assert.equal(o.trips+o.manual+o.delivered+o.flights,0);account(o)
 // The campaign still requires a player haul before unlocking dispatch.
 o.free=false
 assert(!dispatch(o,0)&&!direct(o,1,1))
 assert(load(o,0));assert(!load(o,1));close(o.cargo,2.7);close(o.sites[0].stock,.3)
 s=resume(s);o=s.o
 assert(unload(o)&&!unload(o));close(o.manual,2.7);close(o.delivered,0);account(o)
 assert(dispatch(o,0));assert(!dispatch(o,1))
 until(s,o=>o.leg==='back')
 assert(o.pending>=1.2&&o.pending<=2.7)
 const pending=o.pending
 s=resume(s);o=s.o
 assert(direct(o,0,1));assert.equal(o.route,0);assert.equal(o.next,1)
 until(s,o=>o.trips===1)
 close(o.delivered,pending);close(o.manual,2.7);close(o.pending,0);assert.equal(o.route,1);account(o)
}
{
 let s=openColony(),o=s.o
 assert(!direct(o,1,2)&&!direct(o,2,0))
 assert(!program(o,0,100,10)&&!program(o,0,-55,-13)&&!program(o,2,100,10))
 assert(program(o,0,-100,40)&&program(o,1,50,110))
 assert(direct(o,0,0)&&direct(o,1,1))
 run(s,10)
 const positions=fleet(o).map((v,i)=>transit(vehicle(o,i)))
 assert(positions.every(p=>Number.isFinite(p.x+p.z+p.yaw+p.length)))
 assert(program(o,0,-100,30)&&program(o,1,70,110))
 // Edits made in motion do not teleport freight or change a loaded route.
 for(const i of [0,1])assert.deepEqual(transit(vehicle(o,i)),positions[i])
 const radio=o.buildings.find(b=>b.kind==='relay')
 assert(setLine(s,radio,'dc',[],true));run(s,2)
 assert(o.noLink)
 for(const i of [0,1])assert.deepEqual(transit(vehicle(o,i)),positions[i])
 assert(setLine(s,radio,'dc',[]))
 until(s,o=>o.pending>0&&o.second.pending>0)
 s=resume(s);o=s.o
 const expected=o.pending+o.second.pending
 o.second.hold=true
 const at=o.second.freight
 run(s,2);close(o.second.freight,at);o.second.hold=false
 until(s,o=>o.trips===2)
 assert.equal(o.loads,1);assert.equal(o.second.loads,1);close(o.delivered,expected);account(o)
 run(s,2)
 assert(fleet(o).every(v=>v.wait&&v.freight===0))
}
{
 const s=openColony(),o=s.o
 assert(direct(o,0,0)&&direct(o,1,0))
 run(s,1)
 assert(o.freight>0&&!o.second.freight&&o.second.wait)
 until(s,o=>o.trips===1)
 run(s,1);assert(o.second.freight>0&&!o.freight)
 until(s,o=>o.trips===2)
 account(o)
}
{
 const s=openColony(),o=s.o
 assert(load(o,0)&&direct(o,0,0));o.full=true
 run(s,90)
 assert(o.freight===1&&o.leg==='out'&&!o.pending&&o.wait)
 until(s,o=>o.leg==='back')
 close(o.pending,2.7)
 // The daylight condition only blocks departure. It cannot maroon a load.
 o.day=true
 until(s,o=>o.trips===1)
 assert(o.shadow);run(s,1);assert(!o.freight&&o.wait)
 until(s,o=>!o.shadow);run(s,1)
 assert(o.freight>0);close(o.delivered,2.7);account(o)
}
{
 // Two departing crawlers reserve 2.7 kg each. Manual delivery accepts only
 // the unreserved capacity and leaves the rest aboard the Cruiser.
 let s=openColony(),o=s.o
 assert(load(o,1));assert(direct(o,0,0)&&direct(o,1,1))
 run(s,1)
 assert(unload(o));close(o.manual,.6);close(o.cargo,2.1)
 assert(!unload(o));account(o)
 until(s,o=>o.pending>0&&o.second.pending>0)
 s=resume(s);o=s.o
 // The partially depleted east bore has produced a smaller load.
 assert(o.second.pending>=1.2&&o.second.pending<2.7)
 const room=limit-o.raw-o.pending-o.second.pending
 assert(room>0&&room<o.cargo);assert(unload(o))
 close(o.manual,.6+room);close(o.cargo,2.1-room)
 until(s,o=>o.trips===2)
 assert(!unload(o));close(o.raw,limit);account(o)
 o.order=true
 until(s,o=>limit-o.raw>o.cargo)
 assert(unload(o));close(o.cargo,0);close(o.manual,2.7);account(o)
}
{
 // One conserved batch through mining, power loss, worker pickup and
 // fabrication. Neither a checkpoint nor an outage can repeat the smelt.
 let s=openColony()
 const start=s.o.components
 assert(assign(s.o,0,'metal'));s.o.machine=true
 let energy=0
 for(const task of ['dig','dig','haul','tip','smelt','back']){
  const q=s.o.quarry
  assert.equal(next(q),task);assert(order(q,task)&&!order(q,task))
  const [,seconds,kw]=stages[task]
  energy+=kw*seconds/60
  if(task==='smelt'){
   run(s,13)
   const radio=s.o.buildings.find(b=>b.kind==='relay')
   assert(setLine(s,radio,'dc',[],true))
   const progress=q.u
   run(s,4);close(q.u,progress);assert.equal(q.batch,160)
   assert(setLine(s,radio,'dc',[]));s=resume(s)
  }
  until(s,o=>!o.quarry.job)
  close(s.o.quarry.kWh,energy)
 }
 assert(trained(s.o.quarry));assert.equal(s.o.quarry.used,160)
 assert.equal(s.o.slag,120);assert.equal(20*s.o.ingots+s.o.slag,160)
 until(s,o=>o.bots[0].carry);s=resume(s)
 until(s,o=>o.casting);s=resume(s)
 until(s,o=>o.built===2,400)
 const o=s.o
 assert.equal(o.ingots+o.metal+o.casting,0);assert.equal(o.bots[0].done,2)
 assert.equal(o.components,start+2);assert.equal(20*o.built+o.slag+o.quarry.bank,1280)
}
{
 const s=openColony(),o=s.o
 assert(clearance(s)&&!approve(s))
 assert(buildUnit(o,'annex',true)&&o.west&&!buildUnit(o,'annex'))
 assert(approve(s)&&!approve(s))
 const radio=o.buildings.find(b=>b.kind==='relay')
 assert(setLine(s,radio,'dc',[],true))
 run(s,33)
 assert(!o.rotation&&o.crew===2&&clearance(s))
}
{
 // After powered take-off, verify the unpowered vertical acceleration,
 // stationary transfer at the remote pad and symmetric return.
 close(trajectory(0).y,0);close(trajectory(68).x,0)
 close(trajectory(10).y-2*trajectory(11).y+trajectory(12).y,-1.62)
 for(let t=0;t<=34;t+=.25){
  const a=trajectory(t),b=trajectory(68-t)
  assert(a.y>=-1e-9&&a.x>=0&&a.x<=Math.hypot(93,135)+1e-8)
  close(a.x,b.x);close(a.y,b.y)
  if(t>=28){close(a.x,Math.hypot(93,135));close(a.y,0);assert(!a.burn)}
 }
}
for(const industrial of [false,true]){
 let s=openColony(),o=s.o
 assert(buildUnit(o,'annex'));assert(approve(s))
 if(industrial){
  assert(buildUnit(o,'refinery')&&buildUnit(o,'pad'));assert.equal(o.components,0)
  assert(!launch(o,'feed'))
  assert(construct(s,'solar',-32,2,0))
  assert(direct(o,0,0)&&direct(o,1,1))

 }
 run(s,15);s=resume(s)
 until(s,o=>o.crew===4,20)
 assert(!approve(s))
 if(industrial)s.o.order=s.o.crack=true
 const air=s.o.consumed,water=s.o.drunk
 let minBattery=Infinity,refining=0,launched=false,checked=false
 for(let i=0;i<1200/STEP;i++){
  operate(s);o=s.o
  minBattery=Math.min(s.battery,minBattery)
  refining+=o.refineryKW*STEP/60
  if(industrial&&!launched&&o.fuel>=9&&available(o)){
   const pallets=available(o),fuel=o.fuel
   assert(!launch(o,'invalid'));assert(launch(o,'feed'));assert(!launch(o,'feed'))
   close(o.fuel,fuel-9);assert.equal(available(o),pallets-1)
   launched=true
  }
  if(o.flight?.t>34&&!checked){
   assert.equal(o.flights,0);assert.equal(o.metal,0)
   checked=true;s=resume(s);o=s.o
  }
  if(i%600===0)account(o)
 }
 close(o.consumed-air,1200*.00117*2);close(o.drunk-water,1200*.00325*2)
 assert.equal(o.fullNights,3);assert.equal(o.blackouts,0);close(o.cut,0);close(o.stability,100)
 assert(minBattery>0);account(o)
 if(industrial){
  assert(checked&&o.flights===1&&o.exported===1&&!o.flight)
  assert.equal(o.metal,2);close(o.spent,9);close(o.refined,27)
  close(refining,150);assert(o.loads&&o.second.loads)
 }
 console.log('Four crew · '+(industrial?'industry + west array':'starter power')+' · 1200 s · minimum '+minBattery.toFixed(2)+' kWh · 3 clean shadows')
}
console.log('Automation: manual and dual freight, programs, power holds, alloy logistics, transfer, fuel, flight, v2 saves and mass accounting passed')
{
 // One pallet buffers the next flight. Excess ice remains available for
 // electrolysis. A committed load must arrive exactly once through a reload.
 let s=openColony(),o=s.o
 assert(buildUnit(o,'refinery')&&buildUnit(o,'pad'))
 o.order=o.crack=o.single=true;o.repeatFlight='stores'
 run(s,130)
 assert.equal(o.crates,1);close(o.crate,0);assert(!o.flight)
 until(s,o=>o.flight,320)
 assert.equal(o.flight.id,'stores')
 assert.equal(o.exported,1);close(o.spent,9);account(o)
 s=resume(s);o=s.o;o.repeatFlight=''
 run(s,69);assert.equal(o.flights,1);assert.equal(o.emergency,4)
 account(o)
 console.log('Stored pallet rule, automatic launch, cancellation and single receipt passed.')
}
