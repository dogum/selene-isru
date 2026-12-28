import {powerObstacles} from './authority.js'
// A program is copied at departure. Editing it cannot move a loaded vehicle.
import {running} from './circuits.js'
import {yieldRate} from './ridge.js'
export const limit=16.2
export const capacityKg=o=>limit*(o.line?.store?2:1)
export const room=o=>Math.max(0,capacityKg(o)-o.raw-[o,o.second].reduce((sum,v)=>sum+(v?.freight?v.pending||2.7:0),0))
export const depot=n=>n?{x:3,z:28}:{x:3,z:22}
export function fleet(o){
 if(o.loads==null)o.loads=Math.max(0,o.trips-(o.second?.loads||0))
 if(!o.second)o.second={route:-1,freight:0,pending:0,leg:'out',n:1,loads:0}
 return [o,o.second]
}
export function vehicle(o,n){return n?{...o.second,sites:o.sites,t:o.t}:o}
export function program(o,i,x,z){
 if(!o.sites[i]?.well||!Number.isFinite(x+z)||Math.abs(x)>175||z< -135||z>155||x*Math.sign(o.sites[i].x)<46)return false
 const f=o.sites[i],end={x:f.x,z:f.z+6},a={x:f.x<0?-35:43,z:27}
 for(const b of [a,end]){
  if(Math.hypot(b.x-x,b.z-z)<10)return false
  for(const [bx,bz,r] of [[-55,-13,14],[0,-48,20],[56,-30,11],[58,-10,10],[-31,-54,10],[32,-54,10],...powerObstacles(o),...o.buildings.filter(b=>b.site!==i).map(b=>[b.x,b.z,b.kind==='well'?4:7])]){
   const dx=x-b.x,dz=z-b.z,u=Math.min(1,Math.max(0,((bx-b.x)*dx+(bz-b.z)*dz)/(dx*dx+dz*dz)))
   if(Math.hypot(bx-b.x-u*dx,bz-b.z-u*dz)<r)return false
  }
 }
 f.via={x,z};return true
}
export function legs(v){
 if(v.route<0)return []
 const f=v.sites[v.route]
 return [depot(v.n),{x:f.x<0?-35:43,z:27},...(v.via?[v.via]:[]),{x:f.x,z:f.z+6}]
}
export function transit(v){
 if(v.route<0)return null
 const path=legs(v),ds=path.slice(1).map((p,i)=>Math.hypot(p.x-path[i].x,p.z-path[i].z))
 const length=ds.reduce((a,b)=>a+b,0)
 let d=v.freight*length,i=0
 while(i<ds.length-1&&d>ds[i])d-=ds[i++]
 const a=path[i],b=path[i+1],u=d/ds[i]
 return {x:a.x+u*(b.x-a.x),z:a.z+u*(b.z-a.z),yaw:Math.atan2(b.x-a.x,b.z-a.z)+(v.leg==='back'?Math.PI:0),length}
}
export function direct(o,n,i){
 if(!(o.manual||o.free)||!o.sites[i]?.well||!running(o,'relay'))return false
 const v=fleet(o)[n]
 if(!v)return false
 if(!v.freight&&v.leg==='out'){v.route=i;v.via=o.sites[i].via||null;v.next=null}
 else v.next=i===v.route?null:i
 v.hold=false
 return true
}
export function logistics(o,dt,record){
 for(let f of o.sites)if(f.well)f.stock=Math.min(6,f.stock+dt*yieldRate(o,f))
 if(o.route<0&&!o.second)return
 const list=fleet(o)
 for(const n of o.turn?[1,0]:[0,1]){
  const v=list[n],other=list[1-n]
  if(v.route<0)continue
  const f=o.sites[v.route],start=!v.freight&&v.leg==='out'
  v.wait=''
  if(o.noLink)v.wait='Relay offline'
  else if(v.hold)v.wait='Operator hold'
  else if(start&&v.day&&o.shadow)v.wait='Waiting for sunlight'
  else if(start&&other.freight>0&&f.x*o.sites[other.route].x>0)v.wait='Shared lane occupied'
  else if(start&&o.raw+(other.freight?other.pending||2.7:0)+2.7>capacityKg(o)+1e-7)v.wait='Store full · run press or fuel'
  if(v.wait)continue
  if(start)v.via=f.via||null
  const du=2.24*dt/transit(vehicle(o,n)).length
  if(v.leg==='out'){
   v.freight=Math.min(1,v.freight+du)
   if(v.freight<1)continue
   if(f.stock<(v.full?2.7:1.2)){v.wait='Filling bore buffer';continue}
   v.pending=Math.min(2.7,f.stock);f.stock-=v.pending;v.leg='back'
  }else{
   v.freight=Math.max(0,v.freight-du)
   if(v.freight>0)continue
   o.turn=1-n;o.trips++;v.loads=(v.loads||0)+1;o.raw+=v.pending;o.delivered+=v.pending
   o.received=n;v.pending=0;v.leg='out'
   if(v.next!=null){v.route=v.next;v.next=null}
   if(o.trips<=3)record(o,'Freight received','Crawler 0'+(n+1)+' delivered a load from '+f.name+'.')
  }
 }
}
