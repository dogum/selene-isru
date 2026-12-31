import assert from 'node:assert/strict'
import {freshVisit} from './ridge-snapshot.js'
import {locations,visitDeck} from './visit-ui.js'
import {host,posts,post,nearest} from './outposts.js'
import {put,read} from './saves.js'
import {openColony,newSite} from './sandbox.js'
import {stations} from './stations.js'
import {boardLine,trace,rider,dropTrace} from './tracer.js'
import {communityOrder} from './community.js'
import {editLink} from './flow.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {elevation} from './relief.js'

const start=freshVisit(),s=start.sim,o=s.o,v=o.visit,store=new Map()
globalThis.localStorage={setItem:(k,t)=>store.set(k,t),getItem:k=>store.get(k)??null}
const h=(x,z)=>elevation(o.moon.site,x,z)
const idle=()=>{}
let boots=start.pos,tracking=null
const cam={mode:'suit',rover:start.rover,getPosition:()=>boots,suitAt(x,z){boots=[x,z];tracking=null},
 track(f){tracking=f},tracking:f=>tracking===f,suit(){tracking=null}}
const deck=visitDeck({cam,world:{height:h},routes:{locate:()=>null},release:idle,notify:idle,close:idle,write:idle})
assert.equal(nearest(o,...boots).key,'home')
assert.equal(posts.length,11)
for(const p of posts){
 assert(host(o,p.key))
 assert(locations(o).includes('jumpPost.'+p.key))
 assert(deck.order(o,'jumpPost',p.key))
 assert.equal(nearest(o,...boots).key,p.key)
 assert.equal(deck.current(o).id,'teach.'+p.key)
 for(let i=0;i<2;i++){
  deck.order(o,'teach',p.key)
  const a=deck.current(o)
  assert(a.title&&a.label&&a.id&&!/undefined|NaN/.test(a.text))
  deck.order(o,'leaveJob')
 }
}
assert(!post('bogus'))
deck.order(o,'teach','mre')
for(const key of ['oxygenBank','tailings','mre']){
 assert.equal(deck.current(o).id,'outletView.'+key)
 assert(deck.order(o,'outletView',key))
 assert.equal(o.visit.lesson.view,key)
}
assert.equal(deck.current(o).label,'Isolate ore')
deck.order(o,'leaveJob')
for(const item of ['Ice','Soil','Ingot','Stage'])assert(locations(o).includes('>'+item+'</button>'))
const units=stations(s,cam,{height:h})
assert(!units.some(p=>/Hab 01|North Depot|Faraday/.test(JSON.stringify(p))))
for(const k of Object.values(v.ids)){
 const p=units.find(a=>a.instance===k)
 assert(p,'Missing card for '+k)
 assert(p.actions.some(a=>a.cmd.startsWith('teach.')),k+' not teachable')
}
const links=o.flow.links
for(const l of links.filter(l=>l.mode!=='power'))assert(units.find(p=>p.id==='line'+l.id)?.actions.some(a=>a.cmd==='ride.'+l.id),l.id)
assert(put('free',openColony(),cam,-1))
assert(put('connecting-ridge',newSite('connecting-ridge',41),cam,-1))
assert(put('visit-manual',s,cam,-1))
const originals=[...store]
deck.order(o,'teach','home')
for(const verb of ['pack','pack','toggle','toggle']){
 const cmd=deck.current(o).id
 assert(cmd.endsWith('.'+verb))
 if(verb==='toggle')editLink(o,cmd.split('.')[1],verb)
 else communityOrder(o,cmd)
 deck.worked(o,cmd)
}
assert.equal(deck.current(o).altName,'Try again')
const feeder=links.find(e=>e.id===v.feeder)
editLink(o,feeder.id,'toggle')
assert(put('visit',s,cam,-1))
assert(read('visit').sim.o.flow.links.find(e=>e.id===v.feeder).paused)
assert(put('visit',freshVisit().sim,cam,-1))
assert(!read('visit').sim.o.flow.links.find(e=>e.id===v.feeder).paused)
assert(feeder.paused)
for(const [k,raw] of originals)assert.equal(store.get(k),raw)
assert(!read('free').sim.o.moon)
assert(!read('connecting-ridge').sim.o.visit)
assert.equal(read('visit-manual').sim.o.moon.site,'connecting-ridge')

const live=freshVisit().sim,base=live.o,ref=freshVisit().sim
ref.o.visit.lesson=null
const long=base.flow.links.find(e=>e.id===v.trunk)
assert(!boardLine(base,base.flow.links.find(e=>e.id===v.feeder)))
deck.order(base,'ride',long.id)
const t=trace(base)
assert.equal(t.parcel,long.packets[0])
assert(tracking())
assert.equal(deck.current(base).altName,'Pause line')
const run=n=>{for(let i=0;i<Math.round(n/STEP);i++)operate(live,h)}
run(1)
for(let i=0;i<Math.round(1/STEP);i++)operate(ref,h)
assert.deepEqual(live,ref)
run(140)
// The manifold now sends this load through the water main into the
// splitter. Check the actual conversion and a second ride to the pad.
assert.equal(rider(base).node.id,v.ids.waterSplit)
assert.deepEqual(t.hops,['ice','water'])
deck.order(base,'rideEnd')
const delivery=base.flow.links.find(e=>e.to===v.ids.pad&&e.item==='propellant')
deck.order(base,'ride',delivery.id)
for(let i=0;i<120&&rider(base).node?.kind!=='pad';i++)run(1)
assert.equal(rider(base).node.id,v.ids.pad)
assert.equal(deck.current(base).label,'Flight deck')
deck.order(base,'rideEnd')
assert(!trace(base)&&!tracking)
const ore=base.flow.links.find(e=>e.from===v.ids.dig&&e.to===v.ids.mre)
const scoop=boardLine(base,ore)
// Two drills now serve the separator, leaving the main drill to
// fill this mill. Allow the FIFO tracer to clear a full 1,600 kg bin.
for(let i=0;i<660&&!scoop.hops.includes('metal');i++)run(1)
assert(scoop.hops.includes('metal'))
dropTrace(base)
console.log('Visit · 11 repeatable lessons, '+Object.keys(v.ids).length+' machine cards, live ice and ore tracking, isolated reset & manual saves passed')
