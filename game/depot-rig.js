import {revealed} from './scenery.js'
// North Depot. Coordinates below are metres from the centre of the landing disc.
// The pads share a datum with the flight solver, independent of camera distance.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {weld} from './frontier.js'
import {receiver} from './receiving-dock.js'

export const depotObstacles=[
 [151,-145,3.52],[146,-145,2.1],[143,-145,2.1],[140,-145,2.1],
 [137,-145,2.3],[136,-147.5,2],[136,-142.5,1.7],[136,-140,1.15],
 [155,-124,6.2],[155,-116,4.2]
]
const {x:x0,z:z0}=receiver
const ivory=0xe3e2d8,slate=0x303944,carbon=0x10141c,metal=0x969ea7,rust=0xeb6517,
 amber=0xf6ad32,ice=0x7eeaff,signal=0x53ffd7,white=0xf5f2df
const kinds=['spares','stores','feed'],accents=[amber,0x5fcded,0xc2ccdb]
const lane=i=>-8.43-i*1.68
const intake=-5.08,dispatch=-6.75
const tau=Math.PI*2
const clamp=n=>Math.min(1,Math.max(0,n))
const smooth=t=>t*t*(3-2*t)
function group(name,parent){
 const g=new T.Group()
 g.name=name
 parent?.add(g)
 return g
}

// Single stencil sheet, shared by the wayfinding pylon, bins and bridge.
function labels(parent,local){
 const list=[]
 return {
  print(id,x,y,z,w,h,yaw=0){
   if(typeof document==='undefined')return
   const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
   for(let i=0;i<4;i++)uv.setY(i,(7-id+.02+.96*uv.getY(i))/8)
   list.push(g.rotateY(yaw).translate(x,y,z))
  },
  finish(){
   if(!list.length)return
   const canvas=document.createElement('canvas')
   canvas.width=512;canvas.height=512
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white';ctx.font='900 54px Arial, sans-serif'
   ctx.textAlign='center';ctx.textBaseline='middle'
   ;(local?['ICE    EXCHANGE','TRADE  /  01','RAW ICE','PALLETS','INGOTS','IN','OUT']:['NORTH     DEPOT','ND    /    01','SPARES','STORES','FOUNDRY','IN','OUT'])
    .forEach((s,i)=>ctx.fillText(s,256,34+i*64,493))
   const map=new T.CanvasTexture(canvas)
   map.colorSpace=T.SRGBColorSpace
   map.anisotropy=4
   parent.add(new T.Mesh(mergeGeometries(list),new T.MeshStandardMaterial({map,alphaTest:.4,roughness:.68})))
   list.forEach(g=>g.dispose())
  }
 }
}

