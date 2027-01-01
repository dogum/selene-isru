// The clock and custody live in the sim. Diagnosis is a read-only projection
// of the live graph onto the same cards used by the reticle and map.
import {priorityOf} from './island-power.js'
import {heldFreight,attached,busOf,links,nodes,powered,roomFor} from './flow.js'
import {fluids,itemName,recipes,product} from './recipes.js'

// A rerouted supply or a redundant wire must not leave a stale repair tag.
export function removedLines(o){
 const missing=new Map()
 for(const e of o.flow.breaks||[]){
  if(e.mode==='power'){
   if(busOf(o,e.from)===busOf(o,e.to)||powered(o,e.from)&&powered(o,e.to))continue
  }else if(attached(o,e.from).some(l=>l.from===e.from&&l.item===e.item)&&
           attached(o,e.to).some(l=>l.to===e.to&&l.item===e.item))continue
  missing.set(e.from,e);missing.set(e.to,e)
 }
 return missing
}
function first(p,cmd,label){
 const action=p.actions.find(a=>a.cmd===cmd)
 if(action||label)p.actions.unshift(action||{cmd,label})
}
function report(p,status,reason,key){
 p.alert=true;p.persistent=true;p.incidentKey=key
 p.status=status;p.reason=reason
}
function symptom(p,cause){
 if(!p||p===cause||p.persistent||p.cause===cause.id)return
 p.alert=false;p.cause=cause.id
 if(p.state==='power'||p.state==='broken')p.state='waiting'
 p.reason=cause.name+' · '+cause.status+'.'
 if(!p.actions[0]?.cmd.startsWith('edit.'))first(p,'focus:'+cause.id,'Find '+cause.name)
}

