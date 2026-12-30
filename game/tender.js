// The pallet travels with its work order. A visiting order uses a second
// fixture on an existing machine. It never changes the operator's recipe.
import {stock,transfer,powered,nodes} from './flow.js'
import {stock as water,change} from './districts.js'
import {recipes,studies,itemName,discrete} from './recipes.js'
import {meter} from './factory.js'
import {machineDisks,surveyRoute,blockedBy} from './motor-drive.js'
const line={metal:'',blanks:'split',drives:'drive',frames:'frame',glass:'glass',plates:'plates',wire:'wire',ceramic:'ceramic',panels:'panels',electronics:'electronics',seals:'seals',section:'section',stage:'stage',engine:'engine',propellant:'bulk'}
const bulk={kind:'refinery',title:'Load cryogenic propellant',inputs:{water:1},outputs:{propellant:1},kw:12,time:2,tech:'cryo'}
const job=id=>id==='bulk'?bulk:recipes[id]
const available=(o,n,k)=>{
 if(k==='water')return n.kind==='hub'&&o.region?Math.max(0,water(o.region.hub,k)-10):0
 if(n.b?.off||['pad','belt','pipe','lab'].includes(n.kind)||!powered(o,n.id)&&n.kind!=='cut')return 0
 if(n.kind==='hub'&&k==='propellant')return 0 // fuel cell reserve
 if(n.kind==='cut'||['hub','bench','rack','warehouse','fuelTank'].includes(n.kind)
   ||['assembly','smelter','press','refinery'].includes(n.kind)&&Object.values(recipes).some(r=>r.kind===n.kind&&r.outputs[k]))
  return stock(o,n.id,k)
 return 0
}
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function addStock(a,incoming,scale=1){
 for(const [k,v] of Object.entries(incoming))a[k]=Math.max(0,(a[k]||0)+v*scale)
}
const count=(k,v)=>discrete.includes(k)?Math.floor(v):v
export const deficit=(a,need)=>Object.fromEntries(Object.entries(need).map(([k,n])=>[k,n-(a[k]||0)]).filter(([,n])=>n>1e-7))
function service(o,t,kind){
 const any=nodes(o).filter(n=>n.kind===kind||kind==='press'&&n.kind==='bench'||kind==='smelter'&&n.kind==='cut'&&o.quarry)
 return any.filter(n=>!n.b?.off&&(n.kind==='cut'||powered(o,n.id))).sort((a,b)=>near(a,t)-near(b,t))[0]
}
// Expand the shortages in reverse process order. Reserve each ingredient
// once even when both the lab and an engine need the same piece.
export function nextJob(o,b){
 const {truck:t,order}=b.ship,have={...t.load},ns=nodes(o)

 function need(k,n){
  const q=Math.min(have[k]||0,n);have[k]=(have[k]||0)-q;n-=q
  if(n<1e-7)return
  const source=ns.find(a=>available(o,a,k)>=Math.min(n,k==='propellant'?6:discrete.includes(k)?1:.1))
  if(source)return {id:source.id,k,n,label:'Collect '+itemName(k)+' · '+source.name}
  const id=line[k],r=id&&job(id)
  if(!r)return {hold:k==='water'?'Bring district water to Hab 01 or pipe fuel to the pad':k==='metal'?'Smelt ingots · check West cut and its outgoing belt':'Supply '+itemName(k)+' from a store'}
  if(r.tech&&!o.factory.research[r.tech])return research(r.tech)
  const cycles=Math.ceil((n-1e-7)/r.outputs[k])
  for(const [part,v] of Object.entries(r.inputs)){
   const sub=need(part,cycles*v)
   if(sub)return sub
  }
  const at=service(o,t,r.kind)
  return at?{id:at.id,make:id,cycles,label:r.title+' · '+at.name}:{hold:'Build and power a '+r.kind}
 }
 function research(key){
  const study=studies[key]
  for(const req of study.requires||[])if(!o.factory.research[req])return research(req)
  for(const [part,v] of Object.entries(study.need)){
   const sub=need(part,v)
   if(sub)return sub
  }
  const lab=service(o,t,'lab')
  return lab?{id:lab.id,study:key,label:'Certify · '+study.name}:{hold:'Connect a research lab'}
 }
 // Work paid by finished goods needs no duplicate research.
 for(const [key,v] of Object.entries(deficit(b.storage,order))){
  const op=need(key,v)
  if(op)return op
 }
 return {id:b.id,label:'Deliver to pad',home:true}
}
function route(o,t,n){
 const obs=machineDisks(o),r=Math.max(n.w||4,n.d||4)*.5+3.25
 let dest
 for(const extra of [0,3,6]){
  for(let i=0;i<12;i++){
   const a=Math.atan2(t.z-n.z,t.x-n.x)+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/6
   dest={x:n.x+(r+extra)*Math.cos(a),z:n.z+(r+extra)*Math.sin(a)}
   const path=surveyRoute(t,dest,obs,true)
   if(path?.length)return path.map(({x,z})=>({x,z}))
  }
 }
 t.block=blockedBy(t,dest,2.35,obs)
}
export function tenderStep(o,b,dt,take){
 const s=b.ship
 let t=s.truck
 if(!t)t=s.truck={x:b.x,z:b.z+9,yaw:0,load:{},wait:0}
 const stop=why=>{t.op=null;t.wait=2;s.note=why}
 if(t.wait>0){t.wait-=dt;return}
 if(!t.op){
  const a=s.returning?{id:b.id,home:true,label:'Return pallet'}:nextJob(o,b)
  if(a.hold)return stop(a.hold)
  t.op=a
 }
 const op=t.op,n=nodes(o).find(a=>a.id===op.id)
 if(!n)return stop('Replanning · machine removed')
 if(!op.path||t.rev!==o.layout.rev){
  op.path=route(o,t,n);t.rev=o.layout.rev
  if(!op.path)return stop(t.block)
 }
 s.note=op.label
 const p=op.path[0]
 if(p){
  const d=near(p,t),step=Math.min(d,dt*7*take(2.4))
  if(!step&&d){s.note='Tender · waiting for power';return}
  if(d){t.yaw=Math.atan2(p.x-t.x,p.z-t.z);t.x+=(p.x-t.x)*step/d;t.z+=(p.z-t.z)*step/d}
  if(d<=step+.00001)op.path.shift()
  return
 }
 if(!powered(o,n.id)&&n.kind!=='cut'||n.b?.off)return stop('Check power · '+n.name)
 if(op.home){
  addStock(b.storage,t.load);delete s.truck
  if(s.returning){delete s.order;s.returning=false;s.building=false;s.note='Pallet returned'}
  return
 }
 if(op.k){
  const amount=count(op.k,Math.min(available(o,n,op.k),op.n))
  if(op.k==='water'){
   if(amount>0&&change(o.region.hub,'water',-amount)){o.region.drained+=amount;o.region.feed+=amount;addStock(t.load,{water:amount})}
  }else if(amount>0)addStock(t.load,{[op.k]:-transfer(o,n.id,op.k,-amount)})
 }else if(op.study){
  const r=studies[op.study]
  if(!o.factory.research[op.study]&&!Object.keys(deficit(t.load,r.need)).length){
   addStock(t.load,r.need,-1);meter(o,r.need,{});o.factory.research[op.study]=true
   o.factory.notice=r.name+' ready · Tender delivered lab samples'
  }
 }else{
  const r=job(op.make)
  op.time=(op.time||0)+dt*take(r.kw)
  s.note=op.label+' · '+Math.ceil(op.cycles*r.time-op.time)+' s'
  if(op.time<r.time)return
  if(Object.keys(deficit(t.load,r.inputs)).length)return stop('Check pallet')
  addStock(t.load,r.inputs,-1);addStock(t.load,r.outputs);meter(o,r.inputs,r.outputs)
  if(op.make==='bulk')o.refined++
  op.time-=r.time
  if(--op.cycles>0)return
 }
 t.op=null;t.wait=.6
}
