import assert from 'node:assert/strict'
import {firstLanding,campOrder,campStep} from './camp.js'
import {cases} from './camp-kit.js'
import {RIDGE} from './site-clock.js'
import {elevation} from './relief.js'
import {placeBuilding} from './layout.js'
import {prepareDawn} from './dawn.js'
import {arrivalHold,receiveArrival,fleetOffers,owns} from './settlers.js'
import {marketBook,marketStep} from './market.js'
import {motorOrder,motorStep,loadText,checkMotors} from './motor-line.js'
import {transfer,stock} from './flow.js'
import {commission,service,capacity,robotStep,workerTools} from './robots.js'
import {stations} from './stations.js'
import {crewStep} from './crew-day.js'
import {campCrew,watchStep,needs} from './life.js'
import {snapshot,validate} from './saves.js'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expedition} from './assets.js'
import {controls} from './view.js'
import {droidRig} from './droids.js'

function camp(){
 const {sim:s,rover}=firstLanding(RIDGE,true,626),o=s.o,c=o.camp
 const cam={mode:'suit',rover,getPosition:()=>[c.feet.x,c.feet.z]}
 const h=(x,z)=>elevation(RIDGE,x,z)
 function build(kind,x,z){
  const p=cases(o).find(q=>q.kind===kind&&!q.taken),b=c.cargo[+p.serial[0]]
  c.feet={x:b.x,z:b.z+7}
  campOrder(o,'open.'+p.serial[0]);campOrder(o,'take.'+p.serial)
  c.feet={x,z:z+9}
  assert.equal(placeBuilding(s,{kind,x,z},cam,h),'')
  return o.layout.items.find(q=>q.kind===kind)
 }
 const home=build('home',12,15),garden=build('greenhouse',23,18)
 o.life.morning=true
 campStep(o,.1)
 assert(c.rack&&!prepareDawn(o,rover,h))
 const save=()=>validate(snapshot(s,cam,-1)).sim.o
 return {s,o,c,cam,home,garden,save}
}
{
 const {s,o,cam,save}=camp()
 for(const k of Object.keys(fleetOffers))if(k!=='robot')assert(!owns(o,k))
 assert(!commission(o,'drive'))
 assert(!motorOrder(o,'utility','dispatch'))
 const ids=()=>stations(s,cam).map(p=>p.id)
 assert(!ids().some(id=>['rover','UT-01','EX-01','WT-01','AH-01','grader'].includes(id)))
 assert.equal(marketBook(o,['robot']),'')
 assert.equal(o.growth.credits,40)
 assert.equal(o.bots.length,0)
 o.t=o.market.flight.arrival+12
 marketStep(o)
 assert.equal(o.bots.length,1)
 assert.equal(receiveArrival(o,'robot'),'')
 assert.match(arrivalHold(o,'robot'),/unopened cases/)
 for(const id of ['utility','digger','tanker','hauler','grader','cruiser','crawler','crawler']){
  assert.equal(receiveArrival(o,id),'',id)
  assert(owns(o,id))
 }
 assert(owns(o,'crawler2')&&arrivalHold(o,'crawler'))
 assert(ids().includes('UT-01')&&ids().includes('rover'))
 assert.deepEqual(save().growth.fleet,o.growth.fleet)
}
{
 const {s,o,c,cam,home,garden,save}=camp()
 assert.match(arrivalHold(o,'grower'),/powered bunks/)
 home.rate=1
 assert.match(arrivalHold(o,'grower',2),/3 powered bunks/)
 home.bunks=true
 c.argo=4
 assert.match(arrivalHold(o,'grower'),/5 powered bunks/)
 c.argo=null
 assert.equal(arrivalHold(o,'grower',2),'')
 const before=needs(o)
 o.growth.earned.people=o.t
 assert.equal(marketBook(o,['grower']),'')
 o.t=o.market.flight.arrival+12
 marketStep(o)
 assert.equal(o.growth.credits,27)
 assert.equal(o.crew,2)
 assert.equal(needs(o).air,before.air/2)
 assert.equal(needs(o).water,before.water/2)
 assert.equal(needs(o).food,before.food/2)
 assert.match(arrivalHold(o,'grower'),/Already/)
 crewStep(o,.1)
 assert.equal(o.watch.people[0].name,'Chen')
 garden.storage.water=.12
 watchStep(s,90,()=>1)
 assert.equal(o.life.crops,2)
 assert.equal(garden.storage.water,0)
 assert.deepEqual(save().growth.recruits,['grower'])
 assert.equal(receiveArrival(o,'mechanic'),'')
 assert.equal(receiveArrival(o,'robot'),'')
 o.bots[0].dust=1
 home.storage.oxygen=.4
 assert(service(o,0))
 assert(Math.abs(home.storage.oxygen-.35)<1e-8)
 o.shadow=true;o.life.rest=.5
 campCrew(s,30,()=>1)
 assert(o.life.rotation&&o.life.rest>.6&&!o.life.asleep)
 assert.equal(home.kw,3)
 assert.equal(receiveArrival(o,'electrician'),'')
 campCrew(s,1,()=>1)
 assert.equal(home.kw,1.5)
 assert.equal(o.crew,4)
 assert.match(arrivalHold(o,'driver'),/5 powered bunks/)
 assert.equal(save().crew,4)
 // A delayed Argo has three passengers, regardless of how many paid
 // specialists arrived first. Reserve enough powered bunks for all eight.
 o.growth.crates.home=1
 assert.equal(placeBuilding(s,{kind:'home',x:48,z:20},cam,(x,z)=>elevation(RIDGE,x,z)),'')
 o.layout.items.find(b=>b.kind==='home'&&b!==home).bunks=true
 o.shadow=false;o.life.breath=true
 campCrew(s,1,()=>1)
 assert(c.argo!=null)
 assert.equal(receiveArrival(o,'driver'),'')
 campCrew(s,40,()=>1)
 crewStep(o,.2)
 assert.equal(o.crew,8)
 assert.equal(new Set(o.watch.people.map(p=>p.name)).size,7)
 assert.equal(save().crew,8)
}
{
 // Exercise the two-pallet path, including a missed meal in transit.
 // Jump to the bays. The loader, stored cargo and save checks are live.
 const {s,o,cam,home}=camp()
 const h=(x,z)=>elevation(RIDGE,x,z)
 home.rate=1
 o.growth.crates.exchange=1
 assert.equal(placeBuilding(s,{kind:'exchange',x:48,z:20},cam,h),'')
 assert.equal(placeBuilding(s,{kind:'warehouse',x:48,z:50},cam,h),'')
 const store=o.layout.items.find(b=>b.kind==='warehouse')
 assert.equal(transfer(o,store.id,'ice',2.4),2.4)
 assert.equal(receiveArrival(o,'driver'),'')
 assert.equal(receiveArrival(o,'utility'),'')
 assert(motorOrder(o,'utility','manual'))
 const v=o.motors.units.utility
 const work=({x,z})=>{
  Object.assign(v,{x,z})
  for(let i=0;i<26;i++)motorStep(o,h,.1,()=>1,true,()=>{},{id:'utility',work:true})
  checkMotors(o)
 }
 work(v.dropoff)
 assert.equal(loadText(v),'2.4 kg ice')
 assert.equal(stock(o,store.id,'ice'),0)
 o.life.hunger=1
 work(v.pickup)
 assert.equal(loadText(v),'4 ingots')
 work(v.dropoff)
 assert.equal(stock(o,store.id,'metal'),4)
 assert.equal(o.motors.traded,4)
}
{
 // Pre-career First landing saves already had access to the whole fleet.
 const {o,save}=camp()
 delete o.growth
 const legacy=save()
 assert(owns(legacy,'cruiser')&&owns(legacy,'crawler2')&&legacy.growth.legacy)
}
console.log('Paid equipment, specialist routines, per-person supplies, night shifts and legacy fleet')

