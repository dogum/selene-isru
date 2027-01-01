import {streetFinish,streetShader} from './street-finish.js'
import {ejectaCell,ejectaLayers} from './ejecta.js'
import * as T from 'three'
import {tileIndex,ticks,trap,bandHeight,elevation,lattice,LIMIT} from './relief.js'
import {terrainWorks} from './groundworks.js'

// Use the same metre lattice on the GPU as the driver and grader. At distance
// replace tile interiors only. A 5 m edge stitch locks all four neighbours,
// even when a graded road in a distant tile forces it to full detail.
function tessellation(stride){
 const edge=40,row=481,out=[]
 for(let z=0;z<edge;z+=stride)for(let x=0;x<edge;x+=stride){
  const a=x+row*z,b=a+stride,c=a+stride*row,d=c+stride
  if(x&&z&&x+stride<edge&&z+stride<edge){
   out.push(a,c,b,c,d,b)
   continue
  }
  const mid=(a+d)/2
  const fan=(u,v,step)=>{
   for(let i=u;i!==v;i+=step)out.push(mid,i,i+step)
  }
  fan(a,c,x?stride*row:row)
  fan(c,d,z+stride===edge?1:stride)
  fan(d,b,x+stride===edge?-row:-stride*row)
  fan(b,a,z?-stride:-1)
 }
 return out
}
function patches(stock,mesh,height){
 const attr=mesh.geometry.index
 const medium=tessellation(2),coarse=tessellation(8)
 const tiles=[]
 for(let z=0;z<480;z+=40)for(let x=0;x<480;x+=40){
  const idx=tiles.length,base=x+481*z
  const indices=list=>Uint32Array.from(list,i=>i+base)
  tiles.push({idx,x,z,px:ticks[x]+100,pz:ticks[z]+100,medium:indices(medium),coarse:indices(coarse)})
 }
 let rev=-1
 const hot=new Set(),pins=new Set()
 height.routes=new Set()
 return (cam,light)=>{
  const src=stock.index,eye=cam.position
  let redraw=rev!==src.version
  if(redraw){
   rev=src.version;hot.clear()
   for(const k of height.refined)hot.add(Math.floor(k%480/40)+12*Math.floor(k/19200))
  }
  pins.clear()
  for(const p of height.focus||[]){
   if(!p||!Number.isFinite(p.x+p.z))continue
   const half=p.r||7
   pins.add(tileIndex(p.x-half,p.z-half))
   pins.add(tileIndex(p.x-half,p.z+half))
   pins.add(tileIndex(p.x+half,p.z-half))
   pins.add(tileIndex(p.x+half,p.z+half))
  }
  for(const t of tiles){
   const distance=Math.max(Math.abs(t.px-eye.x),Math.abs(t.pz-eye.z))
   // A high overview still resolves the ground directly below the operator.
   const level=hot.has(t.idx)||pins.has(t.idx)||height.routes.has(t.idx)||distance<165?0:distance<(light?280:390)?1:2
   if(t.level!==level){t.level=level;redraw=true}
  }
  if(!redraw)return
  let n=0
  for(const t of tiles){
   if(t.level){
    const list=t.level===2?t.coarse:t.medium
    attr.array.set(list,n);n+=list.length
   }else{
    for(let r=t.z;r<t.z+40;r++){
     const k=(r*480+t.x)*6
     attr.array.set(src.array.subarray(k,k+240),n);n+=240
    }
   }
  }
  mesh.geometry.setDrawRange(0,n)
  attr.clearUpdateRanges();attr.addUpdateRange(0,n);attr.needsUpdate=true
 }
}

