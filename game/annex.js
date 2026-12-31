import {moved} from './layout-site.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {weld} from './frontier.js'
import {clamp} from './assets.js'

// Surveyed level decks. Adjustable jack legs bring both cabins to the
// same airlock threshold relative to the foot of the ramp.
const sites=[{x:32,z:-54,y:.53,annex:true},{x:-31,z:-54,y:2.86,annex:true}]
const decks=new WeakMap()
export function annexSite(o){
 const b=moved(o,'annex')
 return b?deck(b):sites[Number(!!o?.west)]
}
function deck(b){
 if(!decks.has(b))decks.set(b,{x:b.x,z:b.z,y:b.y??1,yaw:b.yaw||0,annex:true,mobile:true})
 return decks.get(b)
}
// Convert between the aisle and the terrain once. Feet, ramps, both
// airlock leaves and the exterior hull share this same coordinate frame.
function surface(p,x,z){
 const c=Math.cos(p.yaw||0),s=Math.sin(p.yaw||0)
 return [p.x+x*c+z*s,p.z-x*s+z*c]
}
function local(p,x,z){
 const c=Math.cos(p.yaw||0),s=Math.sin(p.yaw||0)
 return [(x-p.x)*c-(z-p.z)*s,(x-p.x)*s+(z-p.z)*c]
}
const zones=new WeakMap()
export function annexBodies(o){
 if(!o?.annex)return []
 const cache=zones.get(o)
 if(cache&&cache.rev===o.layout?.rev&&cache.first===annexSite(o))return cache.bodies
 // The Cruiser uses conservative circles. Each extra cabin also registers
 // a walking deck with the single collision record consumed by Boots.
 const first=annexSite(o),others=[]
 for(const b of o.layout?.items||[])if(b.mobile&&b.kind==='annex'&&deck(b)!==first)others.push(deck(b))
 const main=others.length?{...first,others}:first
 const bodies=[main,...others].flatMap(p=>[
  [...surface(p,-3,0),3.48,p],[...surface(p,3,0),3.48,p],[...surface(p,0,2.8),2.26,p]
 ])
 zones.set(o,{first,rev:o.layout?.rev,bodies})
 return bodies
}
export function inCabin(p,x,z){
 if(!p)return false
 if(p.others?.some(a=>inCabin(a,x,z)))return true
 const [X,Z]=local(p,x,z)
 return Math.abs(X)<5.43&&Z>=-2.41&&Z<=2.5||Math.abs(X)<.72&&Z>2.5&&Z<4.88
}
export function cabinBlock(p,x,z){
 const [u,Z]=local(p,x,z),X=Math.abs(u)
 if(Z< -2.94||Z>7.01||X>6.07)return false
 if(Z>2.84&&X>1.64)return false
 if(X<.59&&Z>1.1)return false
 if(Z>4.95)return X<1.24
 if(Z>1.1||Z< -1.27||X>5.15)return true
 // Keep the technicians' workstations clear of the centre aisle.
 return X>1.43&&X<4.03&&Z<-.24
}
export function deckHeight(p,x,z,ground){
 if(!p)return ground
 if(p.others)for(const a of p.others){
  const y=deckHeight(a,x,z,ground)
  if(y!==ground)return y
 }
 const [X,Z]=local(p,x,z)
 if(Math.abs(X)>5.44||Z< -2.5)return ground
 if(Z<2.5)return p.y
 if(Z>7||Math.abs(X)>.88)return ground
 const slope=clamp((Z-4.5)/2.5)
 return p.y-slope+(ground-p.y+1)*Math.max(0,(slope-.8)*5)
}
export function enterAnnex(cam,o){
 if(!o?.annex)return false
 const p=annexSite(o)
 cam.suitAt(...surface(p,0,1.64),p.yaw||0,-.079,true);return true
}
export function exitAnnex(cam,o){
 const p=annexSite(o)
 cam.suitAt(...surface(p,0,7.65),p.yaw||0,.085,true)
}

const milk=0xe2dfd1,chalk=0xf4f3eb,alloy=0x858b93,coal=0x1a2028,dark=0x2e3540,slate=0x535e72,
 copper=0xe2672c,gold=0xf8ac33,blue=0x246374,mint=0x80f6d4,beam=0xffecd4,half=Math.PI/2
