import assert from 'node:assert/strict'
import {newSite} from './sandbox.js'
import {placeBuilding,allBuildings} from './layout.js'
import {stock,transfer,connect} from './flow.js'
import {queueRecipe} from './factory.js'
import {nextJob} from './tender.js'
import {yard,shipOrder,spaceStep} from './spaceport.js'
import {designer} from './flight-console.js'
import {movers,yardBodies} from './solids.js'
import {hits} from './shapes.js'

const s=newSite('connecting-ridge',626),o=s.o
const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:7,z:16}}
function build(kind,x,z){
 assert.equal(placeBuilding(s,{kind,x,z},cam,()=>0),'')
 return allBuildings(o).find(b=>b.x===x&&b.z===z)
}
const pad=build('pad',-46,-40),solar=build('solar',-20,-22)
const cell=build('assembly',-12,-40),tank=build('fuelTank',-20,-52),store=build('warehouse',-27,-40)
for(const b of [pad,cell,tank,store])assert.equal(connect(o,solar.id,b.id,'power'),'')
const a=yard(o,pad),order=(...args)=>shipOrder(o,pad.id,...args)
o.growth={}
o.factory.research={}
order('plan','scout')
assert.match(order('stack','lines'),/flight hardware/i)
assert.match(designer(o,pad),/flight hardware/i)
assert(!a.order)
o.factory.research.flight=true
assert.match(order('stack','truck'),/stage in an assembly/i)
// Place real inputs in an existing cell. The vehicle may not run the batch.
cell.recipe='stage';cell.off=false
for(const [k,v] of Object.entries({section:2,engine:1,frames:1}))transfer(o,cell.id,k,v)
queueRecipe(o,cell,(_b,_kw,_time,_block,done)=>done())
assert.equal(stock(o,cell.id,'stage'),1)
order('stack','truck')
assert.equal(nextJob(o,pad).k,'stage')
const steps=n=>{
 for(let j=0;j<n*10;j++){
  o.t+=.1
  spaceStep(o,.1,()=>1)
  const t=a.truck
  if(!t)continue
  assert(movers(o).some(v=>v[4].actor===t))
  assert(!yardBodies(o).some(v=>hits(v,t.x,t.z,1.48)),'Tender clipped equipment')
 }
}
steps(90)
assert.equal(pad.storage.stage,1,a.note)
assert.equal(stock(o,cell.id,'stage'),0)
assert.match(a.note,/Controls/)
assert.equal(a.progress,0)
assert.equal(o.factory.made.electronics,undefined)
assert.deepEqual(o.factory.research,{flight:true})
// The next arrival makes another pickup possible. Before the truck arrives
// a belt delivers the last controller. Do not collect the second one.
transfer(o,store.id,'electronics',1)
steps(1.2)
assert.equal(a.truck?.op.k,'electronics')
transfer(o,pad.id,'electronics',1)
steps(24)
assert.equal(stock(o,store.id,'electronics'),1)
assert.equal(stock(o,pad.id,'electronics'),1)
assert.equal(o.factory.made.propellant,undefined)
transfer(o,tank.id,'propellant',72)
steps(45)
assert.equal(stock(o,pad.id,'propellant'),72,a.note)
assert.equal(stock(o,tank.id,'propellant'),0)
transfer(o,tank.id,'propellant',38)
steps(45)
assert.equal(a.progress,1,a.note)
assert.equal(stock(o,pad.id,'propellant'),0)
assert.equal(o.factory.used.stage,1)
order('launch','proof')
steps(14)
order('fly','auto')
steps(200)
assert.equal(o.space.orbits,1)
console.log('Campaign tender · launch gates, supplied stage, no research or crafting, concurrent delivery, clear runs, split fuel delivery, probe in orbit')
