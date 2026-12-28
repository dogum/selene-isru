import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {motorSpecs,driveMotor,autoMotor} from './motor-drive.js'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {alignments,routes,bank,design,schedule,civilStep,checkCivil} from './civil.js'
import {plans} from './occupation.js'
import {dock,extension} from './robots.js'
import {depotObstacles} from './depot-rig.js'
import {worksBodies} from './works.js'
import {powerObstacles} from './authority.js'
import {annexBodies} from './annex.js'
import {exclusion} from './quarry.js'
import {ridge} from './ridge.js'
const data=readFileSync('dist/ground.bin')
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const base=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),axis)
const o=openColony().o
const full=[dock,extension,...depotObstacles,...exclusion,[30,-23,5.5],[-9,18,3.9],
 ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
 ...o.sites.map(f=>[f.x,f.z,1]),...ridge.map(t=>[t.x,t.z,t.r]),
 ...worksBodies({line:{store:true,belt:true}}),...powerObstacles({authority:{hub:true,solar:true,fission:true}}),[55,-30,3.6],[58,-10,5.7],[46,-27,3.3],...annexBodies({annex:true})]
const home={x:32,z:18},north={x:135,z:-126}
const flat=()=>0
const kinds=Object.keys(motorSpecs)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function unit(kind,p=home,load=1){return {kind,load,speed:0,steer:0,yaw:-1,travel:0,legIndex:0,...p}}
function run(kind,h,points,obstacles=full,resume=false,dt=1/30){
 let v=unit(kind,points[0]),kw=0,road=0
 for(let j=0;j<dt**-1*180;j++){
  if(resume&&j===Math.round(14/dt)){
   for(let k=0;k<3/dt;k++)driveMotor(v,dt,.9,.65,false,h,obstacles)
   v=JSON.parse(JSON.stringify(v))
  }
  const done=autoMotor(v,dt,points,h,obstacles)
  assert(Number.isFinite(v.kw+v.slope+v.stop+v.dist+v.travel)&&v.kw>=0&&v.stop>=0)
  kw+=v.kw*dt/3600;road+=dt*v.road
  if(done){
   assert.equal(v.speed,0);assert(dist(v,points.at(-1))<3)
   return {t:(j+1)*dt,road,kw,dist:v.dist}
  }
 }
 throw Error('Timed out '+JSON.stringify({points,v}))
}
for(const [via,[label]] of alignments.entries()){
 const s=openColony(),c=bank(s.o),h=terrainWorks(base)
 assert(schedule(s.o,design(s.o,base,{type:'road',via})))
 for(let i=0;i<36000&&c.jobs.length;i++)civilStep(s.o,1/30,()=>1,true,()=>{})
 assert(!c.jobs.length);checkCivil(c);h.bindCivil(c)
 const points=[home,...routes(via),north]
 for(const kind of kinds){
  const raw=run(kind,base,points),graded=run(kind,h,points),back=run(kind,h,[...points].reverse(),full,true)
  console.log(kind,label,raw.t.toFixed(1),graded.t.toFixed(1),graded.kw.toFixed(3),back.t.toFixed(1))
  assert(graded.road>5)
 }
}
for(const kind of kinds){
 run(kind,base,[home,...routes(0),north],[...full,[73,-10,4],[90,-62,4]])
 run(kind,base,[{x:115,z:-139},{x:127,z:-133}])
 run(kind,base,[{x:127,z:-133},{x:115,z:-139}])
}

// Contact patches, loaded braking distances, grade, tight turn and reverse.
// Compare telemetry to an actual full-stop manoeuvre with the same brake.
for(const kind of kinds){
 const p=motorSpecs[kind],empty=unit(kind,{x:48,z:50,yaw:0},0),full={...empty,load:1}
 const uphill={...full},packed={...full},centreOnly={...full}
 const road=Object.assign(()=>0,{road:()=>1}),strip=Object.assign(()=>0,{road:(x,z)=>+(Math.abs(z-50)<.55)})
 for(const [v,h] of [[empty,flat],[full,flat],[uphill,x=>.19*x],[packed,road],[centreOnly,strip]]){
  driveMotor(v,2,1,0,false,h)
  assert(v.speed>0&&v.kw>.5)
 }
 assert.equal(centreOnly.speed,full.speed)
 assert.equal(centreOnly.road,0)
 assert(Math.abs(uphill.slope-19)<1e-7)
 assert(0<uphill.speed&&uphill.speed<full.speed&&full.speed<packed.speed)
 assert(full.speed<=empty.speed)
 for(const v of [empty,full]){
  v.speed=4
  driveMotor(v,0,0,0,true,flat)
  const start=v.x,stop=v.stop
  driveMotor(v,8,0,0,true,flat)
  assert.equal(v.speed,0)
  assert(Math.abs((v.x-start)-stop)<.015)
  assert.equal(v.stop,0)
  v.savedStop=stop
 }
 assert(full.savedStop>=empty.savedStop)
 const start=full.x
 driveMotor(full,2,-1,0,false,flat)
 assert(full.x<start&&full.speed<0)
 driveMotor(full,4,0,0,true,flat)
 driveMotor(full,1,0,1,false,flat)
 assert(full.yaw>.2&&full.speed===0)
 // Thin barrier and uncommonly long frame. A reversed command escapes.
 const u=unit(kind,{x:43,z:42,yaw:0,speed:p.top}),bollard=[[49,42,.1]]
 driveMotor(u,2,1,0,false,flat,bollard)
 assert(u.blocked&&u.x<=49-.1-p.r&&u.speed===0)
 const contact=u.x
 driveMotor(u,1,-1,0,false,flat,bollard)
 assert(!u.blocked&&u.x<contact)
 const route=[{x:45,z:94},{x:112,z:94}]
 const a=unit(kind,{...route[0],yaw:0})
 for(let i=0;i<90;i++)autoMotor(a,.05,route,flat,[],2)
 assert(a.speed>1.5&&a.speed<2.2)
 autoMotor(a,5,route,flat,[],0)
 assert.equal(a.speed,0)
 let arrived=false
 for(let i=0;i<550&&!arrived;i++)arrived=autoMotor(a,.1,route,flat,[[78,94,3]])
 assert(arrived&&dist(a,route[1])<3)
}

// Loaded and empty trucks meet on a straight. A small pre-existing lateral
// separation on either side must not cause the pair to weave into each other.
let closest=Infinity
for(const offset of [-3,-1,0,1,2,3]){
 const a={...unit('tanker',{x:0,z:64,yaw:0},0),leg:'north'}
 const b={...unit('hauler',{x:120,z:64+offset,yaw:Math.PI}),leg:'home'}
 const fleet=[a,b],A=[{x:120,z:64}],B=[{x:0,z:64+offset}]
 for(let i=0;i<60*60;i++){
  const stopA=autoMotor(a,1/60,A,flat,[],Infinity,fleet)
  const stopB=autoMotor(b,1/60,B,flat,[],Infinity,fleet)
  closest=Math.min(closest,dist(a,b))
  if(stopA&&stopB)break
 }
 assert(dist(a,A[0])<3&&dist(b,B[0])<3)
}
assert(closest>4.85)
console.log('Fleet drive • individual contacts, grade, load, stopping, manual recovery, detours and reciprocal passes. Minimum opposing gap',closest.toFixed(2),'m centre to centre.')
