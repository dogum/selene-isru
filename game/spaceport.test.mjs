import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {initFlow,transfer,connect,powered,stepFlow,stock,removalHold} from './flow.js'
import {placeBuilding} from './layout.js'
import {shipOrder,spaceStep,proof,yard} from './spaceport.js'
import {bill,spec,predict} from './flight.js'
import {designer} from './flight-console.js'
import {stations} from './stations.js'
import {snapshot,validate} from './saves.js'
const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:7,z:16}}
const s=openColony(),o=s.o
initFlow(o)
o.layout.freeBuild=true
function add(kind,x,z=-88){
 assert.equal(placeBuilding(s,{kind,x,z},cam,()=>0),'')
 const b=o.layout.items.at(-1)
 if(!powered(o,b.id))assert.equal(connect(o,'hub',b.id,'power'),'')
 return b
}
const a=add('pad',-90),b=add('pad',-40),w=add('warehouse',-112),tank=add('fuelTank',-118,-68)
const run=(b,...args)=>shipOrder(o,b.id,...args)
const dt=.1
function tick(t=1){
 for(let i=0;i<Math.round(t/dt);i++){stepFlow(o,dt);spaceStep(o,dt,()=>1)}
}
const order=(b,delta=0)=>{
 for(const [k,v] of Object.entries(bill(b.ship.design)))transfer(o,b.id,k,v+(k==='propellant'?delta:0))
 run(b,'stack','lines');tick(19);assert.equal(b.ship.progress,1)
}
const original=yard(o,a),adjacent=yard(o,b)
assert.notEqual(original.design,adjacent.design)
assert.match(designer(o,a),/Orbit only/)
assert(stations(s,cam).some(p=>p.instance===a.id&&p.actions.some(q=>q.cmd==='ship.'+a.id)))
// Direct lines. The pad has no access to remote cargo until it arrives.
run(a,'plan','scout')
const d=original.design,batch=bill(d)
for(const [k,v] of Object.entries(batch)){
 const src=k==='propellant'?tank:w
 assert.equal(connect(o,src.id,a.id,src===tank?'pipe':'belt',k),'')
 assert.equal(transfer(o,src.id,k,v),Math.min(v,src===tank?72:v))
}
run(a,'stack','lines');tick(120)
assert.equal(original.progress,0)
assert.match(original.note,/Propellant/)
assert.equal(transfer(o,tank.id,'propellant',batch.propellant-72),batch.propellant-72)
tick(200)
assert.equal(original.progress,1)
assert(stock(o,a.id,'propellant')<1e-7)
assert(removalHold(o,a))
assert.match(run(a,'fire'),/extra/)
transfer(o,a.id,'propellant',4)
run(a,'fire')
assert.equal(original.stand,5)
run(a,'launch','proof');assert.equal(original.countdown,null)
tick(5.2)
assert.match(original.note,/Measured/)
assert(Math.abs(a.storage.propellant-(4-5*spec(d).thrust/(426*9.80665)))<1e-7)
run(a,'launch','proof');tick(14)
assert(original.flight.slew)
run(a,'fly','auto')
const saved=validate(snapshot(s,cam,0)).sim.o,copy=saved.layout.items.find(v=>v.id===a.id)
tick(200)
for(let i=0;i<2000;i++)spaceStep(saved,.1,()=>1)
assert.deepEqual(copy.ship.flight,original.flight)
assert.equal(original.flight.phase,'orbit')
assert.equal(o.space.crewOrbit,0)
assert.equal(proof(o,d),0)
assert.equal(proof(o,adjacent.design),-1)
run(a,'release')
// Same blueprint on two pads. Each pays for its own stack.
run(b,'plan',0)
assert.deepEqual(adjacent.design,d)
run(a,'repeat','lines');run(b,'repeat','lines')
for(const pad of [a,b])for(const [k,q] of Object.entries(batch))transfer(o,pad.id,k,q)
tick(210)
assert.equal(o.space.orbits,3)
assert(a.ship.order&&b.ship.order)
tick(30);assert.equal(o.space.orbits,3,'Repeated without paying')
for(const pad of [a,b])run(pad,'cancel')
// Rehearsal cannot qualify hardware or generate salvage.
run(b,'change','offset',1);run(b,'practice','assist');tick(40)
assert.equal(adjacent.flight.reason,'tip')
assert.equal(o.space.craters.length,0)
run(b,'clear');assert.equal(proof(o,adjacent.design),-1)
order(b);run(b,'launch','proof');tick(50)
assert.equal(adjacent.flight.reason,'tip')
assert.equal(o.space.craters.length,1)
const scrap=adjacent.wreck.salvage,prior=stock(o,b.id,'metal')
run(b,'reclaim');run(b,'reclaim')
assert.equal(stock(o,b.id,'metal'),prior+scrap)
// The 2.6 article is an actual stock conversion, not a free preset.
transfer(o,b.id,'rocket',1);run(b,'strip');run(b,'plan','trial')
assert.equal(spec(b.ship.design).dry,185)
assert.equal(stock(o,b.id,'rocket'),0)
assert.equal(stock(o,b.id,'propellant'),9)
run(b,'stack','lines');tick(19);assert.equal(b.ship.progress,1)
run(b,'launch','proof');tick(120)
assert.equal(adjacent.flight.reason,'short')
run(b,'reclaim')
run(b,'plan','return')
assert.match(designer(o,b),/Orbit \+ return/)
order(b)
run(b,'launch','proof');tick(16);run(b,'fly','auto');tick(230)
assert.equal(adjacent.flight.phase,'orbit')
assert(predict(b.ship.design).canLand)
run(b,'target','x',-85);run(b,'land','assist');tick(650)
assert.equal(adjacent.flight.phase,'landed')
assert(Math.abs(adjacent.flight.x+85)<1)
run(b,'reclaim')
assert(b.storage.propellant>20)
assert.equal(o.space.landings,1)
assert.equal(validate(snapshot(s,cam,0)).sim.o.space.orbits,4)
// Transfer is paid once, and a simulator cannot trade even if repeat was just armed.
run(a,'plan','scout')
run(a,'change','cargo',1)
order(a)
run(a,'launch','proof');tick(16);run(a,'fly','auto');tick(230)
assert.equal(a.ship.flight.phase,'orbit')
const control=stock(o,a.id,'electronics'),seal=stock(o,a.id,'seals')
run(a,'release');run(a,'release')
assert.equal(o.space.freight,20)
assert.equal(o.space.exchange.length,1)
tick(89)
assert.equal(stock(o,a.id,'electronics'),control)
tick(2)
assert.equal(stock(o,a.id,'electronics'),control+1)
assert.equal(stock(o,a.id,'seals'),seal+1)
run(a,'repeat','lines');run(a,'practice','assist');tick(230)
assert.equal(a.ship.flight.phase,'orbit')
assert.equal(o.space.orbits,5)
assert.equal(o.space.freight,20)
assert.equal(o.space.exchange.length,0)
assert.equal(a.ship.repeat,false)
console.log('Pads · belt & pipe delivery, static test, save/resume, independent repeat, crash recovery, stand conversion, orbital return, paid exchange and rehearsal isolation passed')
