// All durations use running shift seconds. Inventories belong to Hab 01.
// A packed or even landed pod cannot feed the workshop until it arrives.
import {nextWork,recipes} from './works.js'
import {stages} from './quarry.js'
import {serviceDistance,workerTools} from './robots.js'
import {goods,kinds} from './supply.js'

const nonnegative=x=>Number.isFinite(x)&&x>0?x:0
const span=180

// Sample actual withdrawals, including construction and emergency actions,
// between ticks. Same-tick gains offset losses. A later shipment never erases
// a prior withdrawal. Store at most 12 occupied 15 s buckets, no frame log.
export function sampleOutlook(s,dt){
 const o=s?.o,p=o?.supply
 if(!p)return
 let u=p.usage
 if(!u||!Array.isArray(u.bins)||u.bins.length>12||
    !u.last||typeof u.last!=='object'||u.bins.length&&
    !(Number.isFinite(u.bins[0]?.t)&&Number.isFinite(u.bins.at(-1)?.t)))
  u=p.usage={t:0,last:{},bins:[]}
 u.t=nonnegative(u.t)+nonnegative(dt)
 while(u.bins.length&&u.t-u.bins[0]?.t>=span-1e-7)u.bins.shift()
 for(const id of kinds){
  const n=nonnegative(o[goods[id].key]),spent=nonnegative(u.last[id])-n
  if(spent>0){
   let b=u.bins.at(-1)
   if(!b||u.t-b.t>=15-1e-7){
    if(u.bins.length===12)u.bins.shift()
    u.bins.push(b={t:u.t})
   }
   b[id]=nonnegative(b[id])+spent
  }
  u.last[id]=n
 }
}

// A forward pass at rated power. Use the real production selector so output
// caps, partial batches, automatic blank cutting and single orders still apply.
// A running batch has already claimed its inputs. No new build orders assumed.
function alloyJobs(o){
 const jobs=[]
 if(o.machine){
  const running=Number(o.casting>0)
  for(let i=0;i<6-nonnegative(o.components)-running;i++)
   jobs.push({t:30*(nonnegative(o.casting)+i),source:'Frame press'})
 }
 if(o.line?.run&&o.line.cell){
  const l={...o.line},shop={line:l,parts:o.parts,metal:1}
  let t=0
  // The largest run is ten kit batches and their five blank cuts.
  for(let i=0;i<18;i++){
   const id=nextWork(shop)
   if(!id||!Object.hasOwn(recipes,id))break
   t+=recipes[id][2]*(1-Math.min(1,nonnegative(l.batch?.u)))
   if(id==='split'){
    if(!l.batch)jobs.push({t:t-recipes.split[2],source:'Assembly cell'})
    l.blanks+=2
   }else{
    if(!l.batch)l.blanks-=id==='drive'?2:1
    if(id==='drive')l.drives++
    else shop.parts+=2
   }
   l.batch=null
   if(!l.repeat&&(id!=='split'||l.product==='split'))break
  }
 }
 // Break an immediate tie for the last ingot as the operator requested.
 const priority=o.line?.priority==='shop'||o.line?.priority==='shared'&&o.line.turn
 return jobs.sort((a,b)=>a.t-b.t||(priority?Number(a.source==='Frame press')-Number(b.source==='Frame press'):0))
}

// Calculate the first dust service at the current travel speed. Charging
// and idle workers with no overdue seal consume nothing in this estimate.
function serviceJobs(o){
 const jobs=[]
 for(const b of o.bots||[]){
  if(b.service||!(b.dust>=1||b.rolling))continue
  const speed=workerTools.speed(b.carry)*(b.carry?1.25:1)
  jobs.push({t:nonnegative(1-b.dust)*serviceDistance/speed,auto:b.autoService})
 }
 return jobs.sort((a,b)=>a.t-b.t)
}

