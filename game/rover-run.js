// One active Rover chassis and one North manifest, regardless of who drives.
// Leaving the vehicle or changing the camera never creates another booking.
// The depot module remains the only authority for reservation and exchange.
import {north,roadHold,loadContract,manifests,exchange,parked} from './depot.js'
import {depot} from './fleet.js'
const home=depot(0)
// Both aprons need room for the next turn. The final metres at Hab 01
// approach the robot dock from the side on the refinery detour.
const target=c=>c.leg==='out'?{x:north.x,z:north.z,stand:2}:{...home,stand:2}
const matches=(a,b)=>a?.x===b.x&&a?.z===b.z
const arrived=(c,r)=>parked(r,c.leg==='out'?north:home,c.leg==='out'?13:20)
const loading=2.4
export function dispatchRover(o,r,id='feed'){
 if(!o?.crew)return 'Wait for the crew landing'
 if(!o.depot?.road){
  const why=roadHold(o,r)
  if(why)return why
  if(!loadContract(o,r,id))return 'Bundle unavailable at North Depot'
 }
 const c=o.depot.road
 if(!Object.hasOwn(manifests,c.id))return 'Check the manifest'
 if(!c.robot){c.robotTime=0;c.robotHold=''}
 c.robot=true
 if(!arrived(c,r)&&!matches(r.autopilot,target(c)))r.autopilot=target(c)
 return ''
}
// A driver can finish either leg or return it to autonomy. The sealed pallet
// or inbound goods stay aboard and neither stock nor export counts change.
export function releaseRover(o,r){
 const c=o?.depot?.road
 if(!c?.robot)return false
 delete c.robot;delete c.robotTime;delete c.robotHold
 r.autopilot=null
 return true
}
export function runRover(o,cam,dt,record){
 const c=o?.depot?.road
 if(!c?.robot||!(dt>0))return ''
 const r=cam.rover,drive=cam.mode==='drive',goal=target(c)
 if(drive&&cam.roverInput){
  releaseRover(o,r)
  return 'You have control • Cargo secured'
 }
 if(r.autopilot&&!matches(r.autopilot,goal)){
  const next=r.autopilot
  releaseRover(o,r)
  r.autopilot=next
  return 'Route changed • Cargo secured'
 }
 if(o.noLink||o.refuge){
  r.speed=0;r.autopilot=null
  const hold=o.noLink?'Restore the relay':'Crew in shelter'
  if(c.robotHold===hold)return ''
  c.robotHold=hold
  return 'Rover waiting • '+hold
 }
 // In the cab the scene already advanced this very chassis. Away from it
 // update wheels, dust and collision checks without touching the active eye.
 if(!arrived(c,r)){
  // A lost target in the cab means the chassis hit an obstacle. A camera
  // change, on the other hand, stops the old cab and must re-arm the route.
  const interrupted=drive&&!r.autopilot&&!c.robotHold
  c.robotHold='';c.robotTime=0
  if(!r.autopilot&&!interrupted)r.autopilot=goal
  if(!drive)cam.remoteRover(dt)
  if(r.autopilot)return ''
  if(!arrived(c,r)){
   releaseRover(o,r);r.speed=0
   return 'Rover blocked • Take controls and re-dispatch'
  }
 }
 r.speed=0
 const out=c.leg==='out',cargo=manifests[c.id][1]
 c.robotHold=out?c.pod?'Loading Earth pod':'Exchanging pallet':'Unloading'
 c.robotTime=(Number.isFinite(c.robotTime)?Math.max(0,c.robotTime):0)+dt
 if(c.robotTime<loading)return ''
 if(!exchange(o,r)){
  releaseRover(o,r)
  return 'Check the rover manifest'
 }
 if(out){
  c.robotTime=0;c.robotHold=''
  r.autopilot=target(c)
  record(o,'Rover • North Depot',(c.pod?'Earth pod collected. ':'Pallet exchanged. ')+cargo+' returning to Hab 01.')
  return 'North Depot • '+cargo+' on board'
 }
 record(o,'Rover • Surface delivery',cargo+' unloaded at Hab 01.')
 return 'Haul complete • '+cargo
}