// Join all 1,920 edge posts to the 240 angular samples without a vertical
// seam. Subsequent circular rings carry the sight angles outside the DEM.
function rim(site){
 const positions=[],uv=[],indices=[]
 function point(x,y,z){
  const idx=positions.length/3
  positions.push(x,y,z);uv.push(x*.134,-z*.134)
  return idx
 }
 let last=[]
 for(let i=-LIMIT;i<LIMIT;i+=5)for(let [x,z] of [[i,-LIMIT],[LIMIT,i],[-i,LIMIT],[-LIMIT,-i]]){
  const angle=(Math.atan2(x,-z)+2*Math.PI)%(2*Math.PI)
  last.push({angle,id:point(x,elevation(site,x,z),z)})
 }
 last.sort((a,b)=>a.angle-b.angle)
 for(let k=0;k<=41;k++){
  const r=1800+1700*k/41,next=[]
  for(let j=0;j<240;j++){
   const angle=j*Math.PI/120
   const x=r*Math.sin(angle),z=-r*Math.cos(angle)
   const gain=LIMIT/Math.max(Math.abs(x),Math.abs(z))
   const raw=bandHeight(site,r,j*1.5)
   // Blend from the actual drop at each bearing to avoid exposing the
   // synthetic valley fill in the angular data as a steep wall.
   const f=Math.max(0,Math.min(1,(r-r*gain)/640))
   const y=raw+(elevation(site,x*gain,z*gain)-raw)*(1-f)*(1-f)
   next.push({angle,id:point(x,y,z)})
  }
  let a=0,b=0
  while(a<last.length||b<next.length){
   const i=last[a%last.length].id,j=next[b%next.length].id
   const before=(last[a+1]?.angle??2*Math.PI)<=(next[b+1]?.angle??2*Math.PI)
   if(b===next.length||a<last.length&&before)indices.push(i,last[++a%last.length].id,j)
   else indices.push(i,next[++b%next.length].id,j)
  }
  last=next
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('civil',new T.BufferAttribute(new Uint8Array(positions.length/3*4),4,true))
 g.setAttribute('chainage',new T.BufferAttribute(new Uint8Array(uv.length),2))
 g.setIndex(indices);g.computeVertexNormals()
 return g
}

// Cold-trap lighting attenuates sunlight and sky bounce at the surface.
// Cabin floods remain true local lights, including over compacted soil.
// Five geometry-based sight checks at the same distances as local panels.
// A linearly filtered RG pair keeps 2 cm increments without requiring float
// texture filtering. This horizon excludes the mutable top metre of road fill.
function solarAtlas(site){
 const a=lattice(site),bytes=new Uint8Array(a.length*2)
 for(let k=0;k<a.length;k++){
  const word=32768+Math.round(a[k]*50)
  bytes[k*2]=word>>8;bytes[k*2+1]=word&255
 }
 const t=new T.DataTexture(bytes,481,481,T.RGFormat)
 t.magFilter=t.minFilter=T.LinearFilter
 t.needsUpdate=true
 return t
}
function lightField(shader,site,sun,map,vector){
 shader.uniforms.sunVector=vector;shader.uniforms.posts={value:map}
 shader.vertexShader='varying float sunAccess;uniform vec3 sunVector;uniform sampler2D posts;\n'+shader.vertexShader
  .replace('void main() {',`
   float visibleSun(vec3 here,float r){
    vec2 uv=(here.xz+sunVector.xz*r)/2405.+.5;
    float h=dot(texture2D(posts,uv).rg,vec2(65280.,255.))*.02-655.36;
    return clamp(.5+(here.y+.46+sunVector.y*r-h)/(.8+.025*r),0.,1.);
   }
   void main() {`)
  .replace('#include <project_vertex>',`
   sunAccess=1.;
   if(sunVector.y<.6&&max(abs(localP.x),abs(localP.z))<=1200.){
    sunAccess=min(visibleSun(localP,10.),visibleSun(localP,25.));
    sunAccess=min(sunAccess,visibleSun(localP,45.));
    sunAccess=min(sunAccess,visibleSun(localP,80.));
    sunAccess=min(sunAccess,visibleSun(localP,120.));
   }
   #include <project_vertex>`)

 shader.uniforms.mastSun=sun
 const angle=site==='connecting-ridge'?
  'smoothstep('+trap.core+'.0,'+trap.rim+'.0,length(localP.xz-vec2('+trap.x+'.0,'+trap.z+'.0)))':'1.0'
 const solar=T.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color=vec3(1.,.89,.76)*(.35+.12*(1.-mastSun)+4.39*mastSun*sunAccess)*insolation;')
 shader.fragmentShader='varying float sunAccess;varying vec3 localP;uniform float mastSun;\n'+shader.fragmentShader
  .replace('#include <lights_fragment_begin>','float insolation='+angle+';\n'+solar)
  .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   float skylight=mix(.03,1.,insolation);
   reflectedLight.indirectDiffuse*=skylight;
   reflectedLight.indirectSpecular*=skylight;`)
}
function soilFinish(site,sun,normal,detail,tracks,map,vector,street){
 const m=new T.MeshStandardMaterial({color:site==='apollo-17'?0xc2bdba:0xe1e1e3,map:detail,normalMap:normal,normalScale:new T.Vector2(.88,.88),roughness:1})
 m.customProgramCacheKey=()=>site+'/regolith'
 m.onBeforeCompile=s=>{
  if(street){s.uniforms.streetMap={value:street.texture};s.fragmentShader='uniform sampler2D streetMap;\n'+s.fragmentShader}
  s.vertexShader='attribute vec4 civil;attribute vec2 chainage;varying vec3 localP;varying vec4 bedState;varying vec2 trackUV;\n'+s.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;bedState=civil;trackUV=chainage;')
  s.fragmentShader='varying vec4 bedState;varying vec2 trackUV;\n'+s.fragmentShader
   .replace('#include <map_fragment>',`
    vec2 tiled=localP.xz*vec2(.134,-.134);
    float viewRange=distance(localP,cameraPosition);
    // Two independent rotations and a low-frequency continuous warp.
    // Keep the surveyed heights, tyre coordinates and near normal map.
    vec2 q=localP.xz*.019;
    vec2 drift=vec2(sin(q.x+1.4*q.y)+.52*sin(3.7*q.y),
      sin(q.y-1.8*q.x)+.61*cos(q.x*4.1));
    float blend=smoothstep(7.,72.,viewRange);
    vec2 loose=tiled+drift*.43*blend;
    vec3 fineColor=texture2D(map,loose).rgb;
    vec3 weights=vec3(.32,.42,.26);
    vec2 broad=mat2(.8,.6,-.6,.8)*tiled*.283+vec2(.27,.53);
    float low=dot(texture2D(map,broad*.141+.109*drift).rgb,weights)-.18;
    float bed=dot(texture2D(map,broad+.38*drift).rgb,weights)-.18;
    vec2 crossBed=mat2(.51,-.86,.86,.51)*broad*.672+drift*.128;
    float broken=dot(texture2D(map,crossBed).rgb,weights)-.18;
    bed=mix(bed,broken,.48+.34*sin(1.8*q.x+drift.y));
    low+=.48*(dot(texture2D(map,crossBed*.087-.09*drift).rgb,weights)-.18);
    float grain=dot(fineColor,weights)-.18;
    float sand=dot(texture2D(map,tiled*5.3).rgb,weights)-.18;
    float tone=.166+1.16*grain+1.52*bed+1.06*low;
    tone+=.53*sand*(1.-smoothstep(2.,15.,viewRange));
    diffuseColor.rgb*=clamp(tone,.068,.29);
    float nearField=1.;
    float farMix=0.;
    ${tracks}
    ${street?streetShader:''}
    `)
   .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps
    .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * ((1. - .65 * bedState.y)*(1. - .83*blend));'))
   .replace('#include <opaque_fragment>',`
    outgoingLight+=diffuseColor.rgb*insolation*mix(.006,.033,mastSun);
    #include <opaque_fragment>`)
  lightField(s,site,sun,map,vector)
 }
 return m
}
// Stable, site-local scree. Roll a small window of cells with the camera
// instead of storing millions of stones or resampling them every frame.
function scatter(root,site,sun,rock,rockN,height,map,vector){
 const material=new T.MeshStandardMaterial({map:rock,normalMap:rockN,normalScale:new T.Vector2(1.2,1.2),roughness:1})
 material.customProgramCacheKey=()=>site+'/scree'
 material.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 localP;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n localP=(instanceMatrix*vec4(position,1.)).xyz;')
  lightField(s,site,sun,map,vector)
 }
 const dummy=new T.Object3D(),color=new T.Color()
 const layers=ejectaLayers.map(([step,count],level)=>{
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,25*count)
  mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;mesh.userData.heroDetail=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.name='Ejecta '+(level+1)
  root.add(mesh)
  let cx,cz,compact,far
  return (eye,light,moved)=>{
   const X=Math.floor(eye.x/step),Z=Math.floor(eye.z/step)
   const altitude=Math.abs(eye.y-height(eye.x,eye.z)),high=altitude>step*1.7
   mesh.visible=altitude<step*4
   if(!mesh.visible||!moved&&X===cx&&Z===cz&&compact===light&&high===far)return
   cx=X;cz=Z;compact=light;far=high
   let n=0
   function stone(x,z,size,rx,ry,rz,stretch,tint){
    // Cull subpixel gravel, never touchdown hazards.
    if(level<2&&size<.28&&size*550<(high?altitude:Math.hypot(eye.x-x,eye.z-z))*(light?1.6:.88))return
    dummy.rotation.set(rx,ry,rz)
    dummy.scale.set(size*1.35,size*stretch,size)
    color.setScalar(tint)
    dummy.position.set(x,height(x,z)-.23*size,z)
    dummy.updateMatrix();mesh.setMatrixAt(n,dummy.matrix);mesh.setColorAt(n++,color)
   }
   for(let i=X-2;i<=X+2;i++)for(let j=Z-2;j<=Z+2;j++)ejectaCell(site,level,i,j,light,height,stone)
   mesh.count=n;mesh.instanceMatrix.needsUpdate=true
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
 })
 return (cam,soft,moved)=>{for(const update of layers)update(cam.position,soft,moved)}
}

