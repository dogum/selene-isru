import {clvDrive} from './clv.js'
import {inCabin,cabinBlock,deckHeight} from './annex.js'
import {walker} from './hero.js'
import * as T from 'three'
import {clamp,smooth} from './assets.js'
import {expeditionDrive} from './rover.js'
const V=T.Vector3,PI=Math.PI
// Reuse the static collision bounds for every sample along the EVA camera boom.
const fixtures=[[-13,0,4.8,2.27,6],[0,0,3.33,2.66,7],[12,0,4.31,3.26,7],[10.1,3.8,1.2,1,2],[-11,-12,1.6,1,6],[2,-12,3.4,2,5],[-4.8,10.6,.53,.53,2.1],[-5.9,0,3.2,.88,1.37],[5.5,0,2.8,.5,.91],[-12.5,3.7,1.2,.81,.85],[15,4.8,.6,.9,.85],[2.33,2.44,.73,.56,1.32],[-7,-4.7,.64,.84,1],[-3.8,-5.1,.64,.84,1],[14,-5.5,.64,.84,1]]
export function controls(w,$,audio){
 const c=w.camera,canvas=$('stage'),keys=new Set(),touch=new Map(),pad=$('pad')
 let at=new V(),eye=new V(),az=0,el=.21,r=36,look=0,hip=0,v=0,bob=0,panX=0,panY=0,moving=false
 let tracker=null
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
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
  cruiser.setActive(true)
 }
 function swapRover(type){
  // The motor pool stages each vehicle on the reserved apron. A CLV
  // wheelbase cannot be used to spawn a wider Cruiser beside a building.
  restoreRover({vehicle:type,km:rover.km,lamps:rover.lamps})
  drive()
 }
 const hero=walker(w)
 let vx=0,vz=0,third=true,boom=4.5,returnPoint=null,touchRun=false
 const focusPoint=new V(),boomAxis=new V()
 const targets=[[-12,2,0,11,.41],[0,2.86,0,12.65,-.37],[12,2.32,0,12.8,.42],[6.7,2.3,12.9,13,-.89],[-11,2.85,-12,14.5,-.83],[-5.85,1.1,0,6,-.2],[5.5,.75,0,6,.23],[-4.8,1.16,10.6,4.2,2.61],[2,2.9,-12,15,.94]]
 function cabin(extra=w.obstacles?.()){return extra?.find(t=>t[3]?.annex)?.[3]??w.annex}
 function insideCabin(){return mode==='suit'&&inCabin(cabin(),eye.x,eye.z)}
 function prepare(md){
  transition=reduced.matches?0:1
  yawLag=pitchLag=rangeLag=0
  if(insideCabin())transition=0
  w.operator=md==='suit'?eye:null
  startPoint.copy(c.position);startQ.copy(c.quaternion);startFov=c.fov
  if(mode==='drive'&&md!=='drive')cruiser.stop()
  hero?.show(false)
  vx=vz=bob=0;returnPoint=null;touchRun=false
  tracker=null;mode=md;marker=-1;moving=false;clear()
  document.body.dataset.cam=md
 }
 function drive(){
  prepare('drive');cruiser.begin()
 }
 function getPosition(){
  if(mode==='drive')return [rover.x,rover.z]
  return mode==='suit'?[eye.x,eye.z]:[at.x,at.z]
 }
 function track(get,angle=1.2,range=10.2,elevation=.32){
  prepare('orbit');tracker=get;el=elevation;az=angle;r=range
 }
 function survey(x=0,z=0,range=52){
  prepare('orbit');at.set(x,w.height(x,z),z);r=range;el=1.25;az=0
 }
 function suitAt(x,z,yaw=0,pitch=-.045,helmet=false){
  prepare('suit');hero?.reset(yaw);boom=4.5
  eye.set(clamp(x,-215,215),0,clamp(z,-215,215));az=yaw;look=pitch;v=hip=0
  if(helmet||insideCabin()){third=false;transition=0}
  if(block(eye.x,eye.z,0)){
   for(let d=.5;d<12;d+=.5)for(let i=0;i<24;i++){
    const X=x+d*Math.sin(i*PI/12),Z=z+d*Math.cos(i*PI/12)
    if(Math.max(Math.abs(X),Math.abs(Z))<=215&&!block(X,Z,0)){eye.set(X,0,Z);return}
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
   if(Math.max(Math.abs(x),Math.abs(z))<=215&&!block(x,z,0))return suitAt(x,z,a-PI/2)
  }
  suitAt(rover.x,rover.z,a-PI/2)
 }
 function home(snap=false){
  prepare('orbit')
  if(snap)transition=0
  at.set(0,4.62,1.6);r=38.6;az=.119;el=.162
  if(innerWidth/innerHeight<1){el=.43;az=.44;at.y=2.7;r=43}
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
 function suit(fromZoom=false){
  if(mode==='drive')return leave()
  if(!fromZoom&&returnPoint)return suitAt(...returnPoint)
  let which=marker
  if(which===3)return leave()
  if(!fromZoom&&which<0&&Math.hypot(at.x,at.z)>21)return suitAt(at.x+3*Math.sin(az),at.z+3*Math.cos(az),az)
  const presets=[[-9,6.05,.52,.093],[-3.8,6.1,-.53,.17],[9.4,7.7,-.34,.12],[.6,17,-.87,.05],[-6,-5,.53,.18],[-5,3,.24,-.2],[6,3,.3,-.25],[-3.5,7.4,2.76,-.1],[6,-5,.56,.21]]
  let [x,z,a,l]=presets[which]||[-6.5,8.2,.67,.068]
  if(fromZoom&&which<0){
   x=at.x+Math.sin(az)*6;z=at.z+Math.cos(az)*6;a=az;l=.12
   if(block(x,z,0,true))return suitAt(x,z,a)
  }
  if(fromZoom&&which>=0){
   let radius=which>=5&&which<=7?3:7
   x=at.x+Math.sin(az)*radius;z=at.z+Math.cos(az)*radius;a=az
   if(block(x,z,0,true))[x,z,a]=presets[which]
  }
  suitAt(x,z,a);look=l
 }
 // Launch the drone directly over the operator and preserve the EVA
 // location while scouting. Home and explicit camera presets reframe it.
 function ascend(){
  if(mode!=='suit')return
  const inside=insideCabin(),p=[eye.x,eye.z,az,look]
  prepare('orbit')
  returnPoint=p;at.set(eye.x,w.height(eye.x,eye.z)+1.25,eye.z)
  if(inside){r=15;el=.49;return}
  r=10;el=.41
  hero?.pose(0,eye.x,eye.z,0,0,az,look,0,0,false,true)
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
  third=!third
  transition=0;boom=4.5
  audio.event('select')
 }
 function zoom(amount){
  if(mode==='fly'||!Number.isFinite(amount)||!amount)return
  if(mode==='drive')return cruiser.zoom(amount)
  if(mode==='suit'){
   if(amount<0&&third)changePerspective()
   else if(amount>0){if(third||insideCabin())ascend();else changePerspective()}
   return
  }
  if(marker<0&&amount<0&&r>22)at.y=Math.max(w.height(at.x,at.z)+1.9,at.y+amount*4.2)
  if(r*Math.exp(amount)<(marker===7||marker===6||marker===5?3.3:7))return suit(true)
  const next=clamp(r*Math.exp(amount),3.3,295)
  rangeLag+=r-next;r=next
 }
 function block(x,z,h,all=false,extra=w.obstacles?.()){
  if(cruiser.inside(x,z))return true
  if(extra?.some(([a,b,d,p])=>p?.annex?cabinBlock(p,x,z):Math.hypot(x-a,z-b)<d+.23))return true
  return fixtures.some(([cx,cz,l,d,y],i)=>Math.abs(cx-x)<l&&Math.abs(cz-z)<d&&h<y&&(all||i!==7&&i!==8||w.objects[i-4].root.visible))
 }
 function pickupView(){
  suitAt(-1.38,9.3,-2.29,-.18)
 }
 function jump(){if(mode==='suit'&&hip===0&&!locked&&!insideCabin()){v=1.85;audio.event('jump')}}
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
  if(!locked)zoom(clamp(e.deltaY*unit*.00155,-.42,.42))
 }
 function pan(dx,dy){
  if(!dx&&!dy)return
  tracker=null
  at.x=clamp(at.x+(-dx*Math.cos(az)-dy*Math.sin(az))*r*.0018,-215,215)
  at.z=clamp(at.z+(dx*Math.sin(az)-dy*Math.cos(az))*r*.0018,-215,215)
  at.y=w.height(at.x,at.z)+1.9;marker=-1
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(locked||touch.size>=2)return
  canvas.setPointerCapture(e.pointerId);touch.set(e.pointerId,[e.clientX,e.clientY]);drag=0;pointer=e.button
  if(touch.size===2){drag=100;let [a,b]=touch.values();pinch=Math.hypot(a[0]-b[0],a[1]-b[1])}
 }
 canvas.onpointermove=e=>{
  if(!touch.has(e.pointerId)||locked)return
  let [x,y]=touch.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y
  touch.set(e.pointerId,[e.clientX,e.clientY]);drag+=Math.abs(dx)+Math.abs(dy)
  if(touch.size>1){
   const [a,b]=touch.values(),d=Math.hypot(a[0]-b[0],a[1]-b[1])
   if(mode==='orbit'){panDX+=dx*.5;panDY+=dy*.5}
   if(d>8&&pinch>8)zoom(Math.log(pinch/d))
   pinch=d;drag=100;return
  }
  if(mode==='orbit'){
   if(pointer===2||e.shiftKey)pan(dx,dy)
   else{
    const next=clamp(el+dy*.004,-.1,1.49)
    yawLag+=dx*.005;az-=dx*.005;pitchLag+=el-next;el=next
   }
  }else if(mode==='drive'){cruiser.drag(dx,dy)}else if(mode==='suit'){az-=dx*.004;look=clamp(look-dy*.0037,-1.32,1.32)}
 }
 canvas.onpointerup=e=>{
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
 canvas.onpointercancel=canvas.onlostpointercapture=e=>touch.delete(e.pointerId)
 function clear(){
  keys.clear();touch.clear();panDX=panDY=0;releasePad()
 }
 window.addEventListener('blur',clear)
 window.addEventListener('keydown',e=>{
  if(locked||mode==="fly"||e.altKey||e.ctrlKey||e.metaKey)return
  let k=e.key.toLowerCase()
  if((mode==='orbit'&&['pageup','pagedown'].includes(k))||[' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault()
  if(!e.repeat){
   if(k==='c'&&mode==='drive')cruiser.change()
   if(k==='c'&&mode==='suit')changePerspective()
   if(k==='v')mode==='drive'?leave():mode==='suit'?ascend():suit()
   if(k===' '&&mode==='suit')jump()
   if(k==='0'||k==='home')home()
   if('1234'.includes(k)&&k.length===1)focus(+k-1)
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
 let roverInput=false
 function update(dt,tourTime=null){
  let x=panX+Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),z=panY+Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))
  roverInput=mode==='drive'&&(Math.abs(x)>.035||Math.abs(z)>.035||keys.has(' '))
  let mult=dt/Math.max(1,Math.hypot(x,z)),dx=(x*Math.cos(az)+z*Math.sin(az))*mult,dz=(z*Math.cos(az)-x*Math.sin(az))*mult
  moving=Math.hypot(x,z)>.04
  let fov=42
  if(mode!=='drive')cruiser.coast(dt)
  if(mode==='drive'){
   fov=cruiser.run(locked?0:dt,clamp(-z,-1,1),clamp(x,-1,1),keys.has(' '))
   moving=Math.abs(rover.speed)>.05
  }else if(mode==='suit'){
   // Translate on the surface, then use a 1.62 m/s² ballistic arc.
   // Once aloft, the launch velocity carries through the whole jump.
   const extra=w.obstacles?.()||[],site=cabin(extra)
   const speed=inCabin(site,eye.x,eye.z)?1.52:(keys.has('shift')||touchRun)?4.7:2.78
   const startX=eye.x,startZ=eye.z
   if(hip===0&&dt>0){
    vx=dx*speed/dt;vz=dz*speed/dt
   }
   let landed=false
   const airborne=hip>0||v>0
   if(airborne){
    hip+=v*dt-.81*dt*dt;v-=1.62*dt
   }
   for(let i=0;i<4;i++){
    const X=clamp(eye.x+vx*dt/4,-215,215),Z=clamp(eye.z+vz*dt/4,-215,215)
    if(!block(X,eye.z,hip,false,extra))eye.x=X;else vx=0
    if(!block(eye.x,Z,hip,false,extra))eye.z=Z;else vz=0
   }
   const mx=eye.x-startX,mz=eye.z-startZ,travel=Math.hypot(mx,mz)
   const ground=w.height(eye.x,eye.z),floor=deckHeight(site,eye.x,eye.z,ground)
   const inside=inCabin(site,eye.x,eye.z)
   if(airborne){
    hip+=deckHeight(site,startX,startZ,w.height(startX,startZ))-floor
    if(hip<=0||inside){v=hip=0;landed=true;audio.event('land')}
   }
   moving=travel>.0001&&!hip
   if(moving)bob+=travel*4.3
   eye.y=1.67+floor+hip+(moving?Math.sin(bob)*.025:0)
   const onDeck=inside||floor!==ground
   let external=third&&!onDeck
   if(external){
    // Sample along a retractable boom. Retract immediately, ease out
    // slowly and use helmet view when backed against a machine.
    const pitch=clamp(.29-look,-.62,1.28),radius=c.aspect<1?5:4.55
    focusPoint.set(eye.x,floor+1.34+hip*.55,eye.z)
    boomAxis.set(Math.sin(az)*Math.cos(pitch),Math.sin(pitch),Math.cos(az)*Math.cos(pitch))
    let clearance=radius
    for(let d=.2;d<radius+.2;d+=.2){
     const X=eye.x+d*boomAxis.x,Z=eye.z+d*boomAxis.z,h=focusPoint.y+d*boomAxis.y-w.height(X,Z)
     if(h<.36||block(X,Z,h-.17,false,extra)){clearance=Math.max(0,d-.29);break}
    }
    boom=Math.min(clearance,boom+(radius-boom)*(1-Math.exp(-dt*5.7)))
    external=boom>=1.36
    if(external){
     focusPoint.y+=.33*clamp((3.1-boom)*.6)
     c.position.copy(focusPoint).addScaledVector(boomAxis,boom)
     c.lookAt(focusPoint);fov=(c.aspect<1?64:56)+Math.max(0,3-boom)*6
    }
   }
   if(!external){c.position.copy(eye);c.rotation.set(look,az,0,'YXZ');fov=68}
   if(onDeck)hero?.show(false)
   else hero?.pose(dt,eye.x,eye.z,mx,mz,az,look,hip,v,landed,external)
  }else if(mode==='orbit'){
   // Both fingers report separately. Combine their movement before
   // panning so a centred pinch won't drift or detach a tracked vehicle.
   if(Math.hypot(panDX,panDY)>2){pan(panDX,panDY);panDX=panDY=0}
   const climb=Number(keys.has('pageup'))-Number(keys.has('pagedown'))
   if(climb)lift(climb*dt*clamp(r*.5,5,32))
   if(moving)tracker=null
   if(tracker){const p=tracker();if(p)at.set(p.x,w.height(p.x,p.z)+(p.aim??1.2),p.z)}
   if(moving){let rate=clamp(r*.36,8,46);at.x=clamp(at.x+dx*rate,-215,215);at.z=clamp(at.z+dz*rate,-215,215);at.y=w.height(at.x,at.z)+1.9;marker=-1}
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
    if(d<2)c.position.y=Math.max(c.position.y,h)
   }
   if(w.annex&&Math.abs(c.position.x-w.annex.x)<6.3&&Math.abs(c.position.z-w.annex.z)<4.75)
    c.position.y=Math.max(c.position.y,w.annex.y+4)
   c.lookAt(at);if(c.aspect<1)fov=56
  }else{
   film=tourTime??(film+dt);let seg=shots[Math.floor(film/6)%shots.length],u=film/6%1
   const delta=seg===shots[3]?new V(rover.x-6.7,vehicle.position.y-(cruiser===light?.83:0),rover.z-12.9):new V()
   c.position.fromArray(seg[0]).lerp(new V(...seg[2]),u).add(delta)
   c.position.y=Math.max(c.position.y,w.height(c.position.x,c.position.z)+.6)
   c.lookAt(new V(...seg[1]).lerp(new V(...seg[3]),u).add(delta))
   fov=c.aspect<1?64:44
  }
  if(transition>0){
   transition=Math.max(0,transition-dt*1.11)
   let s=smooth(transition);c.position.lerp(startPoint,s);if(cruiser.inside(c.position.x,c.position.z))c.position.y=Math.max(c.position.y,vehicle.position.y+(cruiser===light?3:5.3))
   c.position.y=Math.max(c.position.y,w.height(c.position.x,c.position.z)+.42)
   c.quaternion.slerp(startQ,s);fov+=(startFov-fov)*s
  }
  c.fov=fov;c.updateProjectionMatrix();c.updateMatrixWorld()
 }
 home(true)
 return {invite,changePerspective,ascend,lift,get inAnnex(){return insideCabin()},get thirdPerson(){return third&&!insideCabin()},
 get droneHeight(){return c.position.y-w.height(c.position.x,c.position.z)},
 get heading(){return ((Math.round(-az*180/PI)%360)+360)%360},
 remoteRover(dt){cruiser.run(dt,0,0,false,true)},get roverInput(){return roverInput},
 tracking:fn=>tracker===fn,viewName:()=>cruiser.view,changeView:()=>cruiser.change(),lights:()=>cruiser.lights(),drive,leave,dismountAt,suitAt,survey,track,getPosition,get rover(){return rover},get roverName(){return cruiser===light?"CLV-1":"Lunar Cruiser"},swapRover,restoreRover,resetRover(keep=false){hero?.clear();restoreRover(keep?{vehicle:rover.vehicle}:null)},pickupView,carryView(){suitAt(1.55,10.75,-.085,-.1)},high(){home();el=1.08;at.set(0,0,-.9);r=43;az=0},home,focus,suit,zoom,jump,update,tour(){prepare('fly');film=0;transition=0},get mode(){return mode},get marker(){return marker},get moving(){return moving},get distant(){return mode==='orbit'&&r>19},set locked(b){locked=b;if(b)clear()}}
}
