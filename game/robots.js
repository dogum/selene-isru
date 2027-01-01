import {walkRoute,canMove} from './solids.js'
// ORBIT surface workers. Distance in metres, packs in Wh. One second of
// play is one plant minute, the same conversion used by the main grid.
import {helm} from './helm.js'
import {progress,trips,deliver} from './sorties.js'
import {gaps,socket,reseat} from './circuits.js'
import {pay} from './factory-cost.js'
import {onDuty} from './vehicle-access.js'
import {meter} from './factory.js'
import {roomFor} from './flow.js'
export const dock=[8,18.5,1.48],extension=[10.8,18.5,1.48],capacity=2200
export const maxUnits=4,serviceTime=12,serviceDistance=640
export function rackPosition(o,index=0){
 const rack=o?.camp?.rack
 if(!rack)return index?extension:dock
 return [rack[0]+(index?2.8:0),rack[1],dock[2]]
}
const berth=(i,o)=>{
 const [x,z]=rackPosition(o,i>=2)
 return [x+(i%2?.6:-.6),z+.15]
}
const contract=id=>/^eva[0-2]$/.test(id)?Number(id[3]):-1
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const priorities={patrol:['patrol','metal','kits'],metal:['metal','patrol','kits'],kits:['kits','patrol','metal']}
export const districts={all:'All areas',west:'West cut',east:'Argo'}
export const thresholds=[60,80,100]
export function unit(id,o){
 const [x,z]=berth(id,o)
 return {id,name:'ORBIT-0'+(id+1),x,z,yaw:0,wh:id<2?capacity:0,kw:0,job:'',ticket:'',
  status:id<2?'Ready':'Awaiting first charge',done:0,carry:'',mode:'dock',walk:0,work:0,rolling:false}
}
export function bots(o){
 o.kitsLeft??=8;o.ingots??=0;o.metal??=0
 o.bots??=[unit(0),unit(1)]
 // Upgrade v2 workers in place. Leave queued work, power and load custody intact.
 for(const b of o.bots)if(b.dust==null){
  Object.assign(b,{district:'all',first:'patrol',threshold:100,dust:0,service:0,services:0,
   autoService:false,metres:0,usedWh:0,gridWh:0,serviceWh:0})
 }
 return o.bots
}
export function expansionHold(o){
 if(o.growth)return 'Order a worker from Earth or assemble one locally'
 if(!o.crew)return 'Await crew landing'
 if(bots(o).length>=maxUnits)return 'Both racks full'
 const [x,z,r]=rackPosition(o,1)
 if(o.buildings.some(b=>Math.hypot(b.x-x,b.z-z)<r+(b.kind==='solar'?5.7:b.kind==='water'?2.5:2.1)+.4))return 'Clear the east rack site'
 return ''
}
export function commission(o,source){
 if(expansionHold(o))return false
 if(source==='drive'&&o.line?.drives>=1)o.line.drives--
 else if(source==='frame'&&o.components>=1&&o.parts>=2){o.components--;o.parts-=2}
 else return false
 o.bots.push(unit(o.bots.length,o))
 bots(o)
 return true
}
export function tune(o,i,key,value){
 const b=bots(o)[i]
 if(!o.crew||!b)return false
 if(key==='district'&&typeof value==='string'&&Object.hasOwn(districts,value)||key==='first'&&typeof value==='string'&&Object.hasOwn(priorities,value)||
    key==='threshold'&&thresholds.includes(value)||key==='autoService'&&typeof value==='boolean'){
  b[key]=value;b.wait=0
  if(!jobsFor(b).includes(b.first))b.first='patrol'
  return true
 }
 return false
}
export function purgeSource(o){
 if(onDuty(o,'mechanic'))return o.layout.items.find(b=>(b.kind==='home'||b.kind==='annex')&&!b.off&&b.rate>.99&&b.storage.oxygen>=.35)
}
export function service(o,i,reserve=0){
 const b=bots(o)[i]
 if(!o.crew||!b||b.mode!=='dock'||b.service||!b.dust)return false
 // The mechanic can flush a bearing without replacing its seal.
 // Keep the last 300 g of each cabin buffer for the crew.
 const cabin=purgeSource(o)
 if(cabin){
  cabin.storage.oxygen-=.05
  meter(o,{oxygen:.05},{})
 }else if(!o.moon||!pay(o,{kits:1})){
  if(o.parts<=reserve)return false
  o.parts--
 }
 b.service=serviceTime;b.kw=0;b.status='Service queued'
 return true
}
export function claimed(o,i){
 return !!o.bots?.some(b=>b.job==='eva'+i||b.ticket==='eva'+i)
}
// Pick from the actual plant and store, retaining these IDs until dropoff.
// The ordinary porter code handles physical withdrawal and delivery.
function duty(o,item){
 const found=kind=>o.layout.items.filter(b=>b.kind===kind)
 const pair=(kind,resource,limit)=>found(kind).find(b=>limit?(b.storage[resource]||0)<limit:
  b.storage[resource]>=1+o.bots.filter(t=>t.parcel?.src===b.id&&t.mode==='pick'&&t.parcel.item===resource).length)
 const depot=o.motors?.units.utility?.dropoff?.id
 const store=amount=>!amount&&found('warehouse').find(b=>b.id===depot&&b.storage[item]>=1)||pair('warehouse',item,amount)
 const [src,dst]=item==='electronics'||item==='seals'?[pair('port',item),found('warehouse').find(b=>b.id===depot&&roomFor(o,b.id,item)>=1)||found('warehouse').find(b=>roomFor(o,b.id,item)>=1)]:item==='kits'?[pair('bench',item),store(80)]:[store(),pair('press',item,8)]
 return src&&dst?{src,dst,item}:null
}
export function orders(o,i){
 const b=bots(o)[i],e=progress(o)
 return [
  ...(o.moon?[]:trips).map((t,j)=>{
   const reason=e.done.includes(j)?'Complete':e.id===j?'Crew assigned':claimed(o,j)?'Worker assigned':''
   return {id:'eva'+j,label:t.name,detail:reason||t.reward,disabled:!!reason}
  }),
  {id:'patrol',label:'Line patrol',detail:'Reseat released cables and pipes on call',disabled:b.job==='patrol'},
  o.moon?{id:'kits',label:'Move kits',detail:'Workshop → warehouse',disabled:b.job==='kits'}:{id:'kits',label:'Unload Argo',detail:o.kitsLeft+' kits left · repeat to workshop',disabled:!o.kitsLeft||b.job==='kits'},
  {id:'metal',label:'Haul ingots',detail:o.moon?'Warehouse → frame press':'West cut → workshop · 20 kg per run',disabled:b.job==='metal'},
  ...(o.moon&&o.layout.items.some(v=>v.kind==='port')?['electronics','seals'].map(item=>({
   id:item,label:item==='electronics'?'Collect controls':'Collect seals',detail:'Earth landing site → warehouse',disabled:b.job===item
  })):[]),
  {id:'auto',label:'Auto shift',detail:'Follow the work plan',disabled:b.job==='auto'},
  {id:'recall',label:'Recall',detail:b.carry?'Finish delivery, then dock':'Cancel order and dock',disabled:!b.job}
 ]
}
export function assign(o,i,id){
 if(!o.crew||!bots(o)[i]||!orders(o,i).some(t=>t.id===id&&!t.disabled))return false
 const b=o.bots[i]
 if(b.parcel){if(id!=='recall')return false;b.job='';b.status='Finishing delivery';return true}
 b.job=id==='recall'?'':id
 b.wait=0
 // Never abandon reserved inventory. Finish any handoff before reassignment.
 if(b.carry)b.status='Finishing delivery'
 else if(b.mode==='dock'&&!b.service)b.status=b.job?'Queued':'Ready'
 else if(b.mode!=='home'&&b.mode!=='dock'){
  b.ticket='';b.work=0;b.mode='home'
  b.path=b.past.reverse();b.status='Returning'
 }
 return true
}

