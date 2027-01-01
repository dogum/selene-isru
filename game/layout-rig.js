// A single art source per type. Near copies share the fabrication meshes
// and textures. Distant copies share one draw call, including their paint.
import * as T from 'three'
import {lampPower} from './light-level.js'
import {litBays} from './city-lights.js'
import {skyAt} from './site-clock.js'
import {catalogue,allBuildings} from './layout.js'
import {moved} from './layout-site.js'
import {makeMiner} from './miner.js'
import {makeGarden,berthScreens} from './life-rig.js'
import {makeHab} from './hab.js'
import {makeLandingPort} from './supply-rig.js'
import {makeExchange} from './depot-rig.js'
import {makePlant} from './plant.js'
import {makeBelt,makePipe} from './belt.js'
import {utilityModel} from './infrastructure.js'
import {makePad,makeRefinery,makeAnnex} from './outpost.js'
import {makeStack} from './stack.js'
import {cycleLock} from './annex.js'
import {worksModule} from './works-rig.js'
import {fieldModule} from './district-rig.js'
import {makeSubstation,makeSolarFarm,makeFission} from './authority-rig.js'
import {cutRig} from './cut-rig.js'
import {weld} from './frontier.js'
import {makeLab,makeFuelTank,makeProofArticle,makeProofJet} from './factory-rig.js'
import {masonryRig,stacker,stacked} from './masonry-rig.js'
import {reliefValves} from './vent-rig.js'
import {waterCourse} from './elevation.js'
import {channels,path} from './circuits.js'
import {framePress,pressStroke,storageHoist,outfit} from './fabrication.js'
import {finishMachine,serviceProps} from './machine-finish.js'

// The floodlight support sits within the machine's solid footprint.
// Two shared draws cover the entire site, including the pools on the soil.
function workPool(){
 const size=32,rgba=new Uint8Array(size*size*4)
 for(let i=0;i<size*size;i++){
  const d=Math.hypot(i%size-15.5,Math.floor(i/size)-15.5)/15.5
  rgba.set([255,255,255,Math.round(93*Math.max(0,1-d*d)**3)],i*4)
 }
 const map=new T.DataTexture(rgba,size,size)
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
 return new T.MeshBasicMaterial({map,transparent:true,toneMapped:false,depthWrite:false,blending:T.AdditiveBlending})
}
const hardware={
 home:()=>{
  const {root,update}=makeHab()
  berthScreens(root)
  return {root,update:(t,rate,night)=>update(t,rate,rate>0,night)}
 },
 greenhouse:makeGarden,port:makeLandingPort,exchange:makeExchange,
 lab:makeLab,fuelTank:makeFuelTank,
 fieldSolar:()=>fieldModule('solar'),fieldDrill:()=>fieldModule('drill'),fieldTank:()=>fieldModule('tank'),fieldPlant:()=>fieldModule('plant'),
 miner:makeMiner,plant:makePlant,belt:w=>makeBelt(w),pipe:w=>makePipe(w),
 refinery:()=>makeRefinery(),pad:makePad,annex:()=>makeAnnex(),
 warehouse:()=>worksModule('warehouse'),assembly:()=>worksModule('assembly'),
 tank:()=>worksModule('tank'),cell:makeStack,tower:makeSubstation,
 farm:makeSolarFarm,reactor:makeFission,rack:()=>storageHoist(fieldModule('rack')),
 thermal:()=>fieldModule('cassette'),drill:()=>fieldModule('drill'),
 press:framePress,
 smelter
}
const leads=new Set(['solar','battery','water','relay'])
const unit=new T.BoxGeometry(),up=new T.Vector3(0,1,0),vector=new T.Vector3()
const now=()=>performance.now()*.001

