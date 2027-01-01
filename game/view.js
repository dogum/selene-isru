import {installKeyboard} from './controls-profile.js'
import {furniture} from './bay-furniture.js'
import {owns} from './vehicle-access.js'
import {hits,top} from './shapes.js'
import {operator,obstructed} from './solids.js'
import {bootsMouse} from './mouse.js'
import {clvDrive} from './clv.js'
import {boots} from './boots.js'
import {shoulder} from './shoulder.js'
import {overview} from './overview.js'
import {surveyPass} from './survey-pass.js'
import {inCabin} from './annex.js'
import {walker} from './hero.js'
import * as T from 'three'
import {clamp,smooth} from './assets.js'
import {expeditionDrive} from './rover.js'
const V=T.Vector3,PI=Math.PI
// Reuse the static collision bounds for every sample along the EVA camera boom.
const fixtures=[[-13,0,4.8,2.27,6],[0,0,3.33,2.66,7],[12,0,4.31,3.26,7],[10.1,3.8,1.2,1,2],[-11,-12,1.6,1,6],[2,-12,3.4,2,5],[-4.8,10.6,.53,.53,2.1],[-5.9,0,3.2,.88,1.37],[5.5,0,2.8,.5,.91],[-12.5,3.7,1.2,.81,.85],[15,4.8,.6,.9,.85],[2.33,2.44,.73,.56,1.32],[-7,-4.7,.64,.84,1],[-3.8,-5.1,.64,.84,1],[14,-5.5,.64,.84,1]]
export function controls(w,$,audio,notify=()=>{}){
 installKeyboard(w)
 const edge=()=>w.height.moon?.limit??215
 const c=w.camera,canvas=$('stage'),keys=new Set(),touch=new Map(),pad=$('pad')
 let at=new V(),eye=new V(),az=0,el=.21,r=36,look=0,panX=0,panY=0,moving=false
 let tracker=null
 const systemMotion=matchMedia('(prefers-reduced-motion: reduce)')
 const reduced={get matches(){return w.reducedMotion??systemMotion.matches}}
 // Orbit inputs update the target immediately. Decay only the visual offset
 // in real time, independent of render rate or the factory time multiplier.
 let yawLag=0,pitchLag=0,rangeLag=0,panDX=0,panDY=0
 let mode='orbit',film=0,transition=0,startPoint=new V(),startQ=c.quaternion.clone(),startFov=42,marker=-1,pointer=null,held=null,pinch=0,locked=false,drag=0
 const heavy=expeditionDrive(w),light=w.clv?clvDrive(w):null
 let cruiser=heavy,rover=cruiser.s,vehicle=w.crew.car
 // Only one vehicle is deployed. The inactive rig owns no lights, tyre
 // contacts or interaction bounds. Legacy shifts default to the Cruiser.
 function restoreRover(data){
  const next=light&&data?.vehicle==='clv'?light:heavy
  if(next!==cruiser){cruiser.stop();cruiser.setActive(false)}
  cruiser=next;rover=next.s;vehicle=next===light?w.clv:w.crew.car
  cruiser.reset(data)
  if(next===light)rover.vehicle='clv'
  cruiser.setActive(owns(w.colony,'cruiser'))
 }
 function swapRover(type){
  // The motor pool stages each vehicle on the reserved apron. A CLV
  // wheelbase cannot be used to spawn a wider Cruiser beside a building.
  restoreRover({vehicle:type,km:rover.km,lamps:rover.lamps})
  drive()
 }
 const hero=walker(w)
 const feet=boots(w,eye,block,cabin,audio,hero),lens=shoulder(w,eye,block),map=overview(w)
 let heading=0,touchRun=false,placed=false,photoReturn=''
 let previous='',duration=.72,spanAtLift=56,groundReturn=null
 const over=()=>mode==='overview'
 let throughDock=false
 const free=()=>mode==='suit'&&!locked&&!w.cardOpen&&!w.pickerOpen&&!throughDock
 const mouse=bootsMouse(canvas,free,mouseTurn,notify,document,()=>w.showMenu?.())
 const {captured}=mouse
 function mouseTurn(dx,dy){
  if(dx||dy)walkingTo=null
  turn(dx,dy)
 }
 function turn(dx,dy){
  az-=dx*.00335;look=clamp(look-dy*.003,-1.26,1.35)
 }
 const targets=[[-12,2,0,11,.41],[0,2.86,0,12.65,-.37],[12,2.32,0,12.8,.42],[6.7,2.3,12.9,13,-.89],[-11,2.85,-12,14.5,-.83],[-5.85,1.1,0,6,-.2],[5.5,.75,0,6,.23],[-4.8,1.16,10.6,4.2,2.61],[2,2.9,-12,15,.94]]
 function cabin(extra=w.obstacles?.()){return extra?.find(t=>t[3]?.annex)?.[3]??w.annex}
 function insideCabin(){return mode==='suit'&&inCabin(cabin(),eye.x,eye.z)}
 function prepare(md){
  previous=mode
  if(mode==='suit')heading=az
  transition=reduced.matches||insideCabin()?0:1
  duration=md==='drive'||mode==='drive'?.74:md==='overview'||over()?.78:.6
  yawLag=pitchLag=rangeLag=0
  w.operator=md==='suit'||md==='overview'?eye:null
  startPoint.copy(c.position);startQ.copy(c.quaternion);startFov=c.fov
  if(mode==='drive'&&md!=='drive')cruiser.stop()
  if(md!=='suit'&&md!=='overview')hero?.show(false)
  // Lifting or reframing the map should stop manual input without
  // cancelling an outstanding ground order. Driving takes over either way.
  const onFoot=over()||mode==='suit'
  if(!(over()&&md==='suit')&&!(onFoot&&md==='overview'&&feet.destination))feet.cancel()
  touchRun=false
  tracker=null;mode=md;marker=-1;moving=false;clear()
  document.body.dataset.cam=md;mouse.sync()
 }
 function drive(){
  if(!owns(w.colony,'cruiser'))return
  prepare('drive');cruiser.begin()
 }
 function getPosition(){
  if(mode==='drive')return [rover.x,rover.z]
  return mode==='suit'||over()?[eye.x,eye.z]:[at.x,at.z]
 }
 function track(get,angle=1.2,range=10.2,elevation=.32){
  if(mode==='drive')leave()
  if(mode!=='orbit')photoReturn=mode
  prepare('orbit');tracker=get;el=elevation;az=angle;r=range
 }
 function survey(x=0,z=0,range=52){
  // Placement is a temporary framing. It never relocates the operator.
  if(!groundReturn)groundReturn=over()?[...map.centerPoint,map.span]:[]
  enterMap(x,z,range/Math.min(1,c.aspect))
 }
 function endSurvey(prior){
  const back=groundReturn
  if(prior==='drive')drive()
  else if(prior==='suit')suit()
  else if(back?.length)enterMap(...back)
  else home()
  groundReturn=null
 }
 function suitAt(x,z,yaw=0,pitch=-.045,helmet=false){
  prepare('suit');placed=true;feet.reset(yaw);heading=az=yaw
  eye.set(clamp(x,-edge(),edge()),0,clamp(z,-edge(),edge()));look=pitch
  if(helmet||insideCabin()){lens.set(0);transition=0}
  if(block(eye.x,eye.z,0)){
   for(let d=.5;d<12;d+=.5)for(let i=0;i<24;i++){
    const X=x+d*Math.sin(i*PI/12),Z=z+d*Math.cos(i*PI/12)
    if(Math.max(Math.abs(X),Math.abs(Z))<=edge()&&!block(X,Z,0)){eye.set(X,0,Z);return}
   }
  }
 }
 function dismountAt(point){
  // Pick a clear front quarter so walking toward the console cannot
  // immediately take the player back into the side of the Cruiser.
  const a=rover.yaw,u=Math.cos(a),v=-Math.sin(a)
  const side=(point.z-rover.z)*u-(point.x-rover.x)*v>=0?1:-1
  const fore=(point.x-rover.x)*u+(point.z-rover.z)*v>=0?1:-1
  for(const [forward,lateral] of [[2.7,3.4],[3.65,2.9],[3.85,1.9],[3.65,-2.9],[1.8,3.8]]){
   let x=rover.x+fore*u*forward-side*v*lateral,z=rover.z+fore*v*forward+side*u*lateral
   let clear=true
   for(let j=0;j<=8;j++){
    const f=j/10,X=x+(point.x-x)*f,Z=z+(point.z-z)*f
    if(j&&Math.hypot(X-point.x,Z-point.z)<3.3)break
    if(block(X,Z,0)){clear=false;break}
   }
   if(clear)return suitAt(x,z,Math.atan2(x-point.x,z-point.z),-.22)
  }
  leave()
 }
 function leave(){
  const a=rover.yaw
  for(const d of [3.4,-3.4,4.6,-4.6]){
   const x=rover.x+d*Math.sin(a),z=rover.z+d*Math.cos(a)
   if(Math.max(Math.abs(x),Math.abs(z))<=edge()&&!block(x,z,0))return suitAt(x,z,a-PI/2)
  }
  suitAt(rover.x,rover.z,a-PI/2)
 }
 let walkingTo
 function walkNear(p,range){
  if(mode!=='suit')suit()
  const a=Math.atan2(eye.z-p.z,eye.x-p.x)
  for(const radius of [.81,.95,.65])for(let n=0;n<24;n++){
   const t=a+(n%2?-1:1)*Math.ceil(n/2)*PI/12
   const x=p.x+Math.cos(t)*range*radius,z=p.z+Math.sin(t)*range*radius
   if(!block(x,z,0,true)&&feet.send(x,z)){
    walkingTo=p;return true
   }
  }
  return false
 }
 function spawn(training=false){
  if(training){lens.set(4.65);return suitAt(-10.2,4.9,.47,.09)}
  lens.set(4.65);suitAt(-9.8,8.1,.45,.155)
 }
 function ensureBody(){
  if(mode==='drive')leave()
  if(!placed)spawn()
 }
 function enterMap(x,z,S){
  ensureBody()
  if(!over()||x!=null)prepare('overview')
  map.center(x??eye.x,z??eye.z,S??spanAtLift)
 }
 function home(snap=false){
  enterMap(0,2,58/Math.min(1,c.aspect))
  if(snap)transition=0
 }
 function ascend(){
  if(over())return suit()
  enterMap()
 }
 function suit(){
  if(mode==='drive')return leave()
  if(!placed)return spawn()
  if(over()&&!groundReturn)spanAtLift=map.span
  prepare('suit');az=heading
  if(insideCabin())transition=0
 }
 function photo(snap=false){
  if(mode==='drive')leave()
  if(mode!=='fly'&&mode!=='orbit')photoReturn=mode
  const p=over()?map.centerPoint:[eye.x,eye.z]
  prepare('orbit')
  if(snap)transition=0
  at.set(p[0],w.height(...p)+1.6,p[1]);r=17;az=heading;el=.34
 }
 function exitPhoto(){
  if(photoReturn==='overview'){prepare('overview');return}
  suit()
 }
 function snapshot(){
  const [x,z]=map.centerPoint
  return {x,z,span:map.span,boots:[eye.x,eye.z],az:mode==='suit'?az:heading,look,range:lens.distance,
   view:over()||((mode==='orbit'||mode==='fly')&&photoReturn==='overview')?'overview':mode==='drive'?'drive':'suit',
   destination:feet.destination}
 }
 function restore(data,canDrive){
  const a=data.camera,xy=a?.boots||(data.mode==='suit'&&data.pos)
  const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)
  if(pair(xy)){
   lens.set(Number.isFinite(a?.range)?a.range:3.7)
   suitAt(...xy,Number.isFinite(a?.az)?a.az:0,Number.isFinite(a?.look)?clamp(a.look,-1.26,1.35):0)
  }else spawn()
  if((a?.view||data.mode)==='drive'&&canDrive)drive()
  else if(a?.view==='overview'&&[a.x,a.z,a.span].every(Number.isFinite))enterMap(a.x,a.z,a.span)
  else if(!a&&data.mode!=='suit'&&data.sim?.o)home()
  if(a?.destination&&mode!=='drive'&&pair([a.destination.x,a.destination.z]))feet.send(a.destination.x,a.destination.z)
  transition=0
 }
 // Look at the actual idle outpost without advancing a shift. Aim the
 // optical centre into the open terrain beside the title, or above the
 // controls in portrait. No drone target or saved perspective is changed.
 function invite(t=0){
  const u=reduced.matches?0:t*.105,a=c.aspect,tall=a<=1
  const bearing=(tall?.19:.017)+.096*Math.sin(u)
  const d=(tall?Math.max(36,32/a):Math.max(32,46*1.67/a))*(1+.043*Math.sin(u*.79))
  const y=(tall?.256:.138)+.023*Math.sin(u*.67)
  const fov=tall?58:42,tangent=Math.tan(fov*PI/360)
  c.position.set(d*Math.sin(bearing),3+d*y,2+d*Math.cos(bearing))
  c.lookAt(0,3,2)
  if(tall)c.rotateX(-Math.atan(.22*tangent))
  else c.rotateY(Math.atan(.330*a*tangent))
  c.fov=fov;c.updateProjectionMatrix();c.updateMatrixWorld()
 }
 function focus(j){
  let [x,y,z,d,a]=j===3?[rover.x,vehicle.position.y+(cruiser===light?1.29:2.3),rover.z,cruiser===light?7.1:13,rover.yaw-PI*.85]:targets[j]
  prepare('orbit');at.set(x,y,z);r=d;az=a;el=.183;marker=j
 }
 function lift(m){
  if(mode!=='orbit'||locked||!Number.isFinite(m))return
  const y=r*Math.sin(el),horizontal=Math.max(2.5,r*Math.cos(el))
  const next=clamp(y+m,-Math.min(1.2,at.y-w.height(at.x,at.z)-.55),Math.max(0,Math.sqrt(Math.max(0,295**2-horizontal**2))))
  r=Math.hypot(next,horizontal);el=Math.atan2(next,horizontal)
  marker=-1;tracker=null
 }
 function changePerspective(){
  if(mode!=='suit'||locked||insideCabin())return
  lens.toggle()
  audio.event('select')
 }
 function zoom(amount,px,py){
  if(mode==='fly'||!Number.isFinite(amount)||!amount)return
  if(mode==='drive')return cruiser.zoom(amount)
  if(mode==='suit'){if(!insideCabin())lens.zoom(amount);return}
  if(over())return map.zoom(amount,px,py)
  if(marker<0&&amount<0&&r>22)at.y=Math.max(w.height(at.x,at.z)+1.9,at.y+amount*4.2)
  const next=clamp(r*Math.exp(amount),3.3,295)
  rangeLag+=r-next;r=next
 }
 function block(x,z,h,all=false,extra=w.obstacles?.(),camera=false){
  if(!w.campEarly&&owns(w.colony,'cruiser')&&h<(cruiser===light?2.95:4.1)&&cruiser.inside(x,z))return true
  if(obstructed(x,z,h,all,extra,camera))return true
  if(w.height.moon)return false
  return fixtures.some(([cx,cz,l,d,y],i)=>Math.abs(cx-x)<l&&Math.abs(cz-z)<d&&h<y&&(all||i!==7&&i!==8||w.objects[i-4].root.visible))
 }
 function pickupView(){
  suitAt(-1.38,9.3,-2.29,-.18)
 }
 function jump(){if(mode==='suit'&&!locked)feet.jump()}
 function dPad(e){
  const b=pad.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.width/2
  const r=Math.min(33,b.width*.38),amount=Math.hypot(x,y)/r
  // A resting thumb must not cancel a plotted rover route.
  const scale=amount<.1?0:1/(r*Math.max(1,amount))
  touchRun=amount>1.27;panX=x*scale;panY=y*scale
  pad.firstElementChild.style.transform='translate('+panX*r*.9+'px,'+panY*r*.9+'px)'
 }
 function releasePad(e){
  if(e&&held!==e.pointerId)return
  held=null;touchRun=false;panX=panY=0;pad.firstElementChild.style.transform=''
 }
 pad.onpointerdown=e=>{if(locked||held!==null)return;pad.setPointerCapture(e.pointerId);held=e.pointerId;dPad(e)}
 pad.onpointermove=e=>{if(!locked&&held===e.pointerId)dPad(e)}
 pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=releasePad
 canvas.onwheel=e=>{
  e.preventDefault()
  const unit=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1
  if(!locked)zoom(clamp(e.deltaY*unit*.00155,-.42,.42),e.clientX,e.clientY)
 }
 function pan(dx,dy){
  if(!dx&&!dy)return
  tracker=null
  at.x=clamp(at.x+(-dx*Math.cos(az)-dy*Math.sin(az))*r*.0018,-edge(),edge())
  at.z=clamp(at.z+(dx*Math.sin(az)-dy*Math.cos(az))*r*.0018,-edge(),edge())
  at.y=w.height(at.x,at.z)+1.9;marker=-1
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 let pressedUnit='',downX=0,downY=0
 canvas.onpointerdown=e=>{
  if(!locked&&w.buildInput?.down(e))return
  if(locked||captured()||touch.size>=2)return
  downX=e.clientX;downY=e.clientY
  pressedUnit=e.target?.closest?.('[data-unit]')?.dataset.unit||''
  canvas.setPointerCapture(e.pointerId);touch.set(e.pointerId,[e.clientX,e.clientY]);drag=0;pointer=e.button
  if(touch.size===2){drag=100;let [a,b]=touch.values();pinch=Math.hypot(a[0]-b[0],a[1]-b[1])}
 }
 canvas.onpointermove=e=>{
  if(!locked&&w.buildInput?.move(e))return
  if(locked||captured()||!touch.has(e.pointerId))return
  let [x,y]=touch.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y
  const started=drag>=5
  touch.set(e.pointerId,[e.clientX,e.clientY]);drag+=Math.abs(dx)+Math.abs(dy)
  if(touch.size>1){
   const [a,b]=touch.values(),d=Math.hypot(a[0]-b[0],a[1]-b[1])
   if(mode==='orbit'){panDX+=dx*.5;panDY+=dy*.5}
   if(over())map.pan(-dx*.5,-dy*.5)
   if(d>8&&pinch>8)zoom(Math.log(pinch/d),(a[0]+b[0])/2,(a[1]+b[1])/2)
   pinch=d;drag=100;return
  }
  if(mode==='suit'&&e.pointerType==='mouse'&&!started){
   // Click jitter never turns the view. Include the first few pixels of
   // a real drag, even when the browser delivers many tiny events.
   dx=e.clientX-downX;dy=e.clientY-downY
   drag=Math.hypot(dx,dy)
   if(drag<5)return
  }
  if(over()){
   if(drag>=5)map.pan(-dx,-dy)
  }else if(mode==='orbit'){
   if(pointer===2||e.shiftKey)pan(dx,dy)
   else{
    const next=clamp(el+dy*.004,-.1,1.49)
    yawLag+=dx*.005;az-=dx*.005;pitchLag+=el-next;el=next
   }
  }else if(mode==='drive'){cruiser.drag(dx,dy)}else if(mode==='suit'){
   const rotate=e.pointerType==='mouse'?mouseTurn:turn
   rotate(dx*1.22,dy*1.22)
  }
 }
 function endPress(){
  if(throughDock){throughDock=false;mouse.sync()}
 }
 canvas.onpointerup=e=>{
  endPress()
  if(w.buildInput?.up(e)){touch.delete(e.pointerId);return}
  if(touch.has(e.pointerId)&&touch.size===1&&pointer===0&&drag<5&&!locked){
   if(w.buildInput?.tap(e)){touch.delete(e.pointerId);return}
   if(pressedUnit){
    touch.delete(e.pointerId)
    w.selectUnit?.(pressedUnit)
    return
   }
   if((mode==='suit'||over())&&w.pointUse?.(e.clientX,e.clientY,e.pointerType)){
    touch.delete(e.pointerId);return
   }
   if(mode==='suit'&&e.pointerType==='mouse')mouse.look()
   if(over()&&transition<.2){
    const p=map.ground(e.clientX,e.clientY)
    if(Math.max(Math.abs(p.x),Math.abs(p.z))>edge()||!feet.send(p.x,p.z))notify('No clear route • Choose open ground')
    else audio.event('pin')
   }
  }
  if(touch.has(e.pointerId)&&touch.size===1&&pointer!==2&&drag<5&&mode==='orbit'&&!locked){
   let ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),c)
   if(w.pickDistrict?.(ray)){touch.delete(e.pointerId);return}
   let dist=Infinity,id=-1
   for(let [i,o] of [0,1,2,vehicle,5,3,4,w.crew.suit,6].entries()){
    let obj=o.isGroup?o:w.objects[o].root;if(!obj.visible)continue
    let box=new T.Box3().setFromObject(obj),p=ray.ray.intersectBox(box,new V())
    if(p&&p.distanceTo(c.position)<dist){dist=p.distanceTo(c.position);id=i}
   }
   if(id>=0){audio.event('select');focus(id)}
  }
  touch.delete(e.pointerId)
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{w.buildInput?.cancel(e);touch.delete(e.pointerId);endPress()}
 function clear(){
  throughDock=false;keys.clear();touch.clear();panDX=panDY=0;releasePad()
 }
 window.addEventListener('blur',()=>{clear();mouse.point()})
 window.addEventListener('keydown',e=>{
  if(e.target?.matches?.('input,textarea,select,[contenteditable]'))return
  if(mouse.key(e)){if(!mouse.preferred)walkingTo=null;return}
  if(locked||mode==='fly'||e.altKey||e.ctrlKey||e.metaKey)return
  let k=e.key.toLowerCase()
  if((mode==='orbit'&&['pageup','pagedown'].includes(k))||[' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault()
  if(!e.repeat){
   if(k==='c'&&mode==='drive')cruiser.change()
   if(k==='c'&&mode==='suit')changePerspective()
   if(k==='v')ascend()
   if(k===' '&&mode==='suit')jump()
   if(k==='0'||k==='home')home()
   if(!w.buildInput?.active&&'1234'.includes(k)&&k.length===1){
    if(w.campEarly||w.height.moon&&(k!=='4'||!owns(w.colony,'cruiser')))home()
    else if(mode==='orbit')focus(+k-1)
    else {const [x,,z]=targets[+k-1];k==='4'?enterMap(rover.x,rover.z,20):enterMap(x,z,20)}
   }
   if(k==='='||k==='+')zoom(-.27)
   if(k==='-')zoom(.27)
  }
  keys.add(k)
 })
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
 // Camera positions and look targets for a continuous inspection tour.
 const shots=[
 [[-17,2.02,7],[-12,2.15,0],[-9,1.43,6.8],[-14,1.8,0]],
 [[-8.1,2.18,1.5],[-4.1,1.1,0],[-3.9,1.6,3.3],[.54,2.55,0]],
 [[-5.7,1.82,7.4],[-4.8,1.41,10.6],[-3.8,1.56,8.03],[-4.9,1.55,10.6]],
 [[-1.2,1.44,17.15],[6.7,2.89,13],[5.8,2.58,21.6],[6.7,2.5,13]],
 [[6,1.18,5.5],[10,2.22,0],[12.4,2.4,8.48],[11.54,2.62,0]],
 [[-6,9,32],[0,4,1],[10,13,36],[0,4.4,1]]
 ]
 const safePose=new V()
 let roverInput=false
 function update(dt,tourTime=null,paused=false){
  const g=w.colony?.growth
  if(g?.parkedRover){
   restoreRover({...rover,...g.parkedRover})
   delete g.parkedRover
  }
  operator(w.colony,mode==='suit'||over()?eye:null,rover)
  if(c.userData)c.userData.suit=mode==='suit'
  let x=panX+Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),z=panY+Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))
  const stick=locked?null:w.stick
  if(stick){
   const frame=Math.min(dt,.08)
   x+=stick.x;z+=stick.y
   if(stick.dx||stick.dy){
    const u=stick.dx*frame,v=stick.dy*frame
    if(mode==='suit')mouseTurn(u*625,v*547)
    else if(mode==='drive')cruiser.drag(u*520,v*440)
    else if(over())map.pan(u*innerHeight*.35,v*innerHeight*.35)
    else if(mode==='orbit'){az-=u*1.9;el=clamp(el+v*1.48,-.1,1.49)}
   }
   if(stick.zoom)zoom(stick.zoom*frame*1.4,innerWidth/2,innerHeight/2)
  }
  const running=keys.has('shift')||touchRun||!!stick?.run,braking=keys.has(' ')||!!stick?.brake
  roverInput=mode==='drive'&&(Math.abs(x)>.035||Math.abs(z)>.035||braking)
  let mult=dt/Math.max(1,Math.hypot(x,z)),dx=(x*Math.cos(az)+z*Math.sin(az))*mult,dz=(z*Math.cos(az)-x*Math.sin(az))*mult
  moving=Math.hypot(x,z)>.04
  let fov=42
  if(mode!=='drive')cruiser.coast(paused?0:dt)
  if(mode==='drive'){
   fov=cruiser.run(paused?0:dt,clamp(-z,-1,1),clamp(x,-1,1),braking||locked&&!rover.autopilot)
   moving=Math.abs(rover.speed)>.05
  }else if(mode==='suit'){
   feet.step(paused?0:dt*(w.pace||1),paused?0:dx,paused?0:dz,running,az,look,lens.third)
   if(dx||dz||!feet.destination&&!free())walkingTo=null
   if(walkingTo&&free()){
    const dir=Math.atan2(eye.x-walkingTo.x,eye.z-walkingTo.z)-az
    az+=Math.atan2(Math.sin(dir),Math.cos(dir))*Math.min(1,dt*6)
    look*=Math.max(0,1-dt*6)
    if(!feet.destination)walkingTo=null
   }
   moving=feet.moving
   fov=lens.paint(dt,az,look,feet.onDeck,reduced.matches,hero)
  }else if(over()){
   const scale=innerHeight*mult*(running?1.82:.88)
   if(moving)map.pan(x*scale,z*scale)
   feet.step(paused?0:dt*(w.pace||1),0,0,false,heading,look,true)
   fov=map.paint(dt,reduced.matches)
  }else if(mode==='orbit'){
   // Both fingers report separately. Combine their movement before
   // panning so a centred pinch won't drift or detach a tracked vehicle.
   if(Math.hypot(panDX,panDY)>2){pan(panDX,panDY);panDX=panDY=0}
   const climb=Number(keys.has('pageup'))-Number(keys.has('pagedown'))
   if(climb)lift(climb*dt*clamp(r*.5,5,32))
   if(moving)tracker=null
   if(tracker){const p=tracker();if(p)at.set(p.x,w.height(p.x,p.z)+(p.aim??1.2),p.z)}
   if(moving){let rate=clamp(r*.36,8,46);at.x=clamp(at.x+dx*rate,-edge(),edge());at.z=clamp(at.z+dz*rate,-edge(),edge());at.y=w.height(at.x,at.z)+1.9;marker=-1}
   const ease=value=>Math.abs(value)<1e-5?0:value
   const decay=reduced.matches?0:Math.exp(-dt*17)
   yawLag=ease(yawLag*decay);pitchLag=ease(pitchLag*decay);rangeLag=ease(rangeLag*decay)
   const range=clamp(r+rangeLag,3.3,295),yaw=az+yawLag,pitch=clamp(el+pitchLag,-.1,1.49)
   let radius=range*Math.max(1,(.95+.485*smooth((range-13)/14))/c.aspect)
   if(c.aspect>=1.65)radius*=1-.053*smooth((range-17)/7)
   if(c.aspect<1)radius*=.8
   c.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(radius).add(at)
   c.position.y=Math.max(c.position.y,w.height(c.position.x,c.position.z)+.42)
   
   for(let [x,z,bw,bd,h] of [[rover.x,rover.z,3.97,3.8,vehicle.position.y+(cruiser===light?3:5.4)],[0,0,3.45,2.65,7],[-13,0,5,2.4,4.9],[12,0,4.5,3.4,6.6],[-11,-12,5.6,1.85,6.3],[2,-12,5.6,1.85,6.3]]){
    const d=Math.max(Math.abs(c.position.x-x)-bw,Math.abs(c.position.z-z)-bd)
    if(d<2&&(!w.height.moon||owns(w.colony,'cruiser')&&x===rover.x&&z===rover.z))c.position.y=Math.max(c.position.y,h)
   }
   if(w.annex&&Math.abs(c.position.x-w.annex.x)<6.3&&Math.abs(c.position.z-w.annex.z)<4.75)
    c.position.y=Math.max(c.position.y,w.annex.y+4)
   if(w.height.moon){
    const {x,z}=c.position,ground=w.height(x,z)
    for(const b of w.obstacles?.()||[]){
     if(!hits(b,x,z,.3,c.position.y-ground-.24,c.position.y-ground+.24))continue
     c.position.y=Math.max(c.position.y,ground+top(b,x,z)+.33)
    }
   }
   c.lookAt(at);if(c.aspect<1)fov=56
  }else if(w.height.moon){
   film=tourTime??(film+dt)
   const [eyeAt,watch]=surveyPass(w.height,rover,film)
   c.position.fromArray(eyeAt);c.lookAt(...watch)
   fov=c.aspect<1?64:44
  }else{
   film=tourTime??(film+dt);let seg=shots[Math.floor(film/6)%shots.length],u=film/6%1
   const delta=seg===shots[3]?new V(rover.x-6.7,vehicle.position.y-(cruiser===light?.83:0),rover.z-12.9):new V()
   c.position.fromArray(seg[0]).lerp(new V(...seg[2]),u).add(delta)
   c.position.y=Math.max(c.position.y,w.height(c.position.x,c.position.z)+.6)
   c.lookAt(new V(...seg[1]).lerp(new V(...seg[3]),u).add(delta))
   fov=c.aspect<1?64:44
  }
  if(transition>0){
   transition=Math.max(0,transition-dt/duration)
   const s=smooth(transition),travel=c.position.distanceTo(startPoint)
   // Clear the roof in one continuous arc. A fixed minimum height over
   // the vehicle made the old transition jump on crossing its footprint.
   safePose.copy(c.position)
   c.position.lerp(startPoint,s)
   c.position.y+=4*s*(1-s)*Math.min(32,travel*(previous==='drive'||mode==='drive'?.34:.14))
   c.position.y=Math.max(c.position.y,w.height(c.position.x,c.position.z)+.32)
   // A roof or an elevated link can also interrupt the return arc
   // from the overview. Finish at the already-cleared shoulder pose.
   const {x,y,z}=c.position
   if(mode==='suit'&&w.height.moon&&block(x,z,y-w.height(x,z)-.16,false,(w.obstacles?.()||[]).concat(furniture(w.colony)),true)){
    transition=0;c.position.copy(safePose)
   }else{c.quaternion.slerp(startQ,s);fov+=(startFov-fov)*s}
  }
  c.fov=fov;c.updateProjectionMatrix();c.updateMatrixWorld()
 }
 return {spawn,walkNear,cancelWalk(){feet.cancel();walkingTo=null},deferLook(){throughDock=true},get hiking(){return !!feet.destination},endSurvey,photo,exitPhoto,syncPointer:mouse.sync,get wantsLook(){return mouse.preferred},get freeLook(){return free()},restore,snapshot,get mouseLocked(){return mouse.looking()},
 get destination(){return feet.destination},get overviewSpan(){return map.span},setCenter:enterMap,ground:map.ground,
 finishJump(){lens.set(lens.distance);transition=0},
 boomRoom:lens.boomRoom,get framing(){return over()?map.centerPoint:getPosition()},get transitioning(){return transition>0},invite,changePerspective,ascend,lift,get inAnnex(){return insideCabin()},get thirdPerson(){return lens.third&&!insideCabin()&&!feet.onDeck},
 get droneHeight(){return c.position.y-w.height(c.position.x,c.position.z)},
 get heading(){if(over())return 0;return ((Math.round(-az*180/PI)%360)+360)%360},
 hideRover(hide){cruiser.setActive(!hide&&owns(w.colony,'cruiser'))},remoteRover(dt){cruiser.run(dt,0,0,false,true)},get roverInput(){return roverInput},
 tracking:fn=>tracker===fn,viewName:()=>cruiser.view,changeView:()=>cruiser.change(),lights:()=>cruiser.lights(),drive,leave,dismountAt,suitAt,survey,track,getPosition,get rover(){return rover},get roverName(){return cruiser===light?"CLV-1":"Lunar Cruiser"},swapRover,restoreRover,resetRover(keep=false){mouse.point();walkingTo=null;placed=false;spanAtLift=56;groundReturn=null;photoReturn='';feet.cancel();hero?.clear();restoreRover(keep?{vehicle:rover.vehicle}:null)},pickupView,carryView(){suitAt(1.55,10.75,-.085,-.1)},high(){ascend()},home,focus,suit,zoom,jump,update,tour(){if(mode==='suit'||over())photoReturn=mode;prepare('fly');film=0;transition=0},get mode(){return mode},get marker(){return marker},get moving(){return moving},get distant(){return mode==='orbit'&&r>19},set locked(b){locked=b;if(b)clear();mouse.sync()}}
}
