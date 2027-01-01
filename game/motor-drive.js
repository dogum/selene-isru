import {hits,crosses} from './shapes.js'
import {yardBodies} from './solids.js'
// Four surface drives share the same manual and supervised control law.
// All units SI. +X is forward, positive yaw steers toward -Z. Power is
// electrical draw in kW. Mass and speed ratings are gameplay assumptions.
import {plant} from './rover.js'
const {min,max,abs,sqrt,sin,cos,atan2,hypot}=Math
const bound=(x,a,b)=>max(a,min(b,x))
const slew=(x,y,d)=>x+bound(y-x,-d,d)
const wrap=a=>atan2(sin(a),cos(a))
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const G=1.62,LIMIT=215
function spec(mass,payload,top,motor,gauge,axles,r){
 return {mass,payload,top,motor,gauge,axles,base:axles.at(-1)-axles[0],r}
}
// r is the swept chassis clearance around the pivot. Allow an extra
// quarter metre for route smoothing in the path planner.
export const motorSpecs={
 tanker:spec(2600,400,7.3,26,2.12,[-2.42,-1.18,2.12],3.63),
 hauler:spec(3200,3200,6.5,36,2.24,[-2.47,-1.11,2.09],3.8),
 digger:spec(2900,640,4.2,19,2.2,[-1.08,0,1.08],3.45),
 utility:spec(1250,80,8.3,14,1.84,[-1.42,1.37],2.6)
}
// Sweep a disk along a segment. A unit caught in a newly built footprint
// can reverse out only when clearance increases throughout the step.
function clear(a,x,z,r,obs){
 if(max(abs(x),abs(z))>(obs.moon?.limit??LIMIT))return false
 const u=x-a.x,w=z-a.z,ll=u*u+w*w||1
 if(!obs.moon&&min(a.x,x)<25&&max(a.x,x)>-25&&min(a.z,z)<22&&max(a.z,z)>-22){
  for(const [px,pz,rx,rz] of plant){
   const h=rx+r,k=rz+r,dx=a.x-px,dz=a.z-pz
   if(abs(dx)<h&&abs(dz)<k){
    if(dx*u>=0&&dz*w>=0)continue
    return false
   }
   // Slab intersection against equipment and cable guards.
   if(!u&&abs(dx)>=h||!w&&abs(dz)>=k)continue
   const A=u?(-h-dx)/u:-Infinity,B=u?(h-dx)/u:Infinity
   const C=w?(-k-dz)/w:-Infinity,D=w?(k-dz)/w:Infinity
   if(max(0,min(A,B),min(C,D))<min(1,max(A,B),max(C,D)))return false
  }
 }
 const local=obs.sweep?.(a.x,a.z,x,z)
 for(let i=0;i<obs.length+(local?.length||0);i++){
  const b=i<obs.length?obs[i]:local[i-obs.length],dx=b[0]-a.x,dz=b[1]-a.z,rr=r+b[2]
  if(abs(dx)>rr+abs(u)||abs(dz)>rr+abs(w))continue
  if(b[4]){if(crosses(b,a,x,z,r))return false;continue}
  const dot=dx*u+dz*w
  if(dot<=0)continue
  const t=min(1,dot/ll)
  if((dx-t*u)**2+(dz-t*w)**2<rr*rr)return false
 }
 return true
}
function free(p,r,obs){
 if(max(abs(p.x),abs(p.z))>(obs.moon?.limit??LIMIT))return false
 for(const b of obs)if(hits(b,p.x,p.z,r,.4,3.32))return false
 if(obs.sweep)for(const b of obs.sweep(p.x,p.z))if(hits(b,p.x,p.z,r,.4,3.32))return false
 if(!obs.moon)for(const [x,z,u,w] of plant)if(abs(p.x-x)<u+r&&abs(p.z-z)<w+r)return false
 return true
}
// Fit longitudinal grade and crossfall to the loaded wheel contacts,
// sampling the edited terrain and actual road compaction at each wheel.
function support(v,p,h){
 const u=cos(v.yaw),w=-sin(v.yaw),q=p.gauge*.5,n=p.axles.length
 let road=0,left=0,right=0,rear=0,front=0
 for(let i=0;i<n;i++){
  const x=v.x+p.axles[i]*u,z=v.z+p.axles[i]*w
  const l=h(x+w*q,z-u*q),r=h(x-w*q,z+u*q)
  left+=l;right+=r
  if(!i)rear=(l+r)/2
  if(i===n-1)front=(l+r)/2
  if(h.road)road+=h.road(x+w*q,z-u*q)+h.road(x-w*q,z+u*q)
 }
 v.road=bound(road/(2*n),0,1)
 const rise=(front-rear)/p.base,side=(left-right)/(p.gauge*n)
 v.slope=100*rise
 const mass=p.mass+p.payload*bound(v.load||0,0,1),ratio=p.mass/mass
 const normal=G/sqrt(1+rise*rise+side*side)
 const down=normal*rise
 // Lunar weight limits traction. Payload also limits torque per kilogram,
 // raises rolling resistance in soft regolith and slows steering response.
 const grip=normal*(.77+.19*v.road)
 const resistance=normal*(.128-.096*v.road+.026*(1-ratio))
 const brake=min(grip*(.92+.08*ratio),1.57*ratio)+resistance
 const slow=max(.22,brake+(v.speed<0?-down:down))
 const forward=max(.22,brake+down)
 const rate=min((v.kind==='digger'?1.02:.88)*sqrt(ratio),grip*(.7+.17*v.road)/max(abs(v.speed),.1))
 const cap=p.top*(.66+.34*v.road)*(.82+.18*ratio)
 return {mass,ratio,rise,grip,down,resistance,slow,forward,rate,cap}
}
function advance(v,p,a,dt,throttle,steer,brake,obs){
 const prev=v.speed
 v.steer=slew(v.steer||0,bound(steer,-1,1),dt*4)
 // Coordinated steer and differential hub drive permit a slow pivot.
 // Opposite pedal input brakes to zero before reversing.
 const pivot=v.steer*a.rate*(prev<-.05?-1:1)
 const turn=brake&&abs(prev)<.05?0:pivot
 const yaw=wrap(v.yaw+turn*dt)
 let drive=0,speed
 if(brake||throttle*prev<-.003){
  speed=slew(prev,0,a.slow*dt)
 }else if(abs(throttle)<.03){
  // Releasing the foot pedal commands gentle dynamic braking, then hold.
  speed=slew(prev,0,dt*max(.18,a.resistance+.29+a.down*Math.sign(prev)))
 }else{
  const lateral=abs(prev*turn)
  // A crawl reduction supplies extra torque at a steep work face.
  const low=bound((abs(a.rise)-.23)*4,0,1)*bound((2.2-abs(prev))/1.6,0,1)
  const torque=min(1.49*(.85+.15*v.road+low)*a.ratio,p.motor*810/a.mass/max(1,abs(prev)))
  const traction=sqrt(max(0,a.grip*a.grip-lateral*lateral))
  drive=bound(throttle,-1,1)*min(traction,torque)
  const roll=a.resistance+.011*(1-.79*v.road)*prev*prev
  speed=slew(prev+(drive-a.down)*dt,0,dt*roll)
  // The governor tapers motor torque. Crossing a loose shoulder must
  // never drop speed discontinuously or consume full throttle at cruise.
  const limit=speed<0?min(2.55,a.cap*.45):a.cap
  if(abs(speed)>limit){
   speed=Math.sign(speed)*max(limit,abs(prev)-dt*a.slow)
   drive=(speed-prev)/dt+a.down+Math.sign(speed)*roll
  }
 }
 const travel=(speed+prev)*.5*dt,run=travel/sqrt(1+a.rise*a.rise)
 const x=v.x+cos(yaw)*run,z=v.z-sin(yaw)*run
 v.yaw=yaw
 v.blocked=run!==0&&!clear(v,x,z,p.r,obs)
 if(v.blocked)speed=0
 else{
  v.x=x;v.z=z
  v.travel=(v.travel||0)+travel
  v.dist=(v.dist||0)+abs(travel)
 }
 v.speed=speed
 v.stop=speed*speed/(2*a.slow)
 // No negative energy credit for the friction brakes or gravitational
 // descent. Include low-speed steering, electronics and lighting.
 const traction=max(0,drive*(prev+speed)/2*a.mass)/810
 v.kw=.14+(v.lights ? .09 : 0)+abs(turn)*.42+min(p.motor,traction)
}
const pilots=new WeakMap()
// Public calls can also arrive at render cadence. Bound steering, surface
// contact and collision updates independently from the display frame rate.
export function driveMotor(v,dt,throttle,steer,brake,h,obstacles=[]){
 if(h.moon&&!obstacles.moon)obstacles=Object.assign(obstacles.slice(),{moon:h.moon})
 pilots.delete(v)
 const p=motorSpecs[v.kind],n=max(1,Math.ceil(dt*30))
 for(let i=0;i<n;i++){
  advance(v,p,support(v,p,h),dt/n,throttle,steer,brake,obstacles)
  if(v.blocked)break
 }
}

