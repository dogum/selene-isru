import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {newSite} from './sandbox.js'
import {elevation,ticks} from './relief.js'
import {bank,point,vertex,design,schedule,civilStep,checkCivil} from './civil.js'
import {terrainWorks} from './groundworks.js'
import {chassis} from './rover.js'
import {autoMotor} from './motor-drive.js'
import {overview} from './overview.js'
import {surveyPass} from './survey-pass.js'

const home={x:0,z:0}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const copy=v=>JSON.parse(JSON.stringify(v))
globalThis.innerWidth=1407;globalThis.innerHeight=871
for(const site of ['connecting-ridge','apollo-17']){
 const {o}=newSite(site,42),obs=[]
 const base=Object.assign((x,z)=>elevation(site,x,z,o.moon.layer),{grid:ticks})
 const h=Object.assign(terrainWorks(base),{moon:o.moon,route:()=>o.civil?.route})
 const camera=new PerspectiveCamera(42,innerWidth/innerHeight,.04,6500)
 const map=overview({camera,height:h})
 map.center(0,0,1e6);map.paint(.1,true)
 assert(map.ground(innerWidth/2,innerHeight).z>1190)
 map.center(960,0,66);map.paint(.1,true)
 assert(dist(map.ground(innerWidth/2,innerHeight/2),{x:960,z:0})<.01)
 const anchor=map.ground(200,210)
 map.zoom(-1,200,210);map.paint(.1,true)
 assert(dist(anchor,map.ground(200,210))<.02)
 for(let i=0;i<36*30;i++){
  const [pos,target]=surveyPass(h,chassis(h).s,i/30)
  assert([...pos,...target].every(Number.isFinite))
  assert(pos[1]>h(pos[0],pos[2])+1)
 }
 function roundTrip(goal){
  let car=chassis(h),steps=0
  for(const p of [goal,home]){
   car.s.autopilot={x:p.x,z:p.z}
   for(let i=0;i<90*350&&car.s.autopilot;i++,steps++){
    car.step(1/90,0,0,false,obs)
    if(i===90*80){
     const data=copy(car.s);car=chassis(h);car.restore(data)
     assert.equal(dist(car.s,data),0);assert.deepEqual(car.s.autopilot,data.autopilot)
    }
   }
   assert.equal(car.s.autopilot,null)
   assert(dist(car.s,p)<5.8,'Cruiser failed to reach '+(p.name||'base camp'))
  }
  return steps/90
 }
 const ungraded=o.sites.map(roundTrip)
 const c=bank(o),plans=o.sites.map((f,via)=>design(o,base,{type:'road',via}))
 for(const plan of plans)assert(plan.job&&!plan.error,plan.error)
 assert(schedule(o,plans[0]))
 checkCivil(copy(c))
 for(let t=0;t<120000&&c.jobs.length;t++)civilStep(o,.1,()=>1,true,()=>{})
 assert(!c.jobs.length,c.hold)
 checkCivil(copy(c));h.bindCivil(c)
 for(const id of Object.keys(c.cells)){
  const p=point(+id)
  assert.equal(vertex(p.x,p.z),+id)
 }
 assert(h.road(c.route[2].x,c.route[2].z)>.6)
 const lane=roundTrip(o.sites[0])
 assert(lane<ungraded[0],site+' road gives no benefit')
 const v={kind:'tanker',x:32,z:18,load:1,speed:0,steer:0,yaw:-1,travel:0,legIndex:0}
 for(const path of [[...c.route,o.sites[0]],[...c.route].reverse().concat(home)]){
  v.legIndex=0
  let done=false
  for(let i=0;i<30*800&&!done;i++)done=autoMotor(v,1/30,path,h,obs)
  assert(done&&dist(v,path.at(-1))<3,'Tanker stalled at '+v.x+','+v.z)
 }
 console.log(site,'Cruiser round trips (s)',ungraded.map(Math.round),'graded',Math.round(lane),'s · tanker returned')
}

// Follow only commands surfaced by the field HUD. Drive at 60 fps with
// actual chassis substeps while the settlement runs at its normal speed.
import {destination,fieldTask,fieldWork} from './fieldwork.js'
import {assay} from './geology.js'
import {conditions} from './site-clock.js'
import {districtObstacles} from './motor-line.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {snapshot,validate} from './saves.js'
function expedition(site){
 const polar=site==='connecting-ridge',kind=polar?'miner':'drill'
 let sim=newSite(site,1234),o=sim.o
 const h=Object.assign((x,z)=>elevation(site,x,z,o.moon.layer),{moon:o.moon})
 const car=chassis(h),r=car.s
 const cam={mode:'drive',rover:r,getPosition:()=>[r.x,r.z]}
 function frame(){
  operate(sim,h)
  const obs=districtObstacles(o)
  for(let i=0;i<2;i++)car.step(STEP/2,0,0,false,obs)
 }
 function ask(expected){
  const task=fieldTask(o,cam)
  assert.equal(task.id,expected,JSON.stringify(task))
  return task.id.split('.')[1]
 }
 function drive(){
  const index=+ask('go.'+o.moon.target)
  o.moon.target=index
  const {x,z}=destination(o)
  r.autopilot={x,z}
  ask('stop')
  for(let i=0;i<280/STEP&&r.autopilot;i++)frame()
  assert.equal(r.autopilot,null)
  assert(dist(r,{x,z})<6);assert.equal(r.speed,0)
 }
 function sample(task){
  const msg=fieldWork(o,cam,ask('sample.'+task))
  frame()
  return msg
 }
 frame();assert(conditions(o,r.x,r.z).lit>.5)
 const goal=destination(o)
 drive()
 assert.equal(dist(r,goal)<6,true)
 if(polar){
  const {dark,lit,kelvin}=conditions(o,r.x,r.z)
  assert.equal(dark,1);assert.equal(lit,0);assert(kelvin<45)
 }
 const read=()=>assay(o,goal.x,goal.z,kind)
 assert.equal(read().surveyed,false)
 const scan=sample('scan')
 assert(read().surveyed&&!read().drilled&&read().grade===null,scan)
 const core=sample('core'),a=read()
 assert(a.drilled&&a.grade>=a.low&&a.grade<=a.high,core)
 const stored=validate(snapshot(sim,cam,o.moon.target))
 sim=stored.sim;o=sim.o;h.moon=o.moon;car.restore(stored.rover)
 assert.deepEqual(read(),a)
 const qty=o.cargo
 if(polar){
  assert(qty>0&&qty<=2.7)
  assert.equal(o.moon.target,-1)
  drive()
  const status=sample('deposit')
  assert.equal(o.moon.cache,qty,status);assert.equal(o.cargo,0)
  assert.equal(o.moon.returns,1)
  assert.equal(validate(snapshot(sim,cam,-1)).sim.o.moon.cache,qty)
  ask('sample.collect')
 }else{
  assert.equal(o.moon.cores,1);assert.equal(qty,0)
  ask('add.drill')
 }
 console.log(site,'· live survey ·',scan,'·',core,'·',Math.round(o.t)+' s elapsed')
}
expedition('connecting-ridge')
expedition('apollo-17')
