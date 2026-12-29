import {ridge} from './ridge.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {initial} from './sim.js'
import {begin,operate,construct,survey,dispatch} from './occupation.js'
import {snapshot,validate} from './saves.js'
import {chassis} from './rover.js'
const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),grid)
const base=[[30,-23,5.5],[-9,18,3.9],[13,-10,2.1],[18,8,2.5],[-19,10,2],[-24,-9,1.65],...ridge.map(p=>[p.x,p.z,p.r])]
const getSim=()=>{
 const s=Object.assign(initial(),{started:true,won:true,oxygen:.96,solar:true,deploy:1,buffer:5,made:5})
 begin(s)
 for(const [i,k] of ['battery','water','relay','solar'].entries())assert.ok(construct(s,k,...base[i+2].slice(0,2),0))
 Object.assign(s.o,{crew:2,landing:26,t:187,manual:1,order:true})
 s.battery=s.cap
 survey(s.o,0);assert.ok(construct(s,'well',-96,58,0))
 s.o.sites[0].stock=3;dispatch(s.o,0)
 return s
}
import {fresh,order,next,work,trained,roundTrips,criticalKW,stages,exclusion} from './quarry.js'
import {cutRig} from './cut-rig.js'
const cam={rover:chassis(h).s,getPosition:()=>[0,0],mode:'orbit'}
const reload=s=>validate(snapshot(s,cam,-1)).sim
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
const mass=q=>assert.equal(q.bank+q.bucket+q.bed+q.bin+q.batch+q.used,1280)
const scene=new T.Scene(),rig=cutRig(scene,h)
let frames=0,grain=false,tipped=false,lift=false
function pose(q){
 rig.update(q);scene.updateMatrixWorld(true)
 scene.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)))
 assert.equal(rig.wheels.length,6)
 for(const w of rig.wheels){
  const p=w.getWorldPosition(new T.Vector3())
  close(p.y,h(p.x,p.z)+.489)
 }
 grain||=rig.grains.count>0;tipped||=rig.bed.rotation.x>1;lift||=rig.boom.rotation.z>.75
 frames++
}
for(const recipe of ['mill','blanket']){
 let s=getSim()
 s.o.cut=7.25;s.o.t=5
 s=reload(s)
 assert.equal(s.o.quarry,undefined)
 s.o.quarry=fresh();s.o.quarry.recipe=recipe
 const start=s.o.parts
 for(const job of ['dig','dig','haul','tip',recipe,'back']){
  let q=s.o.quarry
  assert.ok(!trained(q));assert.equal(next(q),job)
  assert.ok(order(q,job));assert.ok(!order(q,job))
  for(let i=0;i<stages[job][1]*60;i++){
   if(i===120){
    const before=structuredClone(q)
    q.paused=true;operate(s);q.paused=false
    close(q.kWh,before.kWh);close(q.u,before.u)
    s=reload(s);q=s.o.quarry
    const relay=s.o.buildings.find(b=>b.kind==='relay')
    relay.dcOpen=true;operate(s)
    assert.equal(q.kw,0);close(q.u,before.u);mass(q)
    relay.dcOpen=false
   }
   operate(s);mass(q)
   if(i%10===0)pose(q)
  }
  assert.equal(q.job,'')
 }
 const q=s.o.quarry
 assert.ok(trained(q));assert.equal(q.used,160);assert.equal(roundTrips(q),1)
 const inflight={...q,atMill:true,bed:160,auto:true,job:"tip",u:.36}
 assert.ok(trained(JSON.parse(JSON.stringify(inflight))))
 close(q.kWh,(recipe==='blanket'?245:325)/60)
 q.auto=true
 for(let i=0;i<600*60&&q.auto;i++){
  operate(s);mass(q)
  if(s.o.shadow)assert.equal(q.kw,0)
 }
 assert.equal(q.bank,0);assert.equal(q.used,1280);assert.equal(roundTrips(q),8)
 assert.equal(next(q),'');assert.ok(!order(q,'dig'));assert.ok(!q.auto)
 assert.equal(q.layers,recipe==='mill'?0:3);assert.equal(q.layers+q.pads,8)
 assert.equal(s.o.parts,start+q.pads*2);assert.ok(s.o.trips>0)
 close(criticalKW(s.o),recipe==='blanket'?4.4:5.6)
 close(q.kWh,(325*q.pads+245*q.layers)/60)
 assert.equal(s.o.cut,7.25)
 console.log(recipe,q.used,'kg',q.kWh.toFixed(3),'kWh',q.layers,'layers',q.pads*2,'kits',s.o.trips,'ice trips')
}
assert.ok(grain&&lift&&tipped)
rig.update(null);assert.ok(!rig.root.visible)
const q=fresh(),o={quarry:q}
order(q,'dig')
for(let i=0;i<480;i++)work(o,1/60,()=>.5,true,()=>{})
close(q.u,.5);close(q.kWh,.4)
work(o,1/60,()=>assert.fail(),false,()=>{})
assert.equal(q.kw,0);close(q.u,.5)
const html=readFileSync('dist/index.html','utf8')
import {dockTabs} from './dock.js'
assert.equal(dockTabs('build',true).find(t=>t.id==='quarry').label,'Quarry')
assert(!html.includes('localStorage.setItem'))
for(const dest of ridge){
 const r=chassis(h)
 r.s.autopilot={x:dest.x,z:dest.z,stand:2}
 const obstacles=[...base,...exclusion]
 for(let i=0;i<10800&&r.s.autopilot;i++)r.step(1/90,0,0,false,obstacles)
 assert.ok(Math.hypot(dest.x-r.s.x,dest.z-r.s.z)<13)
}
console.log(frames,'articulated poses, six-wheel contact, interlocks, old saves, partial power and expedition clearance passed')
