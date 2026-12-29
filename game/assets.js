import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const V=T.Vector3
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x))
export const smooth=x=>clamp(x)**2*(3-2*clamp(x))
let seed=633
export function random(){seed=1664525*seed+1013904223>>>0;return seed/4294967296}
export const bin=async n=>(await fetch(n)).arrayBuffer()
export async function lighting(root,name){
 let a=new Uint8Array(await bin(name+'.ao')),i=0
 root.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return
  let g=o.geometry,n=g.attributes.position.count,colors=g.attributes.color,b=new Float32Array(n*3)
  for(let j=0;j<n;j++){
   let c=(a[i++]??255)/255
   for(let k=0;k<3;k++)b[j*3+k]=c*(colors?colors.array[3*j+k]:1)
  }
  g.setAttribute('color',new T.BufferAttribute(b,3));o.material.vertexColors=true
 })
}
export async function expedition(){
 let data=await bin('crew.bin'),stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
 let raw=await new Response(stream).arrayBuffer(),i=4,len=new Uint32Array(raw,0,1)[0]
 let [slices,bones,materials,num]=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,i,len)));i+=len
 let xyz=Float32Array.from(new Int16Array(raw,i,3*num),x=>x/4000);i+=6*num
 let norm=new Int8Array(raw,i,3*num);i+=3*num
 let ao=new Uint8Array(raw,i,num);i+=num
 let idx=new Uint32Array(raw,i)
 let groups={},crew=bones.map(()=>new T.Group()),car=new T.Group()
 bones.forEach(({p,ch},j)=>{crew[j].position.fromArray(p);for(let c of ch)crew[j].add(crew[c-78])})
 let fi=0,vi=0
 for(let [part,m,v,f] of slices){
  let info=materials[m],p=info.pbrMetallicRoughness,mc=p.baseColorFactor
  let metal=p.metallicFactor>.49,em=info.emissiveFactor
  let key=part+'_'+(em?'lamp':m===25||m===11?'glass':metal?'metal':'body')
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz.subarray(vi*3,(vi+v)*3),3))
  g.setAttribute('normal',new T.BufferAttribute(norm.subarray(vi*3,(vi+v)*3),3,true))
  let colors=new Float32Array(v*3)
  for(let j=0;j<v;j++)for(let c=0;c<3;c++)colors[j*3+c]=(em?em[c]*2:mc[c]*Math.pow(ao[vi+j]/255,1.55))
  g.setAttribute('color',new T.BufferAttribute(colors,3));g.setIndex(new T.BufferAttribute(idx.slice(fi,fi+f).map(a=>a-vi),1))
  ;(groups[key]??=[]).push(g);vi+=v;fi+=f
 }
 let mats={lamp:new T.MeshBasicMaterial({vertexColors:true}),body:new T.MeshStandardMaterial({vertexColors:true,metalness:.16,roughness:.55}),metal:new T.MeshStandardMaterial({vertexColors:true,metalness:.69,roughness:.36}),glass:new T.MeshStandardMaterial({vertexColors:true,metalness:.56,roughness:.14,envMapIntensity:1.5})}
 for(let [key,gs] of Object.entries(groups)){
  let [part,k]=key.split('_'),mesh=new T.Mesh(mergeGeometries(gs),mats[k])
  mesh.castShadow=mesh.receiveShadow=true
  ;(+part?crew[part-78]:car).add(mesh)
 }
 car.position.set(6.7,0,12.9);car.rotation.y=-2.72
 let suit=crew[0];suit.position.set(-4.8,.168,10.6);suit.rotation.y=-1.97
 function animate(t,win){
  crew[2].rotation.y=Math.sin(t*.5)*.36
  crew[2].rotation.z=.13*Math.cos(t*.7)
  crew[6].rotation.x=-.18;crew[13].rotation.x=.18
  crew[6].rotation.z=win?-1.98+Math.sin(t*3)*.14:-.12
  crew[7].rotation.z=win?-.81+Math.cos(t*4)*.4:-.45
  crew[14].rotation.z=-.87
  crew[13].rotation.z=-.16+Math.cos(t*1.8)*.032
  crew[3].rotation.x=-.082;crew[10].rotation.x=.082
 }
 return {car,suit,animate}
}
export function surface(buffer,maps){
 const ground=new T.Group(),count=513,h=new Int16Array(buffer)
 const A=Array.from({length:count},(_,i)=>{let a=i/256-1;return a*54+510*a**7})
 const g=new T.PlaneGeometry(1,1,count-1,count-1);g.rotateX(-Math.PI/2)
 for(let i=0;i<count*count;i++)g.attributes.position.setXYZ(i,A[i%count],h[i]/160,A[Math.floor(i/count)])
 g.computeVertexNormals()
 const survey=terrainHeight(h,A)
 let [soil,normal,detail,rock,rockN]=maps;rock.colorSpace=T.SRGBColorSpace
 for(let tx of [detail,normal]){tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4}
 soil.anisotropy=4;soil.colorSpace=detail.colorSpace=T.SRGBColorSpace
 ground.userData.daylight={value:1}
 let m=new T.MeshStandardMaterial({color:0xedeff5,map:soil,normalMap:normal,normalScale:new T.Vector2(.88,.88),roughness:1})
 m.onBeforeCompile=s=>{
  s.uniforms.fine={value:detail};s.uniforms.daylight=ground.userData.daylight
  s.vertexShader='attribute vec4 civil; attribute vec2 chainage; varying vec2 trackUV; varying vec4 bedState; varying vec3 localP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;bedState=civil;trackUV=chainage;')
  s.fragmentShader='varying vec2 trackUV; varying vec4 bedState; varying vec3 localP; uniform sampler2D fine;uniform float daylight;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    vec2 tiled=localP.xz*vec2(.134,-.134);
    float radiusFromBase=length(localP.xz);
    // A high nadir view is distant even at the centre of its footprint.
    float viewRange=distance(localP,cameraPosition);
    float fieldView=smoothstep(36.,64.,length(cameraPosition.xz));
    float nearField=fieldView*smoothstep(25.,54.,radiusFromBase);
    float farMix=smoothstep(21.,56.,radiusFromBase)*mix(smoothstep(12.,50.,viewRange),smoothstep(25.,74.,viewRange),nearField);
    vec3 fineColor=texture2D(fine,tiled).rgb;
    diffuseColor.rgb*=mix(vec3(clamp(dot(fineColor,vec3(1.6,2.1,1.3)),.36,1.6)),vec3(1.),farMix);
    // The outer terrain atlas contains direct sunlight and occlusion. Keep
    // that plate for the horizon, never multiply it by the close-up sun.
    vec3 horizonColor=diffuseColor.rgb;
    if(fieldView>0.){
      // A rotated second frequency hides the 7.5 m tile. Both samples
      // are centred on the measured linear albedo of the survey soil.
      vec2 broad=mat2(.80,.60,-.60,.80)*tiled*.283+vec2(.27,.53);
      vec3 weights=vec3(.32,.42,.26);
      float grain=dot(fineColor,weights);
      float bed=dot(texture2D(fine,broad).rgb,weights);
      float soilReflectance=clamp(.166+1.26*(grain-.18)+1.85*(bed-.18),.084,.27);
      // Regional ejecta and shallow frost pockets, broken up by the
      // second texture frequency. Keep the distant horizon plate intact.
      vec2 sector=localP.xz+vec2(bed-.18,grain-.18)*24.;
      float frost=1.-smoothstep(8.,50.,length(sector-vec2(137.,-80.)));
      float basalt=1.-smoothstep(16.,56.,length(sector+vec2(142.,89.)));
      float breccia=1.-smoothstep(10.,52.,length(sector-vec2(53.,124.)));
      float dust=1.-smoothstep(15.,58.,length(sector-vec2(-100.,51.)));
      vec3 tint=vec3(1.)+frost*vec3(.15,.32,.54)-basalt*vec3(.31,.27,.21)
               +breccia*vec3(.15,.04,-.08)+dust*vec3(.18,.17,.15);
      float sand=dot(texture2D(fine,tiled*5.3).rgb,weights);
      float ripples=sin(sector.x*.6+sector.y*1.5+bed*4.);
      soilReflectance*=1.+clamp((sand-.18)*1.3,-.26,.34)*(1.-smoothstep(2.,17.,viewRange))
                       +.086*ripples*(dust+basalt);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*soilReflectance*tint,nearField);
    }
    // Disturbed fines under the high-angle camera still need live normals.
    // Fade the baked survey plate only on touched soil, retaining its far rim.
    vec2 printPixel=fwidth(trackUV);
    float worked=smoothstep(.015,.98,bedState.x);
    if(worked>.001){
      float fines=dot(fineColor,vec3(.32,.42,.26))-.18;
      float roll=bedState.y;
      vec3 spoil=vec3(.198,.186,.174)-bedState.z*vec3(.072,.066,.058);
      vec3 grade=vec3(.102,.101,.099)+.015*bedState.w;
      vec3 materialColor=mix(spoil,grade,roll);
      materialColor+=clamp(fines,-.09,.13)*mix(1.08,.46,roll);
      // GR-01 wheels, 2.46 m track and 28 mirrored grousers per 0.914 m
      // wheel. A footprint filter removes the teeth before they alias.
      if(bedState.w>.01){
        float lateral=trackUV.x-1.23;
        float d=abs(lateral);
        float aa=clamp(.57*printPixel.x,.016,.48);
        float tyre=1.-smoothstep(.226-aa,.226+aa,d);
        float rim=1.-smoothstep(.014,.044+aa,abs(d-.245));
        float rib=sin((trackUV.y+.153*lateral)*61.269);
        float lug=(1.-smoothstep(.022,.086,printPixel.y))*smoothstep(.28,.83,rib);
        float mark=bedState.w*(1.-smoothstep(.14,.76,printPixel.x));
        materialColor*=1.+mark*(.084*rim-tyre*(.155+.145*lug));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,materialColor,worked);
      nearField=max(nearField,worked);
      farMix*=1.-worked;
    }
   `).replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replaceAll('vNormalMapUv','mix(vNormalMapUv,tiled,fieldView)'))
     .replace('#include <normal_fragment_maps>',T.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv','tiled').replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1. - .65 * bedState.y);'))
     .replace('#include <opaque_fragment>',`
    // A little ground bounce keeps relief visible inside the local shadow.
    outgoingLight+=diffuseColor.rgb*nearField*mix(.009,.039,daylight);
    outgoingLight=mix(outgoingLight,horizonColor*vec3(.59,.64,.7)*mix(.19,1.,daylight),farMix);
    #include <opaque_fragment>`)
 }
 let mini=new T.PlaneGeometry(1,1,170,170)
 for(let i=0;i<171*171;i++){let k=i%171,l=(i/171|0);let a=Math.round(k*512/170),b=Math.round(l*512/170);mini.attributes.position.setXYZ(i,A[a],h[a+b*513]/160,A[b]);mini.attributes.uv.setXY(i,a/512,1-b/512)}
 mini.computeVertexNormals()
 let mesh=new T.Mesh(mini,m);mesh.receiveShadow=true;ground.add(mesh)
 // Fractured basalt fragments, from loose gravel to buried boulders
 let dummy=new T.Object3D(),rockM=new T.MeshStandardMaterial({color:0xddddde,map:rock,normalMap:rockN,normalScale:new T.Vector2(1.25,1.25),roughness:1})
 // Keep aggregates spatially coherent. The GPU only sees nearby gravel
 // and rocks in the view frustum, instead of every stone on the plateau.
 const patches=[]
 const height=terrainWorks(survey,mesh,ground,patches)
 function partition(inst,span,limit){
  const groups=new Map(),mat=new T.Matrix4(),color=new T.Color()
  for(let i=0;i<inst.count;i++){
   inst.getMatrixAt(i,mat)
   let id=Math.floor(mat.elements[12]/span)+100*Math.floor(mat.elements[14]/span)
   if(!groups.has(id))groups.set(id,[])
   groups.get(id).push(i)
  }
  for(const list of groups.values()){
   const obj=new T.InstancedMesh(inst.geometry,rockM,list.length)
   list.forEach((i,k)=>{
    inst.getMatrixAt(i,mat);obj.setMatrixAt(k,mat)
    inst.getColorAt(i,color);obj.setColorAt(k,color)
   })
   obj.castShadow=inst.castShadow;obj.receiveShadow=true;obj.computeBoundingSphere()
   patches.push([obj,limit]);ground.add(obj)
  }
 }
 ground.userData.cull=(cam,soft)=>{
  if(height.patch)height.patch.material=mesh.material
  for(const [obj,limit] of patches){
   const ball=obj.boundingSphere
   obj.visible=cam.position.distanceToSquared(ball.center)<(limit*(soft?.54:1)+ball.radius)**2
  }
 }
 for(let j=0;j<5;j++){
  let geo=new T.IcosahedronGeometry(1,j<3?0:3),p=geo.attributes.position
  for(let k=0;k<p.count;k++){
   let x=p.getX(k),y=p.getY(k),z=p.getZ(k),r=1+.136*Math.sin(x*33+y*7+z*13+j)
   p.setXYZ(k,(x+.25*y)*r,Math.min(.7,y*r),z*r)
  }
  geo.computeVertexNormals()
  let num=j<3?620:119,rocks=new T.InstancedMesh(geo,rockM,num)
  for(let i=0;i<num;i++){
   let x,z,size
   do{
    x=(random()-.5)* (j<3?63:132);z=(random()-.5)*(j<3?58:100)
    size=j<3?.012+.18*random()**4:.13+1.05*random()**5
   }while((Math.abs(x)<18&&Math.abs(z)<14&&(size>.09||random()<.65))||(Math.abs(x)<22&&Math.abs(z)<18&&size>.62))
   dummy.position.set(x,height(x,z)-size*.23,z);dummy.rotation.set(random(),random()*6.28,random()*1.3)
   dummy.scale.set(size*1.26,size*(.6+.56*random()),size);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix)
   let b=.38+random()*.68;rocks.setColorAt(i,new T.Color(b,b,b*1.045))
  }
  rocks.castShadow=true;partition(rocks,48,j<3?56:134)
 }
 // Gravel fields outside the original landing clearing.
 for(let j=0;j<2;j++){
  const geo=new T.DodecahedronGeometry(1,j),rocks=new T.InstancedMesh(geo,rockM,j?490:2800)
  for(let k=0;k<rocks.count;k++){
   let a=random()*Math.PI*2,r=42+225*random(),x=r*Math.cos(a),z=r*Math.sin(a),size=.06+(j?1.05:.42)*random()**4
   dummy.position.set(x,height(x,z)-size*.22,z)
   dummy.rotation.set(.09,random()*6.28,.16)
   dummy.scale.set(size*1.4,size*(.38+random()*.6),size)
   dummy.updateMatrix();rocks.setMatrixAt(k,dummy.matrix)
   rocks.setColorAt(k,new T.Color().setScalar(.4+random()*.5))
  }
  partition(rocks,67,j?140:84)
 }
 // Small angular fines concentrate along five survey corridors.
 const fines=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),rockM,6400)
 for(let j=0;j<fines.count;j++){
  const [cx,cz]=[[-142,-89],[-82,-55],[53,124],[137,-80],[-100,51]][j%5]
  const angle=random()*Math.PI*2,r=3+random()*38,x=cx+r*Math.cos(angle),z=cz+r*Math.sin(angle)
  const size=.022+random()**4*.19
  dummy.rotation.set(random(),random()*6,random()*.55)
  dummy.scale.set(size*1.6,size*.6,size)
  dummy.position.set(x,height(x,z)-.27*size,z)
  dummy.updateMatrix();fines.setMatrixAt(j,dummy.matrix)
  fines.setColorAt(j,new T.Color([0x858595,0xc1bab5,0xcdb9a7,0xdeeeff,0xc9c8c6][j%5]).multiplyScalar(.6+random()*.46))
 }
 partition(fines,36,52)
 return {ground,height}
}
export function skies(scene,tex){
 let sky=new T.Group();scene.add(sky)
 let p=[],c=[]
 for(let i=0;i<3900;i++){
  let v=new V().randomDirection();if(v.y<0)continue
  p.push(...v.multiplyScalar(780).toArray())
  let b=.028+.45*random()**7;c.push(b*.88,b*.93,b)
 }
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 let stars=new T.Points(g,new T.PointsMaterial({vertexColors:true,size:1.24,sizeAttenuation:false,toneMapped:false,transparent:true,opacity:.67}));sky.add(stars)
 let planet=new T.Sprite(new T.SpriteMaterial({map:tex,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,color:0xb1cdff}))
 tex.colorSpace=T.SRGBColorSpace
 planet.material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`vec2 v=(vMapUv-vec2(.497,.505))*2.203;
 float q=length(v);float z=sqrt(max(0.,1.-q*q));
 float lit=smoothstep(-.16,.2,dot(vec3(v,z),normalize(vec3(-1.,.48,.39))));
 outgoingLight*=mix(.023,1.22,lit);
 outgoingLight+=vec3(.19,.35,.64)*exp(-abs(q-.986)*42.)*(lit+.048);
 outgoingLight*=1.-smoothstep(.995,1.012,q);
 #include <opaque_fragment>`)}
 planet.position.set(126,91,-760);planet.scale.setScalar(63);sky.add(planet)
 return sky
}
