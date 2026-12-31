// Test the surface verbs and save boundary separately from the long watches.
import assert from 'node:assert/strict'
import {firstLanding,campOrder,touchCamp} from './camp.js'
import {campTask,choices,radioDesk,cargoDesk} from './camp-ui.js'
import {aboard,countLeft,carried,hulls,cases} from './camp-kit.js'
import {stations} from './stations.js'
import {validate,snapshot} from './saves.js'
import {welcomeMarkup} from './welcome.js'
import {connect} from './flow.js'
import {operate} from './occupation.js'
import {placeBuilding,layoutOrder,allBuildings,available,undo} from './layout.js'
import {needs} from './life.js'
import {skipApproach} from './arrival-camp.js'
import {elevation} from './relief.js'
import {RIDGE,MARE} from './site-clock.js'

const {sim:s,rover}=firstLanding(RIDGE,true,8321),o=s.o,c=o.camp
const cam={mode:'suit',rover,getPosition:()=>[c.feet.x,c.feet.z]}
const h=(x,z)=>elevation(RIDGE,x,z)
const hold=(i)=>{const p=c.cargo[i];c.feet={x:p.x,z:p.z+7}}
const cards=()=>stations(s,cam)
const order=cmd=>campOrder(o,cmd)
const save=()=>validate(snapshot(s,cam,-1))
const walk=(x,z,t=14)=>{
 c.feet={x,z}
 for(let i=0;i<60*t;i++){
  operate(s,h)
  for(const bot of o.bots)for(const [a,b,r] of hulls(c))
   assert(Math.hypot(bot.x-a,bot.z-b)>=r,'ORBIT cut through a ship')
 }
}
operate(s,h)
assert.equal(allBuildings(o).length,0)
assert.deepEqual(cards().map(a=>a.id),['hold0','hold1','hold2','crewship'])
assert.equal(cases(o).filter(p=>p.kind==='robot').length,2)
assert.equal(o.bots.length,0)
assert.equal(countLeft(o),7)
assert.equal(choices(o).length,3)
assert.match(campTask(o).text,/cargo/)
assert.match(radioDesk(o),/Argo/)
assert.match(cargoDesk(o),/Habitat/)
assert.match(order('open.0'),/Walk/)
assert.match(order('take.0-0'),/Walk/)
assert(!available(s,'home')&&!available(s,'reactor'))
assert(layoutOrder(s,'free',{},cam,h))
hold(0)
assert.match(order('take.0-0'),/manifest/)
assert.match(order('open.0'),/open/)
assert(cards()[0].actions.some(a=>a.cmd==='camp.take.0-0'))
assert.match(order('take.0-3'),/ORBIT-01/)
assert.match(order('take.0-3'),/manifest/)
assert.match(order('take.0-1'),/Solar/)
assert.equal(aboard(o).kind,'solar')
assert.match(order('take.0-0'),/hand/)
assert.match(order('pass.0'),/Solar/)
assert.match(order('take.0-0'),/Habitat/)
assert.equal(carried(save().sim.o).length,2)
assert.equal(o.bots.length,1)
assert(available(s,'home')&&available(s,'solar'))
assert.match(placeBuilding(s,{kind:'home',x:0,z:0},cam,h),/legs/)
assert.match(placeBuilding(s,{kind:'solar',x:80,z:30},cam,h),/18 m/)
assert.equal(countLeft(o),7)
walk(4,-10)
assert(o.bots[0].metres>12&&o.bots[0].usedWh>0)
assert(Math.hypot(o.bots[0].x-4,o.bots[0].z+10)<3)
walk(-24,9)
assert.equal(placeBuilding(s,{kind:'home',x:-28,z:0},cam,h),'')
assert.equal(countLeft(o),6)
assert.equal(aboard(o),undefined)
assert(!available(s,'home'))
assert(cards().some(a=>a.actions.some(q=>q.cmd.endsWith('.bunks'))))
assert.equal(undo(s,cam,h),'')
assert.equal(countLeft(o),7)
assert.equal(aboard(save().sim.o).kind,'home')
assert.match(order('stow'),/Return/)
hold(0)
assert.match(order('stow'),/secured/)
assert(!available(s,'home'))
assert.match(order('take.0-0'),/Habitat/)
walk(-24,9)
assert.equal(placeBuilding(s,{kind:'home',x:-28,z:0},cam,h),'')
assert.equal(placeBuilding(s,{kind:'solar',x:-27,z:14},cam,h),'')
const cable=connect(o,o.layout.items[0].id,o.buildings[0].id,'power','power')
assert(!cable||cable==='Already linked',cable)
assert(cards().some(p=>p.id.startsWith('lineL')&&p.actions.some(a=>a.cmd.endsWith('.toggle'))))
assert.match(welcomeMarkup(null,null,{},save()),/load.pioneer/)
const corrupt=JSON.parse(snapshot(s,cam,-1))
corrupt.sim.o.camp.cargo[0].packs[1].serial='0-2'
assert.throws(()=>validate(JSON.stringify(corrupt)),/manifest/)
const manual=firstLanding(MARE)
const a=manual.sim.o
assert.equal(available(manual.sim,'solar'),false)
assert(!cases(a).some(p=>p.kind==='miner'))
for(let i=0;i<10;i++)operate(manual.sim)
assert.equal(a.t,0)
skipApproach(a.camp,(x,z)=>elevation(MARE,x,z))
a.camp.flight.rough=true
touchCamp(a);touchCamp(a)
assert.equal(needs(a).meals,16)
assert.equal(a.camp.signals.length,1)
assert.equal(a.crew,1)
console.log('Empty surface, cargo custody, ORBIT follow and handoff, footprint, reach, save, undo and rough landing passed')
