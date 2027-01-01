// The onboard guidance computer owns the vertical burn. A remote operator
// can steer the two horizontal trim axes during the ballistic coast.
import {flightPose,padOf,launch} from './industry.js'
import {receiver} from './depot.js'
const links=new WeakMap()
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export function kiteTake(o){
 if(!o?.flight&&!launch(o,'feed'))return false
 links.set(o,{x:0,z:0});return true
}
export function kiteRelease(o){return links.delete(o)}
export function kitePilot(o,id,forward,left,brake,work){
 const axes=links.get(o)
 if(!axes)return
 const port=padOf(o),dx=receiver.x-port.x,dz=receiver.z-port.z
 const s=(o.flight?.t>34?-1:1)/(Math.hypot(dx,dz)||1)
 axes.x=s*(dx*forward+dz*left)
 axes.z=s*(dz*forward-dx*left)
 axes.lock=brake||work
}
export function kiteStep(o,dt){
 const f=o.flight,k=links.get(o)
 if(!f||!k&&!f.trim)return
 const a=f.trim??={x:0,z:0,vx:0,vz:0,reserve:8,assists:0}
 const t=Math.min(f.t,68-f.t),control=k&&!k.lock&&a.reserve>0&&t>2&&t<23
 for(const axis of ['x','z']){
  const name='v'+axis
  const delta=control?clamp(k[axis]*1.4*dt,-a.reserve,a.reserve):clamp((-3*a[axis]-3.3*a[name])*dt,-4*dt,4*dt)
  if(control)a.reserve=Math.max(0,a.reserve-Math.abs(delta))
  a[name]=clamp(a[name]+delta,-2.5,2.5)
  a[axis]+=dt*a[name]
  if(Math.abs(a[axis])>6){a[axis]=Math.sign(a[axis])*6;a[name]=0;a.assists++}
  if(t<.2||t>27.8)a[axis]=a[name]=0
 }
}
export function kitePose(o,id,h){
 const f=o.flight
 if(!f)return null
 const port=padOf(o),dx=receiver.x-port.x,dz=receiver.z-port.z,span=Math.hypot(dx,dz)
 const a=f.trim,t=f.t,q=flightPose(t,h,a,port),u=Math.min(t,68-t)
 return {id,x:q.x,z:q.z,anchorY:q.y,yaw:Math.atan2(-dz,dx)+(t>34?Math.PI:0),speed:u>=28?0:Math.min(1,u/2,(28-u)/2)*span/26,
  load:1,tool:Number(q.burn),progress:t/68,charge:null,target:t<34?receiver:port,
  action:u>=28?'Exchange':u<=2||u>=23?'Landing guidance':(a?.reserve??8)<=0?'Auto trim':'Coasting',
  payload:Math.round(q.y-h(q.x,q.z))+' m AGL · '+(a?.reserve??8).toFixed(1)+' m/s trim',
  hint:'WASD trim · Space centre · Offset '+Math.hypot(a?.x||0,a?.z||0).toFixed(1)+' m'}
}
