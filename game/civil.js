import {owns} from './vehicle-access.js'
import {fitNetwork} from './elevation.js'
import {helm,wheel,retrace} from './helm.js'
// GR-01 production control. A signed mm at a 1 m² vertex is one bank litre.
// Soil is accounted for in place, in a distributed spoil bank or in the EVA bag.
// A contract freezes its own design surface before it enters the work queue.
export const alignments=[
 ['South arc',[[30,8],[54,4],[73,-10],[79,-40],[101,-85],[124,-118]]],
 ['North bypass',[[16,-32],[16,-60],[41,-79],[87,-97],[124,-118]]],
 ['Direct',[[42,-44],[65,-61],[95,-89],[124,-118]]]
]
export const tools={road:'Haul road',cut:'Excavate',fill:'Raise',level:'Foundation',pad:'Landing pad',shield:'Shield'}
import {vertex,point} from './ground-cell.js'
export {vertex,point}
export const fieldLimit=o=>o.moon?.limit??165
// Offer an editable alignment from camp to a real assay site. Keep the
// distant end short of the loading apron. Only the player commits it.
export function fieldLane(o,i=0){
 const site=o.sites[i]
 const end=Math.hypot(site.x,site.z),dx=site.x/end,dz=site.z/end
 const run=end-34,n=clamp(Math.ceil(run/145),3,12)
 return Array.from({length:n+1},(_,k)=>{
  const d=22+run*k/n
  return {x:Math.round(dx*d),z:Math.round(dz*d)}
 })
}
export const density=1.6 // kg per litre of undisturbed bulk material, game assumption
export const capacity=6
const clamp=(a,b,c)=>Math.min(c,Math.max(b,a))
export const bank=o=>o.civil??={...(o.moon?{extent:o.moon.limit}:{}),rev:0,cells:{},stock:0,bag:0,cut:0,fill:0,jobs:[],held:false,power:0,kWh:0,used:0,charge:capacity,travel:0,
 cert:[],done:0,ground:0,arm:0,hand:0,roads:[],route:null,history:[]}
export const routes=i=>alignments[i][1].map(([x,z])=>({x,z}))
export const walk=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const distance=pts=>pts.slice(1).reduce((n,p,i)=>n+walk(p,pts[i]),0)
export const cubic=q=>(q/1000).toFixed(Math.abs(q)<1000?3:1)+' m³'
export const cost=job=>job.type==='road'?2:job.type==='pad'?1:0
export const roadName=job=>job.fieldName||alignments[job.via]?.[0]||'Custom'
export const label=job=>job.type==='road'?roadName(job)+(job.custom?' • revised':''):tools[job.type]
export const minutes=secs=>Math.floor(Math.ceil(secs)/60)+':'+String(Math.ceil(secs)%60).padStart(2,'0')
// Permanent reservations include future facilities so old construction orders stay buildable.
const fixed=[[0,0,4],[12,0,4.7],[-12,0,5.3],[-11,-12,4],[2,-12,4],[-9,18,4],[8,18,2],[11,18,2],
 [30,-23,7],[46,-27,4],[55,-30,4],[58,-10,8],[32,-54,8],[-31,-54,8],[-55,-20,7],[-55,-7,6],
 [-14,47,8],[93,65,6],[106,84,12],[138,60,8],[151,-145,8],[137,-144,6],[155,-122,10],[-142,-89,5],[-82,-55,4]]
