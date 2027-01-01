import {nightLights} from './city-lights.js'
import {watchCrew} from './residents.js'
import {skyAt} from './site-clock.js'
import {trapDepth} from './relief.js'
import {loadCLV} from './clv.js'
import {qualitySwitch} from './lean.js'
import * as T from 'three'
import {makeMiner} from './miner.js'
import {makePlant} from './plant.js'
import {makeHab} from './hab.js'
import {makeBelt,makePipe} from './belt.js'
import {makeArray} from './solar.js'
import {surface,skies,lighting,bin,expedition,clamp,smooth,random} from './assets.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const V=T.Vector3,PI=Math.PI
// Preserve full quality on explicitly selected Full. Limit the offscreen
// buffer in Auto on phones and tablets, where CSS pixels can map to 9+
// physical pixels each. The menu and labels remain at native resolution.
export function pixelRatio(w,h,ratio,soft,cap,compact){
 const budget=soft?1150000:compact?1550000:3100000
 return Math.min(cap,soft?.87:2,ratio,Math.sqrt(budget/(w*h)))
}
function environment(scene,renderer){
 const w=256,h=128,p=new Float32Array(w*h*4)
 for(let i=0;i<w*h;i++){
  let u=(i%w)/w,v=(i/w|0)/h,base=v>.5?.013:.21+.13*random(),b=base
  if(v>.46&&v<.52+.045*Math.sin(u*38))b=.45
  if(v>.5&&v<.57&&Math.sin(36*u)>.3)b=.83
  if(v>.51&&v<.69&&u>.42&&u<.48)b=3
  if(v>.53&&v<.66&&u>.85&&u<.86)b=1
  p.set([b*.93,b*.984,b*1.08,1],4*i)
 }
 let env=new T.DataTexture(p,w,h,T.RGBAFormat,T.FloatType)
 env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true
 let gen=new T.PMREMGenerator(renderer)
 scene.environment=gen.fromEquirectangular(env).texture;scene.environmentIntensity=.46;gen.dispose();env.dispose()
}
function details(scene){
 const mats=new Map()
 function part(g,col,x=0,y=0,z=0){
  g.translate(x,y,z)
  if(!mats.has(col))mats.set(col,[])
  mats.get(col).push(g.index?g.toNonIndexed():g)
 }
 const trunks=new T.Group(),equipment=new T.Group();scene.add(trunks,equipment)
 function cable(list,r,c){
  const pts=list.map(([x,z,y=.055])=>new V(x,y,z))
  part(new T.TubeGeometry(new T.CatmullRomCurve3(pts),96,r,8),c)
 }
 const steel=0x7b7f86,dark=0x23252b,amber=0xf48a22
 for(let i of [0,.165]){
  cable([[-11,-12],[-11.1+i,-8],[-12+i,-6],[-11.6+i,-4],[-11.5+i,-1]],.046,i?dark:0x35332f)
  cable([[2,-12],[2.1+i,-9],[.8+i,-7],[1+i,-5],[.44+i,-1.1]],.046,i?dark:0x35332f)
  cable([[-11,-12],[-8,-10+i],[-5,-9+i],[-2,-9.3+i],[2,-12]],.059,dark)
  cable([[1,-1],[5,-4+i],[8,-4+i],[12,-1]],.046,i?dark:0x35332f)
 }
 for(const [color,parts] of mats){
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({color,metalness:.26,roughness:.6}))
  mesh.castShadow=mesh.receiveShadow=true;trunks.add(mesh)
 }
 mats.clear()
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128
 let ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64)
 for(let [s,c] of [[0,1],[.06,.84],[.2,.23],[.55,.055],[1,0]])grad.addColorStop(s,'rgba(255,255,255,'+c+')')
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 let tex=new T.CanvasTexture(canvas)
 const glow=(x,y,z,size,color)=>{let a=new T.Sprite(new T.SpriteMaterial({map:tex,color,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
 a.position.set(x,y,z);a.scale.setScalar(size);scene.add(a);return a}
 for(let [x,z] of [[-18,2.6],[-9,3.1],[-4,3.1],[3,3.1],[8,3.1],[16.7,3.1],[-18,-4],[17,-4],[-19,12],[18,12],[-11,14],[-4,14],[1.5,14],[12,14]]){
  for(let [y,r,h,c] of [[.07,.19,.14,dark],[.19,.095,.14,steel],[.48,.041,.53,amber],[.74,.073,.15,dark],[.84,.063,.08,-1],[.9,.074,.04,dark]])part(new T.CylinderGeometry(r,r,h,10),c,x,y,z)
  equipment.add(glow(x,.84,z,1.16,0xffab57))
 }
 // Stowed logistics cases on low aluminum sleds
 for(let [x,z] of [[-7,-4.7],[14,-5.5],[-12,3.7],[-13,3.7],[15,4.8],[-3.8,-5.1]]){
  part(new T.BoxGeometry(.92,.1,1.31),steel,x,.08,z)
  part(new T.BoxGeometry(.84,.68,1.17),random()<.54?0xd2cbbc:0xbb8027,x,.475,z)
  for(let s of [-1,1]){
   part(new T.BoxGeometry(.89,.11,1.22),dark,x,.476+s*.3,z)
   part(new T.BoxGeometry(.88,.735,.068),0x4b4b46,x,.481,z+s*.34)
   part(new T.BoxGeometry(.115,.042,.05),steel,x+s*.23,.654,z+.6)
  }
  part(new T.BoxGeometry(.24,.155,.009),0xdedfd7,x,.47,z+.59)
 }
 for(let [col,gs] of mats){
  let mesh=new T.Mesh(mergeGeometries(gs),col<0?new T.MeshBasicMaterial({color:0xffde99}):new T.MeshStandardMaterial({color:col,metalness:.26,roughness:.6}))
  mesh.castShadow=mesh.receiveShadow=true;equipment.add(mesh)
 }
 return {glow,trunks,equipment}
}
export async function setup(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.07,1300)
 const software=/swiftshader|llvmpipe/i.test((()=>{let gl=renderer.getContext(),ex=gl.getExtension('WEBGL_debug_renderer_info');return ex?gl.getParameter(ex.UNMASKED_RENDERER_WEBGL):''})())
 let soft=software
 const loader=new T.TextureLoader()
 const assets=Promise.all([bin('ground.bin'),expedition(),loadCLV(),...['soil.jpg','nor_gl.jpg','diff.jpg','earth.jpg','basalt.jpg','bn.jpg'].map(x=>loader.loadAsync(x))])
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04
 scene.background=new T.Color(0x03060b)
 const light=new T.DirectionalLight(0xfff2de,4.75)
 light.position.set(-48,20.64,16.8);light.castShadow=true
 const shadow=light.shadow;shadow.mapSize.setScalar(software?768:2048);shadow.bias=-.00013;shadow.normalBias=.021;shadow.radius=1.32
 Object.assign(shadow.camera,{left:-26,right:26,top:19,bottom:-19,near:2,far:108});shadow.camera.updateProjectionMatrix()
 const fill=new T.HemisphereLight(0x9dbcff,0xfff0e0,.29)
 scene.add(light,fill)
 environment(scene,renderer)
 const miner=makeMiner(),plant=makePlant(),hab=makeHab(),belt=makeBelt(5.7),pipe=makePipe(5),a1=makeArray(),a2=makeArray()
 await Promise.all([lighting(miner.root,'miner'),lighting(plant.root,'plant'),lighting(hab.root,'hab')])
 let [buffer,crew,clv,soil,norm,detail,earth,rock,rockN]=await assets
 const {height,ground}=surface(buffer,[soil,norm,detail,rock,rockN]),sky=skies(scene,earth)
 const {glow,trunks,equipment}=details(scene)
 const lights=nightLights(scene,height,id=>world.lampMount?.(id))
 // Quick-release cell at the left-hand nose of the Cruiser
 let battery=new T.Group(),rack=new T.Group();scene.add(battery,rack)
 function crate(m,x,y,z,sx,sy,sz,col,lit=false){
  let a=new T.Mesh(new T.BoxGeometry(sx,sy,sz),lit?new T.MeshBasicMaterial({color:col}):new T.MeshStandardMaterial({color:col,metalness:.32,roughness:.54}))
  a.position.set(x,y,z);a.castShadow=a.receiveShadow=true;m.add(a)
 }
 crate(battery,0,.27,0,.58,.51,.38,0xde6919)
 for(let a of [-1,1]){
  crate(battery,a*.224,.26,0,.068,.52,.408,0x20222b)
  crate(battery,a*.125,.569,0,.04,.151,.06,0x212329)
  crate(battery,0,.29,a*.192,.27,.17,.016,0x161d21)
  for(let i=0;i<4;i++)crate(battery,-.082+i*.054,.29,a*.205,.032,.093,.018,0x62ffbf,true)
 }
 crate(battery,0,.648,0,.293,.038,.062,0x5c5e64)
 crate(rack,0,.05,0,.97,.1,.65,0x20262b)
 crate(rack,0,.3,0,.84,.51,.58,0xbf631b)
 crate(rack,0,.61,0,.9,.12,.61,0x3e4046)
 rack.position.set(2.33,0,2.45)
 let powerGlow=glow(0,0,0,.67,0x64ffc1)
 scene.add(crew.car,clv,crew.suit,ground)
 // The surface and its rock patches never move. Skip transform updates
 // for these static meshes while preserving per-camera visibility tests.
 ground.updateMatrixWorld(true)
 ground.traverse(m=>{m.matrixAutoUpdate=false;m.matrixWorldAutoUpdate=false})
 crew.suit.traverse(m=>{if(m.isMesh)m.userData.heroDetail=true})
 const updateWatch=watchCrew(scene,camera,height,crew.suit)
 const objects=[miner,plant,hab,belt,pipe,a1,a2]
 const pickRoots={miner:miner.root,plant:plant.root,hab:hab.root,west:a1.root,east:a2.root}
 a1.update(1)
 objects.forEach(({root},i)=>{
  root.position.set([-12,0,12,-8.7,3,-11,2][i],0,i>4?-12:0)
  if(i>4)root.rotation.y=-.27
  scene.add(root)
 })
 // Fine dust and wear are projected in local space so moving parts carry their finish.
 let worn=new Set()
 for(let root of [...objects.map(o=>o.root),crew.car,crew.suit])root.traverse(o=>{
  if(!o.isMesh||!o.material.isMeshStandardMaterial||o.material.map||worn.has(o.material)||o.material.emissive.getHex())return
  worn.add(o.material)
  o.material.onBeforeCompile=s=>{
   s.uniforms.wear={value:rock}
   s.vertexShader='varying vec3 coord;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoord=position;')
   s.fragmentShader='varying vec3 coord;uniform sampler2D wear;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec2 wUV=coord.xy+vec2(.37,.86)*coord.z;
     float grit=texture2D(wear,wUV*.45).r;
     float fine=texture2D(wear,wUV*2.4).r;
     diffuseColor.rgb*=clamp(.84+grit*.57+fine*.39,.8,1.18);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.155,.144),.16*(1.-smoothstep(.1,.95,coord.y))*clamp(grit*3.,0.,1.));
   `)
  }
 })
 rock.wrapT=rock.wrapS=T.RepeatWrapping
 let beacons=[glow(-11.36,4.22,-.46,1.25,0xff6b11),glow(-2.729,6.45,.883,1.1,0xff6b11),glow(10.1,2.65,3,3.45,0xffc489)]
 let ice=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({color:0x95c3da,roughness:.34,metalness:.18,flatShading:true,emissive:0x0c2535}),196)
 ice.castShadow=ice.receiveShadow=true;ice.frustumCulled=false;scene.add(ice)
 let d=new T.Object3D(),seeds=Array.from({length:196},()=>[random(),random(),random(),random()])
 let path
 scene.add(light.target)
 const facing=new V()
 let lastShadow=-2,lastConfig='',lastDeploy=-1
 function selectSite(moon){
  if((height.moon||null)===(moon||null))return
  height.select(moon)
  sky.userData.site(moon?.site)
  camera.far=moon?7200:1300
  camera.updateProjectionMatrix()
  for(const {root} of objects)root.visible=!moon
  equipment.visible=rack.visible=crew.suit.visible=!moon
  if(!moon){
   fill.intensity=.29;shadow.camera.right=0
  }
  renderer.shadowMap.needsUpdate=true
 }
 // A helmet lamp follows the operator on any unlit surface.
 const lamp=new T.SpotLight(0xe5f4ff,0,28,.61,.68,1.65)
 lamp.visible=false;scene.add(lamp,lamp.target)
 function draw(t,s,now){
  lamp.visible=false
  let localNight=0
  const o=s.o
  if(o?.moon)height.streetWear(o)
  updateWatch(o)
  const film=o&&o.landing>=0&&o.landing<26
  let car=(clv.visible?clv:crew.car).position,far=car.x*car.x+car.z*car.z>1550&&camera.position.distanceTo(car)<36
  if(o){
   const west=o.quarry&&Math.hypot(camera.position.x+55,camera.position.z+13)<28
   let x=film?30:west?-55:far?car.x:2,z=film?-23:west?-13:far?car.z:-3
   let size=film?18:west?20:far?24:42
   if(!film&&(o.moon||Math.hypot(camera.position.x,camera.position.z)>40)){
    // Track the visible ground rather than the camera footprint. A low
    // look angle at the depot can put the berth outside a 24 m shadow tile.
    const c=camera.position
    camera.getWorldDirection(facing)
    const along=clamp((c.y-height(c.x,c.z))/Math.max(.28,-facing.y),0,38)
    x=c.x+along*facing.x;z=c.z+along*facing.z
    size=clamp(20+along*.44,24,39)
    size=Math.round(size/4)*4
   }
   if(shadow.camera.right!==size||Math.hypot(light.target.position.x-x,light.target.position.z-z)>3){
    const y=height(x,z)
    light.target.position.set(x,y,z);light.position.set(x-62,y+26.66,z+21.7)
    Object.assign(shadow.camera,{left:-size,right:size,top:size*.83,bottom:-size*.83,far:155})
    shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true
   }
  }else if(shadow.camera.right!==26){
    light.target.position.set(0,0,0);light.position.set(-48,20.64,16.8)
    Object.assign(shadow.camera,{left:-26,right:26,top:19,bottom:-19,far:108});shadow.camera.updateProjectionMatrix()
    renderer.shadowMap.needsUpdate=true
  }
  ground.userData.daylight.value=1-s.shade
  trunks.visible=!o?.flow

  battery.visible=s.eva!==1&&(!o||s.eva===2)
  battery.position.set(...(s.eva===2?[2.33,.672,2.46]:[2.42,0,12.8]))
  battery.rotation.y=s.eva===2?0:-1.03
  powerGlow.visible=battery.visible
  powerGlow.position.copy(battery.position);powerGlow.position.y+=.32;powerGlow.position.z+=.24
  let config=[s.eva,s.builtB,s.builtP,s.solar,s.won,s.beltAge>1.2,s.pipeAge>1.2,s.deploy>=1,o?.buildings.length,o?.crew].join()
  if(config!==lastConfig||o&&(now-lastShadow>(soft?1:film?.06:.17))&&(film||o.flight||o.line?.motor||o.line?.beltKW||o.bots?.some(b=>b.rolling)||o.quarry?.kw||o.second?.route>=0||o.route>=0||Math.abs(o.moving||0)>.04)||now-lastShadow>(soft?6:.24)&&(s.dig||s.deploy<1&&s.solar||s.won&&s.hatchAge<2.6)){
   renderer.shadowMap.needsUpdate=true;lastShadow=now;lastConfig=config
  }
  miner.update(t,s.dig);plant.update(t,s.split);hab.update(t,s.oxygen/s.target,s.won&&!o?.refuge)
  belt.root.visible=s.builtB;pipe.root.visible=s.builtP
  belt.root.scale.x=.001+.999*smooth(s.beltAge/1.2);pipe.root.scale.x=.001+.999*smooth(s.pipeAge/1.2)
  light.intensity=4.75-s.shade*4.48
  scene.environmentIntensity=.46-s.shade*.16
  if(s.builtB)belt.update(t,s.belt)
  if(s.builtP)pipe.update(t,s.flow)
  if(lastDeploy!==s.deploy){a2.update(s.deploy);lastDeploy=s.deploy}
  crew.animate(t,s.won);beacons[0].visible=!!s.dig&&t%1<.4;beacons[1].visible=!!s.split&&t%.8<.4;beacons[2].visible=s.won
  let n=0
  function ore(x,y,z,k){
   for(let j=0;j<9;j++){
    let [u,v,w,q]=seeds[(k*9+j)%196],r=.092+.11*w
    d.position.set(x+(u-.5)*.43,y+r*.49+(j>6?.139:0),z+(v-.5)*.51)
    d.rotation.set(w*3,u*4,q);d.scale.set(r,r*.87,r);d.updateMatrix();ice.setMatrixAt(n++,d.matrix)
   }
  }
  s.cargo.forEach(o=>ore(-8.7+o.x,1.11,0,o.id))
  for(let i=0;i<s.bin;i++)ore(-9.42,1.16+Math.floor(i/2)*.27,-.26+i%2*.54,i)
  ice.visible=n>0;ice.count=n
  if(n)ice.instanceMatrix.needsUpdate=true
  if(o?.moon){
   const site=o.moon.site,sun=skyAt(site,o.t,o),p=camera.position
   // Ground samples the shadow field per fragment. Adapt reflective surfaces
   // around the operator only near the floor. The overview remains sunlit.
   ground.userData.daylight.value=sun.sun
   ground.userData.sunVector.value.set(Math.cos(sun.azimuth),Math.tan(sun.altitude),Math.sin(sun.azimuth))
   height.focus=[car,...o.layout.items,...o.buildings,...Object.values(o.motors?.units||{})]
   const darkness=trapDepth(site,p.x,p.z)*(1-smooth((p.y-height(p.x,p.z)-8)/90))
   const visibility=1-darkness
   localNight=1-sun.sun
   const dim=Math.max(localNight,darkness)
   if(dim>.01&&(camera.userData.suit||camera.userData.cargoLamp)){
    lamp.visible=true;lamp.intensity=(ultra?112:92)*dim
    lamp.position.set(.6,.14,-.45).applyQuaternion(camera.quaternion).add(p)
    lamp.target.position.set(0,-.16,-1).applyQuaternion(camera.quaternion).multiplyScalar(9).add(p)
   }
   const h=Math.min(1.25,sun.altitude*1.7)
   const r=72*Math.cos(h),q=light.target.position
   light.position.set(q.x+r*Math.cos(sun.azimuth),q.y+72*Math.sin(h),q.z+r*Math.sin(sun.azimuth))
   light.intensity=.006+visibility*(.15+4.59*sun.sun+.23*localNight)
   fill.intensity=.027+(.263+.105*localNight)*visibility
   scene.environmentIntensity=.016+(.277+.167*sun.sun)*visibility
   for(const {root} of objects)root.visible=false
   for(const b of beacons)b.visible=false
   ice.visible=battery.visible=powerGlow.visible=false
   if(now-lastShadow>(ultra?.075:.16)){renderer.shadowMap.needsUpdate=true;lastShadow=now}
  }
  sky.position.copy(camera.position)
  ground.userData.cull(camera,soft)
  path??=qualitySwitch(scene,ground,renderer)
  path.update();lights(o,localNight,light.target.position,renderer.domElement.height,now,ultra)
  const suit=world.surveySuit?.(camera.position)
  // Three clears its counters after shadow submission by default.
  // Count both passes so the live display and the trial include that work.
  renderer.info.autoReset=false;renderer.info.reset()
  renderer.render(scene,camera)
  if(suit)suit.visible=true
 }
 let cap=2,full=false,ultra=false
 const coarse=globalThis.matchMedia?.('(pointer: coarse)')
 function economy(mode){
  // Auto starts with full materials and can step down to native CSS
  // resolution, then Light. Only an explicit Full bypasses the touch cap.
  const auto=mode==='auto',lightweight=mode===true
  soft=auto?software:lightweight
  ultra=mode==='ultra'
  full=mode===null||ultra
  const res=ultra?4096:software?768:lightweight?1024:2048
  if(shadow.mapSize.x!==res){
   shadow.mapSize.setScalar(res)
   shadow.map?.dispose();shadow.map=null;renderer.shadowMap.needsUpdate=true
  }
  shadow.normalBias=ultra?.014:.021
  shadow.radius=ultra?1.04:1.32
  const aniso=ultra?Math.min(16,renderer.capabilities.getMaxAnisotropy()):4
  for(const tex of [detail,norm,rock,rockN])if(tex.anisotropy!==aniso){tex.anisotropy=aniso;tex.needsUpdate=true}
  cap=full||auto?2:lightweight?.55:1
  path??=qualitySwitch(scene,ground,renderer)
  path.apply(lightweight)
  resize()
 }
 function resize(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
  camera.aspect=w/h;camera.updateProjectionMatrix()
  // Keep CPU rasterization responsive on machines without WebGL hardware.
  const limit=software&&!full?Math.min(cap,.5,Math.sqrt(380000/(w*h))):cap
  const ratio=ultra?Math.min(devicePixelRatio,2,Math.sqrt(8400000/(w*h))):pixelRatio(w,h,devicePixelRatio,soft,limit,!full&&coarse?.matches)
  renderer.setDrawingBufferSize(w,h,ratio)
 }
 resize();window.addEventListener('resize',resize)
 const world={scene,camera,height,draw,selectSite,economy,software,get ultra(){return ultra},get soft(){return soft},objects,pickRoots,crew,clv,renderer,battery}
 return world
}
