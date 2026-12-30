// Keep the original survey everywhere except the faces that meet a cut.
// Intersect those faces with the two triangles of each one-metre square.
// This preserves the landscape atlas and gives the physics sampler and
// renderer exactly the same surface, even on a partially graded shoulder.
import * as T from 'three'

import {vertex as key,point} from './ground-cell.js'
const column=i=>Math.round(i*512/170)
const surveyTicks=Array.from({length:171},(_,i)=>{
 const d=column(i)/256-1
 return d*54+510*d**7
})
function bin(ticks,x){
 let l=0,r=ticks.length-1
 while(l+1<r){const m=(l+r)>>1;if(ticks[m]>x)r=m;else l=m}
 return l
}
// Triangular, not bilinear. A level cut across either half of a square
// stays flat, including under the six independent wheel contact points.
function weights(x,z){
 const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b,k=key(a,b)
 return u+v<=1?[k,key(a+1,b),key(a,b+1),1-u-v,u,v]:
  [key(a+1,b+1),key(a,b+1),key(a+1,b),u+v-1,1-u,1-v]
}
const clamp=x=>Math.min(1,Math.max(0,x))
const packed=v=>v&&v[2]>=1&&v[2]<=3?clamp(v[1]):0
function clip(points,A,B,C){
 const result=[]
 let q=points.at(-1)
 if(!q)return result
 let f=q[0]*A+q[1]*B+C
 for(const p of points){
  const g=p[0]*A+p[1]*B+C
  if((f>=0)!==(g>=0)){
   const t=f/(f-g)
   result.push([q[0]+t*(p[0]-q[0]),q[1]+t*(p[1]-q[1])])
  }
  if(g>=0)result.push(p)
  q=p;f=g
 }
 return result
}

