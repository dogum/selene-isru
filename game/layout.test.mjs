import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {openColony} from './sandbox.js'
import {operate} from './occupation.js'
import {stations} from './stations.js'
import {read,put,snapshot,validate} from './saves.js'
import {placeBuilding,allBuildings,byId,inspect,suggestSite,layoutOrder,initLayout,endGroup,primary,overlaps} from './layout.js'
import {initFlow,connect,links,roomFor,stepFlow,editLink,powered} from './flow.js'
import {capacityKg} from './fleet.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {factoryAction} from './factory.js'
import {industryStep,padOf,flightPose} from './industry.js'

const cam={mode:'overview',getPosition:()=>[10,14],rover:{x:6,z:15}}
const flat=()=>0
const bytes=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const height=terrainWorks(terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis))
const s=openColony(),o=s.o
initLayout(o);initFlow(o)
o.components=3
const pose=(kind,x,z,yaw=0)=>({kind,x,z,yaw})
const op=(a,v)=>layoutOrder(s,a,v,cam,height)
let row
for(let x=-124;x<110&&!row;x+=3)for(let z=-120;z<100;z+=3){
 const test=[0,8,16].map(dx=>pose('refinery',x+dx,z))
 if(test.every(p=>!inspect(s,p,cam,height).error)){row=test;break}
}
assert(row)
const start=o.parts
for(const p of row)assert.equal(placeBuilding(s,p,cam,height,true),'')
endGroup(o)
assert.equal(start-o.parts,6)
assert.equal(o.components,0)
assert.match(inspect(s,row[0],cam,height).error,/refinery/)
const triple=o.layout.items.filter(b=>b.kind==='refinery')
const mass=o.raw
// Stock for three powered Mk III feeders and return pipes.
o.line??={drives:0,blanks:0};o.line.drives=3;primary(o,'bench').storage.wire=6;primary(o,'bench').storage.electronics=3
const incoming=(o,item)=>links(o).filter(e=>e.item===item).reduce((m,e)=>m+e.packets.reduce((q,p)=>q+p.qty,0),0)
for(const b of triple){
 if(!powered(o,b.id))assert.equal(connect(o,'hub',b.id,'power'),'')
 assert.equal(connect(o,'hub',b.id,'belt','ice',3),'')
}
for(let i=0;i<300;i++)operate(s,height)
assert(triple.every(b=>!b.made))
assert(incoming(o,'ice')>0)
for(let i=0;i<1050;i++)operate(s,height)
assert(triple.every(b=>b.made>0&&b.rate>0))
assert(Math.abs(mass-o.raw-o.refined-incoming(o,'ice')-triple.reduce((n,b)=>n+(b.storage.ice||0),0))<1e-7)
assert(Math.abs(triple.reduce((n,b)=>n+b.made,0)-o.refined)<1e-7)
const cards=stations(s,cam,{height})
for(const b of triple){
 const card=cards.find(a=>a.instance===b.id)
 assert.deepEqual([card.x,card.z],[b.x,b.z])
 assert(card.actions.some(a=>a.cmd==='remove.'+b.id))
}
const off=triple[1]
off.off=true
const before=off.made
industryStep(s,1,()=>.25,true,()=>{})
assert.equal(off.made,before)
assert.deepEqual(triple.map(b=>b.kw),[3,0,3])
assert.match(op('undo'),/Empty|Drain/)
off.off=false
for(const e of [...links(o)])if(e.item==='ice')assert.equal(editLink(o,e.id,'remove'),'')
for(const b of triple)assert.equal(connect(o,b.id,'hub','pipe','propellant',3),'')
for(let i=0;i<1700;i++){industryStep(s,.1,()=>1,true,()=>{});stepFlow(o,.1)}
assert(Math.abs(mass-o.raw-o.fuel)<1e-7)
assert.equal(op('undo'),'')
assert.equal(o.parts,start);assert.equal(o.components,3);assert(!o.refinery)
assert.equal(op('place',row[0]),'')
const id=primary(o,'refinery').id
assert.equal(op('remove',id),'')
assert.equal(o.parts,start);assert.equal(o.components,3)
o.parts=0
assert(op('undo'));assert(!byId(o,id))
o.parts=start
assert.equal(op('undo'),'');assert.equal(primary(o,'refinery').id,id)
assert(overlaps(pose('belt',1,3,Math.PI/2),pose('belt',0,1)))
assert(!overlaps(pose('belt',1,3),pose('belt',0,1)))
assert(inspect(s,pose('battery',10,14),cam,height).error)
assert.match(inspect(s,pose('annex',34,10),cam,height).error,/tanker unloading bay/)
assert(inspect(s,pose('battery',-45,-51),cam,x=>x).rough)
assert.equal(op('free'),'')
const q=suggestSite(s,pose('warehouse',55,36),cam,height)
assert.equal(op('place',q),'');assert.equal(capacityKg(o),16.2)
assert.equal(op('place',suggestSite(s,q,cam,height)),'');assert.equal(capacityKg(o),16.2)
assert.equal(o.layout.items.filter(b=>b.kind==='warehouse').reduce((n,b)=>n+roomFor(o,b.id,'ice'),0),32.4)
assert.equal(op('remove',primary(o,'warehouse').id),'');assert.equal(capacityKg(o),16.2)
const p=suggestSite(s,pose('pad',-35,-58),cam,height)
assert.equal(op('place',p),'')
const flight=flightPose(0,height,null,padOf(o))
assert.deepEqual([flight.x,flight.z],[p.x,p.z])
const stale={...o.layout}
assert.throws(()=>validate(JSON.stringify({...JSON.parse(snapshot(s,cam,0)),sim:{...s,o:{...o,layout:{...stale,items:stale.items.concat(stale.items[0])}}}})))
// No placement count limit. Use the real terrain and real reservation checks.
const big=openColony()
layoutOrder(big,'free')
const kinds=['battery','refinery','solar','press','smelter','drill','rack','miner','pipe','belt','plant','bench','water']
let n=0
for(let z=-144;z<=144&&n<200;z+=11)for(let x=-140;x<=144&&n<200;x+=11){
 const p=pose(kinds[n%kinds.length],x,z,n%2*Math.PI/2)
 if(!placeBuilding(big,p,cam,height))n++
}
assert.equal(n,200)
const begin=performance.now()
for(let i=0;i<600;i++)operate(big,height)
const ms=performance.now()-begin
const saved=snapshot(big,cam,0),restored=validate(saved).sim
assert.deepEqual(restored,JSON.parse(saved).sim)
for(let i=0;i<120;i++){operate(big,height);operate(restored,height)}
assert.deepEqual(restored,JSON.parse(JSON.stringify(big)))
assert.equal(new Set(allBuildings(restored.o).map(b=>b.id)).size,allBuildings(big.o).length)
const prior=openColony()
delete prior.o.layout;delete prior.o.flow
prior.story={chapter:3,ends:[65,275],flags:{}}
Object.assign(prior.o,{refinery:true,pad:true,annex:true,west:true,cell:{kw:0},line:{store:true,tank:true,cell:true},authority:{hub:true,solar:true,fission:true}})
const key='selene.occupation.v4.auto',raw=snapshot(prior,cam,1),store=new Map([[key,raw]])
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
const copy=read('prior-auto').sim
assert(!copy.story&&copy.sandbox&&copy.o.free)
assert.deepEqual(copy.o.buildings.map(b=>[b.x,b.z]),prior.o.buildings.map(b=>[b.x,b.z]))
for(const [k,x,z] of [['refinery',55,-30],['pad',58,-10],['annex',-31,-54],['assembly',-17.6,47],['reactor',138,60]]){
 const b=primary(copy.o,k)
 assert.deepEqual([b.x,b.z,b.mobile],[x,z,false])
}
assert(put('free',copy,cam,1));assert.equal(store.get(key),raw)
console.log('Layout • three refineries',row.map(p=>[p.x,p.z]),'mass balance, stalls, refunds, group undo, 2.3 import. 200 new machines,',saved.length,'bytes, 600 CPU steps',Math.round(ms),'ms')

