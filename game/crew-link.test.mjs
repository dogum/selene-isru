import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {linkTake,linkRelease,linkPose,linkAuto,linkPilot} from './crew-link.js'
import {bots,assign,robotStep,service,commission,capacity} from './robots.js'
import {setLine,online} from './circuits.js'
import {snapshot,validate} from './saves.js'
import {helm} from './helm.js'
const tol=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' != '+b)
const restore=s=>validate(snapshot(s,{mode:'orbit',rover:{x:6.7,z:12.9},getPosition:()=>[0,0]},-1)).sim
const step=(s,ticks=1,power=true)=>{for(let i=0;i<ticks;i++)robotStep(s,1/60,()=>1,power)}
function until(s,p,n=12000){
 for(let i=0;i<n;i++){step(s);if(p())return}
 assert.fail('ORBIT stage timeout '+JSON.stringify(s.o.bots.map(b=>[b.job,b.mode,b.x,b.z,b.status,b.wh])))
}
const command=(s,id,t=0,a=0,e=false,brake=false,h)=>assert(linkPilot(s.o,id,t,a,brake,e,1/60,h))
const tap=(s,id)=>{command(s,id,0,0,true);step(s);command(s,id)}
const id='orbit1'
{
 const s=openColony(),o=s.o
 assert(!linkTake({...o,crew:0},id));assert(!linkTake(o,'bogus'))
 assert(!linkTake(o,'orbit3'));assert(!linkPose(o,'orbit4'))
 assert(commission(o,'frame')&&commission(o,'frame'))
 for(let i=1;i<=4;i++){
  const key='orbit'+i
  assert(linkTake(o,key))
  const b=bots(o)[i-1]
  assert.equal(linkPose(o,key).charge,b.wh/capacity)
  if(i>2){
   command(s,key,1);step(s,60)
   assert.equal(b.mode,'dock');assert(!b.rolling&&b.wh>0)
  }
  assert(linkRelease(o,key));assert(!linkPilot(o,key,1,0))
 }
}
{
 const s=openColony(),o=s.o,b=bots(o)[0],sx=b.x,sz=b.z
 assert(linkTake(o,id));command(s,id,1);step(s,180)
 assert(b.z>sz+4&&b.wh<capacity&&b.dust>0&&b.rolling)
 tol(capacity,b.usedWh+b.wh)
 const z=b.z
 command(s,id,0,1);step(s,38)
 assert(b.yaw>1.5)
 command(s,id,1,0,false,true);step(s,120)
 tol(z,b.z);tol(sx,b.x)
 command(s,id,1);step(s,300)
 assert(b.x>sx+6)
 // A steep face blocks manual travel, and neutral stills the joints.
 const x=b.x
 command(s,id,1,0,false,false,(a,b)=>2*a)
 step(s,10);tol(x,b.x)
 assert.equal(linkPose(o,id).action,'Path blocked')
 assert(linkRelease(o,id))
 until(s,()=>b.mode==='dock')
 tol(sx,b.x);tol(sz,b.z)
}
{
 // Start an actual kit assignment from the cab. Stop during handling,
 // take the cargo, detour, then resume the same delivery after a reload.
 const s=openColony(),o=s.o,b=bots(o)[0],parts=o.parts
 assert(linkTake(o,id));tap(s,id)
 until(s,()=>b.mode==='pick'&&b.work>1)
 command(s,id,0,0,false,true);const work=b.work
 step(s,40);tol(b.work,work)
 tap(s,id);until(s,()=>b.carry)
 assert.equal(o.kitsLeft,7);assert.equal(b.carry,'field kit')
 assert.equal(linkPose(o,id).load,1)
 const walked=b.metres
 command(s,id,1,0);step(s,77)
 assert(b.metres>walked)
 const r=restore(s),a=bots(r.o)[0]
 assert(!helm(r.o,id));tol(a.wh,b.wh);assert.equal(a.carry,b.carry)
 until(r,()=>a.done===1)
 assert.equal(r.o.parts,parts+1);assert.equal(r.o.kitsLeft,7)
 assert(linkAuto(o,id));assert(!helm(o,id));until(s,()=>b.done===1)
 assert.equal(o.parts,parts+1);tol(a.wh,b.wh)
}
{
 const s=openColony(),o=s.o,b=bots(o)[0]
 o.ingots=1
 assert(assign(o,0,'metal'))
 until(s,()=>b.carry)
 const wh=b.wh
 assert(linkTake(o,id));step(s,30)
 tol(b.wh,wh);assert.equal(o.ingots,0)
 tap(s,id);until(s,()=>b.done===1)
 assert.equal(o.metal,1);assert(!b.carry)
 assert(linkAuto(o,id));until(s,()=>b.mode==='dock')
 assert.equal(o.metal,1)
}
{
 const s=openColony(),o=s.o,b=bots(o)[0],water=o.buildings.find(g=>g.kind==='water')
 assert(setLine(s,water,'pipe',[],true));assert(!online(water))
 assert(assign(o,0,'patrol'));assert(linkTake(o,id))
 tap(s,id);until(s,()=>online(water))
 assert.equal(b.done,1)
 tap(s,id);until(s,()=>b.mode==='dock')
 assert(service(o,0));const worn=b.dust
 command(s,id,1);step(s,180,false)
 assert.equal(b.dust,worn);assert.equal(b.service,12)
 until(s,()=>b.services===1)
 assert.equal(b.dust,0)
}
{
 // A remote walk should always leave enough charge to reach its cradle.
 const s=openColony(),o=s.o,b=bots(o)[0]
 assert(linkTake(o,id));command(s,id,1);step(s,120)
 b.wh=72
 step(s,36);assert.match(linkPose(o,id).action,/Pack reserve/)
 command(s,id);until(s,()=>b.mode==='dock');assert(b.wh>0)
}
// Use only the displayed steering target and raw pilot inputs for transit.
// Engage the gripper in the last 38 cm. Every EVA reward and delivery must
// finish with the same custody count as the automatic dispatcher.
for(const job of ['kits','metal','eva0','eva1','eva2']){
 const s=openColony(),o=s.o,b=bots(o)[0]
 o.ingots=1
 assert(assign(o,0,job));assert(linkTake(o,id))
 let driven=0
 for(let i=0;i<12000&&!b.done;i++){
  const p=linkPose(o,id),t=p.target,d=Math.hypot(p.x-t.x,p.z-t.z)
  const a=Math.atan2(p.z-t.z,t.x-p.x)-p.yaw
  const error=Math.atan2(Math.sin(a),Math.cos(a))
  const grip=d<.38&&b.path?.length<=1
  const forward=!grip&&Math.abs(error)<.05
  if(forward)driven++
  command(s,id,+forward,grip?0:error*25,grip)
  step(s)
  assert.notEqual(linkPose(o,id).action,'Path blocked')
 }
 assert.equal(b.done,1,job)
 assert(!b.carry&&b.wh>0&&driven>1800)
 if(job==='kits')assert.equal(o.kitsLeft,7)
 else if(job==='metal')assert.equal(o.metal,1)
 else assert.deepEqual(o.eva.done,[Number(job[3])])
}
console.log('ORBIT remote control · four links, collision, service, detours, repair, kit and ingot transfer, reserve recovery and save handoff passed.')
