// [x,z,rise] is a signed offset above the local survey datum. A two-number
// control point is an older surface bend. Keep user stakes separate from
// automatic ramps so a new foundation can be spanned without editing them.
import {nodes,ports,links} from './flow.js'
import {catalogue} from './layout.js'

export const level={belt:.71,pipe:.36,power:.095}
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
// A rack of power taps with south-facing sockets shares a service lane
// behind the row. Try short right-angle runs before stringing a cable
// over a roof. Explicit stakes are never replaced with this shortcut.
function serviceLane(all,a,b,p,q){
 const h=level.power
 const u=[p[0],p[1]+.6,h],v=[q[0],q[1]+.6,h]
 const left=Math.min(a.x-a.w/2,b.x-b.w/2)-1,right=Math.max(a.x+a.w/2,b.x+b.w/2)+1
 const test=(p,q)=>all.every(n=>{
  const [w,d]=corners(n,.29),yaw=n.yaw||0
  return !clip(p,q,n.x,n.z,Math.cos(yaw),-Math.sin(yaw),w,d)
 })
 for(const x of [u[1]>v[1]?v[0]:u[0],u[0],v[0],(u[0]+v[0])/2,left,right]){
  const f=[x,u[1],h],g=[x,v[1],h]
  if(test(u,f)&&test(f,g)&&test(g,v))return [p,u,f,g,v,q]
 }
}
export function survey(o,mode,from,to,raw,older=links(o)){
 const all=nodes(o),p=raw.map(q=>raise(q,level[mode]))
 const a=all.find(n=>n.id===from),b=all.find(n=>n.id===to),r=half[mode]+.45
 const head=elbow(a,p[0],p[1],r)
 const tail=elbow(b,p.at(-1),p.at(-2),r).reverse()
 const direct=mode==='power'&&p.length===2&&a&&b&&!a.yaw&&!b.yaw&&serviceLane(all,a,b,p[0],p[1])
 const route=direct||[p[0],...head,...p.slice(1,-1),...tail,p.at(-1)]
 const deck=buildDeck(route,{o,mode,from,to,all,older,length:0,lifts:[],run:[0]})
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
 e.deck=profile.deck
 e.length=profile.length
}
export function fitNetwork(o){
 if(!o?.flow)return
 const earlier=[]
 for(const e of links(o)){fitLine(o,e,earlier);earlier.push(e)}
 o.flow.rev++
}