// Search only when line of sight is obstructed. Use a bounded 2 m grid,
// checking full edges rather than sampling corners. Pull the detour taut.
// The derived path is disposable. Saves only need the next survey index.
function detour(v,goal,r,obs,h,maxGrade=.63){
 // Re-enter a cut from its ramp instead of climbing a steep shoulder.
 // Probe only when the leg is planned. Spread samples in both directions
 // so a loaded return doesn't select a one-way drop.
 function pass(a,b){
  if(!clear(a,b.x,b.z,r,obs))return false
  const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz),n=Math.ceil(d/1.5)
  let y=h(a.x,a.z)
  for(let i=1;i<=n;i++){
   const t=i/n,q=h(a.x+dx*t,a.z+dz*t)
   if(abs(q-y)*n>maxGrade*d)return false
   y=q
  }
  return true
 }
 const open=[{x:v.x,z:v.z,g:0,f:0}],costs=new Map()
 for(let it=0;it<2400&&open.length;it++){
  let m=0
  for(let i=1;i<open.length;i++)if(open[i].f<open[m].f)m=i
  let a=open[m];open[m]=open.at(-1);open.pop()
  if(pass(a,goal)){
   const path=[goal]
   for(;a.prev;a=a.prev)if(!pass(a.prev,path[0]))path.unshift({x:a.x,z:a.z})
   return path
  }
  for(let i=-2;i<=2;i+=2)for(let j=-2;j<=2;j+=2){
   if(!i&&!j)continue
   const x=a.x+i,z=a.z+j,k=Math.round(x)*4097+Math.round(z)
   const g=a.g+(i&&j?Math.SQRT2*2:2)
   if(g>=(costs.get(k)??Infinity)||!pass(a,{x,z}))continue
   costs.set(k,g)
   open.push({x,z,g,f:g+1.18*hypot(goal.x-x,goal.z-z),prev:a})
  }
 }
 return []
}
// A stop is a berth with a small capture radius. If an installation
// overlaps its centre, approach the nearest clear edge on the same side.
function berth(v,b,r,obs){
 if(free(b,r,obs))return b
 let best=null,d=Infinity
 for(let i=0;i<24;i++){
  const a=Math.PI*i/12,q={x:b.x+cos(a)*2.16,z:b.z+sin(a)*2.16}
  if(free(q,r,obs)&&dist(v,q)<d){best=q;d=dist(v,q)}
 }
 return best
}
// A pair meeting on a straight uses opposite shoulders. Set up a
// 5.2 m lateral clearance while distant enough to brake for the pass.
// Keep the chosen side through closest approach. Inside each terminal,
// separate ingress and departure pins govern instead of overtaking.
function passBias(v,s,bearing,fleet){
 const dx=cos(bearing),dz=-sin(bearing)
 let bias=0,near=32
 for(const w of fleet){
  if(w===v||w.kind==='digger'||w.mode==='idle'||w.mode==='park'||w.leg===v.leg)continue
  const u=w.x-v.x,t=w.z-v.z,forward=u*dx+t*dz,side=t*dx-u*dz
  if(forward<0||forward>near||abs(side)>=5.2||cos(w.yaw-bearing)>-.45)continue
  const sign=s.peer===w.kind?s.side:side>1.6?-1:1
  bias=atan2(5.2*sign+side,max(2,forward));near=forward
  s.peer=w.kind;s.side=sign
 }
 return bias
}
function guide(v,p,dt,points,h,obs,limit,fleet){
 const a=support(v,p,h),last=points.length-1
 const brake=()=>advance(v,p,a,dt,0,0,true,obs)
 if(last<0){brake();return false}
 let i=bound(v.legIndex||0,0,last),s=pilots.get(v)
 const start=i
 // If a driver hands back beyond a bend, rejoin the nearest downstream
 // segment instead of making a U-turn to touch an already passed waypoint.
 if(!s&&last>i){
  let best=min(10,dist(v,points[i]))
  for(let k=i;k<last;k++){
   const b=points[k],c=points[k+1],dx=c.x-b.x,dz=c.z-b.z
   const t=bound(((v.x-b.x)*dx+(v.z-b.z)*dz)/(dx*dx+dz*dz||1),0,1)
   const d=hypot(b.x+t*dx-v.x,b.z+t*dz-v.z)
   if(t>.05&&d<best){i=k+1;best=d}
  }
 }
 while(i<last&&(dist(v,points[i])<1.22||!free(points[i],p.r+.15,obs)))i++
 v.legIndex=i
 const g=points[i],finish=i===last,direct=dist(v,g)
 if(finish&&direct<2.38&&abs(v.speed)<.26){
  brake()
  return v.speed===0
 }
 if(limit<=0){brake();return false}
 if(!s||start!==i||s.i!==i||s.x!==g.x||s.z!==g.z){
  s={x:g.x,z:g.z,i,path:[],delay:0}
  pilots.set(v,s)
 }
 if(s.delay>0){
  s.delay-=dt;brake();v.blocked=true;return false
 }
 if(s.path.length>1&&dist(s.path[0],v)<.67)s.path.shift()
 const target=s.path[0]
 if(!target||!clear(v,target.x,target.z,p.r+.05,obs)){
  const goal=berth(v,g,p.r+.15,obs)
  s.path=goal&&free(goal,p.r+.72,obs)?detour(v,goal,p.r+.72,obs,h):[]
  if(!s.path.length){
   // Try a narrow approach when the nominal shoulder is occupied.
   if(goal)s.path=detour(v,goal,p.r+.06,obs,h,.82)
   if(!s.path.length){s.delay=.85;brake();v.blocked=true;return false}
  }
 }
 const b=s.path[0],next=s.path[1]||points[i+1]
 const d=dist(v,b),bearing=atan2(v.z-b.z,b.x-v.x)
 const bias=fleet&&v.kind!=='digger'&&v.mode!=='park'&&dist(v,points[last])>27&&d>6?passBias(v,s,bearing,fleet):0
 const error=wrap(bearing-v.yaw-bias)
 const bend=next?abs(wrap(atan2(b.z-next.z,next.x-b.x)-bearing)):Math.PI
 const exit=next?min(a.cap,sqrt(.99/max(.01,bend)),1.4/max(.01,bend)):0
 // Arrive slow enough to make the next turn. Bias toward a short final
 // approach so a steep ramp or loaded chassis can still stop inside a bay.
 const remain=max(0,d-(next ? .98 : b===g?1.48:.12))
 const goal=min(limit,bias?3.55:Infinity,a.cap,sqrt(exit*exit+2*min(.91,a.forward*.78)*remain))
 const align=max(0,cos(min(Math.PI/2,abs(error)*1.37)))
 const demand=goal*align
 const stopping=(v.speed>demand+.085||v.speed<-.005)
 const pedal=stopping||demand<.045?0:bound((demand-v.speed)*2.4+(a.resistance+a.down)/a.grip,0,1)
 const turn=bound(error*3.1/a.rate,-1,1)
 advance(v,p,a,dt,pedal,turn,stopping&&abs(v.speed)>.04,obs)
 if(v.blocked){s.path=[];s.delay=.1}
 return false
}
export function autoMotor(v,dt,points,h,obstacles=[],speedLimit=Infinity,fleet=null){
 if(h.moon&&!obstacles.moon)obstacles=Object.assign(obstacles.slice(),{moon:h.moon})
 const p=motorSpecs[v.kind],n=max(1,Math.ceil(dt*30))
 for(let i=0;i<n;i++)if(guide(v,p,dt/n,points,h,obstacles,speedLimit,fleet))return true
 return false
}

