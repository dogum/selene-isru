import {furniture} from './bay-furniture.js'
import {hits} from './shapes.js'
// Plan a clear first view without changing movement or collision rules.
// Check current decks, including any the visitor has added or moved.
import {Box3,Ray,Vector3} from 'three'
import {catalogue} from './layout.js'
import {links,pathOf} from './flow.js'
import {profile} from './route-rig.js'
import {nearest} from './outposts.js'
import {shoulderSide,shoulderTilt} from './shoulder.js'

// Bound each short stretch of the draped route by its loaded envelope.
// The clearance includes the guide rails, cargo and half a sample step.
// Do this only on a jump, independent of which spans the renderer culled.
function nearbyDecks(o,aim,reach,height,tracks){
 const samples=[]
 for(const line of links(o)){
  const path=line.deck||pathOf(o,line)
  if(path.length<2||path.every(([x])=>x<aim.x-reach)||path.every(([x])=>x>aim.x+reach)||
    path.every(([,z])=>z<aim.z-reach)||path.every(([,z])=>z>aim.z+reach))continue
  const r=line.mode==='belt'?.62:line.mode==='pipe'?.35:.22
  const shape=tracks?.get(line.id)??profile(path.map(([x,z,rise])=>({x,z,rise})),line.mode,height)
  for(const a of shape.sections){
   if(Math.abs(a.x-aim.x)>reach+3||Math.abs(a.z-aim.z)>reach+3)continue
   const n=Math.ceil(a.span/.4)
   for(let i=0;i<n;i++){
    const u=(i+.5)/n
    samples.push({x:a.x+a.dx*u,y:a.y+a.dy*u,z:a.z+a.dz*u,r})
   }
  }
 }
 return samples
}

export function approach(o,k,b,{world,cam,cards=[],tracks}){
 const car=cam.rover,parking=k==='warehouse'&&car&&Math.hypot(car.x-b.x,car.z-b.z)<30
 const aim=parking?car:b,{w,d,h}=catalogue[b.kind],big=b.kind==='pad'
 const vent=b.kind==='pipe'&&b.overflow?.vent!==undefined
 const radius=parking?6:Math.max(w,d)*.5+(big?7:vent?5:3.6)
 const lens=cam.snapshot?.().range??4,side=shoulderSide(lens,world.camera?.aspect??1.6)
 const height=world.height,reach=radius+lens+7
 const focus=parking?(car.vehicle==='clv'?1.5:2.2):vent?1.6:big?3.9:Math.min(2.6,h*.44)
 const target=height(aim.x,aim.z)+focus
 const decks=nearbyDecks(o,aim,reach,height,tracks)
 const near=([x,z,r])=>(x-aim.x)**2+(z-aim.z)**2<(reach+r)**2
 const fixed=(world.obstacles?.()||[]).filter(near)
 const street=furniture(o).filter(near)
 fixed.push(...street)
 const obstacles=[...fixed,[8,18.5,1.7]]
 if(car)obstacles.push([car.x,car.z,car.vehicle==='clv'?2.7:4.35])
 for(const v of Object.values(o.motors?.units||{}))obstacles.push([v.x,v.z,4])
 for(const v of o.bots||[])obstacles.push([v.x,v.z,.65])
 // A bay or a boarding ramp can block the interaction ray even when
 // there is enough room to stand. Use the same bounds as the reticle.
 const ray=new Ray(),hit=new Vector3(),end=new Vector3(aim.x,target,aim.z)
 const boxes=cards.filter(p=>!p.path&&(parking?p.id!=='rover':p.instance!==b.id)&&
  Math.hypot(p.x-aim.x,p.z-aim.z)<reach+Math.max(p.w,p.d)).map(p=>{
   const floor=p.y??height(p.x,p.z)
   return new Box3(new Vector3(p.x-p.w/2,floor,p.z-p.d/2),
    new Vector3(p.x+p.w/2,floor+p.h,p.z+p.d/2)).expandByScalar(.15)
  })
 // Test the whole projected board. A sign can fill half the screen
 // without crossing the reticle or touching the boom.
 const boards=street.filter(body=>body[3].startsWith('sign ')||body[3]==='cassettes')
 const signs=street.map(([x,z,,,shape])=>{
  const y=height(x,z)
  return new Box3(new Vector3(x-shape.w,y+shape.low,z-shape.d),
   new Vector3(x+shape.w,y+shape.high,z+shape.d)).expandByScalar(.15)
 })
 boxes.push(...signs)
 let best
 for(const delta of [0,-1.2,2,4])for(let i=0;i<32;i++){
  const a=i*Math.PI/16,r=radius+delta,x=aim.x+Math.sin(a)*r,z=aim.z+Math.cos(a)*r
  if(Math.max(Math.abs(x),Math.abs(z))>o.moon.limit)continue
  const y=height(x,z)+1.67,turn=Math.asin(side*lens/r),yaw=a+turn
  const pitch=Math.atan2(target-y,r*Math.cos(turn)),slope=Math.tan(pitch)
  const sx=Math.sin(yaw),cz=Math.cos(yaw),cos=Math.cos(pitch)
  const dx=sx*cos+side*cz,dz=cz*cos-side*sx,dy=-Math.sin(pitch)
  // A rebuilt neighbour may limit the boom. Keep a shorter view as a
  // fallback only when the full shoulder view no longer fits anywhere.
  if(obstacles.some(body=>hits(body,x,z,.66)))continue
  const clear=cam.boomRoom?.({x,y,z},dx,dy,dz,lens,fixed)??lens
  const framing=clear*5+Math.cos(a-(parking?1.2:.4))-.24*Math.abs(delta)
  if(best&&framing<=best.score||nearest(o,x,z)?.key!==k)continue
  const X=x+dx*clear,Y=y+dy*clear,Z=z+dz*clear
  ray.origin.set(X,Y,Z);ray.direction.subVectors(end,ray.origin).normalize()
  const length=ray.origin.distanceToSquared(end)
  let penalty=boxes.some(box=>box.containsPoint(ray.origin)||
   ray.intersectBox(box,hit)&&ray.origin.distanceToSquared(hit)<length)?100:0
  for(const [x,z,,,shape] of boards){
   const depth=-sx*(x-X)-cz*(z-Z)
   const across=Math.abs(cz*(x-X)-sx*(z-Z))
   const half=Math.abs(cz)*shape.w+Math.abs(sx)*shape.d
   if(depth> -1&&depth<r+clear&&across<half+Math.max(1.4,depth*(depth<5?1:.31)))penalty+=20
  }
  for(const p of decks){
   if(best&&framing-penalty<=best.score)break
   // Keep the suit off the deck and leave room for passing loads.
   if(Math.abs(p.y-y+.72)<1+p.r&&(p.x-x)**2+(p.z-z)**2<(p.r+.45)**2)penalty+=20
   const u=p.x-X,v=p.z-Z,depth=-sx*u-cz*v
   if(depth< -p.r||depth>r+clear-(parking?2:Math.min(w,d)*.35))continue
   const across=Math.abs(cz*u-sx*v)-p.r,above=Math.abs(p.y-Y-depth*slope)-p.r
   if(across<.16&&above<.16)penalty+=25
   // An obstruction near the camera matters even if the crosshair misses
   // it. Reserve a broad foreground, narrowing to the subject beyond.
   if(depth<4&&across<depth*.8&&above<depth*.48)penalty+=4-depth
  }
  const score=framing-penalty
  if(!best||score>best.score)best={score,x,z,yaw,look:pitch+shoulderTilt(lens)}
 }
 return best
}
