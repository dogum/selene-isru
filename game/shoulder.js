import {furniture} from './bay-furniture.js'
import {clamp,smooth} from './assets.js'

// The visitor's arrival planner needs the same boom geometry as the live camera.
export const shoulderSide=(radius,aspect)=>Math.min(.285*aspect,.32,1.32/Math.max(.1,radius))
export const shoulderTilt=radius=>.19*smooth(radius/4)+.21*smooth((radius-4)/9)

// The requested extension and actual collision-limited boom are separate.
// This restores the framing after backing away from a wall or leaving a door.
export function shoulder(w,eye,block){
 const c=w.camera
 const normal=3.7,max=13
 let wanted=normal,radius=normal,boom=normal,recall=normal
 function set(d){
  wanted=radius=boom=clamp(d,0,max)
  if(wanted)recall=wanted
 }
 function toggle(){
  if(wanted>.12){recall=Math.max(2,wanted);wanted=0}
  else wanted=recall
 }
 function zoom(amount){
  // A virtual extra metre and a half gives the wheel finite travel at zero.
  wanted=clamp((wanted+1.5)*Math.exp(amount*1.65)-1.5,0,max)
 }
 // Query the same collision-limited arm before committing a map jump.
 function boomRoom(origin,bx,by,bz,distance,extra){
  // Thousands of short belt segments can share one yard. Cull the
  // entire swept arm once, before the fine terrain and clearance probes.
  if(extra?.length>64){
   const X=origin.x+bx*distance,Z=origin.z+bz*distance
   const left=Math.min(origin.x,X)-.45,right=Math.max(origin.x,X)+.45
   const front=Math.min(origin.z,Z)-.45,back=Math.max(origin.z,Z)+.45
   extra=extra.filter(b=>b[3]?.annex||b[0]+b[2]>=left&&b[0]-b[2]<=right&&b[1]+b[2]>=front&&b[1]-b[2]<=back)
  }
  // An unnormalised shoulder includes a lateral offset. Leave room
  // for the corners of the near plane, including the last partial step.
  const step=.12/Math.max(1,Math.hypot(bx,by,bz))
  for(let d=step;d<distance+step;d+=step){
   const x=origin.x+bx*d,z=origin.z+bz*d,h=origin.y+by*d-w.height(x,z)
   if(h<.3||block(x,z,h-.16,false,extra,true))return Math.max(0,d-.24)
  }
  return distance
 }
 function paint(dt,az,look,deck,fast,hero){
  radius+=(wanted-radius)*(fast?1:-Math.expm1(-dt*17))
  if(Math.abs(wanted-radius)<.006)radius=wanted
  const extra=(w.obstacles?.()||[]).concat(furniture(w.colony))
  const pitch=clamp(look-shoulderTilt(radius),-1.48,1.39)
  const sx=Math.sin(az),cz=Math.cos(az),cos=Math.cos(pitch)
  const side=shoulderSide(radius,c.aspect)
  const bx=sx*cos+cz*side,bz=cz*cos-sx*side,by=-Math.sin(pitch)
  const room=deck?0:boomRoom(eye,bx,by,bz,radius,extra)
  // Keep a clear centre line for working on a part. Stow the model when
  // the camera would intersect the PLSS, without snapping the eye forward.
  boom=Math.min(room,fast?radius:boom+(radius-boom)*(-Math.expm1(-dt*10)))
  if(boom<.05&&room<.05)boom=0
  hero?.show(boom>=1.24&&!deck)
  c.position.set(eye.x+boom*bx,eye.y+boom*by,eye.z+boom*bz)
  const blend=smooth(boom/2.7)
  c.rotation.set(look+(pitch-look)*blend,az,0,'YXZ')
  return 68-((c.aspect<1?4:12)*blend)
 }
 return {set,toggle,zoom,paint,boomRoom,get distance(){return wanted},get third(){return boom>=1.24}}
}
