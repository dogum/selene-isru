// Route geometry and freight are in metres. Decks are baked when the graph
// changes. Cargo positions are sampled from the sim, including on bends and
// stopped lines. No frame timer, duplicate particle queue or per-item meshes.
import * as T from 'three'
import {heldFreight,nodes,ports,links,pathOf,slots,lanespeed} from './flow.js'

const paint={power:0xffb747,pipe:0x76cdff,belt:0x7afbd0}
const mineral={ice:0xd3f6ff,soil:0xa18777,metal:0xe3d6bb,frames:0xfdb048,kits:0xff9729,blanks:0xc5c4ce,drives:0xe27429,oxygen:0x9ce9ff,water:0x29beef,propellant:0xc7a2ff,slag:0x8e817c,hydrogen:0xb8a1f5,panels:0x39538e,electronics:0x50c0a9,glass:0x91b7c7,iron:0xb7b9c3,wire:0xe28142,section:0xc5cbd5,engine:0xf6e6d7,seals:0xdca66d,plates:0xb8d1e5,chassis:0xffad38,ceramic:0xe6dfd6,concentrate:0x4c4b56,stage:0xcacfd4,rocket:0xfcf8ee}
const iron=0x535960,rubber=0x262932,trim=0xc7c9c9,safety=0xe68c20
import {level,postsOf} from './elevation.js'
import {tileIndex,ticks,LIMIT} from './relief.js'
const box=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,8,1,false).rotateX(Math.PI/2)
const rock=new T.DodecahedronGeometry(.5,0)
const tmp=new T.Object3D(),color=new T.Color()

