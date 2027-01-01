// A generator only powers its wired neighbourhood. Requests and generation
// are kW. One play second advances one minute on the industrial clock.
import {circuitPlan,busOf,links,editLink,roomFor} from './flow.js'
import {meter} from './factory.js'

const capacity=b=>b.kind==='tower'?8:6
const chargeYield=16/9
const sources=new Set(['battery','tower','solar','farm','reactor','cell'])
const sourceNode=b=>sources.has(b.kind)
const priorities=['vital','normal','spare']
export const priorityOf=b=>b.gridPriority??(b.kind==='home'||b.kind==='annex'||b.kind==='relay'?'vital':'normal')
const rank=(c,b)=>priorityOf(b)==='vital'?0:c.protect||priorityOf(b)==='spare'?2:1
const derate=b=>b.derate??1
const dock=(o,plan)=>plan.by.get(o.flow.shore)?.b||plan.home||plan.firstSource

// These views are intentionally per component. The colony totals can hide
// a dead or isolated neighbourhood even while the rest is charging.
export function gridReport(o){
 if(!o?.moon||!o.flow)return []
 const plan=circuitPlan(o),tap=dock(o,plan)
 return plan.islands.map(c=>{
  const nodes=c.nodes,generator=nodes.find(sourceNode)
  const id=generator?.id||nodes[0].id
  const draw=c.kw||0,demand=c.request||0
  return {id,nodes,gen:c.gen||0,draw,demand,shed:Math.max(0,demand-draw),
   stored:c.stored??nodes.reduce((n,b)=>n+(!b.off&&!b.gridOff&&b.charge||0),0),
   cap:c.cap??nodes.reduce((n,b)=>n+(!b.off&&!b.gridOff&&(b.kind==='battery'||b.kind==='tower')?capacity(b):0),0),
   enabled:nodes.some(b=>sourceNode(b)&&!b.gridOff),wired:!!generator,
   nightReserve:nodes.some(b=>b.nightReserve),shore:nodes.includes(tap),dock:tap?.id,fuel:c.fuel||0}
 })
}
export function gridOrder(o,cmd){
 if(!o?.moon||!o.flow)return 'No local grid'
 const [,op,id,value]=cmd.split('.')
 if(op==='breaker'){
  const e=links(o).find(l=>l.id===id&&l.mode==='power')
  if(!e)return 'Choose a power cable'
  const result=editLink(o,id,'toggle')
  if(result)return result
  if(e.paused)e.breaker=true
  return e.paused?'Breaker open · '+id:'Breaker closed · '+id
 }
 const c=busOf(o,id),b=c?.nodes.find(a=>a.id===id)
 if(!b)return 'Check the wiring'
 if(op==='priority'&&priorities.includes(value)){
  b.gridPriority=value
  if(b.skid)b.skid.gridPriority=value
  return id+' · '+(value==='spare'?'Surplus power only':value==='vital'?'Protected load':'Normal load')
 }
 if(op==='reserve'){
  const protect=!c.nodes.some(a=>a.nightReserve)
  for(const a of c.nodes){a.nightReserve=protect;if(a.skid)a.skid.nightReserve=protect}
  return protect?'Shadow reserve · only vital loads use storage and fuel':'Normal dispatch restored'
 }
 if(op==='switch'){
  const plant=c.nodes.filter(sourceNode)
  if(!plant.length)return 'Connect a generator or battery first'
  const open=plant.some(a=>!a.gridOff)
  for(const a of plant)a.gridOff=open
  o.flow.rev++
  return (open?'Grid isolated · ':'Grid restored · ')+id
 }
 if(op==='shore'){
  o.flow.shore=id
  return 'Vehicle and service chargers · '+id
 }
 return 'Check grid setting'
}
function source(b,kw,max,zero){
 const off=b.off||b.gridOff
 b.kw=kw;b.rate=kw/max
 b.why=kw?'Generating':b.gridOff?'Grid isolated':off?'Off':zero
 b.state=kw?'running':off?'idle':'waiting'
}
function init(o,c,dt,sunAt){
 c.gen=c.kw=c.stored=c.cap=c.fuel=c.request=c.reserve=c.ordinary=c.discharge=c.room=0
 c.banks??=[];c.banks.length=0
 c.cells??=[];c.cells.length=0
 c.feed??=c.nodes.find(sourceNode)?.id||''
 c.bands??=[0,0,0]
 c.share??=[0,0,0]
 c.protect=o.shadow&&c.nodes.some(b=>b.nightReserve)
 c.custom=c.protect||c.nodes.some(b=>b.gridPriority)
 for(const b of c.nodes){
  b.circuit=c.feed
  // Reserve the last 1/60 s dispatch until each higher class has been
  // called this step. This protects a late pump against an early refinery.
  // Retaining the last meter reading on the machine keeps save/reload exact.
  if(c.custom){
   const p=rank(c,b)
   const prior=Math.max(0,(b.gridAsk||0)-(b.gridFlex||0))
   if(p===0)c.reserve+=prior
   else if(p===1)c.ordinary+=prior
  }
  b.gridAsk=b.gridDraw=b.gridFlex=0
  const stopped=b.off||b.gridOff
  switch(b.kind){
   case 'solar':case 'farm':{
    const max=b.kind==='solar'?9:16
    b.sun=Math.min(1,Math.max(0,sunAt(b.x,b.z)))*(b.transmission??1)
    source(b,stopped?0:max*b.sun*derate(b),max,'In shadow')
    if(b.kw&&b.transmission<.99)b.why='Dust · '+Math.round(b.transmission*100)+'% transmission'
    c.gen+=b.kw
    break
   }
   case 'reactor':{
    source(b,stopped?0:Math.min(12*derate(b),(b.kw||0)+.3*dt),12,'Starting')
    c.gen+=b.kw
    break
   }
   case 'cell':{
    const q=Math.min(b.storage.propellant||0,roomFor(o,b.id,'water'))
    b.available=stopped||b.frozen||o.cell?.mode==='off'?0:Math.min(6*derate(b),q*chargeYield*60/dt)
    c.fuel+=b.available
    c.cells.push(b)
    break
   }
   case 'battery':case 'tower':
    b.charge??=0
    if(stopped){source(b,0,1,'Off');break}
    c.banks.push(b);c.stored+=b.charge;c.cap+=capacity(b)
    c.discharge+=Math.min(12*dt/60,b.charge)*derate(b)
    c.room+=(capacity(b)-b.charge)*derate(b)
    break
  }
 }
 c.supply=c.left=c.gen+c.discharge*60/dt+c.fuel
}
function ask(c,b,kw){
 b.gridAsk+=kw;c.request+=kw
 if(!c.custom)return 0
 const p=rank(c,b)
 if(p===0)c.reserve=Math.max(0,c.reserve-kw)
 else if(p===1)c.ordinary=Math.max(0,c.ordinary-kw)
 return p
}
function free(c,p){
 // Spare drives can use live sunlight and fission. They never cause a
 // fuel burn or battery draw, even if called before protected loads.
 return p===0?c.left:Math.max(0,p===1?c.left-c.reserve:c.gen-c.kw-c.reserve-c.ordinary)
}
function grant(c,q){
 c.left=Math.max(0,c.left-q);c.kw+=q
 return q
}
function settle(o,c,dt){
 const fuelKW=Math.min(c.fuel,Math.max(0,c.kw-c.gen))
 for(const b of c.cells){
  const kw=c.fuel?fuelKW*b.available/c.fuel:0,q=kw*dt/(60*chargeYield)
  source(b,kw,6,b.frozen?'Frozen outlet':!b.storage.propellant?'Needs propellant':!roomFor(o,b.id,'water')?'Water tank full':'Standby')
  if(!q)continue
  b.storage.propellant=Math.max(0,b.storage.propellant-q)
  b.storage.water=(b.storage.water||0)+q
  meter(o,{propellant:q},{water:q})
 }
 c.gen+=fuelKW
 const d=Math.min((c.gen-c.kw)*dt/60,c.room)
 c.stored=0
 for(const b of c.banks){
  const room=capacity(b)-b.charge
  const q=derate(b)*(d>0?d*room/c.room:d<0&&c.discharge?d*Math.min(12*dt/60,b.charge)/c.discharge:0)
  b.charge=Math.max(0,Math.min(capacity(b),b.charge+q))
  c.stored+=b.charge
  b.kw=q*60/dt;b.rate=b.charge/capacity(b)
  b.state=Math.abs(q)>1e-10?'running':b.charge<1e-7?'waiting':b.rate>.999?'full':'idle'
  b.why=b.state==='running'?q>0?'Charging':'Discharging':b.state==='waiting'?'Flat battery':b.state==='full'?'Full':'Standby'
 }
}
export function moonPower(s,dt,sunAt){
 const o=s.o,plan=circuitPlan(o),buses=plan.islands,by=plan.by,bus=plan.bus,shore=dock(o,plan)
 let gen=0,pool=0
 for(const c of buses){
  init(o,c,dt,sunAt);gen+=c.gen;pool+=c.left
 }
 function local(request,b,heat=false,mobile=false){
  if(!b||!(request>0))return 0
  const c=bus.get(b.id)
  const kw=heat?request:request*derate(b)
  let p
  if(mobile){
   // Reassignable chargers don't inherit a habitat's protected rating.
   b.gridFlex+=kw;b.gridAsk+=kw;c.request+=kw
   p=c.protect?2:c.custom?1:0
  }else p=ask(c,b,kw)
  const paid=grant(c,Math.min(kw,free(c,p)))
  b.gridDraw+=paid
  return paid/request
 }
 // A belt or pipe needs both motors. If they are on different islands,
 // neither can supply the other's half of the bill. Settle simultaneously.
 const take=(request,id,other,drive)=>{
  if(!(request>0))return 0
  if(!other)return local(request,id?by.get(id)?.b:shore,!id,!id)
  const a=drive?drive.a:bus.get(id),b=drive?drive.b:bus.get(other)
  if(!a||!b)return 0
  const u=drive?drive.u:by.get(id).b,v=drive?drive.v:by.get(other).b
  const half=request*.5*Math.min(derate(u),derate(v))
  const pa=ask(a,u,half),pb=ask(b,v,half)
  const shed=(a.protect||b.protect)&&(pa!==0||pb!==0)
  const q=a===b?Math.min(half,free(a,Math.max(pa,pb))*.5):Math.min(half,free(a,shed?2:pa),free(b,shed?2:pb))
  u.gridDraw+=grant(a,q);v.gridDraw+=grant(b,q)
  return 2*q/request
 }
 take.drives=plan.drives
 take.heat=(request,id)=>local(request,by.get(id)?.b,true)
 // Nonessential heat banking runs last, after the productive equipment.
 // Count only accepted kW. Unused heater headroom is never a shortfall.
 take.surplus=(request,id)=>{
  const b=by.get(id)?.b,c=bus.get(id)
  if(!c||!b||!(request>0))return 0
  const kw=grant(c,Math.max(0,Math.min(c.gen-c.kw,request)))
  c.request+=kw;b.gridAsk+=kw;b.gridDraw+=kw;b.gridFlex+=kw
  return kw/request
 }
 // Quote peer jobs before dispatch, sharing any marginal power equally in
 // proportion to demand, independent of construction or placement order.
 take.share=(jobs,key='kw')=>{
  for(const c of buses)c.bands.fill(0)
  for(const j of jobs){
   const b=j.b||j,c=bus.get(b.id)
   if(!c)continue
   const kw=(j[key]||0)*derate(b),p=ask(c,b,kw)
   c.bands[p]+=kw
  }
  for(const c of buses)for(let k=0;k<3;k++){
   const want=c.bands[k]
   c.share[k]=want?grant(c,Math.min(free(c,k),want))/want:0
  }
  for(const j of jobs){
   const b=j.b||j
   if(bus.has(b.id))b.gridDraw+=(j[key]||0)*take.fraction(b)
  }
 }
 take.fraction=b=>{
  const c=bus.get(b.id)
  return c?derate(b)*c.share[c.custom?rank(c,b):0]:0
 }
 o.noLink=true
 for(const b of o.buildings)if(b.kind==='relay'){
  b.rate=b.off?0:take(.5,b.id)
  b.kw=b.rate*.5
  if(b.rate>.999)o.noLink=false
  b.why=b.off?'Off':b.rate>.999?'Connected':'No power'
  b.state=b.off?'idle':b.rate>.999?'running':'waiting'
 }
 // District skids retain their local DC backplane and storage ledger.
 // Any wired skid acts as a one-way import. One request per district
 // prevents duplicate power when two taps share the same source.
 for(const d of o.region?.districts||[]){
  d.gridKW=0
  if(d.status!=='running')continue
  const active=d.items.filter(a=>a.state!=='planned'&&a.state!=='building')
  const full=active.every(a=>a.kind!=='tank'||a.storage.water>=a.capacity.water-1e-7)
  let need=full?0:active.reduce((q,a)=>q+(a.state==='fault'?0:a.inputs.power||0),0)
  if(d.ticket)need+=.8
  if(d.charge<d.size-.001)need=Math.max(need,Math.min(6,(d.size-d.charge)*60/dt))
  for(const a of active){
   if(need<1e-8)break
   const c=bus.get(a.id)
   if(!c?.feed)continue
   const imported=need*take(need,a.id)
   d.gridKW+=imported;need-=imported
  }
 }
 function finish(){
  s.gen=s.draw=s.cap=s.battery=0
  for(const c of buses){
   settle(o,c,dt)
   s.gen+=c.gen;s.draw+=c.kw;s.cap+=c.cap;s.battery+=c.stored
  }
 }
 return {gen,pool,take,finish}
}
