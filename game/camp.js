// A first watch starts on the same survey grid used for free construction.
// Only the freight manifest and the pilot's provisions come down with us.
import {prepareBerths} from './dawn.js'
import {startGrowth,allowance} from './growth.js'
import {newSite} from './sandbox.js'
import {newArrival,skipApproach,exitPose} from './arrival-camp.js'
import {elevation} from './relief.js'
import {manifest,cases,carried,aboard,caseNames,early,hulls} from './camp-kit.js'
import {startLife,lifeOrder} from './life.js'
import {unit,bots,workerTools,capacity} from './robots.js'
import {path} from './boots.js'
import {yardBodies,canMove} from './solids.js'
import {hits} from './shapes.js'

export function firstLanding(site,skip=false,seed){
 const s=newSite(site,seed),o=s.o,c=o.camp=newArrival(site)
 manifest(c,site)
 c.freightCredit=allowance
 o.factory.research={}
 Object.assign(o,{parts:0,raw:0,components:0,kitsLeft:0,bots:[],records:[]})
 startLife(s)
 if(skip){skipApproach(c,(x,z)=>elevation(site,x,z));touchCamp(o)}
 const [x,z,az,look]=exitPose(c)
 return {sim:s,mode:'suit',pos:[x,z],camera:{view:'suit',boots:[x,z],az,look,range:3.6},
  rover:{x:-18,z:18,yaw:0,speed:0,km:0,lamps:false},goal:-1}
}
export function touchCamp(o){
 const c=o.camp
 if(c.feet||c.stage!=='boots')return
 const [x,z]=exitPose(c)
 c.feet={x,z}
 if(c.flight.rough){
  o.life.food-=2
  c.signals.push('Hard contact · two meal packs lost. The rest of the cargo is safe.')
 }else c.signals.push('Boots down · three cargo ships ahead. Your suit has three days of air.')
}
export function syncFeet(o,cam){
 if(!o?.camp||o.camp.stage!=='boots')return
 const [x,z]=cam.snapshot().boots
 o.camp.feet={x,z}
}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function campOrder(o,action){
 const c=o.camp,[verb,id]=action.split('.'),feet=c.feet
 if(!feet)return 'Still aboard'
 if(o.life.rescue>0)return 'Shelter sealed · waiting for relief'
 if(o.life.asleep&&verb!=='wake')return 'Off watch'
 const p=cases(o).find(p=>p.serial===id),bay=c.cargo[verb==='open'?id:id?.split('-')[0]]
 const suit=aboard(o)
 if(verb==='stow'){
  if(!suit)return 'Your hands are free'
  const hold=c.cargo[suit.serial.split('-')[0]]
  if(gap(feet,hold)>11)return 'Return to hold '+(c.cargo.indexOf(hold)+1)+' to stow'
  suit.taken=false;suit.carrier=''
  return 'Case secured in its hold'
 }
 if(verb==='pass'){
  const b=o.bots[Number(id)]
  if(!b?.escort||gap(b,feet)>6)return 'Wait for your partner to catch up'
  const load=aboard(o,'orbit'+b.id)
  if(!suit&&!load)return 'Bring a case'
  if(load)load.carrier='suit'
  if(suit)suit.carrier='orbit'+b.id
  b.carry=suit?caseNames[suit.kind]:''
  return b.name+(b.carry?' · carrying '+b.carry:' · ready')
 }
 if(verb!=='open'&&verb!=='take')return lifeOrder(o,verb)
 if(!bay||gap(feet,bay)>11)return 'Walk to the hold to unload'
 c.lastWork=o.t
 if(verb==='open'){bay.open=true;return 'Hold open · cargo seals intact'}
 if(!bay.open||!p||p.taken)return 'Check the manifest'
 if(!early(o)&&p.kind!=='ice'&&p.kind!=='robot')return 'Equipment is available in Build'
 if(p.kind==='robot'){
  if(o.bots.length>=(o.growth?4:2))return 'All workers are on duty'
  const b=unit(o.bots.length,o)
  // The two workers in the original holds carry charged EVA packs even
  // if a purchased worker was assigned the first dock before they woke.
  b.wh=capacity
  // Step off beside the hatch, clear of the pilot and any nearby kit.
  const walls=[...yardBodies(o),[feet.x,feet.z,.8]]
  const spot=[0,1.35,-1.35,2.7,-2.7].map(dx=>({x:bay.x+dx,z:bay.z+6.6}))
   .find(p=>!block(p.x,p.z,0,false,walls)&&canMove(o,p,p.x,p.z,.38))
  if(!spot)return 'Clear a space in front of the hatch for ORBIT'
  Object.assign(b,spot,{escort:true,greeting:2.25,status:'With you',mode:'escort',
   yaw:Math.atan2(feet.x-spot.x,feet.z-spot.z)})
  o.bots.push(b);bots(o)
  p.taken=true;p.carrier='used'
  if(!early(o))return b.name+' · reporting to the charging berth'
  return b.name+' · “I see you. I’ll keep close and carry a case.”'
 }
 if(p.kind==='ice'){
  p.taken=true;p.carrier='used';o.life.ice+=16.2
  return '16.2 kg of ice · load it at a water station or O₂ plant'
 }
 if(suit)return 'Place your case, stow it or hand it to ORBIT'
 p.taken=true;p.carrier='suit'
 return caseNames[p.kind]+' · carry it to a clear spot and open Build'
}
const block=(x,z,h,all,walls)=>walls.some(b=>hits(b,x,z,.38))
function follow(o,b,dt){
 const c=o.camp,goHome=!early(o)&&!b.carry
 const [x,z]=workerTools.berth(b.id,o),goal=goHome?{x,z}:c.feet
 const d=gap(b,goal)
 b.rolling=false
 if(b.greeting>0)b.greeting=Math.max(0,b.greeting-dt)
 if(d<(goHome?.08:2+b.id*.7)){
  if(goHome){b.escort=false;b.mode='dock';b.status='Docked'}
  else b.yaw=Math.atan2(goal.x-b.x,goal.z-b.z)
  return
 }
 b.rethink=(b.rethink||0)-dt
 if(b.rethink<=0||b.rev!==o.layout.rev||b.returning!==goHome){
  b.rethink=.75;b.rev=o.layout.rev;b.returning=goHome
  const walls=[...yardBodies(o)]
  b.trail=path(b,goal,block,walls,o.moon.limit)
 }
 const dest=b.trail?.[0]
 if(!dest||b.wh<=0)return
 const bearing=Math.atan2(dest.x-b.x,dest.z-b.z),step=Math.min(gap(b,dest),dt*(b.carry?2.65:3.05))
 if(!canMove(o,b,b.x+Math.sin(bearing)*step,b.z+Math.cos(bearing)*step,.38)){b.rethink=0;return}
 b.yaw=bearing;b.walk+=step;b.metres+=step;b.rolling=true
 b.x+=Math.sin(bearing)*step;b.z+=Math.cos(bearing)*step
 b.wh-=step*.12;b.usedWh+=step*.12
 if(gap(b,dest)<.001)b.trail.shift()
}
export function campStep(o,dt){
 const c=o.camp
 if(!c?.feet)return
 for(const b of o.bots)if(b.escort)follow(o,b,dt)
 const l=o.life
 if(l.breath&&!c.breathed){
  c.breathed=true
  c.signals.push('First breath · the air in your habitat came from lunar ice.')
 }
 if(l.notice&&c.notice!==l.notice){
  c.notice=l.notice
  if(!l.notice.startsWith('First breath'))c.signals.push(l.notice)
 }
 if(l.morning&&!c.released){
  c.released=true
  // Repacked stock stays with its machine until the next matching
  // placement. Release the carriers to the regular dispatch roster.
  for(const p of cases(o)){
   if(['robot','ice'].includes(p.kind)||p.carrier==='placed')continue
   if(p.carrier.startsWith('orbit'))o.bots[Number(p.carrier.slice(5))].carry=''
   p.taken=true;p.carrier='used'
  }
  startGrowth(o)
  c.signals.push('First morning · your remaining cases are in Build. Open Colony to plan the next watch.')
 }
 if(o.growth&&!o.growth.legacy&&!c.rack)prepareBerths(o)
 if(c.signals.length>5)c.signals.shift()
}
