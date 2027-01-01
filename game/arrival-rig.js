// The pilot and crew fly the same pressure cabin. The pilot has a ladder
// in place of the transfer lift. All ship coordinates are survey metres.
import * as T from 'three'
import {makeArrival} from './arrival.js'
import {path} from './boots.js'
import {placedObstacles} from './layout.js'
import {hulls} from './camp-kit.js'
import {makeFreighter} from './supply-rig.js'
import {makeDroid} from './droids.js'
import {weld} from './frontier.js'
import {argoPad,exitPose} from './arrival-camp.js'

const {sin,cos,PI,max,min,hypot,atan2,acos}=Math,half=PI/2
const steel=0x9ea8ac,carbon=0x19212a,dark=0x080e16,tile=0xdbdad0,amber=0xf57822
const ice=0x87e3fc,white=0xf3f5ea,sides=[-1,1]
const unit=u=>max(0,min(1,u))
export const smooth=u=>unit(u)**2*(3-2*unit(u))
const mix=(a,b,t)=>a+(b-a)*t
const group=(name,parent)=>{
 const g=new T.Group();g.name=name;parent.add(g);return g
}

// A little assembly on the front of each Tern replaces the three standard
// pallets. The doors clear the drawer before its motor can engage.
function hold(template,bay,n,parent,height){
 const root=template.clone()
 root.name='Tern • hold 0'+(n+1)
 parent.add(root)
 const {x,z}=bay,accent=[amber,0x53c1d7,0xdab15a][n]
 const shoes=[]
 root.traverse(a=>{if(a.name==='Tern • shoe'){
  const p=a.parent.position.clone().add(a.position)
  shoes.push({p,h:height(x+p.x,z+p.z)})
 }})
 const y=max(height(x,z),...shoes.map(q=>q.h))+.015
 root.position.set(x,y,z)
 const {box:B,strut:S,finish}=weld(root)
 for(const {p,h} of shoes){
  const a=h-y,at=d=>[p.x,d,p.z]
  S(steel,at(a),at(.025),.14)
  S(carbon,at(a-.08),at(a+.073),.433)
  S(accent,at(a+.073),at(a+.106),.312)
 }
 B(dark,[0,2.038,.77],[3.25,1.43,.12])
 B(carbon,[0,3.52,2.003],[2.977,.575,.022])
 B(accent,[0,3.799,2.017],[2.977,.045,.022])
 // Large painted numerals remain readable without the survey labels.
 const glyph=(x,digit)=>{
  const glyphs=['abcedf','bc','abdeg','abcdg'][digit]
  for(const [i,[u,v]] of [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]].entries()){
   if(glyphs.includes('abcdefg'[i]))B(white,[x+u*.16,3.494+v*.194,2.023],u?[.069,.171,.019]:[.31,.058,.019])
  }
 }
 glyph(-.25,0);glyph(.25,n+1)
 for(const k of sides)for(let i=0;i<4;i++)B(accent,[k*(.82+i*.149),3.49,2.021],[.09,.303,.017],[0,0,-.4])
 for(const side of sides){
  B(steel,[side*1.672,2.034,2],[.094,1.448,.13])
  B(ice,[side*1.68,2.03,2.078],[.032,.674,.042],null,true)
 }
 finish()
 const doors=sides.map(side=>{
  const panel=group('Hold • pressure cover',root)
  panel.position.set(side*.821,2.041,2.203)
  const {box:B,finish}=weld(panel)
  B(carbon,[0,0,0],[1.632,1.389,.096])
  B(tile,[0,.079,.073],[1.557,1.121,.053])
  for(let i=0;i<5;i++){
   B(steel,[side*(-.372+i*.233),.094,.107],[.072,.849,.026])
   B(carbon,[side*(-.373+i*.233),.086,.123],[.041,.793,.012])
  }
  B(accent,[side*-.67,.075,.121],[.12,1.107,.044])
  B(steel,[side*-.616,.078,.177],[.194,.377,.047])
  B(carbon,[side*-.616,.078,.204],[.126,.262,.017])
  B(white,[0,-.576,.054],[.655,.033,.025],null,true)
  finish()
  return panel
 })
 const drawer=group('Hold • transfer tray',root)
 const kit=Array.from({length:3},(_,i)=>root.getObjectByName('Tern • cargo '+i))
 kit.forEach(g=>g.removeFromParent())
 const rack=weld(drawer)
 rack.box(carbon,[0,1.454,1.493],[3.074,.075,1.026])
 rack.box(accent,[0,1.465,2.017],[3.09,.056,.026])
 for(const k of sides){
  rack.box(steel,[k*.541,2.066,1.47],[.047,1.18,1.009])
  rack.box(steel,[k*1.018,2.081,1.47],[.942,.055,.987])
 }
 rack.finish()
 const packs=(bay.packs||[]).map(({kind},i)=>{
  if(kind==='robot'){
   const {root,pose}=makeDroid(n===0?0:1)
   pose({service:true});root.scale.setScalar(.683)
   root.position.set(0,1.493,1.793)
   root.name='ORBIT • in cradle'
   drawer.add(root)
   return root
  }
  const pack=kit[i%3].clone()
  pack.scale.set(.84,.532,.74)
  pack.position.set(i===4?0:i%2===0?-1.033:1.033,i===2||i===3?2.386:1.777,1.529)
  pack.name='Crate • '+kind
  drawer.add(pack)
  return pack
 })
 let openAt=null
 function update(b,t,eye){
  if(!b.open)openAt=null
  if(b.open&&openAt==null)openAt=t
  const elapsed=b.open?t-openAt:0
  const near=eye.distanceToSquared(root.position)<78**2
  for(let i=0;i<2;i++)doors[i].position.x=sides[i]*(.821+1.643*smooth(elapsed/.68))
  drawer.visible=b.open&&near
  if(!drawer.visible)return
  drawer.position.z=smooth((elapsed-.69)/1.07)*1.313
  for(const [i,pack] of packs.entries())pack.visible=!b.packs[i].taken
 }
 return {root,drawer,doors,packs,update}
}

