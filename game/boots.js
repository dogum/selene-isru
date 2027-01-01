import {hits,top,clearance as separation} from './shapes.js'
// Human-scale controls share one set of collision tests in both views.
// Speed is in metres per real second. Timelapse only affects the colony.
import {clamp} from './assets.js'
import {inCabin,deckHeight} from './annex.js'

const {abs,min,max,round,ceil,hypot,sqrt,sin}=Math
const gravity=1.62,walk=2.78,sprint=4.7,brake=24
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)

// Direct paths cost one sweep. Only allocate a search when an obstacle
// cuts that line. Grid points sit on integer metres to line up with the
// narrow centre aisle and ramp in either Annex. Keep the exact endpoints.
export function path(start,goal,block,extra,limit){
 const outside=(x,z)=>max(abs(x),abs(z))>limit
 if(outside(goal.x,goal.z)||block(goal.x,goal.z,0,false,extra))return []
 // Local buckets bound the work per sample on a crowded apron.
 const near=new Map()
 for(const item of extra){
  const [x,z,d,p]=item,r=p?.annex?12:d+.5
  for(let i=Math.floor((x-r)/8);i<=Math.floor((x+r)/8);i++)
   for(let j=Math.floor((z-r)/8);j<=Math.floor((z+r)/8);j++){
    const k=i*4096+j
    if(!near.has(k))near.set(k,[])
    near.get(k).push(item)
   }
 }
 const empty=[]
 function clear(a,b){
  // Leave a few centimetres either side of the line. Point samples alone
  // can miss a clipped corner; the first acceleration step then hits the
  // socket and every replan picks the exact same bend.
  const dx=b.x-a.x,dz=b.z-a.z,d=hypot(dx,dz),n=ceil(d/.1)
  if(!n)return true
  const px=-dz*.045/d,pz=dx*.045/d
  // The origin may already touch a fixture, so keep the line narrow at
  // the very start and check the first few millimetres of acceleration.
  if(a.x===start.x&&a.z===start.z){
   const local=near.get(Math.floor(a.x/8)*4096+Math.floor(a.z/8))||empty
   const probes=ceil(d/n/.002)
   for(let i=1;i<probes;i++){
    const u=i/(probes*n)
    if(block(a.x+dx*u,a.z+dz*u,0,false,local))return false
   }
  }
  for(let i=1;i<=n;i++){
   const u=i/n,x=a.x+dx*u,z=a.z+dz*u
   const local=near.get(Math.floor(x/8)*4096+Math.floor(z/8))||empty
   if(block(x,z,0,false,local)||block(x+px,z+pz,0,false,local)||block(x-px,z-pz,0,false,local))return false
  }
  return true
 }
 if(clear(start,goal))return [goal]
 const open=[{x:start.x,z:start.z,cost:0,rank:0}],costs=new Map()
 // Weighted A* favours a short response over finding the shortest path.
 // A sealed endpoint must never turn into an unbounded frame stall.
 for(let n=0;n<2000&&open.length;n++){
  let best=0
  for(let i=1;i<open.length;i++)if(open[i].rank<open[best].rank)best=i
  let a=open[best];open[best]=open.at(-1);open.pop()
  if(a.cost>costs.get(a.key))continue
  if((distance(a,goal)<1.6||limit>215&&n%40===0)&&clear(a,goal)){
   // Drop collinear grid points before the more expensive visibility
   // checks, then pull the route taut between the surviving bends.
   const bends=[goal]
   for(;a.prev;a=a.prev){
    const b=bends.at(-1),p=a.prev
    if((a.x-p.x)*(b.z-a.z)!==(a.z-p.z)*(b.x-a.x))bends.push({x:a.x,z:a.z})
   }
   bends.push(start)
   const route=[goal]
   for(let i=1;i<bends.length-1;i++)if(!clear(bends[i+1],route[0]))route.unshift(bends[i])
   return route
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const x=round(a.x)+i,z=round(a.z)+j,key=4097*x+z
   if(outside(x,z)||(a.x===x&&a.z===z))continue
   const cost=a.cost+hypot(a.x-x,a.z-z)
   if(cost>=(costs.get(key)??Infinity))continue
   const b={x,z,key,cost,rank:cost+1.25*hypot(goal.x-x,goal.z-z),prev:a}
   if(!clear(a,b))continue
   costs.set(key,cost);open.push(b)
  }
 }
 return []
}