export function reliefSurface(site,maps,sun,tracks,vector){
 const root=new T.Group()
 root.name='Survey · '+site
 const [,normal,detail,rock,rockN]=maps
 const map=solarAtlas(site)
 const street=streetFinish()
 const finish=soilFinish(site,sun,normal,detail,tracks,map,vector,street)
 const n=ticks.length,measured=lattice(site)
 const survey=new T.PlaneGeometry(LIMIT*2,LIMIT*2,n-1,n-1)
 const {position,uv}=survey.attributes
 for(let k=0;k<measured.length;k++){
  const x=ticks[k%n],z=ticks[Math.floor(k/n)]
  position.setXYZ(k,x,measured[k],z);uv.setXY(k,x*.134,-z*.134)
 }
 survey.computeVertexNormals()
 const base=Object.assign((x,z)=>elevation(site,x,z),{grid:ticks})
 const height=terrainWorks(base,{geometry:survey,material:finish},root)
 const geo=new T.BufferGeometry()
 for(const [key,attr] of Object.entries(survey.attributes))geo.setAttribute(key,attr)
 geo.setIndex(new T.BufferAttribute(new Uint32Array(survey.index.count),1).setUsage(T.DynamicDrawUsage))
 const mesh=new T.Mesh(geo,finish),horizon=new T.Mesh(rim(site),finish)
 mesh.name='NASA survey · 5 m'
 horizon.name='Measured skyline · 10 m mast'
 mesh.userData.heroDetail=horizon.userData.heroDetail=true
 mesh.receiveShadow=true
 root.add(mesh,horizon)
 const terrain=patches(survey,mesh,height),ejecta=scatter(root,site,sun,rock,rockN,height,map,vector)
 let moved=true
 const bind=height.bindCivil
 height.bindCivil=c=>{
  const did=bind(c)
  moved=moved||did
  return did
 }
 const cull=(cam,soft)=>{
  terrain(cam,soft);ejecta(cam,soft,moved);moved=false
 }
 cull({position:{x:0,y:0,z:0}},false)
 return {root,height,cull,street}
}