export function terrainWorks(base,mesh,group,rocks=[]){
 const ticks=base.grid||surveyTicks,side=ticks.length,limit=base.grid?ticks.at(-1):165
 const original=mesh?.geometry,atlas=original?.attributes
 const index=original?.index,backup=index?.array.slice()
 if(original){
  original.setAttribute('civil',new T.BufferAttribute(new Uint8Array(atlas.position.count*4),4,true))
  original.setAttribute('chainage',new T.BufferAttribute(new Uint8Array(atlas.position.count*2),2))
 }
 let current,revision,cells,savedRocks,soil,positions,traits
 let lanes,lastRoad,roadCount=0,stamped=0
 const replaced=new Set(),nodes=[],lut=new Map(),faces=[],zones=new Map()
 const previous=new Map(),links=new Map(),dirty=new Set()
 function vertex(x,z,i,j){
  // Coincident intersections belong to one smooth vertex across cuts.
  const code=base.grid?Math.round(x*1e4)*25e6+Math.round(z*1e4):Math.round(x*1e5)*5e7+Math.round(z*1e5)
  const seen=lut.get(code)
  if(seen!==undefined)return seen
  const n=nodes.length
  lut.set(code,n)
  const u=(x-ticks[i])/(ticks[i+1]-ticks[i]),v=(z-ticks[j])/(ticks[j+1]-ticks[j])
  const ids=weights(x,z),survey=base(x,z)
  let coarse=0
  for(let r=0;r<3;r++){const p=point(ids[r]);coarse+=base(p.x,p.z)*ids[r+3]}
  const node={x,z,y:survey,survey,residual:coarse-survey,ids,
   s:base.grid?x*.134:T.MathUtils.lerp(column(i),column(i+1),u)/512,
   t:base.grid?-z*.134:1-T.MathUtils.lerp(column(j),column(j+1),v)/512}
  // Match the old, interpolated normals exactly on the undisturbed rim.
  if(atlas){
   const a=j*side+i,normal=atlas.normal.array
   const at=l=>u+v<=1?normal[3*a+l]*(1-u-v)+normal[3*a+3+l]*u+normal[3*(a+side)+l]*v:
    normal[3*(a+side+1)+l]*(u+v-1)+normal[3*(a+side)+l]*(1-u)+normal[3*a+3+l]*(1-v)
   node.nx=at(0);node.ny=at(1);node.nz=at(2)
  }
  for(let j=0;j<3;j++)if(ids[j+3]>1e-9){
   let list=links.get(ids[j])
   if(!list){list=[];links.set(ids[j],list)}
   list.push(n)
  }
  dirty.add(n)
  nodes.push(node)
  return n
 }
 function refine(i,j){
  const id=j*(side-1)+i
  if(replaced.has(id))return
  replaced.add(id)
  if(index)index.array.fill(0,id*6,id*6+6)
  const x0=ticks[i],x1=ticks[i+1],z0=ticks[j],z1=ticks[j+1]
  const dx=x1-x0,dz=z1-z0,diag=dz*x0+dx*z0+dx*dz
  for(let z=Math.floor(z0);z<z1;z++)for(let x=Math.floor(x0);x<x1;x++){
   const k=key(x,z)
   let bucket=zones.get(k)
   if(!bucket){bucket=[];zones.set(k,bucket)}
   for(let tri of [[[x,z],[x,z+1],[x+1,z]],[[x,z+1],[x+1,z+1],[x+1,z]]]){
    tri=clip(clip(clip(clip(tri,1,0,-x0),-1,0,x1),0,1,-z0),0,-1,z1)
    for(const sign of [-1,1]){
     const polygon=clip(tri,sign*dz,sign*dx,-sign*diag).map(([px,pz])=>vertex(px,pz,i,j))
     for(let r=2;r<polygon.length;r++){
      const A=polygon[0],B=polygon[r-1],C=polygon[r],a=nodes[A],b=nodes[B],c=nodes[C]
      const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,area=cx*bz-bx*cz
      if(area<=1e-12)continue
      faces.push(A,B,C)
      bucket.push({a,b,c,u:-cz/area,v:cx/area,w:bz/area,t:-bx/area})
     }
    }
   }
  }
 }
 function height(x,z){
  if(cells&&Math.abs(x)<limit+2&&Math.abs(z)<limit+2){
   const bucket=zones.get(key(Math.floor(x),Math.floor(z)))
   if(bucket)for(const f of bucket){
    const dx=x-f.a.x,dz=z-f.a.z
    const u=dx*f.u+dz*f.v,v=dx*f.w+dz*f.t
    if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)return f.a.y*(1-u-v)+f.b.y*u+f.c.y*v
   }
  }
  return base(x,z)
 }
 height.base=base
 if(base.grid)height.refined=replaced
 height.road=(x,z)=>{
  if(!cells||Math.abs(x)>=limit+2||Math.abs(z)>=limit+2)return 0
  const [a,b,c,u,v,w]=weights(x,z)
  return packed(cells[a])*u+packed(cells[b])*v+packed(cells[c])*w
 }
 function allocate(){
  if(!mesh)return
  if(!soil){
   soil=new T.Mesh(new T.BufferGeometry(),mesh.material)
   soil.userData.heroDetail=true
   height.patch=soil
   soil.name='Civil • graded regolith'
   soil.castShadow=soil.receiveShadow=true
   mesh.material.shadowSide=T.FrontSide
   soil.frustumCulled=false
   group.add(soil)
  }
  let geo=soil.geometry
  soil.visible=true
  // Amortize allocation as the grading machine moves onto new ground.
  if(!positions||positions.count<nodes.length||geo.index.count<faces.length){
   geo.dispose()
   soil.geometry=geo=new T.BufferGeometry()
   const cap=2**Math.ceil(Math.log2(Math.max(256,nodes.length)))
   positions=new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage)
   traits=new T.BufferAttribute(new Float32Array(cap*4),4).setUsage(T.DynamicDrawUsage)
   geo.setAttribute('position',positions)
   geo.setAttribute('civil',traits)
   geo.setAttribute('chainage',new T.BufferAttribute(new Float32Array(cap*2),2))
   stamped=0
   geo.setAttribute('normal',new T.BufferAttribute(new Float32Array(cap*3),3).setUsage(T.DynamicDrawUsage))
   for(let i=0;i<nodes.length;i++)dirty.add(i)
   geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(cap*2),2))
   geo.setIndex(new T.BufferAttribute(new Uint32Array(cap*6),1))
  }
  const uv=geo.attributes.uv
  for(let i=0;i<nodes.length;i++){
   const p=nodes[i]
   positions.setXYZ(i,p.x,p.y,p.z)
   uv.setXY(i,p.s,p.t)
  }
  geo.index.array.set(faces)
  geo.index.needsUpdate=uv.needsUpdate=index.needsUpdate=true
  geo.setDrawRange(0,faces.length)
 }
 // Per-vertex station and lateral offset for the grader's finishing pass.
 // Absolute distance prevents a switch from one centreline to another at a
 // road junction from drawing a third tyre mark across the junction.
 function tracks(){
  if(!soil||stamped===nodes.length)return
  const spans=[],lane=soil.geometry.attributes.chainage
  for(const route of lanes||[]){
   let run=0
   const line=route.track||[]
   for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)
    if(len<.001)continue
    spans.push({x:a.x,z:a.z,u:dx/len,v:dz/len,len,run})
    run+=len
   }
  }
  for(;stamped<nodes.length;stamped++){
   const p=nodes[stamped]
   let nearest=49,station=0,offset=7
   for(const s of spans){
    const x=p.x-s.x,z=p.z-s.z,t=x*s.u+z*s.v,d=Math.abs(z*s.u-x*s.v)
    const dist=d*d+Math.max(0,-t,t-s.len)**2
    if(dist>nearest)continue
    nearest=dist;offset=d;station=s.run+t
   }
   lane.setXY(stamped,offset,station)
  }
  lane.needsUpdate=true
 }
 function deform(){
  for(let i of dirty){
   const p=nodes[i],v=p.ids
   let dy=0,work=0,compaction=0,cut=0,road=0
   for(let j=0;j<3;j++){
    const value=cells[v[j]]
    if(!value)continue
    const k=v[j+3],depth=value[0],density=clamp(value[1])
    dy+=k*depth
    work+=k*clamp(Math.abs(depth)*22+density*3)
    compaction+=k*density
    if(depth<0)cut+=k*clamp(-depth*4)
    if(value[2]===1)road+=k*density
   }
   // A cut or spoil tip is a linear offset from the existing survey.
   // Each isolated metre-grid vertex integrates to exactly 1 m² of
   // influence. The roller levels the remaining sub-metre relief.
   p.y=p.survey+dy+p.residual*compaction
   if(!mesh)continue
   positions.setY(i,p.y)
   traits.setXYZW(i,work,compaction,cut,road)
  }
  dirty.clear()
  if(!mesh)return
  positions.needsUpdate=traits.needsUpdate=true
  const geo=soil.geometry
  geo.boundingSphere=geo.boundingBox=null
  // Area-weighted normals over the occupied portion of the buffers. A
  // generic full-buffer pass also walks the unused growth reservation.
  const normals=geo.attributes.normal,p=positions.array,n=normals.array
  n.fill(0,0,nodes.length*3)
  for(let i=0;i<faces.length;i+=3){
   const a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2]
   const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2]
   const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2]
   const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
   n[a]+=x;n[a+1]+=y;n[a+2]+=z
   n[b]+=x;n[b+1]+=y;n[b+2]+=z
   n[c]+=x;n[c+1]+=y;n[c+2]+=z
  }
  for(let i=0;i<nodes.length;i++){
   const w=traits.getX(i),v=nodes[i],j=3*i
   const length=Math.sqrt(n[j]**2+n[j+1]**2+n[j+2]**2)
   const k=length?w/length:0
   normals.setXYZ(i,v.nx*(1-w)+n[j]*k,v.ny*(1-w)+n[j+1]*k,v.nz*(1-w)+n[j+2]*k)
  }
  normals.needsUpdate=true
 }
 function settle(minX=-Infinity,maxX=Infinity,minZ=-Infinity,maxZ=Infinity){
  // The instances in Light mode are a prefix of the Full set. Always move
  // both sets, even when the player is outside the patch's culling radius.
  savedRocks??=rocks.map(([obj])=>obj.instanceMatrix.array.slice())
  for(let i=0;i<rocks.length;i++){
   const obj=rocks[i][0],data=obj.instanceMatrix.array,ref=savedRocks[i]
   let changed=false
   for(let j=0;j<ref.length;j+=16){
    const x=ref[j+12],z=ref[j+14]
    if(x<minX||x>maxX||z<minZ||z>maxZ)continue
    let y=ref[j+13]
    if(cells&&zones.has(key(Math.floor(x),Math.floor(z)))){
     const delta=height(x,z)-base(x,z)
     const rake=clamp(Math.abs(delta)*8+height.road(x,z)*2)
     // Cover loose boulders below the running surface. Small material
     // retains its joint with the fresh bed as a cut is deepened.
     y+=delta-rake*1.15*Math.hypot(ref[j+8],ref[j+9],ref[j+10])
    }
    if(data[j+13]!==Math.fround(y)){data[j+13]=y;changed=true}
   }
   if(changed){
    obj.instanceMatrix.needsUpdate=true
    const count=obj.count
    obj.count=obj.instanceMatrix.count;obj.computeBoundingSphere();obj.count=count
   }
  }
 }
 function clear(){
  if(index){index.array.set(backup);index.needsUpdate=true}
  if(soil){soil.visible=false;soil.geometry.index.array.fill(0);soil.geometry.setDrawRange(0,0)}
  stamped=0
  previous.clear();links.clear();dirty.clear()
  nodes.length=faces.length=0;zones.clear();lut.clear();replaced.clear()
 }
 height.bindCivil=c=>{
  const next=c?.cells,road=c?.roads?.at(-1),count=c?.roads?.length||0
  // The last step of a road order can be a deadhead run with no terrain edit.
  const opened=lanes!==c?.roads||roadCount!==count||lastRoad!==road
  if(opened){stamped=0;lanes=c?.roads;lastRoad=road;roadCount=count}
  if(c===current&&revision===c?.rev&&cells===next){
   if(opened)tracks()
   return opened&&!!replaced.size
  }
  const had=!!replaced.size,reset=current!==c||next!==cells
  current=c;revision=c?.rev;cells=next
  const before=replaced.size
  const ids=next?Object.keys(next):[]
  if(had&&(reset||!ids.length))clear()
  // A slow frame may span several simulation steps. Diff against the last
  // presented cells, never rely on a single tick's dirty list.
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  function mark(id,added){
   const {x,z}=point(id)
   if(Math.abs(x)>limit||Math.abs(z)>limit)return
   minX=Math.min(minX,x-1);maxX=Math.max(maxX,x+1)
   minZ=Math.min(minZ,z-1);maxZ=Math.max(maxZ,z+1)
   if(added){
    const right=bin(ticks,x+1),bottom=bin(ticks,z+1)
    for(let j=bin(ticks,z-1);j<=bottom;j++)for(let i=bin(ticks,x-1);i<=right;i++)refine(i,j)
   }
   const list=links.get(id)
   if(list)for(const i of list)dirty.add(i)
  }
  for(const id of ids){
   const old=previous.get(id),val=next[id]
   if(old&&old[0]===val[0]&&old[1]===val[1]&&old[2]===val[2])continue
   previous.set(id,[val[0],val[1],val[2]])
   mark(+id,!old)
  }
  if(previous.size>ids.length)for(const id of previous.keys())if(!next[id]){
   previous.delete(id);mark(+id,false)
  }
  if(!dirty.size&&(!had||replaced.size)){
   if(opened)tracks()
   return opened&&!!replaced.size
  }
  if(replaced.size){
   if(reset||before!==replaced.size)allocate()
   deform()
   tracks()
  }
  if(had&&(reset||!ids.length))settle()
  else if(replaced.size)settle(minX,maxX,minZ,maxZ)
  return had||!!replaced.size
 }
 return height
}
