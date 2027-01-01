import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {terrainHeight} from './landscape.js'
import {makeGrader} from './civil-rig.js'

const raw=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const ground=terrainHeight(new Int16Array(raw.buffer,raw.byteOffset,raw.byteLength/2),
 Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7))
const near=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,a+' vs '+b)
const rig=makeGrader(),{root,update}=rig
const get=name=>root.getObjectByName(name),point=new T.Vector3(),mat=new T.Matrix4()
const wheels=['Left','Right'].flatMap(s=>[-1,0,1].map(n=>get(s+' hub '+n)))
const drum=get('Helical cutter'),roll=get('Compaction roller'),spray=get('Ballistic ejecta')
const dirt=get('Regolith charge'),gate=get('Metering gate')
function budget(){
 let draws=0,triangles=0
 root.updateMatrixWorld(true)
 root.traverseVisible(m=>{
  if(!m.isMesh)return
  assert(m.matrixWorld.elements.every(Number.isFinite))
  draws++
  triangles+=(m.isInstancedMesh?m.count:1)*(m.geometry.index?.count??m.geometry.attributes.position.count)/3
 })
 return {draws,triangles}
}
function limits(node){root.updateMatrixWorld(true);return new T.Box3().setFromObject(node,true)}
const dim=limits(root).getSize(point)
near(dim.x,5.38,.025);near(dim.y,2.75,.03);near(dim.z,3.37,.02)
assert(limits(drum).min.y>.232)
assert(limits(roll).min.y>.155)
assert(!spray.visible&&!dirt.visible)
update({action:'cut',work:1,load:.35},undefined,.331)
assert(limits(drum).min.y<0&&limits(drum).min.y>-.04)
assert.equal(spray.count,63)
const cutHeight=limits(dirt).max.y
const detailed=budget()
assert(detailed.draws<48&&detailed.triangles<31000)
// Grain 0 launches at t = 0. Sample its centre before ground contact.
function grain(t){
 update({action:'cut',work:1,load:.52},undefined,t)
 spray.getMatrixAt(0,mat)
 return point.setFromMatrixPosition(mat).clone()
}
const a=grain(.08),b=grain(.18),c=grain(.28)
near((c.y-2*b.y+a.y)/.01,-1.62,.0001)
near(c.x-2*b.x+a.x,0)
update({action:'fill',work:.82,travel:4,load:.88})
assert(limits(dirt).max.y>cutHeight+.29)
assert(gate.rotation.z<-.5&&spray.visible)
update({action:'compact',work:1,travel:9,load:0})
near(limits(roll).min.y,0,.006)
near(gate.rotation.z,0)
assert(!spray.visible&&!dirt.visible)
const groundPose={x:6,z:13,yaw:0}
const camera=new T.PerspectiveCamera()
camera.position.set(18,14,100)
update(groundPose,ground,1,camera)
const distant=budget()
assert(distant.draws===1&&distant.triangles<640)
camera.position.z=74
update(groundPose,ground,1,camera)
assert.equal(budget().draws,1)
camera.position.z=36
update(groundPose,ground,1,camera)
assert(budget().draws>10)
// Sweep both tracks across the actual approach, including a moving crest
// and a cut extending into the survey. Every hub follows its own contact.
for(let i=0;i<=960;i++){
 const u=i/960,t=i/16,yaw=Math.PI*.26+.12*Math.sin(u*17)
 const pose={x:6+u*129,z:13-u*146,yaw,travel:u*195,work:1,load:Math.sin(i*.02)**2,
  action:['drive','cut','fill','compact'][i%4]}
 const h=(x,z)=>ground(x,z)+.26*Math.sin(.26*x+t*.051)*Math.sin(.38*z)
 update(Object.freeze(pose),h,t)
 budget()
 for(const hub of wheels){
  hub.getWorldPosition(point)
  near(point.y-h(point.x,point.z),.457)
  near(hub.getObjectByName('Winding').rotation.z,-pose.travel/.457)
 }
 for(let k=0;k<spray.count;k++){
  spray.getMatrixAt(k,mat)
  assert(mat.elements.every(Number.isFinite))
 }
}
console.log('GR-01 · 961 terrain poses, six-wheel support, tool depths, gate, volume, ejecta, LOD',detailed,distant)
