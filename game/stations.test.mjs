import assert from 'node:assert/strict'
import {initial,act,tick} from './sim.js'
import {openColony} from './sandbox.js'
import {operate,begin} from './occupation.js'
import {motorState} from './motor-line.js'
import {bots} from './robots.js'
import {region,regionCommand} from './region.js'
import {buildUnit,launch} from './industry.js'
import {authorityAction} from './authority.js'
import {installCell} from './night.js'
import {lineAction} from './works.js'
import {validate,snapshot} from './saves.js'
import {icon} from './icons.js'
import {takeTrip,deliver} from './sorties.js'
import {request} from './supply.js'
import {stations,stationAction} from './stations.js'
import {connected,setLine,path} from './circuits.js'

const cam={mode:'overview',rover:{x:6.7,z:12.9,yaw:0,speed:0}}
function fresh(){
 const s=openColony()
 motorState(s.o);bots(s.o);region(s.o)
 return s
}
function card(s,id,input=cam){
 const p=stations(s,input).find(p=>p.id===id)
 assert.ok(p,id)
 return p
}
function use(s,id,label,input=cam){
 const a=card(s,id,input).actions.find(a=>a.label===label)
 assert.ok(a,id+' missing '+label)
 assert.match(a.cmd,/^site:/)
 const msg=stationAction(s,a.cmd,input)
 assert.ok(msg&&!msg.includes('Changed'),label+' rejected')
 return msg
}
function advance(s,sec){
 for(let i=0;i<sec*60;i++)operate(s)
}
function check(s){
 const before=JSON.stringify(s)
 const list=stations(s,cam)
 assert.equal(JSON.stringify(s),before,'drawing labels cannot mutate a save')
 const ids=new Set(list.map(p=>p.id))
 assert.equal(ids.size,list.length)
 for(const p of list){
  assert.ok([p.x,p.z,p.w,p.d,p.h].every(Number.isFinite)&&p.w>0&&p.h>0&&p.d>0,p.id)
  assert.ok(p.state&&p.name&&p.status&&p.reason&&p.details,p.id)
  assert.doesNotMatch(JSON.stringify(p),/undefined|NaN/,p.id)
  assert.doesNotMatch(icon(p.icon),/undefined/,p.id)
  assert.ok(p.actions.length,p.id)
  for(const a of p.actions){
   assert.ok(a.label&&a.cmd,p.id)
   if(a.cmd.startsWith('focus:'))assert.ok(ids.has(a.cmd.slice(6)),p.id+' '+a.cmd)
  }
 }
}

