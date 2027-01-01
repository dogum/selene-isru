import assert from 'node:assert/strict'
import * as T from 'three'
import {stormStep,stormDose,landingDust,transmission,throwDust,ternDust,stormForecast,stormOrder,stormPanel,checkStorms,clearApproach} from './storms.js'
import {crewStep} from './crew-day.js'
import {freshVisit} from './ridge-snapshot.js'
import {marketBook,marketStep,balance} from './market.js'
import {marketPage} from './market-ui.js'
import {supplyStep} from './supply.js'
import {snapshot,validate} from './saves.js'
import {availableStock} from './factory-cost.js'
import {transfer} from './flow.js'
import {moonPower} from './island-power.js'
import {layoutRig} from './layout-rig.js'
import {supplyRig} from './supply-rig.js'
import {elevation} from './relief.js'

const close=(x,y,eps=1e-6)=>assert(Math.abs(x-y)<eps,x+' vs '+y)
const gradient=()=>({addColorStop(){}})
const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:8})},{get:(obj,k)=>obj[k]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>context})}
const h=(x,z)=>elevation('connecting-ridge',x,z)
const cam={mode:'overview',getPosition:()=>[0,5],rover:{x:9,z:12}}
const reload=sim=>validate(snapshot(sim,cam,-1)).sim.o
function setup(scale=1){
 const sim=freshVisit().sim,o=sim.o,start=o.t
 const get=k=>o.layout.items.find(b=>b.kind===k)
 const panel=get('farm'),port=get('port'),home=get('home'),store=get('warehouse')
 const step=(seconds,dt=.1,enabled=true)=>{
  o.t=start+seconds
  stormStep(o,dt,{enabled,start,scale})
 }
 step(0,0)
 return {sim,o,start,panel,port,home,store,step}
}
close(stormDose(0),500)
close(stormDose(15),54)
close(stormDose(7.5/1.4),145)
close(landingDust(155),1)
close(transmission(10*landingDust(1000)+5*.0214),.534,.003)
assert(landingDust(1000)<landingDust(155)/6)
{
 const {o,start,step,sim,panel,home,port,store}=setup()
 assert.equal(stormForecast(o).start,start+2100)
 assert.equal(clearApproach(o,start+2099),start+2099)
 assert.equal(clearApproach(o,start+2100),start+2242)
 assert.equal(clearApproach(o,start+2242),start+2242)
 const s=o.storm
 assert.match(stormOrder(o,'storm.roof.'+home.id),/Need/)
 assert(!home.soilRoof)
 assert.doesNotMatch(stormPanel(o),/undefined|NaN|Infinity/)
 transfer(o,o.layout.items.find(b=>b.kind==='drill').id,'soil',720)
 const kits=availableStock(o,'kits')
 assert.match(stormOrder(o,'storm.roof.'+home.id),/15 cm/)
 assert.equal(availableStock(o,'kits'),kits-1)
 assert.match(stormOrder(o,'storm.roof.'+home.id),/Already/)
 assert.match(stormOrder(o,'storm.berm.'+port.id),/90%/)
 assert.equal(availableStock(o,'soil'),0)
 ternDust(o,port.id)
 assert(panel.transmission<1&&panel.transmission>.995)
 transfer(o,store.id,'plates',2)
 assert.match(stormOrder(o,'storm.pad.'+port.id),/Sealed/)
 const before=panel.transmission
 ternDust(o,port.id)
 assert.equal(panel.transmission,before)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 camera.position.set(home.x,2,home.z+5)
 const layout=layoutRig({scene,camera,height:h})
 layout.update({moon:o.moon,layout:{items:[port,home]},buildings:[],flow:{links:[]},civil:o.civil,t:o.t})
 for(const name of ['Sealed flight deck','Blast berm','Storm refuge']){
  const part=scene.getObjectByName(name)
  assert(part?.isInstancedMesh&&part.count===1,name)
  assert(part.geometry.attributes.position.array.every(Number.isFinite))
 }
 let rush=false
 for(let i=17990;i<=22200;i++){
  step(i/10)
  crewStep(o,.1)
  if(i===18000)assert(s.warning&&!s.active&&s.serial===1)
  if(i===21000)assert(s.active&&s.serial===2)
  if(i===21450){
   assert.equal(o.watch.people.filter(p=>p.status==='Taking shelter').length,4)
   const saved=reload(sim)
   assert.deepEqual(saved.storm,s)
  }
  if(o.watch.people.some(p=>p.status==='Rushing to cover'))rush=true
 }
 assert(rush)
 assert(!s.active&&!s.recall)
 assert.equal(s.recalls,0)
 close(s.dose,54)
 assert.equal(stormForecast(o).start,start+3780)
}
{
 const {o,step}=setup()
 const old=o.life.food
 for(let i=1800;i<=2220;i++)step(i,1)
 assert.equal(o.storm.recalls,1)
 assert.equal(o.life.food,old-2)
 assert(o.storm.dose>125&&o.storm.dose<180)
 const packs=o.emergency
 assert.match(stormOrder(o,'storm.muster'),/committed/)
 assert.match(stormOrder(o,'storm.muster'),/Already/)
 assert.equal(o.emergency,packs-1)
 for(let i=3480;i<3900;i++)step(i,1)
 assert.equal(o.storm.recalls,1)
 close(o.storm.dose,54)
}
{
 const {o,panel,step,sim}=setup()
 for(let i=0;i<4;i++)throwDust(o,panel.x+155,panel.z,.08)
 close(panel.transmission,transmission(.32))
 moonPower(sim,.1,()=>1)
 close(panel.sun,panel.transmission)
 step(1)
 assert.match(o.storm.alert,/Dust/)
 const copy=reload(sim)
 copy.layout.items.find(b=>b.id===panel.id).deposition=-1
 assert.throws(()=>checkStorms(copy),/solar/)
 step(2,1,false)
 assert.equal(panel.transmission,1)
 assert(!stormForecast(o).active)
 assert.equal(stormPanel(o),'')
 step(3)
 close(panel.transmission,transmission(.32))
 assert.match(stormOrder(o,'storm.clean'),/40 s/)
 step(42,39)
 assert(panel.transmission<1)
 step(43,1)
 assert.equal(panel.transmission,1)
}
{
 const {o,panel,start,sim,step}=setup()
 step(2050)
 const reserve=o.layout.items.find(b=>b.kind==='warehouse')
 reserve.released={...reserve.released,slag:40}
 assert.equal(marketBook(o,['sell:slag']),'')
 const f=o.market.flight
 assert.equal(f.arrival,start+2242)
 assert(f.deferred)
 assert.match(marketPage(o,'sell'),/Storm hold/)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),draw=supplyRig({scene,camera,height:h})
 for(let i=2050;i<=2242;i++){
  step(i,1)
  marketStep(o)
  if(i===2110){
   assert(!f.down&&!f.approach)
   assert.equal(balance(o),0)
   assert.deepEqual(reload(sim).market,o.market)
  }
  if(i===2241){
   draw(o,i)
   assert(scene.getObjectByName('Tern • ballistic ejecta')?.visible)
  }
 }
 assert(f.down&&panel.transmission<1)
 const dust=panel.deposition
 marketStep(o)
 assert.equal(panel.deposition,dust)
 step(2268)
 marketStep(o)
 assert.equal(balance(o),4)
}
{
 // Meridian's standing orders must obey the same no-landing interval.
 const {o,step,start}=setup()
 o.supply.gate=start+2050
 for(let i=2049;i<=2230;i++){
  step(i,1)
  supplyStep(o)
  if(i>=2100&&i<2220)assert(!o.supply.flight?.down)
 }
 assert(o.supply.flight?.deferred)
}
console.log('Weather • storm lead, shelter dose, paid defenses, regolith, crew recall, grid dust, visuals, Tern holding and save custody passed')