// The quarry's existing feed hopper backs onto an induction vessel.
// Ceramic sleeves, a copper winding and a shielded hot-side tap distinguish
// it from the original cold bin even when viewed from directly above.
function smelter(){
 const root=cutRig(new T.Group(),()=>0).mill.removeFromParent()
 const {box,add,strut,finish}=weld(root),iron=0x323948,ceramic=0xdcd8c8,copper=0xca682c
 const drum=(r,h,y,c)=>add(new T.CylinderGeometry(r,r,h,20),c,[0,y,-1.74])
 box(iron,[0,.19,-1.74],[3.42,.36,2.04])
 drum(1.02,.51,.612,iron)
 drum(.924,3.08,2.36,ceramic)
 for(const y of [.96,2.98,3.72,3.932])drum(.981,.17,y,iron)
 for(let i=0;i<9;i++)drum(.948,.108,1.31+i*.167,copper)
 drum(.73,.19,4.09,ceramic)
 drum(.58,.09,4.21,iron)
 drum(.49,.06,4.29,copper)
 for(const s of [-1,1]){
  const x=1.29*s
  box(iron,[x,2,-1.73],[.21,3.68,.31])
  for(let i=0;i<9;i++)box(0x8c949e,[x,1.42+i*.197,-1.73],[.44,.071,1.36])
  strut(iron,[x,2.09,-1.73],[x,.33,-.36],.084)
  strut(copper,[x,3.83,-1.73],[.86*s,3.83,-1.73],.064)
  box(ceramic,[x,3.33,-1.73],[.32,.54,.48])
 }
 finish()
 return root
}

function template(kind,bin=false){
 const {w,d}=catalogue[kind]
 const rig=bin?stacker():hardware[kind]?.(w)??utilityModel(kind),model=rig.root??rig
 const root=new T.Group()
 root.name='Layout • '+kind
 model.position.set(0,0,0)
 root.add(model)
 // The footprint is the centre of the deck. The boarding ramp projects
 // ahead of an annex. A launch platform uses the flight deck datum.
 if(kind==='port'){model.position.set(0,.65,-2.09);model.scale.setScalar(.96)}
 else if(kind==='annex')model.position.y=1
 else if(kind==='pad')model.position.y=1.2
 else{
  const bounds=new T.Box3().setFromObject(model,true)
  const {x,z}=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
  const scale=Math.min(1,w/size.x,d/size.z)
  model.scale.multiplyScalar(scale)
  model.position.set(-x,-bounds.min.y,-z).multiplyScalar(scale)
 }
 root.updateMatrixWorld(true)
 return {kind,bin,root,animate:rig.update,top:new T.Box3().setFromObject(root,true).max.y}
}