export function obstructions(o){
 const list=[...(o.moon?[]:fixed),...(o.layout?.items||[]).filter(b=>b.mobile).map(b=>[b.x,b.z,b.r||3]),...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?5.7:b.kind==='well'?4:2.6]),...o.sites.map(p=>[p.x,p.z,2])]
 if(o.moon)list.moon=o.moon
 return list
}
export function clearSoil(ob,x,z,type){
 if(Math.max(Math.abs(x),Math.abs(z))>fieldLimit(ob))return false
 if(!ob.moon&&type!=='shield'&&x>=-19&&x<=19&&z>=-6&&z<=6)return false
 if(!ob.moon&&(Math.abs(x+55)<2.5&&z>=-25&&z<=49||Math.abs(z-47)<2.5&&x>=-57&&x<=-10))return false
 return !ob.some(([a,b,r])=>!(type==='pad'&&a===58)&&Math.abs(x-a)<r+.6&&Math.hypot(x-a,z-b)<r+.6)
}
const smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t))
function stations(p){
 const out=[p[0]]
 for(let i=1;i<p.length;i++){
  const a=p[i-1],b=p[i],steps=Math.max(1,Math.ceil(walk(a,b)/1.15))
  for(let j=1;j<=steps;j++)out.push({x:a.x+(b.x-a.x)*j/steps,z:a.z+(b.z-a.z)*j/steps})
 }
 return out
}
// Cut pass followed by a reverse fill and compaction pass. Design elevation comes
// from a moving longitudinal average. A vertical offset balances cut and fill.
export function design(o,base,spec){
 const c=bank(o),{type}=spec,ob=obstructions(o),road=type==='road',pad=type==='pad',shield=type==='shield',level=type==='level',loose=type==='cut'||type==='fill'
 if(!Object.hasOwn(tools,type))throw Error('Unknown work type')
 const size=clamp(Math.round(spec.size||4),3,6),deep=clamp(Math.round(spec.depth||65),20,115)
 const via=spec.via??0,track=road?(spec.route||(o.moon?fieldLane(o,via):routes(via))):null
 let x=pad?58:shield?23:Math.round(spec.x??-34),z=pad?-10:shield?0:Math.round(spec.z??-32)
 const radius=road?size:pad?10:shield?3:level?6:size+1
 const future={...c.cells}
 let supply=c.stock
 for(const j of c.jobs)for(let k=j.i;k<j.steps.length;k++){
  const edits=j.steps[k].edits
  for(let n=0;n<edits.length;n+=3){
   const key=edits[n],y=edits[n+1]
   supply+=Math.round(1000*(future[key]?.[0]||0))-y
   future[key]=[y*.001,edits[n+2]/100,j.kind]
  }
 }
 const error=msg=>({error:msg,type,x,z,via,track,radius,supply})
 if(road){
  if(!track||track.length<2||track.length>20||track.some(p=>!Number.isFinite(p.x+p.z)||Math.max(Math.abs(p.x),Math.abs(p.z))>fieldLimit(o)-9)||distance(track)>(o.moon?2600:262))return error('Shorten the route or move a bend inside the survey.')
  if(track.some((p,i)=>i&&walk(p,track[i-1])<7))return error('Keep bends at least 7 m apart.')
  x=track[0].x;z=track[0].z
 }else if(!Number.isFinite(x+z)||Math.max(Math.abs(x),Math.abs(z))>fieldLimit(o)-radius)return error('Choose a site inside the survey.')

 if(pad&&(c.pad||c.jobs.some(j=>j.type==='pad')))return error('The Kite apron is already prepared or on order.')
 if(shield&&(c.shield||c.jobs.some(j=>j.type==='shield')))return error('Hab 01 already has this berm or an open order.')
 const stationsOn=road?stations(track):shield?stations([{x,z:z-3},{x,z:z+3}]):[]
 if(!stationsOn.length){
  // Parallel sweeps, reversing direction at each headland.
  for(let r=-radius+1,k=0;r<=radius-1;r+=2,k++){
   const half=Math.max(1,Math.sqrt(radius*radius-r*r)-.75)
   const a={x:x+(k%2?half:-half),z:z+r},b={x:2*x-a.x,z:a.z}
   const sweep=stations([a,b])
   if(pad&&o.pad)continue
   stationsOn.push(...sweep)
  }
  if(pad&&o.pad)for(let k=0;k<=48;k++)stationsOn.push({x:x+8.6*Math.cos(k*Math.PI/24),z:z+8.6*Math.sin(k*Math.PI/24)})
 }
 if(road&&stationsOn.some(p=>!clearSoil(ob,p.x,p.z,type)))return error('This alignment crosses equipment. Move a bend or choose another route.')
 if(!road&&!pad&&!shield&&ob.some(([a,b,r])=>Math.hypot(x-a,z-b)<r+radius-.1))return error('Keep the work area clear of buildings and beacons.')
 if(!road&&!pad&&!shield&&c.cert.some(p=>walk(p,{x,z})<radius+4))return error('This site overlaps a finished foundation.')
 const index=new Map(),section=[]
 for(const [i,p] of stationsOn.entries()){
  if(road){
   const a=base(p.x,p.z)
   let h=0,count=0
   for(let k=-6;k<=6;k++){
    const q=stationsOn[clamp(i+k,0,stationsOn.length-1)]
    const w=7-Math.abs(k)
    h+=base(q.x,q.z)*w;count+=w
   }
   section.push([a,h/count])
  }
  const n=road||shield?radius:3
  for(let X=Math.ceil(p.x-n);X<=p.x+n;X++)for(let Z=Math.ceil(p.z-n);Z<=p.z+n;Z++){
   const d=Math.hypot(X-p.x,Z-p.z),key=vertex(X,Z),prev=index.get(key)
   if(d>n||prev&&prev.d<=d)continue
   index.set(key,{i,d,X,Z,key})
  }
 }
 const cells=[],kind=road?1:pad?2:level?3:shield?4:0
 let old=0,weight=0
 for(const a of index.values()){
  const {X,Z,key,d,i}=a,dist=road||shield?d:Math.hypot(X-x,Z-z)
  if(dist>=radius||pad&&o.pad&&dist<=6.25)continue
  const before=future[key]||[0,0,0]
  if(!clearSoil(ob,X,Z,type)||before[2]>=2||(!road&&before[2]===1)){
   if(dist<radius-1&&(!road||before[2]>=2))return error('Move the work clear of protected ground.')
   continue
  }
  const b=base(X,Z),grade=b+before[0],w=smooth((radius-dist)/(loose?radius:shield?2.85:road?1.45:2.25))
  const target=road?section[i][1]:shield?Math.max(grade,b+1.20*w):loose?grade+(type==='cut'?-1:1)*deep/100:base(x,z)
  a.before=before;a.b=b;a.grade=grade;a.w=shield?1:w;a.target=target
  if(!road&&!shield)section.push([grade,grade+(target-grade)*w])
  weight+=w;old+=(grade-target)*w
  cells.push(a)
 }
 if(!cells.length)return error('No open ground here.')
 // Balance roads and foundations without inventing soil, even near the ±2 m dig limit.
 const balanced=road||level||pad
 let shift=balanced?old/weight:0
 if(balanced){
  let lo=shift-2,hi=shift+2
  for(let k=0;k<24;k++){
   let mass=0
   for(const a of cells)mass+=Math.round(1000*clamp((a.target+shift-a.grade)*a.w,-2-a.before[0],2-a.before[0]))
   if(mass>0)hi=shift;else lo=shift
   shift=(hi+lo)/2
  }
  shift=lo
 }
 let cut=0,fill=0,reworked=0
 const staged=Array.from({length:stationsOn.length},()=>[[],[]])
 for(const a of cells){
  const {key,before,w,i}=a
  const mm=Math.round(1000*before[0]),delta=Math.round(1000*clamp((a.target+shift-a.grade)*w,-2-before[0],2-before[0]))
  const compact=road||pad||level?Math.round(w*100):0
  if(!delta&&(!compact||before[1]===compact/100&&before[2]===kind))continue
  if(delta<0)cut-=delta
  else fill+=delta
  if(before[2]===1&&kind===1)reworked++
  a.delta=delta
  // Commit compaction on the return even if this patch needed a rough cut.
  if(delta<0)staged[i][0].push(key,mm+delta,0)
  if(delta>0||compact)staged[i][1].push(key,mm+delta,compact)
 }
 if(!cut&&!fill&&!staged.some(p=>p[1].length))return error('Already at the design limit. Choose another location.')
 if(road)for(const a of section)a[1]+=shift
 const steps=[]
 for(let k=0;k<2;k++){
  if(!k&&!cut||k&&type==='cut')continue
  for(let j=0;j<stationsOn.length;j++){
   const i=k&&cut?stationsOn.length-1-j:j,p=stationsOn[i],edits=staged[i][k]
   const last=steps.at(-1),metres=last?walk(last,p):0
   let volume=0
   for(let n=0;n<edits.length;n+=3)volume+=Math.abs(edits[n+1]-Math.round(1000*(future[edits[n]]?.[0]||0)))
   const action=!edits.length?'drive':!k?'cut':loose||shield?'fill':'compact'
   const duration=Math.max(.08,metres/(action==='drive'?3.1:road?2.6:2.15),volume/3600)
   steps.push({x:p.x,z:p.z,action,edits,duration})
  }
 }
 const job={type,x,z,kind,radius,via,track,custom:!!spec.route,steps,i:0,dt:0,elapsed:0,seconds:steps.reduce((m,e)=>m+e.duration,0),cut,fill}
 if(road){job.km=distance(track)*.001;if(o.moon)job.fieldName=o.sites[via].name}
 const missing=fill-cut-supply
 let problem=missing>0?'Excavate '+cubic(missing)+' more soil first.':c.jobs.length>=4?'Four orders already queued.':o.parts<cost(job)?'Need '+cost(job)+' construction kits.':''
 if(level&&cells.some(a=>a.w>.99&&Math.abs(a.b-(base(x,z)+shift))>2))problem='Too steep here. Move the foundation.'
 if(pad&&o.flight)problem='Wait for Kite to land.'
 if(!road&&!pad&&!shield&&steps.some((s,i)=>i%3===0&&!clearSoil(ob,s.x,s.z,type)))problem='Move clear of the home apron or machinery.'
 if(!owns(o,'grader'))problem='Order or assemble GR-01 before dispatch.'
 return {job,cells,section,supply,type,x,z,via,track,radius,missing,error:problem}
}

