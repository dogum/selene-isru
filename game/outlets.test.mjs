import assert from 'node:assert/strict'
import {newSite} from './sandbox.js'
import {placeBuilding,byId} from './layout.js'
import {factoryAction} from './factory.js'
import {transfer,connect,stepFlow,editLink,links} from './flow.js'
import {ore,extract} from './geology.js'
import {validate,snapshot} from './saves.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {elevation} from './relief.js'
import {stations} from './stations.js'

const site='connecting-ridge',h=(x,z)=>elevation(site,x,z)
const cam={mode:'overview',getPosition:()=>[0,5],rover:{x:9,z:12}}
const build=(s,kind,x,z)=>{
 assert.equal(placeBuilding(s,{kind,x,z},cam,h),'')
 return s.o.layout.items.at(-1)
}
const run=(s,time)=>{for(let i=0;i<Math.round(time/STEP);i++)operate(s,h)}
{
 const s=newSite(site,626),o=s.o
 const source=build(s,'reactor',-38,-18),store=build(s,'warehouse',-29,-18)
 const pipe=build(s,'pipe',-22,-18),market=build(s,'exchange',-30,-38)
 assert.equal(connect(o,source.id,market.id,'power'),'')
 const order=(b,kind)=>{
  const cmd='outlet.'+b.id+'.'+kind
  assert(stations(s,cam,{height:h}).find(a=>a.instance===b.id).actions.some(a=>a.cmd===cmd))
  factoryAction(s,cmd)
 }
 transfer(o,pipe.id,'oxygen',33)
 transfer(o,store.id,'slag',540)
 transfer(o,store.id,'kits',18)
 run(s,1)
 assert(!pipe.released&&!store.released,'Storage must default to keeping everything')
 order(pipe,'vent');order(store,'stack');order(store,'export')
 market.off=true
 run(s,31)
 assert.equal(pipe.storage.oxygen,24)
 assert.equal(pipe.released.oxygen,9)
 assert.equal(store.storage.slag,240)
 assert(Math.abs(store.released.slag-300)<1e-9)
 assert.equal(store.storage.kits,18)
 market.off=false
 order(pipe,'vent');order(store,'stack')
 transfer(o,store.id,'slag',30);transfer(o,pipe.id,'oxygen',7)
 run(s,31)
 assert.equal(store.storage.kits,6)
 assert.equal(store.storage.slag,270)
 assert.equal(pipe.storage.oxygen,31)
 for(const [k,n] of Object.entries({oxygen:9+o.consumed,slag:300,kits:12}))assert(Math.abs(o.factory.used[k]-n)<1e-9)
 const copy=validate(snapshot(s,cam,-1)).sim
 assert.deepEqual(byId(copy.o,store.id).released,store.released)
 store.released.kits=-1
 assert.throws(()=>validate(snapshot(s,cam,-1)),/Invalid outlet/)
}
// Working the next bench does not increase the yield of the dry mare,
// reset the surface for a second drill, or grant an infinite reserve.
for(const name of [site,'apollo-17']){
 const s=newSite(name,626),o=s.o
 const mine={kind:'miner',storage:{},x:960,z:0,overflow:{deep:true}}
 if(name!==site){assert(!extract(o,mine,.045));continue}
 const face=ore(o,mine).face
 for(let i=0;i<face;i++)assert(extract(o,mine,.045))
 assert(!extract(o,{...mine,overflow:{}},.045))
 assert.equal(ore(o,mine).remaining,15*face*.045)
 assert(ore(o,mine).deep)
 assert(extract(o,mine,.045))
 const copy=validate(snapshot(s,cam,-1)).sim.o
 assert.equal(ore(copy,mine).left,15*face-1)
 copy.geology.used[ore(copy,mine).key]=16*face
 assert(!extract(copy,mine,.045))
}
// The short line goes cold between arrivals. The long line still holds
// multiple parcels. Every fourth turn must still go to the short branch.
for(const priority of [false,true]){
 const s=newSite(site,626),o=s.o
 const source=build(s,'reactor',-39,20)
 const tank=build(s,'warehouse',-30,20),near=build(s,'warehouse',-22,20),far=build(s,'warehouse',60,20)
 assert.equal(connect(o,source.id,far.id,'power'),'')
 for(const dest of [far,near])assert.equal(connect(o,tank.id,dest.id,'belt','kits',2),'')
 const [a,b]=links(o).slice(-2)
 if(priority)editLink(o,a.id,'priority')
 const tick=n=>{for(let i=0;i<n;i++)stepFlow(o,.1)}
 for(let i=0;i<40;i++){
  transfer(o,tank.id,'kits',1)
  tick(13)
 }
 tick(220)
 assert.equal(a.delivered,priority?30:20)
 assert.equal(b.delivered,priority?10:20)
 assert.equal(a.packets.length+b.packets.length,0)
 editLink(o,a.id,'toggle')
 transfer(o,tank.id,'kits',1);tick(30)
 assert.equal(a.delivered+b.delivered,41)
}
console.log('Player-built outlets · working reserves, quantities, reload, deep claims and sparse 1:1 / 3:1 dispatch passed')
