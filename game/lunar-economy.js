// A commissioning run uses only delivered water, measured electric work
// and the colony clock. The ledger and schedule belong to the network,
// physical stores and in-process material belong to the individual racks.
import {stock,change} from './districts.js'
const schedule=[
 {name:'Airlock lining',blocks:2},
 {name:'Crew quarters',blocks:3},
 {name:'Storm shelter',blocks:4}
]
const heatPerBlock=40*4.18*30/3600 // kWh, liquid water across 30 K
const racks=p=>p.hub.items.filter(a=>a.kind==='cassette')
export const charged=p=>racks(p).reduce((n,a)=>n+a.storage.blocks,0)
export function apronPosition(o,items){
 // Keep the northern trucking approach clear. Older shifts may already
 // have placed equipment here, so try the outer apron too.
 return [[24,11],[24,5],[40,7],[46,6],[52,6],[58,6],[64,6]].find(([x,z])=>
  items.every(a=>Math.hypot(x-a.x,z-a.z)>5)&&
  (o.buildings||[]).every(a=>Math.hypot(x-a.x,z-a.z)>(a.kind==='solar'?8.5:5.5)))
}
export function heatRack(id,x,z){
 return {id,kind:'cassette',x,z,storage:{blocks:0,jacket:0},capacity:{blocks:5,jacket:40},
  inputs:{water:40,power:5},outputs:{blocks:1},seconds:18,progress:0,state:'online',kw:0}
}
function demand(w,crew){
 const load=schedule[w.streak%schedule.length]
 w.target=load.blocks+(crew>2?1:0)
 w.name=load.name
}
export function thermalOrder(o,cmd){
 const p=o.region
 if(cmd==='begin'){
  if(p.watch?.active)return 'Run already underway'
  if(p.received<40)return 'Return the first tanker to Hab 01'
  if(!racks(p).length){
   const spot=apronPosition(o,p.hub.items)
   if(!spot)return 'Clear space on the apron'
   p.hub.items.push(heatRack('thermal-0',...spot))
  }
  const w=p.watch??={installed:0,best:0,wins:0,attempts:0,delivered:0,input:0,lost:0,energy:0}
  Object.assign(w,{active:true,streak:0,mode:'target',dark:!!o.shadow,used:0,relief:0,report:'',counting:false})
  demand(w,o.crew)
  return ''
 }
 if(!p.watch?.active)return 'Start a new run'
 p.watch.mode=cmd
 return ''
}
// Called before dispatching the home grid. Dusk locks in a real quantity.
// Dawn records only complete crossings, including manual and grid failures.
export function thermalRelief(o,dt,dark,available,announce){
 const p=o.region,w=p?.watch
 if(!w?.active)return 0
 if(dark!==w.dark){
  w.dark=dark
  if(dark){
   w.used=0;w.counting=true
   for(const a of racks(p)){
    const n=Math.min(w.target-w.used,a.storage.blocks)
    a.storage.blocks-=n;w.used+=n
   }
   w.energy=w.used*heatPerBlock
   w.installed+=w.used
   announce(o,w.name,w.used+' / '+w.target+' warm cassettes installed.',w.used<w.target?'warn':'dock')
  }else if(w.counting){
   w.attempts++;w.counting=false
   const success=w.used===w.target&&!o.interrupted
   w.streak=success?w.streak+1:0;w.best=Math.max(w.best,w.streak)
   w.report=success?w.name+' protected':o.interrupted?'Life support interrupted · protect the grid':'Short by '+(w.target-w.used)*40+' L of heated water · build a buffer'
   w.lost+=w.energy;w.energy=0;w.used=0
   if(w.streak===schedule.length){
    w.wins++;w.wonCycle=o.cycles;w.active=false;w.relief=0
    announce(o,'The Lunar Economy','Three shadows supplied. Hab lining complete. Free play continues.','stamp')
    return 0
   }
   announce(o,success?'Shadow '+w.streak+' of 3':'Streak reset',w.report,success?'stamp':'warn')
   demand(w,o.crew)
  }
 }
 // Never credit the same watt twice. A separate, prior North ballast
 // circuit may already have displaced part of the heating load.
 w.relief=dark?Math.min(Math.max(0,available-1.5),w.used*.65,w.energy*60/dt):0
 const work=w.relief*dt/60
 w.energy=Math.max(0,w.energy-work);w.delivered+=work
 return w.relief
}
export function chargeRack(o,dt,take){
 const p=o.region,w=p.watch
 if(!w)return
 let budget=(w.mode==='bank'?racks(p).reduce((n,a)=>n+a.capacity.blocks,0):w.target)-charged(p)
 for(const a of racks(p)){
  a.kw=0
  const n=a.inputs.water
  if(!w.active||w.dark||w.mode==='holdHeat'||o.refuge||budget<=0||a.storage.blocks>=a.capacity.blocks)continue
  budget--
  if(!a.storage.jacket){
   if(!change(p.hub,'water',-n))continue
   p.drained+=n;a.storage.jacket=n
  }
  const request=a.inputs.power*Math.min(1,(1-a.progress)*a.seconds/dt)
  a.kw=request*take(request)
  a.progress+=dt*a.kw/(a.seconds*a.inputs.power)
  p.kw+=a.kw;w.input+=a.kw*dt/60
  if(a.progress>=1-1e-8){
   a.storage.blocks+=a.outputs.blocks
   a.storage.jacket=0;a.progress=0
  }
 }
}
export function thermalStatus(p){
 const w=p.watch
 if(!w)return
 const rr=racks(p),ready=charged(p),inWork=rr.filter(a=>a.storage.jacket).length
 const need=Math.max(0,w.target-ready-inWork)
 const short=Math.max(0,Math.ceil(40*need-stock(p.hub,'water')-1e-6))
 const power=rr.reduce((n,a)=>n+a.kw,0)
 const time=Math.ceil(Math.max(0,w.target-ready-rr.reduce((n,a)=>n+a.progress,0))*18/rr.length)
 return {ready,short,power,time,next:w.streak<schedule.length-1?schedule[w.streak+1].blocks+w.target-schedule[w.streak].blocks:0}
}
export function checkThermal(p){
 const w=p.watch,rr=racks(p),fail=()=>{throw Error('Invalid Hab thermal reserve')}
 if(!w){if(rr.length)fail();return}
 if(!rr.length||!['target','bank','holdHeat'].includes(w.mode)||!schedule.some(t=>t.name===w.name)||
  ![w.active,w.dark,w.counting].every(b=>typeof b==='boolean')||
  ![w.target,w.installed,w.used,w.streak,w.attempts,w.wins,w.best].every(n=>Number.isSafeInteger(n)&&n>=0)||
  ![w.energy,w.delivered,w.input,w.lost,w.relief].every(n=>Number.isFinite(n)&&n>=0)||
  w.target<2||w.target>5||w.used>w.target||w.counting&&!w.dark||w.used&&!w.counting||w.streak>w.best||w.best>3||w.active&&w.streak===3||typeof w.report!=='string')fail()
 let filling=0,work=0
 for(const a of rr){
  if(!Number.isSafeInteger(a.storage.blocks)||a.storage.blocks<0||a.storage.blocks>5||
   a.inputs.water!==40||a.inputs.power!==5||a.outputs.blocks!==1||a.capacity.blocks!==5||a.seconds!==18||
   ![0,40].includes(a.storage.jacket)||!(a.progress>=0&&a.progress<1)||!a.storage.jacket&&a.progress>0)fail()
  filling+=a.storage.jacket;work+=a.progress
 }
 if(Math.abs((charged(p)+w.installed)*40+filling+p.drinking+p.feed-p.drained)>1e-4||
   Math.abs(w.input-(charged(p)+w.installed+work)*1.5)>1e-5||
   Math.abs(w.installed*heatPerBlock-w.delivered-w.lost-w.energy)>1e-5)fail()
}
