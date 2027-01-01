import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {frontier} from './frontier.js'
import {supplyRig} from './supply-rig.js'
import {depotRig} from './depot-rig.js'
import {districtRig} from './district-rig.js'
import {motorVision} from './motor-vision.js'
import {makeInfrastructure} from './infrastructure.js'
import {openColony} from './sandbox.js'
import {stations} from './stations.js'
import {bots} from './robots.js'
import {motorState} from './motor-line.js'
import {region} from './region.js'
import {anchor,nearbyUnits,surfacePick} from './surface.js'
import {fieldLabels,layoutLabels,projectLabel} from './overview-labels.js'
import {overviewSoil,surface} from './assets.js'

const flat=()=>0,s=openColony()
const cam={mode:'overview',rover:{x:6.7,z:12.9},getPosition:()=>[-9,11]}
const camera=new T.PerspectiveCamera(42,1.6,.07,1300)
const span=465
camera.rotation.x=-Math.PI/2
camera.position.y=span/(2*Math.tan(42*Math.PI/360))
camera.updateMatrixWorld()
motorState(s.o);bots(s.o);region(s.o)
const all=stations(s,cam)
const before=JSON.stringify(s)
// The centre of every item in a real free-play base is reachable at
// maximum zoom out, either directly or via the physical item's selector.
let hits=0
for(const [w,h] of [[1600,1000],[844,390]])for(const touch of [true,false]){
 camera.aspect=w/h;camera.updateProjectionMatrix()
 for(const target of all){
  const v=anchor(target,flat,new T.Vector3()).project(camera)
  if(Math.abs(v.x)>1||Math.abs(v.y)>1)continue
  const hit=surfacePick(camera,all,flat,(1+v.x)*w/2,(1-v.y)*h/2,w,h,false,touch)
  assert(hit,target.id)
  assert(hit.id===target.id||nearbyUnits(all,hit.id,h/span,touch).some(a=>a.id===target.id),target.id)
  hits++
 }
 assert.equal(surfacePick(camera,all,flat,w*.15,h*.85,w,h,false,touch),null)
}
// A model only a few pixels across can be found from a visible nearby
// caption too. Never require someone to click a two-pixel machine first.
for(const [w,h] of [[1300,740],[1920,1080],[844,390]]){
 camera.aspect=w/h;camera.updateProjectionMatrix()
 const ppm=h/span
 const points=fieldLabels(s,cam,{items:all},ppm,camera,flat).filter(p=>
  projectLabel(p,new T.Vector3(p.x,0,p.z),camera,w,h))
 const labels=layoutLabels(points,w,h,ppm,(t,s)=>t.length*s*.56)
 const ids=new Set()
 for(const tag of labels)if(tag.interactive){
  ids.add(tag.id)
  for(const pick of nearbyUnits(all,tag.id,ppm,w<1000))ids.add(pick.id)
 }
 for(const a of all)assert(ids.has(a.id),a.id+' has no label or nearby selector at '+w+' px')
}
const stack=Array.from({length:40},(_,i)=>({...all[0],id:'bank'+i,name:'Battery',x:0,z:0,alert:false,state:'idle'}))
stack.push({...stack[0],id:'hose',name:'Hose',x:60,path:[[60,0],[0,0],[0,11]],objective:'Reconnect hose'})
const choices=nearbyUnits(stack,'bank1',2)
assert.equal(new Set(choices.map(a=>a.id)).size,40)
assert.equal(new Set(choices.map(a=>a.text)).size,40)
assert.equal(choices[0].id,'hose')
assert.match(choices[0].text,/Reconnect hose/)
assert(!choices.some(a=>a.id==='bank1'))
assert.equal(nearbyUnits(stack,'missing',2).length,0)
assert.equal(JSON.stringify(s),before)

// A left turn to a target behind the suit must remain a left turn.
camera.position.set(0,1.7,0);camera.rotation.set(0,0,0);camera.updateMatrixWorld()
for(const mode of ['suit','drive']){
 const items=all.map(a=>a.id==='miner'?{...a,x:-10,z:12,objective:'Load ice'}:a)
 const points=fieldLabels(s,{...cam,mode},{items},14,camera,flat)
 const p=points.find(a=>a.objective)
 assert(p?.caption.endsWith(' m'))
 assert.equal(p.warning,'Load ice')
 if(mode==='drive'){assert.equal(points.length,1);assert(!p.interactive)}
 for(const x of [-10,10]){
  const q={...p}
  assert(projectLabel(q,new T.Vector3(x,1,12),camera,1280,720))
  assert(x<0?q.x<0:q.x>1280)
  assert(!projectLabel({...p,objective:''},new T.Vector3(x,1,12),camera,1280,720))
 }
}
const auto={...cam,mode:'drive',rover:{x:31,z:21,autopilot:{x:3,z:22}}}
const [guide]=fieldLabels(s,auto,{items:[{id:'rover',objective:'Take the wheel'}]},14,camera,flat)
assert.equal(guide.caption,'Hab 01 · 29 m')
assert.equal(guide.warning,'Take the wheel')
assert.equal(guide.x,3);assert.equal(guide.z,22)
assert(!guide.interactive)

