import assert from 'node:assert/strict'
import {passes,stats,trialSite} from './graphics-trial.js'
import {freshVisit} from './ridge-snapshot.js'
import {elevation} from './relief.js'
import {operate} from './occupation.js'
import {editLink,links,nodes} from './flow.js'
import {stations} from './stations.js'
import {flag} from './surface.js'
import {validate} from './saves.js'
import {gridOrder} from './island-power.js'
import {lampPower} from './light-level.js'
import {winterOrder} from './winter.js'
import {skyAt} from './site-clock.js'

const height=(x,z)=>elevation('connecting-ridge',x,z)
const cards=s=>stations(s,{mode:'suit',getPosition:()=>[2,12],rover:{x:7,z:16}},{height})
const run=s=>{for(let i=0;i<60;i++)operate(s,height)}
for(const mode of ['pipe','belt']){
 const data=freshVisit(),s=data.sim,o=s.o
 const line=links(o).find(e=>e.mode===mode&&!e.paused&&e.packets.length)
 assert(line)
 assert.equal(editLink(o,line.id,'toggle',true),'')
 const saved=validate(JSON.stringify(data)).sim
 run(saved)
 const list=cards(saved)
 assert.deepEqual(list.filter(flag).map(p=>p.name),[])
 const card=list.find(p=>p.id==='line'+line.id)
 assert.equal(card.status,'Paused by operator')
 assert.equal(card.actions[0].label,'Resume')
 assert.equal(links(saved.o).find(e=>e.id===line.id).delivered,line.delivered)
 assert.equal(editLink(saved.o,line.id,'toggle',true),'')
 assert(!links(saved.o).find(e=>e.id===line.id).held)
}
const {data:{sim:s},pad}=trialSite(),o=s.o
assert.equal(passes.length,6)
assert.equal(pad.ship.progress,1)
run(s)
assert.equal(skyAt(o.moon.site,o.t,o).sun,0)
const units=nodes(o).map(n=>n.b)
assert(units.length>=100&&units.every(b=>lampPower(o,b)>.5))
const home=units.find(b=>b.kind==='home')
gridOrder(o,'grid.reserve.'+home.id)
run(s)
assert(lampPower(o,home)>.9)
assert(units.filter(b=>lampPower(o,b)===0).length>25)
const plant=units.find(b=>b.kind==='plant')
plant.frozen=true;plant.chill=1;plant.trace=false;plant.tracing=0
const fix=()=>cards(s).find(p=>p.instance===plant.id).fieldFix
assert.equal(fix().cmd,'winter.trace.'+plant.id)
winterOrder(o,fix().cmd,plant)
assert(plant.trace)
assert.equal(fix().cmd,'grid.priority.'+plant.id+'.vital')
gridOrder(o,fix().cmd)
assert.equal(plant.gridPriority,'vital')
plant.stalled=true
assert.equal(fix().cmd,'winter.hand.'+plant.id)
winterOrder(o,fix().cmd,plant)
assert.equal(o.winter.hand.id,plant.id)
assert.match(stats(Array.from({length:100},(_,i)=>({ms:i+1,calls:150,triangles:420000}))),/p95 95.0 ms · p99 99.0 ms · 150 draws · 420k tris/)
console.log('Night shift · fresh trial, reserve, local heat and hand repair, saved operator holds and frame statistics')
