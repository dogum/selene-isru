// Commission Connecting Ridge from bare ground. Save and resume mid-flight,
// then count only work done *after* the visitor takes over.
import assert from 'node:assert/strict'
import {newSite} from './sandbox.js'
import {buildWorks} from './ridge-works.js'
import {startTransit} from './transit.js'
import {recipes,crewDemand} from './recipes.js'
import {operate} from './occupation.js'
import {elevation} from './relief.js'
import {catalogue,byId} from './layout.js'
import {snapshot,validate} from './saves.js'
import {openRun} from './community.js'
import {sendKite} from './industry.js'
import {STEP} from './sim.js'
import {powered,editLink} from './flow.js'
import {factoryAction} from './factory.js'

const fresh=newSite('connecting-ridge',626)
const cam={mode:'walk',getPosition:()=>[0,8],rover:{x:15,z:17}}
const data=buildWorks(fresh)
const seen=new Set(Object.values(data).map(b=>b.kind))
assert.deepEqual(Object.keys(catalogue).filter(k=>!seen.has(k)),[],'New machines need a home')
startTransit(fresh)
openRun(fresh.o,data.earth)
sendKite(fresh.o,data.kite)
const h=(x,z)=>elevation(fresh.o.moon.site,x,z)
function run(state,t){
 for(let i=0;i<Math.round(t/STEP);i++)operate(state,h)
}
run(fresh,19)
const s=validate(snapshot(fresh,cam,-1)).sim,o=s.o
const at=Object.fromEntries(Object.entries(o.visit.ids).map(([k,id])=>[k,byId(o,id)]))
const linkName=e=>[e.from,e.to,e.item].join(' ')
const start=Object.fromEntries(Object.keys(recipes).map(k=>[k,at[k].made||0]))
const before=new Map(o.flow.links.map(e=>[e.id,e.delivered||0]))
const {consumed,drunk,cycles}=o,{orbits,landings}=o.space,assays=at.lab.assays||0
const seconds=1400
run(s,seconds)
const freight=o.flow.links.filter(e=>e.mode!=='power'),power=o.flow.links.filter(e=>e.mode==='power')
assert(o.cycles-cycles>=3)
assert.equal(o.crew,4)
assert(o.life.crops>0&&o.life.meals>0&&!o.life.hunger,'Crew need food from hydroponics')
assert(at.home.slept>0&&at.annex.slept>0,'Shadow shifts need warm bunks')
assert(Math.abs(o.consumed-consumed-2*crewDemand.oxygen*seconds)<1e-6)
assert(Math.abs(o.drunk-drunk-2*crewDemand.water*seconds)<1e-6)
assert(o.space.orbits-orbits>=2&&o.space.landings-landings>=2,'Shuttle must rearm and return')
assert(at.lab.assays>assays&&Number.isFinite(at.lab.result),'No ilmenite measurement')
assert.deepEqual(Object.keys(start).filter(k=>!(at[k].made>start[k])),[],'No output since arrival')
assert.equal(o.flow.links.length,before.size)
assert.deepEqual(freight.filter(e=>!(e.delivered>before.get(e.id))).map(linkName),[],'No deliveries since arrival')
assert.deepEqual(power.filter(e=>e.rate!==1||!powered(o,e.to)).map(linkName),[],'Dark lines')
assert(at.trade.trades>0&&o.flights>0)
assert(o.loads>0&&o.second.loads>0,'Both cargo crawlers must complete the valley run')
assert(o.bots.slice(0,2).every(b=>b.done>0),'A worker never finished the route')
for(const v of Object.values(o.motors.units))assert(v.cycles>0,v.kind+' never completed a trip')
validate(snapshot(s,cam,-1))
console.log('Ridge visit ·',seen.size,'kinds ·',Object.keys(start).length,'recipes ·',freight.length,'freight lines ·',power.length,'live cables ·',o.cycles-cycles,'shadows ·',o.space.landings-landings,'landings')
editLink(o,o.visit.feeder,'toggle')
assert(!powered(o,at.cut.id)&&powered(o,at.home.id),'Field depends on long feeder')
editLink(o,o.visit.feeder,'toggle')
assert(powered(o,at.cut.id))
factoryAction(s,'study.'+at.lab.id+'.assay')
assert.equal(at.lab.assaying,false)
