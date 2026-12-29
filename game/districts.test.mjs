import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {createDistrict,fieldItem,stock,change,districtAction,districtStep,checkDistrict} from './districts.js'

const o=openColony().o
const advance=(d,seconds,shade=0)=>{
 for(let step=0;step<seconds*60;step++)districtStep(o,d,1/60,undefined,shade)
 checkDistrict(d)
}
function restore(d){
 const next=JSON.parse(JSON.stringify(d))
 checkDistrict(next)
 assert.deepEqual(next,d)
 return next
}
{
 let d=createDistrict(o,2)
 checkDistrict(d)
 assert.equal(d.status,'unknown')
 assert.match(districtAction(o,d,'start'),/Survey/)
 assert.equal(districtAction(o,d,'survey'),'')
 advance(d,25)
 const c=d.items.find(a=>a.kind==='survey')
 assert.ok(Math.abs(Math.hypot(c.x-8,c.z-25)-75)<.01)
 o.noLink=true
 advance(d,8)
 assert.equal(d.issue,'relay')
 assert.equal(d.status,'surveying')
 const pos={x:c.x,z:c.z}
 advance(d,8)
 assert.equal(pos.x,c.x)
 assert.equal(pos.z,c.z)
 d=restore(d)
 o.noLink=false
 advance(d,50)
 assert.equal(d.status,'surveyed')
 assert.equal(o.sites[2].scanned,false) // controller awards the existing campaign survey
 assert.equal(districtAction(o,d,'start'),'')
 advance(d,30)
 assert.equal(d.issue,'kits')
 assert.equal(d.progress,0)
 assert(change(d,'kits',3))
 advance(d,30)
 assert.equal(stock(d,'kits'),3)
 assert(change(d,'kits',1))
 advance(d,20)
 assert(d.progress>0&&d.progress<1)
 d=restore(d)
 advance(d,24)
 assert.equal(stock(d,'kits'),0)
 assert.equal(d.status,'running')
}
{
 const d=createDistrict(o,1)
 // The receiver ports can have any number of bins and any position.
 d.items.push(fieldItem('kit-2','rack',-200,393))
 assert(change(d,'kits',21))
 assert.equal(stock(d,'kits'),21)
 assert(!change(d,'kits',4))
 assert(!change(d,'kits',-22))
 assert(!change(d,'kits',1.1))
 assert(!change(d,'kits',NaN))
 assert(!change(d,'fuel',1))
 assert.equal(stock(d,'kits'),21)
 assert(change(d,'kits',-19))
 assert.equal(stock(d,'kits'),2)
 assert.equal(stock(createDistrict(o,0),'kits'),0)
 restore(d)
}
function run(i){
 const d=createDistrict(o,i)
 assert.equal(districtAction(o,d,'start'),'')
 assert(change(d,'kits',4))
 advance(d,99)
 assert.equal(d.status,'running')
 return d
}
{
 let d=run(0)
 const e=run(1)
 const initial=stock(d,'water')
 advance(d,140)
 assert(stock(d,'water')>initial+80)
 const n=stock(d,'water')
 assert.equal(districtAction(o,d,'pause'),'')
 advance(d,25)
 assert.equal(stock(d,'water'),n)
 assert.equal(districtAction(o,d,'resume'),'')
 d=restore(d)
 advance(d,60,1)
 assert.equal(d.issue,'power')
 assert(stock(d,'water')>n)
 assert(d.charge<1e-6)
 const stop=stock(d,'water')
 advance(d,30,1)
 assert.equal(stock(d,'water'),stop)
 advance(d,20)
 assert(stock(d,'water')>stop)
 assert(d.charge>0)
 advance(d,230)
 assert.equal(d.issue,'full')
 assert.equal(stock(d,'water'),240)
 assert.equal(d.kw,0)
 assert(change(d,'water',-80))
 advance(d,20)
 assert(stock(d,'water')>160)
 assert(stock(e,'water')<30)
 assert.notEqual(d.deposit,e.deposit)
 // Validation checks both the physical and bookkeeping state.
 for(const corrupt of [
  a=>a.deposit++,
  a=>a.items[1].storage.kits=13,
  a=>a.items.push(a.items[2]),
  a=>a.items[4].inputs.power=0,
  a=>a.generated+=100,
  a=>a.items[3].x=NaN,
  a=>a.progress=1.01
 ]){
  const b=restore(d)
  corrupt(b);assert.throws(()=>checkDistrict(b),/Invalid district/)
 }
}
console.log('Districts • remote survey and relay loss, physical commissioning, multi-rack transfers, 80 L withdrawals, power conservation in shadow and restored production passed.')

