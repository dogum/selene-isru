// End to end through the same plant, receiving rack, route allocator and
// remote rover clock as a staffed shift. No flight or inventory fast-forward.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {chassis} from './rover.js'
import {depotObstacles} from './depot-rig.js'
import {supplyState,request,assign,goods,planning,travelTime} from './supply.js'
import {routePods,nextDelivery} from './supply-routes.js'
import {depotState} from './depot.js'
import {runRover} from './rover-run.js'
import {operate,record,plans} from './occupation.js'
import {yard,port} from './industry.js'
import {dock} from './robots.js'
import {ridge} from './ridge.js'
import {exclusion} from './quarry.js'
import {motorState} from './motor-line.js'
import {validate,snapshot} from './saves.js'
import {setLine} from './circuits.js'
import {STEP} from './sim.js'

const bytes=readFileSync('dist/ground.bin')
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const base=terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis)
function shift(kite=false,reload=true){
 const h=terrainWorks(base)
 let sim=openColony(),saves=0
 const o=sim.o
 depotState(o).stock={spares:0,stores:0,feed:0}
 motorState(o);supplyState(o)
 if(kite){o.pad=o.refinery=true;o.fuel=18}
 // Use the staffed starting colony's actual obstructions and payload.
 const extra=[dock,...depotObstacles,...exclusion,...(kite?[[yard.x,yard.z,3.6],[port.x,port.z,5.7]]:[]),
  [30,-23,5.5],[-9,18,3.9],...o.sites.map(f=>[f.x,f.z,1]),...ridge.map(t=>[t.x,t.z,t.r]),
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r])]
 h.payload=()=>sim.o.depot.road?.leg==='back'?goods[sim.o.depot.road.id].kg:0
 const {s:r,step,restore}=chassis(h)
 const cam={mode:'orbit',rover:r,getPosition:()=>[0,0],remoteRover(dt){
  const n=Math.ceil(dt*90)
  for(let i=0;i<n;i++)step(dt/n,0,0,false,extra)
 }}
 function until(t){
  while(sim.o.t<t-1e-6){
   operate(sim,h)
   routePods(sim.o,r,false)
   runRover(sim.o,cam,STEP,record)
   const k=Math.round(sim.o.t/STEP)
   if(reload&&k%Math.round(10/STEP)===0){
    // Roundtrip through the serialized v2 validator, including restoring
    // the active chassis. No world or cargo state carried outside the save.
    const data=validate(snapshot(sim,cam,5))
    sim=data.sim;restore(data.rover);saves++
   }
  }
  return sim.o
 }
 return {get sim(){return sim},until,rover:r,get saves(){return saves}}
}
for(const via of ['kite','rover','utility']){
 const w=shift(via==='kite'),first=w.sim.o,forecast=[]
 for(let i=0;i<3;i++){
  forecast.push(nextDelivery(w.sim,via,'feed'))
  assert(request(first,'feed',via,360))
 }
 assert.deepEqual(forecast.map(f=>f.gate),[38,38,218])
 assert.deepEqual(forecast.map(f=>f.north),[134,134,314])
 assert(forecast[0].home>134&&forecast[1].home>forecast[0].home&&forecast[2].home>forecast[1].home)
 let o=w.until(38)
 assert.equal(o.supply.flight.kg,80)
 assert.equal(o.supply.slips,1)
 o=w.until(133)
 assert.equal(o.metal,0)
 assert.equal(o.supply.delivered,0)
 o=w.until(134)
 assert(o.supply.flight.unloaded)
 assert.equal(o.metal,0,'Delivery to North must not feed the press at Hab 01')
 assert.equal(planning(o).length,3)
 assert(w.saves>=5)
 o=w.until(218)
 assert.equal(o.supply.flight.kg,40)
 assert.equal(o.supply.launched,3)
 if(via==='kite'){
  // Two round trips empty the propellant tank. The third order was
  // accepted by Earth but misses its deadline still sitting on the Moon.
  o=w.until(370)
  assert.equal(o.flights,2);assert.equal(o.fuel,0);assert.equal(o.spent,18)
  assert.equal(o.supply.delivered,2);assert.equal(o.metal,4)
  assert.deepEqual(o.supply.open,[3]);assert.equal(o.supply.rack.length,1)
  assert.match(o.supply.rack[0].reason,/propellant/)
  assert(assign(o,3,'rover'))
 }
 o=w.until(550)
 const p=o.supply,history=p.history.slice().sort((a,b)=>a.uid-b.uid)
 assert.deepEqual(history.map(a=>a.uid),[1,2,3])
 assert.equal(p.delivered,3);assert.equal(planning(o).length,0)
 assert.equal(o.metal,goods.feed.n*3)
 assert.equal(o.exported,0);assert.equal(o.depot.received,0)
 assert.deepEqual(o.depot.stock,{spares:0,stores:0,feed:0})
 assert.equal(o.blackouts,0)
 assert.equal(p.late,history.filter(a=>a.t>a.due).length)
 assert(p.late>=1)
 for(const [i,a] of history.entries()){
  const f=forecast[i]
  assert(a.t>f.north)
  if(via==='kite'&&i===2){
   assert.equal(a.via,'rover');assert(a.t>f.home&&a.t>a.due)
  }else{
   assert.equal(a.via,via)
   // The estimate budgets traffic and charging. Empty routes can finish
   // early. Kite is governed by a fixed guidance timeline on both legs.
   const travel=travelTime[via]
   const plannedDeparture=Math.max(f.north,forecast[i-1]?.home||0)
   const departure=Math.max(f.north,history[i-1]?.t||0)
   assert.equal(f.home,plannedDeparture+travel)
   // Compare each round trip separately so that normal differences in
   // vehicle speed do not accumulate into an apparent third-leg delay.
   const tolerance=via==='kite'?.6:travel*.25
   assert(Math.abs(a.t-departure-travel)<tolerance,via+' leg estimate '+travel+', actual '+(a.t-departure))
  }
 }
 console.log(via,'estimated',forecast.map(f=>Math.round(f.home)),'actual',history.map(a=>Math.round(a.t)),
  via==='kite'?'(third diverted to rover after fuel hold)':'',w.saves,'reloads')
}
// Lose the relay before transmission. Reconnect with less than 14 s of
// packing time left. Later interrupt a real rover while moving and resume.
{
 const w=shift(),relay=o=>o.buildings.find(b=>b.kind==='relay')
 let o=w.sim.o
 assert(setLine(w.sim,relay(o),'dc',[],true))
 assert(request(o,'stores','rover',360))
 assert.equal(nextDelivery(w.sim,'rover','stores').north,Infinity)
 const reserve=o.emergency
 o=w.until(26)
 assert.equal(o.supply.queue[0].ready,null)
 assert(setLine(w.sim,relay(o),'dc',[]))
 o=w.until(39)
 assert.equal(o.supply.launched,0);assert.equal(o.supply.slips,1)
 assert.equal(o.supply.queue.length,1);assert.equal(o.supply.gate,218)
 o=w.until(330)
 assert(o.depot.road.robot&&w.rover.km>0)
 assert(setLine(w.sim,relay(o),'dc',[],true))
 const distance=w.rover.km
 o=w.until(350)
 assert.match(o.depot.road.robotHold,/relay/)
 assert.equal(w.rover.km,distance)
 assert.equal(o.emergency,reserve)
 assert(setLine(w.sim,relay(o),'dc',[]))
 o=w.until(490)
 assert.equal(o.supply.delivered,1);assert.equal(o.supply.late,1)
 assert.equal(o.emergency,reserve+2);assert.equal(o.depot.road,null)
 console.log('Relay restored • missed launch, paused rover, one late delivery,',w.saves,'reloads')
}

// A live, uninterrupted run takes a different course around the refinery
// than resumptions that recalculate the path every 10 s. Exercise the turn
// next to the robot dock after dropping off the first two loads.
{
 const w=shift(true,false)
 for(let i=0;i<3;i++)assert(request(w.sim.o,'feed','rover',500))
 const o=w.until(500)
 assert.equal(w.saves,0)
 assert.equal(o.supply.delivered,3)
 assert.equal(o.depot.road,null)
 assert(w.rover.km>1)
 console.log('Three uninterrupted dispatches around refinery and robot dock passed.')
}
