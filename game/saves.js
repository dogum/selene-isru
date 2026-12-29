import {checkRegion} from './region.js'
import {checkSupply} from './supply.js'
import {checkMotors} from './motor-line.js'
import {checkCivil} from './civil.js'
import {migrate} from './circuits.js'
const prefix='selene.occupation.v2.'
export function snapshot(sim,cam,goal){
 return JSON.stringify({version:2,saved:Date.now(),sim,rover:cam.rover,mode:cam.mode,pos:cam.getPosition(),goal})
}
export function validate(raw){
 const data=JSON.parse(raw)
 if(!data||data.version!==2||!Number.isFinite(data.sim?.t)||!Number.isFinite(data.rover?.x)||!Array.isArray(data.sim.cargo))throw Error('Invalid save')
 const o=data.sim.o
 if(o&&(!Array.isArray(o.buildings)||o.version!==2||o.sites?.length!==3||!Number.isFinite(o.landing)))throw Error('Invalid colony')
 if(o){
  checkCivil(o.civil);checkMotors(o);checkSupply(o);checkRegion(o);migrate(o)
  // Never replay physical input after a reload. An automatic truck keeps its leg.
  if(o.motors)for(const v of Object.values(o.motors.units))if(v.mode==='manual'){
   v.mode='hold';v.hold='Driver change';v.speed=0
  }
 }
 return data
}
export function read(slot){
 try{return validate(localStorage.getItem(prefix+slot))}catch{return null}
}
export function put(slot,sim,cam,goal){
 try{
  let raw=snapshot(sim,cam,goal)
  validate(raw);localStorage.setItem(prefix+slot,raw);return true
 }catch{return false}
}
export function remove(slot){try{localStorage.removeItem(prefix+slot)}catch{}}
