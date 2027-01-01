import {drawWarmth} from './season.js'
import {insulation} from './masonry.js'
import {marketStep} from './market.js'
import {crewStep} from './crew-day.js'
// A resident, a delivery and a sale each belong to one physical place.
import {watchStep,lifeOrder,lifeCard,campCrew} from './life.js'
import {goods,request,receiving,restock,setFloor,supplyState} from './supply.js'
import {depotState} from './depot.js'
import {crewDemand} from './recipes.js'
import {meter} from './factory.js'
import {roomFor,transfer,attached} from './flow.js'

const dwelling=b=>b.kind==='home'||b.kind==='annex'
export const byBerth=(p,b)=>!!p&&b.kind==='warehouse'&&Math.hypot(b.x-p.hub.x,b.z-p.hub.z)<=28
export function tradeIce(o,b,kg){
 if(!o?.moon||b?.kind!=='exchange'||!o.layout.items.includes(b)||!(kg>=1.2-1e-8))return 0
 b.received=(b.received||0)+1
 const depot=depotState(o)
 depot.received=(depot.received||0)+1
 return 2
}

export function openRun(o,b=receiving(o)){
 if(o.growth||!o.moon||!b||b.kind!=='port'||!o.layout.items.includes(b))return false
 const p=supplyState(o)
 for(const k of ['electronics','seals']){
  setFloor(o,k,2,'hold')
  p.rules[k].port=b.id
 }
 restock(o)
 return true
}