// Grow geometrically and keep stable buffers through idle frames.
function pool(parent,name,geom,mat,shadow=false){
 let mesh,n=0,casters=null,shown=0
 function grow(){
  const old=mesh
  mesh=new T.InstancedMesh(geom,mat,old?old.instanceMatrix.count*2:64)
  mesh.name=name
  mesh.frustumCulled=false
  mesh.castShadow=shadow;mesh.receiveShadow=true
  // The directional light covers a local tile. Submit only the near
  // prefix in its depth pass. Restore the full view for the colour pass.
  if(shadow){
   mesh.onBeforeShadow=()=>{shown=mesh.count;if(casters!=null)mesh.count=casters}
   mesh.onAfterShadow=()=>{mesh.count=shown}
  }
  parent.add(mesh)
  if(!old)return
  mesh.instanceMatrix.array.set(old.instanceMatrix.array)
  mesh.setColorAt(0,color)
  mesh.instanceColor.array.set(old.instanceColor.array)
  old.removeFromParent();old.dispose()
 }
 function put(c,x,y,z,w,h,d,yaw=0,pitch=0){
  if(!mesh||mesh.instanceMatrix.count<=n)grow()
  tmp.position.set(x,y,z)
  tmp.rotation.set(pitch,yaw,0,'YXZ')
  tmp.scale.set(w,h,d)
  tmp.updateMatrix()
  mesh.setMatrixAt(n,tmp.matrix)
  mesh.setColorAt(n++,color.setHex(c))
 }
 put.end=()=>{
  if(!mesh)return
  mesh.count=n
  mesh.visible=n>0
  if(n){
   mesh.instanceMatrix.clearUpdateRanges();mesh.instanceColor.clearUpdateRanges()
   mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true
  }
  n=0
 }
 // Keep the full survey on the CPU. Pack the visible spans into the
 // existing draw, retaining a margin around the camera for cast shadows.
 // This costs no extra draws or draping work as the camera moves.
 let baked=null
 put.freeze=visit=>{
  casters=null
  if(!mesh||!visit){baked=null;return}
  const size=mesh.count
  const matrix=mesh.instanceMatrix.array.slice(0,size*16)
  const colors=mesh.instanceColor.array.slice(0,size*3)
  const spans=[]
  let group
  for(let i=0;i<size;i++){
   const a=i*16,x=matrix[a+12],y=matrix[a+13],z=matrix[a+14]
   if(!group||(x-group.center.x)**2+(y-group.center.y)**2+(z-group.center.z)**2>7**2){
    group=new T.Sphere(new T.Vector3(x,y,z),0);group.start=i;spans.push(group)
   }
   const half=.5*Math.hypot(matrix[a+8],matrix[a+9],matrix[a+10])
   group.radius=Math.max(group.radius,Math.hypot(x-group.center.x,y-group.center.y,z-group.center.z)+half+4)
   group.end=i+1
   // A trunk can be kilometres long and point straight into the lens.
   // At distance retain the deck, trench and upright piers but omit
   // centimetre-wide clips, runners and the painted tracer.
   const width=Math.hypot(matrix[a],matrix[a+1],matrix[a+2])
   const clip=width<.25&&width>.21&&half<.1&&Math.abs(matrix[a+5])<.12
   if(shadow&&width>=.13&&!clip)(group.core??=[]).push(i)
  }
  baked={matrix,colors,spans}
 }
 put.show=(frustum,eye,maxRange)=>{
  if(!baked)return
  const {matrix,colors,spans}=baked
  let used=0
  const distant=[]
  // Preserve high, top-down views by testing horizontal distance only.
  // The shadow focus is at most 38 m ahead of the lens, the light tile
  // less than 55 m in radius. Allow additional room for low-angle casts.
  for(const g of spans){
   if(shadow&&(g.center.x-eye.x)**2+(g.center.z-eye.z)**2>(128+g.radius)**2)distant.push(g)
   else pack(g)
  }
  casters=used
  for(const g of distant)pack(g)
  function pack(g){
   const d=eye.distanceTo(g.center)-g.radius
   // Only solid decks cast shadows. The four metre pad includes
   // camera drift between visibility updates and the width of a line.
   if(d>maxRange||d>(shadow?36:5)&&!frustum.intersectsSphere(g))return
   if(shadow&&d>92){
    for(const i of g.core||[]){
     mesh.instanceMatrix.array.set(matrix.subarray(i*16,i*16+16),used*16)
     mesh.instanceColor.array.set(colors.subarray(i*3,i*3+3),used*3)
     used++
    }
    return
   }
   mesh.instanceMatrix.array.set(matrix.subarray(g.start*16,g.end*16),used*16)
   mesh.instanceColor.array.set(colors.subarray(g.start*3,g.end*3),used*3)
   used+=g.end-g.start
  }
  mesh.count=used;mesh.visible=used>0
  if(!used)return
  for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
   a.clearUpdateRanges();a.addUpdateRange(0,used*a.itemSize)
   a.needsUpdate=true
  }
 }
 return put
}
const tap=(list,mode,dir,item)=>list?.find(p=>p.mode===mode&&(p.side===dir||p.side==='both'||mode==='power')&&(mode==='power'||p.items.includes(item)))||list?.find(p=>p.mode===mode)
const ground=([x,z,rise])=>({x,z,rise})

// A long chord can tunnel through dozens of ridges even with metre
// sampling. Split exactly where its projection cuts a triangle edge.
// The real survey has 5 m faces, graded cells have 1 m faces, and both
// have diagonals at x+z = n * spacing. Keep negative sleeves intentional.
function drape(path,mode,height){
 const out=[path[0]],r=p=>p.rise??level[mode]
 const span=ticks[1]-ticks[0],width=ticks.length-1
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],u=b.x-a.x,v=b.z-a.z
  const len=Math.hypot(u,v)
  if(len<.001){out.push(b);continue}
  const stops=[0,1]
  function cut(x,d,step){
   if(!d)return
   for(let n=Math.floor(Math.min(x,x+d)/step)+1;n*step<Math.max(x,x+d);n++){
    const t=(n*step-x)/d
    if(step===1){
     const row=Math.floor((a.z+t*v+LIMIT)/span),col=Math.floor((a.x+t*u+LIMIT)/span)
     if(!height.refined.has(row*width+col))continue
    }
    stops.push(t)
   }
  }
  for(const step of height.refined?.size?[span,1]:[span]){
   cut(a.x,u,step);cut(a.z,v,step);cut(a.x+a.z,u+v,step)
  }
  stops.sort((a,b)=>a-b)
  for(const t of stops){
   const x=a.x+t*u,z=a.z+t*v
   if(Math.hypot(x-out.at(-1).x,z-out.at(-1).z)<1e-6)continue
   out.push({x,z,rise:r(a)+(r(b)-r(a))*t})
  }
 }
 if(mode==='power'){
  // Give the flat twin cable enough clearance on a cross slope. At
  // bends take the higher shoulder of both adjoining spans.
  for(let i=1;i<out.length;i++){
   const a=out[i-1],b=out[i],u=b.x-a.x,v=b.z-a.z,len=Math.hypot(u,v)
   if(len<.001||r(a)<0||r(b)<0)continue
   let pad=0
   for(const t of [0,.5,1]){
    const x=a.x+u*t,z=a.z+v*t,h=height(x,z)+level.power
    for(const d of [-.10/len,.10/len])pad=Math.max(pad,height(x+v*d,z-u*d)+.044-h)
   }
   if(pad>0){
    for(const j of [i-1,i])if(r(out[j])<level.power+pad)out[j]={...out[j],rise:level.power+pad}
   }
  }
 }
 return out
}

