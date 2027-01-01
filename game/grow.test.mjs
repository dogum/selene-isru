// Replay two operators from the same untouched landing save. Travel between
// consoles is elided. Every delivery, build, cycle and burn uses game commands.
import {winterOrder,wear} from './winter.js'
import {gridOrder} from './island-power.js'
import {stormOrder} from './storms.js'
import {writeFileSync} from 'node:fs'
import {placeBuilding,allBuildings,suggestSite,catalogue} from './layout.js'
import {marketBook,marketOrder,marketHold,marketState,marketLimits,quote} from './market.js'
import {buildingBill,availableStock,shortage} from './factory-cost.js'
import {carryOrder} from './carry.js'
import {factoryAction} from './factory.js'
import {masonryOrder} from './masonry.js'
import {shipOrder} from './spaceport.js'
import {sendKite} from './industry.js'
import {connect,editLink,stock,links,nodes} from './flow.js'
import {routeAudit} from './elevation.js'
import {studies,recipes,fluids} from './recipes.js'
import {settlementName,handoff,assemble} from './growth.js'
import {tree,earned} from './progression.js'
import {roadMap,yardPage} from './growth-ui.js'
import {marketPage} from './market-ui.js'
import assert from 'node:assert/strict'
import {pilot} from './pioneer-pilot.mjs'
import {needs} from './life.js'
import {operate} from './occupation.js'
import {elevation} from './relief.js'
import {STEP} from './sim.js'
import {dayLength,lightLength,RIDGE} from './site-clock.js'
import {snapshot,validate} from './saves.js'