// Before the first habitat goes up there are two suits and the expedition
// ration. The HUD totals are views, never suppliers for the pipe graph.
const round=n=>Math.max(0,n).toFixed(2)
function spend(b,k,n){
 const q=Math.min(b[k]||0,n)
 if(q)b[k]-=q
 return q
}
const pair={oxygen:.96,water:3.4}
function exchangeStep(o,b){
 if(b.storage.ice>=1.2-1e-8&&roomFor(o,b.id,'metal')>=2&&!b.off){
  const n=tradeIce(o,b,b.storage.ice)
  if(n){
   transfer(o,b.id,'metal',n);transfer(o,b.id,'ice',-1.2)
   b.trades=(b.trades||0)+1
  }
 }
}
export function communityStep(s,dt,take,heat){
 const o=s.o,m=o.moon
 if(o.market)marketStep(o)
 if(o.camp&&o.life){
  campCrew(s,dt,take,heat)
  crewStep(o,dt)
  for(const b of o.layout.items)if(b.kind==='exchange')exchangeStep(o,b)
  return
 }
 const pack=m.reserves??={oxygen:s.oxygen,water:o.water}
 let homes=0,suits=0
 for(const b of o.layout.items)if(dwelling(b)){if(b.off)suits++;else homes++}
 let air=0,water=0,usedAir=0,usedWater=0
 const breathe=crewDemand.oxygen*dt,drink=crewDemand.water*dt
 for(const b of o.layout.items){
  if(b.kind==='exchange'){exchangeStep(o,b);continue}
  if(!dwelling(b))continue
  const q=b.storage
  if(b.off){
   b.state='idle';b.why='Suit shelter';b.kw=b.rate=0
  }else{
   if(!b.fitted){
    // A landing kit can be used only once. Further homes arrive dry.
    for(const k of ['water','oxygen'])q[k]=(q[k]||0)+spend(pack,k,roomFor(o,b.id,k))
    b.fitted=true
   }
   const power=drawWarmth(o,b,1.5-insulation(b)+Math.max(0,(o.shadow?1.5:0)-heat/homes),dt)
   b.kw=take(power,b.id)*power
   const a=spend(q,'oxygen',breathe),w=spend(q,'water',drink)
   usedAir+=a;usedWater+=w
   const short=a<breathe*.999?'Needs oxygen':w<drink*.999?'Needs drinking water':b.kw<power*.99?'On suit power':''
   b.why=short||'Two aboard'
   b.state=!short?'running':short==='On suit power'?'power':'waiting'
   b.rate=+!short
  }
  air+=q.oxygen||0;water+=q.water||0
 }
 if(!homes&&!suits)suits=1
 o.crew=2*(homes+suits)
 if(suits){usedAir+=spend(pack,'oxygen',suits*breathe);usedWater+=spend(pack,'water',suits*drink)}
 o.consumed+=usedAir;o.drunk+=usedWater
 s.oxygen=air+pack.oxygen;o.water=water+pack.water
 s.target=Math.max(3.6*homes+pair.oxygen*suits,s.oxygen)
 o.waterCap=Math.max(12*homes+pair.water*suits,o.water)
 if(usedAir||usedWater)meter(o,{oxygen:usedAir,water:usedWater},{})
 watchStep(s,dt,take)
 crewStep(o,dt)
}
function packCabin(o,b){
 const pack=o.moon.reserves
 if(!pack)return 'Wait for the first service check'
 if(!b.off){
  for(const k of ['water','oxygen']){
   pack[k]+=b.storage[k]||0
   b.storage[k]=0
  }
  b.off=true;b.rate=b.kw=0;b.state='idle';b.why='Suit shelter'
  for(const e of attached(o,b.id))if(e.to===b.id&&e.mode==='pipe'&&!e.paused){
   e.paused=true;e.shelter=b.id
  }
  return 'Supplies packed · cabin isolated'
 }
 b.off=false;b.fitted=false
 for(const e of attached(o,b.id))if(e.shelter===b.id){e.paused=false;delete e.shelter}
 return 'Bunks ready · line valves restored'
}
export function communityOrder(o,str){
 const [,id,cmd]=str.split('.'),b=o?.layout?.items?.find(a=>a.id===id)||o?.buildings?.find(a=>a.id===id)
 if(!o?.moon||!b)return 'Site changed'
 if(o.life&&['ice','bunks','sleep','wake','grow','water'].includes(cmd))return lifeOrder(o,cmd,b)
 if(b.kind==='pad'&&cmd==='kite'){
  o.kitePad=o.kitePad===id?'':id
  return o.kitePad?'Repeat Kite here every 15 min when stocked':'Kite repeat off · current trip will finish'
 }
 if(cmd==='freeze'&&byBerth(o.region,b)){
  const p=o.region
  p.freezer=p.freezer===id?'':id
  return p.freezer?'Freeze tanker water here · 3 kW at 3 kg/min':'Tanker water stays at the freight berth'
 }
 if(dwelling(b)){
  if(cmd==='pack')return packCabin(o,b)
  if(cmd==='rescue'){
   if(!o.emergency)return 'Out of packs · order emergency stores at Earth landing'
   const a=roomFor(o,id,'oxygen'),w=roomFor(o,id,'water')
   if(a<.4||w<1)return 'Leave room for 0.4 kg O₂ and 1 L water'
   o.emergency--;transfer(o,id,'oxygen',.4);transfer(o,id,'water',1)
   return 'Pack opened · 400 g O₂ and 1 L water'
  }
 }
 if(b.kind==='exchange'&&cmd==='trade'){
  b.off=!b.off
  return b.off?'Automatic trades paused':'Trading 1.2 kg ice per pair of ingots'
 }
 if(b.kind!=='port')return 'Select the landing site'
 if(o.growth)return 'Call Earth for paid freight'
 if(cmd==='auto'){
  if(o.supply?.rules.electronics?.port===id){
   for(const k of ['electronics','seals'])setFloor(o,k,0)
   return 'Standing orders cancelled · booked pods still inbound'
  }
  openRun(o,b);return 'Reorder controls and seals when fewer than two pods remain'
 }
 if(Object.hasOwn(goods,cmd)){
  const a=request(o,cmd,'hold',300,false,id)
  return a?goods[cmd].name+(o.noLink?' queued · power a relay':' booked with Tern'):'Manifest full · wait for the next flight'
 }
 return 'No such cargo'
}
export function communityCard(o,b,p){
 const cmd=(label,key)=>({label,cmd:'local.'+b.id+'.'+key})
 const q=b.storage
 if(b.kind==='pad'){
  const repeat=o.kitePad===b.id
  p.actions.push(cmd(repeat?'Stop Kite repeat':'Repeat Kite · 15 min','kite'))
  if(repeat)p.details+=' · Kite repeat · '+(b.nextKite>o.t?'next slot in '+Math.ceil(b.nextKite-o.t)+' s':'waiting for a clear, stocked pad')
 }else if(byBerth(o.region,b)){
  const active=o.region.freezer===b.id
  p.actions.push(cmd(active?'Hold tanker water':'Freeze tanker water','freeze'))
 }else if(dwelling(b)){
  p.status=b.why||'Checking life support'
  p.alert=!b.off&&!!b.why&&b.why!=='Two aboard'
  p.state=b.state||'idle'
  p.reason=b.off?'Suits sealed. Restore the cabin to reopen its valves.':p.state==='power'?'Restore this cabin’s electricity.':p.alert?'Pipe oxygen from a plant and water from a purifier.':'Two bunks · '+round(q.oxygen||0)+' kg O₂ · '+round(q.water||0)+' L'
  p.details='Two crew use 70 g oxygen and 0.195 L water per minute · '+round(b.kw||0)+' kW'
  if(b.kind==='annex'&&o.layout.items.find(a=>a.kind==='annex')===b)p.actions.push({label:'Enter or leave annex',cmd:'room'})
  p.actions.push(cmd(b.off?'Open cabin':'Pack supplies','pack'),cmd('Open emergency pack · '+o.emergency,'rescue'))
 }else if(b.kind==='exchange'){
  p.status=b.off?'Belts on hold':roomFor(o,b.id,'metal')<2?'Clear the ingots':(b.received||0)+' pallets traded'
  p.reason='1.2 kg of ice buys two ingots. Bring a truck to the front or feed the belt.'
  p.details=round(q.ice||0)+' kg ice · '+(q.metal||0)+' ingots in store'
  p.state=b.off?'idle':roomFor(o,b.id,'metal')<2?'full':'running'
  p.actions.push(cmd(b.off?'Trade by belt':'Hold belt trades','trade'))
 }else if(b.kind==='port'){
  const s=o.supply||{queue:[],rack:[],rules:{}},f=s.flight?.port===b.id?s.flight:null,eta=f?Math.ceil(f.arrival-o.t):null
  const pending=s.queue.filter(a=>a.port===b.id).length
  // The flight puts pods on the apron one tick before automatic intake.
  const full=s.rack.some(a=>a.port===b.id&&a.id!=='stores'&&roomFor(o,b.id,a.id==='spares'?'kits':goods[a.id].key)<goods[a.id].n)
  p.alert=!!(pending&&o.noLink||full)
  p.state=p.alert?'waiting':f||pending?'running':'idle'
  p.status=full?'Pod waiting · clear the rack':f?eta>0?'Tern lands in '+eta+' s':f.unloaded?'Tern departing':'Tern unloading':pending?o.noLink?'Power a relay':pending+' booked · gate in '+Math.max(0,Math.ceil(s.gate-o.t))+' s':'Ready for Tern'
  p.reason='Arrivals unload here. Send the cargo onward by belt.'
  p.details=(q.electronics||0)+' controls · '+(q.seals||0)+' seals · '+(q.metal||0)+' ingots · '+(q.kits||0)+' kits'
  if(f)p.actions.push({label:'Track Tern',cmd:'arrival.watch'})
  if(o.growth||o.visit){
   const flight=o.market?.flight
   const serving=flight?.port===b.id
   if(serving){
    const wait=Math.ceil(flight.arrival-o.t)
    p.status=wait>0?'Tern lands in '+wait+' s':flight.paid?'Departing':flight.unloaded&&flight.exports.length?'Loading exports':flight.unloaded?'Departing':'Unloading'
    p.state='running'
    p.actions.unshift({label:'Watch Tern',cmd:'market.watch'})
   }
   if(o.growth){
    p.reason='Three bays each way. Cargo becomes available after the table unloads.'
    p.details=serving?flight.kg+' kg inbound · '+flight.sent+' kg outbound':'240 kg in each direction · 80 s from Earth'
   }
   p.actions.unshift({label:'Call Earth',cmd:'market.tab.supplies'},{label:'Sell cargo',cmd:'market.tab.sell'})
  }
  if(!o.growth)p.actions.push(cmd('Order controls · 4 kg','electronics'),cmd('Order seals · 4 kg','seals'),cmd(s.rules.electronics?.port===b.id?'End standing orders':'Keep two pods each','auto'),cmd('Emergency packs · 16 kg','stores'),cmd('Alloy · 40 kg','feed'),cmd('Kits · 32 kg','spares'))
 }
 if(o.life)lifeCard(o,b,p)
}
