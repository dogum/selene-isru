// Start from the playable landing. Only the pilot's walking between sites is
// elided. Clock, terrain, cargo custody, power, food, pipes and sleep are live.
import assert from 'node:assert/strict'
import {firstLanding,campOrder} from './camp.js'
import {cases,countLeft} from './camp-kit.js'
import {allBuildings,available,placeBuilding,removeBuilding} from './layout.js'
import {connect,editLink,attached} from './flow.js'
import {communityOrder} from './community.js'
import {needs} from './life.js'
import {operate} from './occupation.js'
import {elevation} from './relief.js'
import {STEP} from './sim.js'
import {dayLength,lightLength,RIDGE,MARE} from './site-clock.js'
import {snapshot,validate} from './saves.js'

function pilot(site){
 const {sim:s,rover}=firstLanding(site,true,626),o=s.o,c=o.camp
 assert.equal(c.stage,'boots')
 assert.deepEqual(allBuildings(o),[])
 assert.equal(o.flow.links.length,0)
 assert.equal(o.crew,1)
 assert.equal(o.bots.length,0)
 const {air,food,water,sleep}=needs(o)
 assert.deepEqual([air,water,food,sleep],[3,4,6,1])
 const cam={mode:'suit',rover,getPosition:()=>[c.feet.x,c.feet.z]}
 const h=(x,z)=>elevation(site,x,z),at={}
 const wait=t=>{for(let i=0;i<Math.round(t/STEP);i++)operate(s,h)}
 const until=t=>{assert(t>o.t);wait(t-o.t)}
 const walk=(x,z)=>{c.feet={x,z}}
 function unload(kind){
  const p=cases(o).find(x=>x.kind===kind&&!x.taken)
  const bay=c.cargo[+p.serial[0]]
  walk(bay.x,bay.z+7)
  if(!bay.open)assert.match(campOrder(o,'open.'+p.serial[0]),/Hold open/)
  const msg=campOrder(o,'take.'+p.serial)
  assert(p.taken,msg)
  return msg
 }
 function place(kind,x,z,name=kind,kit=true){
  if(kit)unload(kind)
  assert(available(s,kind))
  walk(x,z+9)
  wait(18) // Let the escort clear the deployment area.
  const err=placeBuilding(s,{kind,x,z},cam,h)
  assert(!err,kind+' · '+err)
  at[name]=allBuildings(o).find(b=>b.kind===kind&&b.x===x&&b.z===z)
  assert(at[name])
 }
 function local(k,act){
  const b=at[k]
  walk(b.x,b.z+5)
  return communityOrder(o,'local.'+b.id+'.'+act)
 }
 function link(a,b,key='power'){
  const mode=key==='ice'?'belt':key==='power'?key:'pipe'
  const problem=connect(o,at[a].id,at[b].id,mode,key)
  if(problem!=='Already linked')assert(!problem,a+' → '+b+' · '+problem)
 }
 function wire(){
  for(const k of Object.keys(at))if(k!=='home')link('home',k)
  link('plant','home','oxygen')
  link('water','home','water')
  if(at.greenhouse)link('water','greenhouse','water')
  if(at.warehouse){
   link('warehouse','plant','ice')
   link('warehouse','water','ice')
   assert.match(local('warehouse','ice'),/16.2 kg ice loaded/)
  }else{
   assert.match(local('plant','ice'),/0.45 kg ice loaded/)
   assert.match(local('water','ice'),/5.4 kg ice loaded/)
  }
  assert.match(local('home','bunks'),/four bunks/)
 }
 function save(){
  const copy=validate(snapshot(s,cam,-1)).sim.o
  assert.deepEqual(needs(copy),needs(o))
  assert.equal(copy.crew,o.crew)
 }
 return {s,o,c,place,unload,wire,local,at,wait,until,walk,save,link}
}

{
 // Fold three machines back into their cases, save with each case on the
 // suit and re-deploy from the saved game. Nothing may leak or duplicate.
 const {s,o,c,place,unload,local,at,wait,link}=pilot(RIDGE)
 unload('ice')
 place('home',12,15)
 place('solar',14,25)
 place('battery',3,23)
 place('plant',14,5)
 link('solar','home')
 link('battery','home')
 link('plant','home')
 local('home','bunks')
 local('home','rescue')
 local('plant','ice')
 wait(55)
 assert(at.battery.charge>0&&at.plant.storage.ice>0&&at.home.bunks)
 assert(!o.life.breath,'An emergency cylinder is not a local breath')
 const cam={mode:'suit',rover:{x:-18,z:18},getPosition:()=>[c.feet.x,c.feet.z]}
 for(const b of [at.battery,at.home,at.plant]){
  c.feet={x:b.x,z:b.z+9}
  assert.equal(removeBuilding(s,b.id),'')
  const copy=validate(snapshot(s,cam,-1)).sim
  const {x,z,kind}=b
  assert.equal(placeBuilding(copy,{x,z,kind},cam,(u,v)=>elevation(RIDGE,u,v)),'')
  const next=allBuildings(copy.o).find(a=>a.caseId===b.caseId)
  assert.deepEqual(next.storage,b.storage)
  if(kind==='home')assert(next.bunks)
  if(kind==='battery')assert.equal(next.charge,b.charge)
  validate(snapshot(copy,cam,-1))
  assert.match(campOrder(o,'stow'),/Return/)
  const ship=c.cargo[+b.caseId[0]]
  c.feet={x:ship.x,z:ship.z+7}
  assert.match(campOrder(o,'stow'),/secured/)
 }
}

