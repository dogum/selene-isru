import {startSeason} from './season.js'
// Career state is opt-in. A terrain sandbox never enters this ledger.
// The last first-watch case of a type is accounted for just like a Tern
// crate, including the receipt used for disassembly and undo.
import {tree,earned,evidence} from './progression.js'
import {names,discrete,billText,studies} from './recipes.js'
import {startSettlers,fleetOffers,arrivalHold,receiveArrival} from './settlers.js'
import {prepareBerths} from './dawn.js'
import {catalogue,resetHistory,allBuildings} from './layout.js'
import {nodes,ports,roomFor,transfer,powered} from './flow.js'
import {pay,repay,shortage} from './factory-cost.js'

export const allowance=55
export function startGrowth(o,legacy=false){
 if(!o.camp||!o.life.morning||o.growth)return
 const g=o.growth={version:1,credits:o.camp.freightCredit??allowance,stock:{},crates:{},earned:{},grandfather:{},
  name:'',start:o.t,events:{},built:{},legacy}
 delete o.camp.freightCredit
 resetHistory(o) // First-watch undo receipts draw on case carriers that just retired.
 o.layout.freeBuild=false
 startSeason(o,'standard',legacy)
 startSettlers(o,legacy)
 for(const b of allBuildings(o)){
  if(legacy)g.grandfather[b.kind]=true
  if(b.caseId){
   b.bill={['case_'+b.kind]:1}
   b.receipt=[['cargo','case_'+b.kind,1]]
  }
 }
 for(const p of o.camp.cargo.flatMap(b=>b.packs)){
  if(p.carrier!=='used'||!catalogue[p.kind])continue
  g.crates[p.kind]=(g.crates[p.kind]||0)+1
 }
 updateGrowth(o,true)
}
function record(o,key,title,body){
 const g=o.growth
 if(g.events[key]!=null)return
 g.events[key]=o.t
 o.records.unshift({t:o.t,title,body})
 if(!g.legacy||o.t>g.start)o.camp.signals.push(title+' · '+body)
}
export function updateGrowth(o,now=false){
 const g=o.growth
 if(!g||!now&&o.t<g.next)return
 g.next=o.t+.5
 const facts=evidence(o)
 for(const t of tree)if(facts[t.id]&&g.earned[t.id]==null)g.earned[t.id]=o.t
 if(o.factory.made.metal)record(o,'metal','First lunar metal','Your first ingot has left the furnace. Press a frame or cut it for parts.')
 if(earned(o,'name'))record(o,'name','Your settlement has a charter','Give it a name in Colony.')
 if(o.flight?.local||o.flights)record(o,'kite','Kite is flying','The trade run started on your own pad.')
 if(o.layout.items.some(b=>b.ship?.flight&&!b.ship.practice))record(o,'launch','Tower clear','Your factory just lifted off.')
 if(o.space?.orbits)record(o,'orbit',(g.name||'Your colony')+' reached orbit','The orbit is closed. The Moon is below you.')
}
export function checkGrowth(o){
 if(!o.growth){
  if(o.camp&&o.life.morning&&o.camp.released)startGrowth(o,true)
  else if(o.camp&&!o.life.morning){o.camp.freightCredit??=allowance;o.factory.research={}}
  return
 }
 const g=o.growth
 const valid=(d,keys,whole=false)=>d&&typeof d==='object'&&!Array.isArray(d)&&Object.entries(d).every(([k,v])=>
  Object.hasOwn(keys,k)&&v>=0&&Number.isFinite(v)&&(!whole&&!discrete.includes(k)||Number.isSafeInteger(v)))
 if(g.version!==1||!o.camp||!o.life.morning||!Number.isFinite(g.start)||!Number.isFinite(g.credits)||g.credits<0||
  !valid(g.surplus||{},names,true)||!valid(g.stock,names)||!valid(g.crates,catalogue,true)||!g.earned||!g.grandfather||!g.events||!g.built||
  typeof g.name!=='string'||g.name.length>32||!Array.isArray(g.recruits)||!g.fleet)throw Error('Invalid settlement ledger')
 o.layout.freeBuild=false
 if(!g.legacy&&!o.camp.rack)prepareBerths(o)
}
export function settlementName(o,name){
 if(!o.growth||!earned(o,'name'))return 'Supply a habitat with local air and obtain a frame'
 const word=name.trim().replace(/\s+/g,' ')
 if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'-]{0,31}$/u.test(word))return 'Use 1–32 letters, digits, spaces or hyphens'
 o.growth.name=word
 o.moon.settlement=word
 o.records.unshift({t:o.t,title:word,body:'New call sign on the surface net.'})
 return 'This is '+word+' · we read you'
}
// Tern's separate apron rack can supply a machine, never claim local
// batches. An explicit order unloads into an actual inlet with spare room.
export function handoff(o,id,key){
 const g=o.growth,n=nodes(o).find(a=>a.id===id)
 if(!g||!n||!ports(n).some(p=>p.side==='in'&&p.items.includes(key)))return 'Choose a matching inlet'
 const source=key==='ice'?o.life:g.stock
 const have=source[key]||0
 const need=studies[n.b?.study]?.need[key]
 const cap=need==null?Infinity:Math.max(0,need-(n.b.storage[key]||0))
 const q=transfer(o,id,key,Math.min(have,roomFor(o,id,key),cap))
 if(!q)return have?'Inlet full':'Nothing left on the apron'
 source[key]-=q
 return 'Delivered '+billText({[key]:q})+' to '+n.name
}
export const vehicleBill=id=>id==='robot'?{drives:1,frames:1,kits:2}:
 id==='cruiser'?{chassis:1,section:1,panels:2}:id==='grader'?{chassis:1,plates:3}:{chassis:1,frames:1}
export function assemble(o,id){
 if(!o.growth||!Object.hasOwn(fleetOffers,id)||!earned(o,'mobility'))return 'Complete Surface mobility'
 if(!o.layout.items.some(b=>b.kind==='assembly'&&!b.off&&powered(o,b.id)))return 'Start a powered assembly cell'
 const bill=vehicleBill(id),hold=arrivalHold(o,id)||shortage(o,bill)
 if(hold)return hold
 const receipt=pay(o,bill)
 const error=receiveArrival(o,id)
 if(error){repay(o,receipt);return error}
 o.growth.built[id]=(o.growth.built[id]||0)+1
 return fleetOffers[id].name+' assembled at the yard'
}
