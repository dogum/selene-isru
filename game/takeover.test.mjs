import assert from 'node:assert/strict'
import {take,release,pilot,legacyPose,automate} from './takeover.js'
import {openColony} from './sandbox.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {snapshot,validate} from './saves.js'
import {extractSoil,checkCivil,design,schedule,capacity,vertex} from './civil.js'
import {direct,vehicle,transit,capacityKg} from './fleet.js'
import {trained} from './quarry.js'

const zero=()=>0
const drive=(s,id,n,gas=0,steer=0,brake=false,tool=false)=>{
 assert(pilot(s.o,id,gas,steer,brake,tool,STEP,zero))
 for(let i=0;i<n;i++)operate(s)
}
const reload=s=>validate(snapshot(s,{mode:'orbit',rover:{x:0,z:0},getPosition:()=>[0,0]},-1)).sim
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b)
function wait(s,done,limit=200){
 for(let i=0;i<limit/STEP;i++){
  if(done(s.o))return
  operate(s)
 }
 assert.fail('Timed out at '+s.o.t)
}

// Steer and brake through the same public controls a human driver uses.
// Route markers are destinations, never writes to the simulated pose.
function steerTo(s,id,aim,tol=3.9){
 for(let i=0;i<60/STEP;i++){
  const p=legacyPose(s.o,id)
  const dx=aim.x-p.x,dz=aim.z-p.z,d=Math.hypot(dx,dz)
  if(d<=tol&&Math.abs(p.speed)<.05)return
  const a=Math.atan2(-dz,dx)-p.yaw,e=Math.atan2(Math.sin(a),Math.cos(a))
  const brake=p.speed*p.speed/2.4>d-tol+.9
  drive(s,id,1,Math.abs(e)>.55||d<tol-.6?0:Math.max(.2,(d-2)*.11),e*2.5,brake)
 }
 assert.fail(JSON.stringify(legacyPose(s.o,id)))
}
for(const [id,n] of [['crawler',0],['crawler2',1]]){
 const s=openColony(),o=s.o
 assert(take(o,id));const v=n?o.second:o
 drive(s,id,30)
 near(v.freight,0)
 // Actuating the latch from the wrong berth produces no payload.
 drive(s,id,1,0,0,true,true)
 assert(!v.pending)
 const bend={x:n?43:-35,z:27}
 steerTo(s,id,bend)
 steerTo(s,id,legacyPose(o,id).target)
 drive(s,id,2,0,0,true,true)
 assert.equal(v.leg,'back')
 const cargo=v.pending;assert(cargo>=1.2&&cargo<=2.7)
 // Swapping an in-flight route must not exchange the cargo.
 assert(direct(o,n,1-n));assert.equal(v.route,n)
 if(!n){
  steerTo(s,id,bend)
  steerTo(s,id,legacyPose(o,id).target)
  drive(s,id,2,0,0,true,true)
  assert.equal(o.trips,1);near(o.delivered,cargo);near(v.pending,0)
  assert.equal(v.route,1)
  release(o,id)
 }else{
  drive(s,id,60,1,.55)
  const pos=transit(vehicle(o,n))
  assert(release(o,id));assert(!pilot(o,id,1,1,false,true,STEP,zero))
  const restored=reload(s)
  operate(restored)
  const next=transit(vehicle(restored.o,n))
  assert(Math.hypot(next.x-pos.x,next.z-pos.z)<.1)
  wait(restored,o=>o.trips===1)
  near(restored.o.delivered,cargo)
  assert.equal(restored.o.second.route,0)
 }
}
{
 const s=openColony(),o=s.o
 o.raw=capacityKg(o)
 assert(take(o,'crawler'))
 drive(s,'crawler',100,1)
 assert.equal(o.freight,0);assert.match(o.wait,/Store full/)
 o.raw=0
 drive(s,'crawler',100,1)
 const p=legacyPose(o,'crawler')
 assert(p.speed>0)
 o.buildings.find(b=>b.kind==='relay').dcOpen=true
 drive(s,'crawler',20,1)
 near(p.x,legacyPose(o,'crawler').x)
 o.buildings.find(b=>b.kind==='relay').dcOpen=false
 assert(automate(o,'crawler'))
 wait(s,o=>o.trips>0)
}
{
 const s=openColony(),o=s.o
 assert(!take(o,'missing'));assert(!automate(o,'grader'))
 assert(take(o,'grader'))
 const c=o.civil
 // A tap runs one finite stroke, with no autorepeat while held.
 drive(s,'grader',1,0,0,false,true)
 drive(s,'grader',70)
 checkCivil(c);assert.equal(c.scoop,400);assert.equal(c.stock,0)
 const old=reload(s).o.civil;assert.equal(old.scoop,400)
 drive(s,'grader',120,1,.32)
 drive(s,'grader',110,0,0,true)
 drive(s,'grader',140,0,0,false,true)
 checkCivil(c);assert.equal(c.scoop,0);assert.equal(c.fill,400);assert.equal(c.cut,400)
 assert(Object.values(c.cells).some(v=>v[0]>0))
 // Leave a surveyed pass, unload the save and return through the queue.
 const plan=design(o,zero,{type:'cut',x:-34,z:-32,size:3,depth:30})
 assert(schedule(o,plan))
 drive(s,'grader',50)
 near(plan.job.elapsed,0)
 drive(s,'grader',200,0,0,false,true)
 const before=plan.job.elapsed
 assert(before>0)
 drive(s,'grader',200,.9,-.4)
 assert(c.rejoin);near(plan.job.elapsed,before)
 const next=reload(s),p=legacyPose(o,'grader')
 operate(next);const now=legacyPose(next.o,'grader')
 assert(Math.hypot(p.x-now.x,p.z-now.z)<.1)
 wait(next,o=>o.civil.done===1)
 checkCivil(next.o.civil);near(next.o.civil.stock,plan.job.cut)
 near(next.o.civil.charge+next.o.civil.used,capacity+.92*next.o.civil.kWh)
}
{
 const s=openColony(),o=s.o
 assert.equal(extractSoil(o,0,0,400),0)
 for(let i=0;i<45;i++){
  assert.equal(extractSoil(o,115,-139,400),400)
  checkCivil(o.civil)
 }
 const c=o.civil
 near(c.offsite,18000);near(c.stock,0)
 near(c.cells[vertex(115,-139)][0],-2)
 const frozen=JSON.stringify(c)
 assert.equal(extractSoil(o,115,-139,400),0);assert.equal(JSON.stringify(c),frozen)
 assert.throws(()=>checkCivil({...c,offsite:8000}))
 c.offsite-=2000;c.stock+=2000;checkCivil(c)
}
{
 let s=openColony(),o=s.o,q=o.quarry
 assert(take(o,'excavator'))
 drive(s,'excavator',120,0,0,false,true)
 const before=q.u;assert(before>0&&q.bucket===80)
 drive(s,'excavator',120);near(q.u,before)
 drive(s,'excavator',840,0,0,false,true)
 assert.equal(q.bed,160);assert.equal(q.bucket,0)
 assert(take(o,'tipper'))
 drive(s,'tipper',70,-1);near(q.u,0)
 drive(s,'tipper',180,1)
 const z=legacyPose(o,'tipper').z
 drive(s,'tipper',60,1,0,true);near(z,legacyPose(o,'tipper').z)
 drive(s,'tipper',500,1)
 assert(q.atMill);near(q.bed,160)
 drive(s,'tipper',300,0,0,false,true);near(q.bin,160);near(q.bed,0)
 assert(automate(o,'tipper'))
 s=reload(s)
 wait(s,o=>trained(o.quarry)&&!o.quarry.atMill)
 o=s.o;q=o.quarry
 assert.equal(q.used,160);near(q.bank,1120);near(q.kWh,(48*2+44+15+588+30)/60)
 assert.equal(o.ingots,2)
}
{
 const s=openColony(),o=s.o
 assert(take(o,'miner'))
 drive(s,'miner',12)
 assert.equal(s.dig,0)
 const idle=s.draw
 drive(s,'miner',1,0,0,false,true)
 near(s.draw-idle,5.5)
 const p=legacyPose(o,'miner')
 near(p.x,-12);near(p.yaw,Math.PI);near(p.target.x,-16.03)
 assert.equal(p.tool,1)
 drive(s,'miner',1150,0,0,false,true)
 assert.equal(s.bin,5);assert.equal(s.buffer,6);assert.equal(s.dig,0)
 assert.equal(s.made,11)
 // Let the habitat consume reserve. Controls off, the cutter stays parked.
 s.oxygen=.7
 drive(s,'miner',500)
 assert.equal(s.dig,0);assert(s.bin<5)
 assert(automate(o,'miner'))
 wait(s,()=>s.dig>0)
 assert(s.dig>0)
}
console.log('Fleet handoffs • both crawler routes, manual latch, cargo and relay holds, powered grader detour, 45 bucket cuts, tipper, excavator, ice plant and save recovery passed.')
