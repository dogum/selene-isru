import {worksRig,beltPose,transferPath} from './works-rig.js'
import assert from 'node:assert/strict'
import * as T from 'three'
import {catalogue} from './layout.js'
import {layoutRig} from './layout-rig.js'
import {spaceRig} from './outpost.js'
import {annexSite,annexBodies,cabinBlock,deckHeight,enterAnnex,exitAnnex} from './annex.js'
import {flightPose,padOf} from './industry.js'
import {fieldLabels,layoutLabels,projectLabel} from './overview-labels.js'
import {openColony} from './sandbox.js'

const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:8})},{get:(obj,key)=>obj[key]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1407/871,.07,1300)
const renderer={shadowMap:{needsUpdate:false}},height=(x,z)=>.023*x-.012*z
const world={scene,camera,height,renderer}
const rig=layoutRig(world),space=spaceRig(world)
const layer=scene.getObjectByName('Player construction')
const kinds=Object.keys(catalogue)
const placed=(kind,i,x,z)=>({kind,id:'u'+i,x,z,yaw:Math.PI*.5,mobile:true,rate:.7})
const item=(kind,i=0)=>placed(kind,i,5,12)
const colony=items=>({layout:{items},buildings:[]})

// Every ghost uses a detached translucent copy, even before a player's
// first copy exists. Confirm rotation and validation feedback do not
// leak back into the hero material.
for(const kind of kinds){
 rig.ghost(kind,5,12,Math.PI*.5,true)
 const ghost=layer.getObjectByName(kind)
 assert(ghost?.visible&&ghost.rotation.y===Math.PI*.5,kind)
 let faces=0
 ghost.getObjectByName('Layout • '+kind).traverseVisible(m=>{
  if(!m.isMesh)return
  assert(m.material.transparent&&!m.material.depthWrite,kind)
  faces+=m.geometry.attributes.position.count
 })
 assert(faces>150,kind)
 const cyan=ghost.children[0].material.color.getHex()
 rig.ghost(kind,5,12,Math.PI*.5,false)
 assert.notEqual(cyan,ghost.children[0].material.color.getHex())
 rig.ghost(null)
 assert(!ghost.visible)
 camera.position.set(5,3,14)
 const b=item(kind)
 const o=colony(kind==='annex'?[placed('annex',1,60,30),b]:[b])
 const before=JSON.stringify(o)
 rig.update(o,.4)
 rig.update(o,.5)
 const hero=layer.children.find(a=>a.name==='Layout • '+kind)
 assert(hero?.visible&&hero.rotation.y===Math.PI*.5,kind)
 assert.equal(hero.position.x,b.x)
 assert.equal(hero.position.z,b.z)
 const size=new T.Box3().setFromObject(hero,true).getSize(new T.Vector3())
 assert(Number.isFinite(size.y)&&size.y>.5,kind)
 assert(size.x<=catalogue[kind].d+.08&&size.z<=catalogue[kind].w+.08,kind+' footprint')
 assert.equal(JSON.stringify(o),before)
 rig.clear()
 assert(!hero.parent)
}

// Mixed fleet at overview height. Count actual submitted triangle instances
// and batches, independent of the host GPU. A stable frame must not push
// static transforms or invalidate the sun's shadow map again.
camera.position.set(0,180,0)
const o=colony(Array.from({length:200},(_,i)=>placed(kinds[i%kinds.length],i,i%20*13-120,Math.floor(i/20)*17-76)))
const before=JSON.stringify(o)
rig.update(o,1)
const meshes=[]
layer.traverseVisible(m=>{if(m.isMesh)meshes.push(m)})
assert(meshes.length<=kinds.length+4)
assert(meshes.every(m=>m.isInstancedMesh))
assert.equal(meshes.filter(m=>m.name.startsWith('Skyline')).reduce((n,m)=>n+m.count,0),199) // Annex 02 has its own occupied rig.
const triangles=meshes.reduce((n,m)=>n+m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0)
assert(triangles<480000,triangles)
const versions=meshes.map(m=>m.instanceMatrix.version)
renderer.shadowMap.needsUpdate=false
for(let t=0;t<120;t++)rig.update(o,1+t/60)
assert.deepEqual(meshes.map(m=>m.instanceMatrix.version),versions)
assert.equal(renderer.shadowMap.needsUpdate,false)
assert.equal(JSON.stringify(o),before)
rig.clear()
let visible=0
layer.traverseVisible(m=>visible+=Number(!!m.isMesh))
assert.equal(visible,0)

// A click-built row retains its common heading and all of its detail
// when the player descends. Recycling the middle copy leaves the others.
const row=colony([0,1,2].map(i=>placed('refinery',i,57,50+i*8)))
row.refinery=true
camera.position.set(57,9,47)
space(row);rig.update(row,1)
assert(!scene.getObjectByName('Cryogenic skid')?.visible)
const heroes=()=>layer.children.filter(m=>m.name==='Layout • refinery')
assert.equal(heroes().length,3)
assert.equal(heroes()[0].children[0].children[0].geometry,heroes()[1].children[0].children[0].geometry)
row.layout.items.splice(1,1)
rig.update(row,2)
assert.deepEqual(heroes().map(m=>m.position.z),[50,66])
const extra=placed('refinery',3,57,58)
row.layout.items.push(extra)
rig.anchor(extra)
rig.update(row,3)
assert.equal(layer.getObjectByName('Assembly').count,1)
assert(heroes().find(m=>m.position.z===58).position.y>height(57,58)+.5)
rig.clear()

