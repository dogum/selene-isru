import {furniture} from './bay-furniture.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {freshVisit} from './ridge-snapshot.js'
import {visitDeck} from './visit-ui.js'
import {posts,host,nearest} from './outposts.js'
import {solidBodies} from './solids.js'
import {byId,catalogue} from './layout.js'
import {annexBodies,annexRig} from './annex.js'
import {districtObstacles} from './motor-line.js'
import {expedition} from './assets.js'
import {controls} from './view.js'
import {layoutRig} from './layout-rig.js'
import {routeRig} from './route-rig.js'
import {elevation,ticks} from './relief.js'
import {terrainWorks} from './groundworks.js'
import {stations} from './stations.js'
import {surfacePick,nearbyUnits} from './surface.js'
import {fieldLabels,projectLabel,layoutLabels} from './overview-labels.js'
import {editLink} from './flow.js'

// Drive the visit's actual boots, boom, aim and collision checks. Only
// DOM input and drawing are stubbed. The graded ground, routes and player
// constructions are the same ones the camera will see after a map jump.
const data=freshVisit(),s=data.sim,o=s.o
const height=terrainWorks(Object.assign((x,z)=>elevation(o.moon.site,x,z),{grid:ticks}))
height.moon=o.moon
height.bindCivil(o.civil)
const fetchPrior=globalThis.fetch
globalThis.fetch=async name=>new Response(readFileSync('dist/'+name))
const crew=await expedition()
globalThis.fetch=fetchPrior
const idle=()=>{},gradient=()=>({addColorStop:idle})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:8})},{get:(obj,key)=>obj[key]||idle})
globalThis.document={body:{dataset:{}},createElement:()=>({getContext:()=>ctx}),addEventListener:idle}
globalThis.window={addEventListener:idle}
globalThis.matchMedia=()=>({matches:false})
const inputs={stage:{},pad:{firstElementChild:{style:{}}}}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,1407/871,.07,7200)
scene.add(crew.car)
const obstacles=[...solidBodies(o),...districtObstacles(o),...annexBodies(o)]
const world={colony:o,scene,camera,height,crew,renderer:{shadowMap:{}},obstacles:()=>obstacles}
const routes=routeRig(world),buildings=layoutRig(world),annex=annexRig(world)
const cam=controls(world,k=>inputs[k],{event:idle})
cam.restoreRover(data.rover)
const cards=()=>stations(s,cam,world)
const deck=visitDeck({cam,world,routes,cards,release:idle,notify:idle,close:idle,write:idle})
const ray=new T.Raycaster()
function settle(){
 for(let i=0;i<60;i++)cam.update(1/60)
 assert(!cam.transitioning)
}
const mount=(w,h,range)=>{
 globalThis.innerWidth=w;globalThis.innerHeight=h
 camera.aspect=w/h
 cam.restore({...data,camera:{...data.camera,range}},true)
 settle()
}
// A reproducible count at the saved boots pose. Only count the construction
// and route layers submitted in the main camera, with no shadow passes.
function inspectArrival(){
 mount(1407,871,data.camera.range)
 camera.updateMatrixWorld()
 for(let i=0;i<2;i++){
  routes.update(o);buildings.update(o);annex(o);scene.updateMatrixWorld()
 }
 const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 let calls=0,triangles=0
 for(const name of ['Player construction','Surface routes'])scene.getObjectByName(name).traverseVisible(m=>{
  if(!m.isMesh||m.material.visible===false||m.isInstancedMesh&&!m.count)return
  if(m.frustumCulled&&!frustum.intersectsObject(m))return
  const g=m.geometry
  calls++
  triangles+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3*(m.isInstancedMesh?m.count:1)
 })
 const trunk=o.flow.links.find(l=>l.id===o.visit.trunk)
 assert(routes.locate(trunk,trunk.packets[0]),'Keep tracking cargo outside the camera view')
 console.log('Arrival · buildings and routes ·',calls,'mesh draws ·',Math.round(triangles),'triangles')
}
inspectArrival()
// Cull distant instances once per test view before casting the 9 × 5
// grid. Keep exact triangles and transforms for every nearby route.
function nearRoutes(distance){
 const meshes=[],mat=new T.Matrix4(),sphere=new T.Sphere()
 for(const batch of scene.getObjectByName('Surface routes').children){
  if(!batch.visible||!batch.count)continue
  if(!batch.geometry.boundingSphere)batch.geometry.computeBoundingSphere()
  const near=new T.InstancedMesh(batch.geometry,batch.material,batch.count)
  near.count=0;near.name=batch.name
  for(let i=0;i<batch.count;i++){
   batch.getMatrixAt(i,mat)
   sphere.copy(batch.geometry.boundingSphere).applyMatrix4(mat)
   if(sphere.center.distanceTo(camera.position)<distance+sphere.radius)near.setMatrixAt(near.count++,mat)
  }
  if(near.count)meshes.push(near)
 }
 return meshes
}
function checkVent(b,dist,meshes){
 const mast=scene.getObjectByName('O₂ relief mast'),jet=scene.getObjectByName('O₂ release')
 ray.setFromCamera({x:0,y:0},camera);ray.far=dist+1
 assert(ray.intersectObject(mast,false).length,'The reticle must land on the relief mast')
 const mat=new T.Matrix4(),point=new T.Vector3()
 for(let i=0;i<jet.count;i++){
  jet.getMatrixAt(i,mat)
  point.setFromMatrixPosition(mat)
  if(Math.hypot(point.x-b.x,point.z-b.z)>.01)continue
  for(const y of [0,1.8,3.6]){
   point.set(0,y,0).applyMatrix4(mat)
   ray.far=camera.position.distanceTo(point)
   point.project(camera)
   assert(Math.abs(point.x)<.8&&Math.abs(point.y)<.85,'Keep the plume in frame')
   ray.setFromCamera(point,camera)
   assert(!ray.intersectObjects(meshes,false).length,'Route blocking the plume')
  }
  return
 }
 assert.fail('Missing release at the Foundry vent')
}
const outlets=[{key:'mre',view:'oxygenBank',title:'O₂ vent'},{key:'mre',view:'tailings',title:'Slag store'}]
const configs=[[1407,871,data.camera.range],[390,844,data.camera.range],[1407,871,0],[1407,871,13],[390,844,6]]
const signs=furniture(o).filter(b=>b[3].startsWith('sign ')).map(([x,z,,,p])=>
 new T.Box3(new T.Vector3(x-p.w,height(x,z)+p.low,z-p.d),new T.Vector3(x+p.w,height(x,z)+p.high,z+p.d)))
