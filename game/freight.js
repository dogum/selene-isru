import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {transit} from './occupation.js'

// Six-wheel shuttle. The drive pods steer at both ends so the loaded vehicle
// backs out of the well berth without ever needing a turning circle.
const q=Math.PI/2,{sin,cos,hypot,atan2,abs}=Math
const clamp=(a,l,h)=>Math.max(l,Math.min(h,a))
function makeCrawler(scene,height,n){
 const root=new T.Group(),chassis=new T.Group(),batch=new Map(),rollers=[]
 const body=new T.Group(),load=new T.Group(),lids=new T.Group()
 root.add(chassis);chassis.add(body,load,lids)
 const mat=(metalness=.27,roughness=.52)=>new T.MeshStandardMaterial({vertexColors:true,metalness,roughness})
 const anod=0x30363b,black=0x131720,alloy=0xabaca4,steel=0x717881,gold=n===2?0x13a5b5:0xf39318,white=0xe5e4d9,blue=0x226582
 const shell=mat(),metal=mat(.69,.38),lit=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const front=new T.MeshBasicMaterial({color:0xfff4d9,toneMapped:false}),back=front.clone(),nav=front.clone()
 let target=body
 function part(g,m,x,y,z,r=0,p=0){
  if(g.index)g=g.toNonIndexed()
  g.rotateX(r);g.rotateZ(p);g.translate(x,y,z)
  const material=typeof m==='number'?m===alloy||m===steel?metal:shell:m
  const c=new T.Color(typeof m==='number'?m:0xffffff),n=g.attributes.normal
  const colors=new Float32Array(n.count*3)
  for(let i=0;i<n.count;i++){
   const k=1+.24*Math.min(n.getY(i),0)
   colors[3*i]=c.r*k;colors[3*i+1]=c.g*k;colors[3*i+2]=c.b*k
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  const list=batch.get(material)||[];list.push(g);batch.set(material,list)
 }
 const box=(m,x,y,z,a,b,c,r=0,p=0,bv=0)=>part(bv?new RoundedBoxGeometry(a,b,c,1,bv):new T.BoxGeometry(a,b,c),m,x,y,z,r,p)
 const tube=(m,x,y,z,a,b,r=0,p=0,n=16)=>part(new T.CylinderGeometry(a,a,b,n),m,x,y,z,r,p)
 function bake(){
  for(const [material,list] of batch){
   const mesh=new T.Mesh(mergeGeometries(list),material)
   mesh.castShadow=mesh.receiveShadow=!!material.isMeshStandardMaterial
   target.add(mesh);for(let g of list)g.dispose()
  }
  batch.clear()
 }
 // Protected central battery, roll-formed bed, locking cargo saddles.
 box(anod,0,.652,0,1.53,.53,3.57,0,0,.078)
 box(white,0,.79,0,1.572,.335,3.54,0,0,.056)
 box(alloy,0,1.042,0,1.739,.127,3.712)
 box(black,0,1.115,-.287,1.549,.037,2.878)
 for(let j=0;j<13;j++)tube(steel,0,1.139,-1.603+j*.215,.036,1.487,0,q,10)
 for(let side of [-1,1]){
  const z=side*1.793
  box(white,0,.853,z,1.963,.524,.367,0,0,.099)
  box(black,0,.896,1.961*side,1.827,.236,.085,0,0,.034)
  box(steel,0,.651,1.979*side,1.439,.091,.11)
  box(gold,0,.661,2.038*side,.717,.071,.021)
  for(let k=-4;k<=4;k++)box(black,.07*k,.663,2.051*side,.033,.071,.012,0,.433)
  for(let s of [-1,1]){
   box(side>0?front:back,.764*s,.89,2.011*side,.214,.131,.034)
   box(alloy,s*.557,.904,2.015*side,.084,.173,.041)
   tube(black,s*.557,.912,2.039*side,.031,.022,q,0,8)
   box(anod,s*.827,1.178,1.488*side,.148,.217,.195)
   tube(steel,s*.827,1.281,1.488*side,.079,.034)
  }
  box(gold,side*.871,1.188,-.245,.143,.165,3.112)
  for(let j=0;j<12;j++)box(black,side*.871,1.273,-1.61+j*.247,.144,.011,.076)
  for(let y of [.51,.636])box(steel,side*.768,y,0,.044,.046,3.049)
  tube(alloy,side*.819,1.621,1.391,.034,1.081)
  tube(gold,side*.819,1.333,1.391,.064,.444)
  tube(black,side*.819,2.018,1.391,.082,.056)
  tube(nav,side*.819,2.098,1.391,.067,.117)
  tube(steel,side*.819,2.164,1.391,.084,.022)
  box(anod,side*.349,1.329,1.441,.103,.441,.237)
  box(white,side*.527,1.231,-1.707,.387,.213,.166,0,0,.033)
  tube(steel,side*.521,1.245,-1.793,.069,.072,q)
  tube(black,side*.521,1.245,-1.832,.057,.011,q)
 }
 box(black,0,1.566,1.439,.941,.351,.361,0,0,.062)
 box(white,0,1.756,1.439,1.01,.088,.493,0,0,.032)
 for(let i=-1;i<=1;i++){
  tube(alloy,i*.291,1.564,1.622,.109,.135,q)
  tube(blue,i*.291,1.564,1.695,.089,.018,q)
  tube(black,i*.291,1.564,1.708,.066,.015,q)
  tube(lit,i*.291-.017,1.588,1.717,.013,.006,q,0,8)
 }
 tube(anod,0,1.834,1.427,.17,.076)
 tube(black,0,1.913,1.427,.154,.117)
 tube(white,0,1.991,1.427,.168,.048)
 for(let i=0;i<10;i++){
  let a=Math.PI*i/5
  tube(steel,.156*sin(a),1.908,1.427+.156*cos(a),.012,.084,0,0,6)
 }
 const plaque=document.createElement('canvas');plaque.width=512;plaque.height=96
 const ink=plaque.getContext('2d')
 ink.fillStyle='#f4f2e7';ink.font='bold 74px Arial, sans-serif';ink.textAlign='center';ink.fillText('C R A W L E R    0 '+n,256,76,490)
 const decal=new T.CanvasTexture(plaque);decal.colorSpace=T.SRGBColorSpace;decal.anisotropy=4
 const text=new T.MeshStandardMaterial({map:decal,alphaTest:.42})
 for(let s of [-1,1])part(new T.PlaneGeometry(.904,.171).rotateY(s<0?Math.PI:0),text,0,.899,2.01*s)
 bake()
 target=load
 for(let j=0;j<3;j++){
  const z=-1.264+j*.921
  box(white,0,1.547,z,1.528,.747,.843,0,0,.087)
  for(let band=0;band<5;band++)box(steel,0,1.248+band*.129,z,1.536,.023,.851)
  for(let i of [-1,1]){
   box(gold,i*.573,1.587,z,.082,.855,.861)
   box(anod,i*.769,1.586,z,.027,.351,.52)
   box(blue,i*.788,1.576,z,.017,.263,.433)
   box(white,i*.801,1.621,z,.014,.044,.347)
   box(white,i*.801,1.519,z-.087,.014,.047,.172)
  }
 }
 bake()
 // Hard covers stay latched on the empty return. The bellows below them
 // expand as each bin is loaded and collapse back into the rack at camp.
 target=lids
 for(let j=0;j<3;j++){
  const z=-1.264+j*.921
  box(black,0,1.888,z,1.545,.067,.848)
  box(alloy,0,1.954,z,1.441,.076,.769,0,0,.027)
  for(let i of [-1,1]){
   box(steel,i*.576,1.988,z,.144,.068,.171)
   tube(anod,i*.533,2.029,z,.032,.026,0,0,8)
   tube(black,i*.286,1.993,z,.104,.089)
   tube(blue,i*.286,2.047,z,.089,.031)
  }
 }
 bake()
 // One master wheel and six independent steering knuckles.
 target=new T.Group()
 tube(black,0,0,0,.45,.344,0,q,36)
 for(let i=0;i<32;i++){
  let a=i*Math.PI/16
  for(let s of [-1,1]){
   const lug=new T.BoxGeometry(.208,.041,.061).rotateY(s*.349).translate(.089*s,.474,0)
   part(lug,anod,0,0,0,a)
  }
 }
 tube(steel,0,0,0,.393,.371,0,q,36)
 tube(black,0,0,0,.344,.391,0,q,32)
 tube(alloy,0,0,0,.241,.42,0,q,24)
 tube(gold,0,0,0,.17,.461,0,q)
 tube(anod,0,0,0,.104,.483,0,q,12)
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5
  tube(steel,0,.296*cos(a),.296*sin(a),.024,.408,0,q,8)
  tube(anod,0,.208*cos(a),.208*sin(a),.018,.441,0,q,6)
 }
 bake()
 const hingeGeo=new T.CylinderGeometry(.073,.088,1,9),hingeMat=new T.MeshStandardMaterial({color:steel,metalness:.62})
 for(let x of [-1.139,1.139])for(let z of [-1.207,0,1.207]){
  const hub=new T.Group(),wheel=target.clone(),arm=new T.Mesh(hingeGeo,hingeMat)
  hub.add(wheel);root.add(hub,arm);arm.castShadow=true
  rollers.push({hub,wheel,arm,x,z,h:0})
 }
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128
 const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64)
 grad.addColorStop(0,'#000');grad.addColorStop(.58,'#000b');grad.addColorStop(1,'#0000')
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 const shadow=new T.Mesh(new T.PlaneGeometry(3.96,5.51,10,14).rotateX(-q),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
 root.add(shadow)
 const flare=canvas.cloneNode?canvas.cloneNode():document.createElement('canvas')
 const fc=flare.getContext('2d'),halo=fc.createRadialGradient(64,64,0,64,64,64)
 halo.addColorStop(0,'#fff');halo.addColorStop(.09,'#fffb');halo.addColorStop(.33,'#fff2');halo.addColorStop(1,'#fff0')
 fc.fillStyle=halo;fc.fillRect(0,0,128,128)
 const light=new T.SpriteMaterial({map:new T.CanvasTexture(flare),transparent:true,blending:T.AdditiveBlending,color:0x3dffdb,toneMapped:false,depthWrite:false})
 for(let s of [-1,1]){
  const lamp=new T.Sprite(light)
  lamp.scale.setScalar(1.23);lamp.position.set(.819*s,2.104,1.391);body.add(lamp)
 }
 const trail=new T.InstancedMesh(new T.PlaneGeometry(.34,.15).rotateX(-q),new T.MeshBasicMaterial({color:0x151920,transparent:true,opacity:.29,depthWrite:false}),480)
 trail.frustumCulled=false;trail.count=0
 scene.add(root,trail)
 let stamp=0,last=null,spin=0,turnAngle=0,route=-1,loaded=0
 const tmp=new T.Object3D(),up=new T.Vector3(0,1,0),a=new T.Vector3(),v=new T.Vector3()
 return (o,t)=>{
  const p=o&&transit(o)
  root.visible=trail.visible=!!p
  if(!p){last=null;route=-1;trail.count=stamp=0;return}
  const {x,z,length}=p
  // Look both ways along the dispatch path, even when reversing.
  const u=o.freight
  const at=m=>transit({lane:o.lane,via:o.via,n:o.n,route:o.route,sites:o.sites,freight:clamp(u+m/length,0,1)})
  const head=at(3.4),tail=at(-3.4)
  const yaw=o.detour?p.yaw+(o.detour.reversed?Math.PI:0):atan2(head.x-tail.x,head.z-tail.z),s=sin(yaw),c=cos(yaw)
  const meters=!last?0:o.detour?(o.detour.travel-(last.drive??0))*(o.detour.reversed?-1:1):(o.leg==='back'?-1:1)*hypot(x-last.x,z-last.z)
  const travel=(last?.travel||0)+meters
  if(route!==o.route||abs(meters)>8){
   route=o.route;trail.count=stamp=0;last=null;loaded=+!!o.pending
  }
  const delta=last?atan2(sin(yaw-last.yaw),cos(yaw-last.yaw)):0
  const steer=abs(meters)>.0001?clamp(atan2(delta*Math.sign(meters)*1.21,abs(meters)),-.52,.52):0
  const increment=last?Math.min(1,Math.max(0,o.t-last.time)*2.65):0
  loaded+=clamp(+!!o.pending-loaded,-increment,increment)
  lids.position.y=-.672*(1-loaded)
  load.visible=loaded>.001
  load.scale.y=loaded;load.position.y=1.176*(1-loaded)
  if(last){spin+=meters/.495;turnAngle+=delta}
  let h=0,px=0,pz=0
  const sample=(u,v)=>height(x+u*c+v*s,z-u*s+v*c)
  for(const r of rollers){
   r.h=sample(r.x,r.z)
   h+=r.h;px+=r.h*Math.sign(r.x);pz+=r.h*Math.sign(r.z)
  }
  h/=6
  const bank=Math.atan(px/6.834),pitch=-Math.atan(pz/4.828)
  root.position.set(x,h,z);root.rotation.y=yaw
  chassis.rotation.set(pitch,0,bank)
  chassis.position.y=.049-loaded*.026
  for(const r of rollers){
   const {arm,hub,wheel}=r
   const y=r.h-h+.493
   hub.position.set(r.x,y,r.z);hub.rotation.y=steer*Math.sign(r.z)
   wheel.rotation.x=spin-r.x*turnAngle/.495
   a.set(.613*Math.sign(r.x),.659,r.z).applyQuaternion(chassis.quaternion).add(chassis.position)
   v.copy(hub.position).sub(a)
   arm.position.copy(a).lerp(hub.position,.5);arm.scale.y=v.length()
   arm.quaternion.setFromUnitVectors(up,v.normalize())
  }
  const shadowPos=shadow.geometry.attributes.position
  for(let i=0;i<shadowPos.count;i++)shadowPos.setY(i,sample(shadowPos.getX(i),shadowPos.getZ(i))-h+.026)
  shadowPos.needsUpdate=true
  if(last&&abs(meters)>.00001){
   const prev=last.stamp,sign=Math.sign(meters)
   let d=prev
   while((travel-d)*sign>=.279){
    d+=.279*sign
    const k=(d-last.travel)/meters,angle=last.yaw+k*delta
    for(const side of [-1.139,1.139]){
     const tx=last.x+(x-last.x)*k+side*cos(angle),tz=last.z+(z-last.z)*k-side*sin(angle)
     tmp.position.set(tx,height(tx,tz)+.017,tz)
     tmp.rotation.set(pitch,angle,bank,'YXZ');tmp.updateMatrix()
     trail.setMatrixAt(stamp,tmp.matrix);stamp=(stamp+1)%trail.instanceMatrix.count
     trail.count=Math.min(trail.count+1,trail.instanceMatrix.count)
    }
   }
   if(d!==prev)trail.instanceMatrix.needsUpdate=true
   last.stamp=d
  }
  last={x,z,yaw,u,time:o.t,travel,drive:o.detour?.travel,stamp:last?.stamp??travel}
  front.color.setHex(o.leg==='out'?0xfff9d9:0xff4420)
  back.color.setHex(o.leg==='back'?0xfff9d9:0xff4420)
  nav.color.setHex(t%1<.23?0xf0ffee:0x1d918c)
  light.opacity=t%1<.23?.79:.055
 }
}
// Delay all geometry and texture allocation until the first dispatch.
export function freightRig(scene,height,n=1){
 let draw
 return (o,t)=>{
  if(!draw&&o?.route>=0)draw=makeCrawler(scene,height,n)
  draw?.(o,t)
 }
}
