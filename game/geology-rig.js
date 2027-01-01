import * as T from 'three'
import {seams,ore,stakeAt} from './geology.js'

// A shared pair of material batches for all eight sites. Rebuild only on
// grading, construction, an assay changing state, or a seam running dry.
export function geologyRig({scene,height}){
 const layer=new T.Group(),unit=new T.BoxGeometry(),matrix=new T.Object3D(),color=new T.Color()
 layer.name='Survey stakes'
 const metal=new T.InstancedMesh(unit,new T.MeshStandardMaterial({roughness:.68,metalness:.33}),512)
 const lamps=new T.InstancedMesh(unit,new T.MeshBasicMaterial({toneMapped:false}),384)
 metal.castShadow=metal.receiveShadow=true
 layer.add(metal,lamps)
 let previous=null,stamp='',dry=0
 function part(batch,c,x,y,z,w,h,d,yaw=0,pitch=0){
  matrix.position.set(x,y,z);matrix.scale.set(w,h,d);matrix.rotation.set(pitch,yaw,0,'YXZ');matrix.updateMatrix()
  batch.setMatrixAt(batch.count,matrix.matrix)
  batch.setColorAt(batch.count++,color.setHex(c))
 }
 function survey(o,p){
  const done=o.geology?.scans.includes(p.i),live=o.geology?.ping?.i===p.i
  const depleted=!!ore(o,p).why,accent=depleted?0x69707b:p.kind==='miner'?0x69ddff:0xffb44c
  const {x,z}=stakeAt(o,p),y=height(x,z),white=0xdad7cc,alloy=0x242c34
  const add=(c,u,v,w,a,b,d,t=0,r=0)=>part(metal,c,x+u,y+v,z+w,a,b,d,t,r)
  // Three extendible legs, dark compression collars, assay head and PV wing.
  for(let k=0;k<3;k++){
   const t=2*Math.PI*k/3,u=Math.sin(t),w=Math.cos(t)
   add(white,.25*u,.52,.25*w,.07,1.08,.07,t,-.39)
   add(alloy,.32*u,.36,.32*w,.092,.11,.092,t,-.39)
   add(alloy,.46*u,.04,.46*w,.18,.12,.18,t)
  }
  add(alloy,0,1,0,.36,.14,.36)
  add(white,0,1.22,0,.4,.32,.35)
  add(accent,0,1.3,0,.42,.07,.37)
  add(alloy,0,1.48,0,.09,.28,.09)
  add(white,.42,1.28,0,.5,.05,.41,0,.42)
  add(0x223854,.42,1.31,.013,.47,.026,.38,0,.42)
  add(alloy,0,1.84,0,.22,.06,.22)
  part(lamps,live?0xf7ffcb:accent,x,y+1.71,z,.18,.2,.18)
  if(depleted)return
  // Ranging flags sit at the edge of the working radius. An assayed seam
  // gets reflective ground ticks between them to guide machine placement.
  for(let i=0;i<32;i++){
   const t=i*Math.PI/16,u=p.x+Math.sin(t)*p.radius,w=p.z+Math.cos(t)*p.radius,v=height(u,w)
   if(i%4===0){
    part(metal,alloy,u,v+.24,w,.06,.69,.06)
    part(metal,white,u,v+.49,w,.08,.07,.08)
    part(lamps,accent,u,v+.65,w,.34,.14,.07,t)
   }else if(done||live){
    part(lamps,accent,u,v+.11,w,.82,.035,.087,t)
   }
  }
 }
 return function update(s){
  const o=s?.o
  if(!o?.crew||s.story&&s.story.chapter<4){layer.removeFromParent();previous=null;return}
  const g=o.geology,sites=seams(o)
  let exhausted=0
  for(const p of sites)if(g?.used[p.id]>=p.loads)exhausted|=1<<p.i
  const tag=[o.civil?.rev,o.layout?.rev,g?.scans.length,g?.ping?.i].join('/')
  if(previous===o&&stamp===tag&&dry===exhausted)return
  previous=o;stamp=tag;dry=exhausted
  if(!layer.parent)scene.add(layer)
  metal.count=lamps.count=0
  for(const p of sites)survey(o,p)
  for(const mesh of [metal,lamps]){
   mesh.instanceMatrix.needsUpdate=true
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
   mesh.computeBoundingSphere()
  }
 }
}
