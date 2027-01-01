import {owns} from './vehicle-access.js'
// Runtime collision records are deliberately outside saves. Rebuild after
// construction or a line edit, never when another packet enters a belt.
import {cabinBlock} from './annex.js'
import {transit,vehicle} from './fleet.js'
import {hulls} from './camp-kit.js'
import {catalogue} from './layout.js'
import {pathOf} from './flow.js'
import * as elevation from './elevation.js'
import {navigate} from './pavement.js'
import {box,hits} from './shapes.js'
const {max,min,hypot,ceil,sin,cos,atan2}=Math
const pilots=new WeakMap(),yards=new WeakMap()
export const pilot=o=>pilots.get(o)?.eye
export function operator(o,eye,rover){
 if(o)pilots.set(o,{eye,rover})
}
export function machineShape(p){
 const {w,d,h}=catalogue[p.kind]||{w:2*(p.r||2),d:2*(p.r||2),h:4}
 return box(p.x,p.z,w,d,p.yaw||0,0,h,p.kind+' '+p.id)
}
function segment(out,e,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=hypot(dx,dz)
 if(l<.001)return
 const h=a[2]??elevation.level[e.mode],end=b[2]??elevation.level[e.mode]
 const belt=e.mode==='belt',half=belt?.16:e.mode==='pipe'?.14:.049
 if(max(h,end)+half<=0)return
 const n=ceil(l/8),yaw=atan2(-dz,dx)
 for(let i=0;i<n;i++){
  const t=(i+.5)/n,y=h+(end-h)*t
  const shape=box(a[0]+dx*t,a[1]+dz*t,l/n,belt?1.04:e.mode==='pipe'?.5:.2,yaw,y-half,y+half,e.mode,(end-h)/l)
  shape[4].raised=!belt&&max(h,end)>1.17
  out.push(shape)
 }
}
function yard(o){
 let y=yards.get(o)
 if(y&&y.rev===o.layout?.rev&&y.flow===o.flow?.rev&&y.n===o.buildings?.length&&y.argo===((o.camp?.argo??0)>=20))return y
 const lines=[],machines=[]
 for(const p of [...o.layout?.items||[],...o.buildings||[]])if(!p.starter)machines.push(machineShape(p))
 for(const e of o.flow?.links||[]){
  const nodes=e.deck||pathOf(o,e)
  for(let i=1;i<nodes.length;i++)segment(lines,e,nodes[i-1],nodes[i])
  for(const [x,z,h] of elevation.postsOf(o,e)){
   if(h>.1)lines.push(box(x,z,.22,.22,0,0,h,'support'))
  }
 }
 const fixed=[...machines,...lines]
 y={lines,machines,fixed,argo:(o.camp?.argo??0)>=20,rev:o.layout?.rev,flow:o.flow?.rev,n:o.buildings?.length,
  foot:fixed.filter(b=>b[4].raised||b[3]!=='power'&&b[3]!=='pipe'&&(b[4].high>.4||b[4].grade)),
  player:fixed.filter(b=>!b[3].startsWith('annex '))}
 if(o.camp)y.foot.push(...hulls(o.camp))
 y.routes=new Map()
 y.grid=new Map()
 for(const b of y.foot){
  const [x,z,r]=b
  for(let i=Math.floor((x-r-1)/8);i<=Math.floor((x+r+1)/8);i++){
   for(let j=Math.floor((z-r-1)/8);j<=Math.floor((z+r+1)/8);j++){
    const key=i*4096+j
    if(!y.grid.has(key))y.grid.set(key,[])
    y.grid.get(key).push(b)
   }
  }
 }
 yards.set(o,y)
 return y
}
const fleet={tanker:[6.7,2.74,3.12],hauler:[6.92,2.94,3.26],digger:[5.76,2.78,3.52],utility:[4.6,2.36,2.9]}
export function vehicleShape(v){
 const [w,d,h]=fleet[v.kind]||(v.vehicle==='clv'?[4,2.6,2.8]:[6.84,5.26,4.1])
 return box(v.x,v.z,w,d,v.yaw||0,0,h,v.kind||'rover',0,v)
}
export function movers(o,includePilot=false,includeCrawlers=true){
 const out=[]
 if(!o.camp||o.life?.morning){
  for(const v of Object.values(o.motors?.units||{}))if(owns(o,v.kind))out.push(vehicleShape(v))
  if(includeCrawlers&&o.moon)for(let i=0;i<2;i++){
   const v=i?o.second:o
   if(!owns(o,i?'crawler2':'crawler')||!(v?.route>=0)||!o.sites?.[v.route])continue
   const p=transit(vehicle(o,i))
   if(p)out.push(box(p.x,p.z,2.5,4.13,p.yaw,0,2.23,'crawler',0,v))
  }
  const g=o.civil?.pose
  if(g&&o.growth&&owns(o,'grader'))out.push(box(g.x,g.z,6.8,3.2,g.yaw||0,0,3.7,'grader',0,g))
  if(includePilot&&pilots.get(o)?.rover&&owns(o,'cruiser'))out.push(vehicleShape(pilots.get(o).rover))
 }
 if(o.growth)for(const b of o.layout.items){
  const t=b.ship?.truck
  if(t)out.push(box(t.x,t.z,1.48,2.66,t.yaw||0,0,1.66,'tender',0,t))
 }
 const add=(v,r,h,label)=>out.push(box(v.x,v.z,r*2,r*2,v.yaw||0,0,h,label,0,v))
 for(const b of o.bots||[])add(b,.38,1.46,'ORBIT')
 for(const p of o.watch?.people||[])if(!p.inside&&!p.ride)add(p,.27,1.85,'crew')
 if(includePilot&&pilot(o))add(pilot(o),.27,1.85,'pilot')
 return out
}
// Treat the camera as a small sphere and the pilot as a standing suit.
// The lower forty centimetres are within a normal step.
export function obstructed(x,z,h,all,extra,camera=false){
 for(let i=0;i<(extra?.length||0);i++){
  const b=extra[i]
  if(Math.abs(x-b[0])>b[2]+(camera?.37:.27)&&!b[3]?.annex)continue
  if(b[3]?.annex){if(cabinBlock(b[3],x,z))return true;continue}
  if(camera){
   // The operator can hop onto the belt deck. The lens must also clear
   // its moving cargo, return stringers, steep joints and pier caps.
   const belt=b[3]==='belt',support=b[3]==='support'
   if(hits(b,x,z,support?.37:.24,h-(belt?.39:.04),h+(belt?.52:.36)))return true
  }else if(hits(b,x,z,.27,max(h,.4),h+1.85))return true
 }
 return false
}
export const solidBodies=(o,{linesOnly=false}={})=>[...yard(o)[linesOnly?'lines':'player'],...movers(o)]
export const yardBodies=o=>yard(o).foot
function occupied(y,x,z,r){
 const near=r>1?y.foot:y.grid.get(Math.floor(x/8)*4096+Math.floor(z/8))
 for(let i=0;i<(near?.length||0);i++)if(hits(near[i],x,z,r))return true
 return false
}
export function clearPoint(o,at,r=.27){
 const y=yard(o)
 for(let d=0;d<=12;d+=.5)for(let i=0;i<(d?24:1);i++){
  const x=at.x+d*sin(i*Math.PI/12),z=at.z+d*cos(i*Math.PI/12)
  if(!occupied(y,x,z,r))return {x,z}
 }
 return null
}
export function canMove(o,actor,x,z,r=.27){
 if(occupied(yard(o),x,z,r))return false
 for(const b of movers(o,true))if(b[4].actor!==actor&&hits(b,x,z,r)){
  if((actor.x-b[0])**2+(actor.z-b[1])**2>=(x-b[0])**2+(z-b[1])**2)return false
 }
 return true
}
export function walkRoute(o,from,to,r=.27,avoid=false){
 const y=yard(o)
 const key=avoid?null:[from.x,from.z,to.x,to.z,r].join(',')
 if(key&&y.routes.has(key))return y.routes.get(key)?.slice()||null
 const traffic=avoid?movers(o,true).filter(b=>b[4].actor!==from):[]
 const route=navigate(y,from,to,r,o.moon?.limit??215,traffic)
 if(key){
  if(y.routes.size>384)y.routes.clear()
  y.routes.set(key,route)
 }
 return route?.slice()||null
}
// Vehicle look-ahead can span hundreds of metres, but neighbouring
// frames almost always query the same short list. Bucket both ends of
// the sweep. The six-metre allowance exceeds every chassis turning disk.
export function sweepGrid(o){
 const y=yard(o)
 if(y.sweep)return y.sweep
 const groups=new Map()
 return y.sweep=(x,z,u=x,v=z)=>{
  const a=Math.floor(min(x,u)/16),b=Math.floor(max(x,u)/16)
  const c=Math.floor(min(z,v)/16),d=Math.floor(max(z,v)/16)
  const key=((a*4096+b)*4096+c)*4096+d
  let local=groups.get(key)
  if(local)return local
  local=[]
  const left=a*16-6,right=b*16+22,front=c*16-6,back=d*16+22
  for(const body of y.foot){
   const [X,Z,r]=body
   if(X+r>=left&&X-r<=right&&Z+r>=front&&Z-r<=back)local.push(body)
  }
  if(groups.size>4096)groups.clear()
  groups.set(key,local)
  return local
 }
}
