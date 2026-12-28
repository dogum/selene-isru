import assert from 'node:assert/strict'
import {STEP} from './sim.js'
import {openColony} from './sandbox.js'
import {installCell,configure,nameColony,cellPower,freeFuel,flightThreshold} from './night.js'
import {operate,construct,rescue} from './occupation.js'
import {room,limit,direct} from './fleet.js'
import {order} from './quarry.js'
import {assign} from './robots.js'
import {buildUnit,approve,launch} from './industry.js'
import {setLine} from './circuits.js'
import {snapshot,validate} from './saves.js'

const cam={mode:'orbit',rover:{x:6.7,z:12.9},getPosition:()=>[0,0]}
const resume=s=>validate(snapshot(s,cam,-1)).sim
const run=(s,n)=>{for(let i=0;i<Math.round(n/STEP);i++)operate(s)}
const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+' != '+b)

function base({two=false,late=false}={}){
 const s=openColony(),o=s.o
 assert(!installCell(o))
 assert(buildUnit(o,'annex'))
 if(!two)assert(approve(s))
 assert(buildUnit(o,'refinery'))
 if(!late){
  const parts=o.parts,frames=o.components
  assert(installCell(o)&&!installCell(o))
  assert.equal(o.parts,parts-2)
  assert.equal(o.components,frames-1)
  assert(!nameColony(o,'Too soon'))
 }
 o.crack=true
 return s
}

function account(o){
 const c=o.cell
 near(o.fuel+o.spent+c.kg,o.refined)
 near(c.kWh,16*c.kg/9)
 near(c.water+c.returned+c.purge,c.kg)
 near(o.raw+o.refined+o.crate+1.2*o.crates,10.2+o.delivered+o.manual+c.returned)
 near(o.spent,9*o.exported)
 assert.equal(o.exported,o.flights+Number(!!o.flight))
 assert(o.fuel>=0&&o.fuel<=18&&o.water<=o.waterCap)
 assert(c.water>=0&&c.returned>=0&&c.purge>=0)
}

// Isolated tank boundaries, independent of the accelerated plant clock.
{
 const s=base(),o=s.o,c=o.cell
 assert(!configure(o,'mode','always')&&!configure(o,'priority','first'))
 assert(!configure(o,'constructor','night'))
 o.pad=true;o.crates=1;o.fuel=13.4999
 assert.equal(flightThreshold(o),13.5)
 assert(!launch(o,'feed'))
 assert.equal(o.exported,0)
 o.fuel=13.5
 assert(launch(o,'feed'))
 near(o.fuel,4.5)
 assert(configure(o,'priority','kite'))
 assert.equal(flightThreshold(o),9)
 o.shadow=true;o.fuel=9.125
 near(freeFuel(o),.125)
 near(cellPower(s,10,0,8),.125*16/9*60/10)
 near(o.fuel,9)
 near(cellPower(s,10,0,8),0)
 near(c.kw,0)
 assert(configure(o,'priority','share'))
 near(freeFuel(o),9)
 near(cellPower(s,10,10,8),0)
 near(cellPower(s,10,0,8),6)
 near(o.fuel,9-9/16)
 assert(configure(o,'mode','backup'))
 s.battery=.41*s.cap
 near(cellPower(s,STEP,0,8),0)
 s.battery=.35*s.cap
 near(cellPower(s,STEP,0,8),6)
 s.battery=.5*s.cap
 near(cellPower(s,STEP,0,8),6)
 s.battery=.55*s.cap
 near(cellPower(s,STEP,0,8),0)
}

// Two crawlers have claimed 5.4 kg of the remaining 6 kg of space.
// Of 1 kg condensed, 0.1 L goes to Hab 01 and only 0.6 kg to the depot.
{
 const s=base(),o=s.o
 o.crack=false
 assert(direct(o,0,0)&&direct(o,1,1))
 run(s,1)
 near(room(o),.6)
 o.shadow=true;o.fuel=1;o.water=o.waterCap-.1
 near(cellPower(s,60,0,6),16/9)
 near(o.fuel,0)
 near(o.cell.water,.1)
 near(o.cell.returned,.6)
 near(o.cell.purge,.3)
 near(room(o),0)
}