{
 const s=initial()
 for(const [id,cmd] of [['miner','start'],['miner','belt'],['plant','pipe'],['plant','solar']]){
  check(s)
  assert.equal(card(s,id).actions[0].cmd,'first:'+cmd)
  assert.ok(act(s,cmd))
  tick(s)
 }
 for(let i=0;i<7000;i++)tick(s)
 assert.ok(s.won)
 check(s)
 begin(s)
 check(s)
 check(openColony())
 check(fresh())
}
{
 // Disconnect at a machine, reconnect at the hose and retain every stake.
 const s=fresh(),o=s.o,b=o.buildings[2],n=o.parts
 assert.ok(setLine(s,b,'pipe',[[13,4]]))
 const route=path(b,'pipe')
 use(s,'built2','Release hose')
 assert.equal(connected(b,'pipe'),false)
 assert.equal(card(s,'built2').alert,true)
 assert.equal(card(s,'built2pipe').state,'broken')
 assert.deepEqual(card(s,'built2pipe').path,route)
 use(s,'built2pipe','Reconnect hose')
 assert.deepEqual(path(b,'pipe'),route)
 assert.equal(o.parts,n)
 assert.match(stationAction(s,'site:join:2:pipe',cam),/Changed/)
 const local={mode:'suit',getPosition:()=>[18,6]}
 for(let i=0;i<2;i++){
  use(s,'built2pipe','Release hose')
  use(s,'built2','Reseat hose',local)
  assert.equal(o.parts,n+1,'only the first seal test earns a kit')
 }
 const stored=s.battery
 use(s,'built0','Isolate cable')
 assert.equal(s.battery+o.buildings[0].held,stored)
 use(s,'built0dc','Reconnect cable')
 assert.equal(s.battery,stored)
}
{
 const s=fresh(),o=s.o
 Object.assign(s,{oxygen:.6,buffer:0,bin:0})
 o.airCall=true
 assert.equal(card(s,'plant').status,'Needs ice')
 const raw=o.raw
 use(s,'plant','Feed 45 g of ice')
 assert.equal(o.raw,raw-.045)
 assert.equal(s.buffer,1)
 advance(s,1)
 assert.equal(card(s,'plant').state,'running')
}
{
 // Under normal simulation a cold press drains the grid in the first shadow.
 const s=fresh()
 use(s,'bench','Start cold press')
 use(s,'hab','Run industry')
 advance(s,249)
 assert.equal(s.battery,0)
 assert.equal(card(s,'built0').status,'Flat battery')
 const packs=s.o.emergency
 use(s,'built0','Use emergency pack')
 assert.equal(s.o.emergency,packs-1)
 assert.equal(s.battery,5)
 assert.match(stationAction(s,'site:rescue',cam),/Changed/)
 assert.equal(s.o.emergency,packs-1)
 check(s)
}
{
 // Supply alloy must run the real 160 kg cut, truck and forge sequence.
 const s=fresh(),o=s.o
 use(s,'bench','Start frame press')
 assert.equal(card(s,'bench').status,'Needs ingot')
 assert.equal(card(s,'bench').alert,true)
 use(s,'bench','Supply alloy')
 assert.equal(card(s,'bench').status,'Alloy on order')
 assert.equal(o.components,2)
 assert.equal(o.quarry.cycle,true)
 const before=card(s,'WT-01')
 use(s,'WT-01','Dispatch')
 advance(s,5)
 const after=card(s,'WT-01')
 assert.ok(Math.hypot(after.x-before.x,after.z-before.z)>1)
 check(s)
 advance(s,295)
 assert.equal(o.motors.ballast,400)
 assert.equal(o.components,3)
 assert.equal(o.quarry.bank,1120)
 check(s)
}
{
 const s=fresh()
 assert.equal(regionCommand(s.o,0,'start',()=>{}),'')
 advance(s,1)
 assert.equal(card(s,'field0').status,'Kits in transit')
 advance(s,400)
 check(s)
 assert.equal(s.o.region.districts[0].status,'running')
 assert.equal(card(s,'field0').actions[0].cmd,'field.0.water')
 assert.equal(regionCommand(s.o,0,'water',()=>{}),'')
 check(s)
}
{
 const s=fresh(),o=s.o
 Object.assign(o,{parts:60,components:15})
 for(const k of ['annex','refinery','pad'])assert.ok(buildUnit(o,k))
 for(const k of ['hub','solar','fission'])assert.ok(authorityAction(s,'build',k))
 for(const k of ['store','tank','belt','cell'])assert.ok(lineAction(o,'add',k))
 assert.ok(installCell(o))
 use(s,'assembly','Start cell')
 use(s,'stack','Backup mode')
 use(s,'powerhub','Isolate Hab feed')
 use(s,'yard','Start refining')
 assert.equal(o.authority.home,false)
 check(s)
 o.fuel=18;o.crates=1
 assert.ok(launch(o,'feed'))
 advance(s,5)
 assert.ok(card(s,'kite').y>0)
 check(s)
 const raw=snapshot(s,{...cam,getPosition:()=>[1,1]},0)
 check(validate(raw).sim)
}
{
 const s=fresh(),v=s.o.motors.units.tanker
 v.charge=0
 use(s,'WT-01','Recharge')
 advance(s,2)
 assert.ok(v.charge>0)
 s.o.motors.charger=false
 advance(s,1)
 assert.equal(card(s,'WT-01').state,'broken')
 use(s,'WT-01','Restore charger')
 advance(s,5)
 assert.equal(card(s,'WT-01').status,'Charging')
}
{
 const s=fresh(),camAt=(x,z)=>({mode:'suit',getPosition:()=>[x,z]})
 assert.ok(takeTrip(s.o,0))
 assert.equal(card(s,'argo',camAt(30,-16.5)).actions[0].cmd,'reach')
 assert.equal(deliver(s,30,-16.5),'picked')
 assert.equal(card(s,'plant',camAt(2.4,2.9)).actions[0].cmd,'reach')
 assert.notEqual(card(s,'plant').actions[0].cmd,'reach')
}
{
 const s=fresh()
 const a=request(s.o,'spares','hold'),b=request(s.o,'stores','hold')
 advance(s,144)
 check(s)
 use(s,'pod'+a.uid,'Send UT-01')
 assert.equal(s.o.motors.units.utility.pod.uid,a.uid)
 assert.match(stationAction(s,'site:pod:'+a.uid+':utility',cam),/Changed/)
 assert.equal(s.o.supply.rack[0].uid,b.uid)
 check(s)
}
console.log('World stations · campaign, connectors, air, black start, workshop, tanker and district passed')
