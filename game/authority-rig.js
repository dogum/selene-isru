import {moved} from './layout-site.js'
// East Ridge field equipment. Every assembly is levelled independently.
// Geometry in metres. The gallery owns its materials and flat-ground copy.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {weld} from './frontier.js'
import {powerSites} from './authority.js'
export {powerObstacles} from './authority.js'
const ivory=0xeae9e0,dark=0x171d26,black=0x090d17,steel=0xbac6d2,alloy=0x78899c,
 graphite=0x3d4858,gold=0xd6a452,orange=0xfb7b1a,blue=0x196995,ice=0xa0f6ff,
 pi=Math.PI,sides=[-1,1],flat=()=>0
function kit(root){
 const tools=weld(root),{add,box,strut}=tools
 function cyl(c,x,y,z,r,h,t=r,n=18){
  add(new T.CylinderGeometry(t,r,h,n),c,[x,y,z])
 }
 function hose(c,r,...points){
  add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),points.length*3,r,6),c,[0,0,0])
 }
 function round(c,p,d,r){add(new RoundedBoxGeometry(...d,1,r),c,p)}
 function plaque(x,y,z,w,h,label){
  box(dark,[x,y,z],[w,h,.042])
  if(typeof document==='undefined')return
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=512;canvas.height=90;ctx.fillStyle='#fff';ctx.textAlign='center'
  ctx.font='bold 61px Arial';ctx.fillText(label,256,66,482)
  const map=new T.CanvasTexture(canvas);map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,alphaTest:.5,roughness:.68}))
  mesh.position.set(x,y,z+.023);root.add(mesh)
 }
 return {...tools,cyl,hose,round,plaque}
}
function landing(root,ground,w,d){
 const kitA=kit(root),{cyl,box,strut}=kitA
 const level=Math.max(...sides.flatMap(a=>sides.map(b=>ground(a*w,b*d))),ground(0,0))+.75
 box(graphite,[0,level-.19,0],[2*w+.57,.29,2*d+.42])
 box(steel,[0,level-.035,0],[2*w+.63,.07,2*d+.5])
 for(const a of sides){
  for(let i=-3;i<=3;i++)box(dark,[i*w/3.4,level-.196,a*(d+.219)],[w*.21,.13,.035])
  for(const b of sides){
   const x=a*w,z=b*d,g=ground(x,z),h=level-g
   cyl(dark,x,g+.048,z,.325,.16,.24,12);cyl(orange,x,g+.156,z,.18,.11)
   cyl(steel,x,g+h*.5,z,.109,h-.24)
   cyl(ivory,x,level-.391,z,.181,.32)
   for(let j=0;j<4;j++)cyl(steel,x+.225*Math.cos(j*pi/2),g+.136,z+.225*Math.sin(j*pi/2),.034,.045,.034,6)
   strut(alloy,[x,g+.19,z],[x-a*.55,level-.26,z],.048)
   box(orange,[x,level-.19,z+b*.228],[.26,.18,.043])
  }
 }
 return {level,...kitA}
}
function lamp(group,name,position,size){
 const mesh=new T.Mesh(new T.BoxGeometry(...size),new T.MeshBasicMaterial({color:ice,toneMapped:false}))
 mesh.position.set(...position);mesh.name=name;group.add(mesh);return mesh
}
function setLamp(m,on,t,standby=false){
 m.material.color.setHex(on?0x65ffe1:standby?0xffac35:0x343c49).multiplyScalar(on?.91+.09*Math.cos(t*3):1)
}
function hubModel(ground){
 const root=new T.Group(),{level:y,box,cyl,round,hose,strut,plaque,finish}=landing(root,ground,3,1.54)
 root.name='East substation'
 // Three removable battery drawers behind spall shields.
 for(let j=0;j<3;j++){
  const x=-2.27+j*1.14
  round(ivory,[x,y+.99,-.1],[1.09,1.98,2.1],.063)
  box(graphite,[x,y+1,1],[.938,1.68,.125])
  for(let k=0;k<4;k++){
   const h=y+.366+k*.42
   round(alloy,[x,h,1.08],[.856,.37,.105],.029)
   for(let m=0;m<3;m++)box(dark,[x-.107,h-.072+m*.07,1.139],[.482,.027,.02])
   box(dark,[x+.291,h,1.145],[.124,.305,.062])
   box(k%2?orange:blue,[x+.291,h,1.183],[.093,.158,.021])
  }
  for(const a of sides){
   box(orange,[x+a*.41,y+1.923,1.015],[.1,.065,.043])
   hose(a===-1?dark:orange,.045,[x+a*.36,y+2,-.68],[x+a*.36,y+2.14,-.8],[x+a*.36,y+2,-1.42],[x+a*.36,y+.21,-1.46])
  }
 }
 round(dark,[1.65,y+1.27,-.1],[2.23,2.54,2.46],.083)
 round(ivory,[1.65,y+1.29,.82],[2.12,2.42,.67],.066)
 plaque(1.64,y+2.188,1.17,1.75,.296,'EAST   /   DC-02')
 box(black,[1.65,y+1.73,1.17],[1.74,.328,.045])
 const meter=lamp(root,'East bank level',[.87,y+1.73,1.206],[1,.134,.031])
 const indicators=[],isolators=[]
 for(const [j,id] of ['home','yard'].entries()){
  const x=1.201+j*.881
  box(graphite,[x,y+.854,1.177],[.817,1.179,.075])
  for(let n=0;n<4;n++)box(alloy,[x,y+.444+n*.081,1.218],[.67,.037,.021])
  box(dark,[x,y+.971,1.228],[.291,.421,.052])
  const shaft=new T.Group(),lever=kit(shaft)
  lever.strut(steel,[-.087,0,0],[.087,0,0],.046)
  lever.box(orange,[0,0,.089],[.136,.067,.18])
  lever.box(orange,[0,0,.191],[.269,.076,.066])
  shaft.position.set(x,y+.971,1.256);lever.finish()
  shaft.name='Breaker '+id;root.add(shaft);isolators.push(shaft)
  indicators.push(lamp(root,'Tie '+id,[x,y+1.307,1.224],[.353,.055,.032]))
 }
 for(let j=0;j<4;j++){
  const x=.855+.527*j
  cyl(steel,x,y+2.934,-.5,.073,.841)
  for(let n=0;n<6;n++)cyl(ivory,x,y+2.65+n*.104,-.5,.158,.076,.082)
  cyl(orange,x,y+3.355,-.5,.145,.08)
  for(const z of [-1.2,.21])strut(steel,[x,y+3.355,-.5],[x,y+3.355,z],.046)
 }
 for(let n=0;n<16;n++)box(steel,[.701+n*.125,y+1.211,-1.408],[.06,2.16,.189])
 cyl(steel,-3.05,y+1.92,-1.244,.059,3.84)
 cyl(orange,-3.05,y+3.88,-1.244,.114,.19)
 const beacon=lamp(root,'DC beacon',[-3.05,y+4.077,-1.244],[.14,.235,.14])
 finish()
 return {root,update(a,t){
  meter.visible=a.bank>.001;meter.scale.x=1.56*a.bank/8;meter.position.x=.87+.5*meter.scale.x
  isolators[0].rotation.x=a.home?-.71:.71
  isolators[1].rotation.x=a.yard?-.71:.71
  setLamp(indicators[0],a.homeKW>0,t,a.home);setLamp(indicators[1],a.yardKW>0,t,a.yard)
  setLamp(beacon,a.solarKW+a.fissionKW>0,t,true)
 }}
}
// Low sun latitude drives a tall bifold sail, on a seal and two trunnions.
// Aligned along a contour so one pair does not eclipse its neighbour.
function solarModel(ground){
 const root=new T.Group(),{cyl,strut,hose,finish}=kit(root),frames=[],live=[],planes=[]
 root.name='Ridge solar farm'
 const yaw=-1.235,u=Math.cos(yaw),v=-Math.sin(yaw)
 for(const side of sides){
  const x=4.52*u*side,z=4.52*v*side
  const y=Math.max(...sides.flatMap(a=>sides.map(b=>ground(x+1.06*a,z+1.06*b))))+.32
  const arm=new T.Group(),frame=kit(arm);arm.position.set(x,y+3.14,z);arm.rotation.order='YXZ';arm.rotation.y=yaw
  root.add(arm);frames.push(arm)
  for(const a of sides)for(const b of sides){
   const X=x+1.06*a,Z=z+1.06*b,g=ground(X,Z)
   cyl(graphite,X,g+.06,Z,.327,.174,.251,12)
   cyl(steel,X,(y+g+.18)*.5,Z,.11,y-g+.18)
   cyl(orange,X,y+.081,Z,.166,.137)
   strut(alloy,[X,y+.1,Z],[x,y+.1,z],.123)
   strut(ivory,[X,y+.1,Z],[x,y+1.38,z],.068)
  }
  cyl(dark,x,y+.22,z,.536,.363)
  cyl(ivory,x,y+1.46,z,.275,2.46)
  for(const k of [.593,.681,1.34,2.27,2.56])cyl(k===1.34?orange:graphite,x,y+k,z,.31,.085)
  cyl(orange,x,y+2.907,z,.404,.56)
  for(const b of sides){
   strut(alloy,[x,y+3.14,z],[x+b*u*1.24,y+3.14,z+b*v*1.24],.17)
   hose(dark,.045,[x+.27,y+1,z],[x+.58,y+1.88,z],[x+.752,y+2.523,z+.227],[x+b*u,y+3.13,z+b*v])
   const X=b*2.158
   frame.box(graphite,[X,0,.201],[3.946,4.088,.185])
   frame.box(black,[X,0,.32],[3.859,4.001,.067])
   for(const c of sides){
    frame.box(ivory,[X+1.967*c,0,.276],[.074,4.16,.212])
    frame.box(steel,[X,2.042*c,.281],[3.955,.082,.229])
    frame.strut(alloy,[0,0,0],[X+1.58*b,1.715*c,.12],.042)
    frame.strut(steel,[X,0,0],[X,1.884*c,.12],.051)
   }
   frame.strut(alloy,[0,0,0],[X+1.744*b,0,0],.115)
   for(let i=-1;i<=1;i++){
    frame.box(steel,[X+.958*i,0,.367],[.024,4,.018])
    frame.box(steel,[X,.994*i,.367],[3.9,.024,.018])
    frame.box(orange,[b*.202,1.603*i,.302],[.138,.266,.232])
    frame.box(black,[b*.202,1.603*i,.424],[.093,.102,.026])
   }
   for(let q=-3;q<=3;q++)frame.box(alloy,[X+.545*q,0,.092],[.042,3.967,.04])
  }
  frame.finish()
  live.push(lamp(root,'PV bus '+side,[x,y+.93,z+.266],[.153,.158,.047]))
 }
 // One shared cell texture per rig. Avoid canvas dependency in headless tests.
 const bytes=new Uint8Array(512*512*4)
 for(let i=0;i<512;i++)for(let j=0;j<512;j++){
  const x=i%32,y=j%32,m=4*(j*512+i)
  const gap=Math.abs(x-15.5)+Math.abs(y-15.5)>28||!x||!y
  const k=gap?0:(x===7||x===24?90:y%3===0?9:0)+(i>>5)*.7+Math.cos((j>>5)*953)*6
  bytes[m]=gap?11:22+k;bytes[m+1]=gap?15:40+k;bytes[m+2]=gap?21:83+k;bytes[m+3]=255
 }
 const map=new T.DataTexture(bytes,512,512)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;map.generateMipmaps=true
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.needsUpdate=true
 const mat=new T.MeshStandardMaterial({map,metalness:.38,roughness:.233,emissiveMap:map,emissive:0x45558c})
 for(const b of sides)planes.push(new T.PlaneGeometry(3.844,3.986).translate(b*2.158,0,.36))
 const panel=mergeGeometries(planes);planes.forEach(g=>g.dispose())
 for(const arm of frames)arm.add(new T.Mesh(panel,mat))
 finish()
 return {root,update(a,t){
  for(const arm of frames)arm.rotation.x=a.solarOn?-.313-.075*(1-a.solarKW/16):.03
  for(const bulb of live)setLamp(bulb,a.solarKW>0,t)
 }}
}
function fissionModel(ground){
 const root=new T.Group(),{level:y,box,cyl,round,hose,strut,add,plaque,finish}=landing(root,ground,2.246,1.493)
 root.name='Surface fission • sealed generator'
 // Segmented reflective shroud. All conversion equipment stays encapsulated.
 cyl(graphite,0,y+.28,0,1.392,.537,1.31,32)
 cyl(steel,0,y+.641,0,1.343,.205,1.168,32)
 cyl(dark,0,y+2.12,0,1.103,3.04,1.103,32)
 for(let j=0;j<16;j++){
  const a=j*pi/8,s=Math.sin(a),c=Math.cos(a)
  box(ivory,[1.119*s,y+2.187,1.119*c],[.406,2.371,.097],[0,a,0])
  box(j%4===0?orange:alloy,[1.164*s,y+3.118,1.164*c],[.34,.122,.023],[0,a,0])
  for(const h of [1.128,3.253])strut(alloy,[1.158*s,y+h,1.158*c],[1.194*s,y+h,1.194*c],.031,false,6)
  cyl(alloy,1.231*s,y+.843,1.231*c,.046,.108,.046,6)
 }
 for(const [h,r,c,w] of [[.809,1.297,gold,.091],[.972,1.19,graphite,.139],[1.369,1.181,blue,.117],[3.466,1.194,graphite,.172],[3.626,1.142,gold,.127]])cyl(c,0,y+h,0,r,w,r,32)
 add(new T.SphereGeometry(1.085,32,9,0,2*pi,0,pi/2).scale(1,.42,1),steel,[0,y+3.68,0])
 cyl(graphite,0,y+4.109,0,.469,.159)
 cyl(orange,0,y+4.229,0,.395,.087)
 cyl(steel,0,y+4.64,0,.067,.754)
 cyl(dark,0,y+5.014,0,.174,.198)
 const beacon=lamp(root,'SX-12 beacon',[0,y+5.198,0],[.171,.213,.171])
 plaque(0,y+2.478,1.182,1.115,.224,'SX-12   /   12 kW')
 // Radiator pairs span a 12 m envelope on braced trusses. No fans in vacuum.
 for(const side of sides){
  const p=x=>side*x
  round(graphite,[p(1.8),y+.68,0],[1.044,1.299,2.57],.087)
  round(ivory,[p(1.8),y+.742,1.091],[.941,.977,.52],.054)
  for(let j=0;j<6;j++)box(alloy,[p(1.8),y+.41+.087*j,1.351],[.749,.046,.035])
  box(orange,[p(1.8),y+1.065,1.351],[.72,.095,.036])
  strut(steel,[p(1.506),y+.99,-.38],[p(4.641),y+1.966,-.38],.085)
  strut(alloy,[p(1.465),y+.99,-.31],[p(1.465),y+3.482,-.31],.167)
  for(const [h,c] of [[2.006,gold],[3.985,steel]]){
   hose(c,.075,[p(.996),y+Math.min(h,3.391),-.41],[p(1.281),y+h,-.41],[p(1.603),y+h,-.41],[p(1.906),y+h,-.41])
   strut(c,[p(1.619),y+h,-.41],[p(6.119),y+h,-.41],.066)
   for(const x of [1.75,3.929,6.09])strut(graphite,[p(x-.073),y+h,-.41],[p(x+.073),y+h,-.41],.099)
  }
  for(let n=0;n<4;n++){
   const x=p(2.294+n*1.087)
   box(dark,[x,y+2.999,-.405],[1.047,1.95,.139])
   for(const i of sides){
    box(alloy,[x+.521*i,y+2.993,-.405],[.032,2.041,.164])
    box(ivory,[x,y+2.992,-.405+i*.073],[.972,1.84,.02])
    for(let j=-3;j<=3;j++)box(steel,[x+j*.133,y+2.991,-.405+i*.091],[.039,1.87,.023])
    for(const h of [2.18,3.821])box(graphite,[x,y+h,-.405+i*.109],[.975,.037,.016])
   }
  }
  for(const c of [orange,dark])hose(c,.048,[p(1.581),y+1.343,c===dark?.913:.559],[p(1.559),y+1.72,c===dark?.913:.559],[p(1.224),y+1.892,.64],[p(.758),y+1.892,.64])
 }
 box(black,[0,y+1.997,1.191],[1.04,.264,.062])
 const bar=lamp(root,'SX-12 output',[0,y+1.997,1.236],[1,.124,.033])
 finish()
 return {root,update(a,t){
  bar.visible=a.fissionKW>0;bar.scale.x=.92*a.fissionKW/12;bar.position.x=(bar.scale.x-.92)*.5
  setLamp(beacon,a.fissionKW>=11.999,t,a.fissionOn||a.fissionKW>0)
 }}
}
const models={hub:hubModel,solar:solarModel,fission:fissionModel}
function studio(id){
 const rig=models[id](flat)
 rig.update({bank:6,home:true,homeKW:9,solarOn:true,solarKW:16,fissionOn:true,fissionKW:12},0)
 return rig.root
}
export const makeSubstation=()=>studio('hub'),makeSolarFarm=()=>studio('solar'),makeFission=()=>studio('fission')
function umbilical(group,id,h){
 const {x,z}=powerSites[id],hub=powerSites.hub,{add,cyl,box,finish}=kit(group)
 // Service trunks are buried through the busy access lanes. Continuous
 // terrain-following umbilicals sit just above grade at each termination.
 function connect(start,end,color,long=false){
  const len=Math.hypot(start.x-end.x,start.z-end.z)
  const point=(d,dip=0)=>{
   const X=start.x+d*(end.x-start.x)/len,Z=start.z+d*(end.z-start.z)/len
   return new T.Vector3(X,h(X,Z)+.049-dip,Z)
  }
  for(const [d0,d1] of long?[[0,11],[len-9,len]]:[[0,len]]){
   const count=Math.ceil((d1-d0)/.46),points=[]
   for(let k=0;k<=count;k++){
    const dip=long&&((k===0&&d0>0)||(k===count&&d1<len))?.14:0
    points.push(point(d0+k*(d1-d0)/count,dip))
   }
   add(new T.TubeGeometry(new T.CatmullRomCurve3(points),count,.057,6),color,[0,0,0])
  }
  if(long)for(let d=11;d<=len-9;d+=13){
   const {x:X,y:Y,z:Z}=point(d)
   cyl(black,X,Y+.06,Z,.107,.237,.091,8);cyl(color,X,Y+.191,Z,.091,.078,.091,8)
  }
 }
 if(id==='hub'){
  connect(hub,{x:12,z:0},orange,true)
  connect(hub,{x:55,z:-30},blue,true)
 }else{
  connect({x,z},hub,graphite)
  if(id==='solar'){
   for(const side of sides)connect({x,z},{x:x+side*4.52*Math.cos(1.235),z:z+side*4.52*Math.sin(1.235)},dark)
   const y=h(x,z)
   box(graphite,[x,y+.143,z],[.71,.338,.532])
   box(orange,[x,y+.331,z],[.688,.055,.512])
  }
 }
 finish()
}
export function authorityRig({scene,height,renderer}){
 const rigs={}
 return o=>{
  const a=o?.authority
  for(const id of Object.keys(powerSites)){
   let rig=rigs[id]
   const visible=!!a?.[id]&&!moved(o,{hub:'tower',solar:'farm',fission:'reactor'}[id])
   if(visible&&!rig){
    const {x,z}=powerSites[id],y=height(x,z)
    rig=rigs[id]=models[id]((u,v)=>height(x+u,z+v)-y)
    rig.root.position.set(x,y,z)
    rig.cable=new T.Group();umbilical(rig.cable,id,height)
    rig.root.visible=rig.cable.visible=false
    scene.add(rig.root,rig.cable)
   }
   if(!rig)continue
   if(rig.root.visible!==visible&&renderer?.shadowMap)renderer.shadowMap.needsUpdate=true
   rig.root.visible=rig.cable.visible=visible
   if(visible){
    const tilt=a.solarOn?Math.round(a.solarKW/4):-1
    if(id==='solar'&&rig.tilt!==tilt){
     if(renderer?.shadowMap)renderer.shadowMap.needsUpdate=true
     rig.tilt=tilt
    }
    rig.update(a,o.t||0)
   }
  }
 }
}
