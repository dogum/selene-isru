import {moved,transferPath} from './layout-site.js'
export {transferPath}
// South works. Fixed parts are merged by finish per installation. Playback
// follows the saved process fractions, including charge and operator holds.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {weld} from './frontier.js'
import {works,worksAt,workStage,cutBelt} from './works.js'
import {pathOf} from './flow.js'
import {profile,sample} from './route-rig.js'

const steel=0x9da6ad,ivory=0xe3e3d9,slate=0x303541,black=0x121822,alloy=0x646b72,
 amber=0xf6a233,rust=0xe46722,teal=0x1590a8,water=0x36ddd8,white=0xffffff,brass=0xc78545
const {x:X,z:Z}=works
const pi=Math.PI,clamp=v=>Math.max(0,Math.min(1,v))
const smooth=v=>clamp(v)**2*(3-2*clamp(v))
const flat=()=>0
const standardHeight=8.66,inlet=-1,edge=-19.14
const stencils=['SOUTH   WORKS','COLD   /   02','H₂O','CNC  /  01','6.0  L']
function group(parent,name){
 const root=new T.Group()
 parent?.add(root)
 root.name=name
 return root
}
function kit(parent,name){
 const root=group(parent,name),w=weld(root),list=[]
 const box=(c,x,y,z,a,b,d,rot=null,lit=false)=>w.box(c,[x,y,z],[a,b,d],rot,lit)
 const rod=(c,r,x,y,z,u,v,k,n=8)=>w.strut(c,[x,y,z],[u,v,k],r,false,n)
 const cyl=(c,x,y,z,r,h,top=r,n=16)=>w.add(new T.CylinderGeometry(top,r,h,n),c,[x,y,z])
 const ring=(c,x,y,z,r,thick)=>w.add(new T.TorusGeometry(r,thick,5,24).rotateX(pi/2),c,[x,y,z])
 function stencil(i,x,y,z,width,height){
  if(typeof document==='undefined')return
  const g=new T.PlaneGeometry(width,height),uv=g.attributes.uv
  for(let j=0;j<4;j++)uv.setY(j,(7-i+.02+.96*uv.getY(j))/8)
  list.push(g.translate(x,y,z))
 }
 function finish(){
  w.finish()
  if(list.length){
   const canvas=document.createElement('canvas')
   canvas.width=canvas.height=512
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='white';ctx.font='900 54px Arial, sans-serif'
   ctx.textAlign='center';ctx.textBaseline='middle'
   stencils.forEach((s,i)=>ctx.fillText(s,256,i*64+34,490))
   const map=new T.CanvasTexture(canvas)
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
   root.add(new T.Mesh(mergeGeometries(list),new T.MeshStandardMaterial({map,alphaTest:.45})))
   list.forEach(g=>g.dispose())
  }
  return root
 }
 return {root,box,rod,cyl,ring,stencil,finish,add:w.add}
}

// Two short lifts bookend the horizontal belts. Smooth transfer at the
// corner turns the carrier to match the second drive.
const spans=new WeakMap()
function spanFor(o,h){
 const b=moved(o,'warehouse')
 if(!b)return null
 const cached=spans.get(b)
 if(cached?.height===h)return cached
 const [[x,z],[X,Z]]=transferPath(o)
 const dx=X-x,dz=Z-z,length=Math.hypot(dx,dz)
 const yaw=Math.atan2(dx,dz),s=Math.sin(yaw),c=Math.cos(yaw)
 const ground=(u,v)=>h(x+u*c+v*s,z-u*s+v*c)
 let column=standardHeight
 for(let v=0;v<=length;v+=3)column=Math.max(column,ground(0,v)+8.2)
 const end=h(X,Z)+6.38
 const span={x,z,dx,dz,length,yaw,ground,end,height:h,column:Math.max(column,end+1.8)}
 spans.set(b,span)
 return span
}
function route(u,span){
 const f=clamp((u-.068)/.88),d=f*84
 if(span)return {x:span.x+f*span.dx,z:span.z+f*span.dz,along:span.length*f,
  rise:smooth(u/.068),drop:smooth((u-.948)/.052)}
 return {x:-55+Math.max(0,d-48)*(edge+55)/36,z:inlet+Math.min(48,d),
  rise:smooth(u/.068),drop:smooth((u-.948)/.052),turn:smooth((d-47.3)/1.4)}
}
function elevation(p,h,span){
 const start=h(-55,-3)+1.68,end=span?.end??h(X,Z)+5.282,column=span?.column??standardHeight
 return start+(column-start)*p.rise-(column-end)*p.drop
}
const tracked=new WeakMap()
export function beltPose(o,h=flat,id){
 if(o?.flow){
  const line=cutBelt(o,id)
  if(!line)return worksAt(o)
  let cache=tracked.get(line)
  if(!cache||cache.h!==h||cache.rev!==o.civil?.rev){
   const path=pathOf(o,line).map(([x,z])=>({x,z}))
   path[0].rise=path.at(-1).rise=1.02
   cache={h,rev:o.civil?.rev,shape:profile(path,line.mode,h)}
   tracked.set(line,cache)
  }
  const p=sample(cache.shape,line.packets[0]?.u??.5)
  return p?{x:p.x,z:p.z,aim:p.y-h(p.x,p.z)+.22}:worksAt(o)
 }
 const load=o?.line?.load
 if(!load)return moved(o,'warehouse')||works
 const span=spanFor(o,h),p=route(load.u,span)
 return {x:p.x,z:p.z,aim:elevation(p,h,span)-h(p.x,p.z)+.256}
}