export function diagnose(o,list){
 const cards=new Map(list.map(p=>[p.id,p])),units=new Map(list.filter(p=>p.instance).map(p=>[p.instance,p]))
 const graph=new Map(nodes(o).map(n=>[n.id,n.b]))
 const faults=new Map(),islands=new Map()
 function broken(e,removed){
  const from=units.get(e.from),to=units.get(e.to),line=cards.get('line'+e.id)
  if(!from||!to)return
  const cable=e.mode==='power',target=removed?from:line
  if(!target)return
  const field=graph.get(e.to)?.field??graph.get(e.from)?.field
  const site=o.region?.districts[field]?.name
  const label=cable?site?site+' feeder':'Power feed':itemName(e.item)+' '+e.mode
  const status=removed?label+' '+e.id+' removed':label+(cable?' open':' isolated')
  const reason=from.name+(cable?' ↔ ':' → ')+to.name+'. '+(removed?'Restore '+e.id+' on the same route.':cable?'Reconnect the feeder.':'Reconnect to release the cargo.')
  report(target,status,reason,e.id)
  target.state='broken'
  first(target,'edit.'+e.id+(removed?'.mend':'.toggle'),'Restore '+e.id)
  // The middle of a kilometre-long feeder is empty ground. Focus the
  // accessible terminal, keeping hit tests along the entire real line.
  if(!removed&&e.length>100){
   const [x,z,rise]=target.path.at(-1)
   Object.assign(target,{x,z,rise})
  }
  for(const id of [e.from,e.to]){
   faults.set(id,target)
   if(cable&&!powered(o,id))islands.set(busOf(o,id),target)
  }
 }
 // Opening a load breaker on the grid board is deliberate. Retain
 // the reconnect action on both sides, but don't call every idle drive
 // a fault. A normal cut in the line editor is still a repair incident.
 const held=new Map()
 for(const e of links(o))if(e.paused&&!e.shelter){
  if(heldFreight(e))continue
  if(!e.breaker){broken(e,false);continue}
  const p=cards.get('line'+e.id)
  if(p)Object.assign(p,{alert:false,status:'Breaker open',state:'idle'})
  for(const id of [e.from,e.to])if(!powered(o,id))held.set(busOf(o,id),e)
 }
 for(const e of new Set(removedLines(o).values()))broken(e,true)

 // A dead branch has one cause. Retain the local no-power readings on
 // consumers, with a direct jump to the isolator or first unpowered unit.
 for(const [id,p] of units){
  const b=graph.get(id)
  if(!b)continue
  const bus=busOf(o,id)
  const cause=faults.get(id)||islands.get(bus)
  if(cause){
   symptom(p,cause)
   if(b.field!=null&&islands.has(bus))symptom(cards.get('field'+b.field),cause)
  }else if(bus.isolated||held.has(bus)){
   const e=held.get(bus)
   Object.assign(p,{alert:false,state:'idle',status:e?'Breaker open · '+e.id:'Grid isolated',
    reason:e?'Close '+e.id+' to supply this branch.':'Restore this grid at the switchboard.'})
   if(e)first(p,'edit.'+e.id+'.toggle','Close '+e.id)
   else first(p,'grid.switch.'+id,'Restore grid')
   const field=cards.get('field'+b.field)
   if(field&&field.state==='power')Object.assign(field,{alert:false,state:'idle',reason:p.reason})
  }else if(b.gridAsk>b.gridDraw+1e-6&&b.gridDraw<1e-6&&
   (priorityOf(b)==='spare'||bus.protect&&priorityOf(b)!=='vital')){
   Object.assign(p,{alert:false,state:'idle',status:bus.protect?'Shadow reserve':'Waiting for surplus',
    reason:'Storage and fuel reserved. Set a higher priority or add generation.'})
  }else if(p.state==='power'||b.why==='Flat battery'){
   // Unpowered for a single drive tick, or stale before a new graph has
   // been stepped, does not prove a loss of supply.
   if(powered(o,id)&&(bus.gen===undefined||bus.gen>0||bus.stored>0)&&b.why!=='On suit power'){
    p.alert=false;p.state='waiting'
    const field=cards.get('field'+b.field)
    if(field?.state==='power'&&bus.gen===undefined){field.alert=false;field.state='waiting'}
   }else islands.set(bus,p)
  }
 }

 // Diagnose a full co-product only when another outlet is drained and
 // the obstructed level has not fallen for an entire minute. Ordinary
 // waiting, throttled lines and full stores with no demand stay local.
 for(const [id,b] of graph){
  const p=units.get(id),item=b.limiting
  if(!p||p.persistent||faults.has(id)||islands.has(busOf(o,id)))continue
  if(b.off){
   const downstream=attached(o,id).find(e=>e.from===id&&!e.paused&&!e.packets.length&&
    graph.get(e.to)?.why==='Needs '+e.item&&
    !attached(o,e.to).some(l=>l!==e&&l.to===e.to&&l.item===e.item&&!l.paused))
   if(!downstream||!units.has(downstream.to)||!p.actions.some(a=>a.cmd==='powerunit.'+id))continue
   report(p,'Stopped · '+itemName(downstream.item),units.get(downstream.to).name+' needs this output. Restart the supplier.',id+'-off')
   first(p,'powerunit.'+id)
  }
  if(b.state!=='full'||!b.obstruction||o.factory.time-b.obstruction.since<60)continue
  if(attached(o,id).some(e=>e.from===id&&e.item===item&&heldFreight(e)))continue
  const bill=recipes[product(b)]?.outputs
  if(!bill||!Object.keys(bill).some(k=>k!==item&&!(b.storage[k]>1e-8)&&attached(o,id).some(e=>e.from===id&&e.item===k&&!e.paused)))continue
  const name=itemName(item),mode=fluids.includes(item)?'pipe':'belt'
  // A closed valve or a full terminal store can be several taps away.
  // Track copies of this material only, and stop at a change of recipe.
  const pending=new Set([id]),outlet=item==='oxygen'?'vent':item==='slag'?'stack':''
  let cause,receiver,closed
  for(const key of pending){
   if(faults.has(key)){cause=faults.get(key);break}
   if(islands.has(busOf(o,key))){cause=islands.get(busOf(o,key));break}
   for(const e of attached(o,key)){
    if(e.from!==key||e.item!==item||pending.has(e.to))continue
    const dest=graph.get(e.to)
    if(!['belt','pipe','fuelTank','warehouse','rack'].includes(dest.kind)||roomFor(o,e.to,item)>1e-8)continue
    pending.add(e.to);receiver=units.get(e.to)
    if(dest.overflow?.[outlet]===false)closed=receiver
   }
  }
  if(cause){symptom(p,cause);continue}
  if(closed){
   report(closed,name+' '+(outlet==='vent'?'vent closed':'stacker stopped'),
    p.name+' cannot empty its '+name+' outlet. Restart disposal or connect another consumer.',closed.id+'-'+item)
   first(closed,'outlet.'+closed.instance+'.'+outlet)
   faults.set(id,closed);symptom(p,closed);continue
  }
  report(p,name+' outlet jammed',name+' has not drained for a minute. '+(receiver?
   receiver.name+' is full. Clear it or add another '+mode+'.':'Make room for the next batch or add a '+mode+'.'),id+'-'+item)
  if(receiver)first(p,'focus:'+receiver.id,'Inspect '+receiver.name)
  else first(p,'route.'+mode+'.'+id)
  faults.set(id,p)
 }

 // When inspecting a starved consumer, follow empty lines upstream and
 // offer the actual repair. Never issue a second incident at the symptom.
 if(!faults.size&&!islands.size)return
 for(const [id,p] of units){
  const b=graph.get(id)
  if(!b?.why?.startsWith('Needs ')||faults.has(id)||islands.has(busOf(o,id)))continue
  const pending=new Set([id])
  for(const key of pending){
   const cause=faults.get(key)||islands.get(busOf(o,key))
   if(cause){symptom(p,cause);break}
   const source=graph.get(key)
   for(const e of attached(o,key))if(e.to===key&&e.mode!=='power'&&!e.packets.length&&
    (source.why==='Needs '+e.item||source.why==='Needs input'))pending.add(e.from)
  }
 }
}
