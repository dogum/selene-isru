// Both skids are welded once per template. Narrow railings, seals and
// fluid lines stay on the near model. The skyline retains the large bands.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {weld} from './frontier.js'
const iron=0x323946,black=0x151a23,white=0xe2e1d8,al=0x939a9e
const blue=0x17628c,aqua=0x88ffee,amber=0xeb8d20,copper=0xb26835
const pi=Math.PI

function skid(name){
 const root=new T.Group()
 root.name=name
 const {box,add,strut,finish}=weld(root)
 const rounded=(c,x,y,z,w,h,d,r)=>add(new RoundedBoxGeometry(w,h,d,1,r),c,[x,y,z])
 const can=(c,x,y,z,r,h,rx=0,rz=0)=>add(new T.CylinderGeometry(r,r,h,20),c,[x,y,z],[rx,0,rz])
 const tube=(c,r,...points)=>{
  for(let i=1;i<points.length;i++)strut(c,points[i-1],points[i],r)
  for(const p of points.slice(1,-1))add(new T.SphereGeometry(r,8,6),c,p)
 }
 const badge=(text,x,y,z,w)=>{
  const h=w*.18
  box(black,[x,y,z],[w+.09,h+.06,.038])
  const c=document.createElement('canvas')
  c.width=512;c.height=96
  const ctx=c.getContext('2d')
  ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='900 75px Arial, sans-serif'
  ctx.fillText(text,256,52,494)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,alphaTest:.45,roughness:.72}))
  face.position.set(x,y,z+.021)
  root.add(face)
 }
 box(iron,[0,.37,0],[5.23,.19,3.95])
 for(const z of [-1.94,1.94]){
  box(black,[0,.23,z],[5.33,.24,.135])
  box(al,[0,.32,z],[5.33,.042,.168])
  for(let i=-7;i<=7;i++)box(iron,[i*.34,.215,z],[.13,.135,.163])
 }
 for(const x of [-2.31,2.31])for(const z of [-1.72,1.72]){
  can(black,x,.062,z,.287,.12)
  can(al,x,.253,z,.169,.33)
  can(amber,x,.286,z,.18,.083)
  can(iron,x,.47,z,.102,.06)
 }
 return {root,box,add,strut,finish,rounded,can,tube,badge}
}

export function makeLab(){
 const {root,box,add,strut,finish,rounded,can,tube,badge}=skid('Sample laboratory')
 // Pressure shell, segmented insulation, double end flanges.
 const body=(x,w,r,c)=>add(new T.CylinderGeometry(r,r,w,8,1,false,pi/8),c,[x,1.94,-.25],[0,0,pi/2])
 body(0,4.95,1.54,iron)
 for(let i=-3;i<=3;i++)body(i*.645,.625,1.58,white)
 for(const d of [-1,1]){
  body(2.36*d,.157,1.62,black);body(2.47*d,.074,1.575,al)
  body(2.54*d,.095,1.35,white)
  can(iron,2.602*d,2.27,-.25,.61,.112,0,pi/2)
  can(blue,2.68*d,2.27,-.25,.508,.065,0,pi/2)
  can(black,2.72*d,2.27,-.25,.405,.064,0,pi/2)
  for(let i=0;i<8;i++){
   const t=i*pi/4
   can(al,2.664*d,2.27+Math.cos(t)*.55,-.25+Math.sin(t)*.55,.042,.061,0,pi/2)
  }
  box(iron,[d*1.95,.66,-.25],[.25,.43,2.75])
  box(blue,[d*2.04,2.07,1.233],[.218,1.07,.057])
 }
 // A lit assay bay behind the sample carousel. Recessed glove ports
 // and a baffled hatch align with the west feed socket.
 rounded(white,-2.43,1.068,.04,.76,.963,1.26,.089)
 box(black,[-2.82,1.04,.04],[.069,.57,.836])
 rounded(iron,0,1.866,1.24,3.66,1.71,.35,.156)
 box(black,[0,2.077,1.456],[3.459,.8,.096])
 for(const x of [-1.1,0,1.1]){
  box(0x1c3547,[x,2.07,1.511],[1.022,.627,.04])
  box(0xd2e7e8,[x,2.339,1.548],[.907,.028,.025],null,true)
  for(const d of [-1,1]){
   const u=x+.241*d
   can(iron,u,1.78,1.58,.157,.131,pi/2)
   can(al,u,1.78,1.66,.133,.051,pi/2)
   can(black,u,1.78,1.71,.108,.09,pi/2)
   can(d<0?amber:al,u,2.014,1.553,.052,.169)
   can(white,u,2.124,1.553,.059,.051)
  }
 }
 badge('SELENE   /   LAB',0,2.577,1.457,1.48)
 for(let i=0;i<10;i++)box(al,[0,1.432-i*.048,1.44],[3.28,.023,.087])
 for(const d of [-1,1]){
  tube(amber,.031,[2*d,.47,1.875],[2*d,1.42,1.875],[2.45*d,1.42,1.875],[2.45*d,.47,1.875])
  box(aqua,[1.452*d,2.573,1.46],[.26,.064,.056],null,true)
 }
 // Roof heat rejection plates and a motorized sample centrifuge.
 box(iron,[0,3.414,-.25],[4.26,.22,1.373])
 for(const d of [-1,1]){
  for(let i=0;i<12;i++)box(al,[d*(.8+i*.114),3.62,-.25],[.073,.229,1.26])
  tube(copper,.047,[d*.59,3.44,.24],[d*.61,3.771,.24],[d*2.104,3.771,.24],[d*2.104,3.44,.24])
 }
 can(black,0,3.613,-.25,.602,.214)
 can(white,0,3.824,-.25,.535,.303)
 const rotor=new T.Group()
 rotor.name='azimuth';rotor.position.set(0,4.02,-.25)
 root.add(rotor)
 const w=weld(rotor)
 w.add(new T.CylinderGeometry(.383,.486,.138,20),blue,[0,0,0])
 for(const d of [-1,1])w.box(white,[d*.24,.078,0],[.162,.035,.137])
 w.finish()
 strut(al,[2,3.63,-.65],[2,4.38,-.65],.024)
 box(amber,[2,4.393,-.65],[.092,.099,.092],null,true)
 finish()
 return root
}

