import {clamp,smooth} from './assets.js'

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
 function paint(dt,az,look,deck,fast,hero){
  radius+=(wanted-radius)*(fast?1:-Math.expm1(-dt*17))
  if(Math.abs(wanted-radius)<.006)radius=wanted
  const extra=w.obstacles?.()||[]
  const dial=smooth(radius/4),pitch=clamp(look-.19*dial-.21*smooth((radius-4)/9),-1.48,1.39)
  const sx=Math.sin(az),cz=Math.cos(az),cos=Math.cos(pitch)
  const side=Math.min(.285*c.aspect,.32,1.32/Math.max(.1,radius))
  const bx=sx*cos+cz*side,bz=cz*cos-sx*side,by=-Math.sin(pitch)
  let room=deck?0:radius
  for(let d=.12;d<room+.14;d+=.14){
   const x=eye.x+bx*d,z=eye.z+bz*d,h=eye.y+by*d-w.height(x,z)
   if(h<.3||block(x,z,h-.16,false,extra)){room=Math.max(0,d-.24);break}
  }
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
 return {set,toggle,zoom,paint,get distance(){return wanted},get third(){return boom>=1.24}}
}
