// The street signs stand at the edge of a service bay, several metres
// beyond the actual building. Keep the camera aware of the same anchors
// used to paint these details without changing saved truck routes.
import {serviceBays} from './motor-line.js'
import {owns} from './vehicle-access.js'
import {box} from './shapes.js'
export const signX=(key,x)=>x+(key==='north'||key==='home'?6:-5.4)
const cache=new WeakMap()
export function furniture(o){
 if(!o?.motors||o.camp&&!o.life?.morning)return []
 const bays=serviceBays(o)
 const freight=owns(o,'tanker')||owns(o,'utility')
 const soil=owns(o,'digger')||owns(o,'hauler')
 const prev=cache.get(bays)
 if(prev&&prev.freight===freight&&prev.soil===soil)return prev.solids
 const solids=[]
 for(const [key,point] of Object.entries(bays)){
  if(!point||!(['bin','pit'].includes(key)?soil:freight))continue
  const {x,z}=point,sx=signX(key,x)
  solids.push(box(sx,z,2.6,.22,0,1.755,2.51,'sign '+key),box(sx,z,.14,.14,0,0,2,'pole'))
  for(const u of [-4,4])for(const v of [-3.8,3.8])
   solids.push(box(x+u,z+v,.18,.18,0,0,1.15,'bollard'))
  if(key==='ballast')solids.push(box(x+5.8,z,1.68,5.68,0,0,2.5,'cassettes'))
  if(key==='bin')solids.push(box(x-3.5,z+4.8,4.25,2.9,0,0,1.7,'bin'))
 }
 cache.set(bays,{freight,soil,solids})
 return solids
}
