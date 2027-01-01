// Field operations are local. A shipment changes storage only on a physical
// handoff. kg, litres, kW and kWh use the colony's one-minute-per-second clock.
// Each entry is a build recipe as well as its persisted material interface.
// Solar includes a battery cabinet. A rack and folded survey unit arrive with
// the beacon. The remaining four skids each need one kit and a local worker.
import {drillBeacon,surveyAt} from './ore.js'

// A district taps a deep reserve at the beacon. Record its finite mass
// once, when the first drill bites. Replacing the rig never restocks it.
export function tapField(o,d){
 if(!o.moon||d.initial)return
 d.grade=drillBeacon(o,o.sites[d.index])
 d.deposit=d.initial=Math.round(d.grade*350)
}
export const fieldParts={
 survey:{capacity:{},inputs:{},outputs:{survey:1},seconds:8},
 rack:{capacity:{kits:12},inputs:{kits:1},outputs:{kits:1}},
 solar:{capacity:{charge:9},inputs:{sun:1},outputs:{power:19},seconds:7.5},
 drill:{capacity:{ice:18},inputs:{deposit:.8,power:5},outputs:{ice:.8},seconds:7.5},
 plant:{capacity:{},inputs:{ice:.8,power:10},outputs:{water:.64},seconds:7.5,service:{litres:300,seconds:12,power:.8,kits:1}},
 tank:{capacity:{water:240},inputs:{water:1},outputs:{water:1},seconds:7.5}
}
const kinds=Object.keys(fieldParts),deploy=['solar','drill','plant','tank']
const stores={kits:'rack',water:'tank',ice:'drill',charge:'solar'}
const slots=(d,key)=>d.items.filter(a=>a.kind===stores[key]&&Object.hasOwn(a.capacity,key)&&
 (key!=='charge'||built(a)))
export function stock(d,key){
 return slots(d,key).reduce((n,a)=>n+a.storage[key],0)
}
function room(d,key){
 return slots(d,key).reduce((n,a)=>n+a.capacity[key]-a.storage[key],0)
}
// Either the whole transfer fits or no bins change. Stable list order gives
// deterministic drain and fill even with multiple racks or reservoirs.
export function change(d,key,n){
 if(!Object.hasOwn(stores,key)||!Number.isFinite(n)||key==='kits'&&!Number.isSafeInteger(n))return false
 const bins=slots(d,key)
 if(!bins.length||n>room(d,key)+1e-8||-n>stock(d,key)+1e-8)return false
 for(const a of bins){
  const s=a.storage[key],next=Math.min(a.capacity[key],Math.max(0,s+n))
  a.storage[key]=next
  n-=next-s
  if(!n)break
 }
 return true
}
export function fieldItem(id,kind,x,z){
 const {capacity,inputs,outputs,seconds}=fieldParts[kind]
 const storage=Object.fromEntries(Object.keys(capacity).map(key=>[key,0]))
 return {id,kind,x,z,storage,capacity:{...capacity},inputs:{...inputs},outputs:{...outputs},seconds:seconds||0,
  duty:0,progress:0,state:kind==='rack'?'online':'planned',yaw:0,kw:0}
}
export function createDistrict(o,i){
 const s=o.sites[i],z=s.z,id='field'+i
 // A legal legacy bore may lie anywhere within 16 m of the beacon.
 // Leave a full truck turning circle around the bay and room for the rack.
 const clear=(x,z,r)=>!(o.buildings||[]).some(b=>Math.hypot(b.x-x,b.z-z)<r)
 const x=s.x+(clear(s.x+16,z,7)?21:29)
 const bay=[18,26,34].map(r=>({x:s.x,z:z+(z<0?r:-r)}))
  .find(b=>clear(b.x,b.z,8)&&clear(b.x+6,b.z,6))
 if(!bay)throw Error('No field bay clear')
 const layout=[['survey',8,25],['rack',bay.x+6,bay.z],['solar',x,z-10],['drill',x-5,z],['plant',x+2,z],['tank',x+9,z]]
 const items=layout.map(([kind,x,z],n)=>fieldItem(id+'-'+n,kind,x,z))
 const initial=Math.round(s.grade*350)
 return {id,index:i,name:s.name,x,z,bay,items,grade:s.grade,...(o.moon?{polar:o.moon.site==='connecting-ridge'}:{}),
  status:s.scanned?'surveyed':'unknown',alert:'',issue:'',maintenance:false,ticket:'',work:0,progress:0,
  kw:0,gen:0,size:9,charge:0,initial,deposit:initial,produced:0,repairs:0,health:100,
  generated:0,consumed:0,spilled:0,loss:0,built:0,tailings:0}
}

