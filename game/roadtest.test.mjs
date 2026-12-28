import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {north} from './depot.js'
import {camp,plans} from './occupation.js'
import {chassis} from './rover.js'
import {roadTrial} from './roadtest.js'
import {terrainHeight} from './landscape.js'
import {dock,extension} from './robots.js'
import {depotObstacles} from './depot-rig.js'
import {worksBodies} from './works.js'
import {powerObstacles} from './authority.js'
import {annexBodies} from './annex.js'
import {exclusion} from './quarry.js'
import {ridge} from './ridge.js'
const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),grid)
const o=openColony().o
const base=[dock,...depotObstacles,...exclusion,[30,-23,5.5],[-9,18,3.9],
 ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
 ...o.sites.map(f=>[f.x,f.z,1]),...ridge.map(t=>[t.x,t.z,t.r])]
const full=[...base,extension,...worksBodies({line:{store:true,belt:true}}),
 ...powerObstacles({authority:{hub:true,solar:true,fission:true}}),[55,-30,3.6],[58,-10,5.7],[46,-27,3.3],...annexBodies({annex:true})]
const roads=[
 [[30,8],[54,4],[73,-10],[79,-40],[101,-85],[124,-118]],
 [[16,-32],[16,-60],[41,-79],[87,-97],[124,-118]],
 [[42,-44],[65,-61],[95,-89],[124,-118]]
].map(points=>points.map(([x,z])=>({x,z})))
function roadLevel(route,x,z){
 let d=Infinity
 for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.z-a.z
  const u=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
  d=Math.min(d,Math.hypot(a.x+u*dx-x,a.z+u*dz-z))
 }
 return Math.min(1,Math.max(0,4-d))
}
for(const [i,route] of roads.entries()){
 const graded=Object.assign((x,z)=>h(x,z),{road:(x,z)=>roadLevel(route,x,z),route:()=>route})
 for(const extra of [base,full]){
  const t=roadTrial(h,graded,route,extra)
  console.log('route',i,extra===base?'base':'full',t)
  assert(t&&t.after<t.before)
  for(const speed of [8.5,10/3.6]){
   let c=chassis(graded,speed)
   for(const g of [north,camp]){
    c.s.autopilot={...g,stand:g===north?2:0}
    for(let n=0;n<140*90&&c.s.autopilot;n++){
     c.step(1/90,0,0,false,extra)
     if(n===1750){
      const saved=JSON.parse(JSON.stringify(c.s))
      c=chassis(graded,speed);c.restore(saved)
     }
    }
    assert.equal(c.s.autopilot,null)
    assert(Math.hypot(g.x-c.s.x,g.z-c.s.z)<8,'missed '+g.name+' at '+c.s.x+','+c.s.z)
   }
  }
 }
}
// Manual wheel coverage, mass, launch, governed speed and braking. Soil
// compacted only on the centreline must have no effect on either rover.
for(const limit of [8.5,10/3.6]){
 function launch(road,kg=0){
  const c=chassis(Object.assign(()=>0,{road,payload:()=>kg}),limit)
  c.restore({x:90,z:0,yaw:0})
  for(let n=0;n<90;n++)c.step(1/90,1,0,false)
  return c
 }
 const moon=launch(),strip=launch((x,z)=>+(Math.abs(z)<.6))
 const left=launch((x,z)=>+(z<0))
 const all=launch(()=>1),load=launch(()=>1,40)
 assert.deepEqual(strip.s,moon.s)
 assert(moon.s.speed<left.s.speed&&left.s.speed<all.s.speed)
 assert(load.s.speed<all.s.speed)
 for(let n=0;n<90*6;n++)load.step(1/90,1,0,false)
 assert(Math.abs(load.s.speed-limit)<1e-9)
 for(let n=0;n<90*4;n++)load.step(1/90,0,0,true)
 assert.equal(load.s.speed,0)
}
// Obstruction at a pin and an intervening obstacle both require detours.
{
 const route=roads[0]
 const graded=Object.assign((x,z)=>h(x,z),{road:(x,z)=>roadLevel(route,x,z),route:()=>route})
 for(const blocked of [[73,-10,3.8],[90,-62.5,3.8]]){
  const extra=[...full,blocked]
  const c=chassis(graded)
  for(const goal of [north,camp]){
   c.s.autopilot={...goal,stand:goal===north?2:0}
   for(let j=0;j<90*120&&c.s.autopilot;j++){
    c.step(1/90,0,0,false,extra)
    assert(Math.hypot(c.s.x-blocked[0],c.s.z-blocked[1])>blocked[2]+2.33)
   }
   assert(Math.hypot(c.s.x-goal.x,c.s.z-goal.z)<8)
  }
 }
 const manual=chassis(graded)
 manual.s.autopilot=north
 manual.step(1/90,0,0,false,full)
 manual.step(1/90,0,.5,false,full)
 assert.equal(manual.s.autopilot,null)
 assert.equal(roadTrial(h,graded,null),null)
 assert.equal(roadTrial(h,graded,route,[[135,-133,7]]),null)
}
console.log('Loaded road trials · complete, manual override, payload, wheel-by-wheel support and obstacle detours passed')