// Resample on the terrain once. Ramp length drives the same interpolation as
// the simulation. A zero-length butt joint still owns valid physical ports.
export function profile(path,mode,height){
 if(height.moon)path=drape(path,mode,height)
 const sections=[]
 let length=0
 let a=path[0],y=height(a.x,a.z)+(a.rise??level[mode])
 for(const b of path.slice(1)){
  const n=Math.min(640,Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/(mode==='power'?1.25:2.4))))
  const dx=(b.x-a.x)/n,dz=(b.z-a.z)/n,step=Math.hypot(dx,dz)
  const first=a.rise??level[mode],last=b.rise??level[mode],travel=Math.hypot(step,(last-first)/n)
  let x=a.x,z=a.z
  for(let i=1;i<=n;i++){
   const end=height(x+dx,z+dz)+first+(last-first)*i/n
   const dy=end-y
   if(step>.001){
    sections.push({x,y,z,dx,dy,dz,step,travel,at:length,yaw:Math.atan2(dx,dz),pitch:-Math.atan2(dy,step),span:Math.hypot(step,dy)})
    length+=travel
   }
   x+=dx;z+=dz;y=end
  }
  a=b
 }
 return {sections,length}
}
export function sample({sections,length},u,out={}){
 if(!length)return null
 const target=length*Math.min(1,Math.max(0,u))
 let lo=0,hi=sections.length
 while(hi-lo>1){
  const mid=(lo+hi)>>1
  if(sections[mid].at>target)hi=mid
  else lo=mid
 }
 const a=sections[lo],t=(target-a.at)/a.travel
 out.x=a.x+t*a.dx;out.y=a.y+t*a.dy;out.z=a.z+t*a.dz
 out.yaw=a.yaw;out.pitch=a.pitch
 return out
}