function firstWatch(){
 const p=pilot(RIDGE),{o,s,c,unload,place,wire,local,until}=p
 unload('robot')
 unload('ice')
 for(const args of [['solar',14,25],['battery',3,23],['home',12,15],['plant',14,5],['water',21,3],['greenhouse',23,18],['warehouse',21,27]])place(...args)
 wire()
 until(lightLength-35)
 assert.match(local('home','sleep'),/sunlight/)
 until(dayLength+.1)
 assert.equal(o.crew,4)
 assert.deepEqual(o.factory.research,{})
 return snapshot(s,{mode:'suit',rover:p.cam.rover,getPosition:()=>[c.feet.x,c.feet.z]},-1)
}
const h=(x,z)=>elevation(RIDGE,x,z)
function run(raw,buy){
 const {sim:s,rover}=validate(raw),o=s.o,g=o.growth,f=o.factory,m=marketState(o),c=o.camp
 const at=Object.fromEntries(allBuildings(o).map(b=>[b.kind,b]))
 const cam={mode:'suit',rover,getPosition:()=>[c.feet.x,c.feet.z]}
 const elapsed=()=>Math.round(o.t-g.start),log=(...a)=>{if(process.env.TRACE)console.log(elapsed(),...a)}
 const show=()=>console.log(elapsed(),o.winter.history,o.winter.log.slice(0,5),g.credits+' cr',g.crates,g.stock,f.reels+' reels',Object.keys(g.earned),needs(o),allBuildings(o).map(b=>[b.kind,b.x,b.z,b.why,JSON.stringify(b.storage,(k,v)=>typeof v==='number'?+v.toFixed(3):v)].join(' ')))
 process.once('uncaughtExceptionMonitor',show)
 log('dawn',g.crates,f.reels,needs(o))
 const have=(b,k)=>stock(o,b.id,k)
 const put=(b,k)=>handoff(o,b.id,k)
 function wait(t){
  for(let i=0;i<Math.round(t/STEP);i++)operate(s,h)
 }
 function until(test,task,limit=600){
  const start=o.t
  while(!test()){
   assert(o.t-start<limit,task+' timed out')
   wait(1)
  }
 }
 function link(a,b,k='power'){
  const mode=k==='power'?k:fluids.includes(k)?'pipe':'belt'
  if(!buy&&!f.reels){
   const item={power:'wire',belt:'blanks',pipe:'plates'}[mode]
   if(availableStock(o,item)<1)stockUp(item,1)
  }
  const why=connect(o,a.id,b.id,mode,k)
  assert(!why||why==='Already linked',[a.kind,k,b.kind,why].join(' · '))
 }
 function build(kind,x,z,from=at.home,key=kind){
  const p=suggestSite(s,{kind,x,z},cam,h)
  assert(p,'Site for '+kind)
  until(()=>!shortage(o,buildingBill(s,kind)),'Materials for '+kind,450)
  const bill=buildingBill(s,kind)
  log('build',kind,p.x,p.z,bill)
  const why=placeBuilding(s,p,cam,h)
  assert(!why,kind+' · '+why)
  const b=at[key]=allBuildings(o).find(b=>b.x===p.x&&b.z===p.z)
  assert.equal(b.kind,kind)
  link(from,b)
  if(['drill','miner'].includes(kind))factoryAction(s,'outlet.'+b.id+'.deep')
  return b
 }
 function order(...items){
  until(()=>!m.flight,'Clear Tern')
  const outbound=[]
  for(let j=0;j<marketLimits(o).bays;j++){
   const id=(buy&&at.smelter?.storage.metal>=6&&j===0?['metal','oxygen','slag']:['oxygen','slag']).find(k=>!marketHold(o,[...outbound,'sell:'+k]))
   if(!id)break
   outbound.push('sell:'+id)
  }
  if(g.credits<quote(o,items).charge&&outbound.length){
   order()
   return order(...items)
  }
  while(g.credits<quote(o,items).charge){
   assert.match(marketOrder(o,'market.sample'),/spectrum/)
   until(()=>!m.scan,'Spectrum')
  }
  const ids=items.concat(outbound)
  log('Tern',ids.join(' '),g.credits)
  const why=marketBook(o,ids)
  assert(!why,why+' · '+ids)
  until(()=>!m.flight||m.flight.unloaded,'Tern arrival')
  wait(1)
 }
 function save(stage){
  if(process.env.SELENE_SAVE)writeFileSync(process.env.SELENE_SAVE+(buy?'east':'west')+'-'+stage+'.json',snapshot(s,cam,-1))
 }
 const wing=build('solar',1,33)
 build('battery',2,14,wing)
 gridOrder(o,'grid.reserve.'+at.home.id)
 assert.match(stormOrder(o,'storm.muster'),/committed/)
 order('ice','kits')
 put(at.warehouse,'ice')
 const bench=build('bench',37,32,wing)
 const drill=build('drill',buy?46:-37,32,bench)
 until(()=>earned(o,'soil'),'Dig')
 order('kits',buy?'solar':'kits')
 const east=build('solar',buy?47:-41,43,drill)
 const furnace=build('smelter',drill.x+9,32,east)
 link(drill,furnace,'soil')
 until(()=>earned(o,'metal'),'First molten metal')
 const side=buy?1:-1
 const name=buy?'Packet Bay':'Faraday'
 function carry(a,b,k,n=1){
  for(let i=0;i<n;i++){
   function move(verb,b){
    c.feet={x:b.x,z:b.z+catalogue[b.kind].d/2+1}
    return carryOrder(s,['carry',verb,b.id,k].join(':'),cam)
   }
   assert.match(move('take',a),/Carrying/,a.kind+' · '+k)
   assert.match(move('drop',b),/Delivered/,b.kind+' · '+k)
  }
 }
 function choose(b,key){
  const why=factoryAction(s,'recipe.'+b.id+'.'+key)
  assert.equal(b.recipe,key,why)
 }
 // A single cell can run a short batch, then change its tooling. The
 // remaining output stays in its bin. Switch back to blanks or metal for the next order.
 function make(b,recipe,k,qty,stop){
  choose(b,recipe)
  until(()=>have(b,k)>=qty,recipe+' × '+qty)
  if(stop)choose(b,stop)
 }
 function research(id){
  const lab=at.lab
  const msg=factoryAction(s,'study.'+lab.id+'.'+id)
  assert(lab.study===id||f.research[id],msg)
  for(const [k,n] of Object.entries(studies[id].need)){
   if(g.stock[k])put(lab,k)
   const missing=n-have(lab,k)
   if(missing){
    const src=allBuildings(o).find(b=>b!==lab&&have(b,k)>=missing)
    assert(src,'Produce '+k+' for '+id)
    carry(src,lab,k,missing)
   }
  }
  wait(1)
  assert(f.research[id],lab.why)
  log('earned',id)
 }
 if(buy){
  order('frames','reels')
  order('port')
  build('port',90,26,east)
  order('farm','ice','kits')
  put(at.warehouse,'ice')
  build('farm',65,50,east)
  stormOrder(o,'storm.clean')
  until(()=>availableStock(o,'soil')>=240,'Berm material')
  log('berm',stormOrder(o,'storm.berm.'+at.port.id))
  assert(at.port.berm)
 }else{
  order('reels','ice')
  put(at.warehouse,'ice')
  const press=build('press',-20,32,furnace)
  link(furnace,press,'metal')
  until(()=>earned(o,'frame'),'First frame')
  build('solar',-20,46,press)
 }
 assert.match(settlementName(o,name),/read you/)
 if(!buy)stormOrder(o,'storm.clean')
 const mill=build('assembly',side*36,54,east)
 build('lab',side*26,55,mill)
 if(buy){
  order('blanks','glass','wire')
  research('salvage')
  research('cryo')
  order('ice','drives','kits')
  put(at.warehouse,'ice')
  order('section','electronics','seals')
  research('flight')
 }else{
  // Keep continuous feed to the press but take each small machine-shop
  // batch at its inlet. No tender can do these transformations for us.
  link(furnace,mill,'metal')
  make(mill,'split','blanks',6)
  research('alloy')
  research('salvage')
  make(furnace,'glass','glass',4,'mre')
  make(mill,'wire','wire',6,'split')
  research('cryo')
 }
 function fuel(x,source,from,key){
  const b=build('refinery',side*x,74,from,key)
  link(source,b,'ice')
  choose(b,'fuel')
  return b
 }
 // Small local batches draw from the previous process on the same machine
 // or are carried to its casing. All bulk inputs run on permanent lines.
 function stockUp(k,q,cell=mill){
  if(have(cell,k)>=q)return
  if(k==='frames'){
   until(()=>have(at.press,k)>=q,'Press frames')
   if(cell!==at.press)carry(at.press,cell,k,q-have(cell,k))
   return
  }
  const recipe=({drives:'drive',blanks:'split'})[k]||k,r=recipes[recipe]
  const tool=r.kind==='smelter'?furnace:cell
  const cycles=Math.ceil((q-have(cell,k))/r.outputs[k])
  for(const [input,n] of Object.entries(r.inputs).reverse()){
   if(input==='slag'||input==='metal')continue
   stockUp(input,n*cycles,tool)
  }
  const more=q-have(cell,k)
  if(more<=0)return
  if(r.inputs.slag){
   // Divert slag to the hot retort for this batch, then reopen the heap.
   editLink(o,links(o).find(l=>l.item==='slag').id,'toggle')
   const parcels=Math.ceil((cycles*r.inputs.slag-have(furnace,'slag'))/10)
   if(parcels>0)carry(at.slag,furnace,'slag',parcels)
  }
  make(tool,recipe,k,tool!==cell?more:q,tool===furnace?'mre':'split')
  if(r.inputs.slag)editLink(o,links(o).find(l=>l.item==='slag').id,'toggle')
  if(tool!==cell)carry(tool,cell,k,more)
 }
 const kits=q=>{
  const deficit=q-availableStock(o,'kits')
  if(deficit>0)stockUp('kits',Math.min(18,have(mill,'kits')+deficit))
 }
 let red,blue
 if(buy){
  red=fuel(40,at.warehouse,mill,'red')
  blue=fuel(54,at.warehouse,red,'blue')
  order('ice','frames','reels')
  put(at.warehouse,'ice')
  build('solar',29,83,red)
 }else{
  order('ice')
  put(at.warehouse,'ice')
  kits(3)
  const store=build('warehouse',-52,32,furnace,'slag')
  link(furnace,store,'slag')
  factoryAction(s,'outlet.'+store.id+'.stack')
  kits(1)
  const pipe=build('pipe',-41,22,furnace)
  link(furnace,pipe,'oxygen')
  factoryAction(s,'outlet.'+pipe.id+'.vent')
  kits(3)
  const west=build('farm',-69,53,east)
  kits(2)
  build('bench',-55,48,west,'second')
  const pit=build('miner',942,-12,west,'pit')
  link(pit,at.warehouse,'ice')
  kits(5)
  const base=build('reactor',-45,66,west)
  const sites=[[902,-31],[944,-34],[1002,-32],[923,-43],[995,-5],[960,-67]]
  for(let i=0;i<sites.length;i++){
   if(i%2===0){
    kits(3)
    build('farm',-82-i*7,53,west,'array'+i)
   }
   kits(3)
   const mine=build('miner',...sites[i],pit,'ice'+i)
   link(mine,at.warehouse,'ice')
  }
  kits(4)
  red=fuel(40,at.warehouse,base,'red')
  blue=fuel(54,at.warehouse,red,'blue')
 }
 until(()=>earned(o,'fuel'),'First fuel')
 if(!buy)kits(5)
 const pad=build('pad',side*68,91,blue)
 link(red,pad,'propellant')
 link(blue,pad,'propellant')
 build('exchange',side*78,67,pad)
 if(buy){
  order('ice','ceramic','drives')
  put(at.warehouse,'ice')
  order('section','frames','ice')
  put(at.warehouse,'ice')
  for(const k of ['wire','drives','ceramic','seals'])put(mill,k)
  make(mill,'engine','engine',1,'split')
  put(mill,'frames')
  put(mill,'section')
  make(mill,'stage','stage',1,'split')
  put(pad,'electronics')
 }else{
  link(at.warehouse,pad,'ice')
  stockUp('panels',2)
  stockUp('ceramic',2)
  research('circuits')
  stockUp('drives',1)
  stockUp('plates',2)
  research('mobility')
  stockUp('section',1)
  stockUp('electronics',2)
  stockUp('drives',1)
  research('flight')
  stockUp('stage',1)
  link(mill,pad,'stage')
  link(mill,pad,'electronics')
 }
 log('stage')
 save('stage')


 assert(f.made.engine&&f.made.stage)
 wait(1)
 // First uncrewed cargo flight. Take a measured parcel from cold storage.
 if(buy){
  order('ice','frames')
  assert.match(winterOrder(o,'winter.bank.'+at.home.id),/fitted/)
  put(at.warehouse,'ice')
 }
 until(()=>have(pad,'propellant')>=9,'Kite propellant')
 if(!buy){
  until(()=>have(pad,'ice')>=1.2,'Kite pallet')
  editLink(o,links(o).find(l=>l.item==='ice'&&l.to===pad.id).id,'toggle')
 }else if(have(at.warehouse,'ice')>=1.2)carry(at.warehouse,pad,'ice')
 else if(o.life.ice>=1.2)put(pad,'ice')
 else carry(red,pad,'ice')
 assert.equal(sendKite(o,pad),'')
 until(()=>o.flights>0,'Kite return')
 log('Kite returned')
 if(buy){
  order('ice','annex')
  put(at.warehouse,'ice')
 }
 const cabin=build('annex',side*15,64,at.home)
 link(at.water,cabin,'water')
 link(at.plant,cabin,'oxygen')
 wait(3)
 if(buy){
  assert.match(winterOrder(o,'winter.bank.'+cabin.id),/fitted/)
  order('electrician','ice')
 }
 else order('grower')
 put(at.warehouse,'ice')
 assert.equal(o.crew,5)
 const people=elapsed()
 save('crew')
 log('new crew',g.recruits)
 if(buy){
  order('utility','ice')
  assert.equal(g.fleet.utility,1)
  put(at.warehouse,'ice')
 }else{
  assert.match(masonryOrder(o,'press'),/pressing/)
  until(()=>o.masonry.bricks>=6,'Brick batch')
  assert.match(masonryOrder(o,'cover',at.home.id),/less heating/)
  stockUp('drives',1)
  kits(2)
  until(()=>availableStock(o,'frames')>=1,'Worker frame')
  const result=assemble(o,'robot')
  assert.equal(g.built.robot,1,result)
 }
 // Reserve batteries for the bunks. Packet Bay imports two hot-water
 // loops and isolates the workshop at dusk. Faraday keeps a fission bus.
 if(buy){
  order('ice','food','ice')
  put(at.warehouse,'ice')
  stormOrder(o,'storm.clean')
 }
 until(()=>availableStock(o,'soil')>=480,'Roof material')
 log('roof',stormOrder(o,'storm.roof.'+at.home.id))
 assert(at.home.soilRoof)
 save('winter')
 const ship=(op,k)=>shipOrder(o,pad.id,op,k)
 assert.equal(ship('plan','scout'),'')
 ship('stack',buy?'truck':'lines')
 assert(pad.ship.order,pad.ship.note)
 const start=elapsed()
 while(pad.ship.progress!==1){
  if(elapsed()-start>3600)assert.fail(pad.ship.note+' · '+JSON.stringify(pad.storage))
  if(buy&&have(pad,'propellant')<110&&have(at.warehouse,'ice')<6&&!m.flight){
   if(o.life.ice<5)order('ice','ice')
   put(at.warehouse,'ice')
  }
  wait(4)
 }
 log('at pad',pad.storage,needs(o),o.winter.history)
 save('pad')
 assert.match(ship('launch','proof'),/range clear/)
 wait(14)
 ship('fly','auto')
 until(()=>o.space.orbits>0,'Flight to orbit',500)
 wait(1)
 save('orbit')
 assert.equal(o.life.rescues,0)
 assert.equal(o.life.hunger,0)
 assert.equal(g.credits,55+m.revenue-m.spent)
 assert(!o.layout.freeBuild&&!o.visit)
 assert(f.made.stage>0&&f.made.engine>0)
 assert(earned(o,'orbit')&&g.events.launch&&g.events.kite&&g.events.orbit)
 assert(g.events.metal&&g.name===name)
 if(!buy){
  assert(f.made.ice>110&&f.made.wire&&f.made.plates)
  assert(at.home.masonry.cover)
  for(const key of Object.keys(studies))assert(f.research[key])
 }
 assert.deepEqual(routeAudit(o),[])
 assert.equal(validate(snapshot(s,cam,-1)).sim.o.growth.name,name)
 assert.equal(tree.filter(t=>roadMap(s,t.id).includes(t.title)).length,tree.length)
 assert.match(yardPage(o),/Landing rack/)
 assert.match(marketPage(o,'supplies'),/market.book/)
 const earnedLog=Object.fromEntries(Object.entries(g.earned).map(([k,t])=>[k,Math.round(t-g.start)]))
 const times={Metal:earnedLog.metal,Parts:earnedLog.salvage,People:people,Kite:earnedLog.kite,Stage:earnedLog.stage,Orbit:earnedLog.orbit}
 const report={name,site:o.moon.site,elapsed:elapsed(),earned:earnedLog,crew:o.crew,flights:m.flights,spent:m.spent,revenue:m.revenue,samples:m.samples,
  buildings:nodes(o).map(({id,x,z,kind,w,d})=>({id,x,z,kind,w,d})),
  lines:links(o).map(({from,to,mode,deck})=>({from,to,mode,points:deck.map(([x,z])=>[x,z])})),times,made:{...f.made},bought:{...m.bought}}
 console.log(name,report.buildings.length,'buildings',report.lines.length,'lines',m.flights,'freighters · seconds after dawn',times)
 const w=o.winter
 log('orbit',elapsed(),w.history,needs(o))
 assert(w.history.some(p=>p.name==='Long crossing'))
 // The post-orbit challenge is a measured four-part cluster, including
 // two recharge gaps of less than a minute.
 const peak=w.forecast.find(p=>p.name==='Deep winter')
 assert(peak)
 if(buy){
  order('ice','food','battery')
  put(at.warehouse,'ice')
  build('battery',6,45,wing,'extra')
 }else{
  kits(4)
  if(availableStock(o,'drives')<1)stockUp('drives',1)
  assert.match(winterOrder(o,'winter.auto'),/Automatic/)
 }
 // Save the drinking pump on its own protected tap. Leave the
 // nonessential production lines to thaw in the morning.
 const pump=at.water
 gridOrder(o,'grid.priority.'+pump.id+'.vital')
 assert.match(winterOrder(o,'winter.trace.'+pump.id),/Heater on/)
 if(!buy)assert.match(winterOrder(o,'winter.wrap.'+pump.id),/jacket/)
 const stop=peak.end+15
 let snapped=false,froze=false
 while(o.t<stop){
  froze||=pump.frozen
  if(!snapped&&o.t>peak.start+90){save('peak');snapped=true}
  if(buy&&!o.shadow&&!m.flight&&o.t<peak.start-140){
   const n=needs(o)
   if(n.food<.9||n.air<.9||n.water<.9){
    order('ice','food')
    put(at.warehouse,'ice')
   }
  }
  if(buy)for(const b of allBuildings(o))if(wear(b)>.78)winterOrder(o,'winter.swap.'+b.id)
  wait(5)
 }
 save('winter-dawn')
 const hardest=w.history.find(p=>p.name==='Deep winter')
 console.log(name,'winter sunrise',elapsed(),hardest,needs(o),'storms',o.storm.count,'blackouts',w.blackouts,'repairs',w.repairs)
 assert(hardest&&hardest.outage<1&&Math.abs(hardest.end-hardest.start-600)<1e-5)
 assert(!froze,'Protected water pump froze')
 assert(hardest.start-hardest.warned>=299)
 assert.equal(w.history.filter(r=>r.hour>=4178).length,4)
 assert(w.repairs>0)
 assert(buy?hardest.heat>20:w.auto&&at.reactor.kw>11)
 report.winter={dawn:Math.round(hardest.end-w.start),heat:hardest.heat,low:hardest.low,stops:hardest.frozen,
  storms:o.storm.count,flights:m.flights,spent:m.spent,repairs:w.repairs,
  crossings:w.history.map(({start,end,low,heat,outage,name})=>({start:start-w.start,span:end-start,low,heat,outage,name}))}
 assert(!o.life.rescues&&!o.storm.recalls&&o.storm.count>=2&&!w.lost&&!o.shadow)
 assert.deepEqual(routeAudit(o),[])
 assert.equal(validate(snapshot(s,cam,-1)).sim.o.winter.nights,w.nights)
 process.removeListener('uncaughtExceptionMonitor',show)
 return report

}
const dawn=firstWatch()

const runs=[run(dawn,true),run(dawn,false)]
assert.deepEqual(tree.filter(t=>!runs.some(p=>t.id in p.earned)).map(t=>t.id),[])
assert(!runs[1].bought.section&&!runs[1].bought.electronics)
assert(runs[0].spent>runs[1].spent)
assert(runs[0].buildings.length<runs[1].buildings.length)
if(process.env.SELENE_LOG)writeFileSync(process.env.SELENE_LOG,JSON.stringify(runs,null,2))
