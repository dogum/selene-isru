// [x,z,rise] is a signed offset above the local survey datum. A two-number
// control point is an older surface bend. Keep user stakes separate from
// automatic ramps so a new foundation can be bypassed without editing them.
import {nodes,ports,links} from './flow.js'
import {catalogue,allBuildings} from './layout.js'
import {streetPlan} from './streets.js'

export const level={belt:.71,pipe:.237,power:.061}
// A rail sits at ±.441 with a 41.5 mm cap outside that. Allow a
// metre-wide service slot between adjacent machines in existing saves.
const half={belt:.483,pipe:.25,power:.10}
const clearance=mode=>mode==='belt'?.494:half[mode]+.037
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const raise=(p,h)=>[p[0],p[1],p[2]??h]

// Enter and leave an oriented rectangle in local coordinates. Include the
// deck width so shallow angles, parallel decks and corner clips count.
function clip(a,b,x,z,c,s,w,d){
 const X=a[0]-x,Z=a[1]-z,dx=b[0]-a[0],dz=b[1]-a[1]
 const u=c*X+s*Z,v=c*Z-s*X,du=c*dx+s*dz,dv=c*dz-s*dx
 let first=0,last=1
 if(Math.abs(du)<1e-8){if(Math.abs(u)>w)return}
 else{
  const l=(-w-u)/du,h=(w-u)/du
  first=Math.max(first,Math.min(l,h));last=Math.min(last,Math.max(l,h))
  if(first>last)return
 }
 if(Math.abs(dv)<1e-8){if(Math.abs(v)>d)return}
 else{
  const l=(-d-v)/dv,h=(d-v)/dv
  first=Math.max(first,Math.min(l,h));last=Math.min(last,Math.max(l,h))
 }
 if(first<=last)return [first,last]
}
function across(a,b,p,q,gap){
 const dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz)
 if(!len)return
 return clip(a,b,(p[0]+q[0])/2,(p[1]+q[1])/2,dx/len,dz/len,len/2+gap,gap)
}
const corners=(b,r)=>[(b.w||catalogue[b.kind]?.w||5)/2+r,(b.d||catalogue[b.kind]?.d||4)/2+r]
// Bores have no flow ports, but their casings still occupy the ground.
const foundations=new WeakMap()
function cases(o){
 const all=nodes(o)
 if(!foundations.has(all)){
  const list=[...all,...allBuildings(o).filter(n=>n.kind==='well')]
  if(o.growth&&o.camp.rack)list.push({id:'ORBIT docks',x:o.camp.rack[0]+1.4,z:o.camp.rack[1]+.25,w:5.6,d:2.2})
  if(o.camp?.courier)list.push({...o.camp.courier,id:'courier',w:16,d:16})
  foundations.set(all,list)
 }
 return foundations.get(all)
}
const surveys=new WeakMap()
function surveyCases(all,mode){
 let pair=surveys.get(all)
 if(!pair){pair={};surveys.set(all,pair)}
 if(pair[mode])return pair[mode]
 const boxes=[],margin=clearance(mode)
 for(const n of all){
  // Only the legacy lander's two elevated couplers have open space
  // below them. Player-placed belt and pipe skids have solid casings.
  if(n.b?.starter&&(n.kind==='pipe'||n.kind==='belt'))continue
  const [w,d]=corners(n,margin),c=Math.cos(n.yaw||0),s=-Math.sin(n.yaw||0)
  const dx=Math.abs(c)*w+Math.abs(s)*d,dz=Math.abs(c)*d+Math.abs(s)*w
  boxes.push({id:n.id,x:n.x,z:n.z,c,s,w,d,x0:n.x-dx,x1:n.x+dx,z0:n.z-dz,z1:n.z+dz})
 }
 // Find the first case, not the first machine placed. The broad phase is
 // important when laying long lines across several hundred buildings.
 function block(p,q,except,other,list=boxes){
  const loX=Math.min(p[0],q[0]),hiX=Math.max(p[0],q[0])
  const loZ=Math.min(p[1],q[1]),hiZ=Math.max(p[1],q[1])
  let hit,near=Infinity
  for(const b of list){
   if(b.x0>hiX||b.x1<loX||b.z0>hiZ||b.z1<loZ||b.id===except||b.id===other)continue
   const cut=clip(p,q,b.x,b.z,b.c,b.s,b.w,b.d)
   if(cut&&cut[0]<near){near=cut[0];hit=b}
  }
  return hit
 }
 return pair[mode]={boxes,block}
}
// Keep the right of way clear. A short crossing needs a sleeve, running
// down the middle of a street costs much more than using its verge.
function rightsOfWay(o,mode,from,to,older){
 const runs=[]
 function run(a,b,gap,road){
  if(dist(a,b)<.003)return
  runs.push({a,b,gap,road,x0:Math.min(a[0],b[0])-gap,x1:Math.max(a[0],b[0])+gap,
   z0:Math.min(a[1],b[1])-gap,z1:Math.max(a[1],b[1])+gap})
 }
 for(const {a,b,width} of streetPlan(o))run(a,b,width/2+half[mode]+.18,true)
 // Keep the crawler's turning apron open from both dock positions
 // around the cold store and from the road head to the ice face.
 if(o.visit?.avenues){
  run([948,0],[951,-18],4.5+half[mode],true)
  run([951,-18],[960,-18],4.5+half[mode],true)
  for(const path of [[[3,28],[3,22],[16,21],[16,3],[22,0]],[[948,0],[955,-10]]]){
   for(let i=1;i<path.length;i++)run(path[i-1],path[i],3.5+half[mode],true)
  }
 }
 for(const road of o.civil?.roads||[]){
  for(let i=1;i<road.track.length;i++){
   const p=road.track[i-1],q=road.track[i]
   run([p.x,p.z],[q.x,q.z],(road.radius??2)+half[mode]+.18,true)
  }
 }
 if(mode!=='power')for(const line of older){
  if(line.mode!==mode||!line.deck)continue
  // A common infeed or output can use the same trunk.
  if(from&&line.from===from||to&&line.to===to)continue
  for(let i=1;i<line.deck.length;i++){
   const p=line.deck[i-1],q=line.deck[i]
   if(Math.min(p[2],q[2])>1.86||Math.max(p[2],q[2])<0)continue
   run(p,q,half[mode]*2+.14,false)
  }
 }
 return runs
}
function crossings(a,b,runs,visit){
 const x0=Math.min(a[0],b[0]),x1=Math.max(a[0],b[0]),z0=Math.min(a[1],b[1]),z1=Math.max(a[1],b[1])
 for(const r of runs){
  if(r.x0>x1||r.x1<x0||r.z0>z1||r.z1<z0)continue
  const range=across(a,b,r.a,r.b,r.gap)
  if(range)visit(r,range)
 }
}
// In a busy district a good path may need more than two bends. Search
// orthogonal lanes at belt spacing. Keep both arrival directions at a
// corner, so the price of a turn doesn't depend on expansion order.
function streets(a,b,{block,boxes},h,runs){
 const axis=(i)=>{
  const lo=Math.min(a[i],b[i])-9,hi=Math.max(a[i],b[i])+9
  const ticks=[a[i]]
  if(Math.abs(a[i]-b[i])>.005)ticks.push(b[i])
  for(let x=Math.ceil(lo/1.37);x*1.37<=hi;x++){
   if(Math.min(Math.abs(x*1.37-a[i]),Math.abs(x*1.37-b[i]))>.2)ticks.push(x*1.37)
  }
  return ticks.sort((x,y)=>x-y)
 }
 const X=axis(0),Z=axis(1),w=X.length
 if(w*Z.length>14000)return
 const goal=(u,v)=>Math.abs(X[u]-b[0])+Math.abs(Z[v]-b[1])
 const step=Array.from({length:Z.length},(_,j)=>runs.filter(r=>Z[j]>=r.z0&&Z[j]<=r.z1))
 const column=X.map(x=>runs.filter(r=>x>=r.x0&&x<=r.x1))
 const horizontal=Z.map(z=>boxes.filter(r=>z>=r.z0&&z<=r.z1))
 const vertical=X.map(x=>boxes.filter(r=>x>=r.x0&&x<=r.x1))
 const costs=new Float64Array(2*w*Z.length).fill(Infinity)
 const open=[]
 function push(u,v,prev,dir){
  const index=(u+v*w)*2+dir
  const p=[X[u],Z[v],h]
  let cost=0
  if(prev){
   cost=prev.cost+dist(prev.p,p)+(prev.dir===dir?0:2.9)
   if(cost>=costs[index]||block(prev.p,p,null,null,dir?vertical[u]:horizontal[v]))return
   cost+=penalty(prev.p,p,dir?column[u]:step[v])
  }
  if(cost>=costs[index])return
  costs[index]=cost
  const node={u,v,p,dir,cost,index,prev,score:cost+goal(u,v)}
  let pos=open.length
  while(pos){
   const parent=(pos-1)>>1
   if(open[parent].score<=node.score)break
   open[pos]=open[parent];pos=parent
  }
  open[pos]=node
 }
 for(const dir of [0,1])push(X.indexOf(a[0]),Z.indexOf(a[1]),null,dir)
 while(open.length){
  const node=open[0],last=open.pop()
  if(open.length){
   let i=0
   while(i*2+1<open.length){
    let j=i*2+1
    if(j+1<open.length&&open[j+1].score<open[j].score)j++
    if(last.score<=open[j].score)break
    open[i]=open[j];i=j
   }
   open[i]=last
  }
  const {u,v,cost,index}=node
  if(cost>costs[index])continue
  if(goal(u,v)<.01){
   const via=[]
   for(let n=node;n.prev?.prev;n=n.prev)if(n.dir!==n.prev.dir)via.unshift(n.prev.p)
   return via
  }
  if(u>0)push(u-1,v,node,0)
  if(v>0)push(u,v-1,node,1)
  if(u+1<w)push(u+1,v,node,0)
  if(v+1<Z.length)push(u,v+1,node,1)
 }
}
function penalty(a,b,runs,lanes){
 const len=dist(a,b)
 let price=0
 crossings(a,b,runs,(r,[lo,hi])=>{
  lanes?.add(r)
  const along=Math.abs((b[0]-a[0])*(r.a[0]-r.b[0])+(b[1]-a[1])*(r.a[1]-r.b[1]))
  price+=(hi-lo)*len*(along>.7*len*dist(r.a,r.b)?5:.48)
 })
 return price
}
// Two right-angle runs first. Extend the search to the edges of blocked
// cases and parallel street lanes only when there's something in the way.
function dogleg(a,b,context,h,runs){
 const {block}=context
 // Beyond the streets a diagonal over open ground saves substantial
 // travel time on the long-haul conveyors in older colonies.
 if(dist(a,b)>100&&Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])>1.25*dist(a,b))
  return aroundCases(a,b,block,h,new Set())
 let best
 const checked=new Set(),lanes=new Set()
 function tryRun(...via){
  const path=[a,...via,b]
  let cost=via.length*.8
  for(let i=1;i<path.length;i++){
   const p=path[i-1],q=path[i],len=dist(p,q)
   if(len<.005)continue
   const hit=block(p,q)
   if(hit){checked.add(hit);return}
   cost+=len+penalty(p,q,runs,lanes)
  }
  if(!best||cost<best.cost)best={via,cost}
 }
 if(dist(a,b)<1.8||Math.abs(a[0]-b[0])<.01||Math.abs(a[1]-b[1])<.01)tryRun()
 else{
  tryRun([a[0],b[1],h])
  tryRun([b[0],a[1],h])
 }
 if(best&&!lanes.size)return best.via
 const X=new Set(),Z=new Set()
 for(const k of [...checked,...lanes]){
  if(k.a&&Math.abs(k.a[0]-k.b[0])>.1&&Math.abs(k.a[1]-k.b[1])>.1)continue
  if(!k.a||Math.abs(k.a[0]-k.b[0])<.1){X.add(k.x0-.15);X.add(k.x1+.15)}
  if(!k.a||Math.abs(k.a[1]-k.b[1])<.1){Z.add(k.z0-.15);Z.add(k.z1+.15)}
 }
 for(const x of X)tryRun([x,a[1],h],[x,b[1],h])
 for(const z of Z)tryRun([a[0],z,h],[b[0],z,h])
 if(h===level.belt&&(!best||best.cost>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+11)){
  const via=streets(a,b,context,h,runs)
  if(via)tryRun(...via)
 }
 if(best)return best.via
 return aroundCases(a,b,block,h,checked)
}
function aroundCases(a,b,block,h,checked){
 if(!block(a,b))return []
 // Expand only corners of cases that actually get in the way. Test new
 // corners against every reachable predecessor, including closed ones.
 const start={p:a,cost:0},open=[start],closed=[],corners=[],seen=new Set()
 const goal={p:b,cost:Infinity}
 function join(u,v){
  const cost=u.cost+dist(u.p,v.p)
  if(cost>=v.cost)return
  const hit=block(u.p,v.p)
  if(hit){checked.add(hit);return}
  if(!open.includes(v))open.push(v)
  v.prev=u;v.cost=cost
 }
 while(open.length){
  const score=k=>k.cost+dist(k.p,b)
  let best=0
  for(let i=1;i<open.length;i++)if(score(open[i])<score(open[best]))best=i
  const u=open.splice(best,1)[0]
  if(u===goal){
   const via=[]
   for(let k=u.prev;k!==start;k=k.prev)via.unshift(k.p)
   return via
  }
  join(u,goal)
  for(const v of corners)join(u,v)
  closed.push(u)
  for(const k of checked){
   if(seen.has(k))continue
   seen.add(k)
   for(const x of [k.w+.003,-k.w-.003])for(const z of [k.d+.003,-k.d-.003]){
    const p=[k.x+x*k.c-z*k.s,k.z+x*k.s+z*k.c,h]
    if(block(p,p))continue
    const v={p,cost:Infinity}
    for(const node of closed)join(node,v)
    corners.push(v)
   }
  }
 }
}
// Merge crossings in distance along the whole path, including corners.
// A ramp on one segment mustn't pop back up at a bend inside the road.
function grade(path,mode,runs){
 const h=level[mode],stops=[0],cuts=[],bridge=[]
 const low=mode==='belt'?-1.06:mode==='pipe'?-.47:-.32
 const length=path.slice(1).reduce((d,b,i)=>d+dist(path[i],b),0)
 const shoulder=mode==='belt'?1.24:.62
 const ramp=mode==='belt'?2.6:.8
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],span=dist(a,b),start=stops.at(-1)
  stops.push(start+span)
  if(!span)continue
  crossings(a,b,runs,(r,[lo,hi])=>{
   const bottom=Math.min(mix(a[2],b[2],lo),mix(a[2],b[2],hi))
   if(bottom>=3.5||Math.max(a[2],b[2])<low)return
   const lift=r.road&&Math.max(a[2],b[2])>1.2
   const setback=r.road?.05:shoulder
   const l=Math.max(start+lo*span,setback),u=Math.min(start+hi*span,length-setback)
   if(l<u)(lift?bridge:cuts).push([l,u])
  })
 }
 const total=stops.at(-1)
 if(total<.005||!cuts.length&&!bridge.length)return path
 const dates=new Set(stops),zones=[]
 function merge(list,target,grade){
  list.sort((p,q)=>p[0]-q[0])
  let last=-Infinity
  for(let i=0;i<list.length;i++){
   let [lo,hi]=list[i]
   while(i+1<list.length&&list[i+1][0]<=hi+grade*1.33)hi=Math.max(hi,list[++i][1])
   const next=list[i+1]?.[0]??Infinity
   const start=Math.max(0,lo-grade,lo-.46*(lo-last)),end=Math.min(total,hi+grade,hi+.46*(next-hi))
   last=hi
   dates.add(start);dates.add(lo);dates.add(hi);dates.add(end)
   zones.push({start,lo,hi,end,target})
  }
 }
 merge(cuts,low,ramp)
 merge(bridge,3.71,5.5)
 const deck=[]
 let index=1
 for(const s of [...dates].sort((a,b)=>a-b)){
  while(stops[index]<s&&index<path.length-1)index++
  const t=clamp((s-stops[index-1])/(stops[index]-stops[index-1]||1),0,1)
  const a=path[index-1],b=path[index],p=a.map((v,i)=>mix(v,b[i],t))
  for(const {start,lo,hi,end,target} of zones){
   if(s<=start||s>=end)continue
   const ratio=s<lo?(s-start)/(lo-start):s>hi?(end-s)/(end-hi):1
   const apply=target>h?Math.max:Math.min
   p[2]=apply(p[2],mix(p[2],target,ratio))
  }
  if(!deck.length||dist(deck.at(-1),p)>.002)deck.push(p)
 }
 return deck
}
function serviceLane(o,mode,all,from,to,p,older){
 const ctx=surveyCases(all,mode),h=level[mode]
 function foot(id,port,outlet){
  const n=all.find(k=>k.id===id)
  if(!n)return port
  const yaw=n.yaw||0,dx=mode==='power'?Math.sin(yaw):Math.cos(yaw)*(outlet?1:-1)
  const dz=mode==='power'?Math.cos(yaw):-Math.sin(yaw)*(outlet?1:-1)
  for(const offset of mode==='power'?[.6,.26,.145]:mode==='pipe'?[.74,.44,.29]:[1.2,.8,.56,.5]){
   const base=[port[0]+dx*offset,port[1]+dz*offset,h]
   if(!ctx.block(port,base,id))return base
  }
  if(n.b?.starter&&(n.kind==='belt'||n.kind==='pipe')){
   // The old preassembled couplers terminate *inside* the rigid
   // neighbouring socket. Exit via the open underside instead.
   const tap=[port[0]-dx*1.2,port[1]-dz*1.2,h]
   if(!ctx.block(tap,tap))return tap
  }
 }
 // Facing machines with a short gap share a flush coupler. There is
 // no room or need for two separate shoulders between these sockets.
 if(p.length===2&&from&&to&&dist(...p)<2.3){
  if(!o.moon&&dist(...p)<1.3&&all.some(n=>n.b?.starter&&(n.id===from||n.id===to)))return p
  const apart=(id,a,b)=>{
   const n=all.find(n=>n.id===id)
   if(!n)return false
   const t=n.yaw||0,c=Math.cos(t),s=-Math.sin(t)
   const [w,d]=corners(n,-.002)
   return !clip(a,b,n.x,n.z,c,s,w,d)
  }
  if(apart(from,p[0],p[1])&&apart(to,p[1],p[0])&&!ctx.block(...p,from,to))return p
 }
 const a=foot(from,p[0],true),b=foot(to,p.at(-1),false)
 if(!a||!b)return
 const route=a===p[0]?[a]:[p[0],a]
 const runs=older?rightsOfWay(o,mode,from,to,older):[]
 // A foundation placed over a former ground stake retires just that bend.
 // Keep the original points so removing the foundation restores its route.
 for(const q of [...p.slice(1,-1).filter(t=>!ctx.block(t,t)),b]){
  const prev=route.at(-1)
  const via=older?dogleg(prev,q,ctx,h,runs):aroundCases(prev,q,ctx.block,h,new Set())
  if(!via)return
  // Hold a hand-set level around corners, including a continuous tunnel.
  if(prev[2]===q[2])for(const v of via)v[2]=prev[2]
  for(const v of [...via,q])if(dist(route.at(-1),v)>.005)route.push(v)
 }
 if(dist(b,p.at(-1))>.005)route.push(p.at(-1))
 return grade(route.length>1?route:[p[0],p.at(-1)],mode,runs)
}
export function survey(o,mode,from,to,raw,older=links(o)){
 const all=cases(o),p=raw.map(q=>raise(q,level[mode]))
 const trunk=from&&to&&p.length===2&&older.find(l=>l.grounded&&l.mode===mode&&l.from===from&&l.to===to&&!l.points.length&&l.deck)
 const route=trunk?trunk.deck.map(q=>q.slice()):serviceLane(o,mode,all,from,to,p,older)
 const deck=route||p
 let length=0,peak=-Infinity
 for(let i=0;i<deck.length;i++){
  const q=deck[i],prev=deck[i-1]
  peak=Math.max(peak,q[2])
  if(i)length+=Math.hypot(dist(prev,q),q[2]-prev[2])
 }
 return {deck,length:Math.max(.2,length),peak,error:route?'':'No clear lane. Leave space beside the sockets.'}
}
export function fitLine(o,e,older=links(o)){
 const list=nodes(o)
 const end=(id,exclude)=>{
  const n=list.find(v=>v.id===id)
  if(!n)return
  const p=ports(n).find(p=>p.mode===e.mode&&p.side!==exclude)
  return p&&[p.x,p.z,p.rise]
 }
 const a=end(e.from,'in'),b=end(e.to,'out')
 if(!a||!b)return
 const profile=survey(o,e.mode,e.from,e.to,[a,...e.points,b],older)
 if(profile.error)return profile.error
 if(e.mode!=='belt')e.service=true
 e.grounded=true
 e.deck=profile.deck
 e.length=profile.length
}
// A proposed foundation can displace any run, but never seal a socket.
// Probe just the clipped lines without changing topology, charging for
// a line or doing the full street and traffic survey in the build ghost.
function cutsLine(e,n){
 if(!e.deck)return false
 const [w,d]=corners(n,clearance(e.mode)),c=Math.cos(n.yaw||0),s=-Math.sin(n.yaw||0)
 const x0=n.x-w-d,x1=n.x+w+d,z0=n.z-w-d,z1=n.z+w+d
 for(let i=1;i<e.deck.length;i++){
  const a=e.deck[i-1],b=e.deck[i]
  if(a[0]<x0&&b[0]<x0||a[0]>x1&&b[0]>x1||a[1]<z0&&b[1]<z0||a[1]>z1&&b[1]>z1)continue
  if(clip(a,b,n.x,n.z,c,s,w,d))return true
 }
 return false
}
export function sealsPort(o,n){
 let proposed
 for(const e of links(o))if(cutsLine(e,n)){
  proposed??=[...cases(o),{...n,id:Symbol('foundation')}]
  const p=[e.deck[0],...e.points.map(q=>raise(q,level[e.mode])),e.deck.at(-1)]
  if(!serviceLane(o,e.mode,proposed,e.from,e.to,p,null))return true
 }
 return false
}
export function fitNetwork(o,added){
 if(!o?.flow)return
 const earlier=[]
 for(const e of links(o)){
  // Old surveys stay exactly as saved until the owner approves a tidy.
  // When building, only disturb a legacy run hit by the new foundation.
  if(!e.deck||(!added?e.grounded:e.from===added.id||e.to===added.id||cutsLine(e,added)))fitLine(o,e,earlier)
  earlier.push(e)
 }
 o.flow.rev++
}

