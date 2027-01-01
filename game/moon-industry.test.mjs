import {newSite} from './sandbox.js'
import {placeBuilding,allBuildings} from './layout.js'
import {nodes,links,connect,editLink} from './flow.js'
import {profile} from './route-rig.js'
import {surveyAt,coreSample,assay} from './geology.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {elevation,ticks} from './relief.js'
import {terrainWorks} from './groundworks.js'
import {vertex} from './ground-cell.js'
const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:7,z:16}}

import assert from 'node:assert/strict'
import {snapshot,validate} from './saves.js'
import {siteRecipe} from './ore.js'
import {recipes} from './recipes.js'
import {ore,extract,oreHint} from './geology.js'
import {readings} from './production.js'
import {carryOrder} from './carry.js'
import {stations} from './stations.js'
import {direct,logistics} from './fleet.js'

const close=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' != '+y)
function run(s,seconds){
 const h=(x,z)=>elevation(s.o.moon.site,x,z)
 for(let i=0;i<Math.round(seconds/STEP);i++)operate(s,h)
}
function play(site){
 const s=newSite(site,626),o=s.o,h=(x,z)=>elevation(site,x,z)
 const build=(kind,x,z)=>{
  const msg=placeBuilding(s,{kind,x,z},cam,h)
  assert.equal(msg,'',kind+' · '+msg)
  return allBuildings(o).find(b=>b.x===x&&b.z===z)
 }
 const join=(a,b,mode,item='',points=[])=>{
  assert.equal(connect(o,a.id,b.id,mode,item,1,points),'')
  return links(o).at(-1)
 }
 assert.equal(nodes(o).length,0)
 assert.equal(assay(o,960,0).grade,null)
 assert.equal(assay(o,960,0).high,null)
 surveyAt(o,960,0)
 assert.equal(assay(o,960,0).grade,null)
 const wings=build('solar',-35,-20)
 build('solar',-35,-28)
 build('solar',-35,-36)
 const store=build('battery',-35,-44)
 // The same survey strategy. Decide the factory from available ranges.
 if(assay(o,960,0).low>0){
  const mine=build('miner',946,0),water=build('water',955,-10),shade=build('solar',947,9)
  assert.match(oreHint(o,mine),/Survey/)
  join(mine,water,'power')
  join(mine,water,'belt','ice')
  run(s,30)
  assert(s.gen>20&&store.charge>0)
  assert.equal(shade.kw,0)
  assert.equal(mine.why,'No power')
  assert.equal(assay(o,960,0).grade,null)
  const wire=join(wings,mine,'power','power',[[240,-40],[720,-15]])
  assert(wire.length>950)
  const path=wire.deck.map(([x,z,rise])=>({x,z,rise}))
  const shape=profile(path,'power',Object.assign(h,{moon:o.moon}))
  assert(shape.sections.length>700)
  checkCable(shape,h)
  run(s,120)
  const sample=assay(o,960,0)
  assert(sample.drilled&&sample.grade>=sample.low&&sample.grade<=sample.high)
  assert(water.storage.water>1)
  assert.equal(shade.kw,0)
  assert.match(oreHint(o,mine),/Core/)
  const copy=validate(snapshot(s,cam,-1)).sim
  run(copy,4);run(s,4)
  assert.deepEqual(copy.o.factory,o.factory)
  close(copy.battery,s.battery)
  const left=ore(o,mine).remaining
  editLink(o,wire.id,'toggle');run(s,15)
  close(ore(o,mine).remaining,left)
  assert.equal(mine.why,'No power','A dark array should not supply the load')
  assert(wings.kw>0)
  coreSample(o,960,0)
  assert(o.cargo>0&&o.cargo<=2.7)
  close(ore(o,mine).remaining+o.cargo,left)
  assert(assay(o,960,0).grade===o.sites[0].grade)
  console.log(site,'·',sample.grade+'% ice ·',wire.length.toFixed(0)+' m cable ·',water.storage.water.toFixed(2)+' L · open circuit stopped the harvester')
  return 'water'
 }
 assert.equal(assay(o,960,0).high,0)
 assert.equal(o.cargo,0)
 assert.match(coreSample(o,960,0),/Dry mare/)
 assert.equal(o.cargo,0)
 const drill=build('drill',-26,-20),mill=build('smelter',-19,-20),press=build('press',-12,-20),rack=build('warehouse',-5,-20)
 surveyAt(o,drill.x,drill.z,'drill')
 join(drill,mill,'belt','soil')
 join(mill,press,'belt','metal')
 join(press,rack,'belt','frames')
 run(s,150)
 const sample=assay(o,drill.x,drill.z,'drill')
 assert(sample.grade>=9.1&&sample.grade<=18.3)
 assert.equal(mill.soilGrade,sample.grade)
 assert(rack.storage.frames>=3)
 assert(o.factory.made.oxygen>80)
 const article=siteRecipe(o,recipes.mre,mill.soilGrade)
 close(article.inputs.soil,article.outputs.slag+20+article.outputs.oxygen)
 close(article.inputs.soil*.242,article.outputs.oxygen)
 const ledger=readings(o).find(q=>q.key==='soil')
 close(o.factory.made.soil-o.factory.used.soil,ledger.at+ledger.moving)
 const copy=validate(snapshot(s,cam,-1)).sim
 run(copy,30);run(s,30)
 assert.deepEqual(copy.o.factory,o.factory)
 assert.deepEqual(copy.o.flow,o.flow)
 console.log(site,'·',sample.grade+'% ilmenite ·',rack.storage.frames+' frames in warehouse · blended soil mass conserved')
 return 'frames'
}
assert.equal(play('connecting-ridge'),'water')
assert.equal(play('apollo-17'),'frames')
{
 const s=newSite('apollo-17',626),o=s.o
 const h=(x,z)=>elevation(o.moon.site,x,z)
 for(const [kind,x] of [['solar',-35],['drill',-26],['warehouse',-12]]){
  assert.equal(placeBuilding(s,{kind,x,z:-20},cam,h),'')
 }
 run(s,20)
 const [drill,rack]=o.layout.items
 const suit={mode:'suit',getPosition:()=>[drill.x,drill.z+3]}
 assert.match(carryOrder(s,'carry:take:'+drill.id+':soil',suit),/Carrying/)
 assert.equal(o.handCargo.grade,drill.soilGrade)
 suit.getPosition=()=>[rack.x,rack.z+3]
 assert.match(carryOrder(s,'carry:drop:'+rack.id+':soil',suit),/Delivered/)
 close(rack.soilGrade,drill.soilGrade)
 assert.equal(rack.storage.soil,20)
 const lean=siteRecipe(o,recipes.sort,9.1)
 const rich=siteRecipe(o,recipes.sort,18.3)
 assert(rich.outputs.concentrate>lean.outputs.concentrate*2)
 close(100,lean.outputs.slag+lean.outputs.concentrate)
 const field={kind:'miner',storage:{},x:960,z:0}
 assert(!extract(o,field,.045))
 assert.match(ore(o,field).why,/Dry mare/)
}

