// One parcel can be in the operator's hands or on one named worker.
// A worker takes custody at the pickup and checks space again on arrival.
// If the receiver was removed or filled, its parcel comes back on the rack.
import {nodes,ports,stock,roomFor,transfer} from './flow.js'
import {dispatchPorter,finishPorter} from './robots.js'

import {discrete,itemName} from './recipes.js'
const loads={...Object.fromEntries(discrete.map(k=>[k,1])),hydrogen:.15,iron:5,concentrate:5,slag:10,water:2,propellant:1.5,oxygen:.16,soil:20,ice:1.35,metal:1,frames:1,kits:1,blanks:1,drives:1}
const names={...Object.fromEntries(discrete.map(k=>[k,itemName(k)])),metal:'ingot',frames:'frame',kits:'kit',blanks:'blank',drives:'drive'}
const piece=item=>!!names[item]
const size=(item,q)=>piece(item)?Math.floor(q):q
const text=({item,amount})=>piece(item)?names[item]:+amount.toFixed(3)+(item==='water'?' L ':' kg ')+item
const index=new WeakMap()
function station(o,id){
 const list=nodes(o)
 if(!index.has(list))index.set(list,new Map(list.map(n=>[n.id,n])))
 return index.get(list).get(id)
}
const reach=(cam,n)=>{
 if(cam?.mode!=='suit'||!cam.getPosition)return false
 const [x,z]=cam.getPosition(),a=n.yaw||0,dx=x-n.x,dz=z-n.z
 // Measure from the face of the rotated machine, including outlying ports.
 const u=dx*Math.cos(a)-dz*Math.sin(a),v=dx*Math.sin(a)+dz*Math.cos(a)
 return Math.hypot(Math.max(0,Math.abs(u)-(n.w||0)/2),Math.max(0,Math.abs(v)-(n.d||0)/2))<=3.5||
  ports(n).some(p=>Math.hypot(x-p.x,z-p.z)<=3)
}
function products(n,out){
 const items=new Set()
 for(const p of ports(n)){
  if(p.mode==='power'||!out&&p.side==='out'||out&&p.side==='in'&&(!n.b||n.b.starter))continue
  for(const item of p.items)if(Object.hasOwn(loads,item))items.add(item)
 }
 return [...items]
}
function pickup(o,id,item){
 const q=size(item,Math.min(stock(o,id,item),loads[item]))
 if(!(q>1e-7))return null
 const amount=-transfer(o,id,item,-q)
 return amount>0?{src:id,item,amount,...(o.moon&&item==='soil'?{grade:station(o,id).b.soilGrade}:{})}:null
}
function unload(o,id,parcel){
 const {item,amount}=parcel
 const n=size(item,Math.min(amount,roomFor(o,id,item)))
 if(!(n>0))return false
 parcel.amount-=transfer(o,id,item,n,parcel.grade)
 return parcel.amount<=1e-9
}
function berth(n,item,out){
 const p=ports(n).find(p=>p.items.includes(item)&&p.side!==(out?'in':'out'))||ports(n).find(p=>p.items.includes(item))
 return [p?.x??n.x,p?.z??n.z,n.name,Math.max(3.16,(n.b?.r||0)+1.5)]
}
const ready=s=>s.o?.crew&&(!s.story||s.story.chapter>=3)
export function carryActions(s,nodeId,cam){
 if(!ready(s))return []
 const o=s.o,n=station(o,nodeId)
 if(!n||n.b?.assembly>0)return []
 const choices=[],near=reach(cam,n),held=o.handCargo,order=o.porterOrder
 const add=(label,verb,item)=>choices.push({label,cmd:['carry',verb,encodeURIComponent(nodeId),item].join(':')})
 const accepts=item=>products(n,false).includes(item)&&size(item,roomFor(o,nodeId,item))>1e-7
 if(near&&held&&(accepts(held.item)||held.src===nodeId&&roomFor(o,nodeId,held.item)>0))
  add('Put down '+text(held),'drop',held.item)
 if(order){
  if(order.src!==nodeId&&accepts(order.item))add('Send ORBIT here · '+order.item,'deliver',order.item)
  add('Cancel ORBIT order','cancel',order.item)
  return choices
 }
 for(const b of o.bots||[])if(b.mode==='dock'&&b.carry&&b.parcel&&accepts(b.parcel.item))
  add('Redirect '+b.name+' · '+text(b.parcel),'redirect',String(b.id))
 for(const item of products(n,true)){
  if(s.story?.chapter<({oxygen:4,water:4,propellant:5,metal:4,frames:4}[item]||3))continue
  if(n.id==='hub'&&item==='water'&&o.water<2.5)continue
  const q=size(item,Math.min(stock(o,nodeId,item),loads[item]))
  if(!(q>1e-7))continue
  if(near&&!held&&!o.eva?.carry)add('Carry '+text({item,amount:q}),'take',item)
  add('ORBIT · move '+item,'worker',item)
 }
 return choices
}

export function carryOrder(s,cmd,cam){
 const [,verb,key,item]=cmd.split(':'),o=s.o,id=decodeURIComponent(key)
 if(!carryActions(s,id,cam).some(a=>a.cmd===cmd))return 'Check the stock, space and your distance'
 if(verb==='cancel'){o.porterOrder=null;return 'Order cleared'}
 if(verb==='take'){
  o.handCargo=pickup(o,id,item)
  return o.handCargo?'Carrying '+text(o.handCargo)+' · walk to an input':'Already collected'
 }
 if(verb==='drop'){
  const label=text(o.handCargo)
  if(unload(o,id,o.handCargo)){o.handCargo=null;return 'Delivered · '+label}
  return 'Still carrying '+text(o.handCargo)
 }
 if(verb==='worker'){
  o.porterOrder={src:id,item}
  return 'Pick a destination · open its card and send ORBIT'
 }
 const loaded=verb==='redirect'?o.bots[+item]:null
 const parcel=loaded?.parcel||o.porterOrder
 const source=station(o,parcel.src),dest=station(o,id)
 if(!loaded&&(!source||!products(source,true).includes(item)||size(item,stock(o,source.id,item))<=1e-7)){
  o.porterOrder=null;return 'Pickup empty · order cleared'
 }
 const b=dispatchPorter(o,loaded?null:berth(source,parcel.item,true),berth(dest,parcel.item,false),parcel.item,loaded)
 if(typeof b==='string')return b
 b.parcel={...parcel,dst:id};o.porterOrder=null
 return b.name+' → '+dest.name
}

export function carryStep(s){
 const o=s.o
 if(!o?.bots)return
 for(const b of o.bots){
  if(!b.handoff||b.ticket!=='porter')continue
  const {src,dst,item}=b.parcel
  const target=station(o,dst)
  const valid=target&&products(target,false).includes(item)
  if(b.mode==='pick'){
   const source=station(o,src)
   const load=valid&&source&&products(source,true).includes(item)&&pickup(o,src,item)
   if(load)Object.assign(b.parcel,load)
   finishPorter(o,b,!!load)
  }else finishPorter(o,b,valid&&unload(o,dst,b.parcel))
 }
}