// Follow material through the new secondary chains. No controller, stock or
// progress injection. Free build pays construction costs only.
{
 const s=openColony(),o=s.o
 assert.equal(layoutOrder(s,'free'),'')
 for(const [i,kind] of ['drill','smelter','press','miner','belt','plant','pipe','bench','tower','farm','reactor','warehouse','tank','assembly','assembly','thermal','refinery','solar','solar','solar','solar','solar'].entries()){
  const p=suggestSite(s,pose(kind,-85+10*i,80),cam,flat)
  assert(p,kind);assert.equal(placeBuilding(s,p,cam,flat),'')
 }
 o.policy='industry'
 const rig=k=>o.layout.items.find(b=>!b.starter&&b.kind===k)
 for(const b of o.layout.items)if(!powered(o,b.id))assert.equal(connect(o,'hub',b.id,'power'),'')
 const wire=(a,b,item,mode='belt')=>{
  const from=typeof a==='string'?a:a.id,to=typeof b==='string'?b:b.id
  if(!links(o).some(e=>e.from===from&&e.to===to&&e.item===item))assert.equal(connect(o,from,to,mode,item,3),'')
 }
 wire(rig('drill'),rig('smelter'),'soil')
 wire(rig('smelter'),rig('press'),'metal')
 for(const a of o.layout.items.filter(b=>b.kind==='assembly'))wire(rig('smelter'),a,'metal')
 wire(rig('miner'),rig('belt'),'ice')
 wire(rig('belt'),rig('plant'),'ice')
 wire(rig('plant'),rig('pipe'),'oxygen','pipe')
 wire(rig('pipe'),'hub','oxygen','pipe')
 for(const k of ['thermal','refinery'])wire('hub',rig(k),'ice')
 for(const a of o.layout.items.filter(b=>b.kind==='assembly'))factoryAction(s,'recipe.'+a.id+'.split')
 for(let j=0;j<15000;j++)operate(s,flat)
 for(const k of ['drill','smelter','press','miner','plant','bench','thermal','refinery'])assert(rig(k).made>0,k+' did not work')
 assert.equal(incoming(o,'soil')+rig('drill').storage.soil+rig('smelter').storage.soil+80*rig('smelter').made,40*rig('drill').made)
 assert.equal(rig('press').made,o.built)
 for(const k of ['belt','pipe'])assert(links(o).some(e=>e.from===rig(k).id&&e.delivered>0))
 const out=links(o).filter(e=>e.from===rig('miner').id).reduce((m,e)=>m+e.sent,0)
 assert(Math.abs(rig('miner').made*.045-rig('miner').storage.ice-out)<1e-7)
 assert.equal(rig('reactor').kw,12)
 assert(o.layout.items.filter(b=>b.kind==='assembly')[1].made>0)
 for(const b of o.layout.items.filter(b=>b.mobile)){
  assert(Number.isFinite(b.kw)&&b.kw>=0,b.kind)
  assert(Number.isFinite(b.rate)&&b.rate>=0&&b.rate<=1,b.kind)
 }
 assert.equal(validate(snapshot(s,cam,0)).sim.o.built,o.built)
}
// Request a real foundation beyond the old 53 m cap. Recheck reservations
// before letting a placement cross an active earthmoving job.
{
 const s=openColony()
 layoutOrder(s,'free')
 let job
 outer:for(let z=65;z<140;z+=4)for(let x=-120;x<100;x+=4){
  const p=pose('solar',x,z)
  if(inspect(s,p,cam,height).rough&&!layoutOrder(s,'grade',p,cam,height)){job=p;break outer}
 }
 assert(job)
 assert.equal(s.o.civil.jobs.at(-1).type,'level')
 assert.match(inspect(s,job,cam,height).error,/grade|crew, vehicle/)
 assert.equal(validate(snapshot(s,cam,0)).sim.o.civil.jobs.length,1)
}
