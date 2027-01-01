import assert from 'node:assert/strict'
import {firstLanding,campOrder} from './camp.js'
import {cases,countLeft} from './camp-kit.js'
import {allBuildings,available,placeBuilding,removeBuilding} from './layout.js'
import {connect,editLink,attached} from './flow.js'
import {communityOrder} from './community.js'
import {needs} from './life.js'
import {operate} from './occupation.js'
import {elevation} from './relief.js'
import {STEP} from './sim.js'
import {dayLength,lightLength,RIDGE,MARE} from './site-clock.js'
import {snapshot,validate} from './saves.js'

export function pilot(site){
 const {sim:s,rover}=firstLanding(site,true,626),o=s.o,c=o.camp
 assert.equal(c.stage,'boots')
 assert.deepEqual(allBuildings(o),[])
 assert.equal(o.flow.links.length,0)
 assert.equal(o.crew,1)
 assert.equal(o.bots.length,0)
 const {air,food,water,sleep}=needs(o)
 assert.deepEqual([air,water,food,sleep],[3,4,6,1])
 const cam={mode:'suit',rover,getPosition:()=>[c.feet.x,c.feet.z]}
 const h=(x,z)=>elevation(site,x,z),at={}
 const wait=t=>{for(let i=0;i<Math.round(t/STEP);i++)operate(s,h)}
 const until=t=>{assert(t>o.t);wait(t-o.t)}
 const walk=(x,z)=>{c.feet={x,z}}
 function unload(kind){
  const p=cases(o).find(x=>x.kind===kind&&!x.taken)
  const bay=c.cargo[+p.serial[0]]
  walk(bay.x,bay.z+7)
  if(!bay.open)assert.match(campOrder(o,'open.'+p.serial[0]),/Hold open/)
  const msg=campOrder(o,'take.'+p.serial)
  assert(p.taken,msg)
  return msg
 }
 function place(kind,x,z,name=kind,kit=true){
  if(kit)unload(kind)
  assert(available(s,kind))
  walk(x,z+9)
  wait(18) // Let the escort clear the deployment area.
  const err=placeBuilding(s,{kind,x,z},cam,h)
  assert(!err,kind+' · '+err)
  at[name]=allBuildings(o).find(b=>b.kind===kind&&b.x===x&&b.z===z)
  assert(at[name])
 }
 function local(k,act){
  const b=at[k]
  walk(b.x,b.z+5)
  return communityOrder(o,'local.'+b.id+'.'+act)
 }
 function link(a,b,key='power'){
  const mode=key==='ice'?'belt':key==='power'?key:'pipe'
  const problem=connect(o,at[a].id,at[b].id,mode,key)
  if(problem!=='Already linked')assert(!problem,a+' → '+b+' · '+problem)
 }
 function wire(){
  for(const k of Object.keys(at))if(k!=='home')link('home',k)
  link('plant','home','oxygen')
  link('water','home','water')
  if(at.greenhouse)link('water','greenhouse','water')
  if(at.warehouse){
   link('warehouse','plant','ice')
   link('warehouse','water','ice')
   assert.match(local('warehouse','ice'),/16.2 kg ice loaded/)
  }else{
   assert.match(local('plant','ice'),/0.45 kg ice loaded/)
   assert.match(local('water','ice'),/5.4 kg ice loaded/)
  }
  assert.match(local('home','bunks'),/four bunks/)
 }
 function save(){
  const copy=validate(snapshot(s,cam,-1)).sim.o
  assert.deepEqual(needs(copy),needs(o))
  assert.equal(copy.crew,o.crew)
 }
 return {s,o,c,cam,place,unload,wire,local,at,wait,until,walk,save,link}
}
