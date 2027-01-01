import assert from 'node:assert/strict'
import {recipes} from './recipes.js'
import {bill,defaultDesign,normalize,spec,predict,startFlight,stepFlight,beginLanding,flightRate} from './flight.js'

const near=(x,y,tol=1e-7)=>assert(Math.abs(x-y)<=tol,x+' vs '+y)
const R=1737400,mu=4.9028e12
const clone=x=>JSON.parse(JSON.stringify(x))

// Calculate component masses independently from the actual recipe graph.
const mass={metal:20,slag:1,propellant:1}
for(const id of ['frame','split','drive','plates','wire','glass','ceramic','seals','electronics','section','engine','stage','rocket']){
 const {inputs,outputs}=recipes[id]
 const [[k,q]]=Object.entries(outputs)
 mass[k]=Object.entries(inputs).reduce((s,[i,n])=>s+n*mass[i],0)/q
}
near(mass.rocket-9,185)
const one=defaultDesign(),full={...one,tanks:7,fuel:504},stack={...one,stages:2,tanks:4,fuel:288,engines:2}
for(const d of [one,full,stack,{...stack,engines:4,tanks:9,cargo:7,cabin:false}]){
 const s=spec(d)
 near(Object.entries(bill(d)).reduce((sum,[k,n])=>sum+mass[k]*n,0)+(d.cabin?90:0),s.wet)
 near(s.wet-s.dry,d.fuel)
 near(s.twr,s.thrust/(s.wet*mu/R**2))
 near(s.dv,s.isp*9.80665*(Math.log(s.wet/(s.dry+s.upper))+Math.log((s.dry-s.drop+s.upper)/(s.dry-s.drop))))
}
assert.deepEqual(bill(one),{stage:1,electronics:1,frames:2,glass:2,seals:2,plates:3,drives:1,section:1,propellant:216})
assert.equal(normalize({tanks:1,stages:2,fuel:999}).fuel,288)
assert.equal(normalize({engines:1,stages:2}).engines,2)

// Analytic vertical burn in near-constant surface gravity.
const burn=startFlight(one),s=spec(one)
stepFlight(burn,2)
near(burn.mass,s.wet-s.thrust*2/(s.isp*9.80665))
near(burn.vy,Math.log(s.wet/burn.mass)*s.isp*9.80665-2*mu/R**2,.0001)
near(burn.vx,0)
assert.equal(beginLanding(burn,0),false)

function launch(d){
 const f=startFlight(d),p=predict(d)
 for(let n=0;n<22000&&f.phase==='ascent';n++)stepFlight(f,.1*flightRate(f))
 assert.equal(f.reason,p.outcome)
 near(f.fuel,p.reserve)
 near(f.mass+f.spent+f.jettisoned,spec(d).wet)
 return f
}
const heavy=launch({tanks:12,cargo:10,fuel:864})
assert.equal(heavy.reason,'heavy')
assert.equal(heavy.alt,0)
assert(heavy.spent>1&&heavy.fuel>850)
const tip=launch({offset:1})
assert.equal(tip.reason,'tip')
assert(tip.alt===0&&tip.vy<-3&&tip.spin>0&&tip.x>0)
const short=launch({fuel:9})
assert.equal(short.reason,'short')
assert(short.vy<-30&&short.fuel===0&&short.x>5000)

const first=launch(one)
assert.equal(first.phase,'orbit')
assert(first.peri>=10000&&first.peri<12000&&first.apo>17900&&first.apo<18100)
assert(first.fuel>46&&first.fuel<47)
// Cutoff is on the first safe ellipse. Its speed follows vis-viva.
near(Math.hypot(first.vx,first.vy),Math.sqrt(mu*(2/(R+first.alt)-1/(R+(first.peri+first.apo)*.5))))
assert.equal(predict(one).canLand,false)
const a=R+(first.peri+first.apo)*.5,period=2*Math.PI*Math.sqrt(a**3/mu)
const around=clone(first)
stepFlight(around,period)
near(around.alt,first.alt,.001)
near(around.x,first.x,.001)
near(around.fuel,first.fuel)
assert(beginLanding(around))
stepFlight(around,around.coast+1000)
assert.equal(around.reason,'crash')
assert.equal(around.fuel,0)
const staged=launch(stack)
assert.equal(staged.stage,2)
near(staged.jettisoned,mass.stage+mass.electronics)
near(spec({...stack,cabin:false,legs:false,fuel:9}).dry,185)
assert.equal(staged.phase,'orbit')

// A manually pitched burn goes a different way. The pilot can hand it back.
const hand=startFlight(one)
hand.auto=false
hand.pitch=90
stepFlight(hand,10)
assert(hand.vy>20&&hand.vx<.001)
hand.throttle=.65
hand.pitch=25
stepFlight(hand,10)
assert(hand.vx>20)
hand.auto=true
const resumed=clone(hand)
for(let i=0;i<600;i++)stepFlight(hand,.5)
stepFlight(resumed,300)
for(const k of ['vx','vy','alt','x','mass','spent','fuel'])near(hand[k],resumed[k])
stepFlight(hand,90)
assert.equal(hand.phase,'orbit')

// Assisted launch holds vertical through the cue, until the player's go.
const held=startFlight(one)
held.slew=true
stepFlight(held,7.5)
assert(held.alt>25&&held.cue.pitch<60&&held.pitch===90&&held.vx<.001)
held.slew=false
stepFlight(held,400)
assert.equal(held.phase,'orbit')
assert(held.fuel<first.fuel&&held.fuel>first.fuel-1)
const home=launch(full)
assert(predict(full).canLand)
for(const site of [-137,220,85000]){
 const f=clone(home)
 stepFlight(f,site<0?5:site===220?40:93)
 assert(beginLanding(f,site))
 assert(f.coast>0)
 stepFlight(f,f.coast)
 for(let i=0;i<5000&&f.phase==='descent';i++){
  // Take the stick for the last few metres and hold one lunar g.
  if(site<0&&f.alt<2){
   f.auto=false;f.pitch=90;f.throttle=mu/R**2*f.mass/f.thrust
  }
  stepFlight(f,.1)
 }
 assert.equal(f.phase,'landed')
 near(f.x,site,.3)
 assert(Math.abs(f.vy)<2&&Math.abs(f.vx)<1&&f.fuel>34)
 near(f.mass+f.spent,spec(full).wet)
}
const noFeet=launch({...full,legs:false})
assert.equal(predict(noFeet.design).canLand,false)
assert(beginLanding(noFeet))
stepFlight(noFeet,noFeet.coast+1000)
assert.match(noFeet.why,/No legs/)
console.log('Flight · recipe masses, burn, three failures, staging, insertion, handoff, Kepler coast and landing sites passed')