function warehouse(parent,ground,standalone=false){
 const w=kit(parent,'South • warehouse'),{box:B,rod:R,cyl:C,stencil:mark}=w
 // Ground-following jacks under a single level bed. The unfilled sockets
 // identify the two expansion positions before the player buys hardware.
 B(slate,0,1.106,0,standalone?3.7:10.97,.357,3.65)
 for(const x of standalone?[0]:[-3.6,0,3.6]){
  B(steel,x,1.296,0,3.51,.09,3.48)
  for(const j of [-1,1]){
   const z=1.54*j
   B(black,x,1.349,z,3.39,.026,.145)
   for(const side of [-1,1]){
    const u=x+side*1.418,y=ground(u,z)
    C(slate,u,y,z,.327,.17,.276,10)
    R(steel,.109,u,y,z,u,1.081,z)
    C(rust,u,.915,z,.167,.262)
    C(black,u,1.003,z,.219,.094)
    C(steel,u,1.386,z,.122,.073,.122,6)
   }
   for(let k=0;k<6;k++){
    B(black,x-1.4+k*.56,1.11,j*1.839,.442,.165,.029)
    B(amber,x-1.54+k*.56,1.11,j*1.865,.079,.12,.031,[0,0,-.29])
   }
  }
 }
 // Transfer cassettes, pressure seals, test taps and shuttered cold room.
 B(ivory,0,3.134,0,3.374,3.588,3.065)
 B(black,0,4.815,0,3.512,.31,3.197)
 B(steel,0,5.068,0,3.354,.209,3.073)
 for(const j of [-1,1]){
  for(const s of [-1,1]){
   B(slate,j*1.623,3.082,s*1.504,.219,3.49,.227)
   for(const y of [1.736,4.422])B(rust,j*1.62,y,s*1.507,.268,.258,.299)
   R(steel,.058,j*1.55,1.814,s*1.633,j*1.55,4.242,s*1.633)
  }
  B(black,0,3.186,j*1.555,2.775,2.183,.089)
  for(let i=0;i<10;i++)B(j>0?steel:alloy,0,2.266+i*.191,j*1.618,2.603,.155,.101)
  for(const s of [-1,1]){
   B(black,s*1.07,3.127,j*1.679,.118,1.907,.053)
   B(amber,s*1.071,3.223,j*1.718,.135,.346,.026)
   R(steel,.049,s*.853,3.02,j*1.699,s*.609,3.02,j*1.699)
  }
  // Cold-loop radiators and positive displacement fans on the roof.
  const x=j*.812
  C(slate,x,5.189,-.447,.669,.19,.671,24)
  C(black,x,5.291,-.447,.569,.046,.569,24)
  C(steel,x,5.322,-.447,.131,.088)
  w.ring(alloy,x,5.33,-.447,.441,.018)
  for(let k=0;k<12;k++){
   const a=k*pi/6
   R(alloy,.019,x,5.323,-.447,x+.608*Math.cos(a),5.323,-.447+.608*Math.sin(a))
  }
 }
 for(let j=0;j<7;j++)B(slate,0,5.195,.336+j*.148,2.846,.129,.078)
 B(black,0,4.653,1.649,2.794,.366,.131)
 mark(0,0,4.663,1.72,2.315,.282)
 B(black,0,1.712,1.592,2.813,.436,.143)
 mark(1,-.831,1.725,1.667,1.061,.147)
 for(let i=0;i<12;i++)B(alloy,-.116+i*.121,1.72,1.677,.088,.201,.031)
 w.finish()
 const fill=kit(w.root,'South • cold gauge')
 fill.box(0x98faff,.727,0,0,1.454,.156,.035,null,true)
 const gauge=fill.finish()
 gauge.position.set(-.153,1.72,1.705)
 return raw=>{
  gauge.visible=raw>0
  gauge.scale.x=clamp(raw/32.4)
 }
}