{
 // A player can buy two workers before opening either of the landing
 // cases. All four slots must work on both sides of a reload.
 const {s,o,c,save}=camp()
 const reserved=c.rack
 delete c.rack
 assert.deepEqual(save().camp.rack,reserved)
 c.rack=reserved
 for(let i=0;i<2;i++)assert.equal(receiveArrival(o,'robot'),'')
 for(const pack of cases(o).filter(p=>p.kind==='robot')){
  const bay=c.cargo[+pack.serial[0]]
  c.feet={x:bay.x,z:bay.z+7}
  campOrder(o,'open.'+pack.serial[0])
  assert.match(campOrder(o,'take.'+pack.serial),/charging berth/)
  for(let i=0;i<900&&o.bots.at(-1).escort;i++)campStep(o,.1)
  const b=o.bots.at(-1)
  assert.equal(b.mode,'dock',JSON.stringify([b.x,b.z,b.trail]))
 }
 assert.equal(o.bots.length,4)
 for(const b of o.bots){
  const [x,z]=workerTools.berth(b.id,o)
  assert(Math.hypot(b.x-x,b.z-z)<.09)
  b.wh=0
 }
 robotStep(s,1,()=>0,true)
 assert(o.bots.every(b=>!b.wh))
 for(let i=0;i<92;i++)robotStep(s,1,()=>1,true)
 assert(o.bots.every(b=>b.wh===capacity))
 const copy=save(),scene=new T.Scene()
 droidRig(scene,()=>0)(copy,copy.t)
 for(const name of ['A','B'])assert(scene.getObjectByName('ORBIT · dual charging rack '+name)?.visible)
 for(const b of copy.bots)assert(scene.getObjectByName(b.name)?.visible)
}
{
 // A late Cruiser order must activate the actual 3-D model on the next
 // frame, even if the opening landing left the rover hidden.
 const {o,cam}=camp()
 const fetch=globalThis.fetch
 globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
 const crew=await expedition()
 globalThis.fetch=fetch
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.07,1300)
 scene.add(crew.car,crew.suit)
 globalThis.document={body:{dataset:{}},createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})}
 globalThis.innerWidth=1360;globalThis.innerHeight=930
 globalThis.window={addEventListener(){}}
 globalThis.matchMedia=()=>({matches:true})
 const inputs={pad:{firstElementChild:{style:{}}},stage:{}}
 const w={scene,camera,height:()=>0,crew,colony:o,renderer:{shadowMap:{}},obstacles:()=>[],objects:Array.from({length:7},()=>({root:{visible:true}}))}
 const view=controls(w,k=>inputs[k],{event(){}})
 view.restoreRover(cam.rover);view.hideRover(false)
 assert(!crew.car.visible)
 assert.equal(receiveArrival(o,'cruiser'),'')
 const p=o.growth.parkedRover
 view.update(1/60)
 assert(crew.car.visible&&!o.growth.parkedRover)
 assert.equal(view.rover.x,p.x)
 assert.equal(view.rover.z,p.z)
 console.log('Four physical ORBIT berths, charge from empty and late Cruiser activation')
}
