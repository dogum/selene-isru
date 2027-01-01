import * as T from 'three'
import {weld} from './frontier.js'
// Driver station with a rigid three-point windshield, moving yoke and MFD.
// Coordinates in metres relative to the driver's eyes, forward is -Z.
export function cockpit(scene,car,height){
 const cab=new T.Group(),wheel=new T.Group()
 scene.add(cab);cab.add(wheel);cab.visible=false
 const {box:B,strut:S,finish}=weld(cab)
 const ink=0x151a22,black=0x090d13,al=0x686e76,pale=0xb9b9ae,amber=0xec8825,mint=0x6fe9cd
 const Q=Math.PI/2
 B(ink,[0,-.711,-.88],[3.7,.44,.86])
 B(black,[0,-.502,-.914],[3.69,.077,.89])
 B(al,[0,-.545,-.462],[3.7,.017,.016])
 B(ink,[0,.75,-.94],[3.8,.24,1.1])
 for(let s of [-1,1]){
  const a=[s*1.04,-.65,-1.05],b=[s*.87,.82,-.78]
  S(ink,a,b,.091);S(al,[s*.981,-.64,-.99],[s*.82,.82,-.72],.033)
  S(amber,[s*1.011,-.54,-.966],[s*.85,.78,-.694],.015)
  B(black,[s*.86,.61,-.82],[.92,.18,.38])
  B(pale,[s*.65,.515,-.82],[.37,.024,.114],null,true)
  for(let j=0;j<12;j++)B(al,[s*(.91+.038*j),-.458,-.88],[.018,.019,.265])
  S(black,[s*.79,-.49,-.88],[s*.79,-.278,-.88],.025)
  S(al,[s*.79,-.278,-.88],[s*.62,-.278,-.88],.023)
  S(black,[s*.62,-.278,-.88],[s*.62,-.49,-.88],.025)
  for(let j=0;j<9;j++)S(j%3?ink:amber,[s*(.64+j*.016),-.278,-.88],[s*(.655+j*.016),-.278,-.88],.031)
  for(let j=0;j<10;j++){
   let x=s*(.36+j*.038)
   B(ink,[x,-.396,-.759],[.036,.142,.084])
   B(j===2?amber:al,[x,-.384,-.705],[.021,.05,.024])
   B(j%3?mint:amber,[x,-.348,-.71],[.018,.006,.011],null,true)
  }
 }
 B(ink,[0,-.41,-.76],[.666,.322,.118],[.24,0,0])
 B(black,[0,-.25,-.773],[.71,.026,.19])
 for(let x of [-.306,.306])for(let j=0;j<5;j++)
  S(j===1?amber:al,[x,-.308-j*.043,-.66],[x,-.308-j*.043,-.641],.012)
 finish()
 const arm=weld(wheel)
 wheel.position.set(0,-.46,-.468)
 for(let s of [-1,1]){
  arm.strut(ink,[0,0,0],[s*.189,.041,0],.023)
  arm.strut(black,[s*.19,-.047,0],[s*.19,.116,0],.029)
  arm.strut(amber,[s*.19,.091,0],[s*.19,.097,0],.03)
  arm.box(al,[s*.134,.036,.018],[.056,.037,.02])
  arm.box(black,[s*.134,.036,.031],[.04,.023,.01])
 }
 arm.box(ink,[0,0,0],[.15,.079,.065]);arm.finish()
 const c=document.createElement('canvas');c.width=768;c.height=288
 const ctx=c.getContext('2d'),map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter
 const panel=new T.Mesh(new T.PlaneGeometry(.555,.209),new T.MeshBasicMaterial({map,toneMapped:false}))
 panel.position.set(0,-.39,-.689);panel.rotation.x=.24;cab.add(panel)
 const beams=[]
 for(const side of [-1,1]){
  const l=new T.SpotLight(0xe4efff,0,48,.43,.7,1.7)
  l.name='CruiserFlood'+side
  scene.add(l,l.target);beams.push([l,side])
 }
 const seat=new T.Vector3(2.27,3.13,-.49),turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-Q)
 let key=''
 function update(s,active){
  cab.visible=active;car.visible=!active
  for(const [l,side] of beams){
   // Forward throw for open country. Keep the same two light sources
   // and falloff, and aim each beam down the next stretch of track.
   const field=!!height?.moon
   l.intensity=s.lamps?field?1450:940:0
   l.distance=field?73:48
   if(!s.lamps)continue
   l.position.set(3.52,2.31,side*1.41).applyQuaternion(car.quaternion).add(car.position)
   const aim=l.target.position
   aim.set(field?25:19,-1.12,side*2.56).applyQuaternion(car.quaternion).add(car.position)
   if(field)aim.y=height(aim.x,aim.z)-.72
  }
  if(!active)return
  cab.position.copy(seat).applyQuaternion(car.quaternion).add(car.position)
  cab.quaternion.copy(car.quaternion).multiply(turn)
  wheel.rotation.z=-s.steer*.31
  const speed=Math.round(Math.abs(s.speed)*3.6),bearing=Math.round((90-s.yaw*180/Math.PI+360)%360)%360
  const next=[speed,bearing,!!s.autopilot,s.lamps,s.speed<0,Math.round(s.km*1000)].join()
  if(next===key)return
  key=next
  ctx.fillStyle='#08121b';ctx.fillRect(0,0,768,288)
  ctx.fillStyle='#85b8c5';ctx.font='bold 24px monospace'
  ctx.fillText('LC   /   01',28,39);ctx.fillText('AZIMUTH',347,39);ctx.fillText('TRIP  M',580,39)
  ctx.font='bold 83px monospace';ctx.fillStyle='#eef6f1'
  ctx.fillText(String(speed).padStart(2,'0'),28,127)
  ctx.font='bold 30px monospace';ctx.fillText('KM/H',142,122)
  ctx.font='bold 55px monospace';ctx.fillText(String(bearing).padStart(3,'0')+'°',343,121)
  ctx.fillText(String(Math.round(s.km*1000)),575,121,169)
  for(let i=0;i<36;i++){
   ctx.fillStyle=i<speed?(i>25?'#ffaf45':'#71e2d2'):'#23323b';ctx.fillRect(28+i*20,155,15,21)
  }
  ctx.fillStyle='#ffb353';ctx.font='bold 28px monospace'
  ctx.fillText(s.autopilot?'AUTO NAV':s.speed<0?'REVERSE':'MANUAL',28,237)
  ctx.fillStyle='#7ee7d1';ctx.fillText('6 × 6',345,237);ctx.fillText(s.lamps?'LAMP ON':'LAMP OFF',575,237)
  map.needsUpdate=true
 }
 return {update,cab}
}