// Only height stakes are player instructions. Old automatic arches were
// stored on deck, not in points. Preserve all cargo and manual spans.
export function groundUtilities(o){
 const earlier=[]
 let changed=false
 for(const e of links(o)){
  if(e.mode!=='belt'&&!e.service){
   if(!e.deck||!e.points.some(p=>p.length===3)){
    fitLine(o,e,earlier);changed=true
   }
   e.service=true
  }
  earlier.push(e)
 }
 if(changed)o.flow.rev++
 return changed
}

// The chapter-two EVA hose predates directed transport and still has a
// latch and its own sockets. Share the survey between both water models.
export function waterCourse(o,b){
 const yaw=b.yaw||0
 const first=[b.x-2.129*Math.sin(yaw),b.z-2.129*Math.cos(yaw)]
 const raw=[first,...(b.pipe||[]),[7,-1.11]].map(([x,z])=>[x,z,level.pipe])
 const lane=serviceLane(o,'pipe',nodes(o),null,null,raw,[])||raw
 return lane.map(([x,z,h])=>[x,z,h<0?h:.084])
}

// Single source for renderer, collisions and survey. The machine takes
// the load at the socket. Mount all other turns, and put piers every
// four metres along the rails, clear of the roadway and the lower belt.
export function postsOf(o,e){
 const deck=e.deck,posts=[]
 if(!deck||e.mode!=='belt'&&!deck.some(p=>p[2]>1.17))return posts
 const raised=deck.some(p=>p[2]>1.17)
 const runs=raised?rightsOfWay(o,'belt',null,null,links(o).filter(l=>l!==e)):[]
 const mount=p=>{
  if(p[2]<(e.mode==='belt'?.33:1.17))return
  let blocked=false
  if(p[2]>1.17)crossings(p,p,runs,()=>{blocked=true})
  if(!blocked)posts.push(p)
 }
 for(let i=1;i<deck.length;i++){
  const a=deck[i-1],b=deck[i],step=Math.ceil(dist(a,b)/4)
  if(i>1)mount(a)
  for(let j=1;j<step;j++)mount(a.map((v,k)=>mix(v,b[k],j/step)))
 }
 return posts
}

