// Meter both sides of real, switched cables. Drive deterministic irradiance
// into the same step used by the colony, then check production and custody.
import assert from 'node:assert/strict'
import {newSite} from './sandbox.js'
import {allBuildings,placeBuilding,byId} from './layout.js'
import {links,connect,stepFlow,powered,transfer} from './flow.js'
import {workshops,refine} from './layout-flow.js'
import {gridReport,moonPower,priorityOf,gridOrder} from './island-power.js'
import {snapshot,validate} from './saves.js'
import {STEP} from './sim.js'
import {freshVisit} from './ridge-snapshot.js'
import {stations} from './stations.js'
import {flag} from './surface.js'
import {elevation} from './relief.js'
import {operate} from './occupation.js'

const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:7,z:16}}
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b)
function base(){
 const s=newSite('connecting-ridge',626),o=s.o
 function build(kind,x,z){
  assert.equal(placeBuilding(s,{kind,x,z},cam),'',kind)
  return allBuildings(o).find(b=>b.x===x&&b.z===z)
 }
 function wire(a,b,mode='power',item=mode){
  assert.equal(connect(o,a.id,b.id,mode,item),'')
  return links(o).at(-1)
 }
 const cmd=(op,b,param)=>gridOrder(o,['grid',op,b.id,param].join('.'))
 return {s,o,build,wire,cmd}
}
{
 const {s,o,build,wire,cmd}=base()
 const sun=build('solar',-65,-40),pump=build('water',-48,-40)
 const cell=build('battery',-26,-40),mill=build('bench',-12,-40)
 wire(pump,sun);wire(mill,cell)
 const bridge=wire(cell,pump)
 cell.charge=1
 const step=()=>{
  const {take,finish}=moonPower(s,1,()=>1)
  const paid=take(6,mill.id)
  take(1,pump.id)
  finish()
  return paid
 }
 close(step(),1)
 close(cell.charge,1+2/60)
 assert.match(cmd('breaker',bridge),/open/)
 close(step(),1)
 close(cell.charge,1-4/60)
 const grids=gridReport(o)
 assert.equal(grids.length,2)
 const left=grids.find(g=>g.nodes.includes(sun)),right=grids.find(g=>g.nodes.includes(mill))
 close(left.gen,9);close(left.draw,1);close(left.cap,0)
 close(right.gen,0);close(right.draw,6);close(right.cap,6)
 // Spare power on the wrong side of an open switch cannot run the mill.
 cell.charge=0;close(step(),0)
 assert.equal(gridReport(o).find(g=>g.id===cell.id).shed,6)
 cmd('shore',mill)
 let grid=moonPower(s,1,()=>1)
 close(grid.take(3),0);grid.finish()
 cmd('shore',pump)
 grid=moonPower(s,1,()=>1)
 close(grid.take(3),1);grid.finish()
 assert.match(cmd('switch',sun),/isolated/)
 close(step(),0);assert(!powered(o,pump.id));close(s.gen,0)
 assert(!gridReport(o).find(g=>g.id===sun.id).enabled)
 const copy=validate(snapshot(s,cam,-1)).sim
 assert.equal(copy.o.flow.shore,pump.id)
 assert(links(copy.o).find(e=>e.id===bridge.id).breaker)
 assert(!powered(copy.o,pump.id))
 cmd('switch',sun);cmd('breaker',bridge)
 assert.equal(gridReport(o).length,1)
 close(step(),1);close(cell.charge,2/60)
}
{
 const {s,o,build,wire,cmd}=base()
 const sun=build('solar',-60,-38),cell=build('cell',-44,-38)
 const store=build('battery',-30,-38),home=build('home',-15,-38)
 const mill=build('bench',3,-38),water=build('water',18,-38)
 wire(sun,cell);wire(cell,store);wire(store,home);wire(home,mill);wire(mill,water)
 transfer(o,cell.id,'propellant',1)
 store.charge=2
 assert.equal(priorityOf(home),'vital')
 assert.equal(priorityOf(mill),'normal')
 assert.match(cmd('reserve',home),/Shadow reserve/)
 o.shadow=true
 let p=moonPower(s,1,()=>0)
 close(p.take(5,mill.id),0)
 close(p.take(2),0)
 close(p.take(3,home.id),1)
 close(p.take.surplus(3,home.id),0)
 close(p.take(.5,water.id,home.id),0)
 p.finish()
 close(s.draw,3);close(s.gen,3);close(store.charge,2)
 close(cell.storage.propellant+cell.storage.water,1)
 close(cell.storage.water,3/60/(16/9))
 cmd('priority',water,'vital')
 store.charge=2
 cell.storage.propellant=0
 p=moonPower(s,1,()=>0)
 close(p.take(3,home.id),1)
 close(p.take(3,water.id),1)
 close(p.take(.5,water.id,home.id),1)
 close(p.take(5,mill.id),0)
 p.finish()
 close(store.charge,2-6.5/60)
 o.shadow=false
 p=moonPower(s,1,()=>1)
 close(p.take(3,home.id),1)
 close(p.take(5,mill.id),1)
 close(p.take.surplus(2,home.id),.5)
 p.finish();close(s.gen,9);close(s.draw,9)
 const copy=validate(snapshot(s,cam,-1)).sim
 assert.equal(priorityOf(byId(copy.o,water.id)),'vital')
 assert(gridReport(copy.o)[0].nightReserve)
 assert.throws(()=>{mill.gridPriority='everything';validate(snapshot(s,cam,-1))},/electrical settings/)
}
{
 // A protected drive wins even though the refinery requests first. The
 // second dispatch already contains the first tick's measured reservation.
 const {s,o,build,wire,cmd}=base()
 const sun=build('solar',-60,-38),ref=build('refinery',-44,-38)
 const bench=build('bench',-28,-38),pump=build('water',-10,-38)
 wire(sun,ref);wire(ref,bench);wire(bench,pump)
 transfer(o,pump.id,'ice',1);transfer(o,ref.id,'ice',2)
 cmd('priority',pump,'vital');cmd('priority',ref,'normal');cmd('priority',bench,'spare')
 const step=()=>{
  const {take,finish}=moonPower(s,STEP,()=>1)
  refine(o,STEP,take,true)
  workshops(s,STEP,take,true)
  finish()
 }
 step();step()
 close(pump.kw,3);close(ref.kw,6);close(bench.kw,0)
 sun.transmission=.5
 pump.derate=.5;step();step()
 close(pump.kw,1.5);close(pump.rate,.5);close(ref.kw,3)
 close(s.gen,4.5);assert.match(sun.why,/50% transmission/)
 const g=gridReport(o)[0]
 close(g.gen,g.draw);close(g.demand,12+1.5+7)
 pump.derate=0
 const p=moonPower(s,STEP,()=>1)
 close(p.take(3,pump.id),0);close(p.take.heat(.35,pump.id),1)
 p.finish();close(s.draw,.35)
}
{
 const {s,o,build,wire}=base()
 const sun=build('solar',-60,-38),a=build('tank',-44,-38),b=build('pipe',-28,-38)
 wire(sun,a);wire(a,b)
 const pipe=wire(a,b,'pipe','water')
 transfer(o,a.id,'water',1)
 function run(t){
  for(let i=0;i<t*60;i++){
   const p=moonPower(s,STEP,()=>1)
   stepFlow(o,STEP,p.take);p.finish()
  }
 }
 run(1)
 assert(pipe.packets[0]?.u>0)
 const head=pipe.packets[0].u
 b.frozen=true
 run(4)
 assert.equal(pipe.why,'Frozen port');close(pipe.packets[0].u,head)
 close(pipe.delivered,0);close(s.draw,0)
 b.frozen=false;run(7)
 close(pipe.delivered,1)
 close(a.storage.water+b.storage.water,1)
}
{
 // An intentional load break leaves a restorable line without screaming.
 // The separate unscheduled cable fault is covered by faults.test.mjs.
 const s=validate(JSON.stringify(freshVisit())).sim,o=s.o
 const h=(x,z)=>elevation('connecting-ridge',x,z)
 const id=o.visit.feeder
 gridOrder(o,'grid.breaker.'+id)
 for(let i=0;i<120;i++)operate(s,h)
 const list=stations(s,cam,{height:h})
 assert.equal(list.find(p=>p.id==='line'+id).status,'Breaker open')
 assert.deepEqual(list.filter(flag).map(p=>p.name+' '+p.status),[])
 assert(!powered(o,o.visit.ids.cut))
 gridOrder(o,'grid.breaker.'+id)
 assert(powered(o,o.visit.ids.cut))
}
console.log('Local grids · split and rejoin, shed order, shadow reserve, recovery heat, loaded pipe freeze and quiet Meridian breakers passed')