// The single Kite follows selection on the ground, then follows the
// departure pad until back from the depot, even if selection changes.
const launch=colony([placed('pad',1,30,20),placed('pad',2,-89,62)])
launch.pad=true
for(const b of launch.layout.items){
 launch.layout.launch=b.id
 space(launch)
 assert(!scene.getObjectByName('Cargo pad').visible)
 assert.equal(scene.children.filter(m=>m.name==='Kite').length,1)
 const ship=scene.getObjectByName('Kite')
 assert.equal(ship.position.x,b.x);assert.equal(ship.position.z,b.z)
 assert.equal(ship.position.y,height(b.x,b.z)+1.562)
}
const origin=padOf(launch)
launch.layout.launch='u1'
for(const t of [0,1,14,28,39.99,55,68]){
 launch.flight={t,origin};space(launch)
 const p=flightPose(t,height,null,origin)
 assert(scene.getObjectByName('Kite').position.distanceTo(new T.Vector3(p.x,p.y,p.z))<1e-6)
}
space({pad:true,refinery:true})
assert(scene.getObjectByName('Cargo pad').visible&&scene.getObjectByName('Cryogenic skid').visible)

// The lock, aisle, walking plane and rover obstacles use the same yaw.
const cabin=colony([item('annex')])
cabin.annex=true
const p=annexSite(cabin),positions=[],actor={suitAt(...a){positions.push(a)}}
enterAnnex(actor,cabin);exitAnnex(actor,cabin)
assert.deepEqual(positions.map(a=>a[0]),[p.x+1.64,p.x+7.65])
assert.equal(annexBodies(cabin)[2][0],p.x+2.8)
assert.equal(deckHeight(p,p.x+3,p.z,0),p.y)
assert(!cabinBlock(p,p.x+3,p.z))
assert(cabinBlock(p,p.x+3,p.z+.95))
const other=placed('annex',2,-15,21)
other.y=height(other.x,other.z)+1
cabin.layout.items.push(other);cabin.layout.rev=1
const hulls=annexBodies(cabin)
assert.equal(hulls.length,6)
assert.equal(deckHeight(hulls[0][3],other.x+3,other.z,0),other.y)
camera.position.set(other.x,2,other.z)
world.operator={x:other.x+2.48,z:other.z}
rig.update(cabin,4)
const hatch=layer.children.find(a=>a.name==='Layout • annex').getObjectByName('Pressure hatch')
assert(Math.abs(hatch.children[0].position.x)>1)
rig.clear()

// A dense production block should keep individual targets at working
// scale, and group them under nearby clickable names at map scale.
const s=openColony(),cam={mode:'overview',rover:{x:0,z:0},getPosition:()=>[0,0]}
const items=Array.from({length:200},(_,i)=>({id:'unit'+i,instance:i+1,name:'Refinery',icon:'drop',w:7,d:3.8,h:6,
 x:8*(i%20)-76,z:5*Math.floor(i/20)-22,state:'running',status:'Running'}))
camera.rotation.x=-Math.PI/2
for(const span of [465,165,110,80]){
 const ppm=871/span
 camera.position.set(0,span/(2*Math.tan(42*Math.PI/360)),0)
 camera.updateMatrixWorld()
 const points=fieldLabels(s,cam,{items},ppm,camera,height).filter(p=>projectLabel(p,new T.Vector3(p.x,0,p.z),camera,1407,871))
 assert.equal(points.filter(p=>p.interactive).reduce((n,p)=>n+1+(p.count||0),0),items.length)
 const labels=layoutLabels(points,1407,871,ppm,(t,size)=>t.length*size*.55)
 assert(labels.some(p=>p.interactive))
 for(const [i,a] of labels.entries())for(const b of labels.slice(0,i)){
  assert(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)
 }
}

// Rotate an elevated transfer toward a moved warehouse. Verify the actual
// mesh and the follow camera agree throughout both lifts and the crossing.
const operations=worksRig(world)
for(const [x,z] of [[-94,53],[98,-66],[-55,11]]){
 const yard=colony([placed('warehouse',1,x,z)])
 Object.assign(yard,{crew:2,line:{store:true,belt:true,boost:true}})
 assert.deepEqual(transferPath(yard),[[-55,-1],[x,z]])
 for(let i=0;i<=80;i++){
  yard.line.load={u:i/80}
  operations(yard)
  const target=beltPose(yard,height)
  const pos=scene.getObjectByName('South • 20 kg transfer').getWorldPosition(new T.Vector3())
  assert(Math.hypot(pos.x-target.x,pos.z-target.z)<1e-6)
  assert(Math.abs(pos.y+.256-height(pos.x,pos.z)-target.aim)<1e-6)
  if(i===80)assert(Math.hypot(pos.x-x,pos.z-z)<1e-6)
 }
}
console.log('Layout art •',kinds.length,'ghosts and models, 200 placements,',meshes.length,'batches,',triangles,'triangles, stable transforms, dense picks, rotatable annex and selected Kite pad and 243 mobile conveyor poses')
