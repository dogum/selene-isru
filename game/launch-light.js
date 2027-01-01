// Broadcast optics only. Plate positions and the lens both use surveyed
// metres. The limb uses the spacecraft's full distance, not its scene LOD.
import * as T from 'three'
import {lampPower} from './light-level.js'
import {R} from './flight.js'

const {sin,cos,min,max,PI}=Math
const home=b=>b.kind==='home'||b.kind==='annex'
const hot=b=>b.kind==='smelter'&&b.rate>0
function sites(o,emit){
 for(const list of [o.buildings,o.layout?.items])if(list)for(const b of list){
  if(!Number.isFinite(b.x+b.z))continue
  const level=lampPower(o,b)
  if(level>.025)emit(b,level)
 }
}

// The tiny globe on the flight patch doubles as a north-up telemetry
// repeater. This remains visible when the local horizon hides the pad.
// Quantised positions keep DOM changes infrequent and centre the town,
// so one remote mine doesn't shrink the rest of the settlement to a dot.
export function flightPatch(o,pad){
 const center=o.layout?.items?.find(home)||pad
 let amber='',white=''
 sites(o,b=>{
  const x=45+(b.x-center.x)*.174,z=45+(b.z-center.z)*.174
  if((x-45)**2+(z-45)**2>24**2)return
  const dot='M'+x.toFixed(1)+' '+z.toFixed(1)+'h.5'
  if(home(b)||hot(b))amber+=dot
  else white+=dot
 })
 return white||amber?'<g stroke-linecap="round"><title>Home grid · live lights</title>'+
  '<path d="'+white+'" stroke="#78dcff" stroke-width="1.4"/>'+
  '<path d="'+amber+'" stroke="#ffc060" stroke-width="2.3"/></g>':''
}

// Each lamp lies on the same sphere as the ray-intersection shader.
// Distance is compressed along the ray only for the renderer depth test.
// Fade at the tangent. A settlement never shines through the far side.
export function groundLights(parent){
 const geometry=new T.BufferGeometry(),gain={value:1}
 const material=new T.ShaderMaterial({
  uniforms:{gain},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`attribute vec4 lamp;
   uniform float gain;
   varying vec4 light;
   void main(){
    vec3 p=mat3(viewMatrix)*position;
    gl_Position=projectionMatrix*vec4(p,1.);
    gl_PointSize=gain*lamp.w;
    light=lamp;
   }`,
  fragmentShader:`varying vec4 light;
   void main(){
    vec2 d=2.*gl_PointCoord-1.;
    float s=dot(d,d);
    if(s>=1.)discard;
    float a=exp(-s*90.)+.17*exp(-s*8.)+.035*(1.-s);
    gl_FragColor=vec4(light.rgb,a);
   }`
 })
 const points=new T.Points(geometry,material)
 points.name='Orbital pass • settlement lights'
 points.frustumCulled=false;points.renderOrder=-8;parent.add(points)
 return function update(o,foot,camera){
  const eye=R+foot.y,cut=R/eye
  points.visible=false
  if(foot.y<620||cos(max(0,Math.abs(foot.x)-3000)/R)<cut)return
  const count=(o.buildings?.length||0)+(o.layout?.items?.length||0)
  if(!geometry.attributes.position||geometry.attributes.position.count<count){
   geometry.dispose()
   geometry.setAttribute('position',new T.BufferAttribute(new Float32Array((count+24)*3),3))
   geometry.setAttribute('lamp',new T.BufferAttribute(new Float32Array((count+24)*4),4))
  }
  const {position,lamp}=geometry.attributes
  const far=Math.min(camera.far*.75,650)
  let n=0
  sites(o,(b,power)=>{
   const lon=(b.x-foot.x)/R,lat=(b.z-foot.z)/R
   const horizon=eye*cos(lon)*cos(lat)-R
   if(horizon<=0)return
   const x=R*sin(lon)*cos(lat),y=R*cos(lon)*cos(lat)-eye,z=R*sin(lat)
   const k=far/Math.hypot(x,y,z)
   position.setXYZ(n,x*k,y*k,z*k)
   const intensity=power*min(1,horizon/1800,(foot.y-620)/450)
   const warm=home(b)||hot(b)
   lamp.setXYZW(n++,intensity*(warm?1.4:.39),intensity*.83,intensity*(warm?.34:1.18),warm?1.5:1)
  })
  if(!n)return
  // A lamp at true angular size would be smaller than one pixel.
  // Its optical halo stays visible while the centre follows the ground.
  gain.value=min(24,max(12,120000/foot.y))
  geometry.setDrawRange(0,n)
  lamp.needsUpdate=position.needsUpdate=true
  points.visible=true
 }
}

// Continuous ballistic streaks beyond the pad lip. A single draw for all
// grains. UV age curves the ribbon under lunar gravity without wind,
// suspended smoke, per-frame buffer uploads or terrain probes.
export function padDust(parent){
 const grainCount=1900,geometry=new T.BufferGeometry()
 const strips=4,coords=[],seed=[],faces=[]
 let state=811
 function rnd(){state=(1664525*state+1013904223)>>>0;return state/4294967296}
 for(let i=0;i<grainCount;i++){
  const angle=i*2.39996323,dx=cos(angle),dz=sin(angle)
  const speed=7+14*rnd(),v=.22+rnd()**2*1.24,delay=rnd(),width=.023+.21*rnd()**4
  for(let j=0;j<=strips;j++){
   const k=coords.length/3
   for(const s of [-1,1]){
    coords.push(dx,j/strips,dz)
    seed.push(speed,v,delay,s*width)
   }
   if(j)faces.push(k-2,k-1,k,k,k-1,k+1)
  }
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
 geometry.setAttribute('grain',new T.Float32BufferAttribute(seed,4))
 geometry.setIndex(faces)
 const uniforms={age:{value:0},power:{value:1}}
 const mat=new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,depthWrite:false,transparent:true,
  vertexShader:`uniform float age,power;
   attribute vec4 grain;
   varying vec3 dust;
   void main(){
    float period=1.3+grain.y*.55;
    float u=mod(age-grain.z*period,period);
    float t=max(.0,u-position.y*(.041+abs(grain.w)*1.19));
    float r=5.74+grain.x*t;
    vec2 tangent=vec2(-position.z,position.x);
    vec2 xz=r*position.xz+tangent*grain.w*(1.+.5*t);
    float h=.012+grain.y*t-.81*t*t;
    // First release moves outwards from the edge of the sealed deck.
    float emitting=step(u,age)*smoothstep(.0,.07,u);
    float fade=1.-smoothstep(.6,1.,u/period);
    dust=vec3(sign(grain.w),position.y,power*fade*emitting);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(xz.x,h,xz.y,1.);
   }`,
  fragmentShader:`varying vec3 dust;
   void main(){
    float a=(1.-abs(dust.x))*sin(3.14159*dust.y)*dust.z;
    gl_FragColor=vec4(mix(vec3(.94,.84,.72),vec3(.64,.76,.95),dust.y),.61*a);
   }`
 })
 mat.forceSinglePass=true
 const grains=new T.Mesh(geometry,mat)
 grains.name='Pad ejecta • ballistic sheet'
 grains.frustumCulled=false;grains.visible=false;parent.add(grains)
 return (age,power,world)=>{
  grains.visible=power>.002
  uniforms.age.value=age;uniforms.power.value=power
  geometry.setDrawRange(0,(world.ultra?grainCount:world.soft?360:1040)*strips*6)
 }
}
