import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {initLayout,placeBuilding} from './layout.js'
import {connect,initFlow,stepFlow,powered,stock} from './flow.js'
import {availableStock} from './factory-cost.js'
import {operate} from './occupation.js'
import {snapshot,validate} from './saves.js'
import {depotState,loadContract,exchange,north,resupply} from './depot.js'
import {request,supplyState,supplyStep,schedule,planWindow,withdraw,standDown,assign,
 checkSupply,sharePod,deliverPod,support,stockReady,restock,planning,goods} from './supply.js'
import {budget,nextDelivery,statusLine,cargoPhase,countDown,timeLeft} from './supply-routes.js'
import {resetBoard,supplyCommand,supplyMarkup} from './supply-desk.js'

const home={x:3,z:22,speed:0},bay={...north,speed:0}
const camera={mode:'orbit',rover:home,getPosition:()=>[0,0]}
const fresh=()=>{
 const s=openColony()
 supplyState(s.o)
 depotState(s.o)
 return s
}
// Tick the launch clock only. Vehicles and manufacturing have separate
// integration tests. Check boundaries on the exact 60 Hz game timeline.
function until(s,t){
 const o=s.o,stop=Math.round(t*60)
 assert(stop>=Math.round(o.t*60))
 for(let n=Math.round(o.t*60)+1;n<=stop;n++){
  s.t=o.t=n/60
  supplyStep(o)
 }
 checkSupply(o)
}
function reload(s){
 const copy=validate(snapshot(s,camera,-1)).sim
 checkSupply(copy.o)
 assert.deepEqual(copy.o.supply,s.o.supply)
 return copy
}
function markup(s,ui=resetBoard()){
 const before=JSON.stringify(s)
 const html=supplyMarkup(s,home,ui)
 assert.equal(JSON.stringify(s),before,'reading order board must not change custody')
 assert.doesNotMatch(html,/undefined|NaN|Infinity/)
 return html
}
const ids=items=>items.map(a=>a.uid)
function localIce(o){
 o.crates++
 assert(loadContract(o,home,'stores'))
 assert(exchange(o,bay))
 assert(exchange(o,home))
}
// Simulate the final receipt callback at Hab. The carrier surrenders the
// pod and a repeated callback must be a no-op, even after a reload.
function settle(o,uid){
 const p=o.supply,index=p.rack.findIndex(a=>a.uid===uid)
 assert(index>=0)
 const [pod]=p.rack.splice(index,1)
 const {key,n}=goods[pod.id],prior=o[key]
 assert(deliverPod(o,pod))
 assert(!deliverPod(o,pod))
 assert.equal(o[key],prior+n)
 checkSupply(o)
 return pod
}