// Treat the proposed set as one transaction. Build against immutable
// player bends first, never rewrite their path, packets, tier or receipt.
export function tidyPreview(o){
 const earlier=links(o).filter(e=>e.points.length)
 const manual=earlier.length,changes=[]
 let peak=0,blocked=0
 for(const e of links(o)){
  if(e.points.length)continue
  const trial={...e}
  if(fitLine(o,trial,earlier)||!trial.deck){
   blocked++;earlier.push(e);continue
  }
  earlier.push(trial)
  const {id,mode,from,to,item,deck,length}=trial
  if(e.deck&&e.deck.length===deck.length&&deck.every((p,i)=>p.every((v,j)=>Math.abs(e.deck[i][j]-v)<1e-6)))continue
  changes.push({id,mode,from,to,item,deck,length,before:e.deck||[],oldLength:e.length})
  for(const p of deck)peak=Math.max(peak,p[2])
 }
 return {changes,manual,peak,blocked,revision:o.flow?.rev,layout:o.layout?.rev,civil:o.civil?.rev}
}
export function tidyApply(o,plan){
 if(!plan?.changes.length||plan.revision!==o.flow?.rev||plan.layout!==o.layout?.rev||plan.civil!==o.civil?.rev)return false
 const byId=new Map(links(o).map(e=>[e.id,e]))
 if(plan.changes.some(c=>byId.get(c.id)?.points.length!==0))return false
 for(const c of plan.changes){
  const e=byId.get(c.id)
  e.deck=c.deck.map(p=>p.slice());e.length=c.length
  e.grounded=true
  if(e.mode!=='belt')e.service=true
 }
 o.flow.rev++
 return true
}