// A metre-grid distance search only at dispatch. Pull the path straight
// where there is clear floor. Leave the workshop, array posts, parked
// Cruiser, skids and transfer lanes clear, including diagonal corners.
const walls=[[-13,0,5.1,2.6],[0,0,3.6,3],[12,0,4.6,3.5],[10,4,1.5,1.2],
 [-11,-12,2,1.65],[2,-12,2,1.65],[-4.8,10.6,.8,.8],[-5.9,0,3.5,1.2],[5.5,0,3.1,.8],
 [-12.5,3.7,1.4,1],[15,4.8,.9,1.2],[2.33,2.44,1,.9],[-7,-4.7,.9,1.1],[-3.8,-5.1,.9,1.1],[14,-5.5,.9,1.1],
 [-9,18,3.8,2.5],[6.7,12.9,3.95,2.96],[dock[0],dock[1]-.28,1.6,1.05],[extension[0],extension[1]-.28,1.6,1.05],[30,-23,5.6,5.4],[-55,-12,2.1,10]]
function navigation(o,porter=false){
 if(o.moon)return (a,b)=>walkRoute(o,{x:a[0],z:a[1]},{x:b[0],z:b[1]},.4)
 const width=129,size=width*width,at=(x,z)=>(z+64)*width+x+64
 const wall=new Uint8Array(size)
 const extra=porter||o.moon?(o.layout?.items||[]).filter(b=>!b.starter).map(b=>[b.x,b.z,(b.r||2)+.2]):[]
 for(const [x,z,r,d=r] of [...(o.moon?[]:walls),...extra,...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.7:b.kind==='water'?2.35:2])]){
  for(let u=Math.max(-64,Math.ceil(x-r));u<=Math.min(64,x+r);u++)
   for(let v=Math.max(-64,Math.ceil(z-d));v<=Math.min(64,z+d);v++)wall[at(u,v)]=1
 }
 function clear(a,b){
  const n=Math.ceil(distance(a,b)*3)
  for(let i=1;i<n;i++)if(wall[at(Math.round(a[0]+(b[0]-a[0])*i/n),Math.round(a[1]+(b[1]-a[1])*i/n))])return false
  return true
 }
 const prev=new Int32Array(size),queue=new Int32Array(size)
 const neighbors=[1,-1,width,-width,width+1,width-1,-width+1,-width-1]
 return (a,b)=>{
  if(Math.max(Math.abs(b[0]),Math.abs(b[1]))>64)return null
  prev.fill(-1)
  const start=at(...a)
  let head=0,tail=1,best=b[3]||3.16,end=-1
  queue[0]=prev[start]=start
  while(head<tail){
   const p=queue[head++],x=p%width,z=(p/width)|0
   const d=Math.hypot(x-64-b[0],z-64-b[1])
   if(d<best){end=p;best=d;if(d<=.99)break}
   if(!x||!z||x===128||z===128)continue
   for(const delta of neighbors){
    const q=p+delta
    if(prev[q]!==-1||wall[q])continue
    if(Math.abs(delta)>1&&Math.abs(delta)!==width){
     const row=Math.sign(delta)*width
     if(wall[p+row]||wall[q-row])continue
    }
    prev[q]=p;queue[tail++]=q
   }
  }
  if(end<0)return null
  const raw=[]
  for(let p=end;p!==start;p=prev[p])raw.push([p%width-64,((p/width)|0)-64])
  const path=[]
  while(raw.length){
   let n=0
   while(n<raw.length-1&&!clear(a,raw[n]))n++
   path.push(a=raw[n]);raw.length=n
  }
  return path
 }
}
const speed=loaded=>loaded?1.18:1.42
const drain=loaded=>(loaded?860:590)/60
const action=3.2
const home=(b,o)=>{
 const [x,z]=rackPosition(o)
 return [x+[-1,1,2,4][b.id],z+1.5]
}
// Cargo stays at source until it reaches the robot. Reserve a pickup slot
// against other workers at dispatch. A crew pickup can still take precedence.
function freeItems(o,id){
 const n=id==='metal'?o.ingots:o.kitsLeft
 return n-o.bots.filter(b=>b.mode==='pick'&&b.ticket===id).length
}
const allowed=(district,x)=>district==='all'||(district==='east')===(x>=0)
function repairTarget(o,district){
 return gaps(o).find(({b:g,k})=>g[k]&&allowed(district,g.x)&&
  !o.bots.some(p=>p.ticket==='patrol'&&p.line?.x===g.x&&p.line.z===g.z&&p.line.k===k))
}
export function jobsFor(b){
 return priorities[b.first].filter(job=>job==='patrol'||allowed(b.district,job==='kits'?30:-55))
}
// A single card-to-card run uses the ordinary ORBIT locomotion, service,
// power and manual takeover. Reserve the pack, never the goods. A delivery
// refused at the other end rides back to the rack on the same worker.
export function dispatchPorter(o,from,to,item,loaded,scheduled){
 const b=scheduled||loaded||bots(o).find(u=>!u.job&&!u.ticket&&!u.carry&&u.mode==='dock'&&!u.service&&u.dust<1&&!helm(o,'orbit'+(u.id+1)))
 if(!b)return 'No free ORBIT at the rack'
 if(b.mode!=='dock'||b.service||b.dust>=1)return b.name+' needs service or a free berth'
 if(o.noLink||o.refuge)return o.noLink?'Relay offline':'Crew sheltering'
 const path=navigation(o,true),start=home(b,o)
 const out=loaded?[]:path(start,from)
 const middle=out&&path(out.at(-1)||start,to)
 const back=middle&&path(middle.at(-1)||out.at(-1)||start,start)
 if(!back)return 'No clear path to '+(!out?from[2]:!middle?to[2]:'the rack')
 let pos=berth(b.id,o),need=100
 function cost(points,carrying){
  for(const next of points){
   need+=distance(pos,next)*drain(carrying)/speed(carrying)
   pos=next
  }
  need+=action*drain(carrying)
 }
 cost([start,...out],!!loaded);cost(middle,true);cost([...back,berth(b.id,o)],false)
 if(need>capacity)return 'Beyond ORBIT range · use a belt or truck'
 if(need>b.wh)return b.name+' needs '+Math.ceil(need-b.wh)+' Wh more charge'
 b.mode=loaded?'drop':'pick';b.ticket='porter'
 b.item=item;b.dest=to[2];b.status='To '+(loaded?to[2]:from[2])
 b.path=[start,...(loaded?middle:out)];b.past=[berth(b.id,o)];b.drop=middle;b.back=[...back,berth(b.id,o)]
 b.work=0;b.kw=0
 return b
}

