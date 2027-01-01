import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {motorState,bookTrip,motorStep,checkMotors,tripBlocked,motorOrder,destination,loadText,districtObstacles} from './motor-line.js'
import {validate,snapshot} from './saves.js'
import {region,checkRegion} from './region.js'
import {change,stock} from './districts.js'
import {carrierHold} from './supply-transfer.js'
const bytes=readFileSync('dist/ground.bin'),dt=1/60
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const h=terrainWorks(terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis))
const power=()=>1,record=()=>{},cam={mode:'orbit',rover:{x:6.7,z:12.9},getPosition:()=>[0,0]}
function prepare(){
 const s=openColony(),o=s.o
 o.parts=24
 const p=region(o)
 motorState(o)
 for(const d of p.districts){
  o.sites[d.index].scanned=true
  d.status='running';d.built=4;d.produced=240;d.deposit-=d.produced
  for(const a of d.items)a.state='online'
  assert(change(d,'water',d.produced))
 }
 assert.equal(districtObstacles(o).length,5*p.districts.length+1)
 checkRegion(o)
 return s
}
const order=(o,k,index,amount=k==='utility'?4:80)=>{
 const p=o.region,d=p.districts[index]
 return bookTrip(o,k,{id:p.next++,site:d.id,...d.bay,name:d.name,amount})
}
function step(o,n=1,input){
 while(n-->0){o.t+=dt;motorStep(o,h,dt,power,true,record,input)}
}
function reload(s){
 checkMotors(s.o);checkRegion(s.o)
 return validate(snapshot(s,cam,-1)).sim
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// The two machines can service a single remote pump or work in parallel at
// different fields. Do not borrow water from the thermal tank, or let a new
// order take over the vehicle between physical transfers.
let closest=Infinity,longest=0
for(let i=0;i<3;i++)for(let j=0;j<3;j++){
 const s=prepare(),o=s.o,m=o.motors,p=o.region,{utility:u,tanker:t}=m.units
 assert(order(o,'tanker',i))
 assert(order(o,'utility',j))
 assert.match(carrierHold(o,null,'utility'),/district/)
 assert(!order(o,'utility',i))
 assert(!order(o,'tanker',j))
 assert(!motorOrder(o,'tanker','repeat'))
 assert.equal(destination(t).site,p.districts[i].id)
 let n=0
 while(n++<180/dt&&(t.mode!=='idle'||u.mode!=='idle')){
  step(o)
  closest=Math.min(closest,distance(t,u))
  if(n%60===0){checkMotors(o);checkRegion(o)}
 }
 longest=Math.max(longest,o.t)
 assert.deepEqual([u.cycles,t.cycles,u.mode,t.mode],[1,1,'idle','idle'])
 assert.equal(stock(p.hub,'water'),80)
 assert.equal(stock(p.districts[i],'water'),160)
 assert.equal(stock(p.districts[j],'kits'),4)
 assert.equal(o.parts,20)
 assert.equal(m.water,1200);assert.equal(m.ballast,0)
 assert.equal(o.exported,0)
 assert(!u.trip&&!t.trip)
 assert(t.dist>150&&u.dist>150&&t.spent>0&&u.spent>0)
}
assert(closest>6)
console.log('Nine regional route pairings ·',Math.ceil(longest),'s longest paired round trip including parking ·',closest.toFixed(2),'m minimum separation')
// Inspect each leg while holding the loader, swapping drivers and reloading.
// A tow changes location but cannot duplicate the water already aboard.
{
 let s=prepare(),o=s.o
 assert(order(o,'tanker',1))
 let v=o.motors.units.tanker
 motorOrder(o,'tanker','loader')
 step(o,60/dt)
 assert.match(v.hold,/Loading arms/)
 assert.equal(v.load,0)
 s=reload(s);o=s.o;v=o.motors.units.tanker
 motorOrder(o,'tanker','manual')
 motorOrder(o,'tanker','loader')
 step(o,3/dt,{id:'tanker',brake:true,work:true})
 assert(v.service>0&&v.service<1)
 s=reload(s);o=s.o;v=o.motors.units.tanker
 assert.equal(v.mode,'hold')
 motorOrder(o,'tanker','manual')
 step(o,3/dt,{id:'tanker',brake:true,work:true})
 assert.equal(v.load,.2);assert.equal(loadText(v),'80 L');assert.equal(v.trip.stage,'unload')
 assert(!motorOrder(o,'tanker','recall'))
 assert(motorOrder(o,'tanker','tow'))
 assert.equal(stock(o.region.hub,'water'),0)
 s=reload(s);o=s.o;v=o.motors.units.tanker
 const copy=structuredClone(o)
 copy.motors.units.tanker.load=1
 assert.throws(()=>checkMotors(copy),/Invalid fleet/)
 motorOrder(o,'tanker','dispatch')
 o.noLink=true
 step(o,2/dt)
 assert.equal(v.hold,'Relay offline')
 o.noLink=false
 step(o,60/dt)
 s=reload(s)
 assert.equal(stock(s.o.region.hub,'water'),80)
 assert.equal(s.o.region.received,80)
}
// A held order can be recalled until loaded. Stopping the convoy does not
// let an Earth pickup take over either the empty or the loaded truck.
{
 let s=prepare(),o=s.o
 assert(order(o,'utility',2))
 o.parts=0
 step(o,20/dt)
 const u=o.motors.units.utility
 assert.match(u.hold,/kits/)
 assert(motorOrder(o,'utility','recall'))
 assert(!u.trip)
 assert(!motorOrder(o,'utility','recall'))
 step(o,30/dt)
 assert.equal(u.mode,'idle')
 o.parts=1
 assert(order(o,'utility',2,1))
 for(let i=0;i<30/dt&&!u.load;i++)step(o)
 assert.equal(o.parts,0)
 assert.equal(u.load,.1)
 motorOrder(o,'utility','pauseAll')
 assert(!motorOrder(o,'utility','recall'))
 assert.match(carrierHold(o,null,'utility'),/district/)
 s=reload(s);o=s.o
 motorOrder(o,'utility','resumeAll')
 step(o,130/dt)
 assert.equal(o.region.sent,1)
 assert.equal(o.parts,0)
 assert(!tripBlocked(o,'utility'))
 assert.equal(o.motors.units.utility.cycles,1)
}
{
 // Rebook as soon as a truck returns. A new order at the occupied home
 // berth must clear before a second vehicle enters. Also cross a recharge.
 let s=prepare(),n=0
 while(n++<480/dt){
  const o=s.o,{utility:u,tanker:t}=o.motors.units
  if(!u.trip&&u.cycles<3&&o.t>10.8)assert(order(o,'utility',1))
  if(!t.trip&&t.cycles<3)assert(order(o,'tanker',0))
  if(t.cycles===3&&u.cycles===3)break
  step(o)
  assert(distance(t,u)>6)
  if(n%1260===0)s=reload(s)
 }
 const {region:p,motors:m}=s.o
 assert.equal(p.received,240);assert.equal(p.sent,12)
 assert.equal(m.water,1200);assert.equal(m.ballast,0)
 checkRegion(s.o);checkMotors(s.o)
}
// After delivering an Earth pod, UT can receive a new job while pulling
// out of Hab. The vehicle still inside the apron has to clear it first,
// even when a loaded tanker has already been issued the next ticket.
{
 const o=prepare().o,{utility:u,tanker:t}=o.motors.units
 assert(order(o,'tanker',2))
 for(let i=0;i<120/dt&&(!t.load||distance(t,destination(t))>15);i++)step(o)
 assert(t.load&&t.ticket)
 Object.assign(u,{x:29.7,z:20.8,yaw:-1.93,speed:1.65,mode:'park'})
 assert(order(o,'utility',0))
 for(let i=0;i<145/dt&&(t.trip||u.trip);i++){
  step(o)
  assert(distance(t,u)>6)
 }
 assert.equal(o.region.received,80);assert.equal(o.region.sent,4)
 assert(!t.trip&&!u.trip)
 checkRegion(o);checkMotors(o)
}
console.log('Regional freight · berth priority, recovery, live reassignment, manual loading, recall and reload passed.')