assert(signs.length>0)
const board=new T.Vector3()
let views=0
for(const [w,h,range] of configs){
 mount(w,h,range)
 for(const p of range===data.camera.range?[...posts,...outlets]:posts){
  const b=p.view?byId(o,o.visit.ids[p.view]):host(o,p.key)
  const park=p.key==='warehouse',goal=park?cam.rover:b,vent=p.view==='oxygenBank'
  if(p.view){
   if(vent)deck.order(o,'teach','mre')
   assert.equal(deck.current(o).id,'outletView.'+p.view)
   deck.order(o,'outletView',p.view)
  }else deck.order(o,'jumpPost',p.key)
  assert(!cam.transitioning,'Do not fly the lens through buildings on a jump')
  settle()
  assert.equal(nearest(o,...cam.getPosition()).key,p.key)
  if(p.view)assert.equal(o.visit.lesson.view,p.view)
  else assert.equal(deck.current(o).id,'teach.'+p.key)
  // Render a release at its brightest point without advancing the sim.
  const last=b.lastVent
  if(vent)b.lastVent=o.t-.2
  routes.update(o);buildings.update(o);annex(o);scene.updateMatrixWorld()
  if(vent)b.lastVent=last
  const pick=surfacePick(camera,cards(),height,w/2,h/2,w,h,true)
  assert.equal(park?pick?.id:pick?.instance,park?'rover':b.id,p.title+' reticle')
  const {w:width,d}=catalogue[b.kind]
  const dist=Math.hypot(camera.position.x-goal.x,camera.position.z-goal.z)
  const meshes=nearRoutes(dist+1)
  assert(meshes.length)
  for(let i=-4;i<=4;i++)for(let j=-2;j<=2;j++){
   ray.setFromCamera({x:i*.2,y:j*.32},camera)
   for(const sign of signs)if(ray.ray.intersectBox(sign,board))
    assert(camera.position.distanceTo(board)>Math.min(i||j?5:dist,dist-1),p.title+' blocked by a bay sign')
   ray.far=i||j?3:dist
   const hit=ray.intersectObjects(meshes,false)[0]
   assert(!hit,p.title+' blocked by '+hit?.object.name+' at '+hit?.distance+' m')
  }
  // Check other buildings up to the front of the destination footprint.
  ray.setFromCamera({x:0,y:0},camera)
  ray.far=dist-(park?4.7:Math.hypot(width,d)/2+.1)
  const structures=[]
  for(const name of ['Player construction','Annex 02'])scene.getObjectByName(name).traverseVisible(m=>{
   if(m.isMesh){if(m.isInstancedMesh)m.boundingSphere=null;structures.push(m)}
  })
  const hit=ray.intersectObjects(structures,false)[0]
  assert(!hit,p.title+' hidden by a structure at '+hit?.distance+' m')
  if(vent)checkVent(b,dist,meshes)
  views++
 }
 deck.order(o,'leaveJob')
}
assert.equal(views,59)
console.log('Arrivals · 11 outposts × 5 setups + 4 Foundry views, 2,655 foreground rays against routes and signs, clear plume and correct reticle picks')

