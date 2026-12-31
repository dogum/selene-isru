// A vehicle can carry only one regional job. The physical loader changes
// its stage after a successful transfer, never while held or in transit.
import {stock,change} from './districts.js'
import {pay} from './factory-cost.js'

export function transferTrip(o,v,stage){
 const a=v.trip,p=o.region,d=p?.districts.find(x=>x.id===a?.site)
 if(!a||!d||a.stage!==stage||!['load','unload'].includes(stage))return 'Check district assignment'
 const n=a.amount,water=v.kind==='tanker'
 if(stage==='load'){
  if(water){
   if(stock(d,'water')+1e-7<n||!change(d,'water',-n))return 'Waiting for field water'
  }else{
   if(!o.moon||!pay(o,{kits:n})){
    if(o.parts<n)return 'Make or request '+(n-o.parts)+' more kits'
    o.parts-=n
   }
  }
  a.loadedAt=o.t
  return ''
 }
 if(water){
  if(!change(p.hub,'water',n))return 'Hab cistern full'
  p.received+=n
 }else{
  if(!change(d,'kits',n))return 'Field rack full'
  p.sent+=n
 }
 const lt=p.lanes[d.id]
 lt[water?'litres':'kits']+=n
 lt[water?'waterTime':'kitTime']=o.t-a.placed
 p.last={id:a.id,site:a.site,kind:v.kind,amount:n,t:o.t}
 return ''
}