// The autonomous crawler follows a survey lane, but turns like a skid steer.
// Share the heavy fleet's swept clearances and bounded search. Keep the id
// with each disk so a driver can find an obstruction from the other side
// of the colony. Only the first three fields participate in collision tests.
export function machineDisks(o){
 if(o.moon)return Object.assign(yardBodies(o).slice(),{moon:o.moon})
 const disks=[...(o.layout?.items||[]),...(o.buildings||[])].filter(b=>!b.starter).map(b=>[
  b.x,b.z,b.r||({pad:6,annex:7,refinery:4,well:3,solar:4.7,farm:8.5})[b.kind]||2.6,
  b.kind+' '+b.id
 ])
 if(o.moon)disks.moon=o.moon
 return disks
}
export function blockedBy(v,target,r,obs){
 const u=target.x-v.x,w=target.z-v.z,d=u*u+w*w||1
 let best=Infinity,name=''
 for(const [x,z,s,label] of obs.sweep?[...obs,...obs.sweep(v.x,v.z,target.x,target.z)]:obs){
  const t=bound(((x-v.x)*u+(z-v.z)*w)/d,0,1)
  const gap=hypot(v.x+u*t-x,v.z+w*t-z)-r-s
  if(gap>.85)continue
  // Prefer a covered berth, then the first obstruction on approach.
  const rank=(dist(target,{x,z})<s+r?-1:t)+(label?0:.01)
  if(rank<best){
   best=rank
   name=(label||'equipment')+' at '+Math.round(x)+', '+Math.round(z)
  }
 }
 return 'Blocked · '+(name||'no approach to '+Math.round(target.x)+', '+Math.round(target.z))
}
export function surveyRoute(a,b,obs,optional=false){
 const r=2.35
 if(!free(b,r,obs))return optional?[]:null
 if(clear(a,b.x,b.z,r,obs))return [b]
 const path=detour(a,b,r,obs,()=>0)
 return path.length||optional?path:null
}
