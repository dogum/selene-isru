import assert from 'node:assert/strict'
import {connect,initFlow,links,stepFlow,validateFlow} from './flow.js'
import {survey,fitNetwork,groundUtilities,waterCourse,level} from './elevation.js'
import {profile,sample} from './route-rig.js'
import {snapshot,read,put} from './saves.js'
import {openColony} from './sandbox.js'
import {catalogue} from './layout.js'

const unit=(id,x,z,yaw=0,kind='warehouse')=>({kind,id,x,z,yaw,storage:{}})
const point=([x,z,rise])=>({x,z,rise})
const flat=()=>0
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b)
const high=deck=>Math.max(...deck.map(p=>p[2]))
const d=s=>s.deck.map(point)
const heightAt=(deck,axis,u)=>{
 for(let i=1;i<deck.length;i++){
  const p=deck[i-1],q=deck[i]
  if(p[axis]<=u&&q[axis]>=u&&q[axis]>p[axis])return p[2]+(q[2]-p[2])*(u-p[axis])/(q[axis]-p[axis])
 }
 throw Error('Missing span')
}

{
 // Dispense with cost, never with the socket, power or inventory checks.
 const [west,east,north,south]=[unit('west',35,65),unit('east',95,65),unit('north',65,35,-Math.PI/2),unit('south',65,95,-Math.PI/2)]
 const o={layout:{items:[west,east,north,south],rev:1,freeBuild:true},buildings:[]}
 initFlow(o)
 west.storage.metal=20;north.storage.frames=16
 assert.equal(connect(o,'west','east','belt','metal'),'')
 assert.equal(connect(o,'north','south','belt','frames'),'')
 const [a,b]=links(o).filter(e=>e.mode==='belt')
 const lower=heightAt(a.deck,0,65),upper=heightAt(b.deck,1,65)
 assert(upper-lower>=1.049,'second deck clears the first with cargo')
 assert(b.length>south.z-north.z-catalogue.warehouse.w,'the rise costs travel time')
 for(const e of [a,b])close(e.length,profile(d(e),'belt',flat).length)
 for(let i=0;i<75;i++)stepFlow(o,.1)
 assert(a.packets.length&&b.packets.length)
 const cargo=JSON.stringify([a.packets,b.packets])
 // A rotated building placed after the line must clear existing cargo.
 const lab=unit('lab',82,65,Math.PI*.25,'lab')
 o.layout.items.push(lab);o.layout.rev++
 fitNetwork(o)
 assert(heightAt(a.deck,0,82)>catalogue.lab.h)
 assert.equal(JSON.stringify([a.packets,b.packets]),cargo)
 const saved=structuredClone(o)
 validateFlow(saved)
 fitNetwork(saved)
 assert.deepEqual(saved.flow.links,o.flow.links,'crossings survive a second survey unchanged')
 for(let i=0;i<400;i++)stepFlow(o,.1)
 assert.equal(east.storage.metal,20)
 assert.equal(south.storage.frames,16)
 assert(!a.packets.length&&!b.packets.length)
}
{
 const o={layout:{items:[]},buildings:[],civil:{roads:[{track:[{x:72,z:0},{x:72,z:90}],radius:3}]}}
 for(const mode of ['pipe','belt','power']){
  const p=survey(o,mode,'a','b',[[36,40],[50,40,2.45],[92,40]])
  assert(high(p.deck)>=5.8)
  assert(heightAt(p.deck,0,69)>=5.8&&heightAt(p.deck,0,75)>=5.8)
  close(heightAt(p.deck,0,50),2.45)
  const underground=survey(o,mode,'a','b',[[36,40,-5],[92,40,-5]])
  close(high(underground.deck),-5)
  const samplePath=profile(d(p),mode,flat)
  assert(sample(samplePath,.65).y>4.7)
 }
 // A flush joint still has two endpoints for picking and station cards.
 assert.equal(survey(o,'belt','a','b',[[2,3],[2,3]]).deck.length,2)
}
{
 const o={buildings:[]}
 initFlow(o)
 assert(links(o).every(e=>high(e.deck)<=.32),'starter cables use a shared service lane at grade')
 const e=links(o)[0]
 assert.equal(connect(o,e.from,e.to,'power','power',1,[[0,2,NaN]]),'Invalid route')
}
console.log('Elevated routes · crossing belts in motion, road and roof clearances, signed stakes, length, resurvey and cargo conservation passed')