// Rotate each two-link chain in the suit's sagittal plane. At rest the
// astronaut faces -X. Positive knee flexion leaves the shin behind the boot.
function reach(bone,x,y,direction){
 const lower=bone.children[0],tip=lower.children[0]
 const a=-lower.position.y,b=-tip.position.y
 const q=max(-1,min(1,(x*x+y*y-a*a-b*b)/(2*a*b)))
 const bend=direction*acos(q)
 bone.rotation.z=atan2(x,-y)-atan2(b*sin(bend),a+b*cos(bend))
 lower.rotation.z=bend
 tip.rotation.z=-bone.rotation.z-bend
}
// Choose the unobstructed side of the ladder once, even when a pilot
// has settled beside a freighter. Do not flip sides during the dolly.
function cameraSide(c){
 const {x,z}=c.flight
 const room=side=>Math.min(...c.cargo.map(b=>{
  const u=b.x-x,v=b.z-z+5
  const t=unit((side*10*u-9*v)/181)
  return hypot(u-side*10*t,v+9*t)
 }))
 const right=room(1)
 return right<5.8&&right<room(-1)?-1:1
}
function egress(module,suit,c,h,camera){
 const {ladder,site}=module,{top,bottom,z,zEnd,count}=ladder
 const [,head,left,armL,right,armR]=suit.children.filter(o=>o.isGroup)
 const fall=top-bottom,dy=fall/count
 const turn=smooth((c.rung-.87)/.13),u=unit((c.rung-.09)/.79),progress=u*count
 const down=mix(top,bottom,u),lip=mix(z,zEnd,u)
 const step=smooth(c.rung/.089)
 const [xEnd,zFinish,yaw]=exitPose(c)
 const X=mix(site.position.x,xEnd,turn),Z=mix(site.position.z-mix(3.676,lip+.325,step),zFinish,turn)
 const y=mix(site.position.y+down,h(X,Z),turn)
 const flex=smooth(u*16)*smooth((1-u)*16)
 suit.position.set(X,y+.164-.203*flex,Z)
 suit.rotation.set(0,half+turn*(PI+yaw),0)
 head.rotation.z=.33*flex
 for(const [i,leg,arm] of [[0,left,armL],[1,right,armR]]){
  // One foot stays planted for a full half-cycle. The other clears a
  // rung and descends two spacings before replanting its sole.
  const base=Math.floor((progress+i-.5)/2)*2-i
  const stride=progress-base-.5
  const target=max(0,min(count,base+2*smooth(stride)))
  const lift=sin(PI*min(1,stride))
  const footY=(progress-target)*dy
  reach(leg,-.235+.13*lift,-.67+footY,1)
  const armStep=sin(PI*(progress+i))
  reach(arm,-.372,.08+.243*armStep,-1)
  const relax=1-flex,walk=sin(c.rung*PI*31+i*PI)*min(1,step+turn)*relax
  leg.rotation.z=leg.rotation.z*flex+.33*walk
  leg.children[0].rotation.z=leg.children[0].rotation.z*flex+max(0,-walk)*.39
  leg.children[0].children[0].rotation.z*=flex
  arm.rotation.z=arm.rotation.z*flex-.28*walk-.11*relax
  arm.children[0].rotation.z=mix(-.37,arm.children[0].rotation.z,flex)
  arm.children[0].children[0].rotation.z*=flex
 }
 // Single continuous dolly from an establishing view of the lander
 // to a shoulder-height view of the final foothold.
 const pull=smooth(c.hatch/2.6),wide=1+.52*max(0,1/camera.aspect-1)
 const dist=(1.095+1.21*(1-pull)+.46*turn)*wide
 module.side??=cameraSide(c)
 const dx=module.side*(3.658+1.03*sin(PI*u))*dist,dz=-(3.57-1.57*flex)*dist
 camera.position.set(X+dx,max(y+1.65+1.72*(1-pull)+1.11*turn,h(X+dx,Z+dz)+.65),Z+dz)
 camera.lookAt(X,y+.897-1.03*(1-pull),Z+1.25*(1-pull))
 camera.fov=41;camera.updateProjectionMatrix();camera.updateMatrixWorld()
}

