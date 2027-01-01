import {revealed} from './scenery.js'
// Surveyed ice works. All dimensions in metres. The rig is an observer:
// freight, pack charge, tool travel and malfunctions belong to the shift.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {weld} from './frontier.js'
import {makeDroid} from './droids.js'

const {PI,sin,cos,min,max,hypot}=Math,H=PI/2,signs=[-1,1]
const chalk=0xecece3,zinc=0xacb5b7,alloy=0x707b84,iron=0x333e47,seal=0x171e29,
 orange=0xf27c1d,amber=0xffbb36,teal=0x168b9d,frost=0x8eefff,ice=0x60f5cc
const clamp=n=>min(1,max(0,n))
const ramp=x=>clamp(x)**2*(3-2*clamp(x))
const form=(parent,name,x=0,y=0,z=0)=>{
 const root=new T.Group()
 root.name=name;root.position.set(x,y,z);parent.add(root)
 return root
}
function scrap(root){
 root.removeFromParent()
 root.traverse(m=>{
  if(!m.material)return
  m.material.map?.dispose()
  m.material.dispose()
  if(m.isMesh)m.geometry.dispose()
 })
}
// Bake bolts, linework and service connections into a pair of batches.
function parts(root,detail=true){
 const w=weld(root)
 const B=(c,x,y,z,a,b,d,r=null,lit=false)=>w.box(c,[x,y,z],[a,b,d],r,lit)
 const C=(c,x,y,z,r,h,top=r,n=16,lit=false)=>w.add(new T.CylinderGeometry(top,r,h,detail?n:8),c,[x,y,z],null,lit)
 const R=(c,x,y,z,a,b,d,r)=>detail?w.add(new RoundedBoxGeometry(a,b,d,1,r),c,[x,y,z]):B(c,x,y,z,a,b,d)
 const S=(c,r,x,y,z,a,b,d,n=8)=>w.strut(c,[x,y,z],[a,b,d],r,false,n)
 const cable=(c,r,pts)=>w.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),16,r,6),c,[0,0,0])
 const cap=(c,x,y,z,r,h)=>w.add(new T.SphereGeometry(r,detail?24:10,detail?10:5).scale(1,h/r,1),c,[x,y,z])
 return {B,C,S,R,cable,cap,finish:w.finish}
}
function label(root,text,x,y,z,width,height){
 if(typeof document==='undefined')return
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96
 const g=canvas.getContext('2d')
 if(!g?.fillText)return
 g.fillStyle='#151c25';g.fillRect?.(0,0,512,96)
 g.fillStyle='#fcfaf2';g.font='900 70px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle'
 g.fillText(text,256,52,484)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const plate=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map,roughness:.6}))
 plate.position.set(x,y,z);root.add(plate)
}
// Survey the four jacks and lift the frame above the highest corner.
function base(root,a,h,width,depth,detail){
 const {B,C,finish}=parts(root,detail)
 const pads=[]
 for(const i of signs)for(const j of signs){
  const x=i*(width*.5-.24),z=j*(depth*.5-.24)
  pads.push({x,z,y:h(a.x+x,a.z+z)})
 }
 root.position.set(a.x,max(h(a.x,a.z),...pads.map(p=>p.y))+.63,a.z)
 B(iron,0,-.21,0,width,.31,depth)
 B(zinc,0,-.04,0,width-.09,.08,depth-.09)
 for(const {x,z,y} of pads){
  const dy=y-root.position.y
  C(seal,x,dy,z,.255,.174,.211,10)
  C(zinc,x,dy/2-.145,z,.108,-dy-.29)
  if(detail){
   C(orange,x,-.359,z,.142,.207)
   C(iron,x,dy+.124,z,.14,.123)
   B(seal,x,-.231,Math.sign(z)*depth*.5,.386,.231,.051)
   B(amber,x,-.23,Math.sign(z)*(depth*.5+.03),.223,.092,.021)
  }
 }
 finish()
}
function gauge(root,x,y,z,height,read){
 const meter=form(root,'Buffer level',x,y,z),a=parts(meter)
 a.B(frost,0,height/2,0,.123,height,.021,null,true)
 a.finish()
 return item=>{
  const v=clamp(read(item)||0)
  meter.visible=v>0;meter.scale.y=max(.001,v)
 }
}
function solar(root,detail){
 const {C,B,S,cable,finish}=parts(root,detail)
 C(seal,0,.285,0,.893,.57,.722)
 C(chalk,0,2.16,0,.246,3.43)
 for(const y of [.68,.89,2.9,3.55])C(y<1?iron:orange,0,y,0,.295,.128)
 for(const i of signs){
  B(chalk,i*.68,.471,0,.552,.913,1.38)
  B(seal,i*.68,.512,.696,.444,.655,.027)
  if(!detail)continue
  for(let k=0;k<9;k++)B(zinc,i*.68,.29+k*.058,.722,.36,.023,.038)
  S(alloy,.052,i*.91,.891,0,i*.231,2.25,0)
  cable(seal,.043,[[.23,2.71,.12],[.38,3.23,.16],[.34,3.63,.202],[.48,3.78,.043]])
 }
 finish()
 const hinge=form(root,'PV • azimuth bearing',0,3.8)
 const f=parts(hinge,detail)
 f.B(iron,0,0,0,7.8,.206,.211)
 for(const s of signs){
  f.S(orange,.242,s*.235,0,0,s*.55,0,0)
  const x=2.442*s
  f.B(zinc,x,0,.24,3.84,3.25,.105)
  f.B(0x0b1934,x,0,.307,3.764,3.165,.034)
  if(!detail)continue
  for(const j of signs){
   f.S(alloy,.046,s*.57,0,0,s*4.26,j*1.491,.166)
   f.B(iron,x+j*.923,0,.191,.065,3.17,.108)
   f.B(orange,x+j*1.657,0,.143,.076,.478,.231)
  }
  for(let i=0;i<8;i++)for(let j=0;j<6;j++){
   const u=x+(i-3.5)*.468,d=(j-2.5)*.518
   f.B((i+j)%2?0x21345e:0x293b64,u,d,.334,.451,.496,.019)
   f.B(alloy,u,d,.345,.446,.009,.005)
  }
  for(let i=0;i<3;i++)f.B(zinc,x+(i-1)*.936,0,.35,.021,3.15,.017)
 }
 f.finish()
 return (a,o)=>{
  const angle=1-ramp(((a.progress||0)-.55)/.45)
  hinge.rotation.y=-1.24
  hinge.rotation.x=-.389-(a.state==='building'?angle*.81:0)
  hinge.rotation.order='YXZ'
 }
}
function drill(root,detail){
 const {B,C,S,cable,finish}=parts(root,detail)
 // A four-post counterbalanced feed with a double helix auger.
 for(const i of signs)for(const j of signs){
  const x=.884*i,z=.88*j
  C(iron,x,2.286,z,.131,4.61)
  C(orange,x,.31,z,.167,.595)
  S(zinc,.092,x,4.06,z,1.128*i,.21,z*1.27)
  if(detail){
   C(zinc,.61*i,2.2,.56*j,.044,4.41)
   for(let k=0;k<6;k++)C(alloy,x,.64+k*.61,z,.155,.067)
  }
 }
 B(orange,0,4.481,0,2.119,.413,2.095)
 B(seal,0,4.74,0,2.01,.138,1.917)
 C(iron,0,4.87,0,.455,.217)
 C(seal,0,.431,0,.964,.867)
 C(zinc,0,.832,0,.916,.194,.613)
 if(detail){
  label(root,'CORE   /   ICE',0,4.479,1.052,1.49,.266)
  for(let k=0;k<9;k++)B(zinc,-.646+k*.162,4.829,-.582,.077,.073,.611)
  for(const i of signs){
   cable(orange,.047,[[1.057,.25,i*.85],[1.27,1.35,i*.65],[1.092,3.64,i*.74],[1,4.451,i*.88]])
   S(zinc,.097,i*.64,.91,.493,i*.64,.91,1.07)
  }
 }
 finish()
 if(!detail)return
 const screw=form(root,'Core • rotary head')
 const f=parts(screw)
 f.C(iron,0,1.711,0,.213,3.205)
 f.C(zinc,0,3.178,0,.44,.468)
 f.C(orange,0,3.44,0,.48,.13)
 for(let j=0;j<2;j++){
  const pt=t=>[.362*cos(t+j*PI),.244+t*.127,.362*sin(t+j*PI)]
  for(let i=0;i<46;i++)f.S(j?alloy:zinc,.083,...pt(i*.446),...pt((i+1)*.446),6)
 }
 f.finish()
 return a=>{
  screw.rotation.y=(a.progress||0)*PI*34
  screw.position.y=.48*cos((a.progress||0)*PI*2)
 }
}
function plant(root,detail){
 // Two-stage condenser. The gold insulated still feeds a vertical water
 // manifold behind the maintenance platform. Radiator fins face away.
 const {B,C,R,cap,S,cable,finish}=parts(root,detail)
 B(iron,0,.34,0,3.85,.68,2.92)
 B(iron,-.3,2.11,-1.181,3.14,2.939,.232)
 for(const s of signs){
  const x=-.48+s*.68
  C(s===1?chalk:0xce9140,x,1.92,0,.588,2.39,.588,24)
  cap(chalk,x,3.1,0,.588,.351)
  for(const y of [.832,2.98]){
   C(s===1?teal:iron,x,y,0,.611,.164,.611,24)
   C(zinc,x,y+.102,0,.613,.042,.613,24)
  }
  C(iron,x,3.435,0,.246,.127)
  S(alloy,.071,x,3.483,0,x,3.868,0)
  if(!detail)continue
  S(orange,.037,x-.503,.297,1.38,x-.503,1.58,1.38)
  S(orange,.037,x-.493,1.58,1.38,x+.711,1.58,1.38)
  S(orange,.037,x-.493,1.183,1.38,x+.711,1.183,1.38)
  cable(zinc,.056,[[x,.99,.445],[x,1.03,.818],[x,.83,.89],[x,.392,.889]])
  for(let k=0;k<5;k++)C(alloy,x,1.1+k*.362,0,.597,.043,.597,24)
 }
 S(zinc,.087,-1.16,3.864,0,1.417,3.864,0)
 S(teal,.096,1.416,3.87,0,1.416,1.128,0)
 R(chalk,1.432,1.797,0,.882,2.294,2.656,.092)
 B(seal,1.434,1.83,1.327,.697,1.611,.095)
 for(let k=0;k<3;k++)B(k===0?frost:ice,1.438,2.318-k*.142,1.385,.533,.053,.026,null,true)
 if(detail){
  for(let i=0;i<21;i++){
   const x=-1.77+i*.145
   B(zinc,x,2.093,-1.356,.065,2.841,.232)
   B(alloy,x,.714,1.039,.072,.09,.716)
  }
  for(let i=0;i<6;i++)B(alloy,1.434,1.191+i*.085,1.389,.534,.031,.031)
  S(orange,.037,.909,.358,1.38,.909,1.58,1.38)
  label(root,'DISTILL',1.431,2.509,1.385,.613,.137)
  label(root,'PROCESS    /    02',-.63,.391,1.464,2.004,.343)
  for(const y of [1.4,2.59])C(iron,1.415,y,0,.156,.135)
  for(const s of signs)S(zinc,.055,1.415,3.22,.483*s,1.415,3.86,0)
 }
 finish()
 if(!detail)return
 const pump=form(root,'Cycling pump',1.433,1.739,1.397),p=parts(pump)
 p.S(alloy,.119,0,0,-.031,0,0,.101)
 for(const s of signs)p.B(amber,s*.164,0,.124,.214,.088,.03)
 p.finish()
 return a=>{pump.rotation.z=(a.progress||0)*PI*4}
}
function tank(root,detail){
 const {B,C,S,cap,cable,finish}=parts(root,detail)
 C(seal,0,.238,0,1.397,.474)
 C(zinc,0,.543,0,1.331,.228,1.19)
 C(chalk,0,2.215,0,1.181,3.184,1.181,32)
 cap(chalk,0,3.792,0,1.183,.679)
 C(seal,0,4.482,0,.383,.177)
 C(zinc,0,4.602,0,.431,.083)
 for(const y of [.875,3.61]){
  C(teal,0,y,0,1.205,.215,1.205,32)
  C(zinc,0,y+.145,0,1.222,.053,1.222,32)
  if(detail)for(let k=0;k<20;k++)C(alloy,1.217*cos(k*PI/10),y+.16,1.217*sin(k*PI/10),.034,.127,.034,6)
 }
 B(seal,0,2.387,1.155,.388,2.199,.148)
 S(alloy,.081,1.411,.443,0,1.411,4.852,0)
 if(detail){
  cable(zinc,.077,[[0,4.548,0],[.043,4.852,0],[.405,4.931,0],[1.23,4.931,0],[1.409,4.804,0]])
  cable(teal,.087,[[1.411,.524,0],[1.412,.314,0],[1.418,.226,.37],[1.421,.222,1.55]])
  for(const y of [.562,1.51,3.465,4.602])C(iron,1.411,y,0,.143,.164)
  for(let k=0;k<13;k++)B(k%3?alloy:chalk,.121,1.419+k*.157,1.238,k%3?.042:.079,.034,.013)
  for(const s of signs){
   B(iron,0,1.123,s*1.223,1.354,.347,.104)
   S(zinc,.026,s*.19,1.286,1.225,s*.19,3.467,1.225)
  }
  label(root,'H₂O   /   01',0,1.123,1.278,1.272,.295)
 }
 finish()
 return gauge(root,-.034,1.415,1.247,1.904,a=>a.storage.water/a.capacity.water)
}
// The coupler aligns to the moving truck's fill hatch during the actual
// service interval. Retract before its departure. The arm slews over the
// bay, so no separate "loading" vehicle or extra arrival clock is needed.
function crane(root,h){
 const arm=form(root,'Dock • arm',0,4.612,0)
 const a=parts(arm)
 a.B(orange,0,0,0,.338,.32,1)
 a.B(iron,0,.139,0,.367,.073,.969)
 a.B(zinc,0,.19,0,.1,.109,.947)
 a.finish()
 const sink=form(root,'Dock • stem'),b=parts(sink)
 b.C(zinc,0,-.5,0,.068,1)
 b.finish()
 const cap=form(root,'Dock • coupling'),c=parts(cap)
 c.C(iron,0,.124,0,.134,.289)
 c.C(amber,0,.055,0,.176,.074)
 c.finish()
 return (d,o)=>{
  const v=Object.values(o.motors?.units||{}).find(w=>w.trip?.site===d.id&&w.leg==='district'&&w.service>0)
  const u=v?ramp(min(v.service,1-v.service)*4):0
  const z=v?v.z+sin(v.yaw)*(v.kind==='tanker'?.25:.68)-root.parent.position.z:0
  const x=v?v.x-cos(v.yaw)*(v.kind==='tanker'?.25:.68)-root.parent.position.x:0
  const L=1.24+(hypot(x,z)-1.24)*u
  const turn=Math.atan2(x,z)+H
  const angle=-H+Math.atan2(sin(turn),cos(turn))*u
  arm.rotation.y=angle;arm.scale.z=L;arm.position.set(.5*L*sin(angle),4.612,.5*L*cos(angle))
  const y=v?h(v.x,v.z)-root.parent.position.y+(v.kind==='tanker'?3.085:2.156):0
  cap.position.set(L*sin(angle),3.821+(min(4.184,y)-3.821)*ramp((u-.76)/.24),L*cos(angle))
  sink.position.set(cap.position.x,4.6,cap.position.z);sink.scale.y=4.6-cap.position.y
 }
}
function rack(root,detail,h){
 const {B,C,R,S,finish}=parts(root,detail)
 C(seal,0,2.24,0,.158,4.48)
 C(orange,0,4.363,0,.244,.322)
 R(chalk,0,.92,0,2.114,1.788,1.823,.099)
 B(iron,0,1.023,.884,1.982,1.148,.141)
 B(seal,0,.48,.981,1.33,.243,.09)
 B(orange,0,1.773,0,2.162,.127,1.899)
 if(detail){
  for(const i of signs){
   S(alloy,.059,i*.882,1.825,0,0,3.756,0)
   for(let k=0;k<7;k++)B(iron,i*1.066,.751+k*.124,0,.035,.057,1.426)
  }
  for(let k=0;k<12;k++)B(alloy,-.586+k*.106,.437,1.043,.021,.163,.013)
  label(root,'LOAD   /   OUT',0,1.478,.958,1.273,.215)
 }
 finish()
 const crates=form(root,'Kit cassettes',-.858,.921,.966),u=parts(crates)
 u.B(amber,.85,0,0,1.7,.64,.039)
 u.finish()
 const load=detail?crane(root,h):null
 return (a,o,d)=>{
  crates.visible=a.storage.kits>0;crates.scale.x=max(.001,clamp(a.storage.kits/a.capacity.kits))
  load?.(d,o)
 }
}
// The five pressure sleeves share a manifold. A lit orange spine means
// the sleeve is releasing heat. Cyan means a charged sleeve is on standby.
function cassette(root,detail){
 const {B,R,C,S,cable,finish}=parts(root,detail)
 R(chalk,0,.24,0,3.03,.47,1.38,.071)
 B(seal,0,.237,.678,2.742,.279,.054)
 B(iron,0,1.17,-.288,2.708,1.493,.297)
 B(iron,0,1.894,0,3.074,.32,1.206)
 B(chalk,0,2.051,0,3.106,.069,1.24)
 B(orange,0,1.731,.558,2.676,.052,.063)
 for(const i of signs){
  const x=i*1.389
  B(zinc,x,1.103,0,.207,1.453,1.175)
  B(seal,x,1.104,.578,.169,1.21,.058)
  if(!detail)continue
  S(orange,.042,x,.557,.696,x,1.616,.696)
  for(const y of [.582,1.592])S(alloy,.042,x,y,.524,x,y,.696)
  S(iron,.055,x,.5,-.644,x,1.742,-.207)
  cable(i===1?teal:orange,.049,[[x,.03,-.787],[x,.275,-.77],[x,.525,-.693],[x,1.58,-.711],[x,1.874,-.652],[x*.91,1.876,-.44]])
  for(const y of [.546,1.491])C(iron,x,y,-.711,.079,.11)
 }
 if(detail){
  for(let i=0;i<=5;i++){
   const x=(i-2.5)*.501
   B(alloy,x,1.105,.191,.048,1.288,.644)
   B(zinc,x,1.124,.497,.063,1.084,.075)
   for(const y of [.666,1.528])S(seal,.018,x,y,.53,x,y,.547,6)
  }
  for(let i=0;i<21;i++)B(alloy,0,.533+i*.059,-.492,2.53,.027,.148,[.25,0,0])
  label(root,'HAB   /   THERMAL',0,1.902,.607,1.573,.236)
  label(root,'40 L',1.095,1.901,.607,.381,.19)
 }
 const slots=[]
 for(let i=0;i<5;i++){
  const x=(i-2)*.501
  B(seal,x,2.086,0,.405,.042,.908)
  B(zinc,x,.513,.181,.448,.087,.674)
  if(detail){
   C(iron,x,.576,.239,.066,.076)
   C(teal,x,1.633,.239,.084,.197)
   B(seal,x,1.578,.329,.249,.118,.071)
  }
  const slot=form(root,'Thermal • sleeve '+(i+1),x,.578,.222)
  const s=parts(slot,detail)
  // A 0.36 × 0.78 × 0.16 m bladder leaves room for welds and expansion.
  s.R(chalk,0,.505,0,.36,.78,.16,.071)
  s.B(teal,0,.505,.081,.184,.588,.016)
  if(detail){
   for(const y of [.289,.711]){
    s.B(alloy,0,y,.01,.383,.055,.209)
    s.B(iron,0,y,.127,.075,.084,.041)
   }
   for(const y of [.071,.946])s.C(zinc,0,y,0,.051,.156)
   s.B(amber,0,.847,.082,.212,.05,.016)
  }
  s.finish()
  const lamp=form(root,'Thermal • indicator '+(i+1),x),l=parts(lamp)
  l.B(0xffffff,0,.235,.707,.37,.12,.014,null,true)
  l.B(0xffffff,0,2.115,0,.326,.022,.793,null,true)
  l.B(0xffffff,0,1.074,.316,.081,.193,.017,null,true)
  l.finish()
  slots.push({slot,lamp})
 }
 finish()
 const meter=form(root,'Thermal • heat level',0,.782,.339),bar=parts(meter)
 bar.B(amber,0,.286,0,.064,.572,.011,null,true)
 bar.finish()
 const low=form(root,'Thermal • low reserve',-1.112,1.904,.613),c=parts(low)
 c.B(amber,0,0,0,.217,.132,.016,null,true)
 for(const i of signs){
  c.B(amber,i*2.298,.183,-.627,.139,.02,.82,null,true)
  c.B(amber,i*2.298,-1.635,.102,.139,.134,.02,null,true)
 }
 c.finish()
 return (a,o)=>{
  // Several racks share one target. Show each deployed block only once.
  const w=o.region.watch,n=a.storage.blocks
  let hot=w?.dark?w.used:0,ready=0,prior=true
  for(const b of o.region.hub.items)if(b.kind==='cassette'){
   ready+=b.storage.blocks
   if(b===a)prior=false
   if(prior)hot=max(0,hot-b.capacity.blocks+b.storage.blocks+Number(!!b.storage.jacket))
  }
  hot=min(hot,a.capacity.blocks-n-Number(!!a.storage.jacket))
  low.visible=!!w?.active&&!w.dark&&ready<w.target
  meter.visible=a.progress>0
  meter.position.x=(n+hot-2)*.501
  meter.scale.y=max(.001,a.progress)
  const frequency=.77+.23*sin(o.t*4)
  if(low.visible)low.children[0].material.color.setScalar(frequency)
  slots.forEach(({slot,lamp},i)=>{
   const warming=i<hot,filling=i===n+hot&&(a.progress>0||!!a.storage.jacket)
   slot.visible=i<n+hot||filling
   lamp.visible=slot.visible
   if(!lamp.visible)return
   const color=lamp.children[0].material.color
   color.setHex(warming?0xff803b:filling?(a.kw>0?amber:alloy):frost)
   if(warming||filling&&a.kw>0)color.multiplyScalar(frequency)
  })
 }
}
const models={rack,solar,drill,plant,tank,cassette}
const decks={cassette:[3.24,1.95],rack:[2.47,2.24],solar:[2.2,2.14],drill:[2.94,2.94],plant:[4.195,3.252],tank:[3.531,3.521]}
export function fieldModule(kind){
 const root=new T.Group(),h=()=>0
 base(root,{x:0,z:0},h,...decks[kind],true)
 models[kind](root,true,h)
 return root
}
function machine(parent,a,h){
 const root=form(parent,a.kind+' • '+a.id)
 root.userData.itemId=a.id
 const [width,depth]=decks[a.kind]
 // The feet exist as soon as the kit is unpacked. Each upper assembly
 // rises from its own pallet while the worker locks the skids in place.
 base(root,a,h,width,depth,true)
 const lod=[]
 return {root,update(item,o,d,distance){
  const near=distance<(lod[1]?.g.visible?69:61),index=Number(near)
  if(!lod[index]){
   const g=form(root,near?'Detail':'Skyline')
   lod[index]={g,pose:models[a.kind](g,near,h)}
   g.traverse(m=>{if(m.isMesh)m.userData.heroDetail=true})
  }
  if(lod[1-index])lod[1-index].g.visible=false
  const {g,pose}=lod[index]
  g.visible=true
  const u=item.state==='building'?ramp(item.progress):1
  g.scale.y=.175+.825*u
  pose?.(item,o,d)
 }}
}
function worker(parent,h,index){
 const root=form(parent,'Field worker')
 const far=form(root,'Survey • silhouette')
 const {B,C,finish}=parts(far,false)
 B(iron,0,.98,0,.29,.256,.212)
 B(chalk,0,1.246,0,.384,.323,.229)
 C(chalk,0,1.569,.009,.121,.224)
 B(seal,0,1.562,.092,.23,.155,.139)
 for(const i of signs){
  B(chalk,i*.23,1.126,0,.117,.522,.132)
  B(iron,i*.107,.462,0,.11,.895,.098)
  for(const y of [.23,.664])B(chalk,i*.107,y,0,.123,.273,.156)
  B(seal,i*.107,.047,.049,.136,.093,.231)
 }
 finish()
 let hero,last,walk=0
 return {root,update(a,o,d,camera){
  const distance=camera?hypot(a.x-camera.position.x,a.z-camera.position.z,h(a.x,a.z)-camera.position.y):0
  const moving=last?hypot(a.x-last.x,a.z-last.z):0
  if(moving<12)walk+=moving
  last={x:a.x,z:a.z}
  root.position.set(a.x,h(a.x,a.z),a.z);root.rotation.y=a.yaw||0
  const near=distance<(hero?.root.visible?27:23)
  far.visible=!near
  if(hero)hero.root.visible=near
  if(!near)return
  if(!hero){hero=makeDroid(index%4);root.add(hero.root)}
  const part=d.items.find(b=>b.state==='building')
  const phase=part?.progress||d.work||a.progress||0
  const rolling=moving>.001
  const reach=phase>0&&phase<1&&!rolling?1.61+.826*sin(phase*PI*10):0
  const carry=d.ticket&&d.work>0&&d.work<.001?'Filter kit':''
  hero.pose({x:a.x,z:a.z,yaw:a.yaw,walk,rolling,carry,work:reach},h,o.t)
 }}
}
// Connect the nearest compatible modules via low, collared ground lines.
// Build once per change in topology, never once per frame.
function umbilicals(root,list,h){
 const g=form(root,'Field • vacuum lines')
 const {S,C,finish}=parts(g)
 function pipe(a,b,c,r){
  const n=Math.ceil(hypot(a.x-b.x,a.z-b.z)/1.2)
  const point=k=>{
   const x=a.x+(b.x-a.x)*k/n,z=a.z+(b.z-a.z)*k/n
   return [x,h(x,z)+r*.78,z]
  }
  for(let i=0;i<n;i++){
   S(c,r,...point(i),...point(i+1),6)
   if(i%3===0)S(zinc,r*1.31,...point(i),...point(i+.145),6)
  }
  for(const [x,y,z] of [point(0),point(n)])C(c,x,y+.34,z,r,.68,r,8)
 }
 const links={cassette:['tank',teal,.067],tank:['plant',teal,.089],drill:['plant',alloy,.112],plant:['solar',orange,.052],rack:['tank',teal,.078]}
 for(const a of list){
  const link=links[a.kind]
  if(!link)continue
  let nearest,dist=Infinity
  for(const b of list)if(b.kind===link[0]){
   const r=hypot(a.x-b.x,a.z-b.z)
   if(r<dist){nearest=b;dist=r}
  }
  if(nearest&&dist>0)pipe(a,nearest,link[1],link[2])
 }
 finish();return g
}
const warnings={
 kits:'KITS LOW',power:'NO POWER',full:'TANK FULL',service:'SERVICE',relay:'NO LINK',depleted:'DRY SEAM',water:'LOW WATER'
}
const colors={kits:0xffb33b,power:0xffbd40,full:0x8be5ff,service:0xff7152,relay:0xff805e,depleted:0xec9a6e,water:0xffbc53}
function signal(parent,d,h){
 const root=form(parent,'Field • status mast',d.x,h(d.x,d.z+3.6),d.z+3.6)
 const f=parts(root)
 f.C(seal,0,.087,0,.338,.264,.219)
 f.C(chalk,0,2.466,0,.052,4.69,.042,8)
 f.C(iron,0,1.029,0,.089,1.92,.089,8)
 f.C(orange,0,1.913,0,.107,.348)
 f.C(seal,0,4.721,0,.205,.124)
 f.C(seal,0,5.225,0,.19,.113)
 f.finish()
 const top=form(root,'Field • warning lights'),lens=parts(top)
 lens.C(0xffffff,0,4.978,0,.168,.398,.168,12,true)
 for(const s of signs)lens.B(0xffffff,0,1.128,.09*s,.046,1.094,.018,null,true)
 lens.finish()
 // Double-sided caution triangle on the mast. Sensor labels are drawn
 // in world space separately and keep the pointing target in metres.
 const hazard=form(root,'Field • hazard triangle',0,4.064,0),p=parts(hazard)
 p.B(seal,0,0,0,1.417,1.149,.092)
 for(const s of signs){
  const z=.051*s
  p.B(amber,0,-.393,z,1.117,.079,.014,null,true)
  p.B(amber,0,-.202,z,.106,.095,.014,null,true)
  p.B(amber,0,.041,z,.082,.265,.014,null,true)
  for(const i of signs)p.B(amber,i*.269,.029,z,.084,1.029,.014,[0,0,i*.568],true)
 }
 p.finish()
 const mat=new T.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false})
 const mark=new T.Sprite(mat)
 mark.userData.district=d.index
 mark.name='Field • '+d.name
 mark.position.set(root.position.x,root.position.y+7.982,root.position.z)
 mark.center.set(.5,.5);parent.add(mark)
 let ctx,key
 if(typeof document!=='undefined'){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
  ctx=canvas.getContext('2d')
  mat.map=new T.CanvasTexture(canvas);mat.map.colorSpace=T.SRGBColorSpace
 }
 function paint(name,warning,color,short){
  if(!ctx?.clearRect)return
  const c=ctx
  c.clearRect(0,0,512,128)
  c.beginPath()
  if(c.roundRect)c.roundRect(4,4,504,120,22)
  else c.rect(4,4,504,120)
  c.fillStyle='#07121af0';c.fill()
  c.lineWidth=4;c.strokeStyle=color;c.stroke()
  c.fillStyle=color
  c.beginPath()
  if(short){
   c.moveTo(62,21);c.lineTo(104,99);c.lineTo(20,99);c.closePath();c.fill()
   c.fillStyle='#10171e';c.fillRect(56,49,12,25);c.fillRect(56,79,12,10)
  }else{
   c.arc(59,63,26,0,2*PI);c.fill()
   c.fillStyle='#10171e';c.beginPath();c.arc(59,63,13,0,2*PI);c.fill()
  }
  c.fillStyle='#e6f3fa';c.font='600 38px Arial, sans-serif';c.fillText(name,123,49,361)
  c.fillStyle=color;c.font='bold 48px monospace';c.fillText(warning,121,102,366)
  mat.map.needsUpdate=true
 }
 return {mark,update(d,o,camera,range){
  const short=!!d.issue
  const color=colors[d.issue]||(['surveying','building','paused'].includes(d.status)?amber:ice)
  const text=d.ticket&&d.issue==='service'?'SERVICING':warnings[d.issue]||(d.status==='unknown'?'SURVEY':d.status.toUpperCase())
  const signature=d.name+text
  root.visible=d.status!=='unknown'
  hazard.visible=short
  top.children[0].material.color.setHex(color).multiplyScalar(short?.78+.22*sin(o.t*5):1)
  const p=camera?.position
  mark.visible=range>21&&range<(short?220:root.visible&&d.status!=='surveyed'?145:85)&&(!p||p.y>root.position.y+5.9)
  if(!mark.visible)return
  if(key!==signature){
   key=signature
   paint(d.name,text,'#'+color.toString(16).padStart(6,'0'),short)
  }
  const depth=camera?camera.position.distanceTo(mark.position):range
  const width=max(2.5,min(27,.158*depth))
  mark.scale.set(width,width*.25,1)
 }}
}
function buildDistrict(scene,d,h){
 const root=form(scene,'District • '+d.name)
 root.userData.district=d.index
 const mast=d.index==null?null:signal(root,d,h)
 const devices=new Map()
 let topology='',lines
 return {root,mark:mast?.mark,update(d,o,camera){
  const p=camera?.position
  const range=p?hypot(p.x-d.x,p.z-d.z,p.y-h(d.x,d.z)):0
  mast?.update(d,o,camera,range)
  const present=new Set(),solid=[]
  let changed=false
  for(const a of d.items){
   if(a.state==='planned')continue
   const mobile=a.kind==='survey'
   if(!mobile&&!models[a.kind])continue
   const key=mobile?a.id:[a.id,a.kind,a.x,a.z].join('|')
   present.add(key)
   let m=devices.get(key)
   if(!m){
    m=mobile?worker(root,h,d.index):machine(root,a,h)
    devices.set(key,m);changed=true
   }
   if(!mobile)solid.push(a)
   m.update(a,o,d,mobile?camera:p?p.distanceTo(m.root.position):0)
  }
  for(const [key,m] of devices)if(!present.has(key)){
   scrap(m.root);devices.delete(key);changed=true
  }
  if(changed){
   const signature=solid.map(a=>a.id+'@'+a.x+','+a.z).join('/')
   if(signature!==topology){
    topology=signature
    if(lines)scrap(lines)
    lines=umbilicals(root,solid,h)
   }
  }
  return changed||range<66&&(d.status==='building'||d.status==='surveying'||d.kw>0||d.work>0)
 }}
}
export function districtRig({scene,height:h,camera,renderer}){
 const sites=new Map()
 let last=-Infinity
 function update(o,now=o?.t||0){
  const region=o?.crew&&revealed(scene,'thermal')?o.region:null
  const fields=region?.districts||[]
  const hub=region?.hub
  const showHub=hub&&(fields.some(d=>['building','running','paused','depleted'].includes(d.status))
   ||o.region.watch&&hub.items.some(a=>a.kind==='cassette'&&a.state!=='planned'))
  const list=showHub?[...fields,hub]:fields
  let changed=false
  for(const [id,row] of sites)if(!list.some(d=>d.id===id&&d.x===row.x&&d.z===row.z)){
   scrap(row.model.root);sites.delete(id);changed=true
  }
  for(const d of list){
   let row=sites.get(d.id)
   if(!row){
    row={x:d.x,z:d.z,model:buildDistrict(scene,d,h)}
    sites.set(d.id,row)
   }
   if(row.model.update(d,o,camera))changed=true
  }
  if(changed&&renderer?.shadowMap&&(now<last||now-last>=.13)){
   last=now;renderer.shadowMap.needsUpdate=true
  }
 }
 update.beacons=()=>Array.from(sites.values(),row=>row.model.mark).filter(m=>m?.visible)
 return update
}
