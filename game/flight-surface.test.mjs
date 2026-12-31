import assert from 'node:assert/strict'
import {yard,aimPoint,shipOrder,spaceStep} from './spaceport.js'
import {startFlight,stepFlight,predict,beginLanding,projectContact,checkReturn,setStick} from './flight.js'
import {landingChart,landingProbe,createApproach,stepApproach} from './landing-physics.js'

const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const copy=f=>JSON.parse(JSON.stringify(f))
const ridge='connecting-ridge',valley='apollo-17'
const chart=landingChart(ridge,{x:-15,z:82})
function turn(f,terrain){
 const {pitch,pitchRate=0,roll,rollRate=0}=f
 stepFlight(f,.1,terrain)
 assert(Math.abs(f.pitch-pitch)<=2.800001&&Math.abs(f.roll-roll)<=2.000001)
 assert(Math.abs(f.pitchRate-pitchRate)<=5.200001&&Math.abs(f.rollRate-rollRate)<=4.000001)
}
// The first commanded turn and the long swing around to brake must
// respect the same rate and acceleration limits as every later trim.
function toOrbit(d){
 const p=predict(d),f=startFlight(d)
 for(let i=0;i<30000&&f.phase==='ascent';i++)turn(f)
 assert.equal(f.phase,'orbit')
 near(f.fuel,p.reserve)
 near(f.t,p.elapsed)
 near(f.peri,p.peri)
 near(f.apo,p.apo)
 assert.equal(checkReturn(f,0,0,chart),p.canLand)
 return f
}
const ship=toOrbit({tanks:7,fuel:504})
toOrbit({engines:2,tanks:8,fuel:576})
toOrbit({tanks:3,fuel:216})
function approach(site,x,z,divert=false){
 const f=copy(ship)
 assert(beginLanding(f,x,z,site))
 stepFlight(f,f.coast,site)
 for(let i=0;i<30000&&f.phase==='descent'&&!f.terminal;i++)turn(f,site)
 assert(f.terminal)
 if(divert){
  f.divert=true
  setStick(f,-1,-1)
  for(let i=0;i<18;i++)turn(f,site)
  setStick(f)
  assert(f.target< -9&&f.targetZ< -9)
 }
 const before=copy(f),p=projectContact(f,site)
 assert.deepEqual(copy(f),before)
 for(let i=0;i<2400&&f.phase==='descent';i++)turn(f,site)
 near(f.x,p.x);near(f.z,p.z);near(f.alt,p.ground);near(f.vy,p.vy)
 near(f.t-before.t,p.eta);near(f.fuel,p.fuel)
 if(!p.pad)near(f.alt+site.origin,site.height(site.x+p.x,site.z+p.z))
 assert.equal(f.phase,p.hazard?'failed':'landed')
 assert.equal(f.contact.hazard,p.hazard)
 return f
}
const north=approach(chart,60,-240)
assert(north.z< -239&&north.alt< -7&&north.phase==='landed')
assert.equal(approach(chart,-350,50).phase,'landed')
assert.equal(approach(chart,280,0).contact.hazard,'Steep ground')
assert.equal(approach(chart,119,-95).contact.hazard,'Boulder under landing gear')
assert(!checkReturn(ship,119,-95,chart))
assert.equal(approach(landingChart(valley,{x:-15,z:82}),0,0,true).phase,'landed')
assert.equal(approach(chart,0,0).contact.pad,true)

// Keep the original landers out of the new pad's return corridor.
const pad={kind:'pad',x:-15,z:82,id:'u1'}
const outpost={moon:{site:ridge},layout:{items:[pad]},camp:{flight:{x:0,z:0},
 cargo:[{x:-14,z:-18},{x:12,z:-22},{x:27,z:-8}],argo:26}}
const yardState=yard(outpost,pad)
for(const [x,z,ship] of [[0,0,'Selene 01'],[-14,-18,'Cargo 1'],[34,13,'Argo 02']]){
 shipOrder(outpost,pad.id,'target','x',x-pad.x)
 shipOrder(outpost,pad.id,'target','z',z-pad.z)
 assert.equal(aimPoint(outpost,pad).hazard,'Occupied by '+ship)
}
// A pilot who climbs away from an indicated contact loses the ring
// until the projection again finds an intercept within four minutes.
const climb=yardState.flight=startFlight({engines:2,tanks:8,fuel:576})
Object.assign(climb,{phase:'descent',alt:250,vy:3,auto:false,preview:{x:0,z:0}})
spaceStep(outpost,.1,()=>1)
assert.equal(climb.preview,undefined)
climb.throttle=0
spaceStep(outpost,.3,()=>1)
assert(climb.preview.eta>0)

// A single held event gives the same turn as any OS repeat pattern.
// Releasing the stick leaves only the short deceleration and settling.
function held(hz,repeat,alt){
 const f=startFlight({})
 f.auto=false;f.alt=alt
 setStick(f,1)
 for(let i=0;i<hz;i++){
  if(repeat)setStick(f,1)
  stepFlight(f,1/hz)
 }
 setStick(f)
 stepFlight(f,.8)
 const pitch=f.pitch
 stepFlight(f,1)
 near(f.pitch,pitch,.01)
 return pitch
}
near(held(30,false,130),held(60,true,130))
assert(held(60,false,1)>85&&held(60,false,130)<70)

// The cargo manifests are not needed in flight. Only ship clearances.
const cargo=[[-14,-18],[12,-22],[27,-8],[34,13]].map(([x,z])=>({x,z,r:6}))
function arrival(site,manual=false,h){
 let f=createApproach(site)
 for(let n=0;n<10000&&f.phase==='descent';n++){
  const p=f.pitch,r=f.roll
  if(n===3600&&manual){f=copy(f);f.manual=true}
  stepApproach(f,1/60,h,n<3780?{x:1,z:-1}:{},cargo)
  assert(Math.abs(p-f.pitch)<=28/60+1e-6&&Math.abs(r-f.roll)<=20/60+1e-6)
 }
 assert.equal(f.phase,'landed')
 assert(f.fuel>0&&f.t>109&&f.t<112)
 assert.equal(f.rough,!!h)
 if(manual)assert(f.x>10&&f.z< -10)
 else near(Math.hypot(f.x,f.z),0,.001)
 near(f.agl,0)
 near(f.forecast.ground,f.alt)
 return f
}
for(const site of [ridge,valley]){
 arrival(site);arrival(site,true)
}
assert.equal(arrival(ridge,false,x=>x*.25).why,'Steep ground')
assert.equal(landingProbe(ridge,0,0,()=>5,[{x:3,z:0,r:3}]).hazard,'Occupied landing zone')
console.log('Flight • bounded turns, held controls, forecast to contact, graded terrain, boulders, guided and piloted approaches')
