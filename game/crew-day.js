import {specialists} from './vehicle-access.js'
// A saved duty roster. Walkers occupy real ground even when the camera is
// elsewhere. Only the near-field suit rigs are pooled and discarded.
import {streetPlan} from './streets.js'
import {argoPad} from './arrival-camp.js'
import {workerTools} from './robots.js'
import {catalogue} from './layout.js'
import {walkRoute,canMove,clearPoint} from './solids.js'

const roles=[
 ['Reyes','Grower',0x68ebae,['greenhouse','home','water','annex']],
 ['Park','Machinist',0xf7a43d,['smelter','press','assembly','lab','rack']],
 ['Imani','Driver',0x60ceff,['truck','exchange','warehouse','port']],
 ['Costa','Electrician',0xfc7565,['cell','tower','battery','solar','relay']]
]
export const crewColour=p=>roles[p.role][2]
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
const front=(b,x,z)=>({
 x:b.x+Math.cos(b.yaw||0)*x+Math.sin(b.yaw||0)*z,
 z:b.z-Math.sin(b.yaw||0)*x+Math.cos(b.yaw||0)*z
})
const home=b=>b.kind==='home'||b.kind==='annex'
const doorway=(b,side)=>front(b,(b.kind==='home'?1.05:0)+side*.66,catalogue[b.kind].d/2+.64)
const lookup=(o,id)=>o.layout.items.find(b=>b.id===id)||o.buildings.find(b=>b.id===id)
const machineName=b=>catalogue[b?.kind]?.name||b?.name||'equipment'
const van=o=>o.motors?.units?.utility
function enlist(o,b,index,key=''){
 const spec=specialists[key]
 const role=spec?.role??index%4,side=index%2?1:-1
 const [name,job]=spec?spec.name.split(' · '):roles[role]
 const berth=o.camp&&!key?{x:argoPad.x+(index-1)*1.285,z:argoPad.z+7.262}:doorway(b,side)
 return {...(clearPoint(o,berth)||berth),name:name+(spec||index<4?'':' '+(1+Math.floor(index/4))),key,job,role,side,
  home:b.id,task:'',route:[],until:o.t+index*.72,yaw:Math.PI/2,walk:0,stride:0,
  next:0,checks:0,fixes:0,rides:0,naps:0,meals:0,meal:o.life?.meals||0,
  trail:[],shift:-1,inside:false,ride:'',status:'Starting rounds'}
}
function route(o,p,destination){
 const points=walkRoute(o,p,destination,.27,p.blocked>1)
 if(!points)return false
 p.route=points;p.rev=o.layout.rev;p.blocked=0
 return true
}
function dispatch(o,p,b,task,dest=b){
 if(!route(o,p,dest))return false
 p.task=task;p.target=b.id;p.goal={x:dest.x,z:dest.z}
 p.status=task==='truck'?'Walking to the truck':task==='return'?'Heading home':task==='brush'?'Carrying brushes to '+b.name:'Walking to '+machineName(b)
 return true
}
function rest(o,p){
 p.task='';p.target='';p.route=[];p.until=o.t+1;p.walk=0;p.retreat=false;p.wait=0
}
function berth(o,p,h){
 if(dispatch(o,p,h,'return',doorway(h,p.side))||dispatch(o,p,h,'return'))return true
 // If a work point on a tight corner is off the pathfinder grid,
 // retrace a few real footsteps and try again from the open approach.
 if(p.trail.length){
  const last=p.trail.pop()
  p.route=[last];p.task='return';p.goal={x:last[0],z:last[1]}
  p.retreat=true;p.status='Backtracking';p.rev=o.layout.rev
  return true
 }
 p.status='Path home blocked';p.until=o.t+5
 return false
}
// Wait off the wheel path. Board only a stopped UT at its scheduled bay.
function truck(o,p){
 const v=van(o)
 if(o.watch.people.some(q=>q!==p&&(q.ride||q.task==='truck')))return false
 if(!v?.repeat||v.trip||v.mode!=='auto'||!v.dropoff||!v.pickup)return false
 const pin=distance(p,v.dropoff)<distance(p,v.pickup)?v.dropoff:v.pickup
 // Wait on the shoulder, outside the swept wheel path. Even
 // a stopped passenger in front of the bay can prevent docking.
 const curb=streetPlan(o).filter(q=>q.width>=6).map(({a,b})=>{
   if(a[0]===pin.x&&a[1]===pin.z)return {x:b[0],z:b[1]}
   if(b[0]===pin.x&&b[1]===pin.z)return {x:a[0],z:a[1]}
 }).find(Boolean)
 const approach=curb||v.path?.filter(q=>distance(q,pin)>1).sort((a,b)=>distance(a,pin)-distance(b,pin))[0]
   ||(pin===v.pickup?v.dropoff:v.pickup)
 const dx=approach.x-pin.x,dz=approach.z-pin.z,k=3.9/(Math.hypot(dx,dz)||1)
 for(const [x,z] of [[-dz*k,dx*k],[dz*k,-dx*k]]){
  const spot={x:pin.x+x,z:pin.z+z}
  if(canMove(o,p,spot.x,spot.z)&&dispatch(o,p,pin,'truck',spot))return true
 }
 return false
}
function job(o,p,h){
 const tasks=roles[p.role][3]
 // Dry brushing a stationary ORBIT reduces actual accumulated dust. It
 // cannot clear a service lock or interrupt a maintenance order.
 if(p.role===1&&!p.justSwept){
  for(const b of o.bots||[])if(b.dust>.09&&b.dust<1&&!b.service&&distance(p,b)<85){
   const [x,z]=workerTools.berth(b.id,o)
   if(dispatch(o,p,b,'brush',{x,z:z+1.38}))return
  }
 }
 p.justSwept=false
 const sites=o.layout.items.concat(o.buildings)
 for(let n=0;n<tasks.length;n++){
  const kind=tasks[p.next++%tasks.length]
  if(kind==='truck'){
   if(truck(o,p))return
   continue
  }
  const b=sites.filter(q=>q.kind===kind&&!q.off&&distance(q,h)<240&&q.id!==p.last)
   .sort((a,b)=>distance(p,a)-distance(p,b))[0]
  if(b&&dispatch(o,p,b,'inspect',home(b)?doorway(b,p.side):b))return
 }
 // A single cabin is enough to give the first two residents a round.
 const corner=front(h,(p.side*=-1)*4.6,catalogue[h.kind].d/2+1)
 if(!dispatch(o,p,h,'inspect',corner))rest(o,p)
}
function walk(o,p,dt){
 // Two walkers can sidestep forever in a narrow doorway. Count time
 // off course even when the last lateral step succeeded. Stagger the
 // resurvey so one walks around the other instead of mirroring them.
 if(p.blocked>1.5+p.role*.23){
  if(!route(o,p,p.goal)){
   rest(o,p);p.blocked=0
   return true
  }
 }
 const next=p.route[0]
 if(!next)return false
 const dx=next[0]-p.x,dz=next[1]-p.z,d=Math.hypot(dx,dz)
 if(d<.012){p.route.shift();return !!p.route.length}
 const step=Math.min(d,dt*(o.storm?.recall?2.92:1.63)*(o.life?.pace||1))
 const a=Math.atan2(dz,-dx)
 for(const turn of p.blocked>.38?[0,.99,-.99,1.53,-1.53]:[0]){
  const x=p.x-Math.cos(a+turn)*step,z=p.z+Math.sin(a+turn)*step
  if(!canMove(o,p,x,z))continue
  const prev=p.trail.at(-1)
  if(!p.retreat&&(!prev||Math.hypot(prev[0]-p.x,prev[1]-p.z)>1.8)){
   p.trail.push([p.x,p.z])
   if(p.trail.length>9)p.trail.shift()
  }
  p.fromX=p.x;p.fromZ=p.z
  p.x=x;p.z=z;p.yaw=a+turn;p.walk=1;p.stride+=step*3.65
  if(!turn){
   p.blocked=0
   if(d<=step)p.route.shift()
  }else p.blocked+=dt
  return true
 }
 p.blocked+=dt
 return true
}
function ride(o,p){
 const v=van(o)
 if(!v){p.ride='';rest(o,p);return}
 p.x=v.x;p.z=v.z;p.yaw=v.yaw+Math.PI
 // A regional order can supersede a local leg after boarding. Stay
 // aboard until the vehicle is back in the settlement.
 if(Math.abs(v.speed)>.35||v.mode==='manual'||v.trip||distance(p,p.start)>205)return
 if(!o.storm?.recall&&v.repeat&&v.mode==='auto'&&o.t<p.until&&(!v.service||distance(p,p.start)<6))return
 for(const side of [2.05,-2.05,3,-3]){
  const {x,z}=front(v,1,side)
  if(!canMove(o,p,x,z))continue
  if(distance(p,p.start)>6)p.rides++
  p.x=x;p.z=z;p.ride='';p.status='Checking the load';p.trail=[]
  rest(o,p)
  break
 }
}
function duties(o,p,dt){
 const rush=o.storm?.recall
 const shelter=rush&&o.layout.items.find(b=>b.kind==='home'&&b.soilRoof)
 const h=shelter||lookup(o,p.home)
 p.walk=0
 if(p.ride)return ride(o,p)
 if(!h||h.off&&!rush){p.inside=true;rest(o,p);return}
 if(rush){
  if(p.inside){p.status='Taking shelter';return}
  if(!p.rushing||p.task==='return'&&!p.retreat&&p.target!==h.id){
   p.rushing=true;p.until=o.t
   if(!berth(o,p,h))return
  }
  if(!p.task&&!berth(o,p,h))return
  p.status='Rushing to cover'
 }else if(p.rushing){p.rushing=false;if(p.inside)p.status='All clear'}
 const l=o.life
 if(l?.meals>p.meal)p.hungry=true
 // Meridian's penumbral crossings can be just a few seconds. Alternate
 // the duty pairs and let them finish their walk in from the field.
 if((l?.asleep||l?.rotation)&&(o.camp||(o.cycles+p.role)%2===0)&&p.shift!==o.cycles)p.tired=true
 if(p.inside){
  if(p.hungry){p.status='Eating';p.meals++;p.hungry=false;p.meal=l.meals;p.until=o.t+9}
  else if(p.tired&&o.t>=p.until){p.status='Sleeping';p.naps++;p.tired=false;p.shift=o.cycles;p.until=o.t+15}
  if(p.until>o.t||l?.asleep||l?.rotation)return
  if(!canMove(o,p,p.x,p.z))return
  p.inside=false
 }
 if(p.until>o.t)return
 if((p.hungry||p.tired)&&p.task!=='return'&&p.task!=='truck'){
  if(!berth(o,p,h))return
 }
 if(!p.task)job(o,p,h)
 if(!p.task)return
 if(p.rev!==o.layout.rev&&!route(o,p,p.goal)){rest(o,p);return}
 if(walk(o,p,dt))return
 if(p.retreat){rest(o,p);return}
 if(p.task==='return'){
  p.inside=true;rest(o,p);p.status='In the airlock';return
 }
 if(p.task==='truck'){
  const v=van(o)
  p.status='Waiting for UT-01'
  if(v?.service&&!v.trip&&v.mode==='auto'&&Math.abs(v.speed)<.35&&distance(p,v)<5){
   p.ride='utility';p.status='Riding UT-01';p.start={x:v.x,z:v.z};p.until=o.t+70
   p.x=v.x;p.z=v.z
  }else if(!v?.repeat||o.t>p.until+90||p.hungry||p.tired)rest(o,p)
  else p.yaw=Math.atan2(v.z-p.z,p.x-v.x)
  return
 }
 const b=p.task==='brush'?(o.bots||[]).find(b=>b.id===p.target):lookup(o,p.target)
 if(!b){rest(o,p);return}
 p.yaw=Math.atan2(b.z-p.z,p.x-b.x)
 if(p.task==='brush'){
  p.justSwept=true
  if(b.service||b.dust>=1||b.dust<.09){rest(o,p);return}
  if(distance(p,b)>2.1||b.rolling){
   p.status='Waiting at the ORBIT berth'
   p.wait=(p.wait||0)+dt
   if(p.wait>24)rest(o,p)
   return
  }
  p.wait=0
  b.dust=Math.max(0,b.dust-.09)
  p.status='Cleaning '+b.name;p.fixes++
 }else{
  p.status='Checking '+machineName(b)
  p.report=machineName(b)+' · '+(b.why||b.state||'Inspected')
  p.checks++;p.last=b.id
 }
 p.task='';p.until=o.t+6+p.role*.92
}
export function crewStep(o,dt){
 if(!o.moon||o.camp&&!(o.camp.argo>=40)&&!o.growth?.recruits.length)return
 const w=o.watch??={elapsed:0,people:[]}
 if(w.version!==1){
  for(const p of w.people){
   p.name=roles[p.role][0]
   p.trail??=[]
  }
  w.version=1
 }
 w.elapsed+=dt
 if(w.elapsed<.095)return
 const tick=w.elapsed;w.elapsed=0
 const turn=o.growth?(o.camp.argo>=40?3:0):0
 if(w.rev!==o.layout.rev||w.crew!==o.crew||w.flow!==o.flow?.rev||turn!==(w.turn||0)){
  w.turn=turn
  w.flow=o.flow?.rev
  w.rev=o.layout.rev;w.crew=o.crew
  const homes=o.layout.items.filter(home)
  const people=[]
  const slots=o.growth?homes.flatMap(b=>Array(b.bunks?4:2).fill(b)).slice(1):[]
  const recruits=o.growth?.recruits||[]
  const count=o.growth?turn+recruits.length:o.crew-(o.camp?1:0)
  const regular=w.people.filter(p=>!p.key)
  if(homes.length)for(let i=0;i<count;i++){
   const b=slots[i]||homes[Math.floor(i/2)%homes.length]
   const key=o.growth&&i>=turn?recruits[i-turn]:''
   const resident=key?w.people.find(q=>q.key===key):regular[i]
   if(!resident)people.push(enlist(o,b,i,key))
   else{
    resident.home=b.id
    // A new footprint can cover an old work point. Recover at the
    // nearest clear edge and replan instead of walking through the wall.
    if(!resident.ride){
     Object.assign(resident,clearPoint(o,resident))
     resident.rev=-1
    }
    people.push(resident)
   }
  }
  w.people=people
 }
 for(const p of w.people)duties(o,p,tick)
 const v=van(o)
 if(v){
  const rider=w.people.find(p=>p.ride==='utility')
  if(rider||v.passenger)v.passenger=rider?.name||''
 }
}
export function crewCards(o,add,list=[]){
 const truck=list.find(a=>a.id==='UT-01')
 for(const [i,p] of o.watch.people.entries()){
  const cabin=list.find(a=>a.instance===p.home)
  const id='crew'+i
  if(cabin){
   cabin.details+=' · '+p.name+' / '+p.status
   if(!p.inside)cabin.actions.push({label:'Find '+p.name,cmd:'focus:'+(p.ride?'UT-01':id)})
  }
  if(p.ride&&truck)truck.details+=' · '+p.name+' aboard'
  if(p.inside||p.ride)continue
  const target=p.last&&list.find(a=>a.instance===p.last)
  const actions=[]
  if(target)actions.push({label:'Last inspection',cmd:'focus:'+target.id})
  if(cabin)actions.push({label:'Home',cmd:'focus:'+cabin.id})
  const report=(p.key?specialists[p.key].detail+' ':'')+(p.report||'First round of the shift')
  const details=[p.checks+' inspections',p.fixes&&p.fixes+' cleanings',p.rides&&p.rides+' rides',p.meals&&p.meals+' meals',p.naps&&p.naps+' rests']
  add(id,p.name+' · '+p.job,'helmet',p,[.65,.65,1.9],'running',p.status,report,details.filter(Boolean).join(' · '),actions)
 }
}