function reservoir(parent,ground,exhibit){
 const w=kit(parent,'South • water station'),{box:B,cyl:C,rod:R,ring,stencil:mark}=w,x=3.61
 C(black,x,1.56,0,1.29,.396)
 C(steel,x,1.892,0,1.22,.293,1.089,28)
 C(ivory,x,3.34,0,1.11,2.865,1.11,32)
 w.add(new T.SphereGeometry(1.108,28,10).scale(1,.54,1),ivory,[x,4.747,0])
 for(const y of [2.169,4.53]){
  C(teal,x,y,0,1.125,.168,1.125,32)
  ring(alloy,x,y-.106,0,1.128,.029)
  ring(steel,x,y+.106,0,1.128,.036)
  for(let j=0;j<16;j++)C(steel,x+1.127*Math.cos(j*pi/8),y+.123,1.127*Math.sin(j*pi/8),.03,.097,.03,6)
 }
 C(slate,x,5.28,0,.282,.22)
 R(steel,.084,x,5.314,0,5.022,5.314,0)
 R(steel,.089,5.022,5.314,0,5.022,1.6,0)
 for(const y of [2.072,2.405,3.897,5.039])C(y>4?teal:slate,5.022,y,0,.149,.114)
 R(teal,.092,5.022,1.664,0,x,1.664,0)
 // An external sight glass over an opaque insulation jacket.
 B(slate,x-.185,3.377,1.136,.866,1.794,.13)
 B(teal,x-.185,3.846,1.208,.771,.536,.034)
 mark(2,x-.18,3.858,1.233,2.318,.354)
 mark(4,x-.173,3.285,1.221,1.291,.221)
 for(let j=0;j<6;j++)B(alloy,x-.18,2.673+j*.089,1.225,.708,.034,.039)
 B(black,x+.53,3.34,1.081,.308,2.721,.163)
 for(let i=0;i<13;i++)B(i%2?steel:ivory,x+.731,2.161+i*.197,1.161,i%2?.091:.163,.038,.053)
 for(const j of [-1,1])R(steel,.031,x+.53+j*.13,2.077,1.204,x+.53+j*.13,4.602,1.204)
 for(const y of [2.116,4.564])B(steel,x+.53,y,1.145,.375,.108,.174)
 R(steel,.073,2.328,1.816,0,2.328,1.816,-1.75)
 R(steel,.073,2.328,1.816,-1.75,2.328,1.468,-1.75)
 C(amber,2.328,1.89,.3,.244,.09)
 if(!exhibit){
  // Low insulated line with stainless compression collars. Keep the
  // workshop end flush and the southern riser within the works footprint.
  const point=i=>{
   const t=i/35,u=2.328+(5-2.328)*t,v=-1.75-27.25*t
   return [u,ground(u,v)+.084,v]
  }
  R(teal,.09,2.328,1.468,-1.75,...point(0))
  for(let i=0;i<35;i++){
   R(i%4===0?teal:slate,.093,...point(i),...point(i+1))
   R(steel,.123,...point(i),...point(i+.118))
  }
 }
 w.finish()
 const glass=kit(w.root,'South • water level')
 glass.box(water,0,1.18,0,.172,2.36,.049,null,true)
 const level=glass.finish()
 level.position.set(x+.53,2.16,1.189)
 const lamp=kit(w.root,'South • pump')
 lamp.box(white,x-.181,3.05,1.248,.53,.064,.065,null,true)
 const led=lamp.finish().children[0]
 return {root:w.root,update(l){
  level.visible=l.water>0
  level.scale.y=clamp(l.water/6)
  led.material.color.setHex(l.supply?water:l.pump?0x95caff:l.mode==='off'?slate:amber)
 }}
}