export function boots(w,eye,block,cabin,audio,hero){
 let vx=0,vz=0,vy=0,hip=0,perch=0,bob=0,moving=false,onDeck=false,route=[],retries=0
 function cancel(){
  route=[]
  if(!hip&&!vy)vx=vz=0
  moving=false
 }
 function reset(yaw){
  hip=perch=vy=bob=0;onDeck=false;cancel();hero?.reset(yaw)
 }
 function jump(){
  if(hip||vy||inCabin(cabin(),eye.x,eye.z))return
  route=[];hip=perch;perch=0;vy=1.85;audio.event('jump')
 }
 function send(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||hip||vy)return false
  const next=path(eye,{x,z},block,w.obstacles?.()||[],w.height.moon?.limit??215)
  if(!next.length)return false
  route=next;retries=0
  return true
 }
 function step(dt,dx,dz,run,az,look,external){
  const extra=w.obstacles?.()||[],site=cabin(extra)
  const startX=eye.x,startZ=eye.z,airborne=hip>0||vy>0
  if(dx||dz)route=[]
  let mx=vx*dt,mz=vz*dt,landed=false
  const waypoint=route[0]
  const before=hip+perch
  if(airborne){
   // A real ballistic arc. Retain horizontal takeoff momentum, even if
   // the player changes direction or switches view in flight.
   hip+=vy*dt-gravity*dt*dt*.5;vy-=gravity*dt
   if(vy>0&&block(eye.x,eye.z,hip,false,extra)){
    hip=before;vy=0
   }
  }else if(dt>0){
   const indoor=inCabin(site,startX,startZ)
   let speed=indoor?1.52:run?sprint:walk
   let tx=dx*speed/dt,tz=dz*speed/dt,remaining=Infinity
   if(waypoint){
    const x=waypoint.x-startX,z=waypoint.z-startZ
    remaining=hypot(x,z)
    // Leave enough runway to stop at the last waypoint. Carry speed
    // through clear bends and slow to walking pace for tight corners.
    const stop=route.length===1?0:walk
    speed=min(indoor?1.52:sprint,sqrt(stop*stop+2*brake*remaining))
    tx=x*speed/(remaining||1);tz=z*speed/(remaining||1)
    const along=hypot(vx,vz)/(remaining||1)
    vx=x*along;vz=z*along
   }
   // Integrate the acceleration ramp exactly, including a frame where
   // target speed was reached halfway through. Quick braking keeps the
   // suit precise around sockets and doors, even at low frame rates.
   const ax=tx-vx,azDelta=tz-vz
   const rate=ax*vx+azDelta*vz<0?brake:18
   const ramp=hypot(ax,azDelta)/rate,t=min(dt,ramp),k=t/(ramp||1)
   vx+=ax*k;vz+=azDelta*k
   mx=vx*dt-ax*k*t*.5;mz=vz*dt-azDelta*k*t*.5
   if(waypoint&&hypot(mx,mz)>=remaining-.003){
    mx=waypoint.x-startX;mz=waypoint.z-startZ
   }
  }
  const limit=w.height.moon?.limit??215,steps=ceil(max(abs(mx),abs(mz))/.09)
  const clearance=max(before,hip)
  // Moving actors may turn in place or be restored almost in contact.
  // Permit only steps that increase clearance from an existing overlap.
  let touching
  const stopped=(x,z)=>{
   if(!block(x,z,clearance,false,extra))return false
   touching??=extra.filter(b=>b[4]?.actor&&hits(b,eye.x,eye.z,.27,max(.4,clearance),clearance+1.85))
   if(!touching.length)return true
   const rest=extra.filter(b=>!touching.includes(b)||separation(b,x,z)<=separation(b,eye.x,eye.z))
   return block(x,z,clearance,false,rest)
  }
  for(let i=0;i<steps;i++){
   const X=clamp(eye.x+mx/steps,-limit,limit),Z=clamp(eye.z+mz/steps,-limit,limit)
   if(!stopped(X,Z)){eye.x=X;eye.z=Z;continue}
   if(waypoint){
    // A new building or parked rover can cut a route after a click.
    const goal=route.at(-1)
    route=++retries>3?[]:path(eye,goal,block,extra,limit);vx=vz=0
    break
   }
   if(!stopped(X,eye.z))eye.x=X;else vx=0
   if(!stopped(eye.x,Z))eye.z=Z;else vz=0
  }
  if(waypoint&&route[0]===waypoint&&distance(eye,waypoint)<1e-6){
   route.shift()
   if(!route.length)vx=vz=0
  }
  const x=eye.x-startX,z=eye.z-startZ,travel=hypot(x,z)
  const ground=w.height(eye.x,eye.z),floor=deckHeight(site,eye.x,eye.z,ground)
  const inside=inCabin(site,eye.x,eye.z)
  // A jump that ends on a deck should land on it, never inside it.
  // Remain steerable there until walking off or jumping again.
  let surface=0
  for(const b of extra){
   if(!b[4]||!hits(b,eye.x,eye.z,.27,0,1.2))continue
   const y=top(b,eye.x,eye.z)
   if(y<=max(.4,before+.015))surface=max(surface,y)
  }
  if(airborne){
   hip+=deckHeight(site,startX,startZ,w.height(startX,startZ))-floor
   if(hip<=surface||inside){vy=hip=0;perch=surface;landed=true;audio.event('land')}
  }else if(perch>surface+.42){hip=perch;perch=0}
  else perch=surface
  onDeck=inside||floor!==ground
  moving=travel>.0001&&!hip
  if(moving)bob+=travel*4.3
  eye.y=1.67+floor+hip+perch+(moving&&!w.reducedMotion?sin(bob)*.014:0)
  if(onDeck)hero?.show(false)
  else{
   const aim=waypoint&&travel?Math.atan2(-x,-z):az
   hero?.pose(dt,eye.x,eye.z,x,z,aim,look,hip,vy,landed,external,perch)
  }
 }
 return {step,jump,reset,send,cancel,get destination(){return route.at(-1)||null},
  get moving(){return moving},get hip(){return hip},get onDeck(){return onDeck}}
}
