import {streetDetail} from './rig-lod.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {bots,capacity,rackPosition,serviceTime} from './robots.js'

const {PI,sin,cos,atan2,acos,min,max,hypot}=Math,Q=PI/2
const snow=0xedece6,grey=0xb8bcbf,steel=0x88939c,iron=0x4c535d,seal=0x222833,rubber=0x10151b
const amber=0xf4881b,ice=0x41b8c7,accents=[amber,ice,0xc45745,0x8bac68]
const limb=(p,x=0,y=0,z=0)=>{
 const g=new T.Group()
 p.add(g);g.position.set(x,y,z)
 return g
}
// Single rigid batch per servo. Machined bands, rubber bellows and
// ceramic covers share a material. Glass and lamps retain their own finish.
function tooling(){
 const batches=new Map()
 const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.32})
 function add(p,c,x,y,z,g){
  if(g.index)g=g.toNonIndexed()
  g.translate(x,y,z);g.deleteAttribute('uv')
  const color=new T.Color(c),n=g.attributes.normal,v=new Float32Array(3*n.count)
  for(let i=0;i<n.count;i++)color.toArray(v,3*i)
  g.setAttribute('color',new T.BufferAttribute(v,3))
  if(!batches.has(p))batches.set(p,[])
  batches.get(p).push(g)
 }
 function finish(){
  for(const [p,parts] of batches){
   const m=new T.Mesh(mergeGeometries(parts),skin)
   p.add(m);m.castShadow=m.receiveShadow=true
  }
 }
 function box(p,c,x,y,z,w,h,d,r=0,a=0,b=0){
  const g=r?new RoundedBoxGeometry(w,h,d,r>.042?2:1,r):new T.BoxGeometry(w,h,d)
  add(p,c,x,y,z,g.rotateX(a).rotateZ(b))
 }
 function pin(p,c,x,y,z,r,h,b=0,a=0,r2=r){
  add(p,c,x,y,z,new T.CylinderGeometry(r,r2,h,14).rotateZ(b).rotateX(a))
 }
 function joint(p,x,y,z,r,w){
  pin(p,seal,x,y,z,r,w,Q)
  pin(p,steel,x,y,z,.73*r,w+.006,Q)
  pin(p,iron,x,y,z,.5*r,w+.009,Q)
  pin(p,rubber,x,y,z,.26*r,w+.011,Q)
 }
 return {box,pin,finish,joint}
}
function lamp(p,x,y,z,w,h,d,color){
 const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}))
 p.add(m);m.position.set(x,y,z)
 return m
}
function numeral(box,p,num,x,y,z){
 const rows=['abcdef','bc','abged','abcdg','fgbc'][num]
 for(const k of rows){
  const mid='adg'.includes(k),dx=mid?0:'bc'.includes(k)?.009:-.009
  const dy=mid?(k==='g'?0:k==='a'?.017:-.017):'fb'.includes(k)?.0085:-.0085
  box(p,snow,x+dx,y+dy,z,mid?.017:.0035,mid?.0035:.014,.002)
 }
}
export function makeDroid(index=0){
 const {box,pin,joint,finish}=tooling(),accent=accents[index]
 const root=new T.Group(),hips=limb(root),body=limb(hips,0,.105),head=limb(body,0,.496)
 root.name='ORBIT-0'+(index+1)
 // Floating waist and a ribbed, pressure-free midsection.
 box(hips,seal,0,.025,0,.294,.137,.18,.05)
 box(hips,snow,0,.029,.042,.261,.119,.141,.043)
 box(hips,iron,0,.08,0,.276,.038,.202,.015)
 pin(body,steel,0,.061,0,.091,.137)
 for(let i=0;i<5;i++)pin(body,i===4?accent:seal,0,.006+i*.026,0,.104,.019)
 box(body,seal,0,.249,0,.306,.273,.207,.066)
 box(body,grey,0,.216,.019,.32,.176,.213,.043)
 box(body,snow,0,.325,.025,.38,.188,.225,.065)
 box(body,seal,0,.302,.138,.159,.069,.018,.008)
 numeral(box,body,0,.03,.302,.148);numeral(box,body,index+1,.058,.302,.148)
 for(let i=0;i<3;i++)box(body,accent,-.051+i*.019,.302,.148,.012,.038,.003,0,0,-.34)
 // Swappable stack and a recessed two-pin inductive docking interface.
 box(body,seal,0,.264,-.126,.262,.274,.115,.029)
 box(body,snow,0,.258,-.152,.23,.257,.085,.02)
 box(body,iron,0,.251,-.196,.157,.11,.019,.009)
 for(let i=0;i<6;i++)box(body,iron,0,.379-i*.009,-.194,.112,.004,.006)
 pin(body,seal,0,.45,0,.067,.11)
 pin(body,steel,0,.462,0,.071,.022)
 // Curved black visor over stereo cameras. Strip, optical ports and
 // side pivots are actual geometry so the face reads in grazing sunlight.
 box(head,snow,0,.103,-.01,.211,.227,.203,.075)
 const visor=new T.Mesh(new RoundedBoxGeometry(.213,.169,.143,4,.068),
  new T.MeshStandardMaterial({color:0x141e2b,roughness:.135,metalness:.58}))
 head.add(visor);visor.position.set(0,.094,.051);visor.rotation.x=.095;visor.castShadow=true
 box(head,iron,0,.008,.036,.111,.031,.084,.012)
 const eye=lamp(head,0,.12,.125,.087,.004,.004,0xaeffff)
 box(head,seal,0,.121,-.111,.101,.041,.012,.006)
 for(let i=0;i<5;i++)box(head,iron,-.033+i*.0165,.121,-.119,.006,.027,.006)
 const cargo=limb(body,0,.043,.333)
 box(cargo,iron,0,0,0,.384,.207,.202,.014)
 box(cargo,amber,0,.002,0,.396,.145,.213,.01)
 box(cargo,seal,0,.006,.108,.21,.066,.01)
 for(let i=0;i<8;i++)box(cargo,grey,-.074+i*.021,.008,.114,.004+i%3*.002,.037,.003)
 const alloy=limb(body,0,.043,.333)
 box(alloy,steel,0,0,0,.38,.099,.147,.013)
 box(alloy,iron,0,-.054,0,.423,.021,.175,.007)
 box(alloy,seal,0,.006,.074,.117,.035,.002)
 for(let i=0;i<9;i++)box(alloy,grey,-.045+i*.011,.006,.076,.002+i%3*.001,.023,.002)
 const legs=[]
 for(let s of [-1,1]){
  pin(head,seal,s*.098,.094,-.014,.055,.025,Q)
  pin(head,grey,s*.111,.094,-.014,.043,.014,Q)
  pin(head,accent,s*.12,.094,-.014,.026,.008,Q)
  pin(head,rubber,s*.061,.117,.12,.013,.008,0,Q)
  pin(head,steel,s*.061,.117,.125,.007,.003,0,Q)
  box(alloy,seal,s*.178,.001,0,.043,.111,.158,.006)
  box(alloy,amber,s*.178,.001,0,.025,.116,.164,.007)
  box(alloy,steel,s*.205,0,.02,.021,.079,.148,.006)
  pin(body,iron,s*.103,.059,-.035,.019,.152,s*.22)
  pin(body,steel,s*.114,.091,-.035,.011,.095,s*.22)
  pin(body,amber,s*.037,.25,-.205,.02,.008,0,Q)
  box(body,iron,s*.126,.237,.124,.043,.017,.009)
  for(let i=0;i<4;i++)box(body,seal,s*.112,.203-i*.013,.126,.054,.006,.006)
  box(body,accent,s*.145,.339,.135,.024,.064,.009,0,0,-s*.28)
  pin(body,iron,s*.189,.344,0,.062,.104,Q)
  box(cargo,seal,s*.152,.002,0,.023,.217,.222,.006)
  box(cargo,steel,s*.206,0,.025,.023,.07,.146,.008)
  const arm=limb(body,s*.236,.344),forearm=limb(arm,0,-.306),hand=limb(forearm,0,-.265)
  joint(arm,0,0,0,.079,.113)
  box(arm,snow,0,.027,0,.134,.134,.166,.052)
  box(arm,accent,s*.066,.034,.003,.005,.024,.089)
  pin(arm,seal,0,-.15,0,.052,.196)
  pin(arm,snow,0,-.145,0,.066,.147,0,0,.051)
  pin(arm,accent,0,-.196,0,.059,.023)
  pin(arm,steel,0,-.245,0,.044,.027)
  joint(forearm,0,0,0,.05,.096)
  pin(forearm,iron,0,-.129,0,.046,.199)
  box(forearm,snow,0,-.125,.007,.102,.159,.118,.032)
  box(forearm,iron,s*.05,-.123,.006,.008,.097,.032)
  for(let i=0;i<3;i++)pin(forearm,i===1?steel:seal,0,-.215-.014*i,0,.046,.013)
  joint(hand,0,0,0,.036,.061)
  box(hand,rubber,0,-.047,0,.058,.086,.093,.017)
  box(hand,grey,s*.025,-.043,0,.021,.058,.076,.008)
  box(hand,seal,-s*.025,-.073,.05,.026,.064,.026,.006,.47)
  for(let i=0;i<4;i++){
   const l=[.079,.087,.08,.064][i],z=.03-.02*i
   box(hand,iron,0,-.084-l*.19,z,.024,l*.48,.016)
   pin(hand,steel,0,-.084-l*.43,z,.011,.016,0,Q)
   box(hand,seal,-s*.01,-.084-l*.71,z,.019,l*.63,.016,0,0,-s*.42)
  }
  const thigh=limb(hips,s*.104,0,0),shin=limb(thigh,0,-.424),foot=limb(shin,0,-.424)
  joint(thigh,0,0,0,.079,.158)
  pin(thigh,seal,0,-.219,0,.067,.315)
  pin(thigh,grey,0,-.093,0,.078,.05)
  box(thigh,snow,0,-.217,.012,.156,.237,.161,.047)
  box(thigh,iron,s*.074,-.195,.015,.012,.11,.055,.005)
  for(let i=0;i<3;i++)box(thigh,grey,s*.081,-.202-.011*i,.014,.005,.004,.041)
  box(thigh,accent,s*.079,-.185,.014,.006,.02,.051)
  pin(thigh,steel,0,-.344,0,.064,.028)
  joint(shin,0,0,0,.069,.143)
  box(shin,grey,0,-.009,.061,.098,.102,.047,.017)
  box(shin,seal,0,-.202,-.016,.086,.309,.126,.032)
  box(shin,snow,0,-.181,.021,.126,.211,.123,.033)
  box(shin,accent,0,-.225,.022,.129,.024,.124,.011)
  for(let j of [-1,1]){
   pin(shin,steel,j*.045,-.318,.012,.012,.128)
   pin(shin,iron,j*.045,-.278,.012,.018,.094)
  }
  for(let i=0;i<3;i++)pin(shin,seal,0,-.354-.013*i,0,.049,.011)
  joint(foot,0,0,0,.047,.112)
  box(foot,seal,0,-.043,.038,.134,.058,.252,.021)
  box(foot,snow,0,-.024,.078,.126,.049,.161,.021,-.1)
  for(let i=0;i<8;i++)box(foot,rubber,0,-.077,-.071+i*.031,.136,.018,.024)
  legs.push({s,thigh,shin,foot,arm,forearm,hand})
 }
 finish()
 function pose(b={},h=()=>0,t=0){
  const walking=b.rolling?1:0,laden=!!b.carry,work=sin(PI*(b.work||0)/3.2)
  const phase=(b.walk||0)*2*PI/1.16,cy=cos(b.yaw||0),sy=sin(b.yaw||0)
  const sample=(x,z)=>h((b.x||0)+x*cy+z*sy,(b.z||0)-x*sy+z*cy)
  const y=sample(0,0)
  let level=.919-.032*walking*cos(phase)**2-.139*work-(laden?.018:0)
  for(const l of legs){
   const swing=walking*l.s
   const x=l.s*.104,z=.292*swing*sin(phase)
   l.z=z;l.y=.086+sample(x,z)-y+.083*max(0,swing*cos(phase))**2
   l.grade=atan2(sample(x,z-.105)-sample(x,z+.105),.21)
   level=min(level,l.y+Math.sqrt(.846**2-z*z))
  }
  hips.position.y=level
  body.rotation.y=-.104*sin(phase)*walking*(laden?.3:1)
  body.rotation.x=.045*walking+.46*work
  head.rotation.x=.08+.19*work+(b.kw?.135:0)
  head.rotation.y=.22*sin(t*.54+index*3.12)*(1-walking)-body.rotation.y
  alloy.visible=b.carry==='20 kg ingot';cargo.visible=laden&&!alloy.visible
  // Lock joints during service. A dim amber visor signals a power hold.
  if(b.service){head.rotation.y=0;head.rotation.x=.32;body.rotation.x=.07}
  eye.material.color.set(b.service?b.kw?0xffb846:0x764728:b.dust>=1?0xff7744:b.kw?0x86ffc1:0xb1faff)
  for(const l of legs){
   const dx=level-l.y,knee=acos(min(1,hypot(dx,l.z)/.848)),hip=-atan2(l.z,dx)-knee
   l.thigh.rotation.x=hip;l.shin.rotation.x=2*knee
   l.foot.rotation.x=-hip-2*knee+l.grade
   const reach=laden?1:work
   l.arm.rotation.z=l.s*(.059-.064*reach)
   l.arm.rotation.x=(.11+.38*l.s*sin(phase)*walking)*(1-reach)-.085*reach
   l.forearm.rotation.x=-.247-1.242*reach
   l.hand.rotation.x=.09-.12*reach
   l.forearm.rotation.z=0
   if(l.s===1&&b.greeting>0&&!laden){
    // A short two-beat wave. Never let go of a loaded case.
    const u=1-b.greeting/2.25,lift=sin(PI*min(.5,1.65*min(u,1-u)))**2
    head.rotation.x+=.12*lift*sin(2*PI*u)
    l.arm.rotation.z+=lift*1.26
    l.forearm.rotation.z=lift*(1.57+.39*sin(6*PI*u))
    l.forearm.rotation.x-=.36*lift
   }
  }
 }
 pose()
 return {root,pose}
}

