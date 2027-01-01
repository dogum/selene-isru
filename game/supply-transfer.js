// A job is a single sealed Earth pod in custody. On dispatch it leaves the
// public rack, but the vehicle stays empty until it reaches North. The normal
// exchange routes continue using local stock and ice independently.
import {depotState,roadHold,manifests} from './depot.js'
import {launchHold,launch} from './industry.js'
import {motorOrder,motorState} from './motor-line.js'
import {dispatchRover} from './rover-run.js'
import {running} from './circuits.js'

export function transferHold(o,r,uid,mode){
 if(!o?.crew)return 'Wait for the crew landing'
 const pod=o.supply?.rack.find(p=>p.uid===uid)
 if(!pod||!o.supply.open.includes(uid)||!Object.hasOwn(manifests,pod.id))return 'Pod unavailable at North'
 return carrierHold(o,r,mode)
}
export function carrierHold(o,r,mode){
 if(!o?.crew)return 'Wait for the crew landing'
 if(!['drive','utility','rover','kite'].includes(mode))return 'Choose a carrier'
 if(mode!=='drive'){
  if(o.noLink||!running(o,'relay'))return 'Connect the relay'
  if(o.refuge)return 'Crew in shelter'
 }
 if(mode==='kite')return launchHold(o)
 if(mode!=='utility')return r?roadHold(o,r,false):'Rover unavailable'
 const v=o.motors?.units.utility
 if(v?.trip)return 'UT-01 on a district run'
 if(o.region?.preference==='field'&&o.motors?.loader&&o.region.queue.some(j=>j.kind==='utility'&&o.parts>=j.amount))return 'District request first'
 if(v?.goods||v?.pod||v?.service)return 'UT-01 handling cargo'
 if(v?.mode==='hold'&&v.savedMode)return 'Resume convoy'
 if(v?.mode==='manual')return 'Release UT-01 controls'
 if(v?.mode==='auto'&&v.hold!=='Seal an ice pallet')return 'UT-01 on assignment'
 return ''
}
export function sendPod(o,r,uid,mode){
 const why=transferHold(o,r,uid,mode)
 if(why)return why
 const rack=o.supply.rack,i=rack.findIndex(p=>p.uid===uid)
 const pod=rack[i],id=pod.id,d=depotState(o)
 if(mode==='kite'){
  if(!launch(o,id,pod))return 'Kite unavailable'
 }else if(mode==='utility'){
  const v=motorState(o).units.utility
  // A held, unladen truck can be diverted from a regular trip. Forget
  // only the route and berth ticket. Keep the pack, location and odometer.
  Object.assign(v,{pod,leg:'north',goods:'',path:[],legIndex:0,ticket:0,queue:0,delay:0})
  motorOrder(o,'utility','dispatch')
 }else{
  d.road={id,leg:'out',pod}
  if(mode==='rover'){
   const error=dispatchRover(o,r,id)
   if(error){d.road=null;return error}
  }
 }
 pod.via=mode==='drive'?'rover':mode;delete pod.reason;pod.pickup=o.t
 if(mode!=='kite')rack.splice(i,1)
 return ''
}
