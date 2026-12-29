// The power allocator is shared with life support. The same kW cannot
// drive two machines. The physical routing pass will replace pooled stores.
import {room} from './fleet.js'
import {online} from './circuits.js'
const cache=new WeakMap()
export function groups(o){
 const l=o.layout
 let g=cache.get(l)
 if(g?.rev===l.rev)return g
 g={rev:l.rev}
 for(const b of l.items){
  if(b.starter)continue
  ;(g[b.kind]??=[]).push(b)
 }
 cache.set(l,g)
 return g
}
function status(b,rate,kw,why='Idle'){
 b.kw=kw;b.rate=rate
 b.state=rate>0?'running':why==='Full'?'full':why==='Off'?'idle':'waiting'
 b.why=rate>0?'Running':why
}
export function refine(o,dt,take,enabled){
 const units=groups(o).refinery
 if(!units?.length)return
 const rate=9/(50*60),fed=o.authority?.yard
 let n=0
 for(const b of units){
  if(fed&&b===units[0]){
   const kw=o.authority.yardKW||0
   status(b,kw/12,kw,b.off||!o.crack?'Off':'Ridge feed');b.made=(b.made||0)+kw*dt*rate
   continue
  }
  const reason=b.off||!o.crack?'Off':o.fuel>=18?'Full':!o.raw?'Needs field ice':o.cell?.kw?'Fuel cell active':!enabled?'Grid reserve':''
  status(b,0,0,reason)
  if(!reason)n++
 }
 if(!n)return
 const want=Math.min(12*n,Math.min(18-o.fuel,o.raw)/(dt*rate))
 const kw=want*take(want),ice=Math.min(o.raw,dt*rate*kw)
 o.raw-=ice;o.fuel+=ice;o.refined+=ice;o.refineryKW+=kw
 if(o.fuel>18-1e-8)o.fuel=18
 else if(Math.abs(o.fuel-9)<1e-8)o.fuel=9
 for(const b of units)if(!b.why){
  status(b,kw/(12*n),kw/n,'No power')
  b.made=(b.made||0)+ice/n
 }
}
export function extraPower(o,dt,shade){
 if(!o.layout)return 0
 const g=groups(o)
 let gen=0
 for(const k of ['reactor','farm']){
  const a=g[k]
  if(!a)continue
  const fission=k==='reactor',grid=o.authority,key=fission?'fission':'solar'
  for(const b of a){
   const max=fission?12:16
   let kw=b===a[0]?grid[key+'KW']||0:b.off?0:fission?Math.min(12,(b.kw||0)+dt*.3):16*(1-shade*.8)
   if(b!==a[0])gen+=kw
   status(b,kw/max,kw,'Off')
  }
 }
 return gen
}
// One recipe cycle at a time. Work in progress is stored on the unit.
// Consume at completion, rechecking output space before drawing power.
function run(b,dt,take,kw,period,reason,emit){
 if(b.off||reason){status(b,0,0,b.off?'Off':reason);return}
 const r=kw?take(kw):1
 status(b,r,r*kw,'No power')
 b.progress=(b.progress||0)+dt*r/period
 if(b.progress>=1){b.progress--;emit();b.made=(b.made||0)+1}
}
export function workshops(s,dt,take,enabled){
 const o=s.o,l=o.layout
 if(!l)return
 const g=groups(o),block=!enabled&&'Grid reserve'
 l.soil??=0
 for(const b of o.buildings){
  if(!b.mobile)continue
  const on=online(b)
  b.rate=b.kind==='well'?Number(o.sites[b.site].stock<6):Number(on)
  b.state=b.rate?'running':on?'full':'waiting'
 }
 const line=o.line
 // Distance-independent transfer for now. Intake and discharge are still
 // bounded by real hopper contents, installed drives and the power budget.
 const miners=g.miner||[],plants=g.plant||[]
 for(const b of l.items){
  if(b.starter)continue
  const a=b.storage
  switch(b.kind){
   case 'miner':
    a.ice??=0
    run(b,dt,take,5.5,4,block||a.ice>=5&&'Full',()=>a.ice++)
    break
   case 'belt':{
    const src=miners.find(v=>v.storage.ice>=1)
    run(b,dt,take,1,1.3,block||!src&&'Needs a loaded harvester'||room(o)<.045&&'Full',()=>{src.storage.ice--;o.raw+=.045})
    break
   }
   case 'plant':
    a.gas??=0
    run(b,dt,take,10.5,2.4,block||a.gas>=.16&&'Full'||o.raw<.045&&'Needs ice',()=>{o.raw-=.045;a.gas+=.04})
    break
   case 'pipe':{
    const src=plants.find(v=>v.storage.gas>0)
    run(b,dt,take,.6,.6,!src&&'Needs O₂'||s.oxygen>=s.target&&'Full',()=>{
     const air=Math.min(s.target-s.oxygen,src.storage.gas,.015)
     src.storage.gas-=air;s.oxygen+=air;o.produced+=air
    })
    break
   }
   case 'bench':run(b,dt,take,7,83,block||o.parts>=20&&'Full',()=>{o.parts++;o.fabricated++});break
   case 'drill':run(b,dt,take,6,6,block||l.soil>=1600&&'Full',()=>l.soil+=40);break
   case 'smelter':run(b,dt,take,10,24,block||o.metal>=8&&'Full'||l.soil<80&&'Needs drilled soil',()=>{l.soil-=80;o.slag+=60;o.metal++});break
   case 'press':run(b,dt,take,8,30,block||o.components>=6&&'Full'||!o.metal&&'Needs metal',()=>{o.metal--;o.components++;o.built++});break
   case 'assembly':
    if(b===g.assembly[0])status(b,line.motor?1:0,line.motor||0,'Select a recipe')
    else{
     const cut=!line.blanks
     run(b,dt,take,cut?5:4,cut?12:16,block||o.parts>=20&&'Full'||cut&&!o.metal&&'Needs metal',()=>{
      if(cut){o.metal--;line.blanks+=2;line.cut++}
      else{line.blanks--;o.parts+=2;line.kits+=2}
     })
    }
    break
   case 'thermal':run(b,dt,take,0,4,!(o.refineryKW||o.fabricatorKW)&&'Needs waste heat'||o.raw<.045&&'Needs ice'||o.waterCap-o.water<.045&&'Full',()=>{o.raw-=.045;o.water+=.045});break
   case 'cell':status(b,o.cell.kw/(6*g.cell.length),o.cell.kw/g.cell.length,'Standby');break
   case 'pad':status(b,Number(o.flight?.origin?.id===b.id),0,l.launch===b.id?'Departure pad':'Standby');break
   case 'warehouse':case 'rack':status(b,Number(room(o)>0),0,'Full');break
   case 'tank':case 'annex':status(b,Number(o.water<o.waterCap),0,'Full');break
   case 'tower':status(b,1,0);break
  }
 }
}
