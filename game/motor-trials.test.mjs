import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {bank,design,alignments,schedule,civilStep,checkCivil} from './civil.js'
import {depotState} from './depot.js'
import {motorState,motorOrder,motorStep,checkMotors} from './motor-line.js'
const data=readFileSync('dist/ground.bin'),dt=1/60
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const base=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),axis)
const supply=()=>1,log=()=>{}
function report(m){
 return Object.values(m.units).map(v=>[v.kind,v.mode,v.leg,v.legIndex,v.x.toFixed(1),v.z.toFixed(1),v.speed.toFixed(2),v.hold||'-',v.charge.toFixed(1),v.cycles,v.queue].join(' ')).join('\n')
}
for(const via of [-1,0,1,2]){
 let o=openColony().o,h=terrainWorks(base)
 const c=bank(o)
 depotState(o)
 o.crates=1
 if(via>=0){
  assert(schedule(o,design(o,base,{type:'road',via})))
  for(let t=0;t<600/dt&&c.jobs.length;t++)civilStep(o,dt,supply,true,log)
  assert.equal(c.jobs.length,0)
 }
 h.bindCivil(c)
 const title=via<0?'Survey trail':alignments[via][0]
 const initialSoil=c.stock,initialKits=o.parts
 let m=motorState(o)
 motorOrder(o,'tanker','convoy')
 let n=0,closest=Infinity
 const goals=()=>['tanker','hauler','utility'].every(k=>m.units[k].cycles===1&&m.units[k].mode==='idle')
 for(;n<1800/dt&&!goals();n++){
  motorStep(o,h,dt,supply,true,log)
  const all=Object.values(m.units)
  for(let i=1;i<all.length;i++)for(let j=0;j<i;j++){
   const a=all[i],b=all[j]
   closest=Math.min(closest,Math.hypot(a.x-b.x,a.z-b.z))
  }
  if(n%60===0){
   h.bindCivil(o.civil)
   checkCivil(o.civil)
   checkMotors(o)
  }
 }
 assert(goals(),title+' convoy stalled\n'+report(m))
 assert(closest>6,title+' minimum convoy gap '+closest)
 assert.equal(o.exported,1)
 assert.equal(o.depot.stock.spares,2)
 assert.equal(o.parts,initialKits+4)
 assert.equal(m.ballast,400)
 assert(m.tipped>0)
 assert.equal(o.civil.stock,initialSoil+m.tipped)
 console.log(title,Math.round(n*dt)+'s fleet round trip',m.tipped,'L spoil +',m.ballast,'L ballast +',m.spares,'kits,',closest.toFixed(2),'m closest centres.')
}

// Drive both legs with the same control samples as the cab. No path planner,
// vehicle state writes or terrain overrides. Read the position, steering
// error and stopping-distance display at 10 Hz and simulate digital controls.
{
 const o=openColony().o,h=terrainWorks(base),m=motorState(o),v=m.units.tanker
 const steerTo=(x,z)=>{
  const start=v.dist
  for(let t=0;t<1800;t++){
   const bearing=Math.atan2(v.z-z,x-v.x)-v.yaw
   const delta=Math.atan2(Math.sin(bearing),Math.cos(bearing))
   const gap=Math.hypot(x-v.x,z-v.z)
   if(gap<3.2&&v.speed===0)break
   const steer=Math.abs(delta)>.05?Math.sign(delta):0
   const brake=gap<v.stop+1.6||gap<2.7||v.speed>3.8
   const throttle=!brake&&Math.abs(delta)<.25?1:0
   for(let j=0;j<6;j++)motorStep(o,h,dt,supply,true,log,{id:'tanker',steer,throttle,brake})
   assert.equal(v.mode,'manual')
   assert(!v.blocked&&!v.service)
  }
  assert(Math.hypot(v.x-x,v.z-z)<3.2&&v.speed===0,'Missed manual stop\n'+report(m))
  assert(v.dist-start>160)
 }
 function connect(){
  // A stationary driver still has to request the arm once. Nothing is
  // debited or delivered during the coupling animation.
  for(let j=0;j<60;j++)motorStep(o,h,dt,supply,true,log,{id:'tanker',brake:true})
  const before=[m.water,v.load,m.ballast]
  assert.equal(v.service,0)
  for(let j=0;j<180;j++)motorStep(o,h,dt,supply,true,log,{id:'tanker',work:j===0})
  assert(v.tool>0&&v.service>0&&v.service<1)
  assert.deepEqual([m.water,v.load,m.ballast],before)
  for(let j=0;j<120;j++)motorStep(o,h,dt,supply,true,log,{id:'tanker'})
  checkMotors(o)
 }
 assert(motorOrder(o,'tanker','manual'))
 steerTo(135,-126);connect()
 assert.deepEqual([m.water,v.load,m.ballast,v.leg],[800,1,0,'home'])
 steerTo(32,18);connect()
 assert.deepEqual([m.water,v.load,m.ballast,v.cycles],[800,0,400,1])
 const first=v.dist,elapsed=m.clock
 assert(motorOrder(o,'tanker','dispatch'))
 for(let i=0;i<300/dt&&!v.load;i++)motorStep(o,h,dt,supply,true,log)
 assert.deepEqual([m.water,v.load,m.ballast,v.leg],[400,1,400,'home'])
 // Take back and surrender the loaded truck. The same sealed 400 L must
 // survive both changes without starting a fresh job or moving reservoirs.
 assert(motorOrder(o,'tanker','manual'))
 for(let i=0;i<60;i++)motorStep(o,h,dt,supply,true,log,{id:'tanker',brake:true})
 assert(motorOrder(o,'tanker','dispatch'))
 assert.deepEqual([m.water,v.load,m.ballast,v.leg],[400,1,400,'home'])
 for(let i=0;i<300/dt&&v.mode!=='idle';i++)motorStep(o,h,dt,supply,true,log)
 checkMotors(o)
 assert.equal(v.mode,'idle')
 assert.equal(v,m.units.tanker)
 assert(v.dist-first>320&&v.spent>0)
 assert.deepEqual([m.water,v.load,m.ballast,v.cycles,m.handoffs],[400,0,800,2,2])
 console.log('WT-01 •',first.toFixed(1),'m manually in',Math.round(elapsed),'s, repeat under automation with loaded takeover, 800 L stored.')
}