{
 const site='connecting-ridge'
 const s=newSite(site,626),o=s.o,h=(x,z)=>elevation(site,x,z)
 surveyAt(o,960,0)
 for(const [kind,x,z] of [['solar',-35,-20],['solar',-35,-28],['solar',-35,-36],
   ['fieldSolar',940,-20],['fieldDrill',950,-20],['fieldPlant',972,-20],['fieldTank',981,-20]]){
  assert.equal(placeBuilding(s,{kind,x,z},cam,h),'')
 }
 const rig=o.layout.items.find(b=>b.kind==='fieldDrill'),d=o.region.districts[0]
 run(s,5)
 assert.equal(d.produced,0)
 assert.match(d.alert,/Permanent shadow/)
 assert.equal(connect(o,o.buildings[0].id,rig.id,'power'),'')
 run(s,45)
 assert(d.produced>28&&d.gridKW>0)
 close(s.draw,d.gridKW)
 close(d.initial-d.deposit,d.produced+d.tailings+d.items.find(a=>a.kind==='drill').storage.ice)
 const copy=validate(snapshot(s,cam,-1)).sim
 close(copy.o.region.districts[0].produced,d.produced)
 editLink(o,links(o).at(-1).id,'toggle')
 const litres=d.produced
 run(s,15)
 close(d.produced,litres)
 assert.equal(d.gridKW,0)
}
{
 const site='connecting-ridge',s=newSite(site,626),o=s.o,h=(x,z)=>elevation(site,x,z)
 surveyAt(o,960,0)
 for(const [kind,x,z] of [['solar',945,-11],['water',955,-12],['battery',956,-19],['relay',950,-19],
   ['miner',1000,0],['well',948,5],['solar',-30,-20],['relay',-21,-20]]){
  assert.equal(placeBuilding(s,{kind,x,z},cam,h),'')
 }
 run(s,1)
 const cards=stations(s,cam,{height:h})
 const card=id=>cards.find(a=>a.id===id)
 assert.equal(card('built0').status,'In shadow')
 assert.equal(card('built1').status,'Needs ice')
 assert.equal(card('built1').actions[0].label,'Lay belt')
 assert.equal(card('built2').status,'Flat battery')
 assert.equal(card('built3').status,'No power')
 assert.equal(card('built6').status,'Connected')
 assert.doesNotMatch(card('unitu5').reason,/Hab 01/)
 assert(!card('built1').actions.some(a=>/Release hose|Isolate cable|emergency/.test(a.label)))
 // Exercise actual route and field handoffs. Advance the logistics clock
 // separately here to isolate the transfers from changes in sunlight.
 assert(direct(o,0,0))
 const receive=n=>{
  for(let i=0;i<5000&&o.trips<n;i++)logistics(o,.5,()=>{})
  assert.equal(o.trips,n,o.wait)
  close(o.raw,0)
 }
 receive(1)
 const first=o.delivered
 assert(first>0)
 close(o.moon.cache,first)
 assert.equal(placeBuilding(s,{kind:'warehouse',x:-8,z:18},cam,h),'')
 receive(2)
 const restored=validate(snapshot(s,cam,-1)).sim.o
 close(restored.moon.cache,first)
 close(restored.layout.items.at(-1).storage.ice,restored.delivered-first)
}
function checkCable(path,h){
 for(const a of path.sections){
  for(let i=0;i<=8;i++){
   const t=i/8,x=a.x+t*a.dx,y=a.y+t*a.dy,z=a.z+t*a.dz
   assert(y-h(x,z)>.06,'power centerline crossed a face')
   for(const k of [-.098,.098])assert(y-h(x+k*a.dz/a.step,z-k*a.dx/a.step)>.03,'power tracer buried on a cross slope')
  }
 }
}
for(const site of ['connecting-ridge','apollo-17']){
 const h=Object.assign((x,z)=>elevation(site,x,z),{moon:{site}})
 const lines=[[0,0,960,0],[-1199,-1199,1199,1199],[1199,-1199,-1199,1199],[-1200,600,1200,600],[-100,1199,300,-1199]]
 for(let i=0;i<24;i++)lines.push([Math.sin(i)*1199,Math.cos(i)*1199,Math.cos(i*3+4)*1199,Math.sin(i*3+4)*1199])
 for(const [x,z,q,r] of lines)checkCable(profile([{x,z},{x:q,z:r}],'power',h),h)
 const bank=Object.assign(terrainWorks(Object.assign(h,{grid:ticks})),{moon:{site}})
 const cells={}
 for(const x of [256,257,940,941])for(const z of [-3,-2])cells[vertex(x,z)]=[.21,1,1]
 assert(bank.bindCivil({cells,rev:1}))
 checkCable(profile([{x:-30,z:-2.2},{x:960,z:-2.2}],'power',bank),bank)
}
console.log('Lunar sites · two economies, interrupted power, district imports, soil mixing and 58 long cable profiles passed')
