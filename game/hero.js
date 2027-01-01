// EVA. The expedition suit faces local -X. Its authored pivots let the
// player use the full crew mesh without duplicating any geometry buffers.
import * as T from 'three'
import {clamp} from './assets.js'
const {sin,cos,abs,hypot,PI,atan2,exp}=Math
const angle=a=>atan2(sin(a),cos(a))

// A bounded trail of ridged boot soles, oriented on the actual regolith.
// Independent of shadow-map resolution and the vehicle's wheel tracks.
function soles(scene,height){
 const count=160,tmp=new T.Object3D(),bytes=new Uint8Array(32*64*4)
 for(let i=0;i<2048;i++){
  const u=(i%32-15.5)/15.5,v=((i>>5)-31.5)/31.5
  const edge=clamp((1-u**4-v**4)*3)
  bytes[i*4+3]=Math.round(edge*(cos(32*v+abs(u)*1.2)>0?99:34))
 }
 const map=new T.DataTexture(bytes,32,64)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true
 const prints=new T.InstancedMesh(new T.PlaneGeometry(.204,.298),new T.MeshBasicMaterial({
  map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2
 }),count)
 prints.name='EVA • boot impressions'
 prints.count=0;prints.frustumCulled=false;scene.add(prints)
 // A tiny contact patch keeps the operator grounded on steep slopes
 // beyond the directional light's local shadow frustum.
 const alpha=new Uint8Array(32*32*4)
 for(let i=0;i<1024;i++){
  const u=(i%32-15.5)/15.5,v=((i>>5)-15.5)/15.5
  alpha[4*i+3]=Math.round(154*clamp(1-u*u-v*v)**2)
 }
 const shade=new T.DataTexture(alpha,32,32)
 shade.magFilter=T.LinearFilter;shade.needsUpdate=true
 const contact=new T.Mesh(new T.PlaneGeometry(.93,.76),new T.MeshBasicMaterial({
  map:shade,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 }))
 scene.add(contact);contact.visible=false
 const up=new T.Vector3(0,0,1),normal=new T.Vector3()
 let index=0
 return {
  stamp(x,z,yaw){
   const dx=height(x-.12,z)-height(x+.12,z),dz=height(x,z-.12)-height(x,z+.12)
   normal.set(dx,.24,dz).normalize()
   tmp.position.set(x,height(x,z)+.012,z)
   tmp.quaternion.setFromUnitVectors(up,normal)
   tmp.rotateZ(yaw+PI/2);tmp.updateMatrix()
   prints.setMatrixAt(index++%count,tmp.matrix)
   prints.count=Math.min(count,index);prints.instanceMatrix.needsUpdate=true
  },
  shade(x,z,hip){
   contact.visible=hip<.65
   if(!contact.visible)return
   const dx=height(x-.27,z)-height(x+.27,z),dz=height(x,z-.27)-height(x,z+.27)
   normal.set(dx,.54,dz).normalize()
   contact.position.set(x,height(x,z)+.011,z)
   contact.quaternion.setFromUnitVectors(up,normal)
   contact.material.opacity=(1-hip/.65)**2
  },
  hide(){contact.visible=false},
  clear(){index=prints.count=0}
 }
}