{
 let d=run(1)
 assert.match(districtAction(o,d,'repair'),/No service/)
 advance(d,600)
 assert.equal(d.issue,'full')
 const health=d.health
 advance(d,90)
 assert.equal(d.health,health)
 assert(change(d,'water',-80))
 advance(d,60)
 assert.equal(d.issue,'kits')
 assert.match(districtAction(o,d,'repair'),/Send a service kit/)
 advance(d,90)
 assert.equal(d.health,0)
 assert(Math.abs(d.produced-300)<1e-6)
 assert.equal(d.items.find(x=>x.kind==='plant').state,'fault')
 const output=d.produced
 assert(change(d,'kits',1))
 advance(d,99)
 assert.equal(d.issue,'service')
 assert.equal(d.produced,output)
 // Even a fully charged remote district cannot receive a new instruction
 // without a live relay. A ticket already accepted runs to completion.
 o.noLink=true
 assert.match(districtAction(o,d,'repair'),/relay/)
 o.noLink=false
 assert.equal(districtAction(o,d,'repair'),'')
 assert.match(districtAction(o,d,'repair'),/already/)
 advance(d,12)
 assert.equal(stock(d,'kits'),0)
 assert(d.work>0)
 d=restore(d)
 o.noLink=true
 advance(d,24)
 assert.equal(d.repairs,1)
 assert(d.health>95)
 assert(d.produced>output)
 o.noLink=false
}
{
 // Run until a finite claim is exhausted through day/night and handovers.
 let d=createDistrict(o,0),delivered=0,partial=false
 assert.equal(districtAction(o,d,'service'),'')
 assert.equal(districtAction(o,d,'start'),'')
 assert(change(d,'kits',8))
 const log=[]
 const record=(o,title,body)=>log.push(body)
 for(let t=0;t<3800&&d.status!=='depleted';t++){
  const shade=t%360>191&&t%360<300?1:0
  for(let i=0;i<10;i++)districtStep(o,d,.1,record,shade)
  if(d.work>0&&!partial){
   partial=true
   // Taking the technician off duty with a paid kit must not cancel it.
   assert.equal(districtAction(o,d,'service'),'')
   d=restore(d)
   assert.equal(districtAction(o,d,'service'),'')
  }
  if(stock(d,'water')>=80){
   assert(change(d,'water',-80));delivered+=80
  }
  assert.equal(stock(d,'kits')+d.repairs+Number(d.work>0)+d.built,8)
  if(t%23===0)d=restore(d)
 }
 assert(partial)
 assert.equal(d.status,'depleted')
 assert.equal(d.repairs,4)
 assert.equal(log.filter(s=>s.startsWith('Filter replaced')).length,4)
 assert(Math.abs(d.initial*.8-d.produced)<1e-6)
 assert(Math.abs(d.produced-delivered-stock(d,'water'))<1e-6)
 const before=d.produced
 advance(d,80)
 assert.equal(d.produced,before)
 assert.equal(d.deposit,0)
}
console.log('Local service • spent filter, manual intervention, partial kit restore, four automatic repairs, repeated shadows and exhaustive 1344 L mass balance passed.')

{
 // Two independently positioned sets of machines use the same rules.
 // There is no second-grid flag. The second cabinet cannot accept any
 // charge until it has actually been commissioned.
 const d=createDistrict(o,0)
 const extra=d.items.slice(2).map(a=>fieldItem(a.id+'-aux',a.kind,a.x+16,a.z+6))
 d.items.push(...extra)
 assert.equal(districtAction(o,d,'start'),'')
 assert(change(d,'kits',8))
 advance(d,75)
 assert(d.progress>0&&d.progress<1)
 assert.equal(extra[0].storage.charge,0)
 advance(d,85)
 assert.equal(d.built,8)
 assert.equal(d.gen,38)
 assert.equal(d.size,18)
 const initial=d.produced
 advance(d,160)
 assert(d.produced>initial+180)
 const firstTank=d.items.find(a=>a.kind==='tank').storage.water
 assert(firstTank>180&&firstTank<=240)
 advance(d,50)
 assert(extra.at(-1).storage.water>0)
 assert(change(d,'water',-240))
 restore(d)
}
{
 // A manual preemptive replacement started in the dark suspends on an
 // empty electrical bus. Its physical kit is retained through a restore.
 let d=run(1)
 advance(d,410);assert(change(d,'water',-80))
 advance(d,50,1)
 assert(d.health>0&&d.health<20)
 assert(change(d,'kits',1))
 assert.equal(districtAction(o,d,'repair'),'')
 advance(d,38,1)
 assert.equal(d.issue,'power')
 assert.equal(stock(d,'kits'),0)
 assert(d.work>0&&d.work<1)
 d=restore(d)
 advance(d,14)
 assert.equal(d.repairs,1)
 assert(d.health>95)
}
console.log('Additional identical lines, live commissioning and power loss after technician pickup passed.')
