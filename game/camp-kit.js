// A case stays in one place, even across a save, a failed placement or undo.
// Its carrier is either the pilot or an actual moving ORBIT worker.
const cargo=[
 ['home','solar','battery','robot'],
 ['plant','water','greenhouse','warehouse','ice'],
 ['solar','battery','miner','robot']
]
export const shipNames=['Habitat & power','Life support','Field equipment']
export const caseNames={home:'Habitat',solar:'Solar wings',battery:'Battery',plant:'O₂ plant',water:'Water station',
 greenhouse:'Greenhouse',warehouse:'Warehouse',ice:'Ice reserve',miner:'Ice harvester',robot:'ORBIT',bench:'Workshop'}
export function manifest(c,site){
 c.anchors=7
 for(const [i,bay] of c.cargo.entries())bay.packs=cargo[i].map((kind,j)=>({
  serial:i+'-'+j,kind:kind==='miner'&&site==='apollo-17'?'bench':kind,taken:false,carrier:''
 }))
 c.lastWork=0;c.signals=[]
}
export const early=o=>!!o?.camp&&!o.life?.morning
export const cases=o=>o.camp.cargo.flatMap(b=>b.packs)
export const aboard=(o,who='suit')=>o?.camp&&cases(o).find(p=>p.carrier===who)
export const carried=o=>cases(o).filter(p=>p.carrier==='suit'||p.carrier.startsWith('orbit'))
export const countLeft=o=>o.camp.anchors-cases(o).filter(p=>p.carrier==='placed').length
export function hulls(c){
 const b=c.flight
 return [[b.x,b.z,5.1],...(c.courier?[[c.courier.x,c.courier.z,8.5]]:[]),...c.cargo.map(p=>[p.x,p.z,6]),...((c.argo??-1)>=20?[[34,13,6]]:[])]
}
export function campAvailable(o,k){
 return !early(o)||carried(o).some(p=>p.kind===k)
}
export function campCheck(s,p,spec){
 const o=s.o,c=o.camp
 if(!c)return ''
 const r={solar:5,home:7,battery:2,greenhouse:5,warehouse:5,plant:3,water:2.5}
 const half=spec?Math.hypot(spec.w,spec.d)/2:p.radius||r[p.kind]||4
 for(const [x,z,d] of [...hulls(c),[34,13,6]])
  if(Math.hypot(p.x-x,p.z-z)<d+half+.45)return 'Leave room for the hatch and landing legs'
 if(c.rack&&Math.hypot(p.x-c.rack[0]-1.4,p.z-c.rack[1])<half+3.1)return 'Leave the ORBIT berths clear'
 if(!early(o))return ''
 if(c.stage!=='boots')return 'Still aboard'
 if(countLeft(o)<=0)return 'All seven foundations in use · repack a machine'
 // Undo must bring back the original serial, even with two identical packs.
 const packs=carried(o).filter(a=>a.kind===p.kind&&(!p.caseId||a.serial===p.caseId))
 if(!packs.length)return 'Bring a case from a hold'
 if(packs.some(a=>{
  const at=a.carrier==='suit'?c.feet:o.bots[Number(a.carrier.slice(5))]
  return at&&Math.hypot(p.x-at.x,p.z-at.z)<=18
 }))return ''
 return 'Bring the case within 18 m'
}
export function campPlaced(o,b){
 if(!early(o)){
  const spare=cases(o).find(p=>p.kind===b.kind&&p.carrier==='used'&&(p.stock||p.charge||p.bunks))
  if(spare){
   Object.assign(b.storage??={},spare.stock)
   if(spare.charge)b.charge=spare.charge
   if(spare.bunks)b.bunks=true
   delete spare.stock;delete spare.charge;delete spare.bunks
  }
  return
 }
 const packs=carried(o).filter(a=>a.kind===b.kind)
 const item=packs.find(a=>a.serial===b.caseId)||packs.find(a=>{
  const at=a.carrier==='suit'?o.camp.feet:o.bots[Number(a.carrier.slice(5))]
  return at&&Math.hypot(b.x-at.x,b.z-at.z)<=18
 })
 if(!item)throw Error('Missing case')
 if(item.carrier!=='suit')o.bots[Number(item.carrier.slice(5))].carry=''
 item.carrier='placed'
 b.caseId=item.serial
 if(item.stock){
  Object.assign(b.storage??={},item.stock)
  delete item.stock
 }
 if(item.charge!=null){b.charge=item.charge;delete item.charge}
 if(item.bunks){b.bunks=true;delete item.bunks}
 o.camp.lastWork=o.t
 o.camp.hint=b.kind
}
export function campRemoved(o,b){
 if(!b.caseId)return
 const p=cases(o).find(a=>a.serial===b.caseId)
 if(!p)return
 if(early(o)){
  p.stock={...b.storage}
  if(b.kind==='battery')p.charge=b.charge||0
  if(b.kind==='home'&&b.bunks)p.bunks=true
 }
 p.carrier=!early(o)?'used':!aboard(o)?'suit':''
 p.taken=!!p.carrier
 o.camp.lastWork=o.t
}
export function checkCamp(o){
 const c=o.camp
 if(!c)return
 const invalid=()=>{throw Error('Invalid expedition manifest')}
 if(!o.moon||o.visit||!o.life||!['descent','ladder','boots'].includes(c.stage)||!c.flight||
  !Number.isFinite(c.flight.x+c.flight.z)||!Array.isArray(c.cargo)||c.cargo.length!==3||
  c.anchors!==7||!Array.isArray(c.signals)||!Array.isArray(o.bots)||
  c.stage==='boots'&&!Number.isFinite(c.feet?.x+c.feet?.z)||
  c.rack&&(!Array.isArray(c.rack)||c.rack.length!==2||!c.rack.every(Number.isFinite)))invalid()
 const held=new Set()
 for(const [i,bay] of c.cargo.entries()){
  if(!Number.isFinite(bay.x+bay.z)||typeof bay.open!=='boolean'||bay.packs?.length!==cargo[i].length)invalid()
  for(const [j,p] of bay.packs.entries()){
   const k=cargo[i][j]
   if(p.serial!==i+'-'+j||p.kind!==(k==='miner'&&o.moon.site==='apollo-17'?'bench':k)||
    !['','suit','orbit0','orbit1','placed','used'].includes(p.carrier)||p.taken!==!!p.carrier)invalid()
   if(p.stock&&Object.values(p.stock).some(n=>!Number.isFinite(n)||n<0))invalid()
   if(p.charge!=null&&(p.kind!=='battery'||!Number.isFinite(p.charge)||p.charge<0||p.charge>6))invalid()
   if(p.bunks!=null&&(p.kind!=='home'||p.bunks!==true))invalid()
   if(p.carrier==='placed'&&(p.stock||p.bunks||p.charge!=null))invalid()
   if(p.carrier==='placed'&&![...o.buildings,...o.layout.items].some(b=>b.caseId===p.serial&&b.kind===p.kind))invalid()
   if(p.carrier==='suit'||p.carrier.startsWith('orbit')){
    if(held.has(p.carrier)||p.carrier!=='suit'&&!o.bots[Number(p.carrier.slice(5))]?.escort)invalid()
    held.add(p.carrier)
   }
  }
 }
 if(countLeft(o)<0)invalid()
}
