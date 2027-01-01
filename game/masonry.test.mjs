import assert from 'node:assert/strict'
import * as T from 'three'
import {freshVisit} from './ridge-snapshot.js'
import {newSite} from './sandbox.js'
import {placeBuilding} from './layout.js'
import {connect,transfer} from './flow.js'
import {consignable} from './market.js'
import {serveOutlets,outletOrder} from './overflow.js'
import {masonryPanel,masonryOrder,checkMasonry,masonryStep} from './masonry.js'
import {routeAudit} from './elevation.js'
import {onLane,checkCivil} from './civil.js'
import {layoutRig} from './layout-rig.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {snapshot,validate} from './saves.js'
import {elevation} from './relief.js'

const site='connecting-ridge',h=(x,z)=>elevation(site,x,z)
const cam={mode:'overview',getPosition:()=>[0,5],rover:{x:9,z:12}}
const s=freshVisit().sim,o=s.o
const unit=k=>o.layout.items.find(b=>b.id===o.visit.ids[k])
const stack=unit('tailings'),home=unit('home')
const save=()=>validate(snapshot(s,cam,-1)).sim.o
assert.match(masonryPanel(o,[0,0]),/6 bricks/)
const original=stack.storage.slag
assert.match(masonryOrder(o,'press','four'),/Need 120/)
assert.equal(stack.storage.slag,original)
assert(!o.masonry)
assert.match(masonryOrder(o,'press'),/pressing 6/)
const press=o.layout.items.find(b=>b.id===o.masonry.job.id)
const progress=press.progress
assert.equal(stack.storage.slag,original-30)
assert.match(masonryOrder(o,'press'),/already/)
masonryStep(o,1,()=>0)
assert.equal(o.masonry.job.t,0)
for(let i=0;i<5/STEP;i++)operate(s,h)
assert(Math.abs(o.masonry.job.t-5)<.01)
assert.equal(press.progress,progress,'A reserved press cannot fabricate a second part')
assert.equal(save().masonry.job.t,o.masonry.job.t)
for(let i=0;i<6/STEP;i++)operate(s,h)
assert.equal(o.masonry.bricks,6)
assert.match(masonryOrder(o,'wall',home.id),/0.24/)
assert.equal(o.masonry.bricks,0)

// An enlarged load passes through the real stacker first. Pressing it
// later must shrink that pile and never book a second factory exit.
transfer(o,stack.id,'slag',880)
for(let i=0;i<24;i++){
 o.t+=.5
 serveOutlets(o,.5,()=>1)
}
const before=stack.released.slag,booked=o.factory.used.slag
assert(before>120)
const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:8})},{get:(obj,k)=>obj[k]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
const rig=layoutRig({scene,camera,height:h})
camera.position.set(stack.x,2,stack.z+5)
const local={moon:o.moon,layout:{items:[stack,home]},buildings:[],flow:{links:[]},civil:o.civil,t:o.t}
function heapHeight(){
 rig.update(local)
 const pose=new T.Matrix4()
 scene.getObjectByName('Foundry slag').getMatrixAt(0,pose)
 return pose.elements[5]
}
const height=heapHeight()
assert(scene.getObjectByName('Clinker stream').visible)
local.t+=3;rig.update(local)
assert(!scene.getObjectByName('Clinker stream').visible)
assert.match(masonryOrder(o,'press','four'),/24/)
assert.equal(stack.released.slag,before-120)
assert.equal(o.factory.used.slag,booked)
assert(heapHeight()<height)
for(let i=0;i<40;i++)masonryStep(o,1,()=>1)
assert.equal(o.masonry.bricks,24)
assert.match(masonryOrder(o,'wall',home.id),/Already/)
assert.match(masonryOrder(o,'cover',home.id),/0.42/)
assert.equal(o.masonry.bricks,18)
assert.match(masonryOrder(o,'road','ew',[0,0],h),/clear/)
assert.match(masonryOrder(o,'road','ns',[120,75],x=>x),/Grade/)
assert.match(masonryOrder(o,'road','ew',[1300,90]),/survey/)
assert.equal(o.masonry.bricks,18)
assert.match(masonryOrder(o,'road','ew',[120,75],h),/12 m/)
assert.match(masonryOrder(o,'road','ew',[120,75],h),/Already/)
assert.equal(o.masonry.bricks,12)
assert(onLane(o,120,75,1))
assert.deepEqual(routeAudit(o),[])
checkMasonry(o);checkCivil(o.civil)
rig.update(local)
for(const name of ['Slag cover','Slag wall','Brick road']){
 const mesh=scene.getObjectByName(name)
 assert(mesh?.visible,name)
 mesh.geometry.computeBoundingBox()
 const bounds=mesh.geometry.boundingBox
 if(name==='Brick road')assert(bounds.min.x>=114&&bounds.max.x<=126)
 else assert(bounds.min.x>=-6&&bounds.max.x<=6&&bounds.min.z>=-4.5&&bounds.max.z<=4.5&&bounds.max.y<=6.8)
}
operate(s,h)
assert(Math.abs(home.kw-(o.shadow?2.58:1.08))<.0001)
const copy=save()
assert.deepEqual(copy.masonry,o.masonry)
copy.masonry.bricks++
assert.throws(()=>checkMasonry(copy),/slag/)

// A paid colony may stage surplus parts for Tern. The 30-second pickup
// must never grant income, destroy the stock or pack flight stages.
{
 const s=newSite(site,626),o=s.o
 const build=(kind,x,z)=>{
  assert.equal(placeBuilding(s,{kind,x,z},cam,h),'')
  return o.layout.items.at(-1)
 }
 const reactor=build('reactor',-38,-18),store=build('warehouse',-29,-18),market=build('exchange',-30,-38)
 assert.equal(connect(o,reactor.id,market.id,'power'),'')
 o.growth={stock:{},earned:{},credits:0}
 o.factory.research={}
 assert.match(masonryOrder(o,'press'),/Slag works/)
 transfer(o,store.id,'kits',18);transfer(o,store.id,'stage',10)
 assert.match(outletOrder(o,store,'export'),/Pack/)
 const old=o.factory.used.kits||0
 serveOutlets(o,.5,()=>1)
 assert.equal(store.storage.kits,6)
 assert.equal(store.storage.stage,10)
 assert.equal(o.growth.surplus.kits,12)
 assert.equal(consignable(o,'kits'),18)
 assert.equal(o.factory.used.kits||0,old)
 assert.equal(o.growth.credits,0)
}
console.log('Slag works · powered batches, finite piles, insulation, street clearance, saved receipts and reserved exports passed')