export function makeFuelTank(){
 const {root,box,add,strut,finish,rounded,can,tube,badge}=skid('Cryogenic accumulator')
 const x=-.605,y=2.595,r=1.796
 // Vacuum jacket with polar caps and a bolted equatorial split.
 add(new T.SphereGeometry(r,36,24),white,[x,y,0])
 for(const [dy,h,c] of [[0,.233,blue],[.19,.056,iron],[-.19,.056,iron],[1.24,.08,al],[-1.24,.08,al]]){
  const width=Math.sqrt(r*r-dy*dy)
  can(c,x,y+dy,0,width+.016,h)
 }
 for(let i=0;i<28;i++){
  const t=pi*i/14
  can(al,x+Math.cos(t)*1.807,y,Math.sin(t)*1.807,.03,.32)
 }
 for(const i of [-1,1])for(const j of [-1,1]){
  const X=x+i*1.127,Z=j*1.13
  can(iron,X,1.145,Z,.117,1.45)
  can(amber,X,.685,Z,.143,.207)
  can(al,X,1.82,Z,.168,.173)
  strut(iron,[X,.56,Z],[X,.99,.655*j],.063)
 }
 can(black,x,4.338,0,.503,.141)
 can(al,x,4.489,0,.391,.166)
 can(blue,x,4.572,0,.349,.062)
 // Independent gas receivers, relief risers and a cold-head manifold.
 for(const d of [-1,1]){
  const z=d*.743
  can(iron,1.916,.776,z,.49,.6)
  can(al,1.916,2.134,z,.423,2.35)
  add(new T.SphereGeometry(.424,20,12),al,[1.916,3.306,z])
  for(const t of [1.338,2.822,3.113])can(t===3.113?d<0?amber:blue:iron,1.916,t,z,.455,.13)
  can(black,1.916,3.798,z,.151,.217)
  tube(d<0?copper:al,.069,[x+d*.17,4.5,0],[x+d*.17,4.84,z],[1.916,4.84,z],[1.916,3.901,z])
  for(const u of [.16,1.296])can(iron,u,4.84,z,.098,.136,0,pi/2)
  tube(blue,.069,[2.756*d,.75,-.9],[2.466*d,.75,-.9],[2.466*d,.75,1.535],[1.902,.75,1.535])
  can(iron,2.65*d,.75,-.9,.163,.104,0,pi/2)
 }
 rounded(iron,1.899,1.42,1.604,1.045,1.63,.468,.059)
 box(white,[1.899,1.447,1.847],[.94,1.462,.06])
 for(let i=0;i<7;i++)box(iron,[1.899,1.181-i*.057,1.884],[.754,.029,.053])
 can(black,1.801,1.793,1.891,.235,.075,pi/2)
 can(white,1.801,1.793,1.931,.192,.02,pi/2)
 box(iron,[1.839,1.85,1.945],[.017,.165,.013],[0,0,-.671])
 for(const [i,c] of [amber,aqua,blue].entries())box(c,[2.187,1.738-.127*i,1.89],[.108,.065,.04],null,true)
 for(const d of [-1,1])tube(al,.025,[x+d*.228,.48,1.897],[x+d*.228,1.528,1.897],[x+d*.228,1.998,1.674])
 for(let i=0;i<6;i++)strut(al,[x-.228,.594+i*.174,1.89],[x+.228,.594+i*.174,1.89],.025)
 badge('CRYO   /   72 KG',x,2.922,1.774,1.576)
 finish()
 return root
}

