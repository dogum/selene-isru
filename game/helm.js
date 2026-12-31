import {hits} from './shapes.js'
// Never serialize a pressed key. The detour, cargo and return path live on the
// vehicle itself, so loading a shift without a driver resumes the route.
export const drivers=new WeakMap(),harvesters=new WeakMap()
export const helm=(o,id)=>drivers.get(o)?.id===id?drivers.get(o):null
export const localMiner=o=>o.layout.items.find(b=>b.kind==='miner'&&b.id===o.motors?.minerId)||
 o.layout.items.find(b=>b.kind==='miner')
export const clamp=(a,lo,hi)=>Math.max(lo,Math.min(hi,a))
export function turn(p,angle,rate){
 const d=angle-p.yaw
 p.yaw+=clamp(Math.atan2(Math.sin(d),Math.cos(d)),-rate,rate)
}
// Six-wheel electric drive. Differential steering can pivot at rest. Lunar
// gravity changes grade acceleration and wheel braking is traction limited.
export function wheel(p,k,dt,loaded,obstacles,top){
 const h=k.height,ax=Math.cos(p.yaw),az=-Math.sin(p.yaw)
 const rise=(h(p.x+1.4*ax,p.z+1.4*az)-h(p.x-1.4*ax,p.z-1.4*az))/2.8
 const speed=p.speed||0
 const slow=1-.22*loaded,grip=1.62*.79/Math.hypot(1,rise)
 const demand=k.brake?0:k.throttle*top*slow*(k.throttle<0?.68:1)
 const power=demand&&speed*demand>=0?Math.max(.08,grip*slow-1.62*rise*Math.sign(demand)):grip
 p.speed=speed+clamp(demand-speed,-power*dt,power*dt)
 if(!k.brake)p.yaw+=k.steer*1.18*dt*(p.speed<-.05?-1:1)/(1+.4*Math.abs(p.speed))
 p.yaw=Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw))
 const d=p.speed*dt,x=p.x+d*Math.cos(p.yaw),z=p.z-d*Math.sin(p.yaw)
 k.blocked=Math.max(Math.abs(x),Math.abs(z))>(h.moon?.limit??169)||obstacles.some(body=>{
  const [a,b,r]=body
  if(body[4])return hits(body,x,z,2.09,.4,2.24)&&(a-p.x)*(x-p.x)+(b-p.z)*(z-p.z)>0
  const next=(x-a)**2+(z-b)**2
  return next<(r+1.34)**2&&next<(p.x-a)**2+(p.z-b)**2
 })
 if(k.blocked){p.speed=0;return}
 p.x=x;p.z=z;p.travel=(p.travel||0)+d
}
// Follow a collision-checked return generated after the last manual edit.
// Use a turn in place rather than snapping the steering when the lane curves.
export function retrace(p,rejoin,metres,dt){
 const next=rejoin.path[0]
 if(!next){turn(p,rejoin.yaw,1.8*dt);p.speed=0;return Math.cos(p.yaw-rejoin.yaw)>.999}
 const dx=next.x-p.x,dz=next.z-p.z,m=Math.hypot(dx,dz)
 if(m<1e-5){rejoin.path.shift();return false}
 const a=Math.atan2(-dz,dx)
 turn(p,a,1.8*dt)
 const d=Math.cos(a-p.yaw)>.89?Math.min(m,metres):0
 p.x+=dx*d/m;p.z+=dz*d/m;p.travel=(p.travel||0)+d;p.speed=d/dt
 if(m-d<1e-5)rejoin.path.shift()
 return false
}
