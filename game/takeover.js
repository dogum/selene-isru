import {owns} from './vehicle-access.js'
// Live handoff for the original production machines. The cab writes a pilot's
// intent. Only the existing plant clock can debit energy, soil, ice or parts.
import {drivers,helm,clamp,harvesters,localMiner} from './helm.js'
import {bank,capacity,walk,obstructions} from './civil.js'
import {fleet,direct,vehicle,crawlerDock,transit,crawlerSpeed} from './fleet.js'
import {fresh,location,next,stages} from './quarry.js'
import {running} from './circuits.js'

const isHauler=id=>id==='crawler'||id==='crawler2'
const isQuarry=id=>id==='tipper'||id==='excavator'
const flat=()=>0
function stage(o,id){
 if(!o?.crew||!owns(o,id))return false
 if(o.moon&&isQuarry(id))return false
 if(id==='miner')return !o.moon||o.layout.items.some(b=>b.kind==='miner')
 if(isHauler(id)){
  const n=Number(id==='crawler2'),v=fleet(o)[n]
  if(v.route<0){
   const wells=o.sites.flatMap((s,i)=>s.well?[i]:[])
   if(!wells.length||!direct(o,n,wells[n]??wells[0]))return false
  }
  v.hold=false
 }else if(isQuarry(id)){
  if(!o.quarry&&!running(o,'relay'))return false
  o.quarry??=fresh()
  o.quarry.paused=false
 }else if(id==='grader'){
  const c=bank(o)
  if(!c.pose){
   const ob=obstructions(o)
   const slot=[[-34,9],[-44,10],[-31,-35],[-47,2],[-75,5]].find(([x,z])=>
    !ob.some(([a,b,r])=>Math.hypot(a-x,b-z)<r+3.3))
   if(!slot)return false
   c.pose={x:slot[0],z:slot[1],yaw:Math.PI,travel:0,speed:0,work:0,load:0,action:'idle'}
  }
  c.held=false
 }else return false
 return true
}
export function take(o,id){
 if(!stage(o,id))return false
 if(!helm(o,id)){
  // Survey passes are position controlled. Neutral holds the exact tool pose.
  if(id==='grader')o.civil.pose.speed=0
  drivers.set(o,{id,height:flat,throttle:0,steer:0,brake:false,work:false,tap:false})
 }
 return true
}
export function release(o,id){
 if(!helm(o,id))return false
 drivers.delete(o)
 return true
}
export function pilot(o,id,throttle,steer,brake,work,dt,h){
 const k=helm(o,id)
 if(!k)return false
 k.throttle=clamp(Number(throttle)||0,-1,1);k.steer=clamp(Number(steer)||0,-1,1)
 if(work&&!k.work)k.tap=true
 k.brake=!!brake;k.work=!!work;k.height=typeof h==='function'?h:flat
 return true
}
export function automate(o,id){
 if(id==='grader'&&!o?.civil?.jobs?.length)return false
 if(!stage(o,id))return false
 if(isQuarry(id)){
  const q=o.quarry
  // Dispatch one batch. The repeat program still unlocks at the first return.
  if(!q.job&&!next(q))return false
  q.cycle=true
 }
 release(o,id)
 return true
}
function earth(o){
 const c=o.civil,p=c?.pose
 if(!p)return null
 const j=c.jobs[0],k=helm(o,'grader'),step=j?.steps[j.i]
 const target=c.rejoin||step||{x:p.x+3*Math.cos(p.yaw),z:p.z-3*Math.sin(p.yaw)}
 const action=c.hold||k?.message||(c.rejoin?'Return to survey':({cut:'Cutting',compact:'Compacting',fill:'Placing',drive:'Moving',idle:j?'On survey':'Ready'})[p.action])
 const hint=j?'Hold E for the survey pass · WASD detour':
  k?.stroke?'Keep the blade steady':c.scoop?'Move to clear soil · E deposit':'Stop on loose soil · E scoop 400 L'
 return {id:'grader',x:p.x,z:p.z,yaw:p.yaw,speed:p.speed||0,load:p.load||0,tool:p.work||0,action,hint,target,
  progress:j?j.elapsed/j.seconds:k?.stroke?1-k.stroke/.95:0,
  payload:c.scoop?'400 L aboard':(c.stock/1000).toFixed(1)+' m³ banked',charge:c.charge/capacity}
}
function crawler(o,id){
 const n=Number(id==='crawler2')
 if(!((n?o.second:o)?.route>=0))return null
 const v=vehicle(o,n),p=transit(v),drop=v.leg==='back'
 const target=crawlerDock(o,v),close=walk(p,target)<=5
 const site=drop?(o.moon?'Freight berth':'Hab 01'):v.sites[v.route].name,cmd=drop?'unload ice':'load ice'
 const yaw=p.yaw-Math.PI/2,a=Math.atan2(p.z-target.z,target.x-p.x)-yaw
 const angle=Math.round(Math.atan2(Math.sin(a),Math.cos(a))*180/Math.PI)
 const towards=Math.abs(angle)<7?'Straight':Math.abs(angle)+'° '+(angle>0?'left':'right')
 const remaining=Math.round(walk(p,target))
 const brake=(v.detour?.speed||0)**2/(2*1.22)>remaining-3.9
 return {id,x:p.x,z:p.z,yaw,
  speed:v.wait&&!v.detour?0:v.detour?.speed??(helm(o,id)?0:crawlerSpeed(o,n)),
  load:(v.pending||0)/2.7,tool:0,target,progress:drop?1-v.freight:v.freight,charge:null,
  action:v.wait||(v.detour?.rejoin?'Returning to route':site),
  payload:(v.pending||0).toFixed(2)+' kg ice',
  hint:close?'Brake · E '+cmd:site+' · '+remaining+' m · '+(brake?'Brake now':towards)}
}
function quarry(o,id){
 const q=o.quarry
 if(!q)return null
 const job=q.job||next(q),u=q.u,arm=id==='excavator',moving=job==='haul'||job==='back'
 const m=location(q),x=arm?-59:m.x,z=arm?-20:m.z
 const d=job==='dig'?u:0,t=clamp((d-.29)/.27,0,1),r=clamp((d-.73)/.23,0,1)
 const yaw=arm?Math.PI*.5*(1-t*t*(3-2*t)+r*r*(3-2*r)):-Math.PI*.5
 const target=arm?{x:x+4*Math.cos(yaw),z:z-4*Math.sin(yaw)}:{x:-55,z:job==='haul'||job==='tip'?-6:-20}
 const hint=!job?'Open Quarry to expose a new bench':!arm&&moving?job==='haul'?'Hold W to haul · Release to brake':'Hold S to reverse · Release to brake':
  'Hold E · '+({dig:'Load 80 kg',haul:'Call tipper',tip:'Tip at mill',back:'Return tipper',smelt:'Smelt alloy',mill:'Form footings',blanket:'Pack insulation'})[job]
 const speed=arm||!moving||!q.kw?0:(job==='back'?-1:1)*84*u*(1-u)*q.kw/(stages[job][1]*stages[job][2])
 return {id,x,z,yaw,speed,load:arm?q.bucket/80:q.bed/160,tool:job===(arm?'dig':'tip')?u:0,
  action:q.hold||stages[job]?.[0]||'Bench complete',hint,target,progress:u,
  payload:arm?q.bucket+' kg bucket':q.bed+' kg bed',charge:null}
}
export function legacyPose(o,id,h){
 if(!o?.crew)return null
 if(id==='miner'){
  if(o.moon){
   const b=localMiner(o)
   if(!b)return null
   const kg=b.storage.ice||0
   return {id,x:b.x,z:b.z,yaw:Math.PI+b.yaw,speed:0,load:kg/5.4,tool:b.rate||0,action:b.why||b.state,
    hint:'Hold E to cut · Release to stop',payload:kg.toFixed(2)+' kg ice',progress:b.progress||0,charge:null,target:b}
  }
  const s=harvesters.get(o),bin=s?.bin||0
  const k=helm(o,id),action=k&&o.noLink?'Restore relay':k&&o.refuge?'Crew in shelter':bin>=5?'Bin full':
   s?.dig?'Cutting ice':k?.brake?'Cutter brake':k?.work?'Grid hold':k?'Cutter idle':'On demand'
  return {id,x:-12,z:0,yaw:Math.PI,speed:0,load:bin/5,tool:s?.dig||0,action,
   hint:'Hold E to cut · Release to stop',payload:bin+' / 5 loads',progress:s?.work||0,charge:null,target:{x:-16.03,z:0}}
 }
 return id==='grader'?earth(o):isHauler(id)?crawler(o,id):isQuarry(id)?quarry(o,id):null
}