{
 const s=fresh(),o=s.o,p=o.supply,ui=resetBoard()
 const command=(k,arg)=>supplyCommand(s,home,ui,k,arg)
 for(const page of ['plan','auto','transit','history'])markup(s,{...ui,page})
 assert(!p.active)
 assert(!request(o,'unknown')&&!request(o,'spares','bogus')&&!request(o,'feed','kite',0))
 assert(!p.active)
 const estimate=nextDelivery(s,'rover')
 assert.equal(estimate.cut,38)
 assert.equal(estimate.north,38+84+12)
 assert.equal(estimate.home,estimate.north+90)
 assert.equal(nextDelivery(s,'utility').home,estimate.north+130)
 assert.equal(nextDelivery(s,'kite').home,estimate.north+68)
 assert.equal(timeLeft(estimate.home),'3:44')
 assert.equal(countDown(-5),'0:05 late')
 o.machine=true
 assert.equal(nextDelivery(s,'rover').forecast.feed.risk,'late')
 assert.match(markup(s),/Frame press/)
 command('via','hold')
 command('due','shadow')
 for(const id of ['feed','spares','stores'])command('add',id)
 assert.deepEqual(ids(planWindow(o).items),[1,2])
 assert.equal(schedule(o).get(3),218)
 assert.equal(p.queue[2].due,191)
 command('first','3')
 assert.deepEqual(ids(planWindow(o).items),[3,1])
 command('cancel','1')
 assert.deepEqual(ids(p.queue),[3,2])
 assert(!withdraw(o,1))
 assert.equal(p.gate,38)
 assert(!standDown(o))
 until(s,37)
 assert.match(statusLine(o),/0:01/)
 assert.equal(p.flight,null)
 assert.equal(p.launched,0)
 until(s,38)
 assert.deepEqual(ids(p.flight.items),[3,2])
 assert.equal(p.flight.kg,48)
 assert.equal(p.flight.arrival,122)
 assert(!withdraw(o,3))
 assert(assign(o,3,'utility'))
 assert(!assign(o,3,'unknown'))
 assert.equal(cargoPhase(o,p.flight.items[0]),'Earth transit')
 command('page','transit')
 assert.match(markup(s,ui),/UT-01/)
 assert.match(markup(s,ui),/North release in 1:36/)
 const t=reload(s)
 until(t,100)
 assert.equal(cargoPhase(t.o,t.o.supply.flight.items[0]),'Descending')
 until(t,122)
 assert.equal(cargoPhase(t.o,t.o.supply.flight.items[0]),'Unloading')
 until(t,134-1/60)
 assert.equal(t.o.supply.rack.length,0)
 const u=reload(t)
 until(u,134)
 assert.equal(u.o.supply.rack.length,2)
 assert.equal(planning(u.o).length,2)
 assert.equal(u.o.emergency,2)
 assert.match(markup(u,ui),/At North/)
 const v=reload(u)
 until(v,151)
 assert(!v.o.supply.flight)
 assert.deepEqual(ids(v.o.supply.rack),[3,2])
 until(v,191)
 const first=settle(v.o,3)
 assert.equal(v.o.supply.late,0)
 const w=reload(v)
 assert(!deliverPod(w.o,first))
 until(w,197)
 settle(w.o,2)
 assert.equal(w.o.supply.delivered,2)
 assert.equal(w.o.supply.late,1)
 assert.equal(w.o.supply.history.length,2)
 assert.match(markup(w,{...ui,page:'history'}),/0:06 late/)
 assert.match(markup(w,{...ui,page:'history'}),/Launch wait 0:38 · Flight \+ unload 1:36/)
 assert(standDown(w.o))
}

{
 // Learn from recent pickup times without including any wait at North.
 const s=fresh(),o=s.o,p=o.supply
 const run=duration=>p.history.unshift({via:'rover',pickup:130,t:130+duration})
 run(162)
 assert.equal(budget(o,'rover'),162)
 assert.equal(nextDelivery(s,'rover').home,296)
 run(900);run(87)
 assert.equal(budget(o,'rover'),162)
 assert.equal(budget(o,'utility'),130)
 run(88)
 assert.equal(budget(o,'rover'),90)
}

{
 // Exactly 14 s before launch is eligible, one tick later misses. Exercise
 // the real colony loop and its save integration on both sides of cutoff.
 let s=fresh()
 const a=request(s.o,'feed','hold')
 for(let t=0;t<24*60;t++)operate(s)
 assert.equal(nextDelivery(s,'rover').gate,38)
 const b=request(s.o,'stores','hold')
 operate(s)
 assert.equal(nextDelivery(s,'kite').gate,218)
 const c=request(s.o,'spares','hold')
 s=reload(s)
 for(let t=24*60+1;t<38*60;t++)operate(s)
 assert.deepEqual(ids(s.o.supply.flight.items),[a.uid,b.uid])
 assert.deepEqual(ids(s.o.supply.queue),[c.uid])
 for(let t=38*60;t<134*60;t++)operate(s)
 assert.deepEqual(ids(s.o.supply.rack),[a.uid,b.uid])
 assert.equal(s.o.metal,0)
 reload(s)
}

