import {allBuildings,byId,catalogue} from './layout.js'
import {links} from './flow.js'
import {postGrid,host,post,nearest,showMe,traceTask,lessonTask} from './outposts.js'
import {boardLine,trace,dropTrace,rider} from './tracer.js'
import {itemName} from './recipes.js'
import {localHold} from './industry.js'

export function addRidgeActions(o,list){
 const units=new Map(allBuildings(o).map(b=>[b.id,b]))
 const routes=new Map(),loaded=new Map()
 for(const l of links(o)){
  routes.set(l.id,l)
  if(l.mode!=='power'&&l.packets.length&&!loaded.has(l.from))loaded.set(l.from,l)
 }
 for(const p of list){
  const b=units.get(p.instance),line=p.path&&routes.get(p.id.slice(4))
  const add=(at,label,cmd)=>p.actions.splice(at,0,{cmd,label})
  if(line&&line.mode!=='power')add(1,'Ride '+itemName(line.item).toLowerCase(),'ride.'+line.id)
  if(!b)continue
  if(b.kind==='pad'){
   const kite=o.flight?.origin?.id===b.id
   if(kite)add(0,'Follow Kite','kiteCam')
   else if(!b.ship?.flight){
    const reason=localHold(o,b)
    if(!reason)add(1,'Send Kite · 1.2 kg','courier.'+b.id)
    p.details+=' · Kite / '+(reason||'9 kg propellant ready')
   }
  }
  const outgoing=loaded.get(b.id)
  if(outgoing)add(1,'Ride '+itemName(outgoing.item).toLowerCase(),'ride.'+outgoing.id)
  if(o.visit){
   const spot=nearest(o,b.x,b.z)
   if(spot)add(outgoing?2:1,'Show me · '+spot.title,'teach.'+spot.key)
  }
 }
}
export function visitDeck({cam,world,routes,close,notify,write,release}){
 let passenger
 function watch(){
  const info=rider(passenger)
  if(!info?.node)return
  const {line,t,node}=info
  const p=line&&routes.locate(line,t.parcel)
  return p?{x:p.x,z:p.z,aim:p.y-world.height(p.x,p.z)+.25}:{x:node.x,z:node.z,aim:1.2}
 }
 function stop(o,back=false){
  if(cam.tracking(watch)&&back)cam.suit()
  if(world.camera?.userData)world.camera.userData.cargoLamp=false
  dropTrace(o);passenger=null
 }
 function jump(o,k){
  const b=host(o,k)
  if(!b)return notify('Machine removed · Restore colony on the map')
  // Prefer the front quarter. Keep both boots and the shoulder camera in
  // the same aisle, even when the visitor has rebuilt a neighbour.
  const car=cam.rover,parking=k==='warehouse'&&car&&Math.hypot(car.x-b.x,car.z-b.z)<14
  const aim=parking?car:b,{w,d,h}=catalogue[b.kind],big=b.kind==='pad'
  const radius=parking?6:Math.max(w,d)*.5+(big?7:3.6)
  const lens=Math.min(5,cam.snapshot?.().range??4)
  const obstacles=[...(world.obstacles?.()||[]),[8,18.5,1.7]]
  if(car)obstacles.push([car.x,car.z,car.vehicle==='clv'?2.7:4.35])
  for(const v of Object.values(o.motors?.units||{}))obstacles.push([v.x,v.z,4])
  for(const v of o.bots||[])obstacles.push([v.x,v.z,.65])
  const ground=world.height
  let best
  for(const delta of [0,-1.2,2,4])for(let i=0;i<32;i++){
   const a=i*Math.PI/16,r=radius+delta,x=aim.x+Math.sin(a)*r,z=aim.z+Math.cos(a)*r
   if(Math.max(Math.abs(x),Math.abs(z))>o.moon.limit||nearest(o,x,z)?.key!==k)continue
   const yaw=a+Math.atan2(Math.min(1.3,lens*.32),r)
   const sx=Math.sin(yaw),cz=Math.cos(yaw)
   let clear=0
   for(let q=0;q<=lens+.1;q+=.25){
    const X=x+q*(sx+.32*cz),Z=z+q*(cz-.32*sx)
    if(obstacles.some(([u,v,R])=>(X-u)**2+(Z-v)**2<(R+.66)**2))break
    clear+=.25
   }
   if(!clear)continue
   const score=clear*5+Math.cos(a-(parking?1.2:.4))-.24*Math.abs(delta)
   if(!best||score>best.score)best={score,x,z,yaw,r}
  }
  if(!best)return notify('No clear approach · Move a machine or use Overview')
  const {x,z,yaw,r}=best
  const target=parking?1.5:big?3.9:Math.min(2.6,h*.44)
  const look=Math.atan2(ground(aim.x,aim.z)+target-ground(x,z)-1.67,r)+.16*Math.min(1,lens/4)
  release();close();stop(o)
  cam.suitAt(x,z,yaw,look)
  o.visit.lesson=null
  notify(post(k).title+' · '+post(k).job)
 }
 function order(o,name,id){
  if(name==='rideEnd'){stop(o,true);return true}
  if(name==='ride'&&id){
   const e=links(o).find(e=>e.id===id)
   if(!boardLine(o,e))return true
   release();close();passenger=o
   if(world.camera?.userData)world.camera.userData.cargoLamp=true
   if(o.visit)o.visit.lesson=null
   cam.track(watch,.82,6,.41)
   notify(e.packets.length?'Tracking '+id+' · Follow the gold marker':'Waiting at '+id+' · Boarding the next load')
   return true
  }
  if(!o.visit)return false
  if(name==='jumpPost'){jump(o,id);return true}
  if(name==='teach'&&post(id)){
   release();close();stop(o,true)
   showMe(o,id)
   const b=host(o,id)
   if(b&&cam.mode==='overview')cam.setCenter(b.x,b.z,35)
   write();return true
  }
  if(name==='leaveJob'){o.visit.lesson=null;write();return true}
  return false
 }
 function current(o){
  if(trace(o)){
   if(cam.tracking(watch))return traceTask(o)
   stop(o)
  }
  if(!o.visit)return
  if(cam.mode==='drive'&&(cam.rover.autopilot||!o.visit.lesson))return
  return lessonTask(o,cam)
 }
 function hud(o,mark,txt){
  if(trace(o)&&cam.tracking(watch)){
   const {t,line,node}=rider(o),where=watch()
   txt('episode','Load camera   /   '+(t.hops.length-1)+' conversions')
   txt('goal',itemName(t.item))
   txt('status',line?line.id+'  →  '+(byId(o,line.to)?.kind||line.to):node?catalogue[node.kind].name:'Line removed')
   if(where&&line&&t.parcel)mark(where.x,where.z,'◉ '+itemName(t.item),where.aim)
   return true
  }
  if(!o.visit)return false
  const p=post(o.visit.lesson?.key),b=p&&host(o,p.key)
  txt('episode','Meridian   /   Connecting ridge')
  txt('goal',p?.title||'Working colony')
  txt('status',o.crew+' crew  ·  '+(o.space?.orbits||0)+' orbits  ·  '+(o.space?.landings||0)+' returns')
  if(b&&cam.mode!=='drive')mark(b.x,b.z,catalogue[b.kind].name)
  return cam.mode!=='drive'
 }
 function worked(o,cmd){
  const a=o.visit?.lesson
  if(!a||a.step)return
  const t=lessonTask(o,cam)
  if(t?.id===cmd)a.step=1
 }
 return {order,current,hud,stop,worked}
}

export function locations(o){
 if(!o.visit)return ''
 return postGrid(o)
}
