// Authoritative geometry and build transactions. Positions are metres in
// world space. Instance IDs survive sorting, demolition and save migration.
import {known} from './progression.js'
import {owns} from './vehicle-access.js'
import {startLife} from './life.js'
import {sealsPort} from './elevation.js'
import {campCheck,campAvailable,campPlaced,campRemoved} from './camp-kit.js'
import {shortage,pay,repay,buildingBill} from './factory-cost.js'
import {initFlow,attachBuilding,removeLinks,removalHold} from './flow.js'
import {fieldCheck,fieldHold,fieldLink} from './field-build.js'
import {online,wire} from './circuits.js'
import {reserved,onLane,schedule,design,certified} from './civil.js'
import {fresh as newGrid} from './authority.js'
import {newCell} from './night.js'
import {network} from './works.js'

function spec(name,icon,w,d,h,cost,frames,chapter,hint,inputs=[],outputs=[]){
 return {name,icon,w,d,h,cost,frames,chapter,hint,inputs,outputs}
}
export const catalogue={
 greenhouse:spec('Greenhouse','sun',7.2,5.2,4.1,2,1,2,'Hydroponic beds grow meals. Pipe water or fill the reservoir by hand.',['water','power'],['meals']),
 home:spec('Habitat','home',12,9,6.8,4,2,2,'Two bunks. Feed water and oxygen by pipe.',['water','oxygen','power'],['berths']),
 port:spec('Earth landing site','dispatch',16,16,2.8,4,2,5,'Tern brings Earth freight here. Belt imports into the works.', ['power'],['metal','kits','electronics','seals']),
 exchange:spec('Trade depot','ice',12,10,5,3,1,5,'Trade 1.2 kg of ice for two ingots. Trucks use the front berth.', ['ice','power'],['metal']),
 battery:spec('Storage skid','battery',3.4,2.6,2.1,2,0,2,'Stores 6 kWh. Arrives empty.',['power'],['power']),
 solar:spec('Solar wings','sun',9.4,2.7,5,2,0,2,'9 kW in sunlight. West holds light longer.',[],['power']),
 water:spec('Water station','drop',4,2.9,3.7,2,0,2,'Turns ice into drinking water.',['ice','power'],['water']),
 relay:spec('Survey relay','drone',3,2.2,7.3,1,0,2,'Links survey and field crews.',['power'],['link']),
 well:spec('Ice bore','ice',5.7,3.4,5.7,2,0,3,'Tap a surveyed deposit within 16 m.',[],['field ice']),
 miner:spec('Harvester','ice',9,4.2,4.8,3,0,4,'Cuts local ice into its hopper. Add a conveyor.',['power'],['ice loads']),
 belt:spec('Conveyor','lines',5.7,1.7,1.48,1,0,4,'Carries loads from harvesters to cold storage.',['ice loads','power'],['ice']),
 plant:spec('O₂ plant','drop',5.9,4.7,6.4,3,0,4,'Splits ice. Connect a return pipe.',['ice','power'],['oxygen']),
 pipe:spec('Return pipe','lines',5,.88,1.1,1,0,4,'Feeds oxygen from plants to homes.',['oxygen'],['hab air']),
 bench:spec('Workshop','build',5,4,3.7,2,0,4,'Prints construction kits.',['power'],['kits']),
 drill:spec('Regolith drill','grade',4.2,4,5.7,2,0,4,'Supplies local soil to smelters.',['power'],['soil']),
 smelter:spec('Smelter','grade',5,4.6,5,3,0,4,'Refines drilled soil into metal ingots.',['soil','power'],['metal']),
 press:spec('Frame press','build',4.4,3.8,3.3,2,0,4,'Presses one ingot into a frame.',['metal','power'],['frames']),
 refinery:spec('Propellant refinery','drop',7,3.8,6,2,1,5,'12 kW · 9 kg of ice per 50 kWh.',['ice','power'],['propellant']),
 pad:spec('Kite pad','dispatch',11.8,11.8,6.6,2,1,5,'Launch Kite or design an orbital ship.',['propellant','cargo'],['flight']),
 annex:spec('Crew annex','home',12.4,14,6,3,0,6,'Two berths and an extra water reserve.',['water','oxygen'],['berths']),
 cell:spec('Fuel cell','bolt',4,3.4,3,2,1,6,'6 kW backup from stored propellant.',['propellant'],['power','water']),
 tower:spec('Substation','bolt',8,4,5,2,0,6,'8 kWh buffer for generation.', ['power'],['power']),
 farm:spec('Solar farm','sun',7,17,6.8,3,1,6,'16 kW array. Feeds the substation.',[],['power']),
 reactor:spec('Surface fission','bolt',11,7,7,5,3,6,'Sealed 12 kW supply. Ramps over 40 s.',[],['power']),
 lab:spec('Research lab','build',5.8,4.5,4.6,1,0,5,'Choose a project and deliver its test materials.',['power'],[]),
 fuelTank:spec('Cryogenic tank','drop',5.6,4.5,5.6,2,1,5,'72 kg of propellant, with separate gas and water buffers.'),
 warehouse:spec('Warehouse','ice',4,4,5.4,3,0,4,'Adds 16.2 kg of cold storage.',['ice'],['ice']),
 assembly:spec('Assembly cell','build',3.7,3.6,4.1,2,0,4,'Set a local recipe and feed the inlet.',['metal','power'],['blanks','kits','drives']),
 tank:spec('Water main','drop',3.6,3.7,4,2,0,7,'Buffers drinking water from cold storage.',['ice'],['water']),
 rack:spec('Storage rack','ice',2.5,2.25,5.7,1,0,7,'Adds 5.4 kg of ice storage.',['ice'],['ice']),
 fieldSolar:spec('Field solar','sun',7.2,2.6,5,1,0,6,'19 kW with 9 kWh for a surveyed district.',[],['power']),
 fieldDrill:spec('Ice drill','grade',3.8,3.8,4,1,0,6,'Mines the local deposit within 40 m of a beacon.',['power','deposit'],['ice']),
 fieldPlant:spec('Field purifier','drop',5,3.9,4.4,1,0,6,'Makes tanker water from field ice.',['power','ice'],['water']),
 fieldTank:spec('Field tank','drop',4,4,4.6,1,0,6,'Stores 240 L for the tanker.',['water'],['water']),
 thermal:spec('Heat exchanger','sun',4,3,3,2,0,7,'Recovers heat to melt a trickle of ice.',['ice','heat'],['water'])
}
const utility=new Set(['solar','water','battery','relay','well'])
const fixed=[['miner',-12.7,0],['belt',-5.85,0],['plant',0,0],['pipe',5.5,0],['solar',-11,-12],['solar',2,-12],['bench',-9,18]]
const legacy=[['refinery',55,-30],['pad',58,-10],['annex',32,-54],['cell',46,-27],['tower',93,65],['farm',106,84],['reactor',138,60],['warehouse',-14,47],['assembly',-17.6,47],['tank',-10.4,47]]
const grid={tower:'hub',farm:'solar',reactor:'fission'},line={warehouse:'store',tank:'tank',assembly:'cell'}
function enrich(o,b,mobile=false){
 const c=catalogue[b.kind]
 b.id??='u'+o.layout.next++;b.mobile??=mobile;b.yaw??=0
 b.storage??={};b.inputs??=[...c.inputs];b.outputs??=[...c.outputs]
 b.paid??=[c.cost,c.frames];b.rate??=0
 return b
}
export function initLayout(o){
 if(!o)return
 if(!o.layout){
  const l=o.layout={version:1,next:1,items:[],rev:0,freeBuild:!!o.moon}
  if(o.moon)return l
  for(const [kind,x,z] of fixed)l.items.push(enrich(o,{kind,x,z,starter:true,paid:[0,0]}))
  for(let [kind,x,z] of legacy){
   if(!(grid[kind]?o.authority?.[grid[kind]]:line[kind]?o.line?.[line[kind]]:o[kind]))continue
   if(kind==='annex'&&o.west)x=-31
   l.items.push(enrich(o,{kind,x,z}))
  }
 }
 for(const b of o.buildings)if(!b.id)enrich(o,b)
 return o.layout
}
export const allBuildings=o=>o?[...(o.layout?.items||[]),...o.buildings]:[]
export const primary=(o,k)=>(utility.has(k)?o?.buildings:o?.layout?.items)?.find(b=>b.kind===k)
export const byId=(o,id)=>o?.layout?.items?.find(b=>b.id===id)||o?.buildings?.find(b=>b.id===id)
// Boots and the shoulder camera share these circles, including during an outpost jump.
export function placedObstacles(o){
 return o.layout.items.filter(b=>b.mobile&&b.field==null&&b.kind!=='annex').flatMap(b=>{
  const {w,d}=catalogue[b.kind],r=Math.min(w,d)*.46,n=Math.ceil(Math.max(w,d)/(2*r))
  const yaw=b.yaw+(w<d?Math.PI/2:0)
  return Array.from({length:n},(_,i)=>{
   const offset=n===1?0:(i/(n-1)-.5)*(Math.max(w,d)-2*r)
   return [b.x+Math.cos(yaw)*offset,b.z-Math.sin(yaw)*offset,r]
  })
 })
}
export const available=(s,k)=>!!s?.o&&Object.hasOwn(catalogue,k)&&known(s.o,k)&&(!s.o.camp||campAvailable(s.o,k))&&(!!s.o.moon||!['home','port','exchange','greenhouse'].includes(k))&&(!s.story||s.story.chapter>=catalogue[k].chapter)
const free=s=>!!(!s.story&&(s.sandbox||s.o.free)&&s.o.layout?.freeBuild)
const field=(o,p)=>o.sites.findIndex(f=>f.scanned&&Math.hypot(p.x-f.x,p.z-f.z)<=16)
const outside=(x,z)=>Math.max(Math.abs(x),Math.abs(z))>202
// Separating axes of the two yawed rectangles. Thin pipes can sit beside
// long wings without the large no-build circles used by the old planner.
export function overlaps(a,b,margin=.28){
 const A=catalogue[a.kind]||a,B=catalogue[b.kind]||b,dx=b.x-a.x,dz=b.z-a.z
 if(Math.abs(dx)+Math.abs(dz)>A.w+A.d+B.w+B.d+2*margin)return false
 const u=a.yaw||0,v=b.yaw||0,C=Math.abs(Math.cos(u-v)),S=Math.abs(Math.sin(u-v))
 const side=(w,d,x,z,r)=>Math.abs(x*Math.cos(r)-z*Math.sin(r))*2<w+margin*2&&Math.abs(x*Math.sin(r)+z*Math.cos(r))*2<d+margin*2
 return side(A.w+B.w*C+B.d*S,A.d+B.d*C+B.w*S,dx,dz,u)&&side(B.w+A.w*C+A.d*S,B.d+A.d*C+A.w*S,dx,dz,v)
}
// The dispatch computer can route around a building, but its final stop
// must still accept a loaded truck. Reserve berths before the fleet unlocks.
const landmarks=[[32,18,8,8,'the tanker unloading bay'],[135,-126,9,9,'the north loading bay'],
 [115,-139,8,8,'the borrow pit'],[127,-133,8,8,'the soil hopper'],[33,31,29,8,'the truck berths'],
 [12,0,10,7,'Hab 01'],[30,-23,13,13,'the lander'],[8,18,6,4,'the motor pool'],[-55,-20,12,12,'the quarry'],[-55,-7,10,10,'the mill'],[151,-145,15,15,'the depot'],[155,-122,16,16,'the depot apron'],[-142,-89,9,9,'the relay']]