export function makeDock(first=0,ground=null){
 const root=new T.Group(),{box,pin,finish}=tooling(),lights=[],tools=[]
 root.name='ORBIT · dual charging rack '+(first?'B':'A')
 box(root,iron,0,.024,0,2.56,.167,1.38,.034)
 box(root,grey,0,.094,0,2.47,.052,1.35,.015)
 box(root,seal,0,1.113,-.536,2.44,1.779,.23,.065)
 box(root,snow,0,1.98,-.52,2.52,.257,.323,.043)
 box(root,iron,0,1.907,-.344,2.4,.096,.04)
 for(let x of [-1.16,0,1.16]){
  box(root,snow,x,1.016,-.392,.152,1.739,.255,.02)
  box(root,amber,x,.739,-.393,.157,.158,.261,.013)
  for(let i=0;i<6;i++)box(root,iron,x,1.67-i*.043,-.258,.115,.016,.015)
  pin(root,iron,x,.37,-.186,.054,.584)
  pin(root,amber,x,.655,-.186,.073,.091)
 }
 for(let s of [-1,1]){
  const x=s*.6
  if(ground){
   // Keep the rack level. Screw jacks settle into the
   // surveyed slope, with independent grated approach ramps on the front.
   for(const z of [-.52,.52])for(const u of [-.48,.48]){
    const a=x+u,y=ground(a,z)
    pin(root,iron,a,y-.012,z,.14,.08)
    pin(root,steel,a,y/2,z,.054,-y)
    pin(root,seal,a,-.08,z,.085,.082)
    pin(root,amber,a,-.051,z,.088,.02)
   }
   const end=ground(x,1.47),drop=.14-end,d=hypot(.81,drop),pitch=atan2(drop,.81)
   for(const u of [-.46,.46])box(root,amber,x+u,.046+end/2,1.065,.046,.048,d,.008,pitch)
   for(let n=0;n<11;n++){
    const f=(n+.5)/11
    box(root,n%3?iron:steel,x,.124-drop*f,.66+f*.81,.9,.033,d/15,0,pitch)
   }
  }
  // Sliding dust extraction carriage. Paired shoes straddle the arm
  // joints and traverse their rails while the cleaning pump has power.
  const tool=limb(root,x,1.77,-.17)
  tool.name='Seal service '+(first+(s<0?1:2))
  tools.push(tool)
  box(tool,iron,0,0,-.1,.698,.069,.096,.009)
  for(let side of [-1,1]){
   const rail=side*.346
   pin(tool,steel,rail,0,-.098,.063,.13)
   pin(tool,seal,rail,0,-.098,.067,.067)
   box(tool,snow,rail,0,.045,.068,.094,.333,.019)
   box(tool,amber,rail,0,.151,.074,.101,.046,.008)
   box(tool,seal,rail,0,.235,.082,.138,.096,.009)
   for(let n=-1;n<=1;n++)pin(tool,steel,rail,n*.035,.289,.011,.021,0,Q)
  }
  box(root,rubber,x,.121,.115,.91,.013,1.014)
  for(let u of [-1,1]){
   box(root,amber,x+u*.414,.129,.12,.036,.007,.962)
   pin(root,steel,x+u*.346,1.019,-.268,.036,1.724)
   for(let i=0;i<4;i++)pin(root,iron,x+u*.346,.3+i*.419,-.269,.057,.054)
   box(root,iron,x+u*.108,.134,.146,.165,.022,.33,.009)
   box(root,snow,x+u*.108,.143,.337,.159,.025,.031)
   box(root,grey,x+u*.184,.634,-.36,.106,.79,.171,.013)
   box(root,iron,x+u*.189,.68,-.269,.064,.443,.016)
   for(let i=0;i<6;i++)box(root,seal,x+u*.187,.48+i*.071,-.257,.046,.021,.012)
   pin(root,steel,x+u*.175,1.327,-.23,.057,.382,0,Q)
   pin(root,amber,x+u*.037,1.406,-.075,.025,.056,0,Q)
  }
  box(root,iron,x,1.35,-.129,.46,.25,.123,.027)
  box(root,seal,x,1.401,-.065,.195,.119,.034,.017)
  for(let i=0;i<10;i++)box(root,iron,x-.307+i*.068,.137,.514,.042,.015,.175)
  box(root,seal,x,2.03,-.353,.788,.104,.028)
  const bar=lamp(root,x,2.03,-.337,.563,.03,.004,0x91ffdf)
  for(let i=0;i<8;i++)box(root,iron,x-.28+.08*i,2.03,-.332,.009,.041,.005)
  numeral(box,root,0,x+.311,2.03,-.335);numeral(box,root,first+(s<0?1:2),x+.349,2.03,-.335)
  lights.push(bar)
 }
 finish()
 function update(b,t){
  const index=b.id%2,m=lights[index],u=b.wh/capacity
  m.position.x=(index?.6:-.6)-.2815*(1-u)
  m.scale.x=max(.001,u)
  m.material.color.set(b.service?0xffba4c:b.dust>=1?0xff7146:b.mode==='dock'?b.kw?0xc1ff86:0x83fff4:0xfabb66)
  if(b.kw)m.material.color.multiplyScalar(.75+.25*sin(5*t))
  tools[index].position.y=1.77-(b.service?1.49*sin(PI*b.service/serviceTime)**2:0)
 }
 return {root,update}
}