export function fallback(s,id){
 const o=s.o,l=o.line
 if(id==='electronics')return o.factory?.research?.circuits?'Assembly · 3 wire, 2 ceramics and 1 glass make 2 controls':'Research Local controls to print these at an assembly cell'
 if(id==='seals')return o.factory?.research?.cryo?'Assembly · 1 plate and 1 ceramic make 2 seals':'Research Cryogenics to fire seals at an assembly cell'
 if(id==='spares'){
  if(l?.cell&&l.blanks&&o.parts<19)return 'Assembly · 1 blank makes 2 kits in '+recipes.kits[2]+' s'
  if(o.parts>=20)return 'Workshop stocked · printer stops at 20'
  return 'Workshop · 1 kit in '+Math.ceil((1-nonnegative(o.print))*83)+' s at 7 kW'
 }
 if(id==='feed'){
  if(l?.belt&&l.load)return (l.rolling?'Belt':'Resume belt')+' · 1 ingot in '+Math.ceil((1-l.load.u)*(l.boost?16:32))+' s at 1.2 kW'
  if(o.ingots)return 'Send ORBIT for '+o.ingots+' ingot'+(o.ingots===1?'':'s')+' at West cut'
  if(o.quarry&&!o.quarry.bank&&!o.quarry.job&&!o.quarry.bed&&!o.quarry.bin)return 'Extend West cut · 3 kits for a new face'
  return 'Mill 160 kg in '+stages.smelt[1]+' s at 14 kW, then haul 2 ingots'
 }
 return o.depot?.stock?.stores!==0?'North Depot · trade 1 ice pallet for 2 packs':
  'No local packs · top up air, water and power'
}

export function outlook(s,id,etaSeconds){
 if(!Object.hasOwn(goods,id))throw Error('Unknown supply')
 const o=s.o,{key:field,n:size}=goods[id],onHand=nonnegative(o[field]),eta=nonnegative(etaSeconds)
 const bins=o.supply?.usage?.bins
 let count=0,used=0
 if(Array.isArray(bins))for(const b of bins)if(nonnegative(b?.[id])){count++;used+=b[id]}
 // Report a measured three-minute rate, with zero prior draws on a new save.
 // Do not extrapolate a one-off spending burst. For ingots, use the actual
 // remaining production queue in place of yesterday's machining demand.
 const rate=used/span,pace=count>1&&id!=='feed'?rate:0
 const jobs=id==='feed'?alloyJobs(o):id==='spares'?serviceJobs(o):[]
 const scheduled=jobs.filter(j=>j.t<=eta)
 const burn=Math.max(scheduled.length,Math.floor(eta*pace+1e-7))
 const reserve=id==='electronics'?2:id==='seals'?4:id==='spares'?2:id==='feed'?1:Math.max(1,Math.ceil(nonnegative(o.crew)/2))
 const need=burn+reserve,projected=Math.max(0,onHand-burn),shortfall=Math.max(0,need-onHand)
 // Time of the first unfillable request. The automatic ORBIT service policy
 // preserves two kits. A player can always service manually down to zero.
 let seconds=pace?(onHand+1)/pace:Infinity
 const blocked=jobs.find((j,i)=>onHand-i<=(j.auto?2:0))
 if(blocked)seconds=Math.min(seconds,blocked.t)
 // Plan for one emergency pack per pair of crew, not routine consumption.
 // Match the start of the shadow in occupation.windowAt; never assume that
 // sunlight, external power or the fuel cell will fail.
 const dusk=o.shadow?0:(191-nonnegative(o.t)%360+360)%360
 if(id==='stores'&&!onHand)seconds=Math.min(seconds,dusk)
 const late=seconds<=eta
 const risk=late?'late':shortfall?'tight':'safe'
 let why
 if(id==='feed'){
  why=late?blocked.t<1?blocked.source+' waiting for alloy':blocked.source+' will need more alloy':
   !jobs.length?onHand?'No active alloy demand':'No spare alloy for the next order':
   shortfall?'No spare after planned work':'Alloy covers planned work'
 }else if(id==='spares'){
  why=late&&blocked&&seconds===blocked.t?blocked.auto?'Auto service needs 2 kits in reserve':'ORBIT service needs kits':
   late?'Build kits running short at this pace':
   shortfall?'Keep 2 kits for repairs':scheduled.length?'ORBIT service covered':'Repair buffer covered'
 }else if(goods[id].earth){
  why=late?'At this pace the Hab rack will run dry':shortfall?'Keep '+reserve+' '+goods[id].unit+' for flight hardware':'Flight hardware reserve covered'
 }else{
  why=!onHand?o.shadow?'No backup pack in shadow':'No backup pack for next shadow':
   late?'Repeated rescues drain reserves':shortfall?'Keep 1 pack per crew pair':'Emergency reserve covered'
 }
 return {onHand,rate,seconds,need,risk,why,projected,shortfall,pods:Math.ceil(shortfall/size),fallback:fallback(s,id),reserve}
}