// Transfer GR-01 between sites via a 3 m grid, keeping out of built footprints.
// Loaded work steps themselves follow the pre-surveyed blade swath.
export function transfer(o,a,b){
 const obstacles=obstructions(o).filter(([x,z,r])=>Math.hypot(a.x-x,a.z-z)>r+2&&Math.hypot(b.x-x,b.z-z)>r+2)
 const clear=(a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,w=dx*dx+dz*dz||1
  return !obstacles.some(([x,z,r])=>{
   const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/w,0,1)
   return (x-a.x-dx*u)**2+(z-a.z-dz*u)**2<(r+2)**2
  })
 }
 const open=[{x:a.x,z:a.z,g:0,f:0}],seen=new Set()
 for(let i=0;i<4500&&open.length;i++){
  let m=0
  for(let k=1;k<open.length;k++)if(open[k].f<open[m].f)m=k
  let p=open[m];open[m]=open.at(-1);open.pop()
  if(clear(p,b)){
   let via=[b]
   while(p.prev){if(!clear(p.prev,via[0]))via.unshift(p);p=p.prev}
   return via.map(q=>{
    const duration=walk(p,q)/3.2
    p=q;return {x:q.x,z:q.z,edits:[],action:'drive',duration:Math.max(.05,duration)}
   })
  }
  for(let j=-3;j<=3;j+=3)for(let k=-3;k<=3;k+=3){
   const x=p.x+j,z=p.z+k,id=vertex(Math.round(x),Math.round(z))
   if(!j&&!k||seen.has(id)||Math.max(Math.abs(x),Math.abs(z))>(o.moon?.limit??170)||!clear(p,{x,z}))continue
   const g=p.g+Math.hypot(j,k)
   open.push({x,z,prev:p,g,f:g+1.14*walk({x,z},b)})
   seen.add(id)
  }
 }
 return null
}
export function schedule(o,plan){
 const c=bank(o),j=plan?.job
 if(!owns(o,'grader')||!o.crew||!j||plan.error||c.jobs.length>=4||o.parts<cost(j)||j.booked)return false
 // Launch, grading and commissioning share this foundation. The hopper
 // can depart on automatic orders after a survey but before confirmation.
 if(j.type==='pad'&&(o.flight||c.pad||padBusy(o)))return false
 if(j.type==='shield'&&(c.shield||c.jobs.some(a=>a.type==='shield')))return false
 const from=c.jobs.at(-1)?.steps.at(-1)||c.pose
 if(from){
  const route=transfer(o,from,j.steps[0])
  if(!route)return false
  j.steps.unshift(...route);j.seconds+=route.reduce((n,s)=>n+s.duration,0)
 }else{
  const [a,b]=j.steps
  c.pose={x:a.x,z:a.z,yaw:b?Math.atan2(a.z-b.z,b.x-a.x):0,travel:0,action:'idle',work:0,load:0}
 }
 j.booked=true;o.parts-=cost(j);c.jobs.push(j)
 if(c.jobs.length===1)c.held=false
 return true
}
export function cancelLast(o){
 const c=bank(o),j=c.jobs.pop()
 if(!j)return false
 // Consumables on a started job stay spent. Never roll back displaced soil.
 if(!j.elapsed)o.parts+=cost(j)
 // A partly graded foundation or apron is not certified. Keep displaced soil,
 // release the work footprint and let a new survey finish the remaining grade.
 if(j.kind>=2&&j.i){
  for(const step of j.steps.slice(0,j.i))for(let i=0;i<step.edits.length;i+=3){
   const v=c.cells[step.edits[i]]
   if(v&&v[2]===j.kind)v[2]=0
  }
  c.rev++
 }
 if(!c.jobs.length){delete c.rejoin;c.held=false;c.hold='';c.power=0;c.pose.action='idle';c.pose.work=0}
 return true
}
function revise(c,changes,kind){
 let cut=0,fill=0
 for(let i=0;i<changes.length;i+=3){
  const id=changes[i],diff=changes[i+1]-Math.round(1000*(c.cells[id]?.[0]||0))
  if(diff<0)cut-=diff;else fill+=diff
 }
 if(fill>c.stock+cut)return false
 c.cut+=cut;c.fill+=fill;c.stock+=cut-fill
 c.changed=[]
 for(let i=0;i<changes.length;i+=3){
  const id=changes[i]
  c.cells[id]=[changes[i+1]/1000,changes[i+2]/100,kind]
  c.changed.push(id)
 }
 if(changes.length)c.rev++
 return true
}
function complete(o,c,j,record){
 const {type,x,z,track,via,custom,radius}=j
 if(type==='road'){
  const road={track,via,radius,custom,type,...(j.fieldName?{fieldName:j.fieldName}:{})}
  c.roads=c.roads.filter(r=>JSON.stringify(r.track)!==JSON.stringify(track))
  c.roads.push(road);c.route=track;fitNetwork(o)
 }
 if(type==='level')c.cert.push({x,z})
 if(type==='pad'){
  c.pad=true
  if(o.pad)o.parts+=2 // dismantle and recover the temporary support set
 }
 if(type==='shield')c.shield=true
 c.done++
 c.last={type,x,z,via,custom,cut:j.cut,fill:j.fill,seconds:j.elapsed}
 c.history=[c.last,...c.history].slice(0,5)
 c.jobs.shift()
 const message=type==='road'&&o.moon?'Lane open. The lit studs mark the graded haul route.':type==='road'?'Lane open. Time the loaded return from North Depot.':
  type==='shield'?'Hab 01 east wall screened. Thermal demand reduced by 0.6 kW.':
  type==='level'?'Level foundation certified. Place a utility on the survey markers.':
  type==='pad'?o.pad?'Kite apron restored. Recovered two support kits.':'Kite apron ready. Pad now needs only a frame.':
  cubic(j.cut||j.fill)+(j.cut?' excavated.':' placed.')
 record(o,label(j)+' complete',message)
}
export function civilStep(o,dt,take,enabled,record,gridHold='Waiting for grid power'){
 const c=o.civil
 if(!c)return
 c.power=0;c.hold=''
 const j=c.jobs[0],p=c.pose
 const k=helm(o,'grader')
 if(!j&&!k){if(p){p.speed=0;p.work=0;p.action='idle';p.load=c.scoop?1:0}return}
 if(c.held||o.noLink||o.refuge){if(k)k.tap=false;p.speed=0;c.hold=c.held?'On hold':o.noLink?'Restore the relay':'Crew in shelter';p.work=0;p.action='idle';return}
 // Ready packs are exchanged via the supply train. A pack is filled on the
 // industrial bus and can finish a pass through a loss of grid generation.
 if(c.charge<.01)c.charging=true
 if(c.charging){
  if(k)k.tap=false
  p.speed=0;p.action='idle';p.work=0
  const request=Math.min(10,(capacity-c.charge)*60/(.92*dt))
  if(enabled&&request>0)c.power=request*take(request)
  c.kWh+=c.power*dt/60;c.charge+=.92*c.power*dt/60
  if(c.charge>=capacity-1e-7)c.charging=false
  c.hold=c.power?'Charging':gridHold
  return
 }
 if(k&&(!j||!k.work||k.brake)){
  if(j&&!c.rejoin)p.speed=0
  driveGrader(o,c,p,j,k,dt)
  return
 }
 if(c.rejoin){
  const r=c.rejoin
  if(!r.path)r.path=transfer(o,p,r)
  if(!r.path){c.hold='Return to the survey';return}
  p.work=0;p.action='drive';p.load=c.scoop?1:0
  if(retrace(p,r,3.2*dt,dt))delete c.rejoin
  burn(c,dt,2.4)
  return
 }
 if(k){k.stroke=0;k.tap=false;k.message=''}
 const step=j.steps[j.i],eta=step.duration-j.dt
 const kw={drive:2.4,cut:7.2,compact:4.8,fill:4.2}[step.action]
 const t=Math.min(dt,eta,c.charge*60/kw)
 const u=t/eta,dx=step.x-p.x,dz=step.z-p.z
 p.speed=Math.hypot(dx,dz)/eta
 p.x+=dx*u;p.z+=dz*u;p.travel+=Math.hypot(dx,dz)*u
 if(Math.abs(dx)+Math.abs(dz)>.001){
  const a=Math.atan2(-dz,dx)-p.yaw
  p.yaw+=clamp(Math.atan2(Math.sin(a),Math.cos(a)),-t*2.4,t*2.4)
 }
 burn(c,t,kw)
 p.work=step.action==='drive'?0:1;p.action=step.action
 p.load=clamp(p.load+(step.action==='cut'?.48:step.action==='drive'?-.1:-.38)*t,0,1)
 j.dt+=t;j.elapsed+=t
 if(j.dt>=step.duration-1e-8){
  if(!revise(c,step.edits,j.kind)){c.held=true;c.hold='Soil shortage';j.dt=0;return}
  j.i++;j.dt=0
  if(j.i>=j.steps.length)complete(o,c,j,record)
 }
}
// A small EVA scoop can move exactly 20 L between neighbouring survey vertices.
// The tool never borrows from a robot's reserved material or certified surfaces.
export function handMove(o,x,z){
 const c=bank(o),id=vertex(x,z),a=c.cells[id]||[0,0,0]
 if(!Number.isInteger(x)||!Number.isInteger(z)||!clearSoil(obstructions(o),x,z,'manual')||a[2]||
    c.jobs.some(j=>j.steps.some(s=>Math.abs(s.x-x)<6&&Math.abs(s.z-z)<6)))return false
 const delta=c.bag||-20,mm=Math.round(1000*a[0])+delta
 if(Math.abs(mm)>400)return false
 if(c.bag){c.stock+=c.bag;c.bag=0}
 revise(c,[id,mm,0],0)
 if(delta<0){c.bag=-delta;c.stock+=delta}
 c.hand++
 return true
}
export function reserved(o,x,z,r=0){
 return !!o.civil?.jobs.some(j=>j.steps.some(s=>s.action!=='drive'&&Math.abs(x-s.x)<r+7&&Math.hypot(s.x-x,s.z-z)<r+(j.type==='road'?j.radius:2.6)))
}
export function onLane(o,x,z,r){
 return !!o.civil?.roads.some(road=>road.track.some((b,i,pts)=>{
  if(!i)return false
  const a=pts[i-1],u=b.x-a.x,v=b.z-a.z,t=clamp(((x-a.x)*u+(z-a.z)*v)/(u*u+v*v||1),0,1)
  return Math.hypot(x-a.x-u*t,z-a.z-v*t)<road.radius+r
 }))
}
export function certified(o,x,z){
 return o.civil?.cert.find(p=>Math.hypot(p.x-x,p.z-z)<.7)
}
export const padBusy=o=>!!o.civil?.jobs.some(j=>j.type==='pad')
export function checkCivil(c){
 if(!c)return
 const bad=()=>{throw Error('Invalid work order')}
 if(!Array.isArray(c.jobs)||c.jobs.length>4||!Number.isSafeInteger(c.stock)||c.stock<0||![0,20].includes(c.bag)||!Number.isFinite(c.charge)||c.charge<0||c.charge>capacity+.0001)bad()
 const limit=c.extent===1200?1200:165
 const valid=id=>{
  const {x,z}=point(id)
  return Number.isInteger(id)&&Math.abs(x)<=limit&&Math.abs(z)<=limit&&vertex(x,z)===id
 }
 let sum=0
 for(const [k,v] of Object.entries(c.cells)){
  if(!valid(+k)||!Array.isArray(v)||!Number.isFinite(v[0])||Math.abs(v[0])>2||!Number.isFinite(v[1])||v[1]<0||v[1]>1)bad()
  sum+=Math.round(1000*v[0])
 }
 const inventory=c.stock+c.bag+(c.offsite??0)+(c.scoop??0)
 if(!Number.isSafeInteger(c.offsite??0)||(c.offsite??0)<0||![0,400].includes(c.scoop??0))bad()
 if(sum+inventory!==0||c.cut-c.fill!==inventory)bad()
 for(const j of c.jobs){
  if(!Object.hasOwn(tools,j.type)||!c.pose||!Array.isArray(j.steps)||!j.steps[j.i]||!Number.isFinite(j.dt+j.seconds+j.elapsed))bad()
  for(const s of j.steps){
   if(!['cut','fill','drive','compact'].includes(s.action)||!Number.isFinite(s.x+s.z+s.duration)||s.duration<=0||!Array.isArray(s.edits)||s.edits.length%3)bad()
   for(let i=0;i<s.edits.length;i+=3)if(!valid(s.edits[i])||!Number.isInteger(s.edits[i+1])||Math.abs(s.edits[i+1])>2000||!Number.isInteger(s.edits[i+2]))bad()
  }
 }
}