function blocked(s,p,cam,height){
 const o=s.o,k=p.kind,c=catalogue[k],{x,z,yaw=0}=p
 if(o.camp){const error=campCheck(s,p,c);if(error)return error}
 if(!available(s,k))return 'Blueprint unavailable'
 if(!Number.isFinite(x+z+yaw)||(o.moon?Math.max(Math.abs(x),Math.abs(z))+Math.hypot(c.w,c.d)/2>o.moon.limit:outside(x,z)))return 'Outside the survey'
 if(o.moon?.site==='apollo-17'&&(k==='well'||k==='fieldDrill'))return 'Dry mare · no water ice'
 if(k.startsWith('field')){const error=fieldCheck(o,p);if(error)return error}
 if(k==='well'&&field(o,p)<0)return 'Within 16 m of a scanned field'
 if(!o.moon&&(k==='farm'||k==='reactor')&&!o.authority?.hub)return 'Build a substation first'
 if(!o.moon&&k==='tank'&&!o.line?.store)return 'Build a warehouse first'
 if(!o.moon&&k==='cell'&&!o.refinery)return 'Build a refinery first'
 for(const b of allBuildings(o))if(overlaps(p,b))return 'Clear the '+catalogue[b.kind].name
 for(const [x,z,w,d,name] of o.moon?[]:landmarks)if(overlaps(p,{x,z,w,d}))return 'Clear '+name
 const suit=cam?.getPosition?.()
 const first=o.camp&&!o.life.morning
 for(const b of [Array.isArray(suit)?{x:suit[0],z:suit[1]}:suit,...(first?[o.camp.feet,...o.bots]:[owns(o,'cruiser')&&cam?.rover,o.civil?.pose,...o.sites,...(o.growth?[...o.bots,...(o.watch?.people||[]).filter(v=>!v.inside&&!v.ride)]:[])])])if(b&&overlaps(p,{...b,w:b===cam?.rover?5:1.6,d:b===cam?.rover?8:1.6}))return 'Clear the crew, vehicle or beacon'
 if(!first)for(const unit of Object.values(o.motors?.units||{}))if(owns(o,unit.kind)&&overlaps(p,{x:unit.x,z:unit.z,w:6,d:6}))return 'Wait for the truck to move'
 if(!first)for(const d of o.region?.districts||[]){
  if(overlaps(p,{...d.bay,w:8,d:8}))return 'Clear the field loading bay'
  for(const b of d.items||[])if(!b.placed&&b.state!=='planned'&&overlaps(p,{x:b.x,z:b.z,w:4,d:4}))return 'Clear district equipment'
 }
 const r=Math.min(c.w,c.d)*.45
 if(reserved(o,x,z,r)||onLane(o,x,z,r))return 'Keep the grade or road clear'
 if(height&&!certified(o,x,z)){
  const co=Math.cos(yaw),si=Math.sin(yaw),mid=height(x,z)
  for(const u of [-c.w*.46,0,c.w*.46])for(const v of [-c.d*.46,0,c.d*.46]){
   const dy=Math.abs(height(x+co*u+si*v,z-si*u+co*v)-mid)
   if(!Number.isFinite(dy)||dy>.48+.055*Math.max(c.w,c.d))return 'Rough ground'
  }
 }
 if(o.flow&&sealsPort(o,p))return 'Leave a lane beside the connected socket'
 return ''
}
export function inspect(s,p,cam,height){
 const error=blocked(s,p,cam,height)
 if(error)return {error,rough:error==='Rough ground'&&!!s.o.crew&&Math.max(Math.abs(p.x),Math.abs(p.z))<=(s.o.moon?.limit||159)}
 const c=catalogue[p.kind]
 if(s.o.layout)return {error:shortage(s.o,buildingBill(s,p.kind)),rough:false}
 return {error:!free(s)&&(s.o.parts<c.cost||(s.o.components||0)<c.frames)?'Need '+c.cost+' kits'+(c.frames?' and '+c.frames+' frame'+(c.frames===1?'':'s'):''):'',rough:false}
}
export function suggestSite(s,p,cam,height){
 const f=p.kind.startsWith('field')?s.o.sites.filter(a=>a.scanned).sort((a,b)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(p.x-b.x,p.z-b.z))[0]:p.kind==='well'&&s.o.sites.find(a=>a.scanned&&!a.well)||null
 const center=f&&field(s.o,p)<0?f:p
 for(let r=0;r<=46;r+=2)for(let j=0;j<Math.max(1,4*r);j++){
  const a=j*1.571/(r||1),b={kind:p.kind,x:Math.round((center.x||0)+Math.cos(a)*r),z:Math.round((center.z||0)+Math.sin(a)*r),yaw:p.yaw||0}
  if(!blocked(s,b,cam,height))return b
 }
 return null
}

