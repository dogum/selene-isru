import assert from 'node:assert/strict'
import {firstLanding} from './camp.js'
import {operate} from './occupation.js'
import {dayLength} from './site-clock.js'
import {STEP} from './sim.js'
import {snapshot,validate} from './saves.js'
import {available,layoutOrder,placeBuilding,suggestSite,allBuildings,removeBuilding,undo} from './layout.js'
import {buildingBill} from './factory-cost.js'
import {newSite} from './sandbox.js'
import {known} from './progression.js'
import {elevation} from './relief.js'
import {connect} from './flow.js'

const site='connecting-ridge',h=(x,z)=>elevation(site,x,z)
const {sim:s,rover}=firstLanding(site,true,626),o=s.o
const cam={mode:'suit',getPosition:()=>[o.camp.feet.x,o.camp.feet.z],rover}
const copy=()=>validate(snapshot(s,cam,-1)).sim
const old=JSON.parse(snapshot(s,cam,-1))
old.sim.o.factory.research={salvage:true,cryo:true}
assert.deepEqual(validate(JSON.stringify(old)).sim.o.factory.research,{})
assert.equal(o.camp.freightCredit,55)
for(let i=0;i<Math.ceil((dayLength+.3)/STEP);i++)operate(s,h)
assert(o.life.morning)
assert.equal(o.growth.credits,55)
assert.deepEqual(o.factory.research,{})
assert.equal(o.layout.freeBuild,false)
assert.equal(o.growth.crates.solar,2)
assert.equal(o.growth.crates.home,1)
assert(!known(o,'reactor')&&!available(s,'smelter')&&!available(s,'pad'))
assert(layoutOrder(s,'free',{},cam,h));assert(!o.layout.freeBuild)
function drop(kind,x,z){
 const p=suggestSite(s,{kind,x,z},cam,h)
 assert(p,kind)
 return placeBuilding(s,p,cam,h)
}
assert.equal(drop('solar',30,30),'')
const b=o.buildings.at(-1)
assert.equal(o.growth.crates.solar,1)
assert.equal(removeBuilding(s,b.id),'')
assert.equal(o.growth.crates.solar,2)
assert.equal(undo(s,cam,h),'')
assert.equal(o.growth.crates.solar,1)
assert.equal(drop('solar',45,40),'')
assert.equal(o.growth.crates.solar,0)
assert.match(drop('solar',50,50),/Need/)
assert.equal(drop('home',42,28),'')
assert.equal(connect(o,b.id,o.layout.items.at(-1).id,'power','power'),'')
assert.equal(o.factory.reels,11)
assert.equal(copy().o.growth.crates.solar,0)
assert.deepEqual(copy().o.growth.earned,o.growth.earned)
const archived=JSON.parse(snapshot(s,cam,-1))
delete archived.sim.o.growth
archived.sim.o.layout.freeBuild=true
archived.sim.o.factory.research={salvage:true}
const opened=validate(JSON.stringify(archived)).sim.o
assert(opened.growth.legacy&&opened.factory.research.salvage)
assert.deepEqual(allBuildings(opened).map(b=>b.id),allBuildings(o).map(b=>b.id))
assert.deepEqual(opened.flow.links[0].deck,o.flow.links[0].deck)
const sandbox=newSite(site,626)
assert(available(sandbox,'pad'))
assert.deepEqual(buildingBill(sandbox,'reactor'),{})
console.log('Sunrise · no equipment, research or money minted · cases and cable receipts survive undo and reload · 3.1 and free build protected')