// Keep the dense shared suit geometry and materials alive across saves.
function release(group,crew){
 const shared=new Set()
 crew.suit.traverse(g=>{if(g.isMesh){shared.add(g.geometry);shared.add(g.material)}})
 group.removeFromParent()
 const seen=new Set()
 group.traverse(g=>{
  if(!g.geometry||shared.has(g.geometry)||seen.has(g.geometry))return
  seen.add(g.geometry);g.geometry.dispose()
  if(!shared.has(g.material)){g.material.map?.dispose();g.material.dispose()}
 })
}

export function landingRig(scene,camera,height,crew,c){
 const root=group('First landing • ships',scene),template=makeFreighter()
 const cargo=c.cargo.map((bay,i)=>hold(template,bay,i,root,height))
 let pilot,suit,argo
 function update(o){
  const c=o.camp,f=c.flight
  cargo.forEach((g,i)=>g.update(c.cargo[i],o.t,camera.position))
  if(c.stage!=='descent'){
   if(!pilot)pilot=makeArrival(root,height,crew,{x:f.x,z:f.z,pilot:true})
   pilot.update(c.stage==='boots'?16.1:14+c.hatch,o.t+c.hatch)
   if(c.stage==='ladder'){
    if(!suit){
     suit=crew.suit.clone();suit.name='EVA • egress';root.add(suit)
    }
    suit.visible=true;egress(pilot,suit,c,height,camera)
   }else if(suit)suit.visible=false
  }
  if(c.argo!=null){
   if(!argo)argo=makeArrival(root,height,crew,{...argoPad,party:3})
   const t=c.argo<28?c.argo*.5:c.argo-14
   argo.update(t,o.t)
   if(t>=26){
    if(o.watch?.people.length)for(const {body} of argo.walkers)body.visible=false
    else crewWatch(argo,o,height,camera)
   }
  }
 }
 return {update,cargo,root,get pilot(){return pilot},get argo(){return argo},
  dispose:()=>release(root,crew)}
}

