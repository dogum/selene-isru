import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {operate,record,placeCheck} from './occupation.js'
import {region,regionCommand,holdReason,checkRegion} from './region.js'
import {motorState,motorOrder} from './motor-line.js'
import {stock} from './districts.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {validate,snapshot} from './saves.js'
import {request,supplyState} from './supply.js'
import {routePods} from './supply-routes.js'
import {setLine} from './circuits.js'
const bytes=readFileSync('dist/ground.bin')
const base=terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),
 Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7))
const h=terrainWorks(base)
const rover={x:2,z:22,speed:0},cam={rover,mode:'orbit',getPosition:()=>[0,0]}
const old=s=>validate(snapshot(s,cam,-1)).sim
for(const i of [2,0,1]){
 let s=old(openColony()),o=s.o,n=0
 assert(!o.region)
 motorState(o)
 const p=region(o)
 const cmd=(cmd)=>assert.equal(regionCommand(o,i,cmd,record),'',cmd)
 const tick=(until)=>{
  while(o.t+1e-6<until){
   operate(s,h)
   routePods(o,rover)
   if(++n%421===0){s=old(s);o=s.o}
  }
  checkRegion(o)
 }
 if(i===2){
  cmd('survey')
  tick(95)
  assert(o.sites[i].scanned)
  assert.equal(o.science,3)
 }
 motorOrder(o,'utility','loader')
 cmd('start')
 assert.match(holdReason(o,o.region.queue[0]),/loader/i)
 cmd('auto')
 tick(o.t+8)
 assert.equal(o.region.sent,0)
 motorOrder(o,'utility','loader')
 tick(o.t+11)
 assert.equal(o.motors.units.utility.trip.site,p.districts[i].id)
 const relay=o=>o.buildings.find(b=>b.kind==='relay')
 setLine(s,relay(o),'dc',[],true)
 tick(o.t+2)
 const v=o.motors.units.utility,dist=v.dist
 tick(o.t+8)
 assert.equal(o.motors.units.utility.dist,dist)
 setLine(s,relay(o),'dc',[])
 tick(555)
 const r=o.region,d=r.districts[i]
 assert.equal(d.status,'running')
 assert(r.received>=80,JSON.stringify(o.motors.units.tanker))
 assert.equal(d.built,4)
 assert(r.sent>=4)
 assert(o.fullNights>=1)
 assert(Math.abs(stock(r.hub,'water')+r.drained-r.received)<1e-5)
 const bad=old(s)
 bad.o.region.received++
 assert.throws(()=>old(bad))
 console.log(d.name,Math.round(d.produced),'L produced,',r.received,'L unloaded,',Math.floor(n/421),'restores, one relay loss')
}
{
 // Earth and district freight contend for a single UT. No phantom export,
 // second truck, duplicate kit, or claim on an uncollected Earth pod.
 const s=openColony(),o=s.o,initial=o.parts
 motorState(o);supplyState(o);region(o)
 request(o,'spares','utility')
 for(let i=0;i<140*60;i++){operate(s,h);routePods(o,rover)}
 assert(o.motors.units.utility.pod)
 regionCommand(o,0,'start',record)
 assert.match(holdReason(o,o.region.queue[0]),/Earth/)
 for(let i=0;i<260*60;i++){operate(s,h);routePods(o,rover)}
 assert.equal(o.supply.delivered,1)
 assert.equal(o.region.sent,4)
 assert.equal(o.parts,initial)
 old(s)
 console.log('Shared UT delivered Earth kits, then equipped Kepler.')
}
{
 // 1.8 allowed a bore within 2 m of the new unloading point. Also
 // exercise a battery placed between opening the map and commissioning.
 const s=openColony(),o=s.o
 motorState(o)
 const well=o.buildings.find(b=>b.kind==='well'&&b.site===0)
 o.buildings.splice(o.buildings.indexOf(well),1)
 o.sites[0].well=false
 assert.equal(placeCheck(o,'well',-100,35,rover,h),'')
 Object.assign(well,{x:-100,z:35});o.buildings.push(well);o.sites[0].well=true
 const p=region(o)
 assert.equal(p.districts[0].bay.z,25)
 o.buildings.push({kind:'battery',x:24,z:10})
 assert.equal(regionCommand(o,0,'start',record),'')
 assert.notEqual(p.hub.items[0].x,24)
 for(let i=0;i<180*60;i++)operate(s,h)
 assert.equal(p.sent,4)
 assert.equal(p.districts[0].status,'running')
 checkRegion(o)
 console.log('Legacy bore inside original truck bay · redirected and commissioned with late battery placement.')
}