// V shows the neighbourhoods at every scale. Opening a card still exposes
// crossed freight lanes. An isolated feeder must appear on top as one
// actionable fault at the mine, even on a narrow screen.
const labels=(items,ppm)=>fieldLabels(s,cam,{items},ppm,camera,height)
function project(items,w,h){
 const ppm=h/cam.overviewSpan
 return layoutLabels(labels(items,ppm).filter(p=>
  projectLabel(p,new T.Vector3(p.x,height(p.x,p.z),p.z),camera,w,h)),
  w,h,ppm,(name,size)=>name.length*size*.56)
}
for(const [w,h] of [[1407,871],[390,844]]){
 mount(w,h,data.camera.range)
 cam.ascend();settle()
 const items=cards()
 for(const ppm of [.5,4,10,32,88]){
  const places=labels(items,ppm).filter(a=>a.interactive)
  assert.equal(places.length,posts.length)
  for(const p of posts){
   const tag=places.find(a=>a.name===p.title)
   assert(tag&&!tag.fault&&!tag.warning,p.title)
   assert.equal(items.find(a=>a.id===tag.id).instance,host(o,p.key).id)
  }
 }
 const b=host(o,'engine')
 cam.setCenter(b.x,b.z,22);settle()
 const shop=project(items,w,h).find(a=>a.name==='Machine shop')
 assert(shop?.detail)
 const options=nearbyUnits(items,shop.id,h/22,w<700)
 assert(options.some(a=>a.id.startsWith('line')&&a.text.includes('Belt')))
 const feeder=o.visit.feeder
 assert.equal(editLink(o,feeder,'toggle'),'')
 const broken=cards(),fault=broken.find(p=>p.id==='line'+feeder)
 cam.setCenter(fault.x,fault.z,30);settle()
 const alarms=project(broken,w,h).filter(p=>p.fault)
 assert.equal(alarms.length,1)
 assert.equal(alarms[0].id,fault.id)
 assert.equal(alarms[0].detail,2)
 assert.match(alarms[0].warning,/Frost Hollow feeder open/)
 assert.equal(editLink(o,feeder,'toggle'),'')
 assert(!labels(cards(),h/30).some(a=>a.fault))
}
console.log('Overview · 11 clickable places, direct access to belt details, one feeder warning and quiet recovery')
