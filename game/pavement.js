// A shared, lazily surveyed walking grid. Cache the clear edges rather
// than paths around moving people. Re-survey when the yard changes.
import {hits} from './shapes.js'
const {abs,max,ceil,hypot,round,floor}=Math
const point=(x,z)=>4097*x+z
function push(heap,item){
 let i=heap.length
 while(i){
  const j=(i-1)>>1
  if(heap[j].rank<item.rank)break
  heap[i]=heap[j];i=j
 }
 heap[i]=item
}
function pop(heap){
 const top=heap[0],item=heap.pop()
 if(heap.length){
  let i=0
  while(i*2+1<heap.length){
   let j=i*2+1
   if(j+1<heap.length&&heap[j+1].rank<heap[j].rank)j++
   if(item.rank<=heap[j].rank)break
   heap[i]=heap[j];i=j
  }
  heap[i]=item
 }
 return top
}
const directions=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]
export function navigate(yard,start,goal,r,limit,moving=[]){
 const {grid}=yard
 yard.edges??=new Map()
 if(!yard.edges.has(r))yard.edges.set(r,new Map())
 const edges=yard.edges.get(r)
 const outside=(x,z)=>max(abs(x),abs(z))>limit
 function fixed(x,z){
  if(outside(x,z))return true
  const local=grid.get(floor(x/8)*4096+floor(z/8))
  for(let i=0;i<(local?.length||0);i++)if(hits(local[i],x,z,r+.055,.30)){
   // A save made beside a ramp can be inside the extra planning margin.
   // Use exact clearance until the operator has stepped away from it.
   if((x-start.x)**2+(z-start.z)**2<.65**2&&hits(local[i],start.x,start.z,r+.055,.30)&&!hits(local[i],x,z,r-.018,.4))continue
   return true
  }
  return false
 }
 const free=(x,z)=>!moving.some(b=>{
  if(!hits(b,x,z,r+.035))return false
  // While yielding at a close encounter the wider planning clearance
  // may already contain our neighbour. Keep the direction of escape.
  return !hits(b,start.x,start.z,r+.035)||
   (x-b[0])**2+(z-b[1])**2<(start.x-b[0])**2+(start.z-b[1])**2
 })
 function clear(a,x,z,check=true){
  const u=x-a.x,v=z-a.z,n=ceil(hypot(u,v)*8)
  if(a.x===start.x&&a.z===start.z&&n){
   for(let i=1;i<8;i++)if(fixed(a.x+u*i/(8*n),a.z+v*i/(8*n)))return false
  }
  for(let i=n;i>0;i--){
   const X=a.x+u*i/n,Z=a.z+v*i/n
   if(check&&fixed(X,Z)||moving.length&&!free(X,Z))return false
  }
  return true
 }
 const {x:X,z:Z}=goal
 const direct=!fixed(X,Z)&&free(X,Z)
 if(direct&&clear(start,X,Z))return [[X,Z]]
 const root={x:start.x,z:start.z,cost:0,rank:0,key:null}
 const open=[root],costs=new Map()
 // A cargo port sits on the face of a machine, often behind another
 // belt. Prefer the closest reachable face, even across a closed loop.
 const machine=yard.machines.find(b=>b[0]===X&&b[1]===Z)
 const range=machine?machine[2]+2:direct?.01:3.2
 let end=null,best=range,timeout=Infinity
 for(let i=0;i<10000&&open.length&&i<timeout;i++){
  let a=pop(open)
  if(a.cost>costs.get(a.key))continue
  const d=hypot(a.x-X,a.z-Z)
  if(direct&&d<2&&clear(a,X,Z)){end={x:X,z:Z,prev:a};break}
  if(!direct&&d<best){
   end=a;best=d
   if(i>0)timeout=Math.min(timeout,i+42)
  }
  const code=a.key,known=edges.get(code)||0
  let mask=known
  for(let j=0;j<8;j++){
   const [u,v]=directions[j],x=round(a.x)+u,z=round(a.z)+v,key=point(x,z)
   const bit=1<<j,blocked=bit<<8
   if(known&blocked)continue
   const cost=a.cost+(code===null?hypot(x-a.x,z-a.z):j<4?1:Math.SQRT2)
   if(cost>=(costs.get(key)??Infinity))continue
   if(!(known&bit)){
    // Test the edge against permanent equipment only, so a truck
    // that leaves the area does not permanently close the crossing.
    if(moving.length){
     if(!clear(a,x,z))continue
    }else if(!clear(a,x,z)){mask|=blocked;continue}
    else mask|=bit
   }else if(moving.length&&!clear(a,x,z,false))continue
   costs.set(key,cost)
   push(open,{x,z,key,prev:a,cost,rank:cost+1.17*hypot(x-X,z-Z)})
  }
  if(code!==null&&mask!==known)edges.set(code,mask)
 }
 if(!end)return null
 // Keep long straight spans and a minimum number of wheel turns.
 const route=[[end.x,end.z]]
 for(let a=end.prev;a?.prev;a=a.prev){
  if(!clear(a.prev,...route[0]))route.unshift([a.x,a.z])
 }
 return route
}