{
 // Losing the relay stops new orders, not acknowledged packing at Earth.
 const s=fresh(),o=s.o,p=o.supply
 const ready=request(o,'feed')
 until(s,2)
 o.noLink=true
 const slip=request(o,'spares')
 assert(!schedule(o).has(slip.uid))
 assert.match(markup(s),/Relay offline/)
 until(s,38)
 assert.deepEqual(ids(p.flight.items),[ready.uid])
 assert.equal(p.slips,1)
 o.noLink=false
 until(s,205)
 const missed=request(o,'stores')
 assert.equal(schedule(o).get(missed.uid),398)
 assert.match(markup(s),/Packing misses cutoff/)
 until(s,218)
 assert.deepEqual(ids(p.flight.items),[slip.uid])
 assert.equal(p.slips,2)
 until(s,398)
 assert.deepEqual(ids(p.flight.items),[missed.uid])
 assert.equal(p.flown,3)
}

{
 // A previous exchange cannot pay for a new bay. Ice delivered before
 // cutoff can. A heavy pod may still exceed 104 kg.
 const s=fresh(),o=s.o,p=o.supply
 localIce(o)
 for(const id of ['feed','feed'])request(o,id,'hold')
 assert.equal(support(o),0)
 assert.equal(planWindow(o).kg,80)
 o.crates++
 assert(loadContract(o,home,'stores'))
 until(s,18)
 assert(exchange(o,bay)&&exchange(o,home))
 assert.equal(nextDelivery(s,'rover','feed').gate,218)
 assert.equal(nextDelivery(s,'rover','spares').gate,218)
 assert.equal(nextDelivery(s,'rover','stores').gate,38)
 request(o,'spares','rover')
 const earlier=nextDelivery(s,'rover','stores')
 assert.equal(earlier.gate,38)
 assert.equal(earlier.home+o.t,224)
 request(o,'stores','hold')
 assert.equal(support(o),1)
 until(s,38-1/60)
 const plan=planWindow(o)
 assert.equal(plan.limit,104)
 assert.equal(plan.kg,96)
 assert.equal(plan.delay[3],'Over mass limit')
 assert.deepEqual(ids(plan.items),[1,2,4])
 assert.equal(schedule(o).get(3),218)
 until(s,38)
 assert.equal(support(o),0)
 assert.equal(p.used,1)
 assert.equal(p.slips,1)
 assert.deepEqual(ids(p.flight.items),[1,2,4])
 until(s,150)
 for(const uid of [1,2,4])settle(o,uid)
 localIce(o)
 request(o,'spares')
 request(o,'feed')
 until(s,218)
 assert.equal(p.flight.kg,104)
 assert.equal(p.used,2)
 assert.equal(support(o),0)
 assert.equal(o.exported,3)
}

{
 // A standing rule counts all outstanding custody, including an unloaded
 // pod still drawn on the lander in an old copy of the flight record.
 const s=fresh(),o=s.o,p=o.supply,ui=resetBoard()
 localIce(o)
 supplyCommand(s,home,ui,'via','hold')
 supplyCommand(s,home,ui,'floorfeed','2')
 assert.equal(p.queue.length,2)
 assert(p.queue.every(a=>a.rule&&a.via==='hold'))
 for(const t of [1,38,122,134,151]){
  until(s,t)
  restock(o)
  assert.equal(stockReady(o,'feed'),4)
  assert.equal(planning(o).length,2)
 }
 settle(o,1)
 restock(o)
 assert.equal(p.queue.length,0)
 o.metal--
 until(s,153)
 assert.equal(p.queue.length,1)
 assert.equal(stockReady(o,'feed'),5)
 supplyCommand(s,home,ui,'floorfeed','0')
 assert.equal(p.queue.length,1)
 supplyCommand(s,home,ui,'cancel',String(p.queue[0].uid))
 until(s,220)
 assert.equal(p.queue.length,0)
 settle(o,2)
 assert(standDown(o))
}