function machine(parent){
 const w=kit(parent,'South • machining centre'),{box:B,rod:R,cyl:C,stencil:mark}=w,x=-3.6
 B(slate,x,1.813,0,3.245,.914,3.02)
 B(steel,x,2.369,.095,3.256,.227,2.835)
 B(black,x,2.383,1.541,3.07,.174,.052)
 for(let i=0;i<19;i++)B(amber,x-1.416+.157*i,2.38,1.575,.084,.141,.041,[0,0,-.4])
 B(slate,x,3.503,-1.293,3.214,2.634,.333)
 for(let i=0;i<14;i++)B(alloy,x-1.464+.226*i,3.56,-1.474,.112,2.233,.146)
 for(const s of [-1,1]){
  B(ivory,x+s*1.456,3.656,.117,.369,2.519,2.69)
  B(alloy,x+s*1.451,3.68,1.471,.4,2.246,.096)
  B(rust,x+s*1.444,4.507,1.504,.403,.329,.104)
  B(ivory,x,4.655,s*1.256,3.375,.433,.487)
  B(slate,x,4.673,s*1.506,2.415,.281,.058)
  B(white,x,4.408,s*1.194,2.272,.062,.141,null,true)
  R(steel,.046,x-1.359,4.189,s*.335+.28,x+1.359,4.189,s*.335+.28)
  const u=x+s*.74
  B(black,u,1.876,1.516,1.347,.613,.136)
  for(let j=0;j<6;j++)B(steel,u,1.676+j*.077,1.606,1.218,.034,.111)
  B(slate,x+s*.754,2.634,.19,.419,.289,.952)
  B(rust,x+s*.622,2.734,.19,.189,.233,.921)
  for(let i=0;i<3;i++)C(steel,x+s*.819,2.79,-.062+i*.215,.053,.079,.053,6)
 }
 mark(3,x,4.675,1.541,2.033,.209)
 B(steel,x,4.891,0,3.114,.148,2.525)
 for(let i=0;i<8;i++)B(slate,x,2.51,-.891+.297*i,2.51,.056,.179)
 const u=x+1.39
 B(black,u,3.244,1.627,.489,.91,.208)
 for(let i=0;i<4;i++)B(i===2?amber:water,u,3.023+.162*i,1.747,.28,.045,.039,null,true)
 B(slate,x-1.441,3.164,1.631,.397,.707,.131)
 R(steel,.051,x-1.444,3.026,1.784,x-1.444,3.387,1.784)
 C(black,x+1.255,5.097,1.079,.129,.323)
 C(steel,x+1.255,5.263,1.079,.135,.049)
 w.finish()

 // The travelling carriage owns the spindle. The spindle plunges relative
 // to its linear slide. Partial power slows motion in the same proportion.
 const rail=kit(w.root,'South • tool slide')
 rail.box(amber,0,4.17,.282,.61,.41,1.056)
 rail.box(black,0,3.943,.301,.42,.14,.528)
 for(let i=0;i<5;i++)rail.box(alloy,-.184+.092*i,4.174,.821,.052,.264,.038)
 const slide=rail.finish()
 const tool=kit(slide,'South • spindle')
 tool.cyl(steel,0,.244,.278,.141,.939)
 tool.cyl(slate,0,-.071,.278,.259,.416)
 tool.cyl(rust,0,-.238,.278,.27,.096)
 tool.cyl(steel,0,-.376,.278,.112,.202,.18)
 tool.cyl(black,0,-.541,.278,.046,.148,.058,8)
 const spindle=tool.finish()
 const stock=kit(w.root,'South • blank')
 stock.box(steel,x,2.675,.273,1.09,.242,.798)
 stock.box(ivory,x,2.803,.273,1.06,.018,.762)
 stock.finish()
 const wind=kit(w.root,'South • windings')
 wind.cyl(slate,x,2.611,.267,.432,.155)
 wind.cyl(brass,x,2.786,.267,.353,.282)
 for(let i=0;i<7;i++)wind.ring(brass,x,2.687+i*.037,.267,.361,.019)
 wind.cyl(steel,x,2.953,.267,.381,.084)
 wind.cyl(black,x,3.017,.267,.156,.067)
 wind.finish()
 const status=kit(w.root,'South • machine status')
 status.box(white,x+1.255,5.395,1.079,.167,.212,.17,null,true)
 const beacon=status.finish().children[0]
 return {root:w.root,update(l){
  const b=l.batch,u=b?.u||0,winding=b?.id==='drive'
  slide.position.x=x+(winding?.12:.432)*Math.sin(u*pi*(b?.id==='split'?4:6))
  spindle.position.y=3.854-(winding?.161:.425)*smooth(u*6)*smooth((1-u)*6)
  stock.root.visible=!!b&&!winding
  wind.root.visible=winding
  beacon.material.color.setHex(l.motor?water:l.run?amber:slate)
 }}
}

