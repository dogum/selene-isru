import {meter,captureGas} from './factory.js'
// Side ports on the landed equipment. The original feed has priority.
// Move a whole 45 g load across its boundary, never mirror a counter.
// Surplus work uses the same actuators, cycle clocks and grid as life
// support. In particular a busy electrolyser can't split twice in a tick.
import {nodes,attached,powered,roomFor,transfer} from './flow.js'
import {helm} from './helm.js'
import {connected,online} from './circuits.js'

const ice=.045,gas=.04,cache=new WeakMap()
function taps(o){
 const list=nodes(o)
 let t=cache.get(list)
 if(t)return t
 t={water:[]}
 for(const n of list){
  if(!n.b||!n.b.starter&&n.kind!=='water')continue
  const {id,kind,b}=n
  if(!['miner','belt','plant','pipe','water'].includes(kind))continue
  const lines=attached(o,id),input=kind==='pipe'?'oxygen':'ice'
  const output=kind==='plant'?'oxygen':kind==='water'?'water':input
  const src=lines.filter(e=>e.to===id&&e.item===input)
  const dst=lines.filter(e=>e.from===id&&e.item===output)
  const p={id,b,src,dst}
  if(kind==='water'){if(src.length||dst.length)t.water.push(p)}
  else{t[kind]=p;t.active||=!!(src.length||dst.length)}
 }
 cache.set(list,t)
 return t
}
const open=e=>!e.paused
const loaded=b=>(b.storage.ice||0)>=ice
function water(o,p,dt,take,spare){
 const {id,b,dst}=p,a=b.storage
 // An explicit outlet gets its own local product tank. With just an
 // intake, the existing hose still serves Hab 01 if it is latched.
 const routed=dst.length>0
 const outlet=routed?dst.some(open):connected(b,'pipe')
 const target=routed?id:'hub'
 b.kw=b.rate=0
 if(!routed&&outlet&&a.water>0&&powered(o,id))a.water-=transfer(o,'hub','water',Math.min(a.water,dt*.025))
 const busy=o.filterRate&&o.buildings.find(v=>v.kind==='water'&&online(v))===b
 const why=!powered(o,id)?'No power':busy?'Serving Hab 01':!outlet?'Connect water hose':
  !loaded(b)?'Needs ice':roomFor(o,target,'water')<ice?'Full':!spare?'Grid reserve':''
 if(!why){
  b.rate=take(3);b.kw=3*b.rate
  b.filter=(b.filter||0)+dt*b.rate/4.4
  if(b.filter>=1){
   b.filter--;a.ice-=ice;transfer(o,target,'water',ice)
   b.made=(b.made||0)+1;o.filtered++;meter(o,{ice},{water:ice})
  }
 }
 b.state=b.rate?'running':why==='Full'?'full':'waiting'
 b.why=b.rate?'Filtering':why||'No power'
}

export function starterFlow(s,dt,take=()=>1){
 const o=s.o
 if(!o?.flow||!o.crew)return
 const t=taps(o)
 if(!t.active&&!t.water.length)return
 const spare=!o.refuge&&(!o.shadow||o.policy==='industry')&&s.battery>s.cap*(o.policy==='shelter'?.85:.25)
 for(const p of t.water)water(o,p,dt,take,spare)
 if(!t.active)return
 const {miner,belt,plant,pipe}=t
 const live=p=>powered(o,p.id)&&p.dst.some(open)
 const room=()=>6-s.buffer-s.cargo.length
 // An input alone feeds the original conveyor or electrolyser. With
 // two custom ends a conveyor or pipe is a normal through-station.
 if(!belt.dst.length&&belt.src.some(open)&&powered(o,belt.id)&&loaded(belt.b)&&room()>0&&
     (!s.cargo.length||s.cargo.at(-1).x>=.84)){
  belt.b.storage.ice-=ice;s.cargo.push({x:0,id:s.feed++})
 }
 if(plant.src.some(open)&&powered(o,plant.id)&&loaded(plant.b)&&room()>0){
  plant.b.storage.ice-=ice;s.buffer++
 }
 if(pipe.src.some(open)&&!pipe.dst.length&&powered(o,pipe.id)&&pipe.b.storage.oxygen){
  const q=Math.min(pipe.b.storage.oxygen,Math.max(0,.16-s.tank))
  pipe.b.storage.oxygen-=q;s.tank+=q
 }
 // Never rob life support to fill an industrial outlet.
 if(!spare||o.airCall||o.waterCall)return
 const tapMine=live(miner)&&roomFor(o,miner.id,'ice')>=ice
 const tapBelt=!belt.src.length&&live(belt)&&roomFor(o,belt.id,'ice')>=ice
 const direct=live(plant)&&roomFor(o,plant.id,'oxygen')>=gas
 const returnLine=!pipe.src.length&&live(pipe)&&roomFor(o,pipe.id,'oxygen')>=gas
 const split=(direct||returnLine)&&powered(o,plant.id)
 const native=tapBelt||split&&!plant.src.length
 if((tapMine||native&&room()>0)&&!s.dig&&!helm(o,'miner')&&powered(o,miner.id)&&s.bin<5){
  s.dig=take(5.5);s.work+=dt*s.dig/2.37
  if(s.work>=1){s.work--;s.bin++;s.made++;meter(o,{},{ice})}
 }
 if(tapMine&&s.bin>0){s.bin--;transfer(o,miner.id,'ice',ice)}
 if(!s.belt&&s.cargo.length&&powered(o,belt.id)&&(native||belt.src.some(open))){
  s.belt=take(1)
  for(const q of s.cargo)q.x+=dt*s.belt
  if(s.cargo[0].x>=5.7){s.cargo.shift();s.buffer++}
 }
 if(tapBelt&&s.buffer>1){s.buffer--;transfer(o,belt.id,'ice',ice)}
 if(split&&!s.split&&s.buffer>1&&s.tank<.12){
  s.split=take(10.5)
  s.process=(s.process||0)+dt*s.split/3.18
  if(s.process>=1){s.process--;s.buffer--;s.processed++;s.tank+=gas;captureGas(o)}
 }
 if(s.tank>0&&(direct||returnLine)&&!s.flow){
  s.flow=take(.6)
  s.tank-=transfer(o,direct?plant.id:pipe.id,'oxygen',Math.min(s.tank,dt*s.flow*.025))
 }
}
