import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {initial} from './sim.js'
import {begin,construct,operate,placeCheck} from './occupation.js'
import {bots,capacity,orders,claimed,assign,robotStep,dock} from './robots.js'
import {droidRig,makeDock,makeDroid} from './droids.js'
import {takeTrip,progress,deliver} from './sorties.js'
import {setLine,online} from './circuits.js'
import {snapshot,validate} from './saves.js'
import {terrainHeight} from './landscape.js'

function base(){
 const s=Object.assign(initial(),{started:true,won:true,oxygen:.96,solar:true,deploy:1,buffer:5,made:5})
 begin(s)
 for(const [k,x,z] of [['battery',13,-10],['water',18,8],['relay',-19,10],['solar',-24,-9]])assert(construct(s,k,x,z,0))
 assert(!assign(s.o,0,'eva1')) // before touchdown
 s.o.crew=2;s.o.landing=26;s.battery=s.cap
 return s
}
function until(s,finish,seconds=180,power=true){
 for(let n=0;n<60*seconds;n++){
  robotStep(s,1/60,()=>1,power)
  for(const b of bots(s.o)){
   assert(Number.isFinite(b.x+b.z+b.yaw+b.wh+b.kw))
   assert(b.wh>0&&b.wh<=capacity&&b.kw>=0&&b.kw<=1.6)
   if(b.kw>0)assert.equal(b.mode,'dock')
  }
  if(finish())return
 }
 assert.fail('Worker timeout '+s.o.bots.map(b=>b.name+' '+b.job+' '+b.status))
}
const save=s=>validate(snapshot(s,{mode:'orbit',rover:{x:0},getPosition:()=>[0,0,0]},-1)).sim
{
 // A pre-automation save starts with fully charged robots and no extra grid load.
 const s=save(base())
 assert(!s.o.bots)
 assert(placeCheck(s.o,'battery',dock[0],dock[1]))
 const [a,b]=bots(s.o)
 assert(a.wh===capacity&&b.wh===capacity)
 assert(!assign(s.o,2,'kits')&&!assign(s.o,1,'wrong'))
 const control=structuredClone(s)
 a.wh-=110;b.wh-=50
 operate(s);operate(control)
 assert(Math.abs(s.draw-control.draw-3.2)<1e-8)
 assert(Math.abs(a.wh-(capacity-110+.4))<1e-7)
 robotStep(s,1/60,()=>.25,true)
 assert(Math.abs(a.kw-.4)<1e-8)
 until(s,()=>a.wh===capacity&&b.wh===capacity,6)
}
{
 const s=base(),o=s.o,e=progress(o),cap=s.cap,parts=o.parts
 assert(takeTrip(o,2));assert.equal(deliver(s,-12.5,3.8),'picked')
 assert(!assign(o,0,'eva2'))
 assert(assign(o,0,'eva0'));assert(claimed(o,0));assert(!assign(o,1,'eva0'))
 assert(assign(o,1,'eva1'))
 until(s,()=>e.done.length===2)
 assert.equal(s.cap,cap+3);assert(o.ridgeFeed&&e.id===2&&e.carry)
 assert(!claimed(o,0));assert(!assign(o,1,'eva0'))
 assert.equal(deliver(s,10.1,5.1),'done')
 assert.equal(o.parts,parts+2)
 assert.deepEqual(e.done.sort(),[0,1,2])
 assert(orders(o,0).slice(0,3).every(t=>t.disabled))
}
{
 const s=base(),o=s.o,[a,b]=bots(o),water=o.buildings[1],parts=o.parts
 assert(assign(o,0,'patrol'));assert(assign(o,1,'patrol'))
 // Workers can only reseat released circuits, not manufacture missing links.
 setLine(s,water,'dc',null)
 setLine(s,water,'pipe',[],true)
 until(s,()=>a.done+b.done===1)
 assert.equal(o.parts,parts+1);assert(!online(water))
 setLine(s,water,'dc',[],true)
 until(s,()=>online(water))
 assert.equal(a.done+b.done,2)
 setLine(s,water,'pipe',[],true)
 until(s,()=>online(water))
 assert.equal(o.parts,parts+1)
}
{
 const s=base(),o=s.o,[a,b]=bots(o),parts=o.parts
 o.kitsLeft=1
 assert(assign(o,0,'kits')&&assign(o,1,'kits'))
 until(s,()=>!a.job&&!b.job&&a.mode==='dock'&&b.mode==='dock')
 assert.equal(a.done+b.done,1);assert.equal(o.kitsLeft,0);assert.equal(o.parts,parts+1)
}
{
 const s=base(),a=bots(s.o)[0]
 assert(assign(s.o,0,'metal'))
 until(s,()=>a.status==='Waiting for ingots')
 s.o.ingots=2
 until(s,()=>a.carry)
 assert.equal(s.o.ingots,1);assert.equal(s.o.metal,0)
 const r=save(s),b=r.o.bots[0]
 assert(assign(r.o,0,'recall'))
 until(r,()=>b.mode==='dock')
 assert.equal(r.o.metal,1);assert.equal(r.o.ingots,1)
 assert(assign(s.o,0,'eva2'))
 until(s,()=>a.done===2)
 assert.equal(s.o.metal,1);assert.equal(s.o.ingots,1)
 assert.deepEqual(progress(s.o).done,[2])
}
{
 const s=base(),a=bots(s.o)[0]
 a.wh=120
 assert(assign(s.o,0,'eva0'))
 until(s,()=>a.status==='Waiting for charge',1,false)
 assert.equal(a.wh,120);assert.equal(a.mode,'dock')
 until(s,()=>a.walk>12)
 assert(assign(s.o,0,'recall'))
 assert(!claimed(s.o,0))
 until(s,()=>a.kw>0)
 assert.equal(a.done,0)
}
{
 const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
 const h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),grid)
 const scene=new T.Scene(),rig=droidRig(scene,h),s=base(),[a,b]=bots(s.o)
 assert(assign(s.o,0,'metal')&&assign(s.o,1,'kits'))
 s.o.ingots=2
 let n=0
 until(s,()=>{
  if(++n%30===0){
   rig(s.o,n/60);scene.updateMatrixWorld(true)
   scene.traverseVisible(m=>assert(m.matrixWorld.elements.every(Number.isFinite)))
  }
  return a.done===2&&b.done===2
 },350)
 assert.equal(s.o.metal,2);assert.equal(s.o.kitsLeft,6)
 rig(null);assert(!scene.children[0].visible)
 for(const f of [makeDroid,makeDock]){
  const {root}=f()
  const box=new T.Box3().setFromObject(root,true)
  assert(box.max.y>1.7&&box.max.y<(f===makeDroid?1.85:2.2)&&box.min.y>-.08)
  let draws=0
  root.traverse(m=>{if(m.isMesh)draws++})
  assert(draws<=20)
 }
}
console.log('ORBIT: crew contracts, patrol, kit/ingot custody, save/recall, power and articulated terrain rig passed')
