// Each booking has two manifests. Tern charges for inbound goods and
// seals export lots at booking. Payment for those lots comes at liftoff.
// No counters are shared with the free-build standing orders.
import {clearApproach,ternDust} from './storms.js'
import {catalogue,allBuildings} from './layout.js'
import {known,earned} from './progression.js'
import {fleetOffers,specialists,arrivalHold,receiveArrival} from './settlers.js'
import {nodes,stock,transfer,roomFor,pathOf} from './flow.js'
import {meter} from './factory.js'
import {converted} from './tracer.js'
import {hulls} from './camp-kit.js'
import {landingProbe} from './landing-physics.js'
import {elevation} from './relief.js'
import {supplyState,receiving} from './supply.js'

const lot=(name,n,kg,price,glyph='feed',tab='parts')=>({name,n,kg,price,glyph,tab})
// Freight mass is the packed package charged to the flight. For heavy
// equipment the shipment is the factory kit, not the assembled vehicle.
export const offers={
 food:lot('Meals',12,8,4,'stores','supplies'),
 ice:lot('Ice · kg',16.2,18,4,'stores','supplies'),
 stores:lot('Rescue packs',2,16,5,'stores','supplies'),
 reels:lot('Line reels',10,18,4,'spares','supplies'),
 metal:lot('Ingots',3,60,12),
 kits:lot('Construction kits',4,32,8,'spares','supplies'),
 frames:lot('Frames',2,40,10),
 wire:lot('Wire',6,10,5),
 plates:lot('Plates',2,12,6),
 blanks:lot('Blanks',4,40,9),
 drives:lot('Servos',2,20,10,'electronics'),
 glass:lot('Glass',3,15,6),
 ceramic:lot('Ceramic',4,8,6),
 panels:lot('Solar cells',3,12,8,'electronics'),
 section:lot('Tank sections',2,24,14,'seals'),
 electronics:lot('Controls',4,4,10,'electronics'),
 seals:lot('Cryogenic seals',8,4,8,'seals')
}
function equipment(tab,source,entries){
 for(const [id,[kg,price]] of Object.entries(entries)){
  offers[id]={tab,get name(){return source()[id].name},get detail(){return source()[id].detail||source()[id].hint},
   n:1,kg,price,glyph:tab==='machines'?'spares':tab==='people'?'stores':'electronics'}
 }
}
equipment('machines',()=>catalogue,{
 solar:[46,10],battery:[44,8],water:[34,7],plant:[65,12],home:[95,18],greenhouse:[62,12],
 warehouse:[58,9],port:[90,12],drill:[52,9],smelter:[97,18],assembly:[56,12],
 bench:[56,9],lab:[62,11],press:[66,14],rack:[26,5],belt:[36,6],pipe:[18,4],
 tower:[115,19],farm:[122,20],reactor:[200,40],cell:[73,14],refinery:[106,24],
 miner:[101,16],well:[55,9],thermal:[38,7],exchange:[126,18],relay:[30,8],
 annex:[150,22],tank:[47,9],fuelTank:[100,18],pad:[206,38],
 fieldSolar:[45,9],fieldTank:[65,10],fieldPlant:[43,8],fieldDrill:[57,9]
})
equipment('fleet',()=>fleetOffers,{
 robot:[60,15],utility:[120,22],tanker:[194,38],hauler:[202,38],digger:[218,38],
 cruiser:[190,38],crawler:[152,28],grader:[214,38]
})
equipment('people',()=>specialists,{grower:[85,28],mechanic:[85,28],driver:[85,28],electrician:[85,28]})
export const exportLots={
 oxygen:lot('Oxygen · kg',20,20,6,'stores'),
 slag:lot('Slag · kg',40,40,4),
 metal:lot('Ingot',1,20,3),
 propellant:lot('Propellant · kg',9,9,12,'stores'),
 iron:lot('Iron · kg',5,5,2),
 frames:lot('Frame',1,20,4),
 plates:lot('Plates',2,12,3),
 kits:lot('Construction kits',4,32,5,'spares'),
 blanks:lot('Blanks',2,20,3),
 wire:lot('Wire',6,10,3),
 glass:lot('Glass',3,15,3),
 ceramic:lot('Ceramic',4,8,3),
 drives:lot('Servo',1,10,4,'electronics'),
 panels:lot('Solar cells',3,12,5,'electronics'),
 electronics:lot('Controls',4,4,7,'electronics'),
 seals:lot('Cryogenic seals',8,4,5,'seals'),
 section:lot('Tank section',1,12,5,'seals'),
 engine:lot('Engine',1,60,17),
 chassis:lot('Crawler chassis',1,100,15)
}
export const marketState=o=>o.market??={basket:[],credits:0,flight:null,scan:0,samples:0,delivered:0,
 spent:0,sold:{},bought:{},revenue:0,flights:0,kg:0,history:[]}