// At depot distances a worker spans a handful of pixels. Keep load,
// bearing and gait visible without rendering every joint and fingertip.
function fieldUnit(index){
 const near=makeDroid(index),root=new T.LOD(),far=new T.Group()
 const detail=streetDetail(near.root,.041)
 root.update=function(camera){
  T.LOD.prototype.update.call(this,camera)
  if(near.root.visible)detail(camera.position.distanceTo(this.position)/camera.zoom)
 }
 const {box,finish}=tooling(),accent=accents[index],feet=[],arms=[]
 const torso=limb(far,0,.914),load=limb(torso,0,.15,.33)
 box(torso,iron,0,.16,0,.29,.37,.22)
 box(torso,snow,0,.4,0,.38,.24,.241)
 box(torso,accent,0,.365,.123,.31,.052,.02)
 box(torso,snow,0,.7,-.015,.21,.219,.2)
 box(torso,rubber,0,.69,.063,.22,.18,.142)
 box(torso,grey,0,.37,-.153,.232,.29,.097)
 box(load,steel,0,0,0,.39,.14,.185)
 for(const sign of [-1,1]){
  const leg=limb(torso,sign*.102),arm=limb(torso,sign*.235,.447)
  box(leg,iron,0,-.45,0,.108,.81,.105)
  box(leg,snow,0,-.243,.01,.156,.28,.144)
  box(leg,snow,0,-.56,.01,.128,.25,.123)
  box(leg,rubber,0,-.863,.04,.136,.086,.24)
  box(arm,iron,0,-.28,0,.083,.61,.089)
  box(arm,snow,0,-.13,0,.121,.32,.129)
  box(arm,accent,0,-.25,0,.126,.048,.136)
  box(arm,snow,0,-.435,.02,.102,.201,.098)
  feet.push(leg);arms.push(arm)
 }
 finish()
 root.addLevel(near.root,0)
 root.addLevel(far,100,.1)
 far.visible=false
 function pose(b,floor,t){
  near.pose(b,floor,t)
  const phase=(b.walk||0)*2*PI/1.16,swing=b.rolling?.35*sin(phase):0
  torso.position.y=.914-.032*(b.rolling?cos(phase)**2:0)-.139*sin(PI*(b.work||0)/3.2)
  feet[0].rotation.x=swing;feet[1].rotation.x=-swing
  arms[0].rotation.x=b.carry?-.71:-swing
  arms[1].rotation.x=b.carry?-.71:swing
  load.visible=!!b.carry;load.scale.y=b.carry==='20 kg ingot'?.73:1.3
 }
 return {root,pose}
}

