import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {bank,checkCivil} from './civil.js'
import {depotState,available} from './depot.js'
import {operate} from './occupation.js'
import {validate,snapshot} from './saves.js'
import {motorState,motorOrder,checkMotors,heatCap,bays} from './motor-line.js'
import {kiteTake,kiteRelease,kitePilot,kitePose} from './kite-link.js'
const data=readFileSync('dist/ground.bin')
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const h=terrainWorks(terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),axis))
const cam={mode:'orbit',rover:{x:6.7,z:12.9},getPosition:()=>[0,0]}
const reload=s=>validate(snapshot(s,cam,-1)).sim
const step=(s,seconds,input)=>{for(let t=0;t<seconds*60;t++)operate(s,h,input)}
{
 const s=reload(openColony()),o=s.o,m=motorState(o),v=m.units.tanker
 bank(o);h.bindCivil(o.civil)
 motorOrder(o,'tanker','manual')
 Object.assign(v,{x:bays.north.x,z:bays.north.z})
 const pump={id:'tanker',brake:true,work:true}
 motorOrder(o,'','loader')
 step(s,5,pump)
 assert.equal(v.load,0)
 assert.match(v.hold,/Loading arms/)
 motorOrder(o,'','loader')
 step(s,5,pump)
 assert.equal(v.load,1);assert.equal(m.water,800)
 const copy=reload(s),u=copy.o.motors.units.tanker
 assert.equal(u.mode,'hold');assert.equal(u.speed,0);assert.equal(u.leg,'home')
 assert.equal(v.mode,'manual')
 u.load=0;assert.throws(()=>reload(copy),/Invalid fleet/)
 motorOrder(o,'tanker','dispatch')
 motorOrder(o,'','pauseAll');step(s,2)
 assert.equal(v.mode,'hold');assert.equal(v.x,bays.north.x)
 motorOrder(o,'','resumeAll')
 assert.equal(v.mode,'auto')
 assert.equal(m.handoffs,1)
 step(s,120);assert.equal(m.ballast,400);assert.equal(v.load,0)
 assert(Math.abs(heatCap(m)-9.28889)<.0001)
 assert(m.heat>0&&m.heat<=heatCap(m))
 v.charge=.01;motorOrder(o,'tanker','dispatch')
 motorOrder(o,'','charger');step(s,1)
 assert.match(v.hold,/Charger offline/)
 motorOrder(o,'','charger');step(s,4)
 assert(v.charge>.01);assert(Math.abs(v.charge-.01-m.charged*.9)<.0001)
 motorOrder(o,'tanker','hold')
 const q=v.charge
 step(s,2);assert(v.charge>q);assert.equal(v.mode,'hold')
 motorOrder(o,'tanker','charge')
 step(s,1);assert(!v.recharge)
 motorOrder(o,'','convoy');assert.equal(v.mode,'auto')
 checkMotors(o)
}
{
 let s=openColony()
 s.o.crates=1
 depotState(s.o);bank(s.o)
 const start=s.o.parts
 motorOrder(s.o,'','convoy')
 let benefit=0
 for(let t=0;t<300;t++){
  h.bindCivil(s.o.civil)
  if([42,85,121,157,193].includes(t))s=reload(s)
  step(s,1)
  checkMotors(s.o);checkCivil(s.o.civil)
  const m=s.o.motors
  if(s.o.shadow)benefit=Math.max(benefit,m.benefit)
  assert(s.battery>=0&&s.battery<=s.cap)
 }
 const o=s.o,m=o.motors
 assert.equal(o.exported,1);assert.equal(o.depot.received,1);assert.equal(available(o),0)
 assert.equal(o.parts,start+4);assert.equal(m.ballast,400);assert(m.tipped>0)
 assert.equal(o.civil.stock,m.tipped);assert.equal(m.dug,m.soil+o.civil.stock+400*m.units.digger.load)
 assert.equal(benefit,1);assert.equal(o.blackouts,0)
 console.log('Integrated convoy through shadow and 5 reloads:',m.tipped,'L soil,',m.ballast,'L thermal storage,',m.spares,'kits,',benefit,'kW peak heat relief.')
}
{
 const s=openColony(),o=s.o
 Object.assign(o,{crates:1,pad:true,refinery:true,fuel:9})
 assert(kiteTake(o));step(s,3)
 kitePilot(o,'kite',1,.5,false,false)
 step(s,3)
 assert(o.flight.trim.reserve<8&&o.flight.trim.reserve>=0)
 assert(Math.hypot(o.flight.trim.x,o.flight.trim.z)>1)
 assert(Number.isFinite(kitePose(o,'kite',h).anchorY))
 kiteRelease(o)
 const saved=reload(s);step(saved,65)
 assert.equal(saved.o.flight,null);assert.equal(saved.o.flights,1)
 assert.equal(saved.o.metal,2);assert.equal(saved.o.spent,9);assert.equal(saved.o.exported,1)
}
console.log('Manual pump, charger isolation, custody, heat storage, Kite trim and handoff passed.')
