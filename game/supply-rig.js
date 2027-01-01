import {marketFlight,marketPad} from './supply.js'
import {revealed} from './scenery.js'
// Tern LF-01. Metres, Y up, local +Z toward the cargo apron.
// Every pose is a pure function of shift time. The manifest owns custody.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {weld} from './frontier.js'

export const berth={x:155,z:-124,aim:4}
const {x:X,z:Z}=berth
const {sin,cos,PI,min,max,abs}=Math,H=PI/2,sides=[-1,1],V=T.Vector3
const white=0xeae9dd,tile=0xb8c1c3,metal=0x87919a,carbon=0x161d26,slate=0x39434e,
 orange=0xf37818,amber=0xffb52f,ink=0x090f15,cold=0x9fe9ff,signal=0x65f1d3,brass=0xb27d38
const palettes={spares:0xffb85c,stores:0x80e1bd,feed:0x7cd5eb,electronics:0xc5a4ff,seals:0xfa9088}
const clamp=n=>min(1,max(0,n))
const ease=(x,a,b)=>{const r=clamp((x-a)/(b-a));return r*r*(3-2*r)}
const group=(name,parent,x=0,y=0,z=0)=>{
 const g=new T.Group()
 g.name=name;g.position.set(x,y,z);parent?.add(g)
 return g
}
function craft(root){
 const {add,box:B,strut:S,finish}=weld(root)
 const R=(c,x,y,z,w,h,d,r)=>add(new RoundedBoxGeometry(w,h,d,1,r),c,[x,y,z])
 const C=(c,x,y,z,r,l,axis='y',top=r,n=16,lit=false)=>
  add(new T.CylinderGeometry(top,r,l,n),c,[x,y,z],axis==='y'?null:axis==='x'?[0,0,H]:[H,0,0],lit)
 const cable=(c,r,pts)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V(...p))),14,r,6),c,[0,0,0])
 return {B,C,S,R,add,cable,finish}
}
// One shared stencil atlas per assembly. No network or font dependencies.
function print(root){
 const rows=['TERN   /   LF-01','EARTH     FREIGHT','03     /     EARTH','CAUTION    •    AUTOMATIC','01','02','03','CLEAR   ZONE']
 const marks=[]
 return {
  put(i,x,y,z,w,h,angle=0){
   if(typeof document==='undefined')return
   const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
   for(let j=0;j<uv.count;j++)uv.setY(j,(7-i+.04+uv.getY(j)*.92)/8)
   marks.push(g.rotateY(angle).translate(x,y,z))
  },
  finish(){
   if(!marks.length)return
   const sheet=document.createElement('canvas');sheet.width=768;sheet.height=1024
   const ctx=sheet.getContext('2d')
   if(!ctx?.fillText)return
   ctx.fillStyle='#fbfbef';ctx.textBaseline='middle';ctx.textAlign='center'
   rows.forEach((row,i)=>{
    ctx.font='900 '+(row.length>2?92:110)+'px Arial, sans-serif'
    ctx.fillText(row,384,64+i*128,747)
   })
   const map=new T.CanvasTexture(sheet)
   map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
   const mesh=new T.Mesh(mergeGeometries(marks),new T.MeshStandardMaterial({map,alphaTest:.4,roughness:.76}))
   root.add(mesh)
   marks.forEach(g=>g.dispose())
  }
 }
}
function footprint(h){
 // Survey all support locations before fixing the common bearing height.
 // Use the unmodified survey to keep the platform datum stable during a cut.
 const base=h.base||h
 let top=base(X,Z)
 for(let i=-6;i<=6;i++)for(let j=-6;j<=10;j++){
  if(i*i+j*j<=39||j>=5&&Math.abs(i)<=3)top=max(top,base(X+i,Z+j))
 }
 return top+.65
}
export const makeLandingPort=()=>platform(()=>0,.65,true)
// Keep the flying rig, its cargo table and the camera on the same deck.
// The 4% fit to the construction tile is also used on its placement ghost.
function touchdown(b,h){
 const c=cos(b.yaw),s=sin(b.yaw)
 let y=h(b.x,b.z)
 for(const u of [-6.64,6.64])for(const v of [-6.64,6.64])
  y=max(y,h(b.x+c*u+s*v,b.z-s*u+c*v))
 return {x:b.x-2.09*s,y:y+.65,z:b.z-2.09*c,c,s}
}
function platform(h,y,detail){
 const g=group(detail?'North • Earth receiving apron':'North • Earth skyline')
 const {B,C,S,finish}=craft(g),text=print(g)
 const support=(x,z,top)=>{
  const a=h(X+x,Z+z)-y
  C(slate,x,a-.05,z,.36,.28,'y',.29,8)
  C(metal,x,(a+top)*.5,z,.145,top-a)
  if(!detail)return
  C(carbon,x,top-.15,z,.235,.28)
  C(orange,x,a+.17,z,.18,.11)
  S(slate,[x,a+.14,z],[x*.78,top,z*.8],.083)
 }
 C(carbon,0,-.23,0,5.85,.36,'y',5.96,32)
 C(metal,0,-.084,0,5.94,.12,'y',5.94,32)
 C(slate,0,-.016,0,5.8,.029,'y',5.8,32)
 C(carbon,0,-.009,0,3.73,.019,'y',3.73,32)
 B(slate,[0,-.16,7.49],[5.47,.27,5.54])
 for(const i of sides){
  support(i*2.45,9.7,-.24)
  support(i*2.45,6.45,-.24)
  B(orange,[2.62*i,.12,7.58],[.128,.31,5.2])
  B(carbon,[2.26*i,1.01,8.75],[.19,2.17,3.11])
  B(metal,[2.26*i,2.15,8.75],[.22,.2,3.11])
  if(detail){
   for(let j=0;j<6;j++){
    B(j%2?carbon:white,[i*2.694,.08,5.22+j*.72],[.029,.13,.56])
    B(metal,[i*2.372,.94,7.52+j*.47],[.077,1.64,.094])
   }
   for(const z of [7.28,10.2]){
    C(amber,i*2.27,2.31,z,.104,.149,'y',.088,8,true)
    B(cold,[i*2.27,1.15,z+.17],[.055,.93,.043],null,true)
   }
   S(slate,[i*2.39,.34,7.48],[i*2.39,1.91,10.1],.067)
   S(slate,[i*2.39,1.91,7.48],[i*2.39,.34,10.1],.067)
  }
 }
 B(ink,[0,.26,10.19],[4.77,.49,.162])
 text.put(2,0,.257,10.275,2.6,.421)
 for(let i=0;i<32;i++){
  const a=(i+.5)*PI/16,c=cos(a),s=sin(a)
  if(i%4===0)support(5.31*c,5.31*s,-.31)
  if(!detail)continue
  const radial=(color,r,y,w,d,l,lit=false)=>B(color,[c*r,y,s*r],[w,d,l],[0,-a,0],lit)
  radial(i%4?orange:white,5.33,.009,.145,.014,.946)
  radial(metal,4.6,.004,2.14,.008,.018)
  radial(metal,3.58,.008,.052,.014,.69)
  radial(slate,1.76,.005,3.28,.011,.022)
  radial(i%2?slate:carbon,5.94,-.194,.13,.287,.912)
  if(i%2===0&&s<.84){
   radial(ink,5.71,.06,.22,.15,.44)
   radial(i%4?cold:amber,5.71,.15,.137,.064,.26,true)
   radial(orange,6.014,-.19,.023,.067,.75)
  }
 }
 if(detail){
  for(const i of sides)B(white,[i*.85,.013,0],[.14,.015,2.8])
  B(white,[0,.013,0],[1.63,.015,.14])
  B(orange,[0,.013,-1.185],[1.47,.015,.33])
  for(let i=0;i<3;i++){
   const x=(i-1)*1.24
   B(metal,[x,.197,8.58],[1.14,.37,3.02])
   B(carbon,[x,.382,8.58],[1.075,.034,2.95])
   for(let j=0;j<12;j++)C(metal,x,.405,7.23+j*.242,.055,1,'x',.055,8)
   for(const s of sides)B(orange,[x+s*.553,.463,8.59],[.052,.146,3.013])
  }
  for(const i of sides){
   B(ink,[i*2,.11,6.18],[.33,.253,2.04])
   B(metal,[i*2,.24,6.18],[.145,.082,2.06])
  }
 }
 finish();text.finish();g.position.set(X,y,Z)
 return g
}
// A thin corrugated aluminized blanket over each toroidal-end pressure tank.
// Deliberately deterministic so the wrinkles survive a save or gallery visit.
function tankWrap(){
 const body=new T.SphereGeometry(.729,28,18),p=body.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  const n=.017*sin(113*x+63*y+132*z)+.013*cos(233*x-139*z)
  p.setXYZ(i,x*(1+n),1.36*y,z*(1+n))
 }
 body.computeVertexNormals()
 return body
}
function lander(detail){
 const root=group(detail?'Tern / LF-01':'Tern / LF-01 • skyline')
 const {B,C,S,R,cable,finish}=craft(root),letters=print(root)
 const blanket=weld(root),gear=[],bells=[],plumes=[]
 B(carbon,[0,2.083,-.805],[4.33,1.82,1.21])
 B(slate,[0,3.17,0],[6.03,.56,3.83])
 B(white,[0,3.663,0],[3.75,.913,3.84])
 B(ink,[0,1.216,-.272],[3.55,.185,.675])
 for(let k=-1;k<=1;k++)for(const i of sides){
  const x=k*1.066+i*.407
  B(slate,[x,1.258,.941],[.109,.304,2.016])
  B(orange,[x,1.357,1.947],[.108,.174,.051])
 }
 B(orange,[0,3.87,1.922],[3.67,.318,.052])
 B(carbon,[0,3.519,1.944],[2.97,.597,.074])
 letters.put(0,0,3.53,1.989,2.69,.49)
 B(ink,[0,3.64,-1.94],[2.86,.533,.074])
 letters.put(1,0,3.66,-1.989,2.67,.46,PI)
 for(const i of sides){
  const x=i*2.526
  B(tile,[x,2.05,0],[1.51,1.428,3.892])
  B(carbon,[x,1.28,0],[1.513,.265,3.66])
  B(orange,[x,2.608,0],[1.594,.272,3.932])
  B(slate,[x,2.82,0],[1.692,.182,3.76])
  for(const j of sides){
   const z=j*.921
   if(detail)blanket.add(tankWrap(),0xf9b451,[x,3.745,z])
   else C(brass,x,3.653,z,.712,1.7,'y',.639,8)
   if(detail){
    C(carbon,x,4.717,z,.159,.11)
    C(tile,x,4.795,z,.101,.069)
    for(const v of [-1,0,1])C(v?carbon:metal,x,3.75+v*.45,z,v?.671:.751,.058,'y',v?.67:.751,28)
    cable(slate,.061,[[x,4.78,z],[x,4.98,z],[i*1.93,4.98,z],[i*1.51,4.55,z],[i*1.51,4.06,z]])
    for(const r of sides){
     S(metal,[x+r*.63,2.83,z+.38],[x+r*.646,4.185,z],.041)
     S(slate,[x+r*.61,2.83,z-.42],[x+r*.646,4.185,z],.041)
    }
   }
   if(!detail){S(tile,[i*2.91,2.08,j*1.25],[i*3.43,.08,j*2.864],.16);continue}
   const leg=group('Tern • outrigger',root,i*2.921,2.08,j*1.25)
   const {strut,box,finish:end}=weld(leg)
   const tip=[i*.51,-1.939,j*1.616],mid=[i*.302,-1.145,j*.955]
   strut(tile,[0,0,0],mid,.16)
   strut(metal,mid,tip,.12)
   for(const r of sides){
    const a=[i*.39*r,-.57,-j*.34]
    strut(carbon,a,tip,.074)
    strut(orange,a,tip.map((n,k)=>.58*n+.42*a[k]),.1)
    box(slate,a,[.24,.271,.269])
   }
   for(let k=0;k<3;k++)strut(k===1?amber:ink,tip.map(v=>v*(.46+k*.057)),tip.map(v=>v*(.517+k*.057)),.179)
   strut(ink,[-.234,0,0],[.234,0,0],.186)
   strut(metal,[-.274,0,0],[.274,0,0],.125)
   end()
   const foot=group('Tern • shoe',leg,...tip),pad=craft(foot)
   pad.C(carbon,0,-.076,0,.442,.13,'y',.39)
   pad.C(orange,0,.042,0,.379,.111,'y',.125)
   pad.finish()
   gear.push({leg,foot,j})
  }
  if(!detail){C(ink,x,.92,0,.54,.753,'y',.295,10);continue}
  const bell=group('Tern • engine',root,x,1.42,0),motor=craft(bell)
  motor.C(slate,0,-.243,0,.28,.472)
  motor.C(ink,0,-.604,0,.566,.545,'y',.24,28)
  motor.C(metal,0,-.85,0,.577,.064,'y',.561,28)
  motor.C(ink,0,-.876,0,.489,.065,'y',.455,28)
  for(let i=0;i<7;i++)motor.C(i%2?slate:metal,0,-.312-i*.069,0,.242+i*.042,.019,'y',.234+i*.042,24)
  // The two feed lines, their swaged couplings and the lip fasteners
  // gimbal with the bell. They batch with its existing opaque geometry.
  for(const j of sides){
   motor.cable(brass,.032,[[.386*j,-.034,.08],[.415*j,-.328,.07],[.408*j,-.511,.127],[.302*j,-.566,.211]])
   motor.C(metal,.415*j,-.278,.078,.049,.11,'y',.049,8)
  }
  for(let n=0;n<14;n++){
   const q=n*PI/7
   motor.C(tile,.535*cos(q),-.889,.535*sin(q),.022,.021,'y',.022,6)
  }
  motor.finish();bells.push(bell)
  R(carbon,x,2.05,1.97,1.11,.63,.177,.084)
  for(let k=0;k<4;k++){
   C(metal,x-.369+k*.246,2.05,2.06,.103,.039,'z')
   C(k%2?cold:ink,x-.369+k*.246,2.05,2.088,.081,.028,'z',.079,12,k%2===1)
  }
  B(ink,[i*3.303,2.05,0],[.142,1.22,2.193])
  for(let k=0;k<14;k++)B(k%2?tile:white,[3.394*i,2.049,k*.147-.941],[.056,1.062,.122])
  for(const j of sides){
   C(slate,3.223*i,2.939,j*1.503,.152,.61,'x')
   C(ink,3.551*i,2.939,j*1.503,.197,.164,'x',.139)
   B(carbon,[3.269*i,1.365,j*1.59],[.148,.402,.489])
   S(metal,[i*1.811,1.23,1.52],[i*1.769,3.17,.29],.074)
   cable(j===1?orange:metal,.05,[[i*3.358,1.42,j*1.01],[i*3.37,1.24,j*.863],[i*3.279,.979,j*.709],[i*2.965,.979,j*.228]])
  }
  B(tile,[i*1.695,2.093,1.857],[.176,1.738,.188])
  for(const k of [-1,1])B(orange,[i*1.695,2.096+.36*k,1.952],[.188,.105,.054])
  S(ink,[i*1.295,4.082,-1.465],[i*1.295,5.142,-1.465],.072)
  C(metal,i*1.295,5.172,-1.465,.033,.792)
  C(i===1?signal:0xff5533,i*1.295,5.58,-1.465,.065,.133,'y',.065,8,true)
 }
 if(detail){
  R(white,0,4.23,0,2.02,.379,2.98,.116)
  R(slate,0,4.51,.551,1.37,.416,1.155,.118)
  R(ink,0,4.53,1.116,1.176,.303,.124,.053)
  for(const i of sides){
   C(metal,i*.37,4.53,1.191,.143,.079,'z',.124)
   C(0x234c69,i*.37,4.53,1.235,.099,.063,'z')
   C(cold,i*.351,4.572,1.27,.027,.025,'z',.02,8,true)
   for(let j=0;j<7;j++)B(carbon,[i*1.307,4.143,.151+j*.153],[.424,.051,.092])
   C(tile,i*.747,2.702,1.729,.065,.267,'x',.065,8,true)
  }
  C(carbon,0,4.645,-.826,.32,.46)
  C(white,0,4.948,-.826,.753,.192,'y',.747,30)
  C(orange,0,4.973,-.826,.76,.038,'y',.762,30)
  C(metal,0,5.092,-.826,.512,.117)
  for(let j=0;j<3;j++){
   const x=(j-1)*1.066
   B(slate,[x,3.026,1.92],[.937,.271,.112])
   letters.put(4+j,x,3.029,1.98,.834,.23)
   B(carbon,[x,2.819,1.715],[.678,.129,.486])
   B(cold,[x,2.757,1.854],[.519,.051,.144],null,true)
   for(const i of sides)B(metal,[x+i*.403,1.385,.62],[.074,.178,2.371])
  }
  for(let k=0;k<6;k++){
   B(white,[(k-2.5)*.521,2.051,-1.649],[.457,1.677,.451])
   B(slate,[(k-2.5)*.521,2.17,-1.88],[.398,.887,.048])
  }
  for(let j=0;j<11;j++)B(metal,[0,1.584+j*.097,-1.925],[3.096,.025,.021])
  blanket.finish()
  const m=root.children.at(-1).material
  m.metalness=.64;m.roughness=.36
 }
 finish();letters.finish()
 // Integrate the luminous exhaust across a camera-facing axial slice.
 // Vacuum expansion widens the jet as its radiance drops. Both edges and
 // the downstream end reach zero without a visible geometric boundary.
 const nozzle=new T.PlaneGeometry(2,1).translate(0,-.5,0)
 nozzle.boundingSphere=new T.Sphere(new V(0,-.5,0),1.72)
 const fire=new T.ShaderMaterial({
  uniforms:{burn:{value:0},phase:{value:0}},
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  blending:T.AdditiveBlending,toneMapped:false,
  vertexShader:`
   varying vec2 flow;
   void main(){
    float d=-position.y;
    flow=vec2(position.x,d);
    vec3 origin=modelViewMatrix[3].xyz;
    vec3 axis=modelViewMatrix[1].xyz;
    vec3 edge=cross(axis,origin);
    edge*=inversesqrt(max(dot(edge,edge),1e-8));
    vec3 jet=origin-d*axis+edge*position.x*(0.58+1.06*d);
    gl_Position=projectionMatrix*vec4(jet,1.0);
   }`,
  fragmentShader:`
   varying vec2 flow;
   uniform float burn;
   uniform float phase;
   void main(){
    float d=clamp(flow.y,0.0,1.0);
    float x=flow.x+0.025*d*sin(17.0*d-phase);
    float core=exp(-12.0*x*x-6.1*d);
    float halo=exp(-3.9*x*x-2.7*d);
    float fade=(1.0-smoothstep(0.58,1.0,abs(flow.x)))*(1.0-smoothstep(0.30,1.0,d));
    vec3 tint=mix(vec3(0.104,0.369,0.87),vec3(0.78,0.94,1.0),core);
    gl_FragColor=vec4(tint,burn*fade*(0.32*halo+0.53*core));
    #include <colorspace_fragment>
   }`
 })
 for(const [i,s] of sides.entries()){
  const efflux=new T.Mesh(nozzle,fire)
  efflux.name='Tern • exhaust'
  efflux.position.y=detail?-.91:.51;efflux.position.x=detail?0:s*2.526
  ;(detail?bells[i]:root).add(efflux);plumes.push(efflux)
 }
 return {root,pose(t,p){
  root.position.set(p.x,p.y,p.z);root.rotation.z=p.bank
  for(const {leg,foot,j} of gear){
   leg.rotation.x=-j*.719*p.fold;foot.rotation.x=-leg.rotation.x
  }
  for(const b of bells)b.rotation.z=-p.bank*1.6
  fire.uniforms.burn.value=p.burn
  fire.uniforms.phase.value=t*34
  for(const plume of plumes){
   plume.visible=p.burn>0
   plume.scale.y=min(.52+p.y,2.13+p.burn*2.89+.12*sin(41*t))
  }
 }}
}
const pods=['spares','stores','feed']
function podFactory(){
 const body=group('Tern • sealed case')
 const {B,R,finish}=craft(body)
 R(white,0,0,0,.93,.96,1.15,.071)
 B(ink,[0,.39,.581],[.862,.155,.052])
 B(ink,[0,-.315,.581],[.862,.102,.052])
 for(const i of sides){
  for(const j of sides)B(slate,[i*.429,0,j*.528],[.109,1.027,.148])
  B(metal,[i*.48,.31,0],[.069,.116,1.114])
  B(slate,[i*.31,.492,0],[.11,.041,.992])
  for(const z of [-.36,.36])B(ink,[i*.467,0,z],[.048,.52,.09])
 }
 for(let k=0;k<4;k++)B(tile,[-.245+k*.146,.387,.607],[.062,.117,.026])
 B(ink,[0,.045,.592],[.64,.415,.092])
 finish()
 // Distinct hardware lets the operator identify each pod without relying on hue.
 // Keep all interchangeable faceplates in a single draw per case.
 const faces={}
 for(const id of Object.keys(palettes)){
  const plate=group(id),k=craft(plate),paint=palettes[id]
  k.B(paint,[0,.044,.652],[.588,.351,.034])
  for(const s of sides)k.B(paint,[s*.487,.049,0],[.047,.237,.907])
  if(id==='spares'){
   k.B(ink,[0,.036,.676],[.29,.062,.021])
   for(const s of sides){
    k.B(metal,[s*.205,.041,.701],[.065,.346,.033])
    k.B(slate,[s*.205,.048,.73],[.085,.119,.024])
    k.B(tile,[s*.205,.058,.746],[.05,.047,.014])
    k.B(slate,[s*.153,-.193,.601],[.108,.043,.087])
   }
  }else if(id==='electronics'){
   k.B(slate,[0,.04,.687],[.51,.284,.045])
   k.B(ink,[0,.04,.724],[.19,.184,.04])
   for(const j of sides)for(let t=-2;t<=2;t++){
    k.B(brass,[j*.142,.04+t*.036,.718],[.09,.015,.019])
    k.B(tile,[j*.21,.04+t*.036,.718],[.019,.018,.019])
   }
  }else if(id==='seals'){
   for(const j of sides){
    k.C(ink,j*.143,.042,.694,.123,.052,'z',.123,20)
    k.C(brass,j*.143,.042,.728,.096,.028,'z',.096,20)
    k.C(slate,j*.143,.042,.745,.069,.018,'z',.069,20)
   }
  }else if(id==='stores'){
   for(const s of sides){
    k.B(carbon,[s*.112,.03,.681],[.207,.282,.033])
    k.C(tile,s*.112,.014,.711,.071,.194,'y',.065,10)
    k.C(metal,s*.112,.128,.711,.066,.035,'y',.028,10)
    k.C(paint,s*.112,.158,.711,.031,.031,'y',.031,8)
    k.C(paint,s*.112,.042,.711,.073,.043,'y',.072,10)
   }
   k.B(paint,[0,-.187,.606],[.197,.049,.041])
  }else{
   for(const s of sides){
    k.B(slate,[0,.044+s*.088,.686],[.537,.152,.046])
    k.B(tile,[0,.07+s*.088,.716],[.521,.071,.017])
    k.B(ink,[s*.154,.042,.736],[.044,.351,.035])
    k.B(brass,[s*.154,-.008,.757],[.067,.052,.023])
   }
  }
  k.finish()
  faces[id]=plate.children[0]
 }
 return (parent,n)=>{
  const g=body.clone()
  parent.add(g);g.name='Tern • cargo '+n
  const badge=faces.feed.clone();g.add(badge)
  return {g,update(p,x,y,z){
   g.visible=!!p
   if(!p)return
   const front=faces[p.glyph||p.id]||faces.feed
   badge.geometry=front.geometry;badge.material=front.material
   g.position.set(x,y,z)
  }}
 }
}
const slot=n=>(n%3-1)*1.24,row=n=>n<3?9.371:7.758
export function makeFreighter(){
 const ship=lander(true),build=podFactory()
 ship.pose(0,trajectory(0))
 pods.forEach((id,i)=>build(ship.root,i).update({id},(i-1)*1.066,2.033,1.126))
 return ship.root
}
// The drawer telescopes out from the receiver. It retracts with the
// colour-coded cases, indexes them across the apron, then lowers to rack.
function apron(root,ship){
 const build=podFactory()
 const rack=Array.from({length:6},(_,i)=>build(root,i))
 const load=pods.map((_,i)=>build(ship,i+6))
 const tracks=group('Tern • load table',root)
 const {B,finish}=craft(tracks)
 for(const i of sides){
  B(slate,[i*1.08,.32,0],[.18,.19,1])
  B(metal,[i*1.08,.43,0],[.08,.067,1])
  B(orange,[i*1.16,.32,0],[.037,.117,.85])
 }
 finish()
 const fork=group('Tern • shuttle',root),f=craft(fork)
 f.B(ink,[0,.569,0],[3.27,.285,1.17])
 for(const i of sides){
  f.B(orange,[1.59*i,.604,0],[.128,.213,1.28])
  f.B(cold,[1.59*i,.65,.661],[.093,.067,.035],null,true)
 }
 for(let i=0;i<3;i++){
  const x=(i-1)*1.066
  f.B(metal,[x,1.383,0],[.675,.269,1.01])
  f.B(slate,[x,.895,0],[.401,.73,.875])
  f.B(orange,[x,.946,0],[.424,.127,.905])
 }
 f.finish()
 return (s,t)=>{
  // A collecting ship stows the outbound row by running the same table
  // in reverse. Use the rear three slots so unloading never duplicates
  // a return case. The timer follows the saved manifest, even on reload.
  const out=s?.flight?.exports
  const reverse=out?.length&&t>=12
  const count=reverse?3:s?.rack?.length||0
  if(reverse)t=24-t
  const apronOpen=t>=0&&t<12-1e-6
  const travel=ease(t,.07,2.84)-ease(t,3.09,7.33)
  tracks.visible=fork.visible=apronOpen
  const z=7.57-travel*6.444
  tracks.position.z=(7.57+z)*.5;tracks.scale.z=7.57-z+.09
  fork.position.z=z
  fork.scale.y=.10+.90*(ease(t,2.66,3.09)-ease(t,8.96,11.68))
  const staged=reverse?out:t<12-1e-6&&!s?.flight?.unloaded?s?.flight?.items:null
  for(let i=0;i<6;i++)rack[i].update(!reverse&&i>=3&&out?.length?out[i-3]:s?.rack?.[i],slot(i),.976,row(i))
  for(let i=0;i<3;i++){
   const j=count+i,k=(j%3-1)*1.066
   const u=ease(t,6.05,8.34)
   load[i].update(staged?.[i],k+(slot(j)-k)*u,2.033-1.057*ease(t,8.96,11.59),
    (t<3.09?1.126:z)+(row(j)-7.57)*ease(t,7.46,9.57))
  }
 }
}
function trajectory(t){
 // Time from a zero-speed touchdown or liftoff. A 0.72 m/s² net braking
 // acceleration requires 2.34 m/s² of thrust in 1.62 m/s² surface gravity.
 const u=max(0,-t,t-14),away=t>14
 return {x:(away?1:-1)*.121*u*u,y:.36*u*u,z:-.145*u*u,
  bank:(away?-.064:.064)*ease(u,.46,5),
  fold:ease(u,3,9),burn:clamp(u/.28)*(.52+.48*ease(u,.24,5))}
}
// Ejecta leave the deck edge, then follow independent arcs in vacuum.
function grains(root,h,y){
 const n=246,g=new T.BufferGeometry()
 const a=new T.Float32BufferAttribute(new Float32Array(n*3),3)
 a.setUsage(T.DynamicDrawUsage);g.setAttribute('position',a)
 const mat=new T.PointsMaterial({size:.041,color:0xad9f8b,opacity:.48,transparent:true,depthWrite:false})
 const cloud=new T.Points(g,mat)
 cloud.name='Tern • ballistic ejecta';cloud.frustumCulled=false;root.add(cloud)
 const sources=Array.from({length:n},(_,i)=>{
  const q=i*2.3999632,c=cos(q),s=sin(q)
  const elapse=((i*181)%251)/251
  const x=6.275*c,z=6.275*s
  return {x,z,c,s,start:h(X+x,Z+z)-y,delay:elapse*2.43,up:.32+((i*67)%251)/160,v:2.33+elapse*4}
 }).filter(p=>p.z<4.8)
 return (t,screen=1)=>{
  cloud.visible=screen>0&&(t>-2.8&&t<2.2||t>14&&t<19)
  mat.opacity=.48*screen
  if(!cloud.visible)return
  let k=0
  for(const p of sources){
   const u=t<10?t+2.6-p.delay:t-14-p.delay
   if(u<0||u>p.up/.81)continue
   const x=p.x+p.c*p.v*u,z=p.z+p.s*p.v*u,Y=p.start+u*(p.up-.81*u)
   if(Y>h(X+x,Z+z)-y)a.setXYZ(k++,x,Y,z)
  }
  a.needsUpdate=true;g.setDrawRange(0,k)
 }
}
const inView=t=>t>=-22&&t<=27
// The additional 12 seconds belong to loading, at zero altitude.
function flightTime(f,t){return f?.exports?.length?t-min(12,max(0,t-12)):t}
export function supplyRig({scene,height:h,camera,renderer}){
 let fixed,far,near,last=-Infinity,lastFlag,loaded=-1,landing
 function visit(o,pad,supply,t){
  // Static receiving aprons are ordinary player buildings, including
  // ghosts, placement, demolition, LOD and feet on sloping ground.
  if(!landing){
   const root=group('Tern • local approach',scene)
   const ship=lander(true)
   root.add(ship.root);root.scale.setScalar(.96)
   landing={root,ship,cargo:apron(root,ship.root)}
  }
  const {root,ship,cargo}=landing,p=touchdown(pad,h)
  root.position.set(p.x,p.y,p.z);root.rotation.y=pad.yaw||0;root.visible=true
  const courier=o.camp?.courier===pad
  // The receiving gantry is not a sealed perimeter. Render the remaining
  // plume on real terrain, rotated with the Earth port, after any berm.
  if(o.storm?.enabled&&landing.dustSite!==pad){
   const old=root.getObjectByName('Tern • ballistic ejecta')
   if(old){old.removeFromParent();old.geometry.dispose();old.material.dispose()}
   landing.dustSite=pad
   landing.dust=grains(root,(u,v)=>{
    const x=.96*(u-X),z=.96*(v-Z)
    return (h(p.x+p.c*x+p.s*z,p.z-p.s*x+p.c*z)-p.y)/.96
   },0)
  }
  if(courier&&landing.mat!==pad){
   if(landing.deck){
    root.remove(landing.deck)
    landing.deck.traverse(m=>{
     if(m.isMesh){m.geometry.dispose();m.material.map?.dispose();m.material.dispose()}
    })
   }
   // Survey the feet at their actual point of contact on local relief.
   landing.mat=pad
   landing.deck=platform((u,v)=>(h(p.x+.96*(u-X),p.z+.96*(v-Z))-p.y)/.96,0,true)
   landing.deck.name='Tern • folding mat'
   landing.deck.position.set(0,0,0);root.add(landing.deck)
  }
  if(landing.deck)landing.deck.visible=courier
  const clock=flightTime(supply.flight,t)
  if(landing.dust)landing.dust(clock,!o.storm?.enabled||pad.sealedPad?0:pad.berm ? .1 : 1)
  ship.root.visible=inView(clock)
  if(ship.root.visible)ship.pose(t,trajectory(clock))
  cargo(supply,t)
  if(renderer?.shadowMap&&abs(t-last)>.083){renderer.shadowMap.needsUpdate=true;last=t}
 }
 function create(detail){
  const pad=platform(h,fixed,detail),ship=lander(detail)
  pad.add(ship.root);scene.add(pad)
  const cargo=detail?apron(pad,ship.root):null,dust=detail?grains(pad,h,fixed):null
  pad.traverse(m=>{if(m.isMesh)m.userData.heroDetail=true})
  return {pad,ship,cargo,dust}
 }
 return (o,now)=>{
  if(landing)landing.root.visible=false
  if(o?.moon){
   if(far)far.pad.visible=false
   if(near)near.pad.visible=false
   const f=marketFlight(o)
   if(!f)return
   const t=o.t-f.arrival,pad=marketPad(o)
   if(!pad||!inView(flightTime(f,t))&&!o.camp?.courier)return
   visit(o,pad,f===o.market?.flight?o.market:o.supply,t)
   return
  }
  if(!o?.crew||!revealed(scene,'tern')){
   if(far)far.pad.visible=false
   if(near)near.pad.visible=false
   return
  }
  fixed??=footprint(h)
  const supply=o.supply,t=supply?.flight?o.t-supply.flight.arrival:Infinity
  const active=inView(t),p=active?trajectory(t):null
  const dist=camera?Math.hypot(camera.position.x-X,camera.position.y-fixed,camera.position.z-Z):0
  const close=dist<(near?.pad.visible?107:88)||active&&camera&&Math.hypot(camera.position.x-X-p.x,camera.position.y-fixed-p.y,camera.position.z-Z-p.z)<79
  const rig=close?(near??=create(true)):(far??=create(false))
  if(near)near.pad.visible=!!close
  if(far)far.pad.visible=!close
  rig.ship.root.visible=active
  if(active)rig.ship.pose(t,p)
  rig.cargo?.(supply,t);rig.dust?.(t)
  if(renderer?.shadowMap&&close){
   const n=supply?.rack?.length||0
   if(lastFlag!==active||active&&abs(t-last)>.083||n!==loaded){
    renderer.shadowMap.needsUpdate=true
    last=t;lastFlag=active;loaded=n
   }
  }
 }
}
// Explicit Watch only. Keep the player's lens and return control on departure.
// Follow the vehicle until the deck is visible, ease toward the receiving
// table during offload, then track the accelerating climb away from North.
export function shotSupply(camera,height,o){
 const flight=marketFlight(o)
 if(!flight)return false
 const t=flightTime(flight,o.t-flight.arrival)
 if(!inView(t))return false
 const p=trajectory(t),transit=ease(t,2,9.2)-ease(t,10.2,16.2)
 const pad=marketPad(o)
 const origin=pad?touchdown(pad,height):{x:X,y:footprint(height),z:Z,c:1,s:0}
 const y=origin.y,high=ease(p.y,2,67),track=ease(t,-22,26)
 const yaw=-1.12+track*.89,scale=max(1,1.34/max(.4,camera.aspect))
 const d=(16.9+high*6.3-transit*2.4+ease(p.y,.1,6)*1.3)*scale
 const dx=p.x*(pad?.96:1),dz=(p.z+.38+transit*6.33)*(pad?.96:1)
 const x=origin.x+dx*origin.c+dz*origin.s,z=origin.z-dx*origin.s+dz*origin.c
 if(pad)p.y*=.96
 const a=x+d*sin(yaw+(pad?.yaw||0)),b=z+d*cos(yaw+(pad?.yaw||0))
 const lift=p.y+y+2.3+(.31-.29*high)*d
 camera.position.set(a,max(height(a,b)+1.85,lift),b)
 camera.lookAt(x,p.y+y+2.24-transit*.43-ease(p.y,.12,6)*1.48,z)
 camera.updateMatrixWorld()
 return true
}
