import {prepareWinter,heatStep,winterStep} from './winter.js'
import {updateGrowth} from './growth.js'
import {campStep} from "./camp.js"
import {communityStep} from './community.js'
import {crewDemand} from './recipes.js'
import {meter,captureGas} from './factory.js'
import {initGeology,geologyStep} from './geology.js'
import {skyAt,exposure} from './site-clock.js'
import {surveyAt} from './geology.js'
import {moonPower,extraPower,workshops,groups} from './layout-flow.js'
import {thermalRelief} from './lunar-economy.js'
import {regionStep,announce} from './region.js'
import {supplyState,supplyStep} from './supply.js'
import {sampleOutlook} from './outlook.js'
import {kiteStep} from './kite-link.js'
import {motorStep,heatDraw,districtObstacles} from './motor-line.js'
import {helm,harvesters} from './helm.js'
import {civilStep,reserved,certified,onLane} from './civil.js'
import {gridPower} from './authority.js'
import {worksStep} from './works.js'
import {cellPower,dusk,dawn,audit} from './night.js'
import {criticalKW,work as runCut} from './quarry.js'
import {direct,logistics,depot,room as freightRoom} from './fleet.js'
export {transit} from './fleet.js'
import {dock,extension,robotStep} from './robots.js'
import {industryStep,available} from './industry.js'
// First Occupation. Each step = one minute of operations per play second / 60.
// Real seconds for locomotion and film. Flows are kg, litres, kW and kWh.
import {STEP as dt} from './sim.js'
import {wire,running,online} from './circuits.js'
export const plans={
 battery:{name:'Storage skid',r:2.1,cost:2,hint:'+6 kWh capacity. Shipped empty. Charge in daylight.'},
 water:{name:'Water station',r:2.5,cost:2,hint:'Purifies raw ice for the crew. Draws 3 kW when running.'},
 solar:{name:'Solar wings',r:5.7,cost:2,hint:'+9 kW in sun. Western ground holds light longer.'},
 relay:{name:'Survey relay',r:2,cost:1,hint:'Opens the field map and remote drilling. Draws 0.5 kW.'},
 well:{name:'Ice bore',r:3.65,cost:2,hint:'Independent collector. Place near a surveyed beacon.'}
}
export const bodies=[dock,extension,[-9,18,3.9],[-12,0,5.35],[0,0,4.3],[12,0,5.3],[-11,-12,5.65],[2,-12,5.65],[-5.7,0,1.8],[5.5,0,1.8],[6.7,12.9,5.2],[-4.8,10.6,1.3],[30,-23,8],[-12,4,1.5],[10,4,1.7]]
export const camp={x:3,z:22,name:'Hab 01'}
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const count=(o,k)=>o.buildings.reduce((n,b)=>n+(b.kind===k),0)
export const supply=(o)=>o.buildings.reduce((n,b)=>n+(b.kind==='well'?1:0),0)
export function begin(s){
 if(!s.won||s.hard||s.o)return
 s.oxygen=Math.min(s.oxygen,s.target)
 s.o={version:2,landing:-1,t:0,water:1.35,waterCap:3.6,crew:0,parts:10,policy:'balanced',buildings:[],sites:[
 {x:-100,z:51,name:'Kepler Flats',grade:4.8,scanned:false,stock:0},
 {x:53,z:124,name:'Beacon Rise',grade:7.6,scanned:false,stock:0},
 {x:137,z:-80,name:'Raven Hollow',grade:11.2,scanned:false,stock:0}],
 raw:0,cargo:0,route:-1,freight:0,leg:'out',trips:0,delivered:0,manual:0,cycles:0,shadow:false,
 stability:100,refuge:0,blackouts:0,emergency:2,solar:0,consumed:0,produced:0,drunk:0,filtered:0,cut:0,
 print:0,fabricated:0,printing:false,certified:false,records:[],science:0,dayPower:0,pending:0,oxygenUsed:0,
 service:0,crate:0,crates:0,order:false,docked:0,ready:false,highest:0,fullNights:0}
 // Seed once per new colony. Replays may supply a specific terrain seed.
 initGeology(s.o,s.seed??Math.floor(Math.random()*4294967296))
 record(s.o,'First breath','Air reserve filled in '+Math.floor(s.finish)+' seconds.')
}
export function record(o,title,body){
 o.records.unshift({t:o.t,title,body})
 o.records.length=Math.min(30,o.records.length)
}
export function windowAt(t){
 const n=Math.floor(t/360),u=t%360
 const start=191,duration=[76,96,119,94][Math.min(3,n)]
 const phase=u>=start&&u<start+duration
 const shade=phase?Math.min(1,(u-start)/6,(start+duration-u)/6):0
 return {phase,shade,n,duration,left:phase?start+duration-u:(u<start?start-u:360+start-u)}
}
export const sunlight=x=>Math.max(0,Math.min(.34,(-x-8)*.014))
export function placeCheck(o,k,x,z,rover,height=()=>0){
 const p=plans[k],here={x,z}
 if(!p||!Number.isFinite(x+z))return 'Outside the survey'
 if(reserved(o,x,z,p.r))return 'Grader working here'
 if(onLane(o,x,z,p.r))return 'Keep the haul road clear'
 if(o.parts<p.cost)return 'Need more kits'
 // Reserve the two freight lanes on the loading apron.
 if(k!=='well'){
  for(const endX of [-35,43])for(const {z:az} of [depot(0),depot(1)]){
   const h=endX-3,d=27-az,u=Math.max(0,Math.min(1,((x-3)*h+(z-az)*d)/(h*h+d*d)))
   if(Math.hypot(x-3-u*h,z-az-u*d)<p.r+2.1)return 'Keep the freight lane clear'
  }
 }
 if(k!=='well'&&Math.hypot(x,z)>38&&!certified(o,x,z))return 'Beyond cable reach'
 if(k==='well'&&!o.sites.some(b=>b.scanned&&!b.well&&distance(b,here)<=16))return 'Select a surveyed field'
 if(rover&&distance(rover,here)<p.r+4.4)return rover.vehicle==='clv'?'CLV-1 in the way':'Cruiser in the way'
 for(const d of o.region?.districts||[]){
  if(!['building','running','paused','depleted'].includes(d.status))continue
  if(distance(d.bay,here)<p.r+5)return 'Keep the unloading bay clear'
  if(d.items.some(a=>a.state==='planned'&&a.kind!=='survey'&&distance(here,a)<p.r+3))return 'Reserved for assembly'
 }
 for(const [a,b,r] of districtObstacles(o))if(Math.hypot(x-a,z-b)<p.r+r+.4)return 'Keep the district clear'
 for(let [a,b,r] of bodies)if(Math.hypot(x-a,z-b)<p.r+r+.4)return 'Keep the apron clear'
 for(let b of o.buildings)if(distance(here,b)<p.r+plans[b.kind].r+.5)return 'Footprints overlap'
 for(let b of o.sites)if(distance(here,b)<p.r+1.4)return 'Keep clear of beacon'
 const y=height(x,z)
 for(let i=0;i<8;i++){
  let size=k==='solar'?2.2:p.r*.8
  if(Math.abs(height(x+size*Math.cos(i*.7854),z+size*Math.sin(i*.7854))-y)>(k==='well'?.67:.32))return 'Slope too steep'
 }
 return ''
}
export function construct(s,k,x,z,yaw,rover,height,auto=true){
 let o=s.o
 if(placeCheck(o,k,x,z,rover,height)||!Number.isFinite(yaw))return false
 let b={kind:k,x,z,yaw}
 wire(b,auto)
 if(k==='well'){
  const site=o.sites.find(e=>!e.well&&e.scanned&&distance(e,b)<=16)
  site.well=true;b.site=o.sites.indexOf(site)
 }
 o.parts-=plans[k].cost
 if(k==='battery'&&auto)s.cap+=6
 o.buildings.push(b)
 record(o,plans[k].name+' installed',k==='well'?'Local power connected.':auto?'Automatic lines connected.':'Foundation locked. Waiting for hookup.')
 return true
}
export function reclaim(s,i){
 const o=s.o,b=o.buildings[i]
 if(!b||b.kind==='well')return false
 o.parts+=plans[b.kind].cost
 if(b.kind==='battery'&&online(b)){s.cap-=6;s.battery=Math.min(s.battery,s.cap)}
 o.buildings.splice(i,1)
 return true
}
// Budget the whole first crossing at peak shadow plus half a kWh of
// contingency. Only connected generation counts. Daylit western terrain
// can keep the critical bus up with the original battery alone.
export function landingReserve(s){
 if(!s.story)return 5.5
 let generation=15*.045+s.deploy*9*.07
 for(const b of s.o.buildings)if(b.kind==='solar'&&online(b))generation+=9*(.035+sunlight(b.x))
 return Math.max(3,(criticalKW(s.o)+.5-generation)*windowAt(0).duration/60+.5)
}
export function readyToLand(s){
 const o=s.o
 return o.landing<0&&(s.story||running(o,'battery'))&&running(o,'water')&&s.battery>=landingReserve(s)
}
export function land(s){
 if(!readyToLand(s))return false
 s.o.landing=0;return true
}
export function touchdown(s){
 const o=s.o
 if(o.landing<0||o.crew)return
 o.landing=26;o.crew=2
 record(o,'Argo 02 on the surface','Reyes and Park are aboard. Life support is drawing power.')
}
export function survey(o,i){
 if(o.moon&&o.sites[i]){
  const f=o.sites[i]
  record(o,f.name,surveyAt(o,f.x,f.z,o.moon.site==='apollo-17'?'drill':'miner'))
  return true
 }
 const field=o.sites[i]
 if(!field||field.scanned||!running(o,'relay'))return false
 field.scanned=true;o.parts+=2;o.science++
 record(o,field.name,field.grade+'% ice by mass. Two field kits recovered.')
 return true
}
export function load(o,i){
 const f=o.sites[i]
 if(!f||o.cargo||o.hauling||o.depot?.road||f.stock<.45)return false
 o.lastSource=i;o.cargo=Math.min(2.7,f.stock);f.stock-=o.cargo;return true
}
export function unload(o){
 if(!o.cargo)return false
 const amount=Math.min(o.cargo,freightRoom(o))
 if(amount<1e-7)return false
 o.manual+=amount;o.raw+=amount;o.cargo-=amount
 if(o.cargo<1e-8)o.cargo=0
 record(o,'First field return','The cargo crawler can now repeat a haul automatically.')
 return true
}
export function dispatch(o,i){
 if(o.route>=0||!direct(o,0,i))return false
 record(o,'Haul route commissioned','Crawler 01 assigned to '+o.sites[i].name+'.')
 return true
}
export function certify(s){
 const o=s.o
 if(o.certified||o.science<3||o.trips<2||o.crates<3||o.cycles<3||o.fullNights<1||o.stability<90||s.oxygen<.72||o.water<2||!running(o,'relay')||!running(o,'water'))return false
 o.certified=true;o.finished=o.t
 record(o,'Permanent occupation','The station is cleared for the next rotation.')
 return true
}
export function rescue(s){
 const o=s.o
 if(!o.emergency)return false
 if(o.cell?.trial)o.cell.trial.problem||='Emergency pack used'
 o.emergency--;s.battery=Math.min(s.cap,s.battery+5);s.oxygen=Math.min(s.target,s.oxygen+.4);o.water=Math.min(o.waterCap,o.water+1)
 o.stability=Math.min(100,o.stability+28);record(o,'Emergency pack used','Reserve cell, breathing gas and drinking water connected.')
 return true
}
import {bindCircuit} from './circuits.js'
import {starterFlow} from './starter-flow.js'
import {serveOutlets} from './overflow.js'
import {spaceStep} from './spaceport.js'
import {starterOn,stepFlow,powered} from './flow.js'
import {carryStep} from './carry.js'
function runSite(s,h,controls){
 if(s.o.camp&&s.o.camp.stage!=="boots")return
 const o=s.o,m=o.moon
 o.t+=dt;s.t+=dt
 if(o.winter)prepareWinter(o,dt)
 const sky=skyAt(m.site,o.t,o)
 if(sky.phase!==o.shadow){
  if(!sky.phase)o.cycles++
  record(o,sky.phase?'Sun below the rim':'Sunlight restored','Surface watch · '+Math.round(o.t)+' s')
 }
 o.shadow=sky.phase;s.shade=1-sky.sun
 const power=moonPower(s,dt,(x,z)=>exposure(m,x,z,sky)),take=power.take
 communityStep(s,dt,take,heatDraw(o,dt,o.shadow))
 if(o.camp)campStep(o,dt)
 geologyStep(s,dt,record)
 logistics(o,dt,record)
 robotStep(s,dt,take,true,record)
 carryStep(s,dt)
 kiteStep(o,dt)
 industryStep(s,dt,take,true,record)
 civilStep(o,dt,take,true,record,'Waiting for power')
 motorStep(o,h,dt,take,true,record,controls,power.pool)
 regionStep(o,dt,take,record,s.shade,survey)
 workshops(s,dt,take,true)
 stepFlow(o,dt,take)
 serveOutlets(o,dt,take)
 spaceStep(o,dt,take,h)
 if(o.winter)heatStep(o,dt,take)
 power.finish()
 if(o.winter)winterStep(s,dt)
 supplyState(o);supplyStep(o)
 if(o.growth)updateGrowth(o)
}
export function operate(s,h=()=>0,controls){
 const o=s.o
 if(!o)return
 if(o.flow)bindCircuit(s)
 if(o.moon)return runSite(s,h,controls)
 if(!o.crew){
  // The plant charges through construction and descent. The crew clock starts at touchdown.
  s.t+=dt
  s.shade=0;s.deploy=Math.min(1,s.deploy+(s.solar?dt/3.5:0))
  s.gen=15*Number(powered(o,'u5'))+s.deploy*9*Number(powered(o,'u6'))+running(o,'solar')*9;s.draw=1.2
  s.battery=Math.min(s.cap,s.battery+(s.gen-s.draw)*dt/60)
  return
 }
 o.t+=dt;s.t+=dt
 const {phase,shade}=windowAt(o.t)
 if(phase!==o.shadow){
  o.shadow=phase
  if(phase){o.interrupted=false;dusk(s,windowAt(o.t).duration);record(o,'Ridge shadow','Switching to stored power.')}
  else{
   o.cycles++;if(!o.interrupted)o.fullNights++
   record(o,'Sunrise '+o.cycles,o.interrupted?'Emergency systems used.':'Uninterrupted life support through the shadow.')
   dawn(o,record)
  }
 }
 s.shade=shade
 let gen=(o.ridgeFeed?1.5*shade:0)+15*(1-shade*.955)*Number(powered(o,'u5'))+s.deploy*9*(1-shade*.93)*Number(powered(o,'u6'))
 for(let b of o.buildings)if(b.kind==='solar'&&online(b))gen+=9*(1-shade*(.965-sunlight(b.x)))
 const need=criticalKW(o)-heatDraw(o,dt,phase)
 const critical=need-thermalRelief(o,dt,phase,need,(o,...args)=>announce(o,record,...args))
 const protectedMode=o.policy==='shelter',lean=protectedMode||o.policy==='balanced'&&phase
 gen+=gridPower(s,dt,gen)
 gen+=extraPower(o,dt,shade)
 gen+=cellPower(s,dt,gen,critical+(running(o,'relay')?.5:0))
 const pool=gen+Math.min(31,s.battery*60/dt)
 let used=0
 function take(request){if(!request)return 0;let actual=Math.max(0,Math.min(pool-used,request));used+=actual;return actual/request}
 const support=take(critical)
 o.noLink=!running(o,'relay')||take(.5)<.995
 geologyStep(s,dt,record)
 logistics(o,dt,record)
 const airNeed=crewDemand.oxygen*dt*o.crew/2,waterNeed=crewDemand.water*dt*o.crew/2
 let localAir=0,localWater=0
 if(o.flow&&o.crew>2)for(const b of groups(o).annex||[]){
  if(!powered(o,b.id))continue
  const air=Math.min(b.storage.oxygen||0,Math.max(0,airNeed/2-localAir))
  const water=Math.min(b.storage.water||0,Math.max(0,waterNeed/2-localWater))
  if(air){b.storage.oxygen-=air;localAir+=air}
  if(water){b.storage.water-=water;localWater+=water}
 }
 const airDraw=Math.min(s.oxygen,airNeed-localAir),waterDraw=Math.min(o.water,waterNeed-localWater)
 const usedAir=airDraw+localAir,usedH2O=waterDraw+localWater
 s.oxygen-=airDraw;o.consumed+=usedAir;o.water-=waterDraw;o.drunk+=usedH2O;meter(o,{oxygen:usedAir,water:usedH2O},{})
 const distress=support<.999||usedAir<airNeed*.99||usedH2O<waterNeed*.99
 o.stability=Math.max(0,Math.min(100,o.stability+dt*(distress?-1.45:.48)))
 if(distress){o.cut+=dt;if(phase)o.interrupted=true}
 if(o.stability<=0&&!o.refuge){
  o.refuge=1;o.blackouts++
  record(o,'Crew sheltering in Argo','Restore air, water and power to bring the crew back.')
 }else if(o.refuge&&o.stability>35)o.refuge=0
 // Hysteresis avoids rapid motor switching at tank limits.
 if(s.oxygen<.77)o.airCall=true
 if(s.oxygen>=.953)o.airCall=false
 if(o.water<2.96)o.waterCall=true
 if(o.water>=3.59)o.waterCall=false
 const canWork=!lean||!phase&&s.battery>.64*s.cap
 let runAir=o.airCall&&(canWork||s.oxygen<.46)
 let runWater=o.waterCall&&(canWork||o.water<1.15)&&running(o,'water')
 let room=6-s.buffer-s.cargo.length
 const beltOn=starterOn(o,'belt'),pipeOn=starterOn(o,'pipe')
 if(beltOn&&s.bin&&room>0&&(!s.cargo.length||s.cargo.at(-1).x>=.84)){
  s.bin--;s.cargo.push({x:0,id:s.feed++})
 }
 const split=starterOn(o,'plant')&&runAir&&s.buffer>0&&s.tank<.159999
 const filter=runWater&&s.buffer>Number(split)
 harvesters.set(o,s)
 const miner=helm(o,'miner')
 const cutIce=starterOn(o,'miner')&&(miner?miner.work&&!miner.brake&&!o.refuge&&!o.noLink:runWater||runAir)
 const feed=beltOn&&(runWater||runAir||cutIce)
 const rate=take((split?10.5:0)+(filter?3:0)+(feed&&s.cargo.length?1:0)+(s.bin<5&&cutIce?5.5:0)+(pipeOn&&s.tank>0&&runAir?.6:0))
 s.dig=cutIce&&s.bin<5?rate:0;s.belt=feed&&s.cargo.length?rate:0;s.split=split?rate:0;s.flow=pipeOn&&s.tank>0&&runAir?rate:0
 s.work+=s.dig*dt/2.37
 if(s.work>=1){s.bin++;s.work--;s.made++;meter(o,{},{ice:.045})}
 for(let q of s.cargo)q.x+=s.belt*dt
 if(s.cargo[0]?.x>=5.7){s.cargo.shift();s.buffer++}
 if(split){
  s.process=(s.process||0)+dt*s.split/3.18
  if(s.process>=1){s.process--;s.buffer--;s.tank+=.04;s.processed++;captureGas(o)}
 }
 o.filterRate=filter?rate:0
 if(filter){
  o.service+=dt*rate/4.4
  if(o.service>=1){
   o.service--;s.buffer--;o.filtered++;meter(o,{ice:.045},{water:.045});o.water=Math.min(o.waterCap,o.water+.045)
  }
 }
 const gas=Math.min(s.tank,dt*.025*s.flow,Math.max(0,s.target-s.oxygen))
 s.tank-=gas;s.oxygen+=gas;o.produced+=gas
 const discretionary=(!phase||o.policy==='industry')&&(!protectedMode||s.battery>s.cap*.85)
 o.printRate=starterOn(o,'bench')&&discretionary&&o.printing&&o.parts<20?take(7):0
 o.print+=o.printRate*dt/83
 if(o.print>=1){o.print--;o.parts++;o.fabricated++;meter(o,{},{kits:1});if(o.parts>=20)o.printing=false}
 // Refrigerated export pallets. No invisible replenishment of field ice.
 o.packRate=starterOn(o,'bench')&&discretionary&&o.order&&(!o.single||!available(o))&&o.raw>.00001?take(9):0
 const ice=Math.min(o.raw,o.packRate*dt*.018)
 o.raw-=ice;o.crate+=ice;meter(o,{ice},{})
 if(o.crate>=1.2-1e-9){if(o.sealOnce){delete o.sealOnce;o.order=false}o.crates++;o.crate=Math.max(0,o.crate-1.2);record(o,'Pallet '+o.crates+' sealed','1.2 kg of field ice preserved for the next crew.')}
 // Industrial drives yield to the crew, relay, workshop and ice press.
 runCut(o,dt,take,discretionary&&(s.battery>s.cap*.25||gen-used>=10),record)
 robotStep(s,dt,take,discretionary&&(s.battery>s.cap*.25||gen-used>=1.6*(o.bots?.length||2)),record)
 carryStep(s,dt)
 kiteStep(o,dt)
 industryStep(s,dt,take,discretionary&&(s.battery>s.cap*.25||gen-used>=12)&&!o.refuge,record)
 worksStep(o,dt,take,discretionary&&(s.battery>s.cap*.25||gen-used>=5),record)
 const graderHold=phase&&o.policy!=='industry'?'Waiting for sunrise':
  protectedMode&&s.battery<=s.cap*.85?'Shelter reserve · 85%':
  s.battery<=s.cap*.25&&gen-used<10?'Grid reserve · 25%':''
 civilStep(o,dt,take,!graderHold,record,graderHold||'Waiting for grid power')
 motorStep(o,h,dt,take,discretionary&&(s.battery>s.cap*.25||gen-used>=8),record,controls,Math.max(0,gen-used))
 regionStep(o,dt,take,record,shade,survey)
 workshops(s,dt,take,!graderHold&&!o.refuge)
 starterFlow(s,dt,take)
 stepFlow(o,dt,take)
 spaceStep(o,dt,take,h)
 if(o.oxygen){const gas=Math.min(Math.max(0,s.target-s.oxygen),o.oxygen);s.oxygen+=gas;o.produced+=gas;o.oxygen-=gas}
 s.gen=gen;s.draw=used;s.throttle=support
 s.battery=Math.max(0,Math.min(s.cap,s.battery+(gen-used)*dt/60))
 audit(s,dt)
 supplyState(o);sampleOutlook(s,dt);supplyStep(o)
}
