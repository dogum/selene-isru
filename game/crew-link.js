// ORBIT remote hands. Keep the ordinary work ticket, berth and saved path.
// Only live operator input sits outside the save, so restoring or exiting
// resumes the real delivery with no duplicate reservation or phantom pickup.
import {bots,assign,capacity,workerTools} from './robots.js'
import {drivers,helm,clamp} from './helm.js'

const {walls,berth,speed,drain,action,wear}=workerTools
const worker=(o,id)=>o?.crew&&/^orbit[1-4]$/.test(id)?bots(o)[Number(id[5])-1]:null
const gap=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
const flat=()=>0

// Mirror the dispatcher's clearance envelopes. A robot can walk out of its
// own charging cradle on its central aisle and reverse back onto the contacts.
function open(o,b,x,z){
 if(Math.max(Math.abs(x),Math.abs(z))>63.5)return false
 const [X,Z]=berth(b.id,o)
 if(Math.abs(x-X)<.46&&z>=Z-.01&&z<Z+1.61)return true
 if(o.moon){
  if(o.layout.items.some(p=>Math.hypot(x-p.x,z-p.z)<(p.r||2)+.1))return false
 }else for(const [u,v,r,d=r] of walls)if(Math.abs(x-u)<=r-.19&&Math.abs(z-v)<=d-.19)return false
 return !o.buildings.some(p=>{
  const r=p.kind==='solar'?1.7:p.kind==='water'?2.35:2
  return Math.abs(x-p.x)<=r-.19&&Math.abs(z-p.z)<=r-.19
 })
}
function clear(o,b,a,t){
 const steps=Math.ceil(gap(a,t)*3)
 for(let i=1;i<steps;i++){
  const f=i/steps
  if(!open(o,b,a[0]+(t[0]-a[0])*f,a[1]+(t[1]-a[1])*f))return false
 }
 return true
}
// Keep the current physical endpoint, including an interrupted handoff.
// Trim unnecessary waypoints when line of sight opens, preserve the last
// safe bend when a manual detour goes behind the corner of a skid.
function follow(o,b,here,next,route){
 const p=route.length?route.slice():[here]
 if(p.length>1&&gap(next,p[0])<.075)p.shift()
 else if(gap(next,p[0])>gap(here,p[0])&&!clear(o,b,next,p[0]))p.unshift(here)
 while(p.length>1&&gap(next,p[1])<gap(next,p[0])&&clear(o,b,next,p[1]))p.shift()
 return p
}
function reserve(b,next,path){
 let wh=12
 function leg(points,carry){
  for(const p of points){wh+=gap(next,p)*drain(carry)/speed(carry);next=p}
  wh+=action*drain(carry)
 }
 leg(path,b.carry)
 if(b.mode==='pick')leg(b.drop,true)
 if(b.mode!=='home')leg(b.back,false)
 return wh
}
function step(s,b,dt,record){
 const o=s.o,k=this
 k.message='';k.velocity=0
 if(!o.crew||o.noLink||o.refuge){k.message=o.noLink?'Relay offline':'Crew in shelter';k.tap=k.depart=false;k.finish='';return false}
 if(b.mode==='dock'){
  k.recover=false
  if(k.tap||k.work){
   if(!b.job)assign(o,b.id,'auto')
   k.depart=true
  }
  if(k.brake||k.throttle||k.steer)k.depart=false
  k.tap=false;k.finish=''
  // Normal dispatch checks recharge threshold, parts, wear and reservations.
  // A worker on standby can leave the berth for a manual inspection.
  if(b.service||b.status==='Queued'||!k.throttle||k.brake||b.dust>=1||b.wh<capacity*b.threshold/100)return false
  b.mode='home';b.path=[berth(b.id,o)];b.past=[];b.work=0
 }
 if(k.recover){k.message='Pack reserve · auto';return false}
 if(k.tap||k.depart)k.finish=b.mode
 k.tap=false;k.depart=false
 if(k.brake||k.throttle||k.steer||b.mode!==k.finish)k.finish=''
 // E engages the path follower for one work stage. The ordinary handler
 // handles loading, line repairs, one-off EVA rewards and unloading.
 if(!k.brake&&!k.throttle&&!k.steer&&(k.work||k.finish))return false
 const angle=k.brake?0:k.steer*2.44*dt
 b.yaw+=angle
 if(!k.throttle||k.brake){k.message=k.brake?'Brake':'Remote hold';return true}
 const ahead=Math.sin(b.yaw),side=Math.cos(b.yaw)
 const x=b.x,z=b.z,h=k.height,here=[x,z]
 const slope=(h(x+ahead*.5,z+side*.5)-h(x-ahead*.5,z-side*.5))*Math.sign(k.throttle)
 const v=k.throttle*speed(b.carry)*(k.throttle<0?.72:1)/Math.max(1,1+slope)
 const len=v*dt,next=[x+len*ahead,z+len*side]
 if(!open(o,b,...next)||Math.abs(h(...next)-h(x,z))>Math.abs(len)*.7){
  k.message='Path blocked';return true
 }
 const path=follow(o,b,here,next,b.path)
 const spent=drain(b.carry)*dt
 if(reserve(b,next,path)+spent>b.wh){
  // Let the normal handler finish the booked job rather than strand its load.
  k.recover=true;k.message='Pack reserve · auto'
  return false
 }
 if(b.mode==='pick'||b.mode==='fix'){
  const past=b.past
  if(!past.length||!clear(o,b,next,past.at(-1)))past.push(here)
 }
 b.path=path;b.wh-=spent;b.usedWh+=spent
 b.x=next[0];b.z=next[1];b.walk+=len;b.rolling=true
 wear(o,b,Math.abs(len),record)
 k.velocity=v;k.message='Remote walk'
 return true
}

export function linkTake(o,id){
 if(!worker(o,id))return false
 if(!helm(o,id))drivers.set(o,{id,step,throttle:0,steer:0,brake:false,work:false,velocity:0,height:flat})
 return true
}
export function linkPilot(o,id,throttle,steer,brake,work,dt,h){
 const k=helm(o,id)
 if(!k||!worker(o,id))return false
 k.throttle=clamp(Number(throttle)||0,-1,1);k.steer=clamp(Number(steer)||0,-1,1)
 if(work&&!k.work)k.tap=true
 k.brake=!!brake;k.work=!!work;k.height=typeof h==='function'?h:flat
 return true
}
export function linkRelease(o,id){
 return !!helm(o,id)&&drivers.delete(o)
}
export function linkAuto(o,id){
 const b=worker(o,id)
 if(!b)return false
 if(!b.job&&!b.ticket)assign(o,b.id,'auto')
 linkRelease(o,id)
 return true
}
export function linkPose(o,id,h){
 const b=worker(o,id)
 if(!b)return null
 const k=helm(o,id),[x,z]=b.path?.[0]||[b.x,b.z]
 const label=({pick:'Pick up '+b.item,drop:'Deliver to '+b.dest,fix:'Reseat coupling',home:'Return to rack',dock:b.job?'Await dispatch':'Start auto shift'})[b.mode]
 const hint=b.service?'Service in progress':k?.message==='Path blocked'?'Reverse or press E to rejoin':b.mode==='dock'&&b.dust>=1?'Service via Dispatch':label+' · E assist'
 return {id,x:b.x,z:b.z,yaw:b.yaw-Math.PI/2,speed:b.rolling?k?.velocity||speed(b.carry):0,
  action:k?.message||b.status,hint,target:{x,z},charge:b.wh/capacity,
  load:b.carry?1:0,payload:b.carry||'Hands free',tool:b.work/action,progress:b.work/action}
}