function display(root,x,y,z,width,height,draw,reverse=false){
 const c=document.createElement('canvas');c.width=768;c.height=Math.round(c.width*height/width)
 const g=c.getContext('2d'),tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const panel=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:tex,toneMapped:false}))
 panel.position.set(x,y,z);if(reverse)panel.rotation.y=Math.PI;root.add(panel)
 const render=(o={})=>{draw(g,c.width,c.height,o);tex.needsUpdate=true}
 render()
 return render
}
function stencil(s){
 return (g,w,h)=>{
  g.fillStyle='#17222b';g.fillRect(0,0,w,h)
  g.fillStyle='#ebebe1';g.font='bold '+Math.round(h*.68)+'px Arial'
  g.textAlign='center';g.textBaseline='middle';g.fillText(s,w*.5,h*.53,w*.92)
 }
}
function instrument(side){
 return (g,w,h,o)=>{
  g.fillStyle='#071824';g.fillRect(0,0,w,h)
  g.textBaseline='middle'
  const text=(t,x,y,s,color='#cde8e8')=>{g.fillStyle=color;g.font='bold '+s+'px monospace';g.fillText(t,x,y)}
  const amber='#ffb549',green='#8bffde'
  text(side===1?'02    /   CREW MANIFEST':'02    /   HABITAT BUS',42,47,33,amber)
  g.fillStyle='#37616a';g.fillRect(40,84,685,3)
  if(side===1){
   for(let i=0;i<4;i++){
    const y=133+i*64,on=i<(o.crew||0)
    text(['01  REYES','02  PARK','03  IMANI','04  COSTA'][i],42,y,32)
    const p=o.watch?.people[i]
    const duty=p?.ride?'IN TRUCK':p?.inside?p.status.toUpperCase():p?.job.toUpperCase()
    text(duty||(on?'ON SHIFT':'STANDBY'),417,y,duty?.length>9?24:32,on?green:amber)
    g.fillStyle=on?green:'#445565';g.fillRect(690,y-15,30,30)
   }
  }else{
   text(o.refuge?'SHELTER':'NOMINAL',42,157,64,o.refuge?amber:green)
   text('POTABLE WATER',42,242,31)
   text((o.water??0).toFixed(1)+' L',477,242,38,green)
   text('SURFACE TEAM',42,319,31)
   text((o.crew||0)+' CREW',477,319,38)
  }
 }
}
function legs(root,height){
 const {strut:S,box:B,finish}=weld(root)
 for(const x of [-5.25,-1.85,1.85,5.25])for(const z of [-2,2]){
  const y=height(x,z)
  S(coal,[x,y-.14,z],[x,y+.046,z],.38,false,16)
  S(alloy,[x,y+.045,z],[x,y+.083,z],.305)
  S(alloy,[x,y+.064,z],[x,-.26,z],.119)
  S(coal,[x,-.49,z],[x,-.22,z],.178)
  S(gold,[x,-.46,z],[x,-.398,z],.19)
  B(dark,[x,-.23,z],[.63,.1,.51])
  S(slate,[x,y+.148,z],[x-Math.sign(x)*.65,-.22,z],.047)
 }
 finish()
}
function hatch(root,z){
 const lock=new T.Group()
 lock.position.z=z;lock.name='Pressure hatch';root.add(lock)
 for(const s of [-1,1]){
  const leaf=new T.Group(),{box:B,strut:S,finish}=weld(leaf)
  leaf.position.x=s*.413;lock.add(leaf)
  B(dark,[0,1.19,0],[.825,2.38,.118])
  for(const f of [-1,1]){
   B(milk,[0,1.206,f*.064],[.766,2.26,.029])
   B(copper,[0,1.974,f*.08],[.766,.102,.018])
   B(coal,[s*.067,1.46,f*.084],[.41,.46,.022])
   B(blue,[s*.067,1.46,f*.098],[.33,.374,.012])
   S(gold,[-s*.24,.73,f*.127],[-s*.24,1.33,f*.127],.023)
   for(const y of [.73,1.33])S(coal,[-s*.24,y,f*.06],[-s*.24,y,f*.132],.035)
  }
  finish()
 }
 return lock
}