// One clamped qualification article represents the next unit in this
// particular pad's manifest. The deck datum is the bottom of the stand.
// Keep Kite's orange exclusion circle clear, including during the burn.
export function makeProofArticle(){
 const root=new T.Group(),{box,add,strut,finish}=weld(root)
 const ring=(c,y,r,h,top=r)=>add(new T.CylinderGeometry(top,r,h,20),c,[0,y,0])
 box(iron,[0,.067,0],[1.064,.134,1.298])
 box(black,[0,.142,0],[.819,.053,1.21])
 // Flame deflector and tie-downs.
 box(al,[0,.235,0],[.74,.077,.84],[-.278,0,0])
 for(const i of [-1,1]){
  const x=.438*i
  box(amber,[x,.162,0],[.071,.051,1.22])
  for(const j of [-1,1]){
   const z=j*.497
   strut(iron,[x,.13,z],[.301*i,1.16,.244*j],.057)
   strut(al,[x,.168,z],[.32*i,.795,-.302*j],.026)
   box(iron,[x,.141,z],[.167,.172,.172])
   box(amber,[.304*i,1.135,.228*j],[.138,.271,.144])
  }
  // The mast carries the fill lines and the top restraint.
  strut(iron,[.212*i,.1,-.515],[.212*i,3.585,-.515],.045)
  for(let k=0;k<6;k++)strut(al,[.212*i,.263+k*.531,-.515],[-.212*i,.795+k*.531,-.515],.016)
  strut(amber,[.212*i,3.538,-.515],[.173*i,3.538,-.241],.042)
  box(black,[.171*i,3.541,-.231],[.095,.129,.157])
 }
 // First stage, ablative throat, copper cooling jacket, and feed line.
 ring(black,.858,.211,.287,.083)
 ring(copper,.763,.206,.048,.199)
 ring(iron,.994,.159,.118)
 ring(black,1.142,.383,.213)
 ring(white,1.885,.357,1.33)
 ring(amber,1.347,.362,.116)
 ring(blue,2.323,.361,.205)
 for(const y of [1.225,1.57,2.102,2.503])ring(al,y,.365,.031)
 strut(al,[.302,1.159,.23],[.302,2.535,.23],.027)
 for(let i=0;i<6;i++)box(iron,[0,1.685+.052*i,.36],[i%2?.108:.172,.016,.012])
 // Ribbed separation collar and an independently jacketed upper stage.
 ring(black,2.648,.355,.236,.291)
 for(let i=0;i<12;i++){
  const x=Math.cos(i*pi/6),z=Math.sin(i*pi/6)
  strut(al,[x*.356,2.541,z*.356],[x*.29,2.768,z*.29],.012)
 }
 ring(amber,2.782,.301,.068)
 ring(white,3.213,.279,.81)
 ring(iron,3.533,.289,.113)
 ring(amber,3.637,.287,.055)
 ring(white,3.769,.28,.214,.247)
 ring(white,4.061,.247,.37,.085)
 ring(black,4.283,.084,.077,.047)
 box(aqua,[0,3.107,.277],[.076,.037,.017],null,true)
 finish()
 return root
}

// Geometry starts at the nozzle. Scaling Y shortens the jet at cutoff
// without lifting the engine. A widening plume is visible in vacuum.
export function makeProofJet(){
 const root=new T.Group(),{add,finish}=weld(root)
 add(new T.CylinderGeometry(.076,.248,.44,16),0x598fee,[0,-.22,0],null,true)
 add(new T.CylinderGeometry(.146,.076,.272,16),0xdbf9ff,[0,-.136,0],null,true)
 finish()
 return root.children[0]
}
