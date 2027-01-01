import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {skyAt,conditions,spans,RIDGE,MARE} from './site-clock.js'
import {geologyRig} from './geology-rig.js'
import {openColony,newSite} from './sandbox.js'
import {elevation} from './relief.js'
import {read,put,validate,snapshot} from './saves.js'
import {fieldWork} from './fieldwork.js'
import {operate} from './occupation.js'

// Source span string at 9e23495, checked independently of playback.
assert.equal(createHash('sha256').update(spans).digest('hex'),'6cb1ad4a8ddcabd7ccc5cce72abf17a18df49e3b2cadc6dc2f994e3962694ba6')
let total=0,night=0,longest=0
const o={moon:{site:RIDGE,layer:'surface'}}
for(let i=0;i<8304;i++){
 o.t=.58*(i+.25)
 const s=skyAt(RIDGE,o.t),floor=conditions(o,960,0)
 assert.equal(Math.floor(s.hour),(i+2520)%8304)
 assert.equal(floor.lit,0)
 assert.equal(floor.kelvin,40)
 total+=Math.round(100*s.sun)
 night=s.phase?night+1:0
 longest=Math.max(longest,night)
}
assert.equal(total,767777)
assert.equal(longest,100)
assert.equal(skyAt(MARE,305).sun,0)
assert.equal(skyAt(MARE,390).sun,1)
assert.equal(conditions({...o,t:0},0,0).lit,1)
const memory=new Map()
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}
const cam={rover:{x:0,z:0,speed:0,yaw:0},mode:'drive',getPosition:()=>[0,0]}
const scene=new T.Scene()
let site
const h=(x,z)=>elevation(site,x,z)
const draw=geologyRig({scene,height:h})
assert(put('free',openColony(),cam,-1))
const original=[...memory.values()][0]
for(site of [RIDGE,MARE]){
 const s=newSite(site,10)
 assert.equal(s.o.layout.items.length,0)
 assert.equal(s.o.buildings.length,0)
 assert(s.sandbox&&s.o.free&&!s.story)
 for(let i=0;i<45;i++)operate(s,h)
 draw(s) // empty marker batches on first paint
 assert(put(site,s,cam,-1))
 const r=read(site)
 assert.equal(r.sim.o.moon.site,site)
 assert.equal(r.sim.o.t,s.o.t)
 draw(r.sim)
}
assert(!read('free').sim.o.moon)
assert.equal([...memory.values()][0],original)
const bad=read(MARE).sim
bad.o.moon.site='unknown'
assert.throws(()=>validate(snapshot(bad,cam,-1)),/Invalid survey settlement/)
const rid=read(RIDGE).sim.o
rid.cargo=1.62
fieldWork(rid,cam,'deposit')
assert.equal(rid.cargo,0)
assert.equal(rid.moon.cache,1.62)
fieldWork(rid,cam,'collect')
assert.equal(rid.cargo,1.62)
assert.equal(rid.moon.cache,0)
console.log('8,304 hours in order, permanent shadow, two bare starts, first survey draw, independent saves and samples passed')
