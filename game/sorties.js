// Optional EVA contracts. Target proximity is measured in the horizontal plane.
// The station keeps consuming resources during each trip.
import {allowed} from './unlocks.js'

const reach=3.6
export const trips=[
 {name:'Lander salvage',owners:[['argo','person0','person1'],['socket','plant']],from:[30,-16.5,'Argo lift'],to:[2.4,2.9,'Plant socket'],item:'spare cell',reward:'Add 3 kWh of storage',note:'The lander has a charged service cell we can put on the grid.'},
 {name:'Polar alignment',owners:[['bench'],['west']],from:[-8.9,20.7,'Workshop'],to:[-11,-9.9,'West mast'],item:'tracking head',reward:'Recover 1.5 kW during shadow',note:'Route a remote ridge feed through the west mast before the next crossing.'},
 {name:'The first sample',owners:[['miner'],['hab']],from:[-12.5,3.8,'Harvester'],to:[10.1,5.1,'Hab 01 hatch'],item:'core sample',reward:'Release 2 research kits',note:'Park needs a sealed sample to calibrate the crew lab.'}
]
export function progress(o){
 if(!o.eva)o.eva={done:[],id:-1,carry:false}
 return o.eva
}
export function destination(o){
 const e=progress(o),t=trips[e.id]
 return t&&(e.carry?t.to:t.from)
}
export function takeTrip(o,i){
 if(!o.crew||!trips[i]||progress(o).done.includes(i)||o.eva.id!==-1)return false
 o.eva.id=i;return true
}
export function deliver(s,x,z){
 const o=s.o,e=progress(o),target=destination(o)
 if(!target||Math.hypot(x-target[0],z-target[1])>reach)return false
 if(!e.carry){e.carry=true;return 'picked'}
 if(e.id===0){s.cap+=3;s.battery+=3}
 if(e.id===1)o.ridgeFeed=true
 if(e.id===2)o.parts+=2
 e.done.push(e.id);e.carry=false;e.id=-1
 return 'done'
}
// Both the card and the corner follow the actual handoff point, which can
// be several metres away from the centre of the machine. No extra save state.
export const activeSortie=s=>!!(s.o?.crew&&trips[s.o.eva?.id]&&allowed(s,'jobs'))
export function sortieGoal(s,cam){
 if(!activeSortie(s))return
 const e=s.o.eva,job=trips[e.id],leg=e.carry?1:0
 const [x,z,name]=e.carry?job.to:job.from
 const [u,v]=cam.getPosition?.()||[Infinity,Infinity]
 const distance=Math.hypot(x-u,z-v),atTarget=distance<=reach
 const near=cam.mode==='suit'&&atTarget
 const boots=cam.mode==='overview'&&atTarget
 const objective=(leg?'Deliver ':'Pick up ')+job.item
 const label=near?objective:boots?'Return to boots':'Walk to '+name
 const cmd=near?'reach':'walkEVA.'+e.id+'.'+leg
 return {job,x,z,name,near,boots,distance,objective,label,cmd,owners:job.owners[leg]}
}
export function markSortie(s,cam,list){
 const goal=sortieGoal(s,cam)
 if(!goal)return
 for(const p of list){
  if(p.id===goal.owners[0]){
   p.sortie=goal
   p.objective=goal.objective
   p.reason=goal.objective+' at '+goal.name+'. '+p.reason
  }else if(!goal.near||!goal.owners.includes(p.id))continue
  p.actions.unshift({label:goal.label,cmd:goal.cmd})
 }
}
// Re-read the active job, actual range and current camera on every press.
// Replaying a Walk press after arrival must never collect an item remotely.
export function stepSortie(s,cam,cmd){
 const goal=sortieGoal(s,cam)
 if(!goal||cmd!=='abort'&&cmd!==goal.cmd)return false
 if(cmd==='abort'||goal.near){
  // An early handoff or cancellation ends this walk, not an unrelated
  // ground order that the operator gave in Overview.
  const p=cam.destination
  if(p&&Math.hypot(p.x-goal.x,p.z-goal.z)<=reach)cam.cancelWalk()
  if(cmd==='abort'){
   s.o.eva.id=-1;s.o.eva.carry=false
   return 'aborted'
  }
  return deliver(s,...cam.getPosition())
 }
 if(goal.boots){cam.suit();return 'boots'}
 return cam.walkNear(goal,reach)?'walking':'blocked'
}
export function heading(camera,x,z){
 const a=Math.atan2(x-camera.position.x,z-camera.position.z)
 const v=camera.matrixWorld.elements
 let yaw=Math.atan2(-v[8],-v[10])-a
 return ['Ahead','Ahead right','Right','Behind right','Behind','Behind left','Left','Ahead left'][(Math.round(yaw*4/Math.PI)+8)%8]
}
