// Test paid freight at the sunrise handoff. Real placement, stock transfer,
// apron, saved clock and route guards. Do not import flight stages or fuel.
import assert from 'node:assert/strict'
import * as T from 'three'
import {firstLanding} from './camp.js'
import {operate} from './occupation.js'
import {snapshot,validate} from './saves.js'
import {freshVisit} from './ridge-snapshot.js'
import {elevation} from './relief.js'
import {primary,placeBuilding,suggestSite,removeBuilding} from './layout.js'
import {updateGrowth} from './growth.js'
import {stock,transfer} from './flow.js'
import {communityOrder} from './community.js'
import {marketBook,marketOrder,marketStep,marketLimits,quote,listed,balance,consignable,checkMarket} from './market.js'
import {marketPage} from './market-ui.js'
import {request,setFloor,marketFlight,marketPad,receiving,supplyStep} from './supply.js'
import {supplyRig,shotSupply} from './supply-rig.js'
const site='connecting-ridge',h=(x,z)=>elevation(site,x,z)
function camp(){
 const {sim:s,rover}=firstLanding(site,true,626),o=s.o
 const cam={mode:'suit',rover,getPosition:()=>[o.camp.feet.x,o.camp.feet.z]}
 assert.match(marketBook(o,['ice']),/after first night/)
 assert.equal(o.market,undefined)
 o.life.morning=true;operate(s,h)
 function build(kind,x,z){
  const p=suggestSite(s,{kind,x,z},cam,h)
  assert(p,kind)
  assert.equal(placeBuilding(s,p,cam,h),'',kind)
  updateGrowth(o,true)
  return primary(o,kind)
 }
 const reload=()=>validate(snapshot(s,cam,-1)).sim.o
 return {s,o,build,reload}
}
const at=(o,t)=>{o.t=o.market.flight.arrival+t;marketStep(o)}
{
 const {s,o,reload}=camp()
 assert.equal(balance(o),55)
 for(const id of ['engine','stage','rocket','propellant','reactor','lab','mechanic','grader'])assert(!listed(o,id),id)
 assert.match(marketBook(o,['lab']),/branch/)
 assert.match(marketBook(o,['engine']),/manifest/)
 assert.match(marketBook(o,['home','food','ice']),/bays/)
 assert.match(marketBook(o,['home','solar']),/110 kg/)
 assert.match(marketBook(o,['sell:oxygen']),/Need 20/)
 assert.equal(balance(o),55)
 for(const tab of ['supplies','machines','parts','fleet','sell'])assert.doesNotMatch(marketPage(o,tab),/undefined/)
 assert.doesNotMatch(marketPage(o,'machines'),/market.add.reactor/)
 marketOrder(o,'market.add.ice')
 marketOrder(o,'market.add.food')
 marketOrder(o,'market.remove.0')
 marketOrder(o,'market.add.metal')
 assert.deepEqual(quote(o),{inbound:['food','metal'],outbound:[],kg:68,charge:16,sent:0,payout:0})
 const meals=o.life.food
 assert.match(marketOrder(o,'market.book'),/Booked/)
 assert.equal(balance(o),39)
 assert.equal(o.market.basket.length,0)
 assert.equal(marketFlight(o),o.market.flight)
 assert.equal(marketPad(o),o.camp.courier)
 assert.match(marketPage(o),/Watch Tern/)
 assert.match(marketBook(o,['food']),/apron/)
 const copy=reload()
 copy.market.flight.items[0].kg=1
 assert.throws(()=>checkMarket(copy),/manifest/)
 for(let i=0;i<59*60;i++)operate(s,h)
 assert(!o.growth.stock.metal)
 const before=reload()
 at(before,12)
 assert.equal(before.growth.stock.metal,3)
 for(let i=0;i<2*60;i++)operate(s,h)
 assert.equal(o.life.food,meals+12)
 assert(o.growth.mealsReceived)
 assert.equal(o.factory.imported.metal,3)
 assert.equal(o.growth.stock.metal,3)
 assert(listed(o,'lab'))
 const after=reload()
 at(after,15)
 assert.deepEqual(after.growth.stock,before.growth.stock)
 at(o,28)
 assert(!o.market.flight&&!o.camp.courier)
 assert.equal(o.market.delivered,2)
 assert.equal(balance(reload()),39)
}
{
 const {o,build,reload}=camp(),store=build('warehouse',-3,18)
 transfer(o,store.id,'metal',1)
 assert.match(marketBook(o,['sell:metal','sell:metal']),/Need 2/)
 assert.equal(stock(o,store.id,'metal'),1)
 assert.equal(marketBook(o,['reels','sell:metal']),'')
 assert.equal(stock(o,store.id,'metal'),0)
 assert.equal(balance(o),51)
 const reels=o.factory.reels
 // Watch both legs. Cargo must stay on the ship as it climbs and drawing
 // must never settle a bill or change the saved manifest.
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1.46,.07,1300)
 const draw=supplyRig({scene,height:h,camera})
 const get=n=>scene.getObjectByName('Tern • '+n)
 globalThis.document={createElement:()=>({getContext:()=>({fillText(){}})})}
 let last
 for(const t of [-5,0,6,11.999,12,12.001,19,24,25,26,34]){
  at(o,t)
  const saved=JSON.stringify(o.market)
  assert(shotSupply(camera,h,o))
  draw(o,t)
  assert.equal(JSON.stringify(o.market),saved)
  scene.updateMatrixWorld()
  assert(get('folding mat').visible)
  assert.equal(get('cargo 3').visible,t<12)
  assert(get('cargo 6').visible)
  const point=(t<12?get('cargo 3'):get('cargo 6')).getWorldPosition(new T.Vector3())
  if(t===12)assert(point.distanceTo(last)<.001)
  if(t===34)assert(point.y-last.y>20)
  last=point
  assert.equal(balance(o),t<26?51:54)
  assert.equal(o.factory.reels,reels+(t>=12?10:0))
 }
 const copy=reload()
 at(copy,40);at(o,40)
 assert.equal(o.market.sold.metal,1)
 assert.deepEqual(o.market,copy.market)
 assert.equal(balance(copy),54)
 store.released={slag:40};o.growth.surplus={wire:4}
 transfer(o,store.id,'slag',2)
 transfer(o,store.id,'wire',4)
 const {used}=o.factory,wire=used.wire||0,slag=used.slag
 assert.equal(consignable(o,'slag'),42)
 assert.equal(consignable(o,'wire'),8)
 assert.equal(marketBook(o,['sell:wire','sell:slag']),'')
 assert.equal(store.released.slag,0)
 assert.equal(o.growth.surplus.wire,0)
 assert.equal(used.wire,wire+6)
 assert.equal(used.slag,slag)
 assert.equal(stock(o,store.id,'wire'),2)
 assert.equal(stock(o,store.id,'slag'),2)
 at(o,40)
 assert.equal(balance(o),61)
}
{
 const {s,o,build,reload}=camp()
 build('home',15,16)
 assert.equal(marketBook(o,['port']),'')
 at(o,28)
 const p=build('port',-32,-24)
 assert.equal(o.growth.crates.port,0)
 assert.equal(receiving(o),p)
 assert(!request(o,'feed'))
 assert(!setFloor(o,'electronics',1))
 assert.match(communityOrder(o,'local.'+p.id+'.feed'),/paid/)
 assert.deepEqual(marketLimits(o),{bays:3,kg:240,seconds:80})
 assert.equal(marketBook(o,['home','solar','ice']),'')
 assert.equal(marketPad(o),p)
 assert.match(removeBuilding(s,p.id),/receiving/)
 const ice=o.life.ice
 at(o,28)
 assert.equal(o.life.ice,ice+16.2)
 assert.equal(o.growth.crates.home,1)
 assert.equal(balance(reload()),11)
 o.growth.credits=0
 assert.match(marketBook(o,['food']),/Short 4/)
 assert.match(marketOrder(o,'market.sample'),/4 cr/)
 assert.match(marketOrder(o,'market.sample'),/busy/)
 o.t+=59;marketStep(o)
 assert.equal(balance(o),0)
 o.t++;marketStep(o)
 assert.equal(balance(o),4)
 assert.equal(marketBook(o,['food']),'')
 at(o,28)
 assert.equal(balance(reload()),0)
}
{
 // A cabin losing power during the transfer mustn't lose the player's
 // fare, cancel other bays or duplicate an arrival across a reload.
 const {o,build,reload}=camp()
 const home=build('home',15,16)
 o.growth.earned.people=o.t
 home.rate=1
 assert.match(marketPage(o,'people'),/Grower/)
 assert.equal(marketBook(o,['grower','food']),'')
 home.rate=0
 at(o,12)
 assert.equal(o.crew,1)
 assert.equal(balance(o),51)
 const copy=reload()
 at(copy,28)
 assert.equal(balance(copy),51)
 assert.equal(copy.market.history[0].paid,4)
 assert.equal(copy.market.bought.food,12)
 assert(!copy.market.bought.grower)
}
{
 // Meridian continues its standing orders even when a player calls a ship.
 const o=freshVisit().sim.o,b=o.layout.items.find(b=>b.kind==='warehouse')
 assert(!o.growth)
 assert.match(marketPage(o,'sell'),/market.sell.oxygen/)
 b.released={...b.released,slag:40}
 assert.equal(marketBook(o,['sell:slag']),'')
 const start=o.t
 for(let i=1;i<=120;i++){
  o.t=start+i
  supplyStep(o);marketStep(o)
  if(o.supply.flight)assert(o.supply.flight.arrival>=start+142)
 }
 assert.equal(balance(o),4)
 assert.equal(marketBook(o,['food']),'')
 assert(o.market.flight.arrival>=o.supply.flight.arrival+50)
 assert.equal(o.market.flight.port,receiving(o).id)
}
console.log('Tern • paid manifests, bidirectional cargo, sunrise save, export custody, standing orders and recovery passed')
