// The ground and the manifest use the same acceptance test. A hold after
// booking leaves the passenger or machine aboard until the site is ready.
import {unit,bots,maxUnits,workerTools} from './robots.js'
import {needs} from './life.js'
import {motorState} from './motor-line.js'
import {motorSpecs} from './motor-drive.js'
import {parkArrival} from './dawn.js'
import {bank} from './civil.js'
import {canMove} from './solids.js'
export {owns} from './vehicle-access.js'

import {specialists} from './vehicle-access.js'
export {specialists}
export const fleetOffers={
 robot:{name:'ORBIT worker',detail:'Moves goods and makes deliveries. Four charging berths.'},
 cruiser:{name:'Lunar Cruiser',detail:'Drive and prospect for ice and ore. Includes the CLV-1 scout configuration.'},
 crawler:{name:'Cargo crawler',detail:'Hauls up to 2.7 kg of ice from a working bore. Two road slots.'},
 utility:{name:'UT-01 · Service truck',detail:'Trades warehouse ice for ingots. Carries kits to nearby districts.'},
 tanker:{name:'WT-01 · Water tanker',detail:'Hauls heated water from the exchange and water from field plants.'},
 digger:{name:'EX-01 · Excavator',detail:'Cuts a 400 L bucket of regolith for the borrow pit hopper.'},
 hauler:{name:'AH-01 · Hauler',detail:'Moves up to 2 m³ from the hopper to the earthworks bank.'},
 grader:{name:'GR-01 · Grader',detail:'Cuts and compacts roads, foundations and berms.'}
}
export function startSettlers(o,legacy=false){
 const g=o.growth
 g.recruits??=[]
 g.fleet??=legacy?{cruiser:1,crawler:2,utility:1,tanker:1,digger:1,hauler:1,grader:1}:{}
}
export function arrivalHold(o,id,count=1){
 if(!o.growth||!Number.isInteger(count)||count<1)return 'Check the manifest'
 if(Object.hasOwn(specialists,id)){
  if(o.growth.recruits.includes(id))return 'Already on the crew list'
  const v=needs(o),crew=o.crew+count+(o.camp.argo!=null&&o.camp.argo<28?3:0)
  if(v.beds<crew)return 'Open '+crew+' powered bunks'
  if(o.life.rescue||v.meals<crew||Math.min(v.air,v.water)*o.crew<crew/6)return 'Stock one meal and four hours of air and water per person'
  return ''
 }
 if(!Object.hasOwn(fleetOffers,id))return 'Unknown equipment'
 if(id==='robot'){
  const reserved=o.camp.cargo.flatMap(b=>b.packs).filter(p=>p.kind==='robot'&&!p.taken).length
  if(o.bots.length+reserved+count>maxUnits)return 'Four ORBIT berths including unopened cases'
  return ''
 }
 if((o.growth.fleet[id]||0)+count>(id==='crawler'?2:1))return 'All vehicle slots filled'
 return ''
}
export function receiveArrival(o,id){
 const hold=arrivalHold(o,id)
 if(hold)return hold
 if(Object.hasOwn(specialists,id)){
  o.growth.recruits.push(id)
  o.crew++
  o.life.notice=specialists[id].name+' joined the watch'
  return ''
 }
 if(id==='robot'){
  const i=o.bots.length,[x,z]=workerTools.berth(i,o)
  if(!canMove(o,{x,z},x,z,.38))return 'Clear the ORBIT berth'
  o.bots.push(unit(i,o));bots(o)
 }else if(id==='cruiser'||id==='grader'||motorSpecs[id]){
  const pos=parkArrival(o,id==='cruiser'?4.35:id==='grader'?4:motorSpecs[id].r)
  if(!pos)return 'Clear a parking place near the landing site'
  const [x,z]=pos
  if(id==='cruiser')o.growth.parkedRover={x,z}
  else if(id==='grader')bank(o).pose={x,z,yaw:Math.PI,travel:0,speed:0,work:0,load:0,action:'idle'}
  else Object.assign(motorState(o).units[id],{x,z,berth:pos})
 }
 o.growth.fleet[id]=(o.growth.fleet[id]||0)+1
 return ''
}
