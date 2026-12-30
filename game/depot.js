import {deliverPod} from './supply.js'
// One reserved bundle moves between the rack, vehicle and receiver. Local
// pallet production stays cumulative for campaign certification.
export const north={x:135,z:-133,name:'North Depot',scanned:true}
export {receiver} from './receiving-dock.js'
export const overlook={x:144,z:-144,aim:4}
export const manifests={
 spares:['Maintenance','Four construction kits',4],
 stores:['Life support','Two emergency reserve packs',2],
 feed:['Foundry','Two 20 kg ingots',2]
}
// Tern-only manifests can be carried by any of the three vehicles. Keep
// them out of Object.keys/entries, which enumerate local exchange racks.
Object.defineProperties(manifests,{
 electronics:{value:['Avionics','Four control modules',4]},
 seals:{value:['Cryogenics','Eight cryogenic seals',8]}
})
export const available=o=>o.crates-(o.exported||0)-Number(o.depot?.road?.leg==='out'&&!o.depot.road.pod)
export function depotState(o){
 if(!o.depot){
  const stock={spares:3,stores:3,feed:3}
  // A launch already saved by 1.0 has paid for its pallet and propellant.
  if(o.flight&&!o.flight.pod&&Object.hasOwn(stock,o.flight.id))stock[o.flight.id]--
  o.depot={stock,road:null,hauls:0,received:(o.flights||0)+Number(!o.flight?.pod&&(o.flight?.t||0)>=34),cursor:0,eta:300}
 }
 return o.depot
}
export function resupply(o,dt){
 const d=depotState(o)
 if(o.supply?.active)return
 d.eta-=dt
 if(d.eta>1e-8)return
 d.eta+=300
 // One scheduled import per five minutes. Prefer the emptiest rack and
 // rotate ties. An outbound reservation is physically still on its rack.
 const keys=Object.keys(manifests)
 let best=-1,left=3
 for(let i=0;i<keys.length;i++){
  const j=(d.cursor+i)%keys.length,k=keys[j]
  const n=d.stock[k]+Number(d.road?.id===k&&!d.road.pod)+Number(o.flight?.id===k&&o.flight.t<34&&!o.flight.pod)
  if(n<left){best=j;left=n}
 }
 if(best<0)return
 d.stock[keys[best]]++;d.cursor=(best+1)%keys.length
}
export function receive(o,id){
 const n=manifests[id][2]
 if(id==='spares')o.parts+=n
 if(id==='stores')o.emergency+=n
 if(id==='feed')o.metal+=n
 if(id==='electronics'||id==='seals'){
  o[id]=(o[id]||0)+n
  if(o.factory){
   const imports=o.factory.imported??={}
   imports[id]=(imports[id]||0)+n
  }
 }
}
export const parked=(r,p,radius)=>!r.autopilot&&Math.abs(r.speed)<.25&&Math.hypot(r.x-p.x,r.z-p.z)<radius
const home={x:3,z:22}
export function roadHold(o,r,requiresPallet=true){
 if(!o.crew)return 'Land the crew'
 if(o.depot?.road)return 'Complete the current haul'
 if(o.field&&!o.field.done||o.eva?.id>=0)return 'Finish the active expedition or EVA'
 if(o.cargo||o.hauling)return 'Unload the rover'
 if(!parked(r,home,20))return 'Park at the home apron'
 if(requiresPallet&&available(o)<1)return 'Seal an ice pallet'
 return ''
}
export function loadContract(o,r,id){
 const d=depotState(o)
 if(!Object.hasOwn(manifests,id)||roadHold(o,r)||!d.stock[id])return false
 d.stock[id]--;d.road={id,leg:'out'}
 return true
}
export function exchange(o,r){
 const d=depotState(o),c=d.road
 if(!c)return false
 if(c.leg==='out'){
  if(!parked(r,north,13))return false
  c.leg='back'
  if(!c.pod){o.exported++;d.received++}
 }else{
  if(!parked(r,home,20))return false
  if(c.pod)deliverPod(o,c.pod)
  else receive(o,c.id)
  d.hauls++;d.road=null
 }
 return true
}
export function abandon(o){
 const d=o.depot,c=d?.road
 if(!c)return false
 // A tow never teleports the reward. An exported pallet stays exported.
 if(c.pod){c.pod.via='hold';o.supply.rack.push(c.pod)}
 else d.stock[c.id]++
 d.road=null
 return true
}