// Neither path needs a scripted battery level, crew count or fuel load.
// Saving during a crossing must neither restart it nor award it twice.
for(const solar of [false,true]){
 const s=base()
 if(solar){
  assert(construct(s,'solar',-32,2,0))
  assert(configure(s.o,'mode','off'))
 }else s.o.policy='industry'
 run(s,220)
 assert.equal(s.o.crew,4)
 assert.equal(s.o.cell.trial.cycle,1)
 assert(!s.o.cell.badge)
 const loaded=resume(s)
 run(s,50);run(loaded,50)
 const c=loaded.o.cell
 assert.deepEqual(c,s.o.cell)
 assert.equal(c.history.length,1)
 assert.equal(c.badge.cycle,1)
 assert.equal(c.trial,null)
 near(c.badge.at-c.badge.start,76,STEP*1.01)
 assert(solar?c.badge.kWh===0&&c.badge.charge>=.8:c.badge.kWh>=3&&c.badge.charge<.8)
 account(loaded.o)
 assert(!nameColony(loaded.o,'<> --'))
 assert(nameColony(loaded.o,'  Kepler    A\u0301  01!  '))
 assert.equal(resume(loaded).o.cell.name,'Kepler Á 01')
 assert(nameColony(loaded.o,'🌙'.repeat(30)+'A'.repeat(30)))
 assert.equal(c.name,'A'.repeat(24))
}

// Clone at midday to compare single-incident runs. Even a brief interruption
// sticks in a saved trial, regardless of how much energy the cell delivered.
const clean=base()
run(clean,185)
for(const fault of ['late','two','reserve','relay','water','pack','outage']){
 const s=fault==='late'||fault==='two'?base({[fault]:true}):resume(clean)
 const o=s.o
 if(fault==='reserve')assert(configure(o,'mode','off'))
 run(s,Math.round(206-o.t))
 if(fault==='late')assert(installCell(o))
 if(fault==='pack')assert(rescue(s))
 if(fault==='relay'||fault==='water'){
  const unit=o.buildings.find(b=>b.kind===fault)
  assert(setLine(s,unit,'dc',[],true))
  operate(s)
  assert(setLine(s,unit,'dc',[]))
 }
 if(fault==='outage'){
  const array=o.buildings.find(b=>b.kind==='solar')
  assert(setLine(s,array,'dc',[],true))
  o.policy='industry';o.order=true
 }
 const retry=resume(s),c=retry.o.cell
 run(retry,65)
 assert(!c.badge&&!c.trial,fault)
 assert(!nameColony(retry.o,'Not yet'))
 if(fault==='late')assert.equal(c.history.length,0)
 else{
  assert(c.history[0].problem,fault)
  if(fault==='reserve')assert(c.history[0].charge<.8&&c.history[0].kWh===0)
  else assert(c.history[0].kWh>=3,fault)
  if(fault==='outage')assert(retry.o.cut>0)
 }
 if(fault==='late'||fault==='pack'){
  run(retry,380)
  assert.equal(c.badge.cycle,2)
  assert.equal(c.history.length,fault==='late'?1:2)
  account(retry.o)
 }
}

// Long mixed shift. Start with the two landed frames, smelt and deliver
// another pair to build the pad, then fly repeated manifests. No stock edits.
{
 let s=base(),input=0,output=0,low=Infinity,reloaded=false,firstBadge
 assert(construct(s,'solar',-32,2,0))
 assert(assign(s.o,0,'metal')&&direct(s.o,0,0)&&direct(s.o,1,1))
 s.o.machine=s.o.order=s.o.single=true
 const jobs=['dig','dig','haul','tip','smelt','back']
 for(let i=0;i<3600/STEP;i++){
  const o=s.o,q=o.quarry
  if(!q.job&&jobs.length)assert(order(q,jobs.shift()))
  if(!o.pad&&o.components){
   assert(buildUnit(o,'pad'))
   o.repeatFlight='feed'
  }
  operate(s)
  assert(!(o.refineryKW&&o.cell.kw))
  input+=o.refineryKW*STEP/60
  output+=o.cell.kw*STEP/60
  low=Math.min(low,s.battery)
  const held=v=>v.freight?v.pending||2.7:0
  assert(o.raw>=0&&o.raw+held(o)+held(o.second)<=limit+1e-7)
  if(i%600===0)account(o)
  if(o.cell.badge&&!firstBadge){
   firstBadge={...o.cell.badge}
   assert(nameColony(o,'Camp Horizon'))
  }
  if(o.flight?.t>34&&!reloaded){s=resume(s);reloaded=true}
 }
 const o=s.o
 account(o)
 near(o.refined*50/9,input)
 near(o.cell.kWh,output)
 assert(reloaded&&o.loads&&o.second.loads&&o.cell.returned>0&&o.cell.purge>0)
 assert(o.flights>=7&&o.trips>=30&&low>0)
 assert.equal(o.crew,4)
 assert.equal(o.fullNights,10)
 assert.equal(o.cycles,10)
 assert.equal(o.cut,0)
 assert.equal(o.cell.history.length,4)
 assert.equal(o.cell.history[0].cycle,10)
 assert.equal(o.cell.name,'Camp Horizon')
 assert.deepEqual(o.cell.badge,firstBadge)
 console.log('Night watch · 3,600 s, '+o.fullNights+' clean shadows, '+o.flights+' flights, '+o.trips+' deliveries, minimum '+low.toFixed(2)+' kWh')
}