function link(s,b,sign){
 const o=s.o,k=b.kind,first=primary(o,k),any=!!first
 if(k.startsWith('field'))fieldLink(o,b,sign)
 if(k==='well'){
  const f=o.sites[b.site]
  f.bores=o.buildings.filter(a=>a.site===b.site).length;f.well=f.bores>0
 }
 if(k==='warehouse'||k==='rack')o.layout.extraStorage=16.2*Math.max(0,o.layout.items.filter(b=>b.kind==='warehouse').length-1)+5.4*o.layout.items.filter(b=>b.kind==='rack').length
 if(!o.moon&&k==='battery'&&online(b))s.cap+=6*sign
 if(!o.moon&&(k==='annex'||k==='tank')&&b.mobile)o.waterCap=+(o.waterCap+1.8*sign).toFixed(3)
 if(k==='refinery'&&!o.refinery&&any)o.crack=true
 if(['refinery','pad','annex'].includes(k))o[k]=any
 if(k==='cell')o.cell=any?o.cell||b.controller||newCell():null
 if(grid[k]){
  const a=o.authority??=newGrid(),key=grid[k]
  if(!any&&key!=='hub')a[key+'KW']=0
  if(key==='hub'){
   if(any&&first!==b&&sign>0||sign<0&&any)s.cap+=8*sign
  }else if(!a[key]||!any)a[key+'On']=any
  if(key==='hub'&&!any){a.yard=false;a.yardKW=a.homeKW=a.bank=0}
  a[key]=any
 }
 if(line[k])network(o)[line[k]]=any
 if(k==='pad'&&!byId(o,o.layout.launch))o.layout.launch=first?.id
 s.battery=Math.min(s.battery,s.cap)
 if(!o.moon)o.water=Math.min(o.water,o.waterCap)
 o.layout.rev++
}
const history=new WeakMap()
export const resetHistory=o=>history.delete(o)
function remember(o,change,batch){
 let past=history.get(o)
 if(!past)history.set(o,past=[])
 if(!batch||!past.at(-1)?.open){if(past.length>=40)past.shift();past.push({open:batch,ops:[]})}
 past.at(-1).ops.push(change)
}
export function endGroup(o){const last=history.get(o)?.at(-1);if(last)last.open=false}
function insert(s,b,index){
 const o=s.o,list=utility.has(b.kind)?o.buildings:o.layout.items
 if(!b.bill)b.bill={kits:b.paid[0],frames:b.paid[1]}
 b.receipt=pay(o,b.bill)
 list.splice(index??list.length,0,b)
 link(s,b,1);attachBuilding(s,b)
 if(o.camp)campPlaced(o,b)
 if(b.kind==='greenhouse'&&!o.life)startLife(s)
}
export function placeBuilding(s,p,cam,height,batch=false){
 if(!s.o)return 'Finish First Light'
 const o=s.o
 initLayout(o);initFlow(o)
 const {error}=inspect(s,p,cam,height)
 if(error)return error
 const {kind,x,z,yaw=0}=p,c=catalogue[kind]
 const bill=buildingBill(s,kind)
 const b=enrich(o,{kind,x,z,yaw,r:Math.max(c.w,c.d)/2,bill,paid:[bill.kits||0,bill.frames||0]},true)
 if(o.moon&&(kind==='home'||kind==='annex'))b.residents=2
 if(kind==='assembly'){b.off=true;b.recipe='split'}
 if(kind==='annex')b.y=(height?.(x,z)||0)+1
 if(kind==='well')b.site=field(o,p)
 if(utility.has(kind))wire(b,true)
 if(s.story?.chapter===2&&kind==='water'&&!o.sealTest)b.pipeOpen=true
 insert(s,b)
 remember(o,{add:true,b},batch)
 return ''
}
function hold(o,b,removing=[b]){
 if(!b||b.starter)return 'Starter equipment stays in service'
 const k=b.kind
 if(o.growth&&b.released?.slag>=30)return 'Use or sell the heap before reclaiming this warehouse'
 if(o.life?.asleep&&o.life.bed===b.id)return 'Wake the crew before packing their beds'
 const blockedLine=removalHold(o,b);if(blockedLine)return blockedLine
 if(b.field!=null)return fieldHold(o,b,removing)
 if(k==='pad'&&o.flight&&(o.flight.origin?.id===b.id||!o.flight.origin))return 'Kite is still flying'
 const last=!allBuildings(o).some(a=>a.kind===k&&!removing.includes(a))
 if(k==='well'&&[o,o.second].some(v=>v?.freight&&v.route===b.site))return 'Recall the crawler first'
 if(o.moon&&k==='port'&&(o.market?.flight?.port===b.id||o.supply?.flight?.port===b.id||o.supply?.rack.some(a=>a.port===b.id)))return 'Finish receiving the inbound cargo first'
 if(!o.moon&&last&&k==='annex'&&(o.crew>2||o.rotation))return 'Crew aboard'
 if(!o.moon&&last&&k==='refinery'&&(o.cell||o.flight))return 'Refinery reserved by fuel cell or Kite'
 if(!o.moon&&last&&k==='tower'&&(o.authority.solar||o.authority.fission))return 'Remove generators first'
 if(!o.moon&&last&&k==='warehouse'&&(o.line.tank||!o.flow&&o.line.cell||o.line.belt))return 'Disconnect South Works first'
 if(last&&k==='assembly'&&o.line?.batch)return 'Finish the batch first'
 if(k==='cell'&&last&&o.cell?.trial)return 'Finish Night Watch first'
 if((k==='warehouse'||k==='rack')&&o.raw+(o.pending||0)+(o.second?.pending||0)>16.2+o.layout.items.reduce((n,a)=>n+(removing.includes(a)?0:a.kind==='warehouse'?16.2:a.kind==='rack'?5.4:0),0)+1e-6)return 'Use the stored ice first'
 return ''
}
function detach(s,b){
 const o=s.o,list=utility.has(b.kind)?o.buildings:o.layout.items,index=list.indexOf(b)
 if(b.kind==='cell'&&primary(o,'cell')===b)b.controller=o.cell
 removeLinks(o,b)
 list.splice(index,1)
 o.layout.rev++ // Never refund to the outgoing node.
 for(const line of b.savedLines||[])if(line.receipt)repay(o,line.receipt)
 if(b.receipt)repay(o,b.receipt)
 else{o.parts+=b.paid[0];o.components=(o.components||0)+b.paid[1]}
 link(s,b,-1)
 if(o.camp)campRemoved(o,b)
 return index
}
export function removeBuilding(s,id,batch=false){
 const o=s.o,b=byId(o,id),error=hold(o,b)
 if(error)return error
 const index=detach(s,b)
 remember(o,{add:false,b,index},batch)
 return ''
}
export function undo(s,cam,height){
 const o=s.o,past=history.get(o),group=past?.at(-1)
 if(!group)return 'Nothing to undo'
 const ops=group.ops,remove=ops.filter(a=>a.add).map(a=>a.b)
 const required={}
 for(const {b,add} of ops){
  const error=add?hold(o,b,remove):blocked(s,b,cam,height)
  if(error)return error
  if(add&&byId(o,b.id)!==b)return 'That building has changed'
  if(!add)for(const [k,q] of Object.entries(b.bill||{kits:b.paid[0],frames:b.paid[1]}))required[k]=(required[k]||0)+q
 }
 let reels=0
 const remount=[]
 for(const {b,add} of ops)if(!add)for(const e of b.savedLines||[])if(e.receipt){
  const bill={}
  let spools=0
  for(const [,k,q] of e.receipt){
   if(k==='reels'){spools+=q;reels+=q;continue}
   bill[k]=(bill[k]||0)+q;required[k]=(required[k]||0)+q
  }
  remount.push({e,bill,spools})
 }
 if(shortage(o,required)||reels>o.factory.reels)return 'Recover the refunded materials first'
 for(const {e,bill,spools} of remount){
  e.receipt=pay(o,bill)
  if(spools){o.factory.reels-=spools;e.receipt.push(['','reels',spools])}
 }
 for(const {b,add,index} of ops.reverse())if(add)detach(s,b);else insert(s,b,index)
 past.pop()
 return ''
}
export function layoutOrder(s,action,p,cam,height,batch=false){
 const o=s.o
 if(!o)return 'Finish First Light'
 const l=initLayout(o)
 if(action==='place')return placeBuilding(s,p,cam,height,batch)
 if(action==='remove')return removeBuilding(s,p.id||p,batch)
 if(action==='undo')return undo(s,cam,height)
 if(action==='free'&&o.growth)return 'Expedition · place a delivered case or spend materials'
 if(action==='free'&&o.camp&&!o.life.morning)return 'First watch · landed cases only'
 if(action==='free'&&!s.story&&(s.sandbox||o.free)){l.freeBuild=!l.freeBuild;return ''}
 if(action==='grade'){
  if(!inspect(s,p,cam,height).rough)return 'Choose rough ground within the grader survey'
  const plan=design(o,height.base||height,{type:'level',x:p.x,z:p.z})
  return plan.error||(schedule(o,plan)?'':'Check the grader queue and soil stock')
 }
 return 'Order unavailable'
}
export function validateLayout(o){
 const l=initLayout(o),seen=new Set()
 if(l.version!==1||!Number.isSafeInteger(l.next)||l.next<1||!Array.isArray(l.items))throw Error('Invalid layout')
 for(const b of allBuildings(o)){
  if(!Object.hasOwn(catalogue,b.kind)||!/^u[0-9]+$/.test(b.id)||seen.has(b.id)||+b.id.slice(1)>=l.next||
   ![b.x,b.z,b.yaw].every(Number.isFinite)||!Array.isArray(b.paid)||b.paid.length!==2||b.paid.some(v=>!Number.isInteger(v)||v<0)||
   b.kind==='well'&&!o.sites[b.site])throw Error('Invalid building')
  seen.add(b.id)
 }
}