// Test every segment against the same full width clearance used by the
// route planner, including roofs. Only the socket stubs touch a casing.
export function routeAudit(o,mounts=postsOf){
 const faults=[],all=cases(o)
 for(const e of links(o)){
  const deck=e.deck
  if(!deck?.length){faults.push(e.id+' has no survey');continue}
  const posts=mounts(o,e)
  const {block}=surveyCases(all,e.mode)
  const roads=rightsOfWay(o,e.mode,e.from,e.to,[])
  for(let i=1;i<deck.length;i++){
   const a=deck[i-1],b=deck[i],len=dist(a,b)
   const stub=half[e.mode]+.04
   const hit=block(a,b,dist(a,deck[0])<=stub?e.from:null,dist(b,deck.at(-1))<=stub?e.to:null)
   if(hit)faults.push(e.id+' crosses '+hit.id+' at section '+i)
   if(Math.max(a[2],b[2])>3.72)faults.push(e.id+' above bridge level')
   crossings(a,b,roads,(r,[lo,hi])=>{
    const l=mix(a[2],b[2],lo),h=mix(a[2],b[2],hi)
    if(Math.max(l,h)>.01&&Math.min(l,h)<3.49)faults.push(e.id+' inside road at section '+i)
   })
   if(e.mode!=='belt'&&a[2]<=1.17&&b[2]<=1.17)continue
   for(let j=0;j<=Math.ceil(len);j++){
    const p=a.map((v,k)=>mix(v,b[k],j/(Math.ceil(len)||1)))
    if(p[2]<(e.mode==='belt'?.34:1.18))continue
    const reach=p[2]>1.17?8:3
    if(dist(p,deck[0])>reach&&dist(p,deck.at(-1))>reach&&!posts.some(q=>dist(p,q)<=reach)){
     faults.push(e.id+' unsupported section '+i);break
    }
   }
  }
 }
 return faults
}
