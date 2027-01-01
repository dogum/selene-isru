import assert from 'node:assert/strict'
import {newSite} from './sandbox.js'
import {allBuildings,placeBuilding} from './layout.js'
import {elevation} from './relief.js'
import {connect,links,stock,transfer,slots,stepFlow} from './flow.js'
import {conveyorGroups} from './shared-lane.js'
import {snapshot,validate} from './saves.js'
import {STEP} from './sim.js'
const s=newSite('connecting-ridge',626)
let o=s.o
const cam={mode:'overview',getPosition:()=>[3,4],rover:{x:22,z:16}}
function build(kind,x,z){
 assert.equal(placeBuilding(s,{x,z,kind,yaw:0},cam,(x,z)=>elevation(o.moon.site,x,z)),'')
 return allBuildings(o).find(b=>b.x===x&&b.z===z).id
}
const a=build('warehouse',-30,-16),b=build('warehouse',30,-16),power=build('reactor',0,-36)
for(const id of [a,b])assert.equal(connect(o,power,id,'power','power'),'')
for(const item of ['kits','metal']){
 assert.equal(connect(o,a,b,'belt',item,2),'')
 assert.equal(transfer(o,a,item,32),32)
}
assert.equal(transfer(o,b,'metal',80),80)
function run(t){
 const belts=links(o).filter(e=>e.mode==='belt')
 assert.equal(conveyorGroups(belts).groups.size,1)
 for(let i=0;i<t/STEP;i++){
  stepFlow(o,STEP)
  const q=belts.flatMap(l=>l.packets.map(p=>p.u)).sort((a,b)=>a-b)
  for(let j=1;j<q.length;j++)assert(q[j]-q[j-1]>=1/slots(belts[0])-1e-8,'mixed pitches must not overlap')
  for(const e of belts)assert.equal(stock(o,a,e.item)+stock(o,b,e.item)+e.packets.length,32+(e.item==='metal'&&stock(o,b,e.item)===80?80:0))
 }
}
run(2)
assert.equal(stock(o,a,'metal'),32,'a full receiving bin cannot block the other product')
assert(stock(o,a,'kits')<32)
assert.equal(transfer(o,b,'metal',-80),-80)
run(2)
assert(links(o).filter(e=>e.mode==='belt').every(e=>e.packets.length))
o=validate(snapshot(s,cam,-1)).sim.o
run(45)
for(const item of ['kits','metal'])assert.equal(stock(o,b,item),32)
console.log('Mixed conveyor · one deck, two products, full bin, separation, reload and exact delivery')