export function cycleLock(p,hatches,operator){
 const [x,z]=operator?local(p,operator.x,operator.z):[9,9]
 for(const lock of hatches){
  const d=Math.abs(x)<1.1?Math.abs(z-lock.position.z):9
  const opening=clamp((.934-d)/.55)
  lock.children.forEach((panel,i)=>panel.position.x=(i?1:-1)*(.413+.794*opening))
 }
}

export function makeAnnex(height=()=>-1){
 const root=new T.Group(),{box:B,strut:S,add:A,finish}=weld(root)
 root.name='Annex 02'
 const soft=(color,p,size,r=.05)=>A(new RoundedBoxGeometry(...size,1,r),color,p)
 const boards=[]
 // Pressure shell, removable micrometeoroid panels and thermal ribs.
 B(coal,[0,-.148,0],[11.42,.265,5.12])
 for(let i=-5;i<=5;i++)for(let j=-2;j<=2;j++){
  B((i+j)%2?slate:0x69707b,[i,-.025,j],[.984,.05,.98])
  for(const s of [-1,1])B(dark,[i+s*.415,.001,j+.422],[.051,.004,.038])
 }
 for(const s of [-1,1]){
  B(milk,[s*5.528,1.55,0],[.18,3.16,4.94])
  B(coal,[s*5.652,1.55,0],[.12,2.69,3.92])
  soft(milk,[s*5.769,1.55,0],[.234,2.46,3.68],.1)
  for(let i=-5;i<=5;i++)B(slate,[s*5.902,1.57+i*.16,0],[.03,.097,2.02])
  for(const f of [-1,1]){
   B(alloy,[s*5.32,1.51,f*1.68],[.13,2.86,.12])
   B(milk,[s*5.26,1.51,f*.94],[.22,2.31,1.32])
   B(dark,[s*5.139,1.754,f*.94],[.03,.48,1.12])
   for(let i=0;i<5;i++)B(alloy,[s*5.114,1.595+i*.08,f*.94],[.03,.054,.96])
   for(const y of [.48,1.1,2.36])B(gold,[s*5.113,y,f*1.24],[.035,.091,.34])
  }
  // The pressure windows are actual openings. Raised seals, external
  // shutters and internal sills preserve the view across the ridge.
  for(const x of [s*2.69,0]){
   if(!x&&s===1)continue
   const width=x?3.7:1.68
   B(milk,[x,.509,-2.488],[width,1.02,.144])
   B(milk,[x,2.744,-2.488],[width,.79,.144])
   for(const y of [1.044,2.333]){
    B(coal,[x,y,-2.48],[width,.104,.244])
    B(alloy,[x,y,-2.347],[width,.047,.052])
   }
   for(const t of [-1,1]){
    B(coal,[x+t*(width/2-.056),1.677,-2.48],[.112,1.33,.24])
    B(alloy,[x+t*(width/2-.056),1.677,-2.347],[.049,1.33,.052])
   }
   B(beam,[x,2.457,-2.348],[width*.87,.034,.042],null,true)
   B(alloy,[x,2.494,-2.785],[width,.091,.67],[.14,0,0])
  }
  B(milk,[s*5.06,1.544,-2.485],[1.04,3.12,.15])
  B(milk,[s*3.222,1.55,2.489],[4.82,3.15,.172])
  B(copper,[s*3.44,2.62,2.596],[4.23,.207,.04])
  for(let i=0;i<4;i++){
   const x=s*(1.708+i*1.056)
   soft(coal,[x,1.36,2.601],[.972,1.966,.124])
   soft(i===1?slate:milk,[x,1.36,2.688],[.909,1.85,.087])
   for(let j=0;j<9;j++)B(i===1?coal:alloy,[x,1.64+j*.056,2.738],[.66,.024,.023])
   B(dark,[x,1.03,2.74],[.29,.107,.022])
   B(gold,[x,1.033,2.762],[.178,.034,.019])
  }
  // Two berths opposite a matching rack of restraint bags and spares.
  B(dark,[s*3.41,1.31,2.335],[2.43,2.56,.08])
  for(const y of [.31,1.48]){
   B(coal,[s*3.41,y,1.807],[2.46,.12,1.11])
   if(s===1){
    soft(milk,[3.41,y+.128,1.807],[2.39,.164,1.04])
    soft(blue,[3.18,y+.246,1.795],[1.78,.141,.983])
    soft(chalk,[4.246,y+.278,1.79],[.478,.156,.85])
    for(let i=0;i<3;i++)B(alloy,[2.554+.407*i,y+.323,1.81],[.056,.019,.874])
   }else for(let i=0;i<3;i++){
    const x=-2.636-.767*i
    soft(i===1?slate:milk,[x,y+.412,1.836],[.741,.69,.978],.106)
    for(const f of [-1,1]){
     B(i===1?gold:slate,[x+f*.209,y+.415,1.348],[.047,.659,.042])
     B(alloy,[x+f*.209,y+.569,1.319],[.063,.088,.014])
    }
    B(coal,[x,y+.511,1.338],[.214,.085,.021])
    B(milk,[x,y+.511,1.321],[.188,.051,.014])
   }
   B(beam,[s*3.4,y+.923,2.27],[1.94,.026,.033],null,true)
   S(alloy,[s*2.28,y+.413,1.244],[s*3.84,y+.413,1.244],.022)
   for(const x of [2.28,3.84])S(alloy,[s*x,y+.413,1.244],[s*x,y,1.244],.022)
  }
  for(const x of [2.21,4.61])B(milk,[s*x,1.34,1.811],[.08,2.66,1.115])
  // Duty consoles with live crew and reserve readouts.
  const a=s*2.71
  soft(chalk,[a,.827,-1.978],[3.23,.128,.874])
  B(coal,[a,.776,-1.544],[3.11,.069,.028])
  for(const x of [-1.25,1.25]){
   B(slate,[a+x,.42,-2.043],[.562,.78,.698])
   for(let j=0;j<3;j++)B(milk,[a+x,.196+.197*j,-1.675],[.492,.152,.037])
  }
  B(coal,[a,1.418,-2.087],[1.66,.929,.114])
  S(dark,[a,.883,-2.102],[a,1.33,-2.102],.072)
  boards.push(display(root,a,1.418,-2.026,1.55,.792,instrument(s)))
  B(dark,[a,.908,-1.732],[.68,.029,.223])
  for(let i=0;i<12;i++)for(let j=0;j<4;j++)B(i===11?copper:alloy,[a-.298+.054*i,.934,-1.791+j*.042],[.044,.021,.033])
  for(let j=0;j<5;j++)B(j===0?mint:gold,[a+s*.511,.899,-1.95+j*.07],[.103,.015,.042],null,true)
  // Galley on the starboard side, sample bench to port.
  const station=s*1.591
  B(slate,[station,.452,1.856],[1.05,.904,.987])
  B(chalk,[station,.937,1.856],[1.079,.091,1.032])
  for(let i=0;i<3;i++){
   const y=.19+i*.268
   B(milk,[station,y,1.34],[.961,.229,.058])
   B(dark,[station,y+.058,1.303],[.377,.047,.044])
  }
  soft(milk,[station,2.087,1.936],[1.073,.721,.835])
  B(coal,[station,2.111,1.496],[.886,.286,.063])
  for(let i=0;i<5;i++)B(i===2?mint:alloy,[station+(i-2)*.131,1.875,1.493],[.086,.041,.037],null,i===2)
  display(root,station,2.112,1.46,.758,.17,stencil(s>0?'GALLEY':'SAMPLE LAB'),true)
  B(beam,[station,1.72,1.755],[.876,.026,.287],null,true)
  if(s===1){
   // Pouch rehydrator with two colour-coded drink lines.
   B(dark,[station,1.329,2.174],[.851,.691,.224])
   for(const u of [-1,1]){
    const x=station+u*.194
    S(alloy,[x,1.665,1.79],[x,1.524,1.79],.047)
    S(u<0?blue:copper,[x,1.538,1.79],[x,1.475,1.79],.067)
    soft(chalk,[x,1.169,1.779],[.251,.372,.172],.035)
    S(slate,[x,1.341,1.79],[x,1.475,1.79],.019)
    B(blue,[x,1.123,1.687],[.212,.074,.012])
   }
  }else{
   B(dark,[station,1.004,1.673],[.884,.043,.49])
   for(let j=0;j<5;j++)for(const z of [1.569,1.772]){
    const x=station+(j-2)*.164,y=1.216+(j%3)*.035
    S(alloy,[x,1.031,z],[x,y,z],.057)
    S(j===2?gold:blue,[x,y,z],[x,y+.056,z],.061)
    S(milk,[x,1.107,z],[x,1.163,z],.059)
   }
  }
 }
 // Walkable transfer lock. Two doors cycle separately as the player
 // crosses the inner and outer proximity thresholds.
 B(milk,[0,2.77,2.48],[1.74,.79,.16])
 B(milk,[0,-.115,3.455],[2.35,.23,2.103])
 B(milk,[0,2.588,3.43],[2.53,.26,2.142])
 for(const s of [-1,1]){
  B(milk,[s*1.106,1.22,3.49],[.207,2.5,2.06])
  B(dark,[s*1.06,1.238,4.41],[.477,2.47,.257])
  B(mint,[s*.873,1.191,4.56],[.027,1.84,.038],null,true)
  B(gold,[s*.78,.019,3.439],[.036,.037,2.106])
  for(const z of [2.72,4.16])B(beam,[s*.964,1.329,z],[.055,1.785,.047],null,true)
  B(dark,[s*.97,-.526,5.75],[.127,.152,2.78],[Math.atan(.4),0,0])
  for(const z of [4.55,5.75,6.95]){
   const y=(4.5-z)*.4
   S(alloy,[s*.945,y,z],[s*.945,y+.898,z],.026)
  }
  S(gold,[s*.945,.878,4.55],[s*.945,-.082,6.95],.039)
 }
 B(dark,[0,-.554,5.75],[1.902,.102,2.687],[Math.atan(.4),0,0])
 for(let i=0;i<20;i++)B(i%5?alloy:gold,[0,-.024-i*.05,4.564+i*.125],[1.808,.028,.095],[Math.atan(.4),0,0])
 B(coal,[0,2.748,4.434],[2.055,.424,.164])
 display(root,0,2.748,4.52,1.91,.369,stencil('HAB   /   02'))
 display(root,0,2.548,2.391,1.64,.26,stencil('AIRLOCK'),true)
 for(const [x,name] of [[-3.392,'SUPPLIES'],[3.392,'SLEEP   /   03 + 04']]){
  B(coal,[x,2.565,1.253],[2.248,.196,.064])
  display(root,x,2.565,1.217,1.371,.17,stencil(name),true)
 }
 display(root,0,2.708,-2.391,1.37,.229,stencil('ANNEX   02'))
 const hatches=[hatch(root,2.48),hatch(root,4.41)]
 // Ceiling beams, conduit bundles, perforated thermal baffles.
 B(milk,[0,3.106,0],[11.484,.218,5.224])
 for(let i=-3;i<=3;i++){
  const x=i*1.725
  B(dark,[x,2.896,0],[.172,.198,5.027])
  B(chalk,[x,2.81,0],[.108,.074,4.79])
  for(const s of [-1,1]){
   B(dark,[x,3.295,s*1.131],[1.555,.182,2.062])
   for(let j=0;j<12;j++)B(slate,[x+(j-5.5)*.121,3.41,s*1.131],[.074,.042,1.889])
   S(alloy,[x,3.26,s*2.39],[x,2.711,s*2.73],.078)
  }
 }
 for(const s of [-1,1]){
  B(beam,[0,2.741,s*.776],[10.284,.069,.143],null,true)
  for(let i=0;i<3;i++)S(i===0?copper:alloy,[-5.334,2.718,s*(1.244+.128*i)],[5.334,2.718,s*(1.244+.128*i)],.049)
  B(gold,[0,.005,s*.734],[10.491,.009,.037])
  for(let j=-5;j<=5;j++)B(mint,[j,.013,s*.791],[.26,.015,.026],null,true)
 }
 S(dark,[4.976,3.211,-1.26],[4.976,4.83,-1.26],.073)
 S(gold,[4.976,4.67,-1.26],[4.976,5.29,-1.26],.043)
 S(mint,[4.976,5.29,-1.26],[4.976,5.38,-1.26],.086,true)
 for(let i=0;i<3;i++)S(alloy,[4.51-i*.12,4.182+i*.196,-1.26],[5.44+i*.12,4.182+i*.196,-1.26],.022)
 finish();legs(root,height)
 root.devices={hatches,boards}
 return root
}