function build(ground,near,local=false){
 const root=group(near?'North Depot':'North Depot • skyline')
 const {box:B,strut:S,add,finish}=weld(root),sign=labels(root,local)
 const tube=(c,x,y,z,r,h,n=12,top=r)=>add(new T.CylinderGeometry(top,r,h,n),c,[x,y,z])
 const foot=(x,z,upper,r)=>{
  const y=ground(x,z)
  tube(slate,x,y-.018,z,r,.21,10,r*.81)
  S(metal,[x,y,z],[x,upper,z],r*.34)
  if(!near)return
  tube(rust,x,y+.16,z,r*.56,.186)
  tube(carbon,x,upper-.105,z,r*.61,.204)
  tube(metal,x,upper-.03,z,r*.72,.052)
 }
 // Uphill terrain rises 1.45 m within this radius. The open truss on the
 // downhill face carries the landing skin without flattening the landscape.
 tube(slate,0,1.36,0,3.47,.28,24)
 tube(metal,0,1.49,0,3.46,.04,24)
 tube(carbon,0,1.518,0,3.36,.024,24)
 tube(rust,0,1.537,0,3.16,.014,32)
 tube(slate,0,1.552,0,3.02,.016,32)
 tube(carbon,0,.72,0,1.87,1.32,12)
 for(let i=0;i<16;i++){
  const a=i*tau/16,c=Math.cos(a),s=Math.sin(a)
  const radial=(color,r,y,dims,lit=false)=>B(color,[r*c,y,r*s],dims,[0,-a,0],lit)
  if(i%2===0){
   foot(c*2.62,s*2.62,1.25,.32)
   if(near){
    const y=ground(c*2.62,s*2.62)+.22
    S(metal,[c*2.62,y,s*2.62],[c*2,1.22,s*2],.074)
   }
  }
  if(i%2===0||near){
   radial(carbon,3.31,1.57,[.19,.16,.32])
   radial(i%4?ice:amber,3.31,1.66,[.14,.055,.23],true)
  }
  if(!near)continue
  radial(metal,2.775,1.563,[.395,.006,i%4?.045:.26])
  radial(carbon,1.59,1.562,[2.28,.004,.022])
  radial(metal,3.445,1.343,[.049,.207,.442])
  radial(i%2?amber:carbon,3.478,1.345,[.032,.128,.302])
  tube(metal,c*3.21,1.54,s*3.21,.048,.058,6)
 }
 if(near){
  // Painted targeting bars and an asymmetric centre fiducial.
  for(const side of [-1,1])B(ivory,[side*.73,1.573,0],[.16,.012,2.38])
  B(ivory,[0,1.573,0],[1.314,.012,.19])
  B(amber,[0,1.573,-1.025],[.64,.012,.34])
 }

 // Gantry. Its east end stops outside the flight envelope. Only the
 // telescopic pick arm is ever allowed inside the edge of the disc.
 B(slate,[-8.9,1.026,0],[9.85,.41,3.58])
 B(metal,[-8.9,1.255,0],[9.79,.08,3.5])
 for(const s of [-1,1]){
  const z=s*1.56
  for(const x of [-13.17,-4.18]){
   foot(x,z,.857,.421)
   B(amber,[x,3.96,z],[.37,5.82,.365])
   B(slate,[x,1.77,z],[.51,1.038,.47])
   if(!near)continue
   B(metal,[x,3.91,z+s*.19],[.18,5.68,.047])
   for(const y of [2.2,2.54,6.55])B(carbon,[x,y,z],[.391,.15,.38])
   const dx=x<-9?1:-1
   S(metal,[x,5.26,z],[x+1.33*dx,6.76,z],.124)
   for(const b of [-1,1])S(carbon,[x+b*.12,2.7,z+s*.2],[x+b*.12,6.49,z+s*.2],.031)
   B(white,[x,6.42,z+s*.215],[.253,.057,.074],null,true)
  }
  B(rust,[-8.69,6.914,z],[9.46,.5,.367])
  B(carbon,[-8.69,7.197,z],[9.55,.093,.243])
  if(!near)continue
  for(const x of [-11.17,-8.5,-6.24])foot(x,z,.845,.331)
  for(const y of [6.69,7.137])B(metal,[-8.69,y,z],[9.55,.059,.403])
  for(let j=0;j<8;j++){
   const x=-12.862+j*1.186
   B(carbon,[x,.984,z+s*.239],[1.069,.213,.041])
   for(let k=0;k<3;k++)B(metal,[x+(k-1)*.303,1,z+s*.268],[.044,.202,.021])
   B(slate,[x,6.925,z+s*.185],[.071,.39,.045])
   B(j%2?amber:slate,[x-.207,6.929,z+s*.191],[.144,.41,.018],[0,0,-.36])
  }
  B(carbon,[-8.68,6.922,z+s*.227],[5.426,.509,.08])
  sign.print(0,-8.68,6.925,z+s*.271,4.53,.404,s>0?0:Math.PI)
  for(let i=0;i<5;i++){
   const x=-5.08-i*1.68
   B(carbon,[x,1.423,s*1.484],[1.543,.492,.147])
   B(i<2?rust:accents[i-2],[x,1.257,s*1.569],[1.39,.066,.034])
   sign.print(i<2?5+i:i,x,1.491,s*1.561,i===4?1.31:1.53,.196,s>0?0:Math.PI)
  }
  // Radiator slats at the rear and a handrail on the front service walk.
  if(s<0){
   B(slate,[-9.94,2.693,-1.49],[4.87,2.74,.18])
   for(let j=0;j<21;j++)B(metal,[-9.94,1.453+j*.126,-1.619],[4.68,.047,.203],[.34,0,0])
  }else{
   for(let j=0;j<7;j++)S(amber,[-12.59+j*1.285,1.67,1.64],[-12.59+j*1.285,2.41,1.64],.029)
   for(const y of [2.01,2.4])S(amber,[-12.59,y,1.64],[-4.88,y,1.64],.033)
  }
 }
 for(const x of [intake,dispatch,lane(0),lane(1),lane(2)]){
  B(slate,[x,1.474,0],[1.544,.348,1.676])
  if(!near)continue
  for(let i=0;i<8;i++)S(metal,[x-.623+i*.178,1.684,-.747],[x-.623+i*.178,1.684,.747],.063)
  for(const s of [-1,1])B(carbon,[x,1.64,s*.817],[1.54,.201,.111])
 }
 // Relay and insulated docking controls. The western kiosk faces the
 // road so a driver can read the berth sign from the cab.
 const xf=-15,zf=-2.14
 B(ivory,[-14.972,1.674,.79],[3,3.3,3.28])
 B(carbon,[-14.972,3.354,.79],[3.118,.205,3.412])
 B(rust,[-14.972,2.756,.79],[3.04,.242,3.332])
 for(const s of [-1,1])for(const v of [-1,1]){
  foot(xf+s*1.307,.83+v*1.349,.17,.34)
  B(slate,[xf+s*1.46,1.725,.79+v*1.611],[.153,3.325,.128])
 }
 if(near){
  for(const side of [-1,1]){
   B(carbon,[xf+side*1.51,1.446,.807],[.098,1.72,2.55])
   for(let i=0;i<14;i++)B(metal,[xf+side*1.594,.717+.112*i,.805],[.134,.059,2.333],[0,0,-side*.39])
   B(slate,[xf+side*1.154,1.462,2.496],[.281,2.275,.174])
   for(const y of [.534,1.917,2.365])B(rust,[xf+side*1.154,y,2.591],[.328,.113,.069])
  }
  for(let i=0;i<7;i++){
   const x=xf-1.167+i*.392
   B(0x243a5a,[x,3.521,.768],[.376,.12,3.136])
   for(let j=0;j<6;j++)B(metal,[x,3.589,-.374+.479*j],[.365,.018,.019])
  }
  B(carbon,[xf,2.785,2.473],[2.289,.429,.128])
  sign.print(1,xf,2.794,2.545,2.17,.275)
  B(slate,[xf,1.34,2.486],[1.741,2.13,.12])
  for(let i=0;i<11;i++)B(metal,[xf,.5+i*.16,2.561],[1.548,.137,.074])
  B(carbon,[xf,2.2,2.646],[1.67,.23,.174])
  B(ice,[xf,2.165,2.736],[1.433,.092,.046],null,true)
 }
 // Triangular antenna mast and shallow parabolic dish aimed at the colony.
 const point=(k,h,r)=>[xf+r*Math.cos(k*tau/3),h,zf+r*Math.sin(k*tau/3)]
 for(let j=0;j<3;j++){
  const [x,,z]=point(j,0,1.35)
  foot(x,z,.59,.322)
  S(ivory,[x,.577,z],point(j,7.54,.48),.092)
  if(!near)continue
  for(let i=0;i<6;i++){
   const y=.58+1.16*i,r=1.35-.145*i
   S(metal,point(j,y,r),point(j+1,y+1.16,r-.145),.046)
   S(i===4?rust:slate,point(j,y,r),point(j+1,y,r),.054)
  }
 }
 tube(slate,xf,7.498,zf,.714,.334)
 tube(metal,xf,7.996,zf,.201,1.076)
 tube(rust,xf,7.795,zf,.32,.166)
 const dish=(x,y,z)=>[xf+.8*x-.6*(z*.8-y*.6),8.937+y*.8+z*.6,zf+.6*x+.8*(z*.8-y*.6)]
 const n=near?24:12
 const profile=[new T.Vector2(.01,-.11),new T.Vector2(1.14,.102),new T.Vector2(1.951,.563),
  new T.Vector2(1.951,.671),new T.Vector2(1.33,.322),new T.Vector2(.69,.083),new T.Vector2(.01,0)]
 const bowl=new T.LatheGeometry(profile,n).rotateX(Math.PI/2-Math.asin(.6)).rotateY(-Math.atan(.75))
 add(bowl,ivory,dish(0,0,0))
 for(let j=0;j<n;j++){
  const rim=k=>dish(1.95*Math.sin(k*tau/n),1.95*Math.cos(k*tau/n),.666)
  if(near){
   S(metal,rim(j),rim(j+1),.042)
   S(slate,rim(j),dish(0,0,-.19),.038)
  }
  if(j%(n/3)===0)S(slate,rim(j),dish(0,0,1.91),.049)
 }
 S(amber,dish(0,0,1.618),dish(0,0,2.155),.217)
 S(ice,dish(0,0,2.155),dish(0,0,2.262),.159,true)
 // Tall double-facing sign so the depot is legible in the rover's lamps.
 const y=ground(xf,5)
 S(metal,[xf,y-.113,5],[xf,y+3.69,5],.131)
 tube(carbon,xf,y+.125,5,.415,.27)
 tube(amber,xf,y+.674,5,.216,.929)
 S(amber,[xf,y+3.62,5],[xf,y+3.991,5],.165,true)
 if(near){
  B(carbon,[xf,y+2.594,5],[3.331,1.588,.196],[0,-.37,0])
  const face=(v,d)=>[xf-.362*d,y+v,5+.932*d]
  B(amber,face(3.244,.102),[3.199,.105,.043],[0,-.37,0])
  B(white,face(1.961,.1),[3.194,.081,.043],[0,-.37,0],true)
  sign.print(0,...face(2.831,.11),3.1,.375,-.37)
  sign.print(1,...face(2.351,.11),3.24,.47,-.37)
 }
 if(!near)B(slate,[-9.94,2.693,-1.49],[4.87,2.74,.18])
 sign.finish()
 finish()
 if(!near)return {root}
 return {root,update:sorter(root)}
}

