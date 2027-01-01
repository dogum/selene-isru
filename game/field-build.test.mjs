import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {region,regionCommand,checkRegion} from './region.js'
import {checkDistrict,districtStep,stock} from './districts.js'
import {fieldCheck,fieldLink,fieldHold} from './field-build.js'
import {operate} from './occupation.js'
import {motorState} from './motor-line.js'
import {initLayout,suggestSite,placeBuilding,removeBuilding,undo} from './layout.js'
import {snapshot,validate} from './saves.js'
import {stations} from './stations.js'

const records=['fieldSolar','fieldDrill','fieldPlant','fieldTank']
const place=(o,kind,x,z,id)=>{
 const b={id,kind,x,z,yaw:Math.PI/2}
 assert.equal(fieldCheck(o,b),'')
 // The normal layout transaction already paid for this item. The
 // district must never bill those kits again or request a truck for them.
 const kits=o.parts
 fieldLink(o,b,1)
 assert.equal(o.parts,kits)
 const d=o.region.districts[b.field]
 assert.equal(d.items.find(a=>a.id===id)?.yaw,b.yaw)
 checkDistrict(d)
 return b
}
{
 const o=openColony().o
 const d=region(o).districts[0]
 assert.match(fieldCheck(o,{kind:'fieldPlant',x:137,z:-80}),/surveyed/)
 assert.match(fieldCheck(o,{kind:'fieldSolar',...d.bay}),/bay/)
 const first=records.map((k,i)=>place(o,k,-124,40+8*i,'u'+(10+i)))
 assert.equal(d.status,'running')
 assert.equal(d.built,4)
 assert.equal(o.region.queue.length,0)
 assert.equal(regionCommand(o,0,'start').includes('Survey'),true)
 function run(n){
  for(let i=0;i<n*60;i++)districtStep(o,d,1/60,null,0)
  checkRegion(o)
 }
 run(70)
 assert(d.produced>39)
 const before=d.produced
 const second=records.map((k,i)=>place(o,k,-113,40+8*i,'u'+(20+i)))
 run(70)
 assert(d.produced-before>before*1.9)
 assert.equal(d.size,18)
 assert.equal(d.built,8)
 assert.match(fieldHold(o,second[3],[first[3],second[3]]),/tanker/)
 const water=stock(d,'water')
 for(const b of first){
  assert.equal(fieldHold(o,b),'')
  fieldLink(o,b,-1)
  checkRegion(o)
 }
 assert.equal(stock(d,'water'),water)
 assert.equal(d.status,'running')
 assert.equal(d.built,4)
 assert.match(fieldHold(o,second[3]),/tanker/)
 assert.equal(fieldHold(o,second[2]),'')
 fieldLink(o,second[2],-1)
 assert.equal(d.status,'surveyed')
 run(4)
 assert.equal(stock(d,'water'),water)
 fieldLink(o,second[2],1)
 run(3)
 assert(stock(d,'water')>water)
 checkRegion(JSON.parse(JSON.stringify(o)))
}
{
 // Two custom parts, two carried by the truck. The prefab may not move
 // either paid skid, even if its intended spot is already occupied.
 const s=openColony(),o=s.o
 motorState(o)
 const d=region(o).districts[0],ghost=d.items.find(a=>a.kind==='plant')
 const solar=place(o,'fieldSolar',ghost.x,ghost.z,'u35')
 place(o,'fieldDrill',-122,47,'u36')
 const kits=o.parts
 assert.equal(regionCommand(o,0,'start'),'')
 const vehicle=o.motors.units.utility
 assert.equal((vehicle.trip||o.region.queue[0]).amount,2)
 assert.match(fieldHold(o,solar),/commissioning/)
 assert.match(fieldCheck(o,{kind:'fieldTank',x:-114,z:44}),/delivery/)
 for(let i=0;i<220*60&&d.status==='building';i++)operate(s)
 assert.equal(d.status,'running')
 assert.equal(o.parts,kits-2)
 assert.equal(d.items.find(a=>a.id==='u35').x,solar.x)
 assert.equal(d.items.find(a=>a.id==='u35').z,solar.z)
 assert(Math.hypot(ghost.x-solar.x,ghost.z-solar.z)>=5)
 checkRegion(o)
}
{
 // Use the same transactions as the bar, then resume the saved machines.
 const s=openColony(),o=s.o,height=()=>0
 const cam={getPosition:()=>[0,10],mode:'overview',rover:{x:8,z:11,speed:0}}
 initLayout(o);region(o)
 const kits=o.parts
 for(const [i,kind] of records.entries()){
  const p=suggestSite(s,{x:-117,z:40+i*7,yaw:Math.PI/2,kind},cam,height)
  assert(p)
  assert.equal(placeBuilding(s,p,cam,height),'')
  assert.equal(o.parts,kits-i-1)
  const b=o.layout.items.at(-1)
  assert.equal(b.field,0)
  validate(snapshot(s,cam,0))
 }
 const d=o.region.districts[0]
 assert.equal(d.status,'running')
 for(let n=0;n<300;n++)operate(s,height)
 assert(stock(d,'water')>0)
 const cards=stations(s,cam,{height})
 for(const b of o.layout.items.filter(a=>a.field===0)){
  const matches=cards.filter(p=>p.instance===b.id)
  assert.equal(matches.length,1)
  assert(matches[0].actions.some(a=>a.cmd==='remove.'+b.id))
 }
 const drill=o.layout.items.find(b=>b.kind==='fieldDrill')
 assert.equal(removeBuilding(s,drill.id),'')
 assert.equal(d.status,'surveyed')
 assert.equal(o.parts,kits-3)
 validate(snapshot(s,cam,0))
 assert.equal(undo(s,cam,height),'')
 assert.equal(d.status,'running')
 assert.equal(o.parts,kits-4)
 const raw=snapshot(s,cam,0),next=validate(raw).sim
 for(let i=0;i<300;i++)operate(next,height)
 assert(stock(next.o.region.districts[0],'water')>stock(d,'water'))
 checkRegion(next.o)
 const invalid=JSON.parse(raw)
 invalid.sim.o.layout.items.find(a=>a.id===drill.id).x++
 assert.throws(()=>validate(JSON.stringify(invalid)),/regional freight/)
}
console.log('Field sites · independent lines, energy and water balance, partial prefab, cards, kits, undo and save recovery passed')
