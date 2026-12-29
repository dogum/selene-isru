import assert from 'node:assert/strict'
import {lineAction,worksStep,worksHold,network,reason,monitorWorks} from './works.js'
import {openColony} from './sandbox.js'
import {capacityKg,room} from './fleet.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {validate,snapshot} from './saves.js'
import {tabs,exchangePanel} from './exchange.js'
const r={x:3,z:22,speed:0}
const resume=s=>validate(snapshot(s,{rover:r,getPosition:()=>[3,22]},-1)).sim
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const run=(s,t)=>{for(let i=0;i<Math.round(t/STEP);i++)operate(s)}
function build(o,...ids){
 for(const id of ids)assert(lineAction(o,'add',id))
}
{
 let s=openColony(),o=s.o
 const parts=o.parts
 assert(!lineAction(o,'add','cell'))
 assert(worksHold(o,'store',[{x:-12,z:47}]))
 assert(!lineAction(o,'add','store',[{x:-14,z:47}]))
 build(o,'store','tank','belt','cell')
 assert(!lineAction(o,'add','cell'));assert.equal(o.parts,parts-9)
 assert.equal(capacityKg(o),32.4)
 assert.equal(o.components,0)
 o.freight=.1;near(room(o),32.4-o.raw-2.7)
 o.freight=0
 assert(lineAction(o,'water','fill'));assert(lineAction(o,'stock','9'))
 const step=(dt,scale=1)=>worksStep(o,dt,()=>scale,true,()=>{})
 for(let i=0;i<121;i++)step(1)
 near(o.raw,9);near(o.line.water,1.2)
 near(o.line.energy,1.2)
 assert(lineAction(o,'water','auto'));o.water=2
 step(1,.5);near(o.line.pumped,.02)
 s=resume(s);o=s.o
 for(let i=0;i<70;i++)step(1)
 near(o.line.water,0);near(o.water,3.2)
 near(o.line.energy,1.4)
 assert(lineAction(o,'run'))
 o.ingots=2;o.bots=[{mode:'pick',ticket:'metal'}]
 step(8);near(o.line.load.u,.25)
 assert(lineAction(o,'roll'));step(30);near(o.line.load.u,.25)
 assert(lineAction(o,'roll'));o.noLink=true;step(20);near(o.line.load.u,.25)
 o.noLink=false;step(23);step(1)
 assert.equal(o.line.batch.id,'split')
 s=resume(s);o=s.o
 for(let i=0;i<20;i++)step(1,.5)
 step(1)
 assert.equal(o.line.blanks,2);assert.equal(o.ingots,1)
 step(20);assert.equal(o.line.batch.id,'drive')
 assert(lineAction(o,'product','kits'))
 step(5);near(o.line.processEnergy,1+8*25/60);assert.equal(o.line.drives,1)
 assert(!o.line.run&&lineAction(o,'boost'));assert(!lineAction(o,'boost'))
 assert.equal(o.line.drives,0);o.bots=[];step(16);assert.equal(o.line.moved,2)
 assert(lineAction(o,'run')&&lineAction(o,'repeat'))
 for(let i=0;i<48;i++)step(1)
 assert.equal(o.line.kits,4);assert.equal(o.line.blanks,0)
 assert.equal(reason(o),'Waiting for an ingot')
 assert.equal(o.line.cut,2)
 near(o.line.energy,1.4+1.2*48/60+o.line.processEnergy)
 for(const id of Object.keys(tabs))assert.doesNotMatch(exchangePanel(s,id,[r]),/NaN|undefined/)
}
for(const priority of ['shared','shop','frames']){
 const s=openColony(),o=s.o
 build(o,'store','cell')
 o.machine=true;o.metal=1
 assert(lineAction(o,'priority',priority));assert(lineAction(o,'run'))
 run(s,41)
 assert.equal(o.line.drives,Number(priority==='shop'))
 assert.equal(o.built,Number(priority!=='shop'))
 o.metal++;run(s,45)
 if(priority==='shared')assert(o.line.drives===1&&o.built===1)
 assert.equal(o.built+o.line.cut,2)
}
console.log('South works · costs, reservations, ice limits, flow, energy, custody, priority, mid-batch restore, UI and servo retrofit passed')