// A single draw for all loaded boxes including the one on the hoist.
function caseShell(){
 const source=new T.Group(),{box:B,finish}=weld(source)
 B(0xeeeeee,[0,.363,0],[1.192,.587,1.066])
 B(slate,[0,.04,0],[1.28,.08,1.13])
 B(ivory,[0,.66,0],[1.246,.058,1.106])
 for(const s of [-1,1]){
  B(slate,[s*.46,.365,0],[.072,.703,1.129])
  B(carbon,[0,.405,s*.551],[.593,.267,.042])
  for(let j=0;j<5;j++)B(white,[-.215+j*.045,.412,s*.58],[.026,.146,.02])
  B(metal,[.167,.418,s*.58],[.157,.137,.022])
  for(const end of [-1,1])B(carbon,[end*.577,.39,s*.503],[.119,.66,.084])
 }
 finish()
 return source.children[0]
}
export function podCase(){
 const mesh=caseShell()
 mesh.name='Earth • cargo pod'
 return mesh
}
export function tintPod(mesh,id){
 mesh.material.color.setHex(accents[kinds.indexOf(id)])
}
function pallets(root){
 const {geometry,material}=caseShell()
 const crates=new T.InstancedMesh(geometry,material,12)
 crates.name='North • cargo'
 crates.castShadow=crates.receiveShadow=true
 // Capacity, positions and arm reach are bounded. Do not retain a bounding
 // sphere computed on a previous shift with an empty rack.
 crates.boundingSphere=new T.Sphere(new T.Vector3(-7,3.5,0),6.8)
 root.add(crates)
 return crates
}
function sorter(root){
 const trolley=group('North • carriage',root),jib=group('North • reach',root)
 const lines=group('North • cables',root),head=group('North • grab',root)
 const upper=weld(trolley),arm=weld(jib),rope=weld(lines),lift=weld(head)
 upper.box(rust,[0,7.517,0],[1.038,.36,3.37])
 upper.box(slate,[0,7.753,0],[.798,.114,2.2])
 for(const s of [-1,1]){
  upper.box(carbon,[0,7.306,s*1.55],[1.29,.232,.415])
  upper.box(amber,[0,7.441,s*1.784],[.95,.19,.06])
  arm.box(metal,[0,7.064,s*.42],[2.775,.172,.147])
  arm.box(carbon,[0,7.163,s*.42],[2.782,.044,.172])
  arm.box(rust,[1.262,7.001,s*.42],[.281,.354,.255])
  upper.box(slate,[0,7.04,s*.463],[.785,.386,.255])
  rope.strut(carbon,[0,0,s*.385],[0,1,s*.385],.028)
  lift.box(rust,[0,.051,s*.389],[1.148,.086,.127])
  for(const j of [-1,1]){
   lift.box(carbon,[j*.542,.017,s*.389],[.136,.076,.176])
   lift.box(metal,[j*.357,.14,s*.389],[.09,.084,.087])
  }
 }
 lift.box(slate,[0,.087,0],[.642,.145,1.113])
 for(let i=0;i<6;i++)lift.box(amber,[-.235+i*.096,.091,.571],[.043,.116,.034],[0,0,-.27])
 upper.finish();arm.finish();rope.finish();lift.finish()
 const beacon=weld(root)
 for(const x of [-13.16,-4.18])for(const z of [-1.56,1.56]){
  beacon.strut(0xffffff,[x,7.257,z],[x,7.537,z],.103,true)
 }
 beacon.finish()
 const lamp=root.children.at(-1)
 lamp.name='North • clearance'
 const boxes=pallets(root),matrix=new T.Matrix4(),color=new T.Color()
 const floor=1.748,step=.714,cruise=5.72,ship=-2.16,hatch=4.87
 let count
 const crate=(x,y,paint)=>{
  boxes.setMatrixAt(count,matrix.makeTranslation(x,y,0))
  boxes.setColorAt(count++,color.setHex(paint))
 }
 let previous=''
 return o=>{
  const f=o.flight,t=f?.t??0,road=o.depot?.road
  const stock=o.depot?.stock
  const operating=t>=28&&t<40,waiting=road?.leg==='out'?road.id:''
  const key=[stock?.spares,stock?.stores,stock?.feed,waiting,f?.id,f?.pod?.uid,operating?t:t<28?0:40].join('/')
  if(previous===key)return
  previous=key
  count=0
  for(let i=0;i<3;i++){
   const n=Math.min(3,stock?.[kinds[i]]??3)
   for(let j=0;j<n;j++)crate(lane(i),floor+step*j,accents[i])
  }
  // Reserved road orders occupy OUT until physically collected. A flight
  // order stays on its source rack above unreserved inventory until t=34.
  if(waiting)crate(dispatch,floor,accents[kinds.indexOf(waiting)])
  // Earth pods arrive on the IN transfer stand. The gantry picks
  // them up without moving a pallet or borrowing local rack inventory.
  const batch=kinds.indexOf(f?.id),rack=f?.pod?intake:lane(batch)
  const base=f?.pod?floor:floor+step*Math.min(2,stock?.[f?.id]??2)
  let x=intake,y=cruise
  if(operating){
   // Cubic easing at each stop. Lift before slewing over an occupied bin.
   const blend=(a,b,start,end)=>a+(b-a)*smooth(clamp((t-start)/(end-start)))
   if(f.pod&&t<34){y=blend(cruise,floor,31.97,34)}
   else if(t<29.4){x=blend(intake,ship,28,29);y=blend(cruise,hatch,29,29.4)}
   else if(t<31.97){
    x=blend(ship,intake,29.9,30.91)
    y=t<30?blend(hatch,cruise,29.4,29.9):blend(cruise,floor,30.91,31.97)
   }else if(t<34){
    x=blend(intake,rack,32.46,33.44)
    y=t<32.94?blend(floor,4.15,31.97,32.46):blend(4.15,base,33.44,34)
   }else if(t<38.5){
    x=blend(rack,ship,35.36,37.91)
    y=t<36?blend(base,cruise,34,35.36):blend(cruise,hatch,37.91,38.5)
   }else{
    x=blend(ship,intake,38.94,40);y=blend(hatch,cruise,38.5,38.94)
   }
   if(!f.pod){
    if(t<29.4)crate(ship,hatch,ice)
    else if(t<31.97)crate(x,y,ice)
    else crate(intake,floor,ice)
   }
  }
  if(batch>=0&&t<34)crate(rack,base,accents[batch])
  if(batch>=0&&t>=34&&t<40)crate(t<38.5?x:ship,t<38.5?y:hatch,accents[batch])
  boxes.count=count
  boxes.instanceMatrix.needsUpdate=true
  if(boxes.instanceColor)boxes.instanceColor.needsUpdate=true
  lamp.material.color.setHex(operating?0xffb239:signal)
  lamp.visible=!operating||t%1<.64
  // The carriage rides the fixed rails. A short cantilever extends over
  // the edge of the pad and retracts before the next ignition.
  trolley.position.x=Math.min(-4.48,x)
  jib.position.x=x-1.24
  head.position.set(x,y+.712,0)
  lines.position.copy(head.position)
  lines.scale.y=7.01-head.position.y
 }
}

