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

const s=newSite('connecting-ridge',626),{o}=s
const works=buildWorks(s)
startTransit(s)
const power=()=>1,log=()=>{}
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
for(let i=0;i<14000;i++){
 logistics(o,.1,log)
 robotStep(s,.1,power,true,log)
 carryStep(s)
 civilStep(o,.1,power,true,log)
 motorStep(o,height,.1,power,true,log,{},20)
}
checkCivil(o.civil);checkMotors(o)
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
