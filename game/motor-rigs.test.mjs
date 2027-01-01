import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {makeMotorRig} from './motor-rigs.js'
import {motorSpecs} from './motor-drive.js'
import {terrainHeight} from './landscape.js'

const data=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const ground=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),
 Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7))
const near=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,a+' != '+b)
const cam=new T.PerspectiveCamera(42,16/9,.05,900)
const v3=new T.Vector3()
function measure(root){
 let n=0,triangles=0
 root.updateMatrixWorld(true)
 root.traverseVisible(node=>{
  assert(node.matrixWorld.elements.every(Number.isFinite),node.name)
  if(!node.isMesh)return
  n++;triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3
 })
 return [n,triangles]
}
function bounds(root,name){
 root.updateMatrixWorld(true)
 return new T.Box3().setFromObject(root.getObjectByName(name),true)
}

for(const kind of ['tanker','hauler','digger','utility']){
 const {root,cab,nose,update,length,width,height,showTool}=makeMotorRig(kind)
 const get=n=>root.getObjectByName(n)
 assert(cab.length===3&&nose[0]>cab[0]&&cab[1]>nose[1])
 const spec=motorSpecs[kind],r={tanker:.485,hauler:.55,digger:.455,utility:.402}[kind]
 const hubs=[]
 root.traverse(m=>{if(m.name==='Hub')hubs.push(m)})
 assert.equal(hubs.length,spec.axles.length*2)
 for(const hub of hubs){
  assert(spec.axles.includes(hub.position.x))
  near(Math.abs(hub.position.z)*2,spec.gauge)
 }
 const dim=bounds(root,'Detail').getSize(v3)
 if(kind!=='digger')near(dim.x,length,.1)
 near(dim.y,height,.35);near(dim.z,width,.21)
 assert(!get('Driving lights').visible)
 const nearPose={x:0,z:0,yaw:0,speed:3.6,load:1,tool:1,steer:.93,lights:true}
 update(nearPose,undefined,.26,cam)
 const [calls,triangles]=measure(root)
 assert(calls<=44&&triangles<28000)
 assert(get('Beacon').visible&&get('Driving lights').visible)
 update(nearPose,undefined,.26,cam,true)
 assert(!root.visible);assert.deepEqual(measure(root),[0,0])
 if(kind==='digger'){
  showTool()
  const tools=measure(root)[0]
  assert(tools>2&&tools<calls)
  assert(get('Rotor').children.every(g=>!g.visible))
  assert(get('Toothed bucket').children.some(g=>g.isMesh&&g.visible))
  update(nearPose,undefined,.26,cam)
  assert.equal(measure(root)[0],calls)
 }
 cam.position.z=125
 update(nearPose,undefined,.4,cam)
 const [distant,cheap]=measure(root)
 assert(distant===(kind==='hauler'?2:1)&&cheap<=560)
 cam.position.z=64
 update(nearPose,undefined,.54,cam)
 assert.equal(measure(root)[0],distant)
 cam.position.z=17
 update(nearPose,undefined,.58,cam)
 assert(measure(root)[0]>distant)
 // Use the same stations as vehicle dynamics. Include reverse movement,
 // steering at full articulation and stockpiled material along the road.
 for(let i=0;i<=360;i++){
  const f=i/360
  const v=Object.freeze({x:25+108*f,z:25-150*f,yaw:1.17+.391*Math.sin(.031*i),
   steer:Math.sin(.04*i),travel:i*.78-65,load:f,tool:Math.cos(i*.017)**2,lights:!!(i%2)})
  const g=(x,z)=>ground(x,z)+.238*Math.sin(.427*z)*Math.cos(.331*x)
  update(v,g,i*.089)
  measure(root)
  for(const wheel of hubs){
   wheel.getWorldPosition(v3)
   near(v3.y-g(v3.x,v3.z),r)
   near(wheel.getObjectByName('Rotor').rotation.z,-v.travel/r)
  }
 }
 if(kind==='tanker'){
  update({load:0});assert(!get('Tank level').visible)
  update({leg:'north',service:.6,tool:.951})
  near(get('Tank level').scale.y,.6)
  near(get('Fill coupling').position.x,-3.064-.4*.951)
  update({leg:'home',service:.88,load:1})
  near(get('Tank level').scale.y,.12)
 }
 if(kind==='hauler'){
  update({tool:.79,steer:1,leg:'north'})
  near(get('Tipping bed').rotation.z,0)
  near(get('Tractor').rotation.y-get('Trailer').rotation.y,.558)
  update({tool:1,service:.5,leg:'home',load:1})
  assert(get('Tipping bed').rotation.z>.8&&get('Tailgate').rotation.z<-1.3)
  assert(bounds(root,'Tipping bed').max.y>4.7)
  assert(get('Falling spoil').visible)
 }
 if(kind==='digger'){
  update({});assert(bounds(root,'Toothed bucket').min.y>.49)
  update({tool:1,service:.5,leg:'pit'})
  const depth=-bounds(root,'Toothed bucket').min.y
  assert(depth>.01&&depth<.13)
  update({tool:1,load:1,service:.5,leg:'bin'})
  assert(bounds(root,'Toothed bucket').min.y>1.25&&get('Falling spoil').visible)
  const stream=get('Falling spoil').children[0].geometry.attributes.position
  assert(stream.array.every(Number.isFinite))
  const frozen=stream.array.slice()
  update({tool:1,load:1,service:.5,leg:'bin'},undefined,5)
  assert.deepEqual(stream.array,frozen)
 }
 if(kind==='utility'){
  update({goods:'pallet',load:.015,tool:1})
  assert(!get('Sealed kit').visible&&get('Insulated ice case').visible)
  assert(get('Service lift').position.x<-1.82)
  update({goods:'kits',load:1})
  assert(get('Sealed kit').visible&&!get('Insulated ice case').visible)
 }
 console.log(root.name,'361 wheel-contact poses, transfers and cameras.',calls,'draws /',triangles,'triangles near,',distant,'/',cheap,'far')
}
