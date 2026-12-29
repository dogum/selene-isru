import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {chassis} from './rover.js'
import {depotObstacles,depotRig} from './depot-rig.js'
import {spaceRig} from './outpost.js'
import {supplyState,checkSupply,deliverPod,support,goods} from './supply.js'
import {transferHold,sendPod} from './supply-transfer.js'
import {depotState,available,exchange,abandon,north,loadContract,resupply} from './depot.js'
import {dispatchRover,runRover,releaseRover} from './rover-run.js'
import {industryStep,launch} from './industry.js'
import {makeMotorRig} from './motor-rigs.js'
import {motorState,motorStep,motorOrder,checkMotors,loadText} from './motor-line.js'
import {validate,snapshot} from './saves.js'

const data=readFileSync('dist/ground.bin'),dt=1/60
const h=terrainWorks(terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),
 Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)))
const log=()=>{},power=()=>1,home={x:3,z:22,speed:0},bay={...north,speed:0}
function delivery(...items){
 const s=openColony(),o=s.o,p=supplyState(o)
 depotState(o);motorState(o)
 p.active=true;p.gate=180
 for(const id of items){
  const uid=p.next++
  p.open.push(uid);p.launched++
  p.rack.push({uid,id,via:'hold',placed:o.t,due:o.t+300})
 }
 checkSupply(o)
 return s
}
// The parcel is claimable once even after recovery from either leg. Earth
// supplies never borrow a local shelf, reserve an ice pallet or grant lift.
{
 const o=delivery('spares','feed').o,d=o.depot,p=o.supply,initial=o.parts
 o.crates=1;d.stock.spares=0
 resupply(o,600);assert.equal(d.stock.spares,0)
 assert(transferHold(o,{...home,speed:2},1,'drive'))
 assert(transferHold(o,home,1,'other'))
 assert(sendPod(o,home,1,'kite'));assert.equal(p.rack.length,2)
 for(const inbound of [false,true]){
  assert.equal(sendPod(o,home,1,'drive'),'')
  assert(!d.road.robot&&d.road.pod)
  assert(!loadContract(o,home,'feed'))
  assert(sendPod(o,home,1,'utility'))
  assert(sendPod(o,home,2,'rover'))
  assert.equal(available(o),1)
  if(inbound)assert(exchange(o,bay))
  assert(abandon(o));assert(!abandon(o))
  assert.equal(p.rack.find(a=>a.uid===1).via,'hold')
  assert.equal(d.stock.spares,0);assert.equal(p.rack.length,2)
  assert.equal(p.delivered,0);assert.equal(o.parts,initial)
  checkSupply(o)
 }
 assert.equal(sendPod(o,home,1,'drive'),'')
 const a=d.road.pod
 assert(!exchange(o,home));assert(exchange(o,bay))
 assert.equal(o.parts,initial)
 assert(exchange(o,home));assert.equal(o.parts,initial+4)
 assert(!deliverPod(o,a));assert.equal(o.parts,initial+4)
 assert.equal(d.hauls,1);assert.equal(d.received,0);assert.equal(support(o),0)
 // A conventional job can still use the unclaimed pallet and unlock lift.
 assert(loadContract(o,home,'feed'));assert(exchange(o,bay));assert(exchange(o,home))
 assert.equal(support(o),1);assert.equal(o.exported,1)
 checkSupply(o)
}
// With no pallet, no depot stock and only one launch of propellant, send
// three carriers in parallel. Run real terrain, fuel, charging and load code.
// Interrupt each surface vehicle on the return and reload across both legs.
{
 let s=delivery('spares','feed','stores'),o=s.o
 o.depot.stock={spares:0,stores:0,feed:0};o.pad=o.refinery=true;o.fuel=9
 const {s:r,step,restore}=chassis(h)
 const cam={mode:'orbit',rover:r,getPosition:()=>[0,0],remoteRover:delta=>step(delta,0,0,false,depotObstacles)}
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const car=new T.Group(),clv=new T.Group()
 const world={scene,height:h,camera,crew:{car},clv}
 const depot=depotRig(world),pad=spaceRig(world),rig=makeMotorRig('utility')
 const reserve=o.emergency,initial=o.parts
 assert.equal(o.crates,0);assert(!launch(o,'stores'))
 o.noLink=true
 for(const mode of ['rover','kite','utility'])assert(transferHold(o,r,1,mode))
 o.noLink=false
 assert.equal(sendPod(o,r,1,'rover'),'')
 assert.equal(sendPod(o,r,2,'utility'),'')
 assert.equal(sendPod(o,r,3,'kite'),'')
 assert.equal(o.fuel,0);assert.equal(o.spent,9)
 assert.equal(available(o),0);assert.equal(o.supply.rack.length,0)
 let truck=false,rover=false,air=false,airborne=false
 function reload(){
  const copy=validate(snapshot(s,cam,5))
  s=copy.sim;o=s.o
  restore(copy.rover)
  checkSupply(o);checkMotors(o)
 }
 const counter=()=>[o.parts,o.metal,o.emergency]
 const timings={}
 for(let n=0;n<300/dt;n++){
  const t=n*dt;o.t+=dt
  industryStep(s,dt,power,true,log)
  motorStep(o,h,dt,power,true,log)
  runRover(o,cam,dt,log)
  const v=o.motors.units.utility,d=o.depot
  if(n%60===0){checkSupply(o);checkMotors(o)}
  if(n===600||n===2100||n===3700)reload()
  if(!airborne&&o.flight?.t>=40){
   airborne=true
   pad(o)
   const kite=scene.getObjectByName('Kite')
   const box=kite.getObjectByName('Earth • cargo pod')
   assert(box?.visible)
   const point=box.getWorldPosition(new T.Vector3())
   assert(Math.abs(point.x-(151-2.16))<.2&&Math.abs(point.z+145)<.2)
   assert.equal(o.emergency,reserve)
  }
  if(!air&&o.flights){
   air=true;timings.kite=Math.round(t)
   assert.equal(o.emergency,reserve+2)
   pad(o);assert(!scene.getObjectByName('Kite').getObjectByName('Earth • cargo pod').visible)
  }
  if(!rover&&d.road?.leg==='back'){
   rover=true;assert.equal(o.parts,initial)
   assert(releaseRover(o,r))
   for(const light of [false,true]){
    car.visible=!light;clv.visible=light
    const vehicle=light?clv:car
    vehicle.position.set(r.x,h(r.x,r.z),r.z)
    depot(o)
    const parcel=scene.children.find(m=>m.name==='Earth • cargo pod')
    assert(parcel?.visible&&parcel.position.distanceTo(vehicle.position)<4)
   }
   assert.equal(dispatchRover(o,r),'')
   reload()
  }
  if(!truck&&v.goods==='pod'){
   truck=true
   assert.equal(v.load,.5);assert.equal(o.metal,0);assert.match(loadText(v),/40 kg/)
   rig.update(v,h,t)
   assert(rig.root.getObjectByName('Earth • service pod').visible)
   assert(!rig.root.getObjectByName('Sealed kit').visible)
   motorOrder(o,'utility','manual')
   reload()
   assert.equal(o.motors.units.utility.mode,'hold')
   assert(motorOrder(o,'utility','dispatch'))
  }
  if(!timings.rover&&o.parts===initial+4)timings.rover=Math.round(t)
  if(!timings.utility&&o.metal===2)timings.utility=Math.round(t)
  if(o.supply.delivered===3)break
 }
 assert(rover&&truck&&air&&airborne)
 assert.deepEqual(counter(),[initial+4,2,reserve+2]);assert.equal(o.supply.delivered,3)
 assert.equal(o.supply.open.length,0);assert.equal(o.exported,0);assert.equal(o.depot.received,0)
 assert.deepEqual(o.depot.stock,{spares:0,stores:0,feed:0})
 assert.equal(o.motors.spares,0);assert.equal(o.motors.units.utility.cycles,1)
 assert.equal(o.spent,9);assert.equal(o.flights,1);assert.equal(o.depot.hauls,1)
 reload()
 console.log('Earth freight • simultaneous deliveries in seconds',timings)
}
// Each UT delivery must carry its own mass and close a single reservation.
// A held loader and interrupted return preserve custody. A repeat order may
// only resume the old kit route if an actual pallet is available.
for(const id of ['spares','stores','electronics','seals']){
 const s=delivery(id),o=s.o,v=o.motors.units.utility,g=goods[id],start=o[g.key]??=0
 motorOrder(o,'utility','repeat')
 assert.equal(sendPod(o,home,1,'utility'),'')
 motorOrder(o,'utility','loader')
 for(let n=0;n<150/dt&&!v.hold;n++)motorStep(o,h,dt,power,true,log)
 assert.match(v.hold,/Loading arms/);assert.equal(v.load,0)
 motorOrder(o,'utility','loader')
 for(let n=0;n<10/dt&&!v.load;n++)motorStep(o,h,dt,power,true,log)
 assert.equal(v.load,g.kg/80)
 motorOrder(o,'utility','hold');motorStep(o,h,dt,power,true,log)
 const kits=id==='spares'?1:0
 assert(motorOrder(o,'utility','tow'));assert.equal(o[g.key],start-kits)
 checkMotors(o);checkSupply(o)
 motorOrder(o,'utility','dispatch')
 for(let n=0;n<140/dt;n++)motorStep(o,h,dt,power,true,log)
 assert.equal(o[g.key],start+g.n-kits);assert.equal(v.cycles,1)
 assert.equal(o.exported,0);assert.equal(o.depot.received,0)
 assert.equal(o.supply.delivered,1)
 checkMotors(o);checkSupply(o)
}
console.log('Earth freight • no-pallet pickup, tow and rebook, late handoff, loader and repeat interlocks passed.')