// Build only for an occupied site, and share the existing suited rig
// buffers. Screens use live simulation values, sampled at display precision.
export function annexRig(w){
 const cache=new Map()
 let active=null,readout='',shadowTime=-1
 return (o,time=0)=>{
  const p=o?.annex?annexSite(o):null
  if((active?.p??null)!==p){
   if(active){
    active.root.visible=false
    if(active.p.mobile){
     active.root.removeFromParent()
     cache.delete(active.p)
    }
   }
   active=null;readout=''
   w.annex=p
   if(!p)return
   if(!cache.has(p)){
    if(p.mobile)p.y=w.height(p.x,p.z)+1
    const root=makeAnnex((x,z)=>w.height(...surface(p,x,z))-p.y)
    root.rotation.y=p.yaw||0
    root.position.set(p.x,p.y,p.z)
    const team=[-1,1].map(side=>{
     const rig=w.crew.suit.clone()
     rig.name='Watch officer '+(side===1?'04':'03')
     const [,head,left,lArm,right,rArm]=rig.children.filter(c=>c.isGroup)
     root.add(rig)
     return {side,rig,head,left,lArm,right,rArm}
    })
    const lighting=new T.Group()
    for(const side of [-1,1]){
     const lamp=new T.PointLight(side>0?0xbcdfff:0xffe1bc,6.8,5.25)
     lamp.position.set(side*2.52,2.52,-.08)
     lighting.add(lamp)
    }
    root.add(lighting);w.scene.add(root)
    cache.set(p,{p,root,team,lighting})
   }
   active=cache.get(p)
   active.root.visible=true
   w.renderer.shadowMap.needsUpdate=true
  }
  if(!active)return
  const {root,team,lighting}=active,{hatches,boards}=root.devices
  const dx=w.camera.position.x-p.x,dz=w.camera.position.z-p.z
  const near=dx*dx+dz*dz<24*24
  lighting.visible=near&&!p.off
  for(const lamp of lighting.children)lamp.intensity=o.moon?(o.shadow?9:3.7):6.8
  if(near&&Math.abs(time-shadowTime)>(w.soft?.48:.159)){
   w.renderer.shadowMap.needsUpdate=true
   shadowTime=time
  }
  const key=[o.crew,o.refuge,(o.water??0).toFixed(1),o.watch?.people.map(p=>p.inside?p.status:p.ride)].join()
  if(key!==readout){for(const draw of boards)draw(o);readout=key}
  cycleLock(p,hatches,w.operator)
  for(const {side,rig,head,left,lArm,right,rArm} of team){
   const index=side<0?0:1
   const resident=o.watch?.people.filter(q=>q.home===p.id)[index]
   const awake=o.watch?resident?.inside&&resident.status!=='Sleeping':o.crew>=4
   rig.visible=!!(awake&&near&&!o.refuge&&!p.off)
   if(!rig.visible)continue
   const t=time+side*2.724
   // A technician alternates between the console and the central aisle.
   const turn=clamp(1.5*Math.sin(t*.311)-.44)
   rig.position.set(side*(3.31+.096*Math.cos(t*.311)) ,.169,-1.009+.068*turn)
   rig.rotation.set(0,-half+side*(.27+turn*1.88),.047*(1-turn),'YXZ')
   head.rotation.set(0,Math.sin(t*.915)*.254,.149*Math.cos(t*.824)+.079)
   left.rotation.x=-.088;right.rotation.x=.088
   lArm.rotation.set(-.157,0,-.25-Math.sin(t*1.92)*.086)
   rArm.rotation.set(.182,0,-.57+.417*turn+.157*Math.cos(t*2.146))
   lArm.children[0].rotation.z=-.72
   rArm.children[0].rotation.z=-.941+.21*Math.sin(t*2.2)
  }
 }
}