const box=(left,top,right,bottom)=>({left,top,right,bottom})
const hud=[box(0,0,1300,80),box(12,94,295,245),box(650,90,1286,150),box(1250,259,1296,496),
 box(0,612,559,740),box(884,661,1300,740)]
for(let i=0;i<360;i++){
 const angle=i*Math.PI/180
 const p={id:'bore',x:650+1500*Math.cos(angle),y:370+1500*Math.sin(angle),priority:130,r:2,
  name:'Bore',objective:'Load ice',warning:'Load ice'}
 const [tag]=layoutLabels([{...p,id:'you',priority:100,objective:''},p],1300,740,2,(t,s)=>t.length*s*.56,hud)
 assert.equal(tag?.id,'bore')
 assert.equal(tag.detail,2)
 assert(Math.cos(tag.bearing*Math.PI/180-angle)>.999)
 for(const r of hud)assert(tag.left>=r.right||tag.right<=r.left||tag.top>=r.bottom||tag.bottom<=r.top)
}

// Reverse an analytic, nonuniformly sampled survey into a uniform metre
// grid. Radiance should follow the same curve on both sides of both axes.
const size=2561,side=512,rgba=new Uint8Array(size*size*4)
const signal=(x,z)=>128+54*Math.cos(x/13)+42*Math.sin(z/15)
const coords=Array.from({length:size},(_,i)=>{
 const u=i/(size-1)*2-1
 return 54*u+510*u**7
})
for(let z=0;z<size;z++)for(let x=0;x<size;x++)rgba[4*(z*size+x)]=Math.round(signal(coords[x],coords[z]))
const plate=overviewSoil(rgba,size,side)
assert.equal(plate.format,T.RedFormat)
assert(plate.generateMipmaps&&!plate.flipY)
const grid=i=>(i+.5)/side*1128-564
for(let z=8;z<side-8;z+=3)for(let x=8;x<side-8;x+=3){
 const c=plate.image.data[z*side+x]/255
 const out=255*(1.055*c**(2/2.4)-.055)
 assert(Math.abs(signal(grid(x),grid(z))-out)<1.5)
}
const file=readFileSync('dist/ground.bin')
const maps=Array.from({length:5},()=>new T.Texture())
maps[0].image={width:size,height:size}
globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData(){return {data:rgba,width:size}}})})}
const {ground}=surface(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),maps)
delete globalThis.document
const terrain=ground.children[0],normals=terrain.geometry.attributes.normal
for(let i=0;i<normals.count;i++){
 const n=new T.Vector3().fromBufferAttribute(normals,i)
 assert(n.y>0&&Math.abs(n.length()-1)<1e-5)
}
const program={...T.ShaderLib.standard,uniforms:{}}
terrain.material.onBeforeCompile(program)
assert.equal(program.uniforms.overhead.value.image.width,1024)
assert.match(program.fragmentShader,/texture2D\(overhead,localP\.xz\/1128\.0/)
// Render a mature colony through successive chapter gates, rewind and
// return to free play. This also catches leaked models when changing slots.
const ctx=new Proxy({},{get:()=>()=>ctx})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),world={scene,height:flat,camera,renderer:{shadowMap:{}}}
const ridge=frontier(scene,flat),supply=supplyRig(world),depot=depotRig(world)
const district=districtRig(world),motors=motorVision(world),infra=makeInfrastructure(scene,flat)
const {o}=s
for(const chapter of [2,3,4,5,6,7,2,undefined]){
 scene.userData.chapter=chapter
 ridge(o,0);supply(o,0);depot(o);district(o,0);motors.paint(o,null,null,null,0)
 infra.update([],o.sites,0,0,o)
 const n=chapter??Infinity
 const names=scene.children.filter(g=>g.visible).map(g=>g.name)
 const namesAt={5:['North Depot'],6:['District •','WT-01','UT-01'],7:['North • Earth','EX-01','AH-01']}
 for(const [unlock,parts] of Object.entries(namesAt))for(const part of parts)
  assert.equal(names.some(name=>name.startsWith(part)),n>=unlock,part+' in chapter '+n)
 assert.equal(scene.getObjectByName('Surface expansion').children.length,2+(n>=3?o.sites.length:0))
 assert.equal(JSON.stringify(s),before)
}
delete globalThis.document
console.log('Crowded equipment passed:',hits,'full-span picks, 40 stacked items, 360 goal bearings, isotropic survey, terrain normals and scenery unlocks')
