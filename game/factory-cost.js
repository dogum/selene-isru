import {nodes,powered,stock,transfer} from './flow.js'
import {catalogue} from './layout.js'
import {billText,itemName,qty,recipes,product} from './recipes.js'

// Stock reachable by the construction crew. Ignore disconnected storerooms,
// belts in flight and inputs which have already been promised to a recipe.
const products={}
for(const r of Object.values(recipes))for(const k of Object.keys(r.outputs))(products[r.kind]??=new Set()).add(k)
const storage=new Set(['warehouse','rack','bench','fuelTank'])
export function suppliers(o,k){
 if(!o?.layout)return []
 return nodes(o).filter(n=>n.b&&powered(o,n.id)&&(storage.has(n.kind)||
  Object.hasOwn(recipes[product(n.b)]?.outputs||{},k)||
  o.visit&&n.kind==='drill'&&k==='soil'||
  o.growth&&products[n.kind]?.has(k)&&!Object.hasOwn(recipes[product(n.b)]?.inputs||{},k)||
  ['autoDrive','autoKits'].includes(n.b.recipe)&&['drives','kits','blanks'].includes(k))&&stock(o,n.id,k)>0)
}
const isCase=k=>k.startsWith('case_')
const apron=(o,k)=>isCase(k)?o.growth?.crates[k.slice(5)]||0:o.growth?.stock[k]||0
export const availableStock=(o,k)=>isCase(k)?apron(o,k):suppliers(o,k).reduce((q,n)=>q+stock(o,n.id,k),apron(o,k))
export function shortage(o,bill){
 for(const [k,q] of Object.entries(bill)){
  const have=availableStock(o,k)
  if(have+1e-8<q)return 'Need '+qty(k,q-have)+' '+itemName(k)+' · connect a store or make more'
 }
 return ''
}
export function pay(o,bill){
 if(shortage(o,bill))return null
 if(o.factory)for(const [k,q] of Object.entries(bill))if(!isCase(k))o.factory.used[k]=(o.factory.used[k]||0)+q
 const paid=[]
 for(const [k,q] of Object.entries(bill)){
  let left=q
  const shipment=Math.min(left,apron(o,k))
  if(shipment){
   if(isCase(k))o.growth.crates[k.slice(5)]-=shipment
   else o.growth.stock[k]-=shipment
   left-=shipment
   paid.push(['cargo',k,shipment])
  }
  if(left<1e-9)continue
  for(const n of suppliers(o,k)){
   const amount=-transfer(o,n.id,k,-left)
   if(amount)paid.push([n.id,k,amount])
   left-=amount
   if(left<=1e-9)break
  }
 }
 return paid
}
export function repay(o,receipt){
 const list=nodes(o)
 for(const [id,k,q] of receipt){
  if(k==='reels'){o.factory.reels+=q;continue}
  if(id==='cargo'&&o.growth&&isCase(k)){
   const key=k.slice(5)
   o.growth.crates[key]=(o.growth.crates[key]||0)+q;continue
  }
  const node=list.find(n=>n.id===id)
  if(!node&&o.growth){o.growth.stock[k]=(o.growth.stock[k]||0)+q;continue}
  const dest=node||list.find(n=>n.b?.starter&&n.kind==='bench')
  const left=q-transfer(o,dest.id,k,q)
  // Keep dismantled goods even when the original rack has refilled.
  if(left>0){
   if(dest.kind==='bench'&&dest.b.starter&&['metal','frames','kits','blanks','drives'].includes(k)){
    const a=['blanks','drives'].includes(k)&&o.line?o.line:o
    const key=({frames:'components',kits:'parts'})[k]||k
    a[key]=(a[key]||0)+left
   }else dest.b.storage[k]=(dest.b.storage[k]||0)+left
  }
 }
}
export const advanced={
 farm:{panels:2,wire:2,frames:1},solar:{panels:1,wire:1},reactor:{ceramic:3,plates:4,frames:2},
 tower:{wire:2,ceramic:2},tank:{section:1},battery:{plates:1,wire:2},relay:{wire:2,electronics:1},
 warehouse:{frames:1,plates:3},fuelTank:{section:2,frames:1},cell:{drives:1,frames:1},
 pad:{frames:2,plates:2},annex:{frames:2,glass:2,seals:2},assembly:{plates:2,drives:1},
 miner:{chassis:1,drives:1},drill:{plates:1,drives:1},lab:{glass:1,electronics:1},
 smelter:{frames:1,ceramic:3},plant:{plates:1,seals:1},press:{plates:2,drives:1},
 refinery:{frames:1,section:1},thermal:{wire:1,plates:1},rack:{plates:1}
}
export function buildingBill(s,k){
 const o=s.o,c=catalogue[k]
 if(o?.growth?.crates[k]>0)return {['case_'+k]:1}
 if(!o?.growth&&!s.story&&o?.layout?.freeBuild)return {}
 const base={...c.cost&&{kits:c.cost},...c.frames&&{frames:c.frames}}
 const parts=advanced[k]
 if(!parts)return base
 if(o.growth){
  // Manufactured fittings substitute for the flown construction kit
  // only if the whole bill is on hand. Rebuilding never locks out a
  // bootstrap machine after spending the last of a refined material.
  if(o.factory.strict||!shortage(o,parts))return parts
  return base
 }
 if(k==='cell'&&s.story?.chapter>=6)return parts
 const progress=o?.factory?.research
 if(progress?.cryo&&['fuelTank','tank','refinery'].includes(k))return parts
 if(progress?.mobility&&k==='miner'&&o.factory.made.chassis)return parts
 if(progress?.circuits&&['reactor','farm','tower','pad','annex','relay'].includes(k))return parts
 // Retain a bootstrap path even after a line is dismantled. Prefer local
 // hardware when available. A colony can elect to use only actual parts.
 if(o?.factory?.strict||o?.factory?.research?.salvage&&!shortage(o,parts))return parts
 return base
}
export function buildingPrice(s,k){if(s.o?.camp&&!s.o.life.morning)return 'Landed case';if(s.o?.growth?.crates[k])return s.o.growth.crates[k]+' in cargo';return billText(buildingBill(s,k))||'Free'}
export function lineBill(o,mode,tier,existing){
 if(o.layout?.freeBuild&&!o.growth||!o.factory||o.factory.installing&&!o.growth)return {}
 const bill={}
 if(!existing){
  if(o.factory.reels>0)bill.reels=1
  else if(mode==='power')bill.wire=1
  else if(mode==='pipe')bill.plates=1
  else bill.blanks=1
 }
 if(existing<2&&tier>=2)bill.drives=1
 if(existing<3&&tier===3){bill.wire=2;bill.electronics=1}
 return bill
}
export function linePrice(o,mode,tier,existing=0){
 const {reels,...cost}=lineBill(o,mode,tier,existing)
 if(o.camp&&!o.life.morning)return 'Landed reel'
 return [reels?o.factory.reels+' reels left':'',billText(cost)].filter(Boolean).join(' + ')||'Free'
}
export function chargeLine(o,e,tier,prev=0,dry=false){
 if(o.camp&&!o.life.morning&&tier>1)return 'Landed cables are Mk I · upgrade with local parts after dawn'
 const {reels,...bill}=lineBill(o,e.mode,tier,prev)
 const error=shortage(o,bill)
 if(error||dry)return error
 const paid=pay(o,bill)
 if(reels){o.factory.reels--;paid.push(['','reels',1])}
 if(paid.length)(e.receipt??=[]).push(...paid)
 return ''
}