const eps=1e-8
function signal(d,issue='',message=''){
 d.issue=issue;d.alert=message
}
function say(o,d,record,message){
 record?.(o,d.name,message)
}
const crew=d=>d.items.find(a=>a.kind==='survey')
const built=a=>!['planned','building'].includes(a.state)
function move(a,x,z,dt){
 const dx=x-a.x,dz=z-a.z,s=Math.hypot(dx,dz)
 if(s<1e-6)return true
 // The worker travels at ground speed. Its sensor pass and skid jobs use
 // operation time. Reissuing an order never transports the worker.
 const f=Math.min(1,3*dt/s)
 a.yaw=Math.atan2(dx,dz);a.x+=dx*f;a.z+=dz*f
 return f===1
}
function viewProgress(d){
 const plan=d.items.filter(a=>deploy.includes(a.kind))
 const next=plan.find(a=>!built(a))
 d.progress=plan.length?(d.built+(next?.state==='building'?next.progress-1:0))/plan.length:0
 return next
}
// A placed module fills a planned role immediately. The standard four-kit
// package and the player's individually paid skids can share one worksite.
export const kitsNeeded=d=>d.items.filter(a=>deploy.includes(a.kind)&&a.state==='planned').length
export function refreshDistrict(d){
 const plan=d.items.filter(a=>deploy.includes(a.kind))
 d.built=plan.filter(a=>built(a)).length
 const missing=plan.filter(a=>!built(a)).map(a=>a.kind)
 d.progress=d.built/plan.length
 d.health=d.items.reduce((n,t)=>Math.min(n,health(t)),100)
 d.charge=stock(d,'charge')
 d.size=d.items.reduce((n,t)=>n+(t.capacity.charge||0),0)
 if(missing.length){
  d.status='surveyed'
  d.kw=d.gen=0
  for(const a of plan)if(built(a)&&a.state!=='fault'){a.kw=0;a.state='idle'}
  signal(d,'kits','Needs '+missing.join(', '))
 }else{
  if(d.status!=='paused')d.status=d.deposit+stock(d,'ice')<eps?'depleted':'running'
  signal(d)
 }
}
export function districtAction(o,d,cmd){
 if(!o?.crew)return 'Await crew landing'
 if(!d)return 'Select a field'
 if(o.moon?.site==='apollo-17'&&cmd==='start')return 'Dry mare · drill for ilmenite here'
 if(o.noLink)return 'Restore the relay'
 const a=crew(d)
 switch(cmd){
  case 'survey':
   if(d.status!=='unknown')return 'Survey already assigned'
   if(o.sites[d.index].scanned){d.status='surveyed';break}
   a.state='active';d.status='surveying'
   break
  case 'start':
   if(d.status!=='surveyed')return 'Survey the field first'
   d.status='building';a.state='active'
   break
  case 'service':
   // A standing assignment survives loss of the uplink. If a worker is
   // carrying a kit it always finishes the job before standing down.
   d.maintenance=!d.maintenance
   return ''
  case 'repair':{
   if(d.ticket)return 'Worker already assigned'
   const target=serviceTarget(d)
   if(!target)return 'No service due'
   if(stock(d,'kits')<fieldParts[target.kind].service.kits)return 'Send a service kit'
   d.ticket=target.id
   break
  }
  case 'pause':
   if(d.status!=='running')return 'Plant is not running'
   d.status='paused';break
  case 'resume':
   if(d.status!=='paused')return 'Plant is not paused'
   d.status='running';break
  default:return 'Unknown field order'
 }
 signal(d)
 return ''
}
function surveyStep(o,d,a,dt,record){
 if(o.noLink){signal(d,'relay','Restore the relay');return}
 const s=o.sites[d.index]
 if(!move(a,s.x+3,s.z-2,dt))return
 a.progress=Math.min(1,a.progress+dt/a.seconds)
 if(a.progress>=1-eps){
  a.state='idle';a.progress=1;d.status='surveyed'
  if(o.moon){
   const wet=o.moon.site==='connecting-ridge'
   const reading=surveyAt(o,s.x,s.z,wet?'miner':'drill')
   say(o,d,record,reading+(wet?' · run a cable from the ridge to power extraction.':' · deploy a regolith drill.'))
   return
  }
  say(o,d,record,'Worker confirmed a '+d.grade+'% deposit. Send four kits to open extraction.')
 }
}
function assemble(o,d,a,dt,record){
 const b=viewProgress(d)
 if(!b)return
 const distance=b.kind==='solar'?3.8:2.9
 const arrived=move(a,b.x,b.z+distance,dt)
 if(b.state==='planned'){
  const missing=kitsNeeded(d)-stock(d,'kits')
  if(missing>0){signal(d,'kits','Send '+missing+(missing===1?' kit':' kits'));return}
  if(!arrived)return
  if(!change(d,'kits',-1))return
  b.state='building';d.built++
 }
 a.yaw=Math.PI
 b.progress=Math.min(1,b.progress+dt/b.seconds)
 if(b.progress>=1-eps){
  b.state='online';b.progress=0
  if(b.kind==='drill')tapField(o,d)
 }
 if(!viewProgress(d)){
  d.status='running';a.state='idle';a.progress=0
  say(o,d,record,'Extraction commissioned. Load water at the field bay.')
 }
}
// Nameplate generation is clipped only after the battery and electrical
// demand are both met. The energy ledger includes storage losses.
const efficiency=.95
function startPower(o,d,dt,shade){
 let empty=0,gen=d.gridKW||0
 for(const a of d.items){
  if(a.kind==='solar'){
   const panel=a.placed?o?.layout?.items?.find(b=>b.id===a.id):a
   a.kw=built(a)?a.outputs.power*(1-shade)*(panel?.transmission??1)*(panel?.derate??1):0
   gen+=a.kw;empty+=a.capacity.charge
  }
 }
 d.kw=0;d.gen=gen;d.size=empty
 return gen+stock(d,'charge')*60*efficiency/dt
}
function closePower(d,dt){
 const elapsed=dt/60
 const net=(d.gen-d.kw)*elapsed
 d.generated+=d.gen*elapsed;d.consumed+=d.kw*elapsed
 if(net>0){
  const stored=Math.min(net*efficiency,room(d,'charge'))
  change(d,'charge',stored)
  d.loss+=stored/efficiency-stored;d.spilled+=Math.max(0,net-stored/efficiency)
 }else if(net<0){
  change(d,'charge',net/efficiency)
  d.loss+=net-net/efficiency
 }
 d.charge=stock(d,'charge')
 for(const a of d.items)if(a.kind==='solar'&&built(a)){
  a.state=a.kw>eps?'active':'idle';a.progress=a.storage.charge/a.capacity.charge
 }
}
function runPlant(d,dt,available,isolated=''){
 const empty=room(d,'water')
 if(empty<eps){signal(d,'full','Collect water');return}
 if(available<eps){signal(d,'power',d.polar?'Permanent shadow · wire a field skid to ridge power':'Waiting for sunrise');return}
 // Only draw power for material actually moved. Share the available power
 // proportionally across upstream and downstream stages on partial supply.
 const demand=d.items.reduce((k,a)=>k+(built(a)&&a.id!==isolated&&a.state!=='fault'?(a.inputs.power||0):0),0)
 const throttle=demand?Math.min(1,available/demand):0
 const grade=d.polar?d.grade/5.6:Math.min(1.2,.9+Math.max(0,d.grade-4.8)/28)
 for(const a of d.items)if(a.kind==='drill'&&built(a)&&a.state!=='fault'){
  const quantity=Math.min(d.deposit,a.capacity.ice-a.storage.ice,dt*throttle*grade*a.outputs.ice)
  if(quantity<=0)continue
  d.deposit-=quantity;a.storage.ice+=quantity
  a.kw=a.inputs.power*quantity/(dt*grade*a.outputs.ice)
  a.progress=(a.progress+quantity/4)%1
  a.state='active';d.kw+=a.kw
 }
 for(const a of d.items)if(a.kind==='plant'&&a.id!==isolated&&built(a)&&a.state!=='fault'){
  const remaining=fieldParts[a.kind].service.litres-a.duty
  const quantity=Math.min(dt*throttle,remaining/a.outputs.water,stock(d,'ice')/a.inputs.ice,room(d,'water')/a.outputs.water)
  if(quantity<=0)continue
  const ice=quantity*a.inputs.ice,water=quantity*a.outputs.water
  change(d,'ice',-ice);change(d,'water',water)
  d.produced+=water;d.tailings+=ice-water;a.duty+=water
  a.kw=a.inputs.power*quantity/dt;d.kw+=a.kw
  a.progress=(a.progress+water/8)%1
  a.state=remaining-water<eps?'fault':'active'
  if(a.state==='fault')a.kw=0
 }
 if(d.deposit+stock(d,'ice')<eps){
  d.status='depleted'
  signal(d,'depleted','Deposit exhausted')
 }
}
// The still's filter measures actual throughput. Idle time never causes a
// forced event. Service uses one physical kit, one worker and local power.
// Auto service waits until the cartridge is spent. Operators can instead
// intervene in the last 20 percent of life to use a quiet period.
function health(a){
 const plan=fieldParts[a.kind].service
 return plan?Math.max(0,100*(1-a.duty/plan.litres)):100
}
const serviceTarget=d=>d.items.find(a=>a.state==='fault')||d.items.find(a=>health(a)<=20+eps)
function maintain(o,d,a,dt,available,record){
 a.kw=0
 const b=d.ticket?d.items.find(t=>t.id===d.ticket):serviceTarget(d)
 if(!b)return false
 const plan=fieldParts[b.kind].service
 if(!d.ticket){
  if(stock(d,'kits')<plan.kits)signal(d,'kits','Send a service kit')
  else if(b.state!=='fault')signal(d,'service','Service in '+Math.ceil(plan.litres-b.duty)+' L')
  else if(!d.maintenance)signal(d,'service','Replace filter')
  else d.ticket=b.id
  if(!d.ticket)return b.state==='fault'
 }
 a.state='active'
 if(!d.work){
  const rack=d.items.find(x=>x.kind==='rack'&&x.storage.kits>=plan.kits)
  if(!rack){signal(d,'kits','Send a service kit');return true}
  signal(d,'service','Collecting kit')
  if(move(a,rack.x,rack.z+2.5,dt)&&change(d,'kits',-plan.kits))d.work=eps
  return true
 }
 if(!move(a,b.x,b.z+2.5,dt)){signal(d,'service','Kit on the way');return true}
 if(available<eps){signal(d,'power','Service needs power');return true}
 a.yaw=Math.PI
 a.kw=Math.min(available,plan.power)
 d.kw+=a.kw;d.work+=a.kw/plan.power*dt/plan.seconds
 signal(d,'service','Replacing filter')
 if(d.work>=1-eps){
  d.work=0;d.repairs++;d.ticket=''
  a.state='idle';b.duty=0;b.state='online'
  signal(d)
  say(o,d,record,'Filter replaced. One service kit used.')
 }
 return true
}
export function districtStep(o,d,dt,record,shade=o.shadow?1:0){
 if(!o?.crew||!Number.isFinite(dt)||dt<=0)return
 if((d.status==='unknown'||d.status==='surveying')&&o.sites[d.index].scanned){
  d.status='surveyed'
  if(crew(d).state!=='planned')crew(d).state='idle'
  signal(d)
 }
 if(['unknown','surveyed'].includes(d.status))return
 signal(d)
 const a=crew(d)
 if(d.status==='surveying'){surveyStep(o,d,a,dt,record);return}
 const available=startPower(o,d,dt,Math.max(0,Math.min(1,shade)))
 for(const b of d.items)if((b.kind==='drill'||b.kind==='plant')&&built(b)&&b.state!=='fault'){
  b.kw=0;b.state='idle'
 }
 if(d.status==='building')assemble(o,d,a,dt,record)
 else if(d.status==='depleted')signal(d,'depleted','Deposit exhausted')
 else{
  const servicing=maintain(o,d,a,dt,available,record)
  // A service stop on one still does not idle its healthy neighbours.
  if(servicing&&d.status==='running'&&d.items.some(t=>t.kind==='plant'&&t.state!=='fault'&&t.id!==d.ticket)){
   runPlant(d,dt,Math.max(0,available-d.kw),d.ticket)
  }else if(!servicing){
   if(d.status==='paused')signal(d,'','Production paused')
   else runPlant(d,dt,available)
  }
 }
 d.health=d.items.reduce((n,t)=>Math.min(n,health(t)),100)
 closePower(d,dt)
 for(const tank of slots(d,'water'))if(built(tank)){
  tank.progress=tank.storage.water/tank.capacity.water
  tank.state=d.kw>0?'active':'idle'
 }
}

