// An uninterrupted half-hour from ordinary Open colony stock. The operator
// queues legal work, without editing inventories, charge or completion flags.
import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {operate,camp} from './occupation.js'
import {STEP} from './sim.js'
import {buildUnit,approve} from './industry.js'
import {authorityAction} from './authority.js'
import {loadContract,exchange,north,available} from './depot.js'
import {direct,room,capacityKg} from './fleet.js'
import {lineAction} from './works.js'
import {assign,commission,tune} from './robots.js'
import {order,trained} from './quarry.js'
import {chassis} from './rover.js'
import {snapshot,validate} from './saves.js'
import {readFileSync} from 'node:fs'
import {terrainHeight} from './landscape.js'
import {depotObstacles} from './depot-rig.js'
import {dock,extension} from './robots.js'
const data=readFileSync('dist/ground.bin'),h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),
 Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7))
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,[a,b].join(' vs '))
let s=openColony(),o=s.o,low=s.cap
const car=chassis(h),r=car.s
const extra=[dock,extension,...depotObstacles,...o.buildings.map(b=>[b.x,b.z,2]),[-9,18,3.9],[30,-23,5.5],[55,-30,3.6]]
assert(buildUnit(o,'annex'));assert(approve(s))
assert(buildUnit(o,'refinery'));o.crack=true
assert(authorityAction(s,'build','hub')&&authorityAction(s,'build','solar'))
assert(authorityAction(s,'switch','yard')&&authorityAction(s,'order','bank'))
assert(direct(o,0,0)&&direct(o,1,1))
assert(assign(o,0,'kits'));assert(assign(o,1,'metal'))
lineAction(o,'add','store')
o.machine=true;o.printing=true
o.order=o.sealOnce=true
const jobs=['dig','dig','haul','tip','smelt','back']
let road=false,refills=0,restores=0
for(let frame=0;frame<1800/STEP;frame++){
 const q=o.quarry,a=o.authority,l=o.line
 if(!q.job&&jobs.length)assert(order(q,jobs.shift()))
 if(trained(q)&&q.bank&&!q.auto)q.auto=true
 if(!road&&available(o)){
  assert(loadContract(o,r,'feed'));road=true;r.autopilot={...north,stand:2}
 }
 if(o.depot?.road){
  if(r.autopilot)car.step(STEP,0,0,false,extra)
  else{
   assert(exchange(o,r))
   if(o.depot.road)r.autopilot={...camp}
  }
 }
 if(frame%60===0){
  if(!l.store)lineAction(o,'add','store')
  if(!l.cell&&lineAction(o,'add','cell')){
   assert(lineAction(o,'repeat')&&lineAction(o,'run'))
  }
  if(l.cell&&!l.belt&&lineAction(o,'add','belt'))assert(assign(o,1,'recall'))
  if(l.belt&&l.drives&&!l.boost)assert(lineAction(o,'boost'))
  if(l.boost&&l.drives&&o.bots.length<4){
   assert(commission(o,'drive'))
   assert(tune(o,o.bots.length-1,'threshold',60))
   assert(assign(o,o.bots.length-1,'auto'))
  }
  if(l.boost&&o.bots.length===4&&l.run)lineAction(o,'run')
  if(l.belt&&!l.tank)lineAction(o,'add','tank')
  if(l.tank&&!o.pad&&buildUnit(o,'pad')){
   o.order=o.single=true;o.repeatFlight='feed'
  }
  if(o.pad&&!a.fission)authorityAction(s,'build','fission')
  if(o.parts<=3)o.printing=true
  if(!q.job&&!q.atMill&&!q.bank&&!q.bed&&o.parts>=3&&!refills){
   q.bank=1280;o.parts-=3;o.recut++;refills++
  }
 }
 operate(s)
 assert(Number.isFinite(s.gen+s.draw+o.raw+o.fuel+l.water+l.kw))
 assert(s.battery>=0&&s.battery<=s.cap&&s.draw<=s.gen+31.000001)
 assert(o.raw>=-1e-8&&o.raw<=capacityKg(o)+1e-7&&room(o)>=0)
 assert(o.parts>=0&&o.metal>=0&&o.components>=0&&o.ingots>=0)
 low=Math.min(low,s.battery)
 if(frame%3217===1690){
  const saved=validate(snapshot(s,{mode:'drive',rover:r,getPosition:()=>[r.x,r.z]},o.depot.road?.leg==='out'?5:-1))
  s=saved.sim;o=s.o;car.restore(saved.rover);restores++
 }
}
const l=o.line,a=o.authority
near(o.raw+o.crate+1.2*o.crates+o.refined+l.melted,10.2+o.delivered)
near(l.melted,l.water+l.pumped)
near(a.generated,a.lost+a.delivered+a.spilled+a.plant+a.bank)
near(o.fuel+o.spent,o.refined)
assert.equal(o.exported,o.depot.hauls+o.flights+Number(!!o.flight))
console.log('1800 s integrated run',JSON.stringify({crew:o.crew,clean:o.fullNights,workers:o.bots.length,services:o.bots.map(b=>b.services),road:o.depot.hauls,flights:o.flights,freight:o.trips,belt:l.moved,drives:l.assembled,frames:o.built,water:l.pumped,fission:a.fission,award:a.award,low,restores}))
assert(o.crew===4&&o.fullNights===5&&o.depot.hauls===1&&o.flights)
assert(l.moved>0&&l.assembled>=3&&o.bots.length===4&&l.pumped>0)
assert(a.fission&&a.award&&low>0)
