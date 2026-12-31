// Open the exact visit shipped in dist. No player commands, inventory
// injections, mocked power, enlarged time steps or discarded nights.
import assert from 'node:assert/strict'
import {routeAudit} from './elevation.js'
import {conveyorGroups} from './shared-lane.js'
import {freshVisit} from './ridge-snapshot.js'
import {validate,snapshot} from './saves.js'
import {elevation,ticks} from './relief.js'
import {terrainWorks} from './groundworks.js'
import {recipes,crewDemand} from './recipes.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {byId} from './layout.js'
import {powered} from './flow.js'
import {stations} from './stations.js'
import {flag} from './surface.js'

const visit=validate(JSON.stringify(freshVisit())),s=visit.sim,o=s.o
const cam={mode:'suit',rover:visit.rover,getPosition:()=>visit.pos}
const height=Object.assign(terrainWorks(Object.assign((x,z)=>elevation(o.moon.site,x,z),{grid:ticks})),{moon:o.moon,route:()=>o.civil.route})
height.bindCivil(o.civil)
const at=Object.fromEntries(Object.entries(o.visit.ids).map(([key,id])=>[key,byId(o,id)]))
const names=Object.fromEntries(Object.entries(o.visit.ids).map(([key,id])=>[id,key]))
const lines=o.flow.links.filter(l=>l.mode!=='power'),grid=o.flow.links.filter(l=>l.mode==='power')
const lineName=l=>l.id+' '+names[l.from]+' → '+names[l.to]+' / '+l.item
const belts=lines.filter(e=>e.mode==='belt')
const mixed=conveyorGroups(belts)
console.log('Street survey',routeAudit(o),'·',belts.length-mixed.members.size+mixed.groups.size,'conveyors')
assert.deepEqual(routeAudit(o),[])
const read=()=>({
 produced:Object.keys(recipes).map(key=>at[key].made||0),
 freight:lines.map(l=>l.delivered),
 residents:o.watch.people.map(p=>[p.checks,p.meals,p.naps,p.rides,p.fixes]),
 meals:o.life.meals,crops:o.life.crops,homeRest:at.home.slept||0,annexRest:at.annex.slept||0,
 air:o.consumed,water:o.drunk,shadows:o.cycles,flights:o.space.orbits,returns:o.space.landings,
 kite:o.flights,tern:o.supply.launched,trade:at.trade.trades||0,lab:at.lab.assays||0,
 vent:at.oxygenBank.released?.oxygen||0,fill:at.tailings.released?.slag||0,
 frozen:o.region.feed,received:o.region.received,
 trips:[o.loads,o.second.loads,...o.bots.map(b=>b.done),...Object.values(o.motors.units).map(v=>v.cycles)]
})
const check=(a,b)=>{
 const idle=Object.keys(recipes).filter((_,i)=>b.produced[i]-a.produced[i]<1e-6)
 const stopped=lines.filter((_,i)=>b.freight[i]-a.freight[i]<1e-6).map(lineName)
 const delta=k=>+(b[k]-a[k]).toFixed(4)
 const trips=b.trips.map((q,i)=>q-a.trips[i])
 const residents=b.residents.map((row,i)=>row.map((v,j)=>v-a.residents[i][j]))
 return {idle,stopped,trips,residents,recipes:b.produced.length-idle.length,lines:lines.length-stopped.length,
  ...Object.fromEntries(['meals','crops','homeRest','annexRest','air','water','shadows','flights','returns','kite','tern','trade','lab','vent','fill','frozen','received'].map(k=>[k,delta(k)]))}
}
const clock=Date.now(),start=read(),alarms=new Set()
let before=start,last=start
for(let quarter=1;quarter<=16;quarter++){
 if(quarter===13)before=read()
 for(let t=0;t<900;t+=10){
  for(let i=0;i<Math.round(10/STEP);i++)operate(s,height)
  if(t%60===0&&quarter%4===0)validate(snapshot(s,cam,-1))
  for(const p of stations(s,cam,{height}).filter(flag)){
   const id=p.name+' · '+p.status
   if(!alarms.has(id))console.log('Alarm at',Math.round(o.t),id)
   alarms.add(id)
  }
 }
 const now=read(),q=check(last,now)
 if(quarter===1||quarter%4===0)console.log('Fleet',q.trips,'·',o.bots.map(b=>b.status),'·',o.watch.people.map(p=>p.name+' '+p.checks+'/'+p.rides+'/'+p.meals+'/'+p.naps))
 console.log(quarter*15+' min',q.recipes+' recipes',q.lines+' deliveries',q.flights+' orbits',q.returns+' returned',q.idle,q.stopped,'elapsed',Math.round((Date.now()-clock)/1000))
 last=now
}
const end=check(before,last)
console.log('Entire shift',check(start,last),'Final hour',end)
assert.deepEqual(end.idle,[],'Recipe stopped in the last hour')
assert.deepEqual(end.stopped,[],'Line stopped in the last hour')
assert.equal(end.recipes,30)
assert.equal(o.crew,4)
for(const [i,row] of end.residents.entries()){
 assert(row.slice(0,3).every(n=>n>0),o.watch.people[i].name+' missed work, meals or rest '+row)
}
assert(Math.abs(last.air-start.air-14400*2*crewDemand.oxygen)<1e-6)
assert(Math.abs(last.water-start.water-14400*2*crewDemand.water)<1e-6)
assert.deepEqual(grid.filter(l=>l.rate!==1||!powered(o,l.to)).map(lineName),[])
assert.equal(o.life.hunger,0)
for(const k of ['meals','crops','homeRest','annexRest','flights','returns','kite','tern','trade','lab','vent','fill','frozen','received'])assert(end[k]>0,k+' stalled')
assert(end.trips.every(n=>n>0),'Stopped fleet '+end.trips)
assert.deepEqual([...alarms],[],'Unexpected alarm during normal operation')
validate(snapshot(s,cam,-1))
