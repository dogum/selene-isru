// A generator only powers its wired neighbourhood. Requests and generation
// are kW. One play second advances one minute on the industrial clock.
import {circuits,busOf,roomFor} from './flow.js'
import {meter} from './factory.js'

const capacity=b=>b.kind==='tower'?8:6
const chargeYield=16/9
function source(b,kw,max,zero){
 b.kw=kw;b.rate=kw/max
 b.why=kw?'Generating':b.off?'Off':zero
 b.state=kw?'running':b.off?'idle':'waiting'
}
function init(o,c,dt,sunAt){
 c.gen=c.kw=c.stored=c.cap=c.fuel=0
 c.banks??=[];c.banks.length=0
 c.cells??=[];c.cells.length=0
 c.feed??=c.nodes.find(b=>['solar','farm','reactor','tower','battery','cell'].includes(b.kind))?.id||''
 for(const b of c.nodes){
  b.circuit=c.feed
  switch(b.kind){
   case 'solar':case 'farm':{
    const max=b.kind==='solar'?9:16
    b.sun=Math.min(1,Math.max(0,sunAt(b.x,b.z)))
    source(b,b.off?0:max*b.sun,max,'In shadow')
    c.gen+=b.kw
    break
   }
   case 'reactor':{
    source(b,b.off?0:Math.min(12,(b.kw||0)+.3*dt),12,'Starting')
    c.gen+=b.kw
    break
   }
   case 'cell':{
    const q=Math.min(b.storage.propellant||0,roomFor(o,b.id,'water'))
    b.available=b.off||o.cell?.mode==='off'?0:Math.min(6,q*chargeYield*60/dt)
    c.fuel+=b.available
    c.cells.push(b)
    break
   }
   case 'battery':case 'tower':
    b.charge??=0
    if(b.off){source(b,0,1,'Off');break}
    c.banks.push(b);c.stored+=b.charge;c.cap+=capacity(b)
    break
  }
 }
 c.left=c.gen+Math.min(c.stored*60/dt,c.banks.length*12)+c.fuel
}
function grant(c,kw){
 const q=Math.min(kw,c.left)
 c.left-=q;c.kw+=q
 return q
}
function settle(o,c,dt){
 const fuelKW=Math.min(c.fuel,Math.max(0,c.kw-c.gen))
 for(const b of c.cells){
  const kw=c.fuel?fuelKW*b.available/c.fuel:0,q=kw*dt/(60*chargeYield)
  source(b,kw,6,!b.storage.propellant?'Needs propellant':!roomFor(o,b.id,'water')?'Water tank full':'Standby')
  if(!q)continue
  b.storage.propellant=Math.max(0,b.storage.propellant-q)
  b.storage.water=(b.storage.water||0)+q
  meter(o,{propellant:q},{water:q})
 }
 c.gen+=fuelKW
 const d=Math.min((c.gen-c.kw)*dt/60,c.cap-c.stored)
 for(const b of c.banks){
  const room=capacity(b)-b.charge
  const q=d>0?d*room/(c.cap-c.stored):d<0&&c.stored?d*b.charge/c.stored:0
  b.charge=Math.max(0,Math.min(capacity(b),b.charge+q))
  b.kw=q*60/dt;b.rate=b.charge/capacity(b)
  b.state=Math.abs(q)>1e-10?'running':b.charge<1e-7?'waiting':b.rate>.999?'full':'idle'
  b.why=b.state==='running'?q>0?'Charging':'Discharging':b.state==='waiting'?'Flat battery':b.state==='full'?'Full':'Standby'
 }
 c.stored=Math.max(0,c.stored+d)
}
export function moonPower(s,dt,sunAt){
 const o=s.o,buses=circuits(o)
 let gen=0,pool=0
 for(const c of buses){
  init(o,c,dt,sunAt);gen+=c.gen;pool+=c.left
 }
 // A belt or pipe needs both its supply and receiving motors. Either
 // end may be wired to a different island. The slower end sets flow.
 const take=(request,id,other)=>{
  if(!(request>0))return 0
  if(id){
   const a=busOf(o,id),b=other&&busOf(o,other)
   if(!a||other&&!b)return 0
   if(!b||b===a)return grant(a,request)/request
   const split=Math.min(request*.5,a.left,b.left)
   return (grant(a,split)+grant(b,split))/request
  }
  // Colony services without a fixed machine use available shore power.
  let need=request
  for(const c of buses){need-=grant(c,need);if(!need)break}
  return (request-need)/request
 }
 // Same priority drives on a common wire brown out at the same rate.
 take.share=(jobs,key='kw')=>{
  for(const c of buses)c.demand=0
  for(const j of jobs){
   const c=busOf(o,(j.b||j).id)
   if(c)c.demand+=j[key]||0
  }
  for(const c of buses)c.share=c.demand?grant(c,c.demand)/c.demand:0
 }
 take.fraction=b=>busOf(o,b.id)?.share||0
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
   const c=busOf(o,a.id)
   if(!c)continue
   const imported=grant(c,need)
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
