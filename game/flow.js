import {conveyorGroups,advanceLane,entryClear} from './shared-lane.js'
// Stores have exactly one address. Quantities are kg or litres, except
// discrete shop goods. The original ledger fields are the contents of
// three named stores so existing orders cannot spend goods in transit.
import {sent,intake} from './tracer.js'
import {blendSoil} from './ore.js'
import {catalogue,allBuildings,initLayout} from './layout.js'
import {online,refreshCircuit} from './circuits.js'
import {studies,fluids,solidItems,discrete,recipePorts,researchInputs} from './recipes.js'
import {network} from './works.js'
import {chargeLine,repay} from './factory-cost.js'
import {fitLine,fitNetwork} from './elevation.js'
const whole=new Set(discrete)
const liquid=new Set(fluids)
const solids=solidItems
const shop=['metal','frames','kits','drives','blanks',...solids.filter(k=>!['ice','soil','metal','frames','kits','drives','blanks','slag','iron','concentrate'].includes(k))]
const assayPorts=[[...researchInputs,'soil'],[]]
const labNeed=(b,item)=>b.assaying&&item==='soil'?1:studies[b.study]?.need[item]||0
const io={
 hub:[['ice','water','oxygen','propellant'],['ice','water','oxygen','propellant','electronics','seals']],
 cut:[[],['metal','slag','oxygen']],miner:[[],['ice']],belt:[solids,solids],
 pipe:[ [...liquid],[...liquid] ],bench:[shop,shop],
 warehouse:[solids,solids],rack:[solids,solids],pad:[['propellant',...solids],[...solids,'propellant','water']],
 assembly:recipePorts('assembly'),thermal:[['ice'],['water']],lab:[researchInputs,[]],
 plant:recipePorts('plant'),smelter:recipePorts('smelter'),refinery:recipePorts('refinery'),
 fuelTank:[fluids,fluids]
}
const cache=new WeakMap(),empty=[]
export const links=o=>o?.flow?.links||empty
function graph(o){
 const f=o.flow,l=o.layout
 let g=cache.get(o)
 const districts=o.moon&&o.region?.districts
 let fieldCount=0
 if(districts)for(let i=0;i<districts.length;i++)fieldCount+=districts[i].built
 if(g&&g.fieldCount===fieldCount&&g.f===f&&g.rev===f?.rev&&g.build===l?.rev&&g.n===o.buildings.length)return g
 const list=o.moon?[]:[{id:'hub',kind:'hub',name:'Hab 01',x:12,z:0,w:9,d:6,yaw:0},{id:'cut',kind:'cut',name:'West mill',x:-55,z:-3,w:5,d:4,yaw:0}]
 const starter={}
 for(const b of allBuildings(o)){
  if(b.kind==='well'||!o.moon&&(b.field!=null||b.kind.startsWith('field')))continue
  const {name,w,d}=catalogue[b.kind]
  if(b.starter)starter[b.kind]??=b
  list.push({id:b.id,kind:b.kind,name,x:b.x,z:b.z,yaw:b.yaw,w,d,b,assay:b.kind==='lab'&&!!o.moon})
 }
 // Shipped district skids expose the same power tap as placed ones.
 // Their private material bins stay entirely in the district ledger.
 if(districts)for(const d of districts)for(const a of d.items){
  if(a.placed||a.kind!=='solar'||a.state==='planned')continue
  const kind='fieldSolar',b={id:a.id,kind,skid:a,nightReserve:a.nightReserve,gridPriority:a.gridPriority,field:d.index,x:a.x,z:a.z,yaw:a.yaw,storage:{}}
  const {name,w,d:depth}=catalogue[kind]
  list.push({...b,name,w,d:depth,b})
 }
 const by=new Map(list.map(n=>[n.id,n])),adj=new Map(list.map(n=>[n.id,[]]))
 for(const line of links(o)){
  adj.get(line.from)?.push(line);adj.get(line.to)?.push(line)
 }
 const live=new Set(),islands=[],bus=new Map()
 // A lunar outpost has no invisible home bus. Every independent component
 // can be lit from either end but it cannot borrow power across a gap.
 if(o.moon){
  for(const n of list){
   if(bus.has(n.id))continue
   const circuit={nodes:[]},ids=new Set([n.id])
   islands.push(circuit)
   for(const id of ids){
    bus.set(id,circuit)
    circuit.nodes.push(by.get(id).b)
    for(const e of adj.get(id))if(e.mode==='power'&&!e.paused)ids.add(id===e.from?e.to:e.from)
   }
   const supply=circuit.nodes.filter(b=>['solar','farm','reactor','tower','cell','battery'].includes(b.kind))
   circuit.feed=supply[0]?.id||''
   circuit.isolated=supply.length>0&&supply.every(b=>b.gridOff)
   if(supply.length&&!circuit.isolated)for(const id of ids)live.add(id)
  }
 }else{
  live.add('hub')
  for(const id of live)for(const e of adj.get(id)||empty)if(e.mode==='power'&&!e.paused)live.add(id===e.from?e.to:e.from)
 }
 g={lanes:conveyorGroups(links(o)),fieldCount,islands,bus,list,by,adj,live,starter,f,rev:f?.rev,build:l?.rev,n:o.buildings.length}
 if(o.moon){
  // Resolve motor endpoints once per wiring change. Poll their current
  // heat and demand each physics tick, even between material exchanges.
  g.drives=[]
  for(const e of links(o))if(e.mode!=='power')g.drives.push({
   e,u:by.get(e.from)?.b,v:by.get(e.to)?.b,a:bus.get(e.from),b:bus.get(e.to)
  })
  g.home=list.find(n=>n.kind==='home')?.b
  g.firstSource=by.get(islands.find(c=>c.feed)?.feed)?.b
 }
 cache.set(o,g)
 return g
}
// Power dispatch snapshots the topology once per physics tick.
export const circuitPlan=o=>graph(o)
export const circuits=o=>graph(o).islands
export const busOf=(o,id)=>graph(o).bus.get(id)
export const nodes=o=>o?graph(o).list:empty
export const attached=(o,id)=>graph(o).adj.get(id)||empty
export const powered=(o,id)=>!o.flow||graph(o).live.has(id)
export const starterOn=(o,kind)=>!o.flow||powered(o,graph(o).starter[kind]?.id)
export function ports(n){
 const c=catalogue[n.kind]||n,ang=n.yaw||0,out=[]
 const add=(mode,side,items,u,v,rise)=>out.push({mode,side,items,node:n.id,x:n.x+u*Math.cos(ang)+v*Math.sin(ang),z:n.z-u*Math.sin(ang)+v*Math.cos(ang),rise})
 const spec=n.field!=null||n.b?.field!=null?[[],[]]:n.assay?assayPorts:io[n.kind]||[c.inputs||[],c.outputs||[]]
 for(let i=0;i<2;i++)for(const mode of ['belt','pipe']){
  const items=spec[i].filter(v=>mode==='pipe'?liquid.has(v):solids.includes(v))
  if(items.length)add(mode,i?'out':'in',items,(i?1:-1)*c.w*.5,mode==='pipe'?-.2*c.d:0,mode==='pipe'?.75:1.02)
 }
 if(n.kind!=='well')add('power','both',['power'],0,c.d*.5,.32)
 return out
}
function store(o,n,k){
 if(n.kind==='hub')return [o,({ice:'raw',propellant:'fuel'})[k]||k]
 if(n.kind==='cut')return [o,({metal:'ingots',oxygen:'cutOxygen'})[k]||k]
 if(n.kind==='bench'&&n.b.starter){
  if(!['metal','frames','kits','blanks','drives'].includes(k))return [n.b.storage,k]
  if(k==='drives'||k==='blanks')return [o.line||n.b.storage,k]
  return [o,({kits:'parts',frames:'components'})[k]||k]
 }
 return [n.b.storage,k]
}
export function stock(o,id,k){
 const n=graph(o).by.get(id)
 if(!n||n.kind==='cut'&&!io.cut[1].includes(k)||n.kind==='hub'&&!io.hub[1].includes(k))return 0
 const [a,key]=store(o,n,k)
 return a[key]||0
}
const cap={...Object.fromEntries(discrete.map(k=>[k,12])),concentrate:100,iron:80,slag:800,hydrogen:10,metal:8,soil:1600,frames:6,kits:20,propellant:18,oxygen:.16,water:6,blanks:12,drives:8,ice:5.4}
export function roomFor(o,id,k){
 const n=graph(o).by.get(id)
 if(!n||n.kind==='cut'&&!io.cut[1].includes(k)||n.kind==='hub'&&!io.hub[1].includes(k))return 0
 const max=n.kind==='hub'?(k==='ice'?16.2-[o,o.second].reduce((t,v)=>t+(v?.freight?v.pending||2.7:0),0):k==='water'?o.waterCap:k==='oxygen'?.2:18):
 n.kind==='home'||n.kind==='annex'&&o.moon?k==='water'?12:3.6:
 n.kind==='greenhouse'?.36:n.kind==='port'?48:
 n.kind==='fuelTank'?(k==='propellant'?72:k==='hydrogen'?24:192):
 n.kind==='warehouse'?k==='ice'?16.2:k==='soil'||k==='slag'?3200:80:
 n.kind==='pad'?(k==='propellant'?900:48):n.kind==='lab'?48:n.kind==='smelter'&&k==='oxygen'?480:n.kind==='pipe'?256:
 n.kind==='refinery'&&k==='oxygen'?18:n.kind==='belt'&&k==='slag'?320:
 n.kind==='rack'&&whole.has(k)?32:
 n.kind==='miner'?.225:n.kind==='plant'&&k==='ice'?.45:n.kind==='refinery'&&k==='ice'?3.6:cap[k]||0
 return Math.max(0,max-stock(o,id,k))
}
export function transfer(o,id,k,q,grade){
 const n=graph(o).by.get(id)
 if(!n||!Number.isFinite(q)||n.kind==='cut'&&!io.cut[1].includes(k)||n.kind==='hub'&&!io.hub[1].includes(k))return 0
 const [a,key]=store(o,n,k),v=a[key]||0
 let d=q>0?Math.min(q,roomFor(o,id,k)):Math.max(-v,q)
 if(whole.has(k))d=Math.trunc(d)
 if(k==='soil'&&n.b)blendSoil(o,n.b,v,d,grade)
 a[key]=v+d
 return d
}
export function pathOf(o,e){
 const g=graph(o),port=(id,side)=>ports(g.by.get(id)).find(p=>p.mode===e.mode&&p.side!==side)
 const a=port(e.from,'in'),b=port(e.to,'out')
 return [[a.x,a.z],...e.points,[b.x,b.z]]
}
export function connect(o,from,to,mode,item='',tier=1,points=[],dry=false,syncing=false){
 if(!o.flow)initFlow(o)
 const g=graph(o),a=g.by.get(from),b=g.by.get(to)
 if(!a||!b||a===b)return 'Choose another machine'
 const src=ports(a).find(p=>p.mode===mode&&p.side!=='in'),dst=ports(b).find(p=>p.mode===mode&&p.side!=='out')
 if(!src||!dst)return 'Match an outlet with an inlet'
 item||=src.items.find(k=>dst.items.includes(k))
 if(!src.items.includes(item)||!dst.items.includes(item))return 'These ports carry different goods'
 if(![1,2,3].includes(tier)||!Array.isArray(points)||points.length>32||points.some(p=>!Array.isArray(p)||![2,3].includes(p.length)||!p.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=(i===2?64:o.moon?.limit||512))))return 'Invalid route'
 if(attached(o,from).some(e=>e.mode===mode&&e.item===item&&(e.to===to||mode==='power'&&e.from===to)))return 'Already linked'
 if(dry)return chargeLine(o,{mode},tier,0,true)
 const f=o.flow,e={id:'L'+f.next++,from,to,mode,item,tier,points:points.map(p=>[...p]),paused:false,packets:[],length:0,rate:0,why:'Ready',sent:0,delivered:0}
 const path=pathOf(o,e)
 for(let i=1;i<path.length;i++)e.length+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1])
 e.length=Math.max(.2,e.length)
 const problem=fitLine(o,e)
 if(problem){f.next--;return problem}
 const fee=syncing?'':chargeLine(o,e,tier)
 if(fee){f.next--;return fee}
 f.links.push(e);f.rev++
 if(f.breaks)f.breaks=f.breaks.filter(d=>{
  if(d.item!==item||!(d.from===from&&d.to===to||mode==='power'&&d.to===from&&d.from===to))return true
  // A rebuilt line has a fresh ID. Keep the visit's lesson and ride
  // attached to the physical connection when the player restores it.
  if(o.visit)for(const key of ['feeder','trunk'])if(o.visit[key]===d.id)o.visit[key]=e.id
  return false
 })
 if(mode==='power'&&!syncing&&!o.moon){
  const unit=from==='hub'?b.b:to==='hub'?a.b:null
  const was=unit&&online(unit)
  if(unit?.dc!==undefined){
   e.dc=true
   unit.dc=(from==='hub'?e.points.slice().reverse():e.points).map(p=>p.slice())
   unit.dcOpen=false
   if(unit.previous?.k==='dc')delete unit.previous
  }
  refreshCircuit(o,unit,was)
 }
 return ''
}
function refund(o,e){
 const n=graph(o).by.get(e.from)
 if(n&&e.packets.length){
  const [a,k]=store(o,n,e.item)
  if(!o.moon||e.item!=='soil')a[k]=(a[k]||0)+e.packets.reduce((r,p)=>r+p.qty,0)
  else for(const p of e.packets){
   blendSoil(o,n.b,a[k]||0,p.qty,p.grade)
   a[k]=(a[k]||0)+p.qty
  }
 }
 e.packets=[]
}
// The service switch holds cargo by choice. A cut (including the mine
// feeder exercise) still needs attention. Earlier belts used Pause too.
export const heldFreight=e=>e.paused&&(e.mode==='belt'&&e.held!==false||e.mode==='pipe'&&e.held)
export function editLink(o,id,cmd,operator=false){
 const f=o.flow,e=links(o).find(l=>l.id===id)
 if(cmd==='mend'){
  const old=f.breaks?.find(l=>l.id===id)
  if(!old)return 'Line already changed'
  const err=connect(o,old.from,old.to,old.mode,old.item,old.tier,old.points)
  if(!err&&old.priority)editLink(o,links(o).at(-1).id,'priority')
  return err
 }
 if(!e)return 'Line missing'
 const unit=e.dc?graph(o).by.get(e.from==='hub'?e.to:e.from)?.b:null
 const was=unit&&online(unit)
 if(cmd==='toggle'){
  e.paused=!e.paused;delete e.breaker
  if(e.paused&&e.mode!=='power')e.held=operator
  else delete e.held
 }
 else if(cmd==='priority'&&e.mode!=='power'&&o.moon){e.priority=!e.priority;e.turns=0}
 else if(cmd==='upgrade'&&e.tier<3&&e.mode!=='power'){
  const err=chargeLine(o,e,e.tier+1,e.tier)
  if(err)return err
  e.tier++
 }
 else if(cmd==='remove'){
  if(e.receipt&&!e.remount){repay(o,e.receipt);delete e.receipt}
  refund(o,e);f.links.splice(f.links.indexOf(e),1)
  // Keep a repair point for commissioned lunar cables and empty inlets,
  // excluding provisional couplers removed before the first exchange.
  if(e.sent>0||o.moon&&e.why!=='Ready'){
   const cuts=f.breaks??=[]
   cuts.push({id:e.id,from:e.from,to:e.to,mode:e.mode,item:e.item,tier:e.tier,points:e.points,...(e.priority&&{priority:true})})
   if(cuts.length>64)cuts.shift()
  }
 }
 else return 'No further upgrade'
 f.rev++
 if(e.mode==='power'&&!o.moon){
  if(unit){
   if(cmd==='remove')unit.dc=null
   unit.dcOpen=cmd!=='remove'&&e.paused
   if(unit.previous?.k==='dc')delete unit.previous
  }
  refreshCircuit(o,unit,was)
 }
 return ''
}
// Released DC couplings retain the plotted cable. A removed cable has no
// edge at all. The original cable editor and the free routing tool use
// the same edge, including its intermediate stakes.
export function syncCable(o,b){
 if(!o.flow||o.moon||b.dc===undefined)return
 const old=attached(o,b.id).find(e=>e.dc)
 if(old)o.flow.links.splice(o.flow.links.indexOf(old),1)
 o.flow.rev++
 if(b.dc&&!connect(o,b.id,'hub','power','power',1,b.dc,false,true)){
  const e=links(o).at(-1)
  e.dc=true;e.paused=!!b.dcOpen
 }
}
export function initFlow(o,legacy=false){
 if(!o)return
 const upgrade=!o.factory
 if(upgrade){
  const l=network(o),store=o.layout?.items.find(b=>b.starter&&b.kind==='bench')?.storage
  for(const k of ['blanks','drives'])if(store?.[k]){l[k]+=store[k];delete store[k]}
 }
 o.factory??={version:1,reels:12,made:{},research:{},used:{},samples:[],time:0,installed:{},imported:{}}
 if(o.flow){
  if(upgrade){convertCells(o);o.factory.preRoutes=true;fitNetwork(o)}
  return
 }
 initLayout(o)
 o.factory.installing=true
 const f=o.flow={rev:1,next:1,links:[],tick:0,turn:0}
 const l=nodes(o),bench=graph(o).starter.bench?.id
 for(const n of l)if(n.b){
  const b=n.b
  if(legacy){
   if(n.kind==='miner'&&b.storage.ice)b.storage.ice*=.045
   if(b.storage.gas){b.storage.oxygen=b.storage.gas;delete b.storage.gas}
   if(n.kind==='drill'&&o.layout.soil){b.storage.soil=(b.storage.soil||0)+o.layout.soil;o.layout.soil=0}
  }
  if(b.dc!==undefined)syncCable(o,b)
  else connect(o,n.id,'hub','power')
 }
 if(legacy){
  for(const n of l)if(n.b&&!n.b.starter)commission(o,n.b,true)
  const line=o.line,cell=l.find(n=>n.kind==='assembly')?.b,tank=l.find(n=>n.kind==='tank')?.b
  if(line?.water&&tank){tank.storage.water=(tank.storage.water||0)+line.water;line.water=0}
  if(line?.batch&&cell){
   // Unpack paid feed, preserving the work fraction for this cell.
   const {id,u}=line.batch,k=id==='split'?'metal':'blanks'
   cell.storage[k]=(cell.storage[k]||0)+(id==='drive'?2:1)
   cell.progress=u;line.batch=null
  }
  if(line?.blanks&&cell){cell.storage.blanks=(cell.storage.blanks||0)+line.blanks;line.blanks=0}
  if(o.line?.belt&&bench){
   if(o.line.load){o.ingots++;o.line.load=null}
   if(!connect(o,'cut',bench,'belt','metal',o.line.boost?2:1))links(o).at(-1).paused=o.line.rolling===false
   o.line.belt=false
  }
  f.migrated=f.links.length
  convertCells(o)
 }
 delete o.factory.installing
}
function convertCells(o){
 for(const b of o.layout.items)if(b.kind==='assembly'){
  b.recipe=o.line?.product==='split'?'split':o.line?.product==='kits'?'autoKits':'autoDrive'
  b.off=!o.line?.run
 }
 o.factory.converted=true
}
function commission(o,b,legacy){
 const g=graph(o),id=b.id,bench=g.starter.bench?.id
 const of=kind=>g.list.filter(n=>n.kind===kind&&!n.b?.starter)
 const into=(dst,goods,src=id)=>connect(o,src,dst,liquid.has(goods)?'pipe':'belt',goods)
 switch(b.kind){
  case 'refinery':into(id,'ice','hub');into('hub','propellant');break
  case 'cell':case 'pad':into(id,'propellant','hub');break
  case 'tank':case 'thermal':into(id,'ice','hub');into('hub','water');break
  case 'assembly':if(!legacy)break;into(id,'metal',bench);for(const k of ['drives','kits'])into(bench,k);break
  case 'bench':into(bench,'kits');break
  case 'press':into(bench,'frames');if(legacy&&!of('smelter').length)into(id,'metal',bench);break
 }
 if(!legacy)return
 const join=(k,item,alt)=>{const to=of(k);if(to.length)into(to[of(b.kind).findIndex(n=>n.id===id)%to.length].id,item);else if(alt)into(alt,item)}
 switch(b.kind){
  case 'miner':join('belt','ice','hub');break
  case 'belt':into('hub','ice');break
  case 'drill':join('smelter','soil');break
  case 'smelter':join('press','metal',bench);break
  case 'plant':into(id,'ice','hub');join('pipe','oxygen','hub');break
  case 'pipe':into('hub','oxygen');break
 }
}
export function attachBuilding(s,b){
 const o=s.o
 if(!o.flow)return
 o.factory.installing=true
 try{couple(s,b)}finally{delete o.factory.installing}
 fitNetwork(o,b)
}
function couple(s,b){
 const o=s.o
 if(!o.flow)return
 o.flow.rev++
 if(b.savedLines){
  for(const e of b.savedLines)if(graph(o).by.has(e.from)&&graph(o).by.has(e.to)&&!links(o).some(l=>l.id===e.id))o.flow.links.push(e)
  delete b.savedLines;o.flow.rev++;refreshCircuit(o);return
 }
 const g=graph(o),n=g.by.get(b.id)
 if(!n)return
 if(o.moon){
  if(b.dc!==undefined)b.busOnly=true
  // On a paid site every new cable or conveyor needs a reviewed quote.
  // The pilot can still place a line between adjacent sockets.
  if(o.growth)return
  const near=g.list.filter(v=>v!==n&&v.b).map(v=>[Math.hypot(v.x-n.x,v.z-n.z),v.id]).sort((a,b)=>a[0]-b[0])[0]
  if(near?.[0]<=10)connect(o,n.id,near[1],'power')
 }else if(b.dc!==undefined)syncCable(o,b)
 else if(s.story||Math.hypot(n.x-12,n.z)<12)connect(o,n.id,'hub','power')
 else{
  const near=g.list.filter(v=>v.b&&v!==n&&g.live.has(v.id)).map(v=>[Math.hypot(v.x-n.x,v.z-n.z),v.id]).sort((a,b)=>a[0]-b[0])[0]
  if(near?.[0]<=10)connect(o,n.id,near[1],'power')
 }
 if(s.story)commission(o,b,false)
 // Automatic couplers only bridge a small physical gap. Tap a passing
 // belt at the projection of the new inlet, preserving upstream bends.
 if(!b.starter&&(o.moon||b.dc===undefined))for(const p of ports(n)){
  if(p.mode==='power')continue
  let best=2.25,mate
  for(const v of g.list){
   if(n===v||v.b?.starter||Math.hypot(n.x-v.x,n.z-v.z)>20)continue
   for(const q of ports(v)){
    if(p.mode!==q.mode||p.side===q.side||!p.items.some(k=>q.items.includes(k)))continue
    const d=Math.hypot(p.x-q.x,p.z-q.z)
    if(d<best){mate=v.id;best=d}
   }
  }
  if(mate){if(p.side==='in')connect(o,mate,n.id,p.mode);else connect(o,n.id,mate,p.mode);continue}
  if(p.mode!=='belt'||p.side!=='in')continue
  let tap,dist=3.5
  for(const e of links(o)){
   if(e.mode!=='belt'||e.from===b.id||e.to===b.id||!p.items.includes(e.item)||e.paused)continue
   const path=pathOf(o,e)
   for(let j=1;j<path.length;j++){
    const [x,z]=path[j-1],dx=path[j][0]-x,dz=path[j][1]-z
    const t=((p.x-x)*dx+(p.z-z)*dz)/(dx*dx+dz*dz||1)
    if(t<=0||t>=1)continue
    const u=x+dx*t,v=z+dz*t,d=Math.hypot(p.x-u,p.z-v)
    if(d<dist){dist=d;tap=[e.from,b.id,'belt',e.item,1,[...path.slice(1,j),[u,v]]]}
   }
  }
  if(tap)connect(o,...tap)
 }
}
export function removeLinks(o,b){
 if(!o.flow)return
 b.savedLines=attached(o,b.id).slice()
 for(const e of b.savedLines){e.remount=true;editLink(o,e.id,'remove');delete e.remount}
 if(o.flow.breaks)o.flow.breaks=o.flow.breaks.filter(e=>e.from!==b.id&&e.to!==b.id)
 o.flow.rev++
}
export function removalHold(o,b){
 if(!o.flow)return ''
 if(attached(o,b.id).some(e=>e.from===b.id&&e.packets.length))return 'Drain the outgoing line first'
 if(b.ship&&(b.ship.order||b.ship.truck||b.ship.progress||b.ship.building||b.ship.repeat))return 'Clear the flight deck first'
 if(b.proof>0)return 'Wait for the static fire to finish'
 // A folded expedition case retains its stores. In-flight cargo must still
 // clear the outgoing line before it can be detached.
 if(o.camp&&!o.life.morning&&b.caseId)return ''
 if(Object.values(b.storage).some(v=>v>1e-8))return 'Empty the machine before recycling'
 return ''
}
export const batchSize=item=>whole.has(item)?1:item==='soil'?40:item==='slag'?10:item==='oxygen'?2:item==='concentrate'||item==='iron'?2:item==='ice'?.045:item==='hydrogen'?.04:.12
export const lanespeed=e=>(e.mode==='pipe'?5.6:2.8)*(1<<(e.tier-1))
export const slots=e=>Math.max(1,Math.floor(e.length/1.1))
// Fixed 100 ms exchanges, independent of rendering. One dispatch per
// source/material and one receipt per inlet per tick. Dispatch follows
// receipt in a separate pass. A route always takes at least one tick.
export function stepFlow(o,dt,take=()=>1){
 const f=o.flow
 if(!f)return
 const g=graph(o)
 // Preserve motor energy between dispatch ticks. Meter at the same
 // fixed rate as the bus and move every motor by the paid duty fraction.
 if(o.moon){
  // If the topology changed during a step, dispatch still belongs to
  // the earlier grid. Resolve those endpoints by ID until the next tick.
  const cached=take.drives===g.drives
  for(const drive of g.drives){
   const e=drive.e
   if(e.paused)continue
   if(e.mode==='pipe'&&(drive.u?.frozen||drive.v?.frozen)){
    // Keep every parcel at its last good position. No pumping charge
    // accrues while a port is frozen and thawing cannot replay old work.
    e.paid=e.load=e.rate=0;e.why='Frozen port';continue
   }
   e.paid=(e.paid||0)+dt*(e.load?take(e.load,e.from,e.to,cached?drive:undefined):0)
  }
 }else f.drive=(f.drive||0)+dt*(f.demand?take(f.demand):1)
 f.tick+=dt
 if(f.tick<.1-1e-9)return
 f.tick=Math.max(0,f.tick-.1)
 const duty=Math.min(1,f.drive*10)
 f.drive=f.demand=0
 const list=f.links,N=list.length
 const seen=g.seen??=new Set()
 // A short, empty branch needs one motor tick to start. A long branch
 // with packets in flight must not steal its turn on every sparse arrival.
 const waking=g.waking??=new Set()
 waking.clear()
 seen.clear()
 for(let i=0;i<N;i++){
  const e=list[(i+f.turn)%N],{item,mode,from,to,packets:q}=e
  e.rate=0
  let power=duty
  if(o.moon&&mode!=='power'){if(!e.load)waking.add(e);power=Math.min(1,(e.paid||0)*10);e.paid=e.load=0}
  if(e.paused){e.why='Disconnected';continue}
  if(mode==='power'){e.why=g.live.has(from)?'Connected':'No power';e.rate=Number(e.why==='Connected');continue}
  const a=g.by.get(from),b=g.by.get(to)
  if(o.moon&&mode==='pipe'&&(a.b.frozen||b.b.frozen)){e.why='Frozen port';continue}
  if(!g.live.has(from)&&from!=='cut'||!g.live.has(to)&&to!=='cut'){e.why='No power';continue}
  // Stop feeding a lab as soon as its project is paid. In-flight parcels
  // still land, so switching studies can never make a parcel disappear.
  if(b.kind==='lab'&&!q.length&&stock(o,to,item)>=labNeed(b.b,item)){e.why='Project supplied';continue}
  if(a.kind==='tank'&&o.line?.mode==='fill'){e.why='Filling tank';continue}
  if(a.b?.off&&['belt','pipe'].includes(a.kind)||b.b?.off&&['belt','pipe'].includes(b.kind)){e.why='Switched off';continue}
  if(item==='propellant'&&from==='hub'&&!q.length&&(b.kind==='cell'||b.kind==='pad'&&(!b.b.ship?.order||b.b.ship.dispatch||o.fuel<=9))){e.why='Connected';continue}
  const idle='Waiting for '+item
  const count=slots(e)
  if(!q.length&&stock(o,from,item)<1e-10){e.why=idle;continue}
  const demand=(.12+e.length*.003)*e.tier
  if(o.moon)e.load=demand
  else f.demand+=demand
  const r=power
  if(!r){e.why='No power';continue}
  e.rate=r
  let u=1
  const du=r*.1*lanespeed(e)/e.length
  if(!g.lanes.members.has(e))for(const p of q){p.u=Math.min(u,p.u+du);u=Math.max(0,p.u-1/count)}
  e.why=q.length?'Moving':'Ready'
 }
 for(const lane of g.lanes.groups.values()){
  const e=lane[0]
  advanceLane(lane,slots(e),.1*lanespeed(e)/e.length)
 }
 // All leading packets are now at their paid positions. When several
 // arrive at once, take the next eligible feeder after the last receipt.
 for(const e of list){
  if(!e.rate||e.packets[0]?.u!==1)continue
  const {to,item}=e,key=to+item
  if(seen.has(key))continue
  seen.add(key)
  const incoming=attached(o,to)
  const start=incoming.findIndex(l=>l.id===f.receipts?.[key])
  for(let j=1;j<=incoming.length;j++){
   const e=incoming[(start+j)%incoming.length],q=e.packets
   if(e.to!==to||e.item!==item||!e.rate||q[0]?.u!==1)continue
   const qty=transfer(o,to,item,q[0].qty,q[0].grade)
   if(!qty){e.why='Full';continue}
   ;(f.receipts??={})[key]=e.id
   if(o.moon)intake(o,e,q[0],stock(o,to,item)-qty)
   e.delivered+=qty;q[0].qty-=qty
   if(q[0].qty<=0)q.shift()
   break
  }
 }
 // Each outlet keeps its own cursor. Unrelated lines cannot bias a split.
 for(let i=0;i<N;i++){
  const e=list[g.lanes.groups.size?(i+f.turn)%N:i]
  if(!e.rate||e.mode==='power'||e.why==='Full')continue
  const {item,from}=e,key=from+item
  if(seen.has('>'+key))continue
  const out=attached(o,from)
  let start=out.findIndex(l=>l.id===f.cursor?.[key])
  // A priority outlet gets a burst of at most three packets. A full
  // branch yields immediately. Never duplicate a packet or bank turns.
  const repeat=out[start]?.priority&&out[start].turns<3
  for(let j=repeat?0:1;j<=out.length;j++){
   const l=out[(start+j)%out.length]
   if(l.from!==from||l.item!==item||l.why==='Full'||l.packets.length>=slots(l)||l.packets.length&&l.packets.at(-1).u<1/slots(l)-1e-9)continue
   if(!entryClear(g.lanes.members.get(l),slots(l)))continue
   if(stock(o,from,item)<1e-10)break
   const dest=g.by.get(l.to)
   // A scheduled local hopper stages at most two departures. Leave
   // surplus fuel in the shared network for the orbital launch pad.
   if(o.moon&&l.to===o.kitePad&&(item==='ice'||item==='propellant')){
    // A player can order an orbital stack at the same pad. Staging
    // two cargo flights must never starve an accepted ship order.
    const ceiling=item==='ice'?2.4:Math.max(18,dest.b.ship?.order?.propellant||0)
    if(stock(o,l.to,item)+l.packets.reduce((a,p)=>a+p.qty,0)>=ceiling-1e-8)continue
   }
   if(dest.kind==='lab'&&stock(o,l.to,item)+l.packets.length>=labNeed(dest.b,item))continue
   if(!l.rate){
    if(waking.has(l)&&(l.load||l.why.startsWith('Waiting for ')))break
    continue
   }
   let size=dest.kind==='lab'&&item==='soil'?Math.min(1,1-stock(o,l.to,item)):batchSize(item)
   if(dest.kind==='pad'&&from==='hub'&&item==='propellant'){
    const pad=dest.b.ship
    if(!pad?.order||pad.dispatch)continue
    size=Math.min(size,o.fuel-9,pad.order.propellant-stock(o,l.to,item)-l.packets.reduce((a,p)=>a+p.qty,0))
    if(size<=1e-8)continue
   }
   // On a mixed trunk, never strand the next product behind a load
   // for an already-full bin. Count *all* its inbound consignments.
   if(g.lanes.members.has(l)){
    let open=roomFor(o,l.to,item)
    for(const leg of attached(o,l.to))if(leg.to===l.to&&leg.item===item)
     for(const p of leg.packets)open-=p.qty
    size=Math.min(size,open)
    if(size<(whole.has(item)?1:1e-8))continue
   }
   const qty=-transfer(o,from,item,-size)
   if(qty){
    if(l.priority)l.turns=j===0?l.turns+1:1
    l.sent+=qty;l.packets.push(o.moon&&item==='soil'?{u:0,qty,grade:g.by.get(from).b.soilGrade}:{u:0,qty});if(o.moon)sent(o,l,l.packets.at(-1));l.why='Moving';(f.cursor??={})[key]=l.id}
   break
  }
  seen.add('>'+key)
 }
 f.turn=(f.turn+1)%Math.max(1,N)
 for(const n of g.list)if(n.b&&!n.b.starter){
  const b=n.b
  b.samples=(b.samples||0)+1
  if(b.state==='waiting'||b.state==='power'||b.state==='full'){
   const counts=b.stalls??={}
   counts[b.why]=(counts[b.why]||0)+1
  }
 }
}
export function validateFlow(o){
 const f=o.flow
 if(!f)return
 if(!Array.isArray(f.links)||!Number.isSafeInteger(f.next)||!Number.isFinite(f.tick)||!Number.isInteger(f.turn)||f.turn<0)throw Error('Invalid network')
 const seen=new Set(),g=graph(o)
 if(f.shore!==undefined&&typeof f.shore!=='string')throw Error('Invalid service tap')
 if(o.moon)for(const {b} of g.list){
  if(b.gridPriority!==undefined&&!['vital','normal','spare'].includes(b.gridPriority)||
   b.gridOff!==undefined&&typeof b.gridOff!=='boolean'||b.nightReserve!==undefined&&typeof b.nightReserve!=='boolean'||
   b.derate!==undefined&&(!Number.isFinite(b.derate)||b.derate<0||b.derate>1)||
   b.transmission!==undefined&&(!Number.isFinite(b.transmission)||b.transmission<0||b.transmission>1)||
   b.gridAsk!==undefined&&(!Number.isFinite(b.gridAsk)||b.gridAsk<0)||
   b.gridFlex!==undefined&&(!Number.isFinite(b.gridFlex)||b.gridFlex<0)||
   b.gridDraw!==undefined&&(!Number.isFinite(b.gridDraw)||b.gridDraw<0))throw Error('Invalid electrical settings')
  if(b.soilGrade!==undefined&&(!Number.isFinite(b.soilGrade)||b.soilGrade<0||b.soilGrade>100))throw Error('Invalid soil blend')
  if((b.kind==='battery'||b.kind==='tower')&&b.charge!==undefined&&
     (!Number.isFinite(b.charge)||b.charge<0||b.charge>(b.kind==='tower'?8:6)))throw Error('Invalid battery')
 }
 for(const e of f.links){
  const a=g.by.get(e.from),b=g.by.get(e.to)
  if(e.breaker!==undefined&&(typeof e.breaker!=='boolean'||e.mode!=='power'))throw Error('Invalid breaker')
  if(e.priority!==undefined&&(typeof e.priority!=='boolean'||!Number.isInteger(e.turns)||e.turns<0||e.turns>3))throw Error('Invalid split')
  if(o.moon&&(!Number.isFinite(e.paid??0)||!Number.isFinite(e.load??0)||e.paid<0||e.load<0))throw Error('Invalid drive')
  if(!a||!b||a===b||!/^L\d+$/.test(e.id)||seen.has(e.id)||+e.id.slice(1)>=f.next||![1,2,3].includes(e.tier)||
    !ports(a).some(p=>p.mode===e.mode&&p.side!=='in'&&p.items.includes(e.item))||!ports(b).some(p=>p.mode===e.mode&&p.side!=='out'&&p.items.includes(e.item))||
    e.deck!==undefined&&(!Array.isArray(e.deck)||e.deck.length<2||e.deck.some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)))||
    !(e.length>0&&Number.isFinite(e.length))||!Array.isArray(e.points)||e.points.length>32||e.points.some(v=>!Array.isArray(v)||![2,3].includes(v.length)||!v.every((x,i)=>Number.isFinite(x)&&Math.abs(x)<=(i===2?64:o.moon?.limit||512)))||
    !Array.isArray(e.packets)||e.packets.some(p=>!(p.u>=0&&p.u<=1&&p.qty>0&&Number.isFinite(p.qty))||whole.has(e.item)&&!Number.isInteger(p.qty)||p.grade!==undefined&&(!Number.isFinite(p.grade)||p.grade<0||p.grade>100)))throw Error('Invalid line')
  seen.add(e.id)
 }
}
