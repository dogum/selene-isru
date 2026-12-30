// A field skid is one paid building and one live district machine. The
// layout carries its stable ID/pose. The district owns the material ledger.
import {fieldItem,fieldParts,createDistrict,stock,change,refreshDistrict,tapField} from './districts.js'
import {region} from './region.js'

const kinds={fieldSolar:'solar',fieldDrill:'drill',fieldPlant:'plant',fieldTank:'tank'}
const site=(o,p)=>o.sites.findIndex(s=>s.scanned&&Math.hypot(s.x-p.x,s.z-p.z)<=40)
const near=(p,a,r)=>Math.hypot(p.x-a.x,p.z-a.z)<r

export function fieldCheck(o,p){
 if(o.moon?.site==='apollo-17')return 'Dry mare · drill for ilmenite here'
 if(!kinds[p.kind])return 'Choose a field machine'
 if(!o.crew)return 'Await crew landing'
 const i=site(o,p)
 if(i<0)return 'Build within 40 m of a surveyed beacon'
 if(p.field!=null&&p.field!==i)return 'Field changed'
 const d=o.region?.districts[i]||createDistrict(o,i)
 if(d.status==='building')return 'Finish the current field delivery first'
 if(d.status==='depleted')return 'Deposit exhausted'
 if(near(p,d.bay,7)||d.items.some(a=>a.kind==='rack'&&near(p,a,5)))return 'Clear the field loading bay'
 if(d.items.some(a=>a.state!=='planned'&&a.kind!=='survey'&&!a.placed&&near(p,a,5)))return 'Clear the field equipment'
 return ''
}

export function fieldHold(o,b,removing=[b]){
 const d=o.region?.districts[b.field],a=d?.items.find(a=>a.id===b.id)
 if(!a?.placed)return 'Field machine unavailable'
 if(d.status==='building')return 'Wait for field commissioning'
 if(d.ticket||d.work)return 'Finish filter service first'
 const remaining=d.items.filter(a=>!removing.some(r=>r.id===a.id))
 if(a.kind==='tank'){
  const room=remaining.reduce((n,t)=>n+(t.capacity.water||0),0)
  if(stock(d,'water')>room+1e-8)return 'Send a tanker or add another field tank'
 }
 if(!remaining.some(t=>t.kind===a.kind)){
  if(Object.values(o.motors?.units||{}).some(v=>v.trip?.site===d.id))return 'Wait for the field truck to return'
  if(o.region.queue.some(j=>j.site===d.id))return 'Clear the queued freight first'
 }
 return ''
}

export function fieldLink(o,b,sign){
 const kind=kinds[b.kind]
 if(sign>0)b.field=site(o,b)
 const d=region(o).districts[b.field]
 if(sign>0){
  if(kind==='drill')tapField(o,d)
  const a=fieldItem(b.id,kind,b.x,b.z)
  a.placed=true;a.state='online';a.yaw=b.yaw||0
  if(b.filterDuty){a.duty=b.filterDuty;if(a.duty>=fieldParts[kind].service.litres-1e-8)a.state='fault'}
  const slot=d.items.findIndex(t=>t.kind===kind&&t.state==='planned')
  if(slot<0)d.items.push(a)
  else d.items[slot]=a
  const worker=d.items.find(t=>t.kind==='survey')
  if(worker.state==='planned')worker.state='idle'
 }else{
  const i=d.items.findIndex(t=>t.id===b.id)
  const [a]=d.items.splice(i,1)
  if(kind==='plant')b.filterDuty=a.duty
  // Transfer into the remaining cabinets first. Unprocessed ice goes
  // back to the seam, and charge that cannot be retained is metered.
  for(const [key,q] of Object.entries(a.storage)){
   const room=d.items.reduce((n,t)=>n+((t.capacity[key]||0)-(t.storage[key]||0)),0)
   const moved=Math.min(q,room)
   if(moved)change(d,key,moved)
   if(key==='charge')d.spilled+=q-moved
   if(key==='ice')d.deposit+=q-moved
  }
  if(!d.items.some(t=>t.kind===kind)){
   const plot=createDistrict(o,b.field)
   d.items.splice(i,0,plot.items.find(t=>t.kind===kind))
  }
 }
 refreshDistrict(d)
 o.region.review=0
}
