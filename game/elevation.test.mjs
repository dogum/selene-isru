import assert from 'node:assert/strict'
import {connect,initFlow,links,stepFlow,validateFlow} from './flow.js'
import {survey,fitNetwork} from './elevation.js'
import {profile,sample} from './route-rig.js'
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