// Cluster tiny fittings in model space, retaining the original positions
// of the big corners. Area weighting keeps a bolt from pulling a wall
// sideways. Preserve the distinct paint and hard normals of each face.
function skyline(root,step){
 const cells=new Map(),faces=[]
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3()
 const tint=new T.Color(),limit=.04*step**2
 function key(p){
  return Math.round(p.x/step)*1048576+Math.round(p.y/step)*1024+Math.round(p.z/step)
 }
 function corner(id,p,area){
  let cell=cells.get(id)
  if(!cell){cell={p:new T.Vector3(),weight:0};cells.set(id,cell)}
  cell.p.addScaledVector(p,area)
  cell.weight+=area
  return cell.p
 }
 root.traverseVisible(m=>{
  if(!m.isMesh||m.isInstancedMesh||m.material.transparent||m.material.alphaTest>0)return
  const {index,attributes:{position:p,color}}=m.geometry
  const pick=i=>index?index.getX(i):i
  const n=index?.count??p.count
  for(let i=0;i<n;i+=3){
   const j=pick(i)
   a.fromBufferAttribute(p,j).applyMatrix4(m.matrixWorld)
   b.fromBufferAttribute(p,pick(i+1)).applyMatrix4(m.matrixWorld)
   const A=key(a),B=key(b)
   if(A===B)continue
   c.fromBufferAttribute(p,pick(i+2)).applyMatrix4(m.matrixWorld)
   const C=key(c)
   if(A===C||B===C)continue
   const area=u.subVectors(b,a).cross(v.subVectors(c,a)).length()
   if(area<limit)continue
   if(color)tint.fromBufferAttribute(color,j)
   else if(m.material.map)tint.setHex(0x314365)
   else tint.copy(m.material.color)
   faces.push(corner(A,a,area),corner(B,b,area),corner(C,c,area),tint.r,tint.g,tint.b)
  }
 })
 for(const cell of cells.values())cell.p.divideScalar(cell.weight)
 const positions=new Float32Array(faces.length*1.5),colors=new Float32Array(positions.length)
 for(let i=0,k=0;i<faces.length;i+=6){
  for(let j=0;j<3;j++){
   faces[i+j].toArray(positions,k)
   for(let n=0;n<3;n++)colors[k++]=faces[i+3+n]
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(positions,3))
 g.setAttribute('color',new T.BufferAttribute(colors,3))
 g.computeVertexNormals()
 return g
}

// Retain GPU allocations across changes in the working set. Changing
// instance counts invalidates Three's cached bounding sphere.
function batch(parent,name,geometry,material,shadow=true){
 let mesh,n=0
 function grow(){
  const next=new T.InstancedMesh(geometry,material,mesh?mesh.instanceMatrix.count*2:16)
  next.name=name
  next.castShadow=next.receiveShadow=shadow
  if(mesh){
   next.instanceMatrix.array.set(mesh.instanceMatrix.array)
   if(mesh.instanceColor){
    next.setColorAt(0,new T.Color())
    next.instanceColor.array.set(mesh.instanceColor.array)
   }
   mesh.removeFromParent()
   mesh.dispose()
  }
  parent.add(next)
  mesh=next
 }
 return {
  push(matrix,color){
   if(!mesh||n===mesh.instanceMatrix.count)grow()
   mesh.setMatrixAt(n,matrix)
   if(color)mesh.setColorAt(n,color)
   n++
  },
  finish(){
   if(!mesh)return
   mesh.count=n
   mesh.visible=n>0
   if(n){
    mesh.boundingSphere=null
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
   }
   n=0
  }
 }
}

function footprint(w,d,bright,glass){
 const root=new T.Group()
 function bar(x,z,u,v,a=0,mat=bright){
  const m=new T.Mesh(unit,mat)
  m.scale.set(u,.025,v);m.position.set(x,.065,z);m.rotation.y=a
  root.add(m)
 }
 const arm=Math.min(.73,w*.24,d*.31)
 for(const s of [-1,1])for(const t of [-1,1]){
  const x=s*(w*.5-.025),z=t*(d*.5-.025)
  bar(x-s*arm*.5,z,arm,.086);bar(x,z-t*arm*.5,.086,arm)
 }
 for(const s of [-1,1])bar(s*.192,d*.5+.34,.55,.12,s*.72)
 bar(0,0,w,d,0,glass)
 return root
}

function duplicate(base){
 const root=base.root.clone()
 const pairs=[]
 if(base.animate){
  const originals=[]
  base.root.traverse(m=>originals.push(m))
  let i=0
  root.traverse(m=>{
   const original=originals[i++]
   if(m!==root&&(m.isGroup||m.isInstancedMesh))pairs.push([original,m])
  })
 }
 const fittings=!base.bin?outfit(base,root):null
 const locks=root.children[0].children.filter(m=>m.name==='Pressure hatch')
 const rotor=root.getObjectByName('auger')??root.getObjectByName('azimuth')
 const ram=root.getObjectByName('frame press')
 const leaves=root.getObjectByName('Hydroponic leaves')
 const lamps=leaves&&root.getObjectByName('Garden lamps')
 const screens=root.children[0].children.filter(m=>m.name.startsWith('Bunk screens'))
 const y=ram?.position.y,travel=base.kind==='press'?.62:.38
 let last
 return {root,locks,finish:finishMachine(root,base.kind,base.top),pose(t,rate,progress,sleeping,b,o){
  fittings?.(b,t,o)
  if(ram)ram.position.y=y-(rate?travel*pressStroke(t):0)
  if(leaves){
   leaves.scale.y=.41+.59*(progress||0)
   lamps.visible=rate>0
  }
  for(let i=0;i<screens.length;i++){
   const g=screens[i],down=rate>.99&&sleeping>2*i
   const step=last==null||last>t?1:(t-last)*1.7
   g.scale.y=Math.min(1,Math.max(0,(g.visible?g.scale.y:0)+(down?step:-step)))
   g.visible=g.scale.y>0
  }
  last=t
  if(!rate)return
  if(rotor)rotor.rotation.y=t*rate*1.7
  for(const [a,b] of pairs){
   b.quaternion.copy(a.quaternion)
   if(b.isInstancedMesh){
    b.count=a.count
    if(a.name==='North • cargo'){
     b.instanceMatrix.copy(a.instanceMatrix);b.instanceMatrix.needsUpdate=true
     if(a.instanceColor){
      b.instanceColor??=a.instanceColor.clone()
      b.instanceColor.copy(a.instanceColor);b.instanceColor.needsUpdate=true
     }
    }else{
     b.instanceMatrix=a.instanceMatrix
     b.instanceColor=a.instanceColor
    }
   }
  }
 }}
}

export function layoutRig(world){
 const {scene,height,camera,renderer}=world
 const library=new Map(),instances=new Map(),assembling=new Map()
 world.lampMount=id=>instances.get(id)
 const layer=new T.Group()
 layer.name='Player construction';scene.add(layer)
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.19})
 const bright=new T.MeshBasicMaterial({toneMapped:false})
 const glass=new T.MeshBasicMaterial({transparent:true,opacity:.13,depthWrite:false,toneMapped:false})
 const tint=new T.MeshPhongMaterial({transparent:true,opacity:.35,depthWrite:false,toneMapped:false,shininess:32})
 const props=serviceProps(layer,batch,height)
 const outlets=reliefValves(layer,batch),masonry=masonryRig(layer,batch,height)
 const status=batch(layer,'Service lights',unit,new T.MeshBasicMaterial({toneMapped:false}),false)
 const piers=batch(layer,'Levelling jacks',unit,new T.MeshStandardMaterial({color:0x454b53,metalness:.45}))
 const wires=batch(layer,'Supply lines',new T.CylinderGeometry(1,1,1,6),new T.MeshStandardMaterial({roughness:.86}),false)
 const scanner=batch(layer,'Assembly',unit,new T.MeshBasicMaterial({color:0x8effec,transparent:true,opacity:.42,depthWrite:false}),false)
 const matrix=new T.Matrix4(),color=new T.Color(),obj=new T.Object3D()
 const lamps=batch(layer,'Bay lights',unit,new T.MeshBasicMaterial({toneMapped:false}),false)
 const pools=batch(layer,'Light on soil',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),workPool(),false)
 let preview,dirty=true,routed=false,serviceRev,previousNight=-1
 function flood(item,rebuild,night){
  const {b,matrix:pose}=item
  if(!litBays.has(b.kind))return
  const {w,d}=catalogue[b.kind],u=-w*.423,v=d*.448
  if(rebuild){
   // Cast the foot to surveyed grade, including the height of the jacks.
   vector.set(u,0,v).applyMatrix4(pose)
   const low=height(vector.x,vector.z)-vector.y-.08
   matrix.makeScale(.071,2.77-low,.071).setPosition(u,(2.77+low)*.5,v)
   piers.push(matrix.premultiply(pose))
   matrix.makeScale(.641,.184,.264).setPosition(u,2.82,v)
   piers.push(matrix.premultiply(pose))
   vector.set(u,0,v+1.04).applyMatrix4(pose)
   const {x,z}=vector
   const dx=height(x+.5,z)-height(x-.5,z),dz=height(x,z+.5)-height(x,z-.5)
   item.pool=new T.Matrix4().makeBasis(new T.Vector3(4,4*dx,0),new T.Vector3(0,1,0),new T.Vector3(0,4*dz,4))
   item.pool.setPosition(x,height(x,z)+.042,z)
  }
  night*=item.lamp
  if(!night)return
  color.setHex(b.kind==='greenhouse'?0xffdc9b:0xcde9ff)
  matrix.makeScale(.555,.109,.035).setPosition(u,2.803,v+.132)
  lamps.push(matrix.premultiply(pose),color.multiplyScalar(night))
  pools.push(item.pool,color)
 }
 // Separate batches let one pad ignite while its neighbours stay cold.
 // Stock and the saved proof timer are the only inputs, including in pause.
 let stands,jet,poseKey=''
 function proofStands(items){
  const pads=items.filter(b=>b.kind==='pad'&&(b.storage?.rocket>0||b.proof>0))
  if(!pads.length&&!stands)return
  if(!stands){
   stands=makeProofArticle().children.map((m,i)=>batch(layer,i?'Proof telemetry':'Static test stand',m.geometry,m.material,!i))
   const m=makeProofJet()
   jet=batch(layer,'Static test exhaust',m.geometry,m.material,false)
  }
  const key=pads.map(b=>[b.id,b.x,b.z,b.yaw,height(b.x,b.z)].join(',')).join('|')
  const changed=key!==poseKey
  for(const b of pads){
   const yaw=b.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw)
   const x=b.x+4.27*c+.85*s,z=b.z+.85*c-4.27*s,y=height(b.x,b.z)+1.552
   if(changed){
    matrix.makeRotationY(yaw).setPosition(x,y,z)
    for(const stand of stands)stand.push(matrix)
   }
   if(!(b.proof>0))continue
   const age=5-b.proof
   const u=Math.min(1,(age-.23)/.36,(b.proof-.86)/.64)
   if(u<=0)continue
   const throttle=u*u*(3-2*u),spread=.41+.59*throttle
   const burn=throttle*(.959+.037*Math.sin(age*41)+.024*Math.sin(age*79))
   matrix.makeScale(spread,burn,spread).setPosition(x,y+.715,z)
   jet.push(matrix)
  }
  jet.finish()
  if(changed){
   for(const stand of stands)stand.finish()
   poseKey=key
   if(renderer?.shadowMap)renderer.shadowMap.needsUpdate=true
  }
 }
 function get(kind,bin=false){
  const key=bin?'stacker':kind
  if(!library.has(key))library.set(key,template(kind,bin))
  return library.get(key)
 }
 function grade(kind,x,z,yaw=0){
  let y=height(x,z)
  if(kind==='annex'||kind==='pad')return y
  const {w,d}=catalogue[kind],c=Math.cos(yaw),s=Math.sin(yaw)
  for(const i of [-.415,.415])for(const j of [-.415,.415]){
   y=Math.max(y,height(x+c*w*i+s*d*j,z-s*w*i+c*d*j))
  }
  return y
 }
 function ghost(kind,x,z,yaw=0,valid=true){
  if(!kind){
   if(preview)preview.visible=false
   return
  }
  if(preview?.name!==kind){
   preview?.removeFromParent()
   const model=get(kind).root.clone(),{w,d}=catalogue[kind]
   model.traverse(m=>{
    m.castShadow=m.receiveShadow=false
    if(m.isInstancedMesh)m.visible=false
    if(m.isMesh)m.material=tint
   })
   preview=footprint(w,d,bright,glass);preview.name=kind
   preview.add(model);layer.add(preview)
  }
  const hex=valid==='Recycle'?0xffb648:valid==='Copy'?0x9dcbff:valid===true?0x51fce0:0xff6351
  bright.color.setHex(hex);glass.color.setHex(hex);tint.color.setHex(hex).multiplyScalar(.54)
  tint.emissive.setHex(hex).multiplyScalar(.57)
  preview.visible=true;preview.position.set(x,grade(kind,x,z,yaw)+.12,z);preview.rotation.y=yaw
 }
 function anchor(b){
  if(b&&!(world.reducedMotion??globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches))assembling.set(b.id,now())
  dirty=true
 }
 function conduit(b,k,o){
  if(b[k]===null)return
  const r=k==='dc'?.044:.081
  color.setHex(b[k+'Open']?0xc36626:k==='dc'?0x282a2e:0x347f9e)
  const points=path(b,k)
  if(o?.flow&&k==='pipe')points.splice(1,points.length-2,...waterCourse(o,b))
  let [x,z]=points[0],rise=r,y=height(x,z)+r
  for(let i=1;i<points.length;i++){
   const [u,v,end=r]=points[i],steps=Math.ceil(Math.hypot(x-u,z-v)/1.85)
   const dx=(u-x)/steps,dz=(v-z)/steps
   for(let j=0;j<steps;j++){
    const h=height(x+dx,z+dz)+rise+(end-rise)*(j+1)/steps
    vector.set(dx,h-y,dz)
    obj.scale.set(r,vector.length()+.02,r)
    obj.quaternion.setFromUnitVectors(up,vector.normalize())
    obj.position.set(x+dx*.5,(h+y)*.5,z+dz*.5)
    obj.updateMatrix()
    wires.push(obj.matrix,color)
    x+=dx;z+=dz;y=h
   }
   rise=end
  }
 }
 function recycle(item){
  if(item.full){
   item.full.root.removeFromParent()
   ;(item.base.pool??=[]).push(item.full)
   item.full=null
  }
 }
 function arrange(item){
  const {b,y,matrix:pose}=item
  const {w,d}=catalogue[b.kind]
  if(!item.full){
   const base=item.base
   if(!base.batch){
    const grid=Math.min(.46,Math.max(.23,Math.max(w,d)/20))
    base.batch=batch(layer,'Skyline • '+b.kind,skyline(base.root,grid),paint)
   }
   base.batch.push(pose)
  }
  if(['pad','solar','farm','pipe','annex'].includes(b.kind))return
  // Adjustable levelling feet bridge low corners on sloping ground.
  const u=Math.max(.21,.423*w),v=Math.max(.14,.418*d)
  for(const i of [-u,u])for(const j of [-v,v]){
   vector.set(i,0,j).applyMatrix4(pose)
   const h=y-height(vector.x,vector.z)+.15
   if(h<=.2)continue
   obj.position.set(vector.x,y+.04-h*.5,vector.z)
   obj.rotation.set(0,b.yaw||0,0)
   obj.scale.set(.29,h+.08,.28)
   obj.updateMatrix()
   piers.push(obj.matrix)
  }
 }
 // Reserve detailed slots for what the visitor can see. Always keep
 // anything within arm's reach, even before a quick turn.
 const view=new T.Frustum(),lens=new T.Matrix4(),bounds=new T.Sphere()
 function update(o,t=o?.t||0){
  const items=o?allBuildings(o):[]
  const night=o?.moon?Math.round((1-skyAt(o.moon.site,o.t||0,o).sun)*16)/16:0
  proofStands(items)
  const current=now(),close=[]
  let lightChanged=false
  const visit=o?.moon&&camera.isPerspectiveCamera
  if(visit){
   camera.updateMatrixWorld()
   view.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  const cabin=moved(o,'annex')
  if(cabin&&assembling.has(cabin.id)){
   const t=(current-assembling.get(cabin.id))/1.14
   if(t>=1)assembling.delete(cabin.id)
   else{
    const {w,d,h}=catalogue.annex
    obj.position.set(cabin.x,height(cabin.x,cabin.z)+h*t,cabin.z)
    obj.rotation.set(0,cabin.yaw||0,0)
    obj.scale.set(w,.044,d)
    obj.updateMatrix();scanner.push(obj.matrix)
   }
  }
  let relink=routed!==!!o?.flow||serviceRev!==o?.layout?.rev
  serviceRev=o?.layout?.rev
  routed=!!o?.flow
  for(const item of instances.values())item.used=false
  for(const b of items){
   if(!b.mobile||b.field!=null||b.id===cabin?.id)continue
   const bin=stacked(b)
   let item=instances.get(b.id)
   if(!item||item.stacked!==bin||b.x!==item.x||b.z!==item.z||item.yaw!==b.yaw||b.kind!==item.kind){
    if(item)recycle(item)
    const {x,z,yaw,kind,id}=b,y=grade(kind,x,z,yaw)
    const transform=new T.Matrix4().makeRotationY(yaw||0).setPosition(x,y,z)
    item={x,z,yaw,kind,id,y,stacked:bin,base:get(kind,bin),matrix:transform}
    instances.set(id,item)
    dirty=true;relink=true
   }
   if(b.kind==='home'&&(item.wall!==b.masonry?.wall||item.cover!==b.masonry?.cover)){
    item.wall=b.masonry?.wall;item.cover=b.masonry?.cover;dirty=true
   }
   item.b=b;item.used=true
   if(leads.has(b.kind)){
    for(const k of channels(b)){
     if(item[k]!==b[k]||item[k+'Open']!==b[k+'Open']){
      item[k]=b[k];item[k+'Open']=b[k+'Open']
      relink=true
     }
    }
   }
   const p=camera.position
   item.distance=(p.x-b.x)**2+(p.y-item.y)**2+(p.z-b.z)**2
   const radius=visit?(item.full?30:26):(item.full?44:39)
   if(item.distance<radius**2){
    if(!visit||item.distance<10**2)close.push(item)
    else{
     const {w,d,h}=catalogue[b.kind]
     bounds.center.set(b.x,item.y+.5*h,b.z)
     bounds.radius=.5*Math.hypot(w,d,h)+(item.full?3:1)
     if(view.intersectsSphere(bounds))close.push(item)
    }
   }
   item.near=false
  }
  close.sort((a,b)=>a.distance-b.distance)
  const budget=world.soft?5:visit&&!world.ultra?6:12
  for(let i=0;i<Math.min(close.length,budget);i++)close[i].near=true
  for(const [id,item] of instances){
   if(!item.used){
    recycle(item)
    instances.delete(id)
    assembling.delete(id)
    dirty=true;relink=true
   }else if(!item.near&&item.full){
    recycle(item)
    dirty=true
   }
  }
  let motion=false
  for(const item of instances.values()){
   const {b,base,y}=item
   const started=assembling.get(b.id)
   const progress=started===undefined?1:Math.min(1,(current-started)/1.14)
   const active=progress<1
   if(started!==undefined){
    if(!active)assembling.delete(b.id)
    motion=true
   }
   const lift=active?(1-progress)**2*(1.1+.17*base.top):0
   item.matrix.setPosition(b.x,y+lift,b.z)
   if(active){
    const {w,d}=catalogue[b.kind]
    obj.position.set(b.x,y+.08+progress*base.top,b.z)
    obj.rotation.set(0,b.yaw||0,0)
    obj.scale.set(w,.038,d)
    obj.updateMatrix();scanner.push(obj.matrix)
   }
   if(item.near){
    if(!item.full){
     item.full=base.pool?.pop()??duplicate(base)
     layer.add(item.full.root)
     dirty=true
    }
    const rate=b.rate||0
    if(b.kind==='home')base.animate(t,rate,o.moon?night:1)
    else if(b.kind==='exchange')base.animate(t,rate,b)
    else if(rate&&base.animate&&base.last!==t){base.animate(t,rate);base.last=t}
    item.full.root.rotation.y=b.yaw||0
    item.full.root.position.set(b.x,y+lift,b.z)
    const sleeping=b.kind!=='home'?0:o.watch?o.watch.people.filter(p=>p.home===b.id&&p.inside&&p.status==='Sleeping').length+
     Number(o.camp&&o.life.asleep&&o.life.bed===b.id||false):o.life?.asleep&&(!o.camp||o.life.bed===b.id)?Math.min(o.crew,b.bunks?4:2):0
    item.full.finish?.(b)
    item.full.pose(t,b.kind==='exchange'?1:rate,b.progress,sleeping,b,o)
    if(b.kind==='annex'){
     cycleLock(b,item.full.locks,world.operator)
     const key=[o.crew,o.refuge,(o.water??0).toFixed(1)].join()
     if(key!==base.readout){
      for(const draw of base.root.children[0].devices.boards)draw(o)
      base.readout=key
     }
    }
   }
   const lamp=o?.moon&&night?Math.round(lampPower(o,b)*32)/32:0
   if(item.lamp!==lamp){item.lamp=lamp;lightChanged=true}
   const light=b.stalled?0xfa6961:b.frozen?0x659dff:b.warned?0xffb449:b.heatKW>0?0xffdd8e:b.rate>0?0x6bfad3:b.state==='full'?0x90cbff:0xff9041
   if(item.light!==light){item.light=light;lightChanged=true}
  }
  props(close,o)
  outlets(instances.values(),o?.t||0)
  masonry(instances.values(),o)
  scanner.finish()
  if(relink){
   for(const {b} of instances.values())if(leads.has(b.kind))for(const k of channels(b))if(!routed||k!=='dc')conduit(b,k,o)
   wires.finish()
  }
  // A flickering service lamp needs one color upload, not a new
  // skyline, terrain samples for every footing and a shadow pass.
  const rebuild=dirty||motion||relink
  if(!rebuild&&!lightChanged&&night===previousNight)return
  previousNight=night
  for(const item of instances.values()){
   if(rebuild)arrange(item)
   if(o?.moon)flood(item,rebuild,night)
   const {b,base,light}=item
   vector.set(0,base.top+.067,0).applyMatrix4(item.matrix)
   matrix.makeScale(.19,.12,.19).setPosition(vector)
   status.push(matrix,color.setHex(light))
  }
  status.finish();lamps.finish();pools.finish()
  if(!rebuild)return
  for(const base of library.values())base.batch?.finish()
  piers.finish()
  if(renderer?.shadowMap)renderer.shadowMap.needsUpdate=true
  dirty=false
 }
 function clear(){
  ghost(null)
  assembling.clear()
  update(null)
 }
 return {update,ghost,clear,anchor}
}