const wallet=o=>o.growth||marketState(o)
export const balance=o=>wallet(o).credits
const visitParts=['metal','electronics','seals','kits','stores','food']
export const listed=(o,id)=>{
 if(!Object.hasOwn(offers,id))return false
 if(!o.growth)return !!o.visit&&visitParts.includes(id)&&(id!=='food'||!!o.life)
 const {tab}=offers[id]
 if(tab==='machines')return known(o,id)
 if(tab==='people')return earned(o,'people')
 if(tab==='fleet')return id==='robot'||earned(o,'fleet')
 return true
}
const courier={bays:2,kg:110,seconds:48},freighter={bays:3,kg:240,seconds:80}
export function marketLimits(o){return receiving(o)?freighter:courier}
const eligible=n=>!['annex','home','greenhouse','pad','lab','port'].includes(n.kind)&&n.field==null
const slagBank=n=>n.kind==='warehouse'?n.b.released?.slag||0:0
export const consignable=(o,id)=>nodes(o).reduce((s,n)=>s+(eligible(n)?stock(o,n.id,id):0)+
 (id==='slag'?slagBank(n):0),o.growth?.surplus?.[id]||0)
const sum=(list,k)=>list.reduce((total,id)=>total+(id.startsWith('sell:')?exportLots[id.slice(5)]:offers[id])[k],0)
export function quote(o,ids=marketState(o).basket){
 const inbound=ids.filter(id=>!id.startsWith('sell:')),outbound=ids.filter(id=>id.startsWith('sell:'))
 return {inbound,outbound,charge:sum(inbound,'price'),payout:sum(outbound,'price'),kg:sum(inbound,'kg'),sent:sum(outbound,'kg')}
}
const validId=id=>typeof id==='string'&&(Object.hasOwn(offers,id)||id.startsWith('sell:')&&Object.hasOwn(exportLots,id.slice(5)))
export function marketHold(o,ids,editing=false){
 if(!o?.growth&&!o?.visit)return 'The expedition channel opens after first night'
 if(o.visit&&!receiving(o))return 'Build an Earth landing site to resume trade'
 if(!editing&&o.market?.flight)return 'Wait for Tern to clear the apron'
 if(!Array.isArray(ids)||ids.some(id=>!validId(id)))return 'Check the manifest'
 if(!ids.length)return 'Choose inbound cargo or a return load'
 const {bays,kg}=marketLimits(o),bill=quote(o,ids)
 if(bill.inbound.length>bays||bill.outbound.length>bays)return 'All '+bays+' bays committed on this leg'
 if(bill.kg>kg||bill.sent>kg)return 'Over the '+kg+' kg limit'+(bays===2?' · build a landing site for 240 kg':'')
 if(bill.charge>balance(o))return 'Short '+(bill.charge-balance(o))+' cr · sell a load or transmit a survey'
 let passengers=0
 for(const id of new Set(ids)){
  const count=ids.filter(k=>k===id).length
  if(id.startsWith('sell:')){
   const k=id.slice(5),q=exportLots[k]
   if(consignable(o,k)+1e-8<q.n*count)return 'Need '+(q.n*count)+' '+q.name+' in works or storage'
   continue
  }
  if(!listed(o,id))return 'Open that branch first'
  if(offers[id].tab==='fleet'||offers[id].tab==='people'){
   const person=offers[id].tab==='people'
   if(person&&count>1)return 'Already on this manifest'
   const blocked=arrivalHold(o,id,person?++passengers:count)
   if(blocked)return blocked
  }
  if(o.visit&&id!=='food'&&id!=='stores'&&roomFor(o,receiving(o).id,id)<offers[id].n*count)
   return 'Clear the Earth receiving rack first'
 }
 return ''
}
function signal(o,title,body,tone='dock'){
 const p=supplyState(o)
 p.notice={title,body,tone};p.signal++
 o.records.unshift({t:o.t,title,body});o.records.length=Math.min(o.records.length,30)
}
// A courier brings its own folding landing mat. Survey it at booking,
// clear of landers, parked equipment, active lines and the pilot.
function findMat(o){
 const {camp:c,moon:m}=o,obstacles=[...hulls(c),[34,13,6]]
 for(const b of allBuildings(o)){
  const {w,d}=catalogue[b.kind]
  obstacles.push([b.x,b.z,Math.hypot(w,d)/2])
 }
 for(const b of [...o.bots,...Object.values(o.motors?.units||{}),...o.watch?.people||[],c.feet])if(b)obstacles.push([b.x,b.z,5])
 if(c.rack)obstacles.push([c.rack[0],c.rack[1],6])
 const lines=(o.flow?.links||[]).map(e=>e.deck||pathOf(o,e))
 const atLine=(x,z)=>lines.some(path=>path.some(([a,b],i)=>{
  if(!i)return false
  const [u,v]=path[i-1],dx=a-u,dz=b-v,t=Math.min(1,Math.max(0,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)))
  return Math.hypot(x-u-t*dx,z-v-t*dz)<12.5
 }))
 const h=(x,z)=>elevation(m.site,x,z)
 for(let ring=0;ring<=80;ring++)for(let i=-ring;i<=ring;i++)for(const j of [-ring,ring]){
  const x=-32+i*5,z=-24+j*5
  if(Math.abs(x)>m.limit-10||Math.abs(z)>m.limit-10||obstacles.some(([u,v,r])=>Math.hypot(u-x,v-z)<r+10)||atLine(x,z))continue
  if(!landingProbe(m.site,x,z,h,[],6).hazard)return {x,z,yaw:0}
 }
 return null
}
function reserve(o,id,n){
 // The settlement depot has already packed these parts. The slag bank
 // has already been written out of the factory's balance in full.
 const surplus=o.growth?.surplus
 if(surplus?.[id]){
  const q=Math.min(n,surplus[id])
  surplus[id]-=q;n-=q
  meter(o,{[id]:q},{})
 }
 if(id==='slag')for(const src of nodes(o)){
  const q=Math.min(n,slagBank(src))
  if(q>0){src.b.released.slag-=q;n-=q}
 }
 for(const src of nodes(o)){
  if(!eligible(src)||n<=1e-8)continue
  if(stock(o,src.id,id)<=0)continue
  const q=-transfer(o,src.id,id,-n)
  if(q){
   n-=q
   meter(o,{[id]:q},{})
   converted(o,src.b,{[id]:q},{})
  }
 }
}
function cargo(key){
 const seller=key.startsWith('sell:'),id=seller?key.slice(5):key,{n,kg,price,glyph}=(seller?exportLots:offers)[id]
 return {id,n,kg,price,glyph}
}
export function marketBook(o,ids=o?.market?.basket||[]){
 const blocked=marketHold(o,ids)
 if(blocked)return blocked
 const m=marketState(o),b=receiving(o),mat=b?null:findMat(o)
 if(!b&&!mat)return 'Clear a level courier site near camp'
 const q=quote(o,ids),items=q.inbound.map(cargo),exports=q.outbound.map(cargo)
 // No mutation to credit or goods until every bay clears validation.
 for(const load of exports)reserve(o,load.id,load.n)
 wallet(o).credits-=q.charge
 m.spent+=q.charge
 const due=Math.max(o.t+marketLimits(o).seconds,(o.supply?.flight?.arrival??-50)+50)
 const arrival=clearApproach(o,due)
 m.flight={items,exports,kg:q.kg,sent:q.sent,charge:q.charge,payout:q.payout,arrival,port:b?.id||'',
  number:++m.flights,unloaded:false,paid:false}
 if(arrival>due)m.flight.deferred=true
 if(mat){o.camp.courier=mat;o.layout.rev++}
 m.basket=[]
 signal(o,'Tern booked',q.kg+' kg inbound · '+q.sent+' kg for collection · '+q.charge+' cr paid','build')
 return ''
}
export function marketOrder(o,str){
 if(!o?.growth&&!o?.visit)return 'Wait for first morning'
 const m=marketState(o),[,op,id]=str.split('.')
 if(op==='book')return marketBook(o)||'Booked · watch the approach at the landing site'
 if(op==='sample'){
  if(m.scan)return 'Instrument busy'
  m.scan=o.t+60
  return 'Recording a soil spectrum · 4 cr in one minute'
 }
 if(op==='remove'){
  const i=Number(id)
  if(Number.isSafeInteger(i)&&i>=0&&i<m.basket.length)m.basket.splice(i,1)
  return 'Manifest updated'
 }
 if(op==='add'||op==='sell'){
  const key=op==='sell'?'sell:'+id:id
  const why=marketHold(o,[...m.basket,key],true)
  if(why)return why
  m.basket.push(key)
  return 'Added to '+(op==='sell'?'return load':'inbound manifest')
 }
 return 'Check the manifest'
}
function deliver(o,f,a){
 const {id,n}=a,tab=offers[id].tab
 if(tab==='machines')o.growth.crates[id]=(o.growth.crates[id]||0)+n
 else if(tab==='people'||tab==='fleet'){
  const hold=receiveArrival(o,id)
  if(hold)return hold
 }else if(id==='reels')o.factory.reels+=n
 else if(id==='ice')o.life.ice+=n
 else if(id==='food'){
  o.life.food+=n
  o.life.rations++
  if(o.growth)o.growth.mealsReceived=true
 }else if(id==='stores')o.emergency+=n
 else if(o.growth)o.growth.stock[id]=(o.growth.stock[id]||0)+n
 else {
  if(roomFor(o,f.port,id)<n)return 'Landing rack filled'
  transfer(o,f.port,id,n)
 }
 const imports=o.factory.imported??={}
 imports[id]=(imports[id]||0)+n
 const m=o.market
 m.delivered++;m.kg+=a.kg;m.bought[id]=(m.bought[id]||0)+n
 return ''
}
export function marketStep(o){
 const m=o.market
 if(!m)return
 if(m.scan&&o.t+1e-7>=m.scan){
  m.scan=0;m.samples++;wallet(o).credits+=4;m.revenue+=4
  signal(o,'Spectrum received','4 cr for the field report.','stamp')
 }
 const f=m.flight
 if(!f)return
 const t=o.t-f.arrival+1e-7
 if(t>=-22&&!f.approach){
  f.approach=true
  signal(o,'Tern on approach',f.kg+' kg arriving · '+f.sent+' kg reserved for return','linkbot')
 }
 if(t>=0&&!f.down){f.down=true;ternDust(o,f.port);signal(o,'Touchdown','Cargo table deploying','touchdown')}
 if(t>=12&&!f.unloaded){
  f.unloaded=true
  const notes=[]
  // If a bunk or parking place disappeared during transit, the payload
  // remains aboard. Credit only that bay, leaving the other bays intact.
  for(const a of f.items){
   const reason=deliver(o,f,a)
   if(!reason)notes.push(offers[a.id].name)
   else{
    a.returned=true
    wallet(o).credits+=a.price;m.spent-=a.price
    notes.push(reason+' · '+a.price+' cr returned')
   }
  }
  if(notes.length)signal(o,'Tern unloaded',notes.join(' · '))
 }
 if(f.exports.length&&t>=26&&!f.paid){
  f.paid=true;wallet(o).credits+=f.payout;m.revenue+=f.payout
  for(const a of f.exports)m.sold[a.id]=(m.sold[a.id]||0)+a.n
  signal(o,'Return freight lifted',f.sent+' kg exported · '+f.payout+' cr received','stamp')
 }
 if(t>=(f.exports.length?40:28)){
  const loads=f.items.filter(a=>!a.returned)
  m.history.unshift({t:o.t,number:f.number,kg:loads.reduce((v,a)=>v+a.kg,0),sent:f.sent,
   paid:loads.reduce((v,a)=>v+a.price,0),earned:f.payout})
  m.history.length=Math.min(m.history.length,6)
  m.flight=null
  if(o.camp?.courier){delete o.camp.courier;o.layout.rev++}
 }
}
export function checkMarket(o){
 const m=o.market
 const bad=()=>{throw Error('Invalid Earth manifest')}
 if(!m){if(o.camp?.courier)bad();return}
 const nat=n=>Number.isSafeInteger(n)&&n>=0
 if((!o.growth&&!o.visit)||!Array.isArray(m.basket)||m.basket.length>6||!m.basket.every(validId)||
    ![m.credits,m.samples,m.delivered,m.spent,m.revenue,m.flights,m.kg].every(nat)||
    !Number.isFinite(m.scan)||m.scan<0||!Array.isArray(m.history)||m.history.length>6)bad()
 for(const r of m.history)if(!r||!Number.isFinite(r.t)||![r.number,r.kg,r.sent,r.paid,r.earned].every(nat))bad()
 for(const [bag,valid] of [[m.bought,offers],[m.sold,exportLots]]){
  if(!bag||typeof bag!=='object'||Array.isArray(bag)||Object.entries(bag).some(([k,n])=>!Object.hasOwn(valid,k)||!Number.isFinite(n)||n<0))bad()
 }
 const f=m.flight,mat=o.camp?.courier
 if(mat&&(!f||f.port||!Number.isFinite(mat.x+mat.z)||mat.yaw!==0||Math.max(Math.abs(mat.x),Math.abs(mat.z))>o.moon.limit))bad()
 if(!f)return
 if(!mat&&(!f.port||receiving(o,f.port)?.id!==f.port))bad()
 const {kg,bays}=mat?courier:freighter
 if(!Number.isFinite(f.arrival)||!Array.isArray(f.items)||!Array.isArray(f.exports)||
    f.number!==m.flights||!f.items.length&&!f.exports.length||f.items.length>bays||f.exports.length>bays||
    f.kg>kg||f.sent>kg||typeof f.paid!=='boolean'||typeof f.unloaded!=='boolean')bad()
 const ids=[]
 for(const [items,table,prefix] of [[f.items,offers,''],[f.exports,exportLots,'sell:']]){
  for(const a of items){
   if(!a||!Object.hasOwn(table,a.id)||!['n','kg','price','glyph'].every(k=>a[k]===table[a.id][k]))bad()
   if(!prefix&&!o.growth&&!visitParts.includes(a.id))bad()
   ids.push(prefix+a.id)
  }
 }
 const bill=quote(o,ids)
 if(['kg','sent','charge','payout'].some(key=>bill[key]!==f[key]))bad()
}