{
 const o=openColony().o,l=network(o)
 build(o,'store','belt','cell')
 o.metal=1
 assert(lineAction(o,'run'))
 const step=dt=>worksStep(o,dt,()=>1,true,()=>{})
 step(6)
 assert.match(monitorWorks(o,false),/Cut blanks 50%/)
 step(6);step(25)
 assert.match(monitorWorks(o,false),/Ingots cut 1 · Servos ready 1/)
 assert.doesNotMatch(monitorWorks(o,false),/Belt|transferred/)
 assert.match(monitorWorks(o,true),/Belt deliveries 0/)
 o.ingots=1
 step(16)
 assert.match(monitorWorks(o,true),/In transit 50%/)
 step(16)
 assert.match(monitorWorks(o,true),/Belt deliveries 1 · Workshop ingots 1/)
}

// Routed South Works only offers orders on actual machines and lines.
// Follow a real billet through a bend, stop it and run a powered cell.
import {initFlow,connect,editLink,stepFlow} from './flow.js'
import {placeBuilding,primary} from './layout.js'
import {factoryAction} from './factory.js'
import {cutBelt,shopFirst} from './works.js'
import {beltPose} from './works-rig.js'
import {stations} from './stations.js'
{
 const s=openColony(),o=s.o,cam={mode:'overview',rover:r,getPosition:()=>[3,22]}
 initFlow(o)
 const shop=primary(o,'bench'),panel=tab=>exchangePanel(s,tab,[r])
 assert(panel('supply').includes('route.belt.cut.'+shop.id))
 for(const [kind,x] of [['warehouse',54],['tank',66],['assembly',78]]){
  assert.equal(placeBuilding(s,{kind,x,z:42,yaw:0},cam,()=>0),'',kind)
 }
 const a=primary(o,'assembly'),l=network(o)
 const pay=[o.parts,o.components,l.drives]
 for(const [cmd,arg] of [['add','belt'],['priority','shop'],['stock','9'],['roll'],['boost']])
  assert(!lineAction(o,cmd,arg))
 assert.deepEqual([o.parts,o.components,l.drives],pay)
 assert.equal(connect(o,'cut',shop.id,'belt','metal',1,[[-30,2]]),'')
 const e=cutBelt(o)
 o.ingots=1
 stepFlow(o,.1)
 assert.equal(o.ingots,0)
 assert.equal(e.packets.length,1)
 const xyz=()=>beltPose(o,()=>0,e.id)
 const before=xyz()
 assert.match(monitorWorks(o,e.id),/1 aboard/)
 assert.equal(editLink(o,e.id,'toggle'),'')
 for(let j=0;j<60;j++)stepFlow(o,.1)
 assert.deepEqual(xyz(),before)
 assert.equal(monitorWorks(o,true),'Paused · 1 aboard · 0 delivered')
 const html=panel('supply')+panel('shop')
 assert(html.includes('edit.'+e.id+'.toggle')&&html.includes('look.belt.'+e.id))
 assert(html.includes('route.belt.'+a.id))
 assert.doesNotMatch(html,/line\.(add\.belt|roll|boost|priority|stock)|undefined|NaN/)
 assert.match(editLink(o,e.id,'upgrade'),/Servo/)
 l.drives++;assert.equal(editLink(o,e.id,'upgrade'),'');assert.equal(l.drives,0)
 assert.equal(editLink(o,e.id,'toggle'),'')
 for(let j=0;j<20;j++)stepFlow(o,.1)
 assert(xyz().x>before.x)
 for(let j=0;j<110;j++)stepFlow(o,.1)
 assert.equal(e.delivered,1)
 assert.equal(o.metal,1)
 l.belt=true // a pre-conversion flag must not create a second physical belt
 const cards=stations(s,cam)
 assert(cards.some(p=>p.id==='line'+e.id))
 assert(!cards.some(p=>p.id==='alloyBelt'))
 assert.equal(connect(o,a.id,'hub','power'),'')
 assert.equal(connect(o,shop.id,a.id,'belt','metal'),'')
 assert.equal(connect(o,a.id,shop.id,'belt','drives'),'')
 assert(!lineAction(o,'run'))
 factoryAction(s,'recipe.'+a.id+'.split')
 l.priority='shop'
 assert(!shopFirst(o))
 run(s,85)
 assert.equal(a.storage.blanks,2)
 factoryAction(s,'recipe.'+a.id+'.drive');run(s,67)
 assert.equal(l.assembled,1)
 assert.equal(l.drives,1)
 assert.equal(o.metal,0)
 console.log('Routed South Works · live links, travel, Follow, UI and workshop deliveries passed')
}
