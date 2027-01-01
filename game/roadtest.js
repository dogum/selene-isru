// Timed, loaded North Depot transfer. Use identical starting attitude, cargo,
// survey points, obstacle geometry, governor and arrival test on both runs.
// Run on demand, never modify the player's rover or reserve a trade.
import {chassis} from './rover.js'
import {north} from './depot.js'
import {depot} from './fleet.js'
const home=depot(0),hz=90
export function roadTrial(base,graded,route,extra=[]){
 if(!route?.length)return null
 function drive(terrain,road){
  const h=(x,z)=>terrain(x,z)
  h.route=()=>route
  h.payload=()=>40
  h.road=road
  const car=chassis(h)
  const last=route.at(-1)
  car.restore({...north,yaw:Math.atan2(north.z-last.z,last.x-north.x),autopilot:home})
  let n=0
  while(car.s.autopilot&&n<120*hz){
   car.step(1/hz,0,0,false,extra)
   n++
  }
  if(car.s.autopilot||Math.hypot(car.s.x-home.x,car.s.z-home.z)>5.71)return null
  return Math.round(10*n/hz)/10
 }
 const before=drive(base),after=drive(graded,graded.road)
 return before==null||after==null?null:{before,after}
}