const finite=n=>Number.isFinite(n)&&n>=-eps
const percent=n=>finite(n)&&n<=1+eps
export function checkDistrict(d){
 const bad=()=>{throw Error('Invalid district')}
 if(!d||!Number.isSafeInteger(d.index)||d.index<0||d.id!=='field'+d.index||
   !Number.isFinite(d.x+d.z+d.bay?.x+d.bay?.z)||typeof d.name!=='string'||
   !['unknown','surveying','surveyed','building','running','paused','depleted'].includes(d.status)||
   !['','kits','power','full','service','relay','depleted','water'].includes(d.issue)||
   typeof d.alert!=='string'||typeof d.maintenance!=='boolean'||
   ![d.gridKW??0,d.kw,d.gen,d.grade,d.charge,d.size,d.initial,d.deposit,d.produced,d.repairs,d.health,
    d.generated,d.consumed,d.spilled,d.loss,d.built,d.tailings].every(finite)||
   !percent(d.work)||!percent(d.progress)||d.health>100+eps||
   !Array.isArray(d.items)||d.items.length<kinds.length||
   new Set(d.items.map(a=>a?.id)).size!==d.items.length)bad()
 for(const a of d.items){
  const spec=fieldParts[a?.kind]
  if(typeof a?.id!=='string'||!kinds.includes(a?.kind)||!Number.isFinite(a.x+a.z+a.yaw)||
    !['planned','building','online','idle','active','fault'].includes(a.state)||
    !finite(a.kw)||!finite(a.duty)||a.duty>(spec.service?.litres||0)+eps||
    (a.state==='fault'&&(!spec.service||health(a)>eps))||!percent(a.progress)||a.seconds!==(spec.seconds||0))bad()
  for(const k of ['capacity','inputs','outputs','storage']){
   const shape=k==='storage'?spec.capacity:spec[k]
   if(!a[k]||Object.keys(a[k]).length!==Object.keys(shape).length)bad()
   for(const [key,value] of Object.entries(shape)){
    const n=a[k][key]
    if(!finite(n)||(k==='storage'?n>a.capacity[key]+eps||key==='kits'&&!Number.isSafeInteger(n):n!==value))bad()
   }
  }
 }
 for(const kind of kinds)if(!d.items.some(a=>a.kind===kind))bad()
 if(typeof d.ticket!=='string'||d.ticket&&!d.items.some(a=>a.id===d.ticket&&fieldParts[a.kind].service)||
    d.work&&!d.ticket||!Number.isSafeInteger(d.repairs)||
    Math.abs(d.health-d.items.reduce((n,t)=>Math.min(n,health(t)),100))>eps)bad()
 if(Math.abs(d.initial-d.deposit-d.produced-d.tailings-stock(d,'ice'))>1e-5||
   Math.abs(d.generated-d.consumed-d.spilled-d.loss-d.charge)>1e-5||
   Math.abs(d.charge-stock(d,'charge'))>1e-5||d.charge>d.size+eps||
   d.built!==d.items.filter(a=>deploy.includes(a.kind)&&a.state!=='planned').length||
   d.status==='running'&&d.items.some(a=>deploy.includes(a.kind)&&!built(a)))bad()
}
