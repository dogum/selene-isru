// Physical survey furniture. All anchors refer to the finished height sampler.
// Rebuild instance positions only when the plan or underlying survey changes.
import * as T from 'three'
import {clearSoil,obstructions} from './civil.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {sin,cos,PI,hypot,max,min,atan2}=Math
const basalt=0x161b23,steel=0x969c9e,snow=0xe8e5d8,orange=0xf18119
const warm=0xffcf84,cool=0xb6f4ff,mint=0x63e6cb
function kit(kind){
 const parts=[[],[]]
 function add(g,c,x,y,z,light){
  if(g.index)g=g.toNonIndexed()
  g.translate(x,y,z)
  const color=new T.Color(c),rgb=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i)
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  parts[light?1:0].push(g)
 }
 const B=(c,x,y,z,w,h,d,angle=0,lamp=false)=>add(new T.BoxGeometry(w,h,d).rotateZ(angle),c,x,y,z,lamp)
 const C=(c,y,r,h,lamp=false)=>add(new T.CylinderGeometry(r,r,h,8),c,0,y,0,lamp)
 if(kind==='Reflector'){
  C(basalt,.021,.136,.162);C(steel,.109,.101,.051)
  C(orange,.439,.052,.618);C(basalt,.572,.061,.177)
  C(snow,.566,.063,.056);C(basalt,.827,.077,.196)
  C(0xffffff,.804,.085,.081,true)
  C(steel,.926,.073,.024)
 }else if(kind==='Stud'){
  B(basalt,0,-.012,0,.196,.078,.301)
  B(steel,0,.035,0,.156,.022,.251)
  B(0xffffff,0,.058,0,.074,.026,.198,0,true)
 }else if(kind==='Chevron'){
  // Sign sits on a taller amber post. Both faces are marked.
  B(steel,0,.58,0,.05,1.3,.056)
  B(basalt,0,1.252,0,.74,.506,.061)
  for(const s of [-1,1]){
   B(snow,0,1.252+s*.236,0,.733,.016,.067)
   for(const x of [-.182,.091])for(const a of [-1,1])
    B(orange,x,1.252+.088*a,s*.037,.293,.093,.018,-a*.778)
  }
 }else if(kind==='Datum'){
  C(basalt,0,.146,.182);C(steel,.128,.124,.087)
  C(orange,.205,.092,.094);C(basalt,.272,.105,.054)
  B(snow,0,.298,0,.156,.012,.025);B(snow,0,.298,0,.025,.012,.156)
  C(mint,.246,.098,.027,true)
 }else if(kind==='Apron'){
  C(basalt,-.016,.247,.22)
  C(steel,.116,.18,.069)
  C(orange,.222,.131,.166)
  C(basalt,.334,.149,.087)
  C(0xffffff,.432,.116,.132,true)
  C(basalt,.516,.142,.043)
  C(snow,.55,.09,.028)
  for(let i=0;i<4;i++)B(steel,.129*cos(PI*i/2),.43,.129*sin(PI*i/2),.031,.146,.031)
 }else if(kind==='Dosimeter'){
  C(basalt,0,.252,.278)
  C(orange,.181,.169,.126)
  C(steel,.665,.077,.887)
  C(basalt,.813,.102,.084)
  B(snow,0,1.233,0,.588,.558,.251)
  B(orange,0,1.493,0,.607,.079,.27)
  B(basalt,0,1.238,.132,.525,.395,.04)
  for(let i=0;i<=12;i++){
   const a=(i/12-.5)*2.53
   B(i<7?mint:i<10?warm:0xec512b,sin(a)*.205,1.138+cos(a)*.205,.157,.019,.053,.013,-a,true)
  }
  B(snow,-.057,1.199,.172,.019,.209,.015,.717)
  B(snow,0,1.108,.174,.072,.055,.022)
  C(steel,1.708,.046,.372)
  C(basalt,1.912,.115,.082)
  C(mint,1.985,.096,.076,true)
  C(snow,2.043,.107,.052)
  for(let i=0;i<6;i++)B(basalt,0,1.118+.05*i,-.13,.41,.025,.026)
 }
 return parts.map(list=>{
  if(!list.length)return null
  const mesh=mergeGeometries(list)
  list.forEach(g=>g.dispose())
  return mesh
 })
}
const separation=(x,z,p)=>hypot(x-p.x,z-p.z)
function sameRoute(a,b){
 return a===b||a?.length===b?.length&&a?.every((v,i)=>v.x===b[i].x&&v.z===b[i].z)
}
// Place pairs by chainage, not by the user's waypoint spacing. Omit upright
// fixtures inside a junction, along a shortcut bend or at shared endpoints.
function survey(c,colony){
 const all=new Map(),placed=[],reservations=obstructions(colony||{buildings:[],sites:[]})
 function mark(kind,x,z,yaw=0,color=0xffffff){
  if(!all.has(kind))all.set(kind,[])
  const p={x,z,yaw,color}
  all.get(kind).push(p);placed.push(p)
 }
 if(c.pad)for(let i=0;i<8;i++){
  const a=(i+.5)*PI/4
  mark('Apron',58+8.7*cos(a),-10+8.7*sin(a),0,i%4===0?warm:cool)
 }
 for(const p of c.cert||[])for(const u of [-1,1])for(const v of [-1,1])
  mark('Datum',p.x+u*4.6*Math.SQRT1_2,p.z+v*4.6*Math.SQRT1_2)
 // Facing the east window of Hab 01.
 if(c.shield)mark('Dosimeter',23,5.8,-2.05)
 const routes=c.roads||[],spans=[]
 for(const road of routes){
  const line=road.track
  for(let i=1;i<line.length;i++){
   const p=line[i-1],q=line[i],length=separation(q.x,q.z,p)
   if(length>.001)spans.push({road,p,length,u:(q.x-p.x)/length,v:(q.z-p.z)/length})
  }
 }
 function clear(x,z){
  if(!clearSoil(reservations,x,z,'road'))return false
  if(c.pad&&hypot(x-58,z+10)<9.56||c.cert?.some(p=>separation(x,z,p)<5.2))return false
  if(placed.some(p=>separation(x,z,p)<1.25))return false
  return !spans.some(({road,p,length,u,v})=>{
   const t=max(0,min(length,(x-p.x)*u+(z-p.z)*v))
   return hypot(x-p.x-t*u,z-p.z-t*v)<road.radius-.16
  })
 }
 for(const road of routes){
  const active=sameRoute(c.route,road.track)
  let chain=4.5,n=0
  for(const span of spans){
   if(road!==span.road)continue
   const {length,p,u,v}=span
   for(;chain<length;chain+=9,n++){
    const xx=p.x+chain*u,zz=p.z+chain*v
    for(const s of [-1,1]){
     const x=xx-v*s*(road.radius+.34),z=zz+u*s*(road.radius+.34)
     if(!clear(x,z))continue
     const chevron=n%8===2&&s===1,stud=n%2
     const offset=stud?1.09:0
     const yaw=atan2(u,v)
     mark(chevron?'Chevron':stud?'Stud':'Reflector',x+v*s*offset,z-u*s*offset,yaw,active?cool:warm)
    }
   }
   chain-=length
  }
 }
 return all
}

