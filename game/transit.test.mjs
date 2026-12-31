// Exercise the actual chassis, autonomous jobs and manual handoffs on the
// release layout. Isolate mobile loads from factory power here so route
// regressions do not need a full multi-watch production soak to diagnose.
import assert from 'node:assert/strict'
import {buildWorks} from './ridge-works.js'
import {startTransit} from './transit.js'
import {serviceBays,motorState,motorStep,motorOrder,checkMotors,motorObstacles} from './motor-line.js'
import {robotStep} from './robots.js'
import {carryStep} from './carry.js'
import {logistics} from './fleet.js'
import {civilStep,checkCivil} from './civil.js'
import {newSite} from './sandbox.js'
import {elevation,ticks} from './relief.js'
import {terrainWorks} from './groundworks.js'
import {linkTake,linkRelease} from './crew-link.js'
import {take,release,legacyPose} from './takeover.js'
import {stations} from './stations.js'
import {chassis} from './rover.js'
import {regionStep,checkRegion} from './region.js'
import {communityOrder} from './community.js'
import {industryStep,sendKite} from './industry.js'
import {snapshot,validate} from './saves.js'
import {byId} from './layout.js'
import {transfer,stepFlow} from './flow.js'
import {shipOrder} from './spaceport.js'

const s=newSite('connecting-ridge',626),{o}=s
const works=buildWorks(s)
startTransit(s)
const power=()=>1,log=()=>{}
{
 // While ORBIT is walking, a belt fills the last press slot. Return
 // loaded, wait at the rack and retry without taking a second ingot.
 const retry=structuredClone(s),a=retry.o,b=a.bots[1]
 const source=byId(a,works.freight.id),press=byId(a,works.frame.id)
 const run=until=>{
  for(let n=0;n<4000&&!until();n++){robotStep(retry,.1,power,true,log);carryStep(retry)}
  assert(until(),b.status)
 }
 const start=source.storage.metal
 run(()=>b.mode==='drop')
 assert.equal(source.storage.metal,start-1)
 transfer(a,press.id,'metal',8)
 run(()=>b.mode==='dock')
 assert.equal(b.parcel.amount,1)
 assert.equal(b.done,0)
 transfer(a,press.id,'metal',-1)
 run(()=>b.done===1)
 assert.equal(press.storage.metal,8)
 assert.equal(source.storage.metal,start-1)
}
{
 // The automatic route must pay for a real flight, wait for both fuel
 // and cargo, and remember its chosen pad even while a save is closed.
 const first=structuredClone(s),padID=works.kite.id
 const pad=byId(first.o,padID)
 assert.equal(first.o.kitePad,padID)
 assert.equal(sendKite(first.o,pad),'')
 const data=snapshot(first,{mode:'suit',rover:{x:16,z:0},getPosition:()=>[0,8]},-1)
 const saved=validate(data).sim,a=saved.o,b=byId(a,padID)
 const step=()=>{a.t++;industryStep(saved,1,power,true,log)}
 for(let n=0;n<68;n++)step()
 assert.equal(a.flights,1)
 assert.equal(b.storage.metal,2)
 assert.equal(a.flight,null)
 for(let n=68;n<900;n++)step()
 assert.equal(a.flight,null,'Empty pad must wait for ice')
 assert.equal(transfer(a,padID,'ice',1.2),1.2)
 step()
 assert.equal(a.flight.origin.id,padID)
 assert.equal(a.spent,18)
 assert.equal(b.storage.propellant,0)
 assert.equal(b.storage.ice,0)
 const cancel='local.'+padID+'.kite'
 assert.match(communityOrder(a,cancel),/off/)
 for(let n=0;n<68;n++)step()
 assert.equal(a.flights,2)
 assert.equal(b.storage.metal,4)
 assert.equal(transfer(a,padID,'ice',1.2),1.2)
 a.t+=900;step()
 assert.equal(a.flight,null)
 assert.match(communityOrder(a,cancel),/Repeat/)
 step()
 assert.equal(a.flight,null,'Fuel interlock')
 assert.equal(transfer(a,padID,'propellant',9),9)
 step()
 assert.equal(a.flight.origin.id,padID)
}
{
 // A single pad can handle the regular hopper and still fill a larger
 // orbital order. It only draws beyond the Kite reserve on demand.
 const copy=structuredClone(s),a=copy.o,b=byId(a,works.kite.id)
 const flow=()=>{for(let i=0;i<250;i++)stepFlow(a,.1)}
 flow()
 assert.equal(b.storage.propellant,18)
 shipOrder(a,b.id,'stack','local')
 assert(b.ship.order.propellant>18)
 flow()
 assert(b.storage.propellant>18)
}
const base=Object.assign((x,z)=>elevation(o.moon.site,x,z),{grid:ticks})
const height=Object.assign(terrainWorks(base),{moon:o.moon,route:()=>o.civil.route})
height.bindCivil(o.civil)
const obstacles=motorObstacles(o)
for(const [name,speed] of [['Cruiser',8.5],['CLV-1',10/3.6]]){
 const car=chassis(height,speed),camp={x:22,z:0}
 Object.assign(car.s,camp,{yaw:0})
 for(const p of [o.sites[0],camp]){
  car.s.autopilot={x:p.x,z:p.z}
  for(let i=0;i<90*550&&car.s.autopilot;i++)car.step(1/90,0,0,false,obstacles)
  assert(Math.hypot(car.s.x-p.x,car.s.z-p.z)<5.8,name+' stopped at '+car.s.x+', '+car.s.z)
 }
 assert(car.s.km>1.8)
 console.log(name,'Frost Hollow out and back',car.s.km.toFixed(2),'km')
}
for(const id of ['crawler','crawler2','miner','grader']){
 assert(take(o,id))
 const pose=legacyPose(o,id,height)
 assert(Number.isFinite(pose.x+pose.z))
 assert(release(o,id))
}
for(const id of ['orbit1','orbit2']){
 assert(linkTake(o,id));assert(linkRelease(o,id))
}
const m=motorState(o)
for(const id of Object.keys(m.units)){
 assert(motorOrder(o,id,'manual'));assert(motorOrder(o,id,'dispatch'))
}
assert.equal(serviceBays(o).store.id,works.freight.id)
assert.equal(serviceBays(o).north.id,works.trade.id)
const cards=stations(s,{mode:'overview',rover:{x:16,z:0}})
for(const [key,bay] of [['exchangeBay','north'],['storeBay','store'],['homePump','home'],['northPump','ballast']]){
 const station=cards.find(c=>c.id===key),p=serviceBays(o)[bay]
 assert.deepEqual([station.x,station.z],[p.x,p.z])
}
for(const b of o.layout.items.filter(b=>b.kind==='miner')){
 const card=cards.find(c=>c.id==='unit'+b.id)
 assert(card.actions.some(a=>a.cmd==='motors.enter.miner:'+b.id))
 m.minerId=b.id
 assert.equal(legacyPose(o,'miner',height).x,b.x)
}
const p=o.region,d=p.districts[0],spares=o.parts
assert.equal(p.freezer,works.warehouse.id)
assert(p.lanes[d.id].auto&&d.maintenance)
// This drive-only fixture has no supply clock. Stage a real shipment
// at Tern so both porters can withdraw cargo and make a complete trip.
for(const item of ['electronics','seals'])assert.equal(transfer(o,works.earth.id,item,2),2)
d.gridKW=24
for(let i=0;i<18000;i++){
 o.t+=.1
 logistics(o,.1,log)
 robotStep(s,.1,power,true,log)
 carryStep(s)
 civilStep(o,.1,power,true,log)
 motorStep(o,height,.1,power,true,log,{},20)
 regionStep(o,.1,power,log,0,log)
}
checkCivil(o.civil);checkMotors(o);checkRegion(o)
assert(m.dug>18000&&m.units.digger.face.x!==115,'Move to a real new face')
assert(p.received>=80&&p.sent>=1&&d.repairs>=1,'Collect field water and service the filter')
assert.equal(o.parts,spares,'Use locally fabricated kits first')
assert(m.units.utility.repeat||m.units.utility.trip?.resume,'Resume pallet service after field duty')
const freeze='local.'+p.freezer+'.freeze',before=p.feed
assert(before>0)
assert.match(communityOrder(o,freeze),/stays/)
assert.equal(transfer(o,works.warehouse.id,'ice',-1),-1)
const ice=works.warehouse.storage.ice
regionStep(o,.1,power,log,0,log)
assert.equal(p.feed,before)
assert.match(communityOrder(o,freeze),/Freeze/)
regionStep(o,.1,()=>0,log,0,log)
assert.equal(p.feed,before,'No power, no freezing')
regionStep(o,.1,power,log,0,log)
assert(Math.abs(p.feed-before-.005)<1e-8)
assert(Math.abs(works.warehouse.storage.ice-ice-.005)<1e-8)
checkRegion(o)
assert(o.civil.done>=2)
for(const v of Object.values(m.units))assert(v.cycles>0,v.kind+' '+v.hold)
for(const b of o.bots)assert(b.done>0,b.status)
assert(o.loads&&o.second.loads)
assert(m.traded>=2&&m.tipped>0&&m.pumped>=400)
console.log('Ridge dispatch',o.trips,'crawlers,',m.traded,'ingots,',m.tipped,'L grading,',m.pumped,'L heat, ORBIT',o.bots.map(b=>b.done))
for(const id of ['connecting-ridge','apollo-17']){
 const {o}=newSite(id,12),m=motorState(o)
 assert(motorOrder(o,'tanker','dispatch'))
 motorStep(o,()=>0,.1,power,true,log)
 assert.match(m.units.tanker.hold,/exchange/)
 o.layout.items.push({kind:'exchange',id:'local',x:-90,z:150});o.layout.rev++
 assert.equal(serviceBays(o).ballast.id,'local')
 assert(m.units.tanker.pickup.x<0)
}