// Reproduce the *occupied* start. Its two batteries mask the straight
// service lanes, which the empty layout above doesn't exercise.
{
 const s=openColony(),o=s.o
 initFlow(o)
 assert.equal(links(o).length,12)
 for(const e of links(o)){
  assert.equal(e.mode,'power')
  assert(e.deck.every((p,i)=>p[2]===(i===0||i===e.deck.length-1?.32:level.power)),e.from+' must lay flat')
 }
 const west=links(o).find(e=>e.from==='u5')
 const east=links(o).find(e=>e.from==='u6')
 const water=o.buildings.find(n=>n.kind==='water')
 assert(waterCourse(o,water).every(v=>v[2]<.1))
 // Retain the previous west lead's orientation, raised east stake,
 // pipe cargo and cable isolation over old save conversion.
 assert.equal(connect(o,water.id,'hub','pipe','water'),'')
 const pipe=links(o).at(-1)
 pipe.packets.push({u:.31,qty:.25})
 const good=structuredClone(west.deck)
 for(const e of links(o))delete e.service
 west.paused=true;west.deck[1][2]=7.2;west.length+=8
 east.points=[[4.25,-2.4,1.595]]
 east.deck[1][2]=1.595
 const raised=structuredClone(east.deck)
 pipe.deck[1][2]=5.8
 const loaded=structuredClone(o)
 validateFlow(loaded)
 assert(groundUtilities(loaded))
 const migrated=links(loaded)
 assert.equal(west.deck[1][2],7.2,'original save intact')
 assert.deepEqual(migrated.find(e=>e.id===west.id).deck,good)
 assert(migrated.find(e=>e.id===west.id).paused)
 assert.deepEqual(migrated.find(e=>e.id===east.id).deck,raised)
 assert.deepEqual(migrated.at(-1).packets,pipe.packets)
 assert(high(migrated.at(-1).deck)<=.75)
 const json=JSON.stringify(loaded.flow)
 assert(!groundUtilities(loaded))
 assert.equal(JSON.stringify(loaded.flow),json)
 validateFlow(loaded)
 const cam={mode:'overview',getPosition:()=>[10,14],rover:{x:6,z:15}}
 const raw=snapshot(s,cam,1),key='selene.occupation.v7.manual'
 const slots=new Map([[key,raw]])
 globalThis.localStorage={getItem:k=>slots.get(k)??null,setItem:(k,v)=>slots.set(k,v)}
 const copy=read('factory-manual')
 assert(copy?.sim.sandbox)
 assert.deepEqual(copy.sim.o.flow,loaded.flow)
 assert(put('manual',copy.sim,cam,1))
 assert.deepEqual(read('manual').sim.o.flow,loaded.flow)
 assert.equal(slots.get(key),raw,'the 2.6 slot was not overwritten')
 delete globalThis.localStorage
}
{
 const reef=unit('mill',65,65,Math.PI/4,'refinery')
 const o={layout:{items:[reef],rev:1},buildings:[]}
 for(const mode of ['power','pipe']){
  const route=survey(o,mode,'a','b',[[35,65],[95,65]])
  close(high(route.deck),level[mode])
  assert(route.length>60,'route goes around the rotated building')
  for(let i=1;i<route.deck.length;i++){
   const p=route.deck[i-1],q=route.deck[i]
   for(let t=0;t<=1;t+=.01){
    const x=p[0]+t*(q[0]-p[0])-65,z=p[1]+t*(q[1]-p[1])-65
    assert(Math.abs((x-z)*Math.SQRT1_2)>3.5||Math.abs((z+x)*Math.SQRT1_2)>1.9)
   }
  }
  const road={buildings:[],civil:{roads:[{track:[{x:72,z:0},{x:72,z:90}],radius:3}]}}
  const trench=survey(road,mode,'a','b',[[35,65],[95,65]])
  assert(heightAt(trench.deck,0,72)<0)
  close(high(trench.deck),level[mode])
  const noHop=survey(o,mode,'a','b',[[35,12],[95,12]],[{mode:'belt',deck:[[60,1,.71],[60,20,.71]]}])
  close(high(noHop.deck),level[mode])
 }
}
console.log('Ground routing · twelve Open colony leads, detour around rotated casing, hand-raised stake, road sleeve and 2.6 utility migration passed')
