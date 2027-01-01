// Poll the same station records as the HUD. Break and restore real links in
// a reloaded visit, then back a player-built smelter up against a closed vent.
import assert from 'node:assert/strict'
import {freshVisit} from './ridge-snapshot.js'
import {snapshot,validate} from './saves.js'
import {newSite} from './sandbox.js'
import {stations} from './stations.js'
import {alerts,flag} from './surface.js'
import {links,editLink,powered,transfer,connect} from './flow.js'
import {placeBuilding,byId} from './layout.js'
import {factoryAction} from './factory.js'
import {communityOrder} from './community.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {elevation} from './relief.js'

const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:7,z:16}}
const h=(x,z)=>elevation('connecting-ridge',x,z)
const cards=s=>stations(s,cam,{height:h})
const run=(s,t)=>{for(let i=0;i<Math.round(t/STEP);i++)operate(s,h)}
const quiet=s=>assert.deepEqual(cards(s).filter(flag).map(p=>p.name+' · '+p.status),[])
const single=(s,alarm,t)=>{
 const list=cards(s),result=alarm.poll(list,t)
 assert(result,'Missing incident')
 assert.deepEqual(list.filter(flag).map(p=>p.id),[result.id],'Only the cause should be red')
 return result
}
{
 const s=validate(JSON.stringify(freshVisit())).sim,o=s.o,v=o.visit,alarm=alerts()
 quiet(s)
 const feeder=v.feeder,cut=v.ids.cut
 assert.equal(editLink(o,feeder,'toggle'),'')
 run(s,2)
 assert(!powered(o,cut)&&powered(o,v.ids.home))
 const issue=single(s,alarm,1000)
 assert.equal(issue.id,'line'+feeder)
 assert.match(issue.status,/Frost Hollow feeder open/)
 assert.equal(issue.actions[0].cmd,'edit.'+feeder+'.toggle')
 assert.equal(cards(s).find(p=>p.instance===cut).actions[0].cmd,'focus:'+issue.id)
 assert.equal(single(s,alarm,15000).id,issue.id,'Open feeder vanished before inspection')
 assert.equal(editLink(o,feeder,'toggle'),'')
 assert(powered(o,cut))
 quiet(s)
 assert(!alarm.poll(cards(s),15001))
 run(s,1)
 quiet(s)
 console.log('Fault · '+issue.name+' · '+issue.status+' · '+issue.actions[0].label+' · clear after repair')

 // Removing a line is different from pausing one. Its repair belongs to
 // a surviving endpoint, even after reloading the saved disconnection.
 const pipe=links(o).find(e=>e.from===v.ids.mre&&e.item==='oxygen')
 assert.equal(editLink(o,pipe.id,'toggle'),'')
 const valve=single(s,alarm,16000)
 assert.equal(valve.id,'line'+pipe.id)
 assert.match(valve.status,/O₂ pipe isolated/)
 assert.equal(editLink(o,pipe.id,'toggle'),'')
 quiet(s)
 if(!pipe.priority)assert.equal(editLink(o,pipe.id,'priority'),'')
 for(const id of [pipe.id,feeder]){
  assert.equal(editLink(o,id,'remove'),'')
  const copy=validate(snapshot(s,cam,-1)).sim
  const fault=single(copy,alerts(),0)
  assert(fault.status.includes(id)&&fault.status.includes('removed'))
  assert.equal(fault.actions[0].cmd,'edit.'+id+'.mend')
  for(const restored of [copy,s]){
   assert.equal(editLink(restored.o,id,'mend'),'')
   if(id===pipe.id)assert(links(restored.o).at(-1).priority)
   quiet(restored)
  }
 }
 assert.notEqual(v.feeder,feeder)
 assert(links(o).some(e=>e.id===v.feeder&&e.mode==='power'))
 // Intentionally packing a cabin closes its valves, with nobody in it.
 communityOrder(o,'local.'+v.ids.home+'.pack')
 run(s,1)
 quiet(s)
}
{
 const start=newSite('connecting-ridge',626),o=start.o
 for(const [kind,x,z] of [['reactor',-35,-20],['smelter',-26,-20],['pipe',-19,-20],['press',-19,-12]])
  assert.equal(placeBuilding(start,{kind,x,z},cam,h),'')
 const [,mill,pipe,press]=o.layout.items
 assert(links(o).some(e=>e.from===mill.id&&e.to===pipe.id&&e.item==='oxygen'))
 assert.equal(connect(o,mill.id,press.id,'belt','metal'),'')
 const relief='outlet.'+pipe.id+'.vent'
 factoryAction(start,relief);factoryAction(start,relief)
 assert.equal(pipe.overflow.vent,false)
 transfer(o,pipe.id,'oxygen',256)
 transfer(o,mill.id,'oxygen',480)
 transfer(o,mill.id,'soil',400)
 run(start,55)
 assert.equal(mill.limiting,'oxygen')
 assert.equal(press.why,'Needs metal')
 quiet(start)
 const s=validate(snapshot(start,cam,-1)).sim
 run(s,7)
 const alarm=alerts(),issue=single(s,alarm,0)
 assert.equal(issue.instance,pipe.id)
 assert.match(issue.status,/O₂ vent closed/)
 assert(issue.reason.includes('Smelter'))
 assert.equal(issue.actions[0].cmd,relief)
 assert.equal(cards(s).find(p=>p.instance===press.id).cause,issue.id)
 factoryAction(s,issue.actions[0].cmd)
 // The 2.13 m ground hose admits one packet at a time. Check
 // drainage and resumed operation before the first pour at 39 s.
 run(s,38)
 assert.equal(byId(s.o,mill.id).why,'Running')
 assert(byId(s.o,mill.id).storage.oxygen<400)
 run(s,1)
 assert(byId(s.o,mill.id).made>0)
 assert(!alarm.poll(cards(s),1000))
 quiet(s)
 console.log('Fault · '+issue.status+' · press points through smelter to vent · pouring after repair')
}
{
 // Reproduce the passing hold at 13,709 s from the first four-hour run.
 // Both automatic drivers reported the same encounter as separate faults.
 const s=validate(JSON.stringify(freshVisit())).sim,m=s.o.motors.units
 const a=m.tanker,b=m.utility
 Object.assign(a,{mode:'auto',x:291,z:-2,jammed:21,hold:'Blocked · UT-01 at 287, 2'})
 Object.assign(b,{mode:'auto',x:287,z:2,jammed:20,hold:'Blocked · WT-01 at 291, -2'})
 quiet(s)
 // If neither driver finds a way round, show the pair once, with location.
 a.jammed=61;b.jammed=60
 const alarm=alerts(),issue=single(s,alarm,0)
 assert.equal(issue.id,'WT-01')
 assert.match(issue.status,/UT-01 at 287, 2/)
 a.jammed=b.jammed=0;a.hold=b.hold=''
 assert(!alarm.poll(cards(s),100))
 quiet(s)
 // A stationary obstruction is independent of the passing allowance.
 a.jammed=16;a.hold='Blocked · warehouse u5 at 9, 10'
 assert.match(single(s,alarm,200).status,/warehouse u5/)
 console.log('Traffic · passing wait quiet, persistent standoff reported once, fixed obstruction visible')
}
