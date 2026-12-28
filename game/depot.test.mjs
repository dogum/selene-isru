import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {STEP} from './sim.js'
import {openColony} from './sandbox.js'
import {available,loadContract,depotState,exchange,abandon,north,resupply} from './depot.js'
import {launch,buildUnit,flightPose} from './industry.js'
import {operate,load,camp,plans} from './occupation.js'
import {chassis} from './rover.js'
import {terrainHeight} from './landscape.js'
import {validate,snapshot} from './saves.js'
import {dock,extension} from './robots.js'
import {depotObstacles} from './depot-rig.js'
import {worksBodies} from './works.js'
import {powerObstacles} from './authority.js'
import {exclusion} from './quarry.js'
import {startField} from './ridge.js'
const run=(s,n)=>{for(let i=0;i<Math.round(n/STEP);i++)operate(s)}
const restore=(sim,r)=>validate(snapshot(sim,{mode:'drive',rover:r,getPosition:()=>[r.x,r.z]},5)).sim
const home={...camp,speed:0}
const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const height=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),grid)
let min=Infinity
for(let t=0;t<=68;t+=.05){
 const p=flightPose(t,height)
 min=Math.min(min,p.y-height(p.x,p.z))
}
assert(min>1.2,'Kite terrain clearance '+min)
for(const speed of [8.5,10/3.6]){
 let sim=openColony(),o=sim.o
 o.single=o.order=true;run(sim,71);assert.equal(available(o),1)
 const {s:r,step}=chassis(height,speed)
 const extra=[dock,extension,...depotObstacles,...exclusion,...worksBodies({line:{store:true,belt:true}}),
  ...powerObstacles({authority:{hub:true,solar:true,fission:true}}),[55,-30,3.6],[58,-10,5.7],[-9,18,3.9],[30,-23,5.5],
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r])]
 assert(!loadContract(o,{...r,speed:2},'feed'))
 assert(loadContract(o,r,'feed'))
 assert.equal(available(o),0);assert(!exchange(o,r));assert(!load(o,0));assert(!startField(o,r,camp))
 assert.equal(o.depot.stock.feed,2)
 for(const goal of [north,camp]){
  r.autopilot={...goal,stand:goal===north?2:0}
  for(let i=0;i<20500&&r.autopilot;i++)step(1/90,0,0,false,extra)
  assert(!r.autopilot&&Math.hypot(goal.x-r.x,goal.z-r.z)<9,'Approach '+goal.name+' at '+r.x+','+r.z)
  sim=restore(sim,r);o=sim.o
  assert(exchange(o,r));assert(!exchange(o,r))
  assert.equal(o.exported,1)
 }
 assert.equal(o.depot.hauls,1);assert.equal(o.metal,2)
}
{
 const s=openColony(),o=s.o
 assert(buildUnit(o,'refinery')&&buildUnit(o,'pad'))
 const prior=o.parts;o.crates=5;o.fuel=18
 assert(loadContract(o,home,'spares'))
 assert(launch(o,'spares'));assert.equal(o.depot.stock.spares,1)
 run(s,69);assert.equal(o.parts,prior+4)
 assert(launch(o,'spares'));run(s,69)
 assert.equal(o.parts,prior+8);assert.equal(o.depot.stock.spares,0)
 assert(abandon(o));assert.equal(o.depot.stock.spares,1)
 assert(loadContract(o,home,'spares'))
 assert(exchange(o,{...north,speed:0}))
 assert(abandon(o));assert.equal(o.parts,prior+8)
 assert.equal(available(o),2)
 for(let j=0;j<10;j++)resupply(o,300)
 assert.equal(o.depot.stock.spares,3)
 // Restore a flight from before the depot existed.
 const legacy=openColony();legacy.o.flight={id:'stores',t:39}
 const old=restore(legacy,home)
 run(old,30)
 assert.equal(old.o.emergency,4);assert.equal(depotState(old.o).stock.stores,2)
}
console.log('North Depot · both rover round trips, stock, tow, competing bookings, legacy flight and '+min.toFixed(2)+' m min clearance')
