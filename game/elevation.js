// [x,z,rise] is a signed offset above the local survey datum. A two-number
// control point is an older surface bend. Keep user stakes separate from
// automatic ramps so a new foundation can be spanned without editing them.
import {nodes,ports,links} from './flow.js'
import {catalogue} from './layout.js'

export const level={belt:.71,pipe:.237,power:.061}
const half={belt:.52,pipe:.25,power:.10}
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
// Leave end machines on the outside of the casing. An input facing away
// from its supplier gets an elbow around the nearer edge of its chassis.
function elbow(b,p,q,r){
 if(!b||!p)return []
 const yaw=b.yaw||0,c=Math.cos(yaw),s=Math.sin(yaw)
 const local=([x,z])=>[(x-b.x)*c-(z-b.z)*s,(z-b.z)*c+(x-b.x)*s]
 const [u,v]=local(p),[x,z]=local(q),[w,d]=corners(b,r)
 const side=Math.abs(u)>Math.abs(v)?0:1
 const face=Math.sign(side?v:u)||1,back=side?d:w,width=side?w:d
 const along=(side?z:x)*face,across=side?x:z
 if(along>=back||dist(p,q)<r*2)return []
 const to=(a,bend)=>{
  const xx=side?bend:face*a,zz=side?face*a:bend
  return [b.x+xx*c+zz*s,b.z+zz*c-xx*s,p[2]]
 }
 const path=[to(back,side?u:v)]
 const edge=across>=0?width:-width
 if(along<back-.01)path.push(to(back,edge))
 if(Math.abs(across)<width&&along<=-back)path.push(to(-back,edge))
 return path
}
const high=(p,q)=>Math.max(p[2],q[2])
function span(a,b,ctx,out){
 const {o,mode,from,to,all,older}=ctx,len=dist(a,b),r=half[mode]
 if(len<.005){out.push(b);return}
 const limits=[]
 const bridge=(interval,h)=>{
  if(!interval)return
  const [i,j]=interval
  const base=Math.min(mix(a[2],b[2],i),mix(a[2],b[2],j))
  if(h<=base||high(a,b)<-.75)return
  limits.push([i*len,j*len,h])
 }
 const minX=Math.min(a[0],b[0])-r,maxX=Math.max(a[0],b[0])+r
 const minZ=Math.min(a[1],b[1])-r,maxZ=Math.max(a[1],b[1])+r
 for(const n of all){
  if(n.id===from||n.id===to)continue
  const [w,d]=corners(n,r+.19)
  if(n.x+w+d<minX||n.x-w-d>maxX||n.z+w+d<minZ||n.z-w-d>maxZ)continue
  const yaw=n.yaw||0
  const interval=clip(a,b,n.x,n.z,Math.cos(yaw),-Math.sin(yaw),w,d)
  if(!interval)continue
  const roof=n.h||catalogue[n.kind]?.h||(n.kind==='hub'?5.9:4.2)
  bridge(interval,roof+.8)
 }
 for(const road of o.civil?.roads||[]){
  for(let i=1;i<road.track.length;i++){
   const p=road.track[i-1],q=road.track[i]
   bridge(across(a,b,[p.x,p.z],[q.x,q.z],(road.radius??2)+r+.48),5.8)
  }
 }
 for(const line of older){
  if(!line.deck)continue
  // Shared ports may bundle cables and tapped branches use the original
  // trunk. Away from their junction the normal clearance rule applies.
  const common=from===line.from||from===line.to||to===line.from||to===line.to
  if(common&&mode==='power'&&line.mode==='power')continue
  const gap=r+half[line.mode]+.14
  const clearance=mode==='belt'||line.mode==='belt'?1.05:mode==='pipe'||line.mode==='pipe'?.58:.33
  for(let i=1;i<line.deck.length;i++){
   const p=line.deck[i-1],q=line.deck[i]
   if(Math.max(p[0],q[0])+gap<minX||Math.min(p[0],q[0])-gap>maxX||
      Math.max(p[1],q[1])+gap<minZ||Math.min(p[1],q[1])-gap>maxZ)continue
   const cut=across(a,b,p,q,gap)
   if(!cut)continue
   if(common&&(dist(a,p)<.03||dist(a,q)<.03||dist(b,p)<.03||dist(b,q)<.03))continue
   const back=across(p,q,a,b,gap)
   if(!back)continue
   const y0=mix(p[2],q[2],back[0]),y1=mix(p[2],q[2],back[1])
   if(mode==='belt'&&line.mode!=='belt'&&Math.max(y0,y1)<.25)continue
   if(Math.min(y0,y1)>=high(a,b)+clearance)continue
   bridge(cut,Math.max(y0,y1)+clearance)
  }
 }
 for(const limit of limits)ctx.lifts.push(limit.map((v,i)=>i===2?v:v+ctx.length))
 ctx.length+=len
 ctx.run.push(ctx.length)
 out.push(b)
}