export function routeRig(world){
 const {height,camera,scene}=world
 const root=new T.Group();root.name='Surface routes';scene.add(root)
 const steel=new T.MeshStandardMaterial({metalness:.32,roughness:.72})
 const enamel=new T.MeshBasicMaterial({toneMapped:false})
 const mineralMat=new T.MeshStandardMaterial({metalness:.09,roughness:.84,flatShading:true})
 const solid=pool(root,'Decks and ports',box,steel,true),round=pool(root,'Lines and couplings',tube,steel)
 const marks=pool(root,'Flow direction',box,enamel),signal=pool(root,'Route indicators',box,enamel)
 const cargo=pool(root,'Freight',box,steel),ore=pool(root,'Ore',rock,mineralMat)
 const reels=pool(root,'Cylindrical freight',tube,steel)
 const guide=pool(root,'Route preview',box,new T.MeshBasicMaterial({toneMapped:false,transparent:true,opacity:.82,depthTest:false,depthWrite:false}))
 let cached=null,pose=null
 const spot={}
 const look=new T.Frustum(),view=new T.Matrix4(),eye=new T.Vector3(),rotation=new T.Quaternion()
 const projection=new T.Matrix4()
 const moving=new T.Sphere(new T.Vector3(),5)
 function inFrame(p){
  if(!cached.lens)return true
  moving.center.set(p.x,p.y,p.z)
  return look.intersectsSphere(moving)
 }
 function visibility(){
  if(!cached.o.moon||!camera.isPerspectiveCamera)return
  if(cached.lens&&eye.distanceToSquared(camera.position)<3**2&&Math.abs(rotation.dot(camera.quaternion))>.99975&&projection.equals(camera.projectionMatrix))return
  camera.updateMatrixWorld()
  cached.lens=true
  rotation.copy(camera.quaternion);eye.copy(camera.position);projection.copy(camera.projectionMatrix)
  // Overscan protects the visible edges while panning between updates.
  view.copy(projection);view.elements[0]*=.84;view.elements[5]*=.8
  look.setFromProjectionMatrix(view.multiply(camera.matrixWorldInverse))
  solid.show(look,eye,Infinity);round.show(look,eye,Infinity)
  marks.show(look,eye,110)
 }
 function arrows(draw,c,x,y,z,yaw,r=1){
  const sx=Math.cos(yaw),sz=-Math.sin(yaw)
  for(const i of [-1,1])draw(c,x+sx*i*r*.092,y,z+sz*i*r*.092,r*.065,r*.035,r*.29,yaw-i*.76)
 }
 // Piers and sockets hold the rail at grade even in the low-detail
 // view. A flared shoe and transverse cap distinguish the trestles.
 function mounts(o,l){
  for(const [x,z,rise] of postsOf(o,l)){
   const high=rise>1.17,y=height(x,z),h=rise-(l.mode==='belt'?.19:.09)
   solid(iron,x,y+h/2-.04,z,.22,h+.08,.22)
   solid(rubber,x,y+.052,z,high?.62:.39,.104,high?.62:.39)
   if(high)solid(safety,x,y+h-.075,z,.47,.15,.47)
  }
 }
 function deck(shape,l,light){
  const mode=l.mode,tier=l.tier||1
  for(const a of shape.sections){
   const {x,y,z,dx,dy,dz,span,yaw,pitch,step}=a
   const xx=x+.5*dx,yy=y+.5*dy,zz=z+.5*dz
   const nx=dz/step,nz=-dx/step
   const rise=y-height(x,z),raised=rise>1.17
   const end=y+dy-height(x+dx,z+dz)
   if(rise<0||end<0){
    // A dark sill, steel cheeks and a luminous lip mark both portals.
    // Utility crossings get a flush cover following the local terrain.
    if(mode==='belt'&&((rise<0)!==(end<0))){
     const t=rise/(rise-end),u=x+dx*t,v=z+dz*t,h=height(u,v)
     solid(rubber,u,h+.025,v,1.21,.072,.79,yaw)
     for(const d of [-.57,.57]){
      solid(iron,u+nx*d,h+.096,v+nz*d,.14,.21,.97,yaw)
      marks(safety,u+nx*d,h+.21,v+nz*d,.115,.035,.57,yaw)
     }
     marks(paint.belt,u+dx/step*(rise<0?-.29:.29),h+.073,v+dz/step*(rise<0?-.29:.29),1.04,.026,.065,yaw)
    }
    if(rise<=0&&end<=0){
     if(mode!=='belt'){
      const ground=dy+rise-end,grade=-Math.atan2(ground,step)
      solid(0x53595d,xx,yy-(rise+end)*.5+.017,zz,mode==='pipe'?.52:.32,.058,Math.hypot(step,ground)+.015,yaw,grade)
      marks(paint[mode],x,y-rise+.057,z,.22,.018,.041,yaw,grade)
     }
     continue
    }
   }
   // A continuous pair of stringers spans the obstruction, with short
   // landing piers at grade. No posts through the road or moving freight.
   if(raised){
    if(mode==='belt'){
     for(const d of [-.38,.38])solid(iron,xx+nx*d,yy-.23,zz+nz*d,.11,.15,span+.045,yaw,pitch)
     marks(safety,x,y+.082,z,.97,.047,.08,yaw,pitch)
    }else{
     solid(iron,xx,yy-.17,zz,.16,.1,span+.03,yaw,pitch)
    }
   }
   if(mode==='belt'){
    solid(rubber,xx,yy-.106,zz,.87,.21,span+.035,yaw,pitch)
    for(const d of [-.441,.441]){
     solid(tier===3?0x48a2d4:tier===2?safety:trim,xx+nx*d,yy-.04,zz+nz*d,.062,.21,span+.03,yaw,pitch)
     if(!light)solid(iron,xx+nx*d,yy+.073,zz+nz*d,.083,.041,span+.02,yaw,pitch)
    }
    if(!light){
     const n=Math.min(12,Math.ceil(span/.38))
     for(let i=0;i<n;i++){
      const t=(i+.5)/n
      solid(0x4a5059,x+dx*t,y+dy*t+.009,z+dz*t,.8,.02,.036,yaw,pitch)
     }
     solid(safety,x,y-.17,z,.94,.108,.21,yaw)

    }
    arrows(marks,0xc5e7e9,xx,yy+.045,zz,yaw,.86)
   }else if(mode==='power'){
    // Flat twin flex with a gold tracer and saddle clips. Different
    // section, hardware and cadence from a silver jacketed process pipe.
    const clip=!light||a.at===0||(height.moon?Math.floor(a.at/4)!==Math.floor((a.at+step)/4):step<1.23)
    if(light){
     solid(0x21232a,xx,yy,zz,.197,.084,span+.06,yaw,pitch)
    }else{
     for(const d of [-.051,.051])round(d>0?0x14161a:0x302f31,xx+d*nx,yy,zz+d*nz,.046,.046,span+.075,yaw,pitch)
    }
    solid(0xf1be39,xx+.051*nx,yy+.042,zz+.051*nz,.025,.009,span+.02,yaw,pitch)
    if(clip&&rise>.012){
     solid(0x25282c,x,y,z,.249,.115,.193,yaw,pitch)
     solid(0xc2b69b,x,y+.054,z,.237,.035,.063,yaw,pitch)
    }
   }else{
    const r=.128+.018*tier
    round(0xd2d6d4,xx,yy,zz,r,r,span+.055,yaw,pitch)
    round(0x145075,x,y,z,r*1.27,r*1.27,.24,yaw,pitch)
    if(!raised&&rise>.15)solid(iron,x,y-rise*.5,z,.29,rise,.19,yaw)
    arrows(marks,0x19648e,xx,yy+r+.02,zz,yaw,.59)
    if(!light)for(const d of [-.088,.088])round(0x65c8f0,x+d*dx/step,y+d*dy/step,z+d*dz/step,r*1.3,r*1.3,.036,yaw,pitch)
   }
  }
 }
 function terminal(b,p,draw,scale=1){
  const y=height(p.x,p.z)+(p.rise??level[p.mode])
  const yaw=Math.atan2(p.x-b.x,p.z-b.z)+(p.side==='in'?Math.PI:0)
  const c=paint[p.mode]
  if(draw===marks){
   solid(rubber,p.x,y-.045,p.z,.58,.23,.55,yaw)
   solid(iron,p.x,y+.034,p.z,.65,.12,.61,yaw)
  }
  const h=y+.119
  if(p.mode==='power'){
   draw(c,p.x,h,p.z,.39*scale,.04,.08*scale,yaw)
   draw(c,p.x,h,p.z,.08*scale,.04,.39*scale,yaw)
  }else{
   arrows(draw,c,p.x,h,p.z,yaw,scale)
   if(p.side==='both')arrows(draw,c,p.x,h,p.z,yaw+Math.PI,scale)
  }
 }
 function bake(o,list){
  const machines=nodes(o).map(b=>({b,taps:ports(b)}))
  const taps=new Map(machines.map(({b,taps})=>[b.id,taps]))
  for(const {b,taps} of machines)for(const p of taps)terminal(b,p,marks)
  const tracks=new Map(),built=new Set()
  const routes=height.routes
  routes?.clear()
  const light=world.soft||list.reduce((acc,l)=>acc+l.length,0)>900
  for(const l of list){
   const a=tap(taps.get(l.from),l.mode,'out',l.item),b=tap(taps.get(l.to),l.mode,'in',l.item)
   if(!a||!b)continue
   const path=(l.deck||pathOf(o,l)).map(ground)
   if(path.length<2)continue
   path[0].rise=a.rise;path.at(-1).rise=b.rise
   const shape=profile(path,l.mode,height)
   if(routes)for(const t of shape.sections)routes.add(tileIndex(t.x+t.dx*.5,t.z+t.dz*.5))
   tracks.set(l.id,shape)
   // Identical feeds can carry several materials. Bake a single
   // physical deck, leaving the parcels on their own simulation clocks.
   const key=l.mode+JSON.stringify(path)
   if(!built.has(key)){built.add(key);mounts(o,l);deck(shape,l,light)}
  }
  cached={o,rev:o.flow.rev,build:o.layout?.rev,grade:o.civil?.rev,tracks,machines,count:list.length}
  solid.end();round.end();marks.end()
  for(const pool of [solid,round,marks])pool.freeze(o.moon)
  if(world.renderer?.shadowMap)world.renderer.shadowMap.needsUpdate=true
 }
 function freight(l,p){
  const {x,y,z,yaw,pitch}=p
  const c=mineral[l.item]||trim
  if(l.mode==='pipe'){signal(c,x,y+.198,z,.105,.059,.48,yaw,pitch);return}
  const near=(camera.position.x-x)**2+(camera.position.y-y)**2+(camera.position.z-z)**2<42**2
  if(l.item==='soil'||l.item==='ice'||l.item==='slag'||l.item==='concentrate'){
   if(!near&&cached.lens){cargo(c,x,y+.167,z,.46,.31,.48,yaw,pitch);return}
   ore(c,x,y+.196,z,.52,.392,.59,yaw,pitch)
   if(near)for(const d of [-.164,.164])ore(c,x+d*Math.cos(yaw),y+.131,z-d*Math.sin(yaw),.291,.251,.41,yaw+.73,pitch)
  }else if(near&&['wire','seals','drives','section','engine','stage','rocket'].includes(l.item)){
   const spool=l.item==='wire'||l.item==='seals',motor=l.item==='engine'||l.item==='drives'
   // Carry on a low cradle. Offset the retaining collars along the actual
   // slope so both bands stay concentric through grade changes.
   cargo(iron,x,y+.046,z,.47,.067,.67,yaw,pitch)
   const dy=-Math.sin(pitch),dx=Math.sin(yaw)*Math.cos(pitch),dz=Math.cos(yaw)*Math.cos(pitch)
   const rad=spool?.174:motor?.129:.18
   reels(c,x,y+.26,z,rad,rad,spool?.39:.54,yaw,pitch)
   for(const u of [-1,1]){
    const d=(spool?.20:.23)*u,r=spool?.207:motor&&u===1?.192:rad+.013
    reels(motor?rubber:iron,x+dx*d,y+.26+dy*d,z+dz*d,r,r,motor?.107:.031,yaw,pitch)
   }
   if(!spool)reels(safety,x,y+.26,z,rad+.008,rad+.008,.05,yaw,pitch)
  }else if(near&&['plates','panels','glass','ceramic','electronics'].includes(l.item)){
   for(let i=0;i<3;i++)cargo(c,x,y+.057+.063*i,z,.5,.054,.64,yaw,pitch)
   for(const u of [-1,1])cargo(iron,x+.157*u*Math.cos(yaw),y+.132,z-.157*u*Math.sin(yaw),.023,.22,.65,yaw,pitch)
  }else if((l.item==='frames'||l.item==='chassis')&&near){
   for(const i of [-1,1]){
    cargo(c,x+i*.24*Math.cos(yaw),y+.075,z-i*.24*Math.sin(yaw),.085,.11,.64,yaw,pitch)
    cargo(c,x+i*.28*Math.sin(yaw),y+.075,z+i*.28*Math.cos(yaw),.46,.11,.08,yaw,pitch)
   }
  }else{
   cargo(c,x,y+.138,z,.48,.242,.57,yaw,pitch)
   if(near)cargo(iron,x,y+.14,z,.5,.25,.079,yaw,pitch)
  }
 }
 function preview(aim){
  if(pose&&pose.kind!=='well'&&(cached.o.moon||!pose.kind.startsWith('field')&&pose.field==null))for(const p of ports(pose))terminal(pose,p,guide,1.57)
  if(!aim)return
  const c=aim.bad?0xff7960:paint[aim.mode]
  for(const {b,taps} of cached.machines){
   const strong=b.id===aim.source||b.id===aim.hover||b.id===aim.suggested
   for(const p of taps)if(p.mode===aim.mode)terminal(b,p,guide,strong?2.5:1.4)
  }
  if(!aim.start||!aim.end)return
  const path=profile(aim.path,aim.mode,height)
  for(const {x,y,z,dx,dy,dz,span,yaw,pitch} of path.sections){
   const u=x+.5*dx,v=z+.5*dz,h=height(u,v),buried=y+.5*dy<h
   const top=Math.max(y+.5*dy,h)
   guide(buried?0xffbd52:c,u,top+.15,v,aim.mode==='belt'?.43:.147,.093,(buried?.52:.83)*span,yaw,buried?0:pitch)
   arrows(guide,0xffffff,u,top+.23,v,yaw+(aim.reverse?Math.PI:0),1.28)
  }
 }
 // A map jump can reuse all draped spans, including the ones culled
 // from this frame. Never reuse spans after edits or grading.
 function tracks(o){
  if(cached&&cached.o===o&&cached.rev===o.flow.rev&&cached.build===o.layout?.rev&&
    cached.grade===o.civil?.rev&&cached.count===links(o).length)return cached.tracks
 }
 function update(o){
  if(!o?.flow){if(cached)clear();return}
  const list=links(o)
  if(!tracks(o))bake(o,list)
  visibility()
  let n=0
  for(const l of list){
   const track=cached.tracks.get(l.id)
   if(!track?.length)continue
   const bad=!heldFreight(l)&&!l.breaker&&(o.moon?l.paused&&!l.shelter:l.paused||['Disconnected','No power','Full','Switched off'].includes(l.why))
   const p=sample(track,o.moon&&bad&&l.length>100?1:.5,spot)
   const c=bad?0xff7355:l.why==='Full'?0x90cbff:l.rate||!o.moon&&l.packets?.length?0x77ffe1:0xa5aeb5
   if(inFrame(p)){
    signal(c,p.x,p.y+.17,p.z,bad?.39:.23,.065,.12,p.yaw)
    if(l.paused)signal(c,p.x,p.y+.17,p.z,.095,.08,.39,p.yaw)
   }
   let limit=1
   const advance=l.paused?0:(l.rate||0)*(o.flow.tick||0)*lanespeed(l)/l.length
   for(const packet of l.packets||[]){
    const u=Math.min(limit,packet.u+advance)
    limit=Math.max(0,u-1/slots(l))
    const pos=sample(track,u,spot)
    if(inFrame(pos))freight(l,pos)
    n++
   }
  }
  preview(world.routeAim)
  cargo.end();reels.end();ore.end();signal.end();guide.end()
  return n
 }
 function clear(){
  cached=pose=null
  for(const pool of [solid,round,marks,signal,cargo,reels,ore,guide]){
   pool.end();pool.freeze(false)
  }
 }
 // Reuse the same draped path and exact packet spacing as the freight mesh.
 function locate(line,parcel){
  const path=cached?.tracks.get(line.id)
  if(!path||!parcel)return null
  const advance=line.paused?0:(line.rate||0)*(cached.o.flow.tick||0)*lanespeed(line)/line.length
  let at=1
  for(const p of line.packets){
   const u=Math.min(at,p.u+advance)
   if(p===parcel)return sample(path,u)
   at=Math.max(0,u-1/slots(line))
  }
 }
 return {update,clear,locate,tracks,ghost:p=>{pose=p}}
}