function morning(p){
 const {s,o,c,at,until,local,save}=p
 until(lightLength-35)
 const stock=needs(o)
 assert.equal(o.crew,4)
 assert(c.argo>28&&stock.breath&&stock.nourished)
 assert(stock.meals>0&&stock.air>1&&stock.water>1)
 assert.equal(stock.beds,4)
 assert.equal(stock.morning,false)
 assert(!available(s,'pad'))
 assert.equal(countLeft(o),0)
 assert(at.water.made>0&&at.plant.made>0&&at.battery.charge>5.9)
 assert.match(local('home','sleep'),/sunlight/)
 until(lightLength+80)
 assert(o.shadow&&o.life.asleep&&at.battery.charge<5)
 assert.match(removeBuilding(s,at.home.id),/Wake the crew/)
 save()
 until(dayLength+.1)
 assert(!o.shadow&&!o.life.asleep&&o.life.rest>.98)
 assert(o.life.morning&&available(s,'pad'))
 assert(at.battery.charge>0&&at.home.slept>180)
 assert.equal(o.life.rescues,0)
 save()
 console.log(o.moon.site,'· day',o.life.day,'·',o.crew,'aboard ·',o.life.crops,'harvests ·',o.life.rations,'meal capsules ·',at.battery.charge.toFixed(2),'kWh at dawn')
}

{
 // Automate the ridge with one wing, bulk storage and a greenhouse.
 const p=pilot(RIDGE),{o,unload,place,wire,wait,at}=p
 assert.match(unload('robot'),/ORBIT/)
 unload('ice')
 place('solar',14,25)
 place('battery',3,23)
 place('home',12,15)
 place('plant',14,5)
 place('water',21,3)
 place('greenhouse',23,18)
 place('warehouse',21,27)
 wire()
 wait(40)
 assert(o.life.breath&&o.crew===1&&o.camp.argo===null)
 assert(o.bots[0].metres>0)
 morning(p)
 assert(o.life.crops>0&&o.life.rations===0)
 assert(at.warehouse.storage.ice<.045)
}
{
 // On the dry mare, keep a second wing and a second battery. Load ice
 // directly and call for food. A broken supply cable wakes the pilot.
 const p=pilot(MARE),{o,unload,place,wire,wait,at,local}=p
 unload('ice')
 place('home',-27,4)
 place('solar',-31,12)
 place('plant',-16,4)
 place('battery',-20,11)
 place('water',-17,-4)
 place('solar',-28,-6,'east')
 place('battery',-35,0,'spare')
 wire()
 wait(60)
 assert(o.life.breath&&o.camp.argo===null)
 assert.match(campOrder(o,'ration'),/inbound/)
 assert.match(campOrder(o,'freight'),/already/)
 wait(140)
 assert.equal(o.crew,1)
 wait(40)
 assert.equal(o.crew,4)
 p.until(800)
 assert.match(local('home','sleep'),/Short rest/)
 const wires=attached(o,at.home.id).filter(e=>e.mode==='power')
 for(const e of wires)editLink(o,e.id,'toggle')
 wait(1)
 assert(!o.life.asleep&&o.life.notice.includes('lost heat'))
 for(const e of wires)editLink(o,e.id,'toggle')
 morning(p)
 assert(!o.life.crops&&o.life.rations===1)
}
{
 // Skip food for six days. Use daily ice deliveries to keep the other
 // essentials available. See the warning and slowdown before rescue.
 const p=pilot(RIDGE),{o,s,unload,place,wire,until,at,local,save,wait,link}=p
 unload('ice')
 place('home',12,15)
 place('solar',14,25)
 place('battery',3,23)
 place('plant',14,5)
 place('water',21,3)
 place('warehouse',21,27)
 wire()
 for(let d=0;d<6;d++){
  until(dayLength*d+lightLength-20)
  assert.match(local('home','sleep'),/sunlight/)
  until(dayLength*(d+1)+5)
  assert(!o.life.rescues)
  if(d===4)assert.equal(needs(o).food,1)
  assert.match(campOrder(o,'freight'),/inbound/)
  wait(151)
  assert.match(local('warehouse','ice'),/ice loaded/)
 }
 assert.equal(o.crew,1)
 assert.match(needs(o).warning,/food/)
 assert.equal(needs(o).food,0)
 until(dayLength*6+565)
 assert.match(needs(o).warning,/Meal missed/)
 assert(needs(o).pace<.85&&!o.refuge)
 until(dayLength*6+1125)
 assert(o.refuge>100&&o.life.rescues===1)
 assert.equal(o.life.pace,0)
 save()
 wait(121)
 assert(!o.refuge&&o.life.food>0&&o.life.rest>.99&&o.life.cool>0)
 assert.equal(o.life.hunger,0)
 assert(allBuildings(o).includes(at.home))
 assert.match(campOrder(o,'ration'),/next slot/)
 place('greenhouse',23,18,'greenhouse',false)
 link('home','greenhouse')
 link('water','greenhouse','water')
 wait(165)
 assert(o.life.crops>0&&o.crew===4,'Food and Argo can still come after the first morning')
 save()
 console.log('Missed meals · forewarning, slowdown, emergency shelter, lost delivery slot, recovery and late Argo landing')
}