export function droidRig(scene,height){
 const group=limb(scene),racks=[],units=[]
 group.visible=false
 // Added rack and articulated meshes are built only when commissioned.
 // On returning to an earlier save hide those assets for later reuse.
 let owner
 function install(i,o){
  const [x,z]=rackPosition(o,i)
  let y=height(x,z)
  for(const a of [-1.28,0,1.28])for(const b of [-.69,0,.69])y=max(y,height(x+a,z+b))
  y+=.06
  const ground=(a,b)=>height(x+a,z+b)-y
  const rack=makeDock(i*2,ground)
  rack.root.position.set(x,y,z);group.add(rack.root);racks.push(rack)
 }
 // Blend from regolith to each raised induction plate on the last stride.
 const floor=(a,b)=>{
  const h=height(a,b)
  for(const rack of racks){
   const {x,y,z}=rack.root.position
   if(rack.root.visible&&Math.abs(x-a)<=1.285&&b-z>=-.69&&b-z<=1.47){
    const end=height(x+(a>x?.6:-.6),z+1.47)
    return max(h,end+min(1,(z+1.47-b)/.81)*(y+.143-end))
   }
  }
  return h
 }
 return (o,t=o?.t||0)=>{
  // The charging frame is built to the local grade. A first landing
  // defers it until the fleet has found clear ground at sunrise.
  if(owner!==o){
   for(const {root} of racks){
    root.removeFromParent()
    root.traverse(p=>{if(p.isMesh){p.geometry.dispose();p.material.dispose()}})
   }
   racks.length=0;owner=o
  }
  group.visible=!!o?.crew
  if(!group.visible)return
  const list=bots(o),settled=!o.camp||o.life.morning
  if(settled)while(2*racks.length<list.length)install(racks.length,o)
  while(units.length<list.length){
   const u=fieldUnit(units.length)
   units.push(u);group.add(u.root)
  }
  for(const [i,r] of racks.entries())r.root.visible=settled&&2*i<list.length
  if(list.length===3)racks[1]?.update({id:3,wh:0},t)
  for(const [i,u] of units.entries()){
   const b=list[i],rack=racks[i>>1]
   u.root.visible=!!b
   if(!b)continue
   u.root.position.set(b.x,floor(b.x,b.z),b.z)
   u.root.rotation.y=b.yaw
   u.pose(b,floor,t);rack?.update(b,t)
  }
 }
}
