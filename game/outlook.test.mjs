import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {STEP} from './sim.js'
import {supplyState,checkSupply} from './supply.js'
import {windowAt} from './occupation.js'
import {bots} from './robots.js'
import {industryStep} from './industry.js'
import {network,worksStep} from './works.js'
import {outlook,sampleOutlook,fallback} from './outlook.js'

const fresh=()=>{
 const s=openColony()
 supplyState(s.o)
 sampleOutlook(s,0)
 return s
}
const query=(s,id,eta)=>{
 checkSupply(s.o)
 const before=JSON.stringify(s)
 const r=outlook(s,id,eta)
 assert.equal(JSON.stringify(s),before,'no mutation while previewing')
 assert(Number.isFinite(r.seconds)||r.seconds===Infinity)
 for(const k of ['onHand','rate','need','shortfall','projected','pods','reserve'])assert(Number.isFinite(r[k])&&r[k]>=0)
 assert.equal(r.shortfall,Math.max(0,r.need-r.onHand))
 assert.equal(r.pods,Math.ceil(r.shortfall/(id==='spares'?4:2)))
 assert(r.why&&r.fallback)
 return r
}
{
 const s=openColony()
 sampleOutlook(s,1)
 assert.equal(s.o.supply,undefined)
 assert.equal(query(s,'feed',360).seconds,Infinity)
 assert.equal(query(s,'spares',360).risk,'safe')
 assert.equal(query(s,'stores',360).risk,'safe')
}
{
 const s=fresh()
 for(let i=0;i<900;i++)sampleOutlook(s,STEP)
 assert.equal(s.o.supply.usage.bins.length,0)
 s.o.parts-=5;sampleOutlook(s,STEP)
 // One building site is not a recurring expense.
 const one=query(s,'spares',360)
 assert.equal(one.rate,5/180);assert.equal(one.need,2)
 s.o.parts+=3;sampleOutlook(s,20)
 s.o.parts-=2;sampleOutlook(s,STEP)
 const two=query(s,'spares',360)
 assert.equal(two.rate,7/180);assert.equal(two.need,16)
 assert.equal(two.risk,'late')
 const copy=JSON.parse(JSON.stringify(s))
 assert.deepEqual(query(copy,'spares',360),two)
 sampleOutlook(copy,181)
 assert.equal(query(copy,'spares',180).rate,0)
 assert.equal(copy.o.supply.usage.bins.length,0)
 for(let i=0;i<900;i++){
  s.o.parts-=1;sampleOutlook(s,1);s.o.parts++;sampleOutlook(s,1)
  assert(s.o.supply.usage.bins.length<=12)
 }
 assert(JSON.stringify(s.o.supply.usage).length<600)
 assert.equal(s.o.parts,copy.o.parts)
}
{
 const s=fresh(),o=s.o
 o.machine=true;o.components=2;o.metal=0
 const wait=query(s,'feed',180)
 assert.equal(wait.risk,'late');assert.equal(wait.seconds,0)
 assert.match(wait.why,/Frame press/)
 o.metal=2;o.casting=.5
 const warning=query(s,'feed',74)
 assert.equal(warning.seconds,75)
 assert.equal(warning.need,3);assert.equal(warning.risk,'tight')
 assert.equal(query(s,'feed',76).risk,'late')
 o.machine=false
 const l=network(o)
 Object.assign(l,{store:true,cell:true,run:true,repeat:false,product:'drive',batch:{id:'split',u:.25}})
 assert.equal(query(s,'feed',300).need,1,'split already claimed an ingot')
 Object.assign(l,{repeat:true,drives:2})
 assert.equal(query(s,'feed',33).need,1)
 assert.equal(query(s,'feed',35).need,2)
 // A tie for the final ingot follows the workshop allocation policy.
 o.machine=true;o.casting=0;o.metal=1
 l.batch=null;l.priority='frames'
 assert.match(query(s,'feed',0).why,/Assembly cell/)
 l.priority='shop'
 assert.match(query(s,'feed',0).why,/Frame press/)
 l.blanks=3
 assert.match(fallback(s,'spares'),/16 s/)
 o.ingots=2;assert.match(fallback(s,'feed'),/ORBIT/)
 l.belt=true;l.load={u:.5};assert.match(fallback(s,'feed'),/16 s/)
}
{
 // Compare actual withdrawals under rated power with the combined projection
 // for every recipe, single and repeat, with a concurrent frame press.
 for(const product of ['kits','drive','split'])for(const repeat of [false,true]){
  const s=fresh(),o=s.o,l=network(o)
  Object.assign(l,{store:true,cell:true,run:true,product,repeat})
  Object.assign(o,{parts:3,metal:16,machine:true})
  const forecasts=[]
  for(let n=0;n<230;n++)forecasts.push(query(s,'feed',n+.5).projected)
  for(let n=0;n<230*60;n++){
   industryStep(s,STEP,()=>1,true,()=>{})
   worksStep(o,STEP,()=>1,true,()=>{})
   if(n%60===29)assert.equal(o.metal,forecasts[Math.floor(n/60)],product+' repeat='+repeat+' at tick '+n)
  }
 }
}
{
 const s=fresh(),o=s.o
 const [b]=bots(o)
 o.parts=2;b.autoService=true;b.dust=1
 const wait=query(s,'spares',65)
 assert.equal(wait.seconds,0);assert.equal(wait.risk,'late');assert.equal(wait.need,3)
 b.dust=.9;b.rolling=true
 assert.equal(query(s,'spares',30).need,2)
 assert.equal(query(s,'spares',60).need,3)
 b.service=12
 assert.equal(query(s,'spares',120).need,2)
 o.emergency=0
 for(const t of [0,180,191,250,300,360,910,1100]){
  o.t=t;o.shadow=windowAt(t).phase
  const next=query(s,'stores',360)
  assert.equal(next.seconds,o.shadow?0:windowAt(t).left)
  assert.equal(next.risk,'late')
  if(!o.shadow)assert.equal(query(s,'stores',next.seconds-1).risk,'tight')
 }
 o.crew=4;o.emergency=1
 assert.equal(query(s,'stores',180).risk,'tight')
 o.emergency=2
 assert.equal(query(s,'stores',180).risk,'safe')
}
console.log('Resupply outlook · old shifts, 180 s usage, bounded saves, 6 actual production schedules, service and shadow windows passed')