// A crossing creates two shoulders, a level deck, and grades on each side.
// Closely spaced crossings share the upper envelope. Endpoint height always
// matches the machine socket even if the first rise needs a vertical lift.
function buildDeck(raw,ctx){
 const path=[raw[0]]
 for(let i=1;i<raw.length;i++)if(dist(raw[i-1],raw[i])>.005)span(raw[i-1],raw[i],ctx,path)
 const {run,length,lifts}=ctx
 if(!length)return [raw[0],raw.at(-1)]
 if(!lifts.length)return path
 const slope=ctx.mode==='belt'?.56:1.05
 const dates=new Set(run)
 for(const [a,b,h] of lifts){
  dates.add(a);dates.add(b)
  dates.add(Math.max(0,a-h/slope))
  dates.add(Math.min(length,b+h/slope))
 }
 const deck=[]
 let index=1
 for(const s of [...dates].sort((a,b)=>a-b)){
  while(run[index]<s&&index<path.length-1)index++
  const t=clamp((s-run[index-1])/(run[index]-run[index-1]),0,1)
  const a=path[index-1],b=path[index]
  const p=[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
  for(const [u,v,h] of lifts){
   const grade=Math.max(0,u-s,s-v)*slope
   let elevation=h-grade
   if(s<u&&u>0)elevation=Math.min(elevation,mix(path[0][2],h,s/u))
   if(s>v&&v<length)elevation=Math.min(elevation,mix(path.at(-1)[2],h,(length-s)/(length-v)))
   p[2]=Math.max(p[2],elevation)
  }
  if(!s||s===length)p[2]=!s?path[0][2]:path.at(-1)[2]
  const prev=deck.at(-1)
  if(prev&&dist(prev,p)<.003)continue
  deck.push(p)
 }
 return deck
}
// Power and fluids run in surface service lanes. The sleeves cross below
// traffic. Belts retain the grade solver above, as do raised user stakes.
// Socket offsets stay local even when a machine is turned on its foundation.
const surveys=new WeakMap()
function surveyCases(all,mode){
 let pair=surveys.get(all)
 if(!pair){pair={};surveys.set(all,pair)}
 if(pair[mode])return pair[mode]
 const boxes=[],margin=half[mode]+.037
 for(const n of all){
  // The landed pipe and belt have an open undercroft.
  if(n.kind==='pipe'||n.kind==='belt')continue
  const [w,d]=corners(n,margin),c=Math.cos(n.yaw||0),s=-Math.sin(n.yaw||0)
  const dx=Math.abs(c)*w+Math.abs(s)*d,dz=Math.abs(c)*d+Math.abs(s)*w
  boxes.push({id:n.id,x:n.x,z:n.z,c,s,w,d,x0:n.x-dx,x1:n.x+dx,z0:n.z-dz,z1:n.z+dz})
 }
 // Find the first case, not the first machine placed. The broad phase is
 // important when laying long lines across several hundred buildings.
 function block(p,q,except){
  const loX=Math.min(p[0],q[0]),hiX=Math.max(p[0],q[0])
  const loZ=Math.min(p[1],q[1]),hiZ=Math.max(p[1],q[1])
  let hit,near=Infinity
  for(const b of boxes){
   if(b.x0>hiX||b.x1<loX||b.z0>hiZ||b.z1<loZ||b.id===except)continue
   const cut=clip(p,q,b.x,b.z,b.c,b.s,b.w,b.d)
   if(cut&&cut[0]<near){near=cut[0];hit=b}
  }
  return hit
 }
 return pair[mode]={boxes,block}
}
// First try the two right-angle runs and a continuous lane along the
// blocked side. If the easy lanes fail, walk visible corners of rotated
// cases in increasing distance + remaining distance order.
function dogleg(a,b,{block},h){
 const options=[],checked=new Set()
 function tryRun(...via){
  const path=[a,...via,b]
  let len=0
  for(let i=1;i<path.length;i++){
   const hit=block(path[i-1],path[i])
   if(hit){checked.add(hit);return}
   len+=dist(path[i-1],path[i])
  }
  options.push({via,len})
 }
 if(dist(a,b)<1.8||a[0]===b[0]||a[1]===b[1]){
  if(!block(a,b))return []
 }
 tryRun([a[0],b[1],h])
 tryRun([b[0],a[1],h])
 if(options.length)return options[0].via
 for(const k of [...checked]){
  for(const x of [k.x0-.15,k.x1+.15])tryRun([x,a[1],h],[x,b[1],h])
  for(const z of [k.z0-.15,k.z1+.15])tryRun([a[0],z,h],[b[0],z,h])
 }
 if(options.length)return options.sort((u,v)=>u.len-v.len)[0].via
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
   for(const x of [k.w+.014,-k.w-.014])for(const z of [k.d+.014,-k.d-.014]){
    const p=[k.x+x*k.c-z*k.s,k.z+x*k.s+z*k.c,h]
    if(block(p,p))continue
    const v={p,cost:Infinity}
    for(const node of closed)join(node,v)
    corners.push(v)
   }
  }
 }
}
// Sink a short sleeve below a road or an older pipe, returning to grade
// immediately after the crossing. Keep the socket shoulders above ground.
function sleeve(a,b,o,mode,older,path){
 const span=dist(a,b)
 if(span<.005)return
 const cuts=[]
 function dip(p,q,r){
  const interval=across(a,b,p,q,r)
  if(interval)cuts.push(interval)
 }
 for(const road of o.civil?.roads||[])for(let i=1;i<road.track.length;i++){
  const p=road.track[i-1],q=road.track[i]
  dip([p.x,p.z],[q.x,q.z],(road.radius??2)+half[mode]+.11)
 }
 for(const line of older){
  if(line.mode!=='pipe'||!line.deck)continue
  for(let i=1;i<line.deck.length;i++){
   const p=line.deck[i-1],q=line.deck[i]
   if(Math.min(p[2],q[2])>.6||Math.max(p[2],q[2])<0)continue
   if(dist(a,p)<.01||dist(a,q)<.01||dist(b,p)<.01||dist(b,q)<.01)continue
   dip(p,q,half[mode]+.29)
  }
 }
 if(!cuts.length)return
 cuts.sort((u,v)=>u[0]-v[0])
 const slope=Math.min(.42,.6/span),low=mode==='power'?-.135:-.32
 const add=(t,y)=>path.push([mix(a[0],b[0],t),mix(a[1],b[1],t),y])
 for(let i=0;i<cuts.length;i++){
  let [lo,hi]=cuts[i]
  while(i+1<cuts.length&&cuts[i+1][0]<hi+slope*2)hi=Math.max(hi,cuts[++i][1])
  if(lo>slope)add(lo-slope,level[mode])
  add(clamp(lo,.01,.98),low)
  add(clamp(hi,.02,.99),low)
  if(hi<1-slope)add(hi+slope,level[mode])
 }
}
function serviceLane(o,mode,all,from,to,p,older){
 const ctx=surveyCases(all,mode),h=level[mode]
 function foot(id,port,outlet){
  const n=all.find(k=>k.id===id)
  if(!n)return port
  const yaw=n.yaw||0,dx=mode==='power'?Math.sin(yaw):Math.cos(yaw)*(outlet?1:-1)
  const dz=mode==='power'?Math.cos(yaw):-Math.sin(yaw)*(outlet?1:-1)
  for(const offset of mode==='power'?[.6,.26,.145]:[.74,.44,.29]){
   const base=[port[0]+dx*offset,port[1]+dz*offset,h]
   if(!ctx.block(port,base,id))return base
  }
 }
 const a=foot(from,p[0],true),b=foot(to,p.at(-1),false)
 if(!a||!b)return
 const route=a===p[0]?[a]:[p[0],a]
 // A foundation placed over a former ground stake retires just that bend.
 // Keep the original points so removing the foundation restores its route.
 for(const q of [...p.slice(1,-1).filter(t=>!ctx.block(t,t)),b]){
  const via=dogleg(route.at(-1),q,ctx,h)
  if(!via)return
  for(const v of [...via,q]){
   const last=route.at(-1)
   if(dist(last,v)<.005)continue
   sleeve(last,v,o,mode,older,route)
   route.push(v)
  }
 }
 if(dist(b,p.at(-1))>.005)route.push(p.at(-1))
 return route.length>1?route:[p[0],p.at(-1)]
}
export function survey(o,mode,from,to,raw,older=links(o)){
 const all=nodes(o),p=raw.map(q=>raise(q,level[mode]))
 const a=all.find(n=>n.id===from),b=all.find(n=>n.id===to),r=half[mode]+.45
 const head=elbow(a,p[0],p[1],r)
 const tail=elbow(b,p.at(-1),p.at(-2),r).reverse()
 const hand=mode==='belt'||p.some((v,i)=>{
  const atPort=i===0||i===p.length-1
  return v[2]<0||v[2]>(atPort?.75:level[mode])+.001
 })
 const direct=!hand&&serviceLane(o,mode,all,from,to,p,older)
 const route=[p[0],...head,...p.slice(1,-1),...tail,p.at(-1)]
 const deck=direct||buildDeck(route,{o,mode,from,to,all,older,length:0,lifts:[],run:[0]})
 let length=0,peak=0
 for(let i=0;i<deck.length;i++){
  const q=deck[i],prev=deck[i-1]
  peak=Math.max(peak,q[2])
  if(i)length+=Math.hypot(dist(prev,q),q[2]-prev[2])
 }
 return {deck,length:Math.max(.2,length),peak}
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
 if(e.mode!=='belt')e.service=true
 e.deck=profile.deck
 e.length=profile.length
}
export function fitNetwork(o){
 if(!o?.flow)return
 const earlier=[]
 for(const e of links(o)){fitLine(o,e,earlier);earlier.push(e)}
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