function conveyor(parent,h,span){
 const w=kit(parent,'South • elevated transfer'),{box:B,rod:R,cyl:C}=w
 const column=span?.column??standardHeight,ground=span?.ground??h
 let supports=[[-55,12],[-55,25],[-55,47],[-40,47],[-27,47]]
 let segments=[[-55,inlet,-55,47],[-55,47,edge,47]]
 let lifts=[[-55,inlet,true],[edge,47,false]]
 if(span){
  w.root.position.set(span.x,0,span.z)
  w.root.rotation.y=span.yaw
  const n=Math.ceil(span.length/16)
  supports=Array.from({length:n-1},(_,i)=>[0,span.length*(i+1)/n])
  segments=[[0,0,0,span.length]]
  lifts=[[0,0,true],[0,span.length,false]]
 }
 // The two trestles span the west crawler lane between z=25 and 47.
 // The lower chord stays above a rover cab even at the high point.
 for(const [x,z] of supports){
  const y=ground(x,z)
  C(slate,x,y,z,.51,.207,.435,10)
  C(amber,x,y+.297,z,.316,.514)
  R(steel,.167,x,y+.537,z,x,column-.45,z)
  R(alloy,.225,x,y+.583,z,x,y+1.827,z)
  C(rust,x,y+1.821,z,.243,.208)
  for(const s of [-1,1])R(steel,.103,x,column-2.39,z,x+(!span&&z===47?s*1.45:0),column-.42,z+(!span&&z===47?0:s*1.45))
 }
 for(const [a,b,c,d] of segments){
  const alongX=c>a,L=c-a+d-b,x=(a+c)/2,z=(b+d)/2
  const bar=(color,x,y,z,l,r,q)=>B(color,x,y,z,alongX?l:q,r,alongX?q:l)
  const point=(u,y,v=0)=>[alongX?a+u:a+v,column+y,alongX?b+v:b+u]
  bar(slate,x,column-.24,z,L,.376,1.156)
  bar(black,x,column-.048,z,L,.071,.898)
  for(const s of [-1,1]){
   const offset=alongX?[x,z+s*.525]:[x+s*.525,z]
   bar(steel,offset[0],column+.047,offset[1],L,.12,.142)
   bar(amber,offset[0],column-.437,offset[1],L,.099,.137)
   const n=Math.round(L/1.72)
   for(let i=0;i<n;i++){
    R(i%3?alloy:rust,.041,...point(i*L/n,-.362,s*.584),...point((i+1)*L/n,-.084,s*.584),5)
    if(i%3===0)bar(steel,...point(i*L/n,-.189,s*.608),.16,.527,.109)
   }
  }
  for(let u=.75;u<L;u+=1.43)bar(alloy,...point(u,-.008),.085,.028,.828)
 }
 // Slide lifts bookend the conveyor. Rails start at the mouth of the
 // regolith mill and terminate at the west receiving end of the warehouse.
 for(const [x,z,first] of lifts){
  const y=first?h(-55,-3)+1.68:span?.end??h(X,Z)+5.282
  for(const side of [-1,1]){
   const u=first||span?x+side*.664:x,v=first||span?z:z+side*.662
   B(slate,u,(column+y+1)*.5,v,.169,column-y+1,.171)
   R(steel,.054,u-.12,y,v,u-.12,column,v)
   for(const t of [y+.1,column-.26])B(rust,u,t,v,.267,.311,.292)
   if(first)R(steel,.083,u,ground(u,z),z,u,y,z)
   else R(alloy,.085,u,span?y-1.34:h(X,Z)+1.3,v,u,y,v)
  }
  B(amber,x,column+1.092,z,1.396,.418,1.41)
  B(black,x,column+1.347,z,1.217,.13,1.234)
  B(steel,x,y-.22,z,1.337,.336,1.344)
 }
 w.finish()
 const fixture=kit(w.root,'South • drive upgrade')
 for(const z of span?[1,span.length-1]:[1.5,45.8]){
  const x=span ? .9 : -54.1
  fixture.box(amber,x,column-.191,z,.49,.613,1.062)
  for(let i=0;i<6;i++)fixture.box(slate,x+.255,column-.191,z-.422+i*.167,.068,.426,.088)
 }
 fixture.finish()
 const cart=kit(w.root,'South • 20 kg transfer')
 cart.box(slate,0,.126,0,1.127,.212,1.23)
 cart.box(steel,0,.33,0,.729,.198,.886)
 for(const s of [-1,1]){
  cart.box(amber,s*.442,.289,0,.108,.396,1.188)
  cart.box(amber,0,.386,s*.247,.855,.135,.075)
  cart.box(white,s*.467,.292,.602,.07,.207,.026,null,true)
 }
 cart.finish()
 return {root:w.root,update(l){
  fixture.root.visible=!!l.boost
  cart.root.visible=!!l.load
  if(!l.load)return
  const p=route(l.load.u,span)
  cart.root.position.set(span?0:p.x,elevation(p,h,span),span?p.along:p.z)
  cart.root.rotation.y=span?0:p.turn*pi/2
 }}
}

