// Local, opt-in outlets. They run *after* normal dispatch and only on
// material above the working reserve. No action can consume a parcel in flight.
import {masonryStep} from './masonry.js'
import {powered,transfer} from './flow.js'
import {meter} from './factory.js'
import {converted} from './tracer.js'
import {discrete,billText} from './recipes.js'

const options={
 vent:{kinds:['pipe','fuelTank'],on:'Vent O₂ above 24 kg',off:'Close O₂ vent'},
 stack:{kinds:['warehouse'],on:'Stack slag above 240 kg',off:'Stop slag stacker'},
 export:{kinds:['warehouse','rack','bench','pad'],on:'Ship surplus parts',off:'Keep all parts'},
 deep:{kinds:['miner','drill'],on:'Work deeper seams',off:'Surface cuts only'}
}
const can=(b,k)=>Object.hasOwn(options,k)&&options[k].kinds.includes(b.kind)
export function outletOrder(o,b,k){
 if(!o.moon||!can(b,k))return 'Check outlet'
 const rules=b.overflow??={}
 rules[k]=!rules[k]
 if(k==='export'&&o.growth&&rules[k])return 'Pack surplus for sale at Call Earth'
 return rules[k]?options[k].on:options[k].off
}
export function outletCards(o,b,p){
 if(!o.moon)return
 // The relief riser stays on its pipe or tank after the valve closes.
 if(b.overflow?.vent!==undefined)p.h=b.kind==='pipe'?2:p.h+1
 for(const [k,r] of Object.entries(options)){
  if(!can(b,k))continue
  const on=b.overflow?.[k]
  p.actions.push({label:on?r.off:k==='export'&&o.growth?'Pack surplus for sale':r.on,cmd:'outlet.'+b.id+'.'+k})
  if(!on&&!b.released)continue
  const q=b.released||{}
  const text=k==='vent'?'O₂ vented '+(q.oxygen||0).toFixed(1)+' kg · keep 24 kg':
   k==='stack'?'Fill bank '+((q.slag||0)/1000).toFixed(2)+' t · keep 240 kg':
   k==='export'&&o.growth?'Pack above six each for Call Earth · no stages or rockets':
   k==='export'?'Settlement orders · keep six of each part · shipped '+(billText(Object.fromEntries(discrete.map(i=>[i,q[i]])))||'none'):
   'Deep cutting · 16 benches · +2 kW below surface'
  if(on||k==='vent'&&q.oxygen||k==='stack'&&q.slag||k==='export'&&discrete.some(i=>q[i]))
   p.details=[text,p.details].filter(Boolean).join(' · ')
 }
}
function remove(o,b,k,amount){
 if(!(amount>1e-8))return
 const qty=-transfer(o,b.id,k,-amount)
 if(!qty)return
 const log=b.released??={}
 log[k]=(log[k]||0)+qty
 const bill={[k]:qty}
 meter(o,bill,{})
 converted(o,b,bill,{})
 if(k==='oxygen')b.lastVent=o.t
 if(k==='slag')b.lastStack=o.t
}
// Settlement contractors collect packed lots at their source. A powered
// trade depot books the collections. Contractors are outside the fleet sim.
export function serveOutlets(o,dt,take){
 if(!o.moon)return
 masonryStep(o,dt,take)
 const f=o.factory
 if(o.t<(f.nextPickup||0))return
 const pickup=o.t>=(f.nextCollection||0)
 f.nextPickup=o.t+.5-1e-8
 if(pickup)f.nextCollection=o.t+30-1e-8
 const trading=pickup&&o.layout.items.some(b=>b.kind==='exchange'&&!b.off&&powered(o,b.id))
 for(const b of o.layout.items){
  const r=b.overflow,a=b.storage
  if(!r||b.off||!powered(o,b.id))continue
  // A passive pressure valve is interlocked with its local control bus.
  if(r.vent)remove(o,b,'oxygen',Math.min(2,a.oxygen-24))
  if(r.stack&&a.slag>240)remove(o,b,'slag',Math.min(10,a.slag-240)*take(1,b.id))
  if(r.export&&trading)for(const k of discrete){
   const floor=Math.max(6,b.ship?.order?.[k]||0)
   const qty=Math.min(12,(a[k]||0)-floor)
   if(!o.growth){remove(o,b,k,qty);continue}
   if(qty<=0||k==='stage'||k==='rocket')continue
   const packed=o.growth.surplus??={}
   const moved=-transfer(o,b.id,k,-qty)
   packed[k]=(packed[k]||0)+moved
   converted(o,b,{[k]:moved},{})
  }
 }
}
export function checkOutlets(o,b){
 const bad=()=>{throw Error('Invalid outlet')}
 for(const [key,valid] of [['overflow',(k,q)=>can(b,k)&&typeof q==='boolean'],
  ['released',(k,q)=>can(b,k==='oxygen'?'vent':k==='slag'?'stack':'export')&&Number.isFinite(q)&&q>=0&&(k==='oxygen'||k==='slag'||discrete.includes(k)&&Number.isSafeInteger(q))]]){
  const a=b[key]
  if(a!==undefined&&(!o.moon||!a||typeof a!=='object'||Array.isArray(a)||Object.entries(a).some(([k,q])=>!valid(k,q))))bad()
 }
 if(b.lastStack!==undefined&&(!can(b,'stack')||!Number.isFinite(b.lastStack)||b.lastStack<0||b.lastStack>o.t))bad()
 if(b.lastVent!==undefined&&(!can(b,'vent')||!Number.isFinite(b.lastVent)||b.lastVent<0||b.lastVent>o.t))bad()
}
