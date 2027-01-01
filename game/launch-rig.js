// Orbital vehicles use the same metres, deck and lighting as the factory.
// Nothing in this file advances time or changes pad stock or flight state.
import * as T from 'three'
import {weld} from './frontier.js'
import {groundLights,padDust} from './launch-light.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp,smooth} from './assets.js'
const {min,max,cos,sin,PI,hypot,abs}=Math, tau=2*PI, V=T.Vector3
const chalk=0xeae9e0,alloy=0x969ea5,carbon=0x151820,steel=0x393f47,black=0x050a10,
 foil=0xc68a39,amber=0xff8721,blue=0x1b5b88,windowBlue=0x15354c,teal=0x70efff
const sides=[-1,1]
function group(name,parent){const g=new T.Group();g.name=name;parent?.add(g);return g}
function dispose(root){
 const resources=new Set()
 root.traverse(m=>{if(m.isMesh||m.isPoints)for(const r of [m.geometry,m.material,m.material.map])if(r)resources.add(r)})
 for(const r of resources)r.dispose()
 root.removeFromParent()
}
function shop(name,parent){
 const root=group(name,parent),{box:B,strut:S,add,finish}=weld(root)
 const C=(c,x,y,z,r,h,rt=r,n=24,lit=false)=>add(new T.CylinderGeometry(rt,r,h,n),c,[x,y,z],null,lit)
 const R=(c,y,r,h,rt=r)=>C(c,0,y,0,r,h,rt,40)
 const disk=(c,x,y,z,r,h)=>add(new T.CylinderGeometry(r,r,h,24),c,[x,y,z],[PI/2,0,0])
 return {root,B,C,R,S,disk,add,finish(){finish();return root}}
}
// Hydrolox exhaust, three axial profiles per bell. Positions are measured
// from the nozzle plane so the jet never moves away from it at low throttle.
function exhaust(root,bells){
 const layers=[]
 for(const [c,r,h,w,a] of [[0xd8ffff,.12,1.6,.24,.92],[0x81ceff,.21,3.4,.65,.55],[0x5479fc,.28,6.6,1.65,.27]]){
  for(const [x,z] of bells){
   const g=new T.CylinderGeometry(r,w,h,14,9,true).translate(x,-h/2,z),p=g.attributes.position
   const rgba=new Float32Array(p.count*4),color=new T.Color(c)
   for(let i=0;i<p.count;i++)rgba.set([color.r,color.g,color.b,a*(1+p.getY(i)/h)**2.4],i*4)
   g.setAttribute('color',new T.BufferAttribute(rgba,4));layers.push(g)
  }
 }
 const m=new T.Mesh(mergeGeometries(layers),new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}))
 layers.forEach(g=>g.dispose());root.add(m);m.name='Vacuum exhaust';m.position.y=.29;m.visible=false
 return m
}
function propulsion(root,count){
 const {B,C,R,S,add,finish}=shop('Thrust frame',root),bells=[]
 R(steel,.96,.62,.23,.685);R(black,.83,.61,.08);R(alloy,.995,.685,.033)
 for(let i=0;i<count;i++){
  const a=tau*i/count+(count===4?PI/4:0),r=count===1?0:.409,x=r*cos(a),z=r*sin(a)
  bells.push([x,z])
  C(black,x,.316,z,.243,.046,.236);C(steel,x,.484,z,.239,.314,.091)
  for(let j=0;j<5;j++)C(j===0?foil:carbon,x,.329+j*.045,z,.244-j*.021,.014)
  C(foil,x,.674,z,.115,.098);C(alloy,x,.76,z,.167,.092)
  add(new T.TorusGeometry(.111,.019,6,20),alloy,[x,.697,z],[PI/2,0,0])
  for(const s of sides)S(alloy,[x+s*.089,.56,z+.093],[x+s*.115,.851,z+.135],.023)
 }
 for(let i=0;i<12;i++){
  const a=tau*i/12
  B(i%3?alloy:amber,[.642*sin(a),.878,.642*cos(a)],[.118,.113,.088],[0,a,0])
 }
 finish();return exhaust(root,bells)
}
function gear(root){
 const {C,S,B,finish}=shop('Landing gear',root)
 for(const i of sides)for(const j of sides){
  const x=i*1.14,z=j*1.14
  C(carbon,x,.041,z,.268,.078,.207);C(foil,x,.099,z,.189,.05,.069)
  const from=[x,.113,z],to=[.44*i,1.46,.44*j]
  S(steel,from,to,.071);S(alloy,[.924*i,.531,.924*j],to,.076)
  S(amber,[.728*i,.905,.728*j],to,.081)
  for(const edge of [[.58*i,.915,.071*j],[.071*i,.915,.58*j]])S(steel,from,edge,.034)
  B(alloy,to,[.19,.169,.169]);C(black,x,.159,z,.079,.128)
 }
 finish()
}
function barrel(root,n,upper){
 const {R,C,S,B,add,finish}=shop('Tank section '+(n+1),root)
 R(chalk,.233,.651,.44);R(carbon,.028,.668,.052);R(alloy,.429,.664,.042)
 R(n===0?amber:upper?blue:steel,.073,.657,.044)
 for(let i=0;i<12;i++){
  const a=tau*i/12,x=sin(a),z=cos(a)
  if(i%3===0){
   C(steel,.685*x,.225,.685*z,.026,.45,.026,10)
   C(alloy,.685*x,.255,.685*z,.04,.074,.04,10)
  }else B(alloy,[.65*x,.243,.65*z],[.021,.329,.019],[0,a,0])
  B(i%4===0?amber:carbon,[.653*x,.362,.653*z],[.062,.048,.022],[0,a,0])
 }
 // Forward feed set and insulated joints.
 for(const s of sides){
  S(steel,[.525*s,0,.435],[.525*s,.451,.435],.035)
  B(black,[.525*s,.099,.436],[.102,.088,.107],[0,.88*s,0])
  B(alloy,[.525*s,.099,.436],[.105,.034,.11],[0,.88*s,0])
 }
 if(!n){
  B(carbon,[0,.236,.655],[.321,.127,.027])
  for(let j=0;j<9;j++)B(chalk,[(j-4)*.027,.237,.673],[j%3?.01:.019,j%4?.064:.082,.006])
  add(new T.SphereGeometry(.055,10,6),amber,[.322,.273,.574])
 }
 return finish()
}
function cabin(parent){
 const {R,C,S,B,disk,add,finish}=shop('Pressure cabin',parent)
 R(carbon,.09,.697,.18,.831);R(amber,.187,.839,.063);R(chalk,.42,.836,.41,.861)
 R(black,.934,.864,.65,.711);R(chalk,1.316,.746,.17,.607);R(steel,1.423,.57,.069)
 R(chalk,1.507,.497,.126,.381);R(black,1.587,.397,.06)
 for(let i=0;i<12;i++){
  const a=i*tau/12,x=sin(a),z=cos(a),at=(r,y)=>[r*x,y,r*z]
  S(alloy,at(.863,.621),at(.724,1.221),.038)
  const b=a+PI/12
  const face=(c,r,y,w,h,d,lit=false)=>add(new T.BoxGeometry(w,h,d).rotateX(-.23).rotateY(b),c,[r*sin(b),y,r*cos(b)],null,lit)
  face(i%4===0?windowBlue:0x071724,.795,.912,.346,.44,.057)
  face(0x527185,.779,1.115,.297,.021,.057)
  face(i%3?steel:amber,.863,.536,.291,.078,.048)
  B(i%3?alloy:carbon,at(.84,.372),[.044,.255,.023],[0,a,0])
  if(i%3===0)B(teal,at(.862,.537),[.092,.022,.039],[0,a,0],true)
 }
 // Forward docking target, inspection hatch and wraparound handrails.
 for(const s of sides){
  C(carbon,.467*s,1.383,0,.076,.164)
  C(alloy,.467*s,1.662,0,.012,.412)
  C(s===1?amber:teal,.467*s,1.864,0,.026,.045,.026,8,true)
  S(alloy,[.319*s,.235,.809],[.319*s,.595,.809],.029)
  for(const y of [.235,.595])S(steel,[.319*s,y,.809],[.319*s,y,.699],.028)
 }
 disk(steel,0,.403,.862,.201,.104);disk(black,0,.403,.927,.166,.042);disk(alloy,0,.403,.96,.119,.045)
 for(let i=0;i<8;i++)disk(chalk,.136*sin(PI*i/4),.403+.136*cos(PI*i/4),.953,.012,.021)
 return finish()
}
function cargobox(parent,height,offset){
 const {B,C,R,S,finish}=shop('Payload cradle',parent)
 R(carbon,.042,.637,.084)
 const u=.63*offset
 B(steel,[u,height/2,0],[.931,height,.931])
 B(foil,[u,height/2,0],[.962,height*.86,.962])
 for(const s of sides){
  B(steel,[u+.336*s,height/2,0],[.058,height+.032,1.016])
  C(amber,.482*s,height/2,.431,.042,height+.056)
  S(alloy,[.519*s,.016,.319],[.42*s,height-.015,-.41],.026)
 }
 R(alloy,height,.63,.06)
 return finish()
}
function receiver(parent,guidance,capsule){
 const {R,S,C,B,finish}=shop(guidance?'Flight computer':'Nose cap',parent)
 R(steel,.025,.667,.05)
 if(guidance){
  R(black,.165,.645,.24);R(blue,.228,.652,.048)
  for(let i=0;i<16;i++){
   const a=i*tau/16
   B(i%3?teal:amber,[.649*sin(a),.118,.649*cos(a)],[.106,.035,.022],[0,a,0],true)
  }
  S(alloy,[-.651,.142,0],[-.879,.397,0],.019);C(amber,-.879,.423,0,.029,.063)
 }
 if(!capsule){
  const y=guidance?.285:.05
  R(chalk,y+.29,.644,.58,.237);R(steel,y+.63,.235,.112,.128);R(black,y+.713,.115,.077,.071)
 }
 return finish()
}
function coupler(parent){
 const {R,S,finish}=shop('Separation ring',parent)
 R(carbon,.11,.632,.22);R(amber,.221,.647,.052)
 for(let i=0;i<16;i++){
  const a=i*PI/8
  for(const d of sides)S(alloy,[.644*sin(a),.008,.644*cos(a)],[.644*sin(a+d*.18),.2,.644*cos(a+d*.18)],.018)
 }
 return finish()
}
function ghostInk(){
 return new T.ShaderMaterial({transparent:true,depthWrite:true,vertexColors:true,
  vertexShader:`varying vec3 lit;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    vec3 n=normalize(normalMatrix*normal);
    float edge=pow(1.-max(0.,dot(n,normalize(-p.xyz))),2.);
    lit=vec3(.083,.76,1.)*(.1+.48*color.r+.65*edge);
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`varying vec3 lit;
   void main(){
    gl_FragColor=vec4(lit,.73+.09*sin(gl_FragCoord.y*1.59));
    #include <colorspace_fragment>
   }`})
}
export function makeShip(d){
 const root=group('Selene • orbital stack'),modules=[],stages=[],ink=ghostInk()
 let y=0,upperBase=0,legs=null,separated=null,previous=0
 function section(m,dy){
  const materials=[]
  m.position.y=y
  m.traverse(v=>{if(v.isMesh){v.userData.heroDetail=true;if(v.name!=='Vacuum exhaust')materials.push([v,v.material,v.castShadow])}})
  modules.push({m,materials,slot:y});y+=dy
 }
 for(let i=0;i<d.stages;i++){
  const last=i===d.stages-1,n=d.stages===1?d.tanks:last?2:d.tanks-2
  if(i)upperBase=y
  const stage=group(i?'Upper stage':'Main stage',root)
  const mount=group('Mount',stage),jet=propulsion(mount,i?1:d.engines-i-d.stages+1)
  mount.position.x=-.21*d.offset
  stages.push({stage,jet})
  section(mount,1.073)
  if(d.legs&&last){legs=group('Legs',stage);gear(legs);y-=1.073;section(legs,1.073)}
  for(let j=0;j<n;j++)section(barrel(stage,j,!!i),.45)
  if(!last)section(coupler(stage),.273)
  else{
   if(d.cargo){const h=.2+.067*d.cargo;section(cargobox(stage,h,0),h+.022)}
   section(receiver(stage,d.guidance,d.cabin),+d.guidance*.235+.05+(d.cabin?0:.752))
   if(d.cabin)section(cabin(stage),1.865)
  }
 }
 const beam=new T.Mesh(new T.TorusGeometry(1.242,.018,6,48),new T.MeshBasicMaterial({color:teal,transparent:true,toneMapped:false,depthWrite:false,blending:T.AdditiveBlending}))
 beam.name='Weld scan';beam.rotation.x=PI/2;root.add(beam)
 let hadPreview=false
 return {root,height:y,upperBase,pose(progress,preview,f,burn,t){
  const second=f?.stage===2,step=progress*modules.length
  if(second&&previous===1)separated=f.t
  if(!second)separated=null
  previous=f?.stage||0
  for(const [j,{m,materials,slot}] of modules.entries()){
   const u=smooth(step-j),ghost=preview&&u===0
   m.visible=ghost||u>0
   if(ghost||hadPreview)for(const [v,mat,shadow] of materials){v.material=ghost?ink:mat;v.castShadow=!ghost&&shadow}
   m.position.y=slot+(ghost?0:(1-u)*.61)
   m.scale.setScalar(ghost?1:.15+.85*u)
  }
  hadPreview=preview
  beam.visible=progress>0&&progress<1
  if(beam.visible)beam.position.y=modules[min(modules.length-1,Math.floor(step))].slot+.28+.25*cos(t*6)
  if(legs&&d.stages===2)legs.scale.setScalar(second?1:.72)
  const age=separated===null?99:f.t-separated
  for(const [i,{stage,jet}] of stages.entries()){
   const dropped=second&&!i
   stage.visible=!dropped||age<5
   stage.position.y=dropped?-age*(1.7+age*.8):second?-upperBase:0
   stage.rotation.z=dropped?age*.14:0
   jet.visible=burn>0&&i===+second
   if(jet.visible){jet.scale.y=(.28+.72*burn)*(.993+.025*sin(t*51));jet.material.opacity=.19+.81*burn}
  }
 },dispose(){
  for(const {materials} of modules)for(const [v,mat] of materials)v.material=mat
  ink.dispose();dispose(root)
 }}
}
// A compact pallet tractor. Leave the player's drivable utility rig alone.
function tug(){
 const {root,B,C,S,disk,finish}=shop('Pad • orbital freight')
 B(carbon,[0,.347,0],[1.148,.331,2.279]);B(alloy,[0,.557,0],[1.357,.11,2.47])
 B(steel,[0,.79,.93],[1.316,.401,.676]);B(chalk,[0,1.017,.912],[1.264,.081,.738]);B(black,[0,.878,1.277],[1.099,.156,.067])
 B(amber,[0,.728,1.269],[1.304,.064,.071]);C(black,0,1.209,.881,.096,.301)
 disk(steel,0,1.33,.89,.131,.184);disk(black,0,1.33,1.009,.082,.066)
 for(const s of sides){
  S(steel,[.52*s,1.031,.862],[.52*s,1.586,.862],.022)
  C(amber,.52*s,1.601,.862,.048,.074,.048,8,true)
  for(let i=0;i<4;i++)B(teal,[s*(.42-i*.078),.883,1.314],[.059,.064,.01],null,true)
  B(amber,[s*.661,.673,-.401],[.047,.129,1.612])
 }
 finish()
 const wheels=[]
 const k=shop('Tread')
 k.disk(black,0,0,0,.293,.197);k.disk(alloy,0,0,0,.207,.206);k.disk(steel,0,0,0,.168,.229);k.disk(amber,0,0,0,.082,.247)
 for(let i=0;i<20;i++){
  const t=i*tau/20;k.B(carbon,[.288*sin(t),.288*cos(t),0],[.054,.027,.207],[0,0,-t])
 }
 const wheel=k.finish()
 for(const x of [-.629,.629])for(const z of [-.866,-.344,.884]){
  const m=wheel.clone();m.rotation.y=PI/2;m.position.set(x,.299,z);wheels.push(m);root.add(m)
 }
 const payload=shop('Payload',root)
 payload.B(chalk,[0,.996,-.33],[1.182,.751,1.612])
 payload.B(steel,[0,1.062,-.33],[1.194,.127,1.655])
 for(const z of [-.943,.213])payload.B(amber,[0,1,-.33+z+.34],[1.202,.79,.107])
 payload.finish()
 let distance=0
 return {root,move(h,t){
  const {x,z,yaw=0}=t,s=sin(yaw),c=cos(yaw)
  distance+=hypot(root.position.x-x,root.position.z-z)
  for(const w of wheels)w.rotation.z=-distance/.3
  const fore=h(x+s,z+c),aft=h(x-s,z-c)
  const lean=(h(x+.629*c,z-.629*s)-h(x-.629*c,z+.629*s))/1.258
  root.rotation.set(Math.atan((aft-fore)/2),yaw,Math.atan(lean),'YXZ')
  root.position.set(x,(fore+aft)*.5,z)
  payload.root.visible=!!t.load&&Object.values(t.load).some(v=>v>0)
 }}
}
// From the ground the existing 1.1 km survey is the foreground. Farther
// out, trace the actual lunar limb against the sky. The remote surface is
// seeded art, not a new resource map. Bake a periodic crater normal field
// once per scene to keep the flight shader cheap on integrated GPUs.
function relief(){
 const n=512,h=new Float32Array(n*n),p=new Uint8Array(4*n*n)
 const at=(x,y)=>(x&511)+((y&511)<<9)
 let seed=3718
 const rnd=()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}
 for(let i=0;i<h.length;i++)h[i]=.09*rnd()
 for(let i=0;i<3000;i++){
  const x=n*rnd(),y=n*rnd(),r=1.1+32*(1-i/3000)**31+4*rnd()**3,j=r*1.63,gain=.42+.65*rnd()
  for(let v=Math.floor(y-j);v<y+j;v++)for(let u=Math.floor(x-j);u<x+j;u++){
   const d=Math.sqrt((x-u)**2+(y-v)**2)/r
   if(d>=1.63)continue
   const bowl=d<1?-.53+.67*d*d:.14*(1.63-d)**3*4
   h[at(u,v)]+=gain*r*bowl
  }
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=at(x,y),dx=h[at(x-1,y)]-h[at(x+1,y)],dz=h[at(x,y-1)]-h[at(x,y+1)]
  p[i*4]=128+clamp(dx*58,-127,127);p[i*4+1]=128+clamp(dz*58,-127,127)
  p[i*4+2]=clamp(157+7*h[i]+31*rnd(),26,255);p[i*4+3]=255
 }
 const map=new T.DataTexture(p,n,n,T.RGBAFormat)
 map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true
 map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true
 return map
}
function orbitalLimb(scene){
 const uniforms={craters:{value:relief()},foot:{value:new V()},sun:{value:1}}
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
  vertexShader:`varying vec3 ray;
   void main(){
    // Invert the asymmetric lens used with the flight dock open.
    vec2 uv=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    ray=vec3(uv,-1.)*mat3(viewMatrix);
    gl_Position=vec4(position.xy,0.,1.);
   }`,fragmentShader:`varying vec3 ray;
   uniform sampler2D craters;
   uniform vec3 foot;
   uniform float sun;
   uniform mat4 projectionMatrix;
   void main(){
    vec3 d=normalize(ray);
    const float radius=1737400.;
    float H=max(foot.y,1.);
    float a=-(radius+H)*d.y;
    float b=H*(2.*radius+H);
    if(a<=0.||a*a<b)discard;
    float t=b/(a+sqrt(a*a-b));
    vec3 p=d*t;
    float distanceFromBase=max(length(p.xz+foot.xz),H-210.);
    if(distanceFromBase<235.)discard;
    vec3 up=normalize(vec3(p.x,radius+H+p.y,p.z));
    vec2 m=vec2(foot.x+atan(up.x,up.y)*radius,foot.z+asin(up.z)*radius);
    // Integer tiles per circumference keep the texture phase continuous
    // when signed downrange wraps at the antipode.
    vec2 uv=m/10916406.;
    vec3 a0=texture2D(craters,uv*34.).rgb;
    vec3 a1=texture2D(craters,uv*151.+.352).rgb;
    vec3 a2=texture2D(craters,uv*740.+.163).rgb;
    vec3 a3=texture2D(craters,uv*3401.+.658).rgb;
    vec3 a4=texture2D(craters,uv*14701.+.162).rgb;
    float loft=smoothstep(2000.,15000.,t);
    vec3 detail=mix(a2,a0,loft)*.8+mix(a3,a1,loft)+mix(a4,a2,loft)*.58;
    vec2 gradient=(detail.rg-vec2(.502)*2.38)*1.75;
    vec3 n=normalize(up+vec3(gradient.x,0.,gradient.y));
    float k=max(dot(n,normalize(vec3(-1.,.364,.32))),0.);
    float tint=smoothstep(0.,.02,a*a/b-1.);
    vec3 rock=vec3(.227,.219,.216)*(k*sun+.032)*(detail.b*.64);
    vec3 color=rock*vec3(1.,1.,1.09)*mix(.51,1.,tint);
    gl_FragColor=vec4(color,smoothstep(235.,497.,distanceFromBase));
    // Feather the perimeter of the foreground plate. Keep the real
    // spacecraft, solar arrays and distant beacons in front of the limb.
    float depth=clamp((t-49.)/length(ray),55.,724.);
    gl_FragDepth=.5+.5*(-projectionMatrix[2][2]+projectionMatrix[3][2]/depth);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`})
 const m=new T.Mesh(new T.PlaneGeometry(2,2),mat);m.name='Moon • horizon'
 m.frustumCulled=false;m.renderOrder=-9;scene.add(m)
 m.userData.lights=groundLights(m)
 return m
}
// The flight deck is camera mounted, so sightlines still use the actual
// surface, exhaust lighting and motion outside the windows.
function cockpit(scene){
 const {root,B,S,disk,finish}=shop('Capsule • flight deck',scene)
 for(const s of sides){
  B(carbon,[s*.954,0,0],[.119,2.11,.124])
  B(steel,[s*.896,.1,.038],[.025,2.024,.043])
  B(alloy,[s*.893,.1,.066],[.014,2.023,.025])
  B(black,[s*.608,-.965,.026],[.8,.179,.103])
  for(let i=0;i<11;i++)disk(alloy,s*.932,i*.166-.82,.066,.015,.017)
  S(carbon,[s*.377,1.04,-.06],[s*.9,.7,-.06],.046)
  S(alloy,[s*.346,1.044,-.016],[s*.9,.681,-.016],.019)
  S(amber,[s*.884,-.59,.051],[s*.968,-.123,.065],.017)
  for(let j=0;j<6;j++){
   const x=s*(.493+j*.057)
   B(j===2?amber:steel,[x,-.921,.056],[.042,.09,.105]);B(j%3?teal:amber,[x,-.853,.067],[.03,.015,.012],null,true)
  }
 }
 B(carbon,[0,.967,0],[1.903,.084,.071]);B(black,[0,-.932,.032],[1.09,.189,.062])
 B(steel,[0,-.873,.077],[.877,.225,.108]);B(black,[0,-.854,.156],[.819,.178,.081])
 for(let j=-9;j<=9;j++)B(alloy,[j*.04,-.847,.201],[.004,j%3?.018:.032,.014])
 finish()
 const bars=[]
 for(const [i,c] of [teal,amber].entries()){
  const m=new T.Mesh(new T.BoxGeometry(.647,.029,.011).translate(.323,0,0),new T.MeshBasicMaterial({color:c,toneMapped:false}))
  m.position.set(-.324,-.878+i*.078,.202);root.add(m);bars.push(m)
 }
 root.traverse(m=>{m.castShadow=m.receiveShadow=false})
 const hatch=shop('Hab 01 • observation port',scene)
 // Recessed pressure seal, two concentric flanges and the eight red
 // witness tabs echo the real end caps of Hab 01. Keep the middle clear.
 const band=(r0,r1,z,c)=>hatch.add(new T.RingGeometry(r0,r1,84),c,[0,0,z])
 band(1.008,1.54,0,black);band(1.023,1.198,.005,steel)
 band(1.037,1.044,.013,alloy);band(1.058,1.147,.021,chalk)
 band(1.172,1.183,.025,alloy);band(1.231,1.327,.029,steel)
 for(let i=0;i<64;i++){
  const a=tau*i/64,u=cos(a),v=sin(a)
  if(i%8===0)hatch.B(0xc54a26,[1.103*u,1.103*v,.028],[.115,.069,.026],[0,0,a])
  hatch.disk(carbon,1.102*u,1.102*v,.043,.015,.012)
  hatch.disk(alloy,1.102*u,1.102*v,.056,.009,.014)
  if(i%4===0)hatch.B(amber,[1.027*u,1.027*v,.04],[.017,.008,.011],[0,0,a],true)
 }
 const port=hatch.finish()
 port.traverse(m=>{m.castShadow=m.receiveShadow=false})
 return {root,bars,port}
}
function flash(){
 const root=group('Exhaust wash')
 const g=new T.CircleGeometry(5,36).rotateX(-PI/2)
 // A soft reflection across the deck and a separate fan of ballistic grit.
 const patch=new T.Mesh(g,new T.ShaderMaterial({
  uniforms:{power:{value:1}},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`varying vec2 r;
   void main(){r=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float power;varying vec2 r;
   void main(){
    float x=length(r);
    float spokes=.16*cos(16.*atan(r.x,r.y))+1.;
    float flash=2.2*pow(1.-min(1.,x),3.)+.29*(1.-x)*spokes;
    gl_FragColor=vec4(.48,.76,1.,power*max(0.,flash));
   }`}))
 root.add(patch)
 const vectors=new Float32Array(360*3),geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.BufferAttribute(vectors,3))
 const spray=new T.Points(geom,new T.PointsMaterial({color:0xdacebd,transparent:true,depthWrite:false,opacity:.35,size:.047}))
 spray.frustumCulled=false;root.add(spray)
 let ejecta
 return {root,step(t,power,impactAge,age,sheet,world){
  const hit=impactAge<3.1
  root.visible=hit||power>.005||sheet>.002
  if(!root.visible)return
  // Keep the thin plume of dislodged grains on its original trajectory
  // as the vehicle leaves the deck. No attached cloud goes up with it.
  if(sheet>.002&&!ejecta)ejecta=padDust(root)
  ejecta?.(age,sheet,world)
  patch.material.uniforms.power.value=hit?4*max(0,1-impactAge):power*(1.3+1.2*(1-smooth(age)))
  patch.scale.setScalar(hit?1+impactAge*.73:1.14)
  spray.material.opacity=hit?.85*(1-impactAge/3.1):.48*power
  for(let i=0;i<vectors.length/3;i++){
   const angle=2.3999632*i,u=(i*.13671)%1
   const age=hit?impactAge:(t+i*.8394)%1.53
   const r=.39+(hit?1:power)*(1.1+u*6.7)*age
   vectors[3*i]=r*cos(angle);vectors[3*i+2]=r*sin(angle)
   vectors[3*i+1]=max(-.5,(hit?3.2:1.17)*(.61+.49*sin(48*i))*age-.81*age*age)
  }
  geom.attributes.position.needsUpdate=true
 }}
}
function scar({x,z},h){
 const {root,B,add,finish}=shop('Impact scar')
 const disc=new T.CircleGeometry(2.49,36).rotateX(-PI/2),p=disc.attributes.position
 let base=h(x,z)
 for(let i=1;i<p.count;i++){
  const u=p.getX(i),v=p.getZ(i),a=1+.13*sin(i*32.113)
  p.setXYZ(i,u*a,h(x+u*a,z+v*a)-base+.028,v*a)
 }
 disc.computeVertexNormals();add(disc,0x111017,[0,.023,0])
 for(let i=0;i<36;i++){
  const t=i*tau/36,r=1.77+.25*sin(i*8.751),a=r*cos(t),b=r*sin(t)
  const y=h(x+a,z+b)-base
  const g=new T.DodecahedronGeometry(.36+.16*sin(131*i),0).scale(1,.566,1)
  // The non-indexed polyhedra use the same weld as the indexed plate.
  add(g,i%7?0x343335:0x646061,[a,y+.036,b],[.24*cos(i),t,.28*sin(i)])
 }
 root.position.set(x,base,z);return finish()
}
function salvage(){
 const {R,C,S,B,disk,add,finish}=shop('Recovery • wreckage')
 add(new T.CylinderGeometry(.63,.656,1.397,21),chalk,[-.56,.345,-.29],[.21,0,.874])
 add(new T.CylinderGeometry(.644,.657,.148,21),blue,[-.79,.517,-.29],[.21,0,.874])
 add(new T.CylinderGeometry(.13,.319,.55,14),carbon,[.771,.164,.71],[.795,.422,-1.59])
 B(foil,[.865,.304,-.296],[.884,.427,.701],[.19,.57,-.14])
 S(steel,[.431,.095,.468],[1.229,.719,.105],.086)
 S(steel,[-.197,.227,.671],[.461,1.126,.322],.081)
 C(black,-.691,.938,-.417,.138,.167);C(amber,-.691,1.062,-.417,.091,.169,.091,8,true)
 for(let i=0;i<13;i++){
  const r=1.15+sin(i)*.441
  B(i%2?steel:amber,[r*cos(i*3.24),.098,r*sin(i*3.24)],[.294,.083,.242],[.441*i,i*1.773,i*.863])
 }
 return finish()
}
function mount(){
 const {B,C,S,finish}=shop('Hold downs')
 for(const i of sides)for(const j of sides){
  const x=i*1.512,z=j*.562
  B(carbon,[x,.112,z],[.531,.21,.546]);C(alloy,x,.316,z,.134,.284)
  S(amber,[x,.398,z],[i*.589,.918,j*.312],.085)
  S(steel,[x,.399,z],[i*1.697,.107,j*.748],.063)
  B(steel,[i*.634,.901,j*.332],[.168,.206,.125]);B(amber,[x,.419,z],[.268,.105,.269])
 }
 return finish()
}
// Keep the view matrix on a metre-scale origin at high altitude. The
// limb shader receives the uncompressed downrange and radius. Surface
// cameras see real metres until their ordinary 1.3 km far plane.
// Integrate only the residual render fraction between the 100 ms physics
// solves. This avoids a 10 Hz staircase in the ground shot at 1× speed.
function sample(f){
 if(!f||!['ascent','descent'].includes(f.phase)||f.coast)return f
 const dt=clamp(f.acc||0,0,.1)
 // Interpolate solved angles over the last turn. Extrapolating a fast
 // angular rate would pop backwards whenever the engine starts to brake.
 return {...f,x:f.x+dt*f.vx*1737400/(1737400+f.alt),z:(f.z||0)+dt*(f.vz||0),
  alt:f.alt+dt*f.vy,agl:max(0,(f.agl??f.alt)+dt*f.vy),
  pitch:f.pitch+((f.pitchRate||0)-(f.spin||0))*(dt-.1),
  roll:(f.roll||0)+(f.rollRate||0)*(dt-.1)}
}
function relativePose(h,b,f){
 const down=f?.x||0,lift=f?.alt||0,x=b.x+clamp(down,-1480,1480),z=b.z+(f?.z||0)
 if(f?.origin!=null&&f.phase!=='ascent')return new V(x,min(1640,lift)+f.origin,z)
 const local=h(x,z),deck=h(b.x,b.z)+1.595
 const base=local+(deck-local)*(1-smooth((abs(down)-3.7)/2.6))
 return new V(x,min(1640,lift)+base*(1-smooth(lift/56)),z)
}
function geometryKey(d){return [d.stages,d.engines,d.tanks,+d.legs,+d.guidance,+d.cabin,d.cargo,d.offset].join('/')}
// Allow the right dock (bottom drawer on phones) to share a shot without
// distorting the lens or applying an offset to aim and interaction rays.
function frameDock(c,mode){
 const w=globalThis.innerWidth||1407,h=globalThis.innerHeight||871
 const panel=globalThis.document?.getElementById?.('modal')
 if(!panel?.open&&mode!=='design')return
 const r=panel?.getBoundingClientRect?.()
 const portrait=r?.width?r.width>w*.75:w<=690&&h>540||w<=585
 const m=c.projectionMatrix
 if(portrait)m.elements[9]=-(r?.height?r.height/h:.47)+.09
 else m.elements[8]=(r?.width?(w-r.left)/w:min(.46,max(405/w,.31)))*.91
 c.projectionMatrixInverse.copy(m).invert()
}
function trackingCamera(world,r,mode,t,limb,deck,o){
 const {camera:c,height}=world,{b,ship}=r,a=b.ship,f=r.sample,d=a.design
 const angry=r.burst<3.1,alt=f?.agl??f?.alt??0,pitch=(f?.pitch??90)*PI/180,roll=(f?.roll||0)*PI/180
 const l=ship.height-(f?.stage===2?ship.upperBase:0),pos=ship.root.position
 const axis=new V(cos(pitch)*cos(roll),sin(pitch)*cos(roll),sin(roll)),cab=mode==='cab'&&!r.crash
 const target=r.crash?r.scrap.position.clone().add(new V(0,.55,0)):pos.clone().addScaledVector(axis,l*.49)
 const narrow=clamp((1.13-c.aspect)*1.23),showcase=mode==='design'&&!f
 const calm=world.reducedMotion??globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
 deck.root.visible=cab;deck.port.visible=false
 if(cab){
  c.position.copy(pos).addScaledVector(axis,l-.689)
  // The under-nose optic looks out of a crew cabin (or payload camera).
  // Tip its periscope toward the landing beacon as the engine brakes.
  const down=f?.phase==='descent'&&!f.coast?.25+.68*smooth(1-alt/1400):f?.phase==='landed'?.18:.16
  const forward=f?.phase==='descent'&&!f.coast?-1:1
  const tilt=(f?.phase==='descent'||f?.phase==='landed')?-down:.29*pitch-.38
  const sight=new V(forward*cos(tilt),sin(tilt),-.146).normalize()
  if(f?.phase==='descent'&&f.terminal){
   const x=b.x+(f.preview?.x??f.target),z=b.z+(f.preview?.z??f.targetZ??0)
   const site=new V(x,height(x,z),z).sub(c.position).normalize()
   sight.lerp(site,.88*smooth(1-alt/105))
  }
  c.lookAt(c.position.clone().add(sight));c.fov=69
 }else{
  const rise=smooth(alt/40),limbShot=smooth((alt-170)/570)
  const explosion=angry?.049*(1-r.burst/3.1):0,shake=calm?0:explosion+.018*r.thrust*(1-rise)
  const sweep=showcase||calm?0:.12*sin(t*.147)
  // Ease back after the first real cutoff, revealing the curved horizon.
  // Keep the pilot's chosen lens and the same continuous shot into coast.
  const age=!calm&&f?.orbitNumber===1&&f.inserted!=null?f.t-f.inserted:0
  const reveal=smooth(age/4)*smooth((12-age)/6)
  c.fov=(showcase?36:42)+narrow*15
  // Look back along the ground track as the ridge comes into view.
  // Aim off the engine axis so the ship never eclipses its settlement.
  const range=f?.x||0
  const flyby=mode!=='chase'||calm?0:smooth((abs(range)-9000)/72000)*smooth((370000-abs(range))/115000)
  const toward=Math.sign(range)*(PI/2-Math.atan(min(1,c.aspect*.60)*Math.tan(c.fov*PI/360)))
  const heading=(showcase?-.43:-.41-.31*rise+.36*limbShot)+sweep+.18*reveal
  const az=heading+(toward-heading)*flyby
  const elevation=showcase?.159:.108+.624*rise-.676*limbShot+.105*flyby+.065*reveal
  const dist=(r.crash?10:max(7.58,l*(showcase?2.66:2.26)))*(1+.28*narrow+.17*rise+.35*reveal)
  const offset=new V(sin(az)*cos(elevation),sin(elevation),cos(az)*cos(elevation))
  c.position.copy(target).addScaledVector(offset,dist)
  if(!showcase&&alt<20&&!r.crash)c.position.y-=min(2.46,l*.46)*(1-rise)
  if(mode==='pad'&&(!f||f.phase==='ascent')&&!r.crash){
   // First lens starts beside the mount, climbs ahead of the stack and
   // keeps the launch circle in the lower frame. Ease into a chase once
   // the plate is too small to read. No near-vertical telephoto flip.
   const boom=1-smooth((max(alt,abs(f?.x||0))-26)/112)
   if(boom>0){
    const lift=min(alt,62),extension=max(0,l-4.75)
    const reach=9.2+lift*.056+extension*.68
    const local=new V(b.x-reach,height(b.x,b.z)+5.64+lift*1.06+extension*.58,b.z+1.4*reach)
    const deckCentre=new V(b.x,height(b.x,b.z)+1.595,b.z)
    const nose=pos.clone().addScaledVector(axis,l+.58)
    const foot=deckCentre.clone().sub(local).normalize()
    const top=nose.sub(local).normalize()
    const centre=top.clone().lerp(foot,.556).normalize()
    const span=top.angleTo(foot)*180/PI
    const aim=local.clone().addScaledVector(centre,local.distanceTo(target))
    c.position.lerp(local,boom)
    c.fov+=(clamp(span*1.19+13+narrow*11,39+narrow*8,78)-c.fov)*boom
    target.lerp(aim,boom**3)
   }
  }else if(mode==='pad'||mode==='hab'){
   // The long lens runs out of reach above the survey. Continue the shot
   // from the vehicle rather than leave the player staring at an empty sky.
   const u=1-smooth((max(alt,abs(f?.x||0))-90)/460)
   const local=new V(b.x-10,height(b.x-10,b.z+14)+2.29,b.z+14)
   if(mode==='hab'){
    const side=b.x>=12?1:-1
    // Use the occupied module's axial porthole where possible. Pads
    // broadside to the habitat use its rooftop tracking optic.
    if(abs(b.x-12)>abs(b.z+.47)*.79)local.set(12+side*4.06,2.67,-.47)
    else local.set(12,6.93,-.47)
    deck.port.visible=u>.6
   }
   c.position.lerp(local,u)
   c.fov=clamp(2*Math.atan((l+5.7)*.62/c.position.distanceTo(target))*180/PI,1,66)
  }
  c.position.y=max(c.position.y,height(c.position.x,c.position.z)+.46)
  target.y+=shake*sin(t*114);target.x+=shake*sin(t*83)
  c.lookAt(target)
 }
 c.updateProjectionMatrix();c.updateMatrixWorld()
 frameDock(c,mode)
 if(deck.port.visible){
  const size=Math.tan(c.fov*PI/360),g=deck.port
  g.position.set(0,0,-1).applyMatrix4(c.matrixWorld)
  g.quaternion.copy(c.quaternion);g.scale.set(size*c.aspect,size,.18)
 }
 if(cab){
  // Scale the rim and instrument rails to match an off-centre lens.
  const size=Math.tan(c.fov*PI/360),e=c.projectionMatrix.elements,g=deck.root
  g.position.set(size*e[8]*c.aspect,size*e[9],-1).applyMatrix4(c.matrixWorld)
  g.quaternion.copy(c.quaternion);g.scale.set(size*c.aspect,size,.26)
  deck.bars[0].scale.x=max(.001,(f?.fuel??d.fuel)/d.fuel)
  deck.bars[1].scale.x=max(.001,r.thrust)
 }
 if(f&&alt>22&&!r.crash){
  limb.visible=true
  const u=limb.material.uniforms
  u.foot.value.set(b.x+f.x+c.position.x-pos.x,alt+c.position.y-pos.y,c.position.z)
  u.sun.value=(world.scene.environmentIntensity<.4?.24:1)
  limb.userData.lights(o,u.foot.value,c)
 }
}
export function launchRig(world){
 const {height,scene,camera,renderer}=world,records=new Map(),marks=new Map()
 const saved=new T.PerspectiveCamera()
 // A split ring marks the projected intercept of this flight. It stays
 // attached to the local ground in chase, cabin and tracking views.
 let intercept
 function beacon(f,b){
  if(!intercept){
   intercept=group('Touchdown projection',scene)
   const mat=new T.MeshBasicMaterial({transparent:true,opacity:.85,toneMapped:false,side:T.DoubleSide,depthWrite:false})
   for(let i=0;i<4;i++){
    const arc=new T.Mesh(new T.RingGeometry(.944,1,24,1,i*PI*.5+.11,PI*.5-.22),mat)
    arc.rotation.x=-PI/2
    intercept.add(arc)
   }
  }
  const p=f.preview,x=b.x+p.x,z=b.z+p.z
  intercept.visible=true
  intercept.position.set(x,f.origin+p.ground+.12,z)
  const slopeX=p.pad?0:(height(x+1,z)-height(x-1,z))*.5
  const slopeZ=p.pad?0:(height(x,z+1)-height(x,z-1))*.5
  intercept.quaternion.setFromUnitVectors(new V(0,1,0),new V(-slopeX,1,-slopeZ).normalize())
  intercept.children[0].material.color.setHex(p.hazard?0xff9449:0x69fff1)
  intercept.scale.setScalar(clamp((f.agl??f.alt)*.036,2.9,25))
 }
 let lens=false,limb,deck,hiddenKite,rumble=false
 const shadow=()=>{if(renderer?.shadowMap)renderer.shadowMap.needsUpdate=true}
 function clear(r){
  r.ship?.dispose();dispose(r.root);shadow()
 }
 function restore(){
  if(intercept)intercept.visible=false
  if(hiddenKite){hiddenKite.visible=true;hiddenKite=null}
  if(rumble){
   camera.quaternion.copy(saved.quaternion);camera.updateMatrixWorld()
   rumble=false
  }
  if(!lens)return
  camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.fov=saved.fov
  camera.projectionMatrix.copy(saved.projectionMatrix);camera.projectionMatrixInverse.copy(saved.projectionMatrixInverse)
  camera.updateMatrixWorld();lens=false
  deck.root.visible=deck.port.visible=limb.visible=false
 }
 function update(o,t,id,mode){
  restore()
  const pads=o?.layout?.items||[],impacts=o?.space?.craters||[]
  for(const [p,m] of marks)if(!impacts.includes(p)){dispose(m);marks.delete(p)}
  for(const p of impacts)if(!marks.has(p)){
   const m=scar(p,height)
   const pad=pads.find(b=>b.kind==='pad'&&hypot(b.x-p.x,b.z-p.z)<4.4)
   if(pad)m.position.y=height(pad.x,pad.z)+1.611
   scene.add(m);marks.set(p,m)
  }
  for(const r of records.values())r.active=false
  let track=null,vibration=0
  for(const b of pads){
   const a=b.ship
   if(!a)continue
   const f=a.flight,preview=mode==='design'&&id===b.id
   const active=!!mode&&b.id===id
   if(!active&&!a.building&&!a.truck&&(!a.progress||a.practice))continue
   let r=records.get(b)
   if(!r){
    r={b,root:group('Launch complex '+b.id,scene),stamp:-1,burst:99,wash:flash(),hold:mount(),scrap:salvage()}
    r.root.add(r.wash.root,r.hold,r.scrap);records.set(b,r)
   }
   r.active=true
   if(a.truck){
    if(!r.truck){r.truck=tug();r.root.add(r.truck.root)}
    r.truck.move(height,a.truck)
   }
   if(r.truck)r.truck.root.visible=!!a.truck
   const key=geometryKey(a.design)
   if(r.key!==key){
    r.key=key;r.ship?.dispose();r.ship=makeShip(a.design);r.root.add(r.ship.root);shadow()
   }
   const {ship,hold,scrap,wash}=r,body=ship.root
   const crash=f?.phase==='failed'&&(f.agl??f.alt)<=.1&&f.reason!=='heavy'
   if(crash&&!r.crash&&r.last===f)r.hit=t
   if(!crash)r.hit=null
   r.burst=r.hit==null?99:t-r.hit;r.crash=crash;r.last=f
   r.sample=sample(f)
   body.position.copy(relativePose(height,b,r.sample));body.rotation.set((r.sample?.roll||0)*PI/180,0,((r.sample?.pitch??90)-90)*PI/180,'ZXY')
   if(active&&f?.phase==='descent'&&f.preview&&f.origin!=null&&f.agl<500)beacon(f,b)
   body.visible=!crash&&(a.progress>0||preview||active&&!f)&&(!a.practice||active)
   if(!active&&((f?.alt||0)>1450||abs(f?.x||0)>1750))body.visible=false
   const clamped=!f&&(a.progress>0||preview)
   hold.visible=clamped;hold.position.copy(body.position)
   if(a.countdown!=null)hold.scale.set(1+smooth(1-a.countdown)*.4,1-smooth(1-a.countdown)*.68,1)
   else hold.scale.setScalar(1)
   const throttle=a.stand>0?1:f?.throttle||0
   r.thrust=throttle
   ship.pose(a.progress,!!active,f,throttle,f?.t??t)
   scrap.visible=crash
   if(crash){
    const x=a.wreck?.x??body.position.x,z=a.wreck?.z??body.position.z
    scrap.position.set(x,hypot(x-b.x,z-b.z)<4.4?height(b.x,b.z)+1.65:height(x,z)+.09,z)
    scrap.rotation.y=1.81*min(2,r.burst)
   }
   wash.root.position.copy(crash?scrap.position:body.position);wash.root.position.y+=.03-(r.sample?.agl??r.sample?.alt??0)
   const lift=r.sample?.agl??r.sample?.alt??0
   const age=f?(f.t+(f.acc||0)):t
   const padLaunch=f?.phase==='ascent'&&lift<64&&abs(f.x)<9
   const sheet=padLaunch?throttle*(1-smooth((lift-4)/60)):a.stand?1:0
   if(padLaunch)wash.root.position.set(b.x,height(b.x,b.z)+1.625,b.z)
   wash.step(t,throttle*(1-smooth(lift/24)),r.burst,age,sheet,world)
   if(sheet&&!a.practice&&camera.userData.suit&&!world.reducedMotion){
    const d=camera.position.distanceTo(wash.root.position)
    vibration=max(vibration,sheet*(1-smooth(d/86)))
   }
   if((a.building||a.truck||f&&f.alt<40)&&t-r.stamp>(world.soft?.34:.12)){r.stamp=t;shadow()}
   if(!o.flight&&!hiddenKite&&(body.visible||crash)&&abs(f?.x||0)<5&&(f?.alt||0)<20){
    const kite=scene.getObjectByName('Kite')
    if(kite?.visible&&hypot(kite.position.x-b.x,kite.position.z-b.z)<5){hiddenKite=kite;kite.visible=false}
   }
   if(active)track=r
  }
  for(const [b,r] of records)if(!r.active){clear(r);records.delete(b)}
  if(!track){
   // A brief structure-borne tremor in the suit. Rotate only for this
   // draw so the interaction ray and the boom collision remain stable.
   if(vibration>.001){
    rumble=true
    saved.quaternion.copy(camera.quaternion)
    camera.rotateX(vibration*(.0023*sin(91*t)+.0014*sin(119*t)))
    camera.rotateY(vibration*.0017*sin(72*t))
    camera.updateMatrixWorld()
   }
   return
  }
  saved.copy(camera,false);lens=true
  limb??=orbitalLimb(scene);limb.visible=false
  deck??=cockpit(scene)
  trackingCamera(world,track,mode,t,limb,deck,o)
  if(mode==='cab'&&!track.crash)track.ship.root.visible=false
 }
 return {update,restore}
}
