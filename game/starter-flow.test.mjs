import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {initFlow,nodes,links,connect,editLink,stock,stepFlow} from './flow.js'
import {starterFlow} from './starter-flow.js'
import {STEP} from './sim.js'
import {snapshot,validate} from './saves.js'

const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b)
const start=()=>{
 const s=openColony()
 initFlow(s.o)
 return s
}
const get=(o,kind)=>nodes(o).find(n=>n.kind===kind).id
const join=(o,a,b,item)=>{
 assert.equal(connect(o,get(o,a),get(o,b),item==='ice'?'belt':'pipe',item),'')
 return links(o).at(-1)
}
const tick=(s,n,take=()=>1)=>{
 while(n--){
  s.dig=s.belt=s.split=s.flow=0
  starterFlow(s,STEP,take);stepFlow(s.o,STEP,take)
 }
}
const mass=s=>{
 const o=s.o
 let kg=(s.bin+s.cargo.length+s.buffer)*.045+s.tank
 for(const n of nodes(o))for(const k of ['ice','oxygen','water','hydrogen'])kg+=(n.kind==='hub'?stock(o,n.id,k):n.b?.storage[k]||0)
 for(const e of links(o))kg+=e.packets.reduce((v,p)=>v+p.qty,0)
 return kg
}
{
 const s=start(),o=s.o
 const original=JSON.stringify(s)
 starterFlow(s,STEP,()=>assert.fail('A stock colony requested extra power'))
 assert.equal(JSON.stringify(s),original)
 join(o,'miner','plant','ice')
 const oxygen=join(o,'plant','pipe','oxygen')
 join(o,'pipe','hub','oxygen')
 const before=mass(s)
 tick(s,300,()=>0)
 near(mass(s),before);near(s.made,5);near(s.processed,0)
 let draw=0
 tick(s,1500,k=>{draw+=k*STEP;return 1})
 assert(s.made>5&&s.processed>0&&o.oxygen>0&&oxygen.delivered>0&&draw>10)
 near(mass(s),before+(s.made-5)*.045)
 const resumed=validate(snapshot(s,{mode:'suit',getPosition:()=>[0,0],rover:{x:0,z:0}},-1)).sim
 tick(resumed,240);tick(s,240)
 assert.deepEqual(resumed.o.flow,s.o.flow)
 near(mass(resumed),mass(s))
}
{
 const s=start(),o=s.o
 join(o,'hub','belt','ice')
 join(o,'belt','water','ice')
 const line=join(o,'water','hub','water')
 const before=mass(s),water=o.water
 tick(s,2400) // Two lifted belt runs, the filter and the pipe to Hab 01.
 assert(line.delivered>0&&o.water>water)
 near(mass(s),before)
 assert.equal(editLink(o,line.id,'remove'),'')
 const handoff=o.water
 tick(s,480)
 assert(o.water>handoff)
 near(mass(s),before)
}
{
 const s=start(),o=s.o
 join(o,'belt','hub','ice')
 const initial=mass(s),raw=o.raw
 o.airCall=true
 tick(s,150);near(o.raw,raw);near(s.buffer,5)
 o.airCall=false
 tick(s,600)
 assert(o.raw>raw&&s.buffer>=1)
 near(mass(s),initial+(s.made-5)*.045)
}
console.log('Landed machines · idle equivalence, powered side ports, water return, reload, air priority and mass passed.')