{
 // Filled racks block future landings. Give one pod to the exchange.
 // A reserved bundle can still be returned, so it occupies a slot.
 const s=fresh(),o=s.o,p=o.supply,d=o.depot
 for(let i=0;i<6;i++)assert(request(o,'feed','hold'))
 assert.equal(request(o,'feed','hold'),false)
 until(s,494)
 assert.equal(p.rack.length,6)
 const seventh=request(o,'stores')
 assert.equal(schedule(o).size,0)
 assert.equal(planWindow(o).delay[seventh.uid],'Clear space at North')
 until(s,578)
 assert.equal(p.flight,null)
 assert.equal(p.flown,3)
 assert(!sharePod(o,1))
 o.crates++
 assert(loadContract(o,home,'feed'))
 assert(!sharePod(o,1))
 assert(exchange(o,bay)&&exchange(o,home))
 assert(sharePod(o,1))
 assert(!sharePod(o,1))
 assert.equal(p.shared,1)
 assert.equal(p.delivered,0)
 assert.equal(o.metal,2)
 assert.equal(d.stock.feed,3)
 assert.equal(d.received,1)
 assert.equal(schedule(o).get(seventh.uid),758)
 until(s,758)
 assert.equal(p.flight.items.length,1)
 assert.equal(p.used,0)
 assert.equal(support(o),1)
 const t=reload(s)
 const damaged=bad=>{
  const clone=structuredClone(t.o)
  bad(clone.supply)
  assert.throws(()=>checkSupply(clone),/Invalid resupply/)
  assert.throws(()=>validate(snapshot({...t,o:clone},camera,-1)),/Invalid resupply/)
 }
 damaged(q=>q.rack.push(q.rack[0]))
 damaged(q=>q.rack.pop())
 damaged(q=>q.open[0]=q.open[1])
 damaged(q=>q.flight.items[0].id='stone')
 damaged(q=>q.history[0].uid=q.open[0])
 damaged(q=>q.delivered++)
 damaged(q=>q.next=-1)
}

{
 const s=fresh(),o=s.o,d=o.depot
 d.stock.feed=0
 resupply(o,10)
 assert.equal(d.eta,290)
 const a=request(o,'feed')
 resupply(o,300)
 assert.equal(d.eta,290)
 assert(withdraw(o,a.uid)&&standDown(o))
 resupply(o,290)
 assert.equal(d.stock.feed,1)
}
console.log('Resupply · requests, relay delays, 104 kg capacity, slips, shelf space, standing orders, handover, reloading and single settlement passed')

// Tern-only parts occupy real mass and a finite Hab rack. A scheduled
// refill or an exchange reservation cannot duplicate a special order.
{
 const s=fresh(),o=s.o
 initLayout(o);initFlow(o);o.layout.freeBuild=true;o.electronics=0;o.seals=0
 const a=request(o,'electronics','hold'),b=request(o,'seals','hold')
 assert.equal(planWindow(o).kg,8)
 assert.match(markup(s),/Control modules/)
 assert.match(markup(s,{...resetBoard(),page:'auto'}),/Research Cryogenics/)
 until(s,134)
 assert(!sharePod(o,a.uid))
 assert.equal(o.electronics,0)
 assert.equal(o.seals,0)
 const saved=reload(s)
 const x=saved.o
 settle(x,a.uid);settle(x,b.uid)
 assert.equal(x.electronics,4);assert.equal(x.seals,8)
 assert.equal(x.factory.imported.electronics,4)
 assert.equal(x.factory.imported.seals,8)
 assert(request(x,'seals','hold'))
 assert(!request(x,'seals','hold'))
 assert.match(markup(saved),/rack full/)
 assert(!loadContract(x,home,'electronics'))
 assert.equal(x.depot.stock.electronics,undefined)
 assert.equal(placeBuilding(saved,{kind:'warehouse',x:35,z:-12},camera,()=>0),'')
 const store=x.layout.items.at(-1)
 if(!powered(x,store.id))assert.equal(connect(x,store.id,'hub','power'),'')
 assert.equal(connect(x,'hub',store.id,'belt','electronics'),'')
 for(let j=0;j<1000;j++)stepFlow(x,.1)
 assert.equal(stock(x,store.id,'electronics'),4)
 assert.equal(availableStock(x,'electronics'),4)
 assert.equal(x.electronics,0)
 console.log('Tern controls and seals · mass, reserve, handover, replay, exchange isolation and belt to construction stock passed.')
}
