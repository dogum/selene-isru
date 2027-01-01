// Two 25-minute shifts at the game's fixed 60 Hz. This exercises production,
// autonomous dispatch, driving and saves. Times below measure JS, not WebGL.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {STEP} from './sim.js'
import {chassis} from './rover.js'
import {operate,record,plans} from './occupation.js'
import {motorState,districtObstacles,destination} from './motor-line.js'
import {checkRegion,region,regionCommand} from './region.js'
import {directive} from './region-map.js'
import {stock} from './districts.js'
import {validate,snapshot} from './saves.js'
import {stocks} from './industry.js'
import {bots,dock} from './robots.js'
import {supplyState,request} from './supply.js'
import {routePods} from './supply-routes.js'
import {depotObstacles} from './depot-rig.js'
import {exclusion} from './quarry.js'
import {ridge} from './ridge.js'
import {setLine} from './circuits.js'

// Actual 1.8 campaign snapshot, generated with the previous release after
// landing and before the first shift tick. Only the wall timestamp was zeroed.
// No district, fleet, worker or freight state is seeded in this fixture.
const oldSave=String.raw`{"version":2,"saved":0,"sim":{"hard":false,"target":0.96,"deadline":95,"started":true,"builtB":true,"builtP":true,"solar":true,"kit":"solar","deploy":1,"eva":0,"hatchAge":0,"t":81.21666666666334,"bin":4,"buffer":4,"cargo":[{"x":4.803571845910076,"id":28},{"x":1.6158964646464635,"id":29}],"feed":30,"made":34,"work":0.6905803128758136,"tank":0,"oxygen":0.96,"dig":0,"belt":0,"split":0,"flow":0,"battery":14,"cap":14,"draw":1.2,"gen":33,"mode":"rush","shade":0,"won":true,"lost":false,"finish":81.21666666666334,"throttle":0.7515632515632514,"beltAge":78.21666666666351,"pipeAge":75.21666666666368,"processed":24,"process":0.51090419544525,"o":{"version":2,"landing":26,"t":0,"water":1.35,"waterCap":3.6,"crew":2,"parts":1,"policy":"balanced","buildings":[{"kind":"battery","x":18,"z":6,"yaw":0,"dc":[]},{"kind":"battery","x":21,"z":-9,"yaw":0,"dc":[]},{"kind":"water","x":-13,"z":9,"yaw":0,"dc":[],"pipe":[]},{"kind":"relay","x":-1,"z":14,"yaw":0,"dc":[]},{"kind":"solar","x":-25,"z":-6,"yaw":0,"dc":[]}],"sites":[{"x":-100,"z":51,"name":"Kepler Flats","grade":4.8,"scanned":false,"stock":0},{"x":53,"z":124,"name":"Beacon Rise","grade":7.6,"scanned":false,"stock":0},{"x":137,"z":-80,"name":"Raven Hollow","grade":11.2,"scanned":false,"stock":0}],"raw":0,"cargo":0,"route":-1,"freight":0,"leg":"out","trips":0,"delivered":0,"manual":0,"cycles":0,"shadow":false,"stability":100,"refuge":0,"blackouts":0,"emergency":2,"solar":0,"consumed":0,"produced":0,"drunk":0,"filtered":0,"cut":0,"print":0,"fabricated":0,"printing":false,"certified":false,"records":[{"t":0,"title":"Argo 02 on the surface","body":"Reyes and Park are aboard. Life support is drawing power."},{"t":0,"title":"Solar wings installed","body":"Automatic lines connected."},{"t":0,"title":"Survey relay installed","body":"Automatic lines connected."},{"t":0,"title":"Water station installed","body":"Automatic lines connected."},{"t":0,"title":"Storage skid installed","body":"Automatic lines connected."},{"t":0,"title":"Storage skid installed","body":"Automatic lines connected."},{"t":0,"title":"First breath","body":"Air reserve filled in 81 seconds."}],"science":0,"dayPower":0,"pending":0,"oxygenUsed":0,"service":0,"crate":0,"crates":0,"order":false,"docked":0,"ready":false,"highest":0,"fullNights":0}},"rover":{"x":6.7,"z":12.9,"yaw":-2.72,"speed":0,"km":0,"steer":0,"autopilot":null,"lamps":false},"mode":"orbit","pos":[0,0],"goal":-1}`
const bytes=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const terrain=terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis)
const seconds=1500
function shift(legacy){
 const h=terrainWorks(terrain)
 const {step,restore,s:rover}=chassis(h)
 const cam={rover,mode:'drive',getPosition:()=>[rover.x,rover.z]}
 const data=legacy&&validate(oldSave)
 if(data)restore(data.rover)
 let s=data?data.sim:openColony(),o=s.o
 assert(!o.region&&o.crew===2)
 stocks(o);bots(o);motorState(o);supplyState(o);region(o)
 const cmd=(i,order)=>assert.equal(regionCommand(o,i,order,record),'',order+' at '+o.t)
 // Recover the campaign's low kit stock by running the actual workshop
 // and collecting one Earth shipment with the shared utility truck.
 o.printing=true
 assert(request(o,'spares','utility'))
 const ordinary=[dock,...depotObstacles,...(o.quarry?exclusion:[]),[30,-23,5.5],[-9,18,3.9],
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
  ...o.sites.map(f=>[f.x,f.z,1]),...ridge.map(t=>[t.x,t.z,t.r])]
 const visits=new Set()
 let dest=-1,saves=0,first=0,repair=0,stopped=0,resumed=0,running=0,paired=0
 let relayCut=0,relayRecovery=0,minimum=Infinity,startAir=0
 let win=0,approach=0,preRepair=0,kitWait=0
 const samples=[]
 const near=v=>Math.hypot(destination(v).x-v.x,destination(v).z-v.z)<25
 const cpu=performance.now()
 let block=cpu
 for(let tick=0;tick<seconds/STEP;tick++){
  const p=o.region,{tanker,utility}=o.motors.units
  if(tick%60===0){
   if(p.queue.some(j=>j.kind==='utility'&&j.amount>o.parts))kitWait++
   for(const d of p.districts){
    const i=d.index
    if(d.status==='unknown')cmd(i,'survey')
    if(d.status==='surveyed'){
     cmd(i,'start')
     cmd(i,'auto')
     // Leave Kepler's filter on manual control until it stops.
     if(i!==0)cmd(i,'service')
    }
    if(i===0&&!repair&&d.health<1e-7){
     stopped++
     const [action]=directive(o,d)
     if(action==='repair'&&stopped>=10){
      cmd(i,action);cmd(i,'service')
      repair=o.t;preRepair=d.produced
     }
    }
    if(i===0&&repair&&!resumed&&d.repairs&&d.produced>preRepair)resumed=o.t
   }
   if(!first&&p.received){
    first=o.t
    cmd(0,'begin')
    assert(p.watch.active)
   }
   if(!win&&p.watch?.wins)win=o.t
   // Disconnect a moving vehicle's relay, then repair the same line.
   const mast=o.buildings.find(b=>b.kind==='relay')
   if(!relayCut&&tanker.trip&&tanker.speed>1){
    relayCut=o.t
    assert(setLine(s,mast,'dc',[],true))
   }
   if(relayCut&&!relayRecovery&&o.t-relayCut>=6){
    assert.match(tanker.hold,/Relay/)
    assert(setLine(s,mast,'dc',[]))
    relayRecovery=o.t
   }
   if(dest<2&&!rover.autopilot&&o.t>=380+235*(dest+1)&&p.districts[dest+1].status==='running'){
    dest++;startAir=o.consumed
    const f=o.sites[dest]
    rover.autopilot={x:f.x,z:f.z}
   }
   if(process.env.SHIFT_TRACE&&tick%3600===0)console.log(Math.round(o.t),p.received,p.sent,
    p.districts.map(d=>[d.status,Math.round(d.produced),d.repairs,d.issue,d.alert].join(' ')),
    'fleet',tanker.hold,utility.hold,'rover',rover.x.toFixed(0),rover.z.toFixed(0),'kits',o.parts,'watch',p.watch?.streak)
  }
  if(rover.autopilot){
   const obstacles=[...ordinary,...districtObstacles(o)]
   for(let j=0;j<2;j++)step(STEP/2,0,0,false,obstacles)
   if(!rover.autopilot){
    const f=o.sites[dest],distance=Math.hypot(f.x-rover.x,f.z-rover.z)
    if(distance<8&&p.districts[dest].status==='running'){
     visits.add(dest);assert(o.consumed>startAir)
    }
   }
  }
  if(tanker.trip&&utility.trip){
   paired++
   if(near(utility)||near(tanker))approach++
   minimum=Math.min(minimum,Math.hypot(utility.x-tanker.x,utility.z-tanker.z))
  }
  if(tanker.trip?.stage==='unload'&&tanker.speed>1)running++
  operate(s,h);if(o.supply?.active)routePods(o,rover,true)
  if(legacy&&(tick+1)%1740===0){
   const result=validate(snapshot(s,cam,dest))
   s=result.sim;o=s.o;restore(result.rover);saves++
  }
  if((tick+1)%60===0){
   const now=performance.now()
   // Include a block when both trucks have jobs and either spends
   // at least half a second within 25 m of its current destination.
   if(approach>=30)samples.push((now-block)*1000/60)
   block=now;approach=0
  }
 }
 const total=performance.now()-cpu,p=o.region
 const units=o.motors.units
 const p95=samples.sort((a,b)=>a-b)[Math.floor(samples.length*.95)]
 const {wins,attempts,active,installed}=p.watch
 console.log(legacy?'1.8 campaign':'Open colony',seconds,'s,',saves,'restores,',Math.round(total),'ms JS,',
  Math.round(p95),'µs/tick p95 across',samples.length,'1 s approach samples',
  {shadows:o.cycles,blackouts:o.blackouts,visits:[...visits],first:Math.round(first),won:Math.round(win),
   attempts,installed,litres:p.received,kits:p.sent,output:p.districts.map(d=>Math.round(d.produced)),
   repairs:p.districts.map(d=>d.repairs),recovery:Math.round(resumed-repair),
   kitWait,closestCentres:minimum.toFixed(2),paired:Math.round(paired*STEP),loaded:Math.round(running*STEP)})
 assert(win>first&&!active&&wins===1&&attempts===3&&installed===9)
 assert(samples.length>0)
 checkRegion(o)
 assert.equal(o.science,3)
 assert.equal(o.crew,2)
 assert.equal(o.blackouts,0)
 assert(p.districts.every(d=>d.status==='running'&&d.built===4&&d.repairs>0))
 assert(o.cycles===4&&o.fullNights>=3)
 assert(o.supply.delivered===1)
 assert(relayRecovery>relayCut)
 assert(stopped>=10&&resumed>repair&&repair>0)
 assert.equal(visits.size,3)
 if(legacy)assert(saves===51&&kitWait>0)
 assert(minimum>3&&paired>0&&running>0)
 assert(Object.values(p.lanes).every(l=>l.litres>=80&&l.kits>=5))
 assert.equal(p.received,units.tanker.cycles*80)
 assert(Math.abs(stock(p.hub,'water')+p.drained-p.received)<1e-4)
}
shift(false)
shift(true)
