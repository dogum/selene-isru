// One source for the three sizes of local ejecta, including rotation,
// exposure and colour. Retain all touchdown hazards even in economy mode.
import {LIMIT} from './relief.js'
export const ejectaLayers=[[11,60,.012,.097],[30,18,.045,.29],[95,9,.22,.83]]
export function ejectaCell(site,level,i,j,soft,height,visit){
 const [step,count,lo,span]=ejectaLayers[level]
 let state=Math.imul(i+8192,73856093)^Math.imul(j+8192,19349663)^Math.imul(level+1,83492791)^(site==='apollo-17'?413971:386)
 const rand=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
 for(let k=0;k<count*(soft&&level<2?.36:1);k++){
  const x=(i+rand())*step,z=(j+rand())*step
  const size=lo+span*rand()**2
  const rx=rand()*.46,ry=rand()*Math.PI*2,rz=rand()*.6,stretch=.39+rand()*.52,tint=.35+.64*rand()
  if(Math.max(Math.abs(x),Math.abs(z))>LIMIT||size>.28&&Math.max(Math.abs(x),Math.abs(z))<48||height.road?.(x,z)>.05)continue
  visit(x,z,size,rx,ry,rz,stretch,tint)
 }
}
