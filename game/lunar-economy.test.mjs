import assert from 'node:assert/strict'
import {chargeRack,thermalOrder,thermalRelief,thermalStatus,charged,checkThermal,heatRack} from './lunar-economy.js'
import {openColony} from './sandbox.js'
import {region,regionCommand,checkRegion,districtForecast} from './region.js'
import {stock,change} from './districts.js'
import {carrierHold} from './supply-transfer.js'
import {motorState} from './motor-line.js'

const s=openColony(),o=s.o,log=[]
motorState(o)
let p=region(o)
const send=cmd=>assert.equal(regionCommand(o,0,cmd),'')
const refill=n=>{assert(change(p.hub,'water',n));p.received+=n}
const tick=(seconds,rate=1)=>{
 for(let i=0;i<seconds*60;i++){
  p.kw=0;chargeRack(o,1/60,()=>rate)
  assert(p.kw<=5*rate+1e-8)
 }
 checkRegion(o)
}
function cross(dark,interrupted=false,limit=2.1){
 o.interrupted=interrupted
 if(!dark&&o.shadow)o.cycles++
 o.shadow=dark
 for(let i=0;i<60*(dark?96:1);i++){
  const relief=thermalRelief(o,1/60,dark,limit,(_,title,body)=>log.push(title+' '+body))
  assert(relief<=limit-1.5+1e-8)
 }
 checkRegion(o)
}
assert(thermalOrder(o,'begin'))
o.shadow=true
refill(320);send('begin')
cross(true);cross(false)
assert.equal(p.watch.attempts,0,'no grade for joining an existing night')
tick(3,0)
assert.equal(charged(p),0)
tick(18,.5)
assert(Math.abs(p.hub.items.at(-1).progress-.5)<1e-7)
send('holdHeat');tick(90)
assert.equal(stock(p.hub,'water'),280)
p=o.region=JSON.parse(JSON.stringify(p))
send('target');tick(9)
assert.equal(charged(p),1)
cross(true);cross(false)
assert.equal(p.watch.best,0)
assert.match(p.watch.report,/40 L/)
assert.equal(p.watch.installed,1)
send('bank');tick(100)
assert.equal(charged(p),5)
assert.equal(thermalStatus(p).short,0)
cross(true);cross(false)
assert.equal(p.watch.streak,1)
assert.equal(p.watch.target,3)
assert.equal(charged(p),3)
cross(true);cross(false,true)
assert.equal(p.watch.streak,0)
assert.match(p.watch.report,/interrupted/)
assert.equal(p.watch.best,1)
tick(36)
assert.equal(charged(p),2)
refill(480)
for(const n of [2,3,4]){
 tick(90)
 cross(true)
 assert.equal(p.watch.used,n)
 cross(false)
}
assert.equal(p.watch.wins,1)
assert.equal(p.watch.active,false)
assert.equal(p.watch.installed,15)
assert.equal(charged(p),1)
assert.match(log.at(-1),/Three shadows/)
assert.equal(p.watch.wonCycle,o.cycles)
o.crew=4;send('begin')
assert.equal(p.watch.target,3)
assert.equal(thermalStatus(p).next,4)
assert.equal(charged(p),1)
tick(46)
assert.equal(charged(p),3)
const broken=structuredClone(p)
broken.watch.input+=1
assert.throws(()=>checkThermal(broken))
const twin=structuredClone(p)
twin.hub.items.push(heatRack('thermal-1',62,11))
twin.watch.mode='bank'
chargeRack({region:twin},1,()=>1)
checkThermal(twin)
assert.equal(twin.hub.items.at(-1).storage.jacket,40)
assert.equal(twin.kw,10)
console.log('Thermal stores · join in shadow, grid limits, 50% charge, reload, miss, banking, interrupted recovery, victory, four crew and a parallel rack passed.')
{
 const o=openColony().o
 motorState(o);const p=region(o)
 o.parts=0;assert.equal(regionCommand(o,0,'start'),'')
 assert.match(districtForecast(o)[0].reason,/4 more kits/)
 o.parts=4;regionCommand(o,0,'priority')
 assert.match(carrierHold(o,null,'utility'),/District/)
 regionCommand(o,0,'priority')
 assert.equal(carrierHold(o,null,'utility'),'')
 const d=p.districts[1]
 d.status='running';d.health=10
 assert.equal(districtForecast(o).at(-1).until,47)
 console.log('Live shortage ranking · Earth vs local priority and rated filter time passed.')
}