export function finishPorter(o,b,success){
 b.handoff=false
 if(b.mode==='pick'&&success){
  b.carry=b.item;b.mode='drop';b.path=b.drop;b.status='To '+b.dest
  return
 }
 if(b.mode==='pick')b.back=b.past.reverse()
 else if(success){b.done++;b.carry=''}
 if(!b.carry)delete b.parcel
 b.mode='home';b.ticket='';b.path=b.back;b.status=b.carry?'Return with '+b.item:'Returning'
}

const marker=n=>[n.x,n.z,n.kind==='port'?'Earth landing site':n.kind==='warehouse'?'Warehouse':n.kind==='press'?'Frame press':'Workshop',(n.r||3)+2]
function launch(o,b,job=b.job){
 // A belt may have beaten a scheduled worker to the last input slot.
 // Retry the original handoff with the same goods, never a new pickup.
 if(o.moon&&b.parcel&&b.carry){
  const {item,dst,amount}=b.parcel
  const target=o.layout.items.find(n=>n.id===dst)
  if(target&&roomFor(o,dst,item)>=amount)dispatchPorter(o,null,marker(target),item,b)
  return
 }
 // A shift can change duties on every return. Lower priority tasks can
 // still run when the preferred path is blocked or too long for the pack.
 if(job==='auto'){
  b.status='On call'
  let reason
  for(const candidate of jobsFor(b)){
   if(candidate!=='patrol'&&(o.moon?!duty(o,candidate):freeItems(o,candidate)<1))continue
   if(candidate==='patrol'&&!repairTarget(o,b.district))continue
   launch(o,b,candidate)
   if(b.mode!=='dock')return
   reason??=b.status
  }
  b.status=reason||'On call'
  return
 }
 if(o.moon&&job!=='patrol'){
  if(b.parcel||!['metal','kits','electronics','seals'].includes(job))return
  const move=duty(o,job)
  if(!move){b.status='Check '+job+' stock and space';return}
  const {src,dst,item}=move
  const result=dispatchPorter(o,marker(src),marker(dst),item,null,b)
  if(typeof result==='string'){b.status=result;return}
  b.parcel={src:src.id,dst:dst.id,item}
  return
 }
 if(job==='metal'&&o.flow?.links.some(l=>l.from==='cut'&&l.item==='metal'&&!l.paused)){
  b.status='Belt serving the cut';return
 }
 const j=contract(job),t=trips[j],e=progress(o)
 const cancelled=()=>{b.job='';b.status='Ready'}
 if(t&&(e.done.includes(j)||e.id===j)||job==='kits'&&!o.kitsLeft)return cancelled()
 if((job==='metal'||job==='kits')&&freeItems(o,job)<1){
  b.status=job==='metal'?'Waiting for ingots':'Pickup reserved';return
 }
 let from=t?.from||[30,-16.5,'Argo'],to=t?.to||[-9,21,'Workshop']
 if(job==='metal')from=[-55,-3,'West cut']
 if(job==='patrol'){
  const gap=repairTarget(o,b.job==='auto'?b.district:'all')
  if(!gap){b.status='Watching lines';return}
  const p=socket(gap.b,gap.k)
  b.line={x:gap.b.x,z:gap.b.z,k:gap.k}
  from=[p.x,p.z,gap.k==='dc'?'DC socket':'Pipe coupling']
 }
 // Hold at a shared source until the previous dispatch has a head start.
 if((job==='metal'||job==='kits')&&o.bots.some(p=>p.ticket===job&&p.mode==='pick'&&distance([p.x,p.z],berth(p.id,o))<7)){
  b.status='Staggering departures';return
 }
 const path=navigation(o),start=home(b,o),out=path(start,from)
 const middle=out&&(job==='patrol'?[]:path(out.at(-1)||start,to))
 const back=middle&&path(middle.at(-1)||out.at(-1)||start,start)
 if(!back){b.status='Route obstructed';return}
 let pos=berth(b.id,o),need=0
 const cost=(points,loaded)=>{
  for(const p of points){need+=distance(pos,p)*drain(loaded)/speed(loaded);pos=p}
  need+=action*drain(loaded)
 }
 cost([start,...out],false);cost(middle,true);cost([...back,berth(b.id,o)],false)
 // Commit only when the entire run including handling and return is covered.
 if(need>capacity-100){b.status='Route exceeds range';return}
 if(b.wh<need+100){b.status='Waiting for charge';return}
 b.mode=job==='patrol'?'fix':'pick';b.ticket=job;b.status='To '+from[2]
 b.path=[start,...out];b.past=[berth(b.id,o)];b.drop=middle;b.back=[...back,berth(b.id,o)]
 b.dest=to[2];b.item=t?.item||(job==='kits'?'field kit':'20 kg ingot')
 b.work=0;b.kw=0
}
function handle(s,b,record){
 const o=s.o,id=b.ticket,j=contract(id)
 let message=''
 if(id==='porter'){b.handoff=true;return}
 if(b.mode==='fix'){
  const {x,z,k}=b.line,g=o.buildings.find(c=>c.x===x&&c.z===z)
  if(g&&reseat(s,g,k,b.x,b.z))message=k==='pipe'?'Water pipe reseated':'Power restored'
 }else if(b.mode==='pick'){
  if(id==='kits'&&o.kitsLeft||id==='metal'&&o.ingots||j>=0){
   if(id==='kits')o.kitsLeft--
   if(id==='metal')o.ingots--
   b.carry=b.item;b.mode='drop';b.path=b.drop;b.status='To '+b.dest
   return
  }
  // Another carrier or a manual pickup took the last unit.
  b.back=b.past.reverse()
 }else if(j>=0){
  const crew=progress(o)
  if(crew.id!==j&&!crew.done.includes(j)){
   // Apply the same one-time reward as a crew EVA without replacing or
   // progressing a different contract the player may already be carrying.
   o.eva={done:crew.done,id:j,carry:true}
   try{if(deliver(s,b.x,b.z)==='done')message=trips[j].name}finally{o.eva=crew}
  }
 }else if(id==='kits'){o.parts++;message='Field kit delivered'}
 else if(id==='metal'){o.metal++;message='20 kg ingot delivered'}
 if(message){b.done++;record(o,b.name+' · '+message,'Returning to the charging berth.')}
 if(b.job===id&&(j>=0||id==='kits'&&!o.kitsLeft))b.job=''
 b.mode='home';b.ticket='';b.carry='';b.path=b.back;b.status='Returning'
}
function aim(b,yaw,dt){
 const d=Math.atan2(Math.sin(yaw-b.yaw),Math.cos(yaw-b.yaw))
 b.yaw+=Math.max(-dt*5,Math.min(dt*5,d))
}
function wear(o,b,step,record){
 // Abrasive regolith loads seals with distance, 25% faster carrying
 // a load. A service stop never interrupts an active handoff.
 b.metres+=step
 const dust=b.dust+step*(b.carry?1.25:1)/serviceDistance
 if(dust>=1&&b.dust<1)record(o,b.name+' · Service due','Finishing this run. Service at the rack costs one kit.')
 b.dust=Math.min(1,dust)
}
export const workerTools={walls,berth,speed,drain,action,wear}
export function robotStep(s,dt,take,enabled,record=()=>{}){
 const o=s.o
 if(!o?.crew)return
 for(const b of bots(o)){
  if(b.escort)continue
  b.kw=0;b.rolling=false
  const pilot=helm(o,'orbit'+(b.id+1))
  if(pilot?.step(s,b,dt,record))continue
  if(b.mode==='dock'){
   aim(b,0,dt)
   if(b.dust>=1&&!b.service&&b.autoService)service(o,b.id,2)
   if(b.service){
    // Service carriage shares the charging contacts. Pay one kit once,
    // then advance only in proportion to power actually delivered.
    const kw=1.2*Math.min(1,b.service/dt)
    if(enabled)b.kw=kw*take(kw)
    b.serviceWh+=b.kw*dt*1000/60
    b.service=Math.max(0,b.service-b.kw*dt/1.2)
    b.status=b.kw?'Servicing':'Service waiting for power'
    if(b.service<1e-8){
     b.service=0;b.dust=0;b.services++;b.status='Service complete';b.wait=0
     record(o,b.name+' · Service complete','Dust seals replaced. Cleared to resume work.')
    }
    continue
   }
   // Charge past a configured minimum if the next job needs more
   // energy. Dispatch first so a departing worker never draws phantom kW.
   if(b.job&&b.dust<1){
    if(b.wh<capacity*b.threshold/100){b.status='Waiting for charge';b.wait=0}
    else{
     b.wait=(b.wait||0)-dt
     if(b.wait<=0){
      b.wait=1;launch(o,b)
      if(b.mode!=='dock')continue
     }
    }
   }
   if(b.wh<capacity){
    const kw=Math.min(1.6,(capacity-b.wh)*60/(dt*900))
    if(enabled)b.kw=kw*take(kw)
    b.gridWh+=b.kw*dt*1000/60
    b.wh=Math.min(capacity,b.wh+b.kw*dt*900/60)
    if(b.kw)b.status='Charging'
    else if(!b.job)b.status='Waiting for power'
   }else if(!b.job)b.status='Ready'
   if(b.parcel&&b.carry)b.status='Loaded · choose a new destination'
   if(b.dust>=1)b.status=b.autoService&&o.parts<=2?'Keep 2 kits · service held':'Service due'
   continue
  }
  if(b.handoff)continue
  const used=Math.min(b.wh,drain(b.carry)*dt)
  b.wh-=used;b.usedWh+=used
  if(b.path.length){
   const [x,z]=b.path[0],dx=x-b.x,dz=z-b.z,d=Math.hypot(dx,dz),step=Math.min(d,speed(b.carry)*dt)
   if(o.moon&&d&&!canMove(o,b,b.x+dx*step/d,b.z+dz*step/d,.38)){
    // A live obstruction can move after dispatch. Hold the parcel, keep
    // the last dock waypoint and replan only after yielding a beat.
    b.standby=(b.standby||0)+dt
    if(b.standby>=.45){
     const [x,z]=b.path.at(-1),next=walkRoute(o,b,{x,z},.4,true)
     if(next&&Math.hypot(x-next.at(-1)[0],z-next.at(-1)[1])<.1)b.path=next
     b.standby=-1
    }
    b.wh+=used;b.usedWh-=used
    continue
   }
   b.standby=0
   wear(o,b,step,record)
   // Reverse onto the contact plate with the pack towards the rack.
   const docking=b.mode==='home'&&b.path.length===1&&d<1.95
   aim(b,docking?0:Math.atan2(dx,dz),dt)
   if(d){b.x+=dx*step/d;b.z+=dz*step/d;b.walk+=docking?-step:step;b.rolling=true}
   if(step===d){
    b.x=x;b.z=z
    if(b.mode==='pick'||b.mode==='fix')b.past.push(b.path[0])
    b.path.shift()
   }
  }else if(b.mode==='home'){
   b.mode='dock';b.status='Docked';b.wait=0
  }else{
   b.status=b.mode==='fix'?'Reseating':b.mode==='pick'?'Loading':'Unloading'
   b.work+=dt
   if(b.work>=action){b.work=0;handle(s,b,record)}
  }
 }
}