// After Argo's lift reaches grade, send each EVA suit down a walkable
// route to the home that requested the crew. Stay by Argo if none is safe.
function crewWatch(argo,o,height,camera){
 const home=o.layout.items.find(b=>b.kind==='home'&&!b.off&&b.rate>.99)||o.layout.items.find(b=>b.kind==='home'&&!b.off)
 const yaw=home?.yaw||0,c=cos(yaw),s=sin(yaw)
 const at=(u,v)=>({x:home.x+c*u+s*v,z:home.z-s*u+c*v})
 const key=home?[home.x,home.z,yaw,o.layout.items.length,o.buildings.length].join():null
 for(const walker of argo.walkers){
  const {body,side,joints}=walker
  const start={x:argoPad.x+side*1.285,z:argoPad.z+7.262}
  if(key!==walker.key){
   let route=[]
   if(home){
    const blocks=[...hulls(o.camp),...placedObstacles(o),...o.buildings.map(b=>[b.x,b.z,1.7])]
    const hit=(x,z,h,all,near)=>near.some(([u,v,r])=>(x-u)**2+(z-v)**2<(r+.34)**2)
    route=path(start,at(side*3.72,5.12),hit,blocks,1200)
    if(route.length)route.push(at(side*3.72,3.49))
   }
   walker.route=route;walker.key=key
  }
  const [,head,left,armL,right,armR]=joints
  const t=o.t,elapsed=o.camp.argo-40
  let x=start.x,z=start.z,angle=half-side*.447
  let leftToGo=max(0,elapsed-.77*(1+side))*1.44
  let onWatch=false,wave=0
  for(const p of walker.route){
   const dx=p.x-x,dz=p.z-z,d=hypot(dx,dz)
   angle=atan2(dz,-dx)
   if(leftToGo<d){
    const u=leftToGo/d
    x+=dx*u;z+=dz*u
    wave=sin(elapsed*5.55)*smooth(elapsed/.32)
    break
   }
   leftToGo-=d
   x=p.x;z=p.z
   onWatch=p===walker.route.at(-1)
  }
  if(onWatch){
   const phase=t*.47+side*2.1
   const pos=at(side*3.72+.81*sin(phase)*smooth(leftToGo),3.49)
   x=pos.x;z=pos.z
   angle=yaw+half*(1+Math.tanh(4*cos(phase)))
   wave=sin(4*t+side)*cos(phase)
  }
  const y=height(x,z)
  body.visible=(!onWatch||!o.life?.asleep)&&hypot(camera.position.x-x,camera.position.z-z,camera.position.y-y)<56
  if(!body.visible)continue
  body.position.set(x-argoPad.x,y+.169+.053*Math.abs(wave)-argo.site.position.y,z-argoPad.z)
  body.rotation.y=angle
  head.rotation.y=.31*sin(1.3*t+side)
  for(const [k,leg,arm] of [[1,left,armL],[-1,right,armR]]){
   leg.rotation.z=k*wave*.464
   leg.children[0].rotation.z=max(0,-k*wave)*.46
   arm.rotation.z=-.128-k*wave*.309
   arm.rotation.x=-k*.119
   arm.children[0].rotation.z=-.47-(onWatch?.25:0)
  }
 }
}
