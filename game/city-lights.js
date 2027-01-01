// A single linear light atlas for all fixed work lights. The map is sampled
// by the soil AND the metal, so grade changes, roofs and vehicles can pass
// through a pool of light. No per-fixture materials or forward light loop.
import * as T from 'three'
import {lampPower} from './light-level.js'
import {nodes,links} from './flow.js'
import {catalogue} from './layout.js'

const span=320,side=512,px=side/span
const amber=[1,.54,.18],warm=[1,.72,.40],cool=[.55,.81,1],cyan=[.21,.72,1],fire=[1,.19,.027]
const workshop=new Set(['smelter','bench','assembly','press','drill','miner','reactor','warehouse'])
export const litBays=new Set([...workshop,'lab','greenhouse','plant','refinery','exchange','water','port','tower','cell','well','tank','fuelTank','rack'])
// The lamps and the chart sample the same local breaker. Values are reduced
// to 32 steps to reject sub-frame noise in the pump controller.
export function nightLights(scene,height,mount=()=>null){
 const rgba=new Uint8Array(side*side*4),map=new T.DataTexture(rgba,side,side)
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
 const origin=new T.Vector3(),field={value:origin},atlas={value:map},screen={value:720}
 const shared=new WeakSet()
 function receive(m){
  if(!m?.isMeshStandardMaterial||shared.has(m))return
  shared.add(m);m.needsUpdate=true
  const prior=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'/local-field'
  m.onBeforeCompile=function(s,r){
   prior.call(this,s,r)
   s.uniforms.yardAtlas=atlas;s.uniforms.yardField=field
   s.fragmentShader='uniform sampler2D yardAtlas;uniform vec3 yardField;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   if(yardField.z>0.){
    vec3 yardPos=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec2 yardUV=(yardPos.xz-yardField.xy)/320.+.5;
    vec3 bounce=texture2D(yardAtlas,yardUV).rgb*yardField.z;
    vec3 yardNormal=normal*mat3(viewMatrix);
    float wrap=clamp(.66+.38*yardNormal.y+.18*yardNormal.x+.08*yardNormal.z,.15,1.);
    float edge=1.-smoothstep(.47,.50,max(abs(yardUV.x-.5),abs(yardUV.y-.5)));
    vec3 local=edge*bounce*wrap*(diffuseColor.rgb+.033)*(1.0+.28*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.));
    outgoingLight+=local/(1.+.71*max(local.r,max(local.g,local.b)));
   }
   #include <opaque_fragment>`)
  }
 }
 function visit(mesh){
  if(mesh.material)Array.isArray(mesh.material)?mesh.material.forEach(receive):receive(mesh.material)
 }
 // Soft camera scatter is restricted to luminous points. Depth testing
 // hides a source behind a machine. There is no cone of glowing air.
 const max=4096,geom=new T.BufferGeometry()
 const pos=new T.Float32BufferAttribute(new Float32Array(3*max),3),ink=new T.Float32BufferAttribute(new Float32Array(3*max),3),size=new T.Float32BufferAttribute(new Float32Array(max),1)
 geom.setAttribute('position',pos);geom.setAttribute('tint',ink);geom.setAttribute('size',size)
 const points=new T.Points(geom,new T.ShaderMaterial({
  uniforms:{viewport:screen,field},transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
  vertexShader:`attribute vec3 tint;attribute float size;uniform float viewport;uniform vec3 field;varying vec3 colour;
   void main(){vec4 a=modelViewMatrix*vec4(position,1.);float r=size*viewport*projectionMatrix[1][1]*.5/max(.1,-a.z);
    gl_Position=projectionMatrix*a;gl_PointSize=clamp(r,2.,109.);
    colour=tint*min(1.,r*.4)*field.z*.31;}`,
  fragmentShader:`varying vec3 colour;void main(){
    vec2 p=gl_PointCoord*2.-1.;float d=dot(p,p);
    float glow=1.7*exp(-148.*d)+.49*exp(-26.*d)+.129*exp(-5.*d);
    gl_FragColor=vec4(colour*glow,1.);}`
 }))
 points.name='Lunar streets • luminaires';points.frustumCulled=false;points.renderOrder=2;scene.add(points)
 let count=0,cache='',last=-1,owner,lit=new Map(),fade=new WeakMap()
 function dot(x,y,z,col,level,r){
  if(count>=max||!level)return
  pos.setXYZ(count,x,y,z);ink.setXYZ(count,col[0]*level,col[1]*level,col[2]*level);size.setX(count++,r)
 }
 function spot(x,z,r,col,strength){
  if(strength<=0)return
  const u=(x-origin.x)*px+side/2-.5,v=(z-origin.y)*px+side/2-.5,d=r*px,fall=1/(d*d)
  const x0=Math.max(0,Math.floor(u-d)),z0=Math.max(0,Math.floor(v-d)),x1=Math.min(side-1,u+d),z1=Math.min(side-1,v+d)
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
   const f=1-((i-u)**2+(j-v)**2)*fall
   if(f<=0)continue
   const s=f*f*f*strength*255,k=(j*side+i)*4
   rgba[k]=Math.min(255,rgba[k]+s*col[0]);rgba[k+1]=Math.min(255,rgba[k+1]+s*col[1]);rgba[k+2]=Math.min(255,rgba[k+2]+s*col[2])
  }
 }
 function fixture(b,l){
  const {x,z,kind}=b,spec=catalogue[kind]
  if(!spec||!l||Math.abs(x-origin.x)>190||Math.abs(z-origin.y)>190)return
  const {w,d}=spec,c=Math.cos(b.yaw||0),s=Math.sin(b.yaw||0)
  const point=(u,v)=>[x+c*u+s*v,z+c*v-s*u]
  // Read the actual levelled deck. The lamp must meet its housing on
  // slopes, and the habitat glazing follows its fitted model's transform.
  const installed=mount(b.id),grade=installed?.y??height(x,z)
  const habitat=kind==='home'||kind==='annex',port=kind==='pad'||kind==='port'
  const col=habitat||kind==='greenhouse'?warm:workshop.has(kind)?amber:cool
  if(port){
   const r=kind==='pad'?5.48:6.2
   for(let i=0;i<16;i++){
    const [a,b]=point(r*Math.sin(i*.392699),r*Math.cos(i*.392699))
    const t=i%4===0?warm:cyan
    spot(a,b,3,t,.29*l);dot(a,height(a,b)+(kind==='pad'?1.85:.37),b,t,1.3*l,3.8)
   }
   spot(x,z,12,cool,.23*l)
  }
  if(habitat){
   spot(x,z,12,warm,.24*l)
   for(const side of [-1,1]){
    for(const i of [-1,0,1]){
     const [a,b]=point(i*2.66,side*(kind==='home'?2.91:4.6))
     spot(a,b,4.7,warm,.37*l)

    }
   }
   if(kind==='home')for(let i=0;i<4;i++){
    const model=installed?.base.root.children[0]
    if(!model)continue
    const {position:p,scale:k}=model
    const [a,b]=point(p.x+k.x*(-.17+.84*i),p.z+k.z*2.23)
    dot(a,grade+p.y+k.y*2.82,b,warm,l,2.6)
   }
   for(const side of [-1,1]){
    const [a,b]=point(side*5.15,0)
    spot(a,b,7,amber,.51*l)
   }
  }
  if(litBays.has(kind)){
   const [u,v]=point(-.423*w,.448*d+.17)
   dot(u,grade+2.803,v,col,1.45*l,6.2)
   spot(u,v,4.8,col,.57*l)
   spot(u+.8*c+2.6*s,v-.8*s+2.6*c,8.35,col,.36*l)
   spot(x,z,Math.max(w,d)*.8+2,col,.135*l)
  }else if(['solar','farm','battery','relay'].includes(kind)){
   spot(x,z,5,cyan,.12*l)
  }
  if(kind==='smelter'&&b.rate>0){
   const [a,t]=point(1.97,.128)
   spot(a,t,6,fire,.85*l);dot(a,grade+1.06,t,fire,l,5)
  }
 }
 function raster(o,devices){
  count=0;rgba.fill(0)
  for(const {b} of devices)fixture(b,lit.get(b.id))
  // Low route lighting is tied to the endpoints and follows the actual
  // draped path. No shortcuts across the roof inside a bend or a tunnel.
  for(const line of links(o)){
   if(line.paused||!line.deck||line.mode==='power')continue
   const amount=Math.min(lit.get(line.from)||0,lit.get(line.to)||0)
   if(!amount)continue
   const path=line.deck,col=line.mode==='belt'?warm:cyan
   let step=3
   for(let i=1;i<path.length;i++){
    const [x,z,y]=path[i-1],[a,b,h]=path[i],len=Math.hypot(a-x,b-z)
    for(;step<len;step+=7.8){
     const u=step/len,xx=x+(a-x)*u,zz=z+(b-z)*u,rise=y+(h-y)*u
     if(rise<0||Math.abs(xx-origin.x)>165||Math.abs(zz-origin.y)>165)continue
     spot(xx,zz,2.9,col,.084*amount)
     dot(xx,height(xx,zz)+rise+.21,zz,col,.89*amount,2.25)
    }
    step-=len
   }
  }
  for(const attr of [pos,ink,size]){attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);attr.needsUpdate=true}
  geom.setDrawRange(0,count);map.needsUpdate=true
 }
 let scan=-1
 return (o,moonlight,anchor,pixels,now,ultra)=>{
  points.visible=false;origin.z=0
  if(!o?.moon||!o.flow)return
  // Install receivers at load, including daylight. A sunset should never
  // have to compile the whole colony again. Pick up streamed models too.
  if(now<scan||now-scan>.125){scene.traverseVisible(visit);scan=now}
  if(moonlight<.003)return
  const x=Math.round(anchor.x/40)*40,z=Math.round(anchor.z/40)*40
  screen.value=pixels
  if(o!==owner||now-last>.12||x!==origin.x||z!==origin.y||now<last){
   const devices=nodes(o)
   let key=x+'|'+z+'|'+o.flow.rev+'|'+o.layout.rev+'|'
   lit.clear()
   for(const {b} of devices){
    const level=lampPower(o,b),prev=fade.get(b)
    const gain=owner!==o||prev==null||now<last?1:Math.min(1,(now-last)*(3+Math.abs(b.x%4)))
    const current=gain===1?level:prev+(level-prev)*gain
    fade.set(b,current)
    const value=Math.round(current*32)
    lit.set(b.id,value/32);key+=String.fromCharCode(40+value)
   }
   if(cache!==key||owner!==o){
    cache=key;owner=o;origin.set(x,z,0)
    raster(o,devices)
   }
   last=now
  }
  origin.z=moonlight*(ultra?3.65:3.25)
  points.visible=count>0
 }
}
