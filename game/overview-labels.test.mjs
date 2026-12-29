import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {initial,act,tick} from './sim.js'
import {openColony} from './sandbox.js'
import {region} from './region.js'
import {motorState} from './motor-line.js'
import {bots} from './robots.js'
import {landmarks,layoutLabels} from './overview-labels.js'

const cam={getPosition:()=>[-9.8,8.1],rover:{x:6.7,z:12.9}}
const start=initial()
const seen=(s,ppm=12)=>new Map(landmarks(s,cam,ppm).map(p=>[p.id,p]))
assert.deepEqual([...seen(start).keys()],['you','miner','plant','hab','west','rover'])
act(start,'start')
for(let i=0;i<900;i++)tick(start)
assert.equal(seen(start,1).get('miner').warning,'Needs belt')
act(start,'belt')
for(let i=0;i<1500;i++)tick(start)
assert.equal(seen(start,1).get('plant').warning,'Needs pipe')
act(start,'pipe')
assert(!seen(start,1).has('plant'))

// A legacy campaign can have no district records or second freight vehicle.
// In particular, do not migrate the record by simply viewing a landmark.
const s=openColony(),o=s.o
const legacy=JSON.stringify(s)
assert.equal(seen(s).get('field0').name,'Kepler Flats')
assert.equal(seen(s).get('field0').x,o.sites[0].x)
assert.equal(JSON.stringify(s),legacy)
const d=region(o).districts[0]
motorState(o);bots(o)
const close=seen(s,22)
assert.equal(close.get('WT-01').x,o.motors.units.tanker.x)
assert.equal(close.get('ORBIT-02').z,o.bots[1].z)
assert(!seen(s,1).has('WT-01'))
assert(!seen(s,1).has('bench'))
o.buildings[2].pipeOpen=true
assert.equal(seen(s,1).get('built2').warning,'Connect pipe')
o.buildings[2].pipeOpen=false
d.status='building';d.issue='kits';d.alert='Send 4 kits'
assert.equal(seen(s,1).get('field0').warning,d.alert)
assert.equal(seen(s,1).get('field0').x,d.x)
d.status='running';d.issue=d.alert=''
cam.destination={x:-13,z:5}
assert.equal(seen(s,1).get('goal').name,'5 m')
cam.destination=null
const before=JSON.stringify(s)
const measure=(text,size)=>text.length*size*.56
const box=(left,top,right,bottom)=>({left,top,right,bottom})
const clear=(a,b)=>a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top
// Use the game's vertical perspective and independently projected, uneven
// terrain. Sweep through regional to close zoom, in both orientations.
let frames=0
for(const [w,h] of [[1300,740],[1920,1080],[844,390],[390,844],[800,600]]){
 const small=w<600,short=h<500
 const hud=[
  box(0,0,w,short?48:80),
  box(12,short?50:94,small?205:295,short?119:245),
  box(w*.5,short?51:90,w-14,short?85:150),
  box(w-50,h*.35,w-4,h*.67),
  box(0,h-(short?66:128),w*.43,h),
  box(w*.68,h-(short?48:79),w,h)
 ]
 const fov=small?54:42
 const camera=new PerspectiveCamera(fov,w/h,.07,1300)
 camera.rotation.x=-Math.PI/2
 let previous=new Map()
 for(let span=465;span>10;span*=.91){
  frames++
  const ppm=h/span
  camera.position.set(-9.8,span/(2*Math.tan(fov*Math.PI/360)),8.1)
  camera.updateMatrixWorld()
  const points=landmarks(s,cam,ppm).map(p=>{
   const q=new Vector3(p.x,Math.sin(p.z/30),p.z).project(camera)
   return {...p,x:(1+q.x)*w/2,y:(1-q.y)*h/2}
  })
  const result=layoutLabels(points,w,h,ppm,measure,hud,previous)
  assert(result.some(p=>p.id==='you'&&p.detail))
  for(const [i,a] of result.entries()){
   assert(a.left>=0&&a.right<=w&&a.top>=0&&a.bottom<=h)
   for(const b of [...hud,...result.slice(0,i)])assert(clear(a,b))
  }
  if(w===1300&&span===465){
   for(const id of ['depot','field0','field1','field2','hab'])assert(result.some(p=>p.id===id&&p.detail),id)
  }
  if(w===1300&&span>54&&span<60){
   for(const id of ['miner','plant','hab','rover','bench'])assert(result.some(p=>p.id===id&&p.detail),id)
  }
  previous=new Map(result.map(p=>[p.id,p.side]))
 }
}
// Keep a directional operator bearing when scouting far from home.
const off=layoutLabels([{...seen(s).get('you'),x:1440,y:300}],800,600,15,measure,[box(700,200,780,400)])
assert.equal(off[0].bearing,0)
assert(off[0].right<700)
assert.equal(before,JSON.stringify(s))
console.log('Overview markers passed:',frames,'zoom frames, early stalls, field faults, responsive HUD clearance and offscreen bearing')