function plant(parent,h,exhibit){
 const root=group(parent,'South works')
 const y=h(X,Z)
 if(!exhibit)root.position.set(X,y,Z)
 const ground=(x,z)=>h(X+x,Z+z)-y
 const stock=warehouse(root,ground)
 let tank,tool
 return {root,update(o){
  const l=o.line
  const fixed=k=>o.flow&&o.layout.items.find(b=>b.kind===k&&!b.mobile)
  const bin=fixed('warehouse'),melt=fixed('tank'),cell=fixed('assembly')
  stock(bin?bin.storage.ice||0:o.raw)
  if(l.tank)tank??=reservoir(root,ground,exhibit)
  if(l.cell)tool??=machine(root)
  if(tank){tank.root.visible=!!l.tank&&!moved(o,'tank');tank.update(melt?{water:melt.storage.water||0,pump:melt.rate,mode:l.mode}:l)}
  if(tool){tool.root.visible=!!l.cell&&!moved(o,'assembly');tool.update(cell?{batch:{id:workStage(cell,l),u:cell.progress||0},motor:cell.kw,run:l.run}:l)}
 }}
}

// The same CNC, reservoir and pallets can also be deployed independently.
export function worksModule(kind){
 const root=new T.Group()
 if(kind==='warehouse')warehouse(root,flat,true)(16)
 else if(kind==='tank')reservoir(root,flat,true).update({water:4,supply:.5})
 else machine(root).update({batch:{id:'drive',u:.41},motor:8})
 return root
}
export function worksRig({scene,height}){
 let site,belt,previous
 return o=>{
  const l=o?.line,on=!!(o?.crew&&l?.store),fixed=on&&!moved(o,'warehouse')
  if(fixed){
   site??=plant(scene,height,false)
   site.update(o)
  }
  if(site)site.root.visible=fixed
  if(on&&l.belt&&!o.flow){
   const span=spanFor(o,height)
   if(belt&&span!==previous){
    belt.root.removeFromParent()
    belt.root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose()}})
    belt=null
   }
   previous=span
   belt??=conveyor(scene,height,span)
   belt.update(l)
  }
  if(belt)belt.root.visible=on&&!!l.belt&&!o.flow
 }
}

// Only the station belongs on the turntable. The line and the apron-size
// conveyor run in the world, matching their actual surveyed endpoints.
export function makeWorks(){
 const site=plant(null,flat,true)
 site.update({raw:24,line:{tank:true,water:4.41,cell:true,supply:.4,batch:{id:'drive',u:.41},motor:8}})
 return site.root
}