function burn(c,t,kw){
 const used=Math.min(c.charge,t*kw/60)
 c.charge-=used;c.used+=used
}
// A flat-bottom cut with a slight central crown. Compute and check the entire
// footprint before committing any soil. A pending survey has first claim.
function scoopPatch(o,x,z,litres,place,bin){
 if(!Number.isFinite(x+z)||!Number.isSafeInteger(litres)||litres<=0||litres>18000)return 0
 const c=bank(o),ob=obstructions(o)
 x=Math.round(x);z=Math.round(z)
 if(place&&(c[bin]||0)<litres)return 0
 if(c.jobs.some(j=>j.steps.some(s=>s.action!=='drive'&&Math.abs(s.x-x)<j.radius+3&&walk(s,{x,z})<j.radius+3)))return 0
 const edits=[],cells=[]
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
  const X=x+dx,Z=z+dz,key=vertex(X,Z),cell=c.cells[key]
  if(cell?.[2]||!clearSoil(ob,X,Z,'manual'))return 0
  cells.push({key,mm:Math.round((cell?.[0]||0)*1000),w:dx||dz?1:2})
 }
 let left=litres
 while(left){
  const available=cells.filter(a=>place?a.mm<2000:a.mm> -2000)
  if(!available.length)return 0
  const scale=Math.max(1,Math.floor(left/available.reduce((s,a)=>s+a.w,0)))
  for(const a of available){
   const n=Math.min(left,scale*a.w,2000+(place?-a.mm:a.mm))
   a.mm+=place?n:-n;left-=n
  }
 }
 for(const a of cells)edits.push(a.key,a.mm,0)
 if(place)c.stock+=litres
 revise(c,edits,0)
 if(!place)c.stock-=litres
 c[bin]=(c[bin]||0)+(place?-litres:litres)
 return litres
}
export function extractSoil(o,x,z,litres){
 return scoopPatch(o,x,z,litres,false,'offsite')
}
function driveGrader(o,c,p,j,k,dt){
 // An interrupted pass remembers its exact resume point. The saved survey
 // index, clock and material reservation never advance during free driving.
 p.work=0;p.action='idle'
 if(j){k.stroke=0;k.tap=false}
 if(!j&&k.tap){
  k.tap=false
  if(Math.abs(p.speed||0)>.42)k.message='Stop to scoop'
  else k.stroke=.95
 }
 if(k.stroke>0){
  p.speed=0;p.action=c.scoop?'fill':'cut';p.work=1
  k.message='';k.stroke=Math.max(0,k.stroke-dt)
  p.load=c.scoop?k.stroke/.95:1-k.stroke/.95
  burn(c,dt,c.scoop?4.2:7.2)
  if(!k.stroke){
   const x=p.x+3*Math.cos(p.yaw),z=p.z-3*Math.sin(p.yaw)
   if(!scoopPatch(o,x,z,400,!!c.scoop,'scoop'))k.message='Protected soil or depth limit'
   p.load=c.scoop?1:0
  }
  return
 }
 if(k.throttle||k.steer||p.speed){
  if(j){
   c.rejoin??={x:p.x,z:p.z,yaw:p.yaw}
   delete c.rejoin.path
  }
  if(!k.obstacles||k.count!==o.buildings.length){k.obstacles=obstructions(o);k.count=o.buildings.length}
  k.message=''
  wheel(p,k,dt,+!!c.scoop,k.obstacles,3.2)
  p.action='drive'
  burn(c,dt,2.4)
 }
 if(!j)p.load=c.scoop?1:0
 if(k.blocked)c.hold='Obstacle · reverse'
}