export function walker(w){
 const {scene,height}=w,body=w.crew.suit?.clone()
 // Camera and drive test rigs can omit the scene.
 if(!scene||!body)return null
 body.name='EVA • surface operator'
 // The suit can fill half the frame. Collapsing its coloured seams at the
 // machinery LOD welds black seals to the outer cloth in the light preset.
 body.traverse(m=>{if(m.isMesh)m.userData.heroDetail=true})
 const [,head,left,armL,right,armR]=body.children.filter(x=>x.isGroup)
 const limbs=[[1,left,armL],[-1,right,armR]].map(([side,leg,arm])=>{
  const shin=leg.children[0],foot=shin.children[0],fore=arm.children[0]
  return {side,leg,shin,foot,arm,fore}
 })
 // Sealed sample tube clipped to the right of the pack.
 const sample=new T.Group()
 for(const [y,r,h,color] of [[0,.083,.26,0x84d8ff],[-.132,.09,.044,0x222b38],[.132,.09,.044,0xed9c25],[0,.088,.045,0xe6e4de]]){
  const ring=new T.Mesh(new T.CylinderGeometry(r,r,h,14),new T.MeshStandardMaterial({color,roughness:.32,metalness:.28}))
  ring.position.y=y;ring.castShadow=true;sample.add(ring)
 }
 const load=new T.Group()
 const shell=new T.MeshStandardMaterial({color:0xc3c4b9,roughness:.73,metalness:.31})
 const harness=new T.MeshStandardMaterial({color:0xda862d,roughness:.58,metalness:.35})
 for(const j of [0,-1,1]){
  const part=new T.Mesh(new T.BoxGeometry(j?.315:.30,j?.055:.50,j?.50:.48),j?harness:shell)
  part.position.y=.17*j;part.castShadow=true;load.add(part)
 }
 load.position.set(.31,1.15,0);load.visible=false;body.add(load)
 sample.position.set(.24,1.17,.248);sample.visible=false;body.add(sample)
 const prints=soles(scene,height)
 let yaw=0,phase=0,blend=0,clock=0,shadow=0,flex=0,air=0,bound=0,bank=0
 scene.add(body);body.visible=false
 // Beyond the street the 87k-triangle stitched suit occupies a handful
 // of pixels. Keep the operator's position, colour blocking and shadow.
 const marker=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),9)
 marker.name='EVA • survey silhouette';marker.visible=false;marker.castShadow=true
 let index=0
 function block(col,x,y,z,a,b,c){
  marker.setMatrixAt(index,new T.Matrix4().makeScale(a,b,c).setPosition(x,y,z))
  marker.setColorAt(index++,new T.Color(col))
 }
 block(0xeee9df,0,1.2,0,.38,.63,.48)
 block(0xd9dadb,.25,1.24,0,.24,.65,.44)
 block(0xe25d37,.25,1.45,0,.28,.063,.45)
 block(0xeee9df,0,1.7,0,.37,.36,.38)
 block(0x8a520d,-.17,1.71,0,.1,.21,.32)
 for(const sign of [-1,1]){
  block(0xd8d9d7,0,.46,.142*sign,.25,.91,.212)
  block(0xeee9df,0,1.15,.32*sign,.212,.64,.195)
 }
 scene.add(marker)
 w.surveySuit=eye=>{
  marker.visible=body.visible&&eye.distanceToSquared(body.position)>78**2
  if(!marker.visible)return
  marker.position.copy(body.position);marker.quaternion.copy(body.quaternion)
  body.visible=false
  return body
 }
 function show(on){
  if(!on)prints.hide()
  if(body.visible!==on){body.visible=on;w.renderer.shadowMap.needsUpdate=true}
 }
 function reset(az){
  yaw=az-PI/2;phase=blend=flex=shadow=air=bound=bank=0
 }
 function pose(dt,x,z,dx,dz,az,pitch,hip,velocity,landed,visible,perch=0){
  show(visible)
  const ground=height(x,z),dist=hypot(dx,dz),speed=dt?dist/dt:0
  sample.visible=!!w.sample;load.visible=!!w.caseKind
  const airborne=hip>0||velocity>0
  const target=dist>.0001?atan2(dz,-dx):yaw
  const turn=angle(target-yaw)
  yaw+=turn*(1-exp(-dt*13))
  bank+=(clamp(turn,-.65,.65)*clamp(speed/4)-bank)*(1-exp(-dt*8))
  clock+=dt
  blend+=(clamp(speed/1.9)-blend)*(1-exp(-dt*13))
  air+=(+airborne-air)*(1-exp(-dt*10))
  flex=landed?.115:flex*exp(-dt*9)
  // Stretch the stride and let both boots float between contacts at a
  // run. This is a visual bound only. Only a deliberate jump clears a
  // collision, so a sprint cannot vault pipes or defeat a pressure wall.
  bound+=(clamp((speed-2.78)/1.92)-bound)*(1-exp(-dt*10))
  const last=phase
  if(!airborne)phase+=dist*(2.65-.95*bound)
  const walk=blend*(1-air),swing=sin(phase),stride=.365+bound*.22
  const float=swing*swing
  const lean=(.075+bound*(.094-.042*float))*walk+flex*.88
  const rise=(.139-.066*float+bound*(.171*float-.067))*walk+.151*(1-walk)-flex
  const u=cos(yaw),v=sin(yaw)
  body.position.set(x,ground+hip+perch+rise,z)
  body.rotation.set((.026*swing+.16*bank)*walk,yaw,lean,'YXZ')
  head.rotation.set(0,clamp(angle(az-PI/2-yaw),-.64,.64)*.54,clamp(-pitch*.45-lean,-.53,.56))
  for(const {side,leg,shin,foot,arm,fore} of limbs){
   // Two-link inverse kinematics. Heel strikes and toe-off are measured
   // from distance travelled so acceleration never cycles a stationary foot.
   const sweep=swing*side*walk
   const lift=(Math.max(0,-side*cos(phase))**2*(.235+.095*bound)+.09*bound*float)*walk
   const forward=stride*sweep+air*(.11-.24*side)
   const X=x+u*forward+v*leg.position.z,Z=z-v*forward+u*leg.position.z
   const down=clamp(.88+rise-.157-(height(X,Z)-ground)*(1-air)-lift-air*(.16+.075*side),.37,.899)
   const a=.46,b=.44,knee=Math.acos(clamp((forward**2+down**2-a*a-b*b)/(2*a*b),-1,1))
   const thigh=atan2(forward,down)-atan2(b*sin(knee),a+b*cos(knee))
   leg.rotation.set(-side*.038,0,thigh-lean)
   shin.rotation.z=knee
   foot.rotation.z=-thigh-knee+lift*.74+air*.22
   arm.rotation.set(-side*(.176+.225*air),0,.12-(.48+.14*bound)*sweep+air*(.12+side*.32))
   fore.rotation.z=-.48-.36*walk-.41*air+.09*side+.03*cos(clock*1.74)
   const strike=(side===1?0:PI)-Math.acos(.78*bound)
   if(landed||Math.floor((phase-strike)/(2*PI))>Math.floor((last-strike)/(2*PI))){
    prints.stamp(X-u*.04,Z+v*.04,yaw)
   }
  }
  if(visible)prints.shade(x,z,hip+perch+.12*bound*float*walk)
  if(airborne||blend>.02||flex>.01)shadow=Math.min(shadow,w.soft?.3:.071)
  if(visible&&(shadow-=dt)<=0){
   w.renderer.shadowMap.needsUpdate=true
   shadow=w.soft?.3:airborne||blend>.03||flex>.01?.071:.52
  }
 }
 return {pose,show,reset,clear:prints.clear}
}
