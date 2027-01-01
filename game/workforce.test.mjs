import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {operate,record} from './occupation.js'
import {assign,bots,capacity,commission,dock,extension,expansionHold,jobsFor,robotStep,service,tune} from './robots.js'
import {setLine,online} from './circuits.js'
import {network,lineAction,worksStep} from './works.js'
import {droidRig} from './droids.js'
import {terrainHeight} from './landscape.js'
import {chassis} from './rover.js'
import {commandDesk} from './command.js'
import {snapshot,validate} from './saves.js'
import {STEP} from './sim.js'
const cam={mode:'orbit',rover:{x:6.7,z:12.9},getPosition:()=>[0,0]}
const reload=s=>validate(snapshot(s,cam,-1)).sim
const close=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' vs '+y)
const run=(s,secs,power=true)=>{
 for(let i=0;i<Math.round(secs/STEP);i++)robotStep(s,STEP,()=>1,power,record)
}
function until(s,goal,max=220){
 for(let i=0;i<max/STEP;i++){
  robotStep(s,STEP,()=>1,true,record)
  if(goal(s.o))return
 }
 assert.fail(JSON.stringify(s.o.bots))
}
{
 // A 1.0 loaded return carries no new policy fields. Adopt these without
 // changing route, stock, the charged pack or the assigned task.
 const s=openColony(),o=s.o
 o.ingots=1
 assert(assign(o,0,'metal'))
 until(s,o=>o.bots[0].carry)
 const a=o.bots[0],wh=a.wh,path=a.path
 for(const k of ['dust','services','service','autoService','first','district','threshold','gridWh','usedWh','metres','serviceWh'])delete a[k]
 const copy=reload(s),b=bots(copy.o)[0]
 assert.equal(b.wh,wh);assert.deepEqual(b.path,path)
 assert.equal(b.job,'metal');assert.equal(b.carry,'20 kg ingot')
 assert.equal(b.threshold,100);assert(!b.autoService)
 assert(assign(copy.o,0,'auto'))
 until(copy,o=>o.bots[0].mode==='dock')
 assert.equal(copy.o.metal,1);assert.equal(b.done,1)
}
{
 // Two expansion routes. A real ingot becomes a servo through the
 // assembly cell. Equipping it consumes precisely one drive and no frame.
 const s=openColony(),o=s.o
 assert(!commission(o,'drive'))
 o.buildings.push({kind:'battery',x:extension[0],z:extension[1]})
 assert(expansionHold(o));assert(!commission(o,'frame'));o.buildings.pop()
 o.metal=1
 assert(lineAction(o,'add','store')&&lineAction(o,'add','cell')&&lineAction(o,'run'))
 for(let i=0;i<40/STEP;i++)worksStep(o,STEP,()=>1,true,record)
 const parts=o.parts,frames=o.components
 assert.equal(network(o).drives,1)
 assert(commission(o,'drive'));assert(!commission(o,'drive'))
 assert.equal(o.line.drives,0);assert.equal(o.components,frames);assert.equal(o.parts,parts)
 assert(commission(o,'frame'));assert(!commission(o,'frame'))
 assert.equal(o.components,frames-1);assert.equal(o.parts,parts-2)
 const [,,a,b]=o.bots
 assert(a.wh===0&&b.wh===0)
 run(s,5,false);assert.equal(a.wh+b.wh,0)
 run(s,10);close(a.wh,240);close(a.wh,.9*a.gridWh)
 run(s,82);close(a.wh,capacity);close(b.wh,capacity)
 assert.equal(a.kw+b.kw,0)
}
{
 // Zone boundaries select real repair sockets. A higher priority ingot
 // should preempt kits. An auto assignment never claims a crew EVA.
 const s=openColony(),o=s.o,[a,b]=bots(o)
 const east=o.buildings.find(b=>b.kind==='water'),west=o.buildings.find(b=>b.kind==='solar')
 setLine(s,east,'pipe',[],true)
 setLine(s,west,'dc',[],true)
 assert(!tune(o,0,'district','constructor')&&!tune(o,1,'threshold',10))
 assert(!tune(o,0,'job','eva1'))
 assert(tune(o,0,'district','west')&&tune(o,1,'district','east'))
 assert.deepEqual(jobsFor(a),['patrol','metal'])
 assert.deepEqual(jobsFor(b),['patrol','kits'])
 o.ingots=1
 assert(assign(o,0,'auto')&&assign(o,1,'auto'))
 run(s,.1)
 assert.equal(a.line.x,west.x);assert.equal(b.line.x,east.x)
 assert(tune(o,1,'district','all')&&tune(o,1,'first','metal'))
 assert.deepEqual(jobsFor(b),['metal','patrol','kits'])
 assert.equal(b.line.x,east.x)
 until(s,o=>online(west)&&online(east))
 until(s,o=>o.metal>0&&o.kitsLeft<8,350)
 assert.equal(o.metal,1)
 assert.equal(o.eva.done.length,0)
}
{
 // Fast turnaround won't override the return reserve for an ingot.
 const s=openColony(),o=s.o,[a,b]=bots(o)
 o.ingots=1;a.wh=b.wh=capacity*.60
 assert(tune(o,0,'threshold',60));assert(tune(o,1,'threshold',60))
 assert(assign(o,0,'metal'));assert(assign(o,1,'eva1'))
 run(s,.1,false)
 assert.equal(a.mode,'dock');assert.equal(b.mode,'pick')
 until(s,o=>a.mode==='pick')
 assert(a.wh>capacity*.60&&a.wh<capacity*.8)
 until(s,o=>a.mode==='dock')
 assert(a.wh>=100)
}
{
 // A robot and the alloy belt arbitrate the last pickup. Concurrent
 // workers cannot reserve that item twice or duplicate it on reload.
 const s=openColony(),o=s.o
 o.ingots=1
 assert(lineAction(o,'add','store')&&lineAction(o,'add','belt'))
 assert(assign(o,0,'metal')&&assign(o,1,'metal'))
 operate(s)
 assert.equal(o.bots.filter(b=>b.ticket==='metal').length,1)
 assert(!o.line.load&&o.ingots===1)
 assert(assign(o,0,'recall'))
 operate(s);assert(o.line.load&&o.ingots===0)
 const copy=reload(s)
 for(let i=0;i<120/STEP;i++)operate(copy)
 assert.equal(copy.o.metal,1);assert.equal(copy.o.ingots,0)
 assert.equal(copy.o.bots[0].done+copy.o.bots[1].done,0)
}
{
 // Dust can hit the limit in the field. Finish before servicing. A
 // scheduled change keeps two kits available for construction.
 const s=openColony(),o=s.o,[a]=bots(o)
 o.parts=1
 assert(tune(o,0,'autoService',true));assert(assign(o,0,'kits'))
 until(s,()=>a.carry)
 a.dust=.99999
 run(s,1)
 assert.equal(a.dust,1);assert(!service(o,0))
 until(s,()=>a.mode==='dock')
 run(s,10)
 assert.equal(a.done,1);assert.equal(o.parts,2)
 assert.equal(a.dust,1);assert(!a.service)
 o.parts++
 run(s,4)
 assert.equal(o.parts,2);close(a.service,8)
 const copy=reload(s),b=copy.o.bots[0]
 assert(!service(copy.o,0));run(copy,20,false);close(b.service,8)
 const wh=b.wh
 for(let i=0;i<16/STEP;i++)robotStep(copy,STEP,kw=>Math.min(1,.6/kw),true,record)
 close(b.serviceWh,240);close(b.wh,wh)
 assert.equal(b.services,1);assert.equal(copy.o.parts,2);assert.equal(b.dust,0)
 until(copy,o=>b.mode==='pick');assert.equal(b.ticket,'kits')
}
{
 // Fixed-step stress pass. All four packs start from their real initial
 // states. Track every kit, ingot, kWh, seal change and interrupted run.
 let s=openColony()
 assert(commission(s.o,'frame')&&commission(s.o,'frame'))
 const kits=s.o.parts+s.o.kitsLeft
 s.o.ingots=12
 for(const b of bots(s.o)){
  tune(s.o,b.id,'threshold',60);tune(s.o,b.id,'autoService',true);assign(s.o,b.id,'auto')
 }
 for(let i=0;i<1200/STEP;i++){
  operate(s)
  if(i%3301===0)s=reload(s)
  for(const b of s.o.bots){
   assert(b.wh>=0&&b.wh<=capacity)
   if(b.mode!=='dock'){assert.equal(b.kw,0);assert(b.wh>0)}
  }
 }
 const o=s.o
 assert.equal(o.ingots,0);assert.equal(o.metal,12)
 assert.equal(o.parts+o.bots.reduce((sum,b)=>sum+b.services,0),kits)
 assert.equal(o.kitsLeft,0);assert.equal(o.bots.reduce((sum,b)=>sum+b.done,0),20)
 for(const b of o.bots){
  close((b.id<2?capacity:0)+.9*b.gridWh-b.usedWh,b.wh)
  close(b.serviceWh,240*b.services)
 }
 assert(o.bots.some(b=>b.services>0))
}
{
 // Commission via the same command router used by Dispatch. Render the
 // extension in the existing Three scene. Restoring fewer bots hides it.
 const s=openColony()
 const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
 const h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.length/2),grid)
 const scene=new T.Scene(),rig=droidRig(scene,h)
 let view='',tracked
 const desk=commandDesk({
  show:(...v)=>{view=v.join(' ')},btn:(id,t)=>'<button data-do="'+id+'">'+t+'</button>',
  tile:(...v)=>v.join(' '),metrics:()=>'',hint:v=>v,row:(...v)=>v.join(' '),close:()=>{},
  cam:{...cam,track:v=>{tracked=v},tracking:v=>v===tracked},
  world:{renderer:{shadowMap:{}}},audio:{event(){}},write(){},api:{play(){},notify(){}}
 })
 const doIt=cmd=>assert(desk.action(s,...cmd.split('.')))
 doIt('desk');assert.match(view,/extendRack/)
 doIt('extendRack');assert.match(view,/makeOrbit.frame/)
 doIt('makeOrbit.frame');assert.match(view,/ORBIT-03/);assert.match(view,/send.2.auto/)
 doIt('orbitdistrict.2.west');assert.doesNotMatch(view,/orbitfirst.2.kits/)
 doIt('orbitfirst.2.metal');assert.match(view,/1. Ingots/)
 doIt('send.2.auto');assert.equal(tracked(),s.o.bots[2])
 assert.match(desk.prompt(s,(...args)=>args.join(' ')),/ORBIT-03/)
 doIt('detail.2.care');assert.match(view,/orbitthreshold.2.80/)
 doIt('orbitthreshold.2.80');doIt('careMode.2')
 assert.equal(s.o.bots[2].threshold,80);assert(s.o.bots[2].autoService)
 doIt('makeOrbit.frame');doIt('robot.3');assert.equal(tracked(),s.o.bots[3])
 const a=s.o.bots[2]
 a.dust=.3;assert(service(s.o,2));run(s,6);rig(s.o)
 scene.updateMatrixWorld(true)
 assert(scene.getObjectByName('Seal service 3').position.y<.4)
 const names=()=>{let list=[];scene.traverseVisible(m=>{if(m.name.startsWith('ORBIT-'))list.push(m.name)});return list}
 assert.equal(names().length,4)
 scene.traverseVisible(m=>assert(m.matrixWorld.elements.every(Number.isFinite)))
 rig(openColony().o);assert.equal(names().length,2)
 rig(s.o);assert.equal(names().length,4)
 // The same articulated workers use lean silhouettes at North Depot.
 const camera=new T.PerspectiveCamera(),levels=[]
 scene.traverse(n=>{if(n.isLOD)levels.push(n)})
 assert.equal(levels.length,4)
 function draws(distance){
  camera.position.set(8,3,distance);camera.updateMatrixWorld()
  scene.updateMatrixWorld(true)
  let calls=0,triangles=0
  for(const lod of levels){
   lod.update(camera)
   lod.traverseVisible(m=>{
    if(!m.isMesh)return
    calls++;triangles+=(m.geometry.index||m.geometry.attributes.position).count/3
   })
  }
  return {calls,triangles}
 }
 const full=draws(25),lean=draws(155)
 assert(lean.calls>0&&lean.calls<full.calls/2&&lean.triangles<full.triangles/20)
 assert.deepEqual(full,draws(25))
 console.log('ORBIT · near vs. distant',full,lean)
 for(const p of s.o.sites){
  const c=chassis(h)
  c.s.autopilot={x:p.x,z:p.z}
  for(let i=0;i<13000&&c.s.autopilot;i++)c.step(1/90,0,0,false,[dock,extension])
  assert(Math.hypot(c.s.x-p.x,c.s.z-p.z)<6.1)
 }
}
console.log('Workforce · 4 ORBIT units, 20 deliveries, migration, scheduling, energy, paid service, belt custody, rack rig and dispatch passed.')

{
 // Surveyed sites use the same dispatch control without the old mission tabs.
 const s=(await import('./ridge-snapshot.js')).freshVisit().sim
 let view
 const desk=commandDesk({show:(_label,_title,html)=>{view=html},btn:id=>id,
  tile:(...v)=>v.join(' '),row:(...v)=>v.join(' '),metrics:()=>'',hint:v=>v})
 assert(desk.action(s,'desk','crew'))
 assert.match(view,/ORBIT-04/)
 assert.doesNotMatch(view,/desk.mill/)
 assert(desk.action(s,'detail','3','orders'))
 assert.match(view,/send.3.seals/)
 assert.match(view,/send.3.electronics/)
}