export function makeMarkers(world){
 const root=new T.Group(),anchor=new T.Object3D(),geometry=new Map()
 root.name='Civil • Survey fixtures'
 const housing=new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.32})
 const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const groups=new Map()
 let source,lastRevision,lastRoad,lastCert,lastRoute,hadPad,hadShield,nRoad,nCert
 function clear(){
  for(const {batches} of groups.values())for(const mesh of batches){
   root.remove(mesh);mesh.dispose()
  }
  groups.clear();root.removeFromParent()
 }
 function prepare(c,colony){
  clear()
  if(!c)return
  for(const [kind,points] of survey(c,colony)){
   if(!geometry.has(kind))geometry.set(kind,kit(kind))
   const batches=[]
   geometry.get(kind).forEach((geo,i)=>{
    if(!geo)return
    const batch=new T.InstancedMesh(geo,i?light:housing,points.length)
    batch.name='Civil • '+kind+(i?' lens':'')
    batch.castShadow=batch.receiveShadow=!i
    batch.userData.heroDetail=true
    root.add(batch);batches.push(batch)
    if(i)points.forEach((p,id)=>batch.setColorAt(id,new T.Color(p.color)))
   })
   groups.set(kind,{batches,points})
  }
  if(root.children.length)world.scene.add(root)
 }
 function seat(){
  for(const [kind,{batches,points}] of groups){
   for(let i=0;i<points.length;i++){
    const {x,z,yaw}=points[i]
    anchor.position.set(x,world.height(x,z),z)
    anchor.rotation.set(0,yaw,0)
    if(kind==='Stud'){
     // Seat recessed lamps on the local tangent, even across a cambered bend.
     const u=sin(yaw)*.12,v=cos(yaw)*.12
     const pitch=atan2(world.height(x-u,z-v)-world.height(x+u,z+v),.24)
     const roll=atan2(world.height(x+v,z-u)-world.height(x-v,z+u),.24)
     anchor.rotation.set(pitch,yaw,roll,'YXZ')
    }
    anchor.updateMatrix()
    for(const mesh of batches)mesh.setMatrixAt(i,anchor.matrix)
   }
   for(const mesh of batches){
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()
   }
  }
  if(world.renderer?.shadowMap)world.renderer.shadowMap.needsUpdate=true
 }
 return (c,now=0,colony)=>{
  const roads=c?.roads,cert=c?.cert
  const changed=source!==c||lastRoad!==roads?.at(-1)||lastCert!==cert?.at(-1)||
   lastRoute!==c?.route||hadPad!==c?.pad||hadShield!==c?.shield||nRoad!==roads?.length||nCert!==cert?.length
  if(changed){
   prepare(c,colony)
   source=c;lastRoad=roads?.at(-1);lastCert=cert?.at(-1);lastRoute=c?.route
   hadPad=c?.pad;hadShield=c?.shield;nRoad=roads?.length;nCert=cert?.length
  }
  if(changed||lastRevision!==c?.rev){if(changed||groups.size)seat();lastRevision=c?.rev}
  const apron=groups.get('Apron')?.batches[1]
  if(apron){
   // Synchronous double flash. The passive side lamps remain visible.
   const t=now%2.4,on=t<.11||t>.23&&t<.34
   if(apron.userData.flash!==on){
    const pair=new T.Color(on?0xffe4a6:0xa86732)
    for(const i of [0,4])apron.setColorAt(i,pair)
    apron.instanceColor.needsUpdate=true;apron.userData.flash=on
   }
  }
 }
}
