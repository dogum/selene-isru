import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {initLayout,placeBuilding,removeBuilding,primary} from './layout.js'
import {transit,logistics,direct,capacityKg} from './fleet.js'
import {carryActions,carryOrder,carryStep} from './carry.js'
import {robotStep,assign} from './robots.js'
import {stock,transfer,initFlow,editLink,connect,attached} from './flow.js'
import {snapshot,validate} from './saves.js'
import {cellPower,yieldKWh} from './night.js'
import {launchHold,launch,industryStep} from './industry.js'

const cam={mode:'suit',rover:{x:6,z:12},getPosition:()=>[-24,23]}
const reload=s=>validate(snapshot(s,cam,-1)).sim
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b)
const place=(s,kind,x,z)=>{
 assert.equal(placeBuilding(s,{kind,x,z}), '')
 return s.o.layout.items.at(-1)
}
const start=()=>{
 const s=openColony()
 initLayout(s.o)
 s.o.layout.freeBuild=true
 return s
}
{
 // A real building, placed directly across the first leg. The planner
 // must route the chassis around it, without truncating an active load.
 const s=start(),o=s.o
 const w=place(s,'warehouse',-24,26)
 initFlow(o,true)
 assert.equal(capacityKg(o),16.2)
 assert(direct(o,0,0))
 let seen=false
 for(let i=0;!o.trips&&i<1200;i++){
  logistics(o,.2,()=>{})
  const p=transit(o)
  assert(Math.hypot(p.x-w.x,p.z-w.z)>=w.r+2.34)
  if(o.leg==='back'&&!seen){
   seen=true
   const ice=o.pending,block=place(s,'press',2,22)
   logistics(o,.2,()=>{})
   assert.match(o.wait,new RegExp('Blocked.*'+block.id))
   assert.equal(ice,o.pending)
   near(transit(o).x,p.x)
   assert.equal(removeBuilding(s,block.id),'')
   logistics(o,.2,()=>{})
   assert(Math.hypot(transit(o).x-p.x,transit(o).z-p.z)<=.45)
  }
 }
 assert(seen&&o.trips===1)
 near(o.raw,12.9)
}
{
 let s=start(),o=s.o
 const src=place(s,'warehouse',-24,26).id,dst=primary(o,'bench').id
 initFlow(o,true)
 o.components=0;o.parts=8
 transfer(o,src,'kits',1);transfer(o,src,'frames',2)
 const doOrder=(id,verb,item)=>{
  const command=carryActions(s,id,cam).find(a=>a.cmd.startsWith('carry:'+verb+':')&&a.cmd.endsWith(':'+item))
  assert(command,verb+' '+item+' at '+id)
  return carryOrder(s,command.cmd,cam)
 }
 doOrder(src,'take','kits')
 assert.equal(stock(o,src,'kits'),0)
 assert(!carryActions(s,dst,cam).some(a=>a.cmd.startsWith('carry:drop')))
 s=reload(s);o=s.o
 cam.getPosition=()=>[-9,21]
 doOrder(dst,'drop','kits')
 assert.equal(o.parts,9)
 doOrder(src,'worker','frames')
 assert.match(doOrder(dst,'deliver','frames'),/ORBIT-01/)
 assert.equal(stock(o,src,'frames'),2)
 const step=()=>{robotStep(s,.1,()=>1,true);carryStep(s,.1)}
 for(let i=0;i<900&&!o.bots[0].carry;i++)step()
 assert(o.bots[0].carry);assert.equal(stock(o,src,'frames'),1)
 s=reload(s);o=s.o
 assert.equal(o.components,0)
 // A full receiver can't delete the parcel. Redirect from the rack.
 transfer(o,dst,'frames',6)
 for(let i=0;i<1200&&o.bots[0].mode!=='dock';i++)step()
 assert.equal(o.bots[0].parcel.amount,1)
 transfer(o,dst,'frames',-6)
 assert.match(doOrder(dst,'redirect','0'),/ORBIT-01/)
 for(let i=0;i<1200&&!o.components;i++)step()
 assert.equal(o.components,1)
 assert.equal(stock(o,src,'frames'),1)
 assert.equal(o.bots[0].done,1)
 o.ingots=1
 assert.equal(connect(o,'cut',dst,'belt','metal'),'')
 assert(assign(o,1,'metal'))
 step()
 assert.equal(o.bots[1].mode,'dock');assert.equal(o.ingots,1)
}
{
 const s=start(),o=s.o
 place(s,'refinery',55,-30)
 const pad=place(s,'pad',58,-10),a=place(s,'cell',30,62),b=place(s,'cell',45,62)
 delete o.flow // 2.4 fixture. Migrate after placing all four machines.
 initFlow(o,true)
 o.shadow=true;o.fuel=18
 const toggle=(id,kind)=>{
  const link=attached(o,id).find(l=>l.mode===kind)
  assert(link,kind+' at '+id)
  assert.equal(editLink(o,link.id,'toggle'),'')
 }
 near(cellPower(s,1,0,12),12);near(a.kw,6);near(b.kw,6)
 toggle(a.id,'pipe')
 near(cellPower(s,1,0,12),6);near(a.kw,0);near(b.kw,6)
 toggle(b.id,'power')
 near(cellPower(s,1,0,12),0)
 near(18-o.fuel,18/60/yieldKWh)
 toggle(pad.id,'pipe')
 assert.match(launchHold(o),/pipe/)
 assert(!launch(o,'feed'))
 toggle(pad.id,'pipe')
 toggle(pad.id,'power')
 assert.match(launchHold(o),/Wire/)
 toggle(pad.id,'power')
 assert.equal(launchHold(o),'')
 const shop=primary(o,'bench')
 o.machine=true;o.metal=1
 toggle(shop.id,'power')
 industryStep(s,.05,()=>1,true,()=>{})
 near(o.casting,0);near(o.metal,1)
 toggle(shop.id,'power')
 industryStep(s,.05,()=>1,true,()=>{})
 assert(o.casting>0)
}
console.log('Freight · detour and blocked receiver, hand carry, ORBIT reload and redelivery, cut priority, pads, independent cells, workshop power passed.')
