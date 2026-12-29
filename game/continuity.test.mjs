import assert from 'node:assert/strict'
import {Scene} from 'three'
import {initial} from './sim.js'
import {openColony} from './sandbox.js'
import {begin} from './occupation.js'
import {initLayout} from './layout.js'
import {stocks} from './industry.js'
import {direct,vehicle,transit} from './fleet.js'
import {freightRig} from './freight.js'
import {read,put,remove} from './saves.js'

const advanced=openColony()
assert.ok(direct(advanced.o,1,0))
advanced.o.second.freight=.25
const fresh=Object.assign(initial(),{won:true,started:true,oxygen:.96})
begin(fresh);stocks(fresh.o)

// Reuse the actual Three.js rig between colonies, as shift.paint does.
// Only text and glow textures need browser canvas methods.
const scene=new Scene(),draw=freightRig(scene,()=>0,2)
const previous=globalThis.document
globalThis.document={createElement:()=>({getContext:()=>({
 fillRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})
})})}
try{
 const active=vehicle(advanced.o,1)
 draw(active,1)
 const [rig,tracks]=scene.children
 assert.ok(rig.visible&&tracks.visible)
 assert.equal(rig.position.x,transit(active).x)
 draw({...active,freight:.29},2)
 assert.ok(tracks.count>0)
 draw(null,0)
 const idle=vehicle(fresh.o,1)
 assert.equal(transit(idle),null)
 draw(idle,0)
 assert.ok(!rig.visible&&!tracks.visible)
 assert.equal(tracks.count,0)
 assert.equal(fresh.o.second,undefined)
 draw(active,3)
 assert.ok(rig.visible&&tracks.visible)
 assert.equal(scene.children.length,2)
 assert.equal(tracks.count,0)
}finally{
 if(previous===undefined)delete globalThis.document
 else globalThis.document=previous
}

const legacy='selene.occupation.v2.'
const cam={rover:{x:11,z:15},mode:'overview',getPosition:()=>[-7,21],snapshot:()=>({span:80,az:.5})}
const old=(sim,saved)=>JSON.stringify({version:2,saved,sim,rover:cam.rover,mode:'suit',pos:[12,8],goal:-1})
const occupied=structuredClone(advanced)
delete occupied.sandbox
delete occupied.o.free
const original=new Map([
 [legacy+'auto',old(occupied,200)],
 [legacy+'air',old(fresh,70)],
 [legacy+'manual',old(occupied,140)],
 [legacy+'free',old(advanced,100)],
 [legacy+'freeManual',old(advanced,90)]
])
const store=new Map(original)
const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
const mock={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
Object.defineProperty(globalThis,'localStorage',{value:mock,configurable:true})
try{
 assert.equal(read('auto'),null)
 const resumed=read('free')
 assert.equal(resumed.legacy,'auto')
 assert.ok(resumed.sim.sandbox&&resumed.sim.o.free)
 assert.equal(resumed.camera,undefined)
 assert.deepEqual(resumed.pos,[12,8])
 resumed.sim.o.raw=0
 assert.ok(put('free',resumed.sim,cam,2))
 assert.equal(read('free').sim.o.raw,0)
 assert.equal(read('legacy-auto').sim.o.raw,occupied.o.raw)
 assert.ok(put('auto',occupied,cam,1))
 const current=read('auto')
 assert.ok(!current.sim.sandbox&&!current.sim.o.free)
 assert.deepEqual(current.camera,cam.snapshot())
 assert.deepEqual(current.pos,cam.getPosition())
 assert.equal(current.mode,'overview')
 assert.equal(current.legacy,undefined)
 for(const slot of ['auto','air','manual','free','freeManual']){
  assert.ok(put(slot,slot.startsWith('free')?advanced:occupied,cam,-1))
  const copy=read('legacy-'+slot)
  assert.equal(copy.legacy,slot)
  assert.ok(copy.sim.sandbox&&copy.sim.o.free)
  remove(slot)
  assert.equal(read(slot),null)
 }
 for(const [key,value] of original)assert.equal(store.get(key),value)

 // A user still in the opening has no colony to convert yet.
 store.clear()
 store.set(legacy+'auto',old(initial(),300))
 store.set(legacy+'free',old(advanced,250))
 assert.equal(read('auto').legacy,'auto')
 assert.ok(!read('auto').sim.sandbox)
 assert.equal(read('free').legacy,'free')
 remove('auto')
 assert.equal(read('auto'),null)
 assert.equal(read('legacy-auto').saved,300)
 // Both older generations can occupy the same slot. Neither is writable.
 const before=old(occupied,450)
 store.set('selene.occupation.v3.manual',before)
 store.set(legacy+'manual',old(advanced,100))
 const newest=read('surface-manual')
 assert(newest.sim.o.free&&newest.sim.sandbox&&!newest.sim.story)
 assert.equal(read('archive-manual').saved,100)
 assert.equal(read('legacy-manual').saved,450)
 const placed=structuredClone(occupied)
 initLayout(placed.o);delete placed.o.flow
 const layout=old(placed,530)
 store.set('selene.occupation.v5.manual',layout)
 const migrated=read('layout-manual')
 assert(migrated.sim.o.free&&migrated.sim.sandbox)
 assert(migrated.sim.o.flow.migrated>0)
 assert.deepEqual(migrated.sim.o.layout.items,placed.o.layout.items)
 assert.equal(migrated.sim.o.second.freight,placed.o.second.freight)
 assert(put('manual',initial(),cam,0))
 assert.equal(store.get('selene.occupation.v5.manual'),layout)
 assert.equal(read('layout-manual').saved,530)
 assert(store.has('selene.occupation.v6.manual'))
 assert.equal(store.get('selene.occupation.v3.manual'),before)
 assert.equal(read('archive-manual').saved,100)
 mock.setItem=()=>{throw Error('Storage full')}
 assert.equal(put('free',advanced,cam,-1),false)
 assert.equal(read('free').saved,250)
}finally{
 if(prior)Object.defineProperty(globalThis,'localStorage',prior)
 else delete globalThis.localStorage
}
console.log('Retained crawler across shifts, camera snapshots, protected originals and independent save slots passed')
