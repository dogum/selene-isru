// One camp deliberately leaves a single skid on the whole bus. No clock
// jumps, manufactured faults, free provisions or inventory injections.
import assert from 'node:assert/strict'
import {pilot} from './pioneer-pilot.mjs'
import {RIDGE,MARE,dayLength,lightLength,skyAt} from './site-clock.js'
import {opening,winterTrain,advanceSeason,passage,seasonWatch} from './season.js'
import {winterStep,serviceLife,interruptWatch,winterOrder} from './winter.js'
import {stormOrder} from './storms.js'
import {gridOrder,gridReport} from './island-power.js'
import {winterPanel,heatBudget} from './night-desk.js'
import {marketBook,marketOrder} from './market.js'
import {snapshot,validate} from './saves.js'
import {needs} from './life.js'
import {freshVisit} from './ridge-snapshot.js'
import {routeAudit} from './elevation.js'
import {writeFileSync} from 'node:fs'

assert.deepEqual(opening.map(p=>p.span),[384,264])
assert.deepEqual(winterTrain.map(p=>p.span),[168,78,42,600])
assert.deepEqual(winterTrain.slice(1).map((p,i)=>p.offset-winterTrain[i].offset-winterTrain[i].span),[24,90,36])
const v=freshVisit().sim.o
assert.match(winterPanel(v),/Meridian/)
winterOrder(v,'winter.mode.standard')
advanceSeason(v)
assert.equal(passage(v).hour,4178)
assert.equal(v.winter.forecast.at(-1).hour,4251)
const deepTag=Math.round(v.winter.forecast.at(-1).start*100)
assert.match(winterPanel(v,'calendar',deepTag),/Deep winter · 10:00 bunk reserve/)
assert.match(winterPanel(v,'calendar'),/Winter front · 2:48 bunk reserve/)
const cabin={kind:'home'},pump={kind:'water',trace:true,gridPriority:'vital'}
const extra=heatBudget({},{nodes:[cabin,pump],stored:0},600)
assert.equal(extra.need,33.5)
assert.equal(heatBudget(v,gridReport(v)[0],180).gap>=0,true)
for(const tab of ['calendar','power','heat','weather','care'])assert.match(winterPanel(v,tab),/winter\.calendar/)
winterOrder(v,'winter.mode.off')
assert.equal(passage(v),undefined)
const p=pilot(RIDGE),{o,s,unload,place,wire,wait,until,local,at,save,link}=p
unload('robot')
unload('ice')
for(const args of [['solar',14,25],['battery',3,23],['home',12,15],['plant',14,5],['water',21,3],['greenhouse',23,18],['warehouse',21,27]])place(...args)
wire()
until(lightLength-35)
assert.match(local('home','sleep'),/sunlight/)
until(dayLength+1)
const w=o.winter,g=o.growth
assert.equal(o.crew,4)
assert.equal(w.mode,'standard')
assert.equal(g.credits,55)
const old=JSON.parse(snapshot(s,p.cam,-1))
delete old.sim.o.winter
const resumed=validate(JSON.stringify(old)).sim.o
assert(resumed.winter.forecast[1].start-resumed.t>=2580)
assert.equal(resumed.growth.credits,55)
assert.deepEqual(resumed.layout.items.map(b=>b.id),o.layout.items.map(b=>b.id))
for(const site of [RIDGE,MARE]){
 const crossing=w.forecast[1]
 assert(!skyAt(site,crossing.start-10,o).phase)
 assert(skyAt(site,crossing.end-.5,o).phase)
 assert(!skyAt(site,crossing.end,o).phase)
}
function order(...items){
 const why=marketBook(o,items)
 assert(!why,why)
 wait(95)
 assert(!o.market.flight)
}
order('robot','solar')
order('solar','ice')
assert.match(local('warehouse','ice'),/ice loaded/)
order('ice')
assert.equal(g.credits,12)
const plan=w.forecast.slice()
assert.equal(Math.round(plan[0].start-w.start),1500)
until(plan[0].start-320)
assert.match(local('home','sleep'),/sunlight/)
const serial=w.serial
wait(22)
assert.match(interruptWatch(o,serial),/Short crossing/)
assert(!o.life.asleep)
until(plan[0].end+90)
assert(!o.life.rescues)
assert.match(stormOrder(o,'storm.muster'),/committed/)
until(plan[1].start-295)
assert.match(w.alert,/Long crossing/)
const budget=heatBudget(o,gridReport(o).find(c=>c.nodes.includes(at.home)),384)
assert(budget.gap>10)
until(plan[1].start+150)
const crossing=w.run
assert(crossing.cabinWarn&&crossing.cold<150)
assert(w.log.some(e=>e.title.includes('heat lost')))
assert(!o.life.rescue&&o.storm.count===1)
assert(at.water.frozen)
assert.match(winterPanel(o,'heat'),/Frozen/)
save()
const before=o.life.food,meals=o.life.meals
while(!o.life.rescue&&o.t<plan[1].end)wait(1)
assert.equal(w.blackouts,1)
assert.equal(o.life.rescues,1)
assert(o.t-crossing.cabinWarn>=149)
assert.equal(w.lost,6)
assert.equal(g.credits,0)
assert.equal(o.life.food+(o.life.meals-meals),before-6)
const failedAt=Math.round(o.t-w.start)
const capture=k=>{if(process.env.SELENE_SAVE)writeFileSync(process.env.SELENE_SAVE+'careless-'+k+'.json',snapshot(s,p.cam,-1))}
capture('rescue')
wait(121)
assert(!o.life.rescue&&o.life.food<=before-6)
assert.equal(w.history[0].evacuated,true)
assert.equal(w.history[0].loss,6)
assert.match(marketOrder(o,'market.sample'),/spectrum/)
wait(61)
assert.equal(g.credits,4)
order('food')
assert.equal(g.credits,0)
assert(o.life.food>before)
assert(!at.water.frozen)
assert.match(local('warehouse','ice'),/ice loaded/)
const stock=needs(o)
assert(stock.air>0&&stock.water>0&&!stock.hunger)
place('solar',1,33,'west',false)
link('home','west')
assert.match(stormOrder(o,'storm.clean'),/sweep/)
place('battery',4,18,'second',false)
link('home','second')
gridOrder(o,'grid.reserve.'+at.home.id)
assert.match(winterOrder(o,'winter.hand.'+at.water.id,{x:200,z:200}),/Walk/)
p.walk(at.water.x,at.water.z+4)
assert.match(winterOrder(o,'winter.hand.'+at.water.id,o.camp.feet),/45 s/)
wait(46)
assert.equal(w.repairs,1)
// Leave production idle and heat just the bunks. If the ice pump
// interrupts the skip, inspect it and explicitly return to the bunks.
until(plan[2].start-5)
assert.match(local('home','sleep'),/sunlight/)
let wakes=0
while(o.t<plan[2].end){
 const prior=w.serial
 wait(.5)
 if(interruptWatch(o,prior)){
  wakes++
  assert(!o.life.asleep)
  if(at.home.rate>.99)local('home','sleep')
 }
}
assert(wakes>=1)
wait(60)
assert.equal(o.life.rescues,1)
assert.equal(w.history[0].loss,0)
assert(!o.shadow&&at.home.rate>.99)
console.log('Recovery crossing',w.history[0])
assert.deepEqual(routeAudit(o),[])
capture('back')
save()
console.log('Careless camp · warning',Math.round(crossing.cabinWarn-w.start),'s · shelter',failedAt,'s · lost',w.lost,'meals and 12 cr · surveyed for food · cleaned panels, spare wing, second skid and reserve dispatch · following dawn',s.battery.toFixed(2),'kWh')


// Boundary tests on a running drive in daylight. These are independent
// of the end-to-end playthrough and deliberately isolate the wear clock.
const motor={kind:'water',id:'fixture',rate:1,kw:2}
const rig={o:{buildings:[motor],layout:{items:[]},records:[],t:0,
 winter:{mode:'standard',start:0,log:[],serial:0}}}
for(let i=1;i<=2*serviceLife;i++){
 rig.o.t+=.5
 winterStep(rig,.5)
 if(i===2*serviceLife*.65-1)assert(!motor.warned)
 if(i===2*serviceLife*.65){
  assert(motor.warned)
  assert.equal(motor.derate,1)
  assert.match(rig.o.winter.alert,/service soon/)
 }
 if(i===2*serviceLife*.85)assert.equal(motor.derate,.6)
}
assert.equal(motor.stalled,true)
assert.equal(motor.derate,0)
assert.equal(rig.o.winter.serial,2)