// An isolated flat-ground exhibit with the full kit and no simulation state.
export function makeExchange(){
 const {root,update}=build(()=>0,true,true)
 root.name='Ice exchange'
 const stock={spares:0,stores:0,feed:0},state={depot:{stock}}
 update(state)
 return {root,update(t,rate,b){
  stock.spares=Math.min(3,Math.floor((b.storage?.ice||0)/.4))
  stock.stores=0
  stock.feed=Math.min(3,Math.floor((b.storage?.metal||0)/2))
  update(state)
 }}
}

export function makeDepot(){
 const {root,update}=build(()=>0,true)
 update({})
 return root
}

export function depotRig({scene,height,camera,crew,clv}){
 let detail,skyline,carrier
 // Keep a single mesh outside the exhibit asset hierarchy. Follow whichever
 // rover is actually deployed, including its suspension pitch and roll.
 const anchor=new T.Vector3()
 function payload(o){
  const road=o?.depot?.road,vehicle=clv?.visible?clv:crew?.car
  if(!o?.crew||!vehicle?.visible||road?.leg!=='back'||!road.pod){
   if(carrier)carrier.visible=false
   return
  }
  if(!carrier){carrier=podCase();scene.add(carrier)}
  carrier.visible=true
  const light=vehicle===clv
  carrier.scale.setScalar(light?.72:1)
  anchor.set(light?-1.695:-2.967,light?1.195:1.796,0)
  carrier.position.copy(anchor.applyQuaternion(vehicle.quaternion)).add(vehicle.position)
  carrier.quaternion.copy(vehicle.quaternion)
  carrier.rotateY(Math.PI/2)
  tintPod(carrier,road.id)
 }
 const y=height(x0,z0)
 function install(near){
  const rig=build((x,z)=>height(x0+x,z0+z)-y,near)
  rig.root.position.set(x0,y,z0)
  scene.add(rig.root)
  return rig
 }
 return o=>{
  const enabled=!!o?.crew&&revealed(scene,'depot')
  payload(enabled?o:null)
  const near=enabled&&(!camera||Math.hypot(camera.position.x-x0+7,camera.position.y-y-4,camera.position.z-z0)<(detail?.root.visible?105:90))
  if(near){
   detail??=install(true)
   detail.update(o)
  }else if(enabled)skyline??=install(false)
  if(detail)detail.root.visible=near
  if(skyline)skyline.root.visible=enabled&&!near
 }
}
