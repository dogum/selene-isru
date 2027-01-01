// npm run tree. No test fixtures: the game and this audit use one catalogue.
import {pathToFileURL} from 'node:url'
import {kiteLoad,crewDemand,recipes,names,studies,deliveries,billText,itemName,discrete} from './recipes.js'
import {catalogue} from './layout.js'
import {advanced,lineBill} from './factory-cost.js'
import {goods} from './supply.js'

function check(ok,why){if(!ok)throw Error(why)}
const keys=Object.keys,entries=Object.entries
export function audit(book=recipes,items=names,projects=studies,imports=goods){
 const uses=new Map(keys(items).map(k=>[k,new Set()]))
 function inspect(id,bill,sink=true){
  check(keys(bill).length,id+' is free or has no output')
  for(const [k,q] of entries(bill)){
   check(uses.has(k)&&Number.isFinite(q)&&q>0&&(!discrete.includes(k)||Number.isInteger(q)),id+' invalid '+k)
   if(sink)uses.get(k).add(id)
  }
 }
 inspect('Kite',kiteLoad)
 inspect('life support',crewDemand)
 const raw={cut:'ice',dig:'soil'}
 for(const [id,r] of entries(book)){
  check(Object.hasOwn(catalogue,r.kind)&&r.kw>0&&r.time>0&&Number.isFinite(r.kw*r.time),id+' free or missing machine')
  inspect(id,r.outputs,false)
  if(raw[id])check(keys(r.outputs).length===1&&r.outputs[raw[id]]>0&&!keys(r.inputs).length,id+' invalid extraction')
  else inspect(id,r.inputs)
  for(const k of keys(r.inputs))check(!r.outputs[k],id+' returns its own input')
 }
 for(const [id,r] of entries(projects))inspect('research '+id,r.need)
 for(const [id,bill] of entries(advanced))inspect('build '+id,bill)
 for(const [id,c] of entries(catalogue))if(c.cost)inspect('starter '+id,{kits:c.cost})
 for(const [id,bill] of entries(deliveries))inspect('deliver '+id,bill)
 for(const mode of ['belt','pipe','power'])for(const t of mode==='power'?[1]:[1,2,3])
  inspect(mode+' '+t,lineBill({factory:{reels:0}},mode,t,t-1))
 const reached=new Set(),tech=new Set(),ran=new Set()
 for(const [id,g] of entries(imports))if(g.earth){
  check(g.kg>0&&g.n>0&&Number.isFinite(g.kg/g.n)&&uses.has(id),'free import '+id)
  reached.add(id)
 }
 // Fixed point includes the cost of unlocking the recipe itself.
 let change=true
 while(change){
  change=false
  for(const [id,r] of entries(book))if(!ran.has(id)&&(!r.tech||tech.has(r.tech))&&keys(r.inputs).every(k=>reached.has(k))){
   keys(r.outputs).forEach(k=>reached.add(k));ran.add(id);change=true
  }
  for(const [id,t] of entries(projects))if(!tech.has(id)&&(t.requires||[]).every(k=>tech.has(k))&&keys(t.need).every(k=>reached.has(k))){
   tech.add(id);change=true
  }
 }
 for(const [k,set] of uses){
  check(reached.has(k),'unreachable '+k)
  check(set.size>=2,'unused or single use '+k)
 }
 for(const r of keys(book))check(ran.has(r),'unreachable process '+r)
 for(const t of keys(projects))check(tech.has(t),'unreachable research '+t)
 // Validate mass on every bulk conversion. Fabrication is a unit BOM.
 const mass=bill=>entries(bill).reduce((m,[k,q])=>m+q*(k==='metal'?20:1),0)
 for(const r of ['melt','electrolysis','waterSplit','mre','sort','reduce','cast','fuel','blend'])
  check(Math.abs(mass(book[r].inputs)-mass(book[r].outputs))<1e-7,r+' mass balance')
 for(const side of ['inputs','outputs']){
  const expected=book.rocket[side==='inputs'?'outputs':'inputs']
  check(keys(expected).length===keys(book.strip[side]).length&&entries(expected).every(([k,q])=>q===book.strip[side][k]),'free material in rocket recycling')
 }
 return uses
}

// Steady state. Expand consumers before their inputs, pooling MRE slag
// once across both glass and ceramic. Fractional runs share stock between
// rockets. Machines are rounded up per recipe, not per descendant.
export function plan(){
 const need={rocket:1},runs=[],add=(a,factor)=>{for(const [k,v] of entries(a))need[k]=(need[k]||0)+v*factor}
 const order=['rocket','stage','engine','section','electronics','seals','drive','frame','plates','wire','split','mre','glass','ceramic','fuel','cut','dig']
 for(const id of order){
  const r=recipes[id],k=keys(r.outputs)[0],cycles=(need[k]||0)/r.outputs[k]
  check(cycles>0,id+' not used')
  add(r.outputs,-cycles);add(r.inputs,cycles)
  runs.push({id,cycles,machines:Math.ceil(cycles*r.time/600),kw:cycles*r.kw*r.time/600})
 }
 for(const [k,q] of entries(need))check(q<1e-7,'unfilled order '+k)
 return {runs,need}
}
function print(){
 const uses=audit(),{runs,need}=plan(),fmt=n=>Number(n.toFixed(4))
 console.log('One fueled rocket / 10 min at 1× • steady production after research')
 console.log('Dedicated lines, continuous full power, nominal seams. Share partial batches across launches.')
 for(const {id,cycles,machines,kw} of runs){
  const r=recipes[id]
  console.log(machines+' × '+catalogue[r.kind].name+' · '+fmt(cycles)+' batches · '+fmt(kw)+' mean kW · '+r.title+' · '+(billText(r.inputs)||'ground')+' → '+billText(r.outputs))
 }
 const extras=Object.fromEntries(entries(need).filter(([,n])=>n< -1e-7).map(([k,n])=>[k,-n]))
 for(const {id,cycles} of runs.filter(a=>a.id==='dig'||a.id==='cut')){
  const [k,v]=entries(recipes[id].outputs)[0]
  console.log('Feed per rocket · '+fmt(v*cycles)+' kg '+itemName(k))
 }
 console.log('Mean process load '+fmt(runs.reduce((v,r)=>v+r.kw,0))+' kW · separate transport and storage required')
 console.log('Collect or divert excess to avoid blocking · '+billText(extras))
 console.log('Other lines and alternate routes')
 for(const [k,r] of entries(recipes))if(!runs.find(l=>l.id===k))console.log(r.title+' · '+billText(r.inputs)+' → '+billText(r.outputs))
 for(const t of Object.values(studies))console.log('Lab · '+t.name+' ← '+billText(t.need))
 for(const g of Object.values(goods))if(g.earth)console.log('Tern · '+g.n+' '+g.name+' / '+g.kg+' kg')
 for(const [k,s] of uses)console.log(itemName(k)+' → '+[...s].join(', '))
 console.log(uses.size+' goods · '+keys(recipes).length+' processes · '+keys(studies).length+' projects · audit passed')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)print()
